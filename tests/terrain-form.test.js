import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {inspectionStart} from '../src/inspection.js'
import {tileSize} from '../src/land-window.js'
import {reliefMargin,terrainForm} from '../experiments/terrain-relief/landform.js'

function sample(pitch,fn){
  const m=reliefMargin(pitch),n=2*m+1
  const input=Float32Array.from({length:n*n},(_,i)=>fn((i%n-m)*pitch,(Math.floor(i/n)-m)*pitch))
  let result
  terrainForm(input,n,n,pitch,(x,z,...values)=>{
    assert.equal(x,m)
    assert.equal(z,m)
    result=values
  })
  return result
}

test('bank direction, floor and curvature follow the terrain across elevations and resolutions',()=>{
  for(const pitch of [1,2,4]){
    const [x,z,base,alignment,hollow]=sample(pitch,(x,z)=>-32+2*z)
    assert.ok(Math.abs(x)<1e-6&&z<-.99)
    assert.equal(base,-48)
    assert.ok(alignment>.98&&Math.abs(hollow)<1e-6)
    const [east,south]=sample(pitch,x=>2000-2*x)
    assert.ok(east>.99&&Math.abs(south)<1e-6)
    const flat=sample(pitch,()=>51)
    assert.equal(Math.hypot(flat[0],flat[1]),0)
    assert.equal(flat[4],0)
    const bowl=sample(pitch,(x,z)=>(x*x+z*z)*.05)
    const ridge=sample(pitch,(x,z)=>-(x*x+z*z)*.05)
    assert.ok(bowl[4]>.7&&Math.abs(ridge[4]+bowl[4])<1e-6)
    const broken=sample(pitch,(x,z)=>2*x+.44*z*z)
    assert.ok(broken[3]<alignment-.14)
  }
})

test('overlapping terrain pages produce identical interior samples on both sides of a join',()=>{
  for(const pitch of [1,2,4]){
    const m=reliefMargin(pitch)
    function page(start,width){
      const w=width+2*m,h=20+2*m
      const heights=Float32Array.from({length:w*h},(_,i)=>{
        const x=pitch*(start+i%w-m),z=pitch*(Math.floor(i/w)-m)
        return 130+23*Math.sin(.14*x+.03*z)+9*Math.cos(.21*z-.07*x)
      })
      const values=new Map()
      terrainForm(heights,w,h,pitch,(x,z,...fields)=>values.set((x-m+start)+':'+(z-m),fields))
      assert.equal(values.size,width*20)
      return values
    }
    const all=page(-20,40)
    for(const [x,w] of [[-20,21],[0,20]]){
      for(const [point,result] of page(x,w))assert.deepEqual(result,all.get(point))
    }
  }
})

test('terrain beyond Split Mountain separates level crust, dissected badlands and coherent scarps',()=>{
  const read=file=>readFileSync(new URL('../public/land/'+file,import.meta.url))
  const manifest=JSON.parse(read('index.json'))
  function survey(key){
    const {x,z}=inspectionStart(key)
    const i=Math.floor(x/tileSize),j=Math.floor(z/tileSize)
    const [,,pitch]=manifest.find(([a,b])=>a===i&&b===j)
    const n=tileSize/pitch+1
    const tile=unpack(inflateSync(read(i+'_'+j+'.bin')),n)
    const size=257
    const start=q=>Math.max(0,Math.min(n-size,Math.round(q/pitch)-128))
    const u=start(x-i*tileSize),v=start(z-j*tileSize)
    const heights=Float32Array.from({length:size*size},(_,k)=>
      tile[u+k%size+n*(v+Math.floor(k/size))])
    let steep=0,continuous=0,count=0
    terrainForm(heights,size,size,pitch,(col,row,dx,dz,floor,alignment,hollow)=>{
      assert.ok(floor<=heights[col+size*row]&&Math.abs(hollow)<=1)
      assert.ok(Number.isFinite(dx+dz)&&alignment>=0&&alignment<=1)
      count++
      if(Math.hypot(dx,dz)>.35){
        steep++
        if(alignment>.88)continuous++
      }
    })
    return {fraction:steep/count,aligned:continuous/Math.max(1,steep)}
  }
  assert.ok(survey('clark-crust').fraction<.001)
  const badlands=survey('fonts-wide'),scarp=survey('pinyon')
  assert.ok(badlands.fraction>.1&&scarp.fraction>.02)
  assert.ok(scarp.aligned>badlands.aligned+.2)
})

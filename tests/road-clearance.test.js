import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Texture,TextureLoader} from 'three'
import {roadClearance} from '../src/road-clearance.js'
import {writeTrailCoverage} from '../src/trail-coverage.js'
import {createDesert} from '../src/desert.js'
import highways from '../src/highways.json' with {type:'json'}
import tracks from '../src/dirt-paths.js'

test('paved and dirt clearances follow each route, including long diagonals and negative bins',()=>{
  const blocked=roadClearance()
  assert.equal(roadClearance(),blocked)
  for(const road of [...highways,...tracks]){
    const points=road.points,isRoad=highways.includes(road)
    const radius=(isRoad?road.name==='State Route 86'?6:4.85:3.4)+1.6
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i]
      const length=Math.hypot(u-x,v-z)
      for(let d=0;d<length;d+=29){
        for(const side of [radius-.01,.01-radius]){
          const a=x+((u-x)*d-(v-z)*side)/length
          const b=z+((v-z)*d+(u-x)*side)/length
          assert.ok(blocked(a,b,1.6),road.name)
        }
      }
    }
  }
  const simple=roadClearance([{points:[[-4200,-35],[5200,-35]]}],[])
  assert.equal(simple(-64,-29),false)
  assert.equal(simple(-64,-29,1.6),true)
  assert.equal(simple(-64,-28,1.6),false)
})

test('a distant plant cache never puts crowns or scree on SR 78, even without a local road raster',async t=>{
  t.mock.method(TextureLoader.prototype,'loadAsync',async()=>new Texture())
  const scene=new Scene()
  const surface=()=>({r:159,g:147,b:132,track:0})
  const desert=await createDesert(scene,(x,z)=>100+.28*(z+15700),surface,()=>0,()=>.52)
  t.after(()=>desert.dispose())
  // The longest straight crosses many boundaries of both the 512 m
  // driving texture and the 16 m plant cache.
  const main=highways.find(r=>r.name==='State Route 78').points
  let index=0,longest=0
  for(let i=1;i<main.length;i++){
    const length=Math.hypot(main[i][0]-main[i-1][0],main[i][1]-main[i-1][1])
    if(length>longest){longest=length;index=i}
  }
  assert.ok(longest>1200)
  const [x,z]=main[index-1], [a,b]=main[index]
  const theta=Math.atan2(b-z,a-x),u=Math.cos(theta),v=Math.sin(theta)
  let tested=0,near=0
  for(const d of [400,460,520,668,803,520]){
    desert.update(x+u*d,z+v*d,theta+Math.PI/2)
    scene.traverse(o=>{
      if(!o.isInstancedMesh||o.name.startsWith('Ground contact'))return
      const data=o.instanceMatrix.array
      for(let k=0;k<o.count*16;k+=16){
        const cross=Math.abs(u*(data[k+14]-z)-v*(data[k+12]-x))
        if(cross>14)continue
        const span=Math.max(Math.hypot(data[k],data[k+2]),Math.hypot(data[k+8],data[k+10]))
        assert.ok(cross-.62*span>3.95,o.name+' at '+cross)
        tested++
        if(cross<8)near++
      }
    })
  }
  t.diagnostic(tested+' roadside plants and stones, '+near+' within 8 m of centerline')
  assert.ok(near>30&&tested>100)
})

test('the aerial channel crosses page boundaries without gaps or changes to source color',()=>{
  const data=new Uint8ClampedArray(2048*2048*4)
  const paths=[{points:[[-4000, -2000],[4000,0]]},{points:[[0,-999],[0,-999],[0,-820]]}]
  for(const i of [-1,0]){
    data.fill(255)
    writeTrailCoverage(data,i,-1,paths)
    for(let x=0;x<2048;x++){
      const world=i*2048+x+.5,z=Math.floor(1048+world*.25)
      const k=4*(x+z*2048)
      assert.equal(data[k+3],0)
      assert.equal(data[k]+data[k+1]+data[k+2],765)
      if(Math.abs(world)>6)assert.equal(data[k+4*2048*5+3],255)
    }
    assert.equal(data[4*((i===0?0:2047)+1148*2048)+3],0)
  }
})

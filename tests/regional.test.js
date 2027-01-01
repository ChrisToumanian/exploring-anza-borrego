import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {regionalRock} from '../src/regional.js'
import {inspectionStart} from '../src/inspection.js'
import {unpack} from '../src/decode.js'

const empty={image:{data:new Float32Array(4),width:1,height:1}}
const url=file=>new URL('../public/land/'+file,import.meta.url)

test('regional scree retains overlap in both axes and reproduces a full rebuild',()=>{
  let calls=0,flat=false
  const terrain=(x,z)=>{
    calls++
    if(flat)return 200
    return 200+18*Math.sin(x*.041)+13*Math.cos(z*.052)+2*Math.sin((x-z)*.16)
  }
  const map=regionalRock(terrain,empty,false)
  const x=22976,z=640
  map.update(x,z)
  const original=map.texture.image.data.slice()
  const full=calls
  assert.ok(original.some(v=>v>.15))
  calls=0
  map.update(x+5,z-5)
  assert.equal(calls,0)
  const probe=()=>Array.from({length:80},(_,i)=>map.screeAt(x+i-36.2,z+i*.45-17,i%2))
  const samples=probe()
  assert.ok(samples.some(v=>v>0))
  for(const [dx,dz] of [[128,-128],[-128,-128],[-128,128],[128,128],[0,0]]){
    calls=0
    map.update(x+dx,z+dz)
    assert.ok(calls>0&&calls<full)
    assert.deepEqual(probe(),samples)
    const fresh=regionalRock(terrain,empty,false)
    fresh.update(x+dx,z+dz)
    assert.ok(map.texture.image.data.every((v,i)=>v===fresh.texture.image.data[i]))
  }
  calls=0
  map.update(x,z,1)
  assert.equal(calls,full)
  assert.ok(original.every((v,i)=>v===map.texture.image.data[i]))
  // Replacing a terrain page must invalidate the overlap even at rest.
  flat=true
  map.update(x,z,2)
  assert.ok(map.texture.image.data.every(v=>v===0))
})

const intervals=new Map(JSON.parse(readFileSync(url('index.json'))).map(([i,j,k])=>[i+'_'+j,k]))
for(const name of ['sinNombre','sandstone']){
  test(name+' has measured deposits around its approach and a clear trail',t=>{
    const pages=new Map()
    const height=(x,z)=>{
      const i=Math.floor(x/2048),j=Math.floor(z/2048),key=i+'_'+j
      const k=intervals.get(key),n=2048/k+1
      if(!pages.has(key))pages.set(key,unpack(inflateSync(readFileSync(url(key+'.bin'))),n))
      // Each 4 m lattice centre lands on a post in the 1 m and 2 m source grids.
      return pages.get(key)[(z-j*2048)/k*n+(x-i*2048)/k]
    }
    const {x,z}=inspectionStart(name)
    const map=regionalRock(height,empty,false)
    map.update(x,z)
    assert.equal(map.screeAt(x,z),0)
    assert.equal(map.screeAt(x,z,1),0)
    let active=0,peak=0,near=0
    for(let j=-25;j<=25;j++)for(let i=-25;i<=25;i++){
      const density=map.screeAt(x+i*4,z+j*4)
      assert.ok(density>=0&&density<=1)
      if(density>.1)active++
      if(i*i+j*j<=100&&density>.1)near++
      peak=Math.max(peak,density)
    }
    t.diagnostic(`${active} samples above 0.1, ${near} within 40 m, peak ${peak.toFixed(3)}`)
    assert.ok(active>100&&near>0&&peak>.25)
  })
}

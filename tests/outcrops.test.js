import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Scene,Mesh,MeshBasicMaterial,DoubleSide,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {shelves,readShelves,clearance} from '../src/shelves.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {inspectionStart} from '../src/inspection.js'
import {chase} from '../src/chase.js'
import {checkBurial} from './rock-checks.js'

const read=name=>readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url))
const dem=new Float32Array(3*gorgeSide*gorgeSide)
for(const i of [1,2])dem.set(unpack(inflateSync(read('gorge'+i)),gorgeSide),i*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const material=new MeshBasicMaterial({side:DoubleSide})
const stride=96**3*4
const data=(key,count=1)=>{
  const raw=inflateSync(read('cliffs/'+key))
  return readShelves(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),count)
}
const views=[
  ['elephant-north','elephantNorth',1,-2604,[[121,32896.12],[125,32897.34]]],
  ['west','west',-1,-2112,[[131,32719.16],[139,32716.41]]],
  ['nose','nose',-1,-1459,[[138,32568.14],[143,32566.58]]]
]

for(const [name,key,sign,z,samples] of views){
  const {blocks,floor,shelter}=data(name)
  const block=blocks[0]
  const start=inspectionStart(key)
  test(name+' returns inside the bank with open air beneath the surveyed lip',()=>{
    assert.deepEqual(floor,[])
    assert.equal(shelter.length,stride)
    assert.ok(shelter.some((v,i)=>i%4===0&&v>30))
    checkBurial(blocks,terrain)
    const mesh=new Mesh(block.geo,material)
    mesh.position.set(block.x,0,block.z)
    mesh.updateMatrixWorld()
    for(const [y,x] of samples){
      const ray=new Raycaster(new Vector3(start.x,y,z),new Vector3(sign,0,0))
      const hit=ray.intersectObject(mesh,false)[0]
      assert.ok(hit&&hit.face.normal.x*sign<0&&Math.abs(hit.point.x-x)<.28)
      assert.ok(y-terrain(hit.point.x,z)>.75)
    }
  })
  test(name+' leaves room for the camera and Defender under the overhang',()=>{
    const wall=clearance(block)
    // Drive near the wall while sweeping the fully elevated boom across it.
    const pose={...start,x:start.x+3*sign,view:{pitch:.385,distance:12}}
    const {state:s,step}=driver(pose,terrain,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,terrain,wall)
    const input={steer:0,throttle:0,reverse:0,brake:0,yaw:.019,pitch:0,zoom:0,looking:true}
    let nearest=Infinity
    for(let j=0;j<520;j++){
      if(j===295)input.throttle=.6
      step(1/120,input)
      follow(1/120,input)
      const {x,y,z}=camera.position
      nearest=Math.min(nearest,wall(x,y,z))
      assert.ok(y-terrain(x,z)>.57&&!s.airborne)
      assert.ok(Math.abs(s.pitch)<.12&&Math.abs(s.roll)<.12)
    }
    assert.ok(nearest>.26&&nearest<.35,'minimum camera gap '+nearest)
    assert.ok(Math.hypot(s.x-pose.x,s.z-pose.z)>7)
  })
}

for(const [primary,second,count,station,reversed] of [
  ['elephant','elephant-north',2,'elephantNorth',true],
  ['tower','nose',1,'nose',false]
]){
  test(primary+' and '+second+' keep a continuous sky volume regardless of arrival order',async t=>{
    const calls=new Map()
    t.mock.method(globalThis,'fetch',url=>new Promise(resolve=>calls.set(url.split('/').pop(),resolve)))
    const scene=new Scene(),uniforms={}
    const banks=shelves(scene,material,()=>assert.fail('floor change'),uniforms)
    const start=inspectionStart(station)
    const {shelfOrigin,shelfShade,shelfStrength}=uniforms
    const frames=[primary,second]
    if(reversed)frames.reverse()
    banks.update(start.x,start.z)
    for(const key of frames){
      const done=new Promise(resolve=>{
        function listener({child}){
          if(child.name!=='land/cliffs/'+key+'.bin '+(key===primary?count-1:0))return
          scene.removeEventListener('childadded',listener)
          resolve()
        }
        scene.addEventListener('childadded',listener)
      })
      calls.get(key+'.bin')(new Response(read('cliffs/'+key)))
      await done
      banks.update(start.x,start.z)
      assert.equal(shelfStrength.value,1)
    }
    const before=shelfShade.value
    const a=data(primary,count),b=data(second)
    assert.equal(before.image.depth,96*(count+1))
    assert.deepEqual(before.image.data.subarray(0,count*stride),a.shelter)
    assert.deepEqual(before.image.data.subarray(count*stride),b.shelter)
    const sites=[...a.blocks,...b.blocks]
    sites.forEach(({x,y,z},i)=>assert.deepEqual(shelfOrigin.value[i].toArray(),[x,y,z]))
    for(let i=0;i<=100;i++){
      const t=i/100,one=a.blocks[0],two=b.blocks[0]
      banks.update(one.x*(1-t)+two.x*t,one.z*(1-t)+two.z*t)
      assert.equal(shelfStrength.value,1)
      assert.equal(shelfShade.value,before)
    }
  })
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {deflateSync,inflateSync} from 'node:zlib'
import {Scene,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {shelves,readShelves,clearance} from '../src/shelves.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {inspectionStart} from '../src/inspection.js'
import {chase} from '../src/chase.js'
import {checkBurial} from './rock-checks.js'

const origin=[32604,148,-1449]
const raw=name=>readFileSync(new URL('../public/land/cliffs/'+name+'.bin',import.meta.url))
const stride=4*96**3
const bytes=inflateSync(raw('tower'))
const tower=readShelves(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),1)
const dem=new Float32Array(3*gorgeSide*gorgeSide)
const tile=readFileSync(new URL('../public/land/gorge2.bin',import.meta.url))
dem.set(unpack(inflateSync(tile),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const wall=clearance(tower.blocks[0])

test('the tower projects above the wash, with buried seams and an unchanged floor',()=>{
  assert.deepEqual(tower.floor,[])
  assert.equal(tower.shelter.length,stride)
  assert.ok(tower.shelter.some((v,i)=>i%4===0&&v>30))
  const {geo,x,y,z}=tower.blocks[0]
  assert.deepEqual([x,y,z],origin)
  assert.ok(geo.attributes.cavity.array.some(v=>v>50))
  checkBurial(tower.blocks,terrain)
  const mesh=new Mesh(geo,new MeshBasicMaterial())
  mesh.position.set(x,0,z)
  mesh.updateMatrixWorld()
  // Probe the lower face, projecting bed and upper tooth from the wash.
  const north=new Vector3(0,0,-1)
  for(const [east,altitude,front] of [[32604,144,-1445],[32602,153,-1447],[32604,162,-1446]]){
    const ray=new Raycaster(new Vector3(east,altitude,-1400),north)
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&Math.abs(hit.point.z-front)<1.5,'missing face at '+altitude)
    assert.ok(altitude-terrain(east,hit.point.z)>4)
    assert.ok(wall(...hit.point.toArray())<0)
  }
})

test('the camera clears the projecting tower during an orbit and departure',()=>{
  const {x,z,heading}=inspectionStart('closeTower')
  const start={x,z,heading}
  const {state,step}=driver(start,terrain,()=>({track:1}))
  const camera=new PerspectiveCamera(54,16/9,.14,48000)
  const follow=chase(camera,state,terrain,wall)
  const input={steer:0,throttle:0,reverse:0,brake:0,yaw:.019,pitch:0,zoom:0,looking:true}
  let nearest=Infinity
  for(let i=0;i<520;i++){
    if(i===295)input.throttle=.5
    step(1/120,input)
    follow(1/120,input)
    const {x,y,z}=camera.position
    nearest=Math.min(nearest,wall(x,y,z))
    assert.ok(y-terrain(x,z)>.57&&!state.airborne)
  }
  assert.ok(nearest>.26&&nearest<.35,'check lens clearance '+nearest)
  assert.ok(Math.hypot(state.x-start.x,state.z-start.z)>6)
})

test('the optional approach frames the tooth and returns to a driving view',()=>{
  const start=inspectionStart('tower')
  const {state,step}=driver(start,terrain,()=>({track:1}))
  const camera=new PerspectiveCamera(54,16/9,.14,48000)
  const follow=chase(camera,state,terrain,wall)
  const input={steer:0,throttle:0,reverse:0,brake:0,yaw:0,pitch:0,zoom:0,looking:false}
  follow(1/60,input)
  camera.updateMatrixWorld()
  const tooth=new Vector3(32604.29,163.53,-1446.68).project(camera)
  assert.ok(Math.abs(tooth.x)<.36&&tooth.y>.23&&tooth.y<.96)
  input.throttle=.7
  for(let i=0;i<410;i++){
    step(1/120,input)
    follow(1/120,input)
    assert.equal(state.airborne,false)
  }
  const forward=camera.getWorldDirection(new Vector3())
  assert.ok(forward.y<-.06&&forward.x<-.45)
  assert.ok(Math.hypot(state.x-start.x,state.z-start.z)>12)
})

// The smallest valid v6 site. A vertical triangle spans multiple metre
// cells, with independent cavity values and one 96³ sky volume.
function singleFace(){
  const buffer=new ArrayBuffer(32+18+6+stride+3)
  const data=new DataView(buffer)
  const header=[6,1,0,...origin,3,1]
  header.forEach((v,i)=>data.setInt32(i*4,v,true))
  const points=[-1000,0,0, 1000,0,0, 0,1250,0]
  points.forEach((v,i)=>data.setInt16(32+i*2,v,true))
  for(let i=0;i<3;i++)data.setUint16(50+2*i,i,true)
  data.setUint8(56,74)
  new Uint8Array(buffer,56+stride).set([0,128,255])
  return buffer
}

test('one tower decodes at 2 mm with no floor edits and has continuous face clearance',()=>{
  const buffer=singleFace()
  const {blocks,floor,shelter}=readShelves(buffer,1)
  assert.deepEqual(floor,[])
  assert.equal(blocks.length,1)
  const {x,y,z,geo}=blocks[0]
  assert.deepEqual([x,y,z],origin)
  assert.deepEqual([...geo.attributes.position.array],[-2,148,0, 2,148,0, 0,150.5,0])
  assert.equal(geo.attributes.cavity.getX(2),1)
  assert.equal(shelter.length,stride)
  assert.equal(shelter[0],74)
  const distance=clearance(blocks[0])
  assert.ok(distance(x,y+1,z)<0)
  assert.ok(distance(x,y+1,z+.5)>.3)
  assert.equal(distance(x,y+4,z),Infinity)
  assert.throws(()=>readShelves(buffer,3),/header/)
  assert.throws(()=>readShelves(buffer.slice(0,-1),1))
  for(const [offset,value] of [[0,5],[4,3],[8,1]]){
    const invalid=buffer.slice(0)
    new DataView(invalid).setUint32(offset,value,true)
    assert.throws(()=>readShelves(invalid,1),/header/)
  }
})

test('the tower prefetches before visibility and swaps sky volumes only at zero strength',async t=>{
  const pending=new Map()
  t.mock.method(globalThis,'fetch',url=>new Promise(resolve=>pending.set(url.split('/').pop(),resolve)))
  const scene=new Scene(),uniforms={}
  let restored=0
  const banks=shelves(scene,new MeshBasicMaterial(),edits=>{restored+=edits.length},uniforms)
  const {shelfOrigin,shelfZone,shelfShade,shelfStrength}=uniforms
  const [x,y,z]=origin
  async function deliver(name,bytes,last){
    const done=new Promise(resolve=>{
      const added=({child})=>{
        if(child.name!=='land/cliffs/'+name+' '+last)return
        scene.removeEventListener('childadded',added)
        resolve()
      }
      scene.addEventListener('childadded',added)
    })
    pending.get(name)(new Response(bytes))
    await done
  }
  banks.update(x-695,z)
  assert.equal(pending.has('tower.bin'),false)
  banks.update(x-693,z)
  assert.ok(pending.has('tower.bin'))
  await deliver('tower.bin',deflateSync(new Uint8Array(singleFace())),0)
  banks.update(x-693,z)
  const mesh=scene.getObjectByName('land/cliffs/tower.bin 0')
  assert.equal(mesh.visible,false)
  banks.update(x,z)
  assert.equal(mesh.visible,true)
  assert.ok(banks.distance(x,y+1,z)<0)
  assert.equal(restored,0)
  const tower=shelfShade.value
  assert.equal(tower.image.depth,96)
  assert.equal(tower.image.data[0],74)
  assert.deepEqual(shelfOrigin.value[0].toArray(),origin)
  assert.deepEqual(shelfZone.value.toArray(),[x,z,56,1])
  assert.equal(shelfStrength.value,1)
  // A later response still restores the southern floor while we remain
  // at the tower, without replacing the nearer texture.
  await deliver('shelves.bin',raw('shelves'),3)
  banks.update(x,z)
  assert.ok(restored>0)
  assert.equal(shelfShade.value,tower)
  const length=Math.hypot(32630-x,-1170-z)
  function move(m){
    const f=.5+m/length
    banks.update(x+(32630-x)*f,z+(-1170-z)*f)
    return shelfStrength.value
  }
  assert.equal(move(-60),1)
  assert.ok(Math.abs(move(-25)-.5)<1e-8)
  assert.ok(move(-.1)<.0001)
  assert.equal(shelfShade.value,tower)
  assert.equal(move(0),0)
  assert.ok(move(.1)<.0001)
  assert.equal(shelfShade.value.image.depth,384)
  assert.ok(Math.abs(move(25)-.5)<1e-8)
  assert.equal(move(60),1)
  assert.ok(banks.distance(x,y+1,z)<0)
  assert.equal(move(-60),1)
  assert.equal(shelfShade.value,tower)
})

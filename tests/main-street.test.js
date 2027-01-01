import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {inspectionStart} from '../src/inspection.js'
import {mainStreet} from '../src/main-street.js'
import roads from '../src/roads.json' with {type:'json'}

const X=29166.14,Z=-18294.68
const raw=inflateSync(readFileSync(new URL('../public/land/14_-9.bin',import.meta.url)))
const n=Math.sqrt(raw.length/2),data=unpack(raw,n)
function height(x,z){
  const u=(x/2048-14)*(n-1),v=(z/2048+9)*(n-1)
  const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b,k=b*n+a
  return (1-t)*(data[k]*(1-s)+data[k+1]*s)+t*(data[k+n]*(1-s)+data[k+n+1]*s)
}

function facility(t){
  const scene=new THREE.Scene(),letters=[]
  const old=globalThis.document
  const ctx={fillRect(){},strokeRect(){},fillText(s){letters.push(s)},save(){},restore(){},translate(){},
    beginPath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const update=mainStreet(scene,height)
  update.atlas=new THREE.Texture()
  const floor=(x,z)=>Math.max(height(x,z),update.rockAt(x,z))
  return {scene,update,floor,letters}
}

test('three ramadas follow the D24 roof pitch while camera and tyre support stay separate',t=>{
  const {update,scene,floor,letters}=facility(t)
  update(X,Z)
  scene.updateMatrixWorld()
  const group=scene.children[0]
  assert.ok(letters.includes('MAIN STREET')&&letters.includes('RESTROOMS'))
  assert.equal(group.children.length,5)
  let triangles=0
  for(const mesh of group.children){
    const {normal,position}=mesh.geometry.attributes
    triangles+=mesh.geometry.index.count/3*(mesh.count??1)
    assert.ok(position.array.every(Number.isFinite))
    for(let j=0;j<normal.count;j++)assert.ok(Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))>.99)
  }
  t.diagnostic(triangles+' triangles')
  assert.ok(triangles<39000)
  const ramadas=group.getObjectByName('Main Street structures')
  for(const angle of [22,55,90,135,159,201,233])for(const r of [10.6,13.5,17.1]){
    const x=X+r*Math.cos(angle*Math.PI/180),z=Z+r*Math.sin(angle*Math.PI/180)
    const ray=new THREE.Raycaster(new THREE.Vector3(x,110,z),new THREE.Vector3(0,-1,0))
    const [hit]=ray.intersectObject(ramadas,false)
    assert.ok(Math.abs(hit.point.y-(95.091-.1558*r))<.056)
    assert.ok(update.wallDistance(x,hit.point.y,z)<.15)
    assert.ok(floor(x,z)<hit.point.y-.08)
  }
  for(const [x,z] of [[X+5,Z-8],[X+28,Z-4],[X-7,Z-37]])assert.deepEqual(update.arrival(x,z),[x,z])
  assert.ok(update.exclude(X,Z)&&update.exclude(X+40,Z+5))
  assert.ok(!update.exclude(X+130,Z))
})

test('the plaza inspection frames all three shelters without the nearby service roof',t=>{
  const {update,floor}=facility(t)
  const start=inspectionStart('plaza')
  update(start.x,start.z)
  assert.deepEqual(update.arrival(start.x,start.z,start.heading),[start.x,start.z])
  const {state:s,step}=driver(start,floor,()=>({track:1}))
  const local=(u,y,v)=>new THREE.Vector3(X+u,y,Z+v)
  // Include the sloping eaves beyond the collision footprint.
  const roof=new THREE.Box3(local(33,91,.7),local(46,93,11.5))
  for(const aspect of [4/3,16/9,21/9]){
    const camera=new THREE.PerspectiveCamera(54,aspect,.14,48000)
    chase(camera,s,floor,update.wallDistance)(1/60,{yaw:0,pitch:0,zoom:0})
    camera.updateMatrixWorld()
    const clip=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const frame=new THREE.Frustum().setFromProjectionMatrix(clip)
    assert.ok(!frame.intersectsBox(roof))
    for(const angle of [23,115,220]){
      const t=angle*Math.PI/180
      assert.ok(frame.containsPoint(local(11*Math.cos(t),93.38,11*Math.sin(t))))
    }
  }
  for(let i=0;i<360;i++)step(1/120,{steer:0,throttle:.56,brake:0,reverse:0})
  assert.ok(Math.hypot(start.x-s.x,start.z-s.z)>10&&!s.overturned)
})

test('the real driver clears the east gate both ways and stops before the fence and service block',t=>{
  const {update,floor}=facility(t)
  update(X,Z)
  function run(u,v,heading){
    const sim=driver({x:X+u,z:Z+v,heading},floor,()=>({track:1}))
    for(let i=0;i<470;i++)sim.step(1/120,{throttle:.61,brake:0,reverse:0,steer:0})
    return sim.state
  }
  assert.ok(run(46,-4,-Math.PI/2).x<X+22)
  assert.ok(run(5,-4,Math.PI/2).x>X+29)
  const north=run(0,-14,0)
  assert.ok(north.z>Z-24&&north.z<Z-23&&Math.abs(north.speed)<.1)
  const block=run(39.6,-13,Math.PI)
  assert.ok(block.z<Z+.4&&Math.abs(block.speed)<.1)
  for(const [u,v] of [[39.6,6],[14,7],[0,0],[0,-25.6],[95.8,24.8]]){
    const first=update.arrival(X+u,Z+v,.4)
    assert.ok(Math.hypot(first[0]-X-u,first[1]-Z-v)>.08)
    assert.deepEqual(update.arrival(...first,.4),first)
  }
})

test('Main Street stays unobstructed and leaving the site releases only local geometry',t=>{
  const {scene,update,floor}=facility(t)
  let disposed=false,atlasDisposed=false
  update.atlas.addEventListener('dispose',()=>{atlasDisposed=true})
  update(X,Z)
  const group=scene.children[0]
  const road=roads.find(r=>r.name==='Main Street'&&r.points.some(([x,z])=>Math.abs(x-X)<150&&Math.abs(z-Z)<120))
  assert.ok(road)
  for(let i=1;i<road.points.length;i++){
    const [x,z]=road.points[i-1],[a,b]=road.points[i]
    if(Math.min(z,b)>Z+40||Math.max(z,b)<Z-40)continue
    for(let j=0;j<=512;j++)for(const offset of [-4,0,4]){
      const u=x+(a-x)*j/512+offset,v=z+(b-z)*j/512
      assert.equal(floor(u,v),height(u,v))
    }
  }
  group.children[0].geometry.addEventListener('dispose',()=>{disposed=true})
  update(X+1,Z)
  assert.equal(group,scene.children[0])
  update(X,Z,true)
  assert.ok(disposed&&!atlasDisposed)
  update(32573,-1431)
  assert.equal(scene.children.length,0)
  assert.equal(update.rockAt(X,Z),-Infinity)
  assert.equal(update.wallDistance(X,89,Z),Infinity)
  assert.ok(!atlasDisposed)
})

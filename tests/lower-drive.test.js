import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {MathUtils,PerspectiveCamera,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {buildFold,collisionHeight} from '../src/fold.js'
import {startAtFold} from '../src/fold-data.js'
import {slabSurface} from '../src/slab.js'
import {readShelves,applyFloor,clearance} from '../src/shelves.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'
import {driver,clamp} from '../src/drive.js'
import {rigDefender} from '../src/defender.js'
import {chase} from '../src/chase.js'
import roads from '../src/roads.json' with {type:'json'}

const {abs,hypot,max,min}=Math
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url))
const bytes=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
const heights=new Float32Array(3*gorgeSide*gorgeSide)
// All three lines and the soil stencil stay inside the southern survey.
heights.set(unpack(inflateSync(read('land/gorge2.bin')),gorgeSide),2*gorgeSide*gorgeSide)
const fold=buildFold(bytes(read('materials/anticline.bin')))
const slab=slabSurface()
const walls=[fold.wallDistance]
for(const [name,n] of [['shelves',4],['tower',1],['nose',1]]){
  const {floor,blocks}=readShelves(bytes(inflateSync(read('land/cliffs/'+name+'.bin'))),n)
  applyFloor(heights,floor)
  walls.push(...blocks.map(clearance))
}
function wallDistance(x,y,z){
  let distance=Infinity
  for(const check of walls)distance=min(distance,check(x,y,z))
  return distance
}
const terrain=(x,z)=>gorgeHeight(heights,x,z,0)
const ground=(x,z)=>max(terrain(x,z),slab.heightAt(x,z))
const collision=collisionHeight(ground,fold.contact)
const tracks=trails()
const surfaceAt=(x,z)=>({track:tracks.mask(x,z)})
const soilAt=createSoil(terrain,tracks)

// The trail is a station reference. Positive offsets are to the driver's
// right. That bank narrows to the trail at the fold and the southern ledges.
const trail=roads.find(r=>r.name==='Fish Creek Wash').points
const points=[[startAtFold.x,startAtFold.z],...trail.slice(545,584).reverse()]
const segment=(a,b)=>hypot(b[0]-a[0],b[1]-a[1])
const length=points.slice(1).reduce((d,p,i)=>d+segment(points[i],p),0)
function at(path,i,d){
  while(i<path.length){
    const a=path[i-1],b=path[i],len=segment(a,b)
    if(d<=len||i===path.length-1){
      const u=d/len
      return [a[0]*(1-u)+b[0]*u,a[1]*(1-u)+b[1]*u]
    }
    d-=len
    i++
  }
}
function station(t,offset=0){
  const [x,z]=at(points,1,t)
  const lo=at(points,1,max(0,t-4)),hi=at(points,1,min(length,t+4))
  const scale=offset/segment(lo,hi)
  return [x-(hi[1]-lo[1])*scale,z+(hi[0]-lo[0])*scale]
}
function route(offsets){
  const path=[]
  let i=1
  for(let t=0;t<length;t+=4){
    while(i<offsets.length-1&&t>offsets[i][0])i++
    const [start,a]=offsets[i-1],[end,b]=offsets[i]
    const offset=a+(b-a)*MathUtils.smoothstep(t,start,end)
    path.push(station(t,offset))
  }
  path.push(points.at(-1))
  return path
}

// Check the actual rotating tyre vertices at the three cross-axle ridges.
// The road height already includes the shelf floor adjustment. Sand depth
// must be subtracted separately for each wheel.
async function contactProbe(){
  const loader=new GLTFLoader()
  loader.register(()=>({name:'NodeTexture',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(bytes(read('defender/1997.glb')),'')
  const {root,update}=rigDefender(scene,ground)
  const tyres=['FL','FR','RL','RR'].map(name=>root.getObjectByName(name).children[0].children
    .find(m=>m.material.name.startsWith('RAM_1500TRX')))
  const point=new Vector3()
  return s=>{
    root.position.set(s.x,s.y,s.z)
    root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ')
    update({...s,dt:1/60})
    if(min(hypot(s.x-32600,s.z+1138),hypot(s.x-32490,s.z+1111),hypot(s.x-32334,s.z+985))>7.5)return
    root.updateMatrixWorld(true)
    let worst=0
    for(const [i,tyre] of tyres.entries()){
      const p=tyre.geometry.attributes.position
      let gap=Infinity
      for(let j=0;j<p.count;j++){
        point.fromBufferAttribute(p,j).applyMatrix4(tyre.matrixWorld)
        gap=min(gap,point.y-ground(point.x,point.z)+s.sink[i])
      }
      worst=max(worst,abs(gap))
    }
    return worst
  }
}

test('the mapped line crosses a side slope above the wash and narrows beside the fold',()=>{
  assert.ok(ground(...station(60,2.5))-ground(...station(60))>3)
  const a=station(204),b=station(212)
  const heading=Math.atan2(b[0]-a[0],a[1]-b[1])
  const pose=offset=>{
    const [x,z]=station(208,offset)
    tracks.update(x,z)
    return driver({x,z,heading},collision,surfaceAt,soilAt,tracks.pavement).state
  }
  const bank=pose(0),floor=pose(-12)
  assert.equal(tracks.mask(bank.x,bank.z),1)
  assert.equal(tracks.mask(floor.x,floor.z),0)
  assert.ok(bank.y-floor.y>.7)
  assert.ok(bank.roll>.27&&abs(floor.roll)<.03)
})

const runs={
  centre:[[0,0],[length,0]],
  left:[[0,0],[28,-2.6],[830,-2.6],[length,0]],
  right:[[0,0],[22,1.7],[43,-.5],[66,-.5],[90,2.6],[348,2.6],[372,.75],[404,.75],[432,2.6],[843,2.6],[871,0]]
}

for(const [name,offsets] of Object.entries(runs)){
  test('lower Fish Creek, '+name+' line reaches Wind Caves with tyre and camera clearance',async t=>{
    const path=route(offsets)
    tracks.update(startAtFold.x,startAtFold.z)
    const {state:s,step}=driver(startAtFold,collision,surfaceAt,soilAt,tracks.pavement)
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,ground,wallDistance)
    const contact=await contactProbe()
    let i=1,worst=0,frames=0,changes=0,slow=Infinity,fast=0
    // Test-only pursuit controller at 9 m/s. The actual trail and terrain
    // masks drive grip and soft sand even when the run leaves the line.
    for(let tick=0;tick<120*110;tick++){
      const a=path[i-1],b=path[i],len=segment(a,b)
      const dx=b[0]-a[0],dz=b[1]-a[1]
      const along=((s.x-a[0])*dx+(s.z-a[1])*dz)/len
      if(along>len-.01){
        if(++i===path.length)break
        tick--
        continue
      }
      assert.ok(abs((s.x-a[0])*dz-(s.z-a[1])*dx)/len<1)
      const [x,z]=at(path,i,along+clamp(s.speed*.67,4.1,8))
      const steer=clamp(1.85*Math.sin(Math.atan2(x-s.x,s.z-z)-s.heading),-1,1)
      const c={steer,throttle:clamp((9-s.speed)*.55+.21,0,1),brake:0,reverse:0,yaw:0,pitch:0,zoom:0}
      if(!(tick%2))tracks.update(s.x,s.z)
      const before=s.gear
      step(1/120,c)
      if(s.gear!==before)changes++
      if(tick>=360){
        slow=min(slow,s.speed)
        fast=max(fast,s.speed)
      }
      assert.ok(tick<360||s.speed>8,'unexpected slowdown near '+[s.x,s.z])
      assert.ok(!s.airborne&&abs(s.roll)<.34&&abs(s.pitch)<.18)
      if(tick%2)continue
      follow(1/60,c)
      const eye=camera.position
      assert.ok(eye.y-ground(eye.x,eye.z)>.58&&wallDistance(eye.x,eye.y,eye.z)>.27)
      const gap=contact(s)
      if(gap===undefined)continue
      frames++
      worst=max(worst,gap)
    }
    assert.equal(i,path.length)
    t.diagnostic(`${changes} shift(s), ${slow.toFixed(2)}–${fast.toFixed(2)} m/s, ${(worst*1000).toFixed(2)} mm tread error`)
    assert.equal(changes,1)
    assert.equal(s.gear,2)
    assert.ok(hypot(s.x-32349.15,s.z+893.52)<1)
    assert.ok(frames>100)
    assert.ok(worst<.018,'largest ground-to-tread error was '+worst+' m')
  })
}

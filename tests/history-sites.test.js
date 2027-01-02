import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {PerspectiveCamera,Raycaster,Scene,Texture,Vector3} from 'three'
import {historySites} from '../src/history-sites.js'
import {unpack} from '../src/decode.js'
import {constrain} from '../src/boundary.js'
import {trails} from '../src/trails.js'
import {arrival} from '../src/destinations.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'

const tiles=new Map()
function ground(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),key=i+'_'+j
  if(!tiles.has(key)){
    const bytes=inflateSync(readFileSync(new URL('../public/land/'+key+'.bin',import.meta.url)))
    const n=Math.sqrt(bytes.length/2)
    tiles.set(key,{n,h:unpack(bytes,n)})
  }
  const {n,h}=tiles.get(key)
  const a=(x/2048-i)*(n-1),b=(z/2048-j)*(n-1),u=Math.floor(a),v=Math.floor(b)
  const k=u+v*n,s=a-u,t=b-v
  return (1-t)*((1-s)*h[k]+s*h[k+1])+t*((1-s)*h[k+n]+s*h[k+n+1])
}

function fixture(t,terrain=ground){
  const labels=[],scene=new Scene(),old=globalThis.document
  const ctx={fillRect(){},strokeRect(){},fillText(s){labels.push(s)}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const update=historySites(scene,terrain)
  update.grain=new Texture()
  t.after(()=>{
    update.dispose()
    if(old)globalThis.document=old
    else delete globalThis.document
  })
  return {scene,update,labels}
}

function clearance(update,x,z,heading){
  assert.equal(constrain(x,z).blocked,false)
  const c=Math.cos(heading),s=Math.sin(heading)
  for(let a=-15;a<=15;a++)for(let b=-28;b<=28;b++){
    assert.equal(update.heightAt(x+.1*(a*c+b*s),z+.1*(a*s-b*c)),-Infinity)
  }
}

test('the three historical arrivals frame their landmarks from clear vehicle footprints',t=>{
  const {scene,update}=fixture(t)
  const height=(x,z)=>Math.max(ground(x,z),update.heightAt(x,z))
  for(const [id,sign] of [['box','Box Canyon • State Landmark 472'],['ghost','Marshal South Home trail sign'],['yaquitepec']]){
    const pose=arrival(id)
    update(pose.x,pose.z)
    clearance(update,pose.x,pose.z,pose.heading)
    const {state}=driver(pose,height,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    chase(camera,state,height)(1/60,{yaw:0,pitch:0,zoom:0})
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    const p=camera.position
    assert.ok(p.y>height(p.x,p.z)+.6,id)
    const target=sign?scene.getObjectByName(sign).getWorldPosition(new Vector3()):
      new Vector3(7336,ground(7336,-1571)+1.45,-1571)
    const screen=target.clone().project(camera)
    assert.ok(Math.abs(screen.x)<.75&&Math.abs(screen.y)<.75&&screen.z<1,id)
    if(sign){
      const ray=new Raycaster(p,target.sub(p).normalize())
      assert.equal(ray.intersectObjects(scene.children,true)[0]?.object.name,sign)
    }
  }
})

// USGS 11SNS552653, dx,dz above (2043, -3099), elevation in metres.
// All returns higher than 774.67 within 1.22 m of the marker centre.
const cap=[
  [-6.70,-3.52,774.90],[-5.96,-3.72,774.81],[-6.33,-3.32,774.85],[-6.69,-2.93,774.92],
  [-5.81,-3.11,774.82],[-6.19,-2.70,774.85],[-6.53,-2.33,774.95],[-5.63,-2.57,774.77],
  [-6.39,-3.46,774.84],[-5.88,-3.65,774.81],[-6.22,-2.63,774.87],[-5.75,-2.80,774.81],
  [-5.56,-2.48,774.84],[-6.03,-2.33,774.84],[-6.51,-2.17,774.86],[-5.56,-3.10,774.86],
  [-6.05,-2.94,774.87],[-6.54,-2.78,774.90],[-5.97,-3.76,774.83],[-6.43,-3.61,774.84],
  [-5.90,-2.30,774.84],[-5.56,-2.66,774.77],[-6.45,-2.75,774.87],[-6.12,-3.10,774.89],
  [-5.77,-3.47,774.87],[-6.48,-3.76,774.83],[-6.71,-3.80,774.69],[-6.27,-3.97,774.88],
  [-6.48,-3.38,774.86],[-6.01,-3.56,774.89],[-6.62,-2.64,774.71],[-6.15,-2.82,774.86],
  [-5.65,-3.02,774.95],[-6.41,-3.90,774.92],[-6.74,-3.54,774.73],[-5.95,-3.49,774.87],
  [-6.31,-3.10,774.87],[-6.63,-2.75,774.73],[-5.78,-2.85,774.93],[-6.15,-2.45,774.86],
]

test('Box Canyon fits the surveyed crown, faces the turnout and leaves S2 clear',t=>{
  const {scene,update,labels}=fixture(t)
  const x=2036.84,z=-3102.04
  update(x,z)
  scene.updateMatrixWorld()
  const error=cap.map(([u,v,y])=>Math.abs(update.heightAt(2043+u,-3099+v)-y)).sort((a,b)=>a-b)
  assert.ok(error[20]<.065 && error[37]<.16 && error[39]<.2)
  const plate=scene.getObjectByName('Box Canyon • State Landmark 472')
  assert.ok(labels.includes('BOX CANYON'))
  assert.ok(update.exclude(x,z))
  const from=new Vector3(2044.3,775,-3103)
  for(const u of [-.51,0,.51])for(const v of [-.36,0,.36]){
    const p=plate.localToWorld(new Vector3(u,v,0))
    const ray=new Raycaster(from,p.sub(from).normalize())
    assert.equal(ray.intersectObjects(scene.children,true)[0]?.object,plate)
  }
  clearance(update,2044.3,-3103,-1.698)
  clearance(update,2041.8,-3114.2,-2.75)
  const road=trails()
  road.update(x,z)
  const points=scene.getObjectByName('Box Canyon masonry').geometry.attributes.position
  for(let k=0;k<points.count;k+=3){
    assert.equal(road.mask(points.getX(k)+x,points.getZ(k)+z),0)
  }
  assert.equal(scene.children.length,1)
  assert.ok(scene.children[0].children.length<=3)
})

test('the trailhead stays open and the separate adobe ruins have a doorway and hollow cistern',t=>{
  const {scene,update,labels}=fixture(t)
  update(6996.5,-1834.6)
  assert.ok(labels.includes('Marshal South Home'))
  assert.ok(!scene.getObjectByName('Yaquitepec'))
  clearance(update,6996.5,-1834.6,-2.69)
  const x=7336,z=-1571
  update(x,z)
  const house=scene.getObjectByName('Yaquitepec')
  assert.equal(scene.children.length,1)
  assert.equal(house.children.length,2)
  assert.ok(house.children.reduce((n,m)=>n+m.geometry.index.count/3,0)<18000)
  const at=(u,v)=>update.heightAt(x+u,z+v)
  assert.equal(at(0,0),-Infinity,'the lintel does not lift wheels')
  for(const sign of [-1,1]){
    assert.ok(at(sign*.7,sign*.27)>ground(x,z)+.68)
  }
  assert.ok(at(-6.5,5.12)-at(-6.5,4.4)>.38)
  assert.ok(update.exclude(x-6.5,z+4.4))
  clearance(update,7334,-1562,.219)
  clearance(update,7336,-1561,0)
})

test('changing ground, leaving and revisiting reseat the same masonry without disposing shared grain',t=>{
  let dy=0
  const {scene,update}=fixture(t,(x,z)=>ground(x,z)+dy)
  const x=2036.84,z=-3102.04
  let shared=0,removed=0
  update.grain.addEventListener('dispose',()=>shared++)
  update(x,z)
  const base=update.heightAt(x,z)
  const mesh=scene.getObjectByName('Box Canyon masonry')
  mesh.geometry.addEventListener('dispose',()=>removed++)
  const original=mesh.geometry.attributes.position.array.slice()
  update(x+1,z)
  assert.equal(removed,0)
  dy=4
  update(x,z,true)
  assert.equal(removed,1)
  assert.ok(Math.abs(update.heightAt(x,z)-base-4)<.0001)
  update(0,0)
  assert.equal(scene.children.length,0)
  assert.equal(update.heightAt(x,z),-Infinity)
  dy=0
  update(x,z)
  assert.deepEqual(scene.getObjectByName('Box Canyon masonry').geometry.attributes.position.array,original)
  update.dispose()
  assert.equal(shared,0)
  assert.equal(update.heightAt(x,z),-Infinity)
})

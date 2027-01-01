import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {readShelves,clearance} from '../src/shelves.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {inspectionStart} from '../src/inspection.js'
import {checkBurial} from './rock-checks.js'

const unpackFile=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const raw=unpackFile('cliffs/lower-reach')
const {blocks,floor,shelter}=readShelves(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),1)
const block=blocks[0]
const wall=clearance(block)
const mesh=new Mesh(block.geo,new MeshBasicMaterial())
mesh.position.set(block.x,0,block.z)
mesh.updateMatrixWorld()
const dem=new Float32Array(3*gorgeSide*gorgeSide)
dem.set(unpack(unpackFile('gorge2'),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)

test('the lower reach preserves its surveyed floor and buries the entire perimeter',()=>{
  assert.deepEqual([...new Int32Array(raw.buffer,raw.byteOffset,3)],[6,1,0])
  assert.deepEqual(floor,[])
  assert.deepEqual([block.x,block.y,block.z],[32442,157,-786])
  assert.equal(shelter.length,4*96**3)
  assert.ok(shelter.some((v,i)=>i%4===0&&v>30))
  assert.ok(block.geo.attributes.cavity.array.some(v=>v>50))
  checkBurial(blocks,terrain,4.004)
})

test('the two sides and crown meet repeated USGS returns on the Wind Caves bend',()=>{
  // XYZ are field observations on tile 11SNS582650. Probe the lower tip,
  // projecting southern ledge, eastern flank and top from outside the rock.
  for(const [x,y,z,axis] of [
    [32444.75,149.64,-781.52,'x'],
    [32442.89,156.90,-780.14,'z'],
    [32444.06,162.09,-781.77,'x'],
    [32443.22,167.09,-787.10,'x'],
    [32442.44,167.96,-788.28,'y']
  ]){
    const target=new Vector3(x,y,z)
    const outward=new Vector3()
    outward[axis]=1
    const ray=new Raycaster(target.clone().addScaledVector(outward,15),outward.clone().negate())
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&hit.point.distanceTo(target)<.2,'missed survey return at '+target.toArray())
    assert.ok(hit.face.normal.dot(outward)>0)
    assert.ok(hit.point.y-terrain(hit.point.x,hit.point.z)>3)
    assert.ok(wall(...hit.point.toArray())<0)
  }
})

test('the western shoulder continues around the bend beyond the original edge',()=>{
  // D24 single returns with support from another flight strip. Cast from
  // the west at two different heights on both sides of the shallow rib.
  for(const [x,y,z] of [
    [32430.45,151.31,-788.90],
    [32432.75,156.98,-790.37],
    [32432.12,152.04,-785.62],
    [32433.57,156.65,-787.84],
    [32435.06,156.88,-784.44]
  ]){
    const ray=new Raycaster(new Vector3(x-15,y,z),new Vector3(1,0,0))
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&Math.abs(hit.point.x-x)<.15,'missing west-facing return at '+[x,y,z])
    assert.ok(hit.face.normal.x<0&&y-terrain(hit.point.x,z)>1.5)
    assert.ok(wall(...hit.point.toArray())<0)
  }
})

test('the measured wash extends below the projecting tip',()=>{
  const x=32444.4,z=-781.5,y=terrain(x,z)
  assert.ok(Math.abs(y-145.7)<.15)
  const ray=dir=>new Raycaster(new Vector3(x,dir>0?y:174,z),new Vector3(0,dir,0))
  const under=ray(1).intersectObject(mesh,false)[0]
  const top=ray(-1).intersectObject(mesh,false)[0]
  assert.ok(under&&under.face.normal.y<0&&under.point.y-y>2.35)
  assert.ok(top&&top.face.normal.y>0&&top.point.y-under.point.y>4)
  assert.ok(wall(x,y+2.35,z)>.26)
})

test('both inspection views see the measured ledge above the wash',()=>{
  const ledge=new Vector3(32442.89,156.90,-780.14)
  for(const key of ['lower','tip']){
    const {state}=driver(inspectionStart(key),terrain,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,state,terrain,wall)
    follow(1/60,{yaw:0,pitch:0,zoom:0,looking:false})
    camera.updateMatrixWorld()
    const ndc=ledge.clone().project(camera)
    assert.ok(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1&&Math.abs(ndc.z)<1,key+' ledge outside frame')
    const ray=new Raycaster(camera.position,ledge.clone().sub(camera.position).normalize())
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&hit.point.distanceTo(ledge)<.2,key+' ledge occluded by rock')
    for(let i=0;i<=100;i++){
      const {x,y,z}=camera.position.clone().lerp(ledge,i/100)
      assert.ok(y-terrain(x,z)>.5,key+' ledge occluded by terrain')
    }
  }
})

test('the camera retracts around the bend while the Defender can drive either way',()=>{
  // Independently start on the mapped track, 12 m from the surveyed tip.
  // Orbit while parked, then accelerate with the boom still rotating.
  for(const sign of [-1,1]){
    const start={x:32435.76,z:-773.44,heading:Math.atan2(.8*sign,-.6*sign),view:{pitch:.38,distance:12}}
    const {state:s,step}=driver(start,terrain,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,terrain,wall)
    const input={steer:0,throttle:0,reverse:0,brake:0,yaw:.019,pitch:0,zoom:0,looking:true}
    let nearest=Infinity
    for(let i=0;i<520;i++){
      if(i===295)input.throttle=.6
      step(1/120,input)
      follow(1/120,input)
      const {x,y,z}=camera.position
      nearest=Math.min(nearest,wall(x,y,z))
      assert.ok(y-terrain(x,z)>.57)
      assert.ok(!s.airborne&&Math.abs(s.pitch)<.12&&Math.abs(s.roll)<.12)
    }
    assert.ok(nearest>.26&&nearest<.35,'minimum boom clearance '+nearest)
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>7)
  }
})

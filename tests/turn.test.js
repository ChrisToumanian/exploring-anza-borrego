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

const data=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const raw=data('cliffs/turn')
const {blocks,floor,shelter}=readShelves(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),1)
const block=blocks[0]
const wall=clearance(block)
const mesh=new Mesh(block.geo,new MeshBasicMaterial())
mesh.position.set(block.x,0,block.z)
mesh.updateMatrixWorld()
const tile=new Float32Array(3*gorgeSide*gorgeSide)
tile.set(unpack(data('gorge1'),gorgeSide),gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(tile,x,z,0)
const intoWall=new Vector3(12/13,0,5/13)
const lens=()=>new PerspectiveCamera(54,16/9,.14,48000)
const idle={steer:0,throttle:0,brake:0,reverse:0,yaw:0,pitch:0,zoom:0,looking:false}

test('the Fish Creek turn keeps the native floor and has a buried, shaded perimeter',()=>{
  assert.deepEqual([...new Int32Array(raw.buffer,raw.byteOffset,3)],[6,1,0])
  assert.equal(blocks.length,1)
  assert.deepEqual(floor,[])
  assert.deepEqual([block.x,block.y,block.z],[33166,124,-2949])
  assert.equal(shelter.length,4*96**3)
  assert.ok(shelter.some((v,i)=>i%4===0&&v>30))
  assert.ok(block.geo.attributes.cavity.array.some(v=>v>50))
  checkBurial(blocks,terrain,4.004)
})

test('east bank lip and both flanks reach independent D24 observations',()=>{
  // Single returns repeated by another strip within 60 cm on 11SNS583652.
  // Project each ray along the same horizontal axis used in the scan fit.
  for(const xyz of [
    [33159.07,115.27,-2943.07],
    [33160.12,115.67,-2950.08],
    [33159.61,116.43,-2953.99],
    [33159.29,116.40,-2955.93],
    [33159.87,115.81,-2957.88],
    [33160.56,115.90,-2958.46],
    [33161.07,116.74,-2959.06],
    [33162.65,115.25,-2961.56],
    [33163.87,114.85,-2962.26]
  ]){
    const target=new Vector3(...xyz)
    const ray=new Raycaster(target.clone().addScaledVector(intoWall,-12),intoWall)
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&hit.point.distanceTo(target)<.14,'lost lip at '+xyz)
    assert.ok(hit.face.normal.dot(intoWall)<0)
    assert.ok(hit.point.y-terrain(hit.point.x,hit.point.z)>2.4)
    assert.ok(wall(...hit.point.toArray())<0)
  }
})

test('the ledge swings over the wash, then recedes, with room under the projection',()=>{
  const depth=y=>{
    const org=new Vector3(33162,y,-2958).addScaledVector(intoWall,-9)
    const hit=new Raycaster(org,intoWall).intersectObject(mesh,false)[0]
    assert.ok(hit,'missing ledge at elevation '+y)
    return hit.distance-9
  }
  assert.ok(Math.abs(depth(116)+1.397)<.09)
  assert.ok(Math.abs(depth(121)+.928)<.09)
  assert.ok(Math.abs(depth(125)+.324)<.09)
  const x=33159.61,z=-2953.99,y=terrain(x,z)
  assert.ok(Math.abs(y-110.33)<.1)
  const ray=new Raycaster(new Vector3(x,y,z),new Vector3(0,1,0))
  const underside=ray.intersectObject(mesh,false)[0]
  assert.ok(underside&&underside.face.normal.y<0)
  assert.ok(underside.distance>3.8&&underside.distance<5.1)
  assert.ok(wall(x,y+2.35,z)>.28)
})

test('the chase camera clears the overhang and faces the measured projection',()=>{
  for(const key of ['wall2','turn']){
    const {state:s}=driver(inspectionStart(key),terrain,()=>({track:1}))
    const camera=lens()
    chase(camera,s,terrain,wall)(1/60,idle)
    camera.updateMatrixWorld()
    const eye=camera.position
    assert.ok(Math.hypot(eye.x-s.x,eye.z-s.z)>7,key+' boom too short')
    assert.ok(wall(eye.x,eye.y,eye.z)>.27&&eye.y-terrain(eye.x,eye.z)>.59)
    // The wider view sees the measured lip, while the original close
    // drive looks under the ledge towards its recessed lower surface.
    const landmark=key==='turn'?new Vector3(33159.87,115.81,-2957.88):new Vector3(33162.24,114.58,-2959.65)
    const p=landmark.clone().project(camera)
    assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,key+' lip outside frame')
    const first=new Raycaster(eye,landmark.clone().sub(eye).normalize()).intersectObject(mesh,false)[0]
    assert.ok(first&&first.point.distanceTo(landmark)<.25,key+' landmark hidden')
    for(let j=0;j<=80;j++){
      const {x,y,z}=eye.clone().lerp(first.point,j/80)
      assert.ok(y-terrain(x,z)>.48,key+' earth obscured the lip')
    }
  }
})

test('a moving camera can retract beneath the lip without a change to the road',()=>{
  const start={...inspectionStart('turn'),view:{pitch:.35,distance:9}}
  const {state:s,step}=driver(start,terrain,()=>({track:1}))
  const camera=lens(),follow=chase(camera,s,terrain,wall)
  const input={...idle,looking:true,yaw:.019}
  let near=Infinity
  for(let i=0;i<600;i++){
    if(i===345)input.throttle=.64
    step(1/120,input)
    follow(1/120,input)
    const {x,y,z}=camera.position
    near=Math.min(near,wall(x,y,z))
    assert.ok(y-terrain(x,z)>.57)
    assert.ok(!s.airborne&&Math.abs(s.pitch)<.12&&Math.abs(s.roll)<.12)
  }
  assert.ok(near>.26&&near<.36,'boom clearance '+near)
  assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>7)
})

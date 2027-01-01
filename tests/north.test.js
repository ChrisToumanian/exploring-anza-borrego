import test from 'node:test'
import {checkBurial} from './rock-checks.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Mesh,MeshBasicMaterial,DoubleSide,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {readShelves,clearance} from '../src/shelves.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {inspectionStart} from '../src/inspection.js'
import {chase} from '../src/chase.js'

const raw=name=>readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url))
const bytes=inflateSync(raw('cliffs/north'))
const buf=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
const {blocks,floor,shelter}=readShelves(buf,3)
const dem=new Float32Array(gorgeSide*gorgeSide)
dem.set(unpack(inflateSync(raw('gorge0')),gorgeSide))
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const material=new MeshBasicMaterial({side:DoubleSide})
const rocks=blocks.map(({geo,x,z})=>{
  const mesh=new Mesh(geo,material)
  mesh.position.set(x,0,z)
  mesh.updateMatrixWorld()
  return mesh
})

test('the bend, cap and west face project over an unedited north wash',()=>{
  assert.deepEqual(floor,[])
  assert.equal(shelter.length,3*96**3*4)
  assert.throws(()=>readShelves(buf,2),/header/)
  assert.throws(()=>readShelves(buf.slice(0,-1),3))
  const wrongScale=buf.slice(0)
  new DataView(wrongScale).setUint32(0,5,true)
  assert.throws(()=>readShelves(wrongScale,3),/header/)
  // Cast in each section's local coordinates, matching the survey audit.
  for(const [i,station,y,depth] of [[0,0,119,-1.86],[1,-28,154,10.32],[2,-4.3,150,-2.59]]){
    const [x,z,nx,nz]=i===2?[32841,-3304,-1,0]:[32890,-3211,-.8,.6]
    const dir=new Vector3(nx,0,nz)
    const p=new Vector3(x+station*nz,y,z-station*nx).addScaledVector(dir,-12)
    const hit=new Raycaster(p,dir).intersectObject(rocks[i],false)[0]
    assert.ok(hit&&hit.face.normal.dot(dir)<0)
    assert.ok(Math.abs(hit.distance-12-depth)<.41,JSON.stringify(hit.point))
    assert.ok(terrain(hit.point.x,hit.point.z)<y-2)
  }
})

test('all three northern seams stay buried and have bounded triangle spans',()=>{
  checkBurial(blocks,terrain,4.004)
})

test('the Defender drives through the north bend during a full camera orbit',()=>{
  const checks=blocks.map(clearance)
  const distance=(x,y,z)=>Math.min(...checks.map(f=>f(x,y,z)))
  for(const key of ['wall1','narrows','buttress','cap']){
    const start=inspectionStart(key)
    const {state:s,step}=driver(start,terrain,()=>({track:1}))
    const camera=new PerspectiveCamera(54,16/9,.14,48000)
    const follow=chase(camera,s,terrain,distance)
    const input={steer:0,throttle:0,reverse:0,brake:0,yaw:.019,pitch:0,zoom:0,looking:true}
    let nearest=Infinity
    for(let tick=0;tick<520;tick++){
      if(tick===125)input.throttle=.67
      step(1/120,input)
      follow(1/120,input)
      const {x,y,z}=camera.position
      nearest=Math.min(nearest,distance(x,y,z))
      assert.ok(y-terrain(x,z)>.57&&distance(x,y,z)>.26,key+' blocked lens at '+tick)
      assert.ok(!s.airborne&&Math.abs(s.pitch)<.13&&Math.abs(s.roll)<.13,key+' lost wheel contact')
    }
    assert.ok(Math.hypot(s.x-start.x,s.z-start.z)>11,key+' blocked drive')
    assert.ok(nearest<.35,key+' missed wall')
  }
})

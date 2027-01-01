import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {PerspectiveCamera, Mesh, MeshBasicMaterial, DoubleSide, Raycaster, Vector3} from 'three'
import {readShelves,applyFloor,clearance} from '../src/shelves.js'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'

const load=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const bytes=load('cliffs/shelves')
const buf=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
const {blocks,floor,shelter}=readShelves(buf)
const dem=new Float32Array(3*gorgeSide*gorgeSide)
dem.set(unpack(load('gorge2'),gorgeSide),2*gorgeSide*gorgeSide)
const terrain=(x,z)=>gorgeHeight(dem,x,z,0)
const low=[32686.96,-1217.10]
const before=terrain(...low)
const changes=floor.map(({at,h})=>dem[at]-h)
applyFloor(dem,floor)
const block=blocks[1]
const mesh=new Mesh(block.geo,new MeshBasicMaterial({side:DoubleSide}))
mesh.position.set(block.x,0,block.z)
mesh.updateMatrixWorld()
const ray=(x,z)=>new Raycaster(new Vector3(x,180,z),new Vector3(0,-1,0)).intersectObject(mesh,false)

test('two survey levels survive at the same location and do not lift the wash',()=>{
  assert.ok(Math.abs(before-150.625)<.01)
  assert.ok(changes.length>900&&changes.every(d=>d>=0&&d<25))
  assert.ok(Math.abs(terrain(...low)-135.54)<.15)
  const [top,bottom]=ray(32686.97,-1217.11)
  assert.ok(top.face.normal.y>.7)
  assert.ok(Math.abs(top.point.y-151.59)<.2)
  assert.ok(bottom.point.y>140&&bottom.point.y<top.point.y-.25)
  assert.ok(bottom.face.normal.y<0)
})

test('the 9.5 metre lip is continuous and the floor below it has no false spikes',()=>{
  for(let t=0;t<=9.5;t+=.5){
    const x=32682.93+t*.6,z=-1211.65-t*.8
    const [hit]=ray(x,z)
    assert.ok(hit&&hit.point.y>150&&hit.point.y<152,'missing upper surface at '+t)
    assert.ok(Math.abs(terrain(x,z)-135.6)<.25,'bad floor at '+t)
  }
})

test('the middle of the lip joins the wall without an inner hanging sheet',()=>{
  const outward=new Vector3(.8,0,.6)
  for(let t=2;t<9;t+=.5){
    const base=new Vector3(32682.93+t*.6,148,-1211.65-t*.8)
    const start=base.clone().addScaledVector(outward,2)
    const intersections=new Raycaster(start,outward.clone().negate(),0,4.5).intersectObject(mesh,false)
    assert.equal(intersections.length,1,'extra surface at '+t)
  }
})

test('each overhang intersects the corrected cliff and the lens respects the complete shell',()=>{
  for(const block of blocks){
    const {geo,x,z}=block,p=geo.attributes.position
    const lens=clearance(block)
    let buried=0,exposed=0
    for(let i=0;i<p.count;i++){
      const delta=p.getY(i)-terrain(p.getX(i)+x,p.getZ(i)+z)
      if(delta<-.3)buried++
      if(delta>1)exposed++
    }
    assert.ok(buried>500&&exposed>500)
    const ix=geo.index.array
    for(let i=0;i<ix.length;i+=1113){
      const c=new Vector3()
      for(const k of ix.subarray(i,i+3))c.add(new Vector3().fromBufferAttribute(p,k))
      c.multiplyScalar(1/3)
      assert.ok(lens(c.x+x,c.y,c.z+z)<0)
    }
    assert.equal(lens(x+35,155,z),Infinity)
  }
  const distance=clearance(block)
  const [top,bottom]=ray(...low)
  assert.ok(distance(low[0],bottom.point.y-.18,low[1])<.28)
  assert.ok(distance(low[0],top.point.y+.18,low[1])<.28)
  assert.ok(distance(low[0],137.5,low[1])>1)
})

test('the shelf reduces skylight below the overhang and leaves the open air unshaded',()=>{
  const sample=(x,y,z)=>{
    const voxel=v=>Math.floor(v/.4375+48)
    return shelter[4*(voxel(x-block.x)+96*(voxel(y-block.y)+96*(voxel(z-block.z)+96)))]
  }
  // Five metres above the floor, the fitted overhang occludes sky.
  assert.ok(sample(32686,141,-1217)>30)
  assert.equal(sample(32686,162,-1217),0)
  // Side returns extend the edge close enough to occlude a few
  // oblique rays here. Compare against the packed faces independently,
  // allowing for quantisation, spatial filtering and the 16–20 m fade.
  const eye=new Vector3(32699,139,-1217)
  let hits=0
  for(let i=0;i<96;i++){
    const dy=(i+.5)/96,r=Math.sqrt(1-dy*dy),a=i*2.39996323
    const dir=new Vector3(r*Math.cos(a),dy,r*Math.sin(a))
    if(new Raycaster(eye,dir,.15,12).intersectObject(mesh,false).length)hits++
  }
  const t=Math.min(1,Math.max(0,(Math.abs(eye.x-block.x)-16)/4))
  const predicted=hits/96*(1-t*t*(3-2*t))
  const baked=sample(eye.x,eye.y,eye.z)/127
  assert.ok(hits>0&&hits<10&&baked>0&&Math.abs(predicted-baked)<.025)
  assert.ok(sample(32700,139,-1217)<=2)
  assert.equal(sample(32702,139,-1217),0)
})

test('the Defender can follow the wash under the lip while the camera orbits',()=>{
  const start={x:32682.93,z:-1211.65,heading:Math.atan2(.6,.8)}
  const {state,step}=driver(start,terrain,()=>({track:0}))
  const camera=new PerspectiveCamera(54,16/9,.14,48000)
  const distance=clearance(block)
  const follow=chase(camera,state,terrain,distance)
  const input={steer:0,throttle:.5,reverse:0,brake:0,yaw:.024,pitch:0,zoom:0,looking:true}
  let travelled=0
  for(let i=0;i<400&&travelled<8;i++){
    step(1/120,input)
    follow(1/120,input)
    travelled=Math.hypot(state.x-start.x,state.z-start.z)
    const {x,y,z}=camera.position
    assert.ok(y>terrain(x,z)+.58&&distance(x,y,z)>.27)
    assert.ok(!state.airborne&&Math.abs(state.roll)<.17&&Math.abs(state.pitch)<.17)
  }
  assert.ok(travelled>=8,'wash is blocked')
})

test('short-range rock visibility is continuous with exposed stone and reaches into cracks',()=>{
  assert.equal(new DataView(buf).getUint32(0,true),5)
  for(const {geo} of blocks){
    const {position,cavity}=geo.attributes
    assert.ok(cavity.normalized)
    assert.equal(cavity.count,position.count)
    let open=0,recessed=0
    for(let i=0;i<position.count;i++){
      const v=cavity.getX(i)
      assert.ok(v>=0&&v<=1)
      open+=v<.02
      recessed+=v>.20
    }
    assert.ok(open>position.count*.2&&recessed>position.count*.03)
  }
})

test('irregular bed faces preserve a full roof clearance above the low survey strip',()=>{
  // Follow the observed 9.5 m strip where the LiDAR resolves both heights.
  for(let t=0;t<=9.5;t+=.25){
    const x=32682.93+t*.6,z=-1211.65-t*.8
    for(const outward of [0,.15,.3]){
      const px=x+outward*.8,pz=z+outward*.6
      for(const hit of ray(px,pz)){
        assert.ok(hit.point.y-terrain(px,pz)>2.45,'low shelf at '+t)
      }
    }
  }
})

test('the entire exposed shelf boundary stays buried across oblique terrain cells',()=>{
  for(const {geo,x,z} of blocks){
    const p=geo.attributes.position,idx=geo.index.array
    const keys=new Map()
    for(let j=0;j<idx.length;j+=3)for(let i=0;i<3;i++){
      const a=idx[j+i],b=idx[j+(i+1)%3]
      const key=Math.min(a,b)*p.count+Math.max(a,b)
      keys.set(key,(keys.get(key)??0)+1)
    }
    const q=new Vector3(),r=new Vector3(),mid=new Vector3()
    for(const [key,count] of keys)if(count===1){
      q.fromBufferAttribute(p,Math.floor(key/p.count))
      r.fromBufferAttribute(p,key%p.count)
      for(let k=0;k<=8;k++){
        mid.lerpVectors(q,r,k/8)
        const depth=terrain(x+mid.x,z+mid.z)-mid.y
        assert.ok(depth>.14,'open edge at '+[x+mid.x,mid.y,z+mid.z]+' overlap '+depth)
      }
    }
  }
})

test('invalid data cannot partially cut open the gorge',()=>{
  const bad=buf.slice(0)
  const view=new DataView(bad)
  view.setUint16(12,0,true)
  assert.throws(()=>readShelves(bad),/wash floor/)
  assert.throws(()=>readShelves(buf.slice(0,-1)))
  view.setUint32(0,0,true)
  assert.throws(()=>readShelves(bad),/shelf header/)
})

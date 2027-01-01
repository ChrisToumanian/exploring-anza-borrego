import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as T from 'three'
import {readShelves} from '../src/shelves.js'
import {ledgeHeight} from '../src/ledge-height.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import roads from '../src/roads.json' with {type:'json'}

const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
const buf=read('cliffs/talus')
const {blocks:[block],shelter}=readShelves(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),1)
const {geo,x,z}=block
const ledge=ledgeHeight(block)
const heights=new Float32Array(2*gorgeSide*gorgeSide)
heights.set(unpack(read('gorge1'),gorgeSide),gorgeSide*gorgeSide)
const terrain=(u,v)=>gorgeHeight(heights,u,v,0)
const ground=(u,v)=>Math.max(terrain(u,v),ledge(u,v))

test('cell interiors, shared edges and overlapping ledges return only the highest surface',()=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,4,0, 2,4,0, 0,4,2,  0,5,0, 0,7,2, 2,9,0,  0,20,0, 0,40,1, 0,8,2
  ],3))
  // Opposite winding, lower face last, and a vertical triangle on X=0.
  g.setIndex([3,4,5,0,1,2,6,7,8])
  const h=ledgeHeight({geo:g,x,z})
  assert.equal(h(x,z),5)
  assert.equal(h(x+.25,z+.75),6.25)
  assert.equal(h(x+1,z+1),8)
  assert.equal(h(x+2,z),9)
  assert.equal(h(x+1,z+1.01),-Infinity)
  assert.equal(h(x-1,z),-Infinity)
})

test('talus contacts agree with downward mesh rays and every decoded vertex',()=>{
  assert.equal(shelter.length,0)
  const p=geo.attributes.position,ix=geo.index.array
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.position.set(x,0,z)
  mesh.updateMatrixWorld()
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  function check(u,v){
    ray.ray.origin.set(u,250,v)
    const hit=ray.intersectObject(mesh,false)[0]
    assert.ok(hit&&Math.abs(ledge(u,v)-hit.point.y)<1e-6,'rock at '+[u,v])
  }
  // Six recognizable features from the reconstruction in scripts/talus.py.
  for(const [u,v] of [[32484.7,-1649.5],[32489.8,-1641.6],[32500.5,-1603.8],
    [32521.8,-1592.1],[32533.9,-1575.3],[32529.1,-1572.1]]){
    check(u,v)
    assert.ok(ground(u,v)>terrain(u,v)+.8)
  }
  for(let k=0;k<ix.length;k+=3*5003){
    const a=ix[k],b=ix[k+1],c=ix[k+2]
    check(x+(p.getX(a)+p.getX(b)+p.getX(c))/3,z+(p.getZ(a)+p.getZ(b)+p.getZ(c))/3)
  }
  for(let i=0;i<p.count;i++){
    const h=ledge(x+p.getX(i),z+p.getZ(i))
    assert.ok(Math.abs(h-p.getY(i))<1e-6,'vertex '+i)
  }
})

test('the edges of each detached patch end below the survey without a collision step',()=>{
  const p=geo.attributes.position,ix=geo.index.array
  const boundary=new Set()
  for(let k=0;k<ix.length;k++){
    const a=ix[k],b=ix[k%3===2?k-2:k+1]
    const id=Math.min(a,b)*p.count+Math.max(a,b)
    if(!boundary.delete(id))boundary.add(id)
  }
  assert.ok(boundary.size>0)
  for(const id of boundary){
    const a=Math.floor(id/p.count),b=id%p.count
    for(const t of [0,.5,1]){
      const u=x+T.MathUtils.lerp(p.getX(a),p.getX(b),t)
      const v=z+T.MathUtils.lerp(p.getZ(a),p.getZ(b),t)
      const h=ledge(u,v)
      assert.ok(Number.isFinite(h)&&terrain(u,v)-h>.30)
    }
  }
})

test('the talus leaves more than 20 m of clearance along the Fish Creek driving line',()=>{
  const path=roads.find(r=>r.name==='Fish Creek Wash').points.slice(588,594)
  const p=geo.attributes.position,ix=geo.index.array
  let nearest=Infinity,span=0
  for(let k=0;k<ix.length;k++){
    const a=ix[k],b=ix[k%3===2?k-2:k+1]
    span=Math.max(span,Math.hypot(p.getX(a)-p.getX(b),p.getZ(a)-p.getZ(b)))
  }
  for(let i=0;i<p.count;i++)for(let j=1;j<path.length;j++){
    const [a,b]=path[j-1],[c,d]=path[j]
    const dx=c-a,dz=d-b,u=x+p.getX(i)-a,v=z+p.getZ(i)-b
    const t=T.MathUtils.clamp((u*dx+v*dz)/(dx*dx+dz*dz),0,1)
    nearest=Math.min(nearest,Math.hypot(u-dx*t,v-dz*t))
  }
  // No point of a face is farther from its nearest vertex than its longest edge.
  assert.ok(nearest-span>20)
  for(const [u,v] of path)assert.equal(ledge(u,v),-Infinity)
})

test('the high bench blocks the bumper and rear spare, leaving room to back away',()=>{
  for(const forward of [true,false]){
    const start={x:32479.75,z:-1654.45,heading:forward?.75*Math.PI:-.25*Math.PI}
    const input={throttle:forward?.55:0,reverse:forward?0:.55,steer:0,brake:0}
    const drive=h=>driver(start,h,()=>({track:0}))
    const rock=drive(ground),bare=drive(terrain)
    const travel=({state:s})=>Math.hypot(s.x-start.x,s.z-start.z)
    for(let i=0;i<360;i++){
      rock.step(1/120,input)
      bare.step(1/120,input)
    }
    assert.ok(travel(bare)>8)
    assert.ok(travel(rock)>3.5&&travel(rock)<4.5)
    assert.equal(rock.state.speed,0)
    for(let i=0;i<120;i++)rock.step(1/120,{...input,throttle:input.reverse,reverse:input.throttle})
    assert.ok(travel(rock)<3.3)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {nearbyStones} from '../src/desert.js'
import {clast,clastBlend} from '../src/clasts.js'
import {ledgeHeight} from '../src/ledge-height.js'

// Reference the complete projected triangle soup used before contact
// projection became lazy. Retain its origin and Float32 rounding.
function exhaustive(mesh,x,z){
  const {position,otherPosition}=mesh.geometry.attributes
  const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Vector3(),points=[]
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m)
    const X=m.elements[12],Z=m.elements[14]
    if(Math.hypot(X-x,Z-z)>23)continue
    const f=clastBlend(X,Z)
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j).lerp(q.fromBufferAttribute(otherPosition,j),f).applyMatrix4(m)
      points.push(p.x-x,p.y,p.z-z)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  return ledgeHeight({geo,x,z})
}

test('cached rock probes match every sampled face on a tilted, overlapping scree field',()=>{
  const x=32499.17,z=-1605.36
  const mesh=new T.InstancedMesh(clast(7,2,7019),new T.MeshBasicMaterial(),84)
  for(let i=0;i<mesh.count;i++){
    const pos=new T.Vector3(x+5*Math.cos(i*3.13),164+i*.04,z+3*Math.sin(i))
    if(i===0)pos.set(x+22.86,161,z)
    if(i===1)pos.set(x-23.1,168,z)
    const rot=new T.Quaternion().setFromEuler(new T.Euler(.24*i,.36*i,.07*i))
    const scale=new T.Vector3(.65+i%3,.81,.95+i%2)
    mesh.setMatrixAt(i,new T.Matrix4().compose(pos,rot,scale))
  }
  const reference=exhaustive(mesh,x,z)
  const p=mesh.geometry.attributes.position,getX=p.getX
  let reads=0
  p.getX=function(i){reads++;return getX.call(this,i)}
  const ground=nearbyStones([mesh],x,z)
  assert.equal(ground(x+15,z),-Infinity)
  assert.equal(reads,0,'indexing alone should not transform triangles')
  // A later instanced draw cannot invalidate an outstanding contact query.
  mesh.instanceMatrix.array.fill(0)
  let contacts=0
  for(let i=-600;i<=600;i++)for(let j=-115;j<=115;j++){
    const a=x+i*.04,b=z+j*.04,h=ground(a,b)
    assert.equal(h,reference(a,b))
    if(Number.isFinite(h))contacts++
  }
  assert.ok(contacts>5000)
  assert.equal(reads,83*p.count,'each eligible instance should be projected exactly once')
  mesh.geometry.dispose()
  mesh.material.dispose()
  mesh.dispose()
})

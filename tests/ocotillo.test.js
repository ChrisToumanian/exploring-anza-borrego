import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {ocotillo} from '../src/ocotillo.js'
import tracks from '../src/roads.json' with {type:'json'}

const sites=[
  ['Pumpkin Patch',36809.1,-26350.1,.34,.62],
  ['Shell Reef',36874.2,-22681.2,.37,.8],
  ['Blowsand Hill',28670.5,-19393.4,.68,1.45]
]
const pages=new Map()
function ground(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),key=i+'_'+j
  if(!pages.has(key)){
    const bytes=inflateSync(readFileSync(new URL('../public/land/'+key+'.bin',import.meta.url)))
    const n=Math.sqrt(bytes.length/2)
    pages.set(key,{n,data:unpack(bytes,n)})
  }
  const {n,data}=pages.get(key)
  const u=(x/2048-i)*(n-1),v=(z/2048-j)*(n-1)
  const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b,k=b*n+a
  return (1-t)*(data[k]*(1-s)+data[k+1]*s)+t*(data[k+n]*(1-s)+data[k+n+1]*s)
}

function fixture(t,heightAt=ground,pavement=()=>0){
  const scene=new THREE.Scene(),words=[]
  const ctx={fillRect(){},strokeRect(){},fillText(s){words.push(s)}}
  const old=globalThis.document
  globalThis.document={createElement(){return {getContext:()=>ctx}}}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const update=ocotillo(scene,heightAt,pavement)
  update.grain=new THREE.Texture()
  return {scene,update,words}
}

function trackDistances(x,z){
  const nearby=[]
  for(const {points} of tracks)for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[u,v]=points[i]
    if(Math.max(a,u)<x-225||Math.min(a,u)>x+225||Math.max(b,v)<z-225||Math.min(b,v)>z+225)continue
    const dx=u-a,dz=v-b
    nearby.push({a,b,dx,dz,inv:1/(dx*dx+dz*dz||1)})
  }
  return (u,v)=>{
    let d=Infinity
    for(const s of nearby){
      const a=u-s.a,b=v-s.b,t=THREE.MathUtils.clamp((a*s.dx+b*s.dz)*s.inv,0,1)
      d=Math.min(d,(a-t*s.dx)**2+(b-t*s.dz)**2)
    }
    return Math.sqrt(d)
  }
}

for(const [name,x,z,lo,hi] of sites)test(name+' seats geometry in the survey and keeps mapped tracks open',t=>{
  const {scene,update,words}=fixture(t),clearance=trackDistances(x,z)
  update(x,z)
  const [mesh]=scene.children
  assert.equal(mesh.name,name)
  assert.ok(words.includes(name.toUpperCase()))
  assert.equal(mesh.material.map,update.grain)
  const {position:p,normal:n}=mesh.geometry.attributes,ix=mesh.geometry.index.array
  assert.ok(ix.length>20000&&ix.length<190000)
  const edges=new Set()
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3]
    const key=Math.max(a,b)*65536+Math.min(a,b)
    if(!edges.delete(key))edges.add(key)
  }
  let high=-Infinity,closest=Infinity,base=-Infinity
  for(let i=0;i<p.count;i++){
    const u=x+p.getX(i),v=z+p.getZ(i),rise=p.getY(i)-ground(u,v)
    high=Math.max(high,rise)
    closest=Math.min(closest,clearance(u,v))
    assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.99)
  }
  for(const k of edges){
    const a=Math.floor(k/65536),b=k%65536
    for(const f of [0,.5,1]){
      const u=x+p.getX(a)*(1-f)+p.getX(b)*f
      const v=z+p.getZ(a)*(1-f)+p.getZ(b)*f
      base=Math.max(base,p.getY(a)*(1-f)+p.getY(b)*f-ground(u,v))
    }
  }
  const sign=mesh.children[0].position
  assert.ok(clearance(x+sign.x,z+sign.z)>5.4)
  assert.ok(closest>3.9)
  assert.ok(high>lo&&high<hi)
  assert.ok(base<.015,'exposed lower edge '+base)
  t.diagnostic(ix.length/3+' triangles, peak '+high.toFixed(3)+' m, track clearance '+closest.toFixed(2)+' m')

  // Independent intersections through projected face centroids, including
  // overlapping strata. Query only rock geometry, never the location sign.
  mesh.updateMatrixWorld()
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0))
  let checks=0
  for(let i=0;i<ix.length-2;i+=Math.ceil(ix.length/48)*3){
    const a=ix[i],b=ix[i+1],c=ix[i+2]
    const u=x+(p.getX(a)+p.getX(b)+p.getX(c))/3
    const v=z+(p.getZ(a)+p.getZ(b)+p.getZ(c))/3
    ray.ray.origin.set(u,400,v)
    const [hit]=ray.intersectObject(mesh,false)
    if(!hit)continue
    assert.ok(Math.abs(hit.point.y-update.rockAt(u,v))<.00005)
    checks++
  }
  assert.ok(checks>10)
})

test('inactive sites have no residual supports, and terrain changes re-seat the active patch',t=>{
  let lift=0
  const {update,scene}=fixture(t,()=>51+lift)
  const [,x,z]=sites[0]
  update(32573,-1431)
  assert.equal(scene.children.length,0)
  update(x,z)
  const [mesh]=scene.children
  const p=mesh.geometry.attributes.position
  const u=x+p.getX(40),v=z+p.getZ(40),y=update.rockAt(u,v)
  assert.ok(Number.isFinite(y))
  update(x+1,z)
  assert.equal(scene.children[0],mesh)
  lift=2
  update(x,z,true)
  assert.ok(Math.abs(update.rockAt(u,v)-y-2)<1e-4)
  update(32573,-1431)
  assert.equal(scene.children.length,0)
  assert.equal(update.rockAt(u,v),-Infinity)
})

test('pavement veto suppresses both scenery and tyre contact',t=>{
  const {scene,update}=fixture(t,()=>51,()=>1)
  for(const [,x,z] of sites){
    update(x,z)
    assert.equal(scene.children.length,0)
    assert.equal(update.rockAt(x,z),-Infinity)
  }
})

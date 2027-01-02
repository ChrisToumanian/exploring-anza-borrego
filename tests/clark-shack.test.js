import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {unpack} from '../src/decode.js'
import {clarkShack,shackStart} from '../src/clark-shack.js'
import routes from '../src/dirt-paths.js'

const pages=new Map()
function height(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),id=i+'_'+j
  if(!pages.has(id)){
    const data=inflateSync(readFileSync(new URL('../public/land/'+id+'.bin',import.meta.url)))
    const n=Math.sqrt(data.length/2)
    pages.set(id,{n,p:unpack(data,n)})
  }
  const {n,p}=pages.get(id)
  const u=(x/2048-i)*(n-1),v=(z/2048-j)*(n-1),a=Math.floor(u),b=Math.floor(v)
  const s=u-a,t=v-b,k=b*n+a
  return (1-t)*(p[k]*(1-s)+p[k+1]*s)+t*(p[k+n]*(1-s)+p[k+n+1]*s)
}

const [,,X,Z,x,z,heading]=shackStart,C=Math.cos(.194),S=Math.sin(.194)
const point=(u,v)=>[X+u*C-v*S,Z+v*C+u*S]

test('Peace House leaves the quarry approach and the shaded porch clear',()=>{
  const scene=new THREE.Scene(),site=clarkShack(scene,height)
  assert.equal(site.exclude(X,Z),true)
  assert.equal(site.heightAt(X,Z),-Infinity)
  assert.equal(site.distance(X,168,Z),Infinity)
  site(x,z)
  const y=height(X,Z)
  assert.ok(y>168.7&&y<169.1)
  assert.deepEqual(site.arrival(x,z,heading),[x,z])
  const cabin=point(-.4,1.83)
  assert.ok(site.heightAt(...cabin)>y+2.2)
  assert.ok(site.heightAt(...point(1.75,-3.37))>y+2)
  assert.equal(site.heightAt(...point(0,-2.45)),-Infinity)
  assert.ok(site.distance(X,y+2.81,Z)<0)
  assert.ok(site.distance(X,y+1,Z)>.3)
  for(const p of [0,.4,1.5,-2.3]){
    const [u,v]=site.arrival(...cabin,p)
    assert.ok(Math.hypot(u-cabin[0],v-cabin[1])<8)
    assert.deepEqual(site.arrival(u,v,p),[u,v])
    assert.equal(site.heightAt(u,v),-Infinity)
  }
  const track=routes.find(o=>o.name==='Rockhouse Canyon Quarry').points
  let distance=Infinity
  for(let i=1;i<track.length;i++){
    const [a,b]=track[i-1],[c,d]=track[i]
    for(let j=0;j<100;j++){
      const u=a+(c-a)*j/100,v=b+(d-b)*j/100
      distance=Math.min(distance,Math.hypot(u-X,v-Z))
      assert.equal(site.heightAt(u,v),-Infinity)
      assert.equal(site.exclude(u,v),false)
    }
  }
  assert.ok(distance>15&&distance<20)
})

test('Peace House has a corrugated roof, four batches, bounded resources and a stable ground anchor',t=>{
  let offset=0
  const scene=new THREE.Scene(),site=clarkShack(scene,(x,z)=>height(x,z)+offset)
  site(x,z)
  const group=scene.children[0]
  let count=0,freed=0
  assert.equal(group.children.length,4)
  for(const obj of group.children){
    const g=obj.geometry
    count+=g.index.count/3
    g.addEventListener('dispose',()=>freed++)
    obj.material.addEventListener('dispose',()=>freed++)
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
    for(let i=0;i<g.attributes.normal.count;i++)
      assert.ok(new THREE.Vector3().fromBufferAttribute(g.attributes.normal,i).length()>.98)
  }
  t.diagnostic(count+' triangles')
  assert.ok(count<11000)
  scene.updateMatrixWorld(true)
  for(const z of [-3.5,0,3.4]){
    const [u,v]=point(.6,z),ray=new THREE.Raycaster(new THREE.Vector3(u,180,v),new THREE.Vector3(0,-1,0))
    const [{point:{y}}]=ray.intersectObject(group.getObjectByName('Corrugated tin'))
    assert.ok(Math.abs(y-height(X,Z)-2.805+.124*Math.abs(z))<.06)
    assert.ok(site.distance(u,y,v)<.01)
  }
  site(x,z,true)
  assert.equal(group,scene.children[0])
  offset=.2
  site(x,z,true)
  assert.equal(freed,8)
  assert.ok(Math.abs(scene.children[0].position.y-height(X,Z)-offset)<1e-6)
  site(X+700,Z)
  assert.equal(scene.children.length,0)
  assert.equal(site.heightAt(...point(-.4,1.83)),-Infinity)
})

test('the small photo sheet contains only appearance data',()=>{
  const bytes=readFileSync(new URL('../public/materials/peace-house.webp',import.meta.url))
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.ok(bytes.length<340000)
  assert.equal(bytes.includes('EXIF'),false)
  assert.equal(bytes.includes('XMP '),false)
})

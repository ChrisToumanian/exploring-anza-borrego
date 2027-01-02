import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {ocotillo} from '../src/ocotillo.js'
import paths from '../src/dirt-paths.js'

const X=36874.2,Z=-22681.2
const pages=new Map()
function ground(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),key=i+'_'+j
  if(!pages.has(key)){
    const data=inflateSync(readFileSync(new URL('../public/land/'+key+'.bin',import.meta.url)))
    const n=Math.sqrt(data.length/2)
    pages.set(key,{n,p:unpack(data,n)})
  }
  const {n,p}=pages.get(key)
  const u=(x/2048-i)*(n-1),v=(z/2048-j)*(n-1)
  const a=Math.floor(u),b=Math.floor(v),k=a+b*n,s=u-a,t=v-b
  return (1-t)*((1-s)*p[k]+s*p[k+1])+t*((1-s)*p[k+n]+s*p[k+n+1])
}

test('Shell Reef keeps the fossil frontage distinct from the open expressway',t=>{
  const scene=new THREE.Scene(),labels=[],old=globalThis.document
  const c={strokeRect(){},fillRect(){},fillText(v){labels.push(v)}}
  globalThis.document={createElement:()=>({getContext:()=>c})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const sites=ocotillo(scene,ground)
  sites.grain=new THREE.Texture()
  sites(X-6,Z+93)
  const [reef]=scene.children,[exhibit]=reef.children
  assert.equal(exhibit.name,'Shell Reef viewing area')
  for(const title of ['AN INLAND SEA','FOSSIL OYSTERS','WIND & WATER','LAYERS OF TIME',
    'A CHANGING LAND','FRAGILE FOSSILS','PROTECTED AREA'])assert.ok(labels.includes(title))
  // Two banks of three low lecterns separated by an open walking gap.
  for(const [x,z] of [[-1.12,82.76],[.37,83.05],[1.86,83.34],[9.26,82.05],[10.61,82.75],[11.96,83.45]]){
    const h=sites.rockAt(X+x,Z+z)-ground(X+x,Z+z)
    assert.ok(h>1.42&&h<1.62)
  }
  for(let x=2.9;x<8.26;x+=.1)assert.equal(exhibit.userData.contact(X+x,Z+83),-Infinity)
  const p=reef.geometry.attributes.position
  let talus=0,crest=0
  for(let i=0;i<p.count;i++){
    const y=ground(X+p.getX(i),Z+p.getZ(i)),rise=p.getY(i)-y
    if(y<85){assert.ok(rise<.26);if(rise>.04)talus++}
    if(y>87&&rise>.26)crest++
  }
  assert.ok(talus>1000&&crest>10)
  assert.equal(reef.children.length,1)
  assert.ok(reef.geometry.attributes.position.count<=32768)
  assert.ok(exhibit.geometry.index.count/3<7000)
  assert.ok(exhibit.geometry.attributes.normal.array.every(Number.isFinite))
  t.diagnostic('Exhibits and wire boundary '+exhibit.geometry.index.count/3+' triangles')
  const x=X-6,z=Z+93,heading=.07
  const floor=(u,v)=>Math.max(ground(u,v),sites.rockAt(u,v))
  const sim=driver({x,z,heading},floor,()=>({track:1}))
  for(let n=0;n<900;n++)sim.step(1/120,{throttle:.37,steer:0,brake:0,reverse:0})
  assert.ok(z-sim.state.z>8&&z-sim.state.z<13&&!sim.state.overturned)
  assert.ok(Math.abs(sim.state.speed)<.2)
  for(let i=-16;i<9;i+=.2){
    const v=Z+79.8+.95*(i+17)/26
    assert.ok(sites.rockAt(X+i,v)-ground(X+i,v)>.76)
  }
  let samples=0
  for(const {name,points} of paths)if(name==='Shell Reef Expressway'){
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[u,v]=points[i],d=Math.hypot(u-a,v-b)
      if(Math.abs(a-X)>270||Math.abs(b-Z)>250)continue
      for(let s=0;s<d;s+=.5)for(const lane of [-8,0,8]){
        const rx=a+((u-a)*s+(v-b)*lane)/d,rz=b+((v-b)*s-(u-a)*lane)/d
        assert.equal(sites.rockAt(rx,rz),-Infinity)
        samples++
      }
    }
  }
  assert.ok(samples>200)
  let disposed=false
  exhibit.material.map.addEventListener('dispose',()=>{disposed=true})
  sites(X+400,Z)
  assert.ok(disposed)
  assert.equal(sites.rockAt(X,Z+80.42),-Infinity)
})

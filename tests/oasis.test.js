import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import * as THREE from 'three'
import {oasis} from '../src/oasis.js'
import {artesian} from '../src/artesian.js'
import {unpack} from '../src/decode.js'
import {contains} from '../src/boundary.js'
import {driver} from '../src/drive.js'
import {trails} from '../src/trails.js'
import {duneField} from '../src/dunes.js'
import {createSoil} from '../src/soil.js'
import {arrival} from '../src/destinations.js'
import tracks from '../src/dirt-paths.js'

const file=path=>readFileSync(new URL('../public/land/'+path,import.meta.url))
const tiles=new Map()
function ground(x,z){
  const i=Math.floor(x/2048),j=Math.floor(z/2048),name=i+'_'+j
  if(!tiles.has(name)){
    const bytes=inflateSync(file(name+'.bin'))
    const n=Math.sqrt(bytes.length/2)
    tiles.set(name,{n,data:unpack(bytes,n)})
  }
  const {n,data}=tiles.get(name)
  const u=(x/2048-i)*(n-1),v=(z/2048-j)*(n-1)
  const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b,k=b*n+a
  return (1-t)*(data[k]*(1-s)+data[k+1]*s)+t*(data[k+n]*(1-s)+data[k+n+1]*s)
}

const stops=[
  ['palms','Seventeen Palms Oasis',7,18],
  ['five','Five Palms Oasis',5,16],
  ['una','Una Palma',2,4.5],
  ['well','Artesian Well',3.7,6]
].map(([id,name,minHeight,maxHeight])=>({name,...arrival(id),minHeight,maxHeight}))

function fixture(heightAt=ground){
  const scene=new THREE.Scene()
  const palms=oasis(scene,heightAt),well=artesian(scene,heightAt)
  return {scene,move(x,z){palms(x,z);well(x,z)}}
}

function trailDistance(x,z){
  const nearby=[]
  for(const {points} of tracks)for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[c,d]=points[i]
    if(Math.max(a,c)<x-230||Math.min(a,c)>x+230||Math.max(b,d)<z-230||Math.min(b,d)>z+230)continue
    const u=c-a,v=d-b
    nearby.push({a,b,u,v,n:1/(u*u+v*v||1)})
  }
  return (x,z)=>{
    let dist=Infinity
    for(const s of nearby){
      const u=x-s.a,v=z-s.b,t=THREE.MathUtils.clamp((u*s.u+v*s.v)*s.n,0,1)
      dist=Math.min(dist,(u-t*s.u)**2+(v-t*s.v)**2)
    }
    return Math.sqrt(dist)
  }
}

for(const {name,x,z,minHeight,maxHeight} of stops)test(name+' is seated on the actual terrain and clear of roads',t=>{
  const {scene,move}=fixture()
  move(x,z)
  const group=scene.getObjectByName(name)
  const distance=trailDistance(group.position.x,group.position.z)
  const [canopy,contact]=group.children
  assert.ok(canopy.castShadow&&canopy.receiveShadow)
  assert.ok(canopy.material.alphaTest>0&&canopy.material.map.generateMipmaps)
  assert.equal(contact.material.depthWrite,false)
  assert.ok(group.children.length<=4)
  let height=0,low=Infinity,closest=Infinity,tris=0
  for(const mesh of group.children){
    const {position:p,normal:n}=mesh.geometry.attributes
    const ids=mesh.geometry.index.array
    assert.ok(p.count<65536)
    assert.ok(ids.every(i=>i>=0&&i<p.count))
    tris+=ids.length/3
    for(let i=0;i<p.count;i++){
      const u=group.position.x+p.getX(i),v=group.position.z+p.getZ(i)
      const h=p.getY(i)-ground(u,v)
      closest=Math.min(closest,distance(u,v))
      if(mesh===contact)assert.ok(h>.018&&h<.02)
      if(n)assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.001)
      height=Math.max(height,h)
      low=Math.min(low,h)
    }
  }
  assert.ok(closest>5.8)
  assert.ok(height>minHeight&&height<maxHeight)
  assert.ok(low<-.12)
  assert.ok(tris<61000)
  t.diagnostic(tris+' triangles, tallest '+height.toFixed(2)+' m, distance to road '+
    (closest>120?'over 120':closest.toFixed(1))+' m')
})

test('Seventeen Palms crowns follow the northern, central and southern D24 heights',()=>{
  const {scene,move}=fixture()
  move(32872,-29869)
  const grove=scene.getObjectByName('Seventeen Palms Oasis')
  const p=grove.children[0].geometry.attributes.position
  // Prominent returns above the eight nearest ground samples, in metres.
  for(const [x,z,h] of [
    [32824.2,-29929.4,11.56],[32820.2,-29928.9,11.32],[32832.5,-29908.3,10.99],
    [32837.2,-29893.8,10.99],[32841.7,-29864.1,8.84],[32847.7,-29855.1,8.31],
    [32843,-29845,8.09],[32847,-29838.1,6.12]
  ]){
    let top=-Infinity,foot=Infinity
    const y=ground(x,z)
    for(let i=0;i<p.count;i++){
      const u=grove.position.x+p.getX(i)-x,v=grove.position.z+p.getZ(i)-z
      if(u*u+v*v>1.21)continue
      top=Math.max(top,p.getY(i)-y)
      foot=Math.min(foot,p.getY(i)-y)
    }
    assert.ok(foot<-.35,'unseated trunk at '+x)
    assert.ok(Math.abs(top-h)<.32,'crown differs by '+(top-h)+' m at '+x)
  }
})

test('oasis foliage stays seeded through LOD swaps and releases the atlas on departure',()=>{
  let probes=0
  const {scene,move}=fixture(()=>{probes++;return 0})
  move(32604,-1449)
  assert.equal(probes,0)
  move(32840,-29880)
  const near=scene.getObjectByName('Seventeen Palms Oasis').children[0]
  const map=near.material.map
  assert.equal(scene.getObjectByName('Five Palms Oasis').children[0].material.map,map)
  assert.ok(map.image.data.byteLength<=512*256*4)
  const cells=map.image.data
  let holes=0
  for(let y=190;y<256;y++)for(let x=0;x<256;x++){
    if(cells[(y*512+x)*4+3]<90)holes++
  }
  assert.ok(holes>900&&holes<12500,'fan ends must have both blades and air')
  let retired=false,released=false
  near.geometry.addEventListener('dispose',()=>{retired=true})
  map.addEventListener('dispose',()=>{released=true})
  const before=probes
  move(32840,-29881)
  assert.equal(probes,before)
  move(32840,-30104)
  assert.ok(retired&&!released)
  const far=scene.getObjectByName('Seventeen Palms Oasis').children[0]
  assert.ok(far.geometry.index.count<near.geometry.index.count*.4)
  move(32840,-29880)
  const seen=scene.getObjectByName('Seventeen Palms Oasis').children[0]
  assert.deepEqual(seen.geometry.attributes.position.array,near.geometry.attributes.position.array)
  move(32604,-1449)
  assert.equal(scene.children.length,0)
  assert.ok(released)
})

test('Artesian Well water is level around the rim and the sign faces the approach',t=>{
  const ctx={fillRect(){},beginPath(){},moveTo(){},lineTo(){},fill(){},fillText(s){lines.push(s)}}
  const lines=[],original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const {scene,move}=fixture()
  move(48447.6,-20247.2)
  const water=scene.getObjectByName('Well water')
  const sign=scene.getObjectByName('Artesian Well interpretive panel')
  assert.ok(lines.includes('Artesian Well'))
  assert.ok(sign&&sign.material.map.isCanvasTexture)
  assert.ok(water.receiveShadow&&water.material.roughness<.3)
  const p=water.geometry.attributes.position
  let top=-Infinity,low=Infinity
  for(let i=0;i<p.count;i++)if(p.getX(i)>.25){
    top=Math.max(top,p.getY(i))
    low=Math.min(low,p.getY(i))
  }
  assert.ok(top-low<.017)
  assert.ok(low>ground(48444.8,-20258.7)+.2)
})

test('all four approaches have at least eight metres of drivable ground',()=>{
  const roads=trails(),surface=(x,z)=>({track:roads.mask(x,z)})
  const soil=createSoil(ground,roads,undefined,duneField(inflateSync(file('dunes.bin'))).at)
  for(const {name,x,z,heading} of stops){
    assert.ok(contains(x,z))
    roads.update(x,z)
    const {state:s,step}=driver({x,z,heading},ground,surface,soil,roads.pavement)
    for(let tick=0;tick<4*120&&Math.hypot(s.x-x,s.z-z)<8;tick++){
      step(1/120,{throttle:.55,steer:0,brake:0,reverse:0})
      assert.ok(!s.airborne&&!s.bodyRotation&&Math.abs(s.roll)<.15&&Math.abs(s.pitch)<.25,name)
    }
    assert.ok(Math.hypot(s.x-x,s.z-z)>=8,name)
  }
})

test('the register hangs between the palms, opens toward the wash and retires with the close grove',()=>{
  const {scene,move}=fixture()
  const x=32847.28,z=-29854.14,y=ground(x,z)+1.04
  const name='Seventeen Palms barrel register'
  move(x+7,z)
  scene.updateMatrixWorld(true)
  const keg=scene.getObjectByName(name)
  assert.ok(keg?.isMesh&&keg.receiveShadow&&keg.castShadow)
  const p=keg.geometry.getAttribute('position')
  const points=Array.from({length:p.count},(_,i)=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(keg.matrixWorld))
  const stave=points.filter(q=>Math.abs(q.z-z)<.239&&q.y>y-.2)
  assert.ok(stave.some(q=>q.x<x-.13)&&stave.some(q=>q.x>x+.44))
  assert.ok(points.some(q=>q.y<y-.38),'stone shims under barrel')
  assert.ok(points.every(q=>q.y>y-.51),'raised off the ground')
  for(const side of [-1,1]){
    assert.ok(points.some(q=>(q.z-z)*side>.99),'cable wraps trunk')
    const hinge=points.filter(q=>q.x>x+.455&&Math.abs(q.z-z-.096*side)<.024&&q.y>y+.015)
    assert.ok(hinge.length>12,'both strap hinges project ahead of the oak face')
  }
  const target=new THREE.Vector3(x+.45,y,z)
  for(const angle of [-35,0,35]){
    const eye=target.clone().add(new THREE.Vector3(1.2,.19,1.2*Math.tan(angle*Math.PI/180)))
    const ray=new THREE.Raycaster(eye,target.clone().sub(eye).normalize(),0,2)
    const hit=ray.intersectObject(keg.parent,true)[0]
    assert.equal(hit.object,keg)
    assert.ok(Math.abs(hit.point.x-target.x)<.006)
  }
  let released=false
  keg.material.map.addEventListener('dispose',()=>{released=true})
  move(x-230,z)
  assert.equal(scene.getObjectByName(name),undefined)
  assert.ok(released)
})

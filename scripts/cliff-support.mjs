// node scripts/cliff-support.mjs [wall1 sandstone ...]
// Offline stress check. Use packed land, actual adaptive indices and ring morph.
// The baseline is the bilinear DEM with the 51 cm relief stencil, or the
// indexed shelf with its render normals. This isolates curvature and sampling
// support BEFORE smoothCliff, survey offsets and procedural shader detail.
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Vector3 as V,PerspectiveCamera} from 'three'
import {escarpment} from '../src/escarpment.js'
import {inspectionStart} from '../src/inspection.js'
import {readShelves,applyFloor,clearance} from '../src/shelves.js'
import {unpack} from '../src/decode.js'
import {gorgeSide,gorgeHeight} from '../src/gorge.js'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'

const file=name=>readFileSync(new URL('../public/land/'+name,import.meta.url))
const inflate=name=>inflateSync(file(name+'.bin'))
const steps=new Map(JSON.parse(file('index.json')).map(([i,j,cell])=>[i+'_'+j,cell]))
const pages=new Map(),gorge=new Float32Array(3*gorgeSide*gorgeSide)
for(let i=0;i<3;i++)gorge.set(unpack(inflate('gorge'+i),gorgeSide),i*gorgeSide*gorgeSide)
const blocks=[]
for(const name of ['north','turn','elephant-north','elephant','west','tower','nose','shelves','lower-reach','talus']){
  const bytes=inflate('cliffs/'+name)
  const set=readShelves(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),bytes.readInt32LE(4))
  applyFloor(gorge,set.floor)
  set.blocks.forEach((b,i)=>blocks.push({...b,name:name+(set.blocks.length>1?i:''),scree:name==='talus'}))
}
function height(x,z){
  if(x>31904&&x<33376&&z>-4576&&z< -32)return gorgeHeight(gorge,x,z,0)
  const i=Math.floor(x/2048),j=Math.floor(z/2048),key=i+'_'+j
  const cell=steps.get(key),n=2048/cell+1
  if(!cell)throw Error('Packed page missing at '+key)
  if(!pages.has(key))pages.set(key,unpack(inflate(key),n))
  const a=pages.get(key),u=(x-2048*i)/cell,v=(z-2048*j)/cell
  const c=Math.floor(u),r=Math.floor(v),s=u-c,t=v-r,o=r*n+c
  const h=(a[o]*(1-s)+a[o+1]*s)*(1-t)+(a[o+n]*(1-s)+a[o+n+1]*s)*t
  return gorgeHeight(gorge,x,z,h)
}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function normals(x,z,e){
  return new V(height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)).normalize()
}
// On a free-standing upper mesh the terrain gradient may be weak or absent.
// Retain its horizontal component with no re-normalization on the flat.
function broadSide(x,z){
  const n=normals(x,z,1.43)
  n.y=0
  return n
}
function collapse(x,r){
  for(const [step,a,b] of [[.25,5,7.9],[.5,10,15.75],[1,18.5,24.5]])
    x-=(x-step*Math.floor(x/step))*smooth(a,b,r)
  return .25*x
}
function gridPoint(px,pz,s,x,z){
  // Mirror clipmap.js. All intervals fold toward a common NE post.
  const r=Math.max(Math.abs(x-s.x+.25*Math.ceil(px)),Math.abs(z-s.z+.25*Math.floor(pz)))
  x-=collapse(-px,r)
  z+=collapse(pz,r)
  return {p:new V(x,height(x,z),z),n:normals(x,z,.51),b:normals(x,z,1.43)}
}
const ab=new V(),ac=new V(),dn=new V(),dm=new V(),cross=new V(),face=new V()
const q=(values,f)=>values.length?+values.sort((a,b)=>a-b)[Math.floor((values.length-1)*f)].toFixed(3):null
// Check both expansion and recess of a locally coherent sheet. A projected
// sign reversal means a face folds back on itself relative to the original.
function inversion(a,b,c,field){
  dn.subVectors(b[field],a[field])
  dm.subVectors(c[field],a[field])
  const linear=cross.crossVectors(dn,ac).dot(face)+cross.crossVectors(ab,dm).dot(face)
  const quad=cross.crossVectors(dn,dm).dot(face)
  const area=face.lengthSq()
  return d=>area+quad*d*d-Math.abs(linear)*d<=0
}
function analyse({geo,x,z,name},s,eye,order){
  const grid=!name,ix=geo.index.array,p=geo.attributes.position,n=geo.attributes.normal
  const points=Array.from({length:grid?geo.userData.vertices:p.count},(_,i)=>{
    if(grid)return gridPoint(p.getX(i),p.getZ(i),s,x,z)
    const v=new V().fromBufferAttribute(p,i)
    v.x+=x;v.z+=z
    return {p:v,n:new V().fromBufferAttribute(n,i),b:broadSide(v.x,v.z)}
  })
  const stats=Array.from({length:order.length},()=>({edges:[],count:0,area:0,fold10:0,fold20:0,fold40:0,wide40:0,crease:0,near:Infinity}))
  const count=Math.min(geo.drawRange.count,ix.length),mid=new V()
  for(let k=0;k<count;k+=3){
    const a=points[ix[k]],b=points[ix[k+1]],c=points[ix[k+2]]
    mid.copy(a.p).add(b.p).add(c.p).multiplyScalar(1/3)
    const d=Math.hypot(mid.x-s.x,mid.z-s.z)
    const index=order.findIndex(end=>d<end)
    if(index<0)continue
    ab.subVectors(b.p,a.p);ac.subVectors(c.p,a.p)
    face.crossVectors(ab,ac)
    const area=.5*face.length()
    if(area<1e-7||Math.abs(face.y)>.64*area*2)continue
    const r=stats[index]
    r.area+=area
    r.count++
    r.near=Math.min(r.near,mid.distanceTo(eye))
    r.edges.push(Math.max(ab.length(),ac.length(),b.p.distanceTo(c.p)))
    const flip=inversion(a,b,c,'n')
    if(flip(.10))r.fold10+=area
    if(flip(.20))r.fold20+=area
    if(flip(.40))r.fold40+=area
    if(inversion(a,b,c,'b')(.40))r.wide40+=area
    if(Math.min(a.n.dot(b.n),b.n.dot(c.n),c.n.dot(a.n))<.866)r.crease+=area
  }
  return stats.flatMap((v,i)=>{
    if(v.area<.5)return []
    const pct=x=>+(100*x/v.area).toFixed(2)
    return [{mesh:name??'DEM',to:order[i],m2:+v.area.toFixed(1),eye:+v.near.toFixed(2),
      p50:q(v.edges,.5),p90:q(v.edges,.9),crease:pct(v.crease),flip10:pct(v.fold10),
      flip20:pct(v.fold20),flip40:pct(v.fold40),wide40:pct(v.wide40)}]
  })
}
function auditEdges({name,geo,x,z}){
  const edges=new Map(),ix=geo.index.array,p=geo.attributes.position
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3],id=Math.min(a,b)*65536+Math.max(a,b)
    edges.set(id,(edges.get(id)??0)+1)
  }
  let open=0,exposed=0,nonManifold=0
  for(const [id,n] of edges){
    if(n>2)nonManifold++
    if(n!==1)continue
    open++
    const a=Math.floor(id/65536),b=id%65536
    const mx=x+.5*(p.getX(a)+p.getX(b)),mz=z+.5*(p.getZ(a)+p.getZ(b))
    if(.5*(p.getY(a)+p.getY(b))>height(mx,mz)-.4)exposed++
  }
  return {name,open,nonManifold,within40cmOrAbove:exposed}
}
const mesh=escarpment(height),requested=process.argv.slice(2),rows=[]
if(requested[0]==='--edges'){
  console.table(blocks.map(auditEdges))
  process.exit(0)
}
const defaults=['wall1','narrows','cap','wall2','wall3','wall4','slab','tower','wall5','lower','sandstone','shoulder','sinNombre','pinyon']
if(requested[0]==='--motion'){
  const sites=requested.length>1?requested.slice(1):defaults
  let samples=0,triangles=0
  for(const name of sites){
    const start=inspectionStart(name)
    if(!start)throw Error('Unknown inspection '+name)
    const {x,z,heading}=start
    let peak=0,change=0,last=0
    // Sample mesh origins along the heading, including positions that
    // would be inaccessible to the car. Count submitted indices before
    // the vertex shader collapses any triangles.
    for(let i=-40;i<=40;i++){
      const u=.5*Math.floor(2*x+i*Math.sin(heading))
      const v=.5*Math.floor(2*z-i*Math.cos(heading))
      const faces=mesh(u,v).drawRange.count/3
      if(last)change=Math.max(change,Math.abs(faces/last-1))
      triangles+=faces
      samples++
      peak=Math.max(peak,faces)
      last=faces
    }
    rows.push({name,peak,maxChangePercent:+(change*100).toFixed(2)})
  }
  console.table(rows)
  console.log({samples,triangles})
  process.exit(0)
}
for(const name of requested.length?requested:defaults){
  const s=inspectionStart(name)
  if(!s)throw Error('Unknown inspection '+name)
  const x=Math.floor(s.x*2)*.5,z=Math.floor(s.z*2)*.5
  const near=blocks.filter(b=>b.geo.boundingBox.distanceToPoint(new V(x-b.x,height(x,z),z-b.z))<40)
  const tests=near.filter(b=>!b.scree).map(b=>b.distance??=clearance(b))
  const camera=new PerspectiveCamera(54,16/9,.14,48000)
  const {state}=driver(s,height,()=>({track:1}))
  chase(camera,state,height,(...p)=>Math.min(...tests.map(test=>test(...p))))(1/60,{yaw:0,pitch:0,zoom:0})
  const intervals=requested.length?[6,10,14,18,26]:[26]
  for(const patch of [{geo:mesh(x,z),x,z},...near])
    for(const row of analyse(patch,s,camera.position,intervals))rows.push({name,...row})
}
console.log('Steep facets (|ny| ≤ .64), annulus outer XZ radius, area, nearest eye-to-centroid and longest triangle edges in m.')
console.log('Area % with >30° normal change, or projected flips at ±10/20/40 cm. wide40 uses 1.43 m DEM stencil (horizontal only on shelves).')
console.table(rows)

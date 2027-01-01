// node scripts/cliff-support.mjs [wall1 sandstone ...]
// node scripts/cliff-support.mjs --coverage sinNombre narrowsBank
// Offline stress check. Use packed land, actual adaptive indices and ring morph.
// The baseline is the bilinear DEM with the 51 cm relief stencil, or the
// indexed shelf with its render normals. This isolates curvature and sampling
// support BEFORE smoothCliff, survey offsets and procedural shader detail.
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Vector3 as V,PerspectiveCamera,Matrix4} from 'three'
import {terrainGrids} from '../src/terrain-grid.js'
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
// Read the same four collapse bands used in the terrain vertex stage.
const source=readFileSync(new URL('../src/clipmap.js',import.meta.url),'utf8').replace(/\s+/g,'')
const bands=[...source.matchAll(/f-=mod\(f,([\d.]+)\)\*smoothstep\(([\d.]+),([\d.]+),radius\)/g)].map(m=>m.slice(1).map(Number))
if(bands.length!==4)throw new Error('Check adaptive terrain fade intervals in clipmap.js')
function collapse(x,r){
  for(const [step,a,b] of bands)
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
// Coverage measures sampling density where the wall is actually visible in
// the opening chase view. A steep triangle's vertical span is the difference
// between its highest and lowest vertices. Count it once per covered pixel.
function coverage(camera,s,near,mesh,grids){
  const w=256,h=160,{floor,min,max}=Math
  camera.updateMatrixWorld()
  const m=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements
  const depth=new Float64Array(w*h),rise=depth.slice(),ny=depth.slice()
  function draw(g,x,z,step){
    const p=g.attributes.position,ix=g.index.array,n=g.userData.vertices??p.count
    const u=new Float64Array(n),v=u.slice(),d=u.slice(),y=u.slice(),slope=u.slice()
    for(let i=0;i<n;i++){
      const a=p.getX(i),b=p.getZ(i)
      // A zero step identifies a surveyed mesh. It occludes DEM samples
      // without contributing its own faces to the heightfield statistics.
      let X=x+a*(step||1),Z=z+b*(step||1)
      if(g.userData.vertices){
        const point=gridPoint(a,b,s,x,z).p
        X=point.x;Z=point.z
      }else if(step){
        const phase=max(Math.abs(X-s.x),Math.abs(Z-s.z))/step
        const edge=step===.25?smooth(130,157,phase):smooth(82,109,phase)
        X-=(a&1)*edge*step
        Z-=(b&1)*edge*step
      }
      X=Math.fround(X);Z=Math.fround(Z)
      const Y=y[i]=step?height(X,Z):p.getY(i)
      slope[i]=step?normals(X,Z,.51).y:1
      const r=d[i]=1/(m[3]*X+m[7]*Y+m[11]*Z+m[15])
      u[i]=(1+r*(m[0]*X+m[4]*Y+m[8]*Z+m[12]))*w*.5-.5
      v[i]=(1+r*(m[1]*X+m[5]*Y+m[9]*Z+m[13]))*h*.5-.5
    }
    for(let t=0;t<min(ix.length,g.drawRange.count);t+=3){
      const i=ix[t],j=ix[t+1],k=ix[t+2]
      if(min(d[i],d[j],d[k])<=0)continue
      const x0=max(0,Math.ceil(min(u[i],u[j],u[k]))),x1=min(w-1,max(u[i],u[j],u[k]))
      const y0=max(0,Math.ceil(min(v[i],v[j],v[k]))),y1=min(h-1,max(v[i],v[j],v[k]))
      if(x0>x1||y0>y1)continue
      const dx=u[j]-u[i],dy=v[j]-v[i],ex=u[k]-u[i],ey=v[k]-v[i],det=dx*ey-dy*ex
      if(step?det<1e-10:Math.abs(det)<1e-10)continue
      for(let z=y0;z<=y1;z++)for(let x=x0;x<=x1;x++){
        const a=((x-u[i])*ey-(z-v[i])*ex)/det,b=((z-v[i])*dx-(x-u[i])*dy)/det
        if(a<0||b<0||a+b>1)continue
        const p=x+z*w,r=d[i]*(1-a-b)+d[j]*a+d[k]*b
        if(r<=depth[p])continue
        depth[p]=r
        rise[p]=max(y[i],y[j],y[k])-min(y[i],y[j],y[k])
        ny[p]=(slope[i]*d[i]*(1-a-b)+slope[j]*d[j]*a+slope[k]*d[k]*b)/r
      }
    }
  }
  const x=floor(2*s.x)*.5,z=floor(2*s.z)*.5
  for(const b of near)draw(b.geo,b.x,b.z,0)
  draw(mesh,x,z,.25)
  draw(grids.bank,x,z,.25)
  for(const step of [.5,1]){
    const i=floor(s.x/step),j=floor(s.z/step),g=step===.5?grids.shoulder:grids.coarse
    draw(g[(i&1)+2*(j&1)],(i&~1)*step,(j&~1)*step,step)
  }
  const all=[],close=[],p=camera.projectionMatrix.elements
  for(let i=0;i<depth.length;i++)if(depth[i]&&ny[i]<.64){
    const r=Math.hypot(1,((2*(i%w)+1)/w-1)/p[0],((2*floor(i/w)+1)/h-1)/p[5])/depth[i]
    if(r<=60)all.push(rise[i])
    if(r<=24)close.push(rise[i])
  }
  const pct=(a,n=a.length)=>n?+(100*a.filter(v=>v>.25).length/n).toFixed(1):null
  return {submitted:mesh.drawRange.count/3,pixels:all.length,p50:q(all,.5),p90:q(all,.9),
    over25pct:pct(all),framePct:pct(all,depth.length),nearPixels:close.length,nearP90:q(close,.9),nearOver25pct:pct(close)}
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
const grids=requested[0]==='--coverage'?terrainGrids():null
if(grids)requested.shift()
for(const name of requested.length?requested:defaults){
  const s=inspectionStart(name)
  if(!s)throw Error('Unknown inspection '+name)
  const x=Math.floor(s.x*2)*.5,z=Math.floor(s.z*2)*.5
  const near=blocks.filter(b=>b.geo.boundingBox.distanceToPoint(new V(x-b.x,height(x,z),z-b.z))<(grids?68:40))
  const tests=near.filter(b=>!b.scree).map(b=>b.distance??=clearance(b))
  const camera=new PerspectiveCamera(54,grids?16/10:16/9,.14,48000)
  const {state}=driver(s,height,()=>({track:1}))
  chase(camera,state,height,(...p)=>Math.min(...tests.map(test=>test(...p))))(1/60,{yaw:0,pitch:0,zoom:0})
  if(grids){
    rows.push({name,...coverage(camera,s,near,mesh(x,z),grids)})
    continue
  }
  const intervals=requested.length?[6,10,14,18,26]:[26]
  for(const patch of [{geo:mesh(x,z),x,z},...near])
    for(const row of analyse(patch,s,camera.position,intervals))rows.push({name,...row})
}
if(grids){
  console.log('Raw DEM at 256×160. Steep pixels to 60 m, vertical p50/p90 in m, percentages spanning >25 cm of steep and whole view. Near ≤24 m.')
}else{
  console.log('Steep facets (|ny| ≤ .64), annulus outer XZ radius, area, nearest eye-to-centroid and longest triangle edges in m.')
  console.log('Area % with >30° normal change, or projected flips at ±10/20/40 cm. wide40 uses 1.43 m DEM stencil (horizontal only on shelves).')
}
console.table(rows)

import * as T from 'three'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {rigDefender} from '../src/defender.js'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {driver} from '../src/drive.js'
import {inspectionStart} from '../src/inspection.js'
import {chase} from '../src/chase.js'
import {directSun,sunset} from '../src/light.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'

// Offline check of the local material and reverse-view transition.
// Run from the game root. No renderer, image output or GPU required.
const bytes=readFileSync('public/defender/1997.glb')
const loader=new GLTFLoader()
loader.register(()=>({name:'NodeTexture',loadTexture:async i=>{const t=new T.Texture(); t.name='tex'+i;return t}}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')

const {root,update}=rigDefender(scene)
const ray=new T.Raycaster()
const sun=sunset.clone().normalize()
const read=k=>readFileSync('public/land/'+k)
const tiles=JSON.parse(read('index.json'))
const size=2048
const coverage=new Map(tiles.map(([x,z,k])=>[x+'_'+z,k]))
const cache=new Map()
const high=new Float32Array(3*gorgeSide*gorgeSide)
function terrain(x,z) {
 const i=Math.floor(x/size), j=Math.floor(z/size), id=i+'_'+j
 const k=coverage.get(id)
 if(!k)return -Infinity
 const n=size/k+1
 if(!cache.has(id))cache.set(id,unpack(inflateSync(read(id+'.bin')),n))
 const data=cache.get(id)
 const u=(x-i*size)/k, v=(z-j*size)/k
 const a=Math.floor(u), b=Math.floor(v), idx=a+b*n
 const base=(data[idx]*(1-u+a)+data[idx+1]*(u-a))*(1-v+b)+(data[idx+n]*(1-u+a)+data[idx+n+1]*(u-a))*(v-b)
 return gorgeHeight(high,x,z,base)
}
function at(name,hold=false){
 const start=inspectionStart(name)
 if(start.x>31800&&start.x<33500)for(let layer=0;layer<3;layer++)high.set(unpack(inflateSync(read('gorge'+layer+'.bin')),gorgeSide),layer*gorgeSide*gorgeSide)
 const roads=trails(); roads.update(start.x,start.z)
 const sim=driver(start,terrain,(x,z)=>({track:roads.mask(x,z)}),createSoil(terrain,roads),roads.pavement)
 const s=sim.state
 for(let i=0;i<60;i++)sim.step(1/120,{throttle:0,steer:0,brake:0,reverse:0})
 const eye=new T.PerspectiveCamera(54,1701/1097,.14,48000)
 const follow=chase(eye,s,terrain)
 const frame=(dt)=>{
   root.position.set(s.x,s.y,s.z)
   root.rotation.set(s.pitch,-s.heading,s.roll,'YXZ');update({...s,dt});root.updateMatrixWorld(true)
   follow(dt,{yaw:0,pitch:0,zoom:0,looking:hold});eye.updateMatrixWorld()
 }
 frame(.016)
 return {sim,s,eye,frame}
}
function exposure(p,dir=sunset,full=false){
 let top=-999,where=0,col=Infinity
 for(let t=2;t<1600;t=full?t+.25:t*1.18){
   const slope=(terrain(p.x+dir.x*t,p.z+dir.z*t)-p.y)/t
   if(slope>top){top=slope;where=t}
   if(slope>dir.y && col===Infinity)col=t
 }
 return {top,where,col,amount:.038+.962*(1-T.MathUtils.smoothstep(top,dir.y-.026,dir.y+.026))}
}

// Direct clearcoat term only. Use Three's GGX visibility, distribution and
// Schlick approximation, with mean scan, the actual panel normals and no
// additional derivative width. No cast shadows from other vehicle parts.
const ss=T.MathUtils.smoothstep
function disc(local,normal,eye,v=0,geo=0){
 const {x,y,z}=local
 const h=y+.077*v
 const side=ss(Math.abs(x),.54,.80)
 const arch=side*(1-ss(Math.hypot(Math.abs(z)-1.189,h-.392),.68,.91))
 const sill=(1-ss(h,.56,.91))*(.56+.44*side)
 const rear=ss(z,1.60,1.79)*(1-ss(h,.77,1.37))
 const fallout=(1-ss(h,.83,1.15))*ss(v,-.34,.58)
 const dust=T.MathUtils.clamp((.012+.34*sill+.23*arch+.084*rear)*(1+.56*v)+.058*fallout,0,.64)
 const n=normal.clone().transformDirection(root.matrixWorld)
 const view=eye.position.clone().sub(root.localToWorld(local.clone())).normalize()
 const half=sun.clone().add(view).normalize()
 const coat=.92*(1-ss(dust,.02,.59))
 const roughness=Math.max(.10,.113+.013*v+geo)*(1-dust)+.73*dust
 const a2=roughness**4
 const NL=Math.max(0,n.dot(sun)),NV=Math.max(0,n.dot(view)),NH=Math.max(0,n.dot(half)),VH=Math.max(0,view.dot(half))
 const F=.04+.96*2**((-5.55473*VH-6.98316)*VH)
 const V=.5/Math.max(1e-6,NL*Math.sqrt(a2+(1-a2)*NV*NV)+NV*Math.sqrt(a2+(1-a2)*NL*NL))
 const D=a2/Math.PI/((NH*NH*(a2-1)+1)**2)
 return {transmit:dust,angle:view.clone().negate().reflect(n).angleTo(sun)*180/Math.PI,rough:roughness,R:.038*4.05*coat*NL*F*V*D}
}
function atPanel(x,y,eye){
 ray.setFromCamera(new T.Vector2(x/850.5-1,1-y/548.5),eye)

 const hit=ray.intersectObjects(objects,false).find(h=>!h.object.material.transparent)
 if(!hit||hit.object.material.name!=='BodyColour_Mat1')return
 const position=root.worldToLocal(hit.point.clone())
 const normal=hit.normal.clone().transformDirection(hit.object.matrixWorld).applyQuaternion(root.quaternion.clone().invert())
 return {position,normal,x,y}
}

const objects=[]
root.traverse(m=>{if(m.isMesh)objects.push(m)})
const fps=30
for(const name of ['sandstone','sinNombre','broadside']){
 const {sim,s,eye,frame}=at(name)
 const start=root.position.clone()
 const origin=root.position.clone().add(new T.Vector3(0,1,0))
 const cut=exposure(origin,sunset,true)
 const panels=[]
 if(name==='sandstone')for(let y=698;y<=892;y+=6)for(let x=938;x<=1122;x+=4){
  const q=atPanel(x,y,eye)
  if(q&&q.position.z>1.813&&q.normal.z>.99)panels.push(q)
 }
 let camera=Infinity,nearCube=Infinity,floor=0,maximum={R:0}
 for(let i=0;i<fps*8;i++){
  const probe=root.position.clone().add(new T.Vector3(0,1.62,0))
  for(const u of [-1,0,1])for(const v of [-1,0,1]){
    const p=new T.Vector3(u,v,-1).unproject(eye)
    camera=Math.min(camera,p.y-terrain(p.x,p.z))
    nearCube=Math.min(nearCube,probe.y-.32-terrain(probe.x+.32*u,probe.z+.32*v))
  }
  floor=Math.max(floor,exposure(root.position.clone().add(new T.Vector3(0,1,0))).amount)
  if(i<fps){
   const amount=directSun(s,terrain)
   for(const q of panels){
    const result=disc(q.position,q.normal,eye)
    if(result.R>maximum.R)maximum={...result,amount,x:q.x,y:q.y,t:i/fps,travel:start.distanceTo(root.position)}
   }
  }
  for(let j=0;j<4;j++)sim.step(1/120,{throttle:0,reverse:1,steer:0,brake:0})
  frame(1/fps)
 }
 console.log(name,{firstBlockedAt:cut.col,camera,nearCube,previousSunFloor:floor})
 if(panels.length)console.log('Original direct red peak',maximum,'current light at the same point',maximum.R*maximum.amount/.038)
}

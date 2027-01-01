// Offline calibration from packed heights only. See docs/relief-sites.md.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {PerspectiveCamera,Vector3} from 'three'
import {inspectionStart} from '../src/inspection.js'
import {unpack} from '../src/decode.js'
import {driver} from '../src/drive.js'
import {trails} from '../src/trails.js'
import {createSoil} from '../src/soil.js'
import {chase} from '../src/chase.js'
import {constrain} from '../src/boundary.js'

const file=name=>readFileSync(new URL('../public/land/'+name,import.meta.url))
const cells=new Map(JSON.parse(file('index.json')).map(([i,j,c])=>[i+'_'+j,c]))
const pages=new Map()
function height(x,z){
  let i=Math.floor(x/2048),j=Math.floor(z/2048),name=i+'_'+j
  let cell=cells.get(name),x0=i*2048,z0=j*2048,n=2048/cell+1
  if(x>31904&&x<33376&&z>-4576&&z<-32){
    // No probe crosses the 32 m blended border of the corridor.
    const layer=Math.floor((z+4608)/1536)
    name='gorge'+layer
    x0=31872
    z0=layer*1536-4608
    cell=.5
    n=3073
  }
  if(!pages.has(name))pages.set(name,unpack(inflateSync(file(name+'.bin')),n))
  const data=pages.get(name),u=(x-x0)/cell,v=(z-z0)/cell
  const a=Math.floor(u),b=Math.floor(v),s=u-a,t=v-b,k=b*n+a
  return (data[k]*(1-s)+data[k+1]*s)*(1-t)+(data[k+n]*(1-s)+data[k+n+1]*s)*t
}
function field(x,z){
  const h=height(x,z)
  function scale(d){
    const w=height(x-d,z)-h,e=height(x+d,z)-h,a=height(x,z-d)-h,b=height(x,z+d)-h
    const gx=(e-w)/(2*d),gz=(b-a)/(2*d)
    return {g:Math.hypot(gx,gz),gx,gz,c:Math.abs(e+w)+Math.abs(a+b),u:Math.max(e,w,a,b)}
  }
  const f=scale(4),m=scale(8),w=scale(16)
  const slope=f.g,rough4=f.c,rough8=m.c,broken=Math.hypot(w.gx-f.gx,w.gz-f.gz)
  const source=Math.max(w.u,height(x+12,z+12)-h,height(x+12,z-12)-h,height(x-12,z+12)-h,height(x-12,z-12)-h)
  return {slope,rough4,rough8,broken,source}
}
const sites=['sandstone','sinNombre','pinyon','lower','elephantNorth','wall1']

function quantile(data,key,f=.5){
  const a=data.map(p=>p[key]).sort((a,b)=>a-b)
  return +a[Math.floor(a.length*f)].toFixed(3)
}
function summarize(points){
  const row={n:points.length}
  for(const key of ['slope','rough4','rough8','broken','source','score'])row[key]=quantile(points,key)
  return {...row,p90:quantile(points,'score',.9),aboveHalf:points.filter(p=>p.score>.5).length}
}

// Candidate activation for comparison, before applying the local normal
// or road clearance. Keep the calibration independent from shader changes.
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
function score({slope,rough4,rough8,broken,source}){
  const brokenSurface=.5*smooth(.9,4,rough4)+.24*smooth(2,9,rough8)+.26*smooth(.12,.47,broken)
  const boost=.85+.15*smooth(8,22,source)
  return smooth(.45,1.1,slope)*Math.max(smooth(1.18,1.9,slope),brokenSurface*boost)
}
function strength(x,z){
  const u=(x-2)/4,v=(z-2)/4,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j
  const at=(a,b)=>score(field(4*a+2,4*b+2))
  return (1-t)*((1-s)*at(i,j)+s*at(i+1,j))+t*((1-s)*at(i,j+1)+s*at(i+1,j+1))
}

const localGrade=(x,z)=>Math.hypot(height(x+.5,z)-height(x-.5,z),height(x,z+.5)-height(x,z-.5))
const all=[],comparison={}
for(const key of sites){
  const {x,z}=inspectionStart(key),patch=[]
  for(let i=-24;i<=24;i++)for(let j=-24;j<=24;j++){
    const a=4*(Math.floor(x/4)+i)+2,b=4*(Math.floor(z/4)+j)+2
    const f=field(a,b)
    patch.push({...f,local:localGrade(a,b),score:score(f)})
  }
  comparison[key]=summarize(patch.filter(p=>p.slope>=.8&&p.slope<1.15))
  all.push(...patch)
  pages.clear()
}
console.log('Matched grade 0.80 to <1.15, medians by stop')
console.table(comparison)
const smoothHills=summarize(all.filter(p=>p.slope>.42&&p.slope<.84&&p.rough4<1&&p.rough8<3))
const steep=summarize(all.filter(p=>p.slope>1.15))
const levelNearWalls=summarize(all.filter(p=>p.local<.15&&p.source>15))
console.table({smoothHills,steep,levelNearWalls})
assert.ok(comparison.sinNombre.rough4>2*comparison.pinyon.rough4)
assert.ok(smoothHills.p90<.1&&steep.aboveHalf>.9*steep.n)

// Two patches visible together from the Sandstone Canyon track.
const start=inspectionStart('shoulder')
const roads=trails()
roads.update(start.x,start.z)
assert.equal(roads.mask(start.x,start.z),1)
assert.ok(!constrain(start.x,start.z).blocked)
const {state,step}=driver(start,height,(x,z)=>({track:roads.mask(x,z)}),createSoil(height,roads),roads.pavement)
const camera=new PerspectiveCamera(54,16/9,.14,48000)
const follow=chase(camera,state,height)
const controls={steer:0,throttle:0,reverse:0,brake:0,yaw:0,pitch:0,zoom:0,looking:false}
follow(1/60,controls)
camera.updateMatrixWorld()
const eye=camera.position
const reach=Math.hypot(eye.x-start.x,eye.z-start.z)
assert.ok(reach>8.5,'shoulder camera blocked by the near bank')
console.log('Horizontal camera reach (m)',reach.toFixed(2))

function trace(u,v){
  const dir=new Vector3(u,v,.5).unproject(camera).sub(eye).normalize()
  const gap=t=>eye.y+t*dir.y-height(eye.x+t*dir.x,eye.z+t*dir.z)
  let hi=.1
  while(hi<85&&gap(hi)>0)hi+=.1
  assert.ok(hi<85,'expected the probe to hit the hillside')
  let lo=hi-.1
  for(let i=0;i<10;i++){
    const m=(lo+hi)*.5
    if(gap(m)>0)lo=m
    else hi=m
  }
  const x=eye.x+hi*dir.x,z=eye.z+hi*dir.z,y=height(x,z)
  return {x,y,z,rise:y-height(start.x,start.z),local:localGrade(x,z),...field(x,z),score:strength(x,z)}
}
function patch(u,v){
  const scores=[]
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)scores.push(trace(u+.02*i,v+.02*j).score)
  const mid=trace(u,v)
  const row={...mid,min:Math.min(...scores),max:Math.max(...scores)}
  return Object.fromEntries(Object.entries(row).map(([k,x])=>[k,+x.toFixed(3)]))
}
const centre=patch(0,0),bank=patch(-.54,.40)
console.table({centre,bank})
assert.ok(centre.max<.1&&bank.min>.8)
assert.ok(centre.local>.4&&centre.local<.8&&bank.local>1.5)
controls.throttle=1
// Include the 1st to 2nd shift and drive through the original 12 m gate.
for(let i=0;i<300;i++){
  step(1/120,controls)
  assert.ok(!state.airborne&&!constrain(state.x,state.z).blocked)
  assert.ok(roads.mask(state.x,state.z)>.5)
}
const travel=Math.hypot(state.x-start.x,state.z-start.z)
assert.ok(travel>12)
console.log('Travel after 2.5 seconds (m)',travel.toFixed(2))

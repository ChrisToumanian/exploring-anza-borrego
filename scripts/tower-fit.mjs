// From the repository root: node scripts/tower-fit.mjs [path/to/strata.glsl] [--report]
// Use local project shaders only. See docs/tower-fit.md for the measurements.
import {readFileSync} from 'node:fs'
import {compileFunction} from 'node:vm'
import assert from 'node:assert/strict'

const args=process.argv.slice(2)
const shader=readFileSync(args.find(s=>s!=='--report')??'src/strata.glsl','utf8')
const {abs,min,max,hypot,floor,sqrt,fround:f}=Math
const clamp=(a,b,c)=>min(c,max(a,b))
const fract=v=>v-floor(v)
const step=(a,b)=>Number(b>=a)
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const vec2=(x,y)=>({x,y})
const dot=(a,b)=>a.x*b.x+a.y*b.y
const centered=a=>vec2(a.x-.5,a.y-.5)
const normalize=a=>{const d=hypot(a.x,a.y);return vec2(a.x/d,a.y/d)}
const mix=(a,b,t)=>typeof a==='number'?a+(b-a)*t:vec2(mix(a.x,b.x,t),mix(a.y,b.y,t))

// bedrock.glsl. Hash arithmetic is sensitive to intermediate precision.
// Round it to float32, then retain double precision for one-sided limits.
const cache=new Map()
function stoneHash(seed){
  if(cache.has(seed))return cache.get(seed)
  let x=fract(f(seed*f(.1031))),y=fract(f(seed*f(.103))),z=fract(f(seed*f(.0973)))
  const m=f(33.33),w=f(f(f(x*f(y+m))+f(y*f(z+m)))+f(z*f(x+m)))
  x=f(x+w);y=f(y+w);z=f(z+w)
  const result={x:fract(f(f(x+y)*z)),y:fract(f(f(x+z)*y)),z:fract(f(f(y+z)*x))}
  cache.set(seed,result)
  return result
}
function warp(x,y,scale=1){
  const u=smoothstep(0,1,fract(x)),v=smoothstep(0,1,fract(y))
  const i=floor(x)+137*floor(y)
  const a=stoneHash(i),b=stoneHash(i+1),c=stoneHash(i+137),d=stoneHash(i+138)
  const ch=k=>(mix(mix(a[k],b[k],u),mix(c[k],d[k],u),v)-.5)*scale
  return {x:ch('x'),y:ch('y'),z:ch('z')}
}

// Evaluate the actual scalar field, including the random contacts and
// the final returned channels. Translate the few vector operations used
// in this section. Only this local shader dialect is supported.
function scalarField(src){
  const start=src.search(/float\s+chipFace\s*=/)
  const end=src.indexOf('\n}',start)
  assert.ok(start>0&&end>start,'missing scalar portion of strataField')
  const shade=src.match(/float stepShade\([^{]+\{([^}]+)\}/)?.[1]
  assert.ok(shade,'missing stepShade')
  const code=src.slice(start,end)
    .replace(/\/\/.*$/gm,'')
    .replace(/\b(float|vec[23])\s+(?=\w+\s*=)/g,'let ')
    .replaceAll('float(','Number(')
    .replace(/\.([rgb])\b/g,(_,c)=>'.'+({r:'x',g:'y',b:'z'})[c])
    .replaceAll('length(q.xz)','hypot(q.x,q.z)')
    .replaceAll('stoneHash(cell+seed).xy-.5','centered(stoneHash(cell+seed))')
    .replaceAll('a.xy-.5','centered(a)').replaceAll('b.xy-.5','centered(b)')
    .replace('return vec4(','return {k,cell,side,bed,channels:vec4(')
    .replace(/\);\s*$/,')}')
  const env={abs,clamp,step,smoothstep,vec2,vec4:(...v)=>v,mix,hypot,normalize,
    dot,centered,min,max,floor,fract,inversesqrt:v=>1/sqrt(v),stoneHash}
  const factory=compileFunction(
    '"use strict"; function stepShade(separation,projection){'+shade.replaceAll('float ','let ')+'}'+
    'return (q,region,y,drift,chip,strike,mass,wear,width,split,broadWeight)=>{let joints;'+code+'}',
    Object.keys(env))
  return factory(...Object.values(env))
}
const scalar=scalarField(shader)

// Mirror just the vector setup of strataField and clasts.glsl bedDatum.
// Sin Nombre has zero influence at every point in this local check.
function column(X,Z,width=.042,blend=0){
  const x=X-32605,z=Z+1445
  const region=smoothstep(16,96,hypot(x,z)),drift=warp(.037*x,.037*z)
  return Y=>{
    const h=Y-148,chip=warp(.23*x+.36*z,.41*h)
    const y=h-.151*x-.026*z+(1.2+4.8*region)*drift.x+.119*chip.y+.044*chip.x
    const strike=vec2(x+.38*z-.18*h,z-.51*x+.22*h)
    const mass=warp(.203*strike.x+.041*y+.48*drift.y,.179*strike.y+.127*y+.48*drift.z)
    const wear=warp(.76*x-.81*z+.81*mass.x,.98*y+.276*z+.81*mass.y)
    const split=warp(.96*x+1.48*z+.76*wear.z,.48*x+2.77*y+.76*wear.x,1-smoothstep(.09,.34,width))
    return scalar({x,y:h,z},region,y,drift,chip,strike,mass,wear,width,split,blend)
  }
}

// Locate each contact by a change in bed ID. No expected ID, procedural
// phase or random seed is used in matching to the measurements.
function contacts(at,Y0,Y1){
  const hits=[]
  let prev=at(Y0).k
  for(let i=1;i<=Math.ceil(10*(Y1-Y0));i++){
    let lo=Y0+(i-1)*.1,hi=min(Y1,Y0+i*.1)
    const next=at(hi).k
    if(next===prev)continue
    assert.equal(next,prev+1,'reversed or skipped bed')
    for(let j=0;j<24;j++){
      const mid=(lo+hi)*.5
      if(at(mid).k===prev)lo=mid
      else hi=mid
    }
    hits.push((lo+hi)*.5)
    prev=next
  }
  return hits
}
function nearest(hits,Y){
  assert.ok(hits.length,'no principal contact in scan')
  return hits.reduce((a,b)=>abs(a-Y)<abs(b-Y)?a:b)
}
function percentile(v,q){
  const ordered=v.slice().sort((a,b)=>a-b),t=q*(v.length-1)
  return mix(ordered[floor(t)],ordered[Math.ceil(t)],fract(t))
}
const describe=v=>[.5,.9].map(q=>percentile(v,q).toFixed(3)).join(' / ')

// Mean of the two calibrated stereo traces in scripts/tower-beds.py.
// Scene coordinates X, Y, Z in metres, rounded to the nearest centimetre.
const traces=[
  ['grey',139.2,[[32602.18,138.82,-1446.42],[32604.24,139.08,-1445.25],[32606.53,139.32,-1443.70],
    [32607.89,139.58,-1442.99],[32609.72,139.98,-1442.58],[32611.09,140.38,-1441.76],
    [32613.62,140.63,-1440.42],[32615.14,140.90,-1440.14]]],
  ['red base',142.8,[[32604.13,142.81,-1444.95],[32606.31,143.06,-1444.10],[32607.90,143.15,-1443.61],
    [32609.67,143.64,-1443.78],[32611.70,143.95,-1443.19],[32613.21,144.09,-1442.79],
    [32614.44,144.12,-1442.18]]],
  ['overhang',153.5,[[32601.36,152.94,-1447.18],[32602.52,153.29,-1446.72],[32603.96,153.36,-1445.05],
    [32605.20,153.49,-1444.59],[32606.09,153.64,-1444.68]]],
  ['upper lip',156.4,[[32601.10,155.84,-1447.19],[32602.21,155.94,-1445.91],[32603.68,156.31,-1445.12],
    [32604.93,156.31,-1444.80],[32606.29,156.38,-1444.82]]]
]
const errors=traces.map(()=>[]),measured=[]
for(const [name,,points] of traces){
  const err=points.map(([x,y,z])=>abs(nearest(contacts(column(x,z),y-1.4,y+1.4),y)-y))
  measured.push(...err)
  console.log(name,points.length,'traced points, median / P90 absolute error (m)',describe(err))
}
console.log('Combined',measured.length,'traced points',describe(measured))

// Fixed control transect across the central 16.9 m. Include contacts
// above and below the four traced beds to check both sides of each plate.
const steps=[0,0,0,0]
let crossings=0
for(const [width,blend] of [[.042,0],[.28,1]])for(let i=-54;i<=115;i++){
  const dx=i*.1,dz=.125*dx
  const at=column(32605+dx,-1445+dz,width,blend)
  const origin=.151*dx+.026*dz
  const hits=contacts(at,134+origin,161+origin)
  if(!blend)traces.forEach(([,h],j)=>errors[j].push(abs(nearest(hits,h+origin)-h-origin)))
  for(const y of hits){
    const a=at(y-1e-6),b=at(y+1e-6)
    assert.equal(b.k,a.k+1)
    a.channels.forEach((v,j)=>{steps[j]=max(steps[j],abs(v-b.channels[j]))})
    crossings++
  }
}
traces.forEach(([,h],j)=>console.log(h,'m reference plane, median / P90 absolute error (m)',describe(errors[j])))
console.log(crossings,'two-sided limits, largest absolute steps in relief (m), occlusion, stain and intactness',
  steps.map(x=>x.toExponential(2)).join(' / '))
if(!args.includes('--report')){
  assert.ok(percentile(measured,.5)<.20&&percentile(measured,.9)<.33,'large residual against the four photographic traces')
  for(const group of errors)assert.ok(percentile(group,.9)<.30,'contact drifts off the surveyed plane')
  assert.ok(steps.every(x=>x<.0001),'discontinuity in a returned field channel')
}

// Report the scale of the visible red cross joints separately. They lean,
// so measure at one height, on a short oblique section through the face.
const at=x=>column(x,-1443.8+.25*(x-32609.6))(144.4)
const joints=[]
for(let i=0;i<108;i++){
  let lo=32608.8+.05*i,hi=lo+.05
  const a=at(lo),b=at(hi)
  if(a.k!==b.k||a.cell===b.cell)continue
  for(let j=0;j<16;j++){
    const mid=.5*(lo+hi)
    if(at(mid).cell===a.cell)lo=mid
    else hi=mid
  }
  joints.push(.5*(lo+hi))
}
const dx=joints.slice(1).map((x,i)=>x-joints[i])
console.log('Red joints at Y 144.4 m, model X',joints.map(x=>x.toFixed(2)),
  'gaps in plan (m)',dx.map(x=>(x*hypot(1,.25)).toFixed(2)))

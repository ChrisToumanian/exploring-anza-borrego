// From the repository root: node scripts/tower-fit.mjs [path/to/strata.glsl] [--report]
// Use local project shaders only. See docs/tower-fit.md for the measurements.
import assert from 'node:assert/strict'
import {strataSampler,percentile} from './strata-sampler.mjs'

const args=process.argv.slice(2)
const column=strataSampler(args.find(s=>s!=='--report'))
const {abs,min,max,hypot}=Math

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

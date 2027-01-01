// From the repository root. Relative depths before terrain guard masks.
// CPU-only chart cuts follow representative tangents, not the displaced mesh.
// For the fold the chart centre and slopes approximate the central bare panel
// projected through ?check=foldSide in scripts/cliff-support.mjs (1701 x 1097).
import assert from 'node:assert/strict'
import {strataSampler,percentile} from './strata-sampler.mjs'
const prior=strataSampler(process.argv[2]??'src/strata.glsl')
const candidate=strataSampler(process.argv[3]??'src/strata.glsl')
const charts={
  fold:(u,v)=>[32578.5-.27*u-.072*v,141.9+v,-1404.2-u+.073*v],
  tower:(u,v)=>[32605+u,148+v,-1445+.125*u],
  aboveTower:(u,v)=>[32600+u,148+v,-1423+.125*u],
  lower:(u,v)=>[32439+u,149+v,-779.4+.14*u],
  elephant:(u,v)=>[32890-.2*u,112+v,-2500+u],
  narrows:(u,v)=>[32840-.02*u,114+v,-3304+u]
}
const opts=[[.027,0],[.18,.56],[.35,1]]
const report=[]
const cm=x=>+(100*x).toFixed(2)
function stats(set){
  return [percentile(set,.5),percentile(set,.9)].map(cm).join('/')
}
function check(name,chart,width,blend){
  const contacts=[[],[]],joints=[[],[]],offsets=[],deltas=[]
  let worst=0,checks=0,clipped=0
  for(let axis=0;axis<=1;axis++)for(let a=-6;a<=6;a+=.5){
    function at(t,field=candidate){
      const [x,y,z]=axis?chart(a,t):chart(t,a)
      return field(x,z,width,blend)(y)
    }
    const same=(p,q)=>p.k===q.k&&p.cell===q.cell
    let left=at(-6)
    for(let i=1;i<=120;i++){
      const t=.1*i-6,right=at(t),orig=at(t,prior)
      assert.ok(same(orig,right),'changed calibrated contact or joint indices')
      const [h,ao]=right.channels
      const delta=h-orig.channels[0]
      assert.ok(Number.isFinite(h+ao)&&ao>=0&&ao<=1)
      offsets.push(Math.abs(delta));deltas.push(delta)
      if(h<-.39||h>.43)clipped++
      if(!same(left,right)){
        // Isolate each change of bed or joint, then sample both sides
        // 0.1 micrometre away. Avoid comparing a back-to-back pair.
        let lo=t-.1,hi=t
        for(let j=0;j<24;j++){
          const mid=.5*(lo+hi)
          if(same(left,at(mid)))lo=mid
          else hi=mid
        }
        const m=.5*(lo+hi)
        const v=at(m-1e-7),w=at(m+1e-7)
        if(!same(v,w)){
          checks++
          for(let j=0;j<4;j++)worst=Math.max(worst,Math.abs(v.channels[j]-w.channels[j]))
        }
        const bed=v.k!==w.k
        if(bed===!!axis&&same(v,at(m-.3))&&same(w,at(m+.3))){
          const target=bed?contacts:joints
          for(const [j,field] of [prior,candidate].entries()){
            // Absolute separation between the two plate interiors.
            const depth=d=>at(m+d,field).channels[0]
            const gap=Math.abs(depth(-.30)-depth(.30))
            target[j].push(gap)
          }
        }
      }
      left=right
    }
  }
  assert.ok(checks>50&&worst<1e-4,'visible discontinuity in '+name+' at '+width+' m, error '+worst)
  if(name==='fold')assert.ok(percentile(joints[1],.5)>(width<.04?.115:.05),'insufficient relief across west joints')
  if(name==='tower')assert.ok(Math.max(...offsets)<1e-6,'registered beds shifted')
  const mean=deltas.reduce((a,b)=>a+b)/deltas.length
  report.push({name,width,checks,worst:worst.toExponential(1),bias:cm(mean),
    offset:stats(offsets),joints:joints.map(stats).join(' -> '),beds:contacts.map(stats).join(' -> '),
    clipPct:cm(clipped/offsets.length)})
}
for(const [name,chart] of Object.entries(charts))for(const [width,blend] of opts)check(name,chart,width,blend)
console.log('Depth in cm (p50/p90). Separation compares plate heights 30 cm on each side of a shared edge.')
console.table(report)

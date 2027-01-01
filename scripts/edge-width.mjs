// node scripts/edge-width.mjs [shader]
// Run from the repository root. The reference keeps the same outcrop mask.
// Check shader output on either side of the detail cutoff, separately
// from the signed offsets used to move vertices.
import {strataSampler} from './strata-sampler.mjs'
import assert from 'node:assert/strict'

const check=strataSampler(process.argv[2])
const ref=strataSampler(process.argv[2],{omitAperture:true})
const sites=[[32605,148,-1445],[32578.5,142,-1404.2],[32607,163,-1480.5],
             [32439,149,-779.4],[32891,112,-2500],[32840,114,-3304]]
const changed=[0,0,0,0]
let vertices=0,distant=0,worst=0
for(const [X,Y,Z] of sites)for(let i=0;i<384;i++){
  const x=X+.34*(i%24-12),z=Z+.42*(Math.floor(i/24)-8)
  const y=Y+.19*(i*53%71-35)
  const at=(field,w,b=0)=>field(x,z,w,b)(y).channels
  // shelfHeight uses vertex spans in metres rather than pixel footprints.
  for(const span of [0,.08,.14,.16,.19,.23,.28,.41,.64,.75,1.2]){
    const w=Math.max(.11,Math.min(.52,.72*span))
    const t=Math.max(0,Math.min(1,(span-.08)/.20)),b=t*t*(3-2*t)
    assert.deepEqual(at(check,w,b),at(ref,w,b))
    vertices++
  }
  for(const w of [0,.008,.017,.027,.055,.085,.09999,.10,.105,.11,.16,.28]){
    const a=at(check,w),prior=at(ref,w)
    assert.ok(a.every(Number.isFinite)&&a[1]>=0&&a[1]<=1)
    a.forEach((v,j)=>{if(v!==prior[j])changed[j]++})
    if(X===32605||w>=.10)assert.deepEqual(a,prior)
    if(w>=.10)distant++
  }
  for(const w of [.022,.10]){
    const a=at(check,w-1e-7),b=at(check,w+1e-7)
    a.forEach((v,j)=>{worst=Math.max(worst,Math.abs(v-b[j]))})
  }
}
assert.ok(changed[0]>500&&changed[1]>500,'edge term missing')
assert.equal(changed[2]+changed[3],0,'mineral or intactness drift')
assert.ok(worst<1e-4,'discontinuous footprint cutoff')
console.log({vertices,distant,changed,worst})

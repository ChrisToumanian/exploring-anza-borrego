// Offline check of the paved paint stencil against the actual RG8 road map.
// Test physical spacing before pixel filtering, lighting and distant fade.
import assert from 'node:assert/strict'
import {trails} from '../src/trails.js'
import {inspectionStart} from '../src/inspection.js'
import roads from '../src/roads.json' with {type:'json'}
import highways from '../src/highways.json' with {type:'json'}

const map=trails()
const {width,data}=map.texture.image
function sample(x,z){
  const u=(x-map.origin.x)*4-.5,v=(z-map.origin.y)*4-.5
  const i=Math.floor(u),j=Math.floor(v),a=2*(i+width*j)+1,b=a+2*width
  const s=u-i,t=v-j
  return ((data[a]*(1-s)+data[a+2]*s)*(1-t)+(data[b]*(1-s)+data[b+2]*s)*t)*8/255
}
function distance(x,z){
  // The shader uses normalized samples, so its multiplier is 4 rather than .5.
  const dx=sample(x+.625,z)-sample(x-.625,z)
  const dz=sample(x,z+.625)-sample(x,z-.625)
  return .5*Math.max(Math.abs(dx),Math.abs(dz))
}

// Keep test stations well inside straight segments, away from junctions
// and end caps where the nearest route can change between the four taps.
function check([x,z],[x1,z1],count=80,startAt){
  const length=Math.hypot(x1-x,z1-z)
  const nx=(z-z1)/length,nz=(x1-x)/length
  map.update((x+x1)/2,(z+z1)/2)
  let before=0,after=0,merged=0,minGap=1,maxGap=0
  for(let i=0;i<count;i++){
    const t=startAt===undefined ? .5+(i/count-.5)*Math.min(.75,80/length) : (startAt+i*.16)/length
    const a=x+(x1-x)*t,b=z+(z1-z)*t
    // Original half-opacity threshold from smoothstep(.025,.109,...).
    if(sample(a,b)>.13-(.025+.109)/2)merged++
    let gap=0,stripes=0,painted=false
    for(let k=-50;k<=50;k++){
      const offset=k*.005,u=a+offset*nx,v=b+offset*nz
      const raw=sample(u,v),t=Math.max(0,Math.min(1,(raw-.26)/.16))
      const fade=t*t*(3-2*t),d=distance(u,v)*(1-fade)+raw*fade
      before=Math.max(before,Math.abs(raw-Math.abs(offset)))
      after=Math.max(after,Math.abs(d-Math.abs(offset)))
      if(d<.073)gap+=.005
      const yellow=Math.abs(d-.13)<.057
      if(!painted&&yellow)stripes++
      painted=yellow
      if(k===0)assert.ok(d<.073)
      if(Math.abs(k)===26)assert.ok(Math.abs(d-.13)<.057)
    }
    assert.equal(stripes,2)
    minGap=Math.min(minGap,gap)
    maxGap=Math.max(maxGap,gap)
  }
  return {count,merged,before,after,minGap,maxGap}
}

const {x,z}=inspectionStart('pavement')
const split=roads.find(r=>r.name==='Split Mountain Road').points
const i=split.findIndex(([a,b])=>Math.hypot(a-x,b-z)<10)
assert.ok(i>=0&&i+1<split.length)
const start=check(split[i],split[i+1],500,Math.hypot(split[i][0]-x,split[i][1]-z))
console.log('Split Mountain Road, metres',start)
const byAngle=new Map()
for(const {points} of highways){
  for(let k=1;k<points.length;k++){
    const p=points[k-1],q=points[k],dx=q[0]-p[0],dz=q[1]-p[1]
    const key=Math.floor(Math.atan2(Math.abs(dz),Math.abs(dx))*36/Math.PI)
    const length=Math.hypot(dx,dz)
    if(length>(byAngle.get(key)?.length??40))byAngle.set(key,{p,q,length})
  }
}
const profiles=[...byAngle.values()].map(({p,q})=>check(p,q))
const range=f=>profiles.map(s=>s[f])
console.log('Other road angles, metres',{bins:profiles.length,
  count:range('count').reduce((a,b)=>a+b),before:Math.max(...range('before')),
  after:Math.max(...range('after')),minGap:Math.min(...range('minGap')),maxGap:Math.max(...range('maxGap'))})
assert.ok(start.merged>0&&profiles.length>=15)
for(const p of [start,...profiles]){
  assert.ok(p.after<.04)
  assert.ok(p.minGap>.10&&p.maxGap<.19)
}

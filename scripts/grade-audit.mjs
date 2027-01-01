// Offline measurements from the same decoded height arrays as the vehicle.
// Sample all nine mapped centre lines at <= 1 m and audit touched tile seams.
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import assert from 'node:assert/strict'
import highways from '../src/highways.json' with {type:'json'}
import {unpack} from '../src/decode.js'
import {gradeHighways} from '../src/grades.js'

const read=f=>readFileSync(new URL('../public/land/'+f,import.meta.url))
const tiles=new Map(JSON.parse(read('index.json')).map(([x,z,k])=>[x+'_'+z,k]))
const pages=new Map(),edges=new Map(),changes=[],timings=[]
const {abs,max,floor,ceil,hypot}=Math

function page(i,j){
  const id=i+'_'+j
  if(!pages.has(id)){
    if(pages.size>=5)pages.delete(pages.keys().next().value)
    const step=tiles.get(id)
    assert.ok(step,'Missing tile '+id)
    const n=2048/step+1,raw=unpack(inflateSync(read(id+'.bin')),n),h=raw.slice()
    const start=performance.now()
    gradeHighways(id,h,n)
    timings.push(performance.now()-start)
    const column=offset=>Float32Array.from({length:n},(_,k)=>h[offset+k*n])
    edges.set(id,[column(0),column(n-1),h.slice(0,n),h.slice(-n)])
    pages.set(id,{raw,h,n,step})
  }
  return pages.get(id)
}

function sample(x,z,raw=false){
  const i=floor(x/2048),j=floor(z/2048),p=page(i,j)
  const {n,step}=p,data=raw?p.raw:p.h
  const u=(x-i*2048)/step,v=(z-j*2048)/step,a=floor(u),b=floor(v)
  const index=a+n*b,t=u-a,w=v-b
  return (data[index]*(1-t)+data[index+1]*t)*(1-w)+(data[index+n]*(1-t)+data[index+n+1]*t)*w
}

function measure({name,points}){
  const s=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[a,b]=points[i]
    s.push(s[i-1]+hypot(a-x,b-z))
  }
  const count=ceil(s.at(-1)),step=s.at(-1)/count
  let previous,prior,was,peak=0,worst=0,bump=0,segment=1
  for(let k=0;k<=count;k++){
    const d=k*step
    while(segment+1<s.length&&d>s[segment])segment++
    const [x,z]=points[segment-1],[a,b]=points[segment]
    const t=(d-s[segment-1])/(s[segment]-s[segment-1])
    const px=x+t*(a-x),pz=z+t*(b-z)
    const y=sample(px,pz),raw=sample(px,pz,true)
    changes.push(abs(y-raw))
    if(k){
      const grade=(y-previous)/step
      peak=max(peak,abs(grade))
      worst=max(worst,abs(raw-prior)/step)
      if(k>1)bump=max(bump,abs(grade-was))
      was=grade
    }
    previous=y
    prior=raw
  }
  const percent=g=>(g*100).toFixed(2)+'%'
  assert.ok(peak<.13&&bump<.025,'Inspect grade on '+name)
  return {name,metres:Math.round(s.at(-1)),original:percent(worst),graded:percent(peak),change:percent(bump)}
}

console.table(highways.map(measure))
// Include all tiles within 18 m of the sampled road, even if the road
// itself stays on the opposite side of a page boundary.
for(const {points} of highways)for(let j=1;j<points.length;j++){
  const [x,z]=points[j-1],[a,b]=points[j],dx=a-x,dz=b-z
  const n=ceil(hypot(dx,dz))
  for(let k=0;k<=n;k++){
    const px=x+dx*k/n,pz=z+dz*k/n
    for(const ox of [-18,18])for(const oz of [-18,18]){
      const i=floor((px+ox)/2048),l=floor((pz+oz)/2048)
      if(!edges.has(i+'_'+l))page(i,l)
    }
  }
}
let shared=0,extra=0,largest=0
for(const [id,a] of edges){
  const [x,z]=id.split('_').map(Number)
  for(const [other,side] of [[(x+1)+'_'+z,1],[x+'_'+(z+1),3]]){
    if(!edges.has(other))continue
    const [lo,hi]=[a[side],edges.get(other)[side-1]].sort((p,q)=>p.length-q.length)
    const ratio=(hi.length-1)/(lo.length-1)
    for(let i=0;i<lo.length;i++){
      assert.equal(lo[i],hi[i*ratio],id+' versus '+other)
      shared++
      if(i===lo.length-1)continue
      for(let j=1;j<ratio;j++){
        const expected=lo[i]+(lo[i+1]-lo[i])*j/ratio
        largest=max(largest,abs(expected-hi[i*ratio+j]))
        extra++
      }
    }
  }
}
assert.ok(largest<=.03125)
const pct=(values,p)=>values.sort((a,b)=>a-b)[floor(p*(values.length-1))].toFixed(4)
console.log(edges.size,'tiles,',shared,'exact seam posts,',extra,'intermediate posts, maximum error',largest,'m')
console.log('95th percentile height change',pct(changes,.95),'m, median page grading time',pct(timings,.5),'ms')

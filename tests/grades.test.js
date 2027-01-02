import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {unpack} from '../src/decode.js'
import {gradeHighways} from '../src/grades.js'
import highways from '../src/highways.json' with {type:'json'}
import grades from '../src/grades.json' with {type:'json'}
import bridges from '../src/bridges.json' with {type:'json'}

const read=file=>readFileSync(new URL('../public/land/'+file,import.meta.url))
const resolution=new Map(JSON.parse(read('index.json')).map(([i,j,k])=>[i+'_'+j,k]))
const cache=new Map()
function page(i,j){
  const id=i+'_'+j
  if(!cache.has(id)){
    if(cache.size>=3)cache.delete(cache.keys().next().value)
    const k=resolution.get(id),n=2048/k+1
    const raw=unpack(inflateSync(read(id+'.bin')),n)
    const h=raw.slice()
    gradeHighways(id,h,n)
    cache.set(id,{raw,h,n,k})
  }
  return cache.get(id)
}
function sample([x,z],original=false){
  const i=Math.floor(x/2048),j=Math.floor(z/2048)
  const {h,raw,n,k}=page(i,j),data=original?raw:h
  const u=(x-2048*i)/k,v=(z-2048*j)/k,a=Math.floor(u),b=Math.floor(v)
  const q=b*n+a,t=u-a,w=v-b
  return (data[q]*(1-t)+data[q+1]*t)*(1-w)+(data[q+n]*(1-t)+data[q+n+1]*t)*w
}
function along(route,distance,offset=0){
  const p=highways[route].points
  for(let j=1;j<p.length;j++){
    const [x,z]=p[j-1],dx=p[j][0]-x,dz=p[j][1]-z,len=Math.hypot(dx,dz)
    if(distance<=len||j===p.length-1)
      return [x+(distance*dx-offset*dz)/len,z+(distance*dz+offset*dx)/len]
    distance-=len
  }
}
function steepest(route,a,b,raw=false){
  let worst=0,prev=sample(along(route,a),raw)
  for(let s=a+1;s<=b;s++){
    const y=sample(along(route,s),raw)
    worst=Math.max(worst,Math.abs(y-prev))
    prev=y
  }
  return worst
}

test('actual bridge spans match the extract and the graded approaches span missing decks',()=>{
  assert.equal(bridges.length,57)
  for(const b of bridges)assert.deepEqual(highways[b.route].points.slice(b.segment,b.segment+2),[b.a,b.b])
  for(const [route,a,b] of [[0,280,396],[0,4720,4850],[5,31405,31670],[6,12820,13060],[7,18250,18400]]){
    assert.ok(steepest(route,a,b,true)>.3)
    assert.ok(steepest(route,a,b)<.09)
  }
  const steep=steepest(1,21756,21886)
  assert.ok(steep>.10&&steep<.13,'retain the steep S2 descent')
})

test('all junction arms join the same terrain plane including divided carriageways',()=>{
  const nodes=new Map(),seen=new Set(),expected=new Set()
  for(const {points} of highways)for(const p of points){
    if(seen.has(String(p)))expected.add(p.map(Math.round).join(','))
    seen.add(String(p))
  }
  grades.roads.forEach(({ties},route)=>{
    for(const s of ties){
      const id=along(route,s).map(Math.round).join(',')
      const height=sample(along(route,s))
      if(nodes.has(id))assert.ok(Math.abs(height-nodes.get(id))<.002)
      nodes.set(id,height)
      assert.ok(steepest(route,Math.max(0,s-12),Math.min(s+12,grades.roads[route].length))<.06)
    }
  })
  assert.deepEqual(new Set(nodes.keys()),expected)
  assert.ok(nodes.size>=31)
})

test('Split Mountain Road has a subtle crown and undisturbed desert beyond the shoulder',()=>{
  const at=d=>sample(along(8,5000,d))
  const crown=at(0)-.5*(at(3.8)+at(-3.8))
  assert.ok(crown>.03&&crown<.065)
  for(const offset of [-18,18])assert.equal(at(offset),sample(along(8,5000,offset),true))
  const untouched=new Float32Array([42,43,44,45])
  gradeHighways('ranges',untouched,2)
  assert.deepEqual([...untouched],[42,43,44,45])
})

test('the 1 m SR 78 tile interpolates between the 2 m edge posts even when loaded first',()=>{
  const fine=page(1,-7),coarse=page(0,-7)
  let modified=0
  for(let d=158;d<=180;d++){
    const a=coarse.n-1+coarse.n*Math.floor(d/2)
    const expected=d%2?(coarse.h[a]+coarse.h[a+coarse.n])*.5:coarse.h[a]
    assert.ok(Math.abs(fine.h[d*fine.n]-expected)<.0001)
    if(fine.h[d*fine.n]!==fine.raw[d*fine.n])modified++
  }
  assert.ok(modified>12)
  cache.clear()
})

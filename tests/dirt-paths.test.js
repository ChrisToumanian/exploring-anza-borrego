import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import dirt from '../src/roads.json' with {type:'json'}
import paved from '../src/highways.json' with {type:'json'}
import paths from '../src/dirt-paths.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const raw=new Set(dirt.flatMap(r=>r.points))
const result=new Set(paths.flatMap(r=>r.points))

test('dirt routes keep the source map, feature order and every shared node',()=>{
  assert.deepEqual(dirt,JSON.parse(readFileSync(new URL('../src/roads.json',import.meta.url))))
  const counts=new Map()
  for(const {points} of [...paved,...dirt])for(const p of points)
    counts.set(String(p),1+(counts.get(String(p))||0))
  assert.deepEqual(paths.map(r=>r.name),dirt.map(r=>r.name))
  for(const [i,{points}] of dirt.entries()){
    const q=paths[i].points
    assert.equal(q[0],points[0])
    assert.equal(q.at(-1),points.at(-1))
    for(const p of points)if(counts.get(String(p))>1)assert.ok(result.has(p))
  }
  for(const pin of ['21801.53,-28694.33','58341.46,1998.58','21952.73,-301.45'])
    assert.ok(result.has([...raw].find(p=>String(p)===pin)))
})

test('sharp turns use tangent circular arcs within the original track corridor',t=>{
  let count=0,peak=0
  for(const [i,route] of dirt.entries()){
    // Only these two controls are refitted to the 10_0 survey floor.
    // Check all adjoining arcs against those exact controls as well.
    const points=route.name==='Arroyo Tapiado'?route.points.map(p=>{
      if(String(p)==='21489.07,1284.83')return [21488.47,1284.83]
      if(String(p)==='21489.4,1292.24')return [21488.81,1292.34]
      return p
    }):route.points
    const q=paths[i].points
    let k=0
    for(let j=0;j<points.length;j++){
      const b=points[j]
      if(result.has(b)){assert.equal(q[k++],b);continue}
      const a=points[j-1],c=points[j+1],start=k
      const from=distance(a,b),to=distance(b,c)
      const u=(b[0]-a[0])/from,v=(b[1]-a[1])/from
      const x=(c[0]-b[0])/to,z=(c[1]-b[1])/to
      const angle=Math.atan2(u*z-v*x,u*x+v*z)
      assert.ok(Math.abs(angle)>.59)
      const back=distance(b,q[k])
      assert.ok(back<.42*Math.min(from,to))
      assert.ok(distance([b[0]-back*u,b[1]-back*v],q[k])<1e-7)
      const r=back/Math.tan(angle/2)
      const centre=[q[k][0]-r*v,q[k][1]+r*u]
      const end=[b[0]+x*back,b[1]+z*back]
      while(k<q.length&&!raw.has(q[k])){
        assert.ok(Math.abs(distance(centre,q[k])-Math.abs(r))<1e-7)
        assert.ok(distance(q[k],q[k-1])>.01)
        k++
        if(distance(end,q[k-1])<1e-7)break
      }
      assert.ok(distance(end,q[k-1])<1e-7)
      assert.ok((k-start)%2===1&&k-start>=3)
      const cut=distance(b,q[(k+start-1)/2])
      assert.ok(cut<=.6)
      peak=Math.max(peak,cut)
      count++
    }
    assert.equal(k,q.length)
  }
  t.diagnostic(count+' curved bends, '+(result.size-raw.size)+' added points, '+peak.toFixed(2)+' m maximum cut')
  assert.ok(count>2000&&result.size<raw.size*1.4)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import mapped from '../scripts/highways-mapped.json' with {type:'json'}
import highways from '../src/highways.json' with {type:'json'}
import dirt from '../src/roads.json' with {type:'json'}
import bridges from '../src/bridges.json' with {type:'json'}

function turns(points){
  const result=[]
  for(let i=1;i<points.length-1;i++){
    const [x,z]=points[i-1],[a,b]=points[i],[u,v]=points[i+1]
    const dx=a-x,dz=b-z,ex=u-a,ez=v-b
    const angle=Math.atan2(dx*ez-dz*ex,dx*ex+dz*ez)
    result.push(Math.abs(angle)*180/Math.PI)
  }
  return result
}

test('the fitted centerlines retain mapped joins, endpoints and entire bridge chords',()=>{
  const seen=new Set(),locked=new Set(dirt.flatMap(r=>r.points.map(String)))
  for(const {points} of mapped)for(const p of points){
    if(seen.has(String(p)))locked.add(String(p))
    seen.add(String(p))
  }
  assert.equal(highways.length,mapped.length)
  for(const [i,{name,points}] of highways.entries()){
    const raw=mapped[i].points
    assert.equal(name,mapped[i].name)
    assert.deepEqual(points[0],raw[0])
    assert.deepEqual(points.at(-1),raw.at(-1))
    const joins=line=>line.filter(p=>locked.has(String(p)))
    assert.deepEqual(joins(points),joins(raw))
    assert.ok(Math.max(0,...turns(points))<3.5,name)
  }
  assert.equal(bridges.length,57)
  for(const {route,segment,a,b} of bridges){
    const source=mapped[route].points
    const index=source.findIndex(p=>String(p)===String(a))
    assert.deepEqual(source.slice(index,index+2),[a,b])
    assert.deepEqual(highways[route].points.slice(segment,segment+2),[a,b])
  }
})

test('the County Line junction is anchored and the eastbound bends turn progressively',()=>{
  const reach=routes=>routes[0].points.filter(([x])=>x>34000&&x<38600)
  const before=reach(mapped),after=reach(highways)
  assert.ok(Math.max(...turns(before))>8)
  assert.ok(Math.max(...turns(after))<1.05)
  const junction=after.findIndex(([x,z])=>x===35734.14&&z===-16314.77)
  assert.ok(junction>0&&turns(after)[junction-1]<.5)
  // The second bend unwinds from ~17° to slightly north of east.
  const turn=after.filter(([x])=>x>37820&&x<38230)
  let previous=Infinity
  for(let i=1;i<turn.length;i++){
    const dx=turn[i][0]-turn[i-1][0],dz=turn[i][1]-turn[i-1][1]
    assert.ok(dx>0&&dz/dx<previous)
    previous=dz/dx
  }
  assert.ok(turn.length>=20&&previous<0)
})

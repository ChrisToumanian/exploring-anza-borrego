import test from 'node:test'
import assert from 'node:assert/strict'
import {Line3,MathUtils,Vector3} from 'three'
import {maskRoutes} from '../src/route-clearance.js'
import roads from '../src/roads.json' with {type:'json'}
import highways from '../src/highways.json' with {type:'json'}

function grid(x,z,n){
  const data=new Float32Array(n*n*4)
  for(let i=0;i<n*n;i++)data.set([131.25+i*.125,i%17,.75,.375],4*i)
  assert.equal(maskRoutes(data,x,z,n),data)
  return data
}

test('a long highway has an 8.5 m clear strip on each side and reaches full density at 15 m',()=>{
  const points=highways.find(r=>r.name==='State Route 78').points
  const i=points.findIndex(([x,z],i)=>i&&Math.hypot(x-points[i-1][0],z-points[i-1][1])>900)
  assert.ok(i>0)
  const [a,b]=points[i-1],[c,d]=points[i]
  const length=Math.hypot(c-a,d-b)
  for(const sign of [-1,1])for(const distance of [0,8.5,10,11.75,13.5,15,17]){
    const x=(a+c)/2-sign*(d-b)*distance/length
    const z=(b+d)/2+sign*(c-a)*distance/length
    const [, ,density,size]=grid(x-2,z-2,1)
    const fade=MathUtils.smoothstep(distance,8.5,15)
    assert.ok(Math.abs(density-.75*fade)<1e-6)
    assert.ok(Math.abs(size-.375*fade)<1e-6)
  }
})

test('4 m texel centres use the closest original segment, including overlapping bends',()=>{
  const x0=32544,z0=-1472,n=24
  const data=grid(x0,z0,n)
  const points=roads.find(r=>r.name==='Fish Creek Wash').points.slice(578,590)
  const lines=points.slice(1).map(([x,z],i)=>new Line3(
    new Vector3(points[i][0],0,points[i][1]),new Vector3(x,0,z)))
  const sample=new Vector3(),nearest=new Vector3()
  let clear=0,untouched=0,overlap=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i
    sample.set(x0+4*i+2,0,z0+4*j+2)
    const ranges=lines.map(line=>line.closestPointToPoint(sample,true,nearest).distanceTo(sample))
    const fade=MathUtils.smoothstep(Math.min(...ranges),8.5,15)
    if(fade===0)clear++
    else if(fade===1)untouched++
    else if(ranges.filter(d=>d<15).length>1)overlap++
    assert.equal(data[4*k],131.25+k*.125)
    assert.equal(data[4*k+1],k%17)
    assert.ok(Math.abs(data[4*k+2]-.75*fade)<1e-6)
    assert.ok(Math.abs(data[4*k+3]-.375*fade)<1e-6)
  }
  assert.ok(clear>0&&untouched>0&&overlap>0)
})

test('moving and resizing the grid preserves overlap without leaving stale road marks',()=>{
  const initial=grid(32544,-1472,24)
  const moved=grid(32556,-1492,36)
  for(let j=0;j<24;j++)for(let i=3;i<24;i++){
    const a=4*(j*24+i),b=4*((j+5)*36+i-3)
    assert.equal(initial[a+2],moved[b+2])
    assert.equal(initial[a+3],moved[b+3])
  }
  const remote=grid(-30000,-30000,36)
  for(let k=0;k<36*36;k++){
    assert.equal(remote[4*k+2],.75)
    assert.equal(remote[4*k+3],.375)
  }
  assert.deepEqual(grid(32544,-1472,24),initial)
})

test('every paved route and the short Carrizo overlook approach clear both scree channels',()=>{
  for(const road of highways){
    const [x,z]=road.points[Math.floor(road.points.length/2)]
    assert.deepEqual([...grid(x-2,z-2,1)],[131.25,0,0,0])
  }
  assert.deepEqual([...grid(28339.33-2,17815.37-2,1)],[131.25,0,0,0])
})

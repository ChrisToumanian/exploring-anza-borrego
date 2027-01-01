import {test} from 'node:test'
import assert from 'node:assert/strict'
import {constrain} from '../src/boundary.js'
import {findRecovery,footingScore} from '../src/recovery.js'
import {axle,width} from '../src/drive.js'
import {startupLevel} from '../src/graphics.js'

const s={x:32590,z:-1420,y:132,heading:0}
const flat=()=>s.y
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('level ground resets nearby and preserves the heading',()=>{
  const pose=findRecovery(s,flat)
  assert.equal(pose.heading,s.heading)
  assert.ok(Math.abs(distance(s,pose)-4)<.001)
  assert.deepEqual(findRecovery(s,flat),pose)
  assert.ok(distance(pose,findRecovery(s,flat,null,[pose]))>=3)
})

test('inspect the wheel patches, underbody, overhead and room to roll out',()=>{
  for(const [dx,dz] of [[width/2,axle/2],[-width/2,-axle/2],[0,0],[0,-4.2],[1,3.3]]){
    assert.equal(footingScore(s,(x,z)=>132+(Math.hypot(x-s.x-dx,z-s.z-dz)<.05?1:0)),Infinity)
  }
  assert.equal(footingScore(s,flat,(x,y,z)=>Math.abs(134.2-y)),Infinity)
  assert.equal(footingScore(s,(x,z)=>132+.22*(x-s.x)),Infinity)
  assert.equal(footingScore(s,()=>NaN),Infinity)
})

test('escape a ledge and leave room to pass a solid overhang',()=>{
  const h=(x,z)=>132+(x>s.x?1.7:0)
  const wall=(x,y,z)=>Math.abs(z-s.z)-8
  const p=findRecovery(s,h,wall)
  assert.ok(Math.abs(p.z-s.z)>10&&Math.abs(p.x-s.x)>1.2)
  assert.ok(Number.isFinite(footingScore(p,h,wall)))
  assert.ok(distance(s,p)<20)
})

test('stay inside the boundary and decline impossible recoveries',()=>{
  const edge=constrain(32590,-35000)
  const p=findRecovery({...s,x:edge.x,z:edge.z},flat)
  assert.ok(p&&!constrain(p.x,p.z,4.7).blocked)
  assert.equal(findRecovery(s,flat,()=>0),null)
  assert.equal(findRecovery(s,(x,z)=>132+.48*(z-s.z)),null)
})

test('a Low link or small device can load reduced assets before the pause menu',()=>{
  assert.equal(startupLevel(null,'',{deviceMemory:4}),0)
  assert.equal(startupLevel(null,'',{hardwareConcurrency:2}),0)
  assert.equal(startupLevel(null,'',{deviceMemory:8,hardwareConcurrency:12}),3)
  assert.equal(startupLevel('2','',{deviceMemory:4}),2)
  assert.equal(startupLevel('3','?quality=low',{}),0)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {constrain} from '../src/boundary.js'
import {findRecovery,footingScore,recoveryRange,recoverySweep,searchRecovery} from '../src/recovery.js'
import {axle,width} from '../src/drive.js'
import {startupLevel} from '../src/graphics.js'

const s={x:32590,z:-1420,y:132,heading:0}
const flat=()=>s.y
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('righting uses the current position on level ground and moves off a ledge',()=>{
  const rolled={...s,overturned:true}
  assert.deepEqual(findRecovery(rolled,flat),{x:s.x,z:s.z,heading:s.heading})
  const edge=x=>132+(x>s.x?2:0)
  const next=findRecovery(rolled,edge)
  assert.ok(distance(s,next)>=3.99)
  assert.ok(Number.isFinite(footingScore(next,edge)))
  assert.ok(distance(s,findRecovery(rolled,flat,null,[s]))>=3.99)
})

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

test('staggered searches can reach isolated sections of wash well beyond the old radius',()=>{
  for(const [cx,cz] of [[-200,-120],[410,200],[242,835]]){
    const h=(x,z)=>132+.86*Math.max(0,Math.hypot(x-s.x-cx,z-s.z-cz)-24)
    const from={...s,y:h(s.x,s.z)}
    const sweep=recoverySweep(from,h)
    let batch=sweep.next(),steps=0
    while(!batch.done){
      batch=sweep.next()
      steps++
    }
    const p=batch.value
    assert.ok(steps>=10&&steps<600)
    assert.ok(p&&distance(s,p)>112&&distance(s,p)<=recoveryRange)
    assert.ok(Math.hypot(p.x-s.x-cx,p.z-s.z-cz)<24)
    assert.ok(Number.isFinite(footingScore(p,h)))
  }
})

test('recovery does not continue sampling if the active game is released',async()=>{
  const controller=new AbortController()
  controller.abort()
  await assert.rejects(searchRecovery(s,()=>assert.fail('cancelled search'),null,[],flat,controller.signal),{name:'AbortError'})
})

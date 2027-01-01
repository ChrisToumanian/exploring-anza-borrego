import test from 'node:test'
import assert from 'node:assert/strict'
import {driver} from '../src/drive.js'
import {constrain} from '../src/boundary.js'

const dt=1/120
const origin={x:33081.8,z:-4307.48,heading:0}
const idle={steer:0,throttle:0,reverse:0,brake:0}
const hill=d=>d>=10&&d<=38?2.7*Math.sin(Math.PI*(d-10)/28)**2:0
const surface=()=>({track:1})
function crossHill(speed,profile=hill) {
  const sim=driver(origin,(_,z)=>100+profile(origin.z-z),surface)
  const s=sim.state
  s.speed=speed
  const samples=[]
  for(let i=0;i<1800&&origin.z-s.z<70;i++){
    const throttle=Math.max(0,Math.min(1,(speed-s.speed)*.7+.22))
    sim.step(dt,{...idle,throttle})
    samples.push({...s,offsets:[...s.offsets]})
  }
  assert.ok(origin.z-s.z>=70)
  return samples
}

test('steering responds sooner and keeps a smaller lock at speed',()=>{
  function turn(speed) {
    const {step,state}=driver(origin,()=>100,surface)
    state.speed=speed
    for(let tick=0;tick<12;tick++)step(dt,{...idle,steer:1})
    return state
  }
  assert.ok(turn(5).steer>.17)
  assert.ok(turn(25).steer<.15)
})

test('speed and crest shape determine lift, minor washboard stays grounded',()=>{
  assert.ok(crossHill(7).every(s=>!s.airborne))
  assert.ok(crossHill(22,d=>.045*Math.sin(1.4*d)).every(s=>!s.airborne))
  const low=crossHill(16).filter(s=>s.airborne)
  const high=crossHill(20).filter(s=>s.airborne)
  assert.ok(low.length>30 && high.length>low.length)
  assert.ok(Math.max(...high.map(s=>s.clearance))>Math.max(...low.map(s=>s.clearance))+.25)
})

test('airborne motion follows gravity with four extended wheels, then lands and settles',()=>{
  const run=crossHill(20)
  const start=run.findIndex(s=>s.airborne)
  const end=run.findIndex((s,i)=>i>start&&!s.airborne)
  assert.ok(start>0 && end-start>60)
  const launch=run[start]
  assert.ok(launch.verticalSpeed>0)
  for(const s of run.slice(start,end)){
    const t=s.airTime
    assert.ok(Math.abs(s.y-(launch.y+launch.verticalSpeed*t-4.905*t*t))<1e-8)
    assert.ok(s.offsets.every(d=>d===-.165))
  }
  assert.ok(run[end].landing>.2 && run[end].landing<=1)
  assert.ok(run.slice(end,end+40).some(s=>s.offsets.some(d=>d>.01)))
  assert.ok(run.slice(end).every(s=>!s.airborne))
  assert.equal(run.at(-1).landing,0)
  assert.ok(Math.abs(run.at(-1).y-100)<.002)
  assert.ok(Math.abs(run.at(-1).verticalSpeed)<.01)
})

test('steer, throttle, brake and reverse cannot change the flight path',()=>{
  const {step,state:s}=driver(origin,(_,z)=>100+hill(origin.z-z),surface)
  s.speed=20
  for(let i=0;i<200&&!s.airborne;i++)step(dt,{...idle,throttle:1})
  assert.ok(s.airborne)
  const speed=s.speed, heading=s.heading
  for(const command of [{steer:1,brake:1},{reverse:1},{steer:-1,throttle:1}]){
    for(let i=0;i<20;i++)step(dt,{...idle,...command})
    assert.ok(s.airborne)
    assert.equal(s.speed,speed)
    assert.equal(s.heading,heading)
  }
})

test('the boundary constrains the car during a jump',()=>{
  const edge=constrain(37000,origin.z)
  const heading=Math.atan2(-edge.nx,edge.nz)
  const x=edge.x+edge.nx*33,z=edge.z+edge.nz*33
  const ground=(u,v)=>100+hill((x-u)*edge.nx+(z-v)*edge.nz)
  const {step,state:s}=driver({x,z,heading},ground,surface)
  s.speed=20
  let contacted=false
  for(let i=0;i<360;i++){
    step(dt,{...idle,throttle:1})
    assert.ok(!constrain(s.x,s.z).blocked)
    if(s.airborne && Math.abs(s.speed)<.1) contacted=true
  }
  assert.ok(contacted)
})

test('an airborne car hitting a cliff drops onto the approach instead of climbing the wall',()=>{
  const ground=(_,z)=>100+hill(origin.z-z)+(origin.z-z>=32?8:0)
  const {step,state:s}=driver(origin,ground,surface)
  s.speed=20
  let hit=false
  for(let tick=0;tick<360;tick++){
    step(dt,{...idle,throttle:Math.max(0,Math.min(1,(20-s.speed)*.7+.22))})
    if(s.airborne && !s.speed)hit=true
    assert.ok(origin.z-s.z+1.85<32 && s.y<105)
  }
  assert.ok(hit && !s.airborne && s.slip>.8)
})

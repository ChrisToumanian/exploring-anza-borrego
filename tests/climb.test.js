import test from 'node:test'
import assert from 'node:assert/strict'
import {driver,axle,width,radius} from '../src/drive.js'
import {dieselDrive} from '../src/transmission.js'

const origin={x:32701.074,z:-1309.953,heading:0}
const dt=1/120
const idle={throttle:0,reverse:0,brake:0,steer:0}
const forward={...idle,throttle:1},reverse={...idle,reverse:1}

function slope(grade,track=0) {
  const {step,state}=driver(origin,(_,z)=>130+(origin.z-z)*grade,()=>({track}))
  function run(command,frames=1){
    for(let i=0;i<frames;i++)step(dt,command)
    return state
  }
  return run
}

test('full throttle crawls up a steep hill and loses more grip on loose ground',()=>{
  const flat=slope(0)(forward,480)
  assert.equal(flat.slip,0)
  assert.equal(flat.wheelSpeed,flat.speed)
  const loose=slope(.85)(forward,480)
  const firm=slope(.85,1)(forward,480)
  assert.ok(loose.z<origin.z-2 && loose.y>132)
  assert.ok(loose.speed>.5 && loose.speed<3 && !loose.airborne)
  assert.ok(loose.slip>.25 && loose.slip<=1 && loose.wheelSpeed>loose.speed+2)
  assert.ok(firm.speed>loose.speed && firm.slip<loose.slip)
})

test('downhill rollback leaves the wheels pulling uphill until the brake is applied',()=>{
  for(const direction of [1,-1]){
    const run=slope(direction*1.3)
    const command=direction>0?forward:reverse
    const s=run(command,480)
    assert.ok(s.speed*direction<-.5 && Math.abs(s.speed)<1.8)
    assert.ok(s.slip>.8 && s.wheelSpeed*direction>4)
    assert.equal(s.brake,0)
    run({...command,brake:1},120)
    assert.equal(s.brake,1)
    assert.equal(s.slip,0)
    assert.equal(s.wheelSpeed,0)
    assert.equal(s.speed,0)
  }
})

test('a held reverse pedal brakes a climbing car, pauses at rest and backs down in low range',()=>{
  const run=slope(.85)
  const s=run(forward,480)
  assert.ok(s.speed>1 && s.slip>.3)
  run(reverse)
  assert.equal(s.brake,1)
  assert.ok(s.speed>1)
  let atRest=0
  for(let tick=0;tick<120 && s.speed>=0;tick++){
    run(reverse)
    if(!s.speed){
      atRest++
      assert.equal(s.wheelSpeed,0)
    }
  }
  assert.ok(atRest*dt>=.12 && atRest*dt<.3)
  assert.ok(s.speed<0 && !s.brake)
  run(reverse,360)
  assert.ok(s.speed<-2 && s.speed>-4)
  assert.equal(s.slip,0)
  assert.equal(s.wheelSpeed,s.speed)
})

test('a ledge arrests the body while wheel slip raises RPM without shifting',()=>{
  const {step,state:s}=driver(origin,(_,z)=>origin.z-z>=8?104:100,()=>({track:0}))
  const motor=dieselDrive()
  let rpm
  for(let tick=0;tick<600;tick++){
    step(dt,forward)
    const engine=motor(tick*dt,s,1)
    assert.equal(engine.gear,0)
    rpm=engine.rpm
  }
  assert.ok(origin.z-s.z>5 && origin.z-s.z<7)
  assert.equal(s.speed,0)
  assert.ok(s.wheelSpeed>5 && s.slip>.8 && rpm>1550)
  for(let tick=0;tick<60;tick++)step(dt,idle)
  assert.equal(s.slip,0)
  assert.equal(s.wheelSpeed,0)
  assert.equal(motor(5.5,s,0).rpm,780)
})

test('front and rear corners stop before a steep wall, including glancing approaches',()=>{
  for(const dir of [1,-1])for(const degrees of [0,-42,42,-78,78]){
    const angle=degrees*Math.PI/180
    const long=Math.cos(angle),side=Math.sin(angle)
    const gap=(x,z)=>5-dir*(origin.z-z)*long-(x-origin.x)*side
    const ground=(x,z)=>130+Math.min(6,Math.max(0,-11*gap(x,z)))
    const {step,state:s}=driver(origin,ground,()=>({track:0}))
    const command=dir>0?forward:reverse
    for(let tick=0;tick<720;tick++){
      step(dt,command)
      assert.ok(Math.abs(s.y-130)<.01 && Math.abs(s.roll)<.03 && Math.abs(s.pitch)<.05)
    }
    // The rear door spare projects beyond the bumper on a straight approach.
    const extent=Math.max((dir>0?1.85:1.84)*long+.85*Math.abs(side),dir<0?2.13*long:0)
    assert.ok(gap(s.x,s.z)>=extent && gap(s.x,s.z)<extent+.22)
    assert.equal(s.speed,0)
    assert.ok(s.slip>.85 && s.wheelSpeed*dir>5)
    for(let tick=0;tick<120;tick++)step(dt,dir>0?reverse:forward)
    assert.ok(s.speed*dir<-2 && gap(s.x,s.z)>extent+.35)
  }
})

test('a narrow step in any one tyre track cannot lift that corner or bury the opposite wheel',()=>{
  for(const dir of [1,-1])for(const side of [1,-1]){
    const ground=(x,z)=>Math.abs(x-origin.x-side*width/2)<.08 && dir*(origin.z-z)>5?134:130
    const {step,state:s}=driver(origin,ground,()=>({track:0}))
    for(let tick=0;tick<480;tick++)step(dt,dir>0?forward:reverse)
    const travel=dir*(origin.z-s.z)
    assert.ok(travel>3 && travel+axle/2+radius<=5)
    assert.equal(s.speed,0)
    assert.ok(s.slip>.85 && Math.abs(s.y-130)<.01)
    assert.ok(s.offsets.every(offset=>Math.abs(offset)<.01))
  }
})

test('a diagonal traverse cannot find extra traction on a steep smooth face',()=>{
  for(const dir of [1,-1]){
    const ground=(x,z)=>130+.85*(dir*(origin.z-z)+x-origin.x)
    const {step,state:s}=driver(origin,ground,()=>({track:1}))
    for(let tick=0;tick<480;tick++)step(dt,dir>0?forward:reverse)
    assert.ok(s.y<130 && s.speed*dir<0)
    assert.ok(s.slip>.85 && s.wheelSpeed*dir>4)
    assert.equal(s.brake,0)
  }
})

test('a turn cannot pivot a bumper through a wall after the wheels stop',()=>{
  const ground=x=>130+Math.min(5,Math.max(0,11*(x-origin.x-2.45)))
  for(const command of [forward,reverse]){
    const {state:s,step}=driver(origin,ground,()=>({track:0}))
    for(let tick=0;tick<360;tick++)step(dt,{...command,steer:1})
    assert.ok(Math.abs(s.heading)>.35 && s.slip>.85)
    const stopped=s.heading
    for(let tick=0;tick<120;tick++)step(dt,{...command,steer:-1})
    assert.equal(s.speed,0)
    assert.equal(s.heading,stopped)
    const reach=1.85*Math.abs(Math.sin(stopped))+.85*Math.abs(Math.cos(stopped))
    assert.ok(s.x+reach<origin.x+2.45)
  }
})

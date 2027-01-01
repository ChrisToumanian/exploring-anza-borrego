import test from 'node:test'
import assert from 'node:assert/strict'
import {driver,radius} from '../src/drive.js'
import {dieselDrive} from '../src/transmission.js'

const origin={x:32575,z:-1434,heading:0},dt=1/120
const up={shiftUp:true},down={shiftDown:true},range={toggleRange:true}
function rig(grade=0){
  const car=driver(origin,(_,z)=>131+grade*(origin.z-z),()=>({track:1}))
  function run(pedal,ticks){
    const c={throttle:Math.max(pedal,0),reverse:Math.max(-pedal,0),steer:0,brake:0}
    for(let i=0;i<ticks;i++)car.step(dt,c)
    return car.state
  }
  return {...car,run}
}

test('the pause preference locks the current forward gear and auto takes it back',()=>{
  const {state:s,shift,run,reset}=rig()
  assert.equal(s.manual,false)
  assert.equal(s.lowRange,false)
  for(const c of [up,down,up])assert.equal(shift(c),undefined)
  assert.equal(s.gear,1)
  run(1,340)
  assert.equal(s.gear,2)
  shift({manual:true})
  assert.equal(s.gear,2)
  run(1,1200)
  assert.ok(s.manual&&s.gear===2&&s.speed>17&&s.speed<17.4)
  assert.match(shift(down),/Slow down/)
  assert.equal(s.gear,2)
  shift({manual:false})
  assert.equal(s.gear,2)
  run(1,480)
  assert.ok(!s.manual&&s.gear>=3&&s.speed>20)
  shift({manual:true})
  reset(origin)
  assert.ok(s.manual&&s.gear===1)
  shift(down)
  assert.equal(s.gear,1)
})

test('manual ratios change torque and RPM, with a brief clutch release on each shift',()=>{
  const {state:s,shift,run}=rig(),motor=dieselDrive()
  shift({manual:true})
  run(1,168)
  const rpm=s.engineRPM,speed=s.speed
  assert.ok(rpm>3000)
  assert.equal(shift(up),undefined)
  assert.equal(s.gear,2)
  run(1,25)
  assert.ok(s.engineRPM<rpm*.70&&s.speed<speed)
  assert.equal(motor(2,s,1).rpm,s.engineRPM)
  run(1,38)
  assert.ok(s.speed>speed&&s.gear===2)
  shift(down)
  assert.equal(s.gear,1)
  run(1,120)
  assert.ok(s.engineRPM>4000&&s.speed>9.4)
  // The driver, not an automatic overrun shift, determines the upper gear.
  for(let gear=2;gear<=5;gear++){
    shift(up)
    run(1,360)
    assert.equal(s.gear,gear)
    const ratio=[0,3.692,2.132,1.397,1,.77][gear]
    const rpm=s.speed*ratio*1.41*3.54*60/(Math.PI*2*radius)
    assert.ok(Math.abs(s.engineRPM-Math.min(4400,rpm))<100)
    assert.equal(motor(gear*3,s,1).rpm,s.engineRPM)
  }
  shift(up)
  assert.equal(s.gear,5)
})

test('low range changes the transfer ratio independently of automatic or manual selection',()=>{
  const {state:s,shift,run,reset}=rig()
  s.speed=5.01*1609.344/3600
  assert.match(shift(range),/5 mph/)
  assert.equal(s.lowRange,false)
  s.speed=5*1609.344/3600
  assert.equal(shift(range),undefined)
  assert.equal(s.manual,false)
  assert.equal(s.lowRange,true)
  reset(origin)
  assert.equal(s.lowRange,true)
  run(1,1800)
  assert.ok(s.gear===5&&s.speed>19&&s.speed<20.2)
  assert.equal(dieselDrive()(15,s,1).rpm,s.engineRPM)
  reset(origin)
  shift({manual:true})
  run(.25,600)
  assert.ok(s.gear===1&&s.speed>1.5&&s.speed<1.7)
  const rpm=s.speed*3.692*3.32*3.54*60/(Math.PI*2*radius)
  assert.ok(Math.abs(s.engineRPM-rpm)<5)
  run(1,600)
  assert.ok(s.speed>4.1&&s.speed<4.3)
  shift(up)
  run(1,600)
  assert.ok(s.gear===2&&s.speed>7&&s.speed<7.4)
  reset(origin)
  assert.ok(s.manual&&s.lowRange&&s.gear===1)
  assert.equal(shift(range),undefined)
  run(1,600)
  assert.ok(!s.lowRange&&s.gear===1&&s.speed>9.9&&s.speed<10.1)
})

test('either range brakes to a stop, backs up and remembers the manual forward gear',()=>{
  for(const low of [false,true]){
    const {state:s,shift,run}=rig()
    if(low)shift(range)
    shift({manual:true})
    shift(up)
    run(1,180)
    const before=s.speed
    run(-1,1)
    assert.ok(s.brake&&s.speed<before&&s.speed>before-.1)
    let still=0
    for(let i=0;i<480;i++){
      run(-1,1)
      if(s.speed===0)still++
    }
    assert.ok(still>=18&&still<=32)
    assert.ok(s.manual&&s.gear===-1&&s.speed<-4)
    if(low)assert.ok(s.speed>-4.6)
    assert.match(shift(up),/reverse/)
    assert.match(shift(range),/5 mph/)
    run(1,480)
    assert.ok(s.speed>6&&s.gear===2)
    assert.equal(s.lowRange,low)
  }
})

test('low first can pull up an 85% bank and still slips back on an unclimbable one',()=>{
  for(const dir of [1,-1])for(const low of [false,true]){
    const {state:s,shift,run}=rig(dir*.85)
    shift({manual:true})
    if(low)shift(range)
    run(dir,600)
    assert.ok(low?dir*s.speed>1.5:dir*s.speed<.1)
    assert.ok(!s.bodyRotation&&!s.airborne)
  }
  const {state:s,shift,run}=rig(1.3)
  shift({manual:true})
  shift(range)
  run(1,600)
  assert.ok(s.speed<-.5&&s.slip>.8&&s.y<131)
})

test('range and gear changes cannot be used as mid-flight or overturned controls',()=>{
  const {state:s,shift}=rig()
  shift({manual:true})
  s.airborne=true
  assert.match(shift(range),/touch down/)
  assert.match(shift(up),/touch down/)
  s.airborne=false
  s.bodyRotation={}
  assert.match(shift(up),/Recover/)
  assert.match(shift(range),/Recover/)
  assert.ok(s.gear===1&&!s.lowRange)
  shift({manual:false})
  assert.equal(s.manual,false)
})

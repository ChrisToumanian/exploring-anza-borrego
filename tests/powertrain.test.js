import test from 'node:test'
import assert from 'node:assert/strict'
import {driver,radius} from '../src/drive.js'
import {dieselTorque,mph,powertrain,roadLoad} from '../src/powertrain.js'

const dt=1/120
const start={x:32575,z:-1434,heading:Math.PI}
const flat=()=>131,firm=()=>({track:1}),loose=()=>({track:0})
const pedal={steer:0,throttle:1,brake:0,reverse:0}
const mphUnit=1609.344/3600
const within=(measured,target,tolerance)=>assert.ok(
  Math.abs(measured-target)<tolerance,measured+' expected within '+tolerance+' of '+target
)

test('300Tdi torque graph, rated output and governor are bounded',()=>{
  assert.equal(dieselTorque(1800),265)
  within(dieselTorque(4000)*4000*Math.PI/30000,83,.02)
  for(let rpm=780;rpm<=4600;rpm+=5){
    const torque=dieselTorque(rpm)
    assert.ok(torque>=0&&torque<=265)
    assert.ok(torque*rpm*Math.PI/30000<83.02)
  }
  assert.equal(dieselTorque(4500),0)
})

test('firm level running reproduces the period 90 road test within measurement tolerance',()=>{
  const {state:s,step}=driver(start,flat,firm)
  const times=[]
  const gates=[20*mphUnit,30*mphUnit,50*mphUnit,60*mphUnit,100/3.6,70*mphUnit]
  let distance=0
  for(let tick=1;tick<=180*120;tick++){
    step(dt,pedal)
    distance+=s.speed*dt
    if(s.speed>=gates[times.length])times.push(tick*dt)
  }
  assert.equal(times.length,gates.length)
  // Only 0-100 km/h and maximum speed are period-test reference values.
  // The intermediate times pin the shape of the simulation's curve.
  for(const [i,target] of [1.63,3.42,9.07,14.18,15.3,20.54].entries())within(times[i],target,.45)
  within(s.speed*3.6,141,1.2)
  assert.equal(mph(s.speed),87)
  assert.equal(s.gear,5)
  within(s.z-start.z,distance,1e-6)
  const old=s.speed
  step(dt,pedal)
  within(s.speed,old,1e-6) // at equilibrium, below the downhill limit
  within(dieselTorque(s.engineRPM)*.77*1.41*3.54*.855/(radius*1746),roadLoad(old),.001)
})

test('R380 selects all five ratios, unloads on shifts and does not skip a gear',()=>{
  const {step,state:s}=driver(start,flat,firm)
  const ratios=[3.692,2.132,1.397,1,.77]
  const shifts=[]
  let last=1
  for(let i=1;i<=120*30;i++){
    const v=s.speed
    step(dt,pedal)
    if(s.gear!==last){
      assert.equal(s.gear,last+1)
      assert.ok(s.speed<v)
      shifts.push({time:i*dt,v})
      last=s.gear
    }
    if(i%120===0&&s.speed>5&&(!shifts.length||i*dt-shifts.at(-1).time>.5)){
      const target=s.speed*ratios[s.gear-1]*1.41*3.54*60/(2*Math.PI*radius)
      within(s.engineRPM,target,160)
    }
  }
  assert.equal(shifts.length,4)
  for(const [i,shift] of shifts.entries()){
    const rpm=shift.v*ratios[i]*1.41*3.54*60/(2*Math.PI*radius)
    within(rpm,i===0?4120:3970,35)
    if(i)assert.ok(shift.time-shifts[i-1].time>2.1)
  }
})

test('speedometer reads signed ground travel as absolute mph, including on ramps and under slip',()=>{
  assert.equal(mph(0),0)
  assert.equal(mph(60*mphUnit),60)
  assert.equal(mph(-12*mphUnit),12)
  for(const reverse of [0,1]){
    const grade=.12,terrain=(_,z)=>131+(z-start.z)*grade
    const {step,state:s}=driver(start,terrain,loose,()=>1)
    const input={...pedal,throttle:1-reverse,reverse}
    let travelled=0,slip=false
    for(let i=0;i<8*120;i++){
      step(dt,input)
      travelled+=Math.abs(s.speed)*dt
      if(mph(s.speed)!==mph(s.wheelSpeed))slip=true
      assert.ok(!s.airborne)
    }
    assert.ok(slip&&travelled>35)
    within(Math.hypot(s.z-start.z,terrain(s.x,s.z)-131),travelled,1e-7)
    assert.ok(Math.abs(s.z-start.z)<travelled)
    assert.equal(s.gear<0,!!reverse)
  }
})

test('rough ground, loose sand and a mixed patch reduce speed gradually',()=>{
  const rough=(x,z)=>131+.038*Math.sin(2.9*(x-start.x)+.4*(z-start.z))*Math.sin(2.1*(z-start.z))
  const mixed=(_,z)=>({track:.5+.5*Math.sin(.048*(z-start.z))})
  const pockets=(_,z)=>.5+.5*Math.cos(.084*(z-start.z))
  function run(height,track,soil){
    const {step,state:s}=driver(start,height,track,soil)
    let peakSlip=0,shifts=0
    for(let i=0;i<120*60;i++){
      const speed=s.speed,gear=s.gear
      step(dt,pedal)
      if(gear!==s.gear)shifts++
      // The mixed line alternates loose pockets and firm patches in
      // addition to the abrupt cross-axle roughness of the gravel run.
      assert.ok(!s.airborne&&s.speed>speed-(soil?2.3:2.1)*dt)
      peakSlip=Math.max(peakSlip,s.slip)
    }
    assert.ok(shifts<=4)
    if(soil)assert.ok(peakSlip>.1)
    return s.speed
  }
  const highway=run(flat,firm),off=run(flat,loose),sand=run(flat,loose,()=>1)
  const gravel=run(rough,loose),variable=run(rough,mixed,pockets)
  assert.ok(highway>off&&off>gravel&&gravel>variable&&variable>sand)
  within(highway,38.3,.6)
  within(off,27.2,.6)
  within(gravel,23.1,.6)
  within(variable,20.44,.7)
  within(sand,14.23,.6)
})

test('road-speed steering obeys the same acceleration limit in either direction',()=>{
  for(const steer of [-1,1]){
    const {step,state:s}=driver(start,flat,firm)
    s.speed=39
    for(let tick=0;tick<360;tick++){
      const before=s.heading
      step(dt,{...pedal,steer})
      assert.ok(Math.abs(s.heading-before)*s.speed/dt<9.7)
    }
    within((s.heading-start.heading)*steer,.73,.06)
  }
})

test('wheelspin cannot select a higher ratio, and coasting through the upshift point is stable',()=>{
  const s={speed:0,wheelSpeed:7.3}
  const pull=powertrain(s,radius)
  for(let i=0;i<240;i++)pull(dt,1)
  assert.equal(s.gear,1)
  assert.ok(s.engineRPM>3000)
  for(let i=0;i<480;i++){
    s.wheelSpeed=s.speed=8+.3*Math.cos(14*i*dt)
    pull(dt,0)
    assert.equal(s.gear,1)
  }
  s.speed=s.wheelSpeed=9.4
  for(let i=0;i<120;i++)pull(dt,1)
  assert.equal(s.gear,2)
  for(let i=0;i<480;i++){
    s.wheelSpeed=s.speed=8+Math.sin(18*i*dt)
    pull(dt,i%50<15?.15:1)
    assert.equal(s.gear,2)
  }
})

test('the same smooth track has different run-up and terminal speeds on asphalt and packed wash',()=>{
  function run(track,soil,pavement){
    const {step,state:s}=driver(start,flat,track,soil,pavement)
    let first=0,sixty=0
    for(let tick=1;tick<=180*120;tick++){
      step(dt,pedal)
      if(tick===120)first=s.speed
      if(!sixty&&s.speed>=60*mphUnit)sixty=tick*dt
    }
    return {speed:s.speed,sixty,first}
  }
  const asphalt=run(firm,undefined,()=>1)
  const dirt=run(firm,undefined,()=>0)
  const off=run(loose,undefined,()=>0)
  const soft=run(loose,()=>1,()=>0)
  assert.deepEqual(asphalt,run(firm))
  within(asphalt.speed,39.07,.2)
  within(dirt.speed,33.3,.25)
  within(off.speed,27.27,.25)
  within(soft.speed,14.23,.25)
  within(dirt.first,asphalt.first,.05)
  within(asphalt.sixty,14.18,.15)
  within(dirt.sixty,17.39,.2)
  assert.ok(off.sixty>dirt.sixty&&!soft.sixty)
})

test('pavement resistance blends across both axles, both sides and reverse',()=>{
  for(const speed of [-8,15]){
    function coast(pavement){
      const {step,state:s}=driver(start,flat,firm,undefined,pavement)
      s.speed=s.wheelSpeed=speed
      step(dt,{...pedal,throttle:0,steer:.3})
      return s
    }
    const road=coast(()=>1),wash=coast(()=>0)
    assert.ok(Math.abs(road.speed)>Math.abs(wash.speed))
    for(const edge of [(x,z)=>+(z>start.z),x=>+(x>start.x),()=>.5]){
      const both=coast(edge)
      within(both.speed,(road.speed+wash.speed)/2,1e-11)
      assert.equal(both.steer,road.steer)
    }
    const one=coast((x,z)=>+(x>start.x&&z>start.z))
    within(one.speed,.25*road.speed+.75*wash.speed,1e-11)
  }
})

test('the pavement correction filters small cross-axle drag without flattening a road',()=>{
  const twist=(x,z)=>131+.006*Math.sign(x-start.x)*Math.sign(z-start.z)
  function coast(terrain,pavement){
    const {step,state:s}=driver(start,terrain,firm,undefined,pavement)
    s.speed=s.wheelSpeed=20
    step(dt,{...pedal,throttle:0})
    return s
  }
  const road=coast(twist,()=>1),wash=coast(twist,()=>0)
  within(road.speed,coast(flat,()=>1).speed,1e-10)
  within(road.rough,.012,1e-10)
  // The changed resistance can affect body pitch. The ground twist
  // measured across each individual axle must remain the same.
  for(const {offsets} of [road,wash]){
    within(offsets[0]-offsets[1],.012,1e-10)
    within(offsets[3]-offsets[2],.012,1e-10)
  }
  assert.ok(wash.speed<coast(flat,()=>0).speed)
})

test('the added track load leaves steep low-range crawls unchanged',()=>{
  const bank=(_,z)=>131+.88*(z-start.z)
  const standard=driver(start,bank,firm)
  const packed=driver(start,bank,firm,undefined,()=>0)
  for(let tick=0;tick<120*5;tick++){
    standard.step(dt,pedal)
    packed.step(dt,pedal)
  }
  assert.ok(standard.state.slip>.1&&standard.state.speed>0)
  assert.deepEqual(standard.state,packed.state)
})

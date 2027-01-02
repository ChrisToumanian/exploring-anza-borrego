import test from 'node:test'
import assert from 'node:assert/strict'
import {driver,axle,width} from '../src/drive.js'

const start={x:32701.074,z:-1309.953,heading:0}
const flat=()=>100, wash=()=>({track:0})
const dt=1/120
const idle={steer:0,throttle:0,reverse:0,brake:0}
const forward={...idle,throttle:1},back={...idle,reverse:1}
function run(sim,pedals,ticks){
  for(let i=0;i<ticks;i++)sim.step(dt,pedals)
  return sim.state
}

test('zero softness reproduces unmodified hard-ground steering, braking and reverse',()=>{
  const ground=(x,z)=>100+.1*Math.sin(x*.3+z*.4)
  const track=()=>({track:1})
  const base=driver(start,ground,track)
  const firm=driver(start,ground,track,()=>0)
  for(const pedals of [{...forward,steer:.4},idle,back,back,{...idle,brake:1}]){
    for(let i=0;i<120;i++)assert.deepEqual(run(firm,pedals,1),run(base,pedals,1))
  }
  assert.deepEqual(firm.state.sink,[0,0,0,0])
})

test('shallow wash deposits settle progressively and recover on firm ground',()=>{
  let softness=.55
  const sim=driver(start,flat,wash,()=>softness)
  const s=sim.state
  let previous=0
  for(let i=0;i<240;i++){
    sim.step(dt,idle)
    assert.ok(s.sink[0]>=previous && s.sink[0]-previous<.002)
    previous=s.sink[0]
  }
  assert.ok(s.sink.every(depth=>depth>.01 && depth<.03))
  assert.ok(Math.abs(s.y+s.sink[0]-100)<.0001)
  assert.equal(s.speed,0)
  assert.equal(s.slip,0)
  softness=0
  run(sim,idle,180)
  assert.deepEqual(s.sink,[0,0,0,0])
  assert.ok(Math.abs(s.y-100)<.0001)
})

test('only the loaded tyre on sand settles, with matching pitch, roll and suspension travel',()=>{
  const frontLeft=(x,z)=>x<start.x && z<start.z?1:0
  const s=run(driver(start,flat,wash,frontLeft),idle,360)
  assert.equal(s.softness,.25)
  assert.ok(s.sink[0]>.03 && s.pitch<0 && s.roll>0)
  assert.deepEqual(s.sink.slice(1),[0,0,0])
  assert.equal(s.grade,0)
  assert.equal(s.rough,0)
  for(let i=0;i<4;i++){
    const f=(i<2?.5:-.5)*axle,r=(i%2-.5)*width
    const tyre=s.y+f*Math.tan(s.pitch)+r*Math.tan(s.roll)+s.offsets[i]
    assert.ok(Math.abs(tyre+s.sink[i]-100)<1e-6)
  }
})

test('soft pockets add limited slip, drag and load transfer in both driving directions',()=>{
  for(const command of [forward,back]){
    const soft=driver(start,flat,wash,()=>1)
    const firm=driver(start,flat,wash,()=>0)
    const dir=command===forward?1:-1
    const s=soft.state
    for(let tick=0;tick<90;tick++){
      soft.step(dt,command)
      firm.step(dt,command)
      assert.ok(s.sink.every(d=>d>=0 && d<=.055))
    }
    assert.ok(dir*s.speed>2 && dir*s.speed<dir*firm.state.speed)
    assert.ok(s.slip>.05 && s.slip<.2 && dir*s.wheelSpeed>dir*s.speed)
    assert.ok((s.sink[2]-s.sink[0])*dir>.004)
    firm.state.speed=s.speed
    run(soft,idle,45)
    run(firm,idle,45)
    assert.ok(Math.abs(s.speed)<Math.abs(firm.state.speed))
    assert.equal(s.slip,0)
    run(soft,{...idle,brake:1},120)
    assert.equal(s.wheelSpeed,0)
  }
})

test('a sand launch clears all four contacts and cannot replay slip on landing',()=>{
  const hill=(_,z)=>{
    const d=start.z-z
    return d>=10 && d<=38 ? 100+2.7*Math.sin(Math.PI*(d-10)/28)**2 : 100
  }
  const {state:s,step}=driver(start,hill,wash,()=>1)
  s.speed=20
  for(let i=0;i<240&&!s.airborne;i++)step(dt,forward)
  assert.ok(s.airborne)
  const speed=s.speed
  for(let i=0;i<240&&s.airborne;i++){
    assert.equal(s.softness,0)
    assert.deepEqual(s.sink,[0,0,0,0])
    assert.equal(s.wheelSpeed,speed)
    step(dt,idle)
  }
  assert.ok(!s.airborne && s.landing>0)
  assert.equal(s.slip,0)
  assert.equal(s.softness,1)
  for(let i=0;i<120;i++)step(dt,idle)
  assert.ok(s.sink.every(depth=>depth>0 && depth<=.055))
})

test('sand does not move a ledge or lift one wheel over an obstacle',()=>{
  const step=(x,z)=>x<start.x && z<start.z-6?105:100
  for(const soft of [0,1]){
    const s=run(driver(start,step,wash,()=>soft),forward,480)
    const travel=start.z-s.z
    assert.ok(travel>3.9 && travel<4.1)
    assert.equal(s.speed,0)
    assert.ok(s.slip>.8 && Math.abs(s.roll)<.01)
    assert.ok(s.y>=99.945 && s.y<=100)
  }
})

test('deep sand costs momentum but all deposits release the vehicle on a firm exit',()=>{
  let previous=Infinity
  for(const softness of [0,.55,.75,.90,1]){
    let soft=softness
    const sim=driver(start,flat,wash,()=>soft),s=sim.state
    run(sim,idle,360)
    const settled=s.sink[0]
    assert.ok(Math.abs(settled-softness*(.036+.007*softness**2))<1e-5)
    run(sim,forward,120)
    const speed=s.speed
    assert.ok(speed>3&&speed<previous)
    previous=speed
    if(softness===1)assert.ok(s.sink[2]>.05&&speed<4)
    soft=0
    run(sim,forward,120)
    assert.ok(s.speed>speed+3&&s.slip===0)
    assert.deepEqual(s.sink,[0,0,0,0])
  }
})

test('low range gives a controlled escape from a soft uphill pocket in both directions',()=>{
  for(const dir of [-1,1]){
    const hill=(_,z)=>100+dir*.52*(start.z-z)
    const sim=driver(start,hill,wash,()=>.95)
    sim.shift({manual:true})
    const command=dir===1?forward:back
    const s=run(sim,command,240),speed=dir*s.speed
    assert.ok(speed<1.1&&s.slip>.14)
    run(sim,{...idle,brake:1},120)
    assert.equal(sim.shift({toggleRange:true}),undefined)
    run(sim,command,480)
    assert.ok(s.lowRange&&dir*s.speed>2.7&&s.slip<.14)
    assert.ok(s.y>104&&!s.bodyRotation&&!s.airborne)
    assert.ok(s.sink.every(d=>d>.03&&d<=.055))
  }
})

test('a deep pocket on one tyre seats that wheel without exhausting the springs',()=>{
  const sand=(x,z)=>x<start.x&&z<start.z?1:0
  sand.pocket=()=>1
  const sim=driver(start,flat,wash,sand)
  const s=run(sim,idle,420)
  assert.ok(s.sink[0]>.15&&s.sink[0]<=.161)
  assert.deepEqual(s.sink.slice(1),[0,0,0])
  assert.ok(s.pitch<0&&s.roll>0&&s.offsets.every(v=>Math.abs(v)<.06))
  for(let i=0;i<4;i++){
    const f=(i<2?.5:-.5)*axle,r=(i%2-.5)*width
    const tyre=s.y+f*Math.tan(s.pitch)+r*Math.tan(s.roll)+s.offsets[i]
    assert.ok(Math.abs(tyre+s.sink[i]-100)<1e-5)
  }
  sim.reset(start)
  assert.deepEqual(s.sink,[0,0,0,0])
})

test('low first and reverse both crawl through a near-rim drift and recover on firm soil',()=>{
  for(const dir of [-1,1]){
    const hill=(_,z)=>100+dir*.22*(start.z-z)
    let loose=true
    const sand=()=>loose?.8:0
    sand.pocket=()=>1
    const sim=driver(start,hill,wash,sand)
    sim.shift({manual:true,toggleRange:true})
    const s=run(sim,idle,420)
    const command=dir>0?forward:back
    run(sim,command,360)
    assert.ok(dir*s.speed>1&&dir*s.speed<2.5&&s.slip>.2)
    assert.ok(s.sink.every(d=>d>.15&&d<=.161))
    loose=false
    run(sim,command,240)
    assert.ok(dir*s.speed>3&&!s.airborne&&!s.bodyRotation)
    assert.deepEqual(s.sink,[0,0,0,0])
  }
})

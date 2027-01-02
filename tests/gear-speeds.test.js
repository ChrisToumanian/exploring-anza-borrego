import test from 'node:test'
import assert from 'node:assert/strict'
import {driver,radius} from '../src/drive.js'
import {dieselDrive} from '../src/transmission.js'

const dt=1/120,start={x:32000,z:-1400,heading:Math.PI}
const pedal={steer:0,throttle:1,reverse:0,brake:0}
const ratios=[3.429,3.692,2.132,1.397,1,.770]
const factor=(gear,low)=>ratios[Math.max(0,gear)]*(low?3.32:1.41)*3.54*60/(2*Math.PI*radius)
const mph=v=>Math.abs(v)/.44704
const near=(n,t,err)=>assert.ok(Math.abs(n-t)<err,n+' expected near '+t)
const build=(low,manual,grade=0)=>{
  const rig=driver(start,(_,z)=>grade*(z-start.z)+100,()=>({track:1}))
  if(low)assert.equal(rig.shift({toggleRange:true}),undefined)
  if(manual)rig.shift({manual:true})
  return rig
}

for(const low of [false,true]){
  const name=low?'low':'high'
  test(name+' range held ratios reach distinct levels below their kinematic limits',t=>{
    const expected=low?[10.10,9.38,16.19,24.60,34.19,44.14]:[24.04,22.34,38.47,57.92,78.71,87.40]
    const audio=dieselDrive()
    let previous=0
    for(const gear of [1,2,3,4,5,-1]){
      const rig=build(low,true)
      const s=rig.state
      const c=gear===-1?{...pedal,throttle:0,reverse:1}:pedal
      for(let i=1;i<gear;i++)rig.shift({shiftUp:true})
      const k=factor(gear,low),limit=4500/k
      let initial
      for(let tick=1;tick<=120*180;tick++){
        rig.step(dt,c)
        if(tick===120*170)initial=s.speed
        if(tick%120===0){
          assert.equal(s.gear,gear)
          assert.ok(s.engineRPM>=720&&s.engineRPM<=4500)
          assert.ok(Math.abs(s.speed)<limit+.01)
          const out=audio(tick*dt,s,1)
          assert.equal(out.rpm,s.engineRPM)
          assert.equal(out.gear,Math.max(0,gear-1))
        }
      }
      near(s.engineRPM,Math.abs(s.speed)*k,.1)
      near(mph(s.speed),expected[Math.max(gear,0)],.045)
      near(s.speed,initial,.008)
      if(gear!==-1){
        assert.ok(s.speed>previous)
        previous=s.speed
      }else assert.ok(s.speed<0)
      if(!low&&gear===5)assert.ok(s.speed<.82*limit,'fifth is power limited')
      t.diagnostic(name+' '+gear+' '+mph(s.speed).toFixed(2)+' mph at '+s.engineRPM.toFixed(0)+' rpm')
    }
  })

  test(name+' automatic accelerates and brakes through every gear without a phantom shift',()=>{
    const {step,state:s}=build(low,false)
    const changes=[1],up=low?[8.74,15.95,23.59,31.07]:[20.56,34.27,52.30,73.04]
    const brake={...pedal,throttle:0,brake:.4}
    for(let tick=0;tick<120*60;tick++){
      const before=s.gear,v=s.speed
      step(dt,tick<120*35?pedal:brake)
      if(before!==s.gear){
        if(s.gear>before){
          near(mph(v),up[before-1],.08)
          assert.ok(s.speed<v,'clutch must briefly unload on every upshift')
        }
        changes.push(s.gear)
      }
    }
    assert.deepEqual(changes,[1,2,3,4,5,4,3,2,1])
    assert.equal(s.speed,0)
    assert.equal(s.engineRPM,720)
    for(let tick=0;tick<10*120;tick++)step(dt,{...pedal,throttle:0,reverse:1})
    assert.equal(s.gear,-1)
    near(s.engineRPM,-s.speed*factor(-1,low),.1)
    near(mph(s.speed),low?10.10:24.04,.045)
  })

  test(name+' downshift guard uses the destination ratio for all four lower gears',()=>{
    for(let from=2;from<=5;from++){
      const {shift,state:s}=build(low,true)
      for(let i=1;i<from;i++)shift({shiftUp:true})
      s.speed=4401/factor(from-1,low)
      assert.match(shift({shiftDown:true}),/Slow/)
      assert.equal(s.gear,from)
      s.speed=4399/factor(from-1,low)
      assert.equal(shift({shiftDown:true}),undefined)
      assert.equal(s.gear,from-1)
    }
  })
}

test('the low automatic can progress through every ratio without flooring the pedal',()=>{
  for(const [throttle,target] of [[.25,1],[.6,2],[.65,3],[.75,4],[.85,5]]){
    const {step,state:s}=build(true,false)
    const c={...pedal,throttle}
    let changes=0
    for(let i=0;i<120*22;i++){
      const g=s.gear
      step(dt,c)
      if(g!==s.gear)changes++
    }
    assert.equal(s.gear,target)
    assert.equal(changes,target-1)
  }
})

test('the automatic holds a sustainable ratio on steep climbs despite a long clutch interruption',()=>{
  for(const [low,grade,throttle] of [[false,.32,.75],[true,.32,.65],[true,.45,.65],[true,.45,.7]]){
    const {step,state:s}=build(low,false,grade)
    const c={...pedal,throttle}
    for(let i=0;i<120*30;i++){
      step(dt,c)
      if(i>120)assert.ok(s.speed>1&&!s.airborne&&!s.bodyRotation)
      assert.equal(s.gear,1)
    }
    assert.ok(s.y>110)
  }
})

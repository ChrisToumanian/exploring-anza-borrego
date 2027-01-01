import test from 'node:test'
import assert from 'node:assert/strict'
import {driver} from '../src/drive.js'

const dt=1/120
const idle={throttle:0,reverse:0,brake:0,steer:0}
function rolling(speed) {
  const {state,step}=driver({x:33081.8,z:-4307.48,heading:0},()=>100,()=>({track:1}))
  state.speed=speed
  function run(input,frames=1) {
    const c={...idle,...input}
    for(let i=0;i<frames;i++)step(dt,c)
    return state.speed
  }
  return {state,run}
}

test('releasing an opposite pedal preserves momentum in both directions',()=>{
  for(const speed of [16,-8]) {
    const pedal=speed>0?'reverse':'throttle'
    for(const release of [idle,{[pedal]:.02},{[speed>0?'throttle':'reverse']:1}]) {
      const {run}=rolling(speed)
      const before=run({[pedal]:1},12)
      const after=run(release)
      assert.ok(Math.abs(before)<Math.abs(speed))
      assert.ok(Math.abs(before)>Math.abs(speed)-1)
      assert.ok(Math.abs(after-before)<.13)
      assert.equal(Math.sign(after),Math.sign(speed))
    }
  }
})

test('braking ramps up, meters force with trigger travel and fades on release',()=>{
  const {run,state}=rolling(12)
  const first=12-run({reverse:1})
  assert.equal(state.brake,1)
  const v=run({reverse:1},23)
  const full=v-run({reverse:1})
  const release=state.speed-run(idle)
  assert.ok(full>first*2 && release<full)
  assert.equal(state.brake,0)
  const light=rolling(12).run({reverse:.25},24)
  assert.ok(v<light && light<rolling(12).run(idle,24))
})

test('held opposite pedal reaches a full stop before changing direction',()=>{
  for(const speed of [6,-6]) {
    const {run}=rolling(speed)
    const opposite=speed>0?{reverse:1}:{throttle:1}
    let stopped=0, changed=false
    for(let i=0;i<240;i++) {
      const v=run(opposite)
      if(v===0) stopped++
      if(v*speed<0) {changed=true;break}
    }
    assert.ok(changed)
    assert.ok(stopped*dt>=.12 && stopped*dt<.3)
  }
})

test('releasing at a stop cancels reverse and dedicated brake holds against throttle',()=>{
  const {run}=rolling(.05)
  assert.equal(run({reverse:1},12),0)
  assert.equal(run(idle,60),0)
  assert.ok(run({throttle:1},60)>0)
  assert.equal(run({throttle:1,brake:1},240),0)
  assert.equal(run({reverse:1,brake:1},120),0)
  assert.equal(run(idle,60),0)
})

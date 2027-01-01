import test from 'node:test'
import assert from 'node:assert/strict'
import {driveLoop} from '../src/drive-loop.js'
import {driver} from '../src/drive.js'

function fixture(advance=()=>{}){
  let time=0,hidden=false,pending
  const draws=[]
  const loop=driveLoop((now,dt)=>{
    draws.push({now,dt})
    advance(dt)
  },()=>hidden,{now:()=>time},{
    setTimeout(fn,delay){
      assert.equal(pending,undefined)
      return pending={fn,when:time+delay}
    },
    clearTimeout(id){if(id===pending)pending=undefined}
  })
  function pump(until){
    while(pending&&pending.when<=until){
      const next=pending
      pending=undefined
      time=next.when
      next.fn()
    }
    time=until
  }
  return {
    draws,pump,
    visible(value){hidden=!value;loop.reset()},
    frame(now){time=now;loop.frame()},
  }
}

test('one ordinary frame per callback with a single fallback timer and no double step on recovery',()=>{
  const f=fixture()
  for(let i=1;i<=90;i++){
    f.pump(i*16)
    f.frame(i*16)
  }
  assert.equal(f.draws.length,90)
  const then=90*16
  f.pump(then+58)
  f.frame(then+59)
  assert.equal(f.draws.length,91)
  f.frame(then+70)
  assert.equal(f.draws.length,92)
  assert.equal(f.draws.at(-1).dt,.012)
})

test('the measured Chrome callback gaps preserve distance under continuous throttle',()=>{
  function run(gaps){
    const {state,step}=driver({x:20000,z:3500,heading:0},()=>150,()=>({track:1}))
    const pedal={steer:0,brake:0,throttle:1,reverse:0}
    let seconds=0
    const f=fixture(dt=>{
      seconds+=dt
      while(seconds>=1/120){
        step(1/120,pedal)
        seconds-=1/120
      }
    })
    for(let t=25;t<=14800;t+=25){
      f.pump(t)
      if(!gaps.some(start=>t>start&&t<start+1028))f.frame(t)
    }
    return state
  }
  const normal=run([]),throttled=run([1800,3450,8250,11300])
  assert.ok(Math.abs(normal.speed-throttled.speed)<.03)
  assert.ok(Math.abs(normal.z-throttled.z)<.25)
  assert.ok(3500-throttled.z>270&&throttled.gear===4)
})

test('brief hitches are recovered gradually and hidden time cannot move the vehicle',()=>{
  const f=fixture()
  f.frame(205)
  for(let i=1;i<=32;i++)f.frame(205+20*i)
  const total=f.draws.reduce((t,r)=>t+r.dt,0)
  assert.ok(Math.abs(total-.845)<1e-6)
  assert.ok(f.draws.every(({dt},i)=>dt<=(i===0?.090:.024)))
  f.frame(1040)
  const length=f.draws.length
  f.visible(false)
  f.pump(71040)
  f.frame(71040)
  assert.equal(f.draws.length,length)
  f.visible(true)
  f.frame(71060)
  assert.equal(f.draws.at(-1).dt,.02)
  f.frame(76060)
  f.frame(76080)
  assert.equal(f.draws.at(-1).dt,.02)
})

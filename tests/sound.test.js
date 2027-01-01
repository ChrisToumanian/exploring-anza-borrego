import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dieselDrive} from '../src/transmission.js'
import {driver} from '../src/drive.js'
import {readFileSync} from 'node:fs'

test('wash acceleration stays close to the recorded range and lets each gear pull',()=>{
  const motor=dieselDrive(),changes=[]
  const car=driver({x:32575,z:-1434,heading:2.62},()=>131,()=>({track:1}))
  const rev=readFileSync(new URL('../public/audio/rev.wav',import.meta.url))
  const recorded=30*76*rev.readUInt32LE(28)/(rev.length-44)
  let last=0,max=0
  for(let i=0;i<120*15;i++){
    const t=i/120
    car.step(1/120,{throttle:1,reverse:0,steer:0,brake:0})
    const {gear,rpm}=motor(t,car.state,1)
    if(gear!==last)changes.push(t)
    max=Math.max(max,rpm)
    last=gear
  }
  assert.equal(changes.length,2)
  assert.ok(changes[0]>=2.1&&changes[1]-changes[0]>=2.1)
  assert.ok(max<recorded*1.13)
  assert.deepEqual(motor(16,{speed:0},0),{gear:0,rpm:780})
})
test('brief speed spikes, flight, coasting and variable frame rate do not cause hunting',()=>{
  for(const hz of [30,60,144]){
    const motor=dieselDrive()
    for(let i=0;i<12*hz;i++){
      const time=i/hz
      const speed=time<3?9:time<4?13:time<6?8+2*Math.sin(30*time):time<9?23:9
      const {gear}=motor(time,{speed,airborne:time>=6&&time<7},time>=7?0:1)
      if(time<3.25)assert.equal(gear,0)
      if(time>3.5)assert.equal(gear,1)
    }
    assert.equal(motor(13,{speed:-4},1).gear,0)
  }
})

test('the loud diesel takes cycle evenly under sustained throttle',()=>{
  for(const [file,pulses] of [['pull',80],['rev',76]]){
    const bytes=readFileSync(new URL('../public/audio/'+file+'.wav',import.meta.url))
    assert.equal(bytes.toString('ascii',36,40),'data')
    assert.equal(bytes.readUInt32LE(24),24000)
    assert.equal(bytes.readUInt16LE(22),1)
    const samples=(bytes.length-44)/2
    const period=samples*4/pulses
    assert.ok(Number.isInteger(period))
    const power=[]
    for(let i=0;i<samples;i+=period){
      let sum=0
      for(let j=0;j<period;j++)sum+=bytes.readInt16LE(44+2*(i+j))**2
      power.push(sum/period)
    }
    const swing=10*Math.log10(Math.max(...power)/Math.min(...power))
    assert.ok(swing<1,file+' has a '+swing.toFixed(2)+' dB repeated level swing')
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {axle,driver,width} from '../src/drive.js'
import {readShelves} from '../src/shelves.js'
import {ledgeHeight} from '../src/ledge-height.js'
import {gorgeHeight,gorgeSide} from '../src/gorge.js'
import {unpack} from '../src/decode.js'

const origin={x:32701.074,z:-1309.953,heading:0}
const dt=1/120
const surface=()=>({track:0})
const pedal=(v,steer=0)=>({throttle:Math.max(v,0),reverse:Math.max(-v,0),brake:0,steer})
const hold={...pedal(0),brake:1}

// The last few centimetres on top rise toward the lip. A perfectly level
// shelf misses the old failure because the bumper never senses a rise.
function shelf(dir,skew,height=.95){
  return (x,z)=>{
    const d=dir*(origin.z-z)-skew*(x-origin.x)
    return d<0?130+height+.03*d:130
  }
}

test('crossing a sloped lip releases each axle progressively in either direction',()=>{
  for(const dir of [1,-1])for(const skew of [0,.33,1.5])for(const height of [.75,1.3]){
    const start={...origin,z:origin.z+dir*3}
    const {state:s,step}=driver(start,shelf(dir,skew,height),surface)
    const drive=pedal(dir*.25)
    for(let i=0;i<720 && dir*(origin.z-s.z)<6;i++){
      const {y,pitch,roll}=s
      step(dt,drive)
      // No single-frame fall or pitch snap as a hub clears a vertical edge.
      assert.ok(Math.abs(y-s.y)<.055)
      assert.ok(Math.abs(pitch-s.pitch)<.05 && Math.abs(roll-s.roll)<.05)
      if(s.clearance>.03)assert.ok(s.airborne && s.verticalSpeed<0)
    }
    assert.ok(dir*(origin.z-s.z)>=6)
    for(let i=0;i<300;i++)step(dt,hold)
    assert.ok(!s.airborne && !s.clearance && !s.slip)
    assert.ok(Math.abs(s.y-130)<.003 && s.offsets.every(d=>Math.abs(d)<.003))
  }
})

test('light pedal and steering release a parked vehicle with one or both trailing tyres up',()=>{
  for(const dir of [1,-1])for(const skew of [-.4,.4])for(const oneUp of [false,true]){
    const start={...origin,z:origin.z-dir*(oneUp?1.04:0)}
    const {state:s,step}=driver(start,shelf(dir,skew),surface)
    assert.ok(oneUp?s.rough>.4:s.rough<.02)
    for(let i=0;i<120;i++)step(dt,hold)
    assert.equal(s.z,start.z)
    const drive=pedal(.12*dir,.12)
    for(let i=0;i<480 && dir*(origin.z-s.z)<4;i++)step(dt,drive)
    assert.ok(dir*(origin.z-s.z)>=4 && dir*s.speed>0)
    assert.equal(s.slip,0)
  }
})

test('a new wall still stops the bumper while the opposite axle is on the shelf',()=>{
  for(const dir of [1,-1]){
    const stepDown=shelf(dir,0)
    const ground=(x,z)=>dir*(origin.z-z)>2.7?131:stepDown(x,z)
    const {state:s,step}=driver(origin,ground,surface)
    for(let i=0;i<360;i++)step(dt,pedal(dir))
    assert.ok(dir*(origin.z-s.z)>.4 && dir*(origin.z-s.z)<.8)
    assert.ok(s.speed===0 && s.slip>.85)
  }
})

test('a single elevated tread can ease off the surveyed Fish Creek talus',()=>{
  const read=name=>inflateSync(readFileSync(new URL('../public/land/'+name+'.bin',import.meta.url)))
  const buf=read('cliffs/talus')
  const {blocks:[block]}=readShelves(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),1)
  const ledge=ledgeHeight(block)
  const heights=new Float32Array(2*gorgeSide*gorgeSide)
  heights.set(unpack(read('gorge1'),gorgeSide),gorgeSide*gorgeSide)
  const terrain=(x,z)=>gorgeHeight(heights,x,z,0)
  const ground=(x,z)=>Math.max(terrain(x,z),ledge(x,z))
  const x=32521.2,z=-1592.1
  for(const f of [-axle/2,axle/2])for(const r of [-width/2,width/2]){
    const lift=ground(x+f,z+r)-terrain(x+f,z+r)
    assert.ok(f>0&&r>0?lift>.5:lift===0)
  }
  for(const dir of [1,-1]){
    const start={x,z,heading:dir*Math.PI/2}
    const {state:s,step}=driver(start,ground,surface)
    const y=s.y
    const drive=pedal(dir*.22)
    for(let i=0;i<480 && s.x-start.x<5;i++)step(dt,drive)
    assert.ok(s.x-start.x>=5 && s.y<y-2 && s.speed*dir>1)
  }
})

test('reset reseats the same state and leaves no suspension, slip, braking or shift history',()=>{
  const stepDown=shelf(1,1.5)
  const ground=(x,z)=>x<origin.x+10?stepDown(x,z):121+.15*(x-origin.x)+.08*(z-origin.z)
  const create=pose=>driver(pose,ground,surface,()=>.82)
  const sim=create({...origin,z:origin.z+3})
  const s=sim.state,{offsets,sink}=s
  const pose={x:origin.x+30,z:origin.z+1,heading:.64}
  function checkReset(){
    const fresh=create(pose)
    assert.equal(sim.reset(pose),s)
    assert.equal(sim.state,s)
    assert.equal(s.offsets,offsets)
    assert.equal(s.sink,sink)
    assert.deepEqual(s,fresh.state)
    for(let i=0;i<180;i++){
      const control=pedal(.65,.2)
      sim.step(dt,control)
      fresh.step(dt,control)
      assert.deepEqual(s,fresh.state)
    }
  }
  for(let i=0;i<480 && !s.airborne;i++)sim.step(dt,pedal(.25))
  assert.ok(s.airborne)
  checkReset()
  for(let i=0;i<360;i++)sim.step(dt,pedal(-1,-.25))
  assert.ok(s.gear===-1 && s.slip>0 && sink.some(d=>d>0))
  sim.step(dt,hold)
  assert.equal(s.brake,1)
  checkReset()
})

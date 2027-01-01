import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {driver} from '../src/drive.js'
import {chase} from '../src/chase.js'
import {findRecovery} from '../src/recovery.js'
import {contains} from '../src/boundary.js'

const origin={x:32500,z:-1500,heading:0},dt=1/120
const idle={steer:0,throttle:0,reverse:0,brake:0,zoom:0,yaw:0,pitch:0}
const firm=()=>({track:1})
const bank=slope=>x=>130+slope*Math.max(-7,Math.min(7,x-origin.x))
const bodyUp=s=>new Vector3(0,1,0).applyQuaternion(s.bodyRotation).y

test('flat turns, a temporary tilt and 40-degree traverses stay on the suspension',()=>{
  for(const slope of [-.84,0,.84]){
    const {step,state:s}=driver(origin,bank(slope),firm)
    s.speed=slope?0:37
    for(let i=0;i<720;i++){
      step(dt,{...idle,steer:slope?0:1})
      assert.equal(s.bodyRotation,null)
    }
  }
  // A single contact spike on a rough channel wall is not a rollover.
  let grade=0
  const drive=driver(origin,x=>130+(x-origin.x)*grade,firm)
  for(let i=0;i<240;i++){
    grade=i>=20&&i<26?1.3:0
    drive.step(dt,idle)
  }
  assert.equal(drive.state.bodyRotation,null)
})

test('an unsupported side slips, trips on the toe and comes to rest on the body',()=>{
  for(const sign of [-1,1]){
    const floor=bank(sign*1.25)
    const {step,state:s,reset}=driver(origin,floor,firm)
    const camera=new PerspectiveCamera()
    const look=chase(camera,s,floor)
    let crossed=false,wentOver=false
    for(let i=0;i<1800;i++){
      step(dt,idle)
      look(dt,idle,i%4===0)
      if(!s.bodyRotation)continue
      assert.ok(Math.abs(s.bodyRotation.lengthSq()-1)<1e-6)
      assert.ok(contains(s.x,s.z))
      assert.ok(Math.abs(camera.quaternion.lengthSq()-1)<1e-6)
      assert.ok(Number.isFinite(s.y+s.speed+s.roll+s.pitch))
      crossed||=bodyUp(s)<.05
      wentOver||=bodyUp(s)<-.8
    }
    assert.ok(crossed&&wentOver)
    assert.ok(s.overturned&&!s.tumbling)
    assert.equal(s.gear,'N')
    assert.equal(s.engineRPM,0)
    assert.ok(sign*(s.x-origin.x)<-7)
    const settled=[s.x,s.y,s.z,s.roll,s.pitch,s.heading]
    for(let i=0;i<120;i++)step(dt,{...idle,throttle:1,steer:1})
    assert.deepEqual([s.x,s.y,s.z,s.roll,s.pitch,s.heading],settled)
    const clear=findRecovery(s,floor,()=>Infinity,[])
    assert.ok(clear)
    reset(clear)
    assert.equal(s.bodyRotation,null)
    assert.ok(!s.tumbling&&!s.overturned&&s.speed===0&&Math.abs(s.roll)<.08)
    for(let i=0;i<60;i++)step(dt,{...idle,throttle:1})
    assert.ok(s.speed>0)
  }
})

test('a full roll back onto four tyres resumes ordinary driving',()=>{
  const {state:s,step}=driver(origin,bank(1.36),firm)
  s.speed=4
  let inverted=false
  for(let i=0;i<1600;i++){
    step(dt,idle)
    inverted||=!!s.bodyRotation&&bodyUp(s)<-.8
  }
  assert.ok(inverted)
  assert.ok(!s.overturned&&!s.tumbling&&s.bodyCenter===null)
  assert.ok(Math.abs(s.roll)<.01)
})

test('reset or map travel immediately clears a live tumble and all angular velocity',()=>{
  const {state:s,step,reset}=driver(origin,bank(1.32),firm)
  for(let i=0;i<128;i++)step(dt,idle)
  assert.ok(s.tumbling)
  reset({...origin,x:origin.x-18})
  for(let i=0;i<240;i++)step(dt,idle)
  assert.equal(s.bodyCenter,null)
  assert.ok(s.bodySpin===0&&s.pitch===0&&s.roll===0&&!s.overturned)
})

test('only sustained extreme breakovers tip the body past the downhill axle',()=>{
  for(const grade of [1.25,-1.25,2.5,-2.5]){
    const floor=(_,z)=>130+grade*Math.max(-7,Math.min(7,z-origin.z))
    const {state:s,step}=driver(origin,floor,firm)
    let first=-1
    for(let i=0;i<1800;i++){
      step(dt,idle)
      if(s.tumbling&&first<0)first=i
      assert.ok(Number.isFinite(s.y+s.pitch+s.roll+s.speed))
    }
    if(Math.abs(grade)<1.5){
      assert.equal(first,-1)
      assert.equal(s.bodyRotation,null)
    }else{
      assert.ok(first>=12&&first<32)
      assert.ok(s.overturned&&!s.tumbling)
      assert.ok((origin.z-s.z)*Math.sign(grade)>5)
      if(grade>0)assert.ok(bodyUp(s)<-.9)
    }
  }
})

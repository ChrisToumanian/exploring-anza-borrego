import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Euler,Vector3} from 'three'
import {driver,axle} from '../src/drive.js'
import {startTumble} from '../src/tumble.js'
import {unpack} from '../src/decode.js'
import {surveyHeight} from '../src/landmark-terrain.js'

const atlas=unpack(inflateSync(readFileSync('public/land/landmark-survey.bin')),2049)
const height=(x,z)=>surveyHeight(atlas,x,z,-1000)
const dirt=()=>({track:0}),dt=1/120
const pedal=(v,steer=0,brake=0)=>({steer,throttle:Math.max(0,v),reverse:Math.max(0,-v),brake})
const distance=(s,p)=>Math.hypot(s.x-p.x,s.z-p.z)
const idle=pedal(0)

// Lower edges of both bumpers, spare and sills in the rendered vehicle's
// frame. Transform them using the suspended body pose, separately from the
// driver's fitted wheel plane.
const lower=[
  [-.82,.55,-1.85],[0,.55,-1.85],[.82,.55,-1.85],
  [-.82,.51,1.85],[.82,.51,1.85],[0,.79,2.136],
  [-.83,.54,0],[.83,.54,0]
]
const orientation=new Euler(),point=new Vector3()
function gap(s){
  orientation.set(s.pitch,-s.heading,s.roll,'YXZ')
  let clearance=Infinity
  for(const xyz of lower){
    point.fromArray(xyz).applyEuler(orientation).add(s)
    clearance=Math.min(clearance,point.y-height(point.x,point.z))
  }
  return clearance
}

test('a Defender parked nose-down at the foot of a surveyed bank can back out',()=>{
  // Off-axis placements near the viewpoints, not the fast-travel spawns.
  for(const [x,z,heading,turn,clear] of [
    [21412.835,-30021.256,-1.332,0,2.4], // Fonts Point, -31.4° pitch
    [21412.835,-30021.256,-1.332,1,3.1],
    [15348.093,-6891.878,1.842,0,4], // Heart Attack Hill, crest under the centre
    [25901.915,3413.505,1.125,0,4] // Diablo Drop-Off
  ]){
    const p={x,z,heading},{step,state:s}=driver(p,height,dirt)
    assert.ok(s.pitch<-.48&&Math.abs(s.roll)>.38)
    const command=pedal(-1,turn),startY=s.y
    for(let i=0;i<540&&distance(p,s)<clear;i++){
      const y=s.y
      step(dt,command)
      assert.ok(!s.bodyRotation&&!s.airborne)
      assert.ok(Math.abs(s.y-y)<.03)
      assert.ok(gap(s)>.10)
      assert.ok(s.y-height(s.x,s.z)>-.40)
    }
    assert.ok(distance(p,s)>=clear&&s.speed<0&&s.y>startY+.65)
  }
})

test('sideways scrub needs loose ground, wheelspin and steering and never pivots for free',()=>{
  const p={x:21405.922,z:-30003.1,heading:.168}
  for(const [turn,brake,paved] of [[0,0,0],[1,1,0],[1,0,1],[1,0,0]]){
    const {state:s,step}=driver(p,height,dirt,undefined,()=>paved)
    const startY=s.y,command=pedal(-1,turn,brake)
    for(let i=0;i<210;i++){
      const last={x:s.x,z:s.z,heading:s.heading}
      step(dt,command)
      const moved=distance(last,s)
      assert.ok(moved<=.49*dt)
      // A small residual wheel yaw decays as the tread starts to skid.
      assert.ok(Math.abs(last.heading-s.heading)<=moved/axle+(moved?3e-6:1e-8))
      assert.ok(!s.bodyRotation&&gap(s)>.015)
    }
    if(!turn||brake||paved){
      assert.ok(distance(p,s)<.001&&Math.abs(s.heading-p.heading)<.001)
    }else{
      assert.ok(s.slip>.8&&distance(p,s)>.36&&s.y<startY-.20)
      assert.ok(s.x<p.x&&s.heading<p.heading-.14)
    }
  }
})

test('compression braking meters both directions downhill and the service brake can hold',()=>{
  const p={x:32500,z:-1500,heading:0}
  for(const dir of [-1,1]){
    const slope=(_,z)=>130+.8*dir*(z-p.z)
    for(const [trigger,lo,hi] of [[0,.6,1.15],[.16,1.3,1.85],[1,3.2,4.4]]){
      const {state:s,step}=driver(p,slope,dirt)
      const command=pedal(dir*trigger)
      for(let i=0;i<480;i++)step(dt,command)
      assert.ok(dir*s.speed>lo&&dir*s.speed<hi&&!s.bodyRotation)
      for(let i=0;i<120;i++)step(dt,pedal(0,0,1))
      assert.equal(s.speed,0)
    }
  }
})

test('a tipped vehicle which lands on its tyres across a steep Fonts bank can drive again',()=>{
  const p={x:21420.208,z:-29988.628,heading:-2.886}
  const {step,state:s}=driver(p,height,dirt)
  let frames=0,up=1,last
  for(let i=0;i<1560;i++){
    if(s.bodyRotation){
      up=new Vector3(0,1,0).applyQuaternion(s.bodyRotation).y
      last={x:s.x,y:s.y,z:s.z}
    }
    step(dt,frames?idle:pedal(.25,-.302))
    if(s.bodyRotation)frames++
    if(frames&&!s.bodyRotation)break
  }
  assert.ok(frames>100&&up>.73&&up<.83)
  assert.ok(!s.tumbling&&!s.overturned&&s.bodyCenter===null)
  assert.ok(distance(last,s)<.05&&Math.abs(s.y-last.y)<.05)
  for(let i=0;i<120;i++)step(dt,pedal(-1,1))
  assert.ok(s.engineRPM>0&&distance(last,s)>.8)
})

test('alternating tyre and sill contact settles on a steep ledge without creeping forever',()=>{
  const p={x:21460.188,z:-30013.305,heading:3.554}
  const {state:s}=driver(p,height,dirt)
  // Rigid pose reached on the last bounce of a roll down the eastern face.
  Object.assign(s,{y:365.627,pitch:63.589*Math.PI/180,roll:-10.308*Math.PI/180})
  const solve=startTumble(s,height,0,0,0)
  let result
  for(let i=0;i<480&&!result;i++)result=solve(dt)
  assert.equal(result,'rest')
  assert.ok(s.overturned&&!s.tumbling&&distance(s,p)<.02&&s.bodySpin===0)
})

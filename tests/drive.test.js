import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {chase} from '../src/chase.js'
import {driver} from '../src/drive.js'
import {readPad} from '../src/controls.js'
import {contains,constrain} from '../src/boundary.js'
const idle=readPad()
const flat=()=>100, surface=()=>({track:1})
const sim=()=>driver({x:33081.8,z:-4307.48,heading:0},flat,surface)
test('right on mouse and right stick both turn the view right, left turns left',()=>{
  for(const dx of [1,-1]){
    const pad=readPad({buttons:[],axes:[0,0,dx,0]})
    for(const yaw of [dx*.4,pad.yaw*.4]){
      const camera=new PerspectiveCamera()
      const s=sim().state
      chase(camera,s,flat)(1/60,{...idle,looking:true,yaw})
      assert.ok(camera.getWorldDirection(new Vector3()).x*dx>0)
      assert.equal(s.heading,0)
    }
  }
})
test('look up clears the ground, comes close to the back of the car and recenters',()=>{
  const camera=new PerspectiveCamera(), s=sim().state
  const follow=chase(camera,s,flat)
  follow(1/60,idle)
  const back=camera.position.z-s.z
  follow(1/60,{...idle,looking:true,pitch:-2})
  assert.ok(camera.getWorldDirection(new Vector3()).y>.98)
  assert.ok(camera.position.y>101 && camera.position.z-s.z<back*.6)
  s.speed=8
  for(let i=0;i<360;i++)follow(1/60,idle)
  assert.ok(camera.getWorldDirection(new Vector3()).y<0)
  assert.ok(camera.position.z-s.z>7)
})
test('analog triggers drive, brake and reverse, steering turns toward the stick',()=>{
  const {step,state:s}=sim()
  const input=(steer,right,left)=>readPad({axes:[steer,0,0,0],buttons:Array.from({length:8},(_,i)=>({value:i===7?right:i===6?left:0}))})
  for(let i=0;i<120;i++)step(1/120,input(.5,.85,0))
  assert.ok(s.speed>5&&s.heading>0&&s.x>33081.8&&s.z<-4307.48)
  step(1/120,input(0,0,1))
  assert.ok(s.brake>.9)
  for(let i=0;i<220;i++)step(1/120,input(0,0,1))
  assert.ok(s.speed<-3)
  for(let i=0;i<130;i++)step(1/120,{...idle,brake:1})
  assert.equal(s.speed,0)
})
test('full throttle cannot cross the east boundary',()=>{
  const edge=constrain(72000,-18000)
  assert.ok(edge.blocked)
  const {step,state:s}=driver({x:edge.x+edge.nx*120,z:edge.z+edge.nz*120,
    heading:Math.atan2(-edge.nx,edge.nz)},flat,surface)
  for(let i=0;i<18000;i++)step(1/120,{...idle,throttle:1})
  assert.ok(contains(s.x,s.z))
  assert.ok(Math.hypot(s.x-edge.x,s.z-edge.z)<.1)
})

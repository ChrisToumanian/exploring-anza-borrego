import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {chase} from '../src/chase.js'
import {driver} from '../src/drive.js'
import {readPad} from '../src/controls.js'

const idle=readPad()
const level=()=>100
const pose=()=>({x:0,z:0,y:100,heading:0,pitch:0,roll:0,speed:0})

test('backing from 4 m to 2.2 m at a vertical wall never raises the lens to its rim',()=>{
  for(const fps of [30,60,120]){
    const camera=new PerspectiveCamera()
    const s={...pose(),speed:-1,z:-4}
    const follow=chase(camera,s,(_,z)=>z>=0?132:100)
    let last
    for(let i=0;i<=1.8*fps;i++){
      s.z=-4+i/fps
      follow(1/fps,idle)
      const {y,z}=camera.position
      assert.ok(z<-.27&&z>-.30,'lens at '+z)
      assert.ok(y>102.4&&y<103.3,'height '+y)
      if(last)assert.ok(Math.abs(y-last)<.01)
      last=y
    }
    // The old quarter-boom minimum stepped into the cliff as speed and
    // zoom changed, even with the vehicle stationary at the bumper stop.
    s.speed=0
    for(let i=0;i<180;i++){
      follow(1/fps,{...idle,zoom:i===0?6:0})
      assert.ok(camera.position.z<-.27)
      assert.ok(camera.position.y<103.5)
    }
  }
})

test('reversing under power into a steep bank stops cleanly and holds the view',()=>{
  const start={x:32574,z:-1433,heading:0}
  const wallZ=start.z+14
  const ground=(_,z)=>100+Math.min(32,Math.max(0,z-wallZ)*12)
  const {state:s,step}=driver(start,ground,()=>({track:0}))
  const camera=new PerspectiveCamera(),follow=chase(camera,s,ground)
  let last
  for(let i=0;i<420;i++){
    for(let j=0;j<2;j++)step(1/120,{...idle,reverse:1})
    follow(1/60,idle)
    const {y,z}=camera.position
    assert.ok(z<wallZ)
    assert.ok(y<105&&y>102.3)
    if(last)assert.ok(Math.abs(last-y)<.12)
    last=y
  }
  assert.ok(wallZ-s.z>2&&wallZ-s.z<2.3)
  const stopped=camera.position.clone()
  for(let i=0;i<120;i++)follow(1/60,idle)
  assert.ok(camera.position.distanceTo(stopped)<.001)
})

test('signed overhang blocks the boom between two clear endpoints and releases gradually',()=>{
  let present=true
  const rock=(x,y,z)=>present&&z<4.6&&y>102.2&&y<103.4?3.4-.45*(y-102.3)-z:Infinity
  const camera=new PerspectiveCamera(),s=pose()
  const follow=chase(camera,s,level,rock)
  follow(1/60,idle)
  const touch=camera.position.clone()
  assert.ok(touch.z>2.6&&touch.z<3)
  assert.ok(rock(touch.x,touch.y,touch.z)>=.27)
  present=false
  follow(1/60,idle)
  assert.ok(camera.position.distanceTo(touch)<.26)
  present=true
  follow(1/60,idle)
  assert.ok(camera.position.distanceTo(touch)<.001)
  present=false
  for(let i=0;i<140;i++){
    const previous=camera.position.z
    follow(1/60,idle)
    assert.ok(camera.position.z>=previous&&camera.position.z-previous<.25)
  }
  assert.ok(Math.abs(camera.position.z-9.15*Math.cos(.274))<.001)
})

test('close upward look clears roof, keeps aim, and follows steering on exit',()=>{
  const camera=new PerspectiveCamera(),s=pose()
  const follow=chase(camera,s,(_,z)=>z>2.2?125:100)
  follow(1/60,{...idle,pitch:-2,looking:true})
  assert.ok(camera.position.z<2.1&&camera.position.y>102.3)
  assert.ok(camera.getWorldDirection(new Vector3()).y>.98)
  s.speed=5
  s.heading=Math.PI/2
  for(let i=0;i<400;i++)follow(1/60,idle)
  const direction=camera.getWorldDirection(new Vector3())
  assert.ok(direction.x>.95&&direction.y<0)
  assert.ok(camera.position.x< -8&&Math.abs(camera.position.z)<.01)
})

test('opening anticline composition is unchanged with an unobstructed camera',()=>{
  const camera=new PerspectiveCamera(),s={...pose(),anticline:true,heading:2.38,pitch:.008532343,roll:.035267072}
  chase(camera,s,level,()=>Infinity)(1/60,idle)
  const expected=new Vector3(7.814179785,101.361901672,-5.489311142)
  const aim=new Vector3(-.665632714,.192144554,.721119657)
  assert.ok(camera.position.distanceTo(expected)<1e-6)
  assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(aim)<1e-6)
})

test('a near-vertical face grazed on the side leaves room for the lens',()=>{
  const s=pose(),camera=new PerspectiveCamera()
  const ground=(x,z)=>x+.24*z>.9?150:100
  const follow=chase(camera,s,ground)
  for(let i=0;i<120;i++){
    follow(1/60,{...idle,looking:true,yaw:Math.sin(i*.1)*.002})
    const {x,y,z}=camera.position
    assert.ok(x+.24*z<.72)
    assert.ok(y>102&&y<104)
  }
})

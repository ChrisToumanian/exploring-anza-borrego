import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {chase} from '../src/chase.js'
import {arrival} from '../src/destinations.js'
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

test('the boom rejects repeated axle chatter at both normal and maximum zoom',()=>{
  for(const fps of [30,60,120])for(const cameraZoom of [9.15,20]){
    const camera=new PerspectiveCamera(54,16/9)
    const s={...pose(),speed:9,cameraZoom},follow=chase(camera,s,level)
    const direction=new Vector3()
    let low=Infinity,high=-Infinity,down=1,up=-1
    for(let i=0;i<fps*3;i++){
      const t=i/fps
      s.z=-9*t
      s.y=100+.08*Math.sin(18*Math.PI*t)
      s.pitch=.085*Math.sin(12*Math.PI*t)
      s.roll=.12*Math.cos(8*Math.PI*t)
      follow(1/fps,idle)
      if(i<fps)continue
      camera.getWorldDirection(direction)
      low=Math.min(low,camera.position.y)
      high=Math.max(high,camera.position.y)
      down=Math.min(down,direction.y)
      up=Math.max(up,direction.y)
    }
    assert.ok(high-low<.15&&up-down<.012)
  }
})

test('a retracted lens clears the moving roof and ignores a one-frame opening',()=>{
  const camera=new PerspectiveCamera(54,16/9),s={...pose(),speed:3}
  let wall=true
  const follow=chase(camera,s,(_,z)=>wall&&z>=2.45?132:100)
  let low=Infinity,high=-Infinity
  for(let i=0;i<180;i++){
    s.y=100+.08*Math.sin(i*.30*Math.PI)
    s.pitch=.085*Math.sin(i*.20*Math.PI)
    s.roll=.12*Math.cos(i*8*Math.PI/60)
    follow(1/60,idle)
    const {z,y}=camera.position
    assert.ok(z<2.18&&y>=s.y+2.55+.55*Math.abs(s.roll)+Math.max(0,-s.pitch))
    if(i<60)continue
    low=Math.min(low,y)
    high=Math.max(high,y)
  }
  assert.ok(high-low<.06)
  const back=camera.position.z
  wall=false
  follow(1/60,idle)
  assert.ok(camera.position.z-back<.02)
  wall=true
  follow(1/60,idle)
  assert.ok(camera.position.z<2.18)
})

test('a low overhang takes priority over the extra moving-roof margin',()=>{
  const camera=new PerspectiveCamera(54,16/9),s={...pose(),speed:5}
  const ceiling=(_x,y)=>102.90-y
  const follow=chase(camera,s,level,ceiling)
  for(let tick=0;tick<120;tick++){
    s.z-=s.speed/60
    follow(1/60,idle)
    const {x,y,z}=camera.position
    assert.ok(y>=s.y+2.55&&ceiling(x,y,z)>=.279)
  }
})

test('flight remains visible without a landing kick, including at low frame rate',()=>{
  for(const fps of [30,60,120]){
    const camera=new PerspectiveCamera(54,16/9),s={...pose(),speed:13}
    const follow=chase(camera,s,level)
    const centre=new Vector3()
    let zero,peak=0,lastY,velocity=0
    for(let i=0;i<4*fps;i++){
      const t=i/fps-1
      s.airborne=t>=0&&t<1.1
      s.z=-13*t
      s.y=100+(s.airborne?4.905*t*(1.1-t):0)
      s.landing=t>=1.1?Math.max(0,1-3.3*(t-1.1)):0
      s.pitch=s.airborne?.22-.4*t:-.25*s.landing*Math.sin(25*(t-1.1)+.9)
      follow(1/fps,idle)
      const y=camera.position.y
      if(t<0)zero=y
      peak=Math.max(peak,y-zero)
      if(t>.88)velocity=Math.max(velocity,Math.abs(y-lastY)*fps)
      lastY=y
      camera.updateMatrixWorld()
      centre.set(s.x,s.y+1.15,s.z).project(camera)
      assert.ok(Math.abs(centre.y)<.34)
    }
    assert.ok(peak>1.25&&peak<1.8&&velocity<8)
    assert.ok(Math.abs(lastY-zero)<.005)
  }
})

test('a real rollover follows the mass centre without snapping to its offset',()=>{
  const start={x:32575,z:-1434,heading:0}
  const bank=x=>100+1.25*Math.max(-7,Math.min(7,x-start.x))
  const {state:s,step}=driver(start,bank,()=>({track:1}))
  const camera=new PerspectiveCamera(54,16/9),follow=chase(camera,s,bank)
  const centre=new Vector3(),previous=new Vector3()
  let peak=0
  for(let i=0;i<600;i++){
    step(1/120,idle)
    step(1/120,idle)
    follow(1/60,idle)
    if(s.bodyCenter){
      camera.updateMatrixWorld()
      centre.copy(s.bodyCenter).project(camera)
      assert.ok(Math.abs(centre.y)<.42)
      peak=Math.max(peak,previous.distanceTo(camera.position))
    }
    previous.copy(camera.position)
  }
  assert.ok(s.overturned&&peak<.22)
})

test('heading wrap keeps the short arc, direct look is immediate, and recenter eases in',()=>{
  const camera=new PerspectiveCamera(),s={...pose(),heading:Math.PI-.01}
  const follow=chase(camera,s,level)
  follow(1/60,idle)
  const q=camera.quaternion.clone()
  s.heading=-Math.PI+.01
  follow(1/60,idle)
  assert.ok(camera.quaternion.angleTo(q)<.01)
  follow(1/60,{...idle,yaw:1.2,looking:true})
  assert.ok(camera.quaternion.angleTo(q)>1)
  for(let i=0;i<180;i++)follow(1/60,idle)
  q.copy(camera.quaternion)
  s.speed=4
  follow(1/60,idle)
  assert.ok(camera.quaternion.angleTo(q)<.002)
  for(let i=0;i<240;i++)follow(1/60,idle)
  assert.ok(camera.getWorldDirection(new Vector3()).z>.95)
})

test('register link shows the wooden hatch until the first drive or camera input',()=>{
  const lens=arrival('register')
  for(const input of [{throttle:1},{reverse:.8},{yaw:.12},{zoom:1},{looking:true}]){
    const camera=new PerspectiveCamera(54,16/9)
    const {state:s}=driver(lens,()=>124.51)
    const follow=chase(camera,s,()=>124.51)
    const eye=new Vector3(...lens.view.detail.slice(0,3))
    for(let i=0;i<40;i++)follow(1/60,idle,true)
    assert.ok(camera.position.distanceTo(eye)<.01)
    assert.equal(camera.fov,48)
    follow(1/60,{...idle,...input},true)
    for(let i=0;i<24;i++)follow(1/60,idle,true)
    assert.ok(camera.position.distanceTo(eye)>3)
    assert.equal(camera.fov,54)
  }
})

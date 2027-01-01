import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Scene,WebGLCoordinateSystem} from 'three'
import {sceneRedraw} from '../src/redraw.js'
import {mountReflections} from '../src/reflection.js'
import {chase} from '../src/chase.js'
import {readPad} from '../src/controls.js'
import {driver} from '../src/drive.js'
import {wake} from '../src/wake.js'

const idle=readPad(),ground=()=>150
const start={x:32600,z:-1400,heading:0}
function fixture(fps=60){
  const scene=new Scene(),root=new Group(),camera=new PerspectiveCamera()
  const land={shelter:{},survey:null,surveyFading:false}
  const {state:s,step}=driver(start,ground,()=>({track:1}))
  let now=0,target=null,samples=0
  const captures=[]
  const reflect=mountReflections({
    coordinateSystem:WebGLCoordinateSystem,shadowMap:{enabled:true,autoUpdate:true},
    getRenderTarget:()=>target,
    setRenderTarget(t){target=t},
    render(scene,cam){captures.push(cam.parent.children.indexOf(cam))}
  },scene,root)
  const follow=chase(camera,s,()=>{samples++;return 150})
  const redraw=sceneRedraw(scene,land,camera,reflect)
  function draw(c=idle,particles=false,changed=false,force=false){
    const present=redraw(now,s,c,particles,changed,force)
    follow(1/fps,c,present)
    if(present){
      root.position.set(s.x,s.y,s.z)
      reflect()
    }
    now+=1000/fps
    return present
  }
  function drain(){
    let frames=0
    while(draw())assert.ok(++frames<4*fps,'never settled')
    assert.equal(reflect.pending(),false)
  }
  return {draw,drain,land,scene,camera,s,step,captures,samples:()=>samples}
}

test('parked views settle after both cube passes and refresh at most four times per second',()=>{
  for(const fps of [30,60,144]){
    const f=fixture(fps)
    f.draw()
    const sweep=f.samples()
    assert.ok(sweep>0)
    f.drain()
    assert.deepEqual(f.captures,[0,1,2,3,4,5,0,1,2,3,4,5])
    const initial=f.samples()
    let frames=0
    for(let i=0;i<10*fps;i++)frames+=Number(f.draw())
    assert.ok(frames>=35&&frames<=40,frames+' redraws')
    assert.equal(f.captures.length,12)
    assert.equal(f.samples()-initial,frames*sweep)
  }
})

test('stationary steering and centering redraw through full travel, including brake release',()=>{
  const f=fixture()
  f.drain()
  for(const steer of [1,-1,0]){
    const c={...idle,steer,brake:Math.abs(steer)}
    for(let i=0;i<120;i++){
      const before=f.s.steer,brake=f.s.brake
      f.step(1/120,c)
      f.step(1/120,c)
      const draw=f.draw(c)
      if(before!==f.s.steer||brake!==f.s.brake)assert.ok(draw)
    }
    if(steer)assert.ok(f.s.steer*steer>.5)
    else assert.equal(f.s.steer,0)
    assert.ok([f.draw(c),f.draw(c)].includes(false),'static controls should settle')
  }
})

test('brakes, steering, mouse, pad, wheelspin, suspension and resize wake the very next frame',()=>{
  const f=fixture()
  const pad=readPad({axes:[.55,0,0,0],buttons:[]})
  for(const c of [pad,{yaw:.04},{pitch:.01},{zoom:1.2},{steer:-1},{brake:1},
    {pause:true},{throttle:.3},{reverse:.25}]){
    f.drain()
    assert.equal(f.draw({...idle,...c}),true)
  }
  for(const key of ['speed','wheelSpeed','steer','brake','pitch','roll','landing','airborne']){
    f.drain()
    f.s[key]=.01
    assert.equal(f.draw(),true,key)
    f.s[key]=0
  }
  for(const key of ['offsets','sink']){
    f.drain()
    f.s[key][2]+=.001
    assert.equal(f.draw(),true,key)
  }
  f.drain()
  assert.ok(f.draw(idle,false,false,true))
})

test('the chase camera keeps its recenter timer while parked and follows immediately on departure',()=>{
  const f=fixture(),reference=new PerspectiveCamera()
  const follow=chase(reference,f.s,ground)
  for(let i=0;i<270;i++){
    const c=i===0?{...idle,yaw:1.2,looking:true}:i<180?idle:{...idle,throttle:1,steer:.4}
    f.step(1/120,c)
    f.step(1/120,c)
    follow(1/60,c)
    const present=f.draw(c)
    if(i>=180){
      assert.ok(present)
      assert.ok(reference.position.distanceTo(f.camera.position)<1e-8)
      assert.ok(reference.quaternion.angleTo(f.camera.quaternion)<1e-6)
    }
  }
  assert.ok(f.s.speed>1)
})

test('terrain revisions, new surfaces and finished survey fades refresh all six faces',()=>{
  const f=fixture()
  for(const type of ['page','mesh','shelter','survey']){
    f.drain()
    const start=f.captures.length
    if(type==='mesh')f.scene.add(new Group())
    if(type==='shelter')f.land.shelter={}
    if(type==='survey'){
      f.land.surveyFading=true
      for(let i=0;i<36;i++)assert.ok(f.draw())
      assert.equal(f.captures.length,start)
      f.land.surveyFading=false
      f.land.survey={}
    }
    assert.ok(f.draw(idle,false,type==='page'))
    f.drain()
    assert.deepEqual(f.captures.slice(start),[0,1,2,3,4,5])
  }
})

test('a stopped vehicle draws the entire plume, then captures a clean cube once',()=>{
  const f=fixture(),dust=wake(f.scene,ground,()=>0)
  f.drain()
  f.s.speed=f.s.wheelSpeed=8
  for(let i=0;i<20;i++)assert.ok(f.draw(idle,dust(1/60,f.s)))
  f.s.speed=f.s.wheelSpeed=0
  const before=f.captures.length
  let frames=0
  while(dust(1/60,f.s)){
    assert.ok(f.draw(idle,true))
    assert.ok(++frames<150)
  }
  assert.ok(frames>60)
  assert.ok(f.draw())
  f.drain()
  assert.deepEqual(f.captures.slice(before),[0,1,2,3,4,5])
})

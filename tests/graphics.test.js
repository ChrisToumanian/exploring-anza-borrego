import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {controls} from '../src/controls.js'
import {presets,maximum,renderRatio,pauseMenu,applyQuality} from '../src/graphics.js'
import {createFilm} from '../src/film.js'
import {mountReflections} from '../src/reflection.js'

function fixture(t,initial=null){
  const events=new EventTarget()
  const first={connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0}))}
  const pad=structuredClone(first)
  const slider=Object.assign(new EventTarget(),{
    style:{setProperty(k,v){this[k]=v}},
    setAttribute(k,v){this[k]=v},
    focus(){this.focused=true},blur(){this.focused=false}
  })
  const stops=presets.map(()=>Object.assign(new EventTarget(),{
    classList:{toggle(k,v){this[k]=v}}
  }))
  const resolution={}
  const reset=Object.assign(new EventTarget(),{focus(){this.focused=true},blur(){this.focused=false}})
  const message={}
  const nodes={'#graphics-level':slider,'#graphics-resolution':resolution,'#vehicle-reset':reset,'#recovery-message':message}
  const panel={hidden:true,querySelector:id=>nodes[id],querySelectorAll:()=>stops}
  const saved={
    value:initial,
    getItem(){return this.value},
    setItem(key,value){this.value=value}
  }
  for(const [key,value] of Object.entries({
    window:events,document:{hasFocus:()=>true},navigator:{getGamepads:()=>[first,null,pad]},localStorage:saved
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  const graphics=pauseMenu(panel),read=controls(new EventTarget(),graphics)
  function poll(dt=1/60){
    const c=read(dt)
    if(c.pause){
      panel.hidden=!panel.hidden
      graphics.pause(graphics.open,c.menuAxis)
    }
    return c
  }
  function key(code,repeat=false,up=false){
    const e=Object.assign(new Event(up?'keyup':'keydown',{cancelable:true}),{code,repeat})
    events.dispatchEvent(e)
    return e
  }
  return {graphics,slider,panel,resolution,stops,saved,pad,first,poll,key,reset,message,events}
}

test('four labelled range stops match the runtime budgets and preserve the full-quality cap',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.match(html,/for="graphics-level">Graphics quality/)
  assert.match(html,/id="graphics-level" type="range" min="0" max="3" value="3" step="1"/)
  const names=[...html.match(/<div class="graphics-stops"[^>]*>([\s\S]*?)<\/div>/)[1].matchAll(/<span>([^<]+)<\/span>/g)]
  assert.deepEqual(names.map(m=>m[1]),['Low','Medium','High','Maximum'])
  assert.deepEqual(presets.map(p=>p.name),names.map(m=>m[1]))
  for(const [w,h,ratio] of [[1280,720,1],[1920,1080,1],[3840,2160,2],[360,740,3]]){
    const scaled=presets.map(p=>renderRatio(p,w,h,ratio))
    assert.equal(scaled[3],Math.min(ratio,Math.sqrt(3200000/(w*h))))
    scaled.forEach((r,i)=>{
      assert.ok(Math.floor(w*r)*Math.floor(h*r)<=presets[i].pixels)
      if(i)assert.ok(r>scaled[i-1])
    })
  }
  assert.equal(renderRatio(presets[0],1920,1080,1),.5)
})

test('pointer, stop labels, screen reader text and resize stay in sync and survive reload',t=>{
  const {graphics,slider,panel,resolution,stops,saved}=fixture(t)
  assert.equal(graphics.level,3)
  slider.value='1'
  slider.dispatchEvent(new Event('input'))
  assert.equal(graphics.level,1)
  assert.equal(slider['aria-valuetext'],'Medium')
  assert.equal(stops[1].classList.current,true)
  assert.equal(saved.value,'1')
  assert.equal(pauseMenu(panel).level,1)
  // The named stops can also be clicked without dragging the thumb.
  stops[0].dispatchEvent(new Event('click'))
  assert.equal(graphics.level,0)
  assert.equal(slider.style['--fill'],'0%')
  const camera=new T.PerspectiveCamera(),renderer={setDrawingBufferSize(...args){this.size=args}}
  graphics.resize(renderer,camera,{innerWidth:1920,innerHeight:1080,devicePixelRatio:1})
  assert.equal(camera.aspect,16/9)
  assert.deepEqual(renderer.size,[1920,1080,.5])
  assert.equal(resolution.textContent,'960 × 540')
  graphics.resize(renderer,camera,{innerWidth:720,innerHeight:1280,devicePixelRatio:3})
  assert.equal(resolution.textContent,'540 × 960')
})

test('a mouse drag previews every stop without reallocating any WebGL targets',t=>{
  const {graphics,slider,resolution,stops,reset}=fixture(t,'0')
  let allocations=0
  const renderer={setDrawingBufferSize(){allocations++}}
  const display={innerWidth:1920,innerHeight:1080,devicePixelRatio:1}
  graphics.resize(renderer,new T.PerspectiveCamera(),display)
  for(const i of [1,2,3,2,1]){
    slider.value=String(i)
    slider.dispatchEvent(new Event('input'))
    assert.equal(graphics.level,i)
    assert.equal(allocations,1)
  }
  assert.equal(resolution.textContent,'1305 × 734')
  graphics.preparing(true)
  assert.match(resolution.textContent,/Preparing Medium/)
  assert.ok(slider.disabled&&reset.disabled)
  stops[3].dispatchEvent(new Event('click'))
  assert.equal(graphics.level,1)
  graphics.preparing(false)
  assert.equal(resolution.textContent,'1305 × 734')
  assert.ok(!slider.disabled&&!reset.disabled)
})

test('an invalid save or unavailable storage still allows local changes',t=>{
  const {graphics,stops,panel}=fixture(t,'900')
  assert.equal(graphics.level,3)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('blocked')}})
  assert.equal(pauseMenu(panel).level,3)
  stops[2].dispatchEvent(new Event('click'))
  assert.equal(graphics.level,2)
})

test('arrow keys adjust only in pause, with no repeat leaking into steering on resume',t=>{
  const {graphics,slider,key,poll}=fixture(t)
  key('ArrowLeft')
  assert.equal(poll().steer,-1)
  key('Escape')
  poll()
  assert.ok(graphics.open&&slider.focused)
  key('ArrowLeft',true)
  assert.equal(graphics.level,3)
  key('ArrowLeft',false,true)
  assert.ok(key('ArrowLeft').defaultPrevented)
  assert.equal(graphics.level,2)
  key('Home')
  assert.equal(graphics.level,0)
  key('ArrowRight')
  assert.equal(graphics.level,1)
  key('End')
  assert.equal(graphics.level,3)
  key('Escape')
  poll()
  assert.ok(!graphics.open&&!slider.focused)
  key('ArrowRight',true)
  assert.equal(poll().steer,0)
  key('ArrowRight',false,true)
  key('ArrowRight')
  assert.equal(poll().steer,1)
})

test('gamepad requires neutral on entry, repeats intentionally and releases steering on exit',t=>{
  const {graphics,pad,first,poll}=fixture(t)
  first.buttons[7].value=.7 // a second pad can still adjust the slider
  pad.axes[0]=-1
  pad.buttons[9].pressed=true
  poll()
  pad.buttons[9].pressed=false
  for(let i=0;i<40;i++)poll()
  assert.equal(graphics.level,3)
  pad.axes[0]=0
  poll()
  pad.buttons[14].value=1
  poll()
  assert.equal(graphics.level,2)
  for(let i=0;i<18;i++)poll()
  assert.equal(graphics.level,2)
  for(let i=0;i<12;i++)poll()
  assert.equal(graphics.level,1)
  pad.buttons[14].value=0
  poll()
  pad.buttons[15].pressed=true
  poll()
  assert.equal(graphics.level,2)
  pad.buttons[15].pressed=false
  first.buttons[7].value=0
  pad.axes[0]=0
  poll()
  pad.axes[0]=-.55
  poll()
  assert.equal(graphics.level,2)
  pad.axes[0]=-.9
  poll()
  assert.equal(graphics.level,1)
  pad.buttons[9].pressed=true
  assert.equal(poll().steer,0)
  assert.equal(poll().steer,0)
  pad.axes[0]=0
  poll()
  pad.axes[0]=1
  assert.equal(poll().steer,1)
  assert.equal(graphics.level,1)
})

test('reset uses a native keyboard button and is available via Tab or R only in pause',t=>{
  const {graphics,key,poll,reset,slider,events}=fixture(t)
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  assert.match(html,/<button id="vehicle-reset" type="button" aria-keyshortcuts="R"/)
  assert.match(html,/id="recovery-message" role="status"/)
  key('KeyR')
  reset.dispatchEvent(new Event('click'))
  assert.equal(poll().reset,false)
  key('Escape')
  poll()
  assert.equal(poll().reset,false)
  graphics.key({code:'Tab',target:slider,preventDefault(){}})
  assert.ok(reset.focused)
  reset.dispatchEvent(new Event('click'))
  assert.equal(poll().reset,true)
  assert.equal(poll().reset,false)
  key('KeyR')
  assert.equal(poll().reset,true)
  key('KeyR',true)
  assert.equal(poll().reset,false)
  key('KeyR')
  events.dispatchEvent(new Event('blur'))
  assert.equal(poll().reset,false)
  key('KeyR')
  key('Escape')
  assert.equal(poll().reset,false)
  assert.equal(graphics.open,false)
  key('Escape')
  poll()
  assert.equal(poll().reset,false)
})

test('an unsuccessful recovery stays paused, clears its status and supports a second attempt',t=>{
  const {graphics,key,poll,message}=fixture(t)
  let attempts=0
  const attempt=()=>++attempts===2
  assert.equal(graphics.recover(attempt),false)
  assert.equal(attempts,0)
  key('Escape')
  poll()
  key('KeyR')
  assert.equal(poll().reset,true)
  assert.equal(graphics.recover(attempt),false)
  assert.equal(graphics.open,true)
  assert.match(message.textContent,/No safe ground/)
  for(let i=0;i<220;i++)poll()
  assert.equal(message.textContent,'')
  key('KeyR')
  assert.equal(poll().reset,true)
  assert.equal(graphics.recover(attempt),true)
  assert.equal(attempts,2)
})

test('Y is edge-triggered and recovery clears held controls until each channel is released',t=>{
  const {pad,key,poll}=fixture(t)
  pad.buttons[3].value=1
  assert.equal(poll().reset,false)
  key('KeyW')
  key('Space')
  key('Escape')
  poll()
  assert.equal(poll().reset,false)
  pad.buttons[3].value=0
  poll()
  pad.buttons[0].value=1
  pad.buttons[6].value=.7
  pad.buttons[7].value=.9
  pad.axes[0]=.8
  pad.axes[3]=.8
  pad.buttons[3].value=1
  const recovered=poll()
  assert.equal(recovered.reset,true)
  function neutral(c){
    for(const k of ['steer','throttle','reverse','brake','pitch','yaw','zoom'])assert.equal(c[k],0,k)
  }
  neutral(recovered)
  assert.equal(poll().reset,false)
  key('Escape')
  neutral(poll())
  key('Space',true)
  key('KeyW',true)
  neutral(poll())
  pad.buttons[0].value=0
  neutral(poll())
  pad.buttons[0].value=1
  const brake=poll()
  assert.equal(brake.brake,1)
  assert.equal(brake.throttle,0)
  pad.buttons[6].value=pad.buttons[7].value=0
  poll()
  pad.buttons[7].value=.9
  assert.equal(poll().throttle,.9)
})

test('quality swaps release old shadow targets and pass the level to both terrain systems',()=>{
  const sun=new T.DirectionalLight(),scene=new T.Scene()
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  scene.add(new T.HemisphereLight(),sun)
  const levels=[]
  const land={setQuality:i=>levels.push('land'+i)},desert={setQuality:i=>levels.push('desert'+i)}
  let disposals=0
  sun.shadow.map={dispose(){disposals++}}
  applyQuality(3,scene,land,desert)
  assert.equal(disposals,0)
  applyQuality(0,scene,land,desert)
  assert.deepEqual(sun.shadow.mapSize.toArray(),[512,512])
  assert.equal(disposals,1)
  assert.equal(sun.shadow.map,null)
  assert.ok(sun.shadow.needsUpdate)
  assert.deepEqual(levels,['land3','desert3','land0','desert0'])
  for(const i of [1,2,3]){
    applyQuality(i,scene,land,desert)
    assert.equal(sun.shadow.mapSize.x,[512,1024,1536,2048][i])
  }
})

test('renderer releases multisampling and contact targets, then restores the same HDR pipeline',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const calls=[]
  let target=null,disposals=0
  const renderer={
    extensions:{has:()=>true},info:{render:{calls:9,triangles:500}},
    getDrawingBufferSize:o=>o.set(101,81),
    setRenderTarget:t=>{target=t},
    render:o=>calls.push({target,uniforms:o.material?.uniforms})
  }
  const film=createFilm(renderer,camera)
  film(scene)
  const frame=calls[0].target,ao=calls[1].target
  assert.equal(frame.samples,2)
  assert.deepEqual([ao.width,ao.height],[51,41])
  for(const t of [frame,ao])t.addEventListener('dispose',()=>disposals++)
  for(const level of [0,0,1,2,3]){
    calls.length=0
    const p=presets[level]
    assert.deepEqual(film(scene,p),renderer.info.render)
    assert.equal(frame.samples,[0,0,2,2][level])
    assert.equal(calls.length,level===0?2:3)
    assert.equal(target,null)
    const u=calls.at(-1).uniforms
    assert.equal(u.contact.value,level?ao.texture:null)
    assert.equal(u.useContact.value,level!==0)
    assert.equal(u.useGlow.value,level>1)
    if(!level)assert.equal(disposals,2)
  }
  assert.equal(maximum,presets[3])
})

test('low-end fallback still draws the scene when float targets are unavailable',()=>{
  const frame=new T.Scene(),camera=new T.PerspectiveCamera(),stats={calls:1}
  const renderer={extensions:{has:()=>false},info:{render:stats},render:(a,b)=>{
    assert.equal(a,frame)
    assert.equal(b,camera)
  }}
  assert.equal(createFilm(renderer,camera)(frame,presets[0]),stats)
})

test('preset cadence throttles moving reflections but always completes the initial cube',()=>{
  for(const preset of presets){
    const root=new T.Group(),faces=[]
    let target,face
    const renderer={
      coordinateSystem:T.WebGLCoordinateSystem,shadowMap:{enabled:true,autoUpdate:true},
      getRenderTarget:()=>target,
      setRenderTarget(t,f){target=t;face=f},
      render:()=>faces.push(face)
    }
    const reflect=mountReflections(renderer,new T.Scene(),root)
    for(let i=0;i<6;i++){
      reflect(preset.cadence)
      assert.equal(faces.length,i+1)
      assert.equal(reflect.initialized(),i===5)
    }
    assert.deepEqual(faces,[0,1,2,3,4,5])
    for(let i=0;i<72;i++){
      root.position.x+=2
      reflect(preset.cadence)
    }
    assert.equal(faces.length,6+72/preset.cadence)
    assert.equal(reflect.pending(),false)
    assert.ok(renderer.shadowMap.autoUpdate)
  }
})

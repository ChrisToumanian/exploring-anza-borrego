import {customization} from './customization.js'

// Scale the 3D view independently of the HTML instruments. Pixel ceilings
// keep a high-DPI display from undoing the savings of a lower preset.
export const presets=[
  {name:'Low',    scale:.50,pixels: 518400,samples:0,ao:false,glow:false,shadow:512, cadence:6},
  {name:'Medium', scale:.68,pixels:1049088,samples:0,ao:true, glow:false,shadow:1024,cadence:4},
  {name:'High',   scale:.85,pixels:2073600,samples:2,ao:true, glow:true, shadow:1536,cadence:3},
  {name:'Maximum',scale:1,  pixels:3200000,samples:2,ao:true, glow:true, shadow:2048,cadence:2}
]
export const maximum=presets[3]
const key='anza-borrego.graphics'
const shiftKey='anza-borrego.shifting'
const clamp=n=>Math.min(3,Math.max(0,n))

// A first visit must reach the pause screen even on a low-memory device.
// A direct link may request Low before any of the sky assets are fetched.
export function startupLevel(saved,query,device){
  if(new URLSearchParams(query).get('quality')==='low')return 0
  if(typeof saved==='string'&&/^[0-3]$/.test(saved))return Number(saved)
  return device?.deviceMemory<=4||device?.hardwareConcurrency<=4?0:3
}

export function renderRatio(preset,width,height,dpr){
  const scale=Math.min(dpr*preset.scale,Math.sqrt(preset.pixels/(width*height)))
  return Math.max(scale,1/width,1/height)
}

export function applyQuality(level,scene,land,desert){
  const size=presets[level].shadow
  const shadow=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)?.shadow
  if(shadow&&shadow.mapSize.x!==size){
    shadow.mapSize.set(size,size)
    // The renderer allocates this map lazily and otherwise keeps its
    // original dimensions even if the light's requested size changes.
    shadow.map?.dispose()
    shadow.map=null
    shadow.needsUpdate=true
  }
  land.setQuality?.(level)
  desert.setQuality?.(level)
}

export function pauseMenu(panel){
  const vehicle=customization(panel)
  const slider=panel.querySelector('#graphics-level')
  const resolution=panel.querySelector('#graphics-resolution')
  const stops=panel.querySelectorAll('.graphics-stops span')
  const reset=panel.querySelector('#vehicle-reset')
  const auto=panel.querySelector('#mode-auto')
  const manual=panel.querySelector('#mode-manual')
  const message=panel.querySelector('#recovery-message')
  let requested=false,remaining=0
  let saved,held=0,repeat=0,manualMode=false
  try{
    saved=localStorage.getItem(key)
    manualMode=localStorage.getItem(shiftKey)==='manual'
  }catch{ /* Storage may be disabled. The setting still works for this drive. */ }
  let level=startupLevel(saved,globalThis.location?.search,globalThis.navigator)
  let width,height,dpr,busy=false
  function setMode(mode,save=true){
    manualMode=mode
    manual.checked=mode
    auto.checked=!mode
    if(save)try{localStorage.setItem(shiftKey,mode?'manual':'auto')}catch{ /* Session only. */ }
  }
  function toggleShifting(){
    if(busy||panel.hidden)return
    setMode(!manualMode)
    const choice=manualMode?manual:auto
    choice.focus()
  }
  auto.addEventListener('change',()=>setMode(false))
  manual.addEventListener('change',()=>setMode(true))
  setMode(manualMode,false)
  function preview(){
    if(!width)return
    const ratio=renderRatio(presets[level],width,height,dpr)
    const size=Math.floor(width*ratio)+' × '+Math.floor(height*ratio)
    resolution.textContent=busy?'Preparing '+presets[level].name+'…':size
  }

  function show(){
    preview()
    slider.value=String(level)
    slider.setAttribute('aria-valuetext',presets[level].name)
    slider.style.setProperty('--fill',100*level/3+'%')
    stops.forEach((stop,i)=>{
      stop.classList.toggle('current',i===level)
      stop.classList.toggle('passed',i<level)
    })
  }
  function choose(index){
    index=clamp(index)
    if(busy||index===level||!Number.isInteger(index))return
    level=index
    show()
    try{localStorage.setItem(key,String(level))}catch{ /* Session only. */ }
  }
  slider.addEventListener('input',()=>choose(Number(slider.value)))
  reset.addEventListener('click',()=>{if(!panel.hidden)requested=true})
  stops.forEach((stop,i)=>stop.addEventListener('click',()=>{
    choose(i)
    slider.focus({preventScroll:true})
  }))
  show()

  return {
    get paint(){return vehicle.paint},
    get plate(){return vehicle.plate},
    get legacy(){return vehicle.legacy},
    vehiclePad(pressed){return !busy&&vehicle.pad(pressed)},
    get level(){return level},
    get manual(){return manualMode},
    toggleShifting,
    get open(){return !panel.hidden},
    searching(active){
      busy=active
      vehicle.disable(active)
      slider.disabled=reset.disabled=auto.disabled=manual.disabled=active
      remaining=0
      message.textContent=active?'Searching for level ground…':''
    },
    preparing(active){
      busy=active
      vehicle.disable(active)
      slider.disabled=reset.disabled=auto.disabled=manual.disabled=active
      preview()
    },
    resize(renderer,camera,viewport,active=level){
      const w=Math.max(1,viewport.innerWidth),h=Math.max(1,viewport.innerHeight)
      width=w;height=h;dpr=viewport.devicePixelRatio||1
      const ratio=renderRatio(presets[active],w,h,dpr)
      camera.aspect=w/h
      camera.updateProjectionMatrix()
      renderer.setDrawingBufferSize(w,h,ratio)
      preview()
    },
    pause(open,axis){
      requested=false
      remaining=0
      message.textContent=''
      held=Math.abs(axis)>.32?null:0
      if(open)slider.focus()
      else {slider.blur();reset.blur();auto.blur();manual.blur();vehicle.blur()}
    },
    takeReset(){
      const pending=requested
      requested=false
      return pending
    },
    recover(attempt){
      if(panel.hidden)return false
      if(attempt())return true
      message.textContent='No safe ground within 960 m. Resume and click the map to relocate.'
      remaining=3.5
      return false
    },
    key(event){
      if(busy){event.preventDefault();return}
      // Native Enter and Space still activate the focused reset button.
      const {code}=event
      if(code==='Tab'){
        event.preventDefault()
        const order=[vehicle.selected,vehicle.field,vehicle.style,manualMode?manual:auto,slider,reset]
        const index=order.indexOf(event.target)
        order[(index+(event.shiftKey?-1:1)+order.length)%order.length].focus()
        return
      }
      // Allow ordinary text selection, typing M/R and arrow navigation.
      if(event.target===vehicle.field){
        if(code==='Enter'||code==='NumpadEnter'){
          event.preventDefault()
          slider.focus()
        }
        return
      }
      if(code==='KeyM'){
        if(!event.repeat)toggleShifting()
        event.preventDefault()
        return
      }
      if(code==='KeyR'){
        if(!event.repeat)requested=true
        event.preventDefault()
        return
      }
      // Keep the native radio group's arrow and space navigation.
      if(event.target===manual||event.target===auto||vehicle.buttons.includes(event.target)||vehicle.styles.includes(event.target))return
      if(code==='ArrowLeft'||code==='ArrowDown')choose(level-1)
      else if(code==='ArrowRight'||code==='ArrowUp')choose(level+1)
      else if(code==='Home')choose(0)
      else if(code==='End')choose(3)
      else return
      event.preventDefault()
      slider.focus({preventScroll:true})
    },
    pad(dt,axis){
      if(remaining>0&&(remaining-=dt)<=0)message.textContent=''
      // Require a return to neutral if steering while opening the menu.
      // Hysteresis and a delayed repeat prevent stick noise skipping a stop.
      if(Math.abs(axis)<.32){held=0;return}
      if(held===null||Math.abs(axis)<.58)return
      const direction=Math.sign(axis)
      if(held===direction&&(repeat-=dt)>0)return
      repeat=held===direction ? .22 : .45
      held=direction
      choose(level+direction)
    }
  }
}

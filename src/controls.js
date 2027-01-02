// Keep the keyboard and standard gamepad active together, as in Polar Bare Run.
const axis = (v=0) => Math.sign(v) * Math.max(0, (Math.abs(v)-.14)/.86)
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
const gearboxKeys=new Map([
  ['KeyQ','shiftDown'],['NumpadSubtract','shiftDown'],
  ['KeyE','shiftUp'],['NumpadAdd','shiftUp'],
  ['KeyL','toggleRange']
])
const gearboxPad=[[2,'shiftDown'],[1,'shiftUp'],[3,'toggleRange']]
const menuButtons=[0,4,5,12,13,14,15]
export function readPad(p) {
  const b = i => p?.buttons[i]?.value || 0
  return {
    steer:clamp(axis(p?.axes[0]) + b(15)-b(14),-1,1),
    throttle:Math.max(b(7),b(12)), reverse:Math.max(b(6),b(13)),
    brake:b(0), yaw:axis(p?.axes[2]), pitch:axis(p?.axes[3]),
    zoom:b(5)-b(4)
  }
}

export function pauseEdge(){
  let wasHeld=false
  return (pressed,escape)=>{
    const toggle=escape||pressed&&!wasHeld
    wasHeld=pressed
    return toggle
  }
}

export function controls(canvas,menu) {
  const down = new Set()
  const active = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'])
  const menuEdge=pauseEdge()
  const inhibited=new Set()
  const shifts=[]
  let heldButtons=0
  function enqueue(action){
    // Preserve two quick taps between frames. Never accumulate input
    // during a long stall or apply a menu press to the transfer case.
    if(shifts.length<4)shifts.push(action)
  }
  let escape=false,resetHeld=false,rightVehicle=false
  let dragging = false, dx=0, dy=0, wheel=0
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'){
      if(!e.repeat)escape=true
      e.preventDefault()
      return
    }
    if(e.altKey || e.ctrlKey || e.metaKey)return
    if(menu?.open){
      if(down.has(e.code)&&e.repeat)e.preventDefault()
      else menu.key(e)
      return
    }
    if(e.code==='KeyR'){
      e.preventDefault()
      if(!e.repeat)rightVehicle=true
      return
    }
    if(gearboxKeys.has(e.code)){
      e.preventDefault()
      if(!e.repeat)enqueue(gearboxKeys.get(e.code))
      return
    }
    if (!active.has(e.code)) return
    e.preventDefault()
    // A key used to change the slider cannot steer until pressed again.
    if(e.repeat&&!down.has(e.code))return
    down.add(e.code)
  })
  window.addEventListener('keyup',e=>down.delete(e.code))
  window.addEventListener('blur',()=>{
    down.clear()
    shifts.length=0
    heldButtons=-1
    menu?.takeReset()
    rightVehicle=false
    escape=false
    dragging=false
    dx=dy=wheel=0
  })
  canvas.addEventListener('pointerdown',e=>{
    dragging=true
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('lostpointercapture',()=>dragging=false)
  canvas.addEventListener('pointermove',e=>{
    if (!dragging) return
    dx+=e.movementX
    dy+=e.movementY
  })
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    wheel+=clamp(e.deltaY*(e.deltaMode?16:1),-200,200)*.006
  },{passive:false})
  const key = (a,b) => Number(down.has(a)||down.has(b))
  function release(){
    rightVehicle=false
    down.clear()
    shifts.length=0
    escape=false
    heldButtons=-1
    dragging=false
    dx=dy=wheel=0
    for(const k of ['throttle','reverse','brake','steer','yaw','pitch','zoom'])inhibited.add(k)
  }
  function read(dt){
    let p,start=false,resetPressed=false,menuAxis=0,buttons=0
    try {
      for (const pad of document.hasFocus() ? (navigator.getGamepads?.() ?? []) : []) {
        if (!pad?.connected) continue
        if(pad.buttons[9]?.pressed||pad.buttons[9]?.value>.5)start=true
        for(const [i] of gearboxPad)if(pad.buttons[i]?.pressed||pad.buttons[i]?.value>.5)buttons|=1<<i
        if(menu){
          const button=i=>pad.buttons[i]?.pressed||pad.buttons[i]?.value>.5
          for(const i of menuButtons)if(button(i))buttons|=1<<i
          if(button(3))resetPressed=true
          const x=Number(button(15))-Number(button(14))||pad.axes[0]||0
          if(Math.abs(x)>Math.abs(menuAxis))menuAxis=x
        }
        if(!p&&(pad.buttons.some(b=>b.value>.04)||pad.axes.some(v=>Math.abs(v)>.14)))p=pad
      }
    } catch { /* Ignore missing Gamepad permission, keyboard remains available. */ }
    const c=readPad(p)
    c.pause=menuEdge(start,escape)
    c.reset=rightVehicle&&!c.pause
    rightVehicle=false
    const pressed=buttons&~heldButtons
    const editing=menu?.open&&!c.pause&&menu.vehiclePad?.(pressed)
    // X selects shifting mode only while paused. Use the same button
    // edge as a downshift so holding it across Start never does both.
    if(menu?.open&&!c.pause&&((buttons&~heldButtons)&(1<<2)))menu.toggleShifting()
    if(c.pause||c.reset||menu?.open)shifts.length=0
    else{
      for(const [i,action] of gearboxPad)if((buttons&~heldButtons)&(1<<i))enqueue(action)
      if(shifts.length)c[shifts.shift()]=true
    }
    heldButtons=buttons
    escape=false
    if(menu){
      c.menuAxis=menuAxis
      if(menu.open)c.reset=!c.pause&&(menu.takeReset()||resetPressed&&!resetHeld)
      resetHeld=resetPressed
      if(c.pause||c.reset){
        if(menu.open){
          down.clear()
          if(Math.abs(menuAxis)>.32)inhibited.add('steer')
          if(buttons&1)inhibited.add('brake')
          if(buttons&48)inhibited.add('zoom')
          if(buttons&(1<<12))inhibited.add('throttle')
          if(buttons&(1<<13))inhibited.add('reverse')
        }
        // Rearm each held channel independently after either reset path.
        if(c.reset)release()
        dragging=false
        dx=dy=wheel=0
      }else if(menu.open)menu.pad(dt,editing?0:menuAxis)
      for(const k of inhibited){
        if(Math.abs(c[k])<=.03)inhibited.delete(k)
        c[k]=0
      }
    }
    c.steer=clamp(c.steer+key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),-1,1)
    c.throttle=Math.max(c.throttle,key('KeyW','ArrowUp'))
    c.reverse=Math.max(c.reverse,key('KeyS','ArrowDown'))
    c.brake=Math.max(c.brake,key('Space'))
    c.looking=dragging||!!(dx||dy||c.yaw||c.pitch)
    c.yaw=dx*.005+c.yaw*dt*2.4
    c.pitch=dy*.005+c.pitch*dt*1.85
    c.zoom=wheel+dt*5*c.zoom
    dx=dy=wheel=0
    return c
  }
  read.release=release
  read.toggleRange=()=>{if(!menu?.open)enqueue('toggleRange')}
  return read
}

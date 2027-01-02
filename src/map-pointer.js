import {constrain} from './boundary.js'

export const width=350,height=216
const levels=[.5,.75,1,1.5,2.5,4,6.5,10,16,25,40,64,100,160,250,400,640,1000]
export const defaultScale=10
export function nextScale(metres,direction){
  const i=levels.indexOf(metres)+Math.sign(direction)
  return levels[Math.max(0,Math.min(levels.length-1,i))]
}

// Invert the last painted map, in CSS pixels. The canvas backing store can
// have a different resolution from the HUD, especially on Low and Retina.
export function mapPoint({x,z,metres},u,v){
  if(!(u>=0&&u<=1&&v>=0&&v<=1))return null
  const worldX=x+(u-.5)*width*metres,worldZ=z+(v-.5)*height*metres
  if(constrain(worldX,worldZ,3).blocked)return null
  return {x:worldX,z:worldZ}
}
function distance(m){
  const miles=m/1609.344
  return miles<.1?Math.round(m/.3048)+' ft':miles.toFixed(1)+' mi'
}

export function mapPointer(canvas,zoom,travel,now=()=>performance.now()){
  const panel=canvas.parentElement
  const target=panel.querySelector('#trail-target'),hint=panel.querySelector('#trail-hint')
  const title=hint.querySelector('strong'),range=hint.querySelector('span')
  let view,mouse,press,busy=false,message='',timer
  let pan,lastInput,returning
  // Hold a geographic point, even if the Defender moves under the map.
  // Ease to the moving vehicle from rest, then match its velocity at the end.
  function center(vehicle){
    if(press&&!press.dragging)return press.origin
    if(!pan||press||busy)return pan||vehicle
    const time=now()
    if(returning==null){
      if(time-lastInput<3000||!(Math.abs(vehicle.speed)>.1))return pan
      returning=time
    }
    const t=(time-returning)/950
    if(t>=1){
      pan=returning=null
      return vehicle
    }
    const mix=t*t*(3-2*t)
    return {x:pan.x+(vehicle.x-pan.x)*mix,z:pan.z+(vehicle.z-pan.z)*mix}
  }
  function hold(){
    if(returning!=null)pan={x:view.x,z:view.z}
    returning=null
    lastInput=now()
  }
  function show(label='',detail=''){
    hint.hidden=!label
    if(title.textContent!==label)title.textContent=label
    if(range.textContent!==detail)range.textContent=detail
  }
  function hover(){
    if(!mouse||!view||busy||message||press?.dragging){
      target.setAttribute('hidden','')
      canvas.style.cursor=busy?'progress':press?.dragging?'grabbing':''
      show(busy?'Loading terrain…':message)
      return
    }
    const rect=canvas.getBoundingClientRect()
    const px=mouse.x-rect.left,py=mouse.y-rect.top
    const point=mapPoint(view,(px-canvas.clientLeft)/(rect.width-2*canvas.clientLeft),
      (py-canvas.clientTop)/(rect.height-2*canvas.clientTop))
    target.toggleAttribute('hidden',!point)
    if(!point){
      show('Outside driving area')
      canvas.style.cursor='not-allowed'
      return
    }
    canvas.style.cursor='none'
    target.style.left=px+'px'
    target.style.top=py+'px'
    show('Click to teleport',distance(Math.hypot(point.x-view.driverX,point.z-view.driverZ)))
    return point
  }
  function release(){
    if(!press)return
    const {id}=press
    press=null
    if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id)
    hold()
  }
  function leave(){
    release()
    mouse=null
    hover()
  }
  function locate(e){
    if(e.isPrimary===false||press&&press.id!==e.pointerId)return
    mouse={x:e.clientX,y:e.clientY}
    if(press){
      const dx=mouse.x-press.x,dy=mouse.y-press.y
      if(press.dragging||Math.hypot(dx,dy)>4){
        press.dragging=true
        // The grab point follows the pointer. Keep some playable terrain
        // in sight even when pulling the zoomed-out overview off the HUD.
        pan=constrain(press.origin.x-dx*press.mx,press.origin.z-dy*press.mz,0)
      }
    }
    return hover()
  }
  function clearMessage(){
    clearTimeout(timer)
    message=''
  }
  canvas.addEventListener('pointerenter',locate)
  canvas.addEventListener('pointermove',locate)
  function cancel(e){if(press?.id===e.pointerId)leave()}
  canvas.addEventListener('pointercancel',cancel)
  canvas.addEventListener('lostpointercapture',cancel)
  canvas.addEventListener('pointerleave',e=>{
    if(!canvas.hasPointerCapture?.(e.pointerId))leave()
  })
  canvas.ownerDocument.defaultView.addEventListener('blur',leave)
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||press||busy||!view)return
    clearMessage()
    hold()
    const valid=!!locate(e),rect=canvas.getBoundingClientRect()
    press={...mouse,id:e.pointerId,valid,origin:view,
      mx:width*view.metres/(rect.width-2*canvas.clientLeft),
      mz:height*view.metres/(rect.height-2*canvas.clientTop)}
    canvas.setPointerCapture?.(e.pointerId)
  })
  canvas.addEventListener('pointerup',async e=>{
    if(e.button!==0||press?.id!==e.pointerId)return
    const point=locate(e)
    const clicked=press.valid&&!press.dragging&&point&&!busy
    release()
    if(!clicked){hover();return}
    busy=true
    hover()
    try{
      await travel(point)
    }catch(error){
      console.warn('Map travel failed',error)
      message='Terrain unavailable · Try again'
      timer=setTimeout(()=>{message='';hover()},2400)
    }finally{
      busy=false
      hover()
    }
  })
  let delta=0,lastWheel=-Infinity
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    e.stopPropagation()
    release()
    if(!view||busy||!e.deltaY)return
    hold()
    clearMessage()
    locate(e)
    if(e.timeStamp-lastWheel>180||delta*e.deltaY<0)delta=0
    lastWheel=e.timeStamp
    delta+=e.deltaMode?Math.sign(e.deltaY)*100:e.deltaY
    if(Math.abs(delta)>=36){
      zoom(Math.sign(delta))
      delta=0
    }
  },{passive:false})
  return {
    center,
    painted(x,z,metres,driver={x,z}){
      view={x,z,metres,driverX:driver.x,driverZ:driver.z}
      if(mouse)hover()
    },
    reset(){release();pan=returning=view=null;hover()},
    leave
  }
}

import {constrain} from './boundary.js'

export const width=350,height=216
const levels=[.5,.75,1,1.5,2.5,4,6.5,10,16,25,40,64,100,160,250,400,640]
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

export function mapPointer(canvas,zoom,travel){
  const panel=canvas.parentElement
  const target=panel.querySelector('#trail-target'),hint=panel.querySelector('#trail-hint')
  const title=hint.querySelector('strong'),range=hint.querySelector('span')
  let view,mouse,press,busy=false,message='',timer
  function show(label='',detail=''){
    hint.hidden=!label
    if(title.textContent!==label)title.textContent=label
    if(range.textContent!==detail)range.textContent=detail
  }
  function hover(){
    if(!mouse||!view||busy||message){
      target.setAttribute('hidden','')
      canvas.style.cursor=busy?'progress':''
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
    show('Click to teleport',distance(Math.hypot(point.x-view.x,point.z-view.z)))
    return point
  }
  function leave(){
    mouse=press=null
    hover()
  }
  function locate(e){
    mouse={x:e.clientX,y:e.clientY}
    if(press&&Math.hypot(mouse.x-press.x,mouse.y-press.y)>4)press=null
    return hover()
  }
  function clearMessage(){
    clearTimeout(timer)
    message=''
  }
  canvas.addEventListener('pointerenter',locate)
  canvas.addEventListener('pointermove',locate)
  canvas.addEventListener('pointercancel',leave)
  canvas.addEventListener('pointerleave',leave)
  canvas.ownerDocument.defaultView.addEventListener('blur',leave)
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||busy)return
    clearMessage()
    if(locate(e))press={...mouse,id:e.pointerId}
  })
  canvas.addEventListener('pointerup',async e=>{
    if(e.button!==0||press?.id!==e.pointerId)return
    const point=locate(e)
    if(!press||!point||busy)return
    press=null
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
    press=null
    if(!view||busy||!e.deltaY)return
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
    painted(x,z,metres){view={x,z,metres};if(mouse)hover()},
    leave
  }
}

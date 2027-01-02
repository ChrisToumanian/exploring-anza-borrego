import {clamp} from './drive.js'
const {sin,cos,exp,abs,max,min}=Math
const smooth=t=>t*t*(3-2*t)
// A 36 mm wide full-frame sensor at 15 mm gives a ~100 degree horizontal
// view. On ultrawide monitors never narrow the existing field of view.
export const wideLens=15
export const maxZoom=20
const wideBlend=distance=>smooth(clamp((distance-11.6)/(maxZoom-11.6),0,1))
export function zoomLens(camera,distance) {
  const wide=wideBlend(distance)
  const full=360/Math.PI*Math.atan(36/(2*wideLens*max(1,camera.aspect)))
  const fov=54+wide*max(0,full-54)
  if(camera.isPerspectiveCamera&&abs(camera.fov-fov)>.0001){
    camera.filmGauge=36
    camera.fov=fov
    camera.updateProjectionMatrix()
  }
  return wide
}

// Exact critically damped response to one target sample. Keep these springs
// on the truck inputs, before the wall sweep. A collision must still be able
// to shorten the boom in this frame and a mouse drag must turn it immediately.
function spring(value){
  let velocity=0
  return (target,rate,dt)=>{
    const error=value-target
    const step=(velocity+rate*error)*dt
    const decay=exp(-rate*dt)
    velocity=(velocity-rate*step)*decay
    value=target+(error+step)*decay
    return value
  }
}
// A hard clamp into the low-angle stop produces a kick at the crest.
function softFloor(value,minimum,width){
  const gap=max(0,width-abs(value-minimum))
  return max(value,minimum)+gap*gap/(4*width)
}
export function chase(camera,s,heightAt,wallDistance) {
  const opening=s.view??(s.anticline?{look:1.72,pitch:-.195,distance:11.6,framing:.213}:{})
  let detail=opening.detail
  let angle=s.heading,look=opening.look??0,pitch=opening.pitch??.274
  let distance=s.cameraZoom??opening.distance??9.15,zoom=distance,framing=opening.framing??0
  let rolling=!!s.bodyCenter
  let cx=s.bodyCenter?.x??s.x,cz=s.bodyCenter?.z??s.z,offsetX=0,offsetZ=0
  let eye=rolling?s.bodyCenter.y-.815:s.y
  const heave=spring(eye),slope=spring(rolling?0:s.pitch),pace=spring(abs(s.speed))
  const roofHeight=()=>rolling?3.4:2.55+.55*abs(s.roll||0)+max(0,-s.pitch*cos(look))
  const headroom=spring(roofHeight())
  let pause=0,recenter=0,reach=Infinity,pending=0,release=0
  return (dt,c,present=true)=>{
    if(detail){
      if(c.looking||c.yaw||c.pitch||c.zoom||c.throttle||c.brake||c.reverse||c.steer||abs(s.speed)>.1)detail=null
      else{
        const [x,y,z,tx,ty,tz,fov]=detail
        camera.position.set(x,y,z)
        camera.lookAt(tx,ty,tz)
        camera.fov=fov
        camera.updateProjectionMatrix()
        return
      }
    }
    if(c.looking)pause=2.15
    if(c.looking||abs(s.speed)>.1)framing*=exp(-dt*4)
    pause-=dt
    // Positive yaw turns the view to the driver's right on mouse and gamepad.
    look+=c.yaw
    pitch=clamp(pitch+c.pitch,-1.43,1.29)
    zoom=clamp(zoom+c.zoom,4.25,maxZoom)
    if(c.zoom)s.cameraZoom=zoom
    distance+=(zoom-distance)*(1-exp(-dt*11))
    if(pause<=0&&abs(s.speed)>1) {
      recenter=min(.35,recenter+dt)
      const blend=smooth(recenter/.35)
      look=Math.atan2(sin(look),cos(look))*exp(-dt*2.3*blend)
      pitch+=(.274-pitch)*(1-exp(-dt*1.5*blend))
    }else recenter=0
    const onBody=!!s.bodyCenter
    const xTarget=s.bodyCenter?.x??s.x,zTarget=s.bodyCenter?.z??s.z
    // Change from the wheel datum to the solved centre of mass without a
    // sideways jump. Only this change of origin needs horizontal damping.
    if(onBody!==rolling){
      offsetX=clamp(cx-xTarget,-.85,.85)
      offsetZ=clamp(cz-zTarget,-.85,.85)
      rolling=onBody
    }
    const decay=exp(-dt*10)
    offsetX*=decay
    offsetZ*=decay
    cx=xTarget+offsetX
    cz=zTarget+offsetZ
    // A rolling chassis can pass through vertical and change heading by
    // half a turn. Keep the horizon level and follow the shorter arc.
    const delta=s.heading-angle
    const turn=Math.atan2(sin(delta),cos(delta))*(1-exp(-dt*(rolling?2.5:6.8)))
    const limitYaw=dt*(rolling?1.2:2.5)
    angle+=clamp(turn,-limitYaw,limitYaw)
    const base=rolling?s.bodyCenter.y-.815:s.y
    // Follow large elevation changes and the flight arc more closely.
    const lift=smooth(clamp(abs(eye-base),0,1))
    eye=heave(base,16+13*lift+(s.airborne?6:0),dt)
    // At full zoom the longer arm magnifies small changes of road pitch.
    const tiltPitch=slope(rolling?0:s.pitch,10.8-3.2*wideBlend(distance),dt)
    const speed=pace(abs(s.speed),12,dt)
    // A little extra room over a moving roof keeps the retracted camera
    // off the suspension stops. The unfiltered roof is always a hard floor.
    const clearance=roofHeight()
    const padded=eye+headroom(clearance,12,dt)+.15*smooth(min(1,speed))
    // Keep follow timers and filters current while parked. Avoid repeating
    // the terrain and overhang sweeps for a frame that will not be drawn.
    pending+=dt
    if(!present)return
    const recovery=Math.min(.15,pending)
    pending=0
    // As the line of sight rises, bring the camera to the back of the
    // vehicle. Aim independently of boom height to keep the lens above ground.
    const raise=smooth(clamp((.205-pitch)/1.23,0,1))
    const wide=zoomLens(camera,distance)
    const radius=distance+8*wide+.041*speed
    const elevation=softFloor(pitch-tiltPitch*.62*cos(look),.01,.075)
    const a=angle+look, dx=-sin(a), dz=cos(a)
    const requested=radius*cos(elevation)*(1-raise)+3.35*raise
    const up=radius*sin(elevation)*(1-raise)+.18*raise
    const y0=softFloor(eye,base-.8,.24)+1.23
    // Retraction ends above the roof even when the rear spare is nearly
    // touching a cliff. The fully extended boom keeps its original framing.
    // Give up the extra smoothing margin under a low bridge or overhang.
    const hardRoof=base+clearance
    const room=padded>hardRoof&&wallDistance?
      smooth(clamp((wallDistance(cx,padded,cz)-.38-.08*wide)/.25,0,1)):1
    const roof=hardRoof+room*max(0,padded-hardRoof)
    const length=Math.hypot(requested,up)
    const stride=requested/length
    const pivot=min(roof,y0+up)
    function lensY(d){
      const y=pivot+(y0+up-pivot)*(d/length)
      const close=smooth(clamp((3.35-abs(stride*d))/.97,0,1))
      return y+max(0,roof-y)*close
    }
    // Check the lens and near-plane shoulders. A heightfield alone cannot
    // detect the beds projecting over the wash at the anticline.
    function blocked(d){
      const x=cx+dx*stride*d,z=cz+dz*stride*d,y=lensY(d)
      if(wallDistance&&wallDistance(x,y,z)<.28+.08*wide)return true
      const bx=x+dx*.28,bz=z+dz*.28
      return heightAt(x,z)>y-.61 || heightAt(bx,bz)>y-.61 ||
        heightAt(bx+dz*(.17+.05*wide),bz-dx*(.17+.05*wide))>y-.61 ||
        heightAt(bx-dz*(.17+.05*wide),bz+dx*(.17+.05*wide))>y-.61
    }
    // Search from the car out, including the last sample. Refine the first
    // contact instead of jumping between sample points or up to the rim.
    let limit=length
    for(let lo=0;lo<length;){
      let hi=min(length,lo+.15)
      if(blocked(hi)){
        for(let i=0;i<9;i++){
          const mid=(lo+hi)*.5
          if(blocked(mid))hi=mid
          else lo=mid
        }
        limit=lo
        break
      }
      lo=hi
    }
    // Pull in immediately. Ease outward only after contact, so normal
    // zoom, steering, upward look and auto-follow don't acquire extra lag.
    if(limit<=reach)reach=limit
    else{
      // A momentary gap between wall samples shouldn't throw the camera
      // out and yank it back on the next frame.
      release=min(.14,release+recovery)
      reach+=min(recovery*14*smooth(release/.14),(limit-reach)*(1-exp(-recovery*7)))
    }
    // Tiny changes in the sampled contact distance are still contact.
    if(limit<length&&limit-reach<.01)release=0
    if(length-reach<.002&&limit===length)reach=Infinity
    const d=min(reach,length),back=stride*d
    const x=cx+dx*back,z=cz+dz*back,y=lensY(d)
    camera.position.set(x,y,z)
    const track=Math.atan2(y0+.24+tiltPitch*1.12-y,back+2.7)
    const tilt=smooth(clamp((.23-pitch)/.45,0,1))
    const aim=track*(1-tilt)-pitch*tilt
    camera.lookAt(x+sin(a-framing)*cos(aim),y+sin(aim),z-cos(a-framing)*cos(aim))
  }
}

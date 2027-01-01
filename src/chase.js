import {clamp} from './drive.js'
const {sin,cos,exp,abs,max,min}=Math
const smooth=t=>t*t*(3-2*t)
// A 36 mm wide full-frame sensor at 15 mm gives a ~100 degree horizontal
// view. On ultrawide monitors never narrow the existing field of view.
export const wideLens=15
export const maxZoom=20
export function zoomLens(camera,distance) {
  const wide=smooth(clamp((distance-11.6)/(maxZoom-11.6),0,1))
  const full=360/Math.PI*Math.atan(36/(2*wideLens*max(1,camera.aspect)))
  const fov=54+wide*max(0,full-54)
  if(camera.isPerspectiveCamera&&abs(camera.fov-fov)>.0001){
    camera.filmGauge=36
    camera.fov=fov
    camera.updateProjectionMatrix()
  }
  return wide
}
export function chase(camera,s,heightAt,wallDistance) {
  const opening=s.view??(s.anticline?{look:1.72,pitch:-.195,distance:11.6,framing:.213}:{})
  let angle=s.heading,look=opening.look??0,pitch=opening.pitch??.274
  let distance=s.cameraZoom??opening.distance??9.15,zoom=distance,framing=opening.framing??0
  let eye=s.y, pause=0, reach=Infinity, pending=0
  return (dt,c,present=true)=>{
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
      look=Math.atan2(sin(look),cos(look))*exp(-dt*2.3)
      pitch+=(.274-pitch)*(1-exp(-dt*1.5))
    }
    angle+=(s.heading-angle)*(1-exp(-dt*6.8))
    const cx=s.bodyCenter?.x??s.x,cz=s.bodyCenter?.z??s.z
    const base=s.bodyCenter?s.bodyCenter.y-.815:s.y
    const tiltPitch=s.bodyCenter?0:s.pitch
    eye+=(base-eye)*(1-exp(-dt*11))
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
    const radius=distance+8*wide+.041*abs(s.speed)
    const elevation=max(.01,pitch-tiltPitch*.62*cos(look))
    const a=angle+look, dx=-sin(a), dz=cos(a)
    const requested=radius*cos(elevation)*(1-raise)+3.35*raise
    const up=radius*sin(elevation)*(1-raise)+.18*raise
    const y0=max(eye,base-.15)+1.23
    // Retraction ends above the roof even when the rear spare is nearly
    // touching a cliff. The fully extended boom keeps its original framing.
    const roof=base+(s.bodyCenter?3.4:2.55+.55*abs(s.roll||0)+max(0,-s.pitch*cos(look)))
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
    else reach+=min(recovery*14,(limit-reach)*(1-exp(-recovery*7)))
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

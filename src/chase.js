import {clamp} from './drive.js'
const {sin,cos,exp,abs,max,min}=Math
const smooth=t=>t*t*(3-2*t)
export function chase(camera,s,heightAt,wallDistance) {
  const opening=s.view??(s.anticline?{look:1.72,pitch:-.195,distance:11.6,framing:.213}:{})
  let angle=s.heading,look=opening.look??0,pitch=opening.pitch??.274
  let distance=opening.distance??9.15,zoom=distance,framing=opening.framing??0
  let eye=s.y, pause=0, reach=Infinity, pending=0
  return (dt,c,present=true)=>{
    if(c.looking)pause=2.15
    if(c.looking||abs(s.speed)>.1)framing*=exp(-dt*4)
    pause-=dt
    // Positive yaw turns the view to the driver's right on mouse and gamepad.
    look+=c.yaw
    pitch=clamp(pitch+c.pitch,-1.43,1.29)
    zoom=clamp(zoom+c.zoom,4.25,15)
    distance+=(zoom-distance)*(1-exp(-dt*11))
    if(pause<=0&&abs(s.speed)>1) {
      look=Math.atan2(sin(look),cos(look))*exp(-dt*2.3)
      pitch+=(.274-pitch)*(1-exp(-dt*1.5))
    }
    angle+=(s.heading-angle)*(1-exp(-dt*6.8))
    eye+=(s.y-eye)*(1-exp(-dt*11))
    // Keep follow timers and filters current while parked. Avoid repeating
    // the terrain and overhang sweeps for a frame that will not be drawn.
    pending+=dt
    if(!present)return
    const recovery=Math.min(.15,pending)
    pending=0
    // As the line of sight rises, bring the camera to the back of the
    // vehicle. Aim independently of boom height to keep the lens above ground.
    const raise=smooth(clamp((.205-pitch)/1.23,0,1))
    const radius=distance+.041*abs(s.speed)
    const elevation=max(.01,pitch-s.pitch*.62*cos(look))
    const a=angle+look, dx=-sin(a), dz=cos(a)
    const requested=radius*cos(elevation)*(1-raise)+3.35*raise
    const up=radius*sin(elevation)*(1-raise)+.18*raise
    const y0=max(eye,s.y-.15)+1.23
    // Retraction ends above the roof even when the rear spare is nearly
    // touching a cliff. The fully extended boom keeps its original framing.
    const roof=s.y+2.55+.55*abs(s.roll||0)+max(0,-s.pitch*cos(look))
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
      const x=s.x+dx*stride*d,z=s.z+dz*stride*d,y=lensY(d)
      if(wallDistance&&wallDistance(x,y,z)<.28)return true
      const bx=x+dx*.28,bz=z+dz*.28
      return heightAt(x,z)>y-.61 || heightAt(bx,bz)>y-.61 ||
        heightAt(bx+dz*.17,bz-dx*.17)>y-.61 || heightAt(bx-dz*.17,bz+dx*.17)>y-.61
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
    const x=s.x+dx*back,z=s.z+dz*back,y=lensY(d)
    camera.position.set(x,y,z)
    const track=Math.atan2(y0+.24+s.pitch*1.12-y,back+2.7)
    const tilt=smooth(clamp((.23-pitch)/.45,0,1))
    const aim=track*(1-tilt)-pitch*tilt
    camera.lookAt(x+sin(a-framing)*cos(aim),y+sin(aim),z-cos(a-framing)*cos(aim))
  }
}

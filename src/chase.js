import {clamp} from './drive.js'
const {sin,cos,exp,abs,max,min}=Math
const smooth=t=>t*t*(3-2*t)
export function chase(camera,s,heightAt) {
  let angle=s.heading, look=s.anticline?2.05:0, pitch=s.anticline?-.15:.274, distance=9.15, zoom=distance
  let eye=s.y, pause=0
  return (dt,c)=>{
    if(c.looking)pause=2.15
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
    // As the line of sight rises, bring the camera to the back of the
    // vehicle. Aim independently of boom height to keep the lens above ground.
    const raise=smooth(clamp((.205-pitch)/1.23,0,1))
    const radius=distance+.041*abs(s.speed)
    const elevation=max(.01,pitch-s.pitch*.62*cos(look))
    const a=angle+look, dx=-sin(a), dz=cos(a)
    let back=radius*cos(elevation)*(1-raise)+3.35*raise
    let up=radius*sin(elevation)*(1-raise)+.18*raise
    const y0=max(eye,s.y-.15)+1.23
    for(let f=.25;f<1.01;f+=.04){
      const y=heightAt(s.x+dx*back*f,s.z+dz*back*f)+.56
      if(y>y0+up*f) {
        if((y-y0)/f<up+2.1)up=(y-y0)/f
        else {back*=max(.26,f-.05);up*=f;break}
      }
    }
    const x=s.x+dx*back,z=s.z+dz*back
    const y=max(y0+up,heightAt(x,z)+.61)
    camera.position.set(x,y,z)
    const track=Math.atan2(y0+.24+s.pitch*1.12-y,back+2.7)
    const tilt=smooth(clamp((.23-pitch)/.45,0,1))
    const aim=track*(1-tilt)-pitch*tilt
    camera.lookAt(x-dx*cos(aim),y+sin(aim),z-dz*cos(aim))
  }
}

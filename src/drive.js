import {constrain} from './boundary.js'

const {sin,cos,atan2,abs,max,min,sign,tan,hypot,exp} = Math
export const clamp = (v,a,b) => min(max(v,a),b)
const approach=(v,to,d)=>v+clamp(to-v,-d,d)
export const axle=2.378, width=1.482, radius=.392
const droop=.165, gravity=9.81

export function driver(start,heightAt,surfaceAt) {
  const s={...start,speed:0,steer:0,brake:0,pitch:0,roll:0,y:0,offsets:[0,0,0,0],grade:0,rough:0,
    airborne:false,airTime:0,verticalSpeed:0,clearance:0,landing:0}
  const wheels=[0,0,0,0]
  let vr=0, vp=0, accel=0, yawRate=0, previousGround=0, flightScale=1
  let pressure=0, shiftTime=0, shiftDir=0
  function stance(dt) {
    const dx=sin(s.heading), dz=-cos(s.heading)
    for(let i=0;i<4;i++){
      const r=(i%2-.5)*width, f=(i<2?.5:-.5)*axle
      wheels[i]=heightAt(s.x+dx*f-dz*r,s.z+dz*f+dx*r)
    }
    const [fl,fr,rl,rr]=wheels
    const y=(fl+fr+rl+rr)*.25
    const grade=(fl+fr-rl-rr)*.5/axle
    const side=(fr+rr-fl-rl)*.5/width
    s.grade=grade
    s.rough=abs(fl+rr-fr-rl)*.5
    const pitch=atan2(grade,1)+accel*.0025
    const roll=atan2(side,hypot(1,grade))+yawRate*s.speed*.004
    if(!dt) {s.pitch=pitch;s.roll=roll;s.y=y}
    const speed=abs(s.speed)
    const groundRate=dt?clamp((y-previousGround)/dt,-speed*.6,speed*.6):0
    previousGround=y
    s.landing=max(0,s.landing-dt*3.3)
    const oldVy=s.verticalSpeed, oldPitch=s.pitch
    if(s.airborne) {
      // Ballistic flight. Retain some pitch/roll momentum, never align the
      // chassis with unseen slopes under the vehicle during a jump.
      s.airTime+=dt
      s.verticalSpeed-=gravity*dt
      s.y+=(oldVy+s.verticalSpeed)*.5*dt
      s.pitch+=vp*dt
      s.roll+=vr*dt
      vp*=exp(-dt*5.6)
      vr*=exp(-dt*3)
    } else {
      // Spring damping acts relative to the rising or falling ground. Tyres
      // can push up, but cannot pull a fast-moving car down over a crest.
      const spring=(y-s.y)*190+(groundRate-oldVy)*(s.y<y?18:22)
      s.verticalSpeed+=clamp(spring,-gravity,44)*dt
      s.y+=(oldVy+s.verticalSpeed)*.5*dt
      if(s.y<y-.105) {
        s.y=y-.105
        s.verticalSpeed=max(s.verticalSpeed,groundRate)
      }
      if(speed<8 && s.y>y+.13) {
        s.y=y+.13
        s.verticalSpeed=min(s.verticalSpeed,groundRate)
      }
      vp+=((pitch-s.pitch)*150-vp*17)*dt
      vr+=((roll-s.roll)*130-vr*15)*dt
      const flex=.051+s.landing*.55
      s.pitch=clamp(s.pitch+vp*dt,pitch-flex,pitch+flex)
      s.roll=clamp(s.roll+vr*dt,roll-flex,roll+flex)
    }
    // The last contact to leave and first to touch down may be a single
    // corner. Measure the gap after extending each wheel to its droop stop.
    let gap=Infinity
    for(let i=0;i<4;i++){
      const f=(i<2?.5:-.5)*axle, r=(i%2-.5)*width
      const offset=wheels[i]-s.y-f*tan(s.pitch)-r*tan(s.roll)
      gap=min(gap,-offset-droop)
      s.offsets[i]=clamp(offset,-droop,.13)
    }
    if(s.airborne && gap<=0) {
      const impact=max(0,groundRate-s.verticalSpeed)
      s.landing=clamp(impact/7,.15,1)
      s.verticalSpeed+=impact-min(3.4,impact*.58)
      s.airborne=false
      s.airTime=0
    } else if(!s.airborne && speed>=8 && gap>.03 && !s.landing) {
      s.airborne=true
      flightScale=Math.sqrt(max(.64,1-(s.verticalSpeed/speed)**2))
      vp=clamp((s.pitch-oldPitch)/dt,-1.6,1.6)
      vr=clamp(vr,-.23,.23)
      yawRate=0
    }
    s.clearance=max(0,gap)
  }
  stance(0)
  function groundSpeed(dt,c) {
    let v=s.speed
    const a=abs(v)
    const steer=c.steer*(.567/(1+.0052*a*a))
    s.steer=approach(s.steer,steer,dt*(steer===0?2.58:1.78))
    // Ignore trigger noise and give the dedicated brake priority. A brief
    // tap on the opposite pedal must leave the remaining momentum intact.
    const pedal=c.throttle-c.reverse
    const intent=abs(pedal)>.03?pedal:0
    const service=c.brake>.03?c.brake:0
    const opposing=v*intent<0
    if(service || shiftDir*intent<=0) shiftTime=0
    s.brake=max(service,opposing||shiftTime>0?abs(intent):0)
    // Illuminate the lamps immediately, but build pressure over 160 ms
    // and release it in 80 ms. Partial trigger travel meters the force.
    pressure=approach(pressure,s.brake,dt*(pressure<s.brake?6.25:12.5))
    const traction=surfaceAt(s.x,s.z).track
    const resist=.58+.055*a+.0035*a*a + (1-traction)*.03*a+min(4,s.rough*a*.8)
    if(!s.brake) {
      const propel=10*intent*(intent>=0?1-a/32:.83*(1-a/10))
      v+=dt*(propel-8*s.grade/hypot(1,s.grade))
    }
    const coast=!intent&&!s.brake?min(6,abs(s.grade)*8):0
    v=approach(v,0,dt*(resist+coast+7.6*pressure))
    // Only a completed stop starts the change of direction. Releasing the
    // trigger or commanding the original direction cancels the pending shift.
    shiftTime=max(0,shiftTime-dt)
    if(opposing && !service && v===0) {
      shiftDir=sign(intent)
      shiftTime=.16
    }
    v=clamp(v,-10,30)
    const desired=v*tan(s.steer)/axle
    const grip=clamp((8.65+traction)/(a+.01),.39,1.46)
    yawRate+=(clamp(desired,-grip,grip)-yawRate)*(1-exp(-dt*15))
    s.heading+=yawRate*dt
    return v
  }
  function step(dt,c) {
    // Flight preserves the launch heading and horizontal velocity regardless
    // of pedal or stick input. The mapped boundary still applies in midair.
    let v=s.airborne?s.speed:groundSpeed(dt,c)
    if(s.airborne) s.brake=c.brake
    const fx=sin(s.heading),fz=-cos(s.heading)
    // Grade checks keep steep canyon walls solid while allowing a sloped escape.
    if(!s.airborne) {
      const dir=sign(v)
      const rise=heightAt(s.x+fx*dir*1.8,s.z+fz*dir*1.8)-heightAt(s.x,s.z)
      if(rise>1.44) v=0
      else if(rise>.62) v=approach(v,0,dt*32*((rise-.62)/.82)**2)
    }
    const dist=v*dt*(s.airborne?flightScale:1/hypot(1,s.grade))
    const p=constrain(s.x+fx*dist,s.z+fz*dist,3)
    s.x=p.x;s.z=p.z
    if (p.blocked) v*=max(0,1-abs(fx*p.nx+fz*p.nz))
    accel+=(clamp((v-s.speed)/dt,-12,9)-accel)*(1-exp(-dt*8))
    s.speed=v
    stance(dt)
  }
  return {state:s,step}
}

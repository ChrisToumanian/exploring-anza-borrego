import {constrain} from './boundary.js'
import {powertrain,roadLoad,lowTarget,governorRPM} from './powertrain.js'
import {startTumble} from './tumble.js'

const {sin,cos,atan2,abs,max,min,sign,tan,hypot,exp} = Math
export const clamp = (v,a,b) => min(max(v,a),b)
const approach=(v,to,d)=>v+clamp(to-v,-d,d)
export const axle=2.378, width=1.482, radius=.392
const treadArc=[-.30,-.16,.16,.30].map(u=>[u,radius-Math.sqrt(radius*radius-u*u)])
export const droop=.165, compression=.13
const gravity=9.81
// Local forward, right and permitted rise above the four-wheel support plane.
// Cover the tyre shoulders, bumper ends, sills and the rear door spare.
const guards=[]
for(const end of [-1,1]){
  for(const side of [-1,1]){
    guards.push([end*axle/2,side*.93,.31],[end*1.60,side*width/2,.38],[end*1.94,side*.91,.69])
  }
  guards.push([end*1.94,0,.69],[0,end*.91,.47])
}
guards.push([-2.23,0,.91])
// Lower bumper lips, side rails and spare from the supplied exterior.
// These additional checks only run during a sideways tyre scrub.
const hull=[[1.85,-.82,.55],[1.85,0,.55],[1.85,.82,.55],
  [-1.85,-.82,.51],[-1.85,.82,.51],[-2.136,0,.79],[0,-.83,.54],[0,.83,.54]]
function ramp(x,lo,hi) {
  const t=clamp((x-lo)/(hi-lo),0,1)
  return t*t*(3-2*t)
}

// On a twisted patch the high diagonal reaches its bump stops before the
// other two tyres can seat. Keep the chassis and its guards on the same
// support plane. A single rock cannot lift the whole body without bound.
function supportHeight(fl,fr,rl,rr){
  const twist=abs(fl+rr-fr-rl)*.25
  return (fl+fr+rl+rr)*.25+clamp(twist-compression,0,.16)
}

export function driver(start,heightAt,surfaceAt,soilAt,pavementAt,stoneAt) {
  const s={...start,offsets:[0,0,0,0],sink:[0,0,0,0]}
  const seats=[0,0,0,0],fall=[0,0,0,0]
  let power
  let wheels=[0,0,0,0],next=[0,0,0,0],crossGrade=0
  let vr,vp,accel,yawRate,previousGround,flightScale,belly
  let pressure,shiftTime,shiftDir,driveDir,wheelSpin,spin
  let tumble,tipTime,priorLoad,endTime
  function contacts(out,x,z,dx,dz){
    for(let i=0;i<4;i++){
      const r=(i%2-.5)*width, f=(i<2?.5:-.5)*axle
      const a=x+dx*f-dz*r,b=z+dz*f+dx*r
      let h=heightAt(a,b)
      // A tyre first bears on the leading tread and rolls off the back.
      // Sweep only small, detached stones. A vertical bank must never
      // become a ramp just because the front of the tyre touches it.
      if(stoneAt){
        for(const [u,crown] of treadArc){
          h=max(h,stoneAt(a+u*dx,b+u*dz)-crown)
        }
      }
      out[i]=h
    }
  }
  function reset({x,z,heading}){
    // The camera, tyres and effects keep references to this state and its arrays.
    Object.assign(s,{x,z,heading,speed:0,steer:0,brake:0,softness:0,slip:0,wheelSpeed:0,
      tumbling:false,overturned:false,bodyCenter:null,bodyRotation:null,bodySpin:0,impact:0,
      airborne:false,airTime:0,verticalSpeed:0,clearance:0,landing:0})
    tumble=null
    tipTime=priorLoad=endTime=0
    s.sink.fill(0)
    s.offsets.fill(0)
    vr=vp=accel=yawRate=previousGround=belly=0
    flightScale=1
    pressure=shiftTime=shiftDir=driveDir=wheelSpin=spin=0
    power=powertrain(s,radius)
    contacts(wheels,x,z,sin(heading),-cos(heading))
    stance(0)
    return s
  }
  // A point contact can encounter the whole side of a cobble in one tick.
  // Check only suspicious rises, using this tyre's actual sweep including
  // yaw. Re-read the old footprint on the same terrain page as the new one.
  function blockedTyre(i,x,z,dx,dz,oldHeading){
    const f=(i<2?.5:-.5)*axle,r=(i%2-.5)*width
    const u=sin(oldHeading),v=-cos(oldHeading)
    const a=s.x+u*f-v*r,b=s.z+v*f+u*r
    const gx=x+dx*f-dz*r,gz=z+dz*f+dx*r
    const travel=hypot(gx-a,gz-b)
    const previous=heightAt(a,b)
    if(next[i]-previous<=.065+1.45*travel)return false
    if(stoneAt&&next[i]-previous<=.54&&
       (next[i]>heightAt(gx,gz)||next[i]===stoneAt(gx,gz)))return false
    if(!travel)return true
    const wx=(gx-a)/travel,wz=(gz-b)/travel
    const grade=clamp((wx*u+wz*v)*s.grade+(wz*u-wx*v)*crossGrade,-.6,.6)
    // A tread can roll over a low lip. Reject a face continuing up
    // toward the hub within the leading radius, even at a grazing angle.
    const limit=radius*.79
    if(next[i]-previous-grade*travel>limit)return true
    for(let k=1;k<=3;k++){
      const ahead=radius*k/3
      if(heightAt(gx+wx*ahead,gz+wz*ahead)-previous-grade*(travel+ahead)>limit)return true
    }
    return false
  }
  function hitsWall(x,z,dx,dz,travel,oldHeading){
    // Reject the proposed pose before a wheel on a cliff can jack up the
    // whole suspension. Include the sweep of the outer wheel when turning.
    const rise=.065+1.45*(travel+1.41*abs(s.heading-oldHeading))
    if(!s.airborne){
      for(let i=0;i<4;i++)if(next[i]-wheels[i]>rise&&blockedTyre(i,x,z,dx,dz,oldHeading))return true
    }
    const [fl,fr,rl,rr]=next
    const grade=(fl+fr-rl-rr)*.5/axle
    const side=(fr+rr-fl-rl)*.5/width
    const y=supportHeight(fl,fr,rl,rr)
    // A jumping car can clear obstacles below its flight path. A vertical
    // wall reaching above the vehicle still stops horizontal motion.
    const pitch=s.airborne?tan(s.pitch):grade
    const roll=s.airborne?tan(s.roll):side
    const base=s.airborne?s.y:y
    for(const [f,r,limit] of guards){
      const gx=x+dx*f-dz*r,gz=z+dz*f+dx*r
      const h=heightAt(gx,gz)
      if(h<=base+f*pitch+r*roll+limit)continue
      // The wheel shoulders and the lower sweep ahead of the tyre are
      // conservative wall probes. Let the round tread lift over cobbles.
      if(stoneAt&&limit<=.47&&h===stoneAt(gx,gz)&&h<=base+f*pitch+r*roll+.56)continue
      const u=sin(oldHeading),v=-cos(oldHeading)
      const px=s.x+u*f-v*r,pz=s.z+v*f+u*r
      const previous=heightAt(px,pz),climb=h-previous
      if(climb<=1e-7)continue
      if(s.airborne||climb>rise)return true
      // An uphill tyre can raise the bumper faster than the terrain
      // rises. Allow an existing contact to separate when backing out.
      const before=supportHeight(wheels[0],wheels[1],wheels[2],wheels[3])
      if(h-(base+f*pitch+r*roll)<previous-(before+f*s.grade+r*crossGrade))continue
      // The broad check above uses a level footprint. At a breakover
      // the uphill overhang draws in as the body pitches down. Check
      // the actual rotated probe before pinning it against a slope.
      if(pitch*pitch+roll*roll>.04){
        const cp=1/hypot(1,pitch),sp=pitch*cp
        const cr=1/hypot(1,roll*cp),sr=roll*cp*cr
        const vertical=r*sr+limit*cr,across=r*cr-limit*sr
        const along=f*cp-vertical*sp
        const surface=heightAt(x+dx*along-dz*across,z+dz*along+dx*across)
        if(surface<=base+f*sp+vertical*cp)continue
      }
      // A dropping axle lowers the fitted plane under the sill. The lip it
      // just left may still slope gently uphill under a shoulder or bumper.
      // Reject steep entries, including the outer corner's sweep in a turn.
      if(climb>.72*hypot(gx-px,gz-pz))return true
      const dir=sign((gx-px)*dx+(gz-pz)*dz)
      const high=max(fl,fr,rl,rr)
      if(dir*grade<-.075 && h<=high+.15)continue
      // Once the last tyre has dropped, only the trailing bodywork can
      // still overlap the shelf. Confirm it continues behind the probe
      // and drops away within the rear overhang plus one tyre radius.
      if(f*dir<0 && h>high &&
        h-heightAt(px-dx*dir*radius,pz-dz*dir*radius)<.20 &&
        h-heightAt(gx+dx*dir*1.4,gz+dz*dir*1.4)>.20)continue
      return true
    }
    return false
  }
  // Keep the survey heights intact for gravity, ledges and flight, and
  // lower the spring seats independently for each contact patch.
  function settle(dt){
    const dx=sin(s.heading),dz=-cos(s.heading),speed=abs(s.speed)
    const fore=clamp(.028*accel+.16*s.grade,-.26,.26)
    const right=clamp(.031*yawRate*s.speed+.16*crossGrade,-.24,.24)
    const depth=.036-.012*ramp(speed,2,14)+.011*ramp(s.slip,.025,.19)+.008*s.landing
    const press=1-exp(-dt*(5+min(speed,15)))
    const release=1-exp(-dt*(16+min(speed,25)*2))
    let total=0
    for(let i=0;i<4;i++){
      const r=(i%2-.5)*width,f=(i<2?.5:-.5)*axle
      const x=s.x+dx*f-dz*r,z=s.z+dz*f+dx*r
      const soft=clamp(soilAt(x,z)||0,0,1)
      const pocket=soft&&soilAt.pocket?clamp(soilAt.pocket(x,z,soft)||0,0,1):0
      total+=soft
      const load=1+(i<2?-fore:fore)+(i%2?-right:right)
      const contact=1-ramp(-s.offsets[i],.09,droop)
      const ordinary=min(.055,soft*(depth+.007*soft*soft)*load**.8*contact)
      // On the supplied wheel the alloy lip is 223.5 mm from the axle,
      // leaving 168.5 mm of tyre. Momentum limits deep settling at speed.
      const extra=pocket ? .129*pocket*(1-.53*ramp(speed,2,14))*Math.sqrt(load)*contact : 0
      const target=min(.161,ordinary+extra)
      const nextDepth=s.sink[i]+(target-s.sink[i])*(target>s.sink[i]?press:release)
      s.sink[i]=nextDepth<1e-6?0:nextDepth
    }
    s.softness=total*.25
  }
  // Begin loading the bump stop in the last 15 mm of spring travel.
  // A ridge can reach the leading tread shoulder before the hub centre.
  // Sample it only where it could actually take up that remaining travel.
  function bump(i,dx,dz,fore,side){
    const r=(i%2-.5)*width,f=(i<2?.5:-.5)*axle
    const excess=wheels[i]-s.sink[i]-s.y-f*fore-r*side-compression+.015
    if(excess<=-.075)return excess
    const dr=sign(r)*.11,df=.10*clamp(s.speed,-1,1)
    const shoulder=heightAt(s.x+dx*(f+df)-dz*(r+dr),s.z+dz*(f+df)+dx*(r+dr))
    const crown=.003+df*df/(2*radius)
    return excess+clamp(shoulder-wheels[i]-dr*side-df*fore-crown,0,.075)
  }
  function stance(dt) {
    const [fl,fr,rl,rr]=wheels
    const grade=(fl+fr-rl-rr)*.5/axle
    const side=(fr+rr-fl-rl)*.5/width
    crossGrade=side
    s.grade=grade
    s.rough=abs(fl+rr-fr-rl)*.5
    if(soilAt&&!s.airborne)settle(dt)
    // At crawl speed a sharp step can remove a spring's support in one
    // tick. Let that corner fall under gravity instead of snapping the
    // body down. Actual tyre gaps and collision still use measured ground.
    const speed=abs(s.speed)
    let dropping=false
    for(let i=0;i<4;i++){
      const floor=wheels[i]-s.sink[i]
      if(dt && (fall[i] || !s.airborne && speed<8 && seats[i]-floor>compression)){
        seats[i]-=(fall[i]+gravity*.5*dt)*dt
        if(seats[i]>floor){
          fall[i]+=gravity*dt
          dropping=true
          continue
        }
      }
      seats[i]=floor
      fall[i]=0
    }
    const [fLeft,fRight,rLeft,rRight]=seats
    let y=supportHeight(fLeft,fRight,rLeft,rRight)
    const bedGrade=(fLeft+fRight-rLeft-rRight)*.5/axle
    const bedSide=(fRight+rRight-fLeft-rLeft)*.5/width
    // A narrow crest between the axles can bear on the crossmember
    // before any tyre reaches a bump stop. Allow no more than a spring's
    // extension and fade the low-speed support out before a launch.
    if(speed<8&&!s.airborne){
      const crest=heightAt(s.x,s.z)-y-.28*hypot(1,bedGrade,bedSide)
      const lift=clamp(crest,0,droop)*(1-ramp(speed,4,8))
      belly=dt?approach(belly,lift,1.3*dt):lift
      y+=belly
    }else belly=0
    const pitch=atan2(bedGrade,1)+accel*.0025
    const roll=atan2(bedSide,hypot(1,bedGrade))+yawRate*s.speed*.004
    if(!dt) {s.pitch=pitch;s.roll=roll;s.y=y}
    // The change in a point sample can be a rock edge or the end of a
    // sand pocket. Only a sustained grade can carry the whole chassis
    // upward at road speed. Bound damper motion around the axle slope.
    const climb=clamp(s.speed*grade/hypot(1,grade),-speed*.6,speed*.6)
    const groundRate=dt?clamp((y-previousGround)/dt,max(-speed*.6,climb-1.4),min(speed*.6,climb+1.4)):0
    previousGround=y
    s.landing=max(0,s.landing-dt*3.3)
    const oldVy=s.verticalSpeed,oldPitch=s.pitch,oldRoll=s.roll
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
        // Correct overlap without converting a single height correction
        // into a takeoff velocity. Only the spring integrates an impulse.
        s.verticalSpeed=max(s.verticalSpeed,min(0,groundRate))
      }
      if(speed<8 && s.y>y+.13) {
        s.y=y+.13
        s.verticalSpeed=min(s.verticalSpeed,max(0,groundRate))
      }
      vp+=((pitch-s.pitch)*150-vp*17)*dt
      vr+=((roll-s.roll)*130-vr*15)*dt
      const flex=.051+s.landing*.55
      s.pitch=clamp(s.pitch+vp*dt,pitch-flex,pitch+flex)
      s.roll=clamp(s.roll+vr*dt,roll-flex,roll+flex)
      // On a cross-axle bump the loaded corner can rotate the body about
      // the other diagonal. A pair of opposing stops also requires heave.
      // Rate-limit the reaction and leave climbs, take-offs and landings
      // to the existing slope and flight dynamics.
      if(dt && !s.landing && speed<16 && s.rough>.01){
        const dx=sin(s.heading),dz=-cos(s.heading),u=tan(s.pitch),v=tan(s.roll)
        const a=bump(0,dx,dz,u,v),b=bump(1,dx,dz,u,v)
        const c=bump(2,dx,dz,u,v),d=bump(3,dx,dz,u,v)
        const peak=max(a,b,c,d)
        if(peak>0){
          const lift=max(.2*peak,(a+d)*.5,(b+c)*.5)
          const left=max(0,a-lift)-max(0,d-lift)
          const right=max(0,b-lift)-max(0,c-lift)
          const weight=ramp(s.rough,.01,.03)*(1-ramp(speed,11,16))*(1-ramp(max(abs(grade),abs(side)),.33,.55))
          s.y+=weight*clamp(min(lift,y+.05-s.y),0,dt*.85)
          s.pitch+=weight*clamp(atan2(u+(left+right)/axle,1)-s.pitch,-dt*.85,dt*.85)
          s.roll+=weight*clamp(atan2(v+(right-left)/width,1)-s.roll,-dt*1.2,dt*1.2)
        }
      }
      // The fitted bed can rotate in one step as a lug meets the crest.
      // Limit the sprung body's angular response, not the measured bed.
      if(dt&&!s.landing&&!dropping){
        s.pitch=approach(oldPitch,s.pitch,dt*2.4)
        s.roll=approach(oldRoll,s.roll,dt*2.4)
      }
    }
    // The last contact to leave and first to touch down may be a single
    // corner. Measure the gap after extending each wheel to its droop stop.
    let gap=Infinity
    for(let i=0;i<4;i++){
      const f=(i<2?.5:-.5)*axle, r=(i%2-.5)*width
      const offset=wheels[i]-s.y-f*tan(s.pitch)-r*tan(s.roll)
      gap=min(gap,-offset-droop)
      s.offsets[i]=clamp(offset-s.sink[i],-droop,compression)
    }
    if(s.airborne && gap<=0) {
      const impact=max(0,groundRate-s.verticalSpeed)
      s.landing=clamp(impact/7,.15,1)
      s.verticalSpeed+=impact-min(3.4,impact*.58)
      s.airborne=false
      s.airTime=0
      if(soilAt)settle(0)
    } else if(!s.airborne && (speed>=8||dropping) && gap>.03 && !s.landing) {
      s.airborne=true
      if(s.softness)spin=0 // Don't replay the launch pedal on touchdown.
      s.softness=0
      s.sink.fill(0)
      flightScale=speed<8?1:Math.sqrt(max(.64,1-(s.verticalSpeed/speed)**2))
      vp=clamp((s.pitch-oldPitch)/dt,-1.6,1.6)
      vr=clamp(vr,-.23,.23)
      yawRate=0
    }
    s.clearance=max(0,gap)
  }
  reset(start)
  function terrainLoad(speed,track){
    let rough=s.rough,packed=0
    if(pavementAt){
      // Average the same four contact patches as the sand model. At the
      // road edge the leading axle or just one side can leave the asphalt.
      const dx=sin(s.heading),dz=-cos(s.heading)
      let paved=0
      for(let i=0;i<4;i++){
        const r=(i%2-.5)*width,f=(i<2?.5:-.5)*axle
        paved+=.25*clamp(pavementAt(s.x+dx*f-dz*r,s.z+dz*f+dx*r)||0,0,1)
      }
      // The DEM stores 1/16 m steps. Ignore small apparent cross-axle
      // twists on pavement for drag alone, leaving actual contacts intact.
      rough=max(0,rough-paved/64)
      // Compacted wash material deforms under rolling tyres. Blend the
      // extra resistance in above crawl speed and fade into loose ground.
      packed=(1-paved)*track*(.016*gravity+.005*speed)*ramp(speed,2.5,9)
    }
    return roadLoad(speed)+(1-track)*.03*speed+min(4,rough*speed*.8)+packed
  }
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
    // Gravity can move the body downhill while the drivetrain is still
    // pulling uphill. Don't interpret that rollback as a reverse command.
    const rollback=driveDir*intent>0 && a<2.2 && driveDir*s.grade>.23
    const opposing=v*intent<0 && !rollback
    if(service || shiftDir*intent<=0) shiftTime=0
    s.brake=max(service,opposing||shiftTime>0?abs(intent):0)
    // Illuminate the lamps immediately, but build pressure over 160 ms
    // and release it in 80 ms. Partial trigger travel meters the force.
    pressure=approach(pressure,s.brake,dt*(pressure<s.brake?6.25:12.5))
    const traction=surfaceAt(s.x,s.z).track
    // Packing shallow wash sand costs a little energy. Pushing a wedge
    // of very loose sand ahead of each tread costs considerably more.
    // Remove that resistance at rest so a tyre can always start rolling.
    const sand=s.softness*s.softness,loose=sand*sand
    // Only material pressed beyond the usual tyre print pushes a deep
    // wedge. Fade the load at walking pace so low range can crawl out.
    let buried=0
    for(const depth of s.sink)buried+=max(0,depth-.055)*(.25/.106)
    let resist=terrainLoad(a,traction)
      +(sand*.28+loose*(1.05+.021*min(a,22)+.36*s.slip))*ramp(a,0,3)
      +buried*(6.2+.16*min(a,15)+.72*s.slip)*ramp(a,0,2.7)
    driveDir=s.brake?0:sign(intent)
    const efficiency=1-.065*sand-.095*loose-buried*(s.lowRange?.07:.16)
    // On a sustained climb, check the next ratio against gravity just
    // as we do against loose sand. On level firm ground let it change up
    // normally even if the taller gear will only just overcome drag.
    const required=loose>.025||s.grade>.03?max(0,resist+gravity*s.grade/hypot(1,s.grade))/efficiency:0
    let propel=power(dt,s.brake?0:intent,required)*efficiency
    const selected=s.manual||s.lowRange
    if(selected&&!s.brake){
      // Low-range pedal travel meters the governor between idle and
      // full revs. Compression braking restrains an overrun downhill,
      // without imposing an instantaneous speed change on a downshift.
      const limit=power.speedAt(s.lowRange?lowTarget(intent):governorRPM)
      if(s.lowRange)propel*=1-ramp(a,.92*limit,limit)
      resist+=min(8,max(0,a-limit)*12)
    }
    spin=0
    if(!s.brake) {
      let push=propel-gravity*s.grade/hypot(1,s.grade)
      if(driveDir){
        // Blend into low range as the axles load up. The leading edge
        // anticipates the bank without treating a brief bump as a wall.
        const dx=sin(s.heading)*driveDir,dz=-cos(s.heading)*driveDir
        const lead=(heightAt(s.x+dx*1.8,s.z+dz*1.8)-heightAt(s.x,s.z))/1.8
        // A bank ahead can call for low range but cannot put weight on
        // the axles until the tread reaches it.
        const grade=max(0,driveDir*s.grade),lookAhead=max(grade,lead*.77)
        const slope=hypot(selected?s.grade:grade,crossGrade)
        // A fast run up a bank stays in high range. Keep the low-speed
        // traction limit on cliffs and near the vehicle's climbing limit.
        const fast=ramp(a,5,10)*(1-ramp(grade,.70,1))
        const low=max(ramp(lookAhead,.33,.65),ramp(slope,.85,1.08)*ramp(grade,.05,.3))*(1-fast)
        // Engine braking in low range meters a steep descent in either
        // direction. Blend it out above crawl speed to preserve a run-up.
        const downhill=-driveDir*s.grade
        if(!selected&&downhill>.16){
          const crawl=1.2+(driveDir<0?2.3:3.05)*abs(intent)
          const braking=driveDir*clamp((crawl-driveDir*v)*3,-7,4)
          push+=(braking-push)*ramp(downhill,.16,.37)*(1-ramp(a,6.5,12.5))
        }
        if(low>0||selected){
          const normal=gravity/hypot(1,slope)
          const friction=1.046+.074*traction-.055*min(1,s.rough*1.5)-.035*sand
          // Some grip is already keeping the vehicle from sliding sideways.
          // An oblique approach cannot turn a sheer face into an easy climb.
          const available=normal*Math.sqrt(max(0,friction*friction-crossGrade*crossGrade))
          // Selected gears use actual crank torque and both gear sets.
          // Only automatic high retains the assisted steep-bank crawl.
          let demand=selected?abs(propel):12*abs(intent)*clamp(1-max(0,v*driveDir)/14,0,1)
          // Meter clutch take-up in low. Use the extra grunt against the
          // grade without launching at more than a g on flat pavement.
          if(s.lowRange)demand=min(demand,5.4+normal*grade)
          const limit=min(demand,available)
          // The tyres can scrub only as hard as the surface grips. Without
          // this bound a fast run-up loses several g on a short launch ramp.
          const drag=min(available,.27*a*a+.10*a)
          const crawlLoad=.58+.055*a+.0035*a*a-roadLoad(a)
          // Rolling drag can bring a climbing vehicle to rest but cannot
          // reverse it. Apply against the new velocity alongside road load.
          resist+=low*(drag+crawlLoad)
          if(selected){
            push=driveDir*limit-normal*s.grade
          }else{
            const climb=limit-normal*grade
            push+=(driveDir*climb-push)*low
          }
          const excess=ramp(demand-available,0,3.5)
          spin=driveDir*excess*ramp(slope,.56,friction+.02)*abs(intent)
        }
        // The same shaft slip drives tread rotation, dust and engine load.
        // Sand and a slope may both ask for slip. Avoid counting it twice.
        const scrub=(.15*sand+.035*loose+.4*buried)*(s.lowRange?.7:1)*ramp(abs(intent),.25,1)*(1-.75*ramp(a,3,16))
        if(scrub>abs(spin))spin=driveDir*scrub
      }
      v+=dt*push
      if(driveDir&&v*driveDir<0){
        // Bound uphill rollback by the grade under the wheels. On level
        // ground a vertical obstacle can spin the tyres but cannot tow us.
        v=-driveDir*min(-v*driveDir,1.7*ramp(s.grade*driveDir,.25,.94))
      }
    }
    // A released accelerator can hold a mild incline. On a steep bank
    // gravity overcomes compression braking and the vehicle creeps.
    const coast=!intent&&!s.brake?min(4.95+.96*a,abs(s.grade)*gravity+.4+.025*a):0
    v=approach(v,0,dt*(resist+coast+7.6*pressure))
    // Only a completed stop starts the change of direction. Releasing the
    // trigger or commanding the original direction cancels the pending shift.
    shiftTime=max(0,shiftTime-dt)
    if(opposing && !service && v===0) {
      shiftDir=sign(intent)
      shiftTime=.16
    }
    v=clamp(v,-power.reverseLimit,46.5)
    const desired=v*tan(s.steer)/axle
    // Cap lateral acceleration at road speed too. A yaw-rate floor
    // would let a 39 m/s turn exceed the available tyre force.
    const grip=min((8.65+traction)*(1-.08*sand)/(a+.01),1.46)
    yawRate+=(clamp(desired,-grip,grip)-yawRate)*(1-exp(-dt*15))
    s.heading+=yawRate*dt
    return v
  }
  // A truck at rest on a bank can be upright relative to its four tyres
  // while leaning more than 34 degrees relative to the horizon. Restore
  // driving only if reseating on that bank is within suspension travel.
  function seatedOnBank(){
    if(abs(s.roll)>.78||abs(s.pitch)>.96)return false
    contacts(next,s.x,s.z,sin(s.heading),-cos(s.heading))
    const [fl,fr,rl,rr]=next
    const grade=(fl+fr-rl-rr)*.5/axle
    const side=(fr+rr-fl-rl)*.5/width
    const roll=atan2(side,hypot(1,grade))
    return abs(roll)<.78 && abs(grade)<1.3 &&
      abs(s.y-supportHeight(fl,fr,rl,rr))<droop &&
      abs(s.pitch-atan2(grade,1))<.15 && abs(s.roll-roll)<.15
  }
  function hullDepth(x,z,dx,dz,[fl,fr,rl,rr]){
    const base=supportHeight(fl,fr,rl,rr)
    const grade=(fl+fr-rl-rr)*.5/axle,side=(fr+rr-fl-rl)*.5/width
    const cp=1/hypot(1,grade),sp=grade*cp,cr=1/hypot(1,side*cp),sr=cr*side*cp
    let depth=0
    for(const [f,r,limit] of hull){
      const vertical=r*sr+limit*cr,across=r*cr-limit*sr
      const along=f*cp-vertical*sp
      const surface=heightAt(x+dx*along-dz*across,z+dz*along+dx*across)
      depth=max(depth,surface-base-f*sp-vertical*cp)
    }
    return depth
  }
  function scrubDownhill(dt){
    // Spinning treads lose lateral grip. At a blocked axle a deliberate
    // steering input can let the other end slip down a loose bank. Never
    // turn in place, or move uphill, under braking or on a flat surface.
    if(!driveDir||s.airborne||s.brake||s.slip<.45||s.wheelSpeed*driveDir<2||
      abs(s.steer)<.20||abs(crossGrade)<.18||pavementAt?.(s.x,s.z)>.5)return
    const travel=dt*.48*ramp(abs(crossGrade),.18,.55)*ramp(s.slip,.42,.86)*ramp(abs(s.steer),.14,.50)
    const old=s.heading,dx=sin(old),dz=-cos(old),side=-sign(crossGrade)*travel
    const p=constrain(s.x-dz*side,s.z+dx*side,3)
    if(p.blocked)return
    s.heading+=sign(driveDir*s.steer)*travel/axle
    const fx=sin(s.heading),fz=-cos(s.heading)
    contacts(next,p.x,p.z,fx,fz)
    if(supportHeight(...next)>supportHeight(...wheels)||
       hitsWall(p.x,p.z,fx,fz,travel,old)||
       hullDepth(p.x,p.z,fx,fz,next)>max(.04,hullDepth(s.x,s.z,dx,dz,wheels))){
      s.heading=old
      return
    }
    s.x=p.x;s.z=p.z
    const swap=wheels;wheels=next;next=swap
  }
  function step(dt,c) {
    if(tumble){
      s.brake=c.brake
      const result=tumble(dt)
      if(result==='wheels'||result==='rest'&&seatedOnBank()){
        const speed=s.speed
        reset(s)
        s.speed=s.wheelSpeed=speed
        if(result==='wheels')s.landing=.45
      }
      return
    }
    // Flight preserves the launch heading and horizontal velocity regardless
    // of pedal or stick input. The mapped boundary still applies in midair.
    const oldHeading=s.heading
    let v=s.airborne?s.speed:groundSpeed(dt,c)
    if(s.airborne) s.brake=c.brake
    const fx=sin(s.heading),fz=-cos(s.heading)
    // Reserve the collision stop for an actual ledge. Steep but continuous
    // slopes are handled by available tyre force and gravity above.
    if(!s.airborne && v) {
      const dir=sign(v)
      const rise=heightAt(s.x+fx*dir*1.8,s.z+fz*dir*1.8)-heightAt(s.x,s.z)
      if(rise>2.75)v=0
      // Slow the approach to a steep face. Leave enough speed to ease
      // away at full lock. The wheel and corner sweeps still reject walls.
      else if(rise>2.&&abs(v)>.8)v=approach(v,dir*.8,dt*48*ramp(rise,2.,2.75))
    }
    const dist=v*dt*(s.airborne?flightScale:1/hypot(1,s.grade))
    const p=constrain(s.x+fx*dist,s.z+fz*dist,3)
    contacts(next,p.x,p.z,fx,fz)
    if((v||oldHeading!==s.heading) &&
      hitsWall(p.x,p.z,fx,fz,abs(dist),oldHeading)){
      if(driveDir*v>0)spin=c.throttle-c.reverse
      v=yawRate=0
      s.heading=oldHeading
    }else{
      s.x=p.x;s.z=p.z
      const swap=wheels;wheels=next;next=swap
      if (p.blocked) v*=max(0,1-abs(fx*p.nx+fz*p.nz))
    }
    if(!v)scrubDownhill(dt)
    accel+=(clamp((v-s.speed)/dt,-12,9)-accel)*(1-exp(-dt*8))
    s.speed=v
    const wasFlying=s.airborne,down=-s.verticalSpeed
    stance(dt)
    wheelSpin=s.airborne?0:approach(wheelSpin,spin,dt*(s.brake?11:abs(spin)>abs(wheelSpin)?2.5:4.8))
    s.slip=abs(wheelSpin)
    const slipSpeed=clamp(power.speedAt(governorRPM)-v*sign(wheelSpin),0,7.35)
    s.wheelSpeed=v+wheelSpin*slipSpeed
    // Resolve gravity and cornering force into the actual cross-slope.
    // Tip only after a sustained unload or a hard one-sided touchdown.
    // A steep longitudinal climb by itself never triggers a side roll.
    if(!s.airborne){
      const bank=crossGrade/hypot(1,s.grade)
      const load=yawRate*v/gravity
      // As the steering crosses through centre, extension on one side
      // adds to the load transfer. A steady high-speed bend is tyre-limited.
      const transfer=clamp((load-priorLoad)*(.075+.145*ramp(-load*priorLoad,.04,.36)),-.24,.24)
      priorLoad+=(load-priorLoad)*(1-exp(-dt*4))
      // At trail speeds, loose shoulders give way before fully loading
      // the outside springs. A short steering correction over a rut
      // should not tip the truck. Keep static bank and fast turn limits.
      const corner=(load+transfer)*(.55+.45*ramp(abs(v),4.5,9))
      const lateral=bank+corner
      const normal=max(.22,1-bank*corner)
      const excess=abs(lateral)-1.05*normal
      const impact=wasFlying&&down>3.8&&s.landing>.56&&abs(bank)>.56&&abs(atan2(bank,1)-s.roll)>.31
      tipTime=excess>0?tipTime+dt*(1+min(2,excess*4)):max(0,tipTime-4*dt)
      // Beyond the end of the wheelbase the mass centre can tip over
      // the downhill axle even if the side-to-side loads are balanced.
      // Require both the suspended body and the bed to stay that steep.
      const overhang=abs(tan(s.pitch))-1.6
      endTime=overhang>0&&abs(s.grade)>1.48?endTime+dt*(1+min(1,overhang)):max(0,endTime-4*dt)
      if(endTime>.22){
        tumble=startTumble(s,heightAt,clamp(vr,-.44,.44),sign(s.grade)*.38+clamp(vp,-1.1,1.1),yawRate)
      }else if(tipTime>.22||impact){
        const signTip=impact?sign(bank):sign(lateral)
        const turnRate=min(2.7,abs(load)*2.77+abs(transfer))
        const angular=impact?min(3.45,.30*down):.32+turnRate
        tumble=startTumble(s,heightAt,signTip*angular+clamp(vr,-.62,.62),clamp(vp,-.8,.8),yawRate)
      }
    }
  }
  return {state:s,step,reset,shift:c=>power.select(c)}
}

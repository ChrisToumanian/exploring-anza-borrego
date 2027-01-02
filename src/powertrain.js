// 1997 Defender 90 300Tdi, R380, LT230 and 3.54:1 axles.
// Speeds are m/s along the ground. See docs/gear-speeds.md for measurements.
const {abs,max,min,PI,exp}=Math
const mass=1746, efficiency=.855
const high=1.41*3.54,low=3.32*3.54
const ratios=[3.429,3.692,2.132,1.397,1,.770] // reverse, then 1–5
const drag=.5*1.2*1.60/mass
const rolling=.019*9.81
const revs=60/(2*PI)
// LR workshop tuning data lists hot idle 720 ±20 and no-load maximum
// 4480–4640 rpm. Leave a 100 rpm margin for a driver-requested downshift.
export const idleRPM=720,governorRPM=4500
export const lowTarget=pedal=>idleRPM+(governorRPM-idleRPM)*abs(pedal)
const downshiftLimit=governorRPM-100
const upTime=gear=>gear===2?.31:.47

// Approximate the manufacturer's full-load graph at 400 rpm intervals.
// Peak torque 265 Nm at 1800 rpm. 198.15 Nm at 4000 rpm makes 83 kW.
const torque=[198,245,265,258,248,237,224,208,188.3]
export function dieselTorque(rpm){
  if(rpm>=4200)return torque.at(-1)*max(0,(governorRPM-rpm)/(governorRPM-4200))
  const x=max(0,(rpm-1000)/400),i=Math.floor(x)
  return torque[i]+(torque[i+1]-torque[i])*(x-i)
}
export function roadLoad(speed){
  return rolling+drag*speed*speed
}
export const mph=speed=>Math.round(abs(speed)*3600/1609.344)

export function powertrain(s,radius){
  const road=ratios.map(g=>g*high/radius)
  const crawl=ratios.map(g=>g*low/radius)
  // Resets keep the two driver preferences but start in first gear.
  s.lowRange=!!s.lowRange
  s.manual=!!s.manual
  let reduction=s.lowRange?crawl:road
  let gear=1,selected=1,shift=0,hold=0
  s.gear=1
  s.engineRPM=idleRPM
  // A switch edge is consumed once, regardless of the number of physics
  // substeps drawn this frame. Rejected requests leave the box untouched.
  function select(c){
    if(typeof c.manual==='boolean'&&s.manual!==c.manual){
      s.manual=c.manual
      selected=gear||1
      hold=0
    }
    const delta=s.manual?Number(!!c.shiftUp)-Number(!!c.shiftDown):0
    if(!delta&&!c.toggleRange)return
    if(s.bodyRotation)return 'Recover the vehicle before shifting'
    if(s.airborne)return 'Wait for the wheels to touch down'
    const speed=abs(s.speed)
    if(c.toggleRange&&speed>5*1609.344/3600)return 'Slow to 5 mph to change range'
    const next=c.toggleRange?(s.lowRange?road:crawl):reduction
    if(delta){
      if(!gear)return 'Leave reverse to select a forward gear'
      const target=min(5,max(1,gear+delta))
      if(target<gear&&speed*next[target]*revs>downshiftLimit)return 'Slow down to shift lower'
      if(target!==gear)shift=delta>0?upTime(target):.18
      s.gear=gear=selected=target
    }
    if(c.toggleRange){
      s.lowRange=!s.lowRange
      reduction=next
      shift=speed<.03?0:.23
      hold=0
    }
  }
  function pull(dt,pedal,required=0){
    const speed=abs(s.speed),load=abs(pedal)
    const reverse=pedal<0||(!pedal&&s.speed<-.1)
    const shaft=max(speed,abs(s.wheelSpeed))
    hold=max(0,hold-dt)
    shift=max(0,shift-dt)
    if(s.manual){
      // The opposite pedal still brakes to rest before selecting reverse.
      // Remember the chosen forward gear throughout that manoeuvre.
      gear=reverse?0:selected
    }else if(reverse||speed<1||gear===0){
      gear=reverse?0:1
      hold=0
      if(!s.lowRange)shift=0
    }else{
      const rpm=speed*reduction[gear]*revs
      // Hysteresis and a minimum time in gear keep bumps and throttle
      // corrections from causing repeated shifts. Don't shift on slip.
      const downRPM=1140+560*load
      let upRPM=2500+(gear===1?1620:1470)*load
      if(s.lowRange&&gear<5){
        // A trail pedal limits crank speed in low. An unadjusted high
        // schedule never reaches second even with 75% pedal. Leave the
        // new ratio above its downshift point and retain fine first-gear
        // metering below that point.
        const floor=(downRPM+200)*reduction[gear]/reduction[gear+1]
        // Progressively unlock each taller ratio. Just clearing first
        // must not send the automatic all the way to fifth.
        upRPM=max(floor,2770+300*(gear-1),min(upRPM,.91*lowTarget(load)))
      }
      let higher=gear<5&&rpm>upRPM&&load>.04
      // Across sand or a long grade, stay in the current gear if the
      // next one cannot sustain road load. A high RPM alone must not
      // override this and send the vehicle hunting between two ratios.
      if(higher&&required){
        const next=reduction[gear+1]
        // A slow climb can shed much of its momentum while the clutch
        // is open. Estimate the speed remaining as torque comes back.
        const after=(speed-required*(upTime(gear+1)-.05))*next*revs
        higher=after>downRPM+100&&load*dieselTorque(after)*next*efficiency/mass>=1.08*required
      }
      const lower=gear>1&&rpm<downRPM
      if((rpm>governorRPM&&gear<5)||(rpm<900&&gear>1)){
        // Catch up only after an actual overrun or a hard stop.
        while(gear<5&&speed*reduction[gear]*revs>governorRPM)gear++
        while(gear>1&&speed*reduction[gear]*revs<900)gear--
        hold=shift=0
      }else if((!hold&&(higher||lower))||(higher&&rpm>4350)){
        gear+=higher?1:-1
        hold=1.25
        shift=higher?upTime(gear):.18
      }
    }
    s.gear=gear||-1
    // Give the first part of accelerator travel useful response near
    // walking speed. Feed in the clutch near peak torque for a hard start.
    const engagement=s.lowRange?load:load+.84*load*(1-load)*max(0,1-speed/12)
    // Pick up the clutch just above warm idle. Blend the first 60 rpm
    // over the first tenth of the pedal to retain fine bank control.
    const idle=idleRPM+60*min(1,engagement*10)+1020*engagement
    const rpm=max(idle,speed*reduction[gear]*revs)
    // With the clutch coupled, the shaft dictates crank speed. The
    // tachometer and audio each damp their own presentation. Only the
    // clutch, shift and loose tyre transient need inertia here.
    const target=min(governorRPM,max(idle,shaft*reduction[gear]*revs))
    if(shift>0||target<=idle||s.slip>0||abs(target-s.engineRPM)>280){
      s.engineRPM+=(target-s.engineRPM)*(1-exp(-dt*18))
      if(abs(target-s.engineRPM)<3)s.engineRPM=target
    }else s.engineRPM=target
    if(!pedal||shift>.1)return 0
    const clutch=1-shift*10
    return Math.sign(pedal)*engagement*dieselTorque(rpm)*reduction[gear]*efficiency*clutch/mass
  }
  pull.select=select
  pull.speedAt=rpm=>rpm/(reduction[gear]*revs)
  pull.reverseLimit=governorRPM/(road[0]*revs)
  return pull
}

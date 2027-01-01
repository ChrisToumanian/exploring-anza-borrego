// 1997 Defender 90 300Tdi, R380, LT230 and 3.54:1 axles.
// Speeds are m/s along the ground. See docs/powertrain.md for estimates.
const {abs,max,min,PI,exp}=Math
const mass=1746, efficiency=.855
const high=1.41*3.54,low=3.32*3.54
const ratios=[3.429,3.692,2.132,1.397,1,.770] // reverse, then 1–5
const drag=.5*1.2*1.60/mass
const rolling=.019*9.81
const revs=60/(2*PI)

// Approximate the manufacturer's full-load graph at 400 rpm intervals.
// Peak torque 265 Nm at 1800 rpm. 198.15 Nm at 4000 rpm makes 83 kW.
const torque=[198,245,265,258,248,237,224,208,188.3]
export function dieselTorque(rpm){
  if(rpm>=4200)return torque.at(-1)*max(0,(4500-rpm)/300)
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
  s.engineRPM=780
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
      if(target<gear&&speed*next[target]*revs>4400)return 'Slow down to shift lower'
      if(target!==gear)shift=delta>0?(target===2?.31:.47):.18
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
      let higher=gear<5&&rpm>2500+(gear===1?1620:1470)*load&&load>.04
      // A taller ratio can leave the diesel unable to turn the wheels
      // through a sand pocket. Keep pulling until that ratio can sustain
      // the current resistance, or do the usual overrun shift below.
      if(higher&&required){
        const next=reduction[gear+1]
        higher=load*dieselTorque(speed*next*revs)*next*efficiency/mass>=1.08*required
      }
      const lower=gear>1&&rpm<1140+560*load
      if((rpm>4350&&gear<5)||(rpm<900&&gear>1)){
        // Catch up after a hard stop or overrun.
        while(gear<5&&speed*reduction[gear]*revs>4350)gear++
        while(gear>1&&speed*reduction[gear]*revs<900)gear--
        hold=shift=0
      }else if(!hold&&(higher||lower)){
        gear+=higher?1:-1
        hold=1.25
        shift=higher?(gear===2?.31:.47):.18
      }
    }
    s.gear=gear||-1
    // Give the first part of accelerator travel useful response near
    // walking speed. Feed in the clutch near peak torque for a hard start.
    const engagement=s.lowRange?load:load+.84*load*(1-load)*max(0,1-speed/12)
    const idle=780+1020*engagement
    const rpm=max(idle,speed*reduction[gear]*revs)
    const target=min(4400,max(idle,shaft*reduction[gear]*revs))
    s.engineRPM+=(target-s.engineRPM)*(1-exp(-dt*18))
    if(!pedal||shift>.1)return 0
    const clutch=1-shift*10
    return Math.sign(pedal)*engagement*dieselTorque(rpm)*reduction[gear]*efficiency*clutch/mass
  }
  pull.select=select
  pull.speedAt=rpm=>rpm/(reduction[gear]*revs)
  return pull
}

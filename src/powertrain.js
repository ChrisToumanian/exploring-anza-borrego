// 1997 Defender 90 300Tdi, R380, LT230 high and 3.54:1 axles.
// Speeds are m/s along the ground. See docs/powertrain.md for estimates.
const {abs,max,min,PI,exp}=Math
const mass=1746, efficiency=.855
const high=1.41*3.54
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
  const reduction=ratios.map(g=>g*high/radius)
  let gear=1,shift=0,hold=0
  s.gear=1
  s.engineRPM=780
  return (dt,pedal)=>{
    const speed=abs(s.speed),load=abs(pedal)
    const reverse=pedal<0||(!pedal&&s.speed<-.1)
    const shaft=max(speed,abs(s.wheelSpeed))
    hold=max(0,hold-dt)
    shift=max(0,shift-dt)
    if(reverse||speed<1||gear===0){
      gear=reverse?0:1
      hold=shift=0
    }else{
      const rpm=speed*reduction[gear]*revs
      // Hysteresis and a minimum time in gear keep bumps and throttle
      // corrections from causing repeated shifts. Don't shift on slip.
      const higher=gear<5&&rpm>2500+(gear===1?1620:1470)*load&&load>.04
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
    const engagement=load+.84*load*(1-load)*max(0,1-speed/12)
    const idle=780+1020*engagement
    const rpm=max(idle,speed*reduction[gear]*revs)
    const target=min(4400,max(idle,shaft*reduction[gear]*revs))
    s.engineRPM+=(target-s.engineRPM)*(1-exp(-dt*18))
    if(!pedal||shift>.1)return 0
    const clutch=1-shift*10
    return Math.sign(pedal)*engagement*dieselTorque(rpm)*reduction[gear]*efficiency*clutch/mass
  }
}

// Automatic high keeps its established broad off-road audio bands.
// Selected gearing follows the physical engine throughout each shift.
const up=[11.25,20.25]
const down=[6.2,13.0]
const ratios=[146,86,62]
export function dieselDrive(){
  let gear=0,held=0,pending=0,last=0
  return (time,s,throttle)=>{
    const dt=Math.max(0,Math.min(.1,time-last))
    last=time
    const speed=Math.abs(s.speed)
    if(!s.airborne){
      held+=dt
      if(s.speed<1.0){
        gear=held=pending=0
      }else{
        const higher=gear<up.length&&speed>up[gear]&&throttle>.04
        const lower=gear>0&&speed<down[gear-1]
        const direction=higher?1:lower?-1:0
        pending=direction?direction*(Math.max(0,direction*pending)+dt):0
        // A brief crest, throttle blip or brake correction cannot trigger a shift.
        if(held>=2.1&&Math.abs(pending)>=(higher ? .36 : .52)){
          gear+=direction
          pending=held=0
        }
      }
    }
    if((s.manual||s.lowRange)&&Number.isFinite(s.engineRPM)){
      return {gear:s.gear>0?s.gear-1:0,rpm:Math.max(780,s.engineRPM)}
    }
    const ratio=s.speed<0?162:ratios[gear]
    const clutch=throttle*(s.airborne?430:135)
    // Only the shaft races when the tyres lose traction. Shift decisions
    // above continue to follow road speed, so a climb cannot trigger a shift.
    const shaft=s.slip?Math.max(speed,Math.abs(s.wheelSpeed)):speed
    const raw=780+shaft*ratio+clutch
    // Roll off the top of the rev range smoothly. Keep the highest sample
    // near its recorded pitch even at full throttle and on downhill runs.
    const rpm=raw<2460?raw:2460+275*(1-Math.exp((2460-raw)/275))
    return {gear,rpm}
  }
}

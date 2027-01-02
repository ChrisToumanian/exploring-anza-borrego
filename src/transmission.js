import {idleRPM} from './powertrain.js'

// The drive solver already selects all five ratios and models clutch slip.
// Use its crank speed in both modes so a change in the dial, engine pitch
// and wheel torque all come from the same shift. Audio uses zero-based slots.
export function dieselDrive(){
  return (_time,s)=>({
    gear:Math.max(0,(s.gear??1)-1),
    rpm:s.engineRPM??idleRPM
  })
}

# Driving and suspension

The vehicle runs at a fixed 120 Hz. Position and length use metres, speed uses metres per second and angles use radians. The [Defender](defender-design.md) uses a 2.378 m wheelbase and a 1.482 m track measured from the supplied mesh. The suspension follows the Skybox travel limits. Ground contact follows the elevation map at each tyre. The body has separate springs for vertical movement, pitch and roll.

## Steering and braking

Low-speed steering reaches about 32.5° of lock, up from 29.6°. The wheels turn in at 1.78 radians per second. The available lock drops with speed and the yaw rate is limited by surface grip.

The opposite pedal slows the vehicle. A full brake command builds pressure in 160 ms and releases it in 80 ms. A lighter trigger squeeze meters braking force. Releasing the opposite pedal before a stop preserves momentum. Continuing to hold it after a complete stop changes direction after a 160 ms pause. The dedicated brake takes priority over either pedal and holds the vehicle stationary.

## Traction and sight lines

Climbing depends on the weight pressing into the slope. Side slopes consume part of the available traction. In low range the vehicle can crawl, stall with wheelspin, or roll back. The simulation uses one powertrain slip value across the four driven wheels. It does not solve four independent differentials. Reverse uses engine braking on a descent. Use [the climb check](http://127.0.0.1:5178/?check=climb) and hold forward to see the transition.

The camera sweeps outward from above the vehicle and refines the first obstruction. It checks the elevation grid and the altitude-dependent rock face. The camera retracts over the roof and eases back out once clear. The vehicle has its own conservative clearance envelope. Scenery, tire marks and shadows use the unmodified elevation.

## Crests and landings

The heave spring responds to the vertical speed of the ground under the four wheels. The downward acceleration of the body is limited by gravity. If the ground drops away faster at a crest, the body continues upward with the velocity acquired on the climb. Once every suspension corner has extended the full 165 mm and the nearest tyre clears the surface by 30 mm, the vehicle can leave the ground. An 8 m/s minimum suppresses low-speed hops on coarse terrain. The vehicle checks the four wheel paths and the footprint of its body, tire shoulders, sills, bumpers and spare before accepting a new position. A sudden wall contact can stop forward or reverse movement while the wheels continue to spin. A 2.75 m rise over 1.8 m of travel is also treated as a ledge.

During a jump, the launch heading and horizontal speed are fixed. Gravity acts at 9.81 m/s². Pitch and roll retain a damped portion of their launch rates. Steering and pedal inputs cannot redirect or stop the vehicle while it is in the air. The geographic boundary still applies.

The first tyre to touch the ground starts a damped landing. The springs compress, rebound and settle. This is a driving model with four ground probes. It does not simulate full-body collisions, wheel separation or rollovers.

| State | Meaning |
| --- | --- |
| `airborne` | All four tyres have left the ground. |
| `airTime` | Seconds since launch, reset on landing. |
| `verticalSpeed` | Vertical chassis velocity in m/s, positive upward. |
| `clearance` | Gap under the nearest tyre in metres, measured at full droop. |
| `landing` | Impact strength between 0 and 1, fading in up to 0.3 seconds. |
| `offsets` | Wheel travel in metres, front left, front right, rear left, rear right. |

## Verification

`node --test tests/chase.test.js tests/climb.test.js tests/braking.test.js tests/drive.test.js tests/suspension.test.js tests/terrain.test.js` exercises the pedals, steering, controller mappings, a synthetic rounded crest, rough ground, ballistic height, suspension travel and the mapped boundary during flight. It also drives the Fish Creek Wash route over the local elevation data. The synthetic hill rises 2.7 m over a 28 m round trip from base to crest to base. A slow crossing stays planted and a faster crossing produces a longer jump.

# Loose sand in washes and dunes

The Defender settles by a few centimetres on ordinary loose deposits. In occasional [deeper pockets on the dunes](dunes.md#occasional-deeper-pockets), the sand can come close to the wheel rims. A wheel crossing onto firm ground rises back out as the suspension follows. The surface under the left and right wheels can differ, so one side of the vehicle can settle while the other stays on compacted ground. Where deeper loose deposits slow the vehicle, select [low range](powertrain.md) at 5 mph or less for a controlled pull away.

## Surface and suspension

`driver(start, heightAt, surfaceAt, soilAt)` accepts a fourth, optional function. Each grounded step samples `soilAt(x, z)` at the four accepted tyre positions. The caller accounts for local slope, road surfaces and track compaction. A missing callback or constant zero retains the original handling.

| State | Meaning |
| --- | --- |
| `softness` | Arithmetic mean of the four samples, each clamped to 0–1. Zero in flight. |
| `sink` | Four downward distances in metres, in front left, front right, rear left and rear right order. |
| `y`, `pitch`, `roll`, `offsets` | Already include the effect of sinkage. Subtracting it again in the renderer would bury the wheels. |

The survey remains the reference for slope forces, roughness, ledge and wall tests, takeoff and landing. Only the suspension support heights are reduced. The driver clears sinkage at launch and resumes settling after touchdown. These transient wheel depths leave the elevation grid intact.

## Ordinary sand

Pressure-dependent settling and surface shear are separate effects in [Project Chrono’s deformable soil model](https://www.projectchrono.org/assets/slides_3_0_0/5_Vehicle/1_ChronoVehicle.pdf#page=46). A [Virginia Tech single-wheel study](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/4f386c5e-9a41-4001-a256-c95861f2c9c1/content#page=2) measured greater sinkage under heavy slip. The game borrows those qualitative relationships. Its constants are handling choices for shallow deposits. They have no site-specific soil or tyre-pressure calibration.

- At rest and equal load, depth in millimetres is 36 times local softness plus 7 times softness cubed. The total is 21 mm at 0.55 and 43 mm at 1. Shorter contact at speed reduces the nominal depth by up to 12 mm before weighting.
- Acceleration, braking, cornering and slope redistribute the assumed load. A fixed contact area and a load exponent of 0.8 approximate the pressure response. Fully extended suspension removes the load. Powered slip and landing can add up to 11 mm and 8 mm respectively before scaling. Ordinary sand depth is capped at 55 mm per tyre.
- The settling time constant at rest is 0.2 seconds. Returning to firm ground takes less time. The same equations use absolute travel speed in both directions, with the sign of acceleration determining axle load.
- Compression resistance scales with mean softness squared. An additional term representing the sand pushed ahead of the tyre scales with its fourth power, speed and slip. Both rise smoothly from zero at rest up to 3 m/s. With no slip, a 3 m/s crawl costs about 0.19 m/s² extra at softness 0.55 and 1.39 m/s² at softness 1. The estimated usable drive force falls by up to 16% and steering grip by up to 8%. The climbing friction coefficient decreases by at most 0.035.
- Sand alone can request up to 0.185 on the slip scale, or about 1.36 m/s additional tread speed. Low-range clutch control reduces that request by 30%. The stronger of slope slip and sand slip wins. Powered slip follows the direction of drive, including reverse.
- On level, uniformly loose ground the 180-second full-pedal run reaches 27.27 m/s with no deposit and 14.23 m/s with softness 1. On a synthetic 52% grade with softness 0.95, manual first in high labours below 1.1 m/s. In low it clears 2.7 m/s within four seconds and produces less slip, in either direction. These are comparisons from the game model. It does not excavate a permanent rut or simulate the soil grain by grain.

## Deep sand

The supplied Defender model has a maximum tread radius of 392.5 mm and an outer alloy lip at 223.5 mm. The physics radius is 392 mm. A 161 mm total sink limit leaves about 8 mm to the rim on a level surface. This is a visual and handling limit for the game.

At each wheel, the optional `soilAt.pocket` factor scales up to 129 mm of additional settling at equal load. This extra depth varies with the square root of wheel load and decreases by up to 53% between 2 and 14 m/s. The same suspension contact and settling times apply. A single deeply buried wheel can therefore tilt the vehicle while the other three remain on firm ground.

The extra drag depends on how far each wheel has already settled beyond 55 mm. The four contributions are averaged. Pushing the wedge of sand ahead of the tyre costs more at speed, with a smooth reduction to zero drag at rest. The extra slip request reaches 0.4 in high and 0.28 in low. The extra drive force penalty reaches 16 percentage points in high and 7 in low. Torque multiplication and lower wheelspin make low range useful when starting from rest in a deep patch. Ground slope, collision height, droop, compression and flight remain tied to the original survey and wheel rig.

## Reproduction

Open [Blowsand Hill locally](http://127.0.0.1:5178/?start=blowsand) or append `?start=blowsand` to the game address. With automatic shifting and high range, hold forward from rest without steering. To repeat in low first, return to the same destination, choose Manual in the pause menu and select low at rest. The [regional driving regression](../tests/paved-drive.test.js) uses this line from X 28684, Z −19255 and heading 0.009 radians. It measures the first 128 horizontal metres, a height gain of roughly 26.3 m.

| Run | Time | Peak sink | Mean softness |
| --- | ---: | ---: | ---: |
| Automatic high, sand disabled in the test | 12.43 s | 0 mm | 0 |
| Automatic high, ordinary sand only | 15.37 s | 42.0 mm | 0.751 |
| Manual first, low range, ordinary sand only | 32.38 s | 39.6 mm | 0.746 |
| Automatic high, including deep pockets | 16.49 s | 147.6 mm | 0.754 |
| Manual first, low range, including deep pockets | 34.02 s | 161.0 mm | 0.749 |

Over the deep section, automatic high slows from 10.20 to 4.42 m/s and low first slows from 4.09 to 1.83 m/s. Both recover and complete the climb. The tests use the terrain tiles, road mask and mapped dunes, with decorative scatter excluded.

For a standing start, place the Defender 69 m up the same line. After three seconds at rest, the front wheels settle 146 and 161 mm and the rears 144 and 161 mm. From there, automatic high covers the next 16 m in 8.71 s with peak slip 0.498. Low first takes 6.13 s and peaks at 0.349. Both return to ordinary sink depths before the next patch.

Run `node --test tests/soil-drive.test.js tests/paved-drive.test.js` for the climb, hard-ground equivalence, settling and recovery, a split surface under one tyre, both driving directions, airborne transitions and an abrupt ledge. Run `npm test` to include the Fish Creek climb, jump and outcrop.

## Climbing in low first

![Rear tyre near rim depth on Blowsand with M1 and LO selected](screenshots/blowsand-low-first.png)

In this Chrome software capture, the Defender started at X 28684.65, Z −19327 on the uphill line, in manual first and low range. After 122 full-throttle simulation steps at 120 Hz it was moving at 2.00 m/s (4.48 mph) with 2.62 m/s tread speed. The left and right rear tyres had settled 151 and 161 mm respectively. The close camera is for inspection. This is the same simulation used by the chase camera.

Look for slightly lighter sand where wind drifts cover older tracks. The wheel marks widen as sand builds up on each side. Their edges rise up to about 44 mm while the central tread width stays fixed. Prints are visual and the next wheel still samples the underlying deposit. The locations of the deepest pockets within each mapped dune are procedural estimates.

## Blowsand wheel close-up before the deep sand update

The [wheel screenshot](screenshots/slip-tread-side.jpg) records the earlier ordinary sand response in an uphill start about 72 m beyond the standard arrival. The local capture placed the vehicle at X 28684.65, Z −19327 with the same heading, automatic transmission and high range. It advanced the game's driver under full throttle with zero steering for 122 steps at 120 Hz. Wheel travel accumulated from the simulated wheel speed and the dust and track system ran at 60 Hz. The lens was placed 2.15 m west and 1.76 m south of the vehicle center, 47 cm above the local surface, for a clear view of the tread.

The recorded vehicle speed was 2.89 m/s (6.47 mph). The simulated tread speed was 3.72 m/s (8.33 mph), so the tires were spinning faster than the vehicle was advancing. The dial rounds vehicle speed to 6 mph. Front left and right sink measured 33 and 35 mm. Rear left and right measured 40 and 42 mm. These are simulation values. The wheel position and track shading represent compaction without permanently excavating the elevation data.

For comparison, replaying the same 122 steps with the deep pocket active gives 1.11 m/s vehicle speed, 4.39 m/s tread speed and 109, 147, 156 and 161 mm of sink at the four wheels.

# Shallow sand in the washes

The Defender settles by a few centimetres on loose deposits. A wheel crossing onto firm ground rises back out as the suspension follows. The surface under the left and right wheels can differ, so one side of the vehicle can settle while the other stays on compacted ground.

## Surface and suspension

`driver(start, heightAt, surfaceAt, soilAt)` accepts a fourth, optional function. Each grounded step samples `soilAt(x, z)` at the four accepted tyre positions. The caller accounts for local slope, road surfaces and track compaction. A missing callback or constant zero retains the original handling.

| State | Meaning |
| --- | --- |
| `softness` | Arithmetic mean of the four samples, each clamped to 0–1. Zero in flight. |
| `sink` | Four downward distances in metres, in front left, front right, rear left and rear right order. |
| `y`, `pitch`, `roll`, `offsets` | Already include the effect of sinkage. Subtracting it again in the renderer would bury the wheels. |

The survey remains the reference for slope forces, roughness, ledge and wall tests, takeoff and landing. Only the suspension support heights are reduced. The driver clears sinkage at launch and resumes settling after touchdown. These transient wheel depths leave the elevation grid intact.

## Model and tuning

Pressure-dependent settling and surface shear are separate effects in [Project Chrono’s deformable soil model](https://www.projectchrono.org/assets/slides_3_0_0/5_Vehicle/1_ChronoVehicle.pdf#page=46). A [Virginia Tech single-wheel study](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/4f386c5e-9a41-4001-a256-c95861f2c9c1/content#page=2) measured greater sinkage under heavy slip. The game borrows those qualitative relationships. Its constants are handling choices for shallow deposits. They have no site-specific soil or tyre-pressure calibration.

- A stationary tyre at equal load settles toward 36 mm times local softness. At a typical test value of 0.55, this gives 19.8 mm. Shorter contact time at speed reduces the nominal depth to 26 mm above 14 m/s.
- Acceleration, braking, cornering and slope redistribute the assumed load. A fixed contact area and a load exponent of 0.75 approximate the pressure response. Fully extended suspension removes the load. Powered slip and landing can add up to 15 mm and 8 mm respectively before scaling. Final depth is capped at 55 mm per tyre.
- The settling time constant at rest is 0.2 seconds. Returning to firm ground takes less time. The same equations use absolute travel speed in both directions, with the sign of acceleration determining axle load.
- The square of average softness scales the handling changes. At maximum softness, extra rolling resistance reaches 0.28 m/s² at 3 m/s. It falls to zero at rest. The ordinary drive force is reduced by up to 6.5%, and the steering grip limit by up to 8%. The low-range friction coefficient decreases by at most 0.035.
- Sand alone can request up to 0.15 on the existing slip scale, or about 1.1 m/s of additional tread speed. The stronger of slope slip and sand slip wins. Powered slip follows the direction of drive, including reverse.

## Reproduction

Run `node --test tests/soil-drive.test.js` for hard-ground equivalence, settling and recovery, a split surface under one tyre, both driving directions, airborne transitions and an abrupt ledge. Run `npm test` to include the real Fish Creek climb, jump and outcrop.

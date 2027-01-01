# Defender 90 300Tdi speed calibration

The [driving model](../src/drive.js) uses the European manual diesel configuration. The [engine and gearbox](../src/powertrain.js) automatically operate a five-speed manual for the existing pedals. The user does not have to select a gear.

## Period evidence

- Land Rover’s [300 Turbo Diesel engine sheet, p. 3](https://www.landy.ee/manuals/engine/300tdi.pdf#page=3) supplies the full-load curve and the two rated points, 265 Nm at 1,800 rpm and 83 kW at 4,000 rpm. The in-game torque table interpolates approximate readings from the graph. The final falloff to zero at 4,500 rpm is an estimate.
- The [Defender 300Tdi workshop manual, kerb weights](https://workshop-manuals.com/landrover/defender300tdi/general_specification_data/eec_vehicle_kerb_weights/) gives 1,746 kg for a standard 90 hard top, including fuel and a 75 kg occupant. Its [transmission specification](https://workshop-manuals.com/landrover/defender300tdi/general_specification_data/transmission/) identifies the R380 gearbox, LT230 transfer case and 3.54 axle ratio. The [Land Rover transfer-box bulletin](https://workshop-manuals.com/landrover/discovery-technical-bulletins/transmission_and_axles/transfer_box_input_gear_new_part_introduction/transfer_box_input_gear_new_part_introduction/) lists the 1.410 gear set used here.
- The five forward ratios are 3.692, 2.132, 1.397, 1.000 and 0.770. Reverse uses 3.429. These are a model assumption based on the diesel R380 family. Land Rover lists the forward set in the [Discovery II manual, p. 84](https://documents.cdn.ifixit.com/DlTkIxQxHMVVBmRi.pdf#page=84) and the reverse and low diesel first gear in the [Range Rover R380 data](https://workshop-manuals.com/landrover/p38/04_general_specification_data/information/manual_transmission/). Those models have other ratio variants. The specific Defender gearbox serial number is unknown.
- Iñigo Osset’s [1995 Vida Rural Defender 90 300Tdi test, pp. 52–54](https://www.mapa.gob.es/ministerio/pags/biblioteca/revistas/pdf_vrural%2FVrural_1995_19_completa.pdf#page=54) reports 141 km/h and a 0–100 km/h time interpreted as about 15.3 seconds from the print notation. The [1995 Mundo Ganadero report, p. 70](https://www.mapa.gob.es/ministerio/pags/biblioteca/revistas/pdf_MG/MG_1995_10_completa_BIS.pdf#page=70) reproduces the same test. This gives a period comparison for a 1,795 kg Spanish vehicle with 205 R16 tyres. The game represents a 1997 hard top and uses its supplied model’s 0.392 m tyre radius. No exact 1997 UK hard-top instrumented road test was available for this calibration.

## Measurements

Hold full throttle from rest on a synthetic, level, firm surface with the real driver at 120 Hz. The 0–100 km/h and top speed figures were used for calibration. All intermediate times are simulation results. There is no distance scaling or artificial top-speed target in the engine calculation.

| Measurement | Simulated result |
|---|---:|
| 0–20 mph | 1.63 s |
| 0–30 mph | 3.42 s |
| 0–50 mph | 9.07 s |
| 0–60 mph | 14.18 s |
| 0–100 km/h | 15.35 s |
| 0–70 mph | 20.54 s |
| Stable level speed after 180 s | 39.07 m/s, 140.7 km/h, 87.4 mph |
| Full-throttle shifts to 2nd, 3rd, 4th, 5th | 20.6, 34.3, 52.3, 73.0 mph |

Estimated drivetrain efficiency is 85.5%. The rolling coefficient is 0.019, air density 1.2 kg/m³ and effective drag area 1.60 m². Gross acceleration is crank torque times overall gearing and efficiency divided by tyre radius and mass. Rolling drag, quadratic air drag, gravity and terrain losses oppose motion. Downhill and reverse have separate safety bounds of 46.5 and 10 m/s. At top speed the engine and road load balance below the downhill bound.

Full pedal starts use clutch slip toward peak torque. The initial pedal curve gives controllable low-speed response. Shift points depend on load. An upshift takes 0.31 s into second and 0.47 s into the higher gears, including 0.10 s to reapply torque. A downshift takes 0.18 s. Hysteresis and a 1.25 s minimum hold prevent hunting, with overrides for a hard stop or excessive revs. Spinning tyres can raise indicated rpm but cannot command an upshift. The existing automatic low-range crawl and traction limit still handle steep banks. This is a blended off-road approximation. A fast approach stays in high range on a launch ramp.

The [instruments](../src/instruments.js) read the physical gear and estimated crank rpm. The needle stops at the existing 4,000 rpm dial limit. The [audio](sound.md) retains its three independent pitch bands to preserve the recorded diesel sound. Audible changes can occur at different times from a physical shift. The speedometer uses absolute ground speed in metres per second times 3,600 / 1,609.344, rounded to the nearest mph. Wheelspin does not add to the displayed speed.

## World scale and field checks

The [terrain packer](../scripts/terrain.py) maps X to easting minus 550,000 and Z to 3,650,000 minus northing in WGS 84 / UTM zone 11N. One scene unit is one projected metre. At the fold start, X 32573.32 and Z −1431.27 correspond to approximately 32.998173° N, 116.116100° W. A pyproj WGS84 inverse-geodesic check 1,000 projected metres south measures 1,000.316 m. The game retains the survey grid. On a constant grade, planar travel is speed times elapsed time divided by the hypotenuse of one and the grade. The three-dimensional distance matches integrated speed in both directions. The frame loop caps a frame at 90 ms, so severe stalls slow simulated time.

- All four tyre footprints sample the pavement blend. Fully compacted dirt adds an estimated 0.016 × gravity plus 0.005 × speed in m/s² of rolling resistance, eased in between 2.5 and 9 m/s. The asphalt calculation discounts 1/64 m of cross-axle noise from the 1/16 m elevation grid for resistance alone. The tyres still follow the actual surface. The synthetic, level asphalt, packed path, loose and soft-sand runs reach 87.4, 74.5, 61.0 and 50.5 mph respectively after 180 s. Real wash terrain and turning add further losses.
- The [surveyed lower Fish Creek runs](../tests/lower-drive.test.js) cover the approximately 873 m line and two shoulder variations toward Wind Caves. With the 9 m/s pursuit controller, all three made one upshift and stayed in second. Speed after the launch phase ranged from 8.35 to 9.19 m/s. The largest sampled tread error was 10.23 mm.
- The Fish Creek bank test reaches about 1.47 m peak clearance and 1.15 s in flight. The existing steep climb, braking, reverse and full-canyon route tests also pass. The fold and inspection tests retain their original distance and clearance requirements and now allow 2.10 s and 4.25 s of acceleration respectively.
- A full-lock turn starting at 39 m/s reaches about 9.65 m/s² sideways on firm ground. The previous minimum yaw rate would have produced 15.2 m/s² at this speed.

## Driving on the map

The local [Split Mountain Road check](http://127.0.0.1:5178/?check=pavement) points north along a mostly straight, gently descending section inside the boundary. The start sits on the centreline for measurement. The packaged game always starts by the anticline. Keep the highway and S2 limits in place.

The [1.4 km test](../tests/paved-drive.test.js) advances the actual solver on the regional elevation tiles with the trail masks and soil model. It reaches 60 mph in 13.50 seconds, crosses 276.8 m at 14.8 seconds and peaks at 85.71 mph by the test endpoint. Integrated speed gives 1,400.18 m over 1,400.06 m of map travel. These figures describe the grade at the test site.

Chrome sometimes stopped delivering animation frames for about one second while the page remained visible. Timers still ran. One 14.81 s press of W advanced the old clock by only 11.07 s. The [driving clock](../src/drive-loop.js) uses a single monotonic time source, with a fallback timer after 58 ms without a draw. A gap after a terrain upload can be recovered at up to 20% extra per frame, with a 180 ms backlog limit. Interruptions over 400 ms discard the backlog. Hiding the tab cancels the timer and returning resets the clock. True suspension of the browser can still slow the simulation.

Run `node --test tests/powertrain.test.js tests/paved-drive.test.js tests/drive-loop.test.js` for the timing, speed, gear, slip, steering and terrain checks. Run `npm test` for the surveyed routes, vehicle and other project tests.

# Defender 90 gear speeds

The five forward gears and reverse have the same ratios in Automatic and Manual. **Automatic** shifts the R380 for you. **Manual** holds the selected forward gear. Choose the mode while paused. Use Q / E or controller X / B to shift in Manual. Press L, click HI / LO or use controller Y at 5 mph or less to change range. Either mode brakes through a stop before reversing.

## What you can reach

These are simulation results for the modeled 300Tdi with a 0.392 m tire radius. Speeds are mph. The first three speed columns are calculated for a coupled clutch with no wheelspin. **Level maximum** is what the actual driving code reached after 180 seconds at full throttle on flat, firm ground in each held gear. The last column is crank speed there. A slipping clutch lets the truck move more slowly than the speed shown for idle.

| Range / gear | Gear ratio | At 720 rpm | At 1,800 rpm | At 4,500 rpm | Level maximum | RPM at maximum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| HI 1 | 3.692 | 3.59 | 8.97 | 22.42 | **22.34** | 4,483 |
| HI 2 | 2.132 | 6.21 | 15.53 | 38.83 | **38.47** | 4,458 |
| HI 3 | 1.397 | 9.48 | 23.70 | 59.26 | **57.92** | 4,398 |
| HI 4 | 1.000 | 13.25 | 33.11 | 82.79 | **78.71** | 4,278 |
| HI 5 | 0.770 | 17.20 | 43.01 | 107.51 | **87.40** | 3,658 |
| HI R | 3.429 | 3.86 | 9.66 | 24.14 | **24.04** | 4,481 |
| LO 1 | 3.692 | 1.52 | 3.81 | 9.52 | **9.38** | 4,434 |
| LO 2 | 2.132 | 2.64 | 6.60 | 16.49 | **16.19** | 4,418 |
| LO 3 | 1.397 | 4.03 | 10.07 | 25.17 | **24.60** | 4,399 |
| LO 4 | 1.000 | 5.63 | 14.06 | 35.16 | **34.19** | 4,376 |
| LO 5 | 0.770 | 7.31 | 18.26 | 45.66 | **44.14** | 4,350 |
| LO R | 3.429 | 1.64 | 4.10 | 10.25 | **10.10** | 4,432 |

Fifth in HI runs out of available wheel force at **87.4 mph (140.7 km/h)**. Gearing alone would allow about 107.5 mph at 4,500 rpm. Aerodynamic drag and rolling resistance limit the level speed much earlier. Hills, sand, wheelspin, air time and gear changes can all move the reading away from the calculated value. The simulation also has a downhill guard at 46.5 m/s.

## Automatic shift points

Full-pedal runs from rest reached the following upshifts on the same surface. RPM pairs show the measured shaft speed immediately before each shift and the RPM implied by the new ratio at that road speed. The clutch interruption reduces speed slightly before torque returns.

| Change | HI mph | HI RPM before → after | LO mph | LO RPM before → after |
| --- | ---: | ---: | ---: | ---: |
| 1 → 2 | 20.56 | 4,127 → 2,383 | 8.74 | 4,131 → 2,386 |
| 2 → 3 | 34.27 | 3,972 → 2,603 | 15.95 | 4,352 → 2,851 |
| 3 → 4 | 52.30 | 3,971 → 2,843 | 23.59 | 4,218 → 3,019 |
| 4 → 5 | 73.04 | 3,970 → 3,057 | 31.07 | 3,976 → 3,062 |

Partial throttle changes those shift points. In low range, the first half of the pedal gives fine control for climbing. Beyond that the automatic can advance through the higher ratios as more pedal is applied. On a climb or soft patch it estimates the momentum lost while the clutch is open. If the taller gear cannot sustain the load or would immediately require a downshift, it holds the current gear. These are game driving aids. Manual downshifts have a 4,400 rpm safety threshold.

The tachometer spans 0–5,000 rpm. Its dotted arc begins at the modeled 4,500 rpm governor. The [audio](sound.md) and needle now share physical engine speed across both modes, including the drop in revs after each upshift.

## Calibration and checks

- [Land Rover’s 1997 Defender 300Tdi workshop manual](https://www.fuddymuckers.co.uk/rtfm/Defender/DEF_LRL-0097-ENG-3-1997_300_tdi_Workshop_Manual.pdf#page=29) gives a warm idle of 720 ±20 rpm and the no-load full-throttle setting of 4,600 rpm with a +40/−120 tolerance. The model uses 720 and 4,500 rpm respectively. The manual also identifies the R380, LT230 and 3.54 axles.
- The [September 1998 Land Rover Defence and Government Sales specifications](https://www.remlr.com/documents/LGV%200998.pdf#page=9) list all six R380 ratios used here for a related diesel. That vehicle has a longer wheelbase and different low-range gearing. The game keeps the LT230 high set of 1.410 from the [Land Rover parts bulletin](https://workshop-manuals.com/landrover/discovery-technical-bulletins/transmission_and_axles/transfer_box_input_gear_new_part_introduction/transfer_box_input_gear_new_part_introduction/) and the 3.32 Defender 90 low ratio in the [North American transfer-box training guide](https://discoii.wordpress.com/wp-content/uploads/2012/02/lt230-transfer-box.pdf#page=6). The exact serial numbers are unknown. This combination is an assumption for this game.
- Compute speed in m/s as `rpm × 2π × tire radius / (60 × gear ratio × transfer ratio × axle ratio)`. See [powertrain calibration](powertrain.md) for the engine curve, road test comparison and losses.

Run `node --test tests/gear-speeds.test.js tests/powertrain.test.js tests/manual.test.js tests/instruments.test.js tests/sound.test.js`. The fixed-step tests check both ranges at 120 Hz, the full gear sequence during acceleration and braking, reverse, downshift limits and sustained climbs. A separate sweep held 12 pedal positions over eight constant grades from level to 45% in each range for 24 seconds. None of those 192 simulated starts shifted back down during the pull.

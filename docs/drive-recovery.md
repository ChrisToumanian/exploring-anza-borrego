# Defender on banks and ledges

The off-road solver runs at 120 Hz. At very low speed, all four tyres, the two bumpers, the spare and the sides of the body matter. On a sharp breakover the four hubs can sit at very different heights.

## Driving out

In automatic high, light pedal movement meters a steep descent. With both pedals released on a steep enough incline the truck can creep downhill under gravity. Use the dedicated brake to hold it. To back out, hold the reverse pedal through braking and the brief stop. On a loose cross-slope, steering while the tyres spin can also let the truck slide a little downhill. Select low range near a stop for more control over the climb out. See the [gearbox notes](powertrain.md).

The automatic crawl can anticipate a bank, but grade forces come from the contact patches. The bumper test compares clearance as the suspension moves. On steep slopes it checks the tilted body before rejecting a move on the basis of a horizontal footprint. A diagonal bump can lift the chassis onto its bump stops. At crawling speeds a crest between the axles can also support the centre crossmember, up to the 165 mm suspension extension limit. This extra support tapers away between 4 and 8 m/s.

Lateral movement at a blocked tyre requires steering, a substantial cross-grade and powered wheelspin. Braking, asphalt, flight, rising ground or a new obstruction rule it out. Travel is limited to 0.48 m/s, or 4 mm per step, and a turn requires a corresponding displacement. Additional rotating bumper, sill and spare probes reject a slide into the bank. A real pocket between obstacles or an unsupported cliff remains capable of stopping the vehicle.

## Tipping and landing

The rigid-body phase uses the mass centre, a quaternion and a set of contact points on the tyres, doors, roof, bumpers and spare. A sustained lateral unload, hard off-axis landing or sufficiently steep end-over-end pitch can start a roll. For longitudinal tipping the body must pass about 58° and the wheel plane must also remain steep for roughly 0.11–0.22 seconds. These thresholds are simulation choices.

A settled vehicle on a bank can be upright relative to the ground even when it leans a long way from horizontal. The driver checks the fitted wheel plane and requires agreement within 0.15 radians in pitch and roll, plus one suspension extension in height. Side and roof landings remain disabled. If tiny impulses alternate across several body contacts, the solver can sleep once the mass centre stays within 1 cm and orientation within approximately 0.63° for 1.4 seconds. A genuinely moving roll continues.

## Survey regressions

Run `node --test tests/bank-drive.test.js tests/ledge-descent.test.js tests/rollover.test.js tests/squeeze.test.js tests/climb.test.js`.

- A deliberate off-route placement at Fonts Point (21412.835, −30021.256, heading −1.332) starts nose-down 31.4° and banked 25.5°. Before this pass the truck stayed at its starting point under full reverse. The revised automatic driver backs 2.70 m straight or 3.46 m with right steering in 4.5 seconds. The test projects bumper and sill samples into the DEM throughout the motion. Other fixtures cover Heart Attack Hill, Diablo Drop-Off and a tilted landing at Fonts.
- A development sweep sampled 135 downhill starts around each of Fonts, Diablo, Heart Attack Hill and The Squeeze. It drove with quarter throttle and small steering offsets and tried forward and reverse with three steering inputs at stalled poses. Of 540 starts on the same survey, 21 previously stayed within 34 cm for every four-second attempt. The revised driver left 7 in that condition, all at Fonts. Rolls are counted separately. This is a synthetic stress sample, not a guarantee that every placement has a driveable exit.
- The Squeeze test uses the actual destination heading of 1.746 radians, the survey, road masks and both mirror tips measured from the GLB. The truck spans 1.917 m across the mirrors. The test checks a second, 2.20 m wide envelope at the axle lines, sills and lower bumper lips. Eastbound, westbound and backing west across the slot, each at 42% and full pedal, pass with zero steering on the centre line and 15 cm either side. Minimum sampled vertical clearance at the wider envelope was 72 mm. A different wheelbase, ground clearance or steering line can change that margin.

These fixtures use a heightfield and discrete body samples. They do not prove full triangle-level clearance, identify a particular screenshot location, or establish a real-world vehicle safety limit.

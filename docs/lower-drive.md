# Driving from the fold to Wind Caves

The [lower wash test](../tests/lower-drive.test.js) starts at the normal game spawn beside the photographed fold. It drives the Defender to the Wind Caves trailhead at scene coordinates (32349.15, −893.52). All three runs cover about 870 m. The test controller follows the bends at a target speed of 9 m/s, about 20 mph. It runs only in Node.

## Where the wash and the mapped track diverge

The OpenStreetMap track provides a distance reference along the route. The half-metre elevation survey determines the slope under each wheel.

* About 60 m from the start, the ground rises 1.04 m within 2 m to the right of the mapped line. At 2.5 m right it has risen 3.37 m. A fixed 1.5 m offset puts the outer tyres into the bank. The right-hand run moves 0.5 m left of the mapped line through this pinch, then widens to 2.6 m right. It comes closer to the centre again at the southern ledges.
* At 208 m the mapped line crosses a side slope. The surface 12 m to the driver's left is 0.84 m lower. The stationary vehicle leans about 17° on the track and less than 1° at that lower spot. This tilt follows the terrain. The left-hand regression stays within 2.6 m of the track, with the low spot checked separately.

## Tyre contact

The front right tyre briefly sank into a ridge approaching Wind Caves when its spring reached full compression. The old suspension clamped the hub and left the body at the height predicted by the springs. The top of the ridge could then reach the leading outer shoulder of the tread before the ground under the hub rose.

[The driver](../src/drive.js) now starts loading the bump stop in the last 15 mm of spring travel. On uneven ground it checks one additional point near the outer shoulder of a loaded tyre. The leading edge follows the direction of travel, including reverse. The check accounts for the tyre's curved profile, body inclination and sand settlement. The loaded corner transfers some vertical motion to the body and can rotate it around the other diagonal. Opposite corners reaching their stops together also lift the body. The correction is rate limited, fades on steep slopes and between 11 and 16 m/s, and stays off during flight and landing. Suspension travel remains 130 mm in compression and 165 mm in droop.

## Measured results

Run `node --test tests/lower-drive.test.js`. The test uses the original vehicle mesh, the southern survey, loaded shelf floor, fold collision envelope, slab, road masks and sand model. The driver steps at 120 Hz. The chase camera and suspension update at 60 Hz.

| Line | Distance driven | Lowest speed after 3 s | Peak body roll | Largest tread error before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mapped centre | 871.2 m | 8.70 m/s | 17.9° | 23.2 mm | 5.2 mm |
| Left shoulder | 873.1 m | 8.69 m/s | 16.0° | 72.7 mm | 4.6 mm |
| Right shoulder | 869.6 m | 8.54 m/s | 14.9° | 128.7 mm | 10.1 mm |

All three runs reached the trailhead without stopping or taking off. Route lengths and minimum speeds matched the previous driver. The camera stayed at least 1.43 m above the ground. Tests check the lens against the three-dimensional rock faces as well.

The tread measurement covers 803 frames within 7.5 m of three ridges at (32600, −1138), (32490, −1111) and (32334, −985). Each frame checks the lowest signed gap between each rotating tyre's vertices and the ground after local sand settlement. The table gives the largest absolute gap. These measurements describe the simulated contact at those crossings. They exclude loose stones and visual shader displacement. A [separate cobble test](../tests/tyre-contact.test.js) covers the motion from an individual rock.

## Local camera checks

For development previews, these positions use the standard chase camera and the coordinate conventions in [inspection.js](../src/inspection.js). The first leaves about 7 m of run-up to the ridge. Hold forward to check the right front wheel crossing it. The second frames the same wheel while parked.

| View | X | Z | Heading | Look | Pitch | Distance |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Approach | 32335.24 | −992.25 | 3.32 | −1.31 | 0.025 | 7.1 m |
| Ridge | 32334.02 | −985.39 | 3.32 | −1.87 | 0.17 | 6.6 m |
| Side slope | 32734.98 | −1311.83 | 2.71 | 1.18 | −0.035 | 7.9 m |
| Lower wash | 32746.10 | −1316.70 | 2.91 | 1.10 | −0.085 | 8.9 m |

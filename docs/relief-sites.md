# Where rock relief should fade

[Open the Sandstone Canyon shoulder](http://127.0.0.1:5178/?check=shoulder) in the local build. Look at the smooth incline in the centre and the broken bank above it on the left. The bank should show stronger ledges and fissures while the lower incline keeps its broad contour.

At the first trial position (23071.60, 635.55), the Chrome chase camera pulled unexpectedly close to the vehicle. The terrain check confirmed just 3.28 m of horizontal reach. The [revised stop](../src/inspection.js) moves west to X 23061.58, Z 631.06 and offsets the view so the boom has space along the wash. Heading is −0.94303 rad, look −0.70 rad, framing 0.49 rad, pitch −0.145 rad and requested distance 12.75 m. The measured horizontal reach is **9.64 m**.

The [verification script](../scripts/relief-sites.mjs) uses the game camera with a 54° vertical field of view and 16∶9 aspect ratio. Screen positions are predictions from the idle camera and packed elevation grid. Actual framing depends on aspect ratio, movement and visible geometry.

| Target on screen | X, Y, Z in metres | Rise above trail | Local grade | Grade at 4 m | Score across 25 rays |
| --- | --- | ---: | ---: | ---: | ---: |
| Centre | 23044.47, 398.58, 647.21 | 5.68 m | 0.61 | 0.58 | 0.012–0.092 |
| 23% from left, 30% down | 23050.75, 406.71, 664.58 | 13.80 m | 2.45 | 1.76 | 0.918–0.994 |

Each patch spans 4% of the image width and height. The driving check uses the trail mask, soil model and suspension. With the [300Tdi drivetrain](powertrain.md), full throttle for 2.5 seconds at 120 physics steps per second covered 15.00 m with zero steering. The vehicle stayed inside the boundary, on the mapped track and grounded. The check excludes individual stones.

## Compare similar grades

Run `node scripts/relief-sites.mjs` from the game directory. Six squares of 49 × 49 samples use the same 4 m spacing and alignment as the regional terrain field. The [regional stops](regional-stops.md) use 1 m grids. The three Fish Creek sites use the 0.5 m corridor. Each sample uses bilinear elevation in metres. The table gives medians for samples with grade from 0.80 to just under 1.15, about 39–49°.

| Stop | Samples | Grade | Break at 4 m | Break at 8 m | Gradient change | Uphill rise | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sandstone Canyon | 203 | 0.94 | 3.13 m | 7.50 m | 0.45 | 12.50 m | 0.52 |
| Canyon Sin Nombre | 142 | 0.95 | 5.06 m | 9.19 m | 0.48 | 11.13 m | 0.61 |
| Pinyon Wash | 312 | 0.92 | 1.31 m | 2.63 m | 0.15 | 13.13 m | 0.07 |
| Wind Caves bend | 48 | 0.99 | 3.56 m | 10.56 m | 0.37 | 10.63 m | 0.56 |
| Elephant Trees north | 261 | 0.95 | 3.06 m | 5.75 m | 0.30 | 14.06 m | 0.45 |
| North narrows | 304 | 0.92 | 2.19 m | 5.00 m | 0.46 | 11.88 m | 0.36 |

Pinyon Wash has more uphill rise than Canyon Sin Nombre in this grade range. Its 4 m breaks are roughly a quarter as large. Nearby height alone would give the smoother slope too much relief.

## Calibration

The score is an offline reference from 0 to 1. It measures how strongly the elevation data support adding relief. It does not measure displacement in metres or classify rock types.

- Compute a centred gradient from four heights at radius 4 m. Its length is grade in metres per metre. Fade in between 0.45 and 1.10. Preserve strong relief on steep planar faces with an independent ramp from 1.18 to 1.90.
- At each radius, measure the break as `abs(E + W − 2h) + abs(N + S − 2h)`. It vanishes on a plane. Use smooth ramps of 0.9–4.0 m for the 4 m samples and 2–9 m for the 8 m samples. Measure gradient change as the length of the difference between gradients at 4 and 16 m, with a ramp from 0.12 to 0.47. Give those three ramps 50%, 24% and 26% weight respectively.
- Take the highest rise at the four 16 m cardinal offsets and four diagonal offsets of 12 m in each axis. From 8 to 22 m of rise, increase the combined break weight from 0.85 to 1. Take the larger of this response and the steep-face ramp, then multiply by the grade fade. Interpolate scores between lattice centres.

Across 1,128 gradual samples with grade 0.42–0.84 and breaks below 1 m and 3 m respectively, the 90th percentile score was 0.031. Of 1,468 samples steeper than 1.15, 1,393 scored above 0.5. These are shape checks on the calibration sites. They give no independent estimate of geological accuracy.

**Keep a local slope check at the toe.** Among 526 samples with local grade below 0.15 and uphill rise above 15 m, 50 scored above 0.5 because a 4 m offset reached the wall. Use the near-surface normal and route clearance to protect the wash. A height grid also cannot distinguish a hidden undercut from a solid face.

## Chrome views

- [East bank before](screenshots/east-before.jpg) and [after](screenshots/east-shelves.jpg) from [the same stop](http://127.0.0.1:5178/?check=ledges). Look to the right of the measured tower. The bed pattern continues into less certain terrain, although the registered face still has sharper shadows than the shoulder.
- [Sandstone Canyon](screenshots/sandstone-break.jpg) shows the broad, rounded incline below the cut, and [Canyon Sin Nombre](screenshots/sin-shelves.jpg) shows rough material near the trail well away from Split Mountain. The extra detail is generated on the local terrain as the vehicle travels, wherever the grade and changes in slope support it.

The score now drives the renderer and is also calculated separately in the calibration script. The fixed 4 m lattice stays aligned with the terrain as the centre moves. It occupies 128 additional rows of the existing regional texture so the terrain still fits WebGL's 16 fragment samplers. Use the original surface coordinates for both displacement and material sampling. The crossfade towards a registered image changes the material of that opaque surface in place.

A seeded triangular lattice varies four cropped areas from DSC_3918 and three other samples from the shelf atlas. Only the small-scale relief and colour variation travel. The original camera registration, geometry and large folded beds stay at their own locations. Compress very dark photographic shadows and fall back to the local rock colour. Attenuate new displacement at the track, around measured returns and near the edge of the detailed mesh. The additional shelf term is limited to 15 cm inward and 14 cm outward on the higher gorge walls, roughly half that in the regional terrain. These fine forms are visual estimates. They do not alter the suspension's terrain height.

# Lower wall profiles in Split Mountain Gorge

The regularly spaced grooves beside the vehicle in the [older shelf view](screenshots/shelf-drive.jpg) follow the half-metre elevation grid. Beneath the lip, all 789 sharp changes of direction measured on the bilinear profiles coincide with a grid line. Only 11.1% of the tested windows cross one. **The Mitchell–Netravali filter reduces the count to two** while moving the wall sideways by a median of 2.8 cm.

The camera position was estimated from the opposite skyline and the reconstructed shelf. The right wall in this frame corresponds roughly to 4–20 m ahead of [wall5](../src/inspection.js). The grooves under the shelf are concentrated in the farther half of that interval, world X 32682.26–32688.92, Y 136.19–140.39 and Z −1221.10 to −1215.49. The [upper rim](rim-audit.md) has strong survey support. The lower face here has no ground-classified returns within 1.2 m in the sampled height band.

## Filter comparison

Each entry is the 99th percentile change in direction along a horizontal section over a 4 cm window, in degrees. Larger values indicate sharper kinks. The last two rows are subsets of wall5.

| Section | Bilinear | Quadratic | Cubic B-spline, unlimited | Cubic, early limit | Cubic, 20 cm limit | Mitchell, 20 cm limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| wall1 | 17.62 | 2.96 | 2.02 | 11.07 | 2.70 | 4.41 |
| wall2 | 15.42 | 1.92 | 1.57 | 3.45 | 1.75 | 2.65 |
| wall3 | 18.60 | 2.32 | 1.96 | 6.14 | 2.15 | 3.23 |
| wall4 | 9.60 | 1.38 | 1.25 | 1.41 | 1.27 | 1.71 |
| wall5 | 24.46 | 1.95 | 1.40 | 17.86 | 2.24 | 2.72 |
| wall5, 4–12 m | 23.08 | 1.52 | 0.87 | 10.73 | 2.21 | 2.33 |
| wall5, 12–20 m | 29.47 | 2.02 | 0.87 | 24.07 | 4.45 | 3.10 |

The [render filter](../src/relief.glsl) limits the estimated displacement perpendicular to the rock. The default uses a **0.20 m limit** and [blends in](../src/clipmap.js) as the wall rises 0.10–0.40 m above terrain sampled 3.5 m downhill. The early trial used 0.115 m and 0.17–0.74 m. Both fade out as the original normal's vertical component increases from 0.34 to 0.64. The filter leaves vehicle and camera height queries unchanged.

The filter uses **B = 0.25 and C = 0.375**. The following comparison holds the 20 cm limit and rise settings fixed and varies B with C = (1 − B) / 2. It counts sharp turns across all five full profiles and averages the distance to 51 ground returns. B = 0 follows the Catmull–Rom curve. B = 1 gives the cubic B-spline.

| B | Sharp turns | Mean distance (m) |
| ---: | ---: | ---: |
| 0 | 242 | 0.251 |
| 0.125 | 153 | 0.260 |
| **0.25** | **123** | **0.267** |
| 1/3 | 108 | 0.275 |
| 0.5 | 107 | 0.292 |
| 1 | 354 | 0.336 |

B = 0.25 retains a closer fit to the northern faces than B = 0.5 and removes nearly half the sharp turns left by Catmull–Rom. Compared with the cubic B-spline, the chosen filter allows slightly stronger ordinary bends but suppresses more of the abrupt turns above 8°. The 95th percentile sideways movement under the lip drops from 14.1 to 9.8 cm.

## Check against local ground returns

The [class 2 returns](point-cloud.md) come from the D24 survey used to build the elevation grid. Retain points within the sampled height band, at least 35 cm from the section ends and less than 1.2 m from the bilinear profile samples. Compare the same points with each surface using the median 3D distance to the nearest sampled position. The last column shows how far the default moves the wall relative to the bilinear profiles.

| View | Points | Bilinear (m) | Cubic B-spline (m) | Mitchell default (m) | Median sideways change (m) |
| --- | ---: | ---: | ---: | ---: | ---: |
| wall1 | 11 | 0.483 | 0.660 | 0.374 | 0.029 |
| wall2 | 15 | 0.163 | 0.155 | 0.172 | 0.014 |
| wall3 | 21 | 0.290 | 0.405 | 0.318 | 0.017 |
| wall4 | 2 | 0.061 | 0.070 | 0.067 | 0.011 |
| wall5 | 2 | 0.360 | 0.425 | 0.317 | 0.019 |

The default moves closer to the observations at wall1 and wall3 compared with the cubic B-spline. At wall2 the median distance increases by 1.7 cm. The original bilinear estimate still fits wall3 better by 2.8 cm. These few points informed filter selection, and the distance cutoff favors the baseline. The figures cannot establish absolute accuracy or recover the true shape of an unobserved wall. Negative outer weights can overshoot the surrounding raster elevations. The displacement limit and separate [3D survey fit](point-cloud.md) help control this risk.

## Repeat the measurements

Run `python -B scripts/wall-profile.py` for the sections and `python -B scripts/wall-profile.py --sweep` for the B comparison. Both need NumPy, SciPy and the existing D24 `*.shelf.npy` caches produced by [shelves.py](../scripts/shelves.py). The [read-only script](../scripts/wall-profile.py) decodes the three packed gorge grids and applies the shelf floor corrections. No network access is needed.

At each stop the script samples the selected bank from 4 m behind to 20 m ahead, every 2 cm along the heading. It takes 43 horizontal slices from 0.75 through 4.95 m above the starting ground height. Each ray brackets the first rising intersection at 20 cm intervals and refines it by bisection. A sharp turn is a local maximum of at least 8° within a nine-sample window. One groove can produce peaks in many slices.

Quadratic and cubic B-splines use the original raster heights as coefficients, without prefiltering. The limited cases use the full-resolution slope and rise weights with the original gradient at ±0.51 m and analytic derivatives of the cubic polynomial. These comparisons isolate interpolation before mesh simplification, surface displacement, the separate overhang mesh and lighting. They exclude pixel-level changes in a rendered frame.

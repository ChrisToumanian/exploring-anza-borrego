# Elephant Trees east wall audit

The [two wall patches](outcrop-sites.md) bring **1,522 of 1,541 checked upper returns within 25 cm horizontally**. Only one landed that close on the original height grid. The wash floor stays unchanged. These are model checks against the [USGS D24 acquisition](point-cloud.md). Airborne coverage cannot establish the actual shape of a hidden underside.

## Wall fit

The [audit script](../scripts/elephant-audit.py) reads the original 11SNS582652 LAZ directly and decodes the version 5 file independently of the renderer. The measured file is 2,454,187 bytes with 197,999 triangles and no floor edits. Positions are in scene meters with X east, Y up and Z south.

At each checked return, cast an eastward ray from the wash at the measured Y and Z. Find the first intersection with the bilinear digital elevation model (DEM) or the added triangles. The error is the horizontal difference in X between that intersection and the laser hit. The table reports absolute errors in centimeters. P90 is the 90th percentile.

| Section | Upper hits | Grid median / P90 | With mesh median / P90 | Within 25 cm | First hit on added mesh |
| --- | ---: | ---: | ---: | ---: | ---: |
| North, Z −2530 to −2490 | 1,177 | 179.9 / 268.9 | 4.8 / 12.4 | 1,170 | 1,173 |
| South, Z −2482 to −2453 | 364 | 165.8 / 245.3 | 4.7 / 14.8 | 352 | 364 |

The screen starts with non-withheld single returns in classes 1 and 2. The median of class 2 points within 2 m in X of the mapped centerline supplies a floor profile in overlapping 3 m windows. Keep upper returns 2.5–26 m above that profile and 2–24 m east of the trail. Both upper and lower hits need a neighbor within 35 cm in 3D from a second source ID. Each upper hit must also have five low hits within 72 cm in plan, one within 25 cm. Their elevations must span less than 25 cm and include class 2. Every qualifying upper hit here is class 1, which explains why a ground-only search missed these projections.

A reverse check covers the visible face more evenly. On a 25 cm grid in Y and Z, sample eastward from Y 121 to just below 142 m over the same Z intervals. Keep mesh intersections that project more than 15 cm ahead of the DEM. Of 10,926 northern samples, 91.0% lie within 1 m of a repeated upper return. For 6,447 southern samples the figure is 92.3%. These distances measure support for the reconstructed front in 3D. [Texture and smaller-scale relief](elephant-photos.md) include inferred detail.

## Holding out flight strips

Five additional runs each omit one complete point-source ID from the wall reconstruction, including its neighboring returns. Refit both sections in memory, simplify, weld and quantize to millimeters, then score only the omitted strip. The source IDs and positions come directly from the LAS file. The same area and float precision reproduce the 211,882 XYZ points in the original build input before splitting.

| Omitted source | Checked hits | Median absolute error | P90 absolute error | Within 25 cm |
| --- | ---: | ---: | ---: | ---: |
| 164 | 450 | 5.2 cm | 15.0 cm | 440 |
| 165 | 214 | 5.4 cm | 13.8 cm | 212 |
| 166 | 31 | 4.4 cm | 14.5 cm | 31 |
| 202 | 411 | 6.4 cm | 18.9 cm | 396 |
| 204 | 435 | 6.6 cm | 18.5 cm | 416 |
| **All five** | **1,541** | **5.9 cm** | **16.7 cm** | **1,495** |

These checks measure how well the wall fit predicts repeated observations from another flight strip. The terrain grid, section limits and test-point selection stay fixed. The strips belong to one acquisition, and nearby measurements are correlated. The errors do not establish absolute accuracy or validate unsurveyed parts of the model.

## Floor and vehicle envelope

The packed DEM agrees closely with the repeated LAS floor samples. Within 1.9 m in X of the mapped centerline, the absolute median / P90 height differences are 3.0 / 6.3 cm across 3,289 northern observations and 3.8 / 9.0 cm across 2,377 southern observations. On the east shoulder the corresponding values are 3.2 / 7.5 cm and 3.5 / 8.2 cm. Some shoulder hits lie where the ground grid begins climbing the wall.

- **Shoulder.** At the 12,077 east shoulder points where floor and grid agreed within 15 cm, 578 vertical rays intersected additional rock. The minimum modeled clearance was 2.834 m north and 2.631 m south. None fell below the 2.35 m test envelope.
- **Mapped road.** For Z −2534 to −2449 the added triangles reaching below Y 120.45 stay at least 7.882 m from the centerline in plan. This conservative bound uses each triangle’s projected radius, with a further half-step allowance for sampling the route. A centered 2.5 m radius disk enclosing the vehicle at any heading retains 5.382 m of lateral margin.
- **Near-wall pose.** For [wall3](../src/inspection.js), clip every candidate triangle to a box extending 1.03 m to either side, 1.95 m forward and 2.25 m rearward. The lowest point above this box is Y 121.698. The highest of the four wheel samples is 117.639. That leaves 1.709 m above the 2.35 m envelope.
- **Seams.** All 1,413 open mesh edges terminate beneath the original grid, with a minimum burial of 0.833 m. The check splits each edge at every grid crossing and evaluates the interior extremum of the resulting quadratic height difference.

These checks use static packed triangles, a level vehicle envelope and the original terrain heights. They exclude shader offsets, suspension travel, jumps, loose stones and arbitrary off-trail approaches. They apply only to game geometry.

## Reproduction

Use the [source tile](point-cloud.md), `public/land/gorge1.bin`, `src/roads.json`, NumPy, SciPy, laspy and lazrs. The strip rebuild also uses the [wall builder](../scripts/elephant.py), scikit-image and fast-simplification. The audit writes no files.

```sh
python -B scripts/elephant-audit.py --baseline
python -B scripts/elephant-audit.py public/land/cliffs/elephant.bin --holdout
```

Pass `.cache/elephant.bin` as the path for a local build. The holdout run uses the parameters in the checked-out builder, so match its version to the file under test.

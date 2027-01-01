# The projecting east bank at the Fish Creek turn

[Look across the wash](http://127.0.0.1:5178/?check=turn) to see the lip rise above the sandy floor and break back into the bank. The [closer drive](http://127.0.0.1:5178/?check=wall2) looks under the projecting edge on the left.

The half-metre elevation grid holds one height at each location. On this bend, the laser survey shows both level sand and rock several metres above it. The [additional surface](../public/land/cliffs/turn.bin) models the rock while leaving the floor, vehicle suspension and road elevations unchanged. The camera tests against the actual triangles.

## How far the ledge reaches

The [generator](../scripts/turn.py) reads single returns from classes 1 and 2 on [USGS San Diego County D24 tile 11SNS583652](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS583652.laz), excluding withheld points. It uses 8,507 observations in the [north narrows surface fit](../scripts/north.py). The shared method fits the side of the bank at progressively finer scales down to 20 cm. It interpolates between returns, adds restrained weathering and rolls the unseen underside back into solid ground. The northern edge stops at a saddle so the fit cannot bridge the gap to the next ridge.

Rays start in the wash and run horizontally into the bank. The origin in scene metres is X 33162, Z −2958. The inward X/Z direction is (12, 5) / 13. Station increases toward the northeast along (5, −12) / 13. This table gives the **additional reach toward the wash** in metres relative to the original grid. It uses the first intersection with the finished triangles before shader displacement.

| Station | Y 113 | Y 115 | Y 116 | Y 121 | Y 125 | Y 129 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| −20 m | 0 | 0.44 | 0.33 | 0.31 | 0.15 | 0.27 |
| −10 m | 0 | 1.02 | 1.22 | 0.84 | 0.10 | 0.34 |
| −4 m | 0 | 1.58 | 1.68 | 0.88 | 0.78 | 0.86 |
| 0 m | 0 | 1.28 | 1.77 | 1.68 | 1.39 | 0.42 |
| +4 m | 0 | 1.36 | 1.21 | 0.51 | 0.62 | 0 |
| +8 m | 0 | 0.05 | 0.20 | 0 | 0 | 0 |

## Accuracy and clearance

The [independent ray checks](../scripts/north-audit.py) pair each upper return with four nearby lower observations, including classified ground. They require a vertical difference above the local wash reference of more than 3.6 m, a nearest horizontal match within 20 cm, all four within 82 cm and less than 25 cm of lower elevation spread. The test includes 339 upper samples below Y 137. Of those, 324 have support from a second flight strip both above and below. For each withheld strip the generator refits the entire surface without any of that strip’s 3D points. The underlying DEM stays fixed.

| Horizontal ray error | Samples | Median | 90th percentile |
| --- | ---: | ---: | ---: |
| Original grid | 339 | 1.112 m | 1.713 m |
| Grid and fitted surface | 339 | 0.035 m | 0.124 m |
| Four whole flight strips held out in turn | 339 | 0.079 m | 0.247 m |
| Held out, both levels repeated | 324 | 0.077 m | 0.220 m |

The observed lip is much better constrained than the shaded underside. These statistics cover the paired returns only. At the 257 pairs with a grid height below Y 111, the least clearance to the overhead rock is 2.766 m. The mesh stays at least 6.59 m horizontally from the mapped trail centreline. The driving view at `?check=wall2` is intentionally off that centreline.

The v6 file contains one 66 m sky volume centred at (33166, 124, −2949), 34,021 vertices, 67,600 triangles and no edits to the ground. It is 923,542 bytes compressed. All 440 boundary edges are buried by at least 1.65 m. Every exposed triangle faces the wash. Across nine elevation profiles within 3 m of the two ends, the additional reach changes by at most 5.0 cm per 5 cm step. The added reach vanishes outside the fitted interval.

## Reproduce

From the project root, place the original LAZ in `.cache` with its USGS filename. Use the same Python environment as the [other measured banks](outcrops.md). The first command builds a local copy. The second checks the shipped file and refits without each contributing flight strip. The Node tests use only shipped assets.

```sh
python -B scripts/turn.py
python -B scripts/turn.py --verify --holdouts --output public/land/cliffs/turn.bin
node --test tests/turn.test.js
```

The [game checks](../tests/turn.test.js) exercise the binary decoder, lighting data, edge burial, nine observed points, the underside, two inspection views and a moving camera orbit. The static views have 8.81 m and 7.36 m of horizontal reach at `wall2` and `turn` respectively.

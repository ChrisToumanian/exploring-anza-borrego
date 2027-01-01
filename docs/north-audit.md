# North narrows survey audit

The [three new faces](../scripts/north.py) put **2,933 of 3,106 checked returns within 25 cm** of the modeled front of the rock. None were that close on the original height grid. The model retains the existing wash elevations and models the overhangs separately. This audit checks the game geometry against [USGS D24 tile 11SNS582653](point-cloud.md). Airborne laser measurements cannot establish the exact shape of a hidden underside.

## First rock visible from the road

The [audit script](../scripts/north-audit.py) decodes the 3,963,219-byte version 6 file independently of the renderer. It contains three blocks with 316,705 triangles and zero floor edits. Vertex positions use 2 mm steps. For each paired laser hit the test casts a horizontal ray toward the face from the road at the hit's measured elevation. Its first intersection can be either an added triangle or the original bilinear digital elevation model (DEM). The absolute error is the separation along that ray from the measured hit. P90 denotes the 90th percentile.

| Site | Paired hits | Grid median / P90, m | Mesh + grid median / P90, m | Within 25 cm | First hit on added rock |
| --- | ---: | ---: | ---: | ---: | ---: |
| West | 1,911 | 4.388 / 6.643 | 0.042 / 0.188 | 1,761 | 1,900 |
| Cap | 482 | 5.303 / 14.732 | 0.041 / 0.157 | 463 | 482 |
| Bend | 713 | 2.948 / 4.042 | 0.036 / 0.091 | 709 | 713 |

Coordinates use scene meters with X east, Y up and Z south. The west wall spans Z −3340 to −3266. Rays point west, along (−1, 0) in X and Z. The cap and bend share an origin at (32890, −3211). Their rays point along (−0.8, 0.6). Measured along the tangent (0.6, 0.8), the cap spans −55 to −16 m and the bend spans −14 to +33 m. The test splits rays at each half-meter DEM cell boundary and checks for an interior maximum of the quadratic height profile in oblique cells. It tests front-facing triangle interiors with barycentric coordinates, matching the renderer’s face culling. All three sites had a grid crossing for every scored ray.

## What the survey supports

The test reads the original LAZ directly, including returns below Y 104 m absent from the earlier volume cache. It keeps single, non-withheld returns in classes 1 and 2. A local median of class 2 returns within 2 m of the mapped [Fish Creek Wash](../src/roads.json) centerline supplies an independent floor profile at about 1 m spacing. In each section the search extends from 2.5 m on the opposite side of the road to 30 m toward the wall.

A paired upper observation lies more than 3.6 m above that profile. It needs four returns near the floor within 82 cm in plan, including one within 20 cm. These four returns must lie within 1.5 m of the profile, span less than 25 cm in height and include classified ground. This pairing checks for separate low and high surfaces at nearly the same horizontal position.

| Site | Second strip within 60 cm of upper hit | Multiple strips in floor group | Both conditions | Face samples within 1 m of upper survey |
| --- | ---: | ---: | ---: | ---: |
| West | 888 | 121 | 95 | 12,079 of 20,739 |
| Cap | 424 | 468 | 412 | 3,845 of 5,998 |
| Bend | 536 | 548 | 415 | 4,623 of 6,688 |

Strip 166 supplied 1,510 of the 1,911 upper observations at the west wall. The table keeps these observations and distinguishes the places with repeated coverage. The final column reverses the test to sample more evenly across the visible face. The audit samples horizontal rays every 50 cm along the wall and every 50 cm in height, from Y 104 to just below Y 196 m on the west and Y 166 m on the cap and bend. For each mesh intersection more than 15 cm ahead of the grid, the script measures 3D distance to the nearest upper return, including returns without a floor pair. The remaining areas rely on interpolation and inferred relief.

The lower wall includes a procedural fill where the terrain grid would otherwise form vertical strips through sparse measurements. The builder blends in a shallow rock profile on steep sections from 2.8 to 26 m above the floor. It tapers the adjustment to zero within 15 cm of an upper sample in the side view. This detail is inferred, including at the base of the west wall.

## Omitting a strip at a time

The withheld-strip check rebuilds the side surface in memory four times per site, omitting one complete point-source ID each time. It includes simplification, edge refinement, welding and 2 mm quantization. Each refit is scored only against the missing strip. The independent LAZ reader reproduced the same 711,235 source points and IDs as the builder's local input before splitting.

| Site | All held-out median / P90, m | Within 25 cm | Held-out median / P90 for repeated upper hits, m |
| --- | ---: | ---: | ---: |
| West | 0.337 / 2.861 | 806 | 0.141 / 0.543 |
| Cap | 0.117 / 0.597 | 377 | 0.108 / 0.346 |
| Bend | 0.112 / 0.392 | 569 | 0.096 / 0.245 |
| All | 0.198 / 2.161 | 1,752 | 0.115 / 0.414 |

Removing strip 166 leaves much of the western face unseen. On its 1,510 west-wall returns, the median error rises to 0.450 m and P90 to 3.252 m. Across the 1,848 repeated upper hits at all sites, 1,460 withheld hits land within 25 cm. The underlying DEM, section boundaries and test locations remain fixed. The strips belong to one acquisition and observations cluster along scan lines. These figures measure reconstruction consistency. They cannot establish absolute accuracy.

## Floor, vehicle and seams

| Site | Road samples | Road height error median / P90 | Verified shoulder samples | Added overhead intersections | Minimum gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| West | 831 | 1.3 / 3.0 cm | 1,495 | 739 | 2.818 m |
| Cap | 494 | 1.1 / 2.6 cm | 2,109 | 139 | 2.916 m |
| Bend | 699 | 1.4 / 3.5 cm | 1,556 | 186 | 2.883 m |

Road samples are classified ground within 1.9 m in plan of the road center. Verified shoulder samples lie farther out toward the face and agree with the DEM within 15 cm. None of the 5,160 verified shoulder points had less than 2.35 m of clearance.

- **Road clearance.** The test sweeps a disk of radius 2.5 m up to 2.35 m above the road. The minimum conservative 3D separation from these added triangles is 0.826 m. The test uses the highest terrain posts near each 10 m stretch of centerline, bounds each triangle by its horizontal radius and lowest vertex, and allows half a sample interval for the 4 cm road spacing.
- **Tightest plan view.** Using the highest elevation of the whole road for every section gives a conservative horizontal separation bound of 2.442 m, 5.8 cm inside the disk radius. Near (32838.35, −3335.24) the triangle responsible for that bound starts at Y 104.856 m. The nearest centerline sample is at Y 100.813 m, leaving 1.693 m above the vehicle envelope there. The 3D check accounts for this change in grade.
- **Inspection pose.** At [wall1](../src/inspection.js), the script clips candidate triangles to the complete vehicle footprint, extending 1.03 m on each side, 1.95 m forward and 2.25 m back. The highest wheel sample is Y 100.889 m. The lowest added rock over that footprint is Y 108.102 m, leaving 4.863 m above the 2.35 m test envelope.
- **Seams.** All 1,583 open edges end below the grid, with at least 0.623 m of burial. The audit splits each open edge at grid crossings and tests the interior maximum of the height difference as well as the ends.

These checks describe a level, stationary vehicle on the packed terrain. The tests exclude dynamic suspension, jumps, loose stones, arbitrary approaches and shader offsets. The results apply only to the game.

## Reproduction

The tested file has SHA-256 `67B022DA11E4D0F9A824176833990F41547BE1C7B60ED93AE3021D3DC1472DB9`.

Use the original LAZ in `.cache`, `public/land/gorge0.bin`, the road data, NumPy, SciPy, laspy and lazrs. The optional refits use the [builder](../scripts/north.py) and its dependencies. Run from the repository root. The audit writes no data files.

```sh
python -B scripts/north-audit.py --baseline
python -B scripts/north-audit.py public/land/cliffs/north.bin --holdout
```

Pass `.cache/north.bin` to check a local candidate. Use `--quick` to omit the uniformly spaced reverse check. To repeat the withheld-strip comparison, match the builder revision to the file under test.

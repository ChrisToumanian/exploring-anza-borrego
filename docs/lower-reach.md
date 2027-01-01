# The corner below Wind Caves

About 149 m along Fish Creek Wash from the Wind Caves trailhead toward the fold, a sandstone corner rises above the outside of the bend. [The earlier screen](outcrop-sites.md) found only a small patch of rock directly above level sand. Looking beyond the sand to both sides of the ridge reveals a projection nearly 20 m tall. The measured tip is roughly 12 m from the center of the trail.

The [packed surface](../public/land/cliffs/lower-reach.bin) wraps over this corner. It keeps the original driving surface and adds 61,737 vertices and 122,821 triangles. The v6 file is 1,248,159 bytes, with one 56 m lighting volume centered at (32442, 157, −786), a 2 mm coordinate step and no ground edits.

## Where to look

On the local development server, [look up from the bend with `?check=lower`](http://127.0.0.1:5178/?check=lower). For a closer view of the underside, [use `?check=tip`](http://127.0.0.1:5178/?check=tip).

For the visibility check, place the camera about 1.85 m above the road at each position below. Bearings run clockwise from grid north. The final column counts survey points visible past the original terrain, before considering occlusion by the new rock.

| Approach | Eye X, Y, Z in m | Look bearing | Clear rays out of 335 |
| --- | --- | ---: | ---: |
| From the trailhead | 32425.01, 147.41, −781.51 | 85° | 210 |
| Closest bend | 32434.60, 147.41, −774.31 | 44° | 160 |
| Far side of the bend | 32443.73, 147.60, −766.56 | 357° | 277 |

The three views together see 334 of the 335 points. At X 32444.4 and Z −781.5, the game terrain is about Y 145.7. The underside of the added lip sits near Y 149.0, with the upper surface near Y 154.6. Farther into the hill, the crown reaches Y 168.4.

## What the survey supports

The [generator](../scripts/lower-reach.py) reads non-withheld single returns of classes 1 and 2 from [USGS San Diego D24](point-cloud.md), tile 11SNS582650. To look for missing volumes, first require a point at least 1 m above the terrain. Give each 0.5 m grid post the footprint of all four neighboring cells and extend it downwards. Together those columns contain the entire bilinear terrain. A return more than 59 cm outside them is also clear of the terrain, even on a steep slope.

Link samples within 1.47 m after weighting the vertical axis by 0.43. The group near (32443, 164, −783) contains **335 single returns**, including 276 with another strip within 60 cm in 3D. They span X 32440.13–32445.05, Z −789.4 to −779.95 and Y 149.16–168.23. They lie on the two flanks and the crown. A rule requiring a flat ground sample underneath every overhang would exclude most of the upper block.

The fit uses 2,946 nearby observations. A second fit limited to the original 1,537 observations preserves the shape of the projecting tip. Start rays inside the ridge, wrapping them around an axis inclined north by about 14°. Above Y 160 at the pivot, turn the rays upward over the crown. This gives one continuous surface through the exposed corner. Find the first exit through the terrain along each ray and use the [north narrows interpolation](../scripts/north.py) to estimate the projecting rock. Ease the perimeter into the bank. Measure light occlusion in world space, since spacing in the curved coordinates varies with radius.

The archive photographs IMG_0045 from April 26, 2025 and IMG_7194 from January 15, 2025 show nearby exposures and the open wash. From their GPS locations, intervening terrain blocks all 335 candidate points at an assumed eye height of 1.55 m. Their value here is the contrast between fractured slabs and the softer weathered material at the foot. Individual seams, concealed undersides and rock between scan lines are inferred.

## The western shoulder

| Original bank | Wider western shoulder |
| --- | --- |
| ![The initial bank with a straight left edge](screenshots/wind-caves-bank.jpg) | ![The rock follows the slope farther west](screenshots/lower-wall.jpg) |

In the original view, the detailed surface ended in a nearly vertical line to the left of the vehicle. Projecting the exposed vertices into that camera puts the left edge near X 463 from about row 245 to row 385. Survey points show that a shallower rib continues west. The wider fit follows that rib, softens relief between scans and rolls back into the slope along a curved margin.

The western check uses 670 single returns in a fixed sector of the curved grid. Of these, 561 have a second flight strip within 60 cm. For the comparison, use the closer of the 0.5 m terrain or a fitted triangle with at least one vertex above the terrain. These are distances to the two surfaces before rendering. They include observations used to fit the shoulder.

| Western shoulder | Median distance | 90th percentile | Within 25 cm |
| --- | ---: | ---: | ---: |
| Terrain alone | 13.3 cm | 66.0 cm | 444 of 670 |
| Terrain and wider bank | 2.6 cm | 12.8 cm | 645 of 670 |
| Wider bank and terrain, repeated observations only | 2.4 cm | 10.0 cm | 546 of 561 |

## Accuracy and clearance

For the original group of 335 observations on the projecting tip, distances below are the shortest 3D distances from the observed points to triangles, in metres. The baseline triangulates the original 0.5 m grid. For each holdout, remove an entire flight strip from the face fit, rebuild the geometry and quantize it again, then score only points from the omitted strip. The grid, test region and selection of the upper cluster stay fixed.

| Comparison | Samples | Median | 90th percentile | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Original terrain | 335 | 1.722 | 2.600 | 3.214 |
| Packed face | 335 | 0.017 | 0.074 | 0.487 |
| Strip 163 withheld | 119 | 0.056 | 0.187 | 0.833 |
| Strip 164 withheld | 88 | 0.042 | 0.153 | 0.216 |
| Strip 165 withheld | 128 | 0.115 | 0.558 | 1.088 |
| All withheld samples pooled | 335 | 0.065 | 0.287 | 1.088 |
| Withheld samples with repeated support | 276 | 0.053 | 0.188 | 0.794 |

The largest holdout errors cluster around (32444.5, 154.4, −781.5) on the lower eastern flank. That part depends heavily on strip 165. The fit describes consistency within this survey. Quantization precision by itself cannot establish field accuracy.

- All 651 open edges remain at least 2.178 m below the bilinear terrain. No edge has more than two incident faces. No triangle with an exposed centroid turns back toward its fitting ray origin.
- The minimum separation bound from a 2.5 m radius, 2.35 m high vehicle envelope along the road is 2.976 m. Of 33 positions with supporting lower samples, all include classified ground. A vertical ray from 29 of them meets the new rock. The smallest of those gaps is 2.606 m.
- The [game tests](../tests/lower-reach.test.js) probe ten repeated laser observations across the tip and western shoulder, check the open air below the lip, orbit the chase camera and accelerate in both directions. Both inspection views have clear sightlines to the ledge at Y 156.9. At the closest approach during the orbit, the boom retracts to leave about 28 cm of camera clearance. These checks use the packed geometry before shader displacement.

## Reproduction

Run from the repository root with the [shelf dependencies](rim-audit.md), the LAZ tile in `.cache`, and the three gorge grids. The first command writes a local candidate. The others verify the packaged copy.

```powershell
python -B scripts/lower-reach.py
python -B scripts/lower-reach.py --verify --holdouts --output public/land/cliffs/lower-reach.bin
node --test tests/lower-reach.test.js
```

# Beds and clefts on the east tower

The photographs show a stack of sandstone blocks rising gently toward the east. **At the top, open the central recess to about 3 m behind the flanking rock.** At the wash, keep the plates much thinner. The tooth belongs on the western shoulder of this recess, with daylight to its left as seen in DSC_3918. See the [three camera fits and USGS source](next-faces.md). This exposure stands across the wash from the starting fold.

## Geometry guide

Use world meters, with X east, Y up and Z south. For a first approximation to the visible bedding, evaluate this coordinate on the rock.

```glsl
float bed = world.y - 0.15 * (world.x - 32605.0) - 0.02 * (world.z + 1445.0);
```

An edge of constant `bed` rises 15 cm per meter east and about 2 cm per meter south. The estimated inclination is 8.6°. The eastward rise is the better constrained component. The plane has an approximate upward normal of (−0.148, 0.989, −0.020). Use it as a local rendering guide. Erosion, offsets at fractures and the angle of the face all affect the visible traces.

| Bed coordinate, m | What to model in the DSC_3918 view |
| --- | --- |
| 135.2, 137.4 | Thin broken plates and dark weathered seams at the foot. Several short shelves merge into the sandy apron. |
| 139.2 to 141.4 | A broad, relatively clean buff band with narrow dark streaks running downward. Its upper edge varies locally. |
| 142.8 to 145.1 | Smoother, warmer red-brown slab. A narrow dark seam runs under it. Three steep joints split it into blocks. |
| 146.9 | A distinctive seam at the same level on either side of the center crack. |
| 148.1 on the right, 149.3 on the left | Thin lenses on the split faces. Allow these traces to die out at the crack. |
| 151.7, 153.5 | A broken sill, then the most prominent undercut on the left. Its lower edge runs from about (32601.4, 152.9, −1447.2) to (32606.1, 153.6, −1444.7). |
| 156.4, 159.5 | Deep shadow under the next lip and a dark seam under the brick-colored cap. The tower tip is the measured return at (32604.29, 163.53, −1446.68). |

The selected principal edges on the left have a median separation of 2.18 m, with individual gaps from 1.46 to 3.10 m. These are prominent edges selected by eye. Fine partings are much closer together. Stagger short joints and preserve variation in the distances between prominent ledges.

### Cracks and recession

- The central crack rises from approximately (32609.6, 143.7, −1443.8) to (32610.8, 150.1, −1444.9). Bring the top about 1.2 m east of the bottom. Its northward component is less certain.
- Two adjacent cracks cross the red slab near X 32611.5 and 32613.5, about 1.8–2 m apart. Their upper ends lean 0.3–0.5 m east over about 2 m of rise. Let them terminate at the partings.
- A separate crack cuts the projecting block near X 32606.3, Z −1444.6, between Y 153.7 and 155.6. A narrow split near X 32604.6 ends lower down, between Y 146.9 and 149.4.
- Above Y 150 the center widens into a recess with rubble and dark notches, initially at X 32611–32612. Its west edge swings toward X 32607 at Y 159. Preserve projecting shoulders on both sides.

The table shows offset in Z from −1445 m. Positive values project toward the camera. Each entry gives **stereo / D24** in meters, rounded to tenths. The center of the recess moves across X, so this table samples the lowest part of each illustrated section approximately.

| Height Y | Left X 32606 | Center X | Center offset | Right X 32614 |
| ---: | ---: | ---: | ---: | ---: |
| 145 | +0.7 / 0.0 | 32610 | +1.3 / +1.4 | +2.2 / +2.4 |
| 149 | +0.1 / +0.3 | 32610 | +0.6 / +0.9 | +2.5 / +2.8 |
| 153 | +0.3 / +0.5 | 32611 | −0.9 / −1.6 | +0.8 / +1.4 |
| 155 | +0.8 / +0.8 | 32611 | −1.7 / −1.9 | +0.4 / missing |
| 157 | 0.0 / −0.5 | 32610 | −2.3 / −2.7 | +0.5 / +0.6 |
| 159 | 0.0 / −0.4 | 32610 | −3.2 / −3.6 | +0.2 / +0.4 |

The stereo samples are medians in 1 m × 0.9 m X/Y windows with nearby matched features. The lidar values are the 85th percentile of Z within 1.1 m square windows. The two estimators favor different parts of a jagged edge. A hole in the lidar coverage can reveal rock well behind the front. Avoid cutting a deep slot based on one such point.

## Surface reference

Fine dark streaks in the 3918 image have the following apparent vertical spacing. The script measures local brightness minima along several adjacent columns, using the change in `bed` across each scan to estimate the metric scale. Nearby columns cross many of the same features. These are texture cues that include cracks and shadow.

| Region | Median | Central 50% |
| --- | ---: | ---: |
| Low broken plates | 17 cm | 12–24 cm |
| Lower ledges | 23 cm | 16–31 cm |
| Fine reddish partings | 28 cm | 21–36 cm |
| Buff seams | 24 cm | 14–31 cm |

Preserve the color differences between faces when lighting the material. In 3918 the buff face is lighter than the red slab, which has relatively less green. The upper lip has a warmer skin over a dark grey-brown base. The shaded medians below include exposure, weathering and ambient shade. Treat them as **relative** color references. Applying them directly as material albedo would darken the wall again under the game's shadowing.

| Matched patch | DSC_3918 sRGB | DSC_3921 sRGB | DSC_3922 sRGB |
| --- | --- | --- | --- |
| Brick cap | 75, 57, 49 | 58, 41, 32 | 58, 41, 32 |
| Under cap | 61, 52, 45 | 45, 36, 29 | 45, 37, 30 |
| Projecting lip | 82, 65, 56 | 65, 49, 40 | 64, 50, 40 |
| Buff slab | 100, 84, 68 | 84, 71, 57 | 85, 71, 58 |
| Red slab | 87, 67, 54 | 70, 55, 44 | 72, 56, 45 |
| Lower band | 86, 70, 54 | 72, 59, 45 | 73, 60, 45 |
| Weathered plates | 70, 58, 45 | 56, 47, 35 | 56, 46, 35 |

## Reproduction and uncertainty

The [offline script](../scripts/tower-beds.py) uses the 2025-04-26 archive folder with the three original JPGs, NumPy, SciPy and OpenCV. It reads the local USGS 11SNS582651 point cache from [wash-volume.py](../scripts/wash-volume.py), or the LAZ in `.cache` with laspy and lazrs. The script writes no files.

```sh
python -B scripts/tower-beds.py "E:/Photography/2025/2025-04-26 Anza Borrego/jpg"
```

1. Use the [existing camera poses](next-faces.md) and SIFT feature matches. At a 0.65 nearest-neighbor ratio threshold there were 5,724 accepted matches from 3918 to 3921 and 4,480 from 3918 to 3922 after the depth, image-window and reprojection checks. Counts may vary with the OpenCV build. The latter two cameras are only about 14 cm apart and share much of the same evidence.
2. Triangulate each pair and correct a small systematic range difference using well-sampled parts of the lower wall. Estimated depth corrections at 55 m are 0.77 and 0.64 m. After this calibration, the median / P90 absolute range differences in the calibration region are 0.18 / 0.48 m and 0.20 / 0.56 m.
3. Lift hand traces in 3918 onto the face using the median depth of the nearest 20 matches in each pair and average the two estimates. Fit 13 separate ledges with their own intercepts and shared slopes using a robust loss. Omit the broken cap from this fit. Slopes (east, south) are (0.141, 0.040) and (0.163, 0.005) for the separate pairs. A direct D24 fit to eight lower traces gives (0.139, 0.071).
4. The combined fit gives (0.151, 0.026) with median / P90 vertical residuals of 9 / 23 cm about the fitted planes. Leaving one trace out at a time yields eastward slopes from 0.134 to 0.164 and southward slopes from 0.000 to 0.056. These are consistency checks on the visible edges. Sparse returns, camera registration and the short stereo baseline limit absolute accuracy. Internal joint planes and unseen undersides remain estimates.

## From one photographed exposure to the rest of the wash

The oblique view includes the [earlier west wall](screenshots/fold-side-photo.jpg) and the [revised blocks](screenshots/west-angles.jpg) beside the fold. The median distance between selected points in the two sets of hand traces is about 0.62 m. This guided a range of joint segments from 0.41 to 0.88 m in the block's own coordinates. Trace placement is artistic. These estimates include how the lines were traced and do not establish the true fracture spacing. Only the original anticline uses the actual traces.

Sustained horizontal rims survive according to an erosion field shared by the neighbouring beds. Cross joints reveal a tilted interior plane, sometimes with a corner sheared off. Vertex displacement uses the larger forms. Chipped edges, skewed secondary fractures and lip lighting use the surface gradient. This applies to supported steep faces throughout the region, including [Sandstone Canyon](screenshots/sandstone-angles.jpg). Banks and drivable sand keep their slope and exposure controls.

Run `node scripts/regional-check.mjs` for six pairs of local tangents at three resolutions. Optionally supply paths to the old and new strata.glsl files. On the west wall, sampling the detailed shader 30 cm to either side of a joint gave median differences of 10.32 cm before and 13.19 cm after. Across entire beds the equivalent difference fell from 22.78 to 15.25 cm. These are relative heights in the procedural field before the strength and support masks. They do not measure in-game terrain elevation or LiDAR accuracy.

Run `node scripts/fold-partings.mjs --east docs/screenshots/west-angles.jpg` for a screen-space check of the same 1701 × 1097 Chrome view. At the foot of the west wall, 15 of 31 overlapping strips previously showed at least three narrow equally spaced lines, now one. Four-line runs went from four to zero. Vertical contrast stayed close to 5.0. These strips are correlated. The metric is sensitive to the framing, scale, lighting and compression.

## Shading the broken edges

The [latest oblique frame](screenshots/west-shelves.jpg) shows how the new crevice shading follows the existing block shapes. The narrow aperture fades out at 10 cm per pixel. The upper side of an exposed lip receives more diffuse sky light. A short secondary split can leave an angular chip on one side of a longer joint. Both pieces of a segmented crack hash the same integer endpoint before the fractional seed is added, avoiding occasional jumps at bends. Fine grain varies by rock strength and returns on chipped surfaces. [Sandstone Canyon](screenshots/sandstone-shelves.jpg) uses the same method.

The west wall receives a warm component of indirect light from the direction of the exposed wash. It applies across the procedural terrain and the reconstructed return, tapering on the reliable photographic surface. This is an estimate of the reflected colour at the fixed time of day. It preserves direct lighting from the sun and headlights.

Run these checks from the repository root. The Python tools need NumPy, SciPy and Pillow. The image comparisons require the same 1701 × 1097 oblique camera and use overlapping samples from a single view.

```sh
node scripts/edge-width.mjs
node scripts/edge-phase.mjs
node scripts/fold-partings.mjs docs/screenshots/west-shelves.jpg
python scripts/face-detail.py docs/screenshots/west-shelves.jpg
python scripts/fold-warmth.py docs/screenshots/west-shelves.jpg
```

- The aperture correction left 25,344 sampled vertex evaluations and 11,520 distant samples unchanged. Reducing the extra notch depth after the first trial brought the 99th percentile of the paired derivative difference at Wind Caves down from 30.9 to 23.9 degrees. Narrow chips may still shimmer when seen very close.
- The lower west panel has two of 31 strips with a short run of three similar lines, down from 15 before the change to the fractures. No four-line runs remained in these strips.
- In the earlier and final side views the red minus blue difference divided by luma rose from 0.275 to 0.456 at the lower join. The neighbouring photographic edge measured 0.505. The upper join remains brighter and cooler. The shaded field still has fewer short chipped planes and longer grooves than the photography.

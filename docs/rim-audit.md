# The pointed skyline south of the fold

**The shelf is real. The deep cuts between its apparent spires are exaggerated by the height grid.** At the right-hand wall in the [original south-facing view](screenshots/fish-creek-south.jpg), the survey records rock about 16 m above the wash and ground almost directly below. A grid with one elevation per horizontal position cannot retain both.

## Evidence at wall5

The lip runs roughly from world X,Z (32682.93, −1211.65) to (32688.63, −1219.25). In a 9.5 m strip extending 0.50 m inward and 0.65 m outward, the [raw survey](point-cloud.md) contains 131 ground-classified returns above 148 m. Every half-metre along that strip contains at least three returns at or above 151 m. Of those 131 upper returns, 40 have a ground return below 136 m within 15 cm horizontally. One example places the upper return at (32686.97, 151.59, −1217.11) and the lower at (32686.96, 135.54, −1217.10) on different flight lines.

The original USGS 0.5 m raster sampled bilinearly at the upper returns falls a median 2.11 m below them. The [four-pixel average](../scripts/gorge.py) used to place heights on game vertices increases that median to 2.94 m. The counts falling more than 3 m short are 46 and 64 respectively. These measure the lost shelf height, not a general error in the survey or the driveable floor.

The orbit in the 1726 × 1121 image was estimated by fitting the original grid to the visible skyline from the [wall5 start](../src/inspection.js). The table gives image rows measured downward from the top. The grid calculation uses bilinear heights alone, before shading and small geometric corrections.

| Image column | Original screenshot row | Grid row | Ground returns within ±6 columns | Projected rows |
| ---: | ---: | ---: | ---: | ---: |
| 690 | 204 | 206 | 9 | 170–205 |
| 714 | 250 | 244 | 11 | 124–184 |
| 740 | 149 | 152 | 12 | 109–140 |

At column 714 all eleven returns project well above the cut, including observations from source IDs 163, 164 and 165. Camera registration is approximate. The overlapping layers and continuity test above use only world coordinates.

## Nearby candidates for the same problem

Within world X 32470–32860 and Z −1460 to −1010, 615,634 class 2 points yield 793 pairs separated by at most 20 cm in plan and more than 6 m vertically. These are the five largest groups, linked by upper points within 1.55 m in 3D. The bounds cover the upper observations only. Pairs can share points.

| Pairs | X range | Z range | Upper Y range | Median lower Y |
| ---: | --- | --- | --- | ---: |
| 239 | 32672.79–32689.88 | −1221.66 to −1206.53 | 148.07–152.00 | 135.53 |
| 136 | 32572.70–32587.66 | −1123.89 to −1114.98 | 151.41–158.24 | 136.96 |
| 112 | 32676.71–32684.13 | −1227.74 to −1221.61 | 173.54–175.95 | 160.93 |
| 109 | 32601.12–32612.84 | −1140.99 to −1132.71 | 158.17–161.09 | 136.51 |
| 38 | 32588.36–32592.18 | −1127.21 to −1124.14 | 155.78–158.34 | 136.80 |

These groups flag conflicts in a single-height surface. They cannot determine the exact shape of a hidden underside. Recover the continuous upper edge from multiple nearby high observations and retain the floor as a separate surface where the two overlap. Extending the upper heights into the driving surface would narrow the wash.

## Repeat the check

Run `python -B scripts/rim-audit.py
python -B scripts/side-audit.py` at the repository root with laspy, lazrs, NumPy, SciPy and rasterio. The [read-only script](../scripts/rim-audit.py) uses the cached D24 tile `11SNS582651` in both LPC LAZ and OPR TIFF formats and `public/land/gorge2.bin`. It performs no downloads. These baseline figures describe the original grid with SHA-256 `dcb1e449e6c071d1157717b50a6e396f86caa63f9a55499797e520965a88194a`. The same script checks the newer upper mesh and patched floor separately.

## Separating the shelf from the wash

[Before reconstruction](screenshots/fish-creek-south.jpg) · [Same camera with the two layers](screenshots/southern-shelf.jpg) · [Approach in motion](screenshots/shelf-drive.jpg)

The [generator](../scripts/shelves.py) examines eight USGS D24 LAZ tiles. For the production grouping it links pairs by plan distance and both elevations, so two levels stacked over each other stay separate. Four groups contain at least 60 pairs. They yield four additional rock surfaces and three corrections to the wash. The uppermost group has a sloping tier under it that was left alone. The browser requests one 4,182,166 byte file within 850 m of the area.

- The 1,026 floor corrections are conservative cuts on the half-metre grid. Estimate a lower level from nearby ground points, allow 10 cm above the fitted floor, close small gaps and fade with distance from evidence. Transfer these values to the GPU and the wheel and camera queries only after validating the entire supplemental file.
- Estimate the top separately, rejecting outliers in the vertical direction. A volumetric grid with twelve cells per metre fills the unobserved recess. Joining the plan of the lip to the cliff before closing small gaps prevents a thin hanging slab. [Side returns and local rock profiles](side-fit.md) guide the shape below the rim. Isolated pieces are discarded. The triangles are simplified and packed to the nearest millimetre. The final file holds 305,440 triangles. The survey does not resolve the shape of the underside or the individual fractures.
- Trace 48 directions per sample in four 96³ volumes. Save both coverage and the horizontal direction of the blocked sky, so a face looking out into the wash stays lit. The [terrain shader](../src/clipmap.js) samples this field in world space. The headlamps still illuminate the shaded recess. The [camera](../src/shelves.js) checks nearby triangles in 3D and can pass beneath the lip.

### Fit to the source points

The 9.5 m strip defined above was checked by intersecting the packed mesh with vertical rays and sampling the patched floor. These are residuals against the observations used to build the reconstruction. They do not establish absolute accuracy at other sites. The small render-time surface offsets are excluded.

| Layer | Points | Median absolute error before | Median after | 90th percentile after | Largest after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rim above 148 m | 131 | 2.944 m | 0.035 m | 0.744 m | 1.809 m |
| Floor below 136 m | 33 | 11.053 m | 0.100 m | 0.117 m | 0.145 m |

With the [point cloud inputs](point-cloud.md), scikit-image and fast-simplification 0.2.0 installed, run these commands from the project root. The audit also needs the matching 582651 OPR tile under `.cache`. Generated point caches must be refreshed when the route or filter changes.

```powershell
python scripts/wash-volume.py --extract-only
python scripts/shelves.py --output public/land/cliffs/shelves.bin
python -B scripts/rim-audit.py
node --test tests/shelves.test.js
```

The local development views are `?check=wall5` on approach and `?check=lip` nearby. The ordinary game still opens at the photographed anticline.

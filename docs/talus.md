# Scree fan across Fish Creek

**The broad fan is present in the terrain. The missing relief is concentrated in blocks, rough ledges and clusters of smaller stones.** The [reconstruction](../scripts/talus.py) adds those surfaces while retaining the existing wash and slope. The clearest examples are the tan slab near the crest, an isolated dark block halfway down and the broken ledge near the foot.

## Locating the fan

In the April 26, 2025 archive photograph DSC_3921, the fan sits between the [dark western shoulder](west-bend.md) on the left and the [red tower](tower-check.md) on the right. Its crest is roughly 290 m from the camera and its lower ledge about 200 m away. This is beyond the normal range for nearby gravel. The tilted slab in the foreground is [a separate feature](slab-survey.md).

The [camera](../src/tower.js) looks from (32613.874, 133.700, −1392.599) in scene metres. Use the aligned bearing of 341.227°, roll 1.738°, tilt 13.880° and focal length 507.513 pixels at 600 × 400. The upper slab illustrates why individual laser observations matter. A ray through image point (228, 239) intersects the packed terrain around (32474, 184, −1670). The nearest projecting rock in the [D24 acquisition](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz) intercepts the same area of the photograph more than 20 m closer to the camera.

## Six measured exposures

These are the high parts of connected observations more than 64 cm above the packed terrain. Photo coordinates are medians of the projected returns. X and Z locate the centre of the central 92% of the footprint along its two principal axes. Y is the interpolated mesh elevation there. Angles run from +X toward +Z, modulo 180°. Height is the 95th percentile of individual vertical offsets above the underlying grid. Counts are single returns in strips 163, 164 and 165 respectively.

| Exposure | Photo x, y | Scene X, Y, Z (m) | Length × width (m) | Angle | Height (m) | Counts |
| --- | --- | --- | --- | ---: | ---: | --- |
| Upper slab | 226, 238 | 32483.47, 180.94, −1648.14 | 4.5 × 1.0 | 125° | 2.81 | 20 / 26 / 26 |
| Lower part of crest | 234, 245 | 32491.38, 175.44, −1642.92 | 4.4 × 3.0 | 158° | 2.29 | 57 / 75 / 91 |
| Mid-slope block | 213, 256 | 32499.90, 164.16, −1604.22 | 2.8 × 1.5 | 30° | 1.82 | 24 / 24 / 26 |
| Small exposed block | 244, 273 | 32521.87, 155.09, −1592.01 | 1.3 × 0.8 | 20° | 1.09 | 7 / 12 / 8 |
| Lower ledge | 258, 294 | 32534.93, 146.35, −1578.52 | 7.3 × 2.6 | 131° | 3.14 | 75 / 94 / 98 |
| Adjacent ledge | 239, 294 | 32529.02, 144.85, −1573.48 | 5.4 × 2.1 | 150° | 2.80 | 44 / 58 / 68 |

The high footprints can include several adjoining stones or intact bedrock. The 7.3 m ledge contains a short steep drop. Near its middle, single returns span approximately Y 142.9–146.0 m within a 30 cm band across the lip and 1.24 m along it. A single-valued height field can capture the break but cannot resolve a hidden underside.

## Survey fit

The search window covers 4,102.5 m². The 60,223 non-withheld single returns in classes 1 and 2 stand a median of 7 cm above the packed 0.5 m grid, with a 90th percentile of 53 cm. The following steps recover the larger departures.

1. Select 8,154 points more than 40 cm above the grid. Connect neighbours within 48 cm in 3D. Retain groups with at least 10 points, at least three over 64 cm, and at least half with a point from a different strip within 40 cm. This leaves **87 groups with 6,617 upper observations**, of which 6,356 repeat across strips. The six examples above use a tighter 47 cm connection radius to isolate their high cores.
2. Fit the selected upper points together with neighbouring returns up to 40 cm above the base. Use a 14.6 cm grid with small deterministic offsets, 16 nearby samples and 15.5 cm radial weighting. The lower samples control how sharply the flanks return to the bank. A modest upward correction preserves the upper shoulder where a column contains several elevations.
3. Turn unsupported edges into the underlying surface. The minimum cover at open edge vertices and midpoints is 44 cm. Approximately 682 m² of the footprint rises more than 10 cm above the grid, measured at triangle vertices and averaged per face. The nearest mesh vertex is 24.42 m in plan from the [mapped trail centreline](../src/roads.json).
4. Bake short-range shadowing into the cavity byte at each vertex. The [version 7 file](../public/land/cliffs/talus.bin) has one block with 57,059 vertices and 106,256 triangles. It uses 2 mm signed position offsets from (32500, 165, −1614), unsigned 16-bit indices and no shelter texture. Its zlib-compressed size is 718,282 bytes. The [wheel-height lookup](../src/ledge-height.js) evaluates the same triangles as the renderer. Sampling every triangle centroid through that lookup produced zero misses.

## Validation and limits

The median distance from a retained high-core point to its nearest mesh vertex is 7.6 cm, with a 90th percentile of 12.4 cm. The stricter test below removes one flight strip, repeats group selection and reconstruction from the two remaining strips, and measures distances to the omitted high-core observations. This tests whether the shape persists when coverage thins. All strips share one acquisition, the same base grid and the same evaluation region selected from the complete fit.

| Omitted strip | High observations | Median (cm) | 90th percentile (cm) | Within 25 cm |
| --- | ---: | ---: | ---: | ---: |
| 163 | 1,197 | 9.2 | 25.7 | 89.6% |
| 164 | 1,551 | 8.9 | 22.8 | 90.9% |
| 165 | 1,774 | 9.4 | 36.6 | 85.3% |

Strip 165 contributes the most high observations. Removing it leaves 319 test points without a retained neighbour within 40 cm in plan. For the remaining 1,455 the 90th percentile is 17.2 cm. Isolated smaller forms carry greater uncertainty. Some unclassified observations can represent vegetation. The selection rules do not identify the rock type or the age of any deposit.

## Extending loose debris to other slopes

The following are placement recommendations for [the procedural debris system](../src/desert.js). Keep the measured surfaces fixed.

- At the fan, central differences over ±2 m give terrain slopes of 21°, 29° and 36° at the 10th, 50th and 90th percentiles of sampled positions. Start a slope mask near 17°, give greatest weight around 25–34° and taper above 40°. A squared gradient needs thresholds of `tan(angle)²`. Reject paved ground, road shoulders, open wash floors and the tops of isolated ridges.
- Reuse the 16 m world tiles. Compute downhill direction once per 4 m cell, checking that the ground continues upward behind the prospective deposit. Populate irregular downslope streaks. Vary width, leave bare seams, and use a stable seed derived from the cell coordinates. Give each fragment one owner tile by its final centre and inspect neighbouring cells at tile boundaries.
- Reserve long-range geometry for the largest blocks. At 300 m a metre spans under two pixels in the 600-pixel photograph. A practical starting budget is to retain only metre-scale blocks at that range, add 30–80 cm fragments inside roughly 140 m and use the existing near layer for small cobbles. Exclude reconstructed footprints from the large-block pass. Seat any finer debris against the highest supported surface.

## Reproduce

With the [local D24 LAZ](point-cloud.md) and `public/land/gorge1.bin` present, run `python -B scripts/talus.py` from the project root to generate `.cache/talus.bin`. Dependencies are NumPy, SciPy and laspy with a LAZ reader. Use `python -B scripts/talus.py --check -o public/land/cliffs/talus.bin` to run the strip tests and compare the decompressed shipped mesh against an in-memory rebuild. The check leaves the game data unchanged. The original photos can stay in the local archive.

# Three missing faces along Fish Creek

**Build the tower opposite the starting fold first.** The archive photograph and the original laser returns agree on its silhouette. The strongest sites for close driving are north of Elephant Trees and on the west bank farther south.

All coordinates are scene metres. The X and Z ranges bound the conservative screen for missing rock. Y gives the median lower surface and the central 80% of upper returns. The counts are upper returns, those repeated in another flight strip, then those passing the full floor and sight-line test below.

| Priority | X | Z | Lower Y | Upper Y | Upper / repeated / full | Nearby trail X, Z and look bearing |
| --- | --- | --- | ---: | --- | ---: | --- |
| 1. East tower | 32598.8–32607.4 | −1452.7 to −1444.3 | 132.4 | 141.6–162.1 | 527 / 390 / 135 | 32579.6, −1431.1 at 54° |
| 2. Elephant Trees north | 32894.8–32901.1 | −2616.2 to −2595.2 | 117.0 | 123.4–127.8 | 1014 / 990 / 421 | 32881.5, −2603.2 at 78° |
| 3. West bank | 32712.7–32719.9 | −2139.8 to −2096.4 | 123.6 | 132.1–144.2 | 1899 / 1403 / 393 | 32732.0, −2115.8 at 289° |

## Reconstruct the photographed tower

Use `2025/2025-04-26 Anza Borrego/jpg/DSC_3918.JPG` in the local photography archive. In a 600 × 400 view, look at columns 260–335. A tooth rises about 1.5–2 m above neighbouring ledges. Below it, alternate thick projecting blocks with thin seams. The centre cleft widens into a broken recess. The lower wall has a smoother inclined band cut by near-vertical joints. Preserve the narrow skyline notch on the left. Keep this face separate from the [fold on the opposite bank](anticline.md).

| Camera check | Value |
| --- | --- |
| Eye X, Y, Z | 32612.04, 133.78, −1391.54, about 2.1 m above the packed terrain |
| Bearing clockwise from grid north, pitch, roll | 353.15°, 14.37° up, 1.00° with camera right tipped upward |
| Projection | 3:2, centred, focal length 495.06 px at 600 × 400, vertical field of view 44.0° |
| Tooth X, Y, Z | 32604.29, 163.53, −1446.68 or UTM 11N 582604.29 E, 3651446.68 N |
| Suggested survey window | X 32595–32612, Z −1465 to −1440, Y 132–166 in [D24 tile 11SNS582651](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz) |

The camera estimate starts from a local search near the fold. Fit 22 skyline samples away from the tower and check 20 interleaved samples. The median angular error there is 0.054°, with 90% within 0.163°. The grid falls **9.72°, 5.33° and 2.95° below the photo** at columns 270, 280 and 290. At X 32602.67, Z −1445.61 a return at Y 161.75 projects near (278, 88), while the grid at that location gives Y 132.4. The tip projects near (293, 79), close to the observed (295, 77). At column 320 the grid and upper returns already agree. Retain the low wash and connect the added rock to the existing ridge on the right.

For stereo, pair 3918 with **3921**. Use 3922 as a check. The latter two camera centres are only about 14 cm apart.

| Frame | Eye X, Y, Z | Bearing, roll, pitch | Focal px | Baseline from 3918 | Tower ties and median error |
| --- | --- | --- | ---: | ---: | --- |
| DSC_3921 | 32614.106, 133.622, −1392.599 | 341.227°, 1.738°, 13.880° | 507.51 | 2.33 m | 253 at 0.32 px |
| DSC_3922 | 32614.189, 133.633, −1392.487 | 348.047°, 2.355°, 14.883° | 404.01 | 2.35 m | 182 at 0.46 px |

The fit traces matched image features from 3918 into the terrain, estimates orientation on the distant ridge, then fits each camera using that ridge and the near wall to the right. The error checks held-out matches on the tower against projected terrain positions at 600 × 400. The small baseline limits depth accuracy. The poses are starting estimates. The underside and the absolute camera height remain uncertain.

## Two closer passes

- **Elephant Trees north.** Keep the 61 m separation from the current [east mesh](elephant.md). At Z −2604 the road-facing X increases from 32895.2 at Y 121 to 32901.2 at Y 129. Form a low gravel-rich nose with a retreating upper edge.
- **West bank.** At Z −2112 the face projects to X 32719.9 at Y 131, then recedes to 32713.1 at Y 145. Vary that profile along the 43 m section. The next large cluster at Z −2196 sits above a **raised bench at Y 135.3**, about 14 m above the route. Keep its base separate.

The [located bluff in IMG_7193](elephant-photos.md) provides a texture reference. The 1.2 m plane-fit test gives median roughness of 7.3 cm for the bluff and north patch and 7.2 cm for the west bank. Neither target has a confirmed close photograph. Median [NAIP](terrain.md) RGB over distinct metre cells in the table order is (182,169,137), (176,168,150) and (193,181,159). These mix slope, lighting and exposed tops.

## Repeat the screen

Run [`python -B scripts/next-faces.py`](../scripts/next-faces.py) with the eight [USGS inputs](point-cloud.md), packed game assets, NumPy, SciPy, laspy, lazrs and Pillow. Use `--photo` for the camera fit and projected raw returns, or `--profiles` for roughness and the 8th or 92nd percentile X in 3.4 m by 2 m sections from the existing cliff caches. Only `--stereo "path/to/jpg"` reads the three local photos and requires OpenCV. The script writes no files.

The [earlier screen](outcrop-sites.md) favoured overlap with wash-level points. This pass also detects higher benches. Exclude the fold and expanded bounds of all nine packed meshes. Require returns more than 2.2 m above the grid and 65 cm clear of nearby bilinear terrain. Group at least 120 returns within each tile. A full match requires another strip within 60 cm in 3D, four low hits within 82 cm horizontally with the closest within 20 cm, two lower strips, a ground hit, less than 42 cm low relief, more than 3.6 m separation and a clear terrain sight line from the route. Multiple returns can share support. Counts exclude shader offsets and favour well-scanned areas.

Within 20 m of the route, the next contenders are `wall2` at (33161, −2958) with 111 full matches and the southern shelf gap at (32637, −1162) with 76. The new tower takes priority despite its 27 m route distance because its missing profile is visible in the photograph.

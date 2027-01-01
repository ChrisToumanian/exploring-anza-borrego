# West bank at the tower bend

The straight edge near (210, 640) in [the approach view](screenshots/tower-approach.jpg) hides a projecting shoulder of dark, fractured rock. Its middle stands about **40 screen pixels** beyond the packed terrain in this view. The [photographed fold](../src/fold-data.js) ends near Z −1435. Its rightmost masked sample projects to x −221, outside the screenshot. The separate `west.bin` patch is much farther north, near Z −2120.

## Locating the edge

Start at the stationary `?check=tower` view from (32606.4, −1404.8). The chase eye is approximately (32607.96, 132.79, −1395.12) at 1726 × 1121 with a 54° vertical field of view. Scene distances are metres, with X east, Y elevation and Z south. The [probe](../scripts/west-bend.py) freezes that camera to match the original capture.

At row 640 the ray through x 200 first meets the gridded near wall at (32565.23, 138.93, −1459.89). By x 210 it first meets the far side at (32518.02, 145.89, −1533.48). The foreground edge stays almost vertical across nine metres of relief. The [D24 laser returns](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz) extend farther right through the middle of the face.

| Screen row | Last foreground grid column | Rightmost single return within 12 rows | Return Y (m) |
| ---: | ---: | ---: | ---: |
| 450 | 186 | 198.9 | 149.76 |
| 500 | 202 | 220.6 | 146.90 |
| 550 | 204 | 231.3 | 145.01 |
| 600 | 204 | 240.7 | 140.70 |
| 640 | 203 | 244.4 | 139.62 |
| 675 | 202 | 218.9 | 136.14 |
| 700 | 202 | 214.7 | 136.20 |
| 725 | 202 | 211.9 | 134.41 |
| 740 | 203 | 205.9 | 133.05 |

The grid test samples 0.5 m terrain by bilinear interpolation at 2 cm ray steps, stopping at 96 m of forward depth for the near bank. Shader smoothing, detail displacement, adaptive triangulation and rounding can shift the rendered edge by several pixels. The laser columns describe the envelope of sampled points across a narrow band of rows. They do not guarantee continuous coverage along that edge.

## What the survey supports

The local search spans X 32550–32572 and Z −1478 to −1444. Restricting the search to screen x > 211 and rows 420–743 gives 214 non-withheld class 1 or 2 hits. **147 are single returns**, all class 1, including 14 from flight strip 164 and 133 from 165. They span X 32562.80–32568.14, Y 134.41–147.53 and Z −1465.46 to −1457.32. Of those 147, 56 have a single return from another strip within 60 cm in 3D. Neighbor searches include the adjoining wall beyond the screen window. Repetition here is within one acquisition.

Use a local origin of (32566, −1459) in X/Z. Increasing station follows (0.6, 0.8) towards the anticline. Positive depth follows (0.8, −0.6) out towards the wash. The measured window covers stations −7.09 to +2.37 m and depths −0.31 to +2.07 m. The depth origin is an arbitrary reference plane. A peak depth of 2.07 m describes the outer profile relative to that plane.

| Elevation (m) | Singles | Repeated | Maximum depth (m) | X, Y, Z of furthest return |
| --- | ---: | ---: | ---: | --- |
| 134–137 | 10 | 1 | 1.33 | 32563.21, 136.20, −1464.93 |
| 137–140 | 19 | 0 | 2.07 | 32567.33, 139.07, −1460.68 |
| 140–142 | 42 | 20 | 1.84 | 32568.13, 140.02, −1459.23 |
| 142–145 | 30 | 1 | 1.55 | 32566.67, 142.58, −1460.69 |
| 145–148 | 46 | 34 | 1.15 | 32565.74, 145.01, −1461.26 |

The lower profile is less certain. Of the 147 upper hits, 82 have a low return within 20 cm in plan and four within 82 cm with a vertical spread no greater than 42 cm. Each upper hit stands more than 3.6 m above the local median of those four observations. The low samples all come from strip 165 and have median Y **130.66 m**. Eighty-one of the 82 groups contain a class 2 low point and 21 also have repeated upper support. The nearest upper single return lies 1.67 m in plan from the [mapped road centerline](../src/roads.json). This is a horizontal offset. The survey leaves the actual underside and the passage height uncertain.

## Photographs and reconstruction

The April 26, 2025 archive frames show the left wall against a lighter, densely bedded slope. Use the [aligned tower cameras](tower-check.md) at 600 × 400. The table gives the projected bounding rectangles of the 147 points and the average absolute horizontal offset from a hand trace of the rock edge. The traces use 10-pixel row intervals starting at y 230, ending at 310 for DSC_3918 and DSC_3921 and 290 for DSC_3922. The survey edge uses the rightmost single return within five rows. For this comparison the grid edge comes from projecting the triangles in a local window.

| Local frame | Columns | Rows | Grid error (px) | Laser error (px) |
| --- | ---: | ---: | ---: | ---: |
| DSC_3918 | 41–56 | 227–318 | 16.76 | 5.26 |
| DSC_3921 | 143–155 | 229–316 | 14.55 | 5.43 |
| DSC_3922 | 117–128 | 224–296 | 12.87 | 4.29 |

DSC_3921 gives a clear reference at columns 95–195 and rows 175–340. Broad angular grey-brown blocks sit above a narrow rust-colored ledge. A dark recess below the ledge gives way to another irregular bulge and an inward-tapering foot. These are shaded colors. The camera fits were calibrated across the wash, and two of the three viewpoints are nearly coincident. Allow for pose, lens and tracing error near the frame edge. The photo offsets favor a fuller silhouette, with little justification for fitting every pixel.

Fit a separate curved surface to the measured side and upper returns, with the fullest projection near Y 139–141. Blend into the adjacent wall beyond the survey window. Turn the lower lip back towards the bank below Y 136 and retain the existing wash floor. Treat the hidden underside as an interpolation. Avoid filling the space down to the road or extending the fold texture across the gap.

## Reproduce

With the [local D24 tile](point-cloud.md) under `.cache`, the packed gorge and fold data present, run `python -B scripts/west-bend.py`. The script reads the original LAZ directly and requires NumPy, SciPy and laspy with a LAZ backend. The photo traces are numeric samples so the original archive can stay local.

An optional mesh argument such as `python -B scripts/west-bend.py .cache/nose.bin` adds the silhouette of one version 6 shelf with an unchanged floor, raw or zlib-compressed. The probe reports the outermost of the terrain and candidate triangle edges at each row, plus signed differences from the photographs. Positive differences project to the right of the hand trace.

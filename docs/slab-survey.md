# Tilted slab in the wash

**The laser survey supports a solid obstacle near X 32601, Z −1427.5.** Its highest return is at (32601.89, 134.54, −1426.86), about 2.87 m above the packed terrain there. The upper edge rises to a rounded flange on the right as seen from the [tower camera](tower-check.md). A second, lower platform extends west toward the driving line.

## Location and footprint

The reference centre is 582601 E, 3651427.5 N in UTM zone 11N. The nearest point on [Fish Creek Wash](../src/roads.json) is at X 32589.39, Z −1418.18, 14.89 m from this centre. Distances below are from the closest retained return to a mapped road segment. The ground contact can extend farther.

| Feature and height above terrain | X range | Z range | Peak Y | Closest to line | Returns |
| --- | --- | --- | ---: | ---: | ---: |
| Main slab above 0.90 m | 32598.35–32603.08 | −1430.60 to −1425.36 | 134.54 | 12.49 m | 290 |
| Low platform above 0.60 m | 32594.73–32598.51 | −1426.78 to −1424.61 | 132.69 | 8.86 m | 102 |

Above 1.46 m the main slab has 191 unclassified returns. Of those, 179 are single returns and 184 have a neighbour from another strip within 40 cm in 3D. The three strip maxima are Y 134.54, 134.50 and 134.52. Agreement across strips supports a persistent rock surface. These observations come from one [USGS D24 acquisition](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz). The classification alone cannot identify rock.

## Cross sections

Measure horizontal offsets from (32601, −1427.5). Project the offset onto (0.96, −0.28) to get `u` to the right along the slab, and (0.28, 0.96) to get `d` towards the camera. The main mass above 0.9 m spans **4.61 m across and 4.88 m in depth** in these axes. It narrows considerably at the left end. The right flange peaks near `u = 0.68, d = 0.86`. The low platform lies on the other side of `u = −3`.

The following planes describe parts of the 241 returns over 1.2 m above the grid. They guide the broad wedge shape. Keep the flange, eroded edges and unknown lower contact separate from the plane fits.

| Region | Fitted elevation Y in metres | Returns | Median vertical residual |
| --- | --- | ---: | ---: |
| Back, u < 0.1 and d < −0.6 | 134.037 + 0.439u + 0.532d | 45 | 4.0 cm |
| Top, u < 0.05 and −0.5 < d < 0.85 | 133.858 + 0.399u + 0.216d | 49 | 3.5 cm |
| Front, −2 < u < 0.2 and d > 0.9 | 134.194 + 0.207u − 0.510d | 21 | 4.0 cm |

## Photographic evidence

The four local frames are in the April 26, 2025 Anza Borrego JPEG folder. In DSC_3917, the 70 mm close-up, inspect columns 295–450 and rows 183–294 at 600 × 400. Five prominent seams lean **34–37° from vertical**, with their upper ends to the left. A dark split separates the right flange from the finer central laminations. The flange has a small notch along its rounded crown. Two stronger grooves mark the left end. At roughly 36 m range the apparent width of the flange across the grain is about 0.75–0.9 m. The visible dark seam is about 5–10 cm wide. These are projected sizes and do not determine the depth of the crack.

Median sRGB samples of the main face, bright cap and shaded side are (127,121,107), (158,155,148) and (71,63,51) in DSC_3917. The corresponding patches in DSC_3918 give (97,87,74), (121,113,102) and (75,65,53). Favour muted buff and grey-brown with smoother worn edges. Exposure, lighting and camera processing affect these values.

Eleven hand-marked features in DSC_3918, 3921 and 3922 triangulate to a slab about 4.6 m wide and 2.2 m tall **above the foreground gravel**. Their median reprojection discrepancy is 0.35 pixels at 600 × 400. The estimated crest at (32601.89, 135.21, −1428.17) lies 0.67 m higher and 1.31 m farther north than the highest laser return. In DSC_3918 that return projects near (219,316), while the visible crest is near (224,307). The other two photographs show a similar offset. Their camera centres are close together, the fits target the more distant tower, and apparent silhouette points can shift with the viewpoint. Use the repeated laser surface to position the slab and the photographs to shape the detail.

## Repeat the check

Run [`python -B scripts/slab-survey.py`](../scripts/slab-survey.py) with NumPy and SciPy. It uses the packed gorge grids, the aligned tower cameras, and the D24 tile above under its original filename in `.cache`. A local `tower-full.npy` cache is accepted when present. Reading the LAZ directly requires laspy and lazrs. Both inputs give the same survey results. Add `--colours "path/to/jpg"` with Pillow to repeat the RGB sampling. The script writes no files.

## The playable surface

[Drive beside the blocks](http://127.0.0.1:5178/?check=slab) or [approach from the gravel bar](http://127.0.0.1:5178/?check=tower). The normal starting view remains at the fold.

![Local Chrome capture beside the inclined beds](screenshots/tilted-slab.jpg)

[The reconstruction](../src/slab.js) intersects rounded planes at the measured slopes and raises the resistant cap above its tilted seam. A second set of planes makes the low western platform. Only these two blocks use this profile. A 4 cm sampling grid carries the contacts of both. The same triangle diagonal and vertex elevations drive the tires, body probes and camera. The 64,204 triangles are generated locally. The underlying elevation and surrounding route are unchanged.

Use `python -B scripts/slab-survey.py --check-runtime` to compare actual rendered triangles to the returns used during fitting. The main block has a median absolute vertical residual of 5.2 cm over 241 high points, with 90% within 18.8 cm. On the western ledge these figures are 5.9 cm and 12.8 cm over 102 points. These are fit residuals on selected upper surfaces. The shape below the gravel, fine grooves and depth of the split are estimates. The fitted cap is a single surface with a recessed seam. It has no hollow space inside that seam.

Run `node scripts/slab-material.mjs "path/to/DSC_3917.JPG"` with the original local 6048 × 4032 photograph to reproduce the 88,714 byte relief map. The compiler suppresses low frequencies and feathers the mask inside the outline. The game uses the remaining contrast for sandstone texture and surface gradients on the camera-facing side. Grain continues around the edges, with lighting from the same sky, sun and headlamps as the vehicle. No original photograph or EXIF data ships in the map.

The [gravel bar](desert.md) uses a change of grain and a procedural deposit of smaller fragments in the foreground. The distribution follows the photographs. Individual gravel positions are generated.

# East tower silhouette check

The [three camera fits](next-faces.md) look north towards the pointed ledge across the wash from the starting fold. In the two views held back from fitting the outline, the reconstructed tower brings the leading edge **within one pixel** of each photograph after camera alignment. The largest vertical errors remain on the near-vertical left edge, where a small horizontal shift changes the first visible row substantially.

## Measurements

These checks compare the unchanged 0.5 m terrain with the same terrain plus the [109,047-triangle tower](../public/land/cliffs/tower.bin). Each pair is **terrain → combined**, in pixels at 600 × 400. The contour measure includes both directions between the photograph and model.

### Original cameras

| Frame | Columns | Mean absolute row error | 90th percentile contour distance | Left edge offset | Raw D24 edge offset |
| --- | --- | ---: | ---: | ---: | ---: |
| DSC_3918 | 261–313 | 29.89 → 5.55 | 17.61 → 2.64 | +14.56 → −2.20 | −1.84 |
| DSC_3921 | 342–394 | 38.24 → 7.30 | 18.82 → 2.92 | +16.69 → −2.82 | −2.42 |
| DSC_3922 | 288–330 | 27.83 → 5.06 | 15.06 → 1.95 | +13.08 → −1.91 | −1.83 |

The tip appears three pixels left of the photographed peak and about 1.5 pixels lower. The [laser survey](point-cloud.md) itself extends roughly two pixels left of the photographed edge.

### Aligned cameras

The [tower builder](../scripts/tower.py) used the DSC_3918 silhouette to calibrate camera X and Y against raw D24 returns and limit the cap where the laser survey gave weak support. `--aligned` moves **all three eyes** 23.2 cm west and 7.8 cm up, keeping orientation fixed. The corrected DSC_3918 eye is (32611.8079, 133.8558, −1391.5413). DSC_3921 and DSC_3922 test how this correction and the outline transfer. All three photos informed [bed angles](../scripts/tower-beds.py), so the second pair is only a holdout for the silhouette.

| Frame | Mean absolute row error | 90th percentile contour distance | Left edge offset | Raw D24 edge offset |
| --- | ---: | ---: | ---: | ---: |
| DSC_3918 | 33.21 → 2.16 | 19.43 → 1.91 | +16.13 → −0.27 | −0.01 |
| DSC_3921 | 42.34 → 3.33 | 20.67 → 2.02 | +18.68 → −0.82 | −0.53 |
| DSC_3922 | 30.87 → 2.50 | 16.51 → 1.61 | +14.77 → −0.62 | −0.35 |

The correction puts the raw edge within 0.53 pixels in all three images. The tip remains 1–2 pixels left and about two pixels low. Its right flank projects up to seven pixels above the photographed notch in DSC_3918. At column 290 in DSC_3922 the model is 45 rows above the measured edge. Moving the blue threshold shifts one column by 43 rows in that view, so the contour distance gives a better sense of the visible discrepancy there.

## Reproduce

From the project root, use Python with NumPy and SciPy. The [checker](../scripts/tower-check.py) stores short lists of edge rows and fixed camera parameters. It reads no photographs and writes no files.

```sh
python -B scripts/tower-check.py
python -B scripts/tower-check.py --aligned
python -B scripts/tower-check.py .cache/tower.bin --detail
python -B scripts/tower-check.py --survey --aligned
```

The default is `public/land/cliffs/tower.bin`. If the requested file is absent, the terrain baseline still runs. A candidate must use the version 6 format, one mesh, two-millimetre steps and no floor changes. The optional survey check needs laspy, lazrs and the [original D24 tile](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz) in `.cache`.

## Reading the results

- The reference is the first row with blue below 160 in each column of the three upright, resized archive JPEGs. Changing that threshold to 135 or 185 moved rows by an average of at most 1.21 pixels per view. One column beside the steep edge moved by 43 pixels.
- The baseline projects the packed elevation posts using the [terrain grid diagonal](../src/clipmap.js). The second pass projects front-facing tower triangles. At each image column the highest intersection with any projected edge wins. Positive row errors measure missing rock. Negative errors indicate excess rock. The two area totals sum these differences separately in square pixels.
- The contour test samples both outlines at intervals no larger than a quarter pixel. For each sample inside the scored interval, find the nearest point on the other outline, including its margins. This handles steep edges more consistently than comparing only vertical distances.
- The left edge is the first crossing halfway between the reference row at the start of the interval and the top of the tooth. Positive offsets point right. The raw check compares the leftmost projected single return above this row, restricted to non-withheld classes 1 and 2 in the [tower window](next-faces.md).

The fixed poses and neighbouring columns share errors. Two cameras are only about 14 cm apart. This checks the outer profile at survey resolution. It cannot verify the hidden underside, texture, vehicle clearance or changes from runtime terrain simplification, shading and vertex displacement.

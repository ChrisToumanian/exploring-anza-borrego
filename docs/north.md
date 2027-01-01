# North bend of Split Mountain Gorge

![Green Defender beneath the west wall](screenshots/west-narrows-rock.jpg)

[Same view before reconstruction](screenshots/west-narrows-grid.jpg) · [Survey tests](north-audit.md) · [Geology, archive photographs and aerial colour](narrows-reference.md)

## Drive the three exposures

Use the local development server. The normal start stays beside the photographed fold. The stops below put the Defender on the wash at each of the new faces. Drag right and slightly up to see the projecting beds.

| Local start | What to look for |
| --- | --- |
| [West wall](http://127.0.0.1:5178/?check=narrows) | Rock rising about 90 m from the wash, with several tiers near the rim. |
| [Cap](http://127.0.0.1:5178/?check=cap) | A separate outcrop above a recess on the inside of the turn. |
| [Buttress](http://127.0.0.1:5178/?check=buttress) | A rounded nose that changes direction as it rises. |

The [archive study](narrows-reference.md) found a roughly 30° change in the direction of prominent edges between 119 and 135 m elevation at the buttress. The upper ledges appear nearly level along the face. These are different shapes from the [photographed fold](anticline.md) farther south. The nearest archive view has intervening rock in the way, so it could only guide general appearance.

## From survey to rock

The [builder](../scripts/north.py) starts with the original [USGS D24 laser returns for tile 11SNS582653](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582653.laz). The wash falls to about 101 m here. Earlier work on the normals used a cache that stops at 104 m. Reading those last few metres matters when estimating where the cliff meets the road.

1. Measure depth from a vertical plane facing each section of wall. Invert the half-metre ground survey along rays from the road for an initial estimate. Remove distant slopes, canopy returns and isolated hits. The bend, cap and west sections retain 8,785, 11,812 and 21,342 candidate observations.
2. Fit the residual depth at six scales with cubic splines, from 6.4 m to 20 cm. The weighted interpolation adapts [Lee, Wolberg and Shin's multilevel B-spline method](https://cg.postech.ac.kr/papers/scatteredData.pdf). Where several layers overlap in a side view, give the nearer cluster more weight. Early experiments clipped large errors and consequently missed the top of the cap. Retaining the full correction and reducing the weights of conflicting observations recovered the ledge.
3. In gaps, continue the surrounding curvature with a sparse solve on a half-metre grid. A weak penalty on slope restrains the surface over longer blind spans. A repeatable seed adds different widths of ledges, recesses and chipped seams. Their amplitude falls close to the measured rock. At the foot, the original grid can poke through as vertical stripes. Blend a shallow profile across those gaps using the surrounding cliff, weighted by slope, height and distance to laser hits.
4. Ease the ends of each surface under the ground, smooth the hidden upper margin and divide long triangles. Test the packed geometry against the underlying grid. Compute local contact shade and broader sky visibility from each reconstructed surface. All three sections use the same world-space rock material as the terrain. The lower surface used by the tires is unchanged.
5. The [loader](../src/shelves.js) reads one 3,963,219-byte file within 694 m. Its 316,705 triangles use 2 mm local coordinate increments to accommodate the height of the west wall. This is a storage precision. The collision camera checks actual triangles and the renderer uses one sky visibility texture at a time. The pack is outside the default start's loading radius. Nearby shrubs and stones now also take account of the [local horizon](desert.md).

## Limits and checks

The [independent reader](../scripts/north-audit.py) tested the road-facing surface at 3,106 locations with both upper and floor returns. The fit is within 25 cm for 2,933 of them. With one flight strip withheld, the median separation is 19.8 cm and the 90th percentile is 2.16 m. Upper west coverage relies heavily on one flight strip. Treat the hidden shapes, small ledges, underside and lower infill as estimates. Some vertical streaks and abrupt facets remain around the bases of the projections.

All 1,583 open edges are under the original surface by at least 62 cm before shader displacement. The closest added rock over a checked shoulder sample was 2.818 m above that point. The [driving tests](../tests/north.test.js) accelerate while revolving the camera at four stops. In Chrome, the matching west shots use the same 1726 × 1121 viewport and the same drag from the original stationary pose. The production preview was checked locally at the original fold with pause, resume and forward acceleration.

## Reproduce

Use the three checked-in gorge grids and the USGS LAZ linked above in `.cache`. The offline Python environment needs NumPy, SciPy, laspy with lazrs, scikit-image and fast-simplification. The archive analysis has its own [input notes](narrows-reference.md). The default output is a local candidate, separate from the game files.

```sh
python -B scripts/north.py
python -B scripts/north-audit.py .cache/north.bin --holdout
node --test tests/north.test.js tests/elephant.test.js
```

Remove the derived `.cache/north-raw.npy` before rebuilding if replacing the USGS source. The Node tests read the packaged binary in `public/land/cliffs`.

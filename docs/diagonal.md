# Following the contour on oblique walls

A steep section can rise in X and fall in Z. At the south plates, the same diagonal crossed both rises in nearly every triangle. Even two well-sampled axes produced long edges across the inclined beds.

The [adaptive mesh](../src/escarpment.js) compares the two diagonal rises on each half-metre DEM cell. It prefers the northwest-to-southeast split when this saves more than 35 cm across the whole cell. The threshold leaves weak cross slopes alone. The selection uses the survey in world coordinates. Vehicle heading, camera heading, speed and frame timing do not enter the choice.

Odd posts move northeast during a transition. A surviving fine quad and its parent share the same southwest corner. Keep the existing split when that corner lies on the parent 25 cm lattice. This preserves the original coarse triangulation at the outer fade. It also avoids a degenerate triangle when the west and south neighbours both omit a midpoint. At a square transition the existing corner rule still prevents a sliver due to rounding. The chosen direction is part of the cached mesh state, so a new terrain page can change diagonals at unchanged sample counts.

## CPU observations

The [coverage check](../scripts/cliff-support.mjs) projects the raw DEM into a 256 × 160 chase view and depth-tests the survey meshes. These percentages refer to visible steep DEM pixels within 24 m of the eye whose triangle spans more than 25 cm vertically.

| Pose | Original | Following the contour | Submitted triangles in both |
| --- | ---: | ---: | ---: |
| Wind Caves approach, `lower` | 72.3% | 27.8% | 207,884 |
| Wind Caves lip, `tip` | 47.7% | 30.0% | 247,336 |
| `platesSouth` | 81.2% | 26.3% | 211,108 |
| `platesWest` | 71.3% | 27.8% | 185,380 |
| `narrowsBank` | 41.0% | 18.4% | 330,240 |
| `sinNombre` | 13.3% | 10.5% | 248,716 |
| `sandstone` | 85.2% | 43.1% | 318,068 |

At `lower` and `platesSouth`, all the affected near pixels lay on cells whose slopes in X and Z had opposite signs. About 51% and 67% of those pixels respectively were inside 8.8 m of the driver along both horizontal axes, before any radial collapse. As a diagnostic, removing the radial collapse while keeping the original split gave 71.1% at `lower`, 40.8% at `tip` and 80.6% at `platesSouth`. The lip at `tip` remains more sensitive to distance.

The sample positions, height queries, submitted counts and 860,000-triangle reservation stay fixed. A shorter diagonal improves the interpolation between existing elevations. The coverage statistic measures an edge span and cannot establish the final visual appearance of any individual rock. The simulation also omits lighting, vehicle occlusion and the final procedural displacement.

## Reproduction

```sh
node scripts/cliff-support.mjs --coverage lower tip platesSouth platesWest narrowsBank sinNombre sandstone
node --test tests/escarpment.test.js tests/terrain-morph.test.js
node scripts/cliff-budget.mjs --check
```

The tests include a rotated slope with equal sample counts, three survey poses through X, Z and combined shifts, and a synthetic 32 × 4 shelf with its transpose. For the last check the camera offset is 0.225 m. A post 10 m from the snapped centre lies at 9.775 m from the continuous centre, halfway through the finest collapse. The comparison uses the actual rounded world-space triangles on both sides of a shift.

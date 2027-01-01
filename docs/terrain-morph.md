# Adaptive terrain continuity

The inner grid follows the vehicle in half-metre increments. [The vertex shader](../src/clipmap.js) folds groups of samples onto their common northeast 25 cm post. This keeps the southwest–northeast diagonal when a transition fan becomes two regular triangles. Every sample headed to the same post uses the same fade radius so a later fade cannot separate previously coincident vertices.

[The mesh builder](../src/escarpment.js) reads half-metre elevation differences along both axes. Flat ground retains its 25 cm posts. On a steep face where one difference dominates, it spends more vertices in that direction, retaining wider spacing across the shelf. Both axes refine on a diagonal scarp. The finest subdivisions are interpolated from the same survey. They give the inferred shape enough vertices to bend without adding measured information.

| Maximum intervals per half metre | Radius from anchor | Collapse distance from vehicle | Spacing after collapse |
| ---: | ---: | ---: | ---: |
| 32 | 12 m | 8.8–10.75 m | 3.125 cm |
| 16 | 15 m | 11–13.75 m | 6.25 cm |
| 8 | 17 m | 14–15.75 m | 12.5 cm |
| 4 | 26 m | 18.5–24.5 m | 25 cm |

Distances use the larger of the X and Z offsets. The adaptive area spans 52 m. The next 25 cm ring collapses over 32.5–39.25 m. The shader filters the displacement using the broader square grid estimate so narrow triangles alongside wide neighbours cannot grow sharp artificial ridges.

Each 32-step cell can affect the last 4-step interval three neighbours away. Read half a metre of extra elevation samples, then compute four-way support for the last transition separately from the axis-specific refinements. Apply distance limits last. Otherwise a long run of one-sided promotions can change the mesh along the far side of the window. The extra row alone still left 20 mismatched faces at the ledges. Looking at vertex counts alone can miss a change of diagonal.

## CPU checks

Run from the repository root.

```sh
node --test tests/terrain-morph.test.js tests/escarpment.test.js tests/terrain-grid.test.js
node scripts/cliff-support.mjs --motion wall1 narrows wall2 wall3 wall4 slab wall5 lower sandstone shoulder sinNombre pinyon platesWest platesSouth ledges
node scripts/cliff-support.mjs --coverage sinNombre narrowsBank platesWest platesSouth ledges turn
```

The tests hold the vehicle fixed at a grid transition and compare every distinct projected triangle in a 52 m square before and after moving the mesh origin. All 255,588 matched at Wall 2, 153,572 at platesWest, 282,318 on a regional sandstone page and 209,012 at Canyon Sin Nombre. The Sin Nombre check also detects 8,882 finely subdivided faces with 1.5625 cm spacing on X and at least 6.25 cm on Z.

The motion check samples 81 mesh origins per stop, every 0.5 m along the inspection heading from −20 m to +20 m. It uses packed heights with the shelf floor corrections. Across 1,215 samples the average rose from 237,788 to 266,802 triangles submitted per position. The peak rose from 438,028 to 488,976. The largest consecutive count change fell from 6.73% to 4.84%. The synthetic 8x + 6z slope still needs the fallback.

The coverage check samples the ground at 256 × 160, excluding areas hidden by detached meshes. Among steep ground pixels within 24 m, the share on triangles spanning more than 25 cm vertically fell from 52.0% to 13.3% at Sin Nombre and from 82.4% to 41.0% at the narrows bank. The subsequent [contour-aware diagonal](diagonal.md) reduced those two figures to 10.5% and 18.4% and improved platesSouth from 81.2% to 26.3%. The camera at ledges sees no eligible near terrain, so the script reports null there.

These checks cover indexed geometry and projected coordinates before shader rock displacement. They include triangles which later collapse. They do not measure frame time, GPU rounding, visibility or collision response. A visual check should still include driving close to the walls during a change in detail.

## Allocation

Run `node scripts/cliff-budget.mjs --check` for the area at least 64 m inside the three half-metre Fish Creek pages, applying shelf floor corrections. The audit classifies strips using the same routine as the mesh. Summed-area tables estimate triangle counts at every half-metre anchor before stitching. It then rebuilds the centred mesh at each estimated maximum. The larger classification halo can slightly overestimate counts.

| Distance from Fish Creek Wash or North Fork Fish Creek Wash | Peak estimate | Submitted at that anchor |
| --- | ---: | ---: |
| 5 m or less | 512,640 | 505,084 |
| 12 m or less | 606,552 | 596,148 |
| 25 m or less | 692,432 | 677,860 |
| Entire sampled interior | 854,928 | 843,648 |

There were 25,240,320 sampled anchors including inaccessible slopes. The reserved 860,000 triangles and 434,000 vertices add about 5.56 MiB each on CPU and GPU over the 536,000 and 272,000 limits. Only the populated range is drawn. The analysis excludes map borders, the original fold and other regional pages outside this height grid. See [the fitted tower](tower.md) for how independent overhanging surfaces are treated.

## Stepped edge in the light below Wind Caves

The steep seam just above the windscreen in [the bend view](screenshots/wind-caves-corner.jpg) crossed a recess only a few pixels wide. The shader takes derivatives on adjacent pixel pairs. Each pair could land on opposite sides of a narrow edge, producing a staircase of light. The [revised seam](screenshots/turn-fissure.jpg) filters the bevel and loose edge by the pixel footprint. Its weight falls to zero before the geometric displacement stage. The thin upright line from the wing through the windscreen is the Defender's antenna.

Run `node scripts/edge-phase.mjs` and `node scripts/tower-fit.mjs`. The first test estimates how far the local lighting normal turns when the pixel pairs move by one pixel. At 1,321 samples, the 90th percentile fell from 19.1° to 11.6° and the 99th from 42.8° to 18.6°. The median range of the virtual relief across that joint fell from about 12.6 to 9.3 cm. This CPU comparison approximates tangent directions and ignores final lighting, small vertex displacements and other material channels. Both scripts use a common evaluator of the local shader's scalar expressions.

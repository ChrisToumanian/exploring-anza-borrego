# Adaptive terrain continuity

The inner grid follows the vehicle in half-metre increments. [The vertex shader](../src/clipmap.js) folds groups of samples onto their common northeast 25 cm post. This keeps the southwest–northeast diagonal when a transition fan becomes two regular triangles. Every sample headed to the same post uses the same fade radius so a later fade cannot separate previously coincident vertices.

[The mesh builder](../src/escarpment.js) promotes immediate neighbours of steep terrain before limiting resolution by distance. Applying the limits first could remove a transition fan one cell early. The adaptive area now spans 52 m. The 16, 8 and 4 interval grids reach up to 9.5, 17 and 26 m from the grid anchor. Terrain beyond that area retains the ordinary terrain grid.

## CPU checks

Run from the repository root.

```sh
node --test tests/terrain-morph.test.js tests/escarpment.test.js tests/terrain-grid.test.js
node scripts/cliff-support.mjs --motion wall1 narrows wall2 wall3 wall4 slab wall5 lower sandstone shoulder sinNombre pinyon platesWest platesSouth ledges
```

At Wall 2 the test holds the vehicle fixed at a grid transition. It compares every distinct projected triangle in a 52 m square before and after moving the mesh origin along X, Z and both axes. All 233,716 matched. At platesWest, a 25 m collapse radius left 13 extra vertices in the old mesh. A half-metre snap can move two half-metre neighbour promotions into this area. The final morph must therefore complete at 26 − 0.5 − 1 = 24.5 m. The regression test checks all 151,400 surviving triangles in that view. A regional sandstone page contributes 207,978 more.

The motion check samples 81 mesh origins per stop, every 0.5 m along the inspection heading from −20 m to +20 m. It uses packed heights with the shelf floor corrections. Across 1,215 samples, the cost relative to 8ed7878 was roughly 43,618 additional submitted triangles per position. The peak rose from 371,512 to 438,028 of 536,000. The largest consecutive count change fell from 7.80% to 6.73%. The synthetic 8x + 6z slope still needs the uniform fallback. No position sampled on these routes needed it.

The last three fades now span 10–15.75 m, 18.5–24.5 m and 32.5–39.25 m. A separate 96 × 60 ray sample of the initial camera at each stop checked faces 24–50 m away with normal Y below 0.64, excluding rock hidden by upper meshes. Compared with the wider grid before tuning the fades, the median longest edge fell from 0.94 to 0.88 m and the 90th percentile from 2.54 to 2.40 m. This is still too coarse for accurate profiles of thin inclined layers.

These checks cover indexed geometry and projected coordinates before shader rock displacement. They include triangles which later collapse. They do not measure frame time, GPU rounding, visibility or collision response. A visual check should still include driving close to the walls during a change in detail.

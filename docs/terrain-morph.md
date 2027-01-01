# Adaptive terrain continuity

The inner grid follows the vehicle in half-metre increments. [The vertex shader](../src/clipmap.js) folds groups of samples onto their common northeast 25 cm post. This keeps the southwest–northeast diagonal when a transition fan becomes two regular triangles. Every sample headed to the same post uses the same fade radius so a later fade cannot separate previously coincident vertices.

[The mesh builder](../src/escarpment.js) promotes immediate neighbours of steep terrain before limiting resolution by distance. Applying the limits first could remove a transition fan one cell early. The maximum triangle count and outer ring phases remain unchanged.

## CPU checks

Run from the repository root.

```sh
node --test tests/terrain-morph.test.js tests/escarpment.test.js tests/terrain-grid.test.js
node scripts/cliff-support.mjs --motion wall1 narrows wall2 wall3 wall4 slab wall5 lower sandstone shoulder sinNombre pinyon
```

At Wall 2 the test holds the vehicle fixed at a grid transition. It compares every distinct projected triangle in a 42 m square before and after moving the mesh origin along X, Z and both axes. All 157,570 matched. Using the original neighbour promotion order failed this test.

The motion check samples 81 mesh origins per stop, every 0.5 m along the inspection heading from −20 m to +20 m. It uses packed heights with the shelf floor corrections. Across 972 samples the average submitted triangle count increased by 0.83%. The peak rose from 367,700 to 371,512 of 416,000. The largest consecutive count change fell from 9.04% to 7.80%.

These checks cover indexed geometry and projected coordinates before shader rock displacement. They include triangles which later collapse. They do not measure frame time, GPU rounding, visibility or collision response. A visual check should still include driving close to the walls during a change in detail.

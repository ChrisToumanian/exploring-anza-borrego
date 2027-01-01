# Fixed hill shadows

The sunset is fixed. Previously the terrain shader sampled 14 points toward the sun at intervals that depended on the moving terrain grid. A receiver on the north bend near X 33228, Z −3160 at 160 m elevation changed from 2% to 100% sun visibility in a CPU reconstruction when the driver moved from (33158, −2956) to (33170, −3000). The sampling distances had changed enough to skip a ridge.

[The sunlight builder](../scripts/sunlight.py) now measures blockers along the same bearing from each world position using the [packed elevation grids](terrain.md). It covers up to 1,536 m west and 829 m south along that bearing. A narrow angular transition softens the edge of the solar disc. Sixteen levels of visibility fit into a compressed single-channel texture. Terrain details below the sampling interval and blockers beyond this reach remain approximate.

[The fragment shader](../src/sunlight.glsl) reads the result on an 8 m grid across the region and a 1 m grid in Fish Creek. The grids blend across 32 m around the gorge. Adjacent pages share their boundary posts. The north bend receiver stays in shade. The directional light for the vehicle still reacts to local shelter, while the hills and Elephant Knees receive the fixed solar color. The close shadow camera moves in whole light-space texels, with a short fade at the edges of its coverage. Vehicle and nearby object shadows remain dynamic.

To rebuild from the repository root, use the [terrain Python environment](terrain.md) with SciPy installed and the packed files in `public/land`. A new sunset direction or a change to those elevation files calls for rebuilding the field.

```powershell
& $py scripts/sunlight.py
node --test tests/sunlight.test.js tests/knees.test.js
```

The tests cover page joins, lit and shaded reference posts, the shadow camera’s sampling phase at each quality level and the terrain program’s texture budget. Four local aerial images share one mipmapped texture array with layer positions matching the local elevation grids.

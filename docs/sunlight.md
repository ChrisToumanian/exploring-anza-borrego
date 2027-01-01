# Fixed hill shadows

The sunset is fixed. Previously the terrain shader sampled 14 points toward the sun at intervals that depended on the moving terrain grid. A receiver on the north bend near X 33228, Z −3160 at 160 m elevation changed from 2% to 100% sun visibility in a CPU reconstruction when the driver moved from (33158, −2956) to (33170, −3000). The sampling distances had changed enough to skip a ridge.

[The sunlight builder](../scripts/sunlight.py) now measures blockers along the same bearing from each world position using the [packed elevation grids](terrain.md). It covers up to 1,536 m west and 829 m south along that bearing. A narrow angular transition softens the edge of the solar disc. Sixteen levels of visibility fit into a compressed single-channel texture. Terrain details below the sampling interval and blockers beyond this reach remain approximate.

[The fragment shader](../src/sunlight.glsl) reads one texture array with 1,537 × 1,537 posts per page. Adjacent pages share their boundary posts. The additional ten layers require 23,623,690 bytes of texture memory and use the existing sampler. All layers together occupy 68,508,701 bytes without mipmaps.

| Pages | Coverage | Spacing | Scene X range | Scene Z range |
| --- | --- | ---: | ---: | ---: |
| 0–15 | Original region | 8 m | −8192 to 40960 | −24576 to 24576 |
| 16–18 | Fish Creek | 1 m | 31872 to 33408 | −4608 to 0 |
| 19–27 | Expanded region | 16 m | −3072 to 70656 | −46080 to 27648 |
| 28 | Fonts Point | 1 m | 20736 to 22272 | −30720 to −29184 |

The 16 m grid covers the entire [driving boundary](boundary.md) with space for a 1,024 m fade outside the playable area. It blends with the original 8 m grid over 1,024 m along the inside of the old grid. Both 1 m patches blend over 32 m at their edges. The builder samples the 20 m regional elevation grid, then uses the packed 1–4 m terrain tiles wherever present. The Fonts Point layer draws on the 1 m posts of the surveyed rim in tile `10_-15.bin`. At (21424, −30032), the finer grid finds a shaded cut missed by the wider field. The overlook at (21430, −30015) remains sunlit.

The north bend receiver stays in shade. The directional light for the vehicle still reacts to local shelter, while the hills and Elephant Knees receive the fixed solar color. The close shadow camera moves in whole light-space texels, with a short fade at the edges of its coverage. Vehicle and nearby object shadows remain dynamic.

To rebuild from the repository root, use the [terrain Python environment](terrain.md) with SciPy installed after installing the expanded regional elevation grid, streamed terrain tiles, index and Fish Creek gorge grids in `public/land`. A new sunset direction or a change to those elevation files calls for rebuilding the field.

```powershell
& $py scripts/sunlight.py
node --test tests/sunlight.test.js tests/knees.test.js
```

The tests cover page joins, the full driving boundary, lit and shaded reference posts, the shadow camera’s sampling phase at each quality level and the terrain program’s texture budget.

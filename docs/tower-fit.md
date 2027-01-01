# East tower contact calibration

The [unprojected view](screenshots/tower-cut.jpg) shows a rounded lip and many short cracks through the broad slabs. The [same camera with the registered photograph](screenshots/tower-final.jpg) shows a deeper shadow under the upper ledge, quieter slab interiors and three steep joints in the red bed below the central cleft. The short, broken plates at the toe have a different scale.

The field in [strata.glsl](../src/strata.glsl) follows four of the principal breaks on this exposure. A local correction weakens with distance from the photographed face. It adjusts the phase of existing beds, the shape of the projecting edge and the direction of the cross joints. The [clipmap](../src/clipmap.js) can move exposed heightfield vertices. It preserves the separate survey mesh at the tower. The [surface shader](../src/surface.glsl) uses the finer field for unprojected rock, blending it out where a registered photograph supplies surface detail.

## Running the check

Inspect the [revised generated wall](screenshots/tower-joints.jpg) from the original camera or [look across the joints](screenshots/red-plates.jpg). In both, the projectors are disabled and reusable rock material still comes from photography.

Run the [offline check](../scripts/tower-fit.mjs) from the repository root. No browser, photographs, LiDAR cache or GPU context are required.

```sh
node scripts/tower-fit.mjs
node scripts/tower-fit.mjs src/strata.glsl --report
```

The first command checks the contact fit, progression of the beds and continuity. The second prints the same measurements for comparison, including when evaluating an earlier local shader. Supply only trusted project source. The check evaluates the scalar part of the GLSL as JavaScript using Node's `compileFunction`. It mirrors the vector setup from [bedrock.glsl](../src/bedrock.glsl), [clasts.glsl](../src/clasts.glsl) and the opening of `strataField`. Keep those helpers in sync if the noise, hash or datum changes. The hash uses float32 intermediate arithmetic. The location search and one-sided limits use double precision.

## Observations and control points

The [tower survey](tower-beds.md) combines feature matches from DSC_3918 to DSC_3921 and DSC_3922 with a range correction from USGS D24. The four selected traces run along the buff base, red base and two conspicuous overhangs. They span about 17 vertical metres and include both the lower jointed beds and projecting upper shoulder. The check uses **every point** on these four hand traces. To reproduce the 25 stored coordinates using the original archive, follow [tower-beds.py](../scripts/tower-beds.py) through the paired stereo calibration. In its `run` loop, print `xyz.round(2).tolist()` for the labels `grey`, `red base`, `overhang` and `upper lip`. Coordinates are east, elevation and south in scene metres.

For each point the check searches a vertical column within 1.4 m of the observed elevation. It brackets bed changes every 10 cm and bisects each bracket. The nearest change supplies the vertical residual. No particular seed or bed number is required. The four traces guided the calibration, so these are in-sample residuals.

A second check samples the idealized fitted planes at 170 positions spaced 10 cm apart. The transect follows the general direction of the front face, with X from 32599.6 through 32616.5 and Z equal to −1445 + 0.125 × (X − 32605). At each position the reference elevation is the table’s bed coordinate plus 0.151 × (X − 32605) + 0.026 × (Z + 1445). It provides even coverage of short and long traces. Some positions lie outside an individual trace or within the recess. This comparison describes the generated field across the face.

| Bed coordinate | Stereo points | Median absolute error at points, before → after | Median error to reference plane, before → after |
| --- | ---: | ---: | ---: |
| 139.2 m | 8 | 24 → 11 cm | 23 → 3 cm |
| 142.8 m | 7 | 10 → 9 cm | 13 → 3 cm |
| 153.5 m | 5 | 36 → 12 cm | 20 → 7 cm |
| 156.4 m | 5 | 34 → 10 cm | 44 → 6 cm |

Across all 25 points the median and 90th percentile fall from 20 and 49 cm to 11 and 20 cm. The fitted planes themselves have residuals around 9 and 23 cm. The two secondary camera positions were only about 14 cm apart. Trace choice, pose uncertainty, actual erosion and sparse survey returns limit absolute accuracy. The regression allows 20 cm median and 33 cm P90 against the photographed points and 30 cm P90 against each idealized plane. These are tolerances for conspicuous drift. They do not establish centimetre survey precision.

## Red slab joint spacing

The three steep joints lean, so their apparent separation varies with height. At Y 144.4 m the photographs suggest **roughly 1.8 m for both gaps** in horizontal plan. This estimate comes from interpolating the three stereo traces `main`, `red mid` and `red R` in [tower-beds.py](../scripts/tower-beds.py). At that height the inferred X and Z positions in metres are approximately (32609.79, −1443.76), (32611.51, −1443.21) and (32613.24, −1442.78). The second gap increases to approximately 2.0 m at Y 145.0 m. Individual points were selected by eye in the photographs. Camera registration, uncertain depth within the cracks and interpolation limit the precision of these estimates.

The script reports the procedural joint spacing along a short representative section from X 32608.8 to 32614.2, at Y 144.4 and Z = −1443.8 + 0.25 × (X − 32609.6). The calibrated field gives gaps of approximately 2.1 and 1.8 m in plan. This scale check is descriptive. The first modeled gap is about 30 cm wider than the photo estimate.

## Edge continuity

Every transition along the transect from bed coordinate 134 to 161 m is tested, including both boundaries of each resistant slab. The check uses a 4.2 cm footprint for the near surface and a 28 cm footprint with full coarse filtering for longer triangles. It samples one micrometre above and below every boundary and checks the four returned values. The tolerance is 0.0001 m for relief and 0.0001 for each dimensionless channel.

A fixed blend of lip and cavity strength can step by 0.155 in occlusion when the adjacent bed changes. Selecting the upper cavity on the lower bed and the lower lip on the upper bed gives both sides the same contact value. With this correction, 4,295 sampled crossings gave a maximum height difference of 1.2 μm and a maximum occlusion difference below 0.000005. This checks the continuous mathematical field. The on-screen silhouette also depends on the survey mesh, triangle spacing, view angle, exposure masks and camera projection.

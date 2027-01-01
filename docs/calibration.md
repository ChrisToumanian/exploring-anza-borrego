# Fish Creek relief calibration

For exposed hillsides, target about 3 cm RMS of additional normal displacement at 35° and 4–4.5 cm at 45–60°. Use this only where the rendered surface lacks small-scale geometry. Keep pavement, washes and existing detailed scan meshes out of the displacement pass.

For a unit-length, upward-facing terrain normal N, the following approximates the measured budget in metres. Apply it to a zero-mean signal with unit RMS. The formula is a proposed calibration for the wider map based on one Fish Creek tile.

```glsl
float sigma = min(0.045, 0.055 * length(N.xz) * smoothstep(0.004, 0.033, 1.0 - N.y));
```

## Measurements

Medians by laser slope. Each size is a 3D fit radius. Relief is measured perpendicular to the fitted plane in centimetres. The last two columns give the remaining independent displacement budget within the 0.8 m window when using the packed terrain grids. The raw windows overlap, so their amplitudes cannot be added.

| Slope | Laser 0.8 m | Laser 1.6 m | Laser 3.5 m | Normal change 0.8 to 1.6 m | Remaining 0.5 m grid | Remaining 1 m grid |
|---|---:|---:|---:|---:|---:|---:|
| 0–10°  | 1.5 | 2.6 | 5.9 | 1.5° | 0.0 | 0.5 |
| 10–20° | 2.4 | 4.4 | 9.4 | 2.6° | 1.5 | 1.7 |
| 20–30° | 3.1 | 5.5 | 10.7 | 3.6° | 2.4 | 2.6 |
| 30–40° | 3.7 | 7.2 | 15.5 | 4.8° | 3.0 | 3.2 |
| 40–50° | 4.7 | 10.5 | 23.7 | 7.4° | 3.9 | 4.2 |
| 50–60° | 5.3 | 12.6 | 27.9 | 10.1° | 4.7 | 4.9 |
| 60–70° | 5.5 | 13.1 | 29.4 | 12.0° | 4.9 | 5.1 |
| 70–80° | 5.8 | 12.9 | 29.6 | 14.3° | 5.3 | 5.6 |

The shader receives DEM normals. Binning by those instead gives about 4.4–4.7 cm at 55–75°, hence the 4.5 cm cap. Very steep faces have sparse sampling. Only 214 of 860 laser patches at 70–80° supported the short-radius comparison against the fine grid, and only 23 above 80° did. On 50–70° rock, fitted plane offsets typically changed 7–8 cm from 0.8 to 1.6 m and 17–19 cm from 1.6 to 3.5 m.

No repeatable layer spacing emerged across 0.25–3.25 m lags. Median same-flight height differences increased almost monotonically. At 35–50° they tended to grow faster across the slope than up it. Vary the bedding locally. The point density cannot resolve thin laminations reliably.

## Reproduction

Run `../.geo/Scripts/python.exe scripts/roughness.py --out .cache/roughness.json` from the project root to regenerate the [measurements](roughness.json). It uses NumPy, SciPy, laspy and lazrs. Inputs are `.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz` and the packed gorge1, gorge2, 15_-1 and 16_-1 height grids in `public/land`. The 2 m result is a decimation test.

The script samples occupied 7 m cubes from 14,543,778 class 1 and 2 returns and fits robust planes at three radii. It rejects sparse and poorly conditioned neighborhoods. There were 42,220 usable 1.6 m fits. For the DEM comparison, it intersects rays along each local normal with bilinear grid surfaces and refits the matched samples. It discards grazing or failed intersections. The proposed independent noise budget subtracts the grid variance and a conservative 1.3 cm low-wash baseline in quadrature from the raw variance, flooring at zero. This baseline includes both ground texture and instrument noise. Some class 1 returns may include vegetation. These statistics support a local visual approximation.

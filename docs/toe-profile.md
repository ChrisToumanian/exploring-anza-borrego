# Grid lines at the foot of the west wall

In the [west narrows view](screenshots/west-narrows-rock.jpg), some abrupt vertical breaks run from the wash up to the more irregular ledges. **The lower 3 m are almost entirely the half-meter terrain grid.** Its sharp turns line up with Z posts, and the previous attempt to smooth along the wall could move the surface away from the direction implied by its lighting normals.

## Which surface is visible?

The [offline profile](../scripts/toe-profile.py) uses the shipped gorge grids, [north wall](north.md) and [Elephant Trees](elephant-audit.md) triangles. Scene coordinates are in meters, with X east, Y up and Z south. At each station it looks horizontally from the wash. The road height is sampled on the mapped centerline and smoothed along Z with a 1 m Gaussian. The figures below compare the nearer of the original bilinear ground and the added triangles before shader displacement.

- Between Z −3314 and −3284 the ground came first on every ray from 0.5 through 3 m above the road at 0.5 m height intervals. At 4 m the added rock came first on 45%, 72% and 79% of rays in the three successive 10 m sections. At 5 m those values rose to 93%, 97% and 100%.
- The floor here is near Y 101 m. The [volume shader](../src/cliff-volume.glsl) starts at Y 104 m and tapers in over 3 m. The lowest few meters receive little or no help from volume normals. The lower fill on the added mesh [also tapers out](../scripts/north.py) toward the driving surface.
- At Z −3309, a ray 1.5 m above the road crosses between X 32838 and 32837.5. The shipped elevations rise from 101.50 to 118.25 m across that 50 cm step. Uniform horizontal refinement still leaves large vertical gaps on that slope. Increasing tessellation alone preserves a bilinear cell's abrupt turn at the next row.

## Profile comparison

The table gives the 90th percentile of the absolute angle between consecutive plan-view segments at 6.25 cm spacing. Each pair is **at a DEM row / halfway to the next row**, in degrees. Large differences suggest the grid is determining where the creases fall. The last column compares the 90th percentile of the error between the projected vertex normal and the perpendicular to the local wall profile. It uses all station phases.

| Site and Z interval | Raw | Prior | Fixed 0.67 | Soft limit | Oriented | Normal error, prior → oriented |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| West −3334 to −3314 | 22.9 / 3.7 | 3.9 / 3.3 | 2.9 / 2.3 | 3.7 / 2.3 | 2.5 / 2.4 | 5.4 → 1.1 |
| West −3314 to −3304 | 47.5 / 8.4 | 13.9 / 10.7 | 7.9 / 7.9 | 9.4 / 7.8 | 6.8 / 6.6 | 16.2 → 3.3 |
| West −3304 to −3294 | 43.8 / 8.7 | 17.6 / 12.4 | 9.6 / 6.2 | 10.7 / 6.2 | 9.5 / 4.8 | 10.7 → 4.9 |
| West −3294 to −3284 | 29.5 / 6.1 | 20.2 / 6.1 | 13.7 / 3.5 | 16.9 / 3.7 | 13.7 / 4.1 | 8.7 → 5.8 |
| West −3284 to −3274 | 22.4 / 7.1 | 7.7 / 5.2 | 4.4 / 3.1 | 5.6 / 3.1 | 3.4 / 3.1 | 7.7 → 1.6 |
| East bend −2964 to −2944 | 31.7 / 7.9 | 4.3 / 5.2 | 4.6 / 4.2 | 5.8 / 3.9 | 4.4 / 4.1 | 9.0 → 1.0 |
| Elephant −2530 to −2490 | 27.5 / 6.9 | 3.7 / 4.3 | 4.6 / 2.6 | 6.2 / 2.7 | 4.1 / 2.6 | 6.9 → 1.3 |
| Wall 3 −2480 to −2458 | 32.8 / 5.0 | 5.2 / 5.7 | 4.8 / 3.6 | 7.0 / 3.6 | 4.4 / 3.6 | 7.7 → 1.1 |
| Wall 4 −1885 to −1858 | 24.4 / 4.8 | 4.2 / 3.7 | 3.8 / 3.0 | 4.5 / 3.0 | 3.2 / 3.1 | 4.4 → 0.7 |

**Recommendation.** Use a directional cubic filter with the existing 20 cm limit and remove the extra lateral correction on these steep toes. Compared with fixed 0.67, the directional version lowered or matched the turn at DEM rows in all nine intervals at this sampling step. The largest 95th-percentile shift from the packed grid among the nine sections dropped from 17.9 to 13.2 cm. The east bend at Z −2964 was an exception locally, with a 7.2 cm shift versus 6.7 cm. Some strong turns remain, particularly at Z −3294 to −3284.

### Filters tested

- **Raw** traces the bilinear DEM. **Prior** starts with B = 0.25 on the Mitchell–Netravali line 2C + B = 1. It applies the old normal offset from two pairs of height samples 29 and 51 cm along the contour. The vertex normal does not incorporate that extra shift.
- **Fixed** uses B = 0.67 on both axes without the extra shift. It keeps the original multiplier `min(1, 0.20 / max(0.001, side))`, where `side` estimates the perpendicular correction in meters. **Soft** replaces just that multiplier with `1 / sqrt(1 + 25 * side²)`. It attenuates even small corrections and lets more of the original creases through.
- **Oriented** uses the difference in terrain heights sampled 1.43 m to either side along each axis. With `r = dx² / (dx² + dz² + 0.001)`, set `Bx = 1 − 0.5r` and `Bz = 0.5 + 0.5r`. This smooths more along the broad wall and keeps more contrast across it. Compute the normal from the analytic partials of the same spline with those local coefficients. Keep the original multiplier.
- A separate exploratory **implicit surface** trial varied B from 0.25 to 1 on steeper slopes. At the mixed height it blended 16 bounded signed height differences `q = dh / sqrt(1 + dh²)` using uniform cubic B-spline weights. A gradient step toward the zero contour moved the vertices horizontally with a soft 12.5 cm limit. It also mixed the normal toward the negative gradient. In the central three sections it gave grid-row turns of 30.1°, 12.0° and 14.6°. The directional filter reduced all three angles. This discarded trial is documented here and omitted from the routine comparison.

## Reproduction and limits

Run from the project root with NumPy, SciPy and laspy. The [shared audit helpers](../scripts/north-audit.py) import laspy. No raw survey files or network access are required.

```sh
python -B scripts/toe-profile.py
python -B scripts/toe-profile.py --site west --step .03125
python -B scripts/toe-profile.py --step .125
```

The script isolates near-camera geometry in [relief.glsl](../src/relief.glsl) and [clipmap.js](../src/clipmap.js). It samples four heights from 1 to 2.5 m above the road. It traces the actual triangle diagonal on a **uniform** lattice, interpolates the shading normals and excludes measurements where added rock obscures the grid or its immediate neighbors. `shade` reports the change in the interpolated 3D normal across two intervals. `dx95` reports the 95th percentile horizontal shift in centimeters from the bilinear contour.

Across the nine intervals and three supported sample spacings, the directional filter gave smaller turns at DEM rows than fixed 0.67 in 21 of 27 comparisons. Three tied to the reported precision. Three became sharper by 0.2° to 1.1°. The largest change in the wrong direction was at Z −3314 to −3304 at 3.125 cm spacing, where the turn rose from 4.7° to 5.8°.

This is a controlled geometry comparison. It omits adaptive mesh transitions, fine photographic displacement, laser offsets, distance fades, fragment shading and lighting. It cannot establish the exact shape of the hidden rock or predict the appearance of every crease from an oblique camera.

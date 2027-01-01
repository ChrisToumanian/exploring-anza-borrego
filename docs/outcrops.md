# Two Fish Creek overhangs

The [site survey](next-faces.md) found rock above the same X and Z as the wash at both sites. The fitted east bank has a low projecting nose. Its buried southern edge at Z −2575.75 leaves about 42 m to the existing [Elephant Trees patches](elephant.md). The taller west bank recedes into a saddle at its southern end. The reconstruction stops before the saddle and keeps the high bench at Z −2196 separate.

| Bank | Game file | Center X, Y, Z in m | Vertices | Triangles | Bytes |
| --- | --- | --- | ---: | ---: | ---: |
| Elephant Trees north | `public/land/cliffs/elephant-north.bin` | 32903, 128, −2599 | 56,791 | 112,799 | 1,205,996 |
| West | `public/land/cliffs/west.bin` | 32712, 138, −2120 | 58,596 | 116,599 | 1,517,921 |

The files are independent v6 blocks with 2 mm coordinate steps, a 66 m sky volume at 96³ resolution and zero floor edits. This keeps the original wash height everywhere. The two sites are about 518 m apart, so each has its own lighting origin.

## Drive the exposures

Try the [north end of Elephant Trees](http://127.0.0.1:5178/?check=elephantNorth) or the [west bank](http://127.0.0.1:5178/?check=west). The northern exposure shares its sky texture with the two southern Elephant Trees meshes. Each can arrive independently. Their lighting stays active through the gap, including when the northern file arrives first.

![The extended east bank and sunset reflected in the Defender](screenshots/elephant-north.jpg)

## Reconstruction

[The generator](../scripts/outcrops.py) reads single, non-withheld class 1 and 2 returns directly from the [USGS San Diego D24 survey](point-cloud.md), tile 11SNS582652. It uses 12,762 candidate face samples at the east bank and 10,650 at the west bank. Horizontal rays start at the mapped road and run east or west into the original half-metre terrain. At each elevation and northing, fit the first rock surface using the [north narrows splines](../scripts/north.py) on a 6.25 cm lattice. Interpolate between strips, with less added gravel relief near measurements.

The lowest observed groups of projecting rock guide the underside. At the toe, nearby groups of four classified ground returns locate sand banked higher than the trail. Where coverage ends, roll the surface into the native bank. Hold the perimeter inside that bank while reducing the triangle count and correcting narrow triangles that would turn away from the road during quantization. Bake local occlusion in the wall frame and directional sky coverage in world coordinates, including the west reflection.

## Survey checks

Errors are absolute horizontal distances in metres from each observed upper return to the first intersection with the terrain or a road-facing triangle at the same elevation and Z. Values give the median and 90th percentile. The stronger subset requires a second upper strip within 60 cm, four nearby low returns including classified ground, at least two low strips, low relief below 42 cm and separation over 3.6 m. Multiple samples may share support.

| Comparison | East | West |
| --- | ---: | ---: |
| All screened upper returns | 1,014 | 1,899 |
| Original terrain | 2.106 / 2.877 | 2.115 / 2.937 |
| Terrain plus packed face | 0.027 / 0.080 | 0.019 / 0.067 |
| Packed face within 25 cm on stronger subset | 421 of 421 | 393 of 393 |
| Held-out strips, all returns | 0.048 / 0.149 | 0.077 / 1.427 |
| Held-out strips, stronger subset | 0.047 / 0.135 | 0.052 / 0.184 |

Each holdout removes one source strip from the reconstruction, refits and requantizes the mesh, then tests only the omitted strip. The terrain grid and site selection stay fixed. Strips 164, 165 and 166 cover both sites. Strips 202 and 204 also cover the east. **The west face depends heavily on strip 166.** It supplies 1,206 of the 1,899 upper samples. Removing it raises the 90th percentile for those samples to 1.762 m. These checks measure agreement within the survey. The hidden undersides, isolated points and individual stones remain estimates.

The earlier profile windows span 3.4 m along the bank and 2 m in height. Repeating their X percentiles at the sample positions gives the following comparison in metres.

| Z | Y levels | Observed X | Reconstructed X |
| --- | --- | --- | --- |
| −2604 | 121, 125, 129 | 32895.24, 32896.01, 32901.18 | 32895.20, 32896.01, 32901.14 |
| −2112 | 131, 139, 145 | 32719.86, 32717.57, 32713.11 | 32719.67, 32717.58, 32713.13 |

The east window at Y 121 contains only 11 returns. Its leading edge agrees closely, but the median individual horizontal error is 1.12 m where the underside turns back.

## The southern shoulder of Elephant Trees north

Stopping at the original screening boundary near Z −2595 left a straight, exposed edge in the rendered rock. The survey still shows a median projection of 0.91 m there and 0.81 m at Z −2588. The lip continues south and turns back into the terrain at Z −2577. Blend the lower rock over roughly 6 m and the crown over roughly 11 m, staggering the last visible points by height. In this section the toe follows the lower sandy shoulder. A higher terrace behind it would otherwise cut a gap through the lip.

The comparison uses 680 single returns inside X 32893–32906, Y 121–125.7 and Z −2596.67 to −2575.33. Include points already close to the grid. The median and 90th percentile absolute horizontal errors were 0.505 / 1.135 m before reconstruction, 0.041 / 0.213 m with the packed model and 0.079 / 0.353 m when withholding each strip.

| Station Z | Median projection from grid, m | Remaining signed error, m |
| ---: | ---: | ---: |
| −2596 | 1.272 | −0.016 |
| −2595 | 0.908 | −0.002 |
| −2588 | 0.814 | −0.003 |
| −2583 | 0.322 | −0.009 |
| −2579 | 0.588 | 0.265 |
| −2578 | 0.275 | 0.215 |
| −2577 | 0.002 | 0.002 |
| −2576 | −0.045 | −0.045 |

Each station uses returns within 67 cm along the bank. Positive error means the model recedes behind those returns. The final fade leaves part of the last shallow projection in the grid.

## Edges and clearance

| Packed geometry test | East | West |
| --- | ---: | ---: |
| Open edges, all buried | 791 | 589 |
| Minimum burial under bilinear terrain | 1.693 m | 1.741 m |
| Minimum horizontal distance bound from trail centerline | 9.838 m | 8.318 m |
| Supported low samples within 20 cm of terrain | 381 | 364 |
| Minimum vertical clearance at those samples | 3.095 m | 3.324 m |

Both blocks have zero overused edges and zero degenerate triangles. Among triangles with centroids more than 1 cm above the grid, none point back into the bank. The edge test splits each edge at crossed grid lines and checks the interior extrema within each cell. Road bounds include triangle interiors and the distance between trail samples. The supported low samples test headroom at specific shoulder locations. These offline checks precede shader displacement.

## Reproduction

With the [shelf dependencies](rim-audit.md), Pillow, the LAZ tile in `.cache`, and the three packed gorge grids, run from the repository root. The first command writes both local candidates. The second is read-only and includes the strip tests.

```powershell
python -B scripts/outcrops.py
python -B scripts/outcrops.py --verify --holdouts
```

Use `--bank elephant-north` or `--bank west` for a single outcrop. Use `--verify --folder public/land/cliffs` to check packaged copies. The broader percentile comparison also runs when the optional `11SNS582652.cliff.npy` cache from [wash-volume.py](../scripts/wash-volume.py) is present.

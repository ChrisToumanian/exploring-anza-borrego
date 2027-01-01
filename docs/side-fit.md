# Reconstructing the front of the southern shelves

![Defender below the rebuilt beds](screenshots/survey-beds.jpg)

[Drive here locally](http://127.0.0.1:5178/?check=recess) · [Previous drive](screenshots/recess-drive.jpg) · [Rim and floor measurements](rim-audit.md) · [Photo observations](shelf-photos.md)

The earlier model fixed the wash height and roof but pulled the rock back too far below the rim. Parts of the underside looked like one rounded piece. The D24 airborne cloud contains a few clusters of points partway down the face. They constrain the rock where it projects. A procedural surface fills the gaps. The photographed anticline stays at its own location.

## Which observations moved the wall

The [reconstruction](../scripts/strata.py) starts with the four groups of paired ground returns used to separate roof and floor. For each group, search for returns within 3.1 m in plan, at least 1.5 m below the top and at least 1.5 m above the bottom of the closest pair. The side cache includes unclassified points. Require two more returns within 1.05 m in 3D to suppress isolated hits. The 881 remaining candidates include 113 more than 12 cm behind the terrain. Keep them in the comparison and exclude them from the main fit. Residual and clearance limits further restrict how much any point can move the wall.

In the upper part of each wall, follow the lip observed from above. Lower down, follow the contours of the terrain at that height. In between, estimate a broad correction in distance along the wall and elevation. Then refine locally against the 3D positions. The lower envelope excludes the first 2.45 m above the estimated floor before smoothing. The road and tyre solver retain the previous 1,026 floor corrections.

## Interpreting the gaps

A [stereo comparison](shelf-photos.md) of DSC_1916 and DSC_1923 suggests broad slabs with oblique breaks, narrower shadowed seams and occasional deep recesses. The frames have no GPS information. They guide the proportions of the simulated features. The direction of each patch comes from its own survey points. An apparent incline between about 7° and 14° controls the layers. The chipped edges and exact joints are inferred.

The [generator](../scripts/shelves.py) samples a solid at 12 cells per metre. A seeded sequence of strong and weak beds varies the lengths of intact pieces, the slope of broken ends and the depth of worn seams. After simplifying the surface, bilateral filtering of face normals and a local plane fit recover sharper edges. Vertex corrections are limited to 5.3 cm. The technique draws on [Paris and colleagues on implicit rock blocks](https://perso.liris.cnrs.fr/aparis/public_html/projects/paris2020_Blocks.html) and [Zheng and colleagues on filtering mesh normals](https://hongbofu.people.ust.hk/doc/bilateral_normal_filtering_tvcg11.pdf).

Triangles extend into the terrain past the visible join. Welding coincident positions after millimetre packing keeps vertex displacement from pulling edges apart. The [edge test](../tests/shelves.test.js) samples each open edge at nine positions. The shallowest was buried by 1.15 m before shader displacement. Eleven internal edges meet more than two triangles at pinched slivers in the packed mesh. The mesh is intended for rendering and camera intersection.

Each vertex carries one byte of near-field occlusion estimated from 54 directions at distances from 8.9 cm to 1.05 m. It darkens the narrow joints while the broader directional volume handles the shelter below the entire lip. The shader limits displacement on these detailed surfaces and uses the same rock material across the join. The 4.18 MB file streams on approach to the southern shelves.

## Distance to the packed triangles

The [audit](../scripts/side-audit.py) compares each return with the nearest point on a triangle in its group. Numbers below are metres. The baseline is the file from `f094b9d`. Both comparisons use the same candidates and exclude runtime shader offsets.

| Shelf | Side points | Prior median | Current median | Current 90th percentile | Within 25 cm |
| --- | ---: | ---: | ---: | ---: | ---: |
| High tier | 305 | 1.095 | 0.323 | 1.108 | 130 |
| Southern lip in the screenshot | 206 | 0.837 | 0.092 | 0.257 | 183 |
| Third group | 179 | 0.418 | 0.082 | 0.218 | 168 |
| Fourth group | 191 | 1.236 | 0.114 | 0.313 | 158 |
| All | 881 | 0.926 | 0.132 | 0.616 | 639 |

The previous file had 140 points within 25 cm. The new comparison includes the observations used to fit the surface. The largest disagreements are on the stacked upper tier where the terrain hides part of the rock.

## Checking gaps

For a second test, split the wall into 1.5 m wide strips along its length. Hide every fourth strip from the side fit and the roof taper, rebuild the section, and compare the resulting triangles only with the hidden side points. Repeat for the other three offsets. This leaves the underlying terrain, original roof and floor data in place. The experiment tests the interpolation of missing side detail within the same survey. It cannot establish absolute accuracy or verify the shape of a recess that no flight line saw.

Across all 881 hidden side points the median distance was **0.291 m**, the 90th percentile was 0.865 m and 385 points lay within 25 cm. The high tier was the hardest to predict. The median for the pictured southern lip stayed close to 22 cm.

| Shelf | Median with strips hidden | 90th percentile | Within 25 cm |
| --- | ---: | ---: | ---: |
| High tier | 0.445 m | 1.076 m | 76 / 305 |
| Southern lip | 0.216 m | 0.564 m | 119 / 206 |
| Third group | 0.198 m | 0.492 m | 107 / 179 |
| Fourth group | 0.332 m | 1.056 m | 83 / 191 |

Run the [cache and build steps](rim-audit.md) first. From the project root run `python -B scripts/side-audit.py --holdout` to repeat this check. An optional list of previous and current file paths after the flag also prints their direct fit. The withheld reconstructions omit lighting and never replace the game asset.

The shaded side view still shows some vertical streaks at the base. Compare those against [the wall profile](wall-profile.md) and inspect the [Elephant Trees east wall](outcrop-sites.md) for additional overlapping layers.

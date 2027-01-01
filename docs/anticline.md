# Reconstructing the Split Mountain fold

![View in Chrome](screenshots/fold-light.jpg)

The supplied close-up identified the exposure. A wider 2024 photograph shows the arch continuing into the wall and includes a parked vehicle for scale. Four overlapping, unobstructed 2016 photographs of the same face provide stereo depth. No vehicles, visitors or photo metadata are included in the material. The larger arch has a rise of about seven metres in the model. The full textured area including adjacent rock is about 30 m wide.

## Field measurements

The initial estimate used [Winker and Kidwell, figure 16, stop 1-3b](https://d3qi0qp55mx5f5.cloudfront.net/geosci/i/basic_pages/WinkerKidwell1996FieldGuide.pdf?mtime=1609607856#page=24) and the [ABDNHA route](https://abdnha.org/4wdtours/). An independent comparison of the stereo surface with [USGS San Diego County laser returns, tile 11SNS582651](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz) placed the closest match about nine metres east and fifteen metres south. The current frame is near 582573 E, 3651423 N in UTM zone 11 north. The floor is near 131.3 m. The wall faces northeast. [Fitted camera and control points](fold-placement.json) use full easting, elevation and game Z. The game subtracts 550,000 m from easting.

The best local fits give a width of 15–16 m across the 2016 anchor image. Five fits withholding alternating sets of laser returns had median depth residuals of 18–28 cm on the excluded returns. All use one useful flight line. This measures local consistency only. Absolute placement, the toe, undercuts and regions occluded from the air are less certain.

## Reconstruction

1. [Solve the camera pairs](../scripts/anticline-stereo.py) with a shared radial lens correction. Reject mismatched points and separate the large planar tilt from the remaining relief. Use distance to matched points to reduce confidence across occlusions.
2. [Register the 2024 photograph](../scripts/register-fold.py) against the 2016 anchor. A projective fit with local corrections relates the stereo depths to the wider view. The parked SUV and wash are outside the rock mask.
3. [Fit the lateral surface](../scripts/cliff-cloud.py) using the raw 3D cloud. This orientation preserves changes in depth with altitude. It retained 3,111 observations in the local frame. The 0.5 m elevation grid still provides the surrounding canyon.
4. [Pack the mesh and texture](../scripts/pack-fold.mjs). The surface uses an approximate projection, a small outward bias for coverage and bounded inferred fracture relief. A separate smooth depth transition prevents the irregular material edge from turning into spikes. The 561 × 305 grid and 4,800 px albedo are render resolutions.
5. [Render the rock](../src/fold.js) once, with a coarser mesh at distance. The camera checks the reconstructed depth at lens height. The vehicle uses the outward envelope below roof height. There is no duplicate of this formation on another wall.

## Regeneration

Supply the four original CR2 files in one directory, the full 5,472 px embedded anchor JPEG as IMG_7968.jpg, and DSC_0986.JPG at 6,048 px. Keep the originals outside the build. Generate the gorge DEMs as described in [terrain.md](terrain.md) first. The local Python environment needs NumPy, SciPy, Pillow, OpenCV, laspy and lazrs.

```powershell
& $py scripts/cloud-download.py
& $py scripts/anticline-stereo.py "photos/2016" --output .cache/relief.json
& $py scripts/register-fold.py "photos/DSC_0986.JPG" "photos/IMG_7968.jpg" .cache/relief.json
& $py scripts/cliff-cloud.py .cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz
node scripts/pack-fold.mjs "photos/DSC_0986.JPG"
node --test tests/terrain.test.js tests/chase.test.js
```

## Lighting and contact

The [fold material](../src/fold-material.js) separates grain and local bedding from broader changes in lighting with two texture mip levels. It reduces the white midday light on the outer rock and brings the same world-space bedding, buff color and reflected light into both sides of the transition. The shoulder turns into the terrain and writes opaque depth down to the intersection. The whole face fades with distance from 137 to 210 metres. [Edge tests](../tests/fold-edge.test.js) also cover the projecting rib near the spare tyre when reversing at an angle.

## Checking the material independently

Open `?check=&still` in local development for the [photo-assisted start](screenshots/fold-shoulders.jpg). Keep the empty check parameter and add `&noProjection` for the [same pose without the registered surface color and bump](screenshots/fold-stone.jpg). This comparison retains the stereo and laser-derived mesh, including small relief estimated from photo luminance. Reusable stone samples from other field photos remain in the shader. The test also disables the two east-bank camera projections. The production start always uses the photographs.

The angular coordinate around the arch follows its centre as it leans, with a separate radius for the compressed beds. The joints and their variation in width are inferred. Only this formation uses the curved field. Outside the limbs both meshes share the regional bed and joint functions. Four pairs of horizon samples on the depth grid approximate how much light reaches a recess from the sides and above. The shader limits this effect where the photograph already includes shade.

## Avoiding sharp spikes at the shoulders

The packed mask includes fine photographic detail. Applying that mask directly to the depth of the return let a single unusually bright pixel pull a vertex well past its neighbours. The upper flanks now follow a wider irregular outline using the calibration frame of the original crop. The contact envelope retains the same values across all 561 columns. All 79,845 supported centre samples in the test retain their original packed depth.

Each row below covers 1,367 samples from 7.5 to 12 m above the survey datum. At each sample the check measures the largest depth difference to the four immediate neighbours. Both exposed and buried points are included. These are mesh statistics, independent of the view and lighting.

| Station in metres | 95th percentile before | After | Largest before | After |
| --- | ---: | ---: | ---: | ---: |
| −12 to −11 | 98.5 cm | 6.4 cm | 205.8 cm | 7.2 cm |
| +12.22 to +13.22 | 20.8 cm | 11.2 cm | 50.3 cm | 13.8 cm |

Run `node --test tests/fold-edge.test.js` for the supported points, shoulder gradients, light range and vehicle clearances.

## Comparison

[First projected texture](screenshots/first-hud.jpg) · [Stereo geometry at the initial estimate](screenshots/stereo-rock.jpg) · [Refined pose](screenshots/split-mountain.jpg) · [Revised light and photo edge](screenshots/fold-light.jpg)

## Locating the recessed joints

The lower centre kept the shape of the arch but lost its thin contacts when the registered surface color and bump were off. The [joint sketch](../src/fold-joints.js) has 50 hand-traced lines with 314 control points. I marked the main bed edges and cross fractures on the photo-assisted opening view, cast the corresponding rays through the game's perspective camera, and recorded station and height on the actual stereo mesh. The coordinates are rounded to centimetres for storage. They are artistic measurements in this reconstruction, not a second survey.

The browser makes a 1.25 MiB distance and strength texture once for the 24 × 15 m section. The closest line and its endpoints guide small, non-uniform cuts. Independent of those traces, local curvature compares opposite slopes 11 and 22 cm from each vertex to find projecting edges and narrow recesses on the existing surface. The shader uses the joints to shape light and apparent relief. The mesh, its silhouette and the collision envelope stay fixed. In areas of reliable photo coverage, a trace can deepen a dark recess, with no added dark stroke across an exposed light plane. No other site uses these particular lines.

| Opening view | Oblique view from the wash | Finish |
| --- | --- | --- |
| [Generated](screenshots/fold-joints.jpg) | [Generated](screenshots/fold-side-stone.jpg) | Local projection off, retaining the above trace constraints, source-derived mesh, and reusable rock samples |
| [Photo-assisted](screenshots/fold-registered.jpg) | [Photo-assisted](screenshots/fold-side-photo.jpg) | Default rendering in the game |

Use `?check=foldSide&still` and `?check=foldSide&still&noProjection` in development. The oblique pair was taken after correcting taper on the shortest interior segments. The opening pair predates this minor correction.

Run `node scripts/fold-compare.mjs docs/screenshots/fold-joints.jpg docs/screenshots/fold-registered.jpg` on the unscaled opening frames. The script finds local dark troughs with brighter stone on each side and checks whether they continue in the same direction. It measures pixel samples along cracks, so one crack can contribute many samples. These comparisons use the same framing and data used for the fit and cannot establish accuracy at other locations.

| Lower arch in Chrome | Median dip | Median width at half depth | Narrow linked samples per 10k pixels | RMS change between neighbouring pixels |
| --- | ---: | ---: | ---: | ---: |
| [Earlier generated](screenshots/fold-stone.jpg) | 29.3% | 6.63 px | 6.73 | 3.96 |
| [First trial](screenshots/fold-joint-pass.jpg) | 49.0% | 5.59 px | 29.59 | 5.82 |
| [Revised generated](screenshots/fold-joints.jpg) | 39.3% | 5.90 px | 23.70 | 5.04 |
| [Photo-assisted](screenshots/fold-registered.jpg) | 37.9% | 5.71 px | 27.51 | 6.38 |

The first trial made the main joints too dark. Varying the openings and tapering the additional grain on the broad faces gave a closer match. The generated edges still look more rounded and continuous than those in the field photographs. Directional continuity is 27.2% in the generated lower arch and 19.3% with the photograph.

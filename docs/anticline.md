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

The [fold material](../src/fold-material.js) separates grain and local bedding from broader changes in lighting with two texture mip levels. It reduces the white midday light on the outer rock and brings the same world-space bedding, buff color and reflected light into both sides of the transition. The central rock contributes depth for contact shadows. The translucent fringe only contributes color to prevent nearly invisible triangles from casting dark marks. [Edge tests](../tests/fold-edge.test.js) also cover the projecting rib near the spare tyre when reversing at an angle.

## Comparison

[First projected texture](screenshots/first-hud.jpg) · [Stereo geometry at the initial estimate](screenshots/stereo-rock.jpg) · [Refined pose](screenshots/split-mountain.jpg) · [Revised light and photo edge](screenshots/fold-light.jpg)

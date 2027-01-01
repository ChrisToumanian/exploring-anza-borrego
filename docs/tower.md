# The east tower at Split Mountain

![The playable approach in Chrome](screenshots/tower-approach.jpg)

Try the [approach](http://127.0.0.1:5178/?check=tower) or park [under the lower plates](http://127.0.0.1:5178/?check=closeTower) on the development server. The usual start still faces the folded beds on the opposite wall. Drag right about 600 pixels at the normal start to look across the wash. The inspection views use the normal chase camera and return to driving view as the Defender moves.

## What changed

Compare the [original elevation grid](screenshots/tower-grid.jpg) with the [measured tower](screenshots/tower-field-view.jpg) from the approximate camera in DSC_3918. These Chrome captures use a temporary field camera in a separate local copy of the game. The first uses the original camera estimate with the tower mesh hidden. The second uses the adjusted eye described below. The [ground-level view](screenshots/tower-foot.jpg) uses the playable camera.

The tower rises about 31 m above the wash. Airborne LiDAR saw both the wash and the rock above it in some horizontal cells. The previous ground model retained the low route and missed part of the projecting wall. The [survey and camera study](next-faces.md) locates that conflict in [USGS San Diego County D24 tile 11SNS582651](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz).

- The [builder](../scripts/tower.py) fits 7,006 selected laser returns in a plane pitched about 25.5° to see the crown and front together. It starts with the intersection of inclined rays and the packed ground. Splines progressively fit the residual positions, with curvature estimates in gaps. The mesh ends beneath the existing terrain. Its 54,840 vertices and 109,047 triangles include the concealed edges. Coordinates are quantized in 2 mm steps. Survey uncertainty is much larger.
- Three April 26, 2025 photographs support a [fit across 13 ledges](tower-beds.md). The strata rise by about 15 cm for each metre east. The rock below the buff slab has considerably finer plates. In gaps the generator follows those inclinations, key layers, local joint positions and widths, using a repeatable random seed for smaller departures. The same inclination guides the procedural surface beyond the registered image.
- The [silhouette check](tower-check.md) includes both the initial and adjusted cameras. An offset of 23.2 cm west and 7.8 cm up improved the fit of the laser returns to the first frame. The first skyline also limits extensions across sparsely measured parts of the cap. The other two views check the outline. Their 90th-percentile contour errors fell from 20.67 and 16.51 to 2.02 and 1.61 pixels at 600 × 400. Those two cameras are close to each other. The notch beside the tip remains slightly too full.
- Additional sky occlusion uses a 56 m volume and local per-vertex samples. The [shelf loader](../src/shelves.js) fades the active sky contribution as the camera approaches the midpoint between nearby sites. This avoids an abrupt lighting change when it switches volumes. The new site participates in camera clearance and leaves floor heights and the original anticline alone.

## Registering the surface

The [material compiler](../scripts/tower-material.mjs) uses the [same projection](../src/tower.js) as the game. It rasterizes the reconstructed rock and the half-metre ground from the first field camera. A nonlinear horizontal coordinate gives the tip and lower plates extra texture space. Two vertical strips with a 64-row overlap share one existing texture array. The overlap protects mip filtering at their join.

The red channel holds locally normalized variations in rock brightness. Green carries warmth and coverage. Blue gives the distance along the field camera's forward axis. The [terrain shader](../src/surface.glsl) uses that distance to reject hidden surfaces. It also fades at grazing angles, in gaps and at the margins. Seeded joints and a small-scale texture residual continue around the side. The field camera stays fixed in world space as the player moves. The material contains a derived rock texture and depth map. The original photographs, vehicles, people and EXIF remain out of the repository.

JPEG compression of the combined channels introduced isolated bright flecks in dark cracks. Lossless WebP removed that problem in the close inspection. The packed geometry is 1,475,278 bytes and the texture is 1,925,988 bytes. The additional 3072 × 960 RGBA array layer takes about 15 MiB with mipmaps. No new texture sampler is required.

The discussion of visibility and patch boundaries in [Waechter, Moehrle and Goesele, Let There Be Color!](https://download.mmag.hrz.tu-darmstadt.de/media/FB20/GCC/paper/Waechter-2014-LTB.pdf) informed the experiments. This game uses a single depth-tested field projection and procedural continuation. Some source shading remains. The lowest strip, the distant opposing wall and gravel coverage are softer than the field photographs, and unseen undersides are estimates.

## Rebuild and verify

Use the [point cloud setup](point-cloud.md), the local survey tile above and the original 6048 × 4032 DSC_3918 frame. The geometry step needs NumPy, SciPy, laspy, lazrs, scikit-image and fast-simplification. The material step uses the Node dependencies. Run from the repository root.

```powershell
python -B scripts/tower.py --output public/land/cliffs/tower.bin
node scripts/tower-material.mjs "E:/Photography/2025/2025-04-26 Anza Borrego/jpg/DSC_3918.JPG"
python -B scripts/tower-check.py --aligned --survey
node --test tests/tower.test.js tests/tower-material.test.js
```

A repeat build produced identical geometry and material files in the local environment. The tests cover edge burial, camera clearance, the approach and departure, unchanged floor, lighting changeover, paired strip rows and projected depth. The [bed study](tower-beds.md) explains how to repeat the separate stereo analysis.

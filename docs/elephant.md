# Reconstructing Elephant Trees from the side

![The two exposures beside the Defender at sunset](screenshots/east-ledge.jpg)

[Drive to the east wall locally](http://127.0.0.1:5178/?check=elephant) · [Before](screenshots/elephant-before.jpg) · [Same camera after](screenshots/elephant-after.jpg) · [Flight strip tests](elephant-audit.md) · [Photo measurements](elephant-photos.md)

## Where the terrain was missing

The original height grid follows the level wash closely. A top-down surface loses rock where an overhang occupies the same horizontal position as the wash. On the two exposures near Elephant Trees, USGS D24 laser points on the rock and low points on the sand repeatedly occur within 25 cm of one another in plan. The ground-only search missed the upper hits because all 1,541 returns in the stricter comparison were unclassified.

The two exposures span 47 m and 32 m in the northing direction including their buried margins. A gap remains between them. No wash correction is needed at either patch. Keep using the original terrain for driving. The chase camera checks the new triangles in 3D. The default game still starts at the one photographed fold.

## Building the sections

The [generator](../scripts/elephant.py) uses a local observation about the east bank. A laser ray looking east from the wash at a fixed height and northing usually encounters one front surface. Model the distance to that surface instead of stretching the elevation grid down a vertical wall. This assumption would fail for a deep cave or a wall that doubles back horizontally. The [southern sandstone](side-fit.md) uses a separate volumetric approach.

1. Invert each eastward profile of the original half-metre grid to estimate the back of the rock. Filter out the wash, distant slopes and isolated laser hits before fitting local planes. There are 23,342 candidates on the northern patch and 10,792 on the southern one.
2. On a 6.25 cm lattice, find the 28 nearest neighbours in height and northing. Choose the radius from local sample density. Fit eastward distance by three iterations of robust weighted least squares, damping the tilt when a single scan line dominates. The choice of a local robust fit draws on [Fleishman, Cohen-Or and Silva](https://www.sci.utah.edu/~shachar/Publications/rmls.pdf). It is a restricted plane fit with reweighted residuals.
3. Use the first supported projections to guide how the overhang turns under at the foot. A uniform height limit produced a continuous ledge in the first trial. Vary the transition with the lowest observed rock in each section. Steepen it only where low side returns support that change. Extend the seams beneath the original bank and keep the surface clear of the Defender.
4. Add irregular groups of embedded stones and eroded cavities. The section seed comes from its northing. Relief weakens near observed points. Use the shorter diagonal of each grid cell and simplify the two surfaces. The resulting 197,999 triangles, local occlusion and skylight compress to 2,454,187 bytes. They stream within 694 m of the site. The [loader](../src/shelves.js) selects a single nearby shade volume even if the two banks arrive out of order.
5. At driving range the [material](../src/surface.glsl) evaluates finer gravel in world space without additional texture files. The shape of a visible piece varies with how the surface cuts through it. Contact shading falls primarily below each clast. An earlier all-around groove looked like a dark outline. Downward faces now include a third projection of the field textures, which reduces stretching under the overhang.

The field photographs and [local formation descriptions](lithology.md) guide the gravel-rich material. The exact pebbles, intervening rock and undersides are estimates. Some shallow streaking remains under the long projections. The [north bend pass](north.md) added directional shelter to the bushes and stones beside these walls.

## Repeating the check

With the [cloud inputs](point-cloud.md) and [shelf dependencies](rim-audit.md), run these commands in the repository. Keep the development server pointed at the existing version while comparing a local candidate.

```powershell
python -B scripts/wash-volume.py --extract-only
python -B scripts/elephant.py --output .cache/elephant.bin
python -B scripts/elephant-audit.py .cache/elephant.bin --holdout
node --test tests/elephant.test.js
```

The Node tests use the checked-in file. They exercise camera orbits with the Defender accelerating at `?check=elephant`, `?check=gravel` and `?check=wall3`, verify edge burial and check that a delayed network response cannot swap lighting between sites. The independent audit measures the alignment of overlapping source strips. It cannot determine absolute accuracy or validate hidden cavities.

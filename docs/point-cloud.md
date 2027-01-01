# Fish Creek cliff measurements

The 0.5 m elevation surface maps the wash and ridges, but a steep bank can rise many metres between adjacent map samples. For those faces we also use the original XYZ observations from the [USGS San Diego County D24 collection](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/). See the [survey catalog](https://www.fisheries.noaa.gov/inport/item/80431) and an [example LAZ tile](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz).

## Reproduction

Run these commands from the project root in an environment with requests, NumPy, SciPy, laspy and lazrs installed. They require the packed gorge grids and trail line in the repository. The source LAZ files and cached XYZ extractions stay in the ignored local cache. Clear those extractions when changing the corridor or projection.

```powershell
python scripts/cloud-download.py
python scripts/wash-volume.py --output public/land/cliffs
node --test tests/volume.test.js
```

1. Read eight 1 km tiles. Keep LAS classes 0, 1 and 2 close to the route, approximately 16.27 million observations. These include unclassified returns. Scrub or boulders can survive the filters.
2. Fit planes on a metre grid near the rock in three dimensions. Each weighted fit uses up to 22 points within 2.45 m. Require six within 2.05 m and one within 1.95 m. The 0.5 m surface guides orientation. Poorly constrained planes, isolated observations and flat ground receive little or no weight. Fade out 57–88 m from the trail.
3. Store the weighted normal and signed offset in four bytes. Each 8 m cube shares its 9 × 9 × 9 lattice with the adjoining cubes on all six sides. A sparse directory skips empty space. The nine 512 m sections total 11,933,126 compressed bytes and contain 24,272 populated cubes. The 2,547,893 supported grid samples include duplicates on section boundaries.
4. [Stream two adjoining sections](../src/cliff-volume.js) and [interpolate in 3D](../src/cliff-volume.glsl). The visible ground moves at most 24 cm along its normal from this correction. The survey shading fades between 130 and 230 m from the vehicle. The camera and suspension use the base elevation, with separate clearance for the [photographed fold](anticline.md).

## Interpreting the detail

An airborne survey can miss the undersides of shelves and canyon recesses. The unobserved surface is an inference. [Measured roughness](calibration.md) sets a scale for filling in those gaps. Fine relief and the placement of individual cracks on ordinary walls are simulated, while the fold has its own photographic reconstruction. The grid cannot resolve every overhang and the game is unsuitable for real navigation.

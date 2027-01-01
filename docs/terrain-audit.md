# Terrain coverage and joins

The January 1, 2027 audit found **no uncovered ground within the 795.56 km² driving boundary**. The streamed terrain extends at least 1,180.4 m past that boundary. The nearest edge is 188.4 m beyond the 992 m radius used to blend the detailed terrain into the distant mountains.

## What changed

- Seven tiles along the northern fringe previously used the regional elevation model for their northernmost 475 m. This area is beyond SR 78 but can be seen from the game. The [USGS San Diego County 3DEP file index](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SanDiegoCo_D24/0_file_download_links.txt) includes three more 1 m sources covering it. [download.py](../scripts/download.py) now includes x56y368, x57y368 and x58y368. Rebuilding columns 8 through 14 of row −10 removed the remaining regional substitutions in those seven files.
- A square sampling window could reach into four unfilled diagonal tiles near the boundary. The [elevation shader](../src/relief.glsl) uses a circular footprint and falls back to the regional grid beyond the loaded texture bounds. The [surface shader](../src/surface.glsl) completes its transition to the satellite image at 970 m.

## Measurements on the shipped files

| Check | Result |
| --- | --- |
| Local terrain and aerial imagery | 271 pairs of 2,048 m square tiles cover 1,136.66 km² including scenery outside the limit. |
| Sample spacing | 128 tiles use 1 m grids and 143 use 2 m grids. Inside the game boundary, 462.45 km² use 1 m spacing and 333.11 km² use 2 m. |
| Named roads and washes | All 252.31 km in [roads.json](../src/roads.json) lie on the 1 m grids, at least 166.95 m from their edge. The [boundary highways](../src/highways.json) are separate. |
| Local elevation | All 687,634,703 samples decoded. The range was 12.125 to 1,629.75 m. |
| Shared elevation samples | All 695,794 common positions along 498 neighboring tile pairs matched exactly. |
| Mixed spacing | Across the 142 joins between 1 m and 2 m grids, the largest difference between an intermediate sample and linear interpolation was 0.03125 m. Elevations are stored in 0.0625 m increments. |
| Aerial imagery | All 686,817,280 pixels decoded. Ten source pixels required satellite fill during tiling. Two decoded pixels had all three channels below 10. |
| Image joins | The median per-edge mean absolute difference was 7.00 out of 255 per color channel. The highest was 15.33 between tiles `4_-3` and `5_-3`. Neighboring photo pixels depict adjacent ground, so a zero difference is not expected. |
| Regional backdrop | The 4,608 × 4,608 elevation grid and matching satellite image cover a 73.728 km square at 16 m intervals. Elevations range from −72.375 to 1,984.25 m. |

The Fish Creek Wash test follows points 695 through 545 from Split Mountain Gorge to the Wind Caves trailhead. Over 4.370 km it crosses tiles `16_-3`, `16_-2`, `15_-2` and `15_-1`. Elevation sampled at 1 m intervals rises from approximately 91.82 m to 144.25 m. The track stays at least 222.5 m inside the 1 m coverage area.

## Rechecking the build

Run from the repository root after installing the development dependencies.

```powershell
node --test tests/coverage.test.js tests/terrain.test.js tests/boundary.test.js
```

[coverage.test.js](../tests/coverage.test.js) checks interior holes and the full perimeter, with padded disks covering the space between sample points. It tests 150 m of fine terrain on each side of every named track, inflates every elevation file with the game's decoder, compares edge values, decodes every WebP and checks for empty areas and abrupt color changes. [terrain.test.js](../tests/terrain.test.js) exercises the vehicle simulation along the gorge. [boundary.test.js](../tests/boundary.test.js) checks both sides of the road limits, all perimeter edges and all track vertices.

These measurements describe data coverage and continuity. They do not establish real-world position accuracy or guarantee seamless streaming on every network. The [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) ground elevations, aerial photography and road surveys come from different dates. Wash channels and the visible tire tracks can shift relative to one another.

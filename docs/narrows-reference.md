# The north narrows and the first bend

From [`?check=wall1`](../src/inspection.js) the wash turns left beside a tall west wall. **Keep the high face almost vertical with shallow, broken ledges. Around the turn let the buttress twist with height.** The strongest measured change is in the position and direction of the exposed edges. Their apparent slopes along the wall are small.

## Field evidence

The high cliff on the right at this turn marks the axis of the Split Mountain anticline. The field guide describes pink sandstone beneath redder conglomerate, with a small change in bed angle. [Winker and Kidwell, stop 1-2](https://d3qi0qp55mx5f5.cloudfront.net/geosci/i/basic_pages/WinkerKidwell1996FieldGuide.pdf?mtime=1609607856#page=26) The [photographed arch](anticline.md) near X 32573, Z −1423 is a separate feature about 1.9 km farther south. Keep its distinctive silhouette there.

The sandstone once labelled Red Rock here is now assigned to the lower Elephant Trees Formation. The west bank grades upward into poorly sorted gravel and boulder beds. [PaleoBios field log, mile 1.2](https://escholarship.org/content/qt3km3d2wm/qt3km3d2wm.pdf#page=24) The contact changes laterally from angular to almost parallel. The authors infer southeast tilting during deposition. **Figure 6A** shows the coarse material. Figure 6B shows the different, shattered grey rock encountered farther along the drive. [Dorsey et al., 2011, p. 779 and fig. 6](https://pages.uoregon.edu/rdorsey/Downloads/DorseyEtal2011.pdf#page=9)

The [geological map](https://ndownloader.figshare.com/files/22757705#page=5) and [sandstone samples 02Mr20 and 02Mr22](https://ndownloader.figshare.com/files/22757111#page=8) constrain the reach. The two samples lie roughly 80 and 70 m in plan from the bend using the [same datum assumption as the route study](lithology.md). A mapped 23° dip on the south limb concerns a three-dimensional bed surface. Its intersection with a curved cliff can have quite a different angle. The contact elevation at either face remains uncertain.

## Shape in scene metres

- **Narrows.** Centre X 32840, Z −3300, floor near Y 101.1. Let broad, fine rose-buff surfaces extend down toward the wash. Higher up, use interrupted ledges and rougher, red-brown patches of embedded gravel. The strongest upper return bands fall about 1° going south, or 0.5 m over 30 m. Keep irregular pairs around Y 163–166 and 171–174, then broader steps around 179, 184 and 190. The returns cover progressively more ground behind the face at the top. Avoid cutting six equal shelves into the lower wall.
- **Bend.** Centre X 32889, Z −3210, floor near Y 102.1. A low rounded nose near Y 119 runs southeast. The most distinct upper rib near Y 135 runs more nearly south. In plan its axis differs by about 30° from the lower one. Let the mass recede west above that rib, with shorter features near Y 142–146. Preserve the recess before the separate cap at X 32863, Z −3230. See [paired floor and high returns](outcrop-sites.md) for floor support and viewing positions.

These are selected horizontal footprints of [D24 observations](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582653.laz) within 0.6 m vertically of each candidate ridge. The axes run in the direction of increasing Z. Span and width cover the central 90% along the two principal axes. A footprint can include gaps, adjacent faces and ground behind the crest. Its width does **not** measure overhang depth.

| Site | Y at origin | Mean X, Z | Long axis X, Z | Span × width (m) |
| --- | ---: | --- | --- | ---: |
| Narrows | 159.6 | 32843.0, −3293.5 | 0.04, 1.00 | 30.6 × 2.6 |
| Narrows | 171.5 | 32840.9, −3298.3 | 0.06, 1.00 | 28.3 × 3.7 |
| Narrows | 183.9 | 32836.6, −3302.2 | 0.03, 1.00 | 32.1 × 8.5 |
| Bend | 118.7 | 32888.2, −3213.5 | 0.82, 0.57 | 15.9 × 1.8 |
| Bend | 131.1 | 32894.2, −3205.1 | 0.50, 0.87 | 20.3 × 2.6 |
| Bend | 135.3 | 32893.6, −3204.5 | 0.43, 0.90 | 19.5 × 1.8 |
| Bend | 141.8 | 32889.4, −3208.3 | 0.46, 0.89 | 21.1 × 3.0 |
| Bend | 146.0 | 32886.2, −3209.5 | 0.50, 0.87 | 20.6 × 2.5 |

## Local photographs and colour

The paths below are relative to the private photography archive. The photographs stay outside the repository.

- `2025/2025-01-15 Anza Borrego/iphone/IMG_7193.JPEG` provides a **distant shoulder** above the bend. Use the [skyline registration](elephant-photos.md) at 1100 × 825. Columns 467–499, rows 162–175 first intersect rock around X 32880–32896, Z −3175 to −3153, Y 189–199. The central 90% of ranges is 259–280 m. The patch has dull rose-grey shadows with median RGB (129, 118, 124). The bright rough bluff blocks sight lines to the bend at Y 135 and to the narrows at Y 160 and 184 just 28–34 m from the camera. This frame provides lighting and upper form references only.
- `2026/2026-11-13 Anza Borrego Geocaching Campout/raw/DSC_1856.NEF` shows a smooth undercut toe. `DSC_1966.NEF` in the same folder shows reflected light in a narrow passage. Neither frame has been matched to these two faces. Avoid importing the strongly inclined slabs from `DSC_1881.NEF` wholesale.

In the [packed NAIP tile](../public/land/16_-2.webp), median RGB is (195, 181, 157) across a 16 × 40 m rectangle centred at X 32838, Z −3300 and (193, 180, 159) over 16 × 24 m at X 32889, Z −3210. These include sunlit tops, shadow and some wash. Use muted warm buff for exposed stone with cooler recesses. Let lighting produce most of that contrast. Neither the camera RGB nor the aerial RGB measures intrinsic rock reflectance. [Imagery provenance](terrain.md)

## Repeating the measurements

Run `python -B scripts/narrows-reference.py` with NumPy, SciPy, laspy and lazrs, the raw tile `11SNS582653.laz` under its [full USGS filename](../scripts/narrows-reference.py) in `.cache`, and the two shipped northern gorge height grids. The script reads no archive files. It reuses the [camera fit](../scripts/elephant-photos.py) to trace the photo patch.

The script bins single, non-withheld class 1 and 2 returns every 1 m along the wall and 0.1 m vertically. The horizontal directions are normalized (0.15, 1) and (0.84, 0.54) from the narrows and bend centres respectively. Positive angles rise along those axes. Subtracting a 1.3 m Gaussian average from a 0.275 m one isolates concentrations of returns. Comparing normalized profiles 3–16 m apart across slopes from −32° to +32° in 0.25° steps gives the following apparent angles.

| Window | Points | All | Source 166 | Other sources | Mean horizontal offset | Mean intensity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Narrows Y 154–194 | 5,974 | −1° | −0.75° | −1.5° | −0.5° | +0.75° |
| Narrows toe Y 105–145 | 1,554 | −1.25° | +11.25° | −8.5° | +24.75° | 0° |
| Bend Y 131–157 | 3,837 | +0.75° | +0.75° | +1° | −2° | +0.75° |
| Bend toe Y 106–136 | 934 | −1.25° | −1.75° | 0° | 0° | −0.25° |

The last two columns repeat the comparison on horizontal shape and laser intensity. They support nearly level upper ridges, with uncertainty even in the sign of the slope. Source groups cover different parts of the same acquisition. Both favour similar upper angles. At the narrows toe just 153 points come from outside source 166. Leave that area free of a prescribed bedding angle. Occlusion, scan geometry and erosion all affect the profiles. These are visual cues for modelling, with no direct measurement of geological dip or hidden undersides.

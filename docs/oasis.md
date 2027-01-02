# The palms and Artesian Well

With the local server running, open one start at a time. Each link puts the Defender on a surveyed approach and faces the landmark. X increases east, Z increases south, and headings are radians clockwise from north.

| Local start | Driver X, Z | Heading | Look for |
| --- | ---: | ---: | --- |
| [Seventeen Palms Oasis](http://127.0.0.1:5178/?start=palms) | 32872, −29869 | −1.34 | Three groups of palms, with a barrel register and bottle-cap post by the southern group on the left |
| [Five Palms Oasis](http://127.0.0.1:5178/?start=five) | 33215.2, −29266.2 | 0.818 | Four living palms and a broken stem above the eroded bank |
| [Una Palma](http://127.0.0.1:5178/?start=una) | 32722.6, −28995.4 | −1.57 | A fallen trunk, exposed root plate, collapsed crown and salt grass on the pale slope |
| [Artesian Well](http://127.0.0.1:5178/?start=well) | 48447.6, −20247.2 | −0.56 | A planted palm, fence opening and interpretive panel. Move a few metres forward to see the trickle in the metal trough. |

These are game views. Player access, water and vegetation can differ from present conditions in the park. The new meshes are scenery only and add no barriers to the roads or vehicle physics.

## What informed the reconstruction

Map points are from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) for [Seventeen Palms](https://www.openstreetmap.org/node/5948954633), [Five Palms](https://www.openstreetmap.org/node/6202522786) and [Artesian Well](https://www.openstreetmap.org/node/1055901665). Una Palma uses a [2023 field observation](https://www.inaturalist.org/observations/146998916) near the fallen tree. That position is a photographic reference. Its use as a tree location and the direction of fall are estimates.

The aerial check used the local 2 m ground images and the underlying [USDA NAIP](https://planetarycomputer.microsoft.com/dataset/naip) red and near-infrared bands. Project UTM zone 11 coordinates to game metres with X = easting − 550000 and Z = 3650000 − northing. The three palm sites use May 3, 2024 imagery from `3311648_sw` and `3311656_nw`. The well uses May 19, 2024 imagery from `3311549_sw`. Bright near-infrared foliage, crown outlines and nearby dark shadows help distinguish a palm cluster from low scrub.

* **Seventeen Palms.** The [USGS San Diego D24 point cloud](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582679.laz) provides canopy heights. Within 37 m east or west and 73 m north or south of (32830, −29898), subtract the median elevation of the nearest eight classified ground returns from each above-ground return. Compare local peaks 2.25 m apart with the aerial crowns. The northern group reaches about 11.6 m and the southern group about 8.8 m. The broad green patch just north of the grove reaches only about 3.2 m and is represented as brush. The selected peaks guide the model. A single tree can produce several peaks, so using them as trunk centers is approximate.
* **Counts and condition.** [Cornett’s 2020 field census](https://palms.org/wp-content/uploads/2021/03/PALMSv65n1p043-050-Cornett-oasis.pdf) recorded 26 adult palms, two juveniles and no open water at Seventeen Palms. This scene uses the 23 palms visible to a [January 2023 field party](https://www.tchester.org/bd/reports/230118.html). That survey also described four living trees and two dead ones at [Five Palms](https://www.inaturalist.org/observations/146999665), and salt grass below the dead palm at Una Palma. Individual palms, the register and vegetation are approximations. [Eric Merrell’s field photos](https://www.ericmerrell.com/news) show the fallen trunk across the mud hills in 2020.
* **Forms and materials.** The [National Park Service description of California fan palms](https://www.nps.gov/jotr/learn/nature/oases.htm) informed the radiating pleats and the layers of dried fronds hanging down the trunk. The [Artesian Well photos](https://www.socalprerunner.com/artesian-well-of-ocotillo-wells-the-oil-to-geothermal-platform-of-1919/) and [field account](https://www.adventureswithdog.com/2019/02/ocotillo-wells-svra/) informed its short feather-leaved palm, iron pipe and fence. The still water surface and small stream portray one instant of a variable flow. The layout, diagram and text on the interpretive panel are original.

## Runtime and checks

The scene builds the plants from seeded geometry and a 512 × 256 procedural texture for split fans, dry fibers, bark and grass. No field photographs or point clouds ship with these modules. Terrain-following contact patches supplement the moving sun shadow map. Each grove uses two meshes. The well adds a reflective water surface and a sign up close. The detailed model appears within 152 m and switches to simpler geometry beyond 182 m. Sites load within 730 m and release beyond 785 m.

Run `node --test tests/oasis.test.js`. The tests read the actual terrain tiles, check the four arrival drives over eight metres, inspect trail clearance and ground contact, and verify seeded geometry and resource disposal.

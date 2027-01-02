# The palms and Artesian Well

With the local server running, open one start at a time. Each link puts the Defender on a surveyed approach and faces the landmark. X increases east, Z increases south, and headings are radians clockwise from north.

| Local start | Driver X, Z | Heading | Look for |
| --- | ---: | ---: | --- |
| [Seventeen Palms Oasis](http://127.0.0.1:5178/?start=palms) | 32872, −29869 | −1.34 | Three groups of palms. Look left for the horizontal barrel between two trunks in the southern group and a short bottle-cap post nearby. |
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

## Palms from the field photographs

The owner's March 2004 Seventeen Palms photographs supply the surface textures. Only small crops of plant material are packaged. The full photographs, people, register lettering and image metadata stay out of the textures.

| Source | Use |
| --- | --- |
| `IMG_2860.JPG`, `IMG_2861.JPG`, `IMG_2863.JPG` | Visual reference for the rounded crowns, broken leaf silhouettes, trunk flare and mass of the hanging skirts |
| `IMG_2865.JPG` | A fan photographed from below, sampled radially from its petiole to follow a folded leaf |
| `IMG_2867.JPG` | Dry torn fans immediately left of the register |
| `IMG_2868.JPG` | Vertical grain rectified from the left trunk above the wire |

The 3D geometry is authored in Three.js. The photographs provide local colour and grain. Each crown uses individual stalks and folded leaves. Mature fans bend back under their own weight and have split tips that extend beyond the main leaf. The overlapping skirts bulge near the upper trunk, taper below and lift on one side. Broken stalks and dry fans lie against the roots. To vary the lean, most living stems begin 12–115 cm from the vertical under their crown, keeping the register pair in place. The texture masks cut between blades where overlapping leaves in the original photograph hide their precise outline. The shapes, ages and condition of individual fronds are estimates.

For the crown revision we measured the supplied [Washingtonia Robusta Palm_01](https://sketchfab.com/3d-models/washingtonia-robusta-palm-01-e59d8c7f054248fbbf32cfe4851b8911) by andre.arq.89 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The model's three petiole groups have 16 ascending, 19 spreading and 48 hanging components. Their median mid-stalk rises above a straight chord were roughly 5, 7 and 14 cm. Those proportions guided the new curved stems. Each near fan separates partway out into six or seven independently bent bundles with extra curled strips on mature leaves. This keeps the broader California fan palm crowns from the photographs and the D24 elevations. No model geometry or textures were imported into the game.

Run `node scripts/palm-textures.mjs` with the local archive mounted or pass the folder of the original 3072 × 2048 JPEGs as the first argument. The script writes [the common atlas](../src/palm-foliage.webp) and [the exposed bark](../src/palm-stem.webp). The game can use the two WebPs without access to the archive.

## Seventeen Palms register

The supplied close photograph, `1-Photo-1.jpg`, shows the hinged circular end of a wooden keg facing out between two exposed trunks. Frayed fans hang over the opening. A cable passes around the trunks, and flat stone wedges support the barrel from below. [The register](../src/register.js) models these parts separately from the short bottle-cap post.

The opening is in the southern group. Its centre is at X 32847.28, Z −29854.14, 1.04 m above the local ground. The door faces east, about 45 cm farther out. The two trunks are 1.23 m apart and each has a radius near 37.5 cm beside the wire. The stems bend back toward their individual surveyed crowns above the opening. These dimensions, the viewing direction and the exact bases are estimates from the photograph and the available space between the aerial crowns.

The close view picks up the pair of dark scars on the left stem, narrow vertical furrows and shorter cracks running across them. A tile wraps four times around each trunk with about 1.2 mm per texel near the wire. The grain curves differently on each stem. Vertex shading darkens the recess beside the keg and beneath the hanging skirts. Eight extra dry fans, each with seven independently curved strips, hang longer on the outer edges and behind the barrel. The right fringe sweeps down to roughly the height of the door centre.

For a close view look west from the east side of the pair. A CPU line-of-sight check sampled 149 points across the door from 90 viewpoints. The check stepped in 5° increments out to 35° either side of the front axis at distances of 1.11 m and 3.6 m and heights of 0, 35 and 76 cm above the barrel centre. All 13,410 rays cleared both the grove and the exposed trunks even with leaf cutouts treated as solid.

## Runtime and checks

The two photographic crops begin loading during scene setup. If a request is missing or still pending, the affected surfaces use a procedural fallback. Successful image loads are cached for the life of the page, about 3 MiB decoded. A second visit reuses the images without a new request and uploads fresh textures. The shared 1024 × 512 photographic atlas uses about 2.67 MiB including mipmaps.

Terrain-following contact patches supplement the moving sun shadow map. Each grove uses two meshes. Close to Seventeen Palms, the register adds one mesh and a 512 × 256 RGBA8 texture for the oak and stone, about 683 KiB including mipmaps. The exposed stems share one more mesh and a 512 × 512 bark texture, about 1.33 MiB including mipmaps, also used for bump shading. Both extra meshes and textures release when the detailed model switches out. The well adds a reflective water surface and a sign up close. The detailed model appears within 152 m and switches to simpler geometry beyond 182 m. Sites load within 730 m and release beyond 785 m.

Run `node --test tests/oasis.test.js tests/palm-textures.test.js`. The tests read the actual terrain tiles, check the four arrival drives over eight metres, inspect trail clearance and ground contact, and verify seeded geometry, texture masks, missing or late image handling and resource disposal.

# Carrizo Gorge by rail

The two markers are **viewpoints** within the game's park boundary. The first shot uses a fixed lens so you can see the curve of the trestle and the position of the freight cars. Driving, zooming or looking around returns to the chase camera.

The [playable map](boundary.md) includes the rail corridor and the dry channel through Carrizo Gorge. You can click or drive across the old boundary near the freight cars and the trestle. At the bridge, map travel places the vehicle on the ground beneath the deck. The timbers, rails and freight cars remain scenery. There is no simulated rail crossing on the elevated deck.

| Local preview | Where to look | Driver X, Z |
| --- | --- | --- |
| [Goat Canyon Trestle View](http://127.0.0.1:5178/?start=goat) | Across the timber supports from the lower canyon. The tall centre bays are wider than the ones at either end. | 26386, 28331 |
| [Carrizo Gorge Boxcars View](http://127.0.0.1:5178/?start=boxcars) | Zoomed across the drainage toward a pale roof and an overturned red body lying in a V. | 25850, 26843 |

These are game views. They do not describe public access or real driving routes.

## Railway and trestle

The game shows 3.596 km of exterior track in eight streamed sections. [The alignment](../src/carrizo-data.js) follows OpenStreetMap's disused Desert Line through the canyon past the [main bridge](https://www.openstreetmap.org/way/56462390) and the [smaller timber spans](https://www.openstreetmap.org/way/56462356). Map data © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). Visible track ends near the tunnel entrances. The portal faces are scenery. There are no simulated underground routes. The lesser bridges and track elevations are estimates tied to approach grades on the local one-metre terrain.

I checked the bridge against the [USGS San Diego County D24 point cloud, tile 11SNS576621](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS576621.laz). Local X is UTM 11N easting minus 550000, Z is 3650000 minus northing. In the box X 26322–26598, Z 28250–28535, Y 620–720, 17,543 of the 1,311,884 returns are class 17 (bridge deck).

- Projecting the deck points across the initial line revealed an offset approaching 9 m at the bend. I fitted a smoothed curve between the 4.5th and 95.5th transverse percentiles in overlapping three-metre slices. The resulting deck measures about 194.7 m. Its centre is near X 26484.47, Z 28463.94, or 32.72897° N, 116.18375° W. The track drops from about Y 694.9 to Y 692.5.
- Looking below the deck at class 1 returns reveals the timber frames, called bents. Along-track peaks are spaced roughly 4.55 m apart near the approaches and 6.06 m apart near midspan. The strongest horizontal bands start about 6.55 m below the deck and repeat every 5.5 m. The outer supports spread about 25 cm per metre of descent. [The model](../src/carrizo-rail.js) uses these spacings and seats each post on the local slope. Braces, paired stringers, timber dimensions and the galvanized walkway details are interpretations.
- The [San Diego Association of Geologists account and aerial photograph](https://sandiegogeologists.org/newsletters/2004-06_SDAG.pdf#page=2), [SDSU field photographs](https://stewart.sdsu.edu/mypix/goat-canyon-trestle-preview/), [an oblique view](https://ironhiker.blogspot.com/2014/02/goat-canyon-trestle-piedras-grandes.html) and [views along the deck](https://hikingtales.com/anza-borrego/goat-canyon-trestle-nov-2010/) informed the reconstruction. Only original geometry and generated surface patterns are used in the scene.

## Fallen cars

The two cars are by the Seven Sisters, about 3 km along the track from Goat Canyon. A [view across the gorge](https://allaroundnevada.com/impossible-railroad/), [field photographs of the damaged cars](https://www.mountainbikebill.com/CarrizoGorge.htm) and a [Southern Pacific close-up](https://www.flickr.com/photos/slworking/6193982851/) show their condition. The origin of the wrecks is uncertain.

The [May 1, 2024 NAIP image](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3211623_nw_11_060_20240501) shows the V near X 25841, Z 26515, or 32.74660° N, 116.19045° W. In the [USGS D24 cloud, tile 11SNS575623](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS575623.laz), the high sheet of the western car drops about 9.5 m over its length. The other body has returns labelled as ground across part of its exposed face. I used those heights as a guide and allowed for the rendered terrain in fitting the second shell. The deformation, patchwork steel, loose metal and talus around the cars are estimates. [The freight model](../src/carrizo-cars.js) uses separate roof ribs, doors, handholds, ladders, underframes and stencilled lettering.

## Checks

Run `node --test tests/carrizo-rail.test.js` after installing the expanded terrain pages. These CPU checks use the real driving and camera code. With bare terrain and 50% throttle, the two starts advanced roughly 9.7 m and 18.7 m in four seconds. The first view activates six batches with 85,152 triangles. The second activates twelve with 110,192, including neighbouring spans before frustum culling. The tests also check support contact, both rails at three positions along the curve, the two distinct car inclinations and disposal of the instanced meshes, materials and texture data.

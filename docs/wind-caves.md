# Wind Caves in Fish Creek

[Park below the sandstone](http://127.0.0.1:5178/?check=caves) or [start on Low](http://127.0.0.1:5178/?check=caves&quality=low). Both links use the local development server. The normal game still opens at the Split Mountain anticline. The map distinguishes the trailhead in Fish Creek Wash from the outcrop uphill.

![West-facing sandstone with openings at several heights](screenshots/wind-caves.jpg)

## Survey and field comparison

The [builder](../scripts/wind-caves.py) samples an 82 × 68 m area of the USGS [San Diego County D24 survey](https://www.fisheries.noaa.gov/inport/item/80431). The upper surface combines the existing half-metre gorge DEM with 93,873 nearby laser returns from tile 11SNS582650. The scene uses UTM zone 11N. Easting is X + 550,000, northing is 3,650,000 − Z and Y is elevation in metres. The shell starts at X 32,866 and Z −663.

Chris Toumanian’s Wind Caves photographs guided the modelling. The wider 2024 view shows the offset sandstone fins. The 2025 sequence around DSC_3849, DSC_3856–3861 and DSC_3864 shows the diagonal window, its rim and the pitted beds below. Earlier IMG_0046–0050 views helped estimate the relative size of the lower alcoves. The [Hikespeak trail account and photographs](https://www.hikespeak.com/trails/wind-caves-trail-anza-borrego-desert/), [San Diego Family Travelers gallery](https://sdfamilytravelers.com/wind-caves-anza-borrego/) and [Roger Gervin’s Wind Caves and Elephant Knees trip](https://rgervin.com/photos2024/20240403WindCavesElephantKnees/thumb.html) provided additional views of the site. The game does not ship these reference photographs.

Airborne lidar leaves blind spots under ledges. The rooms, estimated widths and depths, and exact positions of the smaller pits are interpretations. The builder carves intersecting voids in a 10 cm solid field, adds local erosion along dipping beds and extracts the surface. It bakes sky visibility over 36 directions and a separate ray towards the fixed sun. The interior receives warm reflected light. The ground under the fins is replaced only after both the new roof and its floor data have loaded.

![The main pierced window seen from the side](screenshots/wind-window.jpg)

## Runtime and checks

An offline smoothing pass rounds the aperture lips before export. The compressed file holds 46,000 triangles for nearby views and 11,000 for Low or beyond 115 m. The game requests it within 475 m, outside the startup budget at the anticline. Both levels share the same tyre surface and collision geometry. The vehicle rides on the highest surface. The openings are visual features and do not provide a driving route through the rock. Camera clearance samples the triangles separately.

Place [the source tile](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS582650.laz) in `.cache` next to the project’s terrain working files. Use the [point-cloud environment](point-cloud.md) plus scikit-image and fast-simplification. If changing the survey, refresh the cached `wind-caves-xyz.npy` extraction too.

```powershell
python scripts/wind-caves.py
node --test tests/wind-caves.test.js
```

The tests send rays through the window, into a closed chamber and above the bridge on both meshes. They also check roof contact, clearance, the file size limit and malformed input. The [overview](http://127.0.0.1:5178/?check=caves&still) and [window](http://127.0.0.1:5178/?check=chamber&still) are fixed inspection lenses. The photographs above are WebGL captures using those lenses with the driving overlay hidden.

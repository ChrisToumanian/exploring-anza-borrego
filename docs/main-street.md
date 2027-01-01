# Main Street Event Center

The site is west of Main Street, about 150 m north of SR 78. The three open shelters share a center at **X 29166.14, Z −18294.68** (UTM zone 11N, about 33.15052° N, 116.15111° W). The map pin and the playable approach are distinct. A good drive-in view starts at X 29225, Z −18299, heading −1.571 radians.

## Survey evidence

* The [California State Parks commission report, page 225](https://ohv.parks.ca.gov/pages/1140/files/OHMVR-Commission-2017-Program_Report-FINAL-Mar2017_web.pdf#page=225) identifies three shade ramadas, group cooking and seating facilities, a 10 ft fire pit and a nearby combination restroom/shower building with sinks. The [2019 irrigation notice](https://ceqanet.lci.ca.gov/2019100521/2) identifies eleven irrigated trees, concrete foundations and a metal tube perimeter.
* The [USGS 3DEP San Diego D24 point cloud, tile 11SNS579668](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS579668.laz) gives the structure heights. The [May 3, 2024 USDA NAIP tile](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3311655_se_11_060_20240503) supplies 60 cm color and near-infrared evidence for roof outlines, material colors and woody plant positions. [State Parks vegetation mapping](https://services2.arcgis.com/AhxrK3F6WM8ECvDi/ArcGIS/rest/services/OcotilloWellsSVRA_Vegetation_2022/FeatureServer/0) marks the plaza as developed within a creosote and bursage landscape. Individual tree species are uncertain.
* To reproduce the dimensions, project the tile to game coordinates with X = easting − 550000, Z = 3650000 − northing. Estimate ground level at each return as the median of the nearest seven class-2 returns. About 7,800 high points within 19 m of the plaza fit a common radial surface with a robust Cauchy loss. The fitted roof altitude in metres is **95.091 − 0.1558 × radius**. The median absolute residual of the fitted high returns is about 1.6 cm. This measures the fit of a smooth roof surface, not the positional accuracy of all in-game details.

| Feature | Local measurements or reconstruction |
| --- | --- |
| Red roofs | Radius 10.1 to 17.89 m. Angles clockwise from east span 14.4–66.6°, 83.9–176.7°, and 193.9–246.4°. |
| Steel perimeter | Fitted radius 25.60 m and typical height 1.06 m. The east opening is widened for the vehicle. |
| Restroom and showers | Center offset +39.61 m east and +6.08 m south, 10.50 × 9.40 m roof, ridge elevation 92.408 m, yaw about 5°, pitch 0.248. |
| Main Street frontage | Isolated sign-sized returns at offset +95.8, +24.8 and a roughly 9.8 m high mast at +96.9, +15.5. Lettering, fittings and equipment type are interpreted. |

Aerial measurements cannot resolve individual fixtures under the metal roofs. Beam sections, supports, tables, doors, grills, decorative trim and other small details use original geometry. The two dark bands on the restroom roof are interpreted as solar arrays. No park photographs, logos, lidar files or satellite crops are transferred by this module while playing.

## Integration

Create `mainStreet(scene,land.heightAt)`, pass its `exclude` function to desert scatter, and set its `atlas` to the loaded desert atlas. Update it on startup, travel and terrain changes. The pad query uses the same indexed triangles as the visible concrete. Structural bounds approximate the fence, furniture, supports and service building. Roofs limit the chase camera without lifting the vehicle onto a shelter. The map arrival helper keeps clear destinations, including inside the plaza, and looks for nearby clearance only when the proposed vehicle footprint overlaps a built obstruction.

Run `node --test tests/main-street.test.js`. CPU tests inspect measured roof heights with mesh rays, drive through the east entrance in both directions, check the fence and service block response, verify the Main Street corridor remains clear, and check disposal of local resources. The visible site uses four static meshes and one instanced foliage batch, about 32,100 triangles. Outside 590 m its meshes and contact data are released.

# Arroyo Tapiado mud caves

Start on the wash at [Plunge Pool Cave](http://127.0.0.1:5178/?start=mud), look up the gully toward [Chasm Cave](http://127.0.0.1:5178/?start=chasm) or see the taller slot at [Carey’s Big Mud Cave](http://127.0.0.1:5178/?start=careys). These are three exterior reconstructions. The shadowed lips turn into closed recesses a few metres inside the bank. The vehicle stays outside. No underground route or navigational survey is implied.

## Identifying the sites

I registered the wash bends on [Tranafob’s 2022 field map](https://commons.wikimedia.org/wiki/File:Anza_Borrego_Mud_Caves_Map.png) to the road and drainage features on the elevation model. The relevant controls include the tight pair of bends by Rubble Canyon, the long run southeast from the plunge pool, and the turn south toward Bridge Canyon. The map is CC0. I used its labelled line ends rather than its camera metadata, which puts the longitude east of Greenwich.

The [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) also mark individual openings. Their nodes give approximate locations with generic names. The field map supplies the names. In particular, Big Mud Cave near Footprint Canyon and Carey’s Big Mud Cave farther down the wash are distinct. I chose the final feature positions at the heads of drainages or below projecting banks in the USGS survey. Offsets from the markers range from about 4 to 12 m. These are game positions, in metres with X east, Z south and Y up. Add 550,000 to X and subtract Z from 3,650,000 for UTM zone 11N.

| Site | OSM node in scene X, Z | Model mouth X, Z | Approximate sill Y | Geometry |
| --- | --- | --- | --- | --- |
| Plunge Pool | [25,265.1, 6,477.9](https://www.openstreetmap.org/node/2655260927) | 25,261.7, 6,481 | 268.4 | Deep projecting shoulder on the north bank, drain bending right under the lip |
| Chasm | [25,624.2, 6,669.8](https://www.openstreetmap.org/node/2655260925) | 25,619.6, 6,681 | 263.8 | Narrow mouth at the head of a small rising side wash |
| Carey’s | [25,801.5, 6,782.8](https://www.openstreetmap.org/node/12735684792) | 25,810, 6,783 | 260.3 | Taller, asymmetric entrance set back behind the roadside slope |

[Robert Baran’s Plunge Pool trip](https://www.anzaborrego.net/2010/04/04/revisiting-the-mud-caves-in-arroyo-tapiado/), [Alexander Kunz’s Chasm and Carey’s photographs](https://www.alex-kunz.com/arroyo-tapiado-mud-caves/) and the [Arroyo Tapiado entrance views](https://theadventureportal.com/poi/anza-borrego-state-park/arroyo-tapiado-mud-caves/) informed the pale silt, fine sediment bands, narrow meandering sections and loss of light around the bends. The photos and field map are references only. The pack contains no external imagery.

## Survey and accuracy

The [builder](../scripts/mud-caves.py) uses USGS 3DEP San Diego County D24 tile 11SNS575643. The half-metre bare-earth grid provides the banks and floor. Non-withheld class 1 and 2 laser returns constrain projecting faces above the Plunge Pool and Carey’s mouths. At Carey’s, weak and multiple echoes on the north bank would otherwise introduce a false mass several metres high. The lower Chasm drainage follows the bare-earth surface directly. Airborne returns do not resolve the passages. Mouth widths, heights, partial interiors and small eroded grooves are interpretations.

The generator prints a fit check against bright single returns in the central footprint, over 25 cm above the backing surface. It reports each return’s distance to the nearest detailed mesh vertex or triangle centre. This tests registration of the exposed banks using a subset of the same survey. It cannot establish the accuracy of the hidden voids.

| Site | Local laser returns | Returns checked | Median / 95th percentile | Triangles near / far |
| --- | ---: | ---: | ---: | ---: |
| Plunge Pool | 11,790 | 3,676 | 11 / 43 cm | 25,099 / 5,019 |
| Chasm | 9,898 | 3,835 | 11 / 25 cm | 12,899 / 2,579 |
| Carey’s | 10,849 | 2,730 | 10 / 32 cm | 17,600 / 3,519 |

## Loading and validation

The three sites share a 495,219-byte compressed pack. [The loader](../src/mud-caves.js) requests it with terrain page `12_3`. The builder samples solids every 8 cm, extracts two mesh resolutions and bakes sky visibility in 44 directions plus the fixed sunset. The cave and its bank use the same world-space terrain shader and exposure. Sky visibility falls off inside the recess. Low quality or a viewing distance over 100 m selects the smaller mesh. Tyres and camera clearance always use the detailed geometry.

Only after the entire pack passes validation does the loader lower 754 bank posts in the resident copy of the page. The original page on disk remains intact. The new shell overlaps its backing surface. The nearest edited post is 4.77 m from the mapped road centre. The highest surface supports the tyres, so the recesses cannot become drive-through tunnels. Each freshly decoded copy receives the correction once. If the optional pack fails, the original elevations remain available for driving.

To reproduce, place the USGS [native elevation TIFF](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/TIFF/USGS_OPR_CA_SanDiegoCo_D24_11SNS575643.tif) and [laser returns LAZ](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS575643.laz) in `.cache/mud` with their original filenames. The local environment uses NumPy, SciPy, rasterio, laspy with lazrs, scikit-image 0.26 and fast-simplification 0.2.0. Run from the project root. An optional output path on the builder writes a comparison file instead.

```powershell
python scripts/mud-caves.py
node --test tests/mud-caves.test.js tests/wind-caves.test.js
```

The [CPU tests](../tests/mud-caves.test.js) trace separate rays at mouth and roof level on both resolutions. They verify the dark returns, buried edges, page reloads, failed loads and road height across a six-metre strip. They also drive forward and reverse from each map stop and check the actual chase camera’s view. A separate approach test drives directly at the Plunge Pool lip and reverses back out.

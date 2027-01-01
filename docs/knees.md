# Elephant Knees from Wind Caves

Looking south-southwest from Wind Caves, two high shoulders rise above the fluted north wall. A lower saddle separates them. The [Peakbagger summit listing](https://www.peakbagger.com/peak.aspx?pid=132108) gives a LiDAR elevation of 303.4 m at UTM 11N 582061 E, 3649179 N. The highest sampled post in the game is about 3 m away at X 32058, Z 820, elevation 303.50 m. Scene X increases east, Z increases south and Y is elevation in metres.

The [Mud Hills Wash guide](https://www.desertusa.com/thingstodo/du_ttd_mudhill.html) describes oyster shell beds on the mesa. The [west loop field notes](https://borregohiking.com/hiking/2015_elephant_knees_west_loop.html) describe a brown upper layer and eroded mudstone below. Chris Toumanian’s Wind Caves photographs, including `IMG_4085` and `DSC_3839`, guided the appearance of the two crests, the darker rim and the warmer, pale flutes. The game does not distribute or project these photographs. The visual transition 9–20 m below the local crest is an estimate. It has no measured stratigraphic thickness.

## Survey and display

[The builder](../scripts/knees.py) reads the USGS [San Diego County D24 survey](https://www.fisheries.noaa.gov/inport/item/80431). It combines the original 0.5 m elevation tiles `11SNS581649` and `11SNS582649` across the northern face with the [1 m USGS 3DEP tile](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SanDiegoCo_D24/0_file_download_links.txt) `11_x58y365` on the southern margin and for longer shadow rays. It resamples to integer metre posts, follows both shoulders at 2 m intervals and adds vertices where an initial triangulation misses ridges or gullies. The 56,000 selected posts form 111,694 triangles across X 31488–32896 and Z 352–1376.

The compressed mesh stores local slopes, sky exposure, visibility toward the fixed sunset, small luminance variations from USDA NAIP and a cap weight. Its material also uses the regional color map. Contains modified Copernicus Sentinel data 2025. See [terrain sources and credits](terrain.md) for acquisition details.

[The renderer](../src/knees.js) brings the mesh in between 360 and 820 m from its footprint and fades it out between 3.1 and 4.1 km from its centre. The outer rim extends under the ordinary terrain before the [interior overlap](../src/knees.glsl) lowers that terrain. The base grid remains in place if loading fails. Wheel contacts and camera probes retain the normal local elevation data.

## Rebuild and check

Use the [terrain build](terrain.md) through the aerial tile stage, including `ranges.py` and `gorge.py`. Keep the three source GeoTIFFs and `.cache/regional.npy` in the project cache, plus `public/land/15_0.webp` and `16_0.webp` in the game. From the repository root, using the terrain guide’s Python environment, run

```powershell
& $py -m pip install scipy
& $py scripts/knees.py --check
node --test tests/knees.test.js
```

The Python command rewrites `public/land/knees.bin`. The optional comparison uses 139,935 one-metre samples above 202 m on the north face. It also checks the ridge outline from the approximate viewing position (32914, 226.46, −633) on 541 bearings from 192° to 219°. The skyline error converts the difference in apparent slopes to vertical metres at each reference crest. At 204°, 207° and 211° the reference heights are approximately 303, 289 and 302 m.

| Surface | Face RMS error | Skyline RMS error |
| --- | ---: | ---: |
| Regional 16 m elevation grid | 2.457 m | 3.870 m |
| Elephant Knees at full detail | 0.126 m | 0.043 m |

These figures measure interpolation against the same resampled survey used to build the mesh. They do not establish absolute accuracy, the exact historical camera position or agreement with every rendered pixel. The comparison isolates the ridge and excludes foreground obstructions. The Node tests also check triangle winding, closed internal seams, the lower saddle, distance transitions and a truncated asset.

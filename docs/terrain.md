# Building the Anza Borrego landscape

The game ships with its terrain, aerial images, surface textures and sky. For local play, run `npm ci` and `npm run dev` from the repository root, then open [the local game](http://127.0.0.1:5178/). The browser streams files from the game server. It needs no GIS account, map API or original photo archive.

The [original coverage audit](terrain-audit.md) records measurements for the first 795.56 km². The [park expansion](park-expansion.md) describes the current terrain and [boundary notes](boundary.md) explain how the park outline, road corridors and earlier driving area fit together.

## Source data and credits

| Layer | Source and processing |
| --- | --- |
| Close elevation | U.S. Geological Survey [3DEP 1 m bare-earth digital elevation models](https://data.usgs.gov/datacatalog/data/USGS%3A77ae0551-c61e-4979-aedd-d797abdcde0e), public domain. The build uses 28 [San Diego County D24 tiles](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SanDiegoCo_D24/0_file_download_links.txt) and five [Salton Sea EarthMRI D21 tiles](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SaltonSea_EarthMRI_2021_D21/0_file_download_links.txt) for the eastern edge. These are gridded elevations derived from LiDAR. |
| Distant mountains | Four [USGS ⅓ arc-second DEMs](https://www.usgs.gov/3dep-product-news), n33w116, n33w117, n34w116 and n34w117, resampled onto a continuous 16 m grid. |
| Local color | NAIP imagery provided by USDA Farm Service Agency, May 1 and 3, 2024. The [Microsoft Planetary Computer catalog](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip) identifies Esri and Microsoft as processors. Five source quads around the eastern washes use the original 0.6 m pixels. Another 37 use 1.2 m overviews. The game stores resampled RGB at 1 or 2 m. |
| Regional color | **Contains modified Copernicus Sentinel data 2025.** Sentinel-2B Level-2A scene `S2B_11SNS_20250723_0_L2A`, July 23, 2025, from the [AWS Sentinel-2 archive](https://registry.opendata.aws/sentinel-2-l2a-cogs/). Red, green and blue bands B04, B03 and B02 are resampled from 10 to 16 m and tone-mapped. The true-color composite also fills isolated missing aerial pixels. [Copernicus licence](https://ewds.climate.copernicus.eu/licences/ec-sentinel) |
| Roads | U.S. Census Bureau [TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer) and the LiDAR correction described in [boundary.md](boundary.md). The separate [track extract](../src/roads.json) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). |

[USDA describes its aerial photography and digital orthophotography as public domain](https://www.fpacbc.usda.gov/geospatial-services/customer-services). The Microsoft catalog's collection-level license field says `proprietary`. The files used here are the USDA imagery, cropped and resampled from the hosted GeoTIFFs.

### Ground, rock and sky

The [Poly Haven assets are CC0](https://polyhaven.com/license). [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) by Dario Barresi, [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) by Rob Tuytel and [Quarry Wall 02](https://polyhaven.com/a/quarry_wall_02) by Dimitrios Savva supply the close detail. [pack-scans.mjs](../scripts/pack-scans.mjs) stores the two horizontal components of each OpenGL normal map in red and green, with normalized diffuse brightness in blue. One texture lookup supplies both surface orientation and color variation.

The [fixed sky](clouds.md) uses [Qwantani Sunset](https://polyhaven.com/a/qwantani_sunset_puresky) and [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest. These panoramas supply lighting and clouds. The mountain silhouettes come from the terrain.

Chris Toumanian's three Fish Creek photographs supply the local rock patterns. [pack-rock.mjs](../scripts/pack-rock.mjs) takes the upper 41.2%, 49.5% and 49% of the frames in the order below, removes broad exposure differences and blends opposite edges. It stores the three grayscale patterns in separate channels of `public/materials/fish_creek.jpg` at 2,048 × 640 pixels. The original photos and their metadata stay outside the game. The patterns give rock faces a local appearance without fixing a particular photograph to a surveyed cliff.

## Split Mountain Gorge

The [original USGS survey](https://www.fisheries.noaa.gov/inport/item/80431) provides a 0.5 m bare-earth grid. [gorge.py](../scripts/gorge.py) reads 18 of the original San Diego County D24 GeoTIFFs and packs three adjoining 1,536 m squares. The corridor runs from X 31,872 to 33,408 and Z −4,608 to 0. [Vehicle ground probes](../src/gorge.js) and [terrain vertices](../src/relief.glsl) use the same 32 m smooth blend into the surrounding 1 m grid. On the GPU, separate texture arrays store the three survey grids and the four active base grids. Incoming base tiles replace only the changed array layers.

The default spawn is at X 32,573.32, Z −1,431.27 beside the west wall. The [Split Mountain study](anticline.md) explains how a multi-view reconstruction and the airborne point cloud place the fold and give it depth.

Elsewhere the shader blends overlapping crops of six local rock samples. Every triangle of a world-space sampling grid interpolates among offsets, reflections and scales. Two sizes of this pattern break up repeating fissures. Explicit texture gradients keep the transitions stable as the camera moves. Sloped aerial color is normalized to reduce the effects of baked shadows. The cracks, bedding and color in areas hidden from aerial view are inferred.

## Rebuilding from source

Run the following PowerShell commands from the root of a separate build copy. For a complete refresh, start with an empty `public/land` directory in that copy. Existing orthophotos are skipped, even with `--fill`. Keep `public/materials/fish_creek.jpg` if the three original photographs are unavailable.

The tested tools were Node 24 and Python 3.12. The source GeoTIFFs alone occupy about 18.1 GB in `.cache`. The resulting `public/land` directory is about 461 MB. The cache also holds the aerial catalog, scan files and intermediate elevation grid. Reusing it avoids repeat downloads. To use the project's existing Python environment, set `$py` to that interpreter instead of creating another one.

```powershell
npm ci
python -m venv .cache/terrain-env
$py = ".\.cache\terrain-env\Scripts\python.exe"
& $py -m pip install requests numpy rasterio opencv-python-headless Pillow shapely pyproj
```

The checked-in [boundary data](../src/boundary-data.js) and [roads](../src/roads.json) determine which tiles are generated. To intentionally update those inputs, run `& $py scripts/boundary.py` first and review the output. That script queries live sources and can change the routes or tile selection.

```powershell
& $py scripts/download.py
& $py scripts/east.py
& $py scripts/ranges.py
& $py scripts/terrain.py --rebuild
& $py scripts/gorge.py --out public/land
& $py scripts/satellite.py
& $py scripts/aerial.py --full
& $py scripts/aerial.py
& $py scripts/complete_ortho.py
& $py scripts/ortho.py --fill
& $py scripts/materials.py
node scripts/pack-scans.mjs
```

- Run `ranges.py` before the elevation build. It retrieves the two eastern regional DEMs and writes `ranges.bin`, `.cache/regional.npy` and a preliminary satellite image. Run `satellite.py` afterward to replace the preliminary image with the graded three-band version.
- Both aerial commands are necessary. `--full` retrieves only the five priority quads. The second call fetches overviews of the remaining quads. `complete_ortho.py` adds three border quads. The overview files contain just the lower-resolution pyramid, so read them with Rasterio's `OVERVIEW_LEVEL=0`.
- `ortho.py --fill` substitutes satellite color only where a partially covered tile has holes. If an entire source quad is missing, check the catalog and download logs before accepting the output. The [coverage tests](../tests/coverage.test.js) check the resulting files and joins.

To repack the cliff texture from the original archive, pass paths to the two sets of three frames in this order. Substitute the archive locations for the sample directory.

```powershell
node scripts/pack-rock.mjs "photos/DSC_2073.jpg" "photos/DSC_2119.jpg" "photos/DSC_1796.JPG"
node scripts/pack-rock.mjs --beds "photos/DSC_1916-preview.jpg" "photos/DSC_1991-preview.jpg" "photos/IMG_0043.JPEG"
```

Run `node --test tests/coverage.test.js tests/terrain.test.js tests/boundary.test.js` after rebuilding. [Desert scenery](desert.md) documents the separate vegetation and stone generation.

## From elevation grids to the windshield

The game uses metres in UTM zone 11 north. World X is easting minus 550,000 and Z is 3,650,000 minus northing. Positive Y is elevation. The regional grid uses WGS 84 / UTM 11N. The close USGS and USDA products use NAD83 / UTM 11N and share the same numerical grid in this build. Small registration differences can remain.

[terrain.py](../scripts/terrain.py) selects 2,048 m squares within 1,050 m of the play area. Tiles within 150 m of a named track use 1 m spacing, and other tiles use 2 m. The manifest records the column, row and spacing. Neighboring tiles share their perimeter samples. Heights use 1/16 m increments, row and column differences and DEFLATE compression. A [worker](../src/decode.worker.js) reverses that packing. [land.js](../src/land.js) loads four nearby tiles, prefetches the next row or column and supplies the vehicle's interpolated ground height.

[Nested terrain grids](../src/clipmap.js) follow the vehicle. The inner grid has 0.25 m spacing on the wash floor. [Steep faces](cliff-detail.md) subdivide down to 0.03125 m horizontally, with measured 3D normals where available. Its edge vertices converge on the coarser grid to reduce visible jumps. [Elevation](../src/relief.glsl) blends into the regional model between 590 and 992 m. [Surface color](../src/surface.glsl) blends from aerial photography to the satellite scene between 510 and 970 m. [Road masks](../src/trails.js) guide painted asphalt, sand and overlapping tire marks.

[Four Fish Creek ledges](rim-audit.md) use separate surfaces where the laser saw multiple elevations. Their lower surfaces share corrected heights with the suspension. A [procedural model of the projecting beds](side-fit.md) fits the sides to sparse returns and fills the space between them. [Two additional exposures at Elephant Trees](elephant.md) use a side view of the point cloud to reconstruct projecting conglomerate above the existing floor. Most terrain still has one elevation per horizontal position, which cannot represent overhangs or cave interiors. The field photographs, surface normals, plants, stones and tire impressions add visual detail. The vehicle follows the elevation grid with additional clearance at the anticline. The imagery and elevation sources span different dates, so wash channels, tracks and shadows can disagree. This is a game landscape and is unsuitable for navigation.

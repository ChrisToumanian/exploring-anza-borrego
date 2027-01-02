# Driving limits, highways and wash tracks

The expanded boundary encloses **2,762.85 km²**. Its 1,286 vertices describe a perimeter of 219.98 km. It includes the original Fish Creek area, Ocotillo Wells, Fonts Point, Clark Dry Lake, Galleta Meadows and Superstition Mountain. The boundary is a game design choice. It does not establish land ownership, vehicle access or safe passage. California State Parks publishes [road conditions](https://parks.ca.gov/?page_id=30308) separately.

## Geographic limits

The [builder](../scripts/boundary.py) projects WGS 84 coordinates to UTM zone 11N (EPSG 32611). Scene X equals easting minus 550,000 m. Scene Z equals 3,650,000 m minus northing, so positive Z points south.

| Coordinate | Minimum | Maximum |
| --- | ---: | ---: |
| Longitude | −116.475808° | −115.735413° |
| Latitude | 32.787934° | 33.368111° |
| World X | −1,085.42 m | 68,044.00 m |
| World Z | −42,294.00 m | 21,865.43 m |

The later expansion supersedes the original hand-drawn east edge and the original restriction north of SR 78. The entire earlier polygon lies within this one. Beginning at the SR 78 and S2 intersection, the northwest side runs through (5100, −26300), (5920, −35550), (8740, −35705) and (9153.5, −35950) to (11800, −42250), west of Clark Dry Lake. This gives each figure at all 47 [Sky Art stops](https://underthesunfoundation.org/downloads/skyartmap-map-march-2026.pdf) at least 735 m of clearance. The real sculptures stand on private land. Follow posted vehicle restrictions and keep to established paths.

The northern line sits about 2.54 km beyond the lake's mapped northern edge. The eastern edge follows the outside of the northbound carriageway of SR 86, continuing for about 13 km beyond the SR 78 junction toward Westmorland. At X 68000, the area closes back southwest through (59900, 5800), beyond Superstition Mountain, to Imperial Highway. The southwest side follows Sweeney Pass Road and S2.

The generator expands the area by 44 m, simplifies within 34 cm and rounds boundary coordinates to centimetres. The closest fitted paved centerline is 43.56 m inside the resulting edge. The [vehicle constraint](../src/boundary.js) adds a 3 m inset for the vehicle centre. Tests verify that a vehicle centre can travel 38 m to either side of each centerline, including both sides of the divided highway. A nominal 8 m from the centerline to the outer pavement edge would leave 30 m beyond the pavement at those test points. Actual shoulder widths vary. Stored coordinates have finer precision than the survey.

## Networks and sources

The [pavement file](../src/highways.json) contains 9 polylines with 8,941 points covering 260.93 km. Both directions of SR 86 count separately. The [mapped input](../scripts/highways-mapped.json) retains the 2,609 original points for [rebuilding the curves](grades.md). The [dirt route file](../src/roads.json) contains 340 polylines with 27,197 points and 281 distinct labels, totalling 1,003.10 km. Both files use `{name, points}` with points in `[x,z]` metres. A name can occur on multiple lines. The file determines the surface even where names match.

- The U.S. Census Bureau's [TIGERweb large-scale transportation service](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer) supplies the S2, Sweeny Pass Rd and Imperial Hwy centerlines. The Census route named Co Hwy S2 turns east onto an older alignment. The game follows the pavement south instead. A 1.35 km straight Census chord near (10060, 1137) misses a bend by up to 40 m. The [USGS 3DEP 1 m elevation tiles](https://www.usgs.gov/3d-elevation-program) x55 and x56 at y365 supplied the road profiles used to correct it. The western intersection snaps to the shared SR 78 node.
- Boundary and road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [Overpass](https://overpass-api.de/) snapshots span January 1, 2027, 21:03:44–21:06:51 UTC. They supply SR 78 and its short divided segment, both directions of SR 86, S22 from Peg Leg Road to SR 86, Split Mountain Road, wash tracks, trails and selected unpaved streets. The builder merges ways by name, removes explicit private and prohibited segments and clips tracks inside the game boundary. It discards fragments shorter than 25 m. The game requires no live map data.
- The [Fish Creek turnoff](https://aegsc.org/chapters/inlandempire/fieldtrips/2024%20-%20AEG-IE%20April%2020%20Field%20Trip.pdf#page=1) matches the junction on the [mapped wash](https://www.openstreetmap.org/way/560629537). [Hikespeak](https://www.hikespeak.com/trails/wind-caves-trail-anza-borrego-desert/) describes turning into the wash where the pavement ends. The game treats Split Mountain Road north of the junction as paved and the 2.26 km continuation south as dirt. Part of this road lacks an explicit surface tag. The original 742 Fish Creek samples before the old eastern cutoff retain their indices, preserving the calibrated gorge landmarks.
- Three unnamed sand tracks near [Blow Sand Hill](https://www.openstreetmap.org/node/1055811690) share the destination label. The game labels the mapped Fonts Wash route **Fonts Point Wash**. On the dry lake approach, Rockhouse Canyon Road leads to Clark Dry Lake Road. Roads and washes change over time. The game does not add a road to the summit or across a protected site just to pass through its map label.

## Reference points

| Place | World X, Z in metres | Location |
| --- | --- | --- |
| SR 78 and S2 | −1042, −12138 | Shared junction |
| SR 78 and Split Mountain Road | 30883, −17614 | North end of the paved road |
| SR 78 and SR 86 | 56772, −15813 and 56802, −15814 | Both carriageways |
| S22 and SR 86 | 46441, −32703 and 46464, −32718 | Both carriageways |
| Split Mountain Road and Fish Creek Wash | 34334, −5963 | Shared pavement, dirt road and wash endpoint |
| Gorge entrance | 33084, −4312 | [Fish Creek Primitive Campground](https://sandiegogeologists.org/newsletters/2019-11_SDAG.pdf#page=7) |
| Wind Caves trailhead | 32350, −888 | [Borrego Sun](https://www.borregosun.com/hike-wind-caves) |
| [Fonts Point](https://www.openstreetmap.org/node/1855036853) | 21429, −30007 | The loop passes within 6 m of the [parking area centre](https://www.openstreetmap.org/way/665257881) |
| [Clark Dry Lake](https://www.openstreetmap.org/way/717025813) | 16995, −38777 | Lake centroid |
| Blow Sand Hill | 28671, −19393 | Sand track within 14 m of marker |
| [Shell Reef](https://www.openstreetmap.org/node/6273583011) | 36874, −22681 | Expressway within 110 m of marker |
| [Pumpkin Patch](https://www.openstreetmap.org/way/53763717) | 36809, −26350 | Trail within 149 m of mapped centroid |

## Refresh and verify

Use Python 3.12 with requests, pyproj, Shapely 2, NumPy, SciPy and Pillow from the repository root. The generator caches upstream replies. A preview outside `src` shows the original projected nodes. When writing to `src`, it archives those nodes, fits the highway curves and updates the mapped bridge indices. For a fresh snapshot, select a new cache directory. Review the preview before rebuilding live terrain and road masks.

```powershell
python scripts/boundary.py --cache .cache/road-sources --out .cache/road-preview
python scripts/boundary.py --cache .cache/road-sources
python scripts/grades.py
node scripts/openings.mjs
node --test tests/boundary.test.js tests/highway-curves.test.js
```

The generator checks clearance along complete line segments. The tests check both shoulders at up to 50 m intervals, the corner projections and margins, and exact shared nodes from the paved network to the main dirt destinations. Other disconnected tracks remain as mapped.

### Galleta Meadows extension

The westward addition covers 14.57 km². Two extra terrain pages, `2_-18` and `2_-17`, complete the 992 m near-field corridor. They sample the USGS San Diego County D24 x55y369 DEM and 2024 NAIP quads 3311645 NE and SE at 2 m spacing. Both had complete source coverage and matched the existing edges without correction. The other 804 pages retain their data and manifest positions.

With the road snapshot and northern terrain cache available, refresh just the limits and these two pages using the following commands. The first command compares the full trail and original highway arrays against the stored inputs before writing. The two terrain commands require the same rasterio, OpenCV and NumPy environment as the northern terrain pass.

```powershell
python scripts/boundary.py --cache .cache/expand --limits-only
python scripts/northern-tiles.py --meadows --rebuild
python scripts/northern-seams.py --meadows --install
node --test tests/boundary.test.js tests/coverage.test.js
```

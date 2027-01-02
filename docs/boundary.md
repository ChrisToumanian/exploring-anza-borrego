# Driving limits, highways and wash tracks

The driving area covers **3,989.65 km²**. It combines the previous game area, all mapped parts of Anza-Borrego Desert State Park, road connections and the intervening gaps. You can cross the dry channels around Goat Canyon Trestle and the freight cars without encountering an interior boundary. Game limits do not establish land ownership, vehicle access or safe passage. California State Parks publishes [road conditions](https://parks.ca.gov/?page_id=30308) separately.

## Park boundary and playable ground

The [California State Parks GIS catalogue](https://www.parks.ca.gov/?page_id=29682) supplies the official [Park Boundaries layer](https://services2.arcgis.com/AhxrK3F6WM8ECvDi/arcgis/rest/services/ParkBoundaries/FeatureServer/0). The California Department of Parks and Recreation identifies the geometry as a simplified reference current to February 2026, with the December 14, 2026 dataset update released under Creative Commons Attribution. [California Open Data metadata and licence](https://publish.data.ca.gov/dataset/park-boundaries).

The [park builder](../scripts/park_boundary.py) requests the native Esri rings of `Anza-Borrego Desert SP` by `GISID='GIS0000441'`, unit 622. It splits the linework at self-contacts and counts the loops enclosing each resulting face. Odd counts designate park land, retaining islands within inholdings. Treating every source ring as an independent filled polygon would include large areas outside the park. The recovered park area and perimeter must agree with the signed area and total length of the 248 input loops before union.

| Layer | Area in km² | Separate pieces | Interior holes | Perimeter including holes in km |
| --- | ---: | ---: | ---: | ---: |
| Earlier driving area | 2,762.853 | 1 | 0 | 219.979 |
| State Parks unit 622 alone | 2,532.668 | 48 | 255 | 1,181.938 |
| Union before road links | 3,889.249 | 22 | 122 | 794.094 |
| First expansion with road links | 3,892.000 | 22 | 126 | 845.350 |
| Playable area after closing gaps | 3,989.655 | 3 | 0 | 499.402 |

The road links add 2.75 km² beyond that union. A 45.25 m radius follows the added highway traces, allowing for the lateral shift of the fitted bends. Four short Coyote Canyon access sections use 10 m on either side to bridge gaps in the park outline. These traces derive from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The overlay preserves connected parts of the earlier driving area even where the park has holes. Detached parcels can be selected on the map where a vehicle fits.

[The runtime](../src/boundary.js) exports `parkRings` for the state unit, `playableRings` for all driving limits and `boundary` for tools checking the earlier terrain. These are unclosed loops of world-metre pairs. Close each separately and use even-odd fill on the map. Exterior loops have positive signed XZ area. The [shipped data](../src/park-boundary-data.js) stores integer deltas in 0.1 mm units to keep intersections stable. The builder checks each decoded shape against the unrounded union in both directions within one such unit. That encoding precision exceeds the survey accuracy.

### Connecting the rail corridor and filling gaps

The first expansion followed parcel boundaries through 126 interior exclusions. Filling those adds 80.76 km², but some cuts connect to the outer edge. The builder uses a 125 m disk to find long channels and adjoining parcels, keeping only additions to the existing area. It fills any newly enclosed holes and preserves short outside corners. South of the trestle the gorge widens. Here a second pass uses a 512 m disk and keeps only the notch containing (26000, 31000). The wider valley east of the gorge remains outside. The two passes together with the interior fill add 97.65 km². The original survey, geographic extremes and previous playable area remain intact.

The minimap shades the resulting three outlines. Map travel and driving use the same 3 m vehicle clearance at the exterior edges. Membership checks use horizontal strips and test all loops crossing the sample row. At corners the solver checks offset lines and circular arcs against neighboring edges. Map travel declines blocked points instead of snapping a click to another parcel.

## Geographic limits

The [original builder](../scripts/boundary.py) projects WGS 84 coordinates to UTM zone 11N (EPSG 32611). The park builder requests the same projection from the service. Scene X equals easting minus 550,000 m. Scene Z equals 3,650,000 m minus northing, so positive Z points south. The coordinate extremes below apply to the full playable union.

| Coordinate | Minimum | Maximum |
| --- | ---: | ---: |
| Longitude | −116.621789° | −115.735413° |
| Latitude | 32.625103° | 33.543433° |
| World X | −14,879.13 m | 68,044.00 m |
| World Z | −61,616.51 m | 39,982.02 m |

### Earlier driving area retained in the union

The [1,286-vertex original perimeter](../src/boundary-data.js) includes the earlier northward extension beyond SR 78. Beginning at the SR 78 and S2 intersection, the northwest side runs through (5100, −26300), (5920, −35550), (8740, −35705) and (9153.5, −35950) to (11800, −42250), west of Clark Dry Lake. This gives each figure at all 47 [Sky Art stops](https://underthesunfoundation.org/downloads/skyartmap-map-march-2026.pdf) at least 735 m of clearance. The real sculptures stand on private land. Follow posted vehicle restrictions and keep to established paths.

The northern line sits about 2.54 km beyond the lake's mapped northern edge. The eastern edge follows the outside of the northbound carriageway of SR 86, continuing for about 13 km beyond the SR 78 junction toward Westmorland. At X 68000, the area closes back southwest through (59900, 5800), beyond Superstition Mountain, to Imperial Highway. The southwest side follows Sweeney Pass Road and S2.

The generator expands the area by 44 m, simplifies within 34 cm and rounds boundary coordinates to centimetres. The closest fitted paved centerline is 43.56 m inside the resulting edge. The [vehicle constraint](../src/boundary.js) adds a 3 m inset for the vehicle centre. Tests verify that a vehicle centre can travel 38 m to either side of each centerline, including both sides of the divided highway. A nominal 8 m from the centerline to the outer pavement edge would leave 30 m beyond the pavement at those test points. Actual shoulder widths vary. Stored coordinates have finer precision than the survey.

## Networks and sources

The [pavement file](../src/highways.json) extends the original nine polylines with connections across the park. Both directions of SR 86 count separately. The [mapped input](../scripts/highways-mapped.json) retains the projected source points for [rebuilding the curves](grades.md). The [dirt route file](../src/roads.json) preserves the earlier 340 lines and adds park tracks. Both files use `{name, points}` with points in `[x,z]` metres. A name can occur on multiple lines. The file determines the surface even where names match.

- The U.S. Census Bureau's [TIGERweb large-scale transportation service](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer) supplies the S2, Sweeny Pass Rd and Imperial Hwy centerlines. The Census route named Co Hwy S2 turns east onto an older alignment. The game follows the pavement south instead. A 1.35 km straight Census chord near (10060, 1137) misses a bend by up to 40 m. The [USGS 3DEP 1 m elevation tiles](https://www.usgs.gov/3d-elevation-program) x55 and x56 at y365 supplied the road profiles used to correct it. The western intersection snaps to the shared SR 78 node.
- Boundary and road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [Overpass](https://overpass-api.de/) snapshots span January 1, 2027, 21:03:44–21:06:51 UTC. They supply SR 78 and its short divided segment, both directions of SR 86, S22 from Peg Leg Road to SR 86, Split Mountain Road, wash tracks, trails and selected unpaved streets. The builder merges ways by name, removes explicit private and prohibited segments and clips tracks inside the game boundary. It discards fragments shorter than 25 m. The game requires no live map data.
- [Park road extensions](../scripts/park-roads.py) use additional [OpenStreetMap](https://www.openstreetmap.org/copyright) snapshots dated January 2, 2027, 05:21:14–05:22:10 UTC. They include San Felipe Road, Montezuma Valley Road, Yaqui Pass Road, part of Sunrise Highway and routes to the Coyote Canyon trailhead.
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

Use Python 3.12 with requests, pyproj, Shapely 2, NumPy, SciPy and Pillow from the repository root. The process uses the retained perimeter in `src/boundary-data.js`, road caches in `.cache/expand` and `.cache/park-roads`, and the State Parks reply in `.cache/park-borders/anza-native.json`. Missing source replies are downloaded. Refreshing them can change topology or route IDs. Review new source geometry against the tests before rebuilding live terrain and road masks.

```powershell
python scripts/park-roads.py --preview
python scripts/park_boundary.py
python scripts/park-roads.py --out src
python scripts/grades.py
node scripts/openings.mjs
node --test tests/boundary.test.js tests/highway-curves.test.js
```

The preview establishes the road corridors. The park builder combines them with the previous area and park, writes the compressed JS and saves `park.json`, `areas.json`, `linked.json` and `playable.json` under `.cache/park-borders` in world metres. The last two files give the playable outlines before and after closing gaps. The last road pass uses the decoded playable shape to clip tracks and check clearance along complete highway segments. Tests check both shoulders at up to 50 m intervals, every corner and edge midpoint, driving and map travel along the old rail exclusion, and exact shared nodes from the paved network to the main dirt destinations. Other disconnected tracks remain as mapped.

### Galleta Meadows extension

The westward addition covers 14.57 km². Two extra terrain pages, `2_-18` and `2_-17`, complete the 992 m near-field corridor. They sample the USGS San Diego County D24 x55y369 DEM and 2024 NAIP quads 3311645 NE and SE at 2 m spacing. Both had complete source coverage and matched the existing edges without correction. The other 804 pages retain their data and manifest positions.

To inspect the earlier Galleta perimeter separately, build a preview into a scratch directory. The current road files include additional routes, so keep this historical preview separate from the active source tree. The two original terrain pages are retained in the expanded terrain.

```powershell
python scripts/boundary.py --cache .cache/expand --out .cache/road-preview
```

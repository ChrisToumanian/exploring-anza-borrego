# Driving limits and wash tracks

The 1,715-vertex game boundary encloses **795.56 km²**. Its perimeter measures 140.18 km. The road limits take priority over the wider red sketch. The eastern edge follows the inside of the sketch. The result is a custom game area, and it does not represent park ownership or legal vehicle access.

## Geographic limits

The source for the north, west and south limits is the U.S. Census Bureau's [TIGERweb large-scale transportation service](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer), queried on January 1, 2027. The script joins four road centerlines from its secondary and local road layers.

| Edge | Centerline selected | Reason |
| --- | --- | --- |
| North | State Hwy 78 | Runs east from the S2 junction to the marked line near Ocotillo Wells. |
| West and southwest | Co Hwy S2 | Follows the Great Southern Overland Stage Route through Shelter Valley and past Agua Caliente. |
| Southeast | Sweeny Pass Rd, then Imperial Hwy | Follows the paved route toward the southeast tip in the supplied map. The Census line named Co Hwy S2 branches east along the old alignment, so following that name alone would cut off Carrizo Badlands. |
| East | User's red outline | Connects the two road intersections with the hand-drawn side. |

The reference is the 1174 × 1009 image supplied with the request. The fit uses Web Mercator at 0.0179224 pixels per projected metre, with the road junction at 33.096709° N, 116.475489° W anchored at pixel (166.18, 235.69). I matched the visible road strokes to the centerlines and sampled the inner edge of the red ink. The east trace is shifted two pixels west to keep the simplified line inside the ink. A pixel represents about 47 ground metres. Treat that side as approximate, particularly around the curves near Ocotillo Wells. The image is unnecessary for rebuilding the data.

The generator projects the closed area to WGS 84 / UTM zone 11N (EPSG 32611), insets its edge by 6 m, simplifies within 0.25 m and rounds to centimetres for storage. A build check verifies the entire resulting ring is inside the source area and more than 5.5 m from the source perimeter. Projecting the result back onto the reference image confirmed that the full polygon is inside the red outline. Road centerlines and aerial photos may differ, especially around bends. Rounding precision does not indicate survey accuracy.

### Visible roads and the S2 bend

[highways.json](../src/highways.json) contains 103.84 km of road centerlines, without the driving inset. SR 78 extends 2 km beyond the playing area at both ends. S2 continues southeast for an extra 2 km on Imperial Highway. The visible geometry and game limits use the same underlying centerlines.

One 1.35 km Census segment bridges a gentle bend in S2 near world (10060, 1137). Cross-sections through the [USGS 3DEP 1 m DEM](https://www.usgs.gov/3d-elevation-program) show the smooth road surface up to about 40 m north of that straight line. The generator records a corrected trace picked from the ground profiles of tiles `USGS_1M_11_x55y365_CA_SanDiegoCo_D24` and `USGS_1M_11_x56y365_CA_SanDiegoCo_D24`. It draws the corrected line and takes the intersection of the original and corrected polygons before applying the inset.

| Coordinate | Minimum | Maximum |
| --- | ---: | ---: |
| Longitude | −116.475304° | −116.090201° |
| Latitude | 32.788388° | 33.159440° |
| World X, easting − 550000 m | −1,038.35 | 35,082.13 |
| World Z, 3650000 m − northing | −19,230.41 | 21,815.02 |

In [boundary.js](../src/boundary.js), `contains(x, z)` tests a point against this ring. After each physics step, `constrain(x, z, margin = 3)` limits the Jeep's centre to a second inset. Intersecting adjacent offset lines keeps the corners clear even at the two narrow tips. The function reports the corrected position, an inward unit normal and whether the limit blocked motion. The default radius is 3 m. Mitered offsets were checked for vehicle-sized radii up to 25 m.

## Track data and attribution

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The separate [roads.json](../src/roads.json) extract is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The snapshot returned by [Overpass](https://overpass-api.de/) was dated 2027-01-01 10:41:21 UTC.

This extract contains 8,659 coordinates on 87 polylines with 66 distinct names, totalling about 252.3 km. It includes Fish Creek Wash, parts of Split Mountain Road, Sandstone Canyon, the two Arroyos, Diablo Dropoff and Pinyon Mountain Road. The script selects named vehicle ways, omits explicitly private or prohibited segments, merges matching segments, transforms to world coordinates, clips inside the play limit and drops fragments shorter than 25 m. A name can occur on multiple disconnected lines. Each point is an `[x,z]` pair in metres. The game requires no live map services.

Mapped lines can be sparse or out of date. Washes can shift between imagery and vehicle surveys. The data does not classify current conditions, openings or safe passage. California State Parks posts [road conditions](https://parks.ca.gov/?page_id=30308) separately.

### Reference points on Fish Creek Wash

The road points run from the interior toward the east edge. Driving toward decreasing indices takes the Jeep through Split Mountain Gorge. The following positions are nearest points on the mapped wash, rounded to one metre.

| Landmark | Approximate world X, Z | Reference |
| --- | --- | --- |
| Gorge entrance at Fish Creek Primitive Campground | 33084, −4312 | [San Diego Association of Geologists, p. 7](https://sandiegogeologists.org/newsletters/2019-11_SDAG.pdf#page=7) |
| Wind Caves trailhead | 32350, −888 | [Borrego Sun](https://www.borregosun.com/hike-wind-caves) and [Hikespeak](https://www.hikespeak.com/trails/wind-caves-trail-anza-borrego-desert/) |

The two landmarks are approximately 4.38 km apart along the wash. The Wind Caves themselves are off the route. The [pavement junction at Split Mountain Road](https://aegsc.org/chapters/inlandempire/fieldtrips/2024%20-%20AEG-IE%20April%2020%20Field%20Trip.pdf#page=1) lies east of the marked limit.

## Refresh and verify

The generated data ships with the game. To refresh from the network, use Python 3.12 with `requests`, `pyproj` and `shapely` 2. Run these commands from the repository root.

```powershell
python scripts/boundary.py
node --test tests/boundary.test.js
```

Review changes to the junctions, coverage and counts when upstream data changes. The tests check both sides of the roads and the eastern line, project every corner and edge, verify a second pass does not move the Jeep again, and check all route vertices against the default vehicle margin.

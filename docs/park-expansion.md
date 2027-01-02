# Park expansion in v0.4.0 and v0.4.1

Open the [sunset overlook](https://www.zipfx.net/anzaborrego?start=sunset), [Goat Canyon Trestle](https://www.zipfx.net/anzaborrego?start=goat) or [overturned boxcars](https://www.zipfx.net/anzaborrego?start=boxcars) on ZIPFX.

The expanded game keeps all earlier driving areas and adds all 48 mapped parts of Anza-Borrego Desert State Park. The first expansion covered 3,892 km². In v0.4.1, filling the 126 interior gaps and connecting narrow corridors including the rail line brings the total to 3,989.65 km² across three pieces. Use the minimap to reach isolated areas. Driving and teleporting use the same limits. Rough terrain can still make a particular landing unsafe. See [boundary measurements](boundary.md) and [road sources and connections](park-roads.md).

## Try the preview

Run these commands from the game directory after installing the packages. Open one game tab at a time.

```powershell
npm run build -- --outDir .cache/park-preview
npm run preview -- --port 4173 --strictPort --outDir .cache/park-preview
```

| Local starting point | What to look for |
| --- | --- |
| [Sunset ridge](http://127.0.0.1:4173/?start=sunset) | Look toward the basin from the ridge south of Heart Attack Hill. Drive away to return to the chase view. |
| [Goat Canyon Trestle](http://127.0.0.1:4173/?start=goat) | Look across the canyon at the curved timber supports. |
| [Boxcars](http://127.0.0.1:4173/?start=boxcars) | Two overturned cars rest at different angles below the railway. Move the camera to leave the long-lens view. |
| [Sunrise Highway](http://127.0.0.1:4173/?start=sunrise) | A paved section above the western escarpment. |
| [Jasper Trail](http://127.0.0.1:4173/?start=jasper) | Head north toward the junction with Montezuma Valley Road. |
| [Coyote Canyon](http://127.0.0.1:4173/?start=coyote) | Start on the northern approach, separate from the lower road. |
| [Sheep Canyon](http://127.0.0.1:4173/?start=sheep) | Return through Collins Valley toward the Lower Coyote bypass. |

![Evening clouds above the basin from the ridge south of Heart Attack Hill](park-preview/sunset.jpg)

The [sky shader](clouds.md) warms the sunlit cloud banks and leaves cooler shadow beneath them. The low eastern sky and the Salton Sea use the same atmospheric color adjustment. Compare [before](park-preview/sunset-before.jpg) and [after](park-preview/sunset-after.jpg) from the same camera at Fonts Point. The draw distance and number of sky textures are unchanged.

## Carrizo Gorge

The [trestle and freight cars](carrizo.md) follow lidar and aerial observations. The timber details, metal surfaces and debris are reconstructions. Both viewpoints sit on the park side of the boundary. The rail corridor stays outside the drivable area. In-game locations do not establish public access.

![Goat Canyon Trestle seen across the ravine](park-preview/goat.jpg)

![Two freight shells below the railway](park-preview/boxcars.jpg)

## Terrain, labels and vegetation

The near terrain contains 1,214 elevation and aerial pairs, including 408 additional pairs and nine upgraded ones. The two intermediate layers contain 328 pages at 4 m spacing and 97 at 8 m. The game [streams nearby pages](midrange.md). The [terrain pipeline](terrain.md) combines USGS elevation data with USDA NAIP aerials. New coverage uses the San Diego County and Salton Sea surveys, with USGS one-third arc-second relief and the regional surface filling gaps. Local grid spacing can be finer than the source measurements.

The western and southern extensions add 136 dirt-road sections. The map also includes 46 labels from the [USGS geographic names archive](https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/). A 48 m mask from [CDFW vegetation data](https://filelib.wildlife.ca.gov/public/BDB/GIS/BIOS/metadata/ds0165.html) guides chaparral, pinyon, juniper, oak and riparian cover. The game estimates individual plant positions using slope, exposure and elevation. The mask runs on the CPU and takes no terrain texture slot.

![Upper Coyote Canyon](park-preview/coyote.jpg)

![Western uplands beside Sunrise Highway](park-preview/sunrise.jpg)

## Rebuild and verify

For maintainers updating the survey, use the [terrain environment](terrain.md) with pyogrio and the existing source cache. The expansion starts from the first 806 entries in the original ordered terrain index. It also uses the earlier regional elevation and imagery in `.cache/wide` and the north and south surveys. The following commands update generated data in place. Fresh queries may return newer survey or road snapshots.

```powershell
python scripts/park-roads.py --preview
python scripts/park_boundary.py
python scripts/park-roads.py --out src
python scripts/park-sources.py
python scripts/northern-tiles.py --park
python scripts/northern-seams.py --park --install
python scripts/midrange.py
python scripts/midrange.py --outer
python scripts/grades.py
python scripts/park-vegetation.py
python scripts/park-names.py
node scripts/grade-audit.mjs
node --test --test-concurrency=3
```

The [grade audit](grades.md) compared 307,410 shared posts and 31,744 intermediate posts across 192 graded pages. The largest height difference at an intermediate post was 3.125 cm. The two intermediate terrain builds checked 604 and 169 shared edges respectively. Tests also cover the entire near-terrain inventory, stationary vehicle support and driving away from all seven starting points above.

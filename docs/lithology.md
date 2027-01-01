# Fish Creek Wash rock faces

Driving south through Split Mountain Gorge, the most useful visual changes are the growing proportion of gravel and boulders in the red sandstone, a grey ledge of shattered rock on the east wall, then finer pale beds on both sides. The ledge descends towards the wash as the road heads south. [PaleoBios field log, miles 1.2–1.9][log] [Miles 2.0–2.3][log2]

## Five inspection views

Start the local game with `?check=wall1` through `?check=wall5`. Positions are the [Jeep starts](../src/inspection.js) in UTM zone 11N, rounded to metres. Left and right are relative to the Jeep. The last column gives art direction inferred from nearby exposures.

| View and side | Easting, northing | Field evidence | Recommended appearance |
| --- | --- | --- | --- |
| `wall1` right, west | 582840, 3653326 | The west cliff exposes pink sandstone below conglomerate. The nearest lower Elephant Trees sandstone samples, 02Mr20 and 02Mr22, are roughly 190 m away, so placement here is tentative. [Winker & Kidwell, stop 1-2][north] [Dorsey et al., sandstone sites][sand] | Broad rosy buff sheets with a rougher red-brown cap. Allow a slight change in bed angle at the contact. Keep deep fractures sparse. |
| `wall2` left, east | 583159, 3652956 | Site 02Me24 in pebbly sandstone lies 32 m away and 04Me01 in conglomerate lies 34 m away. [Sample positions][gps] [Lithology notes][notes] | Add discontinuous pebbly seams and clusters of larger stones in a sandy matrix. Leave stretches of finer material between them. |
| `wall3` left, east | 582887, 3652476 | All three nearby sites 04Me08–10, 27–49 m away, are in Elephant Trees conglomerate. Field photos show boulder-rich debris flows and gravel beds. [Sample positions][gps] [Dorsey et al., figure 6][photos] [Field log][log] | Make this the strongest reddish-brown, coarse section. Vary the size, shape and packing of embedded stones. Use irregular bulges and erosion around stones, with few continuous ledges. |
| `wall4` right, west | 582659, 3651870 | Across the wash, the grey lower megabreccia reaches the floor. Its base at 04Lbx13 lies 114 m northeast of the start. Muddy Lycium beds at 04MPl14 are 116 m southeast. The banks differ here. [Geologic map][map] [Sample positions][gps] [Lithology notes][lycium] [Field log][log] | Keep a mix of rusty gravel and lighter beds on the right. On the **left**, give the grey ledge sharply angular, locally metre-sized blocks in fine rubble. Let pale olive silty beds overlap its southern end. |
| `wall5` right, northwest | 582700, 3651227 | Sandy Lycium beds at 02Mly28 are just 14 m away. The base of the upper megabreccia at 04MPl20 is about 198 m southwest. [Sample positions][gps] [Lithology notes][lycium] [Winker & Kidwell, stops 1-3b–c][south] | Use pale brown sandstone ledges of varying thickness that taper and end, with recessed silty seams. Concentrate shattered angular fragments near the upper contact. Keep the [reconstructed fold](anticline.md) unique. |

## Approximate transitions

Use these ranges only along the [Fish Creek Wash centreline](../src/roads.json) inside the gorge. They are broad material blends inferred from the [mapped contacts][map] and [field stops][log]. Vary the boundaries with height and bank to keep outcrops continuous around bends.

| UTM northing, north to south | World `z` (m) | Blend |
| --- | --- | --- |
| 3653330–3652950 | −3330 to −2950 | Sandy beds to mixed gravel |
| 3652950–3652250 | −2950 to −2250 | Increasingly coarse conglomerate |
| 3652320–3651750 | −2320 to −1750 | Grey rock high on the east wall first, reaching the road near 3651970 N |
| 3651750–3651150 | −1750 to −1150 | Pale silty beds grading into bedded Lycium sandstone |

For the distance checks, convert the [survey's NAD27 decimal degrees][gps] to WGS84 / UTM 11N (EPSG:4267 to EPSG:32611). The four extra [sandstone sites][sand] use the same assumed datum. Compare in plan with `E = 550000 + x` and `N = 3650000 - z` from the [terrain pipeline](terrain.md). Offsets measure proximity to the Jeep, not the exact rock visible from the camera. The field log and the mapped route can diverge where tracks shift across the wash.

[gps]: https://ndownloader.figshare.com/files/22757111#page=1
[sand]: https://ndownloader.figshare.com/files/22757111#page=8
[lycium]: https://ndownloader.figshare.com/files/22757705#page=1
[notes]: https://ndownloader.figshare.com/files/22757705#page=2
[map]: https://ndownloader.figshare.com/files/22757705#page=5
[photos]: https://pages.uoregon.edu/rdorsey/Downloads/DorseyEtal2011.pdf#page=9
[log]: https://escholarship.org/content/qt3km3d2wm/qt3km3d2wm.pdf#page=24
[log2]: https://escholarship.org/content/qt3km3d2wm/qt3km3d2wm.pdf#page=25
[north]: https://d3qi0qp55mx5f5.cloudfront.net/geosci/i/basic_pages/WinkerKidwell1996FieldGuide.pdf?mtime=1609607856#page=26
[south]: https://d3qi0qp55mx5f5.cloudfront.net/geosci/i/basic_pages/WinkerKidwell1996FieldGuide.pdf?mtime=1609607856#page=28

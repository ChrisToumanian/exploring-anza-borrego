# Roads across the expanded park

The [expanded play area](boundary.md) retains the previous road network. The complete map has 379.29 km of paved centerlines in 28 lines and 1,178.70 km of unpaved lines in 476 sections. These are rendered line lengths. They include both carriageways of SR 86 and routes outside the state park. They do not represent an official mileage count or current public access.

## Where to drive

- From SR 78 take San Felipe Road north on S2. The junction with S22 is at X −13170.67, Z −25721.35. Follow Montezuma Valley Road east over the grade. Jasper Trail branches off at X −2604.25, Z −24742.54.
- Palm Canyon Drive leads to Christmas Circle. Both sides of town connect through the roundabout, with mapped one-way approaches. Borrego Springs Road and Yaqui Pass Road give two routes back to SR 78. The eastern S22 meets the original road at X 15374.2, Z −33972.97.
- Drive north on Borrego Springs Road and east on Henderson Canyon Road. At Di Giorgio turn north to the sand at X 8858.66, Z −37520.54. Lower Coyote, the bypass, Collins Valley and Sheep Canyon share exact road nodes. Upper Coyote remains a separate approach. The track layer adds no crossing through the unmapped gap.
- Additional western and southern routes include the park section of Sunrise Highway, Old Culp Valley Road, Bow Willow, Indian Gorge, North and South Indian Canyon, Carrizo Gorge, Mountain Palm Springs, Mortero and Jojoba. The clipped section of Sunrise Highway has no direct junction with the other paved roads. Some trails and detached park parcels have no continuous approach within the driving boundary.

## Data and fit

The [park road builder](../scripts/park-roads.py) queries six small regional extracts from [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright) through the [Overpass service](https://overpass-api.de/). The added snapshots span 2027-01-02 05:21:14–05:22:10 UTC. The source coordinates are transformed from WGS84 into UTM 11N metres. World X is easting minus 550000 and Z is 3650000 minus northing. The California State Parks [road map](https://www.parks.ca.gov/pages/638/files/FlowerMapABDSPMarch17.2017.pdf) and [park information](https://www.parks.ca.gov/?c=wtrd&page_id=638) give regional context. The map is a historical reference. Always consult current park notices and posted restrictions before visiting.

The first nine mapped paved alignments and all 340 previously mapped dirt lines keep their source order and coordinates. A new junction on an old alignment becomes a locked point in the [fit](grades.md), so nearby fitted chord endpoints can shift slightly. The new survey adds about 118.36 km of pavement and 136 dirt sections spanning 175.60 km. The builder joins ways by name, filters out paved surfaces, explicitly private or prohibited motor access and known hiking routes, and clips additions 5 m inside the playable mask. It restores continuations of existing dirt lines beyond their old clip. A 25 m minimum discards short intersection fragments. Some unnamed trails, service drives, local streets and trail restrictions are absent.

The fitter keeps Henderson Canyon Road as two arms meeting Di Giorgio at separate T junctions. It corrects both ends of the Christmas Circle loop with a shared tangent. These changes keep the sharpest turn between successive pavement chords below 3.5°. The two tightest road types use a 28 cm sampling step before adaptive simplification. The added road profiles use the same center, shoulder, crossfall and tile edge rules as the original routes. New S1, S2, S3 and S22 shields and delineators are reconstructed roadside details. Their positions are estimates.

The remote [road index](../src/highway-atlas.js) uses the first 192 rows of the existing wide RG8 road layer. Its directory covers 176 by 128 squares of 512 m. An occupied square refers to 64 cells. The 42,653 segment references use six 16-bit words each. Cell counts and dash phase use one byte apiece, and the last word packs a two-bit road type and two seven-bit stripe gaps. The combined near and wide textures still use 16 MiB and one texture unit. The [atlas tests](../tests/highway-atlas.test.js) sample 236,286 positions with a maximum encoded centerline error of 5.35 mm. Actual registration uncertainty is higher.

## Reproduction

Use the Python environment described in [terrain](terrain.md) with requests, pyproj, NumPy, SciPy, Shapely 2 and Pillow. Run from the game root. The existing local snapshots are in `.cache/expand` and `.cache/park-roads`. New network queries can return different ways. Review changes to names, junctions, route IDs and park crossings before accepting an update.

```powershell
python scripts/park-roads.py --preview
python scripts/park_boundary.py
python scripts/park-roads.py --out src
python scripts/grades.py
```

The first pass writes the mapped highway and lower Coyote corridors for the boundary builder. The second road pass reads the packed game polygons, refits the centerlines and preserves the 57 matched bridge chords. Without `--out src` that pass writes only to `.cache/park-roads/fit`. Generate grades after installing the matching local terrain pages. The older `scripts/boundary.py` is used through its helper functions and produces only the earlier region when run alone.

The following checks use the installed data offline.

```powershell
python scripts/highway_curves.py --check
node scripts/openings.mjs --check
node scripts/grade-audit.mjs
node --test --test-concurrency=1 tests/park-roads.test.js tests/grades.test.js tests/trails.test.js tests/dirt-paths.test.js tests/highway-curves.test.js tests/highway-atlas.test.js tests/roadside.test.js tests/road-clearance.test.js tests/bridge-rails.test.js tests/underpasses.test.js
```

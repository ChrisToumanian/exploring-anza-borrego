# Ocotillo Wells geological locations

The land survey defines the major hills. Additional geometry represents the material exposed at the three map pins. Individual concretions, fossil fragments, small drifts and the small brown signs are procedural interpretations. Actual protected rock and fossil areas should be respected. The simulated contacts and markers are unsuitable for route finding.

## Field references and placement

[California State Parks](https://ohv.parks.ca.gov/?page_id=1217) and [California Geological Survey GeoGem 55](https://www.parks.ca.gov/pages/734/files/CGS_SR230_GeoGems.pdf#page=234) describe the erosion-resistant sandstone concretions, the former marine environment and the windblown dune. Site positions and local roads come from © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).

* [Pumpkin Patch](https://www.openstreetmap.org/way/53763717) is near (36809, −26350). Irregular clusters of buff, weathered spheroids follow the mapped exposure polygon and are denser near the northern viewing area. Some are still partly covered by sediment. The [Fleet Science Center](https://www.fleetscience.org/activities-resources/pumpkin-patch-near-anza-borrego) supplies further visual context.
* [Shell Reef](https://www.openstreetmap.org/node/6273583011) is near (36874, −22681). The USGS Salton Sea EarthMRI 2021 D21 x58y368 elevation tile puts the crest about 7 m east and 3 m south of the map pin at 91.78 m. Three broken courses follow the actual south-facing contours. Lighter shell-bearing plates grade into increasingly fine fragments toward the expressway. The precise local bedding and shell shapes are inferred.
* [Blowsand Hill](https://www.openstreetmap.org/node/1055811690) is near (28670, −19393). The [State Parks soil conservation plan](https://ohv.parks.ca.gov/pages/1140/files/2025%20Draft%20OWSVRA%20Soil%20Conservation%20Plan%20accessible.pdf#page=33) locates the main dune on the southeast of a rocky butte. USGS San Diego D24 x57y367 supplies its profile. Low asymmetric wind drifts cross that face. Darker broken blocks sit out on the shoulders. All three tracked alignments are excluded.

## Runtime and checks

Create `const sites=ocotillo(scene,land.heightAt,land.pavement)`. Supply `sites.grain=desert.grain` after initializing the shared desert scatter to reuse its procedural mineral texture. Call `sites(x,z,changed)` on spawn, travel and after updating terrain. Include `sites.rockAt(x,z)` in the maximum of the wheel support heights. It returns absolute Y from the actual indexed triangles, or negative infinity when absent. Signs are scenery only. Beyond 285 m no site mesh or collision data remains in the scene.

Run `node --test tests/ocotillo.test.js` against the expanded region's packed pages. The tests compare tire heights with independent ray intersections, inspect the open mesh edges against the survey, measure track clearance, and exercise re-seating, culling and the pavement veto.

| Site | Triangles in geological mesh | Highest feature above grade | Nearest mapped track |
| --- | ---: | ---: | ---: |
| Pumpkin Patch | 46,206 | 0.49 m | 105.0 m |
| Shell Reef | 34,989 | 0.65 m | 33.0 m |
| Blowsand Hill | 15,606 | 1.08 m | 5.56 m |

Measurements are from the expanded survey pages. The last figure includes the dark blocks, which rise higher than the sand drifts. No new image downloads or external network calls occur at runtime.

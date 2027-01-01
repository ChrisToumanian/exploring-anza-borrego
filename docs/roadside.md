# Roadside details

Call `roadside(scene, land.heightAt, land.pavement)` once and invoke the returned function with `(x,z,terrainChanged)` after the road mask has updated. A new terrain page can change support heights even while parked. Between changes the selection is revisited every 48 m and only a different visible set requires rebuilding.

## Data and interpretation

The road paths are the local highway and track extracts. Confirmation shields, approach signs and white delineators are inferred from directions, junctions and bends. They are not a field survey of each post. The two 86 carriageways follow their one-way mapping. The green state route shields, blue and gold county pentagons and two-target delineators are procedural interpretations of [Caltrans guide signing](https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/ca-mutcd/rev9/2025-camutcd-2014-rev9-part2-ch2d-a11y.pdf) and [delineators](https://dot.ca.gov/programs/construction/construction-manual/section-4-81-miscellaneous-traffic-control-devices). San Diego County describes the [S22 connection to the Salton Sea](https://www.sandiegocounty.gov/content/dam/sdc/pds/PC/180209-Supporting-Documents/Borrego-Springs-Country-Club-TMTE/EnvironmentalDocuments%201%20of%202.pdf#page=98). [California State Parks](https://ohv.parks.ca.gov/?page_id=1217) locates Ocotillo Wells on Highway 78.

The utility line and ten selected Ocotillo Wells structures use © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright), queried via [Overpass](https://overpass-api.de/). [Way 1462827074](https://www.openstreetmap.org/way/1462827074) supplies the course and points of the 92 kV line eastward from the substation. A few supports step up to 6 m toward the northeast shoulder to clear Old Kane Springs Road. The three conductors use a span-dependent parabolic sag and check clearance against the current surface. Relative heights, crossarms and hardware are estimates.

The [town footprints](https://www.openstreetmap.org/#map=17/33.1438/-116.1340) come from ways 1136589535, 1136589534, 1136589532, 1136589477, 1136588696, 1136588691, 1136588689, 1136588684, 736667858 and 736667857. Each is approximated as a reduced oriented envelope. The low-pitched metal roofs, air handlers, colors, door placement and building heights are inferred. These are visual scenery and have no collision model. No third-party images, adverts or external map requests are required at runtime.

## Verification

Run `node --test tests/roadside.test.js`. The tests check every road and trail against support and footprint locations, both approaches to Split Mountain, outside-shoulder placement on divided roads, sign face normals and lettering orientation, line sag, terrain correction, disposal and wash culling. The 1024 × 512 sign atlas and one material are created on the first approach. The system is absent from the opening canyon. It uses one visible mesh per pass even where the town, guide signs and delineators overlap.

Good visual checks in world metres include the eastbound approach to Split Mountain at (30735, −17662) looking east-southeast, the utility line near (32515, −12768) looking across the wash toward the southeast, and the junction of S22 and SR86 near (46441, −32703).

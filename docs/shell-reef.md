# Shell Reef

The game view at X 36868.2, Z −22588.2 looks north from the toe of the fossil slope. This is a simulation. [California State Parks](https://ohv.parks.ca.gov/?page_id=25707) identifies Shell Reef as an enclosed natural feature with marine fossils. The in-game barriers represent the viewing frontage only. Their position and the open ends carry no information about permitted access.

## Field evidence

The [State Parks description](https://ohv.parks.ca.gov/?page_id=1217) records intact fossil oysters among broken shells and fallen pieces of reef. [USGS Open-File Report 93-562](https://pubs.usgs.gov/of/1993/0562/report.pdf#page=3) describes oyster and scallop lenses in the Imperial Formation's marine claystone and siltstone. These observations informed the pale broken courses, dark recessed beds, shell-rich blocks, hollow valves and ribbed convex shells. The number, dips and thicknesses of individual layers are artistic estimates.

The [mapped peak](https://www.openstreetmap.org/node/6273583011) and [Shell Reef Expressway](https://www.openstreetmap.org/way/235392779) are © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). On the packed one-metre EarthMRI terrain, the high point reaches about Y 91.8 and the viewing apron lies around Y 59. The [May 2024 USDA aerial](https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/ca_m_3311656_nw_11_060_20240503) helps distinguish the open apron from the broken hill. It does not resolve individual valves or fence posts.

The [field photographs](https://www.ocotillowells.com/explore/project-one-cl3mg-efefc-phydx-gkwft-jhbal) show a broken low shelf near the crest and darker gray-tan scree downslope. At the viewing area, two groups of three inclined exhibits have charcoal steel legs, cream panels and dark header stripes. Panel dimensions of about 1.3 × 0.7 m and the roughly six-metre gap between groups are visual estimates. The [March 2023 trail photograph](https://www.trailsoffroad.com/US/california/scout-routes/197-shell-reef-expressway) provides additional context. The labels, sea section, fossil illustrations and eroded beds are original drawings. No external images ship with the model.

## Runtime checks

[shell-reef.js](../src/shell-reef.js) intersects two candidate beds with the upper south face, interrupting them at gullies and fractures. Short trains of angular gravel, fragments and intact valves share one indexed surface with the tyre solver. A second draw holds the viewing area and fence, with a single locally generated texture. The surveyed terrain case produces 48,252 geological triangles and 5,136 display triangles. A narrow contact strip follows each wire span, giving an approaching vehicle a visible stopping line.

Run `node --test tests/ocotillo.test.js tests/shell-reef.test.js`. Checks compare tyre heights to ray intersections, inspect buried edges, verify the crest and scree distribution, check the exhibit spacing, drive up to the fence, sample three lines across the expressway corridor and verify disposal when the driver leaves. The nearest geological vertex is 25.98 m from the mapped track.

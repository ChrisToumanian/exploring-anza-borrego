# Galleta Meadows

The [2026 map from the Under the Sun Foundation](https://underthesunfoundation.org/downloads/skyartmap-map-march-2026.pdf) is the inventory for [the 47 Sky Art stops](../src/meadows-data.js). It numbers groups, and some pieces are welded together. The game represents those stops with 97 groups and individual figures. The serpent has one origin, the birds have their chicks or prey attached, and mounted figures, nursing sloths and the two cats attacking horses are single assemblies. A count of rendering groups does not measure the number of original steel components.

## Location sources and confidence

The map is schematic. We projected [Bruce Herwig’s stop coordinates and photographs](https://bruceherwig.wordpress.com/2022/10/26/borrego-springs-metal-scupltures/) to UTM zone 11 north. We also checked [a second field guide](https://tryingtounwind.com/anza-borrego-desert-sculptures-at-galleta-meadows-what-you-need-to-know/) and public artwork markers from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The geographic data in the Meadows inventory are available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The source arrays contain the actual game placements. The models are original game interpretations.

For a WGS84 marker, use `pyproj.Transformer.from_crs(4326,32611,always_xy=True).transform(longitude, latitude)`. Convert UTM metres to game metres with X = easting − 550000 and Z = 3650000 − northing. Each entry has world offsets east and south plus an absolute heading in radians clockwise from north. Ground heights come from the game at the placed figures. Decimal precision is retained to preserve spacing and does not imply a survey of every foot.

| Stops | What was checked |
| --- | --- |
| 1–8 | Field pins at Henderson Canyon Road, including a shared stop for the tortoises and head. The Jeep matches a dark 2024 aerial footprint south of its published pin. The bighorn arrangement around the group location is approximate. |
| 9–10 | Both share a guide pin. Public artwork points separate the llama family from the two camels. |
| 11 | The head, three humps and tip form a 95 m line. The spine runs from (8010.2, −33609.7) through (8028.1, −33613.7), (8043.7, −33616.8) and (8087.2, −33625.9) to (8103.2, −33628.9). The gap between the two middle sections spans the road. |
| 12–19 | The first three sloths share one GPS pin. The numbered order and grouping on the Foundation map take precedence where older artwork tags disagree along the row. Exact sloth spacing, peccary family size and individual positions are estimates. |
| 20–24 | The scorpion and grasshopper agree with two dark 2024 footprints near the separate artwork markers. The farmworkers use the field pin and the three poses visible in Herwig’s photo. Positions at the corner use the individual artwork markers and nearby aerial shapes. |
| 25–27 | Estimated placement at the Art Institute and Chamber of Commerce addresses. |
| 28–42 | Nest and prey birds have distinct aerial signatures. The horse and cat stops and the horse herd each share a guide pin across several groups. Individual mapped animal markers and local aerial shapes inform the ordering. Small figures and fighting pairs are less certain. |
| 43–47 | The guide duplicates the fighting pair's pin for Tyrannosaurus. Separate markers and the survey place the adult roughly 180 m farther west. Utahraptor, hatchling and young Tyrannosaurus arrangements remain estimates. |

We checked contrast, infrared response and surrounding clearings in the [USDA NAIP survey](https://planetarycomputer.microsoft.com/dataset/naip), using the 60 cm flights of May 3, 2024 in `3311645_se` and May 1 in `3311646_sw` and `3311654_nw`. Small metal silhouettes can resemble shrubs, visitors or parked cars. We used the imagery for alignment only.

## Steel birds and dinosaurs

The [models](../src/meadows-birds.js) use independently folded primary feathers, the hooked beak, a crossed stick nest, two chicks and a bird carrying prey. The dinosaurs vary in size, sail, horn crests, tails, jaws, forelimb reach, teeth and stance. The field views of [the nest](https://bruceherwig.wordpress.com/wp-content/uploads/2026/09/borrego-eagle.jpg), [the hunting bird](https://bruceherwig.wordpress.com/wp-content/uploads/2026/09/borrego-aiolornis.jpg) and [the southern sculptures](https://www.neverendingvoyage.com/borrego-springs-sculptures/) informed those choices.

The [USGS D24 cloud for the southern dinosaurs](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS560673.laz) provided three checks. Subtract the median elevation of the five nearest class 2 ground returns from each non-withheld class 1 point. The two groups above 39 cm centered near (10467.9, −23527.7) and (10477.0, −23529.5) contain 143 and 136 returns. Their upper points are 4.30 and 3.65 m above ground. A third cluster near (10301.1, −23592.0) reaches 3.29 m, with the highest points east-northeast of the lower body. The corresponding game models reach 4.29, 3.65 and 3.33 m. Thin tails, small arms and surface details have little airborne support, so the silhouettes, heading and poses are approximate.

## Additional works in and near Borrego Springs

The [supplemental inventory](../src/meadows-additions.js) uses internal numbers 48–52 for the four works lettered A–D by the Foundation and the Rams Hill installation. The [festival’s current listings](https://www.candlewoodartsfestival.org/on-view/) and its [2024 map](https://candlewoodartsfestival.org/wp-content/uploads/2024/03/KRIS-EDIT-CandlewoodMap2024_FOR-PRINT.pdf) help distinguish works moved after the event.

* A and D are Allison Wiese’s [Un Diálogo, Dos Conversaciones and Artifact of Attraction](https://www.candlewoodartsfestival.org/project/artifact-of-attraction-un-dialogo-dos-conversaciones). The game builds letters from steel strokes between curved rails. The opening is wide enough to drive through. A is an estimate near the camel group. D uses the mapped artwork marker near the horse and sabertooth groups.
* B is Nery Gabriel Lemus’s [I Stand Here Looking Back and Now I See the Present](https://www.candlewoodartsfestival.org/project/i-stand-here-looking-back-and-now-i-see-the-present) in the botanical garden at 652 Palm Canyon Drive. The game uses a new silhouette and landscape relief on a timber frame. The position is estimated from the garden address.
* C is Debra Scacco’s [Beneath the Clay](https://www.candlewoodartsfestival.org/project/beneath-the-clay-at-bai). The vertical slots frame the terrain below a turquoise cap. We used an estimated placement at the Art Institute, following the permanent site listing after its original 2024 exhibition near the scorpion.
* [Battle of the Desert](https://www.borregosun.com/battle-of-the-desert-unveiled) was unveiled in December 2025 at 4990 Borrego Springs Road. Herwig’s pin places the greater roadrunner and western diamondback pair near (13828.9, −23856.0). The placement and size of each figure relative to the other are estimates. The Rams Hill commission is outside the numbered collection.

Run `node --test tests/meadows-data.test.js` for group and boundary checks, the serpent axis, measured heights, gate openings and triangle counts.

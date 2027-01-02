# Terrain reference index

This inventory covers manifests, asset files, masks and starting coordinates. Existing field notes document earlier work on particular views. **Every proposed field-photo comparison below is open.**

Run `npm run dev`. Use `?check=NAME` for [development views](../src/inspection.js) and `?start=NAME` for [destinations](../src/destinations.js). The two columns use different keys. In particular, `check=slot` is **The Squeeze**, while `start=theslot` is **The Slot**. For the [Split Mountain experiment](split-mountain-materials.md), append `&split=1` and use V for the same camera before and after. That comparison is local to Fish Creek.

## Where to look

| Terrain and current implementation | check | start | Next comparison against field imagery |
| --- | --- | --- | --- |
| Fish Creek narrows, pebbly beds, breccia and sandstone. Half-metre gorge grid, [point survey](point-cloud.md), `bedrock.glsl` facies, separate fold and [registered banks](field-layers.md) | wall1, turn, elephant, vault, tower, sculpt, lower | Default fold | Follow a recognisable bed around a corner. Check daylight through recesses and where the lip breaks the skyline. |
| Fish Creek wash, worn toes, bars and talus. `wash.js` channel datum, `scree.bin`, local track coordinates and baked wheel passes in the preview | narrows, gravel, wall5, tyre, bank, [wind](../src/main.js) | | Compare quiet sand, a churned bend and the transition into stony margins at driving speed. |
| [Wind Caves](wind-caves.md) and Elephant Knees. Local cave geometry, pockets and distant ribbed slopes | caves, chamber, knees | | Separate through-holes and shadowed cavities. Check how ribs merge into the lower hill. |
| [Regional walls](regional-stops.md). `clasts.glsl` estimates broken rock, grains and porous ledges. `strata.glsl` gives Sin Nombre a local dip | sandstone, shoulder, sinNombre, pinyon | goat, boxcars | Contrast smooth scoured stone, inclined beds, gradual rocky banks and the ravine across the railway. |
| [Badlands](badlands-preview.md). Runoff slopes and cavities, basin clay, Hawk bands, Calcite seams and local meshes | fonts-wide | fonts, malpais, theslot, hawk, calcite, drop | Compare branching cuts at range and the rounding of ribs, caps and fragments near the vehicle. |
| [Arroyo Tapiado](mud-caves.md) and [Shell Reef](shell-reef.md). Separate openings, shell courses and loose pieces | | mud, chasm, careys, shellreef | Check entrance depth and edge thickness against local material. Reserve fossil texture for the reef. |
| Rocky passes, steps and drop-offs. Survey inserts and local obstacles | slot | squeeze, heart, diablo, sunset | Compare block scale, wheel contact, ledge continuity and the view just over each crest. |
| Open scrub, fans and drainage bottoms. Aerial colour, inferred deposits, track distance, scattered stones and plants | palm-wash | dragon, sheep, hollywood, truckhaven | Check bare gaps, gravel sorting and scrub density away from the road and at junctions. |
| [Windblown sand](dunes.md). Four mapped fields, slope weighting, ripples and deep pockets | | blowsand | Compare windward and lee faces, wheel marks and mixed rock at the margins. |
| Clark Dry Lake. `playa.js` 12 m mask and `clay.webp` plate relief | clark-crust | clark, shack | Compare intact plates to dusty fan edges. The mask at the two arrivals drops from 1.00 to 0.16. |
| Western and northern uplands. `uplands.js` 48 m woody cover, `desert.js` scatter and exposure | state-route-78 | sunrise, jasper, coyote, box, ghost, yaquitepec | Check changes from bare stone to chaparral and woodland against the slope and tree line. |
| Oasis and wet ground. `oasis.js`, `artesian.js` and local site meshes | | palms, five, una, register, well, gas | Compare shade, litter, damp margins and the transition back to bare sand. |
| [Salton Sea](salton.md) and [Lake Cuyamaca](cuyamaca.md). Separate shoreline, water and vegetation fields | salton-north, salton, shore | cuyamaca | Check distant shore contrast, reflections and haze. These are overlooks. |
| Paved roads and built ground. `trails.js`, `highway.glsl`, shoulders, separate decks and event sites | pavement, high-78, long-78, plaza | sr78, ocotillo, discovery | Compare aggregate and repairs close up, then edge dust, embankments and the handoff to distant road lines. |

## Where coverage is thin

The [close manifest](../public/land/index.json) has 1,214 elevation and imagery pairs covering 2,048 m squares. Grid spacing is 1 m on 264 tiles, 2 m on 730 and 4 m on 220. The two intermediate manifests contain 328 pages at 4 m and 97 at 8 m. All listed files were present. Grid spacing describes delivered samples. [Source detail varies](park-expansion.md).

None of the 90 destination starts or 61 inspection-table poses sampled a 4 m base tile or woody cover class 3 or 4 at its origin. A view can still include those areas. These **candidate controls** are inside the game boundary, in scene X, Z metres. They have no dedicated camera or verified driving clearance.

| Missing comparison | Candidate coordinates and measured cue |
| --- | --- |
| Coarse floor and broken hills | `39936, -13312` and `39936, 5120`. Elevation ranges within 64 m on each axis are 2 m and 67 m on the decoded 4 m grids. |
| Woodland and riparian cover | Lost Valley Road `-13247.58, -42836.98` and Alder Canyon Road `-7506.51, -48132.36`. The [cover lookup](../scripts/park-vegetation.py) returns 3 and 4 before scatter jitter. |
| Other wind deposits | Devil’s Slide `33013, -21450`, Superstition `59080, 2680` and Blow Sand Canyon `26305, -21710` return dune weights 1.00, 0.94 and 0.68. |

## November 2026 video references

Frames sampled from all 27 local clips. Times below are seconds into `IMG_####.MP4`. Of 20 file-level location tags, 19 fall inside the playable area, including eight inside the park outline. The tag is a single point. Camera position and heading change during a drive. The comparisons here are between source recordings, route data and terrain.

| Clip and seconds | Location evidence | Useful details |
| --- | --- | --- |
| 1692 at 12, 1694 at 2 and 16, 1696 at 8 and 15 | San Felipe Road, then two sites on SR 78. The 1694 tag is about 740 m from `check=state-route-78`. | Dry grass and pavement edge, broken mountain road cuts, then open scrub and dark fresh asphalt. |
| 1802 at 13, 1804 at 2 and 19 | Main Street south of `start=ocotillo`, then near Benson Lake Loop | Graded dirt shoulder, pale disturbed sand, widely spaced shrubs. |
| 1847 at 11, 1848 at 2, 1851 at 2 and 20 | Split Mountain Road. The 1851 tag is 310 m from `check=pavement`. | Cracked pavement, loose edge and poles against a low skyline. |
| 1852 at 15–16, 1853 at 24–26 | **Inferred** approach from the Fish Creek turnoff toward `check=entrance`. Ridge profiles fit the 4 m terrain along that route. | Parallel and converging wheel passes, nearly bare middle ground, isolated banks of pale gravel. |
| 1867 at 2, 7 and 14, 1875 at 9, 17 and 22 | Fish Creek tags about 120 m from `check=wall1` and 11 m from `check=west` respectively | Embedded stones, recesses, bare aprons, patchy tracks in light and shade. |
| 1890 at 7–18, 1898 at 9–16 | Fish Creek near the approach to Sandstone Canyon and near Loop Wash respectively | Low terraced banks, isolated bushes and undercut faces. |
| 1892 at 2, 33 and 39 | **Inferred** deeper in Sandstone Canyon than `check=sandstone`. Compare January `GRMN3729` at 39, `GRMN3730` at 16 and `GRMN3732` at 39. | The skyline notch, split right ledge and gravel step before the left bend recur in sequence. Compare erosion under different light. |

Seven clips lack location tags. The three inferred above are approximate. Use 1855 at 10 s (rubble chute), 1889 at 23–29 s (fluted walls), 1896 at 21 s (rough wash) and 1900 at 20 s (crossing tracks) as unplaced examples. The dark camp and interior clips offer little ground detail. No tag sampled a mapped dune field. This set leaves playa, upland woodland, water margins and much of the park without direct comparisons.

## Extending the experiment

1. **Separate landform from material.** Feed [terrainForm](../experiments/terrain-relief/landform.js) a world-aligned grid with `reliefMargin` around each page. Reuse [regional.js](../src/regional.js) for the moving window and test seams across mixed pitches. The Split bank adapter clamps floor elevation to 0–512 m. Use a wider signed range before trying below-sea-level flats or uplands.
2. **Preserve the masks.** [land.js](../src/land.js) already uses all 16 texture bindings. Aggregate layers 0–3 hold dry rock, quarry, sand and clay, with runoff in the first three alpha channels. Preview layer 4 packs bed height, sand, shingle and compaction. Rock layers 0–3 carry Fish Creek samples and projections, with alpha space shared by Cuyamaca and the preview route. The six added stone layers carry the bank data in alpha. Keep registered surfaces, roads, dunes, playa, water and cave geometry protected. Test new relief against [soil](../src/soil.js) and collision probes.
3. **Check one terrain family at a time.** Start with Sandstone, Sin Nombre and Pinyon, then contrast Fonts with Clark as a flat control. Regional roads need bend-aware distance along each path and fades at crossings. Fish Creek’s [track field](../experiments/split-mountain/track.js) follows a single route.
4. **Keep an independent photo review.** Hold out references from material creation. Select a fixed view, an unseen nearby view and a moving approach. Match scale, field of view and lighting as closely as possible. Shuffle unlabelled real and rendered crops. Record which cue gave each away, the build, pose, quality and repeat result after revision. Mark missing references explicitly. Keep private media and location metadata outside the repo.

# Highway grades and bridge rails

## Highway bends

The [curve fitter](../scripts/highway_curves.py) reads the [mapped centerlines](../scripts/highways-mapped.json) described in the [source notes](boundary.md) and [park extension](park-roads.md). It integrates a cubic transition between neighboring tangents, with zero curvature at each transition's outer ends. Neighboring transitions may overlap on sustained turns. Available leg lengths, lateral displacement and boundary clearance constrain their reach. A separate endpoint correction holds shared intersections, trail connections and split carriageway nodes in place. Each bridge remains a single chord between its original abutments. The approaches adopt the direction of the deck.

The long view east of Ocotillo Wells needs extra guidance. Between X 34113.54 and 38627.12, the fitter samples the shipped [aerial imagery](terrain.md) at metre intervals. It compares a 7.75 m strip with the two shoulders 9 m either side, and caps the observed shift at 3.5 m. It smooths positions over a longer distance on straights than on the pronounced east bend, then holds the County Line Road junction at its surveyed map node. Across 4,586 high-contrast sections, the mean absolute lateral difference from the selected dark strip decreased from 1.38 to 0.32 m before tessellation. The same imagery drives the fit, so this measures agreement with visible pavement, with no independent lane survey. The largest separation from the original polyline is 3.65 m on SR 78 and at most 1.60 m on other routes.

The fitter samples at intervals of 48 cm or less, simplifies within 3.2 cm and adds vertices on tight turns. The largest change of bearing at any vertex fell from 46.71° to 3.37°. On the elevated `?check=high-78` view the largest turn between X 34000 and 38600 fell from 8.48° to 0.95°. The [tests](../tests/highway-curves.test.js) verify these bends, exact joins and the 57 bridge chords. The [resulting centerline](../src/highways.json) is shared by both road shaders, tyre and elevation sampling, the minimap, guardrails and roadside exclusions. The approximation preserves smooth bends at driving scale. It does not model every lane taper or establish the as-built road radius.

## Driving surface

The [profile builder](../scripts/grades.py) samples the 28 [paved alignments](park-roads.md) at intervals of at most 1 m. Each station includes 37 terrain samples from 18 m left to 18 m right of the road. It reads the original 1 m and 2 m packed elevations. The measured 3D road profile is an approximation. In particular, a bare-earth elevation model often follows the watercourse below a bridge.

The builder normally uses the centre sample. Where the mapped alignment runs against a cut, it looks for a consistent, gently banked bench nearby. This matters on S22 near X 32549, Z −33016, where the bench lies up to 15 m to one side. The corrected elevations follow the bench while preserving the game's mapped horizontal alignment. Other samples with abrupt steps, extreme crossfall or missing decks are interpolated from their approaches. Bridge gaps include an 8 m allowance past each abutment. The final longitudinal and crossfall filters have Gaussian widths of 8 m and 14 m respectively.

Each junction gets one plane fitted to the elevations of all approaches. The grade blends into that plane over the last 24 m. The [stored profiles](../src/grades.json) contain 63,258 stations at intervals of up to 6 m, with the first height and subsequent differences in millimetres. Banking uses thousandths of rise per unit run. These units retain smooth changes between samples. They do not imply millimetre survey accuracy.

The [terrain worker](../src/decode.worker.js) applies the [road profile](../src/grades.js) once after decompressing each local tile. Catmull-Rom interpolation gives a continuous longitudinal slope between stations. The rounded 1.6% crown fades into measured banking and disappears near junctions. The nominal pavement half-width stays 3.8 m. The grade includes the shoulder and extends to 6.35 m to support bilinear sampling at the pavement edge. It blends back to the original terrain at 14 m. On mixed-resolution boundaries, the extra posts on the fine side of the road follow the coarser edge. The vehicle and shader read the same modified array, with separate bridge decks at four washes. The original files in `public/land` and the background elevation map stay unchanged.

## Original network measurements

The [offline audit](../scripts/grade-audit.mjs) samples the original and corrected profiles along every paved line. This table records the nine original alignments before adding [the full park routes](park-roads.md). Peak absolute grades use successive samples about 1 m apart. A 100% grade means a metre of vertical change per horizontal metre.

| Road | Original peak | Corrected peak |
| --- | ---: | ---: |
| SR 78 main | 91.18% | 9.52% |
| SR 78 divided spur | 6.01% | 1.57% |
| Great Southern Overland Stage Route | 18.92% | 11.97% |
| Sweeney Pass Road | 13.72% | 10.28% |
| Imperial Highway | 9.46% | 1.31% |
| SR 86 southbound | 74.89% | 2.76% |
| SR 86 northbound | 165.91% | 3.67% |
| Borrego Salton Sea Way | 118.31% | 9.01% |
| Split Mountain Road | 6.26% | 5.11% |

Across the 261 km network, 95% of centreline samples changed by at most 4 cm. The largest successive change in corrected grade was 1.40 percentage points. All 229,510 shared posts in the 130 tiles checked agreed exactly. The additional 29,696 fine edge posts differed from a straight interpolation by at most 3.125 cm, half the original storage interval. The audit includes an 18 m margin around each sampled centreline.

## Pavement and markings

The [road rasterizer](../src/trails.js) draws a pair of distance fields in a single RG8 array texture. Both pages have 2048 × 2048 texels. The 25 cm page retains the dirt and asphalt distances sampled by the tyres and nearby scenery. The 75 cm page encodes asphalt distance and a stripe code. The [surface shader](../src/surface.glsl) switches between distances from 144 to 182 m, keeping the 7.6 m road width. From 174 to 216 m it blends in the regional vector road. The shoulders combine light gravel and locally coloured sand. Wheel wear, faded paint, repair cuts and tar seals use world coordinates. Their placement is procedural.

Both SR 86 carriageways run in the mapped direction of traffic. Each has a yellow median edge, a white outside edge and broken white lines with a 12 ft mark and 36 ft gap. [Caltrans CA MUTCD, Figure 3A-102, Detail 11](https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/ca-mutcd/2026/2026-camutcd-2026-3a-a11y.pdf#page=7) The short divided stretch of SR 78 has yellow and white edges without a lane divider. [Westbound alignment](https://www.openstreetmap.org/way/480772058), [eastbound alignment](https://www.openstreetmap.org/way/480772060) Christmas Circle and its one-way links use edge paint only. Elsewhere the game uses a double yellow centreline, white edges and breaks at shared paved junctions. Passing zones, turn pockets and individual stripe conditions are approximations.

The two pages occupy 16 MiB in total and use one sampler. Each page can upload separately. The 68 m update trigger keeps at least 188 m of the near field around the player. At normal crossings the next centre leads the player by about 24 m. The wide page snaps in 384 m steps and keeps a minimum of 364 m of raster data in every direction after reserving the first 192 rows for the regional index. Its grid stays registered when the near page moves. An earlier CPU comparison of the two raster update schemes across six 3.4 km drives on SR 78, SR 86, S22, Split Mountain Road and Fish Creek Wash found matching pavement and clearance values at all 297,996 probes. The sum of scheduled uploads went from 2,352 to 2,144 MiB. Changes in both pages can require a 16 MiB transfer in one frame. The [road tests](../tests/trails.test.js) check transfers on a shorter round trip and sample both driving directions on divided pavement.

### Distant highways

The [index builder](../src/highway-atlas.js) splits the paved centerlines into segments no longer than 160 m. A directory covers the region in 512 m squares. Only occupied squares need a second lookup into 64 m cells. Each cell includes 12 m of overlap for pavement and filtered shoulders. The current network uses 810 squares and 8,732 occupied cells. Occupied cells contain an average of 4.88 segments and at most 87. The builder checks capacity and stores the same 768 KiB of index data on every wide-page update.

The [distant shader](../src/highway.glsl) measures distance from the nearest segment per terrain fragment. The endpoints use a common 1/128 m lattice so neither page updates nor changes in terrain triangle sizes can re-route a curve. The projected pixel width across the road filters the pavement and paint. Its extent along the road controls the transition from individual SR 86 dashes to their average coverage. The stripes fade between 740 m and 1.85 km. Simplified asphalt and gravel remain until a 3.9–6.1 km fade into the aerial background. This ends before the smallest terrain budget reaches its horizon mesh. Terrain, perspective and atmospheric haze can hide roads much sooner.

All eight separate bridge decks keep the exposed bed below them at close range. From 360 to 510 m, the shader gradually restores a continuous road on the terrain before the deck mesh unloads. The vector layer follows the terrain at its displayed resolution, so it cannot reproduce a distant bridge opening or the full surveyed grade over a coarse ridge.

The [packed index checks](../tests/highway-atlas.test.js) include 236,286 probes along the center and both edges of the paved network. Peak centerline offset against the fitted polylines was 5.35 mm. That measures encoding error alone. The map, survey registration and actual pavement edges have larger uncertainties. To check the transition visually, approach the long straight on SR 78 or use `?check=pavement` facing north on Split Mountain Road.

## Bridge details and limits

The [bridge list](../src/bridges.json) matches both endpoints of each span to a single road segment. Three are on SR 78 and 27 on each SR 86 carriageway. Each row stores the OpenStreetMap way ID, the zero-based route and segment indices in `highways.json`, and both scene endpoints. The source is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). [Way 474257468](https://www.openstreetmap.org/way/474257468) near the western SR 78 junction and [way 669869351](https://www.openstreetmap.org/way/669869351) near X 2644, Z −14563 are useful short test drives.

The [rail meshes](../src/bridge-rails.js) use representative California details. They reconstruct the look of these bridges without assuming that every site uses the same hardware.

- The faceted concrete parapet uses the 36-inch height of Type 836. [Caltrans bridge barrier profiles](https://dot.ca.gov/-/media/dot-media/programs/design/documents/mct-hdm-032020-signed-iir.pdf#page=129)
- Corrugated W-beams sit at about 31 inches with 6 ft 3 in post spacing. Steel flanges, timber blocks and fasteners are visible on close approaches. [Caltrans roadside safety training](https://dot.ca.gov/-/media/dot-media/programs/local-assistance/documents/hsip/2017/participantsnotebook.pdf#page=66)
- At the bridge, the model adds a third rib and halves the post spacing at the anchor. [Caltrans transition detail WB-31](https://dot.ca.gov/-/media/dot-media/programs/design/documents/locked_entire-2023-revised-standard-plans_130-sheets-a11y.pdf#page=5)
- The end heads use alternating black and yellow bands. [Caltrans terminal example](https://dot.ca.gov/-/media/dot-media/programs/local-assistance/documents/hsip/2017/participantsnotebook.pdf#page=157)

## Two levels on SR 86

OpenStreetMap locates four dirt tracks crossing both carriageways. The eight bridges match continuous concrete slabs in the 2025 National Bridge Inventory, within 3.5 m of its location records. The elevation measurements below come from separate surveys. [California inventory](https://www.fhwa.dot.gov/bridge/nbi/ascii2025.cfm), [FHWA structure codes](https://www.fhwa.dot.gov/bridge/mtguide.pdf#page=35)

| In-game track | FHWA pair | Spans per deck | Simulated open height southbound / northbound | Vehicle route |
| --- | --- | ---: | ---: | --- |
| Silver Sands Drive | 58 0060 L/R, Bexar Ditch | 3 | 1.90 / 1.72 m | Blocked by the low slab |
| Grave Wash | 58 0048 L/R, Gravel Wash | 4 | 4.28 / 4.23 m | Open below both decks |
| Palm Wash | 58 0046 L/R | 8 | 4.86 / 4.97 m | Open below both decks |
| Arroyo Salado | 58 0013 L/R, Arroyo Salada Ditch | 8 | 3.37 / 3.25 m | Open below both decks |

These heights measure the game at the track centre. The 0.46 m slab thickness, 11.4 m deck width, pier locations and finishes are reconstructions. The number of bays and reference lengths follow the inventory. Individual supports can shift slightly to keep the mapped wash inside an open bay. Striped plates beside the opening use the California Type 3 marker pattern. [Caltrans CA MUTCD, Chapter 2C](https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/ca-mutcd/2026/2026-camutcd-2026-2c-a11y.pdf#page=38)

The [survey check](../scripts/bridge-survey.py) samples EPT levels 5–14 along the interior eight metres of each roadway, omitting a metre at either end. At Grave, Palm and Arroyo, 96,603 class 17 returns support the modelled deck elevations. Median absolute differences range from 0.021 to 0.091 m across the six decks. The largest 95th percentile is 0.136 m. [USGS Salton Sea EarthMRI data](https://usgs-lidar-public.s3.amazonaws.com/CA_SaltonSea_EarthMRI_3_D21/ept.json), [USGS specification for class 17](https://pubs.usgs.gov/tm/11b4/Version1.2/tm11-B4.pdf#page=19)

Silver Sands falls in a gap in that point cloud. The 2010 survey provides 1,598 returns within the same two road strips, with median deck elevations of −40.66 and −41.37 m. The game interpolates the wash between visible ground returns at the two mouths. Airborne lidar cannot see the whole floor or the underside. Checking neighbouring crossings at 2 m intervals yielded no higher playable route. After deducting the simulated slab from the lower of the two approach gaps at each station, the maximum was 1.75 m southbound and 1.65 m northbound. [USGS Salton Sea 2010 data](https://usgs-lidar-public.s3.amazonaws.com/CA_SaltonSea_2010/ept.json), [survey report](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/metadata/legacy/CA_SALTONSEA_2010/Appendix_A_LiDARAcquisitionReport.pdf#page=2)

The other 49 bridges remain single-height roads. The game does not establish actual access, vehicle clearance or bridge condition. [FHWA guidance on the limits of inventory data](https://www.fhwa.dot.gov/bridge/nbi/nbi_data.cfm)

### Runtime and controls

The [worker](../src/decode.worker.js) restores the [wash beds](../src/openings.js) after grading each affected tile. A [separate deck mesh](../src/underpasses.js) uses five transverse heights every 1.5 m or less. The wider road mask clears the asphalt beneath the deck while the near mask keeps the road surface above. The upper collision surface tracks the old highway within 6 mm in the regression samples. Collision and camera clearance use the slab and supports independently of mesh visibility.

Call `bridgeRails(scene,land.heightAt,land.pavement)` once. Attach the driver's state using `rails.attach(s)` and call `rails(x,z,changed)` with each scene update. Include `rails.heightAt` in the ground maximum, `rails.wallDistance` in the clearance minimum, and `rails.pavement` in the driver, dust and engine samplers.

On a map placement, `rails.arrival(pose)` selects the level at the destination, independently of the old vehicle elevation. Clicks on a deck start on the road. Clear approaches to the opening stay in the wash. A footprint overlapping a parapet, pier or low slab shifts laterally to clear the obstruction. Reattach the driver's state after the reset. Recovery keeps the current level and checks its headroom. The driver stops at supports and openings with less than 2.36 m of free height. These approximations do not simulate a rigid-body roof impact during a jump or rollover.

To drive through Palm Wash, start at X 44574.02, Z −35601.04 facing 0.99481 radians. To cross above, use X 44566.56, Z −35639.49 facing 2.57481 radians.

## Rebuild and check

From the project root, use the [terrain Python environment](terrain.md) with NumPy, SciPy, Shapely 2, requests and Pillow. Rebuilding from the mapped snapshot, local aerial pages and committed bridge list needs no network. Use `python scripts/highway_curves.py --check` alone to verify the curve data without writing any files. If the alignments change, regenerate the bridge matches using `--bridges-from` with the same snapshot directory as the [boundary builder](boundary.md). That optional step also requires the boundary script's Python dependencies. Check that each bridge still fits a single segment before accepting the output.

```powershell
python scripts/highway_curves.py
python scripts/grades.py
node scripts/openings.mjs
node scripts/openings.mjs --check
node scripts/grade-audit.mjs
node --test tests/grades.test.js tests/bridge-rails.test.js tests/underpasses.test.js tests/trails.test.js tests/highway-atlas.test.js tests/highway-curves.test.js tests/boundary.test.js tests/road-clearance.test.js
```

To repeat the independent point-cloud check, run `python scripts/bridge-survey.py` with NumPy, requests, pyproj and laspy with lazrs. This optional check downloads the California bridge inventory and selected public lidar nodes into `.cache/bridge-survey`. The game loads neither source at runtime.

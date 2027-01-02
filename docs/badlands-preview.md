# Exploring the new desert landmarks

Version 0.3.0 adds fifteen places to explore across sixteen map positions. The two Ghost Mountain views share one history site. Choose a place below to start there on ZIPFX. [Return to Fish Creek Wash](https://www.zipfx.net/anzaborrego) for the normal opening view. Keep one drive open at a time.

## Surveyed badlands

| Start | Look for |
| --- | --- |
| [The Slot trailhead](https://www.zipfx.net/anzaborrego?start=theslot) | A kiosk, wood bollards and a two-door vault restroom on the gravel apron. The foot trail begins beyond the posts. |
| [Borrego Mountain Drop-Off](https://www.zipfx.net/anzaborrego?start=drop) | A one-way sign and a descent between cut banks. The talus follows both sides of the line down. |
| [Hawk Canyon](https://www.zipfx.net/anzaborrego?start=hawk) | Warm bands across the steep bank, weathered seams and loose fans of broken sandstone. |
| [Calcite Mine](https://www.zipfx.net/anzaborrego?start=calcite) | Pale, skewed crystal faces along the edges of shallow excavations and at the turnout. The approach follows the bend in the road. |
| [Vista del Malpaís](https://www.zipfx.net/anzaborrego?start=malpais) | Thin plates of hard caprock and gullies below the rim. Look south across the basin. |

![Hawk Canyon in the game](screenshots/v3-hawk.jpg)

## Oases, history and Ocotillo Wells

| Start | Look for |
| --- | --- |
| [Seventeen Palms](https://www.zipfx.net/anzaborrego?start=palms) | Three clusters with different crown heights. [See the barrel between the palms](https://www.zipfx.net/anzaborrego?start=register), then drive or look around to return to the truck. |
| [Five Palms](https://www.zipfx.net/anzaborrego?start=five) | Four living fans and a broken trunk set against the bank. |
| [Una Palma](https://www.zipfx.net/anzaborrego?start=una) | The fallen trunk, a pale mineral fan and scrub in the drainage. |
| [Artesian Well](https://www.zipfx.net/anzaborrego?start=well) | A fenced well, trough, interpretive sign and drooping palm. |
| [Box Canyon](https://www.zipfx.net/anzaborrego?start=box) | A masonry monument with an inset plaque above the S2 turnout. |
| [Hollywood & Vine](https://www.zipfx.net/anzaborrego?start=hollywood) | A desert street sign in Vallecito Wash, southwest of the mud caves. [Sign detail](https://www.flickr.com/photos/slworking/2276916776) |
| [Ghost Mountain](https://www.zipfx.net/anzaborrego?start=ghost) | The signed road end. A separate [Yaquitepec inspection view](https://www.zipfx.net/anzaborrego?start=yaquitepec) shows the remains above the walking trail. |
| [Gas Domes](https://www.zipfx.net/anzaborrego?start=gas) | Bubbling seeps and pale rims inside the wire fence. Look west for the smaller enclosure. |
| [Discovery Center](https://www.zipfx.net/anzaborrego?start=discovery) | The flag, exhibits and visitor building, with an amphitheater and ranger station to the west. |
| [Truckhaven 4×4 Training Area](https://www.zipfx.net/anzaborrego?start=truckhaven) | View the stack of six tubes, then turn toward either end of the crossing to climb the deck. |

![The palms from the wash](screenshots/v3-palms.jpg)

![The tube climb at Truckhaven](screenshots/v3-truckhaven.jpg)

The game permits map travel off trail. These views are for a simulation. Consult the [park map](https://www.parks.ca.gov/?page_id=638), [current park bulletin](https://www.parks.ca.gov/?page_id=30308) and [Ocotillo Wells information](https://ohv.parks.ca.gov/?page_id=1217) for real access. See the [site study](site-plan.md), [palms and well](oasis.md), [historic sites](history-sites.md) and [Ocotillo facilities](ocotillo-landmarks.md) for the field evidence and limitations behind each model.

## Where the new relief comes from

The Borrego Mountain road and both sides of its descent use one-metre elevation samples and refreshed aerial tiles. Four local 511.5 m squares at The Slot, Hawk Canyon, Calcite Mine and Vista del Malpaís use half-metre USGS 3DEP D24 samples. The [USGS source tiles](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/TIFF/USGS_OPR_CA_SanDiegoCo_D24_11SNS573671.tif) are in UTM zone 11N. Routes and some positions use [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [boundary notes](boundary.md) describe the projection.

Survey inserts at Hawk Canyon and Vista del Malpaís include a synthetic contribution on steep slopes. Dipping layers erode at different rates, interrupted by short joints. This changes the actual height field. The tires, terrain and chase camera see the same surface. The additions fade to zero on gentler slopes and before the survey edge. Smaller detached rocks use the triangle heights also used for drawing. The exact shape of individual ledges, pieces of calcite, structures and signs is an interpretation.

The less detailed parts of the park get a second type of relief. A seeded runoff simulation carries water downhill across varying rock resistance. Its channels and smaller tributaries supply two components of the surface normal and a cavity term. The shader blends the two vertical projections by the slope direction. This affects light and texture only, with no invisible bumps for the vehicle. Local terrain color, valley shading and the sharpness of ridge crests follow the underlying elevation. Simulated cuts weaken toward flat washes and pavement.

![From Fonts Point across the eroded basin](screenshots/v3-fonts.jpg)

The photography references were DSC_1102 from November 16, 2024 and DSC_1757 from January 15, 2025. In both, narrow drainages collect in larger troughs with lighter edges and irregular interruptions. The near shoulder stays relatively bare. A first geometry pass at Hawk Canyon produced conspicuous rows of detached, rounded blocks. Moving the ledges into the height field preserved a continuous silhouette. The reference photographs remain outside the repository. The [vegetation notes](desert-details.md) cover separate archive comparisons.

The field references also include [Hawk Canyon](https://abdnha.org/hikes/), [the hiking approach to The Slot](https://www.hikespeak.com/trails/the-slot-anza-borrego-desert/), [Borrego Mountain](https://borregohiking.com/hiking/theslot.html), [the historical workings at Calcite Mine](https://dhshistoricalsociety.org/wp-content/uploads/2025/03/197612-DesertMagazine-1976-December.pdf#page=11) and [the rim near the Borrego Salton Seaway](https://www.alex-kunz.com/explorations-along-the-borrego-salton-seaway/).

## Rebuilding and checking

To visit these places in a [local build](../README.md#run-locally), copy the query string from any start link to your local address. For example, [open the barrel view locally](http://127.0.0.1:5178/?start=register).

With the existing terrain build environment and cached USGS and NAIP data, run these commands from the project root.

```sh
python scripts/buttes-survey.py
python scripts/landmark-survey.py --badlands
python scripts/rills.py
node --test tests/badlands-preview.test.js tests/coverage.test.js
node scripts/check-shaders.mjs
```

The two distant sets of four survey inserts share the existing fifth layer of the elevation texture. A new set is installed with its matching near tiles. The erosion channels share three unused alpha channels of the aggregate texture array. This adds compressed transfers and CPU unpacking work while keeping the number of live terrain samplers and elevation layers fixed.

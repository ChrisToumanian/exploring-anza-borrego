# Ghost Mountain and the Box Canyon marker

Three small groups in [history-sites.js](../src/history-sites.js) share the desert grain map. Site coordinates are in metres, with X = UTM 11N easting − 550000 and Z = 3650000 − northing. Altitudes match the shipped ground. The marker and trailhead lettering is drawn locally. All geometry is original.

| Point | Scene X, Z | Viewing notes |
| --- | --- | --- |
| Marshal South Home trailhead | 6996.5, −1834.6 | Looking southwest at heading −2.69 brings the brown sign into view. This is the end of the vehicle road. |
| Yaquitepec | 7336, −1571 | For a development view use 7334, −1562 and heading 0.219. This is a hiking location in the real park. |
| Box Canyon marker | 2036.84, −3102.04 | The east face is visible from the clearing at 2044.3, −3103, heading −1.698. The S2 turnout is at about 2041.8, −3114.2. |

## Yaquitepec

The [trailhead](https://www.openstreetmap.org/node/657779240), [trail](https://www.openstreetmap.org/way/51480549), [house](https://www.openstreetmap.org/node/1769727166) and [second ruin](https://www.openstreetmap.org/node/6550853507) are based on © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). The house is on the ridge west of the named summit. The ground between the vehicle stop and the house rises about 136 m. A straight ray from 3.3 m above the trailhead to the upper frame crosses intervening terrain by about 8 m.

The model uses the packed one-metre ground and a visual check against the half-metre USGS D24 bare-earth surface 11SNS557651 and 60 cm NAIP tile m_3311661_se_11_060_20240503. The footprint of the house, mud-wall profiles, lean of the surviving jambs, bedstead, catchments and drums are estimates. The bare-earth model alone cannot resolve these. The raw return download for this tile was rate-limited.

The surviving objects follow [Diana Lindsay’s account](https://greathousestories.wordpress.com/wp-content/uploads/2015/12/finding-the-real-marshal-south.pdf). I used [Hiking San Diego County](https://hikingsdcounty.com/ghost-mountainmarshal-south-trail-anza-borrego-desert-state-park/) for the relative size of the door opening, iron bed and concrete rims, the [Blair Valley photographs](https://theadventureportal.com/poi/anza-borrego-state-park/blair-valley/) for the trail marker and [site photographs of the water system](https://www.anzaborrego.net/anzaborrego/forum/topic221-marshal-south-cabin.aspx) for the catchments. These references span several years of weathering.

## Box Canyon

[California State Parks identifies landmark 472](https://www.parks.ca.gov/ListedResources/Detail/472). The [Historical Marker Database](https://www.hmdb.org/m.asp?m=51580) supplied the initial search point, near X 2043 and Z −3099. The [front view](https://www.tripadvisor.com/Attraction_Review-g32545-d25002588-Reviews-Box_Canyon_Historical_Marker-Julian_California.html) shows an inset bronze plaque surrounded by dark and ochre stones. Its in-game text is an abbreviated interpretation.

The actual compact raised feature is about 6.9 m west-northwest of the search point, visible in NAIP tile m_3311661_sw_11_060_20240503 and the [USGS D24 point cloud 11SNS552653](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_2_D24/LAZ/USGS_LPC_CA_SanDiegoCo_D24_11SNS552653.laz). I used the narrowest enclosing horizontal rectangle for the upper returns as a guide. It measures about 1.71 × 1.14 m, aligned 12.6° east of grid south. Its crest is at 774.86 m above a local floor near 773.13 m. The cap and its stones give a median absolute elevation difference of 3.3 cm and a 95th percentile of 11.3 cm across 40 fitted returns. These figures measure agreement with the points used to size and place the model. Tall isolated returns nearby suggested the spent flower stalks. Their species and exact forms are interpretive.

## Verification

Run `node --test tests/history-sites.test.js`. The test includes the compact set of D24 control points, checks the lettering sightline, verifies vehicle footprints and exercises replacement, removal and re-entry. The renderer uses two draws at the trailhead, two at the ruin and three at Box Canyon before shadow passes. The solid mesh alone supplies support through the existing triangle-height lookup. The doorway opening, fine ironwork, signage and leaves have no hidden collision volume. A terrain revision rebuilds the model at the revised altitude, and removal releases its private resources.

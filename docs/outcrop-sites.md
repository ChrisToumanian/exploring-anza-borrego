# Other two-level walls along Fish Creek Wash

**Elephant Trees has the strongest repeated evidence. The bank between the existing southern shelves is the easiest small addition.** In both places, several flight strips see a higher surface above an independently observed wash floor. Keep the wheel surface where the floor is already right.

## Where to inspect

These are scene coordinates in meters. For UTM zone 11N add 550,000 to X for easting and subtract Z from 3,650,000 for northing. The view column gives a nearby road point and a look direction clockwise from game north. These are viewing suggestions for the game. The existing [four shelf meshes](rim-audit.md) and the [photographic fold](anticline.md) are excluded from the recommendations.

| Priority and feature | X range | Z range | Road X, Z and look direction | Floor Y | Upper Y, central 80% | Repeated upper / total | Floor repeat | Reach, median / 90th percentile |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Elephant Trees east wall | 32892–32910 | −2530 to −2490 | 32891.8, −2514.9 at 111° | 117.4 | 122.3–136.1 | 1,745 / 1,828 | 1,789 | 1.2 / 1.7 m |
| 2. Southern shelf gap | 32629–32644 | −1166 to −1156 | 32631.9, −1169.7 at 136° | 136.3 | 147.2–150.3 | 159 / 186 | 95 | 1.7 / 2.4 m |
| 3. Inside the north bend | 32884–32899 | −3217 to −3191 | 32893.2, −3214.4 at 229° | 102.1 | 118.0–141.0 | 589 / 846 | 630 | 1.6 / 2.6 m |
| 4. North narrows high face | 32837–32845 | −3329 to −3278 | 32846.0, −3307.9 at 256° | 101.1 | 131.5–180.9 | 872 / 1,997 | 171 | 3.0 / 5.2 m |
| 5. Elephant Trees lower band | 32895–32901 | −2615 to −2594 | 32881.4, −2603.7 at 77° | 117.0 | 123.0–127.8 | 649 / 676 | 675 | 1.5 / 2.1 m |
| 6. West bank | 32713–32720 | −2128 to −2090 | 32729.8, −2109.2 at 289° | 123.3 | 129.8–138.4 | 503 / 818 | 606 | 1.2 / 1.9 m |

The ranges bound the paired observations. Individual crests can extend outside them. **Reach** measures the horizontal distance to the nearest 0.5 m DEM post at least 2 m above the group's median floor. It helps separate nearly vertical faces from large outward projections. It is sensitive to cell alignment and where the grid blends the floor and bank. It cannot measure the hidden underside or clearance for a vehicle.

## Shape and uncertainty

- **Elephant Trees.** A second patch at (32888.5, −2471.2), near [wall3](../src/inspection.js), has 826 repeated upper returns out of 889. Preserve the gap at Z −2490 to −2482. The higher face near (32900.5, −2511.6) has returns from about 120 to 138 m in a narrow vertical strip. Fit varying horizontal offsets by elevation there. A single horizontal lid would hide the rough, tilted profile. The lower band farther north is a useful trial for a smaller high-confidence patch.
- **Southern shelf gap.** At (32637.6, −1163.9) the dark recess can continue between pale beds. The wash and the grid both sit near 136.3 m. The measured upper surface rises toward the southeast. Keep the patch separate from the existing ledges around (32606, −1137) and (32682, −1213). No class 2 upper hit passed here, so the ground-only search skipped this site. Three source IDs contribute upper hits. At 168 of the 186 locations the four nearest low hits include a class 2 return.
- **North bend.** At (32890.5, −3212.1) look for a high rounded buttress leaning over a level floor. A separate, well-supported cap near (32862.9, −3229.8) has 453 repeated upper observations out of 490. Preserve the intervening recess.
- **North narrows.** This tall wall changes rapidly beside [wall1](../src/inspection.js). Around (32841, −3307) the floor is close to 101 m and some higher returns exceed 180 m. Most floor hits there come from a single strip. Use several height bands and a conservative surface around the observed points. Avoid extruding the entire 50 m span. Read the LAZ directly here and at the bend, since the [normal cache](../scripts/wash-volume.py) omits observations below 104 m.
- **Toward Wind Caves.** A smaller two-level exposure at (32510.3, −1118.9) has 129 upper hits, including 18 class 2 hits. The lower bank rises toward the wall and only five low neighborhoods include two strips. Keep its floor intact pending stronger evidence. Farther south at (32444.2, −781.9) the paired footprint is only about 1 × 2.4 m and just five of 35 upper hits repeat. The two larger candidates west of the trailhead are 42–58 m off the mapped road. The scan gives little reason to make a large cut at the trailhead.

## Photographic guidance

In the local November 13, 2026 Anza Borrego archive, DSC_1856 shows a rounded undercut with a darker seam at the base. DSC_1881 and DSC_1911 show inclined beds with narrow shadows and shallow erosion pockets at the toe. DSC_1966 shows how much light reaches the floor of a narrow passage. These are shape and lighting references. The individual frames have not been registered to the candidate locations. For the broad open ground near Wind Caves, see IMG_7194 from January 15, 2025 and IMG_0045 from April 26, 2025. For the reddish Elephant Trees conglomerate, see the [field imagery and sampling notes](lithology.md).

## Reproduce the screen

With the [eight local USGS San Diego D24 tiles](point-cloud.md) and the three packed gorge grids present, run `python -B scripts/outcrop-sites.py`. The [script](../scripts/outcrop-sites.py) reads one LAZ tile at a time, searches in overlapping strips, and prints a table. It writes no cache or game data. This covers the surveyed gorge corridor and the Wind Caves trailhead, leaving the long western continuation of Fish Creek outside the available high-density tiles.

1. Retain single, non-withheld returns of classes 1 and 2 within about 80 m of the mapped Fish Creek road. The eight tiles yielded 15,532,709 observations. Unclassified hits include rock but may also include vegetation or artifacts. Requiring class 2 for both surfaces would miss almost every site above.
2. Use a filtered road height to select low returns within 1.9 m of the wash. Each candidate needs a low hit within 20 cm in plan, four within 82 cm that span less than 42 cm vertically, and an upper hit more than 3.6 m above their median. Count one record per upper point, even if several low points match. This retained 16,103 records, including the known shelves. Searches stop at individual LAZ tile borders.
3. Group neighbors in X, Z and both elevations. Report groups with at least 15 records. A repeated upper point has a neighbor from a different source ID within 60 cm in 3D. Floor repeat counts locations where the four low hits include at least two IDs. One low hit can support several upper points. Source IDs mark repeated coverage within this acquisition.
4. In the output, `top2` and `low2` count class 2 support in the upper and lower samples. `strong` counts repeated upper hits with a class 2 neighbor on the floor and reach over 1 m. `bias` is the median upper hit height minus the packed gorge DEM at that position, before the supplemental shelf corrections. The table above prioritizes repeated coverage, visibility, extent and feasibility of fitting a coherent surface.

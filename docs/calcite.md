# Calcite Mine

Use [the road approach](http://127.0.0.1:5178/?start=calcite). Look right toward the broken sandstone above the bend. The two deeper workings are away from the road. The positions below are virtual camera coordinates, in game metres with Y up.

| View | Eye X, Y, Z | Target X, Y, Z |
| --- | --- | --- |
| Veins above the road | 32843.65, 344.15, −34774.89 | 32840.68, 344.32, −34777.31 |
| Northern trench | 32809.81, 352.05, −34802.46 | 32812.36, 351.67, −34800.74 |
| Trench rims from above | 32815.90, 357, −34795.42 | 32810, 353.8, −34802 |
| Southwest wall | 32805.70, 347.21, −34729.44 | 32798.30, 352.34, −34726.44 |

## Evidence and interpretation

The [USGS D24 surface](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/TIFF/USGS_OPR_CA_SanDiegoCo_D24_11SNS582684.tif) is packed at 0.5 m spacing in the [Badlands insert](badlands-preview.md). At X 32810, Z −34802 the bottom is at 350.19 m. The two sides reach 355.19 m at (32806, −34801) and 354.88 m at (32814, −34803). A separate break near (32795, −34731) drops about ten metres. The model follows the measured slopes and leaves the centre of the trench open.

[California State Parks](https://www.parks.ca.gov/pages/638/files/erosion%20road.pdf) describes interconnected veins and pockets left after mining. The [field gallery](https://www.backroadswest.com/anza-borrego/calcite-mine/) and [trench photograph](https://www.americansouthwest.net/slot_canyons/anza_borrego_desert/calcite-mine-trench_l.html) informed the exposed banks, bare turnout and absence of buildings. The [Palm Wash field photographs](https://www.outoftheoffice4good.com/post/anza-borrego-state-park-calcite-mine-palm-wash-loop-feb-2019) show angular pale chips against darker loose stones. The [University of Minnesota mineral reference](https://commonminerals.esci.umn.edu/minerals-f/calcite-and-aragonite) informed the three cleavage directions and differing surface lustre.

In the [Palm Wash trench view](https://www.americansouthwest.net/slot_canyons/anza_borrego_desert/calcite-mine-trench_l.html), dark rubble caps the lighter tan rock. The model finds each lip where a steep cut flattens, then clusters dark, angular stones just behind that break. A few fragments have tumbled to the toe and onto the roadside bench. On the two upper trench shoulders, the median exposed height of the dark vertices is about 5 cm. The largest reach about 20 cm. These are model dimensions estimated from the photo.

The ledges, branching mineral seams, pits and broken pieces are interpretations below survey resolution. In particular the vein positions on the roadside slope are estimates. The mine uses two meshes and the desert's existing quarry, sand and gravel textures. Three projections carry the surface relief around the lips of cuts. Upward-facing ledges collect a lighter coat of dust. The rendered triangles also provide collision heights. An unresolved trench survey suppresses the additional geometry.

Run `node --test tests/calcite.test.js tests/badlands-preview.test.js`. The tests compare camera rays to the collision surface, measure the dark scree over the ground and exposed ledges, check a 4.8 m wide strip on the approach, drive away in both directions, and verify unloading and repeatable placement.

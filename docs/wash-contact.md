# Where the rock meets Fish Creek Wash

![Looking up at the southern overhang in Chrome](screenshots/low-wash-drive.jpg)

Follow the wall from the [north narrows](http://127.0.0.1:5178/?check=narrows) past [Elephant Trees](http://127.0.0.1:5178/?check=elephant) to the [southern recess](http://127.0.0.1:5178/?check=recess). The captures show the local game with the normal vehicle camera. Compare [the prior west wall](screenshots/west-narrows-rock.jpg) with [the same view after filtering](screenshots/west-wash-contact.jpg). The [brush beneath the eastern ledge](screenshots/elephant-shrubs.jpg) uses the revised [leaf lighting](desert.md).

## Why the lines followed the grid

The defence against a false shadow starts with the shape. Under the western ledges the floor rises 16.75 m in a single half-metre interval. A horizontal view through the bottom three metres hits the ordinary elevation grid throughout the three central ten-metre sections we tested. The volume with measured normals starts higher up. At grazing angles the vertical bends in that underlying grid remain visible even with a neutral material.

The [profile comparison](toe-profile.md) measures six ways of treating that problem, including the original terrain. The [current filter](../src/relief.glsl) uses the broad direction of the bank to smooth farther along the wall than across it. The same cubic weights give both the surface and its derivatives. It keeps the earlier 20 cm limit on the estimated perpendicular correction. Under steep ledges the shader also reduces excess darkening from the nearest height samples. Above the floor, areas with little survey support borrow some of the wall direction measured across 2.86 m.

In the three central west sections the 90th percentile of sharp turns at grid rows changed from 13.9°, 17.6° and 20.2° to 6.8°, 9.5° and 13.7° respectively, sampling every 6.25 cm. These are results from the isolated geometry test. Some upright creases remain visible in the game. The figures say nothing about the absolute accuracy of a surface under an overhang.

## Following the channel

The [local floor estimate](../src/wash.js) uses the Fish Creek Wash trail and the three existing USGS elevation grids. Samples at most two metres apart take the low quartile in a four-metre-wide disk. Rough crossings fall out of the fit. Nearby samples contribute according to represented trail length and distance, reaching zero at 40 m. The GPU receives separate weighted elevations and weights so the reference stays continuous through bends and fades to zero support off the route. The 384 × 1152 field occupies 3.375 MiB and is generated once at load. No new terrain file is downloaded.

The [tests](../tests/wash.test.js) compare the reference with the floor at 12 inspection stops, verify that it continues beneath five rock faces, and check the effect of adding or reversing points on a straight trail. At all 12 stops the reference was within 16 cm of the packed elevation. The terrain and the Defender's dust shader now share a single array of three aggregate scans to stay within the available texture units.

## What is inferred

Photos DSC_1856, DSC_1906, DSC_1956 and DSC_1966 from the November 13, 2026 archive guided the choice of rounded abrasion, broken contacts and short recesses. They are examples of the forms found in the area. We have no camera registration tying those particular features to the coordinates here.

[Procedural beds](../src/bedrock.glsl) follow a changing dip with a fixed phase in world coordinates. The [surface shader](../src/surface.glsl) uses the same height above the wash and the same contacts on the wall mesh and underlying terrain. Seams break up near pockets of softer rock. Reflected warm light appears under low ledges and a more polished surface appears near the wash. The effect weakens near the photographed fold and away from the channel.

The new [geometry contribution](../src/clipmap.js) is limited to 8.2 cm inward and 5.5 cm outward on steep lower terrain with little survey support. It fades near the sand, on approach to well-measured faces and between 22 and 54 m from the camera. The additional relief is visual. The wheel heights, suspension, soft sand and collision surfaces are unchanged. The unique folded beds at the start have their own reconstruction.

## Technical background

[Sigg and Hadwiger on higher-order texture filtering](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-20-fast-third-order-texture-filtering) informed the comparison of cubic reconstruction and derivatives. [Curless and Levoy on combining range images](https://graphics.stanford.edu/papers/volrange/) motivated a separate experiment with a local implicit surface. In this application that trial amplified some bends and was discarded. Both experiments used the project's own data and code.

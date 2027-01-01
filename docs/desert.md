# Roadside scrub and stones

## Field references

Chris Toumanian's Anza Borrego photographs guided the silvery foliage, the open branches and the proportions of bare sand, gravel and broken rock along the wash.

| Trip | Frame | Detail used |
| --- | --- | --- |
| November 16, 2024 | DSC_1104 | Sparse ocotillo with gray canes and forked tips |
| April 26, 2025 | DSC_3640 | Tall, leaning ocotillo, short reddish flower clusters and stony soil |
| April 26, 2025 | DSC_3675 | Patchy stands of low straw-colored brush on a pale wash floor |
| May 17, 2026 | DSC_7591 | Silvery foliage, dry branches and a sparsely vegetated travel corridor |
| November 13, 2026 | DSC_1891, DSC_1916 | Pale bedding, sharp edges and stretches of clean sand under a shelf |
| November 13, 2026 | DSC_1991 | Larger, partly buried broken blocks among much smaller gravel |
| November 13, 2026 | DSC_2061 | Narrow piles of finer rubble against the bank, thinning toward the wash |

The plants and stone fragments are procedural approximations. Individual objects are not surveyed features. The foliage atlas is generated from branching strokes and leaves with a fixed seed. To rebuild it with Node 22.2 or later, run

```sh
node scripts/desert-atlas.mjs
```

The script writes `public/desert/scrub.png`. The game loads the finished atlas directly.

## Runtime

`createDesert(scene, heightAt, surfaceAt)` in [desert.js](../src/desert.js) returns a scenery system. Call `update(x, z, heading, clearance)` with the vehicle center in meters, heading clockwise from north in radians and height above the ground in meters. Call `invalidate()` when new terrain or ground cover data arrives. The next update samples the replacement data. Call `dispose()` to release the meshes and textures.

Seeds come from 16-meter world tiles. The terrain sampler supplies elevation and local slope. The aerial imagery sampler supplies sRGB color and a trail mask. Bright open sand, the traveled path and steep rock faces get less brush. The system keeps three overlapping bands around the vehicle.

| Range | Detail |
| --- | --- |
| 184 m | Creosote, silver scrub, dry bursage, dead branches, ocotillo canes and flower clusters |
| 68 m | Straw tufts, rockfall fans, wash cobble bars and scattered stones |
| 28 m | Small gravel clusters and individual ocotillo spines |

[flora.js](../src/flora.js) builds branched 3D ocotillos and overlapping, bent foliage cards with normals that follow the crown. Nearby plants bend under the vehicle footprint and return upright as it passes. Airborne vehicles leave low brush undisturbed.

## Rockfall and wash gravel

Around Fish Creek Wash, irregular 4 m transects locate the bank. Five bisection steps narrow down the bend at the foot of a wall. A second set of height checks estimates the downhill direction and tests support under each fragment. The generator checks the center and edges of each stone against the trail mask.

The largest blocks, up to about 1.2 m across, collect at a break in slope. Two narrower streams of chips spread downhill from each pile. Where fans overlap within a tile, large fragments take precedence and later pieces shrink to fit the remaining space. Away from the bank the cobbles form curved bars roughly parallel to the wash. Finer pebbles collect in short patches, with the smallest pieces toward their ends. The [field notes](lithology.md) inform the broad transition from rusty fragments at Elephant Trees to cooler gray and buff debris below the southern shelves.

[clasts.js](../src/clasts.js) builds sealed stone meshes. Larger pieces have a buried edge, an uneven shoulder, a chipped bevel and an angled crown. Smoothing the normals across neighboring faces preserves the sharper fractures. Two compatible shapes per batch give each instance a continuous range of silhouettes. The world position selects the blend and the mineral grain offset, so a stone keeps its shape as adjacent tiles load. The directional shadow pass uses the same blend and distance fade. The exported `clastBlend(x,z)` gives CPU geometry queries the corresponding weight.

| Stone batch | Triangles per instance |
| --- | --- |
| Shale, sandstone | 96 |
| Wash cobbles | 24 |
| Gravel | 20 |

The batches use up to 15 instanced draw calls in the main pass. The directional shadow pass adds its own draws. Ground contact patches sit on the local tangent plane, so very uneven rocks or steep banks can partially hide them.

## Tire contact

[The Defender rig](../src/defender.js) samples the curved tire footprint in three strips and checks nearby stone vertices in each hub's frame. The same instance shape drives the visible mesh, shadow mesh and support calculation. The correction lifts the hub and spring together, allowing 6 mm of tread compliance, 130 mm of compression and 165 mm of droop. Airborne wheels extend normally. These corrections affect the visual suspension. The chassis, gearbox, engine sound and handling continue to use the driving simulation.

In a development check with 1,736 wheel samples, the worst stone overlap fell from 108 to 6 mm. Five samples on a bank reached full compression with up to 49 mm of remaining ground overlap. The [regression tests](../tests/tyre-contact.test.js) cover an eight-metre run on the corrected sloping wash, a single raised cobble, suspension limits and takeoff. The short drive does not cover every bank in the park.

## Verification

Run `node --test scripts/desert.test.mjs tests/desert.test.js tests/contact.test.js` to check placement after tile reloads, updated elevations, trail clearance, plant response, rock geometry and vehicle shading. The [stone tests](../tests/desert.test.js) sample five blend weights for closed seams and check both the visible and shadow shaders. The winding-wall fixture compares equal areas of exposed wash and wall foot.

A local comparison at the five wall stops, the shelf lip and the fold used the half-meter gorge grid with the shelf floor corrections, a fixed soil color and an approximate Fish Creek Wash trail mask. The scenery batches at `?check=wall5` went from about 99,400 to 95,200 triangles and those at `?check=lip` went from 105,500 to 102,800. These counts exclude the terrain, vehicle and secondary passes. The live aerial color and road mask can change them.

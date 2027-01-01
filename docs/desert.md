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

`createDesert(scene, heightAt, surfaceAt, soilAt)` in [desert.js](../src/desert.js) returns a scenery system. The optional `soilAt(x,z)` reports loose sand from 0 to 1. Call `update(x, z, heading, clearance)` with the vehicle center in meters, heading clockwise from north in radians and height above the ground in meters. Call `invalidate()` when new terrain or ground cover data arrives. The next update samples the replacement data. Call `dispose()` to release the meshes and textures.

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

The batches use up to 15 instanced draw calls in the main pass. The directional shadow pass adds its own draws.

## Alluvial gravel

The raised bar beside the tower follows the light-colored gravel in DSC_3918. Intersecting sightlines from the estimated camera position with the half-meter elevation grid placed the near edge about 2 to 3 m to the right of the approach. The outline is approximate. The individual fragments come from a seeded distribution.

`towerApron(x,z)` returns the relative density of a main bar and a thinner outer lobe. The origin is (32606.4, −1404.8) in scene meters. The local direction along the wash is (−0.59, −0.81) and the direction toward the tower bank is (0.81, −0.59). The bar leaves the approach open and tapers off around the tilted slab. A separate fringe of smaller fragments follows the estimated front edges of the block and its lower western companion. Irregular clusters of pale stones and darker inclusions occupy the raised shoulder. The placement checks use the surveyed surface, local grade, trail mask and sand fraction.

The shared gravel and cobble meshes have broad, uneven caps. Their two source shapes differ in shoulder width and center position, so a blend can produce a thin flake or a thicker broken fragment. The larger alluvial stones use a wider contact shadow that reaches the edge of the stone and fades with the same draw range. No new rock batches or textures are needed.

Elsewhere in the gorge, candidate bars start at 8 m intervals along the mapped Fish Creek Wash. Only a subset develop into short curved gravel deposits, mostly 4 to 8 m from the route center. Larger fragments concentrate toward the head of each bar. The generator rejects steep banks, ground more than 1.05 m above or below the mapped channel, and stones within the trail clearance margin. The chance of placing a stone decreases as sand gets softer. The same instanced rock batches, distance fades and tire checks serve the new gravel.

In development, compare the approach at `?check=tower` with `?check=closeTower` and the southern reach at `?check=recess`. Run `node --test tests/alluvium.test.js` for the apron footprint, lane and slab clearance, contact shadows, cap slopes, sand response, triangle count and tile regeneration.

## Shade along the wash

The ground shader uses a hemisphere light and a warm reflection from the walls. The scrub and stones also picked up the full diffuse HDR sky, so a shaded plant could look much brighter than the ground beside it. The scatter shader now retains some HDR fill in the open and reduces it as the bank rises. The side facing the wall receives less ambient light than the side facing the wash. Stems and the inner crown have additional shading. These ambient adjustments leave the sun and headlights independent.

Each shrub has several intersecting cards. Normalizing their lighting normals at the vertices made the cards disagree where they crossed. Under the headlights one could go dark right beside a brightly lit branch. The leaf shader now interpolates a single normal field through the crown, then normalizes it per pixel. A softened cosine splits incoming light between diffuse reflection and a smaller, warmer contribution through backlit leaves. The directional average stays close to Lambert's. This approximates light passing through many small twigs and leaves. The lamp cone, falloff and direct sun shadows still come from Three.js.

The same cutout atlas feeds multisample coverage in the main pass. The transition stays centered on the original 0.27 threshold to soften twig edges without sorting overlapping transparent surfaces. Solid canes and stones keep their opaque lighting. In development, use `?check=elephant` and turn the camera toward the east wall. Watch the creosote about 6.6 m ahead while orbiting from one side of the headlight beams to the other.

When a tile loads, the generator samples the elevation 8 m east, west, south and north of each plant or stone. It stores the sine of each uphill angle in a normalized byte. These four bytes travel with the instance when the visible batches change. This approximates the local skyline from the height field and can miss narrow overhangs. It requires no additional draws or textures. Changing the elevation data and calling `invalidate()` refreshes the samples.

Contact patches use the ground height even when a stone's pivot lies below the surface. Under shrubs the four existing footing samples also estimate curvature. In shallow hollows the patch can rise up to 9 mm beyond its usual 6 mm offset while roots stay fixed. The plane can still clip on sharp ridges. A local check sampled eight points close to half opacity under 126 plant placements within 32 m of six wall stops. The number of patches with more than half those points buried fell from 17 to 4. This compares against the elevation grid, before fine visual displacement.

## Tire contact

[The Defender rig](../src/defender.js) samples the curved tire footprint in three strips and checks nearby stone vertices in each hub's frame. The same instance shape drives the visible mesh, shadow mesh and support calculation. The correction lifts the hub and spring together, allowing 6 mm of tread compliance, 130 mm of compression and 165 mm of droop. Airborne wheels extend normally. These corrections affect the visual suspension. The chassis, gearbox, engine sound and handling continue to use the driving simulation.

In a development check with 1,736 wheel samples, the worst stone overlap fell from 108 to 6 mm. Five samples on a bank reached full compression with up to 49 mm of remaining ground overlap. The [regression tests](../tests/tyre-contact.test.js) cover an eight-metre run on the corrected sloping wash, a single raised cobble, suspension limits and takeoff. The short drive does not cover every bank in the park.

## Verification

Run `node --test scripts/desert.test.mjs tests/desert.test.js tests/contact.test.js` to check placement after tile reloads, updated elevations, trail clearance, plant response, rock geometry and vehicle shading. The [scatter tests](../tests/desert.test.js) check shelter beside a rising eastern bank, patch height in shallow hollows, five stone blends for closed seams and both the visible and shadow shaders. The winding-wall fixture compares equal areas of exposed wash and wall foot. In development, compare `?check=elephant`, `?check=gravel` and `?check=recess` for foliage beside a wall, loose cobbles and the southern shelf.

A local comparison at the five wall stops, the shelf lip and the fold used the half-meter gorge grid with the shelf floor corrections, a fixed soil color and an approximate Fish Creek Wash trail mask. The scenery batches at `?check=wall5` went from about 99,400 to 95,200 triangles and those at `?check=lip` went from 105,500 to 102,800. These counts exclude the terrain, vehicle and secondary passes. The live aerial color and road mask can change them.

# Roadside scrub and stones

## Field references

I used Chris Toumanian's Anza Borrego photographs to match the silvery foliage, the open branch structure and the proportion of bare ground between plants. Four useful references from the local photography archive were

| Trip | Frame | Detail used |
| --- | --- | --- |
| November 16, 2024 | DSC_1104 | Sparse ocotillo with gray canes and forked tips |
| April 26, 2025 | DSC_3640 | Tall, leaning ocotillo, short reddish flower clusters and stony soil |
| April 26, 2025 | DSC_3675 | Patchy stands of low straw-colored brush on a pale wash floor |
| May 17, 2026 | DSC_7591 | Silvery foliage, dry branches and a sparsely vegetated travel corridor |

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

[flora.js](../src/flora.js) builds branched 3D ocotillos and overlapping, bent foliage cards with normals that follow the crown. The rocks have irregular fracture planes, blended normals and a generated mineral grain texture. Nearby plants bend under the vehicle footprint and return upright as it passes. Airborne vehicles leave low brush undisturbed. The plants and stones affect the rendered scene and shadows only. Vehicle forces come from the terrain simulation.

Around Fish Creek Wash, irregular 4 m transects locate a nearby bank. Five bisection steps narrow down the bend at the foot of the wall. A second set of height checks estimates the downhill direction and tests support under each fragment. Where a steep wall meets gentler ground, the generator places a fan of angular blocks up to 1.2 m across with smaller fragments trailing downhill. Flatter ground gets narrow, curved bars aligned with the nearest trail edge or distant banks. The stone placement checks both the center and the edges of the footprint against the trail mask. Individual stones are visual detail, so off-trail driving can pass through them.

The batches use up to 15 instanced draw calls in the main pass. The directional shadow pass adds its own draws. Ground contact patches sit on the local tangent plane, so very uneven rocks or steep banks can partially hide them.

## Verification

Tested in headless Chrome with the Skybox Jeep, a flat textured surface and a winding trail mask. After 255 m of synthetic travel, clearing the tile cache and returning to the start reproduced every active instance matrix. A sampled 2.78 m ocotillo compressed to 0.08 m beneath the Jeep and returned to its original height when the vehicle turned clear. Run `node --test scripts/desert.test.mjs` for the repeatable placement, elevation refresh and vehicle footprint checks.


The [placement test](../tests/desert.test.js) checks talus along a winding wall at several distances and excludes unsupported fragments and trail obstructions. The [local field notes](lithology.md) inform the rusty colors around the Elephant Trees outcrops. The ground and the fragments share a broad color transition.

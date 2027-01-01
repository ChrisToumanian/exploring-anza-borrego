# Defender reflections near canyon walls

The centre of the vehicle and a side window see a nearby wall from slightly different positions. A single cubemap can make a reflection appear fixed across a door as the vehicle moves. [The reflection shader](../src/reflection.js) estimates how much to turn the reflected ray using the depth captured alongside the landscape.

## Capture timing

The probe sits 1.62 m above the vehicle origin. Its first capture fills all six faces before the first visible frame. That capture runs before the main pass has generated the sun shadow map. With shadows enabled, a second sweep starts on the next frame and picks up those shadows even if the vehicle stays parked.

Later sweeps start after 1.2 m of travel or a call to `reflect.invalidate()` when terrain or cliff meshes arrive. A sweep renders one 192 × 192 face every other frame. Invalidation discards any incomplete sweep. Multiple invalidations before the next capture collapse into one refresh. The displayed cube stays unchanged until all six faces are ready.

Both buffers hold HDR colour and a depth cubemap. On publication, the colour, depth and original capture position change together for the glass and enamel. This keeps a moving car from combining the depth of one cliff with the colour of another. Mirrors, rims and broad panel lighting use the colour capture alone.

## Estimating a nearby reflection

Each face uses a perspective camera with near plane 0.32 m and far plane 44,000 m. For a normalized world ray, the distance from the probe to the visible surface is

```text
faceZ = near / (1 - depth * (1 - near / far))
range = faceZ / max(abs(ray.x), abs(ray.y), abs(ray.z))
```

The shader computes the offset from the probe to the pane or paint fragment. It projects the offset perpendicular to the ray and divides by the estimated range. The correction is limited to about 15°. A second depth sample checks the candidate direction. A relative range difference above 14% reduces confidence, reaching zero at 42%. The effect fades out for distances below 1.8 m or above 13 m and vanishes entirely below 0.8 m or beyond 32 m. It also fades when a moving panel gets 2.7–5.5 m from the last capture.

Only the tinted window reflection and the [glossy varnish](../src/paint.js) use the adjusted ray. Colour filtering still follows the uncorrected ray's derivatives so a depth step cannot force a blurry mip level. The correction adds two depth reads per shaded glass or clearcoat fragment. It reuses the existing six camera views. The original green, smoke tint, Fresnel response and dust coverage stay unchanged.

This approximation cannot recover features hidden from the probe. Thin branches, rocks and abrupt silhouettes may revert to the uncorrected reflection. The depth calculation assumes conventional WebGL perspective depth. Revisit it if the renderer changes to logarithmic or reversed depth.

## Verification

Run `node --test tests/reflection-depth.test.js tests/defender.test.js tests/defender-shade.test.js` to check publication, parked refreshes, interrupted sweeps, motion and material bindings.

In a local development build, park at `?check=slab`, `?check=west` and `?check=closeTower`. Let at least twelve frames pass after terrain loads. Orbit the vehicle, then drive slowly along the wall. Check that the windows retain their tint, that nearby reflected features move smoothly and that ridgelines stay aligned across cube faces. Inspect the door edges at two zoom levels to separate the model's [narrow physical gaps](defender-design.md#shaded-panels) from any abrupt changes in the reflection.

## Guarding the HDR capture

During the Chrome drive a small number of non-finite terrain normals caused black shapes to spread across body panels and wheel rims. A diagnostic build read all six half-float faces before the switch. Flagging invalid normals with a distinct marker isolated the problem to the terrain shader on both Z faces in the west view. The error spreads through the filtered mip levels used by the enamel and the alloy.

The [surface shader](../src/surface.glsl) now guards normalization of the geometric and shading normals. At a degenerate derivative it uses the local slope. Seven subsequent captures during two drives, including the stationary west view and the fold departure, had no marker and no invalid half-float samples in the 42 faces inspected. The readback and marker shaders are excluded from the playable build.

# Lower edge in the ledges view

The narrow mark lies on the heightfield to the left of the reconstructed tower. It does not indicate an open shelf edge. The underlying survey supports a real undercut, but the sparse terrain triangles carry abrupt opposite offsets. The vertex filter smooths those offsets only where a coarse sample crosses the low face.

## Evidence

* At the 1701×1097 opening camera for ledges the eye is at approximately (32574.026, 132.420, −1425.639). The tower apex projects to (717, 34). All tower vertices project at x ≥ 216. The near opposing nose lies outside this frame. The tower audit reports 625 open edges below grade, no non-manifold edges and no open midpoint within 40 cm of the DEM surface.
* The RGB values of tower-cut.jpg and tower-final.jpg match at every pixel of x 122–209 and y 742–841, so the photo projection toggle does not affect this mark. Pixel (150, 790) intersects the undisturbed DEM about 43 m from the eye, at (32596.25, 134.01, −1462.35).
* At z −1462.00 the two grid vertices at x 32596.25 and 32596.50 have spline elevations 133.322 and 134.784 m. Their survey residuals are about −0.29 and +0.42 m before scaling and limiting. The CPU estimate projects them to (159.86, 813.67) and (163.55, 765.27), tracing the dark strip. The offset creates a 21.4 cm local undercut in X. No missing triangle coverage was observed among 1,271 pixel centres in x 145–175, y 780–820.
* Nearby class 1 and 2 D24 returns in the one-metre strip around z −1462 include two hits at elevations 132.5–133.0 m near x 32596.59, two at 134.0–134.5 m near x 32595.66, and two at 134.5–135.0 m near x 32595.86. That relative order is consistent with an overhang. The samples are sparse, cover different points across the strip and do not directly establish its exact depth.

## Filter

Use the **unclamped** downhill rise already computed in clipmap.js. Its values here are 1.688 and 2.684 m. The fragment varying vRise cannot distinguish larger rises because it saturates at three metres. The channel estimate vChannel.x is available at about 2.727 m relative to wallOrigin.y, but the input weights 0.278 and 0.254 yield channel support of only about 0.00017 and 0.000003. Rely on local rise instead of this channel interpolation.

Where the raw rise is below four metres, weight two extra samples 0.68 m above and below the measured point. Clamp each signed correction as before and average with the centre. Fade from full effect at 2.5 m rise to zero at 4 m. Use the existing estimated terrain spacing divided by normal Y to exclude sufficiently dense areas. Also fade at weak survey support, unsupported neighbouring samples, gentle slopes and distances 48–64 m. Leave surveyed upper meshes and the physical terrain untouched.

| Variant | p90 adjacent face jump | Worst jump | Max horizontal pixel depth step | Local X undercut |
|---|---:|---:|---:|---:|
| Before | 49.8° | 85.1° | 13.3 cm | 21.4 cm |
| Rise 2.1–3.0 m | 36.6° | 47.6° | 6.5 cm | 6.7 cm |
| Rise 2.5–4.0 m | 31.8° | 47.4° | 6.4 cm | 6.2 cm |

The angle measure compares geometric normals of different faces visible at consecutive screen samples in each row. It excludes angular changes under 0.01°. It does not directly measure fragment shading. This is a CPU estimate of the main geometry terms. It omits small image-driven offsets, most floor corrections and postprocessing. The camera and mesh reproduce the original screenshot configuration for the pixel study. The branch-cost estimate uses the later stable mesh. About 1.6–4.9% of referenced inner terrain vertices in eight test poses trigger the two additional survey lookups, including 4.8% at ledges. This fraction is not a GPU timing.

## Local reproduction

Open `?check=ledges&still&noProjection` at a 1701 × 1097 viewport and inspect the bottom of the wall near x 160. Compare the [old narrow trace](screenshots/tower-cut.jpg) and the [filtered foot of the ledge](screenshots/tower-joints.jpg). A narrow recess remains. Use `node scripts/cliff-support.mjs --edges` to check for open survey edges above grade.

# Completing the Fish Creek walls

![The Defender beside the middle gorge, captured in local Chrome](screenshots/elephant-trees.jpg)

The elevation model defines the canyon. Where the airborne survey recorded enough points on a wall, [a 3D fit](point-cloud.md) adds measured relief and normals. Elsewhere the game infers missing surface detail from the local slope, photographs and [nearby outcrops](lithology.md). The [fold at the start](anticline.md) still has its own unique geometry.

## Close inspection

These development links start in the normal chase camera with enough room to drive away. The production game always starts at the fold.

| View | Approximate first sightline to rock | What to examine |
| --- | ---: | --- |
| [North narrows](http://127.0.0.1:5178/?check=wall1) | 3.50 m | The right bank and the lower edge of the point survey |
| [Eastern bend](http://127.0.0.1:5178/?check=wall2) | 2.65 m | Warm sunlight crossing the left face at a grazing angle |
| [Middle gorge](http://127.0.0.1:5178/?check=wall3) | 2.75 m | Redder coarse rock, embedded gravel and falling debris |
| [Contact zone](http://127.0.0.1:5178/?check=wall4) | 3.10 m | Different materials across the wash |
| [South of the fold](http://127.0.0.1:5178/?check=wall5) | 4.90 m | Pale shelves, the wash margin and the distant silhouette |

The distances are to selected rays in a 16:9 frame. Other display shapes can put the same surface outside the crop. These are actual Chrome captures during iteration.

| Before refinement | Photo-guided relief, before the final regional color pass |
| --- | --- |
| ![Original](screenshots/middle-before.jpg) | ![Revised](screenshots/middle-close.jpg) |

## Reconstructing grooves below the ledge

| [Earlier close view](screenshots/recess-before.jpg) | [New close view](screenshots/recess-after.jpg) |
| --- | --- |
| ![Vertical ripples in the wall under the shelf](screenshots/recess-before.jpg) | ![Strata meeting the lower rock and wash](screenshots/recess-after.jpg) |

To compare the views, open [the recess in local development](http://127.0.0.1:5178/?check=recess) in a 1726 × 1121 viewport and drag the camera 51 pixels right and 59 pixels up. Look just above and to the right of the spare tire. The [moving side view](screenshots/recess-drive.jpg) shows how the bedding continues onto the adjacent face.

- The [contour comparison](wall-profile.md) found that all 789 large direction changes below this lip coincided with the original half-metre grid. A 4 × 4 [Mitchell–Netravali filter](https://doi.org/10.1145/54852.378514) brings that count down to two at the interpolation stage. This is a count across 43 profiles. The same ridge may cross many profiles. It does not count visible seams in a frame.
- We tried [paired hardware interpolation](https://developer.nvidia.com/gpugems/gpugems2/part-iii-high-quality-rendering/chapter-20-fast-third-order-texture-filtering) for the B-spline. The selected filter needs signed outer weights. Sixteen elevation reads supply height and both derivatives. [The vertex shader](../src/clipmap.js) fades the correction near the measured fold, floor and page boundaries. In steep gaps with little survey support, it estimates the contour from neighbors 29 and 51 cm away in each direction. This extra correction is limited to 10 cm along the surface normal.
- The shelf in DSC_1916 from the November 2026 trip shows dark recesses below resistant beds and narrower fractures that end at those beds. [The shader](../src/bedrock.glsl) builds an irregular set of layers and tilted joints, with different erosion at each corner. The interpretation of fractured blocks draws on [Paris et al.](https://perso.liris.cnrs.fr/aparis/public_html/projects/paris2020_Blocks.html). The shader uses the same world coordinates for displacement, shadows in the recesses and texture. It reuses high-frequency detail in the existing photo textures. This pass adds no material downloads.
- On the sunlit eastern bend, stepping through color, geometry, exposure and normal views revealed two additional artifacts. Changes in the random height at a joint produced sharp lighting lines, and differentiating a large image mip exposed its pixel grid. Adjoining blocks now share the depth of the crack. A three-point sample on the wall estimates the photographic gradient. The contact shading uses a larger normal footprint for longer rays.
- The [original fold](anticline.md) remains unique. On four other shelves a [3D reconstruction](side-fit.md) now places projecting beds below the [packed rim](rim-audit.md) using 881 side candidates and proportions observed in the field photographs. Some vertical streaking persists under the southern shelf. The precise shape of rock hidden below a lip remains an estimate.

## Geometry and shading

- [Adaptive geometry](../src/escarpment.js) samples 0.5 m cells around the vehicle. A flat cell has two intervals along each edge. Steeper cells receive four, eight or sixteen according to rise and distance. The maximum resolution is 3.125 cm horizontally. These are interpolated rendering samples. The original elevation spacing is unchanged.
- Neighbor cells differ by at most one resolution level. Coarser shared edges omit the odd vertices of their finer neighbor. The vertex shader collapses the extra intervals before they leave each distance band. Matching strips of the elevation grid are reused as the vehicle moves, and a tile revision invalidates stale samples.
- [Bedrock](../src/bedrock.glsl) uses a deterministic position-based field for tilted beds, weaker joints, irregular recesses and protruding ledges. The [local studies](fractures.md) guide the scale and preferred direction. The location of each small crack and the division into material zones are artistic approximations. There is no separate download for each nearby patch.
- Three local rock photographs provide the main near-field layer. Two bounded offsets approximate the changing view of a recess at grazing angles. The [surface shader](../src/surface.glsl) uses camera-relative derivatives to combine the photographs, procedural relief and laser normals. The gradient calculation draws on [Mikkelsen's surface-gradient framework](https://jcgt.org/published/0009/03/04/). The separation of underlying rock from eroded loose material draws on [Peytavie et al., Arches](https://perso.liris.cnrs.fr/eric.galin/Articles/2009-arches.pdf).
- The wall material stays on steep faces down to the floor. Two scales of irregular staining soften the contact. Loose blocks follow sampled changes in slope. The normal estimate for [contact shading](../src/film.js) uses a wider footprint near the lens to avoid dark lines between narrow triangles.

## Verification and limits

The [mesh tests](../tests/escarpment.test.js) compared the longest triangle edge in each of 1,182 steep 50 cm cells across all five stops. Before shader displacement, the median fell from 1.939 m to 0.395 m and the 95th percentile from 5.153 m to 0.751 m. The tests check topology and shared edges. They do not establish geological accuracy.

The heightfield cannot reproduce most overhangs. The [measured shelves](rim-audit.md) and fold have separate geometry. Vehicle dynamics use the measured driving surface and a separate contact envelope for the fold. The visible wheels additionally follow nearby stones within the suspension limits. The strongest remaining visual issues are the shape of the upper skyline on some steep faces, the variation in sharpness across photographic sources, and the color match at the edges of the reconstructed fold.

The optimized mesh took about 1.0 ms median CPU time in a local Node benchmark of 400 diagonal half-metre moves. This excludes GPU uploads and shading. During unattended Chrome testing, animation callbacks sometimes arrived in bursts about 7 ms apart with gaps of about one second. The frame schedule was inconsistent even on a simple control page. Sustained interactive frame rate still needs a foreground measurement.

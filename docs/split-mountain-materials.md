# Split Mountain material comparison

Run `npm run dev` and append `?check=wall5&split=1` to the local URL. Press **V** or click the status button at the upper left. The switch changes the rendering in place and refreshes reflections. The original view in comparison mode still holds the extra texture in memory. Omit `split=1` to check normal loading or performance.

| Local start | What to inspect |
| --- | --- |
| `?check=wall5&split=1` | Pass the near wall on the right. Look for broken lips with a darker underside, then compare the angled plates across the wash. |
| `?check=westBend&split=1` | Compare the pale wheel path to the raised bar on the right. Check that the photographed tower keeps its principal cracks. |
| `?check=lower&split=1` | Look up the sunlit wall for changes of bed thickness, rake and light. |
| `?check=narrows&split=1` | Drive between the banks and check that layers stay anchored as the vehicle turns. |

## What changes

The project already has half-metre gorge elevations, surveyed overhangs, and a separate reconstruction of the fold. The experiment changes only shading. It cannot move the skyline, raise a wheel, create a collision surface, or give an invented shelf a surveyed location. Small cracks, shelf edges and individual stones are interpretations. For a particular missing ledge, register overlapping field photographs to the point cloud before editing its geometry.

The wall material follows the existing bedding datum and projects from two directions around corners. The higher settings also use the existing bed and joint distances to shade one beveled, recessed edge. The weight decreases in conglomerate, breccia, and where the registered tower and west-bank images carry detail. Low uses its original simplified ground and rock masks. The fold retains its own material.

The wash uses its channel datum, elevation, and grade. Fine sand follows the swept lane. Shingle increases toward the existing gravel bars. The layer fades out at the survey boundary and with distance. These materials add local contrast to the existing colour under the game's lighting.

## Source and packing

The built-in ImageGen tool produced three 1254 × 1254 samples using the owner's local photographs. No model was trained. I checked two contributor panoramas in [Fish Creek Wash on Google Maps](https://www.google.com/maps/search/?api=1&query=Split+Mountain+Gorge+Fish+Creek+Wash+Anza+Borrego+CA) under **Street View & 360°** for visual context, by Becky Escalante (March 2019) and Nick Strizver (March 2017). No panorama pixels were saved, supplied to ImageGen or included in the materials.

The original generated images are local working files in `.cache/split-mountain/`. The branch needs only `experiments/split-mountain/relief.png`. To repack it, run `node scripts/pack-split-mountain.mjs` from the repository root with `wall.png`, `wash.png`, and `bar.png` in that cache folder or supply a different folder as the first argument. Repeating the prompts can give different results.

The packer subtracts broad light and blends opposite margins. RGB holds wall, sand and bar contrast around 128. The 1152 × 1152 lossless PNG becomes layer 4 of the existing 2048 × 2048 aggregate array. This uses no additional sampler. Memory cost is 16 MiB of CPU backing data and about 21.3 MiB of GPU storage with mipmaps. There is no runtime image generation. The comparison control, shader implementation and PNG are excluded from the production build.

Run `node --test tests/split-mountain.test.js` to check neutral brightness, relative contrast and wrap boundaries.

## Generation prompts

### wall.png

- Reference 1 was `.cache/rock-reference/contact.jpg`.
- Reference 2 was `.cache/field-3917.jpg`.

```text
Use case: photorealistic-natural. Create a single square seamless tileable game material, an orthographic photograph looking perfectly straight at a vertical layered sandstone face, edge to edge rock, representing about 7 by 7 metres of Split Mountain Gorge, Anza-Borrego, California. Reference 1 is a contact sheet of the local rocks: use the uppermost strip for the weathered slab fracture language and the bottom strip for the fine bedding. Reference 2 is a detail showing local patina and grain only. Generate ONE continuous new rock face, with subhorizontal beds (the game provides dip), irregular broken steps, a few deeper horizontal bedding planes, fine erosion flakes, wind-scoured smooth planes, slender intermittent cross-joints in some beds, some closely stacked thin layers alternating with thick quiet buff siltstone. Powdery pale buff and grey-tan, scattered subtle iron staining, real sedimentary sandstone with more quiet surface than cracks, like a high fidelity PBR scan under flat overcast indirect lighting. Sharp realistic microstructure with true scale, no sunlight, no lighting gradient, no cast shadows except slight fissure occlusion. All four borders must tile. No sky, horizon, plants, human objects, writing, graphic elements, frames, stripes of separate images, split panels, cliffs seen in perspective, piles of rocks or ground. No masonry or grid of blocks. Square, highest detail.
```

### wash.png

- Reference 1 was `.cache/field-3921.jpg`.
- Reference 2 was `.cache/rock-reference/DSC_1916.jpg`.

```text
Use case: photorealistic-natural. Generate a single continuous perfectly seamless square material photograph for a 3D off-road driving game. The lens looks straight DOWN, 90 degrees perpendicular to a 4 m by 4 m patch of the dry, softly compacted PALE sandy wheel path on the flat floor of Fish Creek Wash in Split Mountain Gorge, Anza-Borrego. Both reference images are context only: use the bottom left road surface of image 1 and the compacted dusty sand in the left foreground of image 2, never the subjects. Represent ONLY THE GROUND. Approximately 90 percent smooth fine pale beige-grey powder and silty sand with delicate irregular scuffed grit, sporadic small 0.5–2 cm grey and tan rounded pebbles and a few faint wind streaks, patches of unevenly clustered fines, quiet dusty gaps. Realistic geological texture and true scale. Level tone like a cross-polarized PBR base-color scan. No shadows, no direction of light. Tileable on all four edges. No distinct landmarks, no large rocks, no mud cracks, no vegetation, no footprints, no large tire tracks or grooves (these are added in shader), no sky, horizon, walls, vehicles, people, borders, text, logo, perspective or vignette. High resolution square.
```

### bar.png

- Reference 1 was `.cache/field-3918.jpg`.
- Reference 2 was `.cache/field-3921.jpg`.

```text
Use case: photorealistic-natural. Generate one perfectly square top-down seamless game texture photograph. Input images 1 and 2 are visual reference ONLY for the pale, raised gravel deposit at the bottom right next to the dry track in Split Mountain Gorge, Anza-Borrego. Frame a 4 by 4 metre patch of the gravel bar from DIRECTLY ABOVE. Small subrounded and angular weathered chalky pebbles in shades of cream, light taupe, smoky grey, and subdued brown, irregularly sorted by a dry desert wash, fine dusty silty pale grey sand visible in the gaps. Real scale: 1 to 6 cm gravels with only occasional 10–15 cm cobbles in clusters and plenty of finer material, some areas of nearly bare sandy grit. Varied density, excellent sharp mineral grain and subtle contact occlusion, quiet asymmetrical distribution. Neutral overcast photogrammetry albedo, no direct lighting or cast shadows. Tileable on all four edges and consistent brightness. ONLY the ground, no road or edge, no bushes, wood, cliffs, sky, people, vehicles, footprints, text, borders or horizon. No landscaping gravel, no uniformly sized stones. High resolution square.
```

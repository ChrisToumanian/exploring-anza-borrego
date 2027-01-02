# Split Mountain relief and wash preview

Run `npm run dev` and open the local address with `?split=1&check=wall5`. The preview starts with the new terrain enabled. The first shader compile can take about a minute. No external service, model or photo library is needed to play the checked-in version.

- **V** switches both the rock and wash between the original terrain and the sculpted version, keeping the camera and light fixed. Both versions use the same loaded survey. Omit `split=1` for normal loading and memory use.
- **B** mutes or restores game audio for this tab. The two buttons at upper left also work with a pointer.
- **H** hides or restores the instruments, map and buttons. Keyboard controls still work.

| Start | What to inspect |
| --- | --- |
| `?split=1&check=wall5` | Follow the pale track toward sunset. Check the left bank after the bend for repeating pockets. |
| `?split=1&check=sculpt` | Look up at the inclined bed inspired by DSC_1940. Drive or orbit to leave the fixed camera. |
| `?split=1&check=lower` | Inspect the warm sunlit face where resistant beds give way to eroded stone. |
| `?split=1&check=vault` | Look across the wash at high overhangs in shade. |
| `?split=1&check=gateway` | Check how the banks frame a wider opening. |
| `?split=1&check=tyre` | Compare tire contact, gravel and shallow ruts. |
| `?split=1&check=wall1` | Check the quieter northern beds. |

## What moves

The survey supplies the large forms, including the overhangs and the separate fold reconstruction. Six wall photographs and two generated height studies supply local relief. The preview moves terrain and shelf vertices horizontally along the smoothed bank direction. It leaves the driving surface, collision queries, suspension, navigation and stored survey data unchanged. An invented projection can extend beyond a collision boundary. The small loose stones are visual too. Use field registration and measurements for any ledge whose exact position matters.

`bank.js` samples the half-metre elevation survey on a two-metre grid and passes it to the shared terrain analysis. Columns share one outward direction even under a ceiling. The channel datum controls the fade above the sand. Other fades protect the vehicle, chase camera, fold and survey edges. The relief is subdued on coarse or fragmented deposits. The local rock mixture and the continuity of the slope determine where longer ledges form. Displacement fades between 56 and 136 metres.

The vertex and fragment shaders share the same triangular patches, with an origin, scale and photograph chosen per node. The approach adapts the patch blending in [Practical Real-Time Hex-Tiling](https://github.com/mmikk/hextile-demo) to keep the dip of the rock consistent. A longer, gently inclined bed crosses patch boundaries. The surface estimates normals from the depth, shades sheltered undersides with a precomputed horizon and mixes in fine detail from the rock photographs. A single photograph only gives relative depth, and a few projected features or local lighting cues can still recur.

The wash uses the lane, grade and height above the channel to distribute pale sand and gravel. Fine deposits soften the shoulders of existing tire grooves. Small stones collect below the walls and on raised bars, with a wide gap along the mapped lane. They use deterministic positions, contact shadows and a 20–36 metre fade. Hiding the enhancement removes them.

## Reusing the terrain analysis

`experiments/terrain-relief/landform.js` accepts a regular grid of elevations and its spacing in metres. It measures downhill direction, steepness, the lowest nearby elevation, consistency of the direction of fall and signed curvature. Adjacent pages need the same surrounding samples. Include `reliefMargin(pitch)` posts on each side of the page and keep the interior samples emitted by `terrainForm`. These values are independent of the camera, vehicle and inspection stops.

In this pilot, continuous cliffs favor larger slabs. Projecting noses break up those slabs, while sheltered hollows influence gravel accumulation. The renderer takes its material proportions from the game's existing [geologic interpretation](lithology.md). Only the Fish Creek adapter packs the result into the rock array. Its height encoding covers elevations from 0 to just under 512 metres. For a different area, use its local elevation range and choose material sources appropriate to its terrain. For example, a salt flat can use depressions to vary surface coverage without introducing any walls.

Run `node --test tests/terrain-form.test.js` to check overlapping pages, three sample spacings, and contrasting elevation data from Clark Dry Lake, Fonts Point and Pinyon. These checks exercise the analysis outside the pilot. The preview does not apply Fish Creek sandstone to those places.

## Rebuilding the rock fields

Depth Anything V2 Small ran locally with pretrained weights. There was no training on the owner's library. The inputs were wall crops from DSC_1940, DSC_1916, DSC_1911, DSC_1991, DSC_1856 and IMG_0043. Each went through two image sizes and their horizontal reflections. The packer filters the averaged relative depth at two scales to remove perspective, mixes in the ImageGen studies, limits sharp jumps and blends opposite edges. The three channels of each `stone-*.png` hold depth, local photographic contrast and a ten-direction estimate of occlusion. The amplitude is an artistic choice.

Only the optional offline rebuild needs the source material. Use the folder containing DSC_1940.jpg as the argument below. Under `.cache/rock-reference/` place the embedded camera previews named `DSC_1916-preview.jpg`, `DSC_1911-preview.jpg`, `DSC_1991-preview.jpg` and `DSC_1856-preview.jpg` and the 2040 by 720 crop `IMG_0043-crop.jpg` starting at pixel (4, 252) of IMG_0043.JPEG. The input rectangles are in the packer.

```powershell
node scripts/pack-split-relief.mjs 'E:/Photography/2026/2026-11-13 Anza Borrego Geocaching Campout'
$env:HF_HUB_OFFLINE='1'
python scripts/split-depth.py 1940 1916 1911 1991 1856 0043
node scripts/pack-split-relief.mjs
```

The Python step uses PyTorch, Pillow, NumPy, Transformers 4.41.2 and a locally cached `depth-anything/Depth-Anything-V2-small-hf`. For the workspace-local Python installation, set `$env:PYTHONPATH=(Resolve-Path .cache/split-mountain/inference).Path` before running it. To refresh a single photo, append its four-digit ID to the first command, use only that ID for Python and pass `--plate 1991` (or the corresponding ID) to the last command.

The six images occupy new layers of the rock array. Six spare alpha channels carry the landform data. The sand and gravel share one extra aggregate layer. Together the added texture arrays use about 83.5 MiB of CPU backing data and 111.3 MiB of GPU storage with mipmaps. No extra sampler is needed. The production build excludes the preview assets, controls and sculpting shaders.

## Verification

Run `node --test tests/split*.test.js` to check image seams, slope bounds, bank directions, moving wheel footprints, fragment clearance and repeatability. Once the shader validator is set up as described in `scripts/check-shaders.mjs`, run `node scripts/check-shaders.mjs` and `node scripts/check-shaders.mjs --split` for the normal and preview shaders. For an in-browser comparison, reload the same start, choose the mode before moving and hold W for the same duration in each run. Read the rendered fps in the corresponding Released line. The periodic scene logs can include throttled idle frames.

## Wash and gravel source

The built-in ImageGen tool produced three 1254 × 1254 samples using the owner's local photographs. No model was trained. I checked two contributor panoramas in [Fish Creek Wash on Google Maps](https://www.google.com/maps/search/?api=1&query=Split+Mountain+Gorge+Fish+Creek+Wash+Anza+Borrego+CA) under **Street View & 360°** for visual context, by Becky Escalante (March 2019) and Nick Strizver (March 2017). No panorama pixels were saved, supplied to ImageGen or included in the materials.

The original generated images are local working files in `.cache/split-mountain/`. The wash reads the green and blue channels of `experiments/split-mountain/relief.png`. To repack it, run `node scripts/pack-split-mountain.mjs` from the repository root with `wall.png`, `wash.png`, and `bar.png` in that cache folder or supply a different folder as the first argument. Repeating the prompts can give different results.

The packer subtracts broad light and blends opposite margins. RGB holds wall, sand and bar contrast around 128. The 1152 × 1152 lossless PNG becomes layer 4 of the existing 2048 × 2048 aggregate array. The red wall channel is retained for compatibility with the original packer.

## Generation prompts

### blades.png

ImageGen used DSC_1940.jpg as the reference for the tilted beds.

```text
Generate a single original 2:1 horizontal 3D sculpting DISPLACEMENT MAP, a pure grayscale floating depth pass in orthographic FRONT elevation of a cliff. This is data for mesh geometry. Pure white = rock closest to camera, deep black = back of fissure. Grey is intermediate Z depth. No ambient occlusion, no shadows, no cast lighting, no hue, no stone grain, no highlights or directional light, no texture; each solid angled facet is a smoothly varying grey ramp. The reference is for the power, scale contrast and angular cleaving of tilted desert sedimentary rock only. Invent an entirely new dramatic 24 metre wide x 12 metre tall bank of exposed sandstone that fills every inch. Imagine a virtual sculptor carving a monumental fin of rock thrust diagonally up out of the earth. Long sharp projecting inclined asymmetric blades, a handful of enormous smooth angular stone planes dipping 24 degrees from upper left to lower right in stepped ledges over steeply undercut diagonal shelves, some jagged tips broken off on oblique nearly vertical cross joints; broad and narrow groups alternating with deep dark triangular negative recesses and slender delaminated lips. Let two very large interlocking talons of rock that jut toward the observer be the lightest gray areas with clean nearly white outer faces, with fractured smaller blocky buttresses and a few thin flakes stepping into the charcoal ravines. The huge tilted bed planes should carry long distances across the image. Exciting scale separation with clean large planes and clearly defined cracks. A highly readable Z-buffer rendering of an original majestic natural geological structure. NO objects, vehicle, sky, ground, letters, diagrams, borders, UI, lighting, stylized illustration or repeating tiles. All pixels are height only.
```

### scallops.png

ImageGen used the DSC_1916 preview and the local canyon contact sheet as references for eroded shelves.

```text
Create a sculpting control map for 3D geometry. Landscape aspect ratio 2:1. Pure grayscale orthographic clay height map of a new intricately eroded fluvial sandstone wall that fills the frame. Mix the scale contrasts and lithic forms of the reference photos, especially the layered steps of photo one, the pale honeycombed undercut in row 2 column 2 and taut smooth planes in row 1 column 1 of reference sheet two. No cars, people, sky, horizon, ground, writing, diagrams, or frames. Invent something unique. A huge unbroken escarpment with a rhythm of jutting unequal broad angular ledges, broken by recessed vertical sluices, scalloped caves and deep wind-cut oval scoops between flatter pale interleaved broad planes. Thin fragile plates at the very edges only. Irregular near horizontal bedding rising 6 degrees to the right. Quiet expanses of slab dominate. Imagine a 22 m by 11 m front-on orthographic view. A monochrome depth map, all near convex exposed rock white and pale grey, deep seams dark gray, all the deepest pockets black. The value of every pixel indicates outward displacement from vertical plane. No cast shadows, directional light, grain, surface markings or embedded albedo. A convincing, arresting natural shape with real scale, neither masonry nor regular blockwork.
```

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

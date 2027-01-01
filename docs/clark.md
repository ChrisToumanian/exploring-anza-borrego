# Clark Dry Lake

![Defender parked on the dry bed under late light](screenshots/clark-crust.jpg)

The lakebed should look quiet from the mountains. At the tires, pale gray-brown clay breaks into irregular plates with shallow dark joints. The [playable approach](http://127.0.0.1:5178/?start=clark) is on the open bed. Drag the camera around to see the low light on the edges. The local [inspection view](http://127.0.0.1:5178/?check=clark-crust) reproduces the composition above.

## Photograph to material

The two inputs come from the photographer's May 17, 2026 Anza Borrego series. The original JPEGs stay outside this repository. The browser needs only the derived files.

| Frame | Ground evidence used |
| --- | --- |
| DSC_7642.JPG · 27 mm | The wide, focused foreground supplies the network of cracks, variation in silt and plate interiors. |
| DSC_7647.JPG · 34.5 mm | The close-up supplies fine flakes along the breaks. The reconstruction removes the broad shading of this second shot so a second set of large cracks cannot appear on top. |

[The material builder](../scripts/clay-scan.mjs) projects both foregrounds onto separate flat planes. It uses focal lengths and the full 6,048 × 4,032 capture, with estimated tilt and roll. A broad local average compensates for exposure gradients. The seam between two overlapping strips follows a path chosen to avoid crossing the darkest joints. This runs twice along perpendicular axes.

The 1,536 × 1,536 [material](../public/land/clay.webp) stores two components of the surface normal and a separate tone channel. Elevation at the joints is inferred from the photos. The primary sample repeats over 3.7 m, with about 15 strong fissures across the tile. A second orientation at a slightly larger scale breaks up recognizable repeats. A typical plate is roughly a shoe length. That scale is an estimate. The captured ground patterns repeat across the bed and the game relights them at sunset. The original scene and the exact position of each crack cannot be reconstructed from these two views.

## Extent and driving

[The elevation analysis](../scripts/playa.py) samples six USGS 3DEP terrain pages, compensates for the slight rise toward the east and selects the connected low-gradient floor. The weighted area is about 6.88 km². A 512 × 342 grid with 12 m spacing feathers out along the dusty margins. This is an estimate of the hardpan, independent of seasonal water levels.

The [wheel sampler](../src/playa.js), terrain shader and scatter placement read the same mask. Loose sand and shrubs fade off the central bed. Cracks affect surface shading and do not catch a tire. Pavement keeps its own material. The mask fits beside the [Salton Sea](salton.md) shoreline in one layer of the intermediate elevation array.

## Rebuilding

Run from the repository root with NumPy and SciPy available to Python and the two original frames next to one another.

```sh
python scripts/playa.py
node scripts/clay-scan.mjs "/path/to/jpg/DSC_7647.JPG"
node --test tests/playa.test.js tests/midrange.test.js
```

The tests check coverage, edge fade, alignment between the packed graphics data and CPU samples, soil response and absence of camera metadata in the material.

# Two banks at the Fish Creek bend

![Two sides of the bend in local Chrome](screenshots/two-banks.jpg)

Use [the west bend](http://127.0.0.1:5178/?check=westBend) and [the closer western shoulder](http://127.0.0.1:5178/?check=nose) on the local development server. The [previous view](screenshots/fish-creek-bend.jpg) and [updated close-up](screenshots/west-fractures.jpg) use the same vehicle and camera pose. The projected detail comes from landscape photos. All in-game captures include the normal playable scene and instruments.

## What the photographs establish

DSC_3921 and DSC_3918 give different perspectives on the same bend. The [two fixed camera models](../src/tower.js) use the [same translation](tower-check.md) determined from the tower. In the April 2025 archive the west shoulder is a fractured dark mass, the far ramp has scattered angular debris, and the [eastern tower](tower.md) exposes much warmer plates of sandstone. The new material contains only rock samples. It leaves the [unique fold](anticline.md) and east tower in their original positions.

The [depth rasterizer](../scripts/rock-depth.mjs) fills the photograph with the closest of the survey grid, [overhang](nose.md) and [87 groups of detached rocks](talus.md). It interpolates inverse depth and stores the result in log space. For the east bank the original packing remains unchanged. This was checked by rebuilding the tower material byte for byte. The west bank field stores local exposure differences, warmth, coverage and depth in the first 1,152 columns of one 3,072 × 960 texture layer. The sky, visitor and road are excluded before extracting the contrast. The shader fades by the photograph boundary, angle of incidence and depth agreement. Its small procedural fractures remain on surfaces hidden from the lens.

The other two 960-pixel squares come from [DSC_1717 and DSC_1710](pebbly-reference.md). Their precise location and scale are uncertain. They supply a local example of embedded gravel and eroded sockets. The shader chooses different parts of each photograph on a triangular lattice, varies the rotation and magnification, and preserves contrast across overlapping samples. Each sample stays inside its source square. Coarser relief shifts vertices. Finer relief affects reflected light through the gradient of the final blended height. The implementation draws on [Practical Real-Time Hex-Tiling](https://jcgt.org/published/0011/03/05/) and [Surface Gradient–Based Bump Mapping](https://jcgt.org/published/0009/03/04/). The location of tiny cracks and the blue-channel relief are estimates.

## Material between the survey points

The [scree generator](../scripts/scree.py) estimates a four-metre density and size field for the Fish Creek corridor from the three elevation grids, eight cached USGS D24 point sets and the outline of the photographed fan. It tests rising slopes at 12 and 30 metres, nearby high ground, concavity, fine roughness and clusters of elevated laser returns. Road and trail margins, the viewing area at the fold and level channel floors lose the extra debris. The compressed map is 407,625 bytes. The field is continuous across the three elevation grids.

The [local generator](../src/desert.js) assigns separate seeds and viewing distances to larger blocks and splinters. At the bend they add two instanced draws. Nearby fragments are transformed with the same shape blend used by the visible shader, then indexed for vehicle and camera contact. The [ground lookup](../src/ledge-height.js) uses the tops of the actual triangles. Detached ledges support the tyres, while rock above an open passage stays in the separate 3D camera clearance test. Fine visual erosion can differ from the driving surface by a few centimetres.

## Reproduction

Run the [talus check](talus.md) and use the original DSC_3921.JPG with the folder containing both Nikon files. From the project root, run `node scripts/bank-material.mjs "<path to DSC_3921.JPG>" "<November raw folder>"`. The script accesses the full-resolution embedded previews at the offsets for these originals. Run `python -B scripts/scree.py` after building the point caches with [wash-volume.py](../scripts/wash-volume.py). Both outputs matched independent rebuilds byte for byte. Original photographs and point clouds stay outside the repository.

Run `node --test tests/scree.test.js tests/ledge-height.test.js tests/lower-reach.test.js tests/lower-drive.test.js` for the field, mesh, [lower wall](lower-reach.md) and [suspension checks](lower-drive.md).

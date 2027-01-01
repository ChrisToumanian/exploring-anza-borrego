# Rock detail near the Elephant Trees bend

**The east wall should read as stones embedded in a weathered, dusty matrix.** The mapped Elephant Trees conglomerate near `wall3` contains gravel beds and poorly sorted boulder deposits. The [field samples and map](lithology.md) place this bank within the coarse part of the formation. On the [four southern shelves](side-fit.md), the exposed sandstone and finer layers support much longer ledges, cleaner oblique breaks and deeper continuous shadows.

## A located photograph

The skyline of the archive frame IMG_7193 matches the gorge at the eastern bend. The camera position from the image location tag converts to about X 33146, Z −3084. The fitted camera looks west-northwest at 293.4° clockwise from grid north. Its most distinct low bluff is near X 33120, Z −3099. That is about **630 m from the east outcrop** at X 32900.5, Z −2511.6. The image provides a nearby reference for surface texture. The photograph alone cannot identify the exact unit exposed on the bluff.

No archive frame was confidently registered to the target face. In particular, [DSC_1916 and DSC_1923](shelf-photos.md) support a relative model of projecting beds but lack a surveyed location. Their long inclined slabs would be a poor template for the whole east wall. The archive images remain local.

## What to carry into the model

- **Clumps and gaps.** The nearby bluff has a rough upper mass, scattered light stones and a finer base. In the 1100-pixel working view, many distinct highlights with adjacent shadows span roughly 3–7 pixels, with occasional larger forms around 10–14 pixels. At the fitted range of 28–30 m these subtend about 0.2–0.5 m and 0.6–0.9 m respectively. These are projected sizes of visible features. A highlight can include more than one stone.
- **Short ledges.** Three vertical traces near the foot of the bluff give separations of about 0.5–0.9 m between selected edges. The edges vary in prominence and disappear beneath rougher patches. Use discontinuous gravel-rich lenses interspersed with smoother eroded areas. Avoid stepping the whole face at a fixed interval.
- **Colour and shadow.** In the original 2048 × 1536 JPEG, the median RGB of an exposed lower patch at pixel (1060, 547), 43 × 19 pixels, is (174, 151, 145). A recessed patch at (1068, 514), 74 × 24 pixels, gives (135, 114, 112). A rougher patch above at (1028, 438), 120 × 50 pixels, gives (170, 152, 147). The brighter areas differ mainly in local contrast. Keep the rose-brown tint restrained and let relief cast broken shadows. These values include lighting and camera processing, so applying them as surface reflectance would bake the shadows into the rock.
- **Shape at driving distance.** Preserve the [gap at Z −2490 to −2482](outcrop-sites.md) and the changes in projection with height. Use rounded and angular stones with some undercut lower edges. Interrupt the wall with individual protrusions and short channels. Give the large-scale shape priority over repeated fine noise.

## Comparison with the local laser returns

The eastern wall and the photographed bluff have similar small-scale departures from a local plane. In the [D24 point cache](point-cloud.md), choose an observation near the centre of each occupied 1 m cube. Fit a plane to the returns within 1.2 m. Retain steep, well-spread neighbourhoods with at least 15 points. The table gives the median and 90th percentile across patches of the median absolute perpendicular distance to the fitted plane.

| Area | Patches | Median | 90th percentile |
| --- | ---: | ---: | ---: |
| Photographed bluff | 121 | 7.3 cm | 11.2 cm |
| East outcrop, Z −2530 to −2490 | 614 | 6.3 cm | 9.9 cm |
| Separate patch across the gap | 309 | 7.4 cm | 11.7 cm |
| Southern high tier | 3 | 6.2 cm | 7.3 cm |
| Southern lip | 15 | 13.2 cm | 16.4 cm |
| Southern middle shelf | 9 | 9.2 cm | 15.1 cm |
| Southern end | 32 | 9.1 cm | 14.3 cm |

On the east outcrop, aim for centimetre-scale variation in the **combined** rock surface. The existing terrain and measured side geometry already account for part of it. The figures include return noise and overlapping patches. Far fewer steep patches qualify on the southern shelves. The two reaches cannot be ranked reliably by roughness alone.

## Repeat the comparison

Run `python -B scripts/elephant-photos.py` with NumPy and SciPy. The [script](../scripts/elephant-photos.py) needs only the shipped gorge heights. Add `--cloud` to repeat the plane fits with the local `*.cliff.npy` caches from [wash-volume.py](../scripts/wash-volume.py). No photograph or network access is required.

The registration uses 92 samples of the sky boundary in an 1100 × 825 view. It holds the camera 2.1 m above the local ground and fits heading, tilt, roll and effective focal length using alternating samples. On the other 46 samples the median vertical angular error is 0.037°, the 90th percentile 0.087° and the maximum 0.202°. Nearby skyline samples are correlated. The fit supports the broad location and direction, while location-tag error, lens distortion and the assumed camera height affect close measurements. The ray intersections use the 0.5 m grid, which smooths individual clasts.

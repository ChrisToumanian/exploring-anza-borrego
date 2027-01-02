# Sand in the washes and on the hills

Blowsand’s main face rises about 27 m in just 128 m. That climb is too steep to collect sediment by the same rule as a flat wash bottom. The game now evaluates two kinds of deposits at each tyre and uses the stronger signal. Try [the uphill start](http://127.0.0.1:5178/?start=blowsand) or append `?start=blowsand` to the game URL. See [suspension and driving measurements](sand-physics.md) for the effect on the vehicle.

## Evidence and coverage

[California State Parks](https://ohv.parks.ca.gov/?page_id=1217) identifies the wind-built dune at Blowsand and the mix of granite and sand at Devil’s Slide. Its [Ocotillo Wells soil plan](https://ohv.parks.ca.gov/pages/1140/files/2025%20Draft%20OWSVRA%20Soil%20Conservation%20Plan%20accessible.pdf#page=33) places Blowsand on the southeast face of a rocky butte. [The park’s road notes](https://parks.ca.gov/?page_id=30308) identify particularly deep sand in Blow Sand Canyon, a separate site to the northwest. The [Bureau of Land Management](https://www.blm.gov/visit/superstition-mountain-highway-vehicle-open-area) describes dunes alongside rocky slopes and mud hills at Superstition.

| Site | Example X, Z in game metres | Mask spacing | Estimated weighted area |
| --- | ---: | ---: | ---: |
| Blowsand Hill and aprons | 28684, −19255 | 4 m | 0.333 km² |
| Devil’s Slide and aprons | 33013, −21450 | 8 m | 0.806 km² |
| Superstition | 59080, 2680 | 16 m | 5.247 km² |
| Blow Sand Canyon | 26305, −21710 | 8 m | 0.198 km² |

The area column sums the fractional mask weights times cell area. These are estimates for the game. Local sand thickness, compaction, wind and tyre response have no field calibration. Some bright silt may pass the classifier and some dark or disturbed sand may be missed.

[The bake](../scripts/dunes.py) restricts its search to approximate outlines drawn on [the existing USGS 3DEP and aerial map pages](northern-land.md). Inside those limits, it looks for pale, locally uniform surfaces. It downweights dark, mottled patches, scarps and abrupt changes in the survey profile. The smooth transition at the edge of each area avoids a rectangular footprint. The result uses the native game grid with X east, Z south and the centre of the first sample at the origin of each [field](../src/dunes.json).

## Surface response

* On each mapped deposit, slopes with an upward normal component of 0.9 or more preserve the full mask. Steeper surfaces feather down to zero at 0.76. Small variations in local softness and a 12% reduction on tracks keep loose material on the main climb. The renderer uses the same grid for warm fine grains, partly wind-rippled in close views. Traffic reduces the ripple relief.
* In washes across the region, [the soil sampler](../src/soil.js) searches for banks across four directions at about 47 m. It admits lower banks and shallower deposits around the denser pockets. The gently sloping channel floor, bench rejection and 38% track compaction still apply. [The vertex shader](../src/soil.glsl) follows the same spatial pattern.
* Asphalt excludes soft sand. The [Clark Dry Lake](../src/playa.js) mask suppresses deposits on the hardpan. A missing dune file leaves the channel simulation available.
* The compressed 101,548-byte grid shares an existing half-float texture layer with the shoreline and dry lake, without a new sampler or texture allocation. The physics lookup uses unquantized bilinear weights on the same byte samples.

## Occasional deeper pockets

The normal softness of a sandy patch and the depth of loose material are separate properties. Drive approximately 69 m straight uphill from the Blowsand start. At X 28684.62, Z −19324, the ground rises at about 22% and a deeper deposit crosses the track. Stop in this patch to see the tyres settle close to their rims. Continue uphill in low first for a controlled exit. The left wheels also brush a shallower patch between 85 and 95 m along the same line.

The survey measures the surface. The depth at which a tyre will find firm support is a procedural estimate. The optional `soilAt.pocket(x,z)` returns a thickness factor between zero and one. It requires mapped dune coverage above 0.56 and ordinary softness above 0.34. Paved surfaces, steep rock faces and dry lake crust remain firm. Ordinary channel deposits elsewhere retain their shallow response.

The game divides the ground into rotated 25.6 m cells. A deterministic integer hash selects and offsets an elliptical lens in some cells. Its edges taper smoothly to zero inside the cell. It stays put across quality changes, resets and map jumps. A full pocket allows the extra [sinkage and sand resistance](sand-physics.md#deep-sand). Leaving the patch gradually unloads each tyre.

## Checks

Run the following commands from the project root. The bake uses NumPy, SciPy and Rasterio with WebP support. It reads local game pages and requires no external downloads.

```sh
python scripts/dunes.py
node --test tests/dunes.test.js tests/soil.test.js tests/playa.test.js tests/paved-drive.test.js tests/soil-drive.test.js
```

At X 28684 on the 1 m D24 page, Z −19255 to −19383 gains 26.69 m. With full dirt-track compaction, the 129 samples average 0.749 softness and range from 0.588 to 0.819. The channel-only calculation returns zero along the same section. The tests also compare bilinear half-float texture samples with CPU tyre lookups, check the rock shoulders and verify that changing quality preserves the three shared geographic masks.

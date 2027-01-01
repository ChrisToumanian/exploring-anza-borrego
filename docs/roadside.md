# Keeping a road in view

The [paved routes](grades.md) and [unpaved paths](dirt-paths.md) supply the centerlines for the tires, map, road appearance and roadside clearances. A shrub generated beyond the high-resolution driving surface can stay visible as the truck approaches.

## Roadside plants and stones

[Road clearance](../src/road-clearance.js) indexes segments in fixed 64 m squares once per world. Placement checks the distance to the nearest point on each relevant segment, including its ends. The baseline exclusion distance is 6 m on SR 86, 4.85 m on other paved roads and 3.4 m on dirt paths. Large plants need more room. This check is independent of the camera and streaming order.

The [roadside regression](../tests/road-clearance.test.js) drives the object generator through six positions along a long straight and doubles back through a cached section. With the January 1 alignment, it sampled 10,657 plants and stones within 14 m of the centerline, including 3,555 within 8 m. None of their tested footprints reached the inner 3.95 m. This is a repeatable sample of the generator.

## Following a trail into the distance

The [terrain worker](../src/trail-coverage.js) writes dirt coverage into the spare alpha channel of the opaque aerial pages. Samples use the same world-space meter grid on either side of a 2,048 m page boundary. The original RGB pixels and texture count stay unchanged. The shader brings in the distant track between 72 and 148 m, then fades it between 670 and 960 m. The existing mipmaps keep the far trail from flickering.

Pavement uses a separate [segment lookup](../src/highway-atlas.js) and [distance filter](../src/highway.glsl). Lane paint fades by 1.85 km and the asphalt blends into the aerial imagery from 3.9 to 6.1 km. Hills, perspective and haze can hide it sooner. See the [SR 78 screenshots](gallery.md#sr-78-and-the-washes).

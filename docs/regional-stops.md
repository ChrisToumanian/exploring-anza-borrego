# Regional wall previews

**Sandstone Canyon** gives a close look at a steep break. **Canyon Sin Nombre** gives the best sight line along the trail past a high wall. **Pinyon Wash** offers a separate northern mountain setting with a more gradual rocky slope. These names come from the [trail data](../src/roads.json). The camera checks measure terrain shape and leave the rock formations unclassified.

Each stop lies on the mapped centreline, inside the playable boundary. Distances are from the nearest edge of the [0.5 m Fish Creek grid](terrain.md). The three sites use 1 m elevation tiles.

| Stop | X, Z | Elevation | Tile | Beyond grid | Heading | Grade along / across |
| --- | --- | ---: | --- | ---: | ---: | ---: |
| Sandstone Canyon | 22990.37, 646.76 | 396.00 m | 11_0 | 8.91 km | 1.78649 | −3.7% / +1.8% |
| Canyon Sin Nombre | 29142.72, 15226.83 | 228.36 m | 14_7 | 15.47 km | 0.0849 | −2.1% / −0.2% |
| Pinyon Wash Road | 14192.39, −13827.20 | 454.96 m | 6_−7 | 19.94 km | −1.3755 | −3.5% / +3.0% |

## Camera settings

Use `distance: 9.8` with the [chase camera](../src/chase.js). Angles are in radians. The oblique view includes more road. The face-on view turns toward the nearby cliff. The last column measures the rise above the vehicle's ground level at 6, 12 and 24 m along the face-on bearing.

| Stop | Oblique look | Pitch | Oblique centre ray hit X, Y, Z | Face-on look | Rise at 6 / 12 / 24 m |
| --- | ---: | ---: | --- | ---: | --- |
| Sandstone Canyon | 0.70 | −0.22 | 23001.7, 403.3, 661.5 | 1.83159 | 0.9 / 41.6 / 38.6 m |
| Canyon Sin Nombre | −0.63 | −0.19 | 29136.0, 233.8, 15215.7 | −1.31 | 0.9 / 19.8 / 34.4 m |
| Pinyon Wash Road | 0.88 | −0.17 | 14185.0, 460.4, −13841.0 | 1.56 | 0.5 / 8.4 / 19.2 m |

The packed terrain was decoded with [unpack](../src/decode.js) and sampled bilinearly. Grades use ±3 m along the road and ±1 m across it. A 2-second [driver](../src/drive.js) check with full throttle, zero steer, track traction and no sand sink moved the Jeep 15.15, 14.98 and 15.15 m respectively. The opposite direction at Sandstone Canyon runs into the bank after 13 m without steering. The camera ray checks use the initial idle pose and 10 cm horizontal steps against the base grid. Rendered displacement, individual obstacles and steering around later bends are outside this check.

## In-game checks

Open [Canyon Sin Nombre](http://127.0.0.1:5178/?check=sinNombre), [Sandstone Canyon](http://127.0.0.1:5178/?check=sandstone) or [Pinyon Wash](http://127.0.0.1:5178/?check=pinyon) in the development build.

![Canyon Sin Nombre in Chrome](screenshots/sin-nombre.jpg)

The game generates nearby rockfall on a moving 1,024 m square, reusing elevations in the overlap. A 4 m grid looks for steep rock uphill and a concave slope below. Rock fragments and shading share the same field. The centre of each mapped track stays open. A gradual transition across the outer 8–88 m of the Fish Creek survey joins it to regional estimates. The sampled rock textures are shared. The position of each small stone and fracture is inferred. This method cannot recover a hidden overhang from elevation alone.

Chrome loaded all three stops. Tests compare moving and rebuilt grids in several directions and check that the first two canyons have debris within 40 m but none at the centreline sample.

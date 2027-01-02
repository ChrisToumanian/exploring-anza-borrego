# Dirt-road bends

[The route module](../src/dirt-paths.js) reads the untouched named dirt polylines once and shares its derived point arrays across imports. Each eligible 34–112° direction change receives a tangent circular arc. Chords span at most 20° and include the exact arc midpoint. Each setback uses at most 41% of the shorter adjoining segment. This leaves a straight connecting section even where two bends meet.

The maximum cut at the original corner is 0.58 m. For washes, canyons and rough trails the cap is 0.33 m. A temporary spatial index checks all mapped dirt and paved segments against the bend footprint, including intersections which have no common vertex. Endpoints and junctions keep their original coordinates.

The current map has 2,758 rounded bends and 8,908 additional points. A CPU survey check sampled each arc vertex on the regional elevation tiles with the landmark survey overlay, and compared its elevation with that of the nearest point on the two original segments. The module preserves 25 original corners where a candidate exceeded 0.35 m vertical difference. The largest difference among the retained arcs was 0.346 m. Repeat this comparison if the roads or terrain grids change. This check covers the centreline samples only.

## Arroyo Tapiado

At 10 mph the Defender’s front corner caught the eastern bank 179 m into the route. On elevation page `10_0`, the mapped line runs close to a steep rise. Before fitting the arcs, the route module moves two adjoining controls towards the channel floor. The first moves 60 cm west and the second moves 59 cm west and 10 cm south. Only the 28 m bend between (21476.98, 1279.96) and (21484.48, 1298.15) changes. The largest height difference between the new arc samples and the nearest original segments is 0.295 m.

The map, terrain markings, tyre grip and roadside clearance all read the same adjusted route. The source coordinates, elevation grid and vehicle collision rules stay intact. A 10 mph centreline run now completes the first 1.5 km without stopping or leaving the ground.

Run `node --test tests/dirt-paths.test.js tests/paved-drive.test.js` to verify the raw map, endpoints, shared coordinates, arc geometry and cut limits, and drive the Arroyo Tapiado bend in both directions.

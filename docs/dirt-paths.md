# Dirt-road bends

[The route module](../src/dirt-paths.js) reads the untouched named dirt polylines once and shares its derived point arrays across imports. Each eligible 34–112° direction change receives a tangent circular arc. Chords span at most 20° and include the exact arc midpoint. Each setback uses at most 41% of the shorter adjoining segment. This leaves a straight connecting section even where two bends meet.

The maximum cut at the original corner is 0.58 m. For washes, canyons and rough trails the cap is 0.33 m. A temporary spatial index checks all mapped dirt and paved segments against the bend footprint, including intersections which have no common vertex. Endpoints and junctions keep their original coordinates.

The current map has 2,758 rounded bends and 8,910 additional points. A CPU survey check sampled each arc vertex on the regional elevation tiles with the landmark survey overlay, and compared its elevation with that of the nearest point on the two original segments. The module preserves 25 original corners where a candidate exceeded 0.35 m vertical difference. The largest difference among the retained arcs was 0.346 m. Repeat this comparison if the roads or terrain grids change. This check covers the centreline samples only.

Run `node --test tests/dirt-paths.test.js` to verify the raw map, endpoints, shared coordinates, example steep bends, arc tangency, radial error, setback and cut limits.

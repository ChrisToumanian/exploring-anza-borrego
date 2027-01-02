"""Round the survey polylines once for every road consumer. See docs/grades.md."""
import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, map_coordinates, uniform_filter1d
from shapely.geometry import LineString, Point, Polygon
from park_boundary import read_playable

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
LAND = ROOT / "public/land"


def aerial_luma(points):
    """Read north-up aerial pixels on the same metre grid as the game."""
    x, z = points.T
    ids = (x // 2048 * 256 + z // 2048).astype(int)
    result = np.empty(len(ids))
    for key in np.unique(ids):
        i = (key + 128) // 256
        j = key - i * 256
        take = ids == key
        with Image.open(LAND / f"{i}_{j}.webp") as tile:
            values = np.asarray(tile.convert("L"), dtype=float)
        step = 2048 / len(values)
        pixel = (z[take] - 2048*j) / step - .5, (x[take] - 2048*i) / step - .5
        result[take] = map_coordinates(values, pixel, order=1, mode="nearest")
    return result


def east_78(points, chain, stations, curve, anchors):
    """Fit the open desert east of Ocotillo Wells, including County Line Road."""
    ids = {tuple(p): i for i, p in enumerate(points)}
    left = ids[34113.54, -16927.62]
    right = ids[38627.12, -15623.51]
    lo, hi = chain[left], chain[right]
    samples = np.arange(lo-360, hi+361)
    center = np.column_stack([np.interp(samples, chain, axis) for axis in points.T])
    normal = np.gradient(center, axis=0)[:, ::-1]*[-1, 1]
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    # Compare a 7.75 m strip to 3.25 m strips either side, 9 m off centre.
    # Local contrasts handle pale asphalt and differing aerial exposures.
    lateral = np.arange(-24., 24.25, .25)
    probes = center[:, None, :] + normal[:, None, :]*lateral[None, :, None]
    image = aerial_luma(probes.reshape(-1, 2)).reshape(len(samples), -1)
    image = uniform_filter1d(image, 11, axis=0)
    body = uniform_filter1d(image, 31)[:, 48:-48]
    border = uniform_filter1d(image, 13)
    offset = lateral[48:-48]
    contrast = (border[:, 12:-84]+border[:, 84:-12])*.5 - body - .1*np.abs(offset)
    pick = contrast.argmax(axis=1)
    quality = np.clip((contrast.max(axis=1)-20)/18, 0., 1.)
    observed = center + normal*(np.clip(offset[pick], -3.5, 3.5)*quality)[:, None]
    # Regress positions in XY rather than the offset alone, since a raw
    # normal changes discontinuously at each original control point.
    # A longer baseline on the straights avoids following the edges of
    # gravel pullouts. Use a shorter baseline on the pronounced east bend.
    bend = chain[ids[37989.59, -15623.68]]
    weight = np.exp(-((samples-bend)/320)**4)[:, None]
    fit = (gaussian_filter1d(observed, 78, axis=0)*(1-weight)
           + gaussian_filter1d(observed, 36, axis=0)*weight)
    # Correct any shift of a shared intersection with a smooth local bump.
    for i in anchors:
        if left < i < right:
            at = np.array([np.interp(chain[i], samples, a) for a in fit.T])
            fit += (points[i]-at)*np.exp(-((samples-chain[i])/89)**2)[:, None]
    target = np.column_stack([np.interp(stations, samples, a) for a in fit.T])
    fraction = np.clip(np.minimum(stations-lo, hi-stations)/185, 0., 1.)
    curve += (target-curve)*(fraction*fraction*(3-2*fraction))[:, None]
    # Check agreement against the selected dark strip before decimation.
    # This checks internal consistency against the same input imagery.
    use = (samples >= lo) & (samples <= hi) & (contrast.max(axis=1) > 30)
    fitted = np.column_stack([np.interp(samples, stations, axis) for axis in curve.T])
    shift = np.sum((fitted-center)*normal, axis=1)
    before = offset[pick][use]
    print(len(before), "SR 78 cross sections, mean absolute lateral difference",
          round(np.abs(before).mean(), 3), "->", round(np.abs(before-shift[use]).mean(), 3), "m")


def chords(dense):
    """Select short chords on hairpins while retaining long tangents."""
    coarse = LineString(dense).simplify(.032, preserve_topology=False)
    lookup = {tuple(p): i for i,p in enumerate(dense)}
    ids = np.array([lookup[p] for p in coarse.coords])
    while len(ids) > 2:
        step = np.diff(dense[ids], axis=0)
        angles = np.unwrap(np.arctan2(step[:, 1], step[:, 0]))
        corners = np.flatnonzero(np.abs(np.diff(angles)) > np.deg2rad(3.4))
        where = np.unique(np.r_[corners, corners+1])
        mid = (ids[where]+ids[where+1])//2
        extra = mid[mid != ids[where]]
        if not len(extra):
            break
        ids = np.sort(np.r_[ids, extra])
    return dense[ids]


def round_route(route, locked, decks, boundary, use_aerial):
    points = np.asarray(route["points"], dtype=float)
    legs = np.diff(points, axis=0)
    length = np.linalg.norm(legs, axis=1)
    unit = legs/length[:, None]
    chain = np.r_[0., np.cumsum(length)]
    anchors = [i for i, p in enumerate(points) if tuple(p) in locked]
    straight = {i for i in range(len(legs)) if (tuple(points[i]), tuple(points[i+1])) in decks}
    # Evaluate a dense, differentiable path. Keep each original station
    # in the sample set so junction and bridge endpoints are exact.
    # Use equal steps on each leg to avoid a near-zero interval immediately
    # beside a source vertex when tightening an especially sharp turn.
    step = .28 if route['name'] in ('Yaqui Pass Road', 'Henderson Canyon Road') else .48
    samples = [np.linspace(s, s+h, int(np.ceil(h/step)), endpoint=False)
               for s,h in zip(chain, length)]
    stations = np.concatenate([*samples, chain[-1:]])
    centers = np.column_stack([np.interp(stations, chain, a) for a in points.T])
    curve = centers.copy()
    for i in range(1, len(points)-1):
        turn = unit[i]-unit[i-1]
        delta = np.linalg.norm(turn)
        if delta < .0001:
            continue
        fixed = i in anchors
        # The integral of smoothstep rotates the tangent smoothly from
        # one leg to the next. Its second derivative vanishes at both ends.
        # Neighbouring transitions can overlap on a long continuous bend.
        span = min(length[i-1], length[i], 220., max(12., 950.*delta))
        limit = 1.35
        edge = boundary.distance(Point(points[i]))
        if edge < 46:
            into = points[i]+turn/delta*(-1 if fixed else 1)
            if boundary.distance(Point(into)) < edge:
                limit = max(.02, edge-43.59)
        span = min(span, limit/((.21 if fixed else .1875)*delta))
        piece = slice(*np.searchsorted(stations, [chain[i]-span, chain[i]+span]))
        ds = stations[piece]-chain[i]
        u = np.abs(ds)/span
        if fixed:
            # Keep the position but share the tangent. A bridge adopts
            # the deck direction on its approach and stays a single chord.
            before, after = i-1 in straight, i in straight
            left, right = (0., 1.) if before else (1., 0.) if after else (.5, .5)
            scale = -np.abs(ds)*(1-u)**3*(1+3*u)*np.where(ds<0, left, right)
        else:
            t = (1-u)*.5
            scale = span*t**3*(2-t)
        curve[piece] += turn*scale[:, None]
    if route.get("circle"):
        # The shared point at the start and end has two neighbours. Apply the
        # locked-junction correction across the wrap to avoid a kink here.
        assert np.array_equal(points[0], points[-1])
        turn = unit[0]-unit[-1]
        span = min(length[0],length[-1])
        u = np.minimum(stations,chain[-1]-stations)/span
        scale = -.5*span*u*np.maximum(0,1-u)**3*(1+3*u)
        curve += turn*scale[:,None]
    if use_aerial:
        east_78(points, chain, stations, curve, anchors)
    steps = np.searchsorted(stations, chain[anchors])
    curve[steps] = points[anchors]
    # Adaptive chord lengths put more vertices in tight curves. Never
    # simplify across a shared junction or omit an abutment.
    result = [points[0].tolist()]
    for a,b,i in zip(steps, steps[1:], anchors):
        path = chords(curve[a:b+1])
        if i in straight and len(path) != 2:
            raise ValueError("Bend on a bridge")
        result.extend(np.round(path[1:], 3).tolist())
    line = LineString(result)
    gap = boundary.distance(line)
    if not line.is_simple:
        raise ValueError(f"{route['name']} crosses itself")
    if gap < 43.5:
        raise ValueError(f"{route['name']} clearance {gap:.3f} m")
    print(route["name"], len(points), "->", len(result), "points,",
          round(gap, 2), "m clearance,", round(line.hausdorff_distance(LineString(points)), 3), "m deviation")
    return dict(route, points=result)


def curves(routes, trails, bridges, polygon):
    counts = Counter(tuple(p) for r in routes for p in r["points"])
    locked = {p for p, count in counts.items() if count > 1}
    locked.update(tuple(p) for r in routes for p in (r["points"][0], r["points"][-1]))
    locked.update(tuple(p) for r in trails for p in r["points"] if tuple(p) in counts)
    decks = {(tuple(b["a"]), tuple(b["b"])) for b in bridges}
    locked.update(p for pair in decks for p in pair)
    # Old roads keep the same clearance constraints as in their initial
    # survey. Releasing the constraints at the old edges would move them.
    if isinstance(polygon, list):  # original boundary.py takes a single ring
        legacy = boundary = Polygon(polygon).exterior
    else:
        old = (SRC/"boundary-data.js").read_text().split("export const boundary = ")[1]
        legacy = Polygon(json.loads(old.strip(' ;\n\r'))).exterior
        boundary = polygon.boundary
    fitted = [round_route(r, locked, decks, legacy if i<9 else boundary, i==0) for i,r in enumerate(routes)]
    for b in bridges:
        path = fitted[b["route"]]["points"]
        j = path.index(b["a"])
        if path[j+1] != b["b"]:
            raise ValueError(f"Bridge {b['way']} is no longer one segment")
        b["segment"] = j
    return fitted


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT/"scripts/highways-mapped.json")
    parser.add_argument("--out", type=Path, default=SRC)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    routes = json.loads(args.source.read_bytes())
    trails = json.loads((SRC/"roads.json").read_bytes())
    bridges = json.loads((SRC/"bridges.json").read_bytes())
    polygon = read_playable()
    fitted = curves(routes, trails, bridges, polygon)
    args.out.mkdir(parents=True, exist_ok=True)
    for name, data in (("highways", fitted), ("bridges", bridges)):
        path = args.out/(name+".json")
        if args.check:
            if json.loads(path.read_bytes()) != data:
                raise ValueError(f"Stale {path}")
        else:
            text = ",\n".join(json.dumps(row, separators=(",", ":")) for row in data)
            path.write_text("[\n"+text+"\n]\n", encoding="utf-8")


if __name__ == "__main__":
    main()

"""Extend the existing game region with State Parks unit 622 and its connectors."""
import argparse
import json
from pathlib import Path

import requests
import shapely as geo
from shapely.geometry import Polygon, LineString, MultiLineString
from shapely.geometry.polygon import orient

root = Path(__file__).resolve().parents[1]
service = 'https://services2.arcgis.com/AhxrK3F6WM8ECvDi/arcgis/rest/services/ParkBoundaries/FeatureServer/0'
scale = 10000


def state_unit(cache):
    path = cache / 'anza-native.json'
    if not path.exists():
        reply = requests.get(service + '/query', params={
            'where': "GISID='GIS0000441'", 'outFields': '*', 'outSR': 32611,
            'returnGeometry': 'true', 'f': 'json',
        }, timeout=90)
        reply.raise_for_status()
        if len(reply.json().get('features', [])) != 1:
            raise ValueError('Expected one Anza-Borrego unit')
        path.write_bytes(reply.content)
    data = json.loads(path.read_bytes())
    feature, = data['features']
    attrs = feature['attributes']
    assert attrs['UNITNBR'] == '622' and attrs['UNITNAME'] == 'Anza-Borrego Desert SP'
    assert data['spatialReference']['wkid'] == 32611
    # Native rings include self-contacts and islands inside inholdings.
    # Node the survey first, then keep faces inside an odd number of loops.
    # Taking the union of the service's GeoJSON polygons fills large holes.
    loops = [[(x - 550000, 3650000 - z) for x, z in ring]
             for ring in feature['geometry']['rings']]
    rings = [Polygon(loop) for loop in loops]
    cells = geo.get_parts(geo.polygonize(geo.get_parts(geo.node(MultiLineString(loops)))))
    crossings = geo.contains(geo.make_valid(rings)[:, None], geo.point_on_surface(cells)[None, :])
    park = geo.union_all(cells[crossings.sum(axis=0) % 2 == 1])
    # Reversing northing makes outer service rings positive. These checks
    # independently detect filling holes, losing islands or reducing detail.
    signed = sum(p.area * (1 if p.exterior.is_ccw else -1) for p in rings)
    assert park.is_valid and abs(park.area - signed) < .01
    assert abs(park.length - sum(p.length for p in rings)) < .01
    return park


def close_gaps(linked):
    """Fill inholdings and long open cuts in the driving mask only."""
    def exteriors(area):
        # Union again so islands in a former hole cannot toggle it off.
        return geo.union_all([Polygon(p.exterior) for p in geo.get_parts(area)])

    land = exteriors(linked)
    # The railway exclusion reaches the exterior. A 125 m disk bridges
    # its narrow mouths, including the constriction below Goat Canyon.
    # Use only the additions from closing, never its eroded perimeter.
    radius = 125
    closed = land.buffer(radius, quad_segs=8).buffer(-radius, quad_segs=8)
    parcels = geo.STRtree(geo.get_parts(land))
    patches = []
    for p in geo.get_parts(closed.difference(land)):
        if p.area < 1:
            continue  # disregard numerical fragments along coincident edges
        x, z, u, v = p.bounds
        # Retain short outside corners. Bridge separate parcels or fill
        # channels longer than the diameter of the disk.
        if max(u-x, v-z) > 2*radius or len(parcels.query(p, predicate='intersects')) > 1:
            patches.append(p)
    played = exteriors(geo.union_all([land, *patches]))
    # South of the trestle the same gorge widens for several kilometres
    # between two long fingers of park land. Take only the connected
    # notch containing the gorge floor. A park-wide closing at this scale
    # would extend unrelated outer boundaries well into adjacent valleys.
    south = played.buffer(512, quad_segs=8).buffer(-512, quad_segs=8)
    gorge = geo.Point(26000, 31000)
    for p in geo.get_parts(south.difference(played)):
        if p.contains(gorge):
            assert geo.box(24000, 28500, 27500, 39000).covers(p)
            played = exteriors(played.union(p))
            break
    assert played.contains(gorge)
    assert played.is_valid and linked.difference(played).area < .001
    assert not any(p.interiors for p in geo.get_parts(played))
    return played


def encode(ring):
    # 0.1 mm integer deltas avoid projecting through JS decimal strings.
    # Signed zigzag, five data bits and one continuation bit per character.
    prev = [0, 0]
    stream = []
    for point in ring.coords[:-1]:
        for j, v in enumerate(point):
            q = round(v * scale)
            d = q - prev[j]
            prev[j] = q
            n = 2 * d if d >= 0 else -2 * d - 1
            while n > 31:
                stream.append(chr(95 + (n & 31)))
                n >>= 5
            stream.append(chr(63 + n))
    return json.dumps(''.join(stream))


def data(area):
    normalized = geo.set_precision(area, 1 / scale)
    assert len(normalized.geoms) == len(area.geoms)
    assert sum(len(p.interiors) for p in normalized.geoms) == sum(len(p.interiors) for p in area.geoms)
    records = []
    for shape in sorted(normalized.geoms, key=lambda p: -p.area):
        p = orient(shape, sign=1)
        records.extend(encode(r) for r in [p.exterior, *p.interiors])
    return '[\n' + ',\n'.join(records) + '\n]'


def read_playable(path=root / 'src/park-boundary-data.js'):
    """Read exactly the polygon loops shipped to the browser."""
    text = path.read_text(encoding='utf-8')
    raw = json.loads(text.split('export const areaData = ')[1].split('export const parkData')[0])
    result = []
    for stream in raw:
        n = shift = 0
        values = []
        prev = [0, 0]
        for c in stream:
            code = ord(c) - 63
            n |= (code & 31) << shift
            if code >= 32:
                shift += 5
                continue
            j = len(values) % 2
            prev[j] += (n >> 1) ^ -(n & 1)
            values.append(prev[j] / scale)
            n = shift = 0
        ring = geo.LinearRing(list(zip(values[::2], values[1::2])))
        if ring.is_ccw:
            result.append([ring, []])
        else:
            result[-1][1].append(ring)
    area = geo.MultiPolygon([Polygon(shell, holes) for shell, holes in result])
    assert area.is_valid
    return area


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--cache', type=Path, default=root / '.cache/park-borders')
    args.add_argument('--corridors', type=Path, default=root / '.cache/park-roads')
    args.add_argument('--out', type=Path, default=root / 'src/park-boundary-data.js')
    a = args.parse_args()
    a.cache.mkdir(exist_ok=True, parents=True)
    legacy = (root / 'src/boundary-data.js').read_text().split('export const boundary = ')[1]
    old = Polygon(json.loads(legacy.strip(' ;\r\n')))
    park = state_unit(a.cache)
    areas = park.union(old)
    layers = [areas]
    roads = json.loads((a.corridors / 'highways.json').read_bytes())
    assert len(roads) > 9 and roads[8]['name'] == 'Split Mountain Road'
    tracks = json.loads((a.corridors / 'coyote.json').read_bytes())
    assert all(t['name'].startswith('Coyote Canyon') for t in tracks)
    # The existing nine highways already have 44 m shoulders. The new
    # curves allow for a 1.39 m lateral deviation from the mapped lines.
    for routes, radius in [(roads[9:], 45.25), (tracks, 10)]:
        for item in routes:
            layers.append(LineString(item['points']).buffer(radius, quad_segs=8))
    linked = geo.union_all(layers)
    played = close_gaps(linked)
    assert played.is_valid and old.difference(played).area < .001 and park.difference(played).area < .001
    a.out.write_text(
        '// Generated by scripts/park_boundary.py. California State Parks, unit 622.\n'
        '// Additional road geometry © OpenStreetMap contributors. See docs/boundary.md.\n'
        'export const areaData = ' + data(played) + '\n'
        'export const parkData = ' + data(park) + '\n', encoding='utf-8')
    encoded = read_playable(a.out)
    # Net area alone could miss a lost parcel and a filled inholding.
    # Test coverage in both directions to within one encoding unit.
    assert abs(encoded.area - played.area) < 10
    assert encoded.buffer(1 / scale, quad_segs=3).covers(played)
    assert played.buffer(1 / scale, quad_segs=3).covers(encoded)
    # Build terrain and road intersections against the exact loops used
    # in-game, including removal of sub-grid seams along joined edges.
    for key, area in [('park', park), ('areas', areas), ('linked', linked), ('playable', encoded)]:
        (a.cache / (key + '.json')).write_text(geo.to_geojson(area))
        print(key, round(area.area/1e6, 6), 'km²', len(area.geoms), 'parts',
              sum(len(p.interiors) for p in area.geoms), 'holes', round(area.length/1000, 3), 'km edge')


if __name__ == '__main__':
    main()

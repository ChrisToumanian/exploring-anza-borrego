"""Restore original routes, add park access, then fit curves. See docs/park-roads.md."""
import argparse
from collections import defaultdict
from pathlib import Path

from shapely.geometry import Point, LineString
from shapely.ops import linemerge, substring

from boundary import read, OVERPASS, projected, points, array_text, read_ways, build_limits, build_routes
from park_boundary import read_playable

ROOT = Path(__file__).resolve().parents[1]
QUERIES = [
    ('arteries','way["highway"~"^(trunk|primary|secondary|tertiary|motorway)(_link)?$"](32.63,-116.75,33.61,-116.07);'),
    ('south','way["highway"~"^(trunk|primary|secondary|tertiary|motorway)(_link)?$"](32.60,-116.17,32.88,-115.85);'),
    ('borrego','way["highway"]["name"](33.162,-116.45,33.343,-116.25);'),
    ('north-tracks','way["highway"~"^(track|unclassified|service|residential|road)$"]["name"](33.16,-116.69,33.59,-116.10);'),
    ('south-tracks','way["highway"~"^(track|unclassified|service|residential|road)$"]["name"](32.61,-116.54,32.89,-116.00);'),
    ('west-tracks','way["highway"~"^(track|unclassified|service|residential|road)$"]["name"](32.89,-116.69,33.17,-116.44);')]


def read_more(cache):
    ways, dates = {}, []
    for name, query in QUERIES:
        result = read(cache, name, OVERPASS, {"data": "[out:json][timeout:90];" + query + "out geom;"})
        dates.append(result['osm3s']['timestamp_osm_base'])
        for way in result['elements']:
            xy = [projected(p['lon'], p['lat']) for p in way['geometry']]
            ways[way['id']] = way['tags'], LineString(points(LineString(xy)))
    print('Additional OSM snapshots', min(dates), 'to', max(dates))
    return ways


def extend(hw, ways):
    """Use the old table as a prefix. Keep shared nodes exactly at survey positions."""
    roads = []

    def add(name, line, kind=None):
        row = dict(name=name, points=points(line))
        if kind:
            row[kind] = True
        roads.append(row)

    def route(name, aliases=(), ref=None):
        segments = [g for t, g in ways.values()
                    if t.get('name') in (name, *aliases) and t.get('highway') in ('primary','secondary','tertiary')
                    and t.get('oneway') != 'yes' and (ref is None or t.get('ref') == ref)]
        merged = linemerge(segments)
        for line in getattr(merged, 'geoms', [merged]):
            add(name, line)

    def single(name, kind='tertiary'):
        return linemerge([g for t, g in ways.values() if t.get('name') == name and t.get('highway') == kind])

    route('San Felipe Road')
    route('Montezuma Valley Road', ['Montezuma-Borrego Highway'])
    route('Palm Canyon Drive', ['Peg Leg Road'])
    route('Yaqui Pass Road', ['Deep Well Trail'], 'CR S3')
    route('Borrego Springs Road')
    # Separate approaches at Christmas Circle. No double yellow on one-way links.
    for i in range(127700685, 127700691):
        add(ways[i][0]['name'], ways[i][1], 'oneway')
    add('Christmas Circle', linemerge([g for t, g in ways.values() if t.get('name') == 'Christmas Circle']), 'circle')
    # Henderson is offset at Di Giorgio. Keep both T junctions instead of fitting
    # a single S bend through them. Big Horn terminates just past the sculptures.
    west, east = sorted(single('Henderson Canyon Road').geoms, key=lambda g:g.bounds[0])
    add('Henderson Canyon Road', west)
    big = single('Big Horn Road')
    head = single('Borrego Springs Road')
    add('Big Horn Road', substring(big, big.project(big.intersection(head)), big.project(Point(8957,-32950))))
    # Chainage from the southern end of S1. Keep only the park-facing stretch.
    sunrise = single('Sunrise Highway', 'primary')
    if sunrise.coords[0][1] < sunrise.coords[-1][1]:
        sunrise = sunrise.reverse()
    add('Sunrise Highway', substring(sunrise, 25950, 35975))
    add('Di Giorgio Road', linemerge([ways[206315532][1], ways[206315524][1]]))
    add('Henderson Canyon Road', east)
    return hw + roads


def extra_routes(ways, old, legacy, mask):
    # Keep the original 340 lines byte-for-byte. Only append parts of a previously
    # mapped track beyond its earlier clip. Also include the approach to lower
    # Coyote, which starts inside that clip and had no earlier line.
    existing = {r['name'] for r in legacy}
    allowed = mask.buffer(-5)
    outside = allowed.difference(old.buffer(-5))
    paths = defaultdict(list)
    skip = {'Split Mountain Road', 'Pacific Crest Trail', 'Goat Canyon Trail',
            'Indian Creek Trail', 'Borrego Palm Canyon Employee Residence Road',
            'Historic Residence Road', 'Horse Camp Service Road', 'Di Giorgio Road',
            'California Riding and Hiking Trail', 'Oak Grove Lane', 'San Felipe Way',
            'Rancho Chimney Rock Road'}
    for tags, line in ways.values():
        name = tags.get('name', '').strip()
        if not name or name.isnumeric() or name in skip:
            continue
        if tags.get('highway') != 'track':
            if tags.get('highway') not in ('service', 'unclassified', 'road') and name != 'Coyote Canyon Road':
                continue
            if tags.get('surface') not in ('dirt','sand','unpaved','ground','gravel','fine_gravel'):
                continue
        if any(tags.get(k) in ('no','private') for k in ('access','vehicle','motor_vehicle','motorcar')):
            continue
        if tags.get('surface') in ('paved','asphalt','concrete'):
            continue
        paths['Fonts Point Wash' if name == 'Fonts Wash' else name].append(line)
    out = []
    for name, segments in sorted(paths.items()):
        area = outside if name in existing else allowed
        merged = linemerge(segments)
        if not merged.intersects(outside) and name != 'Coyote Canyon Road':
            continue
        clipped = merged.intersection(area)
        for line in getattr(clipped,'geoms',[clipped]):
            if line.geom_type != 'LineString' or line.length < 25:
                continue
            out.append(dict(name=name, points=points(line)))
    return out


def save(path, items):
    path.write_text(array_text(items) + '\n', encoding='utf-8')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache', type=Path, default=ROOT/'.cache/park-roads')
    cli.add_argument('--legacy-cache', type=Path, default=ROOT/'.cache/expand')
    cli.add_argument('--preview', action='store_true', help='write access corridors only, before building park mask')
    cli.add_argument('--out', type=Path, default=ROOT/'.cache/park-roads/fit')
    args = cli.parse_args()
    cache = args.cache
    cache.mkdir(parents=True, exist_ok=True)
    args.legacy_cache.mkdir(parents=True, exist_ok=True)
    original = read_ways(args.legacy_cache)
    old, _, highways, dirt = build_limits(args.legacy_cache, original)
    added = read_more(cache)
    routes = extend(highways, added)
    save(cache/'highways.json', routes)
    save(cache/'coyote.json', [dict(name=added[i][0]['name'], points=points(added[i][1]))
                              for i in (483268830,5950724,1064436414,1064436413)])
    if args.preview:
        return
    from grades import bridge_matches
    from highway_curves import curves
    terrain = read_playable()
    legacy = build_routes(old, original, dirt)
    trails = legacy + extra_routes(original | added, old, legacy, terrain)
    save(cache/'roads.json', trails)
    print(len(routes), 'highway lines,', len(trails) - len(legacy), 'additional trail lines')
    bridges = bridge_matches(routes, args.legacy_cache)
    fitted = curves(routes, trails, bridges, terrain)
    args.out.mkdir(parents=True, exist_ok=True)
    sources = ROOT/'scripts' if args.out.resolve() == ROOT/'src' else args.out
    save(sources/'highways-mapped.json', routes)
    save(args.out/'highways.json', fitted)
    save(args.out/'roads.json', trails)
    save(args.out/'bridges.json', bridges)


if __name__ == '__main__':
    main()

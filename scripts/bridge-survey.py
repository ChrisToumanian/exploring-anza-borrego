"""Independent lidar and inventory checks for the simulated SR 86 openings.

Run from the game root. Downloads public point nodes and a bridge inventory
to .cache/bridge-survey only. These observations are for scene construction.
"""
import csv
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np
import requests
from pyproj import Transformer


root = Path(__file__).resolve().parents[1]
cache = root / '.cache/bridge-survey'
bridges = {v['way']: v for v in json.loads((root/'src/bridges.json').read_bytes())}
profiles = json.loads((root/'src/openings.json').read_bytes())
mercator = Transformer.from_crs(32611, 3857, always_xy=True)
utm = Transformer.from_crs(3857, 32611, always_xy=True)


def fetch(url, path):
    if not path.exists():
        response = requests.get(url, timeout=45)
        response.raise_for_status()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(response.content)
    return path


def check_inventory():
    url = 'https://www.fhwa.dot.gov/bridge/nbi/2025/delimited/CA25.txt'
    with fetch(url, cache/'CA25.txt').open(encoding='latin-1') as f:
        wanted = {r['structure'] for r in profiles}
        records = {r['STRUCTURE_NUMBER_008'].strip(): r for r in csv.DictReader(f)
                   if r['STRUCTURE_NUMBER_008'].strip() in wanted}
    geographic = Transformer.from_crs(4326, 32611, always_xy=True)

    def angle(value):
        v = int(value)
        return v//1000000 + (v//10000 % 100)/60 + (v % 10000)/360000

    for row in profiles:
        r = records[row['structure']]
        site = bridges[row['way']]
        x, n = geographic.transform(-angle(r['LONG_017']), angle(r['LAT_016']))
        centre = np.mean([site['a'], site['b']], axis=0)
        error = np.linalg.norm(centre - [x-550000, 3650000-n])
        assert error < 5, (r['STRUCTURE_NUMBER_008'], error)
        assert int(r['MAIN_UNIT_SPANS_045']) == row['bays']
        assert float(r['STRUCTURE_LEN_MT_049']) == row['extent']
        assert int(r['STRUCTURE_KIND_043A']) == 2
        assert int(r['STRUCTURE_TYPE_043B']) == 1


def cloud(project, rows):
    prefix = 'https://usgs-lidar-public.s3.amazonaws.com/' + project + '/'

    def get(area, name):
        return fetch(prefix+area+name, cache/project/name)

    hierarchy = json.loads(get('ept-hierarchy/', '0-0-0-0.json').read_bytes())
    meta = json.loads(get('', 'ept.json').read_bytes())
    origin = np.array(meta['bounds'][:3])
    size = meta['bounds'][3] - origin[0]
    patches = []
    for row in rows:
        site = bridges[row['way']]
        pts = np.array([site['a'], site['b']])
        low, high = pts.min(axis=0)-12, pts.max(axis=0)+12
        sw = mercator.transform(550000+low[0], 3650000-high[1])
        ne = mercator.transform(550000+high[0], 3650000-low[1])
        patches.append(np.array([[*sw, -70], [*ne, -10]]))

    # Omit the sparse levels 0 to 4. Descend through the two hierarchy
    # types encountered in the Salton archives, including page markers.
    keys = set()
    for depth in range(5, 15):
        for bounds in patches:
            a, b = np.floor((bounds-origin)/(size/2**depth)).astype(int)
            for x, y, z in np.ndindex(tuple(b-a+1)):
                key = f'{depth}-{x+a[0]}-{y+a[1]}-{z+a[2]}'
                if hierarchy.get(key) == -1:
                    hierarchy.update(json.loads(get('ept-hierarchy/', key+'.json').read_bytes()))
                if hierarchy.get(key, 0) > 0:
                    keys.add(key)

    def read(key):
        data = laspy.read(get('ept-data/', key+'.laz'))
        xyz = np.column_stack((np.asarray(data.x), np.asarray(data.y), np.asarray(data.z)))
        hit = np.zeros(len(xyz), dtype=bool)
        for a, b in patches:
            hit |= ((xyz >= a) & (xyz <= b)).all(axis=1)
        x, n = utm.transform(xyz[hit, 0], xyz[hit, 1])
        return np.column_stack((x-550000, 3650000-n, xyz[hit, 2], np.asarray(data.classification)[hit]))

    with ThreadPoolExecutor(3) as pool:
        return np.vstack(list(pool.map(read, sorted(keys))))


def survey(row, points, legacy):
    site = bridges[row['way']]
    tangent = np.subtract(site['b'], site['a'])
    length = np.linalg.norm(tangent)
    dx, dz = tangent / length
    x, z = (points[:, :2]-site['a']).T
    s, d = dx*x + dz*z, dx*z - dz*x
    h = points[:, 2]
    deck = (s > 1) & (s < length-1) & (abs(d) < 4)
    if not legacy:
        deck &= points[:, 3] == 17
    assert deck.sum() > 300
    # Evaluate the same piecewise-linear deck grid as the game at each hit.
    rows = np.array(row['levels'])*.001
    along = np.linspace(0, length, len(rows))
    station = np.stack([np.interp(s[deck], along, column) for column in rows.T], axis=1)
    lateral = np.interp(d[deck], [-5.7, -1.5, 0, 1.5, 5.7], np.arange(5))
    col = lateral.astype(int)
    i = np.arange(len(col))
    model = station[i, col] + (lateral-col)*(station[i, col+1]-station[i, col])
    error = abs(model-h[deck])
    print(row['structure'], row['trail'], int(deck.sum()), 'hits, median deck',
          f'{np.median(h[deck]):.2f} m, absolute difference p50/p95',
          '/'.join(f'{q:.3f}' for q in np.quantile(error, [.5, .95])), 'm')
    if legacy:
        # No airborne line of sight to a concealed ceiling. Compare the two
        # visible mouths, sampling diagonally along the mapped wash.
        openings = []
        for at in np.arange(3, int(length)-2, 2):
            near = abs(s-row['skew']*d-at) < 1
            bands = [near & (abs(d) < 2.8)]
            bands += [near & (sign*d > 7.9) & (sign*d < 10.2) for sign in (-1, 1)]
            if not all(mask.any() for mask in bands):
                continue
            road, left, right = (np.median(h[mask]) for mask in bands)
            openings.append(road-max(left, right)-.46)
        print('  ', len(openings), 'sections, highest two-mouth estimate',
              f'{max(openings):.2f} m using the simulated slab')


if __name__ == '__main__':
    check_inventory()
    for name, old in [('CA_SaltonSea_2010', True), ('CA_SaltonSea_EarthMRI_3_D21', False)]:
        rows = [r for r in profiles if (r['trail'] == 'Silver Sands Drive') == old]
        data = cloud(name, rows)
        for row in rows:
            survey(row, data, old)

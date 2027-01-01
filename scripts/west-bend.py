"""Read-only audit of the west bank in docs/screenshots/tower-approach.jpg."""
from pathlib import Path
import argparse
import json
import runpy
import zlib

import laspy
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
LAZ = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
ORIGIN = np.array([32566., -1459.])
T = np.array([.6, .8])
N = np.array([.8, -.6])
# Stationary ?check=tower chase view, 1726 by 1121. Rows are right, up, forward.
EYE = np.array([32607.96219423, 132.78797569, -1395.11974563])
AXES = np.array([[.99920010666, 0., -.03998933419],
                 [.0065400449, .9865359198, .1634139126],
                 [-.03945091458, .16354473092, -.98574679626]])
CENTER = np.array([863., 560.5])
FOCAL = np.array([1100.04318834, -1100.04318834])


def load(x0=32550., x1=32572., z0=-1478., z1=-1444.):
    """Scene X,Y,Z, classification, strip, intensity, number of returns."""
    rows = []
    with laspy.open(LAZ) as f:
        for a in f.chunk_iterator(500000):
            x, z = np.asarray(a.x)-550000, 3650000-np.asarray(a.y)
            ok = (x>x0) & (x<x1) & (z>z0) & (z<z1)
            ok &= ~np.asarray(a.withheld, bool) & np.isin(a.classification, [1, 2])
            if ok.any():
                rows.append(np.column_stack([x[ok], np.asarray(a.z)[ok], z[ok],
                    a.classification[ok], a.point_source_id[ok], a.intensity[ok],
                    np.asarray(a.number_of_returns)[ok]]))
    return np.vstack(rows)


def chart(p):
    """Increasing station toward the anticline, positive depth toward the wash."""
    q = p[:, [0, 2]]-ORIGIN
    return q@T, q@N


def project(p):
    q = (p[..., :3]-EYE)@AXES.T
    return CENTER + FOCAL*q[..., :2]/q[..., 2:]


def visible_mask(p):
    """Screen-space diagnostic window beyond the gridded cliff edge."""
    u, v = project(p).T
    return (u>211) & (v>=420) & (v<=743)


def face():
    # Match the original survey patch transform in src/fold-data.js.
    field = np.fromfile(ROOT/'public/materials/anticline.bin',
                        dtype=[('d', '<i2'), ('mask', 'u1')]).reshape(305, 561)
    j, i = np.nonzero(field['mask'])
    d = field['d'][j, i]*.001
    a, b = i/560, j/304
    s = (.52-a)*30.5
    y = (652+np.minimum(7, (a-.52)*84)-675*b)*.0244
    y = 131.3+.027*s+y*(1+.084*(1-b))+.07
    e, n = np.cos(.652), np.sin(.652)
    return np.column_stack((32572.7+e*d+n*s, y, -1422.8-n*d+e*s))


def grid_hits(dem, uv, limit):
    rays = np.column_stack(((uv-CENTER)/FOCAL, np.ones(len(uv))))@AXES
    p = EYE + rays[:, None, :]*np.arange(.14, limit, .02)[None, :, None]
    h = map_coordinates(dem, [(p[..., 2]+3072)*2, (p[..., 0]-31872)*2], order=1)
    hit = p[..., 1] <= h
    return np.where(hit.any(1)[:, None], p[np.arange(len(uv)), hit.argmax(1)], np.nan)


def road_distance(p):
    roads = json.loads((ROOT/'src/roads.json').read_bytes())
    road = [np.asarray(a['points']) for a in roads if 'Fish Creek Wash' in a['name']]
    start = np.vstack([a[:-1] for a in road])
    v = np.vstack([np.diff(a, axis=0) for a in road])
    delta = p[:, None, [0, 2]]-start
    t = np.clip((v*delta).sum(-1)/np.maximum(1e-10, (v*v).sum(-1)), 0, 1)
    return np.linalg.norm(delta-v*t[..., None], axis=-1).min(1)


# Approximate hand-traced right edge at y=230,240,... in 600 by 400 frames.
# Exclude the roof in 3918 and the sloping wash at the foot of the face.
TRACES = {3918: [53, 55, 57, 58, 60, 61, 58, 60, 53],
          3921: [151, 153, 155, 157, 160, 159, 157, 157, 152],
          3922: [128, 129, 131, 132, 132, 132, 126]}


def read_mesh(path):
    """Extract one v6 face. Omit the trailing 3D texture and vertex shade."""
    data = path.read_bytes()
    if data[:4] != b'\x06\0\0\0':
        data = zlib.decompress(data)
    ver, count, changes, x, y, z, n, m = np.frombuffer(data, '<i4', 8)
    if (ver, count, changes) != (6, 1, 0) or not (3 <= n <= 65535 and 0 < m <= n*3):
        raise ValueError('Expected one unchanged-floor v6 face')
    xyz = np.frombuffer(data, '<i2', n*3, 32).reshape(-1,3)*.002+[x,y,z]
    triangles = np.frombuffer(data, '<u2', m*3, 32+n*6).reshape(-1,3)
    return xyz, triangles


def window_mesh(dem):
    x, z = np.meshgrid(np.arange(32548., 32576., .5), np.arange(-1479., -1440., .5))
    y = dem[((z+3072)*2).astype(int), ((x-31872)*2).astype(int)]
    xyz = np.stack((x,y,z), axis=-1).reshape(-1,3)
    k = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    w = x.shape[1]
    return xyz, np.vstack((np.column_stack((k,k+1,k+w)),
                           np.column_stack((k+w,k+1,k+w+1))))


def outline(camera, mesh, rows):
    if mesh is None:
        return np.full(len(rows), -np.inf)
    vertices, faces = mesh
    triangles = camera(vertices)[faces]
    a = triangles.reshape(-1, 2)
    b = triangles[:, [1,2,0]].reshape(-1, 2)
    edge = []
    for row in rows:
        hit = (a[:,1] <= row) != (b[:,1] <= row)
        p, q = a[hit], b[hit]
        t = (row-p[:,1])/(q[:,1]-p[:,1])
        edge.append(np.max(p[:,0]+t*(q[:,0]-p[:,0]), initial=-np.inf))
    return np.array(edge)


def compare(tc, dem, single, candidate):
    grid = window_mesh(dem)
    for name, pose in tc['VIEWS'].items():
        camera = tc['camera'](pose[0]+tc['ALIGNMENT'], *pose[1:5])
        photo = np.asarray(TRACES[name])
        rows = 230+10*np.arange(len(photo))
        base = outline(camera, grid, rows)
        combined = np.maximum(base, outline(camera, candidate, rows))
        u, v = camera(single[:, :3]).T
        high = np.array([u[abs(v-row)<5].max() for row in rows])
        print(name, 'mean absolute horizontal error (grid, survey bins, combined)',
              np.round([np.mean(abs(x-photo)) for x in (base, high, combined)], 2))
        if candidate:
            print('  combined - trace', np.round(combined-photo, 1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mesh', type=Path, nargs='?', help='optional v6 nose .bin')
    args = parser.parse_args()
    candidate = read_mesh(args.mesh) if args.mesh else None
    tc = runpy.run_path(str(ROOT/'scripts/tower-check.py'))
    dem = tc['terrain']()
    print('Fold right edge', round(project(face())[:, 0].max(), 1))
    print('Grid XYZ at row 640, columns 200 and 210')
    print(grid_hits(dem, np.array([[200,640], [210,640]]), 190).round(2))
    all_points = load()
    single = all_points[all_points[:, 6] == 1]
    p = single[visible_mask(single)]
    u, v = project(single).T
    print('row   last grid x   combined x   maximum single-return x within 12 rows   XYZ')
    rows = (450, 500, 550, 600, 640, 675, 700, 725, 740)
    for row, mesh_x in zip(rows, outline(project, candidate, rows)):
        cols = np.arange(165, 256)
        hits = grid_hits(dem, np.column_stack([cols, np.full_like(cols,row)]), 96)
        k = np.where(abs(v-row)<12, u, -np.inf).argmax()
        last = cols[np.isfinite(hits[:, 0])].max()
        print(row, last, round(max(last, mesh_x), 1), round(u[k], 1), single[k, :3].round(2))
    print('All hits', visible_mask(all_points).sum(), 'singles', len(p))
    print('XYZ range', p[:, :3].min(0).round(2), p[:, :3].max(0).round(2))
    print('Class, strips', np.unique(p[:, 3]), np.unique(p[:, 4], return_counts=True))
    repeated = np.zeros(len(p), bool)
    for strip in np.unique(p[:, 4]):
        others = cKDTree(single[single[:, 4] != strip, :3])
        mask = p[:, 4] == strip
        repeated[mask] = others.query(p[mask, :3])[0] < .6
    floor = single[single[:, 1] < 132]
    r, k = cKDTree(floor[:, [0, 2]]).query(p[:, [0, 2]], k=4)
    h = floor[k, 1]
    paired = ((r[:, 0]<=.2) & (r[:, 3]<=.82) & (np.ptp(h, axis=1)<=.42)
              & (p[:, 1]-np.median(h, axis=1)>3.6))
    print('Repeat, paired, both', repeated.sum(), paired.sum(), (paired & repeated).sum())
    print('Low strips', np.unique(floor[k[paired], 4]), 'paired class 2',
          (floor[k[paired], 3] == 2).any(1).sum(),
          'median Y', round(np.median(h[paired]), 3))
    s, d = chart(p)
    print('S/D limits', np.round([s.min(), s.max(), d.min(), d.max()], 2))
    print('Closest centerline', round(road_distance(p).min(), 2))
    print('Y band, singles, repeated, high D, high D position')
    for y0, y1 in ((134,137), (137,140), (140,142), (142,145), (145,148)):
        band = (p[:, 1] >= y0) & (p[:, 1] < y1)
        k = np.where(band, d, -np.inf).argmax()
        print(y0, y1, band.sum(), repeated[band].sum(), round(d[k], 2), p[k, :3].round(2))
    for name, pose in tc['VIEWS'].items():
        camera = tc['camera'](pose[0]+tc['ALIGNMENT'], *pose[1:5])
        uv = camera(p[:, :3])
        print(name, 'photo rectangle', uv.min(0).round(1), uv.max(0).round(1))
    compare(tc, dem, single, candidate)


if __name__ == '__main__':
    main()

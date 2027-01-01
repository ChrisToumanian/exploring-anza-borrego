"""Check packed shelf triangles against 3D returns independently of the rim and floor."""
import argparse
import struct
import zlib
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from shelves import ROOT, sources, grid, ledge, encode
from strata import frame, side_samples


def unpack(path):
    data = zlib.decompress(path.read_bytes())
    version, count, edits = struct.unpack_from('<III', data)
    if version not in (4, 5) or count != 4:
        raise ValueError('Expected the four original shelf patches')
    offset = 12 + edits*6
    for _ in range(count):
        x, y, z, nv, nf = struct.unpack_from('<3iII', data, offset)
        offset += 20
        yield decode(data, offset, [x,y,z], nv, nf)
        offset += 6*(nv+nf)+4*96**3+(nv if version == 5 else 0)
    if offset != len(data):
        raise ValueError('Trailing bytes in shelf data')


def decode(data, offset, center, nv, nf):
    pts = np.frombuffer(data, '<i2', 3*nv, offset).reshape(-1, 3)*.001+center
    faces = np.frombuffer(data, '<u2', 3*nf, offset+6*nv).reshape(-1, 3)
    return pts[faces]


def dot(a, b):
    return np.sum(a*b, axis=-1)


def nearest(q, tri):
    """Euclidean point to triangle distance. Check the face and all three edges."""
    a, b, c = tri.transpose(1, 0, 2)
    ab, ac = b-a, c-a
    v = q-a
    n = np.cross(ab, ac)
    det = dot(n, n)
    u = dot(n, np.cross(v, ac))
    w = dot(n, np.cross(ab, v))
    interior = (u >= 0) & (w >= 0) & (u+w <= det)
    result = np.where(interior, dot(n, v)**2/np.maximum(det, 1.e-16), np.inf)
    for p, edge in ((a, ab), (a, ac), (b, c-b)):
        t = np.clip(dot(q-p, edge)/np.maximum(1.e-16, dot(edge, edge)), 0., 1.)
        d = q-p-t[:, None]*edge
        result = np.minimum(result, dot(d, d))
    return np.sqrt(result.min())


def distances(pts, tri):
    mid = tri.mean(1)
    radius = np.linalg.norm(tri-mid[:, None, :], axis=2).max(1)
    tree = cKDTree(mid)
    # The nearest centroid gives a conservative upper bound. Retain any
    # face whose enclosing sphere could beat it, including long faces.
    limit = tree.query(pts)[0]
    neighbors = tree.query_ball_point(pts, limit+radius.max()+1.e-7)
    values = []
    for point, ids, r in zip(pts, neighbors, limit):
        possible = np.linalg.norm(point-mid[ids], axis=1)-radius[ids] <= r+1.e-7
        values.append(nearest(point, tri[np.array(ids)[possible]]))
    return np.array(values)


def holdout(paths, groups, sides):
    """Hide entire 1.5 m strips from the side fit. Keep rim, floor and DEM fixed."""
    dem = grid()
    for group, pts in zip(groups, sides, strict=True):
        origin, axis, _ = frame(group)
        station = (pts[:, [0,2]]-origin) @ axis
        fold = np.floor(station / 1.5).astype(int) % 4
        residual = np.empty(len(pts))
        for k in np.unique(fold):
            v, f, _, _, contact = ledge(paths, group, dem, side=pts[fold != k], lighting=False)
            data, _ = encode(v, f, contact)
            x, y, z, nv, nf = struct.unpack_from('<3iII', data)
            tri = decode(data, 20, [x,y,z], nv, nf)
            residual[fold == k] = distances(pts[fold == k], tri)
        yield residual


def report(results):
    all_distances = []
    for j, d in enumerate(results):
        print(j, len(d), np.round(np.percentile(d, (50, 90)), 3), 'within 25cm', sum(d < .25), flush=True)
        all_distances.append(d)
    d = np.concatenate(all_distances)
    print('total', len(d), np.round(np.percentile(d, (50, 90)), 3), 'within 25cm', sum(d < .25))


def evaluate(files, hide_strips):
    paths, groups = sources()
    groups = [g for g in groups if len(g) >= 60]
    sides = [side_samples(paths, group) for group in groups]
    for path in files:
        print(path.name)
        report(distances(pts, tri) for pts, tri in zip(sides, unpack(path), strict=True))
    if hide_strips:
        print('Four-fold side fit with 1.5 m strips withheld')
        report(holdout(paths, groups, sides))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', type=Path, nargs='*', default=[ROOT/'public/land/cliffs/shelves.bin'])
    parser.add_argument('--holdout', action='store_true', help='rebuild with strips of the side data hidden')
    args = parser.parse_args()
    evaluate(args.files, args.holdout)

"""Compare the wall5 skyline with local LAS ground points and height grids. Read only."""
from pathlib import Path
import zlib
import struct

import laspy
import numpy as np
import rasterio
from scipy.ndimage import map_coordinates
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache'
TILE = 'CA_SanDiegoCo_D24_11SNS582651'


def observations():
    pieces = []
    with laspy.open(CACHE / f'USGS_LPC_{TILE}.laz') as cloud:
        for p in cloud.chunk_iterator(600_000):
            keep = ((p.x > 582470) & (p.x < 582860) & (p.y > 3651010)
                    & (p.y < 3651460) & (p.classification == 2))
            if keep.any():
                pieces.append(np.column_stack((p.x[keep]-550000, p.z[keep],
                                              3650000-np.asarray(p.y[keep]), p.point_source_id[keep])))
    return np.concatenate(pieces)


def heights():
    with rasterio.open(CACHE / f'USGS_OPR_{TILE}.tif') as source:
        assert source.transform == rasterio.transform.from_origin(582000, 3652000, .5, .5)
        raw = source.read(1)
    buf = zlib.decompress((ROOT / 'public/land/gorge2.bin').read_bytes())
    lo, hi = np.frombuffer(buf, dtype='u1').reshape(2, 3073, 3073)
    delta = lo + hi.astype('u2')*256
    packed = delta.cumsum(0, dtype='u2').cumsum(1, dtype='u2').astype('f4')/16 - 256

    def opr(x, z):
        return map_coordinates(raw, [(z+2000)*2-.5, (x-32000)*2-.5], order=1)

    def game(x, z):
        return map_coordinates(packed, [(z+1536)*2, (x-31872)*2], order=1)

    return opr, game, packed


def skyline(rim, game):
    # Orbit estimated from the old 1726 x 1121 screenshot and packed skyline.
    # World bounds and multi-height tests below do not depend on this fit.
    f = 560.5 / np.tan(np.deg2rad(27))
    az, tilt = -2.00182, .16906
    forward = np.array([np.sin(az), -np.cos(az)])
    camera = np.array([32700.496, -1226.536]) - 7.805*forward
    eye = 136.8065
    d = rim[:, [0, 2]] - camera
    h, depth = rim[:, 1] - eye, d @ forward
    c, s = np.cos(tilt), np.sin(tilt)
    scale = f / (depth*c + h*s)
    u = 863 + scale*(d @ np.array([np.cos(az), np.sin(az)]))
    v = 560.5 - scale*(h*c - depth*s)
    print('column, screenshot row, grid row, LAS count, row range and sources within six pixels')
    t = np.arange(15, 40, .025)
    for col, row in [(665, 275), (690, 204), (714, 250), (740, 149), (760, 138)]:
        # Solve the projected horizon at fixed screen X by iterating the ray bearing.
        a, b = (col-863)/f, (560.5-row)/f
        for _ in range(6):
            angle = az + np.arctan2(a, c-b*s)
            y = game(camera[0]+t*np.sin(angle), camera[1]-t*np.cos(angle))
            slope = np.max((y-eye)/t)/np.cos(angle-az)
            b = (slope*c-s)/(c+slope*s)
        keep = abs(u-col) <= 6
        band = v[keep]
        print(col, row, round(560.5-f*b), len(band), round(band.min()), round(band.max()),
              np.unique(rim[keep, 3]).astype(int))


def compare(rim, lower, game, packed, shelves):
    # Compare the original measurements to the actual compact triangles
    # with vertical rays. Keep geometry and floor errors separate.
    data = zlib.decompress(shelves.read_bytes())
    version, count, n = struct.unpack_from('<III', data)
    assert version in (4, 5) and count == 4
    edits = np.frombuffer(data, '<u2', count=3*n, offset=12).reshape(-1, 3)
    b = 12 + 6*n
    for block in range(count):
        x, y, z, nv, nf = struct.unpack_from('<3iII', data, b)
        b += 20
        v = np.frombuffer(data, '<i2', count=3*nv, offset=b).reshape(-1, 3)*.001 + [x,y,z]
        b += 6*nv
        faces = np.frombuffer(data, '<u2', count=3*nf, offset=b).reshape(-1, 3)
        b += 6*nf + 4*96**3 + (nv if version == 5 else 0)
        if block == 1:
            a, d, e = v[faces].transpose(1, 0, 2)
    assert b == len(data)
    d, e = d-a, e-a
    det = d[:,0]*e[:,2] - d[:,2]*e[:,0]
    original = [game(p[:,0], p[:,2]) for p in (rim, lower)]
    col, row, elevation = edits.T
    packed[row, col] = np.minimum(packed[row, col], elevation/64)
    roof = game(rim[:,0], rim[:,2])
    for i, point in enumerate(rim):
        u, v = point[0]-a[:,0], point[2]-a[:,2]
        with np.errstate(divide='ignore', invalid='ignore'):
            q = (u*e[:,2]-v*e[:,0])/det
            r = (d[:,0]*v-d[:,2]*u)/det
            hit = (q >= 0) & (r >= 0) & (q+r <= 1)
            h = a[:,1] + q*d[:,1] + r*e[:,1]
        if hit.any():
            roof[i] = max(roof[i], h[hit].max())
    for name, pts, old, new in zip(('rim', 'floor'), (rim, lower), original,
                                    (roof, game(lower[:,0], lower[:,2]))):
        error = abs(pts[:,1]-new)
        print(name, len(pts), 'median |error| before/after, 90th, largest, count within 50 cm',
              np.round([np.median(abs(old-pts[:,1])), np.median(error), np.percentile(error,90),
                        error.max()], 4), sum(error < .5))


def audit(shelves):
    cloud = observations()
    opr, game, packed = heights()
    plan = cloud[:, [0, 2]]
    offset = plan - [32682.93, -1211.65]
    along, out = offset @ [.6, -.8], offset @ [.8, .6]
    upper = ((along >= 0) & (along < 9.5) & (out >= -.5) & (out < .65) & (cloud[:, 1] > 148))
    rim = cloud[upper]
    print('ground points, rim, source IDs', len(cloud), len(rim), np.unique(rim[:, 3]))
    print('points at or above 151 m per 0.5 m', np.histogram(along[upper & (cloud[:, 1] >= 151)],
                                                              bins=np.arange(20)*.5)[0])
    floor = plan[cloud[:, 1] < 136]
    nearest = cKDTree(floor).query(plan[upper])[0]
    print('rim points with floor inside 15 cm', np.sum(nearest <= .15))
    for sample in (opr, game):
        drop = rim[:, 1] - sample(rim[:, 0], rim[:, 2])
        print(sample.__name__, 'median deficit, count over 3 m', round(np.median(drop), 2), sum(drop > 3))
    skyline(rim, game)
    lower = cloud[(along >= 0) & (along < 9.5) & (out >= -.5) & (out < .65) & (cloud[:,1] < 136)]
    compare(rim, lower, game, packed, shelves)

    a, b = cKDTree(plan).query_pairs(.2, output_type='ndarray').T
    dy = cloud[a, 1] - cloud[b, 1]
    ids = np.abs(dy) > 6
    hi, lo = np.where(dy > 0, a, b)[ids], np.where(dy > 0, b, a)[ids]
    tree = cKDTree(cloud[hi, :3])
    _, labels = connected_components(tree.sparse_distance_matrix(tree, 1.55), directed=False)
    print(len(hi), 'pairs. Clusters with at least 30 pairs, upper XYZ bounds, median lower Y')
    for k in np.argsort(-np.bincount(labels)):
        keep = labels == k
        if keep.sum() < 30:
            break
        p = cloud[hi[keep], :3]
        print(len(p), p.min(0).round(2), p.max(0).round(2), round(np.median(cloud[lo[keep], 1]), 2))


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--shelves', type=Path, default=ROOT / 'public/land/cliffs/shelves.bin')
    audit(parser.parse_args().shelves)

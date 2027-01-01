"""Rank unmapped projections over supported low surfaces, without writing a cache."""
from functools import lru_cache
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import runpy
import struct
import sys
import zlib

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location('outcrops', ROOT/'scripts/outcrop-sites.py')
base = module_from_spec(spec)
spec.loader.exec_module(base)


def coverage():
    # Broad exclusion around the photographed fold, then actual bounds of
    # each packed surface. Each triangle lies inside its block's box.
    yield np.array([32545, 124, -1445]), np.array([32590, 160, -1398])
    for name in ('shelves', 'elephant', 'north'):
        raw = zlib.decompress((ROOT/f'public/land/cliffs/{name}.bin').read_bytes())
        version, count, changes = struct.unpack_from('<3i', raw)
        assert version in (4, 5, 6)
        if changes:
            x, z, h = np.frombuffer(raw, '<u2', changes*3, 12).reshape(-1, 3).T
            base.dem[z+6144, x] = np.minimum(base.dem[z+6144, x], h/64)
        offset = 12+changes*6
        for _ in range(count):
            x, y, z, n, f = struct.unpack_from('<5i', raw, offset)
            vertices = np.frombuffer(raw, '<i2', n*3, offset+20).reshape(-1, 3)
            points = vertices*(.002 if version == 6 else .001)+[x, y, z]
            yield points.min(0), points.max(0)
            offset += 20+n*(7 if version >= 5 else 6)+f*6+4*96**3
        assert offset == len(raw)


def projections(points, boxes):
    x, y, z = points[:, :3].T
    p = points[y > base.height(x, z)+2.2]
    for lo, hi in boxes:
        p = p[np.any((p[:, :3] < lo-1) | (p[:, :3] > hi+1), axis=1)]
    x, y, z = p[:, :3].T
    u, v = (x-31872)*2, (z+4608)*2
    i, j = np.rint(u).astype(int), np.rint(v).astype(int)
    # Check all grid corners that can affect cells within 65 cm in X and Z.
    # A bilinear surface cannot rise above its highest corner.
    clear = np.ones(len(p), bool)
    for du in range(-3, 4):
        for dv in range(-3, 4):
            inside = (abs(i+du-u) <= 2.3) & (abs(j+dv-v) <= 2.3)
            h = base.dem[(j+dv).clip(0, base.dem.shape[0]-1),
                         (i+du).clip(0, base.dem.shape[1]-1)]
            clear &= ~inside | (h < y-.65)
    p = p[clear]
    tree = cKDTree(p[:, :3]*[1, .42, 1])
    graph = tree.sparse_distance_matrix(tree, 1.45, output_type='coo_matrix')
    _, labels = connected_components(graph, directed=False)
    for label in np.flatnonzero(np.bincount(labels) >= 120):
        yield p[labels == label]


@lru_cache(maxsize=4)
def colour(i, j):
    return np.asarray(Image.open(ROOT/f'public/land/{i}_{j}.webp'))[:, :, :3]


def aerial(g):
    cells = np.unique(np.floor(g[:, [0, 2]]).astype(int), axis=0)
    pixels = []
    for x, z in cells:
        tile = colour(x//2048, z//2048)
        pixels.append(tile[(z % 2048)*len(tile)//2048, (x % 2048)*len(tile)//2048])
    return np.median(pixels, axis=0).round().astype(int)


def assess(g, cloud):
    x, y, z = np.median(g[:, :3], axis=0)
    dist, i = base.road.query([x, z])
    if dist > 45:
        return
    route = base.road.data[i]
    bearing = np.degrees(np.arctan2(x-route[0], route[1]-z)) % 360
    repeated = np.zeros(len(g), bool)
    for strip in np.unique(g[:, 5]):
        use = g[:, 5] == strip
        repeated[use] = cKDTree(g[~use, :3]).query(g[use, :3])[0] < .6

    high10, high90 = np.percentile(g[:, 1], [10, 90])
    lo, hi = g[:, [0, 2]].min(0), g[:, [0, 2]].max(0)
    near = cloud[(cloud[:, 0] > lo[0]-1) & (cloud[:, 0] < hi[0]+1)
                 & (cloud[:, 2] > lo[1]-1) & (cloud[:, 2] < hi[1]+1)
                 & (cloud[:, 1] < high10-2)]
    lower = near[near[:, 1]-base.height(near[:, 0], near[:, 2]) < .6]
    d, ids = cKDTree(lower[:, [0, 2]]).query(g[:, [0, 2]], 4, distance_upper_bound=.82)
    paired = (d[:, 0] < .2) & np.isfinite(d[:, 3])
    low = lower[ids[paired]]
    floor = np.median(low[:, :, 1], axis=1)
    stable = (np.ptp(low[:, :, 1], axis=1) < .42) & (g[paired, 1]-floor > 3.6)
    repeat_low = stable & (np.ptp(low[:, :, 5], axis=1) > 0)
    ground = repeat_low & np.any(low[:, :, 4] == 2, axis=1)
    if not stable.any():
        return

    # Potential visibility from a point above the trail, before adding rock.
    eye = base.height(*route[:, None])[0]+2.1
    t = np.linspace(.01, .995, 96)
    xz = route+(g[:, [0, 2]]-route)[:, None]*t[None, :, None]
    sight = eye+(g[:, 1]-eye)[:, None]*t
    visible = (base.height(xz[..., 0], xz[..., 1]) < sight).all(1)
    strong = (repeated & visible)[paired] & ground
    text = (f'{x:.1f} {z:.1f} | {dist:.1f} m at {route[0]:.1f} {route[1]:.1f} '
            f'az {bearing:.0f} | {len(g)} {repeated.sum()} {stable.sum()} '
            f'{repeat_low.sum()} {strong.sum()} | Y {np.median(floor[stable]):.1f} '
            f'{high10:.1f}..{high90:.1f} | XZ {lo.round(1)}..{hi.round(1)}')
    if strong.sum() > 60 or stable.sum() > 150:
        text += f' | RGB {aerial(g)}'
    return dist, int(strong.sum()), text


def photo():
    """Check the missing skyline against DSC_3918, no image file required."""
    from scipy.optimize import least_squares
    import laspy

    # Approximate first rock row in a 600 x 400 view, x=0,10,...,500.
    rows = np.array([76,85,93,100,108,111,116,122,124,131,138,148,156,162,168,
                     173,180,182,188,194,197,202,208,212,219,196,192,102,89,81,
                     89,90,87,74,68,67,62,55,54,50,43,39,37,36,34,27,22,17,11,8,1])
    distance = np.r_[np.arange(1,100,.25), np.arange(100,300,.7), np.arange(300,1050,1.)]
    base.dem = base.grid()

    def pose(p):
        x, z, heading, roll, pitch, f = p
        eye = base.height(*p[:2,None])[0]+2.1
        a, r, t = np.radians([heading, roll, pitch])
        forward = [np.sin(a)*np.cos(t), np.sin(t), -np.cos(a)*np.cos(t)]
        right = np.array([np.cos(a), 0, np.sin(a)])
        up = np.cross(right, forward)
        axes = np.array([right*np.cos(r)+up*np.sin(r),
                         up*np.cos(r)-right*np.sin(r), forward])
        return np.array([x,eye,z]), axes

    def error(p):
        eye, axes = pose(p)
        rays = np.c_[np.arange(0,501,10)-300, 200-rows, np.full(len(rows), p[5])] @ axes
        rays /= np.linalg.norm(rays[:, [0,2]], axis=1)[:, None]
        x = eye[0]+rays[:, 0, None]*distance
        z = eye[2]+rays[:, 2, None]*distance
        slope = ((base.height(x,z)-eye[1])/distance).max(1)
        return np.degrees(np.arctan(slope)-np.arctan(rays[:, 1]))

    # Local refinement. Keep x=250..330 out of both sets, including the tower.
    train, test = np.r_[0:25:2,34:51:2], np.r_[1:25:2,35:51:2]
    guess = [32611.6,-1391.3,353.2,.84,14.26,497.16]
    fit = least_squares(lambda p: error(p)[train], guess, loss='soft_l1',
                        f_scale=.12, max_nfev=100, diff_step=2e-7).x
    eye, axes = pose(fit)
    residual = error(fit)
    print('Eye XYZ', eye.round(4), 'heading, roll, pitch, focal px', fit[2:].round(6))
    print('Rows fit/test', len(train), len(test), 'test angular p50/90/max',
          np.percentile(abs(residual[test]), [50,90,100]).round(3))
    path = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
    pieces = []
    with laspy.open(path) as data:
        for b in data.chunk_iterator(500000):
            x, z = np.asarray(b.x)-550000, 3650000-np.asarray(b.y)
            keep = ((x > 32589) & (x < 32629) & (z > -1460) & (z < -1430)
                    & np.isin(b.classification,[1,2]) & (b.withheld == 0)
                    & (b.number_of_returns == 1))
            pieces.append(np.column_stack([x[keep], b.z[keep], z[keep]]))
    points = np.concatenate(pieces)
    camera = (points-eye) @ axes.T
    uv = camera[:, :2]/camera[:, 2:] * [fit[5],-fit[5]] + [300,200]
    print('Column, row, angular error, highest return within 2.5 px, XYZ, DEM Y')
    for col in [270,280,290,295,300,310,320,330]:
        ids = np.flatnonzero(abs(uv[:, 0]-col) < 2.5)
        k = ids[np.argmin(uv[ids, 1])]
        row = str(rows[col//10]) if col != 295 else '~77'
        err = str(round(residual[col//10], 2)) if col != 295 else '-'
        ground = base.height(points[k:k+1, 0], points[k:k+1, 2])[0]
        print(col, row, err, uv[k].round(1), points[k].round(2), f'{ground:.1f}')
    if '--stereo' in sys.argv:
        stereo(Path(sys.argv[sys.argv.index('--stereo')+1]), pose, fit)


def stereo(folder, pose, fit):
    """Optional camera starting values from matches to the local archive."""
    import cv2
    from PIL import ImageOps
    from scipy.optimize import least_squares

    def features(n):
        with Image.open(folder/f'DSC_{n}.JPG') as frame:
            im = ImageOps.exif_transpose(frame)
            im.thumbnail((1200,1200))
            grey = cv2.cvtColor(np.asarray(im), cv2.COLOR_RGB2GRAY)
        return cv2.SIFT_create(6000).detectAndCompute(grey[:658], None)

    eye, axes = pose(fit)

    def trace(uv):
        rays = np.c_[uv[:,0]-300, 200-uv[:,1], np.full(len(uv),fit[5])] @ axes
        rays /= np.linalg.norm(rays[:,[0,2]], axis=1)[:,None]
        d = np.r_[np.arange(.5,125,.2), np.arange(125,300,.6), np.arange(300,1050,1.25)]
        hits = []
        for batch in np.array_split(rays, max(len(uv)//120,1)):
            p = eye+batch[:,None,:]*d[None,:,None]
            k = (p[...,1] < base.height(p[...,0],p[...,2])).argmax(axis=1)
            hits.append(p[np.arange(len(batch)),k])
        return np.vstack(hits)

    def project(p, world):
        camera = (world-p[[0,6,1]]) @ pose(p[:6])[1].T
        return camera[:,:2]/camera[:,2:]*[p[5],-p[5]]+[300,200]

    a, descriptors = features(3918)
    for n, bearing, focal in ((3921,342,503), (3922,349,405)):
        b, other = features(n)
        pairs = cv2.BFMatcher().knnMatch(descriptors, other, k=2)
        good = [u for u,v in pairs if u.distance < .68*v.distance]
        x = np.float32([a[u.queryIdx].pt for u in good])*.5
        y = np.float32([b[u.trainIdx].pt for u in good])*.5
        world = trace(x)
        distance = np.linalg.norm(world-eye, axis=1)
        far = (distance > 350) & (x[:,1] < 270) & (x[:,0] < 225)
        near = (x[:,0] > 330) & (distance > 28) & (distance < 90)
        tower = (x[:,0] > 270) & (x[:,0] < 320) & (x[:,1] > 95) & (x[:,1] < 299)
        p = np.r_[fit, eye[1]]
        p[2], p[5] = bearing, focal

        def orientation(t):
            return (project(np.r_[p[:2],t,p[6]], world[far])-y[far]).ravel()

        p[2:6] = least_squares(orientation,p[2:6],loss='soft_l1',f_scale=.1).x
        p[0] += 2
        use = (far | near) & (np.linalg.norm(project(p,world)-y,axis=1) < 8)
        weights = np.where(far[use],2,1)[:,None]

        def residual(t):
            return ((project(t,world[use])-y[use])*weights).ravel()

        p = least_squares(residual,p,loss='soft_l1',f_scale=.23).x
        errors = np.linalg.norm(project(p,world)-y,axis=1)
        print(n,'eye XYZ',p[[0,6,1]].round(3),'heading roll pitch focal',p[2:6].round(3))
        print('Baseline',round(np.linalg.norm(p[[0,6,1]]-eye),3),'m',
              tower.sum(),'tower ties p50/80 px',np.percentile(errors[tower],[50,80]).round(3))


def profiles():
    """Optional checks from the wider, less selective wash-volume.py cache."""
    roughness = runpy.run_path(str(ROOT/'scripts/elephant-photos.py'))['roughness']
    for name, tag, bounds, x0, z0, levels, percentile in (
        ('East', '582652', (32894,32905,-2618,-2591,120,131), 32897, -2604, (121,125,129), 8),
        ('West', '582652', (32712,32721,-2141,-2094,125,145), 32715, -2112, (131,139,145), 92),
        ('Turn', '583652', (33158,33168,-2966,-2941,113,125), 33161, -2957, (114,120,126), 8)
    ):
        roughness(name, bounds)
        path = ROOT/f'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS{tag}.cliff.npy'
        p = np.load(path, mmap_mode='r')
        q = p[(abs(p[:, 0]+32000-x0) < 12) & (abs(p[:, 2]-4608-z0) < 1.7)]
        print('X at Z', z0, 'percentile', percentile)
        for y in levels:
            hits = q[abs(q[:, 1]+104-y) < 1, 0]+32000.
            print(f'Y {y} X {np.percentile(hits, percentile):.1f} n={len(hits)}')


if __name__ == '__main__':
    if '--photo' in sys.argv or '--stereo' in sys.argv:
        photo()
        sys.exit()
    if '--profiles' in sys.argv:
        profiles()
        sys.exit()
    base.dem = base.grid()
    boxes = list(coverage())
    base.road, base.floor = base.route()
    records = []
    for tile in base.TILES:
        p = base.samples(tile).astype('f8')
        p[:, 0] += 32000
        p[:, 2] -= 4608
        for group in projections(p, boxes):
            result = assess(group, p)
            if result:
                records.append(result)
        del p
    print('Centre XZ | road distance, viewpoint & bearing | upper repeated paired repeatedLow strong | heights | bounds')
    for start, end in ((0, 20), (20, 45)):
        print(f'{start}..{end} m')
        rows = [r for r in records if start < r[0] <= end]
        for _, _, line in sorted(rows, key=lambda r: -r[1])[:8]:
            print(line)

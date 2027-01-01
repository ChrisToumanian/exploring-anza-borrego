"""Check a Fish Creek skyline against the shipped terrain without reading the photo archive."""
import argparse
from pathlib import Path
import zlib

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.optimize import differential_evolution, least_squares
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
CAM = np.array([33145.6, -3084.1])
# Sky/rock boundary only. IMG_7193 at 1100 x 825, every twelfth column from X=3.
ROWS = np.array([
    104,102,98,95,92,92,93,94,88,77,72,57,44,42,40,38,32,29,31,28,23,24,23,25,
    29,32,34,45,55,66,70,80,94,99,101,104,108,117,120,126,133,140,141,140,150,
    149,155,156,160,162,162,160,164,166,179,184,190,180,183,185,190,193,193,197,
    202,212,217,219,227,228,227,228,223,217,218,214,210,209,214,220,225,227,228,
    235,237,241,242,240,237,236,232,229,
])


def heights():
    tiles = []
    for k in range(2):
        raw = zlib.decompress((ROOT/f'public/land/gorge{k}.bin').read_bytes())
        lo, hi = np.frombuffer(raw, dtype='u1').reshape(2, 3073, 3073)
        value = (lo+256*hi.astype('u2')).cumsum(0, dtype='u2').cumsum(1, dtype='u2')
        tiles.append(value[:-1].astype('f4')/16-256)
    dem = np.vstack(tiles)

    def sample(q):
        return map_coordinates(dem, [(q[..., 1]+4608)*2, (q[..., 0]-31872)*2], order=1)
    return sample


def rays(az):
    return np.stack([np.sin(np.deg2rad(az)), -np.cos(np.deg2rad(az))], axis=-1)


def view(params, x, y):
    heading, tilt, roll, focal = params
    u, v = (x-550)/focal, (412.5-y)/focal
    r, t = np.deg2rad([roll, tilt])
    a, b = u*np.cos(r)-v*np.sin(r), v*np.cos(r)+u*np.sin(r)
    c = np.cos(t)-b*np.sin(t)
    b = np.sin(t)+b*np.cos(t)
    return heading+np.rad2deg(np.arctan2(a, c)), np.rad2deg(np.arctan2(b, np.hypot(a, c)))


def fit():
    sample = heights()
    eye = float(sample(CAM[None])[0])+2.1
    az = np.arange(212., 390., .06)
    dist = np.arange(2, 1100, .5)
    sky = []
    for a in np.array_split(az, 16):
        h = sample(CAM+rays(a)[:, None]*dist[:, None])
        sky.extend(np.rad2deg(np.arctan(np.max((h-eye)/dist, axis=1))))

    def error(params):
        u, v = view(params, np.arange(3, 1098, 12), ROWS)
        return np.interp(u, az, sky)-v

    bounds = [(280., 320.), (-22., 1.), (-10., 10.), (370., 570.)]
    coarse = differential_evolution(lambda p: np.mean(abs(error(p)[::2])), bounds,
                                    seed=7193, maxiter=90)
    sol = least_squares(lambda p: error(p)[::2], coarse.x, loss='soft_l1',
                        f_scale=.12, bounds=np.array(bounds).T)
    print('Heading, tilt, roll, focal px', sol.x.round(3))
    print('Held-out angular error in degrees p50/p90/max',
          np.percentile(abs(error(sol.x)[1::2]), [50, 90, 100]).round(3))
    # First two points identify the skyline and foreground bluff. The rest
    # sample the edges of short bands along three columns near its foot.
    marks = np.array([[270,25], [610,238], [578,274], [578,282], [578,294],
                      [587,272], [587,281], [587,293], [609,278], [609,292]])
    a, e = view(sol.x, *marks.T)
    t = np.arange(2., 1099., .1)
    q = CAM+rays(a)[:, None]*t[:, None]
    y = eye+np.tan(np.deg2rad(e[:, None]))*t
    i = np.arange(len(q)), np.argmax(sample(q) > y, axis=1)
    print('Column, row, world X, Z, Y, horizontal distance')
    print(np.c_[marks, q[i], y[i], t[i[1]]].round(2))


# World bounds x0, x1, z0, z1, y0, y1 for optional comparison with D24 returns.
WINDOWS = {
    'Photo bluff': (33114,33125,-3105,-3090,112,120),
    'East': (32892,32910,-2530,-2490,121,137),
    'East beyond gap': (32885,32895,-2481,-2460,121,137),
    'High tier': (32676,32686,-1229,-1220,162,176),
    'South lip': (32672,32690,-1222,-1206,138,152),
    'South middle': (32601,32613,-1141,-1132,140,161),
    'South end': (32572,32592,-1127,-1114,140,158),
}


def roughness(name, bounds):
    x0, x1, z0, z1, y0, y1 = bounds
    tag = f'{550+int(x0//1000)}{649-int(z0//1000)}'
    path = ROOT/f'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS{tag}.cliff.npy'
    source = np.load(path, mmap_mode='r')
    lo, hi = np.array([x0, y0, z0]), np.array([x1, y1, z1])
    origin = [32000, 104, -4608]
    center = (lo+hi)/2-origin
    pts = source[np.all(abs(source-center) < (hi-lo)/2+2, axis=1)]+origin
    tree = cKDTree(pts)
    core = pts[np.all((pts >= lo) & (pts < hi), axis=1)]
    voxels = np.unique(np.floor(core), axis=0)+.5
    anchors = pts[np.unique(tree.query(voxels)[1])]
    result = []
    for ids in tree.query_ball_point(anchors, 1.2):
        if len(ids) < 15:
            continue
        q = pts[ids]
        q -= q.mean(0)
        val, vec = np.linalg.eigh(q.T@q/len(q))
        if abs(vec[1, 0]) > .7 or val[1] < .065 or val[0] > .20*val[1]:
            continue
        result.append(np.median(abs(q@vec[:, 0])))
    print(name, len(result), 'windows, p50/p90 in m', np.percentile(result, [50, 90]).round(3))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cloud', action='store_true', help='Also read the cached cliff points')
    args = parser.parse_args()
    fit()
    if args.cloud:
        for name, bounds in WINDOWS.items():
            roughness(name, bounds)

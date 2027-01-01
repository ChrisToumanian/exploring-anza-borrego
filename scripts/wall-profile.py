"""Read-only comparison of low cliff contours, laser support and grid interpolation."""
import argparse
from pathlib import Path
import re
import struct
import zlib

import numpy as np
from scipy.ndimage import map_coordinates, maximum_filter1d
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
STEP = .02
BETAS = (0, .125, .25, 1/3, .5, 1)


def grid():
    """Decode the 50 cm corridor and apply the same low floor edits as shelves.js."""
    layers = []
    land = ROOT / 'public/land'
    for j in range(3):
        data = zlib.decompress((land / f'gorge{j}.bin').read_bytes())
        lo, hi = np.frombuffer(data, 'u1').reshape(2, 3073, 3073)
        delta = lo + hi.astype('u2')*256
        h = delta.cumsum(0, dtype='u2').cumsum(1, dtype='u2').astype('f4')/16 - 256
        layers.append(h if j == 2 else h[:-1])
    data = zlib.decompress((land / 'cliffs/shelves.bin').read_bytes())
    version, _, count = struct.unpack_from('<III', data)
    if version not in (4, 5):
        raise ValueError('Expected version 4 or 5 shelves')
    x, z, h = np.frombuffer(data, '<u2', count*3, 12).reshape(-1, 3).T
    np.minimum.at(layers[2], (z, x), h/64)
    return np.vstack(layers)


def ground(center):
    parts = []
    for path in (ROOT / '.cache').glob('USGS_LPC_CA_SanDiegoCo_D24_11SNS*.shelf.npy'):
        code = path.name.split('.')[0][-6:]
        corner = np.array([int(code[:3])*1000-550000, (650-int(code[3:]))*1000])
        if np.max(np.abs(center-corner-[500, -500])) > 550:
            continue
        p = np.load(path, mmap_mode='r')
        parts.append(p[(abs(p[:, 0]-center[0]) < 42) & (abs(p[:, 2]-center[1]) < 42)])
    if not parts or not any(map(len, parts)):
        raise ValueError('Expected local class 2 point caches from scripts/shelves.py')
    return np.vstack(parts)


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def kernel(dem, center, beta):
    # Mitchell-Netravali with B=beta and C=(1-B)/2. Blend the Catmull-Rom
    # and cubic B-spline polynomials per axis, then cache the cell coefficients.
    bs = np.array([[1, 4, 1, 0], [-3, 0, 3, 0], [3, -6, 3, 0], [-1, 3, -3, 1]])/6
    cr = np.array([[0, 2, 0, 0], [-1, 0, 1, 0], [2, -5, 4, -1], [-1, 3, -3, 1]])/2
    matrix = beta*bs + (1-beta)*cr
    base = np.floor(center*2).astype(int)-72
    col, row = base-[63744, -9216]
    cells = np.lib.stride_tricks.sliding_window_view(dem[row-1:row+146, col-1:col+146], (4, 4))
    coeff = matrix @ cells @ matrix.T

    def evaluate(q):
        x, z = np.moveaxis(q*2-base, -1, 0)
        i, j = x.astype(int), z.astype(int)
        x, z = x-i, z-j
        a, b, c, d = np.moveaxis(coeff[j, i], (-1, -2), (0, 1))
        v, w, u, r = a+x*(b+x*(c+x*d))
        h = v+z*(w+z*(u+z*r))
        dz = w+z*(2*u+z*(3*r))
        v, w, u, r = b+x*(2*c+x*(3*d))
        dx = v+z*(w+z*(u+z*r))
        return h, np.stack([2*dx, 2*dz], -1)
    return evaluate


def limited(sample, q, fit_at, cap, low, high):
    # Full-resolution smoothCliff. All profiles lie inside the survey tiles.
    h = sample(q)
    g = np.stack([(sample(q+v)-sample(q-v))/1.02 for v in np.eye(2)*.51], axis=-1)
    fit, f = fit_at(q)
    slope = np.linalg.norm(g, axis=-1)
    ny = 1/np.sqrt(1+slope**2)
    fy = 1/np.sqrt(1+np.sum(f*f, axis=-1))
    rise = h-sample(q-3.5*g/np.maximum(slope[..., None], 1.e-8))
    weight = (1-smooth(.34, .64, ny))*smooth(low, high, rise)
    side = abs(fit-h)*np.maximum(ny, fy)
    amount = np.minimum(1., cap/np.maximum(.001, side))
    return h+(fit-h)*weight*amount


def measure(dem, name, center, angle, start=-4, end=20, sweep=False):
    tangent = np.array([np.sin(angle), -np.cos(angle)])
    side = tangent[[1, 0]] * ([-1, 1] if name not in ('wall2', 'wall3') else [1, -1])
    origins = center + np.arange(start, end+.005, STEP)[:, None]*tangent

    def sample(q, order=1):
        return map_coordinates(dem, [(q[..., 1]+4608)*2, (q[..., 0]-31872)*2],
                               order=order, prefilter=False, output='f8')

    heights = sample(center[None, :])[0] + np.arange(.75, 5.01, .1)

    def section(order):
        fit_at = kernel(dem, center, order[-1]) if isinstance(order, tuple) else None

        def value(q):
            return limited(sample, q, fit_at, *order[:3]) if fit_at else sample(q, order)

        # First uphill crossing along each horizontal ray, refined by bisection.
        cuts = value(origins[:, None] + np.arange(0, 22, .2)[:, None]*side)
        d = .2*np.stack([np.argmax(cuts >= h, axis=1) for h in heights])
        if not np.all(d > 0):
            raise ValueError(f'Unbracketed crossing in {name}')
        for i in range(14):
            mid = d - .2/2**(i+1)
            d = np.where(value(origins+mid[..., None]*side) >= heights[:, None], mid, d)
        plan = origins + d[..., None]*side
        xyz = np.stack([plan[..., 0], np.broadcast_to(heights[:, None], d.shape), plan[..., 1]], -1)
        turns = np.abs(np.rad2deg(np.diff(np.arctan(np.diff(d, axis=1)/STEP), axis=1)))
        peaks = (turns >= 8) & (turns == maximum_filter1d(turns, size=9, axis=1))
        cell = np.floor(2*plan)
        crossed = np.any(cell[:, 2:] != cell[:, :-2], axis=-1)
        p99 = round(np.percentile(turns, 99), 2)
        if not sweep:
            print('order', order, 'p99 degrees', p99, 'peaks', peaks.sum(),
                  'on grid', (peaks & crossed).sum(), 'grid windows %', round(100*crossed.mean(), 1))
        return d, xyz, p99, peaks.sum()

    d, base, _, _ = section(1)
    points = ground(center)
    s = (points[:, [0, 2]]-center) @ tangent
    # Avoid picking up another bank or the continuation past either end.
    points = points[(s >= start+.35) & (s <= end-.35) & (points[:, 1] >= heights[0])
                    & (points[:, 1] <= heights[-1])]
    dist = cKDTree(base.reshape(-1, 3)).query(points)[0]
    keep = dist < 1.2
    if not sweep:
        print('bounds', base.min((0, 1)).round(2), base.max((0, 1)).round(2))
        print('class 2 within 1.2 m', keep.sum(), 'median distance',
              round(np.median(dist[keep]), 3) if keep.any() else '-')
    betas = BETAS if sweep else (1, .25)
    modes = [] if sweep else [2, 3, (.115, .17, .74, 1)]
    modes.extend((.20, .10, .40, b) for b in betas)
    rows = []
    for mode in modes:
        b, spline, p99, peaks = section(mode)
        trial = cKDTree(spline.reshape(-1, 3)).query(points[keep])[0]
        delta = np.percentile(abs(d-b), [50, 95]).round(3)
        residual = round(np.median(trial), 3) if len(trial) else '-'
        if sweep:
            rows.append((peaks, residual, trial.sum(), len(trial)))
        else:
            print('lateral change p50/p95', delta, 'median distance', residual)
    return np.asarray(rows, dtype=float)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sweep', action='store_true', help='Compare B and C at all five stops')
    sweep = parser.parse_args().sweep
    source = (ROOT / 'src/inspection.js').read_text(encoding='utf8')
    stops = re.findall(r'(wall\d):\{x:([-\d.]+),z:([-\d.]+),heading:\s*([-\d.]+)', source)
    if len(stops) != 5:
        raise ValueError('Expected five inspection views')
    dem = grid()
    results = []
    for name, x, z, heading in stops:
        args = dem, name, np.array([float(x), float(z)]), float(heading)
        if sweep:
            results.append(measure(*args, sweep=True))
        else:
            for start, end in ([(-4, 20), (4, 12), (12, 20)] if name == 'wall5' else [(-4, 20)]):
                print(name, start, end)
                measure(*args, start, end)
    if sweep:
        print('B       total peaks    mean distance    median per stop (m)')
        for b, row in zip(BETAS, np.stack(results, axis=1)):
            print(f'{b:.3f}   {sum(row[:,0]):6.0f}          {sum(row[:,2])/sum(row[:,3]):.3f}',
                  row[:, 1].round(3))

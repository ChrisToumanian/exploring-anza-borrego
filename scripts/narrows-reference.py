"""Estimate apparent ridgeline angles from D24 returns. Writes nothing."""
from pathlib import Path
import runpy

import laspy
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / '.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582653.laz'
# X,Z origin, then horizontal direction of increasing along-wall distance.
SITES = {
    'narrows': ((32840, -3300), (.15, 1)),
    'bend': ((32889, -3210), (.84, .54)),
}
# Min and max distance along the wall, toward the wash and vertically, in metres.
WINDOWS = {
    'narrows': (-14, 27, -12, 7, 128, 187),
    'narrows high': (-13, 25, -13, 7, 154, 194),
    'narrows toe': (14, 42, -5, 6, 105, 145),
    'bend': (-12, 20, -8, 5, 108, 149),
    'bend high': (-9, 25, -10, 6, 131, 157),
    'bend toe': (-10, 20, -4, 6, 106, 136),
}


def observations():
    chunks = []
    with laspy.open(RAW) as source:
        for b in source.chunk_iterator(500_000):
            x, z = np.asarray(b.x)-550000, 3650000-np.asarray(b.y)
            ok = ((x > 32800) & (x < 32950) & (z > -3340) & (z < -3160)
                  & (b.withheld == 0) & (b.number_of_returns == 1)
                  & np.isin(b.classification, [1, 2]))
            if ok.any():
                chunks.append(np.column_stack((x[ok], z[ok], b.z[ok],
                                               b.intensity[ok], b.point_source_id[ok])))
    return np.concatenate(chunks)


def select(cloud, name, bounds):
    origin, axis = SITES[name.split()[0]]
    t = axis / np.linalg.norm(axis)
    u, d = (cloud[:, :2]-origin) @ t, (cloud[:, :2]-origin) @ (t[1], -t[0])
    a, b, c, e, lo, hi = bounds
    keep = ((u >= a) & (u <= b) & (d >= c) & (d <= e)
            & (cloud[:, 2] > lo) & (cloud[:, 2] < hi))
    return np.column_stack((u[keep], cloud[keep, 2], d[keep], cloud[keep, 3:]))


def smooth(grid, sigma):
    return gaussian_filter1d(grid, sigma, axis=1)


def estimate(points, bins, quantity=0):
    """Correlate height profiles at 3..16 m separation, removing broad trends."""
    u, y = points[:, :2].T
    counts = np.histogram2d(u, y, bins=bins)[0]
    if quantity:
        # Sensitivity check with mean offset or mean return intensity.
        sums = np.histogram2d(u, y, bins=bins, weights=points[:, quantity])[0]
        fast, slow = smooth(counts, 3.5), smooth(counts, 15)
        profile = (smooth(sums, 3.5)/(fast+1e-8)-smooth(sums, 15)/(slow+1e-8))
        profile *= np.minimum(fast, .6)
        floor = 1e-6
    else:
        profile = smooth(counts, 2.75)-smooth(counts, 13)
        floor = 1.15
    profile[:, :15] = 0
    profile[:, -15:] = 0
    profile /= np.maximum(np.linalg.norm(profile, axis=1), floor)[:, None]
    angles = np.arange(-32, 32.01, .25)
    score = np.zeros_like(angles)
    for gap in range(3, 17):
        pairs = zip(profile[:-gap], profile[gap:])
        line = np.mean([np.correlate(b, a, 'full') for a, b in pairs], axis=0)
        offsets = (np.arange(len(line))-len(line)//2)*.1
        score += np.interp(gap*np.tan(np.radians(angles)), offsets, line)
    return angles[np.argmax(score)]


def levels(groups, bins, angle):
    """List return concentrations seen above the local baseline in both groups."""
    profiles = []
    for p in groups:
        y = p[:, 1]-np.tan(np.radians(angle))*p[:, 0]
        grid = np.histogram2d(p[:, 0], y, bins=bins)[0]
        baseline = smooth(grid, 13)
        profiles.append(((smooth(grid, 3)-baseline)/np.sqrt(1+baseline)).sum(0))
    full, main, other = profiles
    peaks = find_peaks(full, prominence=max(2, full.std()), distance=10)[0]
    return [bins[1][i]+.05 for i in peaks if 15 <= i < len(full)-15
            and full[i] > 1 and main[i] > 0 and other[i] > 0]


def footprints(name, points, angle, peaks):
    """Horizontal extent of returns near a candidate ledge, including any gaps."""
    origin, axis = SITES[name.split()[0]]
    t = axis / np.linalg.norm(axis)
    xy = origin + points[:, [0, 2]] @ np.array([t, (t[1], -t[0])])
    relative = points[:, 1]-np.tan(np.radians(angle))*points[:, 0]
    print('  Y, mean XZ, axis XZ, central 90% span and width in m')
    for y in peaks:
        band = xy[abs(relative-y) < .6]
        centre = band.mean(0)
        delta = band-centre
        axes = np.linalg.eigh(delta.T@delta)[1][:, ::-1]
        if axes[:, 0] @ t < 0:
            axes *= -1
        span = np.ptp(np.percentile(delta@axes, [5, 95], axis=0), axis=0)
        print(f'  {y:.1f}', centre.round(1), axes[:, 0].round(2), span.round(1))


def photo_check():
    """Trace the far shoulder in IMG_7193 using its archived skyline fit only."""
    tools = runpy.run_path(str(ROOT/'scripts/elephant-photos.py'))
    cam, height = tools['CAM'], tools['heights']()
    eye = height(cam[None])[0]+2.1
    params = (293.388, -12.72, -3.343, 431.569)
    x, y = np.mgrid[467:500, 162:176].reshape(2, -1)
    az, el = tools['view'](params, x, y)
    dist = np.arange(2., 750., .2)
    p = cam + tools['rays'](az)[:, None]*dist[:, None]
    h = eye + np.tan(np.radians(el[:, None]))*dist
    hit = height(p) > h
    keep = hit.any(axis=1)
    ids = np.where(keep)[0], hit[keep].argmax(axis=1)
    print('Photo patch X, Z, Y and range p05/p95')
    print(np.percentile(np.c_[p[ids], h[ids], dist[ids[1]]], [5, 95], axis=0).round(1))
    # Check the sight line to representative points on the two candidate faces.
    for x, z, y in ((32893.6, -3204.5, 135.3), (32843, -3293.5, 159.6),
                    (32836.6, -3302.2, 183.9)):
        delta = (x, z)-cam
        fraction = dist[dist < np.linalg.norm(delta)]/np.linalg.norm(delta)
        sight = eye+(y-eye)*fraction
        terrain = height(cam+delta*fraction[:, None])
        blocked = dist[:len(fraction)][terrain > sight]
        print('Y', y, 'first obstruction in m', round(blocked[0], 1) if len(blocked) else 'none')


if __name__ == '__main__':
    cloud = observations()
    print('Window | counts | degrees all/166/other/offset/intensity | candidate Y at u=0')
    for name, bounds in WINDOWS.items():
        data = select(cloud, name, bounds)
        groups = (data, data[data[:, 4] == 166], data[data[:, 4] != 166])
        bins = (np.arange(bounds[0], bounds[1]+1), np.arange(bounds[4], bounds[5]+.05, .1))
        angles = [estimate(p, bins) for p in groups]
        angles.extend(estimate(data, bins, q) for q in (2, 3))
        peaks = levels(groups, bins, angles[0])
        print(name, [len(p) for p in groups], np.array(angles),
              ' '.join(f'{y:.1f}' for y in peaks))
        if name in ('narrows high', 'bend'):
            footprints(name, data, angles[0], peaks)
    photo_check()

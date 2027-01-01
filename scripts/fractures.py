"""Measure changes in the surface normal on steep walls in the Fish Creek lidar."""
import argparse
import json
import os
from pathlib import Path

# Many tiny matrix fits. Use a single worker on the development machine.
if __name__ == '__main__':
    for key in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
        os.environ[key] = '1'

import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
ORIGIN_Z = -4608
SITES = np.stack(np.meshgrid(np.arange(-3, 4), np.arange(-3, 4)), axis=-1).reshape(-1, 2)
TILES = ['582650', '582651', '582652', '582653', '582654', '583652', '583653', '583654']
THRESHOLDS = (15, 20, 25)


def sections(root, count):
    """Iterate small 3D neighborhoods, indexing just one 256 m strip at a time."""
    # The raw returns in wash-volume.py are relative to (32000, 104, -4608).
    # Include points beyond both file and strip boundaries in each query.
    sources = []
    for tile in TILES:
        path = root / f'USGS_LPC_CA_SanDiegoCo_D24_11SNS{tile}.cliff.npy'
        end = (650 - int(tile[-3:])) * 1000 - ORIGIN_Z
        sources.append((end, np.load(path, mmap_mode='r')))
    for start in range(0, 4608, 256):
        pieces = []
        for end, cloud in sources:
            if end < start - 6 or end - 1000 > start + 262:
                continue
            keep = (cloud[:, 2] >= start - 6) & (cloud[:, 2] < start + 262)
            pieces.append(cloud[keep])
        if not any(len(c) for c in pieces):
            continue
        points = np.concatenate(pieces)
        del pieces

        # Sample occupied cubes to limit the influence of dense flight strips.
        core = points[(points[:, 2] >= start) & (points[:, 2] < start + 256)]
        cells = (core / 8).astype('i4')
        code = np.unique(cells[:, 0]*65536 + cells[:, 1]*1024 + cells[:, 2])
        rng = np.random.default_rng(7721 + start)
        keys = rng.choice(code, size=min(len(code), count), replace=False)
        centers = np.stack([keys//65536, (keys//1024) % 64, keys % 1024], axis=1)*8. + 4.
        del core, cells
        tree = cKDTree(points)
        dist, ids = tree.query(centers)
        for point in points[np.unique(ids[dist < 5])]:
            if start <= point[2] < start + 256:
                neighbors = tree.query_ball_point(point, 5.8)
                yield start//512, points[neighbors].astype(float) - point
        del tree, points


def dot(a, b):
    return np.einsum('...i,...i->...', a, b)


def fit_tangent(raw, mask, min_spread, min_count):
    """Orthogonal plane fit with checks for narrow or poorly defined surfaces."""
    weight = mask / np.maximum(mask.sum(1, keepdims=True), 1)
    d = raw - (raw * weight[:, :, None]).sum(axis=1, keepdims=True)
    eig, axes = np.linalg.eigh(d.transpose(0, 2, 1) @ (d * weight[:, :, None]))
    normals = axes[:, :, 0]
    normals *= np.where(normals[:, 2:] < 0, -1., 1.)
    valid = ((mask.sum(1) >= min_count) & (eig[:, 1] > min_spread)
             & (eig[:, 0] < .25*eig[:, 1]) & (normals[:, 2] > .65))
    return normals, valid, eig


def local_normals(delta):
    """Construct an orthogonal grid in a local wall plane, keeping voids."""
    if len(delta) < 250:
        return
    centered = delta - delta.mean(0)
    eig, axes = np.linalg.eigh(centered.T @ centered)
    n = axes[:, 0]
    if n[1] < 0:
        n = -n
    if n[1] > .707107 or eig[0] > .16*eig[1] or eig[1] < .18*eig[2]:
        return
    right = np.array([n[2], 0, -n[0]])
    right /= np.linalg.norm(right)
    up = np.cross(n, right)
    local = delta @ np.stack([right, up, n], axis=1)

    # Use distance in the wall plane. Ground XY would collapse vertical beds.
    dist, idx = cKDTree(local[:, :2]).query(SITES, k=40, distance_upper_bound=.9)
    raw = local[np.minimum(idx, len(local)-1)]
    mask = np.isfinite(dist)
    valid = (dist[:, 0] < .4) & (mask.sum(1) >= 8)
    if valid.sum() < 30:
        return
    # Trim returns well behind or in front of the nearest surface.
    mask &= np.abs(raw[:, :, 2] - np.median(raw[:, :7, 2], axis=1)[:, None]) < .9
    normals, good, eig = fit_tangent(raw, mask, .025, 8)
    valid &= good
    if valid.sum() < 30:
        return
    normals[~valid] = np.nan
    inner, ok, _ = fit_tangent(raw, mask & (dist <= .55), .010, 6)
    matched = valid & ok
    angles = np.degrees(np.arccos(np.clip(dot(normals[matched], inner[matched]), -1, 1)))
    stats = dict(slope=np.degrees(np.arccos(n[1])),
                 support=np.median(mask[valid].sum(1)),
                 rms_cm=100*np.median(np.sqrt(eig[valid, 0])))
    if len(angles) >= 15:
        stats['scale_change'] = np.median(angles)
    return normals.reshape(7, 7, 3), stats


def axis(tensor):
    # Eigenvector with less normal variation gives the local line direction.
    eig, q = np.linalg.eigh(tensor)
    return q[:, 0], np.sqrt(eig[1] / max(eig[0], 1e-12))


def measure(normals, stats):
    """Estimate changes along the contour and up the wall at three lags."""
    for tag, v in [('contour', normals), ('up', normals.transpose(1, 0, 2))]:
        for lag in (1, 2, 3):
            cosine = dot(v[:, :-lag], v[:, lag:])
            deg = np.degrees(np.arccos(np.clip(cosine, -1., 1.)))
            good = np.isfinite(deg)
            if good.sum() < 10:
                return
            stats[tag + str(lag)] = np.median(deg[good])
            if lag == 1:
                # Count only the beginning of a run, with no skipped nodes.
                pairs = good[:, :-1] & good[:, 1:]
                stats[tag + '_steps'] = int(pairs.sum())
                for threshold in THRESHOLDS:
                    starts = (deg[:, :-1] < threshold) & (deg[:, 1:] >= threshold)
                    stats[f'{tag}_{threshold}'] = int((starts & pairs).sum())

    # Normal gradients on the 1 m squares. Limit the influence of a single
    # extreme corner before summing the two-dimensional structure tensor.
    du = normals[:, 1:] - normals[:, :-1]
    dv = normals[1:] - normals[:-1]
    gradients = np.stack([du[1:] + du[:-1], dv[:, 1:] + dv[:, :-1]], axis=2)*.5
    tensors = gradients @ gradients.transpose(0, 1, 3, 2)
    tensors /= np.maximum(1, np.trace(tensors, axis1=2, axis2=3) / .36)[:, :, None, None]
    valid = np.isfinite(tensors[:, :, 0, 0])
    if valid.sum() < 12:
        return
    direction, stats['contrast'] = axis(tensors[valid].sum(axis=0))
    stats['tilt'] = np.degrees(np.arcsin(abs(direction[1])))

    # Evaluate each outer strip on the other's preferred axis. Their node
    # fits share the broad reference frame but use disjoint sets of returns.
    if valid[:, :2].sum() >= 5 and valid[:, 4:].sum() >= 5:
        a = tensors[:, :2][valid[:, :2]].sum(0)
        b = tensors[:, 4:][valid[:, 4:]].sum(0)
        u, v = axis(a)[0], axis(b)[0]
        stats['axis_difference'] = np.degrees(np.arccos(min(1, abs(u @ v))))
        along = u @ b @ u + v @ a @ v
        stats['held_ratio'] = np.sqrt(max(0, np.trace(a + b) - along) / max(along, 1e-12))
    return stats


def summarize(rows):
    if not rows:
        return dict(windows=0)
    report = dict(windows=len(rows))
    for key in ('slope', 'support', 'rms_cm', 'scale_change', 'contour1', 'contour2',
                'contour3', 'up1', 'up2', 'up3', 'tilt', 'contrast', 'held_ratio', 'axis_difference'):
        values = [r[key] for r in rows if key in r]
        if values:
            report[key] = [round(float(q), 3) for q in np.percentile(values, [25, 50, 75])]
            if len(values) != len(rows):
                report[key + '_count'] = len(values)
    tilt = np.array([r['tilt'] for r in rows])
    report['near_horizontal_pct'] = round(float(np.mean(tilt < 22.5))*100, 1)
    report['near_vertical_pct'] = round(float(np.mean(tilt > 67.5))*100, 1)
    for tag in ('contour', 'up'):
        steps = sum(r[tag + '_steps'] for r in rows)
        rates = dict(steps=steps)
        for threshold in THRESHOLDS:
            events = sum(r[f'{tag}_{threshold}'] for r in rows)
            rates[str(threshold)] = dict(starts=events, m_per_start=round(steps/events, 3) if events else None)
        report[tag + '_breaks'] = rates
    return report


def analyze(cache, count):
    observations = []
    candidates = 0
    for section, delta in sections(cache, count):
        candidates += 1
        fit = local_normals(delta)
        if fit is None:
            continue
        stats = measure(*fit)
        if stats is not None:
            observations.append(dict(section=section, **stats))
    if not observations:
        raise ValueError('No supported steep wall patches found')
    result = dict(tiles=TILES, max_cubes_per_strip=count, attempted=candidates,
                  quantiles=['p25', 'p50', 'p75'], all=summarize(observations))
    result['section_counts'] = [sum(r['section'] == i for r in observations) for i in range(9)]
    reaches = []
    for first, last in [(0, 2), (3, 4), (5, 6), (7, 8)]:
        group = [r for r in observations if first <= r['section'] <= last]
        subset = [r for r in group if r['slope'] <= 65 and 15 <= r['support'] <= 34]
        data = summarize(group)
        data['world_z_m'] = [ORIGIN_Z + 512*first, ORIGIN_Z + 512*(last+1)]
        if subset:
            data['restricted_count'] = len(subset)
            data['restricted_median_tilt'] = round(float(np.median([r['tilt'] for r in subset])), 3)
        reaches.append(data)
    result['reaches'] = reaches
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=ROOT / '.cache')
    parser.add_argument('--count', type=int, default=512, help='Sample cap per 256 m strip')
    parser.add_argument('--out', type=Path, help='JSON destination. Prints to stdout by default.')
    args = parser.parse_args()
    data = analyze(args.cache, args.count)
    result = json.dumps(data, indent=2, allow_nan=False)
    if args.out:
        args.out.write_text(result + '\n', encoding='utf-8')
        print(f"{data['all']['windows']} supported patches from {data['attempted']} candidates")
    else:
        print(result)

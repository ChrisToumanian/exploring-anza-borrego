"""Screen the eight local Fish Creek LAS tiles for unmodeled two-level walls.

Read-only. Run from the project root after scripts/cloud-download.py and
scripts/gorge.py. Strip IDs describe repeated coverage, not independent surveys.
"""
from pathlib import Path
import json
import zlib

import laspy
import numpy as np
from scipy.ndimage import map_coordinates, median_filter
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parents[1]
TILES = ('582653', '582652', '582651', '582650', '583652', '583653', '582654', '583654')


def grid():
    layers = []
    for i in range(3):
        data = zlib.decompress((ROOT/f'public/land/gorge{i}.bin').read_bytes())
        a, b = np.frombuffer(data, 'u1').reshape(2, 3073, 3073)
        h = (a+b.astype('u2')*256).cumsum(0, dtype='u2').cumsum(1, dtype='u2')
        layers.append(h if i == 2 else h[:-1])
    return np.concatenate(layers).astype('f4')/16-256


def height(x, z):
    return map_coordinates(dem, [(z+4608)*2, (x-31872)*2], mode='nearest', order=1)


def route():
    roads = json.loads((ROOT/'src/roads.json').read_bytes())
    p = np.array(next(r['points'] for r in roads if r['name'] == 'Fish Creek Wash'))
    line = np.concatenate([np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/.5)),endpoint=False)
                           for a,b in zip(p,p[1:])])
    return cKDTree(line), median_filter(height(*line.T), 17)


def samples(tile):
    # A one-metre lookup avoids querying the road tree per laser hit.
    file = ROOT/'.cache'/f'USGS_LPC_CA_SanDiegoCo_D24_11SNS{tile}.laz'
    x0 = (int(tile[:3])-550)*1000
    z0 = (649-int(tile[3:]))*1000
    x,z = np.meshgrid(x0+np.arange(1000)+.5,z0+np.arange(1000)+.5)
    d,ix = road.query(np.stack((x,z), axis=2), distance_upper_bound=82)
    ground = np.full(x.shape, np.nan, 'f4')
    ok = (d < 80) & (z > -4608) & (x < 33408)
    ground[ok] = floor[ix[ok]]
    pieces = []
    with laspy.open(file) as data:
        for p in data.chunk_iterator(350000):
            x,z = np.asarray(p.x)-550000, 3650000-np.asarray(p.y)
            i = (x-x0).astype('i4').clip(0,999)
            j = (z-z0).astype('i4').clip(0,999)
            base = ground[j,i]
            keep = (np.isfinite(base) & np.isin(p.classification,[1,2]) &
                    (p.withheld == 0) & (p.number_of_returns == 1))
            if keep.any():
                # Local float coordinates keep horizontal rounding below one millimetre.
                pts = np.column_stack((x[keep]-32000, p.z[keep], z[keep]+4608, base[keep],
                                       p.classification[keep], p.point_source_id[keep]))
                pieces.append(pts.astype('f4'))
    if pieces:
        return np.concatenate(pieces)
    return np.empty((0,6), 'f4')


def conflicts(src):
    hits = []
    # A halo across each strip protects neighbours at the cut.
    for z in np.arange(0,4608,96):
        p = src[(src[:,2] >= z-1) & (src[:,2] < z+97)]
        if not len(p):
            continue
        delta = p[:,1] - p[:,3]
        bottom = p[np.abs(delta) < 1.9]
        top = p[(delta > 3.6) & (p[:,2] >= z) & (p[:,2] < z+96)]
        if len(bottom) < 4 or not len(top):
            continue
        d,idx = cKDTree(bottom[:,[0,2]]).query(top[:,[0,2]],k=4,distance_upper_bound=.82)
        ok = (d[:,0] <= .2) & np.isfinite(d[:,3])
        if not ok.any():
            continue
        hi = top[ok].astype('f8')
        lo = bottom[idx[ok]]
        mid = np.median(lo[:,:,1],axis=1)
        good = (np.ptp(lo[:,:,1],axis=1) < .42) & (hi[:,1]-mid > 3.6)
        # Retain one record per upper observation. Check whether the local
        # floor includes actual ground classification and a second source.
        ground = np.any(lo[:,:,4] == 2,axis=1)
        repeat = np.ptp(lo[:,:,5],axis=1) > 0
        hits.append(np.column_stack((hi[:,0]+32000,hi[:,1],hi[:,2]-4608,mid,
                                     hi[:,4:6],lo[:,0,4:6],ground,repeat))[good])
    return np.concatenate(hits) if hits else np.empty((0,10))


def groups(q):
    # Link nearby upper and lower elevations as well as plan locations.
    p = q[:,:4]*[1,.32,1,.27]
    tree = cKDTree(p)
    graph = tree.sparse_distance_matrix(tree, 1.3, output_type='coo_matrix')
    count, ids = connected_components(graph,directed=False)
    for k in np.argsort(-np.bincount(ids)):
        g = q[ids == k]
        if len(g) < 15:
            break
        yield g


def measure(g):
    x,y,z,h = np.median(g[:,:4],axis=0)
    # Require agreement to 60 cm in 3D in another point-source ID.
    agree = np.zeros(len(g), bool)
    for strip in np.unique(g[:,5]):
        other = g[g[:,5] != strip,:3]
        if not len(other):
            continue
        use = g[:,5] == strip
        agree[use] = cKDTree(other).query(g[use,:3])[0] <= .60

    # Approximate support reaching out over flat wash. Distance to the
    # nearest half-metre post two metres above the median lower surface.
    def axis(col):
        return np.arange(np.floor(col.min())-16,np.ceil(col.max())+16,.5)
    xx,zz = np.meshgrid(axis(g[:,0]),axis(g[:,2]))
    rise = height(xx,zz) > h + 2
    dist = cKDTree(np.column_stack((xx[rise],zz[rise]))).query(g[:,[0,2]])[0]
    clear = agree & (dist > 1) & (g[:,8] == 1)
    d,k = road.query([x,z])
    start = road.data[k]
    azimuth = np.degrees(np.arctan2(x-start[0],start[1]-z)) % 360
    print(f'{x:8.1f} {z:7.1f} {h:5.1f} {y:5.1f} {d:5.1f} '
          f'{len(g):4d} {len(np.unique(g[:,5])):2d} {sum(g[:,4] == 2):3d} '
          f'{sum(agree):4d} {sum(g[:,8] == 1):4d} {sum(g[:,9] == 1):4d} {sum(clear):4d} '
          f'{np.median(dist):4.1f} {np.percentile(dist,90):4.1f} '
          f'{np.median(g[:,1]-height(g[:,0],g[:,2])):5.1f} '
          f'{np.ptp(g[:,0]):4.1f} {np.ptp(g[:,2]):4.1f} '
          f'{start[0]:7.1f} {start[1]:7.1f} {azimuth:3.0f} '
          f'{g[:,0].min():7.1f} {g[:,0].max():7.1f} {g[:,2].min():7.1f} {g[:,2].max():7.1f}'
          f' {np.percentile(g[:,1],10):5.1f} {np.percentile(g[:,1],90):5.1f}')


def run():
    hits = []
    for tile in TILES:
        p = samples(tile)
        g = conflicts(p)
        print(tile,len(p),len(g),flush=True)
        hits.append(g)
        del p
    q = np.concatenate(hits)
    print('X Z low upper road N strips top2 agree low2 lowRepeat strong reach50 reach90 '
          'bias spanX spanZ roadX roadZ bearing minX maxX minZ maxZ high10 high90')
    for g in groups(q):
        measure(g)


if __name__ == '__main__':
    dem = grid()
    road,floor = route()
    run()

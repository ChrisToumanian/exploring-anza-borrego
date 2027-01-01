"""Fit detached talus and ledges seen across Fish Creek in DSC_3921.

Run python -B scripts/talus.py. This only writes .cache/talus.bin by default.
"""
import argparse
from pathlib import Path
import runpy
import struct
import zlib

import laspy
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components


ROOT = Path(__file__).resolve().parents[1]
LAZ = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
TILE = ROOT/'public/land/gorge1.bin'
CENTER = [32500, 165, -1614]
# Approximate survey window, traced from DSC_3921 against the packed surface.
FAN = np.array([[32464,-1650], [32484,-1659], [32516,-1632], [32531,-1604],
                [32542,-1580], [32532,-1564], [32503,-1568], [32478,-1597]])
STEP = .146
# Six recognizable features. These positions are used only for reporting.
CHECKS = [[32484.7,-1649.5], [32489.8,-1641.6], [32500.5,-1603.8],
          [32521.8,-1592.1], [32533.9,-1575.3], [32529.1,-1572.1]]


def grid():
    a,b = np.frombuffer(zlib.decompress(TILE.read_bytes()), 'u1').reshape(2,3073,3073)
    q = (a+b.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2')
    dem = q.astype('f8')/16-256

    def sample(x,z):
        return map_coordinates(dem, [(z+3072)*2, (x-31872)*2], order=1)
    return sample


def inside(x,z):
    ok = np.zeros(x.shape,bool)
    for (a,b),(c,d) in zip(FAN, np.roll(FAN,-1,axis=0)):
        if b != d:
            ok ^= ((b>z)!=(d>z)) & (x<a+(c-a)*(z-b)/(d-b))
    return ok


def survey():
    rows = []
    with laspy.open(LAZ) as f:
        for a in f.chunk_iterator(500000):
            x,z = np.asarray(a.x)-550000, 3650000-np.asarray(a.y)
            ok = ((x>32462)&(x<32544)&(z>-1661)&(z<-1562)&
                  (a.number_of_returns==1)&(a.withheld==0)&np.isin(a.classification,[1,2]))
            if ok.any():
                rows.append(np.column_stack([x[ok],np.asarray(a.z)[ok],z[ok],a.point_source_id[ok]]))
    raw = np.vstack(rows)
    return raw[:,:3], raw[:,3].astype(int)


def components(p, radius):
    tree = cKDTree(p)
    graph = tree.sparse_distance_matrix(tree, radius, output_type='coo_matrix')
    return connected_components(graph, return_labels=True)[1]


def repeated(p, strip):
    hits = np.zeros(len(p), bool)
    for key in np.unique(strip):
        selected = strip==key
        hits[selected] = cKDTree(p[~selected]).query(p[selected])[0] < .40
    return hits


def select(p, strip, extra):
    groups = components(p,.48)
    size = np.bincount(groups)
    rep = np.bincount(groups, weights=repeated(p,strip))
    tall = np.bincount(groups, weights=extra>.64)
    keep = (size>=10) & (rep>=.50*size) & (tall>=3)
    print('Retained', int(keep.sum()), 'of', len(size), 'groups,',
          int(size[keep].sum()), 'of', len(p), 'returns,', int(rep[keep].sum()), 'repeated')
    return keep[groups]


def smooth(x):
    u = np.clip(x,0.,1.)
    return u*u*(3.-2.*u)


def surface(high, low, terrain):
    """Measure upper elevations in world X/Z, then bury the return at each edge."""
    x = np.arange(FAN[:,0].min()-1,FAN[:,0].max()+1,STEP)
    z = np.arange(FAN[:,1].min()-1,FAN[:,1].max()+1,STEP)
    xx,zz = np.meshgrid(x,z)
    planar = np.column_stack([xx.ravel(),zz.ravel()])
    # Break long lines of co-planar triangle edges while preserving grid order.
    planar += np.random.default_rng(3921).uniform(-.15*STEP,.15*STEP,planar.shape)
    base = terrain(*planar.T)
    tree = cKDTree(high[:,[0,2]])
    distance = tree.query(planar, distance_upper_bound=1.2)[0]
    use = distance<1.2
    sites = planar[use]
    # Preserve observations from the surrounding slope in the edge fit.
    # Discarded high groups cannot leak back in as isolated peaks.
    samples = np.vstack([high,low])
    d,j = cKDTree(samples[:,[0,2]]).query(sites,k=16)
    weights = np.exp(-.5*(d/.155)**2)
    weights /= weights.sum(1,keepdims=True)
    y = samples[j,1]
    mid = np.sum(y*weights,1)
    scatter = np.sqrt(np.sum(weights*(y-mid[:,None])**2,1))
    # Where near-vertical breaks give two elevations in one column,
    # retain more of the upper outline without extrapolating a full lid.
    support = np.sum((j<len(high))*weights,axis=1)
    top = mid + np.minimum(.24,scatter*(.08+.32*smooth((support-.18)/.58)))
    # Resolve steep flanks with the neighbouring low returns before turning
    # the surface into the bank. Bury edges gradually in unsupported zones.
    coverage = 1.-smooth((distance[use]-.27)/.73)
    extra = np.full(len(base),-.56)
    extra[use] += coverage*np.maximum(0.,top-base[use]+.56)
    vertices = np.column_stack((planar[:,0],base+extra,planar[:,1]))
    # Select the less folded diagonal in each quadrilateral. The complete
    # outermost strip of every patch falls inside the packed terrain.
    indices = np.arange(len(base)).reshape(xx.shape)
    cells = np.column_stack([indices[:-1,:-1].ravel(), indices[1:,:-1].ravel(),
                             indices[1:,1:].ravel(), indices[:-1,1:].ravel()])
    cells = cells[extra[cells].max(1)>-.46]
    h = vertices[cells,1]
    rotate = abs(h[:,0]-h[:,2]) > abs(h[:,1]-h[:,3])
    cells[rotate] = np.roll(cells[rotate],-1,axis=1)
    triangles = cells[:,[0,1,2,0,2,3]].reshape(-1,3)
    kept, faces = np.unique(triangles,return_inverse=True)
    # A regular sampling for short-range ambient occlusion only.
    field = (base+np.maximum(extra,0.)).reshape(xx.shape)
    return vertices[kept],faces.reshape(-1,3),field,x[0],z[0]


def cavity(v, faces, field, x0, z0):
    """Cosine-weighted close occlusion from the terrain and neighboring stones."""
    a,b,c = v[faces].transpose(1,0,2)
    area = np.cross(b-a,c-a)
    if np.min(area[:,1])<=0:
        raise ValueError('Inverted fan triangle')
    normal = np.zeros_like(v)
    for ids in faces.T:
        np.add.at(normal,ids,area)
    normal /= np.linalg.norm(normal,axis=1,keepdims=True)
    start = v+.045*normal
    total = np.zeros(len(v))
    dark = np.zeros(len(v))
    for i in range(32):
        h = (i+.5)/16-1
        r = np.sqrt(1-h*h)
        angle = i*2.39996323
        ray = np.array([np.cos(angle)*r,h,np.sin(angle)*r])
        weight = np.maximum(0.,np.sum(normal*ray,1))
        live = weight>0
        hit = np.zeros(live.sum())
        for distance in (.14,.28,.54,1.04):
            x,y,z = (start[live]+ray*distance).T
            floor = map_coordinates(field,[(z-z0)/STEP,(x-x0)/STEP],order=1,mode='nearest')
            hit = np.maximum(hit,smooth((floor-y-.01)/.08)*(1-.58*distance))
        total += weight
        dark[live] += hit*weight[live]
    return np.rint(255*np.clip(dark/total,0.,1.)).astype('u1')


def diagnose(high, extra, strip, v, faces, terrain):
    tc = runpy.run_path(str(ROOT/'scripts/tower-check.py'))
    pose = tc['VIEWS'][3921]
    camera = tc['camera'](pose[0]+tc['ALIGNMENT'],*pose[1:5])
    core = extra>.64
    p, ids = high[core],strip[core]
    groups = components(p,.47)
    labels = groups[cKDTree(p[:,[0,2]]).query(CHECKS)[1]]
    dist = cKDTree(v).query(p)[0]
    print('Upper return to nearest vertex, median/p90 (m)',np.percentile(dist,[50,90]).round(3))
    print('DSC_3921 xy, XZ, long/short m, degrees, count, strips, extra p95, distance p90')
    for key in labels:
        use = groups==key
        xz = p[use][:,[0,2]]
        _,_,basis = np.linalg.svd(xz-xz.mean(0),full_matrices=False)
        lo,hi = np.percentile((xz-xz.mean(0))@basis.T,[4,96],axis=0)
        center = xz.mean(0)+.5*(lo+hi)@basis
        angle = np.degrees(np.arctan2(basis[0,1],basis[0,0])) % 180
        print(np.median(camera(p[use]),0).round(1),center.round(2),(hi-lo).round(1),
              round(angle),use.sum(),np.unique(ids[use],return_counts=True)[1],
              round(np.percentile(extra[core][use],95),2),round(np.percentile(dist[use],90),2))
    edges = np.sort(np.vstack((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]])),axis=1)
    edge,count = np.unique(edges,axis=0,return_counts=True)
    border = v[edge[count==1]]
    test = np.vstack([border.mean(1),border.reshape(-1,3)])
    cover = terrain(test[:,0],test[:,2])-test[:,1]
    print('Minimum buried edge depth', round(cover.min(),3))
    if count.max()>2 or cover.min()<.30:
        raise ValueError('Fan boundary check failed')


def audit(p, strip, height, above, ref, terrain, vertices, faces):
    """Remove one strip at a time and rerun both selection and interpolation."""
    for key in np.unique(strip):
        train = strip!=key
        test = ref[(strip[ref]==key) & (height[ref]>.64)]
        eligible = train & above
        kept = select(p[eligible],strip[eligible],height[eligible])
        src = p[eligible][kept]
        low = p[train & (height<=.40)]
        model = surface(src,low,terrain)[0]
        dist = cKDTree(model).query(p[test])[0]
        match = cKDTree(src[:,[0,2]]).query(p[test][:,[0,2]])[0]<.40
        print('Omit strip',key,'n',len(test),'within 25 cm',round(np.mean(dist<.25),3),
              'median/p90',np.percentile(dist,[50,90]).round(3),
              'with nearby training data',int(match.sum()),np.percentile(dist[match],[50,90]).round(3))

    # Approximate exposed area excludes the buried skirt.
    h = vertices[:,1]-terrain(*vertices[:,[0,2]].T)
    a,b,c = vertices[faces[h[faces].mean(1)>.10]].transpose(1,0,2)
    area = np.cross(b-a,c-a)*.5
    slope = np.degrees(np.arccos(area[:,1]/np.linalg.norm(area,axis=1)))
    print('Surface and plan area',round(np.linalg.norm(area,axis=1).sum(),1),
          round(area[:,1].sum(),1),'triangle slope p50/90',np.percentile(slope,[50,90]).round(1))
    road = runpy.run_path(str(ROOT/'scripts/west-bend.py'))['road_distance']
    closest = min(road(chunk).min() for chunk in np.array_split(vertices,100))
    print('Minimum vertex to Fish Creek centerline in plan',round(closest,2),'m')


def build(check=False):
    terrain = grid()
    p,strip = survey()
    use = inside(*p[:,[0,2]].T)
    extra = p[:,1]-terrain(*p[:,[0,2]].T)
    print('Fan window',use.sum(),'returns. Median and p90 residual (m)',
          np.percentile(extra[use],[50,90]).round(3))
    above = use & (extra>.40)
    high = p[above]
    ids = strip[above]
    delta = extra[above]
    keep = select(high,ids,delta)
    v,f,field,x0,z0 = surface(high[keep],p[extra<=.40],terrain)
    q = np.rint((v-CENTER)*500)
    if np.max(np.abs(q))>32767 or len(v)>65535 or len(f)>3*len(v):
        raise ValueError(f'Exceeded one block: {len(v)} vertices, {len(f)} triangles')
    v = q*.002+CENTER
    diagnose(high[keep],delta[keep],ids[keep],v,f,terrain)
    if check:
        audit(p,strip,extra,above,np.flatnonzero(above)[keep],terrain,v,f)
    shade = cavity(v,f,field,x0,z0)
    # Underground vertices see dark terrain in every direction. Keep a
    # modest contact tone there so that it can't bleed onto the visible lip.
    exposed = smooth((v[:,1]-terrain(*v[:,[0,2]].T)+.17)/.31)
    shade = np.rint(34+(shade.astype(float)-34)*exposed).astype('u1')
    # Version 7 uses v6 positions and cavity, without the 3D shelter field.
    header = struct.pack('<8i',7,1,0,*CENTER,len(v),len(f))
    body = header+q.astype('<i2').tobytes()+f.astype('<u2').tobytes()+shade.tobytes()
    print('Vertices',len(v),'triangles',len(f),'bounds',v.min(0),v.max(0),
          'cavity 10/50/90',np.percentile(shade,[10,50,90]).astype(int))
    return zlib.compress(body,9)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('-o','--output',type=Path,default=ROOT/'.cache/talus.bin')
    parser.add_argument('--check',action='store_true',
                        help='rebuild in memory, omit each strip in turn, compare to existing output')
    args = parser.parse_args()
    data = build(args.check)
    if args.check:
        if zlib.decompress(args.output.read_bytes())!=zlib.decompress(data):
            raise ValueError('Output differs from regenerated talus')
        print('Verified',args.output)
    else:
        args.output.write_bytes(data)
        print('Output',args.output,len(data),'bytes')

"""Check the tower silhouette using three fixed cameras and the packed terrain."""
import argparse
from pathlib import Path
import struct
import zlib

import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT/'public/land/cliffs/tower.bin'
# Common adjustment fitted to the 3918 outline against raw D24 by the tower
# builder. The other two views receive the same translation without refitting.
ALIGNMENT = np.array([-.232,.078,0.])

# Eye XYZ, bearing, roll, tilt, focal length, first image column, tower-only
# interval, tooth interval and first rock row (blue < 160) at 600 by 400.
VIEWS = {
    3918: ((32612.0399,133.7778,-1391.5413),353.150101,.999592,14.370198,495.05884,
           238, (261,313), (286,303), [
        218,219,219,219,218,217,216,207,204,204,203,202,196,193,192,191,191,191,191,
        191,191,191,192,194,185,183,140,125,122,114,103,103,102,101,101,98,97,95,
        94,91,90,90,89,89,89,89,89,89,88,87,85,83,81,80,79,78,77,
        78,79,81,84,89,89,88,88,88,88,89,89,90,90,91,90,90,90,90,
        90,89,88,85,86,86,87,87,87,87,86,85,84,78,77,75,74,73,72,
        70,70,69,69,68,68]),
    3921: ((32614.106,133.622,-1392.599),341.227,1.738,13.880,507.513,
           322, (342,394), (366,383), [
        208,209,209,209,209,210,210,211,211,212,212,212,204,201,200,200,198,191,189,
        187,186,187,187,128,117,98,94,93,93,92,89,88,86,84,83,80,80,79,
        79,79,79,79,78,78,77,76,74,71,69,68,67,65,65,66,67,69,71,
        73,77,76,76,76,76,76,76,76,77,78,78,77,77,77,77,80,78,77,
        76,74,72,72,72,73,73,73,73,73,71,70,64,62,60,58,57,57,55,
        53,53,52,52,51,51]),
    3922: ((32614.189,133.633,-1392.487),348.047,2.355,14.883,404.009,
           272, (288,330), (309,323), [
        213,213,213,214,214,215,215,216,207,206,205,204,198,196,195,195,195,196,196,
        142,139,126,123,122,121,120,118,116,115,113,112,111,111,111,111,111,111,110,
        109,106,104,103,102,101,102,104,106,111,111,110,110,110,111,111,112,112,112,
        111,112,114,112,111,110,108,108,109,109,109,109,108,107,102,100,99,98,97,
        95,94,94,93,93]),
}


def terrain():
    """Read the two gorge grids north of the camera. The row at -1536 is shared."""
    layers = []
    for tile in (1, 2):
        blob = zlib.decompress((ROOT/f'public/land/gorge{tile}.bin').read_bytes())
        a,b = np.frombuffer(blob, 'u1').reshape(2,3073,3073)
        q = a+b.astype('u2')*256
        layers.append(q.cumsum(0,dtype='u2').cumsum(1,dtype='u2')[:-1])
    return np.vstack(layers).astype('f4')/16-256


def unpack(blob):
    version, count, changes, x, y, z, n, f = struct.unpack_from('<8i', blob)
    if (version,count,changes) != (6,1,0) or not (3 <= n <= 65535 and 0 < f <= 3*n):
        raise ValueError('Expected one version 6 tower with unchanged floor')
    if len(blob) != 32+7*n+6*f+4*96**3:
        raise ValueError('Incomplete tower pack or unexpected trailing data')
    vertices = np.frombuffer(blob,'<i2',3*n,32).reshape(-1,3)*.002+[x,y,z]
    faces = np.frombuffer(blob,'<u2',3*f,32+6*n).reshape(-1,3)
    if faces.max() >= n:
        raise ValueError('Tower face index outside vertex array')
    return vertices, faces


def camera(eye, bearing, roll, pitch, focal):
    a,r,t = np.deg2rad([bearing, roll, pitch])
    forward = [np.sin(a)*np.cos(t), np.sin(t), -np.cos(a)*np.cos(t)]
    right = np.array([np.cos(a), 0, np.sin(a)])
    up = np.cross(right, forward)
    axes = np.array([right*np.cos(r)+up*np.sin(r), up*np.cos(r)-right*np.sin(r), forward])

    def project(points):
        q = (points-eye) @ axes.T
        depth = np.where(q[...,2] > .05, q[...,2], np.nan)
        return q[...,:2]/depth[...,None]*[focal,-focal]+[300,200]
    return project


def edges(top, start, a, b):
    """Intersect every projected edge with integer image columns."""
    x0, x1 = a[...,0]-start, b[...,0]-start
    lo = np.maximum(0, np.ceil(np.minimum(x0,x1)))
    hi = np.minimum(len(top)-1, np.floor(np.maximum(x0,x1)))
    keep = (lo <= hi) & (abs(x1-x0) > 1e-9)
    i, last = lo[keep].astype(int), hi[keep].astype(int)
    x = x0[keep]
    y = a[...,1][keep]
    dy = (b[...,1][keep]-y)/(x1[keep]-x)
    while len(i):
        np.minimum.at(top, i, y+(i-x)*dy)
        more = i < last
        i, last = i[more]+1, last[more]
        x, y, dy = x[more], y[more], dy[more]


def ground_sky(dem, project, start, size):
    # The three narrow views all face north. The rectangle spans the entire
    # skyline interval out to 1050 m. Process adjacent rows with one-row halos.
    top = np.full(size,np.inf)
    x = np.arange(32040.,32760.5,.5)
    for z0 in np.arange(-2450.,-1392.,32.):
        z = np.arange(z0,min(z0+32.,-1392.)+.5,.5)
        row = int((z0+3072)*2)
        col = int((x[0]-31872)*2)
        world = np.empty((len(z),len(x),3))
        world[...,0],world[...,2] = x,z[:,None]
        world[...,1] = dem[row:row+len(z),col:col+len(x)]
        q = project(world)
        edges(top,start,q[:,:-1],q[:,1:])
        edges(top,start,q[:-1],q[1:])
        edges(top,start,q[1:,:-1],q[:-1,1:])
    if not np.isfinite(top).all():
        raise ValueError('Uncovered terrain column')
    return top


def mesh_sky(mesh, project, start, size):
    positions, faces = mesh
    p = project(positions)
    a,b,c = p[faces].transpose(1,0,2)
    u,v = b-a,c-a
    # A front face has negative signed area after the image Y flip.
    front = u[:,0]*v[:,1] < u[:,1]*v[:,0]
    top = np.full(size,np.inf)
    for s,e in ((a,b),(b,c),(c,a)):
        edges(top,start,s[front],e[front])
    return top


def contour(x, rows):
    """Densify the steep edge too, so a horizontal shift costs its actual width."""
    p = np.column_stack([x,rows])
    segments = []
    for a,b in zip(p,p[1:]):
        n = max(1,int(np.ceil(np.linalg.norm(b-a)*4)))
        segments.append(np.linspace(a,b,n,endpoint=False))
    return np.vstack(segments+[p[-1:]])


def half_step(x, photo, interval, tooth):
    base = photo[x == interval[0]][0]
    tip = photo[(x >= tooth[0]) & (x <= tooth[1])].min()
    return (base+tip)*.5


def front(x, rows, y):
    k = np.flatnonzero(rows <= y)
    if not len(k) or k[0] == 0:
        return np.nan
    i = k[0]
    return x[i-1]+(rows[i-1]-y)/(rows[i-1]-rows[i])


def survey():
    import laspy

    parts = []
    path = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
    with laspy.open(path) as source:
        for b in source.chunk_iterator(500000):
            x, z = np.asarray(b.x)-550000, 3650000-np.asarray(b.y)
            keep = ((x > 32595) & (x < 32612) & (z > -1465) & (z < -1440)
                    & np.isin(b.classification,[1,2]) & (b.withheld == 0)
                    & (b.number_of_returns == 1))
            parts.append(np.column_stack((x[keep],b.z[keep],z[keep])))
    return np.concatenate(parts)


def measure(x, photo, model, interval, tooth):
    mask = (x >= interval[0]) & (x <= interval[1])
    diff = model[mask]-photo[mask]
    # Include both flanks in the target. A few pixels of horizontal shift
    # can push the entire near-vertical edge outside the scoring interval.
    ref, test = contour(x,photo), contour(x,model)

    def distances(a, b):
        use = (a[:,0] >= interval[0]) & (a[:,0] <= interval[1])
        return cKDTree(b).query(a[use])[0]

    both = np.r_[distances(ref,test),distances(test,ref)]

    y = half_step(x,photo,interval,tooth)

    def tip(y):
        area = np.flatnonzero((x >= tooth[0]) & (x <= tooth[1]))
        k = area[np.argmin(y[area])]
        return f'{x[k]},{y[k]:.1f}'

    print(f'  row MAE {np.mean(abs(diff)):5.2f} px   '
          f'missing {np.maximum(diff,0).sum():6.1f} excess {np.maximum(-diff,0).sum():6.1f} px^2   '
          f'contour p90 {np.percentile(both,90):5.2f} px   '
          f'front dx {front(x,model,y)-front(x,photo,y):+5.2f} px   '
          f'tip {tip(model)} vs {tip(photo)}')


def run(path, detail, raw=False, aligned=False):
    dem = terrain()
    returns = survey() if raw else None
    offset = ALIGNMENT if aligned else np.zeros(3)
    print('Eye offset XYZ (m)', offset)
    if path.exists():
        mesh = unpack(zlib.decompress(path.read_bytes()))
        print(f'{path.name} with {len(mesh[0])} vertices, {len(mesh[1])} triangles')
    else:
        mesh = None
        print(f'{path.name} not available. Reporting terrain baseline only.')
    for frame, view in VIEWS.items():
        start, interval, tooth, rows = view[5:]
        x = np.arange(len(rows))+start
        photo = np.asarray(rows)
        project = camera(view[0]+offset,*view[1:5])
        ground = ground_sky(dem,project,start,len(rows))
        print(f'DSC_{frame} columns {interval[0]}..{interval[1]}')
        print('grid ',end='')
        measure(x,photo,ground,interval,tooth)
        model = None
        if mesh is not None:
            model = np.minimum(ground,mesh_sky(mesh,project,start,len(rows)))
            print('tower',end='')
            measure(x,photo,model,interval,tooth)
        if returns is not None:
            uv = project(returns)
            y = half_step(x,photo,interval,tooth)
            left = uv[uv[:,1] <= y,0].min()
            print(f'D24 leftmost return above row {y:.1f} at {left:.2f}, '
                  f'dx {left-front(x,photo,y):+.2f} px from photo')
        if detail:
            print('  x  photo  grid  with-tower')
            for i,u in enumerate(x):
                after = f'{model[i]:.1f}' if model is not None else '-'
                print(f'{u:3} {photo[i]:5} {ground[i]:6.1f} {after:>6}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path',type=Path,nargs='?',default=DEFAULT)
    parser.add_argument('--detail',action='store_true',help='Print every sampled column')
    parser.add_argument('--survey',action='store_true',help='Compare the leading edge to D24')
    parser.add_argument('--aligned',action='store_true',help='Apply the common DSC_3918 eye correction')
    args = parser.parse_args()
    run(args.path,args.detail,args.survey,args.aligned)

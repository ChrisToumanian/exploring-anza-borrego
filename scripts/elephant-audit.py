"""Read-only check of the Elephant Trees east bank against the original survey."""
import argparse
import json
import struct
import zlib
from pathlib import Path

import laspy
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
SITES = {'north': (-2530.,-2490.), 'south': (-2482.,-2453.)}
DEFAULT = ROOT/'public/land/cliffs/elephant.bin'
WALL3 = (32886.960, -2476.008, -2.75980)


def survey():
    file = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582652.laz'
    pieces = []
    with laspy.open(file) as las:
        for p in las.chunk_iterator(400000):
            keep = ((p.x > 582850) & (p.x < 582934) & (p.y > 3652440) & (p.y < 3652545)
                    & ((p.classification == 1) | (p.classification == 2))
                    & (p.withheld == 0) & (p.number_of_returns == 1))
            if keep.any():
                pieces.append(np.column_stack((p.x[keep]-550000,p.z[keep],
                                               3650000-np.asarray(p.y[keep]),
                                               p.classification[keep],p.point_source_id[keep])))
    return np.concatenate(pieces)


def route():
    records = json.loads((ROOT/'src/roads.json').read_bytes())
    points = np.array(next(r['points'] for r in records if r['name'] == 'Fish Creek Wash'))
    mask = (points[:,1] > -2680) & (points[:,1] < -2250) & (points[:,0] > 32800)
    points = points[mask][::-1]
    if np.any(np.diff(points[:,1]) <= 0):
        raise ValueError("Expected a monotonic local road segment")
    return lambda z: np.interp(z,points[:,1],points[:,0])


def packed():
    raw = zlib.decompress((ROOT/'public/land/gorge1.bin').read_bytes())
    a,b = np.frombuffer(raw,'u1').reshape(2,3073,3073)
    dem = (a+b.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2').astype('f4')/16-256
    return lambda x,z: map_coordinates(dem,[(z+3072)*2,(x-31872)*2],order=1)


def repeated(pts, limit):
    """Require a point from a different strip, rather than local density alone."""
    match = np.zeros(len(pts),bool)
    for strip in np.unique(pts[:,4]):
        use = pts[:,4] == strip
        other = cKDTree(pts[~use,:3])
        match[use] = other.query(pts[use,:3])[0] <= limit
    return match


def samples(pts, road):
    # Derive the wash profile only from the LAS ground classification.
    x,y,z,cls,_ = pts.T
    side = x-road(z)
    axis = np.arange(-2535,-2449)
    track = (np.abs(side) <= 2) & (cls == 2)
    floor = np.array([np.median(y[track & (abs(z-t)<1.5)]) for t in axis])
    if not np.isfinite(floor).all():
        raise ValueError('Missing reference ground along the wash')
    lift = y-np.interp(z,axis,floor)
    low = pts[(abs(lift) < .45) & (side >= -1.9)]
    low = low[repeated(low,.35)]
    high = pts[(lift > 2.5) & (lift < 26) & (side > 2) & (side < 24)]
    high = high[repeated(high,.35)]
    # Focus the score on points where a second surface is demonstrably
    # needed. Match a flat patch beneath each hit in horizontal position.
    d,idx = cKDTree(low[:,[0,2]]).query(high[:,[0,2]], k=5)
    floor_hits = low[idx]
    paired = ((d[:,0] <= .25) & (d[:,4] <= .72) &
              (np.ptp(floor_hits[:,:,1],axis=1) < .25) &
              np.any(floor_hits[:,:,3] == 2,axis=1))
    return low,high[paired],high


def dem_face(pts, dem, road):
    """First crossing of a horizontal eastbound ray on a bilinear DEM."""
    result = np.full(len(pts),np.inf)
    for i in range(0,len(pts),512):
        y,z = pts[i:i+512,1:3].T
        x = np.arange(32860.,33000.,.5)
        grid = dem(*np.broadcast_arrays(x,z[:,None]))
        crosses = (grid >= y[:,None]) & (x >= road(z)[:,None])
        row = np.flatnonzero(crosses.any(axis=1))
        col = np.argmax(crosses[row],axis=1)
        left = grid[row,col-1]
        result[i+row] = x[col-1]+.5*(y[row]-left)/(grid[row,col]-left)
    return result


def summary(name,error):
    if not len(error):
        print(' ',name,'empty')
        return
    absolute = abs(error)
    quant = np.percentile(absolute,[50,90])
    print(f'  {name:15} {len(error):5d} median signed {np.median(error):6.3f}, '
          f'abs p50/90 {quant[0]:5.3f} {quant[1]:5.3f}, '
          f'within 25/50 cm {sum(absolute<=.25):4} {sum(absolute<=.5):4}')


def meshes(path):
    """Decode the v5 blocks directly; never change survey or floor data."""
    data = zlib.decompress(path.read_bytes())
    version,count,edits = struct.unpack_from('<III',data)
    if version != 5 or not 1 <= count <= 4 or edits != 0:
        raise ValueError('Expected v5 Elephant Trees blocks without floor edits')
    start = 12
    blocks = []
    for j in range(count):
        x,y,z,n,f = struct.unpack_from('<3iII',data,start)
        start += 20
        if not 3 <= n <= 65535 or not 1 <= f <= 3*n:
            raise ValueError('Invalid vertex or face count')
        pts = np.frombuffer(data,'<i2',3*n,start).reshape(n,3)*.001+[x,y,z]
        idx = np.frombuffer(data,'<u2',3*f,start+6*n).reshape(f,3)
        start += 6*(n+f)+4*96**3+n
        blocks.append(pts[idx])
        print('block',j,'vertices',n,'triangles',f,'bounds',pts.min(0).round(2),pts.max(0).round(2))
    if start != len(data):
        raise ValueError('Bad length in v5 file')
    return np.concatenate(blocks)


def hit(tri, axis, points):
    """Lowest coordinate on each line parallel to axis. Infinity if missed.

    Group triangles by projected radius. The centroid query is conservative,
    then exact barycentric coordinates resolve the front of each solid.
    """
    out = np.full(len(points),np.inf)
    if not len(tri) or not len(points):
        return out
    projected = np.delete(tri,axis,axis=2)
    center = projected.mean(axis=1)
    radii = np.linalg.norm(projected-center[:,None,:],axis=2).max(1)
    a,b,c = projected.transpose(1,0,2)
    u,v = b-a,c-a
    det = u[:,0]*v[:,1]-u[:,1]*v[:,0]
    bins = np.ceil(np.log2(np.maximum(radii,.125)))
    for k in np.unique(bins):
        ids = np.flatnonzero((bins == k) & (abs(det)>1.e-12))
        if not len(ids):
            continue
        tree = cKDTree(center[ids])
        for offset in range(0,len(points),512):
            query = cKDTree(points[offset:offset+512])
            pairs = query.sparse_distance_matrix(tree,2.**k+1.e-8,output_type='ndarray')
            pi,ti = pairs['i']+offset,ids[pairs['j']]
            dx,dy = (points[pi]-a[ti]).T
            s = (dx*v[ti,1]-dy*v[ti,0])/det[ti]
            t = (dy*u[ti,0]-dx*u[ti,1])/det[ti]
            ok = (s >= -1.e-8) & (t >= -1.e-8) & (s+t <= 1+1.e-8)
            w = tri[ti,:,axis]
            h = w[:,0]*(1-s-t) + w[:,1]*s + w[:,2]*t
            np.minimum.at(out,pi[ok],h[ok])
    return out


def seams(tri, dem):
    """Bound edge exposure along each piece of the bilinear height grid."""
    vertices,ids = np.unique(tri.reshape(-1,3),axis=0,return_inverse=True)
    faces = ids.reshape(-1,3)
    sides = np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]])
    edge,counts = np.unique(np.sort(sides,axis=1),axis=0,return_counts=True)
    boundary = vertices[edge[counts == 1]]
    if not len(boundary):
        print('No open edges')
        return
    parts = []
    for a,b in boundary:
        cuts = [0.,1.]
        for j in (0,2):
            lo,hi = sorted([a[j]*2,b[j]*2])
            for post in range(int(np.floor(lo))+1,int(np.ceil(hi))):
                cuts.append((post*.5-a[j])/(b[j]-a[j]))
        p = a+np.unique(cuts)[:,None]*(b-a)
        parts.append(np.stack((p[:-1],p[1:]),axis=1))
    left,right = np.concatenate(parts).transpose(1,0,2)
    def above(p):
        return p[:,1]-dem(p[:,0],p[:,2])
    # Inside a single grid cell, Y minus bilinear terrain is quadratic
    # along a straight edge. Check a possible interior maximum too.
    l,r,m = above(left),above(right),above((left+right)*.5)
    curve = 2*(l+r-2*m)
    slope = r-l-curve
    t = np.clip(-slope/(2*np.minimum(curve,-1.e-12)),0.,1.)
    peak = np.maximum.reduce((l,r,above(left+t[:,None]*(right-left))))
    print(f'Seams: {len(boundary)} open edges, {sum(counts>2)} overused edges, '
          f'{sum(peak>0)} exposed intervals, min burial {-peak.max():.3f} m')


def clearance(tri, road, dem):
    # Any centered Defender yaw fits in a disk with radius 2.5 m.
    # Bound the radius of every low triangle, including its interior.
    z = np.arange(-2534.,-2449.,.04)
    line = np.column_stack((road(z),z))
    step = np.linalg.norm(np.diff(line,axis=0),axis=1).max()
    ceiling = dem(*line.T).max()+2.35
    low = tri[tri[:,:,1].min(1) < ceiling][:,:,[0,2]]
    if len(low):
        mid = low.mean(1)
        radius = np.linalg.norm(low-mid[:,None,:],axis=2).max(1)
        lower = (cKDTree(line).query(mid)[0]-radius).min()-step*.5
        print(f'  Road minimum horizontal separation bound at Y < {ceiling:.2f}: '
              f'{lower:.3f} m, disk margin {lower-2.5:.3f} m')
    else:
        print(f'  No triangles below conservative overhead limit {ceiling:.2f}')

    # Clip each candidate triangle against the wall3 oriented body box.
    # Query its entire horizontal footprint, including corners and mirrors.
    x,z,angle = WALL3
    dx,dz = tri[:,:,0]-x,tri[:,:,2]-z
    side = dx*np.cos(angle)+dz*np.sin(angle)
    fore = dx*np.sin(angle)-dz*np.cos(angle)
    planes = ((0,1,1.03),(0,-1,1.03),(2,1,1.95),(2,-1,2.25))
    local = np.stack((side,tri[:,:,1],fore),axis=2)
    for axis,sign,limit in planes:
        local = local[(sign*local[:,:,axis]).min(1) <= limit]
    minimum = np.inf
    for face in local:
        poly = list(face)
        for axis,sign,limit in planes:
            clipped = []
            for a,b in zip(poly,poly[1:]+poly[:1]):
                da,db = sign*a[axis]-limit,sign*b[axis]-limit
                if da <= 0:
                    clipped.append(a)
                if (da <= 0) != (db <= 0):
                    clipped.append(a+da/(da-db)*(b-a))
            poly = clipped
        if poly:
            minimum = min(minimum,min(p[1] for p in poly))
    s,f = np.meshgrid([-.741,.741],[-1.189,1.189])
    ground = dem(x+s*np.cos(angle)+f*np.sin(angle),z+s*np.sin(angle)-f*np.cos(angle)).max()
    print(f'  wall3 max wheel Y {ground:.3f}, lowest mesh over footprint {minimum:.3f}, '
          f'margin above 2.35 m {minimum-ground-2.35:.3f}')


def training_data():
    # Match the builder's area and local float precision, retaining LAS
    # point-source IDs omitted by the three-column cache.
    file = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582652.laz'
    pieces = []
    with laspy.open(file) as las:
        for p in las.chunk_iterator(400000):
            keep = ((p.x > 582855) & (p.x < 582940) & (p.y > 3652444) & (p.y < 3652548)
                    & (p.classification <= 2))
            if keep.any():
                pieces.append(np.column_stack((p.x[keep]-582000,p.z[keep]-104,
                                               3654608-np.asarray(p.y[keep]),p.point_source_id[keep])))
    return np.concatenate(pieces).astype('f4')+[32000,104,-4608,0]


def holdout():
    """Omit one complete LAS strip at a time from the side model in RAM."""
    from elephant import SITES as builds, sections, triangulate
    from shelves import encode

    data = training_data()
    road,dem = route(),packed()
    _,pts,_ = samples(survey(),road)
    inside = np.zeros(len(pts),bool)
    for start,end in SITES.values():
        inside |= (pts[:,2]>=start) & (pts[:,2]<=end)
    pts = pts[inside]
    error = dem_face(pts,dem,road)-pts[:,0]
    for strip in np.unique(pts[:,4]):
        train = data[data[:,3] != strip,:3]
        for site in builds:
            use = (pts[:,4] == strip) & (pts[:,2]>=site[0]) & (pts[:,2]<=site[1])
            if not use.any():
                continue
            side,back,zz,yy = sections(site,dem,train)
            v,f = triangulate(side,back,zz,yy,site[-1],dem)
            # Weld and quantize exactly as in the side model. Omit lighting.
            buf,_ = encode(v,f,np.zeros(len(v)))
            x,y,z,n,count = struct.unpack_from('<3iII',buf)
            v = np.frombuffer(buf,'<i2',3*n,20).reshape(-1,3)*.001+[x,y,z]
            f = np.frombuffer(buf,'<u2',3*count,20+6*n).reshape(-1,3)
            pred = hit(v[f],0,pts[use,1:3])
            error[use] = np.minimum(error[use],pred-pts[use,0])
        summary(f'held back {strip:.0f}',error[pts[:,4]==strip])
    for name,(start,end) in SITES.items():
        summary(name+' holdout',error[(pts[:,2]>=start)&(pts[:,2]<=end)])
    summary('all holdouts',error)


def report(tri):
    dem,road = packed(),route()
    low,visible,high = samples(survey(),road)
    for name,(start,end) in SITES.items():
        print(name,start,end)
        floor = low[(low[:,2]>=start)&(low[:,2]<=end)]
        trail = floor[:,0]-road(floor[:,2]) <= 1.9
        surface = dem(floor[:,0],floor[:,2])
        dy = surface-floor[:,1]
        summary('floor road',dy[trail])
        summary('floor shoulder',dy[~trail])
        pts = visible[(visible[:,2]>=start)&(visible[:,2]<=end)]
        old = dem_face(pts,dem,road)
        summary('east DEM',old-pts[:,0])
        if tri is None:
            continue
        new = hit(tri,0,pts[:,1:3])
        final = np.minimum(old,new)
        error = final-pts[:,0]
        print('  First hit on added rock',sum(new < old),'of',len(pts))
        summary('east combined',error)
        for strip in np.unique(pts[:,4]):
            summary(f'strip {strip:.0f}',error[pts[:,4] == strip])
        # Reverse check. Count evenly spaced sightlines into the new front
        # and measure how close those faces lie to repeated laser returns.
        yy,zz = np.meshgrid(np.arange(121.,142.,.25),np.arange(start,end,.25))
        yz = np.column_stack((yy.ravel(),zz.ravel()))
        xx = hit(tri,0,yz)
        q = np.column_stack((xx,yz))[np.isfinite(xx)]
        q = q[q[:,0] < dem_face(q,dem,road)-.15]
        if len(q):
            dist = cKDTree(high[:,:3]).query(q)[0]
            print('  Reverse coverage within 0.50 / 1 m:',sum(dist<=.5),sum(dist<=1),'of',len(q))
        # Only compare supported wash sand that the height grid still preserves.
        valid = (~trail) & (abs(dy) < .15)
        gap = hit(tri,1,floor[valid][:,[0,2]])-surface[valid]
        print('  Verified shoulder below 2.35 m clearance:',sum(gap<2.35),
              'of',sum(valid),'samples. Overhead hits',sum(np.isfinite(gap)),
              'minimum gap',np.round(gap.min(initial=np.inf),3))
    if tri is not None:
        seams(tri,dem)
        clearance(tri,road,dem)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('mesh',type=Path,nargs='?',default=DEFAULT)
    args.add_argument('--baseline',action='store_true',help='measure only the original grid')
    args.add_argument('--holdout',action='store_true',help='also rebuild the side fit without each strip in turn')
    opt = args.parse_args()
    report(None if opt.baseline else meshes(opt.mesh))
    if opt.holdout:
        holdout()

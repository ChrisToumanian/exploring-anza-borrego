"""Survey and vehicle checks for the north narrows in Fish Creek Wash."""
import argparse
import json
import runpy
import struct
import zlib
from pathlib import Path

import laspy
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
audit = runpy.run_path(str(ROOT/'scripts/elephant-audit.py'))
hit, seams = audit['hit'], audit['seams']
summary, repeated = audit['summary'], audit['repeated']
DEFAULT = ROOT/'public/land/cliffs/north.bin'
WALL1 = (32840.091,-3325.680,3.06589)
FRAMES = {
    'west': ((32841,-3304),(-1,0),-36,38),
    'cap': ((32890,-3211),(-.8,.6),-55,-16),
    'bend': ((32890,-3211),(-.8,.6),-14,33)
}


def survey():
    path = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582653.laz'
    pieces = []
    with laspy.open(path) as las:
        for p in las.chunk_iterator(400000):
            keep = ((p.x > 582780) & (p.x < 582945) & (p.y > 3653140) & (p.y < 3653375)
                    & (p.classification <= 2)
                    & (p.withheld == 0) & (p.number_of_returns == 1))
            if keep.any():
                pieces.append(np.column_stack((p.x[keep]-550000,p.z[keep],
                                               3650000-np.asarray(p.y[keep]),
                                               p.classification[keep],p.point_source_id[keep])))
    return np.concatenate(pieces)


def route():
    records = json.loads((ROOT/'src/roads.json').read_bytes())
    points = np.array(next(r['points'] for r in records if r['name'] == 'Fish Creek Wash'))
    mask = (points[:,1] > -3360) & (points[:,1] < -3180) & (points[:,0] > 32800) & (points[:,0]<32945)
    line = points[mask][::-1]
    return np.concatenate([np.linspace(a,b,int(np.ceil(np.linalg.norm(b-a)/.04)),endpoint=False)
                           for a,b in zip(line,line[1:])] + [line[-1:]])


def packed():
    raw = zlib.decompress((ROOT/'public/land/gorge0.bin').read_bytes())
    a,b = np.frombuffer(raw,'u1').reshape(2,3073,3073)
    dem = (a+b.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2').astype('f4')/16-256
    return lambda x,z: map_coordinates(dem,[(z+4608)*2,(x-31872)*2],order=1)


def local(frame, points):
    (x,z),(u,v),_,_ = frame
    X,Y,Z = np.moveaxis(points[...,:3],-1,0)
    return np.stack(((X-x)*u+(Z-z)*v,Y,(X-x)*v-(Z-z)*u),axis=-1)


def position(frame, depth, station):
    (x,z),(u,v),_,_ = frame
    return x+depth*u+station*v,z+depth*v-station*u


def front(frame,tri):
    # Match the renderer's front-face culling for horizontal rays. The
    # change of basis reverses handedness, so positive area faces the wash.
    side = local(frame,tri)
    a,b,c = side[:,:,1:].transpose(1,0,2)
    u,v = b-a,c-a
    return side[u[:,0]*v[:,1] > u[:,1]*v[:,0]]


def profile(road, pts):
    ground = pts[pts[:,3]==2]
    by_station = cKDTree(ground[:,[0,2]]).query_ball_point(road[::25],2.)
    if not all(by_station):
        raise ValueError('Missing class 2 samples on the road')
    return np.array([np.median(ground[ids,1]) for ids in by_station])



def start_depth(frame, road):
    d,_,s = local(frame,np.insert(road,1,0,axis=1)).T
    end = np.argmax(s)+1
    if np.any(np.diff(s[:end]) <= 0):
        raise ValueError('Expected one approach direction on this stretch')
    return lambda q: np.interp(q,s[:end],d[:end])


def samples(pts, road, frame, floor):
    # A high hit with four nearby low returns, including classified ground.
    # Keep the single-strip west face and report repetition separately.
    d,y,s = local(frame, pts).T
    _,_,start,end = frame
    side = d-start_depth(frame,road)(s)
    near = (s>=start) & (s<end) & (side>-2.5) & (side<30.)
    src = pts[near]
    idx = cKDTree(road[::25]).query(src[:,[0,2]])[1]
    delta = src[:,1] - floor[idx]
    low = src[abs(delta) < 1.5]
    high = src[delta > 3.6]
    d,idx = cKDTree(low[:,[0,2]]).query(high[:,[0,2]],k=4)
    base = low[idx]
    dense = (d[:,0]<=.20) & (d[:,3]<=.82) & (np.ptp(base[:,:,1],axis=1)<.25)
    paired = dense & (base[:,:,3]==2).any(axis=1)
    repeat_low = np.ptp(base[:,:,4],axis=1)>0
    repeat_high = repeated(high,.6)
    return low,high[paired],high,repeat_low[paired],repeat_high[paired]


def dem_face(frame, dem, road, yz):
    """First crossing along a horizontal ray from the mapped road.

    Split the ray at each X and Z gridline. At an oblique angle the
    elevation within a cell is quadratic; find its maximum before solving
    for the first upward crossing. Leave a miss at positive infinity.
    """
    (x,z),(u,v),_,_ = frame
    offset = start_depth(frame,road)
    result = np.full(len(yz),np.inf)
    for i in range(0,len(yz),512):
        y,s = yz[i:i+512].T
        lo = offset(s)[:,None]
        hi = np.full_like(lo,80.)
        crossings = [lo,hi]
        for origin,axis in ((x+s*v,u),(z-s*u,v)):
            if axis == 0:
                continue
            extent = np.stack((origin+lo[:,0]*axis,origin+hi[:,0]*axis))
            posts = np.arange(np.floor(2*extent.min()),np.ceil(2*extent.max())+1)*.5
            t = (posts-origin[:,None])/axis
            crossings.append(t.clip(lo,hi))
        grid = np.sort(np.column_stack(crossings),axis=1)
        left, right = grid[:,:-1],grid[:,1:]
        values = dem(*position(frame,grid,s[:,None])).astype('f8')
        a,b = values[:,:-1],values[:,1:]
        m = dem(*position(frame,(left+right)*.5,s[:,None])).astype('f8')
        curve = 2*(a+b-2*m)
        slope = b-a-curve
        t = np.clip(-slope/(2*np.minimum(curve,-1.e-12)),0.,1.)
        peak = a+t*(slope+t*curve)
        ok = np.maximum(peak,b) >= y[:,None]
        row = np.flatnonzero(ok.any(axis=1))
        col = np.argmax(ok[row],axis=1)
        hi = np.where(peak[row,col] >= y[row], t[row,col], 1.)
        lo = np.zeros_like(hi)
        for _ in range(15):
            mid = (lo+hi)*.5
            below = a[row,col]+mid*(slope[row,col]+mid*curve[row,col]) < y[row]
            lo,hi = np.where(below,mid,lo),np.where(below,hi,mid)
        result[i+row] = left[row,col]+(right[row,col]-left[row,col])*hi
    return result


def block(data,start):
    x,y,z,n,f = struct.unpack_from('<3iII',data,start)
    start += 20
    if not 3 <= n <= 65535 or not 1 <= f <= 3*n:
        raise ValueError('Invalid vertex or face count')
    pts = np.frombuffer(data,'<i2',3*n,start).reshape(n,3)*.002+[x,y,z]
    idx = np.frombuffer(data,'<u2',3*f,start+6*n).reshape(f,3)
    return pts,idx,start+6*(n+f)


def meshes(path):
    """Decode v6 blocks without running the renderer or altering the floor."""
    source = path.read_bytes()
    data = zlib.decompress(source)
    version,count,edits = struct.unpack_from('<III',data)
    if version != 6 or count != 3 or edits != 0:
        raise ValueError('Expected three v6 blocks without floor edits')
    print(path.name,len(source),'bytes')
    start = 12
    blocks = []
    for j in range(count):
        pts,idx,start = block(data,start)
        start += 4*96**3+len(pts)
        blocks.append(pts[idx])
        print('block',j,'vertices',len(pts),'triangles',len(idx),'bounds',pts.min(0).round(2),pts.max(0).round(2))
    if start != len(data):
        raise ValueError('Bad length in v6 file')
    return np.concatenate(blocks)


def envelope(tri,road,dem):
    # Conservative separation from a 2.5 m disk swept along the road.
    # Bound every triangle by a horizontal disk and its lowest vertex.
    step = np.linalg.norm(np.diff(road,axis=0),axis=1).max()
    # Include every corner of every terrain cell under the centerline,
    # even cells crossed only between two samples.
    x,z = np.round(road.T*2)*.5
    center_y = np.maximum.reduce([dem(x+i*.5,z+j*.5)
                                  for i in (-1,0,1) for j in (-1,0,1)])
    low = tri[tri[:,:,1].min(1) <= center_y.max()+2.35+5.]
    projected = low[:,:,[0,2]]
    mid = projected.mean(1)
    radius = np.linalg.norm(projected-mid[:,None,:],axis=2).max(1)
    minimum = 5.
    for i in range(0,len(road)-1,250):
        distance = cKDTree(road[i:i+251]).query(mid)[0]
        lateral = np.maximum(0,distance-radius-step*.5-2.5)
        vertical = np.maximum(0,low[:,:,1].min(1)-center_y[i:i+251].max()-2.35)
        clearance = np.hypot(lateral,vertical)
        if len(clearance) and minimum > clearance.min():
            minimum = clearance.min()
    print(f'Graded road envelope minimum separation bound {minimum:.3f} m')


def clearance(tri, road, dem):
    """Conservative clearance at the road and at the wall1 inspection point."""
    step = np.linalg.norm(np.diff(road,axis=0),axis=1).max()
    ceiling = dem(*road.T).max()+2.35
    low = tri[tri[:,:,1].min(1) <= ceiling][:,:,[0,2]]
    if len(low):
        mid = low.mean(1)
        radius = np.linalg.norm(low-mid[:,None,:],axis=2).max(1)
        bound = cKDTree(road).query(mid)[0]-radius-step*.5
        print(f'Road below {ceiling:.3f}, nearest triangle at least {bound.min():.3f} m, '
              f'margin over 2.5 m radius {bound.min()-2.5:.3f} m near',mid[bound.argmin()].round(3))
    else:
        print(f'No mesh triangles below road ceiling {ceiling:.3f}')

    envelope(tri,road,dem)

    # Clip to four planes of the oriented footprint, including mirrors.
    x,z,theta = WALL1
    u,v = np.cos(theta),np.sin(theta)
    dx,dz = tri[:,:,0]-x,tri[:,:,2]-z
    box = np.stack((dx*u+dz*v,tri[:,:,1],dx*v-dz*u),axis=2)
    planes = ((0,1,1.03),(0,-1,1.03),(2,1,1.95),(2,-1,2.25))
    for axis,sign,limit in planes:
        box = box[(sign*box[:,:,axis]).min(1) <= limit]
    minimum = np.inf
    for face in box:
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
    floor = dem(x+s*u+f*v,z+s*v-f*u).max()
    print(f'wall1 max wheel Y {floor:.3f}, lowest mesh {minimum:.3f}, '
          f'margin above 2.35 m {minimum-floor-2.35:.3f} m')


def reverse(name, frame, dem, road, side, high):
    """Check projected wall area as well as individual laser locations."""
    _,_,start,end = frame
    yy,ss = np.meshgrid(np.arange(104.,196. if name == 'west' else 166.,.5),
                        np.arange(start,end,.5))
    yz = np.column_stack((yy.ravel(),ss.ravel()))
    mesh = hit(side,0,yz)
    lands = np.isfinite(mesh)
    face = np.column_stack((mesh[lands],yz[lands]))
    face = face[face[:,0] < dem_face(frame,dem,road,face[:,1:])-.15]
    if len(face):
        source = local(frame,high)
        dist = cKDTree(source).query(face)[0]
        print('  Reverse coverage within 0.5 / 1 / 2 m:',sum(dist<=.5),
              sum(dist<=1),sum(dist<=2),'of',len(face))
        before = face[:,0] < start_depth(frame,road)(face[:,2])
        print('  Projections across road center:',sum(before))


def validate(pts, tri, dem, road, do_reverse):
    obs = pts[pts[:,3]>=1]
    floor = profile(road,obs)
    results = {}
    combined = []
    for name,frame in FRAMES.items():
        print(name,frame[2:])
        low,sel,high,rep_low,rep_high = samples(obs,road,frame,floor)
        print('  Second strip on floor / wall / both:',sum(rep_low),sum(rep_high),
              sum(rep_low & rep_high),'of',len(sel))
        ground = low[low[:,3]==2]
        dist = cKDTree(road).query(ground[:,[0,2]])[0]
        d,y,s = local(frame,ground).T
        shoulder = (dist>1.9) & (d>start_depth(frame,road)(s))
        surface = dem(ground[:,0],ground[:,2])
        dy = surface-y
        summary('floor road',dy[dist<=1.9])
        summary('floor shoulder',dy[shoulder])

        obs_frame = local(frame,sel)
        old = dem_face(frame,dem,road,obs_frame[:,1:])
        if not np.isfinite(old).all():
            raise ValueError('Ray missed the elevation model')
        summary('grid',old-obs_frame[:,0])
        results[name] = (obs_frame,old,sel[:,4],rep_high)
        if tri is None:
            continue
        visible = (abs(dy)<.15) & shoulder
        gap = hit(tri,1,ground[visible][:,[0,2]])-surface[visible]
        print('  Shoulder below 2.35 m:',sum(gap<2.35),'of',len(gap),
              'overhead hits',sum(np.isfinite(gap)),'min gap',round(gap.min(initial=np.inf),3))

        side = front(frame,tri)
        new = hit(side,0,obs_frame[:,1:])
        error = np.minimum(old,new)-obs_frame[:,0]
        combined.append(error)
        print('  First hit on added rock',sum(new<old),'of',len(sel))
        summary('combined',error)
        summary('wall repeat',error[rep_high])
        summary('both repeated',error[rep_high & rep_low])
        for strip in np.unique(sel[:,4]):
            summary(f'source {strip:.0f}',error[sel[:,4]==strip])
        i = abs(error).argmax()
        print('  Worst horizontal residual',round(error[i],3),'m at',sel[i,:3])
        if do_reverse:
            reverse(name,frame,dem,road,side,high)
    if tri is not None:
        summary('all sites',np.concatenate(combined))
        seams(tri,dem)
        clearance(tri,road,dem)
    return results


def holdout(cloud,dem,results):
    """Refit each face without one flight strip and check only that strip."""
    from north import SITES, geometry
    from shelves import encode
    errors = {}
    repeats = {}
    omitted = {}
    for name,frame in FRAMES.items():
        site = next(site for site in SITES if site[:4] == frame)
        observed,original,ids,repeat = results[name]
        prediction = original.copy()
        for source in np.unique(ids):
            train = cloud[cloud[:,4]!=source,:3]
            use = ids == source
            verts,faces,center,_ = geometry(site,dem,train)
            buf,_ = encode(verts,faces,np.zeros(len(verts)),center=center,units=500)
            p,idx,_ = block(buf,0)
            new = hit(front(frame,p[idx]),0,observed[use,1:])
            prediction[use] = np.minimum(original[use],new)
            diff = prediction[use]-observed[use,0]
            omitted.setdefault(source,[]).append(diff)
            summary(f'{name} {source:.0f}',diff)
        errors[name] = prediction-observed[:,0]
        repeats[name] = errors[name][repeat]
    for name in FRAMES:
        summary(name+' holdout',errors[name])
        summary(name+' repeat',repeats[name])
    for source,values in omitted.items():
        summary(f'held back {source:.0f}',np.concatenate(values))
    summary('all holdouts',np.concatenate(list(errors.values())))
    summary('repeated hits',np.concatenate(list(repeats.values())))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mesh',type=Path,nargs='?',default=DEFAULT)
    parser.add_argument('--baseline',action='store_true',help='score just the original grid')
    parser.add_argument('--holdout',action='store_true',help='refit without one flight strip at a time')
    parser.add_argument('--quick',action='store_true',help='skip evenly spaced reverse coverage')
    opt = parser.parse_args()
    data,dem = survey(),packed()
    scores = validate(data,None if opt.baseline else meshes(opt.mesh),dem,route(),not opt.quick)
    if opt.holdout:
        holdout(data,dem,scores)

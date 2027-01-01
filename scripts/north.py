"""Reconstruct three high faces above the north end of Split Mountain Gorge."""
import argparse
import struct
import zlib
from pathlib import Path

import laspy
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, minimum_filter
from scipy.spatial import cKDTree
from scipy.sparse import diags, kronsum
from scipy.sparse.linalg import spsolve

from elephant import triangulate, local_shade
from shelves import CACHE, grid, sampler, encode, sky_coverage
from strata import smooth

# Origin in plan, axis toward the wall, limits along tangent, bottom and
# top elevations, sampling interval, approximate vertex budget.
SITES = [
    ((32890,-3211),(-.8,.6),-14,33,103,155,.10,53000),
    ((32890,-3211),(-.8,.6),-55,-16,103,161,.10,44000),
    ((32841,-3304),(-1.,0.),-36,38,102,195,.125,60300)
]
WIDTH = 128


def samples():
    # The volumetric normal cache begins above the wash here. Read down
    # to the sand, preserving source IDs for leave-one-flight-out tests.
    path = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582653.laz'
    dest = CACHE/'north-raw.npy'
    if not dest.exists():
        pieces = []
        with laspy.open(path) as las:
            for b in las.chunk_iterator(512000):
                p = np.column_stack((b.x-550000,b.z,3650000-np.asarray(b.y),
                                     b.classification,b.number_of_returns,b.withheld,b.point_source_id))
                x,y,z = p[:,:3].T
                pieces.append(p[(x>32780)&(x<32945)&(z>-3375)&(z< -3140)])
        np.save(dest,np.concatenate(pieces))
    p = np.load(dest)
    return p[(p[:,3]<=2)&(p[:,4]==1)&(p[:,5]==0)][:,[0,1,2,6]]


def axes(site):
    c,n = np.asarray(site[0]),np.asarray(site[1])
    return c,n,np.array([n[1],-n[0]])


def basis(t):
    """Four uniform cubic B-spline coefficients in one dimension."""
    u = t-np.floor(t)
    return np.array([(1-u)**3,4-6*u*u+3*u**3,1+3*u+3*u*u-3*u**3,u**3])/6


def approximate(points, z, y, scale, residual, confidence):
    # Splat the weighted least-squares correction to neighbouring knots.
    # Evaluate at both the samples (for the next residual) and the surface.
    u,v = (points[:,2]-z[0])/scale,(points[:,1]-y[0])/scale
    i,j = np.floor(u).astype(int)+2,np.floor(v).astype(int)+2
    a,b = basis(u),basis(v)
    norm = np.sum(a*a,axis=0)*np.sum(b*b,axis=0)
    nx,ny = int(np.ptp(z)/scale)+8,int(np.ptp(y)/scale)+8
    delta,total = np.zeros((2,nx*ny))
    for r,s in np.ndindex(4,4):
        address = (i+r)*ny+j+s
        w = a[r]*b[s]
        support = w*w*confidence
        total += np.bincount(address,weights=support,minlength=nx*ny)
        delta += np.bincount(address,weights=support*w*residual/norm,minlength=nx*ny)
    knots = (delta/(total+.005)).reshape(nx,ny)
    values = map_coordinates(knots,[u+3,v+3],order=3,prefilter=False)
    rows = (z-z[0])/scale+3
    cols = (y-y[0])/scale+3
    field = map_coordinates(knots,np.meshgrid(rows,cols,indexing='ij'),order=3,prefilter=False)
    return field,values


def multilevel(p, back, zz, yy, step):
    # Where several layers hit the same part of the side view, lean toward
    # the nearest connected layer. Do not pull the front into an unseen ledge.
    z,y = np.meshgrid(zz,yy,indexing='ij')
    location = np.array([(p[:,2]-zz[0])/step,(p[:,1]-yy[0])/step])
    indices = np.rint(location).astype(int)
    front = np.full_like(back,np.inf)
    np.minimum.at(front,tuple(indices),p[:,0])
    foreground = minimum_filter(front,size=2*round(.37/step)+1)[tuple(indices)]
    nearer = p[:,0]-foreground
    confidence = .0001+.9999/(1.+(np.maximum(0.,nearer-.25)/.45)**3)
    # Smooth the contour across single grid steps before estimating the
    # broad lean. Refine only residuals at increasingly fine knot spacings.
    predicted = gaussian_filter(back,(.82/step,.51/step))
    error = p[:,0]-map_coordinates(predicted,location,order=1)
    for scale in (6.4,3.2,1.6,.8,.40,.20):
        limit = scale*2.8+.13
        weight = confidence/np.sqrt(1.+(error/limit)**2)
        change,delta = approximate(p,zz,yy,scale,error,weight)
        predicted += change
        error -= delta
    # Suppress extrapolation over broad blind areas in the centre of the
    # west bank. The coarse terms above remain continuous between strips.
    dist = cKDTree(p[:,[2,1]]).query(np.stack((z,y),axis=-1),k=3)[0]
    return predicted,dist[:,:,0],dist[:,:,2]


def bridge(face, distance, step):
    """Continue measured curvature into holes at half-metre resolution."""
    stride = round(.5/step)
    coarse = face[::stride,::stride]
    support = 1.-smooth(.32,1.39,distance[::stride,::stride])
    def lap(n):
        diag = np.full(n,2.)
        diag[[0,-1]] = 1.
        return diags([-1.,diag,-1.],[-1,0,1],shape=(n,n))
    # Small membrane energy discourages overshoot at unclear boundaries.
    L = kronsum(lap(coarse.shape[1]),lap(coarse.shape[0]),format='csr')
    w = support.ravel()**2*1.24+.00015
    A = L@L+.06*L+diags(w)
    fitted = spsolve(A,w*coarse.ravel()).reshape(coarse.shape)
    chart = np.indices(face.shape)/stride
    return map_coordinates(fitted,chart,order=3,mode='nearest')


def relief(zz,yy,seed,tall):
    """Break the interpolated stretches into dipping beds and eroded spurs."""
    z,y = np.meshgrid(zz,yy,indexing='ij')
    rng = np.random.default_rng(seed)
    def field(w,h):
        u,v = (z-zz[0])/w,(y-yy[0])/h
        noise = rng.standard_normal((int(u.max())+5,int(v.max())+5))
        return map_coordinates(noise,[u+1,v+1],order=3)
    wide = field(6.4,4.)
    random = field(1.7,1.1)
    chips = field(.48,.36)
    slope = .018 if tall else -.014
    rake = y+slope*z+.21*wide+.061*random+.024*chips
    # Interrupted resistant steps within a finer rock matrix.
    def series(coord,lo,hi):
        lines = [coord.min()-1.]
        while lines[-1]<=coord.max()+1.:
            lines.append(lines[-1]+rng.uniform(lo,hi))
        lines = np.asarray(lines)
        i = np.searchsorted(lines,coord)-1
        a,b = lines[i],lines[i+1]
        return coord-a,b-coord,rng.uniform(.25,1.,len(lines))[i]
    a,b,strength = series(rake,3.6,6.9)
    step = smooth(0.,.72,a)*(1.-smooth(.32,2.7,a))
    large = (.18+step*.53-.33*(1.-smooth(.02,.38,b)))*strength
    a,b,strength = series(rake+.06*random+.017*chips,.39,1.42)
    plane = smooth(.0,.23,a)*(1.-smooth(.23,1.32,a))-.64*(1.-smooth(.0,.18,b))
    # The ends of thin layers disappear into larger broken gravel beds.
    lens = smooth(-.92,.81,field(3.5,1.6))
    split = z+.17*y+.29*wide+.085*random+.034*chips
    left,right,angle = series(split,1.5,6.7)
    joint = (1.-smooth(.025,.38,np.minimum(left,right)))*angle
    broken = field(.75,.65)
    rubble = field(.23,.22)
    ledge = large*(.46+.59*lens)+.143*plane*strength
    wear = .22*wide+.116*random+.089*broken+.048*chips+.032*rubble
    return ledge+wear-.41*joint*soft_break(yy[None,:],broken)


def soft_break(y,noise):
    return .28+.72*smooth(-.6,.6,noise+.35*np.sin(y*.8))


def surface(site, height, points):
    c,n,t = axes(site)
    _,_,start,end,bottom,top,step,_ = site
    tall = n[0]==-1.
    zz = np.arange(start,end+.01,step)
    yy = np.arange(bottom,top+.01,step)
    z,y = np.meshgrid(zz,yy,indexing='ij')

    def bank(depth,station):
        return height(c[0]+depth*n[0]+station*t[0],c[1]+depth*n[1]+station*t[1])
    d = np.arange(-12.,100.,.08)
    h = bank(d[None,:],zz[:,None])
    # Floor follows the low returns in the middle of the wash. Ignore
    # the outer bank across the road when tracing the rock behind them.
    floor = np.percentile(h[:,(d>-9)&(d<0)],8,axis=1)
    floor = gaussian_filter(floor,.96/step)
    h = np.maximum.accumulate(np.where(d[None,:]<-6.,floor[:,None],h),axis=1)
    back = np.array([np.interp(yy,row,d) for row in h])
    # Limit to the volume on the inner side of this curve. Use laser
    # returns from the face and top, including unclassified single returns.
    plan = points[:,[0,2]]-c
    p = np.column_stack((plan@n,points[:,1],plan@t))
    p = p[(p[:,2]>start)&(p[:,2]<end)&(p[:,1]>bottom)&(p[:,1]<top)]
    ix = ((p[:,2]-start)/step,(p[:,1]-bottom)/step)
    delta = map_coordinates(back,ix,order=1)-p[:,0]
    above = p[:,1]-np.interp(p[:,2],zz,floor)
    p = p[(above>1.94)&(p[:,0]>-5.8)&(p[:,0]<30.)&(delta>-3.)&(delta<21.)]
    neighbors = cKDTree(p).query(p,k=3)[0][:,2]
    p = p[neighbors<1.34]
    target,d1,d3 = multilevel(p,back,zz,yy,step)
    # Seeded, variable relief emphasizes missing detail. Near a measured
    # group, let the survey constrain the physical surface directly.
    addition = relief(zz,yy,10217-start,tall)
    trust = (1.-smooth(.10,1.15,d1))*(1.-smooth(.62,2.45,d3))
    spans = bridge(target,d1,step)
    gap = smooth(.55,2.17,d1)
    target += gap*np.clip(spans-target,-7.,6.)
    target -= addition*(1.12-1.01*trust)
    # At steep toes the sampled DEM can protrude through weakly observed
    # interpolants in vertical strips. Fill those windows with a shallow
    # offset from a smoothed lateral section, preserving supported returns.
    rise = y-floor[:,None]
    broad = gaussian_filter(back,(.81/step,.47/step))
    toe = smooth(2.8,4.8,rise)*(1.-smooth(14.,26.,rise))
    steep = 1.-smooth(.42,1.16,np.abs(np.gradient(broad,step,axis=1)))
    profile = broad-.68-.88*addition
    window = toe*steep*smooth(.15,1.05,d1)
    delta = target-profile
    target -= .5*window*(delta+np.sqrt(delta**2+.04))
    distance = 1.-smooth(5.,22. if tall else 13.,d1)
    # Ease into rock at the ends. Close the margins well under the DEM
    # even where its contour is nearly level or the upper face retreats.
    margin = np.minimum(z-start,end-z)
    edge = smooth(.62,4.0,margin+np.clip(.79*addition,-.5,.5))
    limit = smooth(.38,3.45,top-y)
    extent = 1.-smooth(28.,38.,gaussian_filter(back,.57/step))
    lower = 2.52+.44*np.sin(z*.73)+.24*np.cos(z*2.32)
    foot = smooth(np.maximum(2.47,lower),np.maximum(4.05,lower+2.28),rise)
    weight = distance*edge*limit*foot*extent
    # A second ridge can be tens of metres behind a low notch. Ease
    # into the first one and turn down into it at the ends, instead of
    # dragging triangles across the blind gully to the next contour.
    inner = gaussian_filter(back,.83/step)+.93
    side = inner+(target-inner)*weight
    side = np.maximum(side,inner-24.)
    side = gaussian_filter(side,.53)
    side = gaussian_filter(side,.34/step)*(1.-smooth(.1,.65,weight))+side*smooth(.1,.65,weight)
    print('section',start,len(p),'side depths',np.round(np.percentile(back-side,[5,50,90,99]),2),flush=True)
    return side,back,zz,yy,bank,weight


def refine(v,f):
    """Bisect both sides of stretched edges to bound lighting spans."""
    # Near the top a ray can run along a nearly flat ledge for metres.
    # A shared edge table keeps adjacent triangles watertight and gives
    # the shader enough samples of the local shadow field.
    a,b,c = v[f].transpose(1,0,2)
    def long(u,w):
        return np.sum((u-w)**2,axis=1)>4.**2
    split = long(a,b)|long(b,c)|long(c,a)
    if not split.any():
        return v,f
    points = list(v)
    faces = []
    midpoints = {}
    stack = f[split].tolist()
    while stack:
        i,j,k = stack.pop()
        edges = [(i,j,k),(j,k,i),(k,i,j)]
        def size(e):
            d = points[e[1]]-points[e[0]]
            return d@d
        i,j,k = max(edges,key=size)
        if size((i,j))<=4.**2:
            faces.append((i,j,k))
            continue
        key = min(i,j),max(i,j)
        if key not in midpoints:
            midpoints[key] = len(points)
            points.append((points[i]+points[j])*.5)
        m = midpoints[key]
        stack.extend(((i,m,k),(m,j,k)))
    return np.array(points),np.vstack((f[~split],np.asarray(faces,dtype=f.dtype)))


def geometry(site,height,points):
    side,back,zz,yy,bank,weight = surface(site,height,points)
    v,f = triangulate(side,back,zz,yy,site[-1],bank,support=weight>.01)
    # Only the unseen skirt is folded down into the native ground.
    loc = [(v[:,2]-zz[0])/site[6],(v[:,1]-yy[0])/site[6]]
    reveal = map_coordinates(weight,loc,order=1,mode='nearest')
    gap = np.maximum(0.,v[:,1]+1.86-bank(v[:,0],v[:,2]))
    v[:,1] -= gap*(1.-smooth(.06,.44,reveal))
    # Fair the return into the hidden side of the ridge. Pin the
    # surveyed face and all open edges under the DEM.
    edge = np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    ids,count = np.unique(edge,axis=0,return_counts=True)
    rim = np.unique(ids[count==1])
    a,b = np.concatenate([ids,ids[:,::-1]]).T
    deg = np.bincount(a)
    pull = (1.-smooth(.05,.93,reveal))[:,None]
    pull[rim] = 0.
    pull *= smooth(143.,153.,v[:,1:2])
    for _ in range(16):
        mean = np.array([np.bincount(a,weights=col[b])/deg for col in v.T]).T
        v += (mean-v)*pull*.58
    v,f = refine(v,f)
    c,n,t = axes(site)
    xz = c+v[:,:1]*n+v[:,2:]*t
    out = np.column_stack((xz[:,0],v[:,1],xz[:,1]))
    center = np.round((out.min(0)+out.max(0))*.5).astype(int)
    return out,f[:,::-1],center,(side,zz,yy,v,f)


def ambient(site,side,zz,yy,center,height):
    c,n,t = axes(site)
    local = (np.arange(96)+.5-48)*(WIDTH/96)
    x,y,z = [coord+local for coord in center]
    xx,zz1 = np.meshgrid(x,z,indexing='ij')
    delta = np.stack((xx-c[0],zz1-c[1]),axis=-1)
    station = delta@t
    depth = delta@n
    floor = height(xx,zz1)
    rock = np.zeros((96,96,96),bool)
    for i,h in enumerate(y):
        ix = [(station-zz[0])/site[6],np.full_like(station,(h-yy[0])/site[6])]
        wall = map_coordinates(side,ix,order=1,cval=1.e6)
        rock[:,i,:] = (depth>wall)&(h>floor)
    return sky_coverage(rock,local)


def build(site,height,points):
    v,f,center,local = geometry(site,height,points)
    side,zz,yy,verts,faces = local
    print('triangles',len(v),len(f),'bounds',v.min(0).round(1),v.max(0).round(1),flush=True)
    contact = local_shade(side,zz,yy,verts,faces,site[6])
    mesh,cover = encode(v,f,contact,center=center,units=500)
    return mesh+ambient(site,side,zz,yy,center,height)+cover.tobytes()


def run(output):
    height = sampler(grid())
    points = samples()
    sections = [build(site,height,points) for site in SITES]
    body = struct.pack('<III',6,len(sections),0)+b''.join(sections)
    output.write_bytes(zlib.compress(body,9))
    print(output,output.stat().st_size)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'north.bin')
    run(parser.parse_args().output)

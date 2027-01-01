"""Exterior shells of three mud caves, with matching cuts in the 1 m surface.
Run from the project root. See docs/mud-caves.md for the source files.
"""
from pathlib import Path
from typing import NamedTuple
import argparse
import struct
import zlib
import fast_simplification
import laspy
import numpy as np
import rasterio
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

root = Path(__file__).resolve().parents[1]
cache = root/'.cache/mud'
tile = 'CA_SanDiegoCo_D24_11SNS575643'
step = .08


class Site(NamedTuple):
    name: str
    x: int
    y: int
    z: int
    w: int
    h: int
    d: int
    sill: float
    faces: int


sites = [
    Site('Plunge Pool', 25250, 266, 6468, 26, 40, 18, 268.40, 25100),
    Site('Chasm', 25610, 260, 6668, 22, 22, 22, 263.78, 12900),
    Site('Carey', 25798, 257, 6772, 22, 32, 20, 260.28, 17600),
]


def sources():
    buf = zlib.decompress((root/'public/land/12_3.bin').read_bytes())
    lo,hi = np.frombuffer(buf, 'u1').reshape(2,2049,2049)
    h = (lo+hi.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2')
    game = h.astype('f')/16-256
    with rasterio.open(cache/f'USGS_OPR_{tile}.tif') as ds:
        assert ds.bounds.left==575000 and ds.bounds.top==3644000 and ds.width==2000
        dem = ds.read(1)
    points = [[] for _ in sites]
    with laspy.open(cache/f'USGS_LPC_{tile}.laz') as reader:
        for cloud in reader.chunk_iterator(500000):
            x = np.asarray(cloud.x)-550000
            z = 3650000-np.asarray(cloud.y)
            use = (cloud.withheld==0)&np.isin(cloud.classification,[1,2])
            for s,part in zip(sites,points):
                good = use&(x>s.x)&(x<s.x+s.w)&(z>s.z)&(z<s.z+s.d)
                if good.any():
                    part.append(np.column_stack((x[good],cloud.z[good],z[good],
                                                 cloud.number_of_returns[good],cloud.intensity[good])))
    return game,dem,[np.vstack(a) for a in points]


def ramp(a,b,t):
    u = np.clip((t-a)/(b-a),0,1)
    return u*u*(3-2*u)


def cover(s,x,z):
    # Feather below the old surface before ending each replacement.
    u = (x-s.x-.5*s.w)/(.5*s.w-.55)
    v = (z-s.z-.5*s.d)/(.5*s.d-.55)
    return (u**6+v**6)**(1/6)


def wall(s,points,nx,ny):
    """Upper envelope of a roof, observed *above* the wash floor.
    The several metre shoulders in front of the slot are absent in a DEM.
    """
    x,y,z,count,intensity = points.T
    if s.name=='Plunge Pool':
        sign,zero = 1,6475
        use = (z>=6475.4)&(z<=6482.5)&(y>=270.25)&(y<290)
    else:
        sign,zero = -1,6787
        # A patch of low-intensity, mostly multiple returns over the
        # north bank looks like brush. Keep it out of the clay envelope.
        use = ((z>=6779.5)&(z<6786.8)&(y>=262)&(y<275)&(x>25804)&(x<25812.2)
               &(count==1)&(intensity>46000))
    i = np.rint((x[use]-s.x)/step).astype(int)
    j = np.rint((y[use]-s.y)/step).astype(int)
    depth = np.full((ny,nx),-1.,'f')
    np.maximum.at(depth,(j,i),sign*(z[use]-zero))
    weights = nd.gaussian_filter((depth>=0).astype('f'),(.48/step,.37/step))
    sumz = nd.gaussian_filter(np.maximum(depth,0),(.48/step,.37/step))
    return zero+sign*sumz/np.maximum(weights,.0008),ramp(.002,.012,weights),sign


def channel(depth,sample):
    return tuple(np.interp(depth,sample[:,0],v).astype('f') for v in sample.T[1:])


def recess(s,x,z):
    # Each cross section specifies along-channel distance, centre across
    # the slot, sill, crown and half-width. End the sight line inside the
    # bank. These caps do not model the underground passage or its length.
    if s.name=='Plunge Pool':
        d = 6481.5-z
        c,b,t,w = channel(d,np.array([
            [-2,25261.40,268.02,271.27,2.2],
            [0,25261.75,268.26,270.83,1.57],
            [1,25261.94,268.50,270.74,1.35],
            [2.2,25262.30,268.55,270.85,1.13],
            [3.7,25262.69,268.60,271.46,1.05],
            [5.3,25263.82,268.68,272.07,.89],
            [7,25264.04,268.93,271.10,.55]]))
        return d,x-c,b,t,w,6.35,.18
    if s.name=='Chasm':
        d = z-6680
        c,b,t,w = channel(d,np.array([
            [-3,25621.95,263.06,266.9,1.68],
            [0,25620.30,263.69,266.50,1.15],
            [1.6,25619.55,263.86,266.18,.97],
            [3,25618.97,263.97,266.26,.76],
            [4.8,25617.60,264.10,267.21,.83],
            [6.5,25616.36,264.25,266.70,.56]]))
        return d,x-c,b,t,w,5.98,-.13
    d = 25810-x
    c,b,t,w = channel(d,np.array([
        [-3,6782.54,259.32,265.72,1.64],
        [0,6782.88,259.92,265.26,1.14],
        [2,6783.16,260.51,264.40,.88],
        [3,6783.47,260.89,264.68,.83],
        [4.7,6783.67,261.10,265.02,.77],
        [6,6783.17,261.37,264.65,.68],
        [7.4,6782.72,261.62,264.41,.55]]))
    return d,z-c,b,t,w,6.65,.16


def section(profile,y):
    d,u,b,t,w,end,lean = profile
    v = (2*y-t-b)/(t-b)
    # A narrow runnel at the base, scalloped above the old water line.
    a = u/w-lean*v-.092*np.sin(2.9*v+1.25*d)
    a /= .87+.18*np.cos(3.15*v+.34*d)+.07*np.sin(6.8*v-.5*d)
    q = np.abs(a)**2.45+np.abs(v)**2.7+np.maximum((d-end)/.88,0)**2
    return np.clip(np.maximum(-d-1.4,.48*(q-1)),-1.,1.)


def shoulder(x):
    # Limit backing edits at Plunge Pool to the cliff side of the wash,
    # including a full interpolation cell beyond the 3 m road corridor.
    return 6479.55+.365*(x-25259)


def terrain(s,game,dem,points):
    iz,ix = s.z-6144,s.x-24576
    orig = game[iz:iz+s.d+1,ix:ix+s.w+1].copy()
    j,i = np.indices(orig.shape,dtype='f')
    q = cover(s,i+s.x,j+s.z)
    # Hold the road itself and the entire wash. Lower only bank posts,
    # hiding a backing surface inside the new shell as in Wind Caves.
    d,u,b,t,w,end,lean = recess(s,s.x+i,s.z+j)
    inside = ramp(2.6,.74,np.abs(u)-w)*ramp(end+2.6,end+.6,d)*ramp(-3.,-.7,d)
    coarse = nd.map_coordinates(dem,[2*(j+s.z-6000)-.5,2*(i+s.x-25000)-.5],order=1)
    room = np.maximum((orig-(s.sill-.43)),0)
    cut = np.minimum(room,1.54+np.maximum(0.,orig-coarse))
    cut = np.maximum(cut*ramp(.87,.60,q),inside*room*ramp(.92,.75,q))
    cut *= ramp(s.sill+.04,s.sill+.72,orig)
    if s.name=='Plunge Pool':
        cut *= ramp(0,.74,shoulder(i+s.x)-s.z-j)
    floor = np.rint((orig-cut)*64)/64
    nz,nx,ny = [round(length/step)+1 for length in (s.d,s.w,s.h)]
    k,j = np.indices((nz,nx),dtype='f')
    z,x = k*step+s.z,j*step+s.x
    base = nd.map_coordinates(orig,[k*step,j*step],order=1)
    survey = nd.map_coordinates(dem,[2*(z-6000)-.5,2*(x-25000)-.5],order=1)
    q = cover(s,x,z)
    edge = ramp(.978,.78,q)
    room = ramp(-1.75,-.48,shoulder(x)-z)
    bank = ramp(s.sill+.12,s.sill+.66,base)
    floor2 = nd.map_coordinates(floor,[k*step,j*step],order=1)
    front = wall(s,points,nx,ny) if s.name!='Chasm' else None
    opening = recess(s,x,z)
    field = np.empty((ny,nz,nx),dtype='f')
    for index in range(ny):
        y = s.y+index*step
        f = np.clip((survey-y)*1.9,-1.,1.)
        # A short filter in horizontal distance rounds the survey's
        # vertical quantisation without averaging away high ledges.
        f = nd.gaussian_filter(f,1.87)
        if front is not None:
            depth,support,sign = front
            blend = (ramp(270.09,270.88,y)*ramp(286,282,y) if sign==1 else
                     ramp(265,267.2,y)*ramp(274,272.7,y))
            hood = np.minimum(1.,sign*(depth[index]-z)*1.95)
            f += blend*support[index]*np.maximum(0.,hood-f)
        # Keep a textured return below the lip right down to the drain.
        if y<s.sill+6.05:
            f = np.minimum(f,section(opening,y))
        blend = edge*ramp(s.h-.42,s.h-2.,index*step)
        if s.name=='Plunge Pool':
            # The laser lip can reach toward the wash above its toe.
            # Keep the original sand across the apron below it.
            blend *= room*np.maximum(bank,ramp(s.sill+.20,s.sill+1.46,y))
        buried = np.clip((base-.83-y)*1.32,-1,1)
        f = f*blend+(1-blend)*buried
        # Return inside the backing surface, including the sides of
        # the slot where the 1 m and 50 cm slopes turn at different posts.
        f = np.maximum(f,np.minimum((floor2+.14-y)*1.6,(base-.95+.72*edge-y)*1.8))
        f = np.minimum(f,(1.04-q)*10)
        field[index] = np.minimum(f,y-floor2+1.27)
    return field,orig,floor


def weather(s,field):
    # Small flutes in the clay follow the steepest drainage direction.
    # Keep breaks weak and irregular. The mud is not block sandstone.
    rng = np.random.default_rng(111+s.x)
    j,k,i = np.nonzero(np.abs(field)<.67)
    x,y,z = (a.astype('f')*step for a in (i,j,k))
    def noise(rx,ry,rz):
        shape = (int(s.w/rx)+2,int(s.h/ry)+2,int(s.d/rz)+2)
        grid = rng.normal(size=shape).astype('f')
        return nd.map_coordinates(grid,[x/rx,y/ry,z/rz],order=1)
    broad = noise(.47,1.25,.49)
    thin = noise(.16,.53,.18)
    bed = y+.09*x-.06*z+.034*broad
    part = nd.map_coordinates(rng.normal(size=490),[40+bed*10],order=1)
    surface = .055*broad+.056*thin+.038*part+.042*noise(.116,.088,.104)
    groove = .132*np.maximum(0.,.57-thin)*np.maximum(0.,.68-broad)
    cut = np.clip(surface-groove,-.32,.29)
    field[j,k,i] += cut*ramp(.67,.36,np.abs(field[j,k,i]))
    nd.gaussian_filter(field,.85,output=field)


def mesh(field,floor):
    p,ix,_,_ = marching_cubes(field,0.,gradient_direction='ascent',allow_degenerate=False)
    p = p[:,[2,0,1]]*step
    a,b = ix.ravel(),ix[:,[1,2,0]].ravel()
    graph = coo_matrix((np.ones(len(a),dtype='u1'),(a,b)),shape=(len(p),len(p)))
    _,label = connected_components(graph,directed=False)
    ix = ix[np.bincount(label)[label[ix[:,0]]]>1400]
    # The lower skin and skirt are behind intact ground.
    diff = p[:,1]-nd.map_coordinates(floor,[p[:,2],p[:,0]],order=1)
    ix = ix[diff[ix].max(axis=1)>-.63]
    ids,inv = np.unique(ix,return_inverse=True)
    return p[ids].astype('f8'),inv.reshape(-1,3).astype('i4')


def bake(s,field,p,ix,game):
    p = p.astype('f')
    def sample(a):
        return nd.map_coordinates(field,[a[:,1]/step,a[:,2]/step,a[:,0]/step],
                                  order=1,mode='constant',cval=-1)
    a,b,c = p[ix].transpose(1,0,2)
    normals = np.zeros_like(p)
    n = np.cross(b-a,c-a)
    for vertex in ix.T:
        np.add.at(normals,vertex,n)
    normals /= np.maximum(1e-9,np.linalg.norm(normals,axis=1,keepdims=True))
    if np.mean(sample(p+.11*normals))>np.mean(sample(p-.11*normals)):
        normals *= -1
        ix = ix[:,::-1]
    sky = np.zeros(len(p))
    weights = np.zeros(len(p))
    # Integrate the visible hemisphere, plus the game's low sunset.
    for j in range(45):
        y = 2*(j+.5)/44-1
        a = j*2.3999632
        r = np.sqrt(max(0.,1-y*y))
        v = np.array([np.cos(a)*r,y,np.sin(a)*r] if j<44 else [-.875,.107,.472],dtype='f')
        factor = np.maximum(0,np.sum(normals*v,axis=1))
        use = np.flatnonzero(factor>.005)
        origin = p[use]+.064*normals[use]
        exposed = np.ones(len(use),dtype='f')
        for t in [.12,.23,.4,.62,.86,1.18,1.62,2.18,2.9,3.91,5.19,7.,9.3,12.1]:
            point = origin+t*v
            block = sample(point)
            if t>2.:
                beyond = ((point[:,0]<.5)|(point[:,0]>s.w-.5)|
                          (point[:,2]<.5)|(point[:,2]>s.d-.5))
                q = point[beyond]
                h = nd.map_coordinates(game,[q[:,2]+s.z-6144,q[:,0]+s.x-24576],order=1)
                block[beyond] = h-s.y-q[:,1]
            exposed = np.minimum(exposed,ramp(-.035-.018*t,.035+.018*t,-block))
        if j==44:
            sun = np.zeros(len(p))
            for t in np.geomspace(13,520,74):
                point = origin+t*v
                h = nd.map_coordinates(game,[point[:,2]+s.z-6144,point[:,0]+s.x-24576],order=1)
                exposed = np.minimum(exposed,ramp(-.006,.006,(s.y+point[:,1]-h)/t))
            sun[use] = exposed
        else:
            weights += factor
            sky[use] += factor[use]*exposed
    return ix,np.stack([sky/np.maximum(weights,.1),sun],axis=1)


def fit(s,points,floor,p,ix):
    # A sampling diagnostic, not ground truth for the unseen chambers.
    # Avoid the skirt and most vegetation when matching the outside.
    x,y,z,count,intensity = points.T
    base = nd.map_coordinates(floor,[z-s.z,x-s.x],order=1)
    use = (cover(s,x,z)<.72)&(count==1)&(intensity>46000)&(y>base+.25)
    cloud = points[use,:3]-[s.x,s.y,s.z]
    tree = cKDTree(np.vstack((p,p[ix].mean(axis=1))))
    delta = tree.query(cloud)[0]
    print(len(delta),'single returns to vertex or centroid, median/p95 (m)',
          np.quantile(delta,[.5,.95]).round(2),flush=True)


def pack(s,game,dem,points):
    print(s.name,len(points),'laser returns',flush=True)
    field,orig,floor = terrain(s,game,dem,points)
    weather(s,field)
    hi = mesh(field,floor-s.y)
    full = fast_simplification.simplify(*hi,target_count=s.faces,agg=6.5)
    small = fast_simplification.simplify(*full,target_count=s.faces//5,agg=6.5)
    delta = np.rint((orig-floor)*64).astype('<u2')
    data = [struct.pack('<5i',s.x,s.y,s.z,s.w,s.d),delta.tobytes()]
    for level,(p,ix) in enumerate((full,small)):
        p = np.rint(p*500)/500
        if level==0:
            fit(s,points,floor,p,ix)
        ix,shade = bake(s,field,p,ix,game)
        print(len(p),'vertices',len(ix),'faces',float(shade[:,0].mean()),flush=True)
        assert len(p)<65536 and np.all(p>=0) and np.all(p<131), (p.min(axis=0),p.max(axis=0))
        data.append(struct.pack('<2I',len(p),len(ix)))
        data.append(np.rint(p*500).astype('<u2').tobytes())
        data.append(np.rint(shade*255).astype('u1').tobytes())
        data.append(ix.astype('<u2').tobytes())
    return b''.join(data)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path,nargs='?',default=root/'public/land/mud-caves.bin')
    args = parser.parse_args()
    game,dem,clouds = sources()
    data = [b'MUD1']
    for site,points in zip(sites,clouds):
        data.append(pack(site,game,dem,points))
    print(args.output.write_bytes(zlib.compress(b''.join(data),9)),'bytes')

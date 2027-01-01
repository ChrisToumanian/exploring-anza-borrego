"""Build the Elephant Trees east bank from the side samples in USGS D24.

X can be represented as a function of Z and height on this particular bank.
The original DEM and the lower driving envelope stay in place.
"""
import argparse
from pathlib import Path
import struct
import zlib
import fast_simplification
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

from shelves import CACHE, grid, sampler, encode, sky_coverage
from strata import smooth

STEP = 1/16
EXTENT = 66
# Keep a separate opening between the two observed bands. At the ends the
# patches terminate behind the original wall. Units are metres.
SITES = [(-2534, -2487, 32886, 32935, 148, 58900),
         (-2484, -2452, 32880, 32922, 142, 40100)]


def samples():
    path = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582652.cliff.npy'
    p = np.load(path, mmap_mode='r')
    mask = (p[:,0]>855)&(p[:,0]<940)&(p[:,2]>2060)&(p[:,2]<2164)
    return p[mask]+[32000,104,-4608]


def background(height, zz, yy, x0, x1):
    # Invert the terrain along a series of sections perpendicular to the
    # northing axis. Reject tiny intervening bumps using monotone envelopes.
    xs = np.arange(x0, x1, .05)
    bank = height(*np.meshgrid(xs, zz))
    back = np.maximum.accumulate(bank,axis=1)
    base = np.array([np.interp(yy,row,xs) for row in back])
    toe = base[:,np.searchsorted(yy,120.)]
    near = toe[:,None]-np.linspace(4.8,7.5,16)
    floor = np.median(height(near,np.broadcast_to(zz[:,None],near.shape)),axis=1)
    floor = gaussian_filter1d(floor,1./STEP)
    target = np.array([np.interp(yy+.94,row,xs) for row in back])
    return base, floor, target


def interpolate(data, z, y):
    """Robust moving planes in a vertical section with variable support."""
    tree = cKDTree(data[:,[2,1]])
    q = np.column_stack((z.ravel(),y.ravel()))
    all_depth = []
    for i in range(0,len(q),8192):
        at = q[i:i+8192]
        d,idx = tree.query(at,k=28)
        delta = tree.data[idx]-at[:,None,:]
        x = data[idx,0]
        # The same plane can be hit tens of times by one scan line. Use
        # groups of neighbours and damp tilt when the support is collinear.
        radius = np.clip(.55*d[:,9:10],.19,.82)
        w = np.exp(-.5*(d*d-d[:,:1]**2)/radius**2)
        w *= (1.-smooth(.72,1.,d/d[:,-1:]))
        v = np.concatenate((np.ones_like(delta[:,:,:1]),delta),axis=2)
        ref = np.median(x[:,:9],axis=1,keepdims=True)
        res = x-ref
        weight = w/(1.+(res/.58)**2)
        for _ in range(3):
            vt = (v*weight[:,:,None]).transpose(0,2,1)
            mat = vt@v+np.diag([.0001,.047,.047])
            beta = np.linalg.solve(mat,vt@res[:,:,None])[:,:,0]
            err = res-np.sum(v*beta[:,None,:],axis=2)
            scale = .102+np.minimum(.26,.65*np.median(abs(err[:,:10]),axis=1,keepdims=True))
            weight = w/np.sqrt(1.+(err/scale)**2)
        all_depth.append(np.column_stack((ref[:,0]+beta[:,0],d[:,0],d[:,4])))
    result = np.vstack(all_depth).reshape(*z.shape,3)
    return result.transpose(2,0,1)


def aggregate(zz, yy, support, rng):
    """Clasts, cavities and short gravel-rich lenses in a fine matrix."""
    z,y = np.meshgrid(zz,yy,indexing='ij')
    def noise(length, height):
        a,b = (z-zz[0])/length,(y-yy[0])/height
        source = rng.standard_normal((int(a.max())+5,int(b.max())+5))
        return map_coordinates(source,[1+a,1+b],order=3)
    warp = .25*noise(3.8,2.7)+.08*noise(1.23,1.18)
    def lens(a,b):
        return map_coordinates(rng.standard_normal((72,118)),
                               [24+(z-zz[0])/a,36+(y-yy[0]+warp+.12*(z-zz[0]))/b],order=3)
    coarse = smooth(-1.4,1.32,lens(3.22,.98)+.37*noise(.8,.84)+.47*smooth(121.,131.,y))
    # Irregular ellipsoidal intersections. The centres and orientation
    # change between scales and patches. Some pieces have weathered away.
    rubble = np.zeros_like(z)
    for length, scale, freq in [(.78,.164,.84),(.33,.079,.75),(.169,.036,.81)]:
        jitter = .053*noise(.42,.35)
        u = (z+jitter)/length
        v = (y+.6*warp+.31*jitter+.112*z)/(length*.75)
        i,j = np.floor(u),np.floor(v)
        field = rng.random((173,211,7))
        best = np.zeros_like(z)
        for a,b in np.ndindex(3,3):
            f,g = i+a-1,j+b-1
            rx,ry,size,tilt,pick,aspect,erosion = field[f.astype(int)%173,g.astype(int)%211].transpose(2,0,1)
            s,t = u-f-rx,v-g-ry
            r = (s+(tilt-.5)*t)**2 + ((.69+aspect*.89)*t)**2
            extent = .12+.55*size
            d = r/(extent*extent)
            profile = 1.-smooth(.21,1.04,d)
            profile = profile*(.72+.28*(1.-np.minimum(d,1.)))-.12*(1.-smooth(.02,.48,abs(d-.91)))
            amp = profile*(pick<freq)*(.44+size*.56)*np.where(erosion>.79,-.80,1.)
            best = np.where(abs(amp)>abs(best),amp,best)
        rubble += best*scale
    out = rubble*(.35+coarse*.95)+.025*noise(.42,.29)+.013*noise(.205,.17)
    return out*(1.-.46*support)


def sections(site, height, points):
    z0,z1,x0,x1,y1,_ = site
    zz = np.arange(z0,z1+STEP,STEP)
    yy = np.arange(119.,y1+STEP,STEP)
    z,y = np.meshgrid(zz,yy,indexing='ij')
    back,base,target = background(height,zz,yy,x0,x1)
    p = points[(points[:,2]>=z0-2)&(points[:,2]<=z1+2)&
               (points[:,0]>x0-2)&(points[:,0]<x1)&
               (points[:,1]>119.)&(points[:,1]<y1+2)]
    # Ignore floor hits, remote slopes and foliage clear of the section.
    near = ((p[:,2]-z0)/STEP,(p[:,1]-yy[0])/STEP)
    delta = p[:,0]-map_coordinates(back,near,order=1,mode='nearest')
    rise = p[:,1]-np.interp(p[:,2],zz,base)
    p = p[(rise>2.15)&(delta> -5.8)&(delta<3.5)]
    q = cKDTree(p).query(p,k=3)[0][:,2]
    p = p[q<1.12]
    raw,d1,d5 = interpolate(p,z,y)
    # Additional erosion is strongest away from direct observations.
    rng = np.random.default_rng(-z0)
    support = (1.-smooth(.07,.5,d1))*(1.-smooth(.61,1.5,d5))
    rough = aggregate(zz,yy,support,rng)
    detail = gaussian_filter(raw,.76)-rough
    # Below the last clear returns, roll the undercut into the terrain.
    # Irregular setbacks follow the local depth of the projecting rock.
    low = slice(24,71)
    bulge = np.clip(np.median(back[:,low]-raw[:,low],axis=1),0.,4.)
    blend = gaussian_filter1d(bulge,.41/STEP)
    t = zz-z0
    # Stagger the reveal using the height of observed projections, ignoring
    # lone returns. Keep headroom along supported sections of flat wash.
    start = np.full(len(zz),5.)
    for i,station in enumerate(zz):
        section = p[(abs(p[:,2]-station)<.58)&(p[:,1]<base[i]+6.)]
        beyond = np.interp(section[:,1],yy,back[i])-section[:,0]
        hits = section[beyond>.41,1]
        if len(hits)>=2:
            start[i] = np.partition(hits,1)[1]-base[i]
    start = gaussian_filter1d(start,.24/STEP)
    lip = base+np.clip(start-.50,2.39,4.1)
    lip += .16*(1.+np.sin(1.26*t))+.08*(1.+np.cos(3.74*t))
    taper = .74+.20*blend+.45*np.sin(1.14*t+.27*np.cos(6.23*t))
    reveal = y+.081*np.sin(5.2*z)+.038*np.sin(11.35*z+.89*y)+.38*rough
    cover = smooth(lip[:,None],(lip+taper)[:,None],reveal)
    # Dense returns on the leading edge can define a sharper reveal
    # than a floor-to-rim fit. Allow these to steepen the toe, preserving
    # the roll-back closer to the flat wash and in unsampled pockets.
    above = y-base[:,None]
    reach = smooth(2.64,3.7,above)*(1.-smooth(.32,.86,d1))
    reach *= 1.-smooth(.85,1.6,d5)
    cover += (1.-cover)*gaussian_filter(reach,(.19/STEP,.086/STEP))
    # On deeper tongues lose height in more than one step. A raised
    # buttress in sparse regions breaks up long bands on the underside.
    buttress = smooth(-.45,.87,np.sin(.71*t)+.55*np.sin(2.55*t+1.3))
    inset = smooth(1.,3.7,y-base[:,None])*(1.-smooth(3.7,6.,y-base[:,None]))
    detail += (.34+.29*np.sin(5.33*y-.83*z))*inset*buttress[:,None]*(1.-support*.83)
    # Return to the DEM at loss of data, the upper edge and each end.
    # A taper uses metres in the wall plane, independent of camera.
    margin = np.minimum(z-z0,z1-z)
    crown = smooth(.15,3.2,y1-y+np.minimum(0.,.62*np.sin(.94*z)))
    observed = 1.-smooth(.69,1.88,d1)
    weight = cover*smooth(.39,3.7,margin+.27*np.sin(1.45*y))*crown*observed
    # Slip unused margins inside the existing bank. Using the actual
    # cross section instead of one back plane avoids extruded end caps.
    inner = back+1.06
    # Prevent the half-metre contour from showing through as a repeating
    # sawtooth at the lip. Ease into the solid below the returned face.
    heel = gaussian_filter(back,(.44/STEP,.25/STEP))+.26
    side = heel+weight*(detail-heel)
    side = np.maximum(side,back-5.4)
    side += (inner-heel)*(1.-smooth(.01,.37,weight))
    print('section',z0,'points',len(p),'floor',np.round([base.min(),base.max()],2),
          'raw offset',np.round(np.percentile(back-raw,[10,50,90]),2),flush=True)
    side = gaussian_filter(side,.48)
    # Ensure even a slowly rising upper bank buries the seam. Find the
    # contour a little above each edge and reach at least that far.
    side += np.maximum(0.,target+.35-side)*(1.-smooth(.01,.33,weight))
    return side,back,zz,yy


def triangulate(side,back,zz,yy,target,height,*,support=None):
    # Choose the shorter diagonal across each cell to follow narrow ridges.
    z,y = np.meshgrid(zz,yy,indexing='ij')
    v = np.column_stack((side.ravel(),y.ravel(),z.ravel()))
    a = np.arange(side.size).reshape(side.shape)[:-1,:-1].ravel()
    b,c,d = a+len(yy),a+len(yy)+1,a+1
    rotate = abs(v[a,0]-v[c,0]) > abs(v[b,0]-v[d,0])
    pairs = np.where(rotate[:,None],np.column_stack((a,b,d,b,c,d)),np.column_stack((a,b,c,a,c,d)))
    f = pairs.reshape(-1,3)
    # Positive Z cross positive Y looks out toward the wash (negative X).
    # Keep a skirt under the DEM. This patch is a section through rock, so
    # its edges have to terminate inside the bank even after simplification.
    inside = (v[:,0]-back.ravel()>.48)&(height(v[:,0],v[:,2])>v[:,1]+1.55)
    for dz in (-.24,.24):
        inside &= height(v[:,0]-.15,v[:,2]+dz)>v[:,1]+.70
    if support is not None:inside |= ~support.ravel()
    f = f[~np.all(inside[f],axis=1)]
    selected,indices = np.unique(f,return_inverse=True)
    offset = v[selected].mean(0)
    verts,faces = fast_simplification.simplify(v[selected]-offset,indices.reshape(-1,3).astype('i4'),
                                              target_count=min(len(f)-1,2*target))
    verts += offset
    return verts,faces


def local_shade(side,zz,yy,v,f,step=STEP):
    # Cast directions in a cosine weighted hemisphere about the actual
    # simplified face. Only the added wall contributes to the near term.
    a,b,c = v[f].transpose(1,0,2)
    normal = np.zeros_like(v)
    for ids in f.T:
        np.add.at(normal,ids,np.cross(b-a,c-a))
    normal /= np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1.e-9)
    pos = v+normal*.036
    total = np.zeros(len(v))
    blocked = np.zeros(len(v))
    for i in range(40):
        tilt = (i+.5)/20-1
        r = np.sqrt(1-tilt**2)
        angle = i*2.39996323
        ray = np.array([np.cos(angle)*r,tilt,np.sin(angle)*r])
        w = np.maximum(0.,np.sum(normal*ray,axis=1))
        mask = w>0
        hit = np.zeros(mask.sum())
        for length in [.09,.166,.31,.61,1.16]:
            x,y,z = (pos[mask]+ray*length).T
            target = map_coordinates(side,[(z-zz[0])/step,(y-yy[0])/step],order=1,cval=1.e6)
            hit = np.maximum(hit,smooth(-.02,.014,x-target)*(1.-.65*length))
        total += w
        blocked[mask] += hit*w[mask]
    return np.rint(255*blocked/np.maximum(1.,total)).clip(0,255).astype('u1')


def ambient(side,zz,yy,center,height):
    local = (np.arange(96)+.5-48)*(EXTENT/96)
    xx,y,z = [coord+local for coord in center]
    iz,iy = np.meshgrid((z-zz[0])/STEP,(y-yy[0])/STEP,indexing='xy')
    face = map_coordinates(side,[iz,iy],order=1,cval=1.e6)
    floor = height(*np.meshgrid(xx,z,indexing='ij'))
    solid = (xx[:,None,None]>face[None,:,:])&(y[None,:,None]>floor[:,None,:])
    return sky_coverage(solid,local)


def build(site,height,points):
    side,back,zz,yy = sections(site,height,points)
    v,f = triangulate(side,back,zz,yy,site[-1],height)
    shade = local_shade(side,zz,yy,v,f)
    center = np.round(v.mean(0))
    print('triangulated',len(v),len(f),center,'cover',np.percentile(shade,[5,50,95]),flush=True)
    body,shade = encode(v,f,shade)
    return body+ambient(side,zz,yy,center,height)+shade.tobytes()


def run(output):
    height = sampler(grid())
    points = samples()
    pieces = [build(site,height,points) for site in SITES]
    body = struct.pack('<III',5,len(pieces),0)+b''.join(pieces)
    output.write_bytes(zlib.compress(body,9))
    print(output,output.stat().st_size)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'elephant.bin')
    run(parser.parse_args().output)

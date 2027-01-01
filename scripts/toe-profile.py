"""Measure fixed-grid creases at the base of Fish Creek walls without a browser or raw LAZ."""
import argparse
import json
from pathlib import Path
import runpy

import numpy as np
from scipy.ndimage import gaussian_filter1d

ROOT = Path(__file__).resolve().parents[1]
audit = runpy.run_path(str(ROOT/'scripts/north-audit.py'))
ROUTE = np.array(next(r['points'] for r in json.loads((ROOT/'src/roads.json').read_bytes()) if r['name']=='Fish Creek Wash'))
RISE = np.array([1.,1.5,2.,2.5])
ZONES = [(-3334,-3314),(-3314,-3304),(-3304,-3294),(-3294,-3284),(-3284,-3274)]


def smooth(a,b,v):
    t = np.clip((v-a)/(b-a),0.,1.)
    return t*t*(3.-2.*t)


def norm(x,y,z):
    length = np.sqrt(x*x+y*y+z*z)
    return np.stack((x/length,y/length,z/length))


def basis(t,B):
    # Mitchell-Netravali line 2C + B = 1, as in wallBasis().
    p = np.stack((t,t,1.-t,1.-t),axis=-1)
    a = np.stack([B/6,1-B/3,1-B/3,B/6],axis=-1)
    b = np.array([-.5,0.,0.,-.5])
    c = np.stack([1.-B*.5,1.5*B-2.5,1.5*B-2.5,1.-B*.5],axis=-1)
    d = np.stack([B/3-.5,1.5-B,1.5-B,B/3-.5],axis=-1)
    return a+p*(b+p*(c+p*d)),(b+p*(2*c+p*3*d))*[1.,1.,-1.,-1.]


def spline(x,z,bx,bz,sample):
    wx,dx = basis(x*2%1.,bx)
    wz,dz = basis(z*2%1.,bz)
    heights = np.zeros((*x.shape,3))
    for i,j in np.ndindex(4,4):
        post = sample(np.floor(2*x)*.5+.5*(i-1),np.floor(2*z)*.5+.5*(j-1))
        heights[:,:,0] += wx[:,:,i]*wz[:,:,j]*post
        heights[:,:,1] -= dx[:,:,i]*wz[:,:,j]*post*2
        heights[:,:,2] -= wx[:,:,i]*dz[:,:,j]*post*2
    y,nx,nz = np.moveaxis(heights,-1,0)
    return y,norm(nx,1.,nz)


def surface(x,z,mode,sample):
    # Local limit of relief.glsl and clipmap.js. The test isolates the
    # structural profile, with zero laser confidence and no grain offset.
    h = sample(x,z).astype(float)
    def slope(k):
        return sample(x-k,z)-sample(x+k,z),sample(x,z-k)-sample(x,z+k)
    nx,nz = slope(.51)
    N = norm(nx,1.02,nz)
    if mode == 'raw':
        return x,h,z,N
    normalLength = np.maximum(.0001,np.hypot(nx,nz))
    mask = 1.-smooth(.61,.94,N[1])
    rise = h-sample(x+nx*3.5/normalLength,z+nz*3.5/normalLength)
    rise = 3.+mask*(np.clip(rise,0,3)-3.)
    bx = bz = .25 if mode == 'prior' else .67
    if mode == 'oriented':
        sx,sz = slope(1.43)
        blend = sx*sx/(sx*sx+sz*sz+.001)
        bx,bz = 1.-.5*blend,.5+.5*blend
    fit,F = spline(x,z,bx,bz,sample)
    weight = (1.-smooth(.34,.64,N[1]))*smooth(.10,.40,rise)
    side = abs(fit-h)*np.maximum(N[1],F[1])
    amount = weight*np.minimum(1.,.20/np.maximum(.001,side))
    if mode == 'soft':
        amount = weight/np.sqrt(1.+25*side*side)
    N = norm(*(N+.78*amount*(F-N)))
    h += amount*(fit-h)
    if mode != 'prior':
        return x,h,z,N

    sx,sz = slope(1.43)
    span = np.maximum(.01,np.hypot(sx,sz))
    tx,tz = sz/span,-sx/span
    midpoint = sum(sample(x+l*tx,z+l*tz) for l in (.29,-.29,.51,-.51))*.25
    agrees = abs(sx*N[0]+sz*N[2])/span
    w = (1.-smooth(.13,.42,N[1]))*smooth(1.,4.,span)*smooth(.64,.95,agrees)
    offset = w*np.clip(.69*(midpoint-h)*N[1],-.10,.10)*mask*smooth(.08,.66,rise)
    return x+offset*N[0],h+offset*N[1],z+offset*N[2],N


def ground(step,zs,yy,mode,xx,sample):
    """First crossing toward decreasing X, with interpolated vertex normal."""
    x,z = np.meshgrid(xx,np.arange(zs[0]-.25,zs[-1]+.25+step,step))
    x,y,z,n = surface(x,z,mode,sample)
    p = np.stack((x,y,z,*n),axis=-1)
    a,b,c,d = p[:-1,:-1],p[1:,:-1],p[:-1,1:],p[1:,1:]
    # Match the inner clipmap diagonal. Only retain cells crossing the
    # measurement band, then enumerate the station rows each face spans.
    heights = np.stack((a[:,:,1],b[:,:,1],c[:,:,1],d[:,:,1]))
    keep = (heights.min(0)<=yy.max()) & (heights.max(0)>=yy.min())
    a,b,c,d = a[keep],b[keep],c[keep],d[keep]
    tri = np.concatenate([np.stack(face,axis=1) for face in ((a,b,c),(c,b,d))])
    left = np.maximum(np.ceil((tri[:,:,2].min(1)-zs[0])/step).astype(int),0)
    right = np.minimum(np.floor((tri[:,:,2].max(1)-zs[0])/step).astype(int),len(zs)-1)
    count = np.maximum(right-left+1,0)
    ids = np.repeat(np.arange(len(tri)),count)
    rows = np.repeat(left+count-np.cumsum(count),count)+np.arange(len(ids))
    inside = ((yy[rows]>=tri[ids,:,1].min(1)[:,None]) & (yy[rows]<=tri[ids,:,1].max(1)[:,None]))
    row,j = np.nonzero(inside)
    i = rows[row]
    a,b,c = tri[ids[row]].transpose(1,0,2)
    u,v = b-a,c-a
    area = u[:,1]*v[:,2]-u[:,2]*v[:,1]
    dy,dz = yy[i,j]-a[:,1],zs[i]-a[:,2]
    f = (dy*v[:,2]-dz*v[:,1])/np.maximum(1.e-12,area)
    g = (dz*u[:,1]-dy*u[:,2])/np.maximum(1.e-12,area)
    ok = (area>1.e-12)&(f>=-1.e-7)&(g>=-1.e-7)&(f+g<=1.0000001)
    # Positive projected area faces the road in this basis.
    at = (a+f[:,None]*u+g[:,None]*v)[ok]
    i,j = i[ok],j[ok]
    closest = np.full(yy.shape,-np.inf)
    np.maximum.at(closest,(i,j),at[:,0])
    top = closest[i,j] == at[:,0]
    normal = np.zeros((*yy.shape,3))
    normal[i[top],j[top]] = at[top,3:]
    if not np.isfinite(closest).all():
        raise ValueError('Profile ray missed the near terrain')
    return closest,normal/np.linalg.norm(normal,axis=2)[:,:,None]



def station(name,dem,mesh,x0,x1,z0,z1,sign,step):
    # Rotate east-looking views 180 degrees. This keeps both the original
    # triangle diagonal and a common viewing direction (decreasing X).
    def sample(x,z):
        return dem(sign*x,sign*z)
    z = np.arange(min(sign*z0,sign*z1)-step,max(sign*z0,sign*z1)+2*step,step)
    points = ROUTE[(ROUTE[:,0]>32000) & (ROUTE[:,1]>z0-55) & (ROUTE[:,1]<z1+55)][::-1]
    if name == 'west':
        points = audit['route']()
        points = points[:points[:,1].argmax()]
    if np.any(np.diff(points[:,1])<=0):
        raise ValueError('Road section must be monotonic in Z')
    roadx = sign*np.interp(z*sign,points[:,1],points[:,0])
    floor = gaussian_filter1d(sample(roadx,z).astype(float),1./step)
    yy = floor[:,None]+RISE
    query = np.column_stack((yy.ravel(),np.repeat(z,len(RISE))))
    rock = np.full(yy.shape,-np.inf)
    if mesh is not None:
        frame = ((0.,0.),(-sign,0.),0.,0.)
        wall = audit['front'](frame,mesh)
        rock = -audit['hit'](wall,0,query).reshape(yy.shape)
    xx = np.arange(min(x0*sign,x1*sign),max(x0*sign,x1*sign)+step,step)
    def crossing(altitude):
        xs = xx[::-1]
        heights = sample(*np.meshgrid(xs,z))
        above = (heights[:,:,None]>=altitude[:,None,:]) & (xs[None,:,None]<=roadx[:,None,None])
        if not above.any(axis=1).all() or above[:,0].any():
            raise ValueError('Expand the transverse interval')
        k = above.argmax(axis=1)
        row = np.arange(len(z))[:,None]
        left = heights[row,k-1]
        return xs[k-1]-step*(altitude-left)/(heights[row,k]-left)

    segments = ZONES if name=='west' else [(z0,z1)]
    if name == 'west':
        extra = np.array([.5,1.,1.5,2.,2.5,3.,4.,5.])
        levels = floor[:,None]+extra
        rays = np.column_stack((levels.ravel(),np.repeat(z,len(extra))))
        covered = -audit['hit'](wall,0,rays).reshape(levels.shape)>crossing(levels)
        print('First hit on rock mesh (%) at',extra,'m above road')
        for start,end in segments:
            print(start,end,np.round(100*covered[(z>=start)&(z<end)].mean(0),1))

    base = crossing(yy)
    # Work in short runs to bound RAM even with a 3.125 cm lattice.
    runs = [slice(i,i+int(8/step)) for i in range(0,len(z),int(8/step))]
    print('mode        Z     turn P90   shade P90   err90   dx95(cm)')
    for mode in ('raw','prior','fixed','soft','oriented'):
        chunks = [ground(step,z[k],yy[k],mode,xx,sample) for k in runs]
        depth,N = (np.concatenate(a) for a in zip(*chunks))
        x = np.maximum(depth,rock)
        turn = np.degrees(abs(np.diff(np.arctan(np.diff(x,axis=0)/step),axis=0)))
        kink = np.degrees(np.arccos(np.sum(N[2:]*N[:-2],axis=2).clip(-1.,1.)))
        phi = np.arctan2(N[1:-1,:,2],N[1:-1,:,0])
        tangent = np.arctan((x[2:]-x[:-2])/(2.*step))
        mismatch = np.degrees(np.arccos(np.cos(phi+tangent)))
        # Exclude the added walls from terrain-only comparisons.
        clear = np.minimum(depth,base)>rock
        visible = clear[:-2] & clear[1:-1] & clear[2:]
        for start,end in segments:
            use = visible & ((z[1:-1]*sign>=start)&(z[1:-1]*sign<end))[:,None]
            line = use & (z[1:-1,None]%.5==0.)
            mid = use & (z[1:-1,None]%.5==.25)
            print('%-9s %5d %5.1f/%4.1f %5.1f/%4.1f %6.1f %7.1f'%(
                  mode,start,np.percentile(turn[line],90),np.percentile(turn[mid],90),
                  np.percentile(kink[line],90),np.percentile(kink[mid],90),
                  np.percentile(mismatch[use],90),np.percentile(abs(x-base)[1:-1][use],95)*100))


def main(step,selected):
    south = audit['audit']
    valley = south['packed']()
    locations = [
        ('west',audit['packed'](),audit['meshes'](audit['DEFAULT']),32833,32848,-3334,-3274,1),
        ('wall2',valley,None,33156,33171,-2964,-2944,-1),
        ('elephant',valley,'east',32890,32914,-2530,-2490,-1),
        ('wall3',valley,'east',32882,32894,-2480,-2458,-1),
        ('wall4',valley,None,32651,32663,-1885,-1858,1),
    ]
    east = None
    for name,dem,wall,*region in locations:
        if selected and selected!=name:
            continue
        if isinstance(wall,str):
            if east is None:
                east = south['meshes'](south['DEFAULT'])
            wall = east
        print(name,'step',step)
        station(name,dem,wall,*region,step)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--step',type=float,choices=(.03125,.0625,.125),default=.0625)
    parser.add_argument('--site',choices=('west','wall2','elephant','wall3','wall4'))
    args = parser.parse_args()
    main(args.step,args.site)

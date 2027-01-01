"""Recover the east tower beside the Split Mountain fold from USGS D24."""
import argparse
from pathlib import Path
import struct
import zlib

import fast_simplification
import laspy
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from elephant import local_shade
from north import multilevel, bridge, refine
from shelves import CACHE, encode, grid, sampler, sky_coverage
from strata import smooth

CENTER = np.array([32604,148,-1449])
WIDTH = 56
STEP = 1/16
# An inclined section perpendicular to the ridge captures the flat cap and
# the overhanging front in one chart. Coordinates are depth, rise and strike.
SIN = .431
COS = np.sqrt(1-SIN*SIN)
AXES = np.array([[.8*COS,-SIN,-.6*COS],[.8*SIN,COS,-.6*SIN],[.6,0.,.8]])


def samples():
    path = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
    dest = CACHE/'tower-raw.npy'
    if not dest.exists():
        pieces = []
        with laspy.open(path) as data:
            for b in data.chunk_iterator(500000):
                x,z = np.asarray(b.x)-550000,3650000-np.asarray(b.y)
                keep = ((x>32587)&(x<32625)&(z> -1476)&(z< -1426)&
                        np.isin(b.classification,[1,2])&(b.withheld==0)&(b.number_of_returns==1))
                pieces.append(np.column_stack([x[keep],b.z[keep],z[keep],b.point_source_id[keep]]))
        np.save(dest,np.concatenate(pieces))
    return np.load(dest)


def terrain(height,ss,rr):
    # Invert the slanted ray against the first intersection with the
    # existing ground. The back surface closes against this envelope.
    horizontal = np.arange(-12.,31.,.047)
    x = CENTER[0]+.8*horizontal+.6*ss[:,None]
    z = CENTER[2]-.6*horizontal+.8*ss[:,None]
    level = COS*(height(x,z)-CENTER[1])+SIN*horizontal
    level = np.maximum.accumulate(level,axis=1)
    reach = np.array([np.interp(rr,h,horizontal) for h in level])
    return (reach-SIN*rr)/COS


def fracture(s,r,d):
    rng = np.random.default_rng(3918)
    def field(width,span):
        noise = rng.standard_normal((int(np.ptp(s)/width)+6,int(np.ptp(r)/span)+6))
        return map_coordinates(noise,[(s-s.min())/width+2,(r-r.min())/span+2],order=3)
    y = COS*r-SIN*d
    x = COS*d+SIN*r
    grit = field(.31,.19)
    chip = field(.68,.42)
    warp = field(2.1,2.5)
    # Positions derived from traces of the shared bedding in DSC_3918,
    # 3921 and 3922. The broad red slab and the buff layers below have
    # different parting spacings even where little depth data survives.
    east = .8*x+.6*s-1.
    south = -.6*x+.8*s-4.
    phase = y+148.-.151*east-.026*south
    u = phase+.027*chip+.041*warp+.009*grit
    contacts = [132.,135.2,137.4,139.2,141.4,142.8,145.1,146.95,149.3,151.7,153.5,156.4,159.5,161.8,163.7,165.6,168.,180.]
    # The seam separating two lenses steps down where the face retreats.
    u += 1.18*smooth(2.9,7.3,east)*smooth(146.95,148.4,phase)*(1.-smooth(148.9,151.7,phase))
    k = np.clip(np.searchsorted(contacts,u),1,len(contacts)-1)
    lo,hi = u-np.take(contacts,k-1),np.take(contacts,k)-u
    lip = smooth(.021,.23,lo)*(1.-smooth(.26,1.16,lo))
    broad = .30*lip-.29*(1.-smooth(.025,.26,hi))
    broad -= .09*(1.-smooth(.004,.071,np.minimum(lo,hi)))
    broad *= .83+.27*smooth(-.8,.94,warp)
    broad *= 1.+.33*smooth(149.,154.,phase)
    fine = smooth(139.2,141.5,phase)*(1.-smooth(141.5,142.9,phase))
    fine += smooth(144.9,146.4,phase)*(1.-smooth(146.55,147.3,phase))
    fine += .96*(1.-smooth(137.1,139.2,phase))
    fine += .68*smooth(147.,149.,phase)*(1.-smooth(150.6,151.8,phase))
    fine += .84*smooth(155.9,157.2,phase)*(1.-smooth(158.3,159.3,phase))
    lines = [128.]
    while lines[-1]<180.:
        lines.append(lines[-1]+rng.uniform(.11,.33))
    layer = np.interp(u,lines,np.arange(len(lines)))%1.
    flake = (.68-layer)*smooth(.0,.22,layer)-.46*(1.-smooth(.05,.34,layer))
    # These cracks stop at different beds and have individually traced
    # rakes. The extra fractures taper before they meet a strong cleft.
    crevice = np.zeros_like(u)
    for e,h0,h1,tilt,width in [
            (4.63,143.68,150.11,.178,.216),(6.62,143.6,145.85,.14,.128),
            (8.52,144.1,146.5,.04,.162),(1.41,153.68,155.63,-.067,.189),
            (.27,146.7,151.2,.061,.089),(-1.08,147.3,149.2,-.06,.138),
            (3.25,158.2,160.6,-.10,.096)]:
        dist = abs(east-e-tilt*(148+y-h0)+.037*chip+.016*grit+.062*south)
        extent = smooth(h0-.16,h0+.23,y+148)*(1.-smooth(h1-.21,h1+.23,y+148))
        crevice += (1.-smooth(.0,width,dist))*extent
    joint = s+.24*x-.08*y+.081*warp+.062*chip+.021*grit
    split = np.interp(joint, np.cumsum(rng.uniform(1.,3.7,40))-37.,np.arange(40))%1.
    vein = smooth(-.6,.32,field(1.7,2.2))*(1.-smooth(.006,.116,np.minimum(split,1.-split)))
    return broad+.128*flake*(.26+.8*fine)-.215*vein-.36*crevice+.019*chip+.013*grit


def constrain_cap(s,r,d,separation):
    """Limit unsupported extensions beyond the photographed silhouette."""
    # Refit only the eye X and Y on laser returns. The attitude and lens
    # still come from the distant ridge. A ray moves into the bank along
    # the same inclined basis used in the fit, keeping the cap continuous.
    x,y,z = (np.stack([d,r,s],axis=-1)@AXES+CENTER).transpose(2,0,1)
    a,b,t = np.deg2rad([353.150101,.999592,14.370198])
    forward = [np.sin(a)*np.cos(t),np.sin(t),-np.cos(a)*np.cos(t)]
    right = np.array([np.cos(a),0.,np.sin(a)])
    up = np.cross(right,forward)
    axes = np.array([right*np.cos(b)+up*np.sin(b),up*np.cos(b)-right*np.sin(b),forward])
    eye = [32611.8079,133.8558,-1391.5413]
    q = (np.stack([x,y,z],axis=-1)-eye)@axes.T
    ray = axes@AXES[0]
    columns = [254,260,262,263,264,265,266,267,268,272,277,279,284,287,289,292,294,295,296,297,298,299,302,306,310,316,320,325,327,333]
    rows = [191,192,185,183,140,125,122,114,103,101,91,89,89,87,83,79,77,78,79,81,84,89,88,89,90,88,87,85,78,70]
    correction = np.zeros_like(d)
    window = (y>145)&(q[:,:,2]<68)
    for step in np.linspace(.0,1.55,32):
        i,j = np.nonzero(window)
        if not len(i):
            break
        X,Y,Z = (q[i,j]+step*ray).T
        u,v = 300+495.05884*X/Z,200-495.05884*Y/Z
        gap = np.interp(u,columns,rows)-v
        window[i,j] = (gap>.35)&(u>255)&(u<332)
        correction[window] = step
    variation = gaussian_filter(correction,.054/STEP)
    # Do not pull the supported rim into a forced match to one photo.
    taper = .53+.47*smooth(.09,.31,separation)
    return d+variation*taper


def surface(points,height):
    ss = np.arange(-14.,16.+STEP,STEP)
    rr = np.arange(-18.,23.+STEP,STEP)
    s,r = np.meshgrid(ss,rr,indexing='ij')
    back = terrain(height,ss,rr)
    p = (points[:,:3]-CENTER)@AXES.T
    mask = ((p[:,2]>ss[0])&(p[:,2]<ss[-1])&(p[:,1]>rr[0])&(p[:,1]<rr[-1])&
            (points[:,1]>134.45)&(p[:,0]>-14.)&(p[:,0]<15.))
    p = p[mask]
    delta = map_coordinates(back,[(p[:,2]-ss[0])/STEP,(p[:,1]-rr[0])/STEP],order=1)-p[:,0]
    p = p[(delta> -2.1)&(delta<13.)]
    p = p[cKDTree(p).query(p,k=3)[0][:,2]<1.1]
    print('laser samples',len(p),flush=True)
    fitted,d1,d3 = multilevel(p,back,ss,rr,STEP)
    # Constrain the interpolation through holes without eroding supported
    # control points on the tip and along the narrow notch to its left.
    inferred = bridge(fitted,d1,STEP)
    fitted += smooth(.34,1.50,d1)*np.clip(inferred-fitted,-3.,3.)
    support = (1.-smooth(.04,.57,d1))*(1.-smooth(.53,1.65,d3))
    detail = fracture(s,r,fitted)
    fitted -= detail*(.89-.75*support)
    # Blend by distance from the known footprint and absolute height
    # above the lower channel. Leave the original floor fully intact.
    height_above = 148.-132.42+COS*r-SIN*fitted
    toe = smooth(2.55,4.46,height_above+.61*detail+.23*np.sin(s*2.22))
    horizon = smooth(.25,3.7,rr[-1]-r)
    blend = smooth(.28,3.67,np.minimum(s-ss[0],ss[-1]-s)+detail)
    confidence = 1.-smooth(.89,2.7,d1)
    mask = toe*horizon*blend*confidence
    inner = gaussian_filter(back,.28/STEP)+1.32
    surface = gaussian_filter(inner+(fitted-inner)*mask,.54)
    # The chart can contain multiple points per pixel at the cap. Use
    # the actual 3D separation from a laser hit for the final silhouette.
    q = np.stack([surface,r,s],axis=-1)
    dist = cKDTree(p).query(q)[0]
    surface = constrain_cap(s,r,surface,dist)
    print('surface front displacement p10/50/90/99/max',
          np.percentile((back-surface)[mask>.1],[10,50,90,99,100]).round(2),flush=True)
    return surface,ss,rr,mask


def geometry(side,ss,rr,weight,height):
    # Alternate diagonals around convex edges, then simplify in local
    # metres to avoid the loss of precision from large world coordinates.
    s,r = np.meshgrid(ss,rr,indexing='ij')
    v = np.column_stack((side.ravel(),r.ravel(),s.ravel()))
    a = np.arange(side.size).reshape(side.shape)[:-1,:-1].ravel()
    b,c,d = a+len(rr),a+len(rr)+1,a+1
    rotate = abs(v[a,0]-v[c,0])>abs(v[b,0]-v[d,0])
    f = np.where(rotate[:,None],np.column_stack((a,b,d,b,c,d)),np.column_stack((a,b,c,a,c,d))).reshape(-1,3)
    f = f[np.max(weight.ravel()[f],axis=1)>.015]
    selected,indices = np.unique(f,return_inverse=True)
    verts,faces = fast_simplification.simplify(v[selected],indices.reshape(-1,3).astype('i4'),target_count=109000)
    edges = np.sort(faces[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    pairs,counts = np.unique(edges,axis=0,return_counts=True)
    rim = np.unique(pairs[counts==1])
    # Extend the last concealed row beneath the bank. Lowering is only
    # required when the DEM doubles back on itself behind the first hit.
    world = verts@AXES+CENTER
    x,y,z = world.T
    gap = np.maximum(0.,y+1.60-height(x,z))
    reveal = map_coordinates(weight,[(verts[:,2]-ss[0])/STEP,(verts[:,1]-rr[0])/STEP],order=1,mode='nearest')
    pull = 1.-smooth(.075,.58,reveal)
    pull[rim] = 1.
    world[:,1] -= gap*pull
    world,faces = refine(world,faces)
    verts = (world-CENTER)@AXES.T
    print('rim',len(rim),'vertices',len(world),'faces',len(faces),'bounds',
          world.min(0).round(2),world.max(0).round(2),flush=True)
    return world,faces,verts


def ambient(side,ss,rr,height):
    loc = (np.arange(96)+.5-48)*(WIDTH/96)
    x,y,z = np.meshgrid(loc,loc,loc,indexing='ij')
    d,r,s = (np.stack([x,y,z],axis=-1)@AXES.T).transpose(3,0,1,2)
    surface = map_coordinates(side,[(s-ss[0])/STEP,(r-rr[0])/STEP],order=1,cval=1.e6)
    base = height(x[:,0,:]+CENTER[0],z[:,0,:]+CENTER[2])
    solid = (d>surface)&(y+CENTER[1]>base[:,None,:])
    return sky_coverage(solid,loc)


def run(output):
    height = sampler(grid())
    side,ss,rr,mask = surface(samples(),height)
    v,f,local = geometry(side,ss,rr,mask,height)
    shade = local_shade(side,ss,rr,local,f,STEP)
    body,cover = encode(v,f,shade,center=CENTER,units=500)
    sky = ambient(side,ss,rr,height)
    data = struct.pack('<III',6,1,0)+body+sky+cover.tobytes()
    output.write_bytes(zlib.compress(data,9))
    print(output,output.stat().st_size,flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'tower.bin')
    run(parser.parse_args().output)

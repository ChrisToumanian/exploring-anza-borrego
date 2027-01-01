"""Recover the angular projection on the west bank just north of the fold."""
import argparse
import json
import runpy
import struct
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from elephant import triangulate, local_shade
from north import multilevel, bridge, refine
from shelves import CACHE, ROOT, grid, sampler, encode, sky_coverage
from strata import smooth

STEP = 1/24
WIDTH = 56
CENTER = np.array([32566,141,-1459])
# Local order is depth into rock, elevation, station toward the anticline.
# This is the negative of the outward D in the west-bend photo measurements.
FRAME = ((32566,-1459),(-.8,.6),-8.5,6.)
BASIS = np.array([[-.8,0.,.6],[0.,1.,0.],[.6,0.,.8]])
ORIGIN = np.array([32566.,0.,-1459.])
survey = runpy.run_path(str(ROOT/'scripts/west-bend.py'))
audit = runpy.run_path(str(ROOT/'scripts/north-audit.py'))


def joints(s,y,depth):
    # Broad partings in DSC_3921 near rows 570 and 600 at 1300 px wide.
    # The rising joints stop at the partings. Their unseen lengths and the
    # fine fractures over the sides are inferred, with a fixed seed.
    rng = np.random.default_rng(3921)

    def field(span,rise):
        a,b = (s-s.min())/span,(y-y.min())/rise
        samples = rng.normal(size=(int(a.max())+5,int(b.max())+5))
        return map_coordinates(samples,[a+1,b+1],order=3)

    warp = field(1.67,1.24)
    edge = field(.35,.28)
    grains = field(.125,.122)
    u = y-.119*s+.091*depth+.053*warp+.022*edge+.013*grains
    seams = np.array([126.,133.7,135.46,136.57,139.98,141.92,145.1,146.54,149.41,151.65,154.3,161.])
    i = np.clip(np.searchsorted(seams,u),1,len(seams)-1)
    lo,hi = u-seams[i-1],seams[i]-u
    shelf = .156*smooth(0.,.143,lo)*(1.-smooth(.19,.97,lo))
    shelf -= .19*(1.-smooth(.005,.234,hi))+.063*(1.-smooth(.004,.058,np.minimum(lo,hi)))
    shelf *= .78+.42*smooth(-.8,.8,warp)
    split = np.zeros_like(s)
    for x,base,cap,rake,width in [
            (-2.7,134.3,139.84,.15,.087),(.36,134.,136.67,-.43,.115),
            (-.98,136.46,140.3,.3,.144),(1.24,137.45,139.96,-.01,.074),
            (-3.,139.74,141.96,-.28,.127),(-.08,139.93,144.68,-.54,.177),
            (1.01,140.22,145.24,-.21,.124),(-2.89,145.,149.86,.36,.126)]:
        seam = s-x-rake*(u-base)+.15*depth+.068*warp+.037*edge+.014*grains
        fade = smooth(base-.17,base+.13,u)*(1.-smooth(cap-.25,cap+.16,u))
        split += (1.-smooth(.016,width,abs(seam)))*fade
    return shelf-.193*split+.041*warp+.039*edge+.018*grains


def surface(height,points):
    start,end = FRAME[2:]
    ss = np.linspace(start,end,round((end-start)/STEP)+1)
    yy = np.linspace(132.,154.,round(22/STEP)+1)
    s,y = np.meshgrid(ss,yy,indexing='ij')

    def bank(d,t):
        return height(ORIGIN[0]-.8*d+.6*t,ORIGIN[2]+.6*d+.8*t)

    d = np.arange(-3.25,20.,.025)
    levels = np.maximum.accumulate(bank(d,ss[:,None]),axis=1)
    back = np.array([np.interp(yy,row,d) for row in levels])
    # The far side of a notch jumps 10 m inland. Ease into the first
    # ridge and stop there rather than stretching rock across the hollow.
    extent = np.interp(ss,[-8.5,-7.,-5.,-2.,0.,2.,6.],[2.85,3.1,4.3,5.4,7.25,7.6,9.5])
    cap = np.array([np.interp(x,d,row) for x,row in zip(extent,levels)])
    edge = smooth(1.98,2.92,cap[:,None]-y)
    buried = np.array([np.interp(yy+2.13,row,d) for row in levels])
    buried = np.minimum(buried+.24,extent[:,None]+.2)
    back = np.minimum(back,extent[:,None])
    p = (points[:,:3]-ORIGIN)@BASIS.T
    use = ((p[:,0]>-2.9)&(p[:,0]<7.1)&(p[:,1]>133.45)&(p[:,1]<yy[-1])&
           (p[:,2]>start)&(p[:,2]<end))
    p = p[use]
    idx = [(p[:,2]-start)/STEP,(p[:,1]-yy[0])/STEP]
    projection = map_coordinates(back,idx,order=1)-p[:,0]
    p = p[(projection>-1.76)&(projection<5.25)]
    p = p[cKDTree(p).query(p,k=3)[0][:,2]<1.46]
    fitted,d1,d3 = multilevel(p,np.minimum(back,6.5),ss,yy,STEP)
    inferred = bridge(fitted,d1,STEP)
    fitted += smooth(.38,1.58,d1)*np.clip(inferred-fitted,-2.15,2.15)
    trust = (1.-smooth(.066,.54,d1))*(1.-smooth(.48,1.43,d3))
    relief = joints(s,y,fitted)
    fitted -= relief*(1.16-.88*trust)
    # At the recess below the tip there are almost no side returns.
    # Turn back under the low shoulder without touching the graded sand.
    lip = np.interp(s,[-8.5,-7.,-5.,-3.9,-1.43,-.8,.24,1.,2.,3.,6.],
                    [135.7,135.84,136.1,134.43,134.04,134.08,134.77,135.21,135.48,134.9,134.98])
    foot = smooth(np.maximum(133.47,lip-1.14),lip,y+.06*np.sin(3.17*s)+.21*relief)
    weight = foot*edge*smooth(.18,1.86,end-s+.36*relief)*smooth(.14,1.27,s-start+.34*relief)
    weight *= smooth(.17,3.3,yy[-1]-y)*(1.-smooth(1.42,3.45,d1))
    behind = gaussian_filter(back,.31/STEP)+.81
    side = behind+(fitted-behind)*weight
    side = gaussian_filter(np.maximum(side,back-5.12),.48)
    side += (1.-smooth(.01,.29,weight))*np.maximum(0.,buried-side)
    print('section',len(p),'returns, peak projection',round(-side.min(),3),flush=True)
    return side,back,ss,yy,weight,bank


def geometry(height,points):
    side,back,ss,yy,weight,bank = surface(height,points)
    v,f = triangulate(side,back,ss,yy,32900,bank,support=weight>.01)
    indices = [(v[:,2]-ss[0])/STEP,(v[:,1]-yy[0])/STEP]
    reveal = map_coordinates(weight,indices,order=1,mode='nearest')
    pairs = np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    links,counts = np.unique(pairs,axis=0,return_counts=True)
    rim = np.unique(links[counts==1])
    pull = 1.-smooth(.025,.185,reveal)
    pull[rim] = 1.
    v[:,1] -= np.maximum(0.,v[:,1]+1.85-bank(v[:,0],v[:,2]))*pull
    # Straighten short folded triangles in the chart after simplification,
    # preserving measured depth and keeping the hidden perimeter fixed.
    a,b = np.concatenate((links,links[:,::-1])).T
    degree = np.bincount(a)
    for _ in range(18):
        q = v[:,1:]
        u = q[f[:,1]]-q[f[:,0]]
        w = q[f[:,2]]-q[f[:,0]]
        wrong = np.unique(f[u[:,0]*w[:,1]-u[:,1]*w[:,0]>=-.00005])
        if not len(wrong):
            break
        mean = np.column_stack([np.bincount(a,weights=col[b])/degree for col in q.T])
        amount = np.zeros(len(v))
        amount[wrong] = .16
        amount[b[amount[a]>0]] = .16
        amount[wrong] = .49
        amount[rim] = 0.
        q += (mean-q)*amount[:,None]
    v,f = refine(v,f)
    # Correct near-collinear projected edges that turn after rounding
    # in world axes. Only the vertex opposite the longest side can move.
    q = np.rint((v@BASIS)*500)*.002@BASIS.T
    a,b,c = q[f].transpose(1,0,2)
    mid = (a+b+c)/3
    turn = (np.cross(b-a,c-a)[:,0]>1.e-10)&(mid[:,1]>bank(mid[:,0],mid[:,2]))
    for face in f[turn]:
        edge = q[face,1:]-q[np.roll(face,1),1:]
        j = np.argmax(np.linalg.norm(edge,axis=1))
        k = face[(j+1)%3]
        if k not in rim:
            dy,dz = edge[j]
            v[k,1:] = q[k,1:]+.004*np.array([dz,-dy])/np.hypot(dy,dz)
    world = v@BASIS+ORIGIN
    return world,f[:,::-1],(side,ss,yy,v,f)


def build(height,points):
    world,faces,(side,ss,yy,v,f) = geometry(height,points)
    shade = local_shade(side,ss,yy,v,f,STEP)
    body,cover = encode(world,faces,shade,center=CENTER,units=500)
    loc = (np.arange(96)+.5-48)*(WIDTH/96)
    x,y,z = [coord+loc for coord in CENTER]
    xx,zz = np.meshgrid(x,z,indexing='ij')
    plan = np.stack((xx-CENTER[0],zz-CENTER[2]),axis=2)
    station = plan@BASIS[2,[0,2]]
    depth = plan@BASIS[0,[0,2]]
    floor = height(xx,zz)
    solid = np.zeros((96,96,96),bool)
    for j,h in enumerate(y):
        coord = [(station-ss[0])/STEP,np.full_like(station,(h-yy[0])/STEP)]
        wall = map_coordinates(side,coord,order=1,cval=1.e6)
        solid[:,j,:] = (depth>wall)&(h>floor)
    sky = sky_coverage(solid,loc)
    return zlib.compress(struct.pack('<III',6,1,0)+body+sky+cover.tobytes(),9)


def route():
    roads = json.loads((ROOT/'src/roads.json').read_bytes())
    path = np.array(next(r['points'] for r in roads if r['name']=='Fish Creek Wash'))
    use = (abs(path[:,0]-CENTER[0])<30.)&(abs(path[:,1]-CENTER[2])<43.)
    path = path[use][::-1]
    road = np.concatenate([np.linspace(a,b,int(np.ceil(np.linalg.norm(b-a)/.03)),endpoint=False)
                           for a,b in zip(path,path[1:])]+[path[-1:]])
    s = (road-FRAME[0])@BASIS[2,[0,2]]
    if np.any(np.diff(s)<=0):
        raise ValueError('Expected monotonic road')
    return road[(s>=-18)&(s<=16)]


def check(data,height,points,holdouts):
    tower = runpy.run_path(str(ROOT/'scripts/tower-check.py'))
    v,f = tower['unpack'](zlib.decompress(data))
    tri = v[f]
    print(len(data),'bytes',len(v),'vertices',len(f),'triangles, bounds',
          v.min(0).round(3),v.max(0).round(3))
    audit['seams'](tri,height)
    front = audit['front'](FRAME,tri)
    mid = tri.mean(axis=1)
    normals = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    turn = (normals@BASIS[0]>0)&(mid[:,1]>height(mid[:,0],mid[:,2])+.01)
    print('turned triangles',turn.sum(),np.linalg.norm(normals[turn],axis=1).sum()*.5)
    road = route()
    audit['envelope'](tri,road,height)
    high = points[survey['visible_mask'](points)]
    repeated = audit['repeated'](points,.60)[survey['visible_mask'](points)]
    loc = audit['local'](FRAME,high)
    before = audit['dem_face'](FRAME,height,road,loc[:,1:])
    depth = audit['hit'](front,0,loc[:,1:])
    error = np.minimum(depth,before)-loc[:,0]
    audit['summary']('DEM',before-loc[:,0])
    audit['summary']('nose',error)
    audit['summary']('repeated',error[repeated])
    print('upper hits',len(high),'reaching face first',sum(depth<before))
    low = points[points[:,1]<132]
    dist,idx = cKDTree(low[:,[0,2]]).query(high[:,[0,2]],k=4)
    sand = low[idx,1]
    paired = ((dist[:,0]<=.2)&(dist[:,3]<=.82)&(np.ptp(sand,axis=1)<=.42)
              &(high[:,1]-np.median(sand,axis=1)>3.6))
    base = height(high[:,0],high[:,2])
    flat = paired&(abs(base-np.median(sand,axis=1))<.20)
    over = audit['hit'](tri,1,high[flat][:,[0,2]])-base[flat]
    print('pairs',sum(paired),'same floor',len(over),'below 2.35 m',sum(over<2.35),
          'lowest gap',round(over.min(),3),'ray hits',np.isfinite(over).sum())
    if turn.any() or over.min()<2.35 or np.any(depth>=before):
        raise ValueError('Check the rim, the clearance below the lip and the projected edge')
    if holdouts:
        test = np.zeros(len(high))
        for strip in np.unique(high[:,4]):
            mask = high[:,4]==strip
            verts,faces,_ = geometry(height,points[points[:,4]!=strip])
            body,_ = encode(verts,faces,np.zeros(len(verts)),center=CENTER,units=500)
            p,idx,_ = audit['block'](body,0)
            face = audit['front'](FRAME,p[idx])
            test[mask] = np.minimum(before[mask],audit['hit'](face,0,loc[mask,1:]))-loc[mask,0]
            audit['summary']('omit '+str(int(strip)),test[mask])
        audit['summary']('all held out',test)
        audit['summary']('repeat holdout',test[repeated])


def run(output,verify,holdouts):
    p = survey['load']()
    pts = p[p[:,6]==1]
    height = sampler(grid())
    if not verify:
        output.write_bytes(build(height,pts))
    check(output.read_bytes(),height,pts,holdouts)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'nose.bin')
    parser.add_argument('--verify',action='store_true')
    parser.add_argument('--holdouts',action='store_true')
    args = parser.parse_args()
    run(args.output,args.verify,args.holdouts)

"""Fit the two flanks and crown of a sandstone buttress near Wind Caves."""
import argparse
import json
import runpy
import struct
import zlib
from pathlib import Path

import fast_simplification
import laspy
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

from north import multilevel, bridge, refine
from shelves import CACHE, ROOT, grid, sampler, encode, sky_coverage
from strata import smooth

CENTER = np.array([32442,157,-786])
WIDTH = 56
STEP = 1/16
# A straight chart misses the right shoulder of the projection. Wrap rays
# around a tilted axis rising inside the rock, then fan up over the crown.
PIVOT = np.array([32440.5,160.,-789.35])
SIN,COS = np.sin(.24),np.cos(.24)
SCALE = 10.
START,END = -23.5,13.5
BOTTOM,TOP = -16.5,15.5
SOURCE = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582650.laz'
audit = runpy.run_path(str(ROOT/'scripts/north-audit.py'))


def survey():
    rows = []
    with laspy.open(SOURCE) as file:
        for chunk in file.chunk_iterator(400000):
            x,z = np.asarray(chunk.x)-550000,3650000-np.asarray(chunk.y)
            ok = ((abs(x-32443)<36)&(abs(z+783)<36)&(chunk.withheld==0)&
                  np.isin(chunk.classification,[1,2])&(chunk.number_of_returns==1))
            if ok.any():
                rows.append(np.column_stack((x[ok],chunk.z[ok],z[ok],
                                              chunk.classification[ok],chunk.point_source_id[ok])))
    return np.concatenate(rows)


def route():
    lines = json.loads((ROOT/'src/roads.json').read_bytes())
    path = np.asarray(next(r['points'] for r in lines if r['name']=='Fish Creek Wash'))
    path = path[(abs(path[:,0]-32443)<52)&(abs(path[:,1]+783)<58)]
    return np.concatenate([np.linspace(a,b,int(np.ceil(np.linalg.norm(b-a)/.03)),endpoint=False)
                           for a,b in zip(path,path[1:])]+[path[-1:]])


def local(p):
    x,y,z = np.moveaxis(p[...,:3]-PIVOT,-1,0)
    y,z = COS*y-SIN*z,COS*z+SIN*y
    radius = np.hypot(x,z)
    u = np.maximum(0.,y)
    depth = -np.hypot(radius,u)
    level = np.minimum(y,0.)+SCALE*np.arctan2(u,radius)
    station = SCALE*np.arctan2(x,z)
    return np.stack((depth,level,station),axis=-1)


def rays(level,station):
    az = station/SCALE
    angle = np.maximum(level,0.)/SCALE
    up = np.minimum(level,0.)
    u,v,w = np.cos(angle)*np.sin(az),np.sin(angle),np.cos(angle)*np.cos(az)
    origin = np.stack((np.zeros_like(up),COS*up,-SIN*up),axis=-1)+PIVOT
    direction = np.stack((u,COS*v+SIN*w,COS*w-SIN*v),axis=-1)
    return origin,direction


def world(points):
    origin,direction = rays(points[...,1],points[...,2])
    return origin-points[...,0:1]*direction


def background(height,level,station):
    # Work outward from an interior point. Track the first exit so that a
    # second shoulder beyond a gully cannot capture the end of the new mesh.
    origin,direction = rays(level,station)
    def margin(distance):
        x,y,z = np.moveaxis(origin+distance[...,None]*direction,-1,0)
        return height(x,z)-y
    estimates = np.full((2,)+level.shape,16.)
    for r in np.arange(.0,16.,.25):
        gap = margin(r)
        for j,sink in enumerate((0.,2.18)):
            estimates[j] = np.minimum(estimates[j],np.where(gap<sink,r,16.))
    for j,sink in enumerate((0.,2.18)):
        hi = estimates[j]
        lo = np.maximum(0.,hi-.25)
        for _ in range(7):
            mid = (lo+hi)*.5
            visible = margin(mid)<sink
            lo,hi = np.where(visible,lo,mid),np.where(visible,mid,hi)
        estimates[j] = -(lo+hi)*.5
    return estimates


def texture(x,y,z,s):
    # The blocky beds, offset joints and weathered foot use the nearby
    # exposures in IMG_0045 for scale. The individual cracks are inferred.
    rng = np.random.default_rng(650)
    def field(span,rise):
        u,v = np.indices(s.shape)*STEP
        noise = rng.normal(size=(int(u.max()/span)+5,int(v.max()/rise)+5))
        return map_coordinates(noise,[u/span+1,v/rise+1],order=3)
    warp = field(2.16,1.63)
    chip = field(.47,.35)
    grit = field(.18,.16)
    bed = y-.21*(x-32443.)-.061*(z+783.)+.086*warp+.025*chip+.012*grit
    bands = [130.,147.,149.93,151.03,152.56,154.9,155.81,157.74,159.75,162.28,
             164.18,164.95,166.67,168.02,169.23,172.1,180.,195.]
    k = np.clip(np.searchsorted(bands,bed),1,len(bands)-1)
    lo,hi = bed-np.take(bands,k-1),np.take(bands,k)-bed
    step = .157*smooth(.028,.21,lo)*(1.-smooth(.33,1.38,lo))-.113*(1.-smooth(.018,.24,hi))
    step -= .081*(1.-smooth(.015,.077,np.minimum(lo,hi)))
    joints = s+.65*(z+783.)+.18*(y-157.)+.096*warp+.038*chip+.016*grit
    breaks = np.cumsum(rng.uniform(1.27,3.82,40))-45.
    phase = np.interp(joints,breaks,np.arange(len(breaks)))%1.
    cuts = (1.-smooth(.006,.082,np.minimum(phase,1.-phase)))*smooth(-.96,.62,field(1.62,2.14))
    hard = smooth(149.,156.,y)*(.54+.57*smooth(-1.,.84,warp))
    return hard*(step-.225*cuts)+.039*warp+.034*chip+.024*grit


def fit(points,base,start):
    ss = np.arange(start,END+STEP,STEP)
    yy = np.arange(BOTTOM,TOP+STEP,STEP)
    station,level = np.meshgrid(ss,yy,indexing='ij')
    back,buried = base
    p = local(points)
    selected = ((p[:,0]>-14.)&(p[:,0]<-1.1)&(p[:,1]>BOTTOM)&(p[:,1]<TOP)&
                (p[:,2]>start)&(p[:,2]<END)&(points[:,1]>147.31))
    p = p[selected]
    loc = [(p[:,2]-start)/STEP,(p[:,1]-BOTTOM)/STEP]
    delta = map_coordinates(back,loc,order=1)-p[:,0]
    p = p[(delta>-1.42)&(delta<8.)]
    p = p[cKDTree(p).query(p,k=3)[0][:,2]<1.02]
    fitted,d1,d3 = multilevel(p,back,ss,yy,STEP)
    inferred = bridge(fitted,d1,STEP)
    fitted += smooth(.4,1.75,d1)*np.clip(inferred-fitted,-2.7,2.7)
    support = (1.-smooth(.065,.47,d1))*(1.-smooth(.48,1.33,d3))
    q = np.stack((fitted,level,station),axis=-1)
    x,y,z = np.moveaxis(world(q),-1,0)
    rock = texture(x,y,z,station)
    fitted -= rock*(1.06-.85*support)
    # The western shoulder is mostly represented in the grid. Blend into
    # its slope progressively and give the weathered ledges less relief.
    west = 1.-smooth(-11.,-6.,station)
    fitted += west*(.15*rock-.031)
    fitted = np.maximum(fitted,back-(1.-west)*8.-west*(.45+1.9*(1.-smooth(.2,1.33,d1))))
    # Roll the underside into solid terrain at the bottom. The upper
    # returns remain separate from the measured sandy driving surface.
    lip = smooth(147.94,149.22,y+.18*np.sin(.74*station)+.58*rock)
    edge = smooth(.18,4.29,np.minimum(station-start,END-station)+.46*rock)
    if start==START:
        border = station-start+.83*np.sin(.52*level)-.48*np.cos(1.17*level)+.91*rock
        edge *= smooth(.5,5.65,border)
        edge *= 1.-smooth(10.75,13.15,-back)
    cap = smooth(.16,1.78,np.minimum(level-BOTTOM,TOP-level)+.13*rock)
    weight = lip*edge*cap*(1.-smooth(1.,3.24,d1))
    weight *= 1.-smooth(-1.6,-.35,buried)
    inner = gaussian_filter(back,.29/STEP)+.69
    inner += west*(gaussian_filter(back,.17/STEP)+.24-inner)
    side = inner+(fitted-inner)*weight
    side = gaussian_filter(np.maximum(side,back-8.1),.49)
    side += (1.-smooth(.018,.29,weight))*np.maximum(0.,buried+.087-side)
    print('surface returns',len(p),'peak addition',round((back-side).max(),3),flush=True)
    return side,weight


def section(points,base):
    # Retain the original phase of the fitted beds on the projecting face.
    # Crossfade the two fits in their common survey coverage.
    start = -11.5
    i = round((start-START)/STEP)
    west,weight = fit(points,base,START)
    east,mask = fit(points,base[:,i:],start)
    t = smooth(-7.04,-4.15,np.arange(start,END+STEP,STEP))[:,None]
    west[i:] += t*(east-west[i:])
    weight[i:] += t*(mask-weight[i:])
    return west,weight


def face_metrics(vertices,faces,height):
    a,b,c = vertices[faces].transpose(1,0,2)
    center = (a+b+c)/3
    d,level,station = local(center).T
    direction = rays(level,station)[1]
    normal = np.cross(b-a,c-a)
    visible = center[:,1]>height(center[:,0],center[:,2])+.01
    area = np.linalg.norm(normal,axis=1)*.5
    orientation = np.sum(normal*direction,axis=1)
    return visible,area,orientation,direction


def fair(v,f,rim,height):
    # A sliver can tip over when coordinates round to 2 mm on the curved
    # surface. Adjust the middle corner in the tangent plane of the ray.
    # Keep the outer edge pinned and recheck all neighboring faces.
    fixed = np.zeros(len(v),bool)
    fixed[rim] = True
    for _ in range(15):
        rounded = np.rint(v*500)*.002
        visible,area,dot,direction = face_metrics(rounded,f,height)
        flipped = np.flatnonzero(visible&(dot<=1.e-8))
        if not len(flipped):
            break
        for i in flipped:
            ids = f[i]
            edges = rounded[ids]-rounded[np.roll(ids,1)]
            slope = np.cross(direction[i],edges)
            size = np.linalg.norm(slope,axis=1)
            j = np.argmax(size)
            k = ids[(j+1)%3]
            if not fixed[k] and size[j]>1.e-8:
                move = np.clip(-dot[i]/size[j]+.0019,.0025,.017)
                v[k] = rounded[k]+slope[j]*(move/size[j])


def geometry(height,points,base):
    side,weight = section(points,base)
    i,j = np.indices(side.shape)
    chart = np.stack((side,BOTTOM+j*STEP,START+i*STEP),axis=-1).reshape(-1,3)
    v = world(chart)
    a = np.arange(side.size).reshape(side.shape)[:-1,:-1].ravel()
    b,c,d = a+side.shape[1],a+side.shape[1]+1,a+1
    turn = np.sum((v[a]-v[c])**2,axis=1)>np.sum((v[b]-v[d])**2,axis=1)
    f = np.where(turn[:,None],np.column_stack((a,b,d,b,c,d)),np.column_stack((a,b,c,a,c,d))).reshape(-1,3)
    f = f[weight.ravel()[f].max(1)>.012]
    chosen,ids = np.unique(f,return_inverse=True)
    verts,faces = fast_simplification.simplify(v[chosen]-CENTER,ids.reshape(-1,3).astype('i4'),
                                              target_count=123000)
    verts += CENTER
    edges = np.sort(faces[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    pairs,count = np.unique(edges,axis=0,return_counts=True)
    rim = np.unique(pairs[count==1])
    # Preserve the perimeter inside the grid after reducing triangle count.
    gap = verts[rim,1]+1.93-height(verts[rim,0],verts[rim,2])
    verts[rim,1] -= np.maximum(0.,gap)
    verts,faces = refine(verts,faces)
    fair(verts,faces,rim,height)
    return verts,faces,side


def front(side,xyz):
    p = local(xyz)
    return map_coordinates(side,[(p[...,2]-START)/STEP,(p[...,1]-BOTTOM)/STEP],
                           order=1,cval=1.e5)-p[...,0]


def lighting(height,v,f,side):
    # Both flanks curve around the tip. Cast local occlusion rays in
    # world metres to avoid stretching them with the angular grid.
    a,b,c = v[f].transpose(1,0,2)
    normals = np.zeros_like(v)
    for k in f.T:
        np.add.at(normals,k,np.cross(b-a,c-a))
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-9)
    start = v+normals*.036
    total,blocked = np.zeros((2,len(v)))
    for i in range(40):
        tilt = (i+.5)/20-1
        r = np.sqrt(1-tilt**2)
        angle = i*2.39996323
        direction = np.array([np.cos(angle)*r,tilt,np.sin(angle)*r])
        w = np.maximum(0.,normals@direction)
        use = w>0
        hit = np.zeros(use.sum())
        for length in (.09,.166,.31,.61,1.16):
            gap = front(side,start[use]+direction*length)
            hit = np.maximum(hit,(1.-smooth(-.014,.02,gap))*(1.-.65*length))
        total += w
        blocked[use] += w[use]*hit
    contact = np.rint(255*blocked/np.maximum(1.,total)).clip(0,255).astype('u1')
    loc = (np.arange(96)+.5-48)*(WIDTH/96)
    x,y,z = [coordinate+loc for coordinate in CENTER]
    xx,zz = np.meshgrid(x,z,indexing='ij')
    floor = height(xx,zz)
    solid = np.zeros((96,96,96),bool)
    for i,h in enumerate(y):
        xyz = np.stack((xx,np.full_like(xx,h),zz),axis=-1)
        solid[:,i,:] = (front(side,xyz)<0.)&(h>floor)
    return contact,sky_coverage(solid,loc)


def build(height,points,base):
    v,f,side = geometry(height,points,base)
    shade,sky = lighting(height,v,f,side)
    body,contact = encode(v,f,shade,center=CENTER,units=500)
    return zlib.compress(struct.pack('<III',6,1,0)+body+sky+contact.tobytes(),9)


def visible_returns(cloud,dem,height):
    # Conservative bound to the packed elevation surface. Treat each grid
    # post as a solid column covering all four cells adjoining the post.
    # Their union contains the bilinear DEM and overestimates its reach.
    keep = cloud[:,1]-height(cloud[:,0],cloud[:,2])>1.
    p = cloud[keep]
    x,y,z = p[:,:3].T
    u,v = (x-31872)*2,(z+4608)*2
    i,j = np.floor(u).astype(int),np.floor(v).astype(int)
    dist = np.full(len(p),12.25)
    for a,b in np.ndindex(16,16):
        col,row = i+a-7,j+b-7
        dx = np.maximum(0.,abs(u-col)-1)*.5
        dz = np.maximum(0.,abs(v-row)-1)*.5
        dy = np.maximum(0.,y-dem[row,col])
        dist = np.minimum(dist,dx*dx+dz*dz+dy*dy)
    p = p[dist>.59**2]
    tree = cKDTree(p[:,:3]*[1.,.43,1.])
    graph = tree.sparse_distance_matrix(tree,1.47,output_type='coo_matrix')
    _,labels = connected_components(graph,directed=False)
    selected = labels==labels[np.argmin(np.sum((p[:,:3]-[32443,164,-783])**2,axis=1))]
    return p[selected],np.sqrt(dist[dist>.59**2][selected])


def distances(tri,points):
    # Nearest packed triangle, including edge or vertex contacts. For any
    # improvement on a nearest-vertex distance, a triangle centroid must be
    # within that distance plus the furthest corner of its triangle.
    centers = tri.mean(axis=1)
    radii = np.linalg.norm(tri-centers[:,None,:],axis=2).max(1)
    best = cKDTree(tri.reshape(-1,3)).query(points)[0]
    cutoff = np.ceil(np.log2(np.maximum(.0625,radii)))
    for k in np.unique(cutoff):
        ids = np.flatnonzero(cutoff==k)
        tree = cKDTree(centers[ids])
        for j in range(0,len(points),32):
            selection = points[j:j+32]
            neighbors = tree.query_ball_point(selection,best[j:j+32]+2.**k+1.e-8)
            count = [len(a) for a in neighbors]
            if not sum(count):
                continue
            pi = np.repeat(np.arange(len(selection))+j,count)
            fi = ids[np.concatenate([a for a in neighbors if a])]
            a,b,c = tri[fi].transpose(1,0,2)
            p = points[pi]
            normal = np.cross(b-a,c-a)
            normal /= np.maximum(1.e-10,np.linalg.norm(normal,axis=1,keepdims=True))
            gap = np.sum((p-a)*normal,axis=1)
            inside = np.ones(len(pi),bool)
            edge = np.full(len(pi),np.inf)
            for start,end in ((a,b),(b,c),(c,a)):
                d,v = end-start,p-start
                inside &= np.sum(np.cross(d,v)*normal,axis=1)>=0
                t = np.clip(np.sum(d*v,axis=1)/np.maximum(1.e-15,np.sum(d*d,axis=1)),0.,1.)
                edge = np.minimum(edge,np.linalg.norm(v-t[:,None]*d,axis=1))
            np.minimum.at(best,pi,np.where(inside,abs(gap),edge))
    return best


def terrain_faces(height):
    x,z = np.meshgrid(np.arange(32424.,32460.,.5),np.arange(-804.,-765.,.5))
    vertex = np.stack((x,height(x,z),z),axis=-1).reshape(-1,3)
    a = np.arange(x.size).reshape(x.shape)[:-1,:-1].ravel()
    b = a+x.shape[1]
    face = np.vstack((np.column_stack((a,a+1,b)),np.column_stack((a+1,b+1,b))))
    return vertex[face]


def report(name,error):
    q = np.percentile(error,[50,90,100])
    print(name,len(error),'p50/90/max',np.round(q,3),'within 25/50 cm',sum(error<=.25),sum(error<=.5))


def sightlines(height,high,road):
    middle = np.median(high[:,:3],axis=0)
    i = cKDTree(road).query(middle[[0,2]])[1]
    t = np.linspace(0.,.998,96)
    def visible(x,z,eye):
        plan = [x,z]+(high[:,[0,2]]-[x,z])[:,None,:]*t[None,:,None]
        yy = eye+(high[:,1]-eye)[:,None]*t
        return (height(plan[...,0],plan[...,1])<yy).all(axis=1)
    seen = np.zeros(len(high),bool)
    for j in [i,max(0,i-400),min(len(road)-1,i+400)]:
        x,z = road[j]
        y = height(*road[j:j+1].T)[0]
        hits = visible(x,z,y+1.85)
        seen |= hits
        print('road eye',np.round([x,y+1.85,z],2),'clear grid rays',hits.sum())
    print('union of road views',seen.sum())
    # GPS centres of the two nearby field references. Test intervening
    # terrain rather than assuming the photos show this particular shelf.
    for x,z in [(32366.9,-848.3),(32349.4,-896.5)]:
        y = height(*np.array([[x,z]]).T)[0]+1.55
        print('photo eye',np.round([x,y,z],2),'clear grid rays',visible(x,z,y).sum())


def check(data,cloud,dem,height,base,holdouts):
    unpacked = zlib.decompress(data)
    if struct.unpack_from('<III',unpacked)!=(6,1,0):
        raise ValueError('Expected one v6 block with no ground edits')
    v,f,n = audit['block'](unpacked,12)
    if n+4*96**3+len(v)!=len(unpacked) or f.max()>=len(v):
        raise ValueError('Invalid lower reach block')
    tri = v[f]
    print(len(data),'bytes',len(v),'vertices',len(f),'triangles',v.min(0).round(3),v.max(0).round(3))
    audit['seams'](tri,height)
    visible,area,dot,_ = face_metrics(v,f,height)
    print('area of triangles with exposed centroids',round(area[visible].sum(),3),
          'turned inward',sum(visible&(dot<0.)))
    road = route()
    audit['envelope'](tri,road,height)
    high,margin = visible_returns(cloud,dem,height)
    repeated = audit['repeated'](high,.6)
    print('projection',len(high),high[:,:3].min(0).round(2),high[:,:3].max(0).round(2),
          'repeated',repeated.sum(),'conservative gap p50/90',np.percentile(margin,[50,90]).round(3))
    sightlines(height,high,road)
    low = cloud[(cloud[:,1]<147.5)&(cloud[:,1]>145.1)]
    dist,idx = cKDTree(low[:,[0,2]]).query(high[:,[0,2]],k=4)
    sand = low[idx,1]
    floor = height(high[:,0],high[:,2])
    paired = ((dist[:,0]<.2)&(dist[:,3]<.82)&(np.ptp(sand,axis=1)<.42)
              &(abs(np.median(sand,axis=1)-floor)<.2))
    gap = audit['hit'](tri,1,high[paired][:,[0,2]])-floor[paired]
    ground = (low[idx,3]==2).any(axis=1)
    print('supported low samples',len(gap),'ground class present',sum(ground&paired),
          'struck',sum(np.isfinite(gap)),
          'minimum clearance',round(gap.min(),3),'below 2.35 m',sum(gap<2.35))
    if not area.all() or np.any(visible&(dot<0.)) or gap.min()<2.35:
        raise ValueError('Check triangle orientation and clearance')
    reference = distances(terrain_faces(height),high[:,:3])
    err = distances(tri,high[:,:3])
    report('terrain',reference)
    report('packed face',err)
    report('repeated',err[repeated])
    # Separate the western shoulder from the original projecting tip.
    # Ignore triangles entirely under the grid when measuring the addition.
    d,l,s = local(cloud).T
    west = cloud[(d>-11.5)&(d<-2.6)&(l>-12.5)&(l<3.)&(s>-20.)&(s<-9.)]
    supported = audit['repeated'](west,.6)
    overshoot = west[:,1]-height(west[:,0],west[:,2])>.25
    show = v[:,1]>height(v[:,0],v[:,2])
    terrain = distances(terrain_faces(height),west[:,:3])
    combined = np.minimum(terrain,distances(tri[show[f].any(1)],west[:,:3]))
    report('west terrain',terrain)
    report('west combined',combined)
    report('west repeated',combined[supported])
    report('west repeated above grid',combined[supported&overshoot])
    if holdouts:
        test = np.full(len(high),np.inf)
        for strip in np.unique(high[:,4]):
            mask = high[:,4]==strip
            vertices,faces,_ = geometry(height,cloud[cloud[:,4]!=strip],base)
            body,_ = encode(vertices,faces,np.zeros(len(vertices)),center=CENTER,units=500)
            p,idx,_ = audit['block'](body,0)
            test[mask] = distances(p[idx],high[mask,:3])
            report('omit '+str(int(strip)),test[mask])
        report('all held out',test)
        report('repeated held out',test[repeated])
        for i in np.argsort(-test)[:3]:
            print('largest held-out errors',high[i,:3].round(2),int(high[i,4]),round(test[i],3))


def run(output,verify,holdouts):
    dem = grid()
    height = sampler(dem)
    points = survey()
    base = None
    if holdouts or not verify:
        ss = np.arange(START,END+STEP,STEP)
        yy = np.arange(BOTTOM,TOP+STEP,STEP)
        station,level = np.meshgrid(ss,yy,indexing='ij')
        base = background(height,level,station)
    if not verify:
        output.write_bytes(build(height,points,base))
    check(output.read_bytes(),points,dem,height,base,holdouts)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'lower-reach.bin')
    parser.add_argument('--verify',action='store_true',help='Check existing block without writing')
    parser.add_argument('--holdouts',action='store_true',help='Refit without each flight strip')
    args = parser.parse_args()
    run(args.output,args.verify,args.holdouts)

"""Build and check the two small Fish Creek banks on USGS tile 11SNS582652."""
import argparse
import json
import runpy
import struct
import zlib
from pathlib import Path

import laspy
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

from elephant import STEP, EXTENT, aggregate, triangulate, local_shade
from north import multilevel, bridge, refine
from shelves import CACHE, ROOT, grid, sampler, encode, sky_coverage
from strata import smooth

# Positive local depth follows a horizontal ray from the wash into rock.
# Name, direction, X origin, Z limits, Y limits, target vertices, reference Z.
SITES = [
    ('Elephant Trees north', 1, 32899, -2623, -2575, 118, 138, 56400, -2604),
    ('West', -1, 32716, -2146, -2095, 124, 152, 58300, -2112),
]


def survey():
    strips = []
    path = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582652.laz'
    with laspy.open(path) as file:
        for p in file.chunk_iterator(400000):
            x,z = np.asarray(p.x)-550000,3650000-np.asarray(p.y)
            within = np.zeros(len(x),bool)
            for _,_,origin,start,end,*_ in SITES:
                within |= (abs(x-origin)<36)&(z>=start-6)&(z<=end+6)
            keep = within & np.isin(p.classification,[1,2]) & (p.withheld==0) & (p.number_of_returns==1)
            if keep.any():
                strips.append(np.column_stack((x[keep],p.z[keep],z[keep],
                                               p.classification[keep],p.point_source_id[keep])))
    return np.concatenate(strips)


def route(site):
    points = json.loads((ROOT/'src/roads.json').read_bytes())
    line = np.asarray(next(r['points'] for r in points if r['name']=='Fish Creek Wash'))
    line = line[(line[:,0]>32000)&(line[:,1]>site[3]-70)&(line[:,1]<site[4]+70)][::-1]
    if np.any(np.diff(line[:,1])<=0) or line[0,1]>=site[3] or line[-1,1]<=site[4]:
        raise ValueError('Expected a monotonic segment of Fish Creek Wash')
    return lambda z: np.interp(z,line[:,1],line[:,0])


def section(site,height,points):
    label,sign,origin,start,end,bottom,top,_,_ = site
    road = route(site)
    zz = np.arange(start,end+STEP,STEP)
    yy = np.arange(bottom,top+STEP,STEP)
    z,y = np.meshgrid(zz,yy,indexing='ij')
    bank = lambda d,z: height(origin+sign*d,z)
    d = sign*(road(zz)-origin)[:,None]+np.arange(0.,55.,.05)
    profiles = np.maximum.accumulate(bank(d,np.broadcast_to(zz[:,None],d.shape)),axis=1)
    floor = gaussian_filter1d(profiles[:,0],1./STEP)
    back = np.array([np.interp(yy,row,axis) for row,axis in zip(profiles,d)])
    # Avoid following a second tier far behind the southern tip of the west bank.
    extent = 1.-smooth(6.2,11.9,gaussian_filter(back,.54/STEP))
    if sign<0:
        # The upper surface steps back over ten metres at the south end.
        # Stop on the forward bank before that ray crosses the saddle.
        extent *= smooth(.25,3.5,139.1-y+2.17*np.maximum(0.,-2095.-z))
    back = np.minimum(back,17.)
    p = points[(points[:,2]>=start)&(points[:,2]<=end)&
               (points[:,1]>=bottom)&(points[:,1]<=top),:3].copy()
    p[:,0] = sign*(p[:,0]-origin)
    coord = [(p[:,2]-start)/STEP,(p[:,1]-bottom)/STEP]
    ahead = map_coordinates(back,coord,order=1)-p[:,0]
    lift = p[:,1]-np.interp(p[:,2],zz,floor)
    # Discard scrub below the west face, distant ridges and isolated returns.
    near = (lift>(2.2 if sign>0 else 3.85))&(p[:,0]>-6.)&(p[:,0]<15.)
    p = p[near&(ahead>-2.65)&(ahead<6.)]
    p = p[cKDTree(p).query(p,k=3)[0][:,2]<1.05]
    target,d1,d3 = multilevel(p,back,zz,yy,STEP)
    trust = (1.-smooth(.085,.56,d1))*(1.-smooth(.59,1.52,d3))
    gap = smooth(.46,1.87,d1)
    target += gap*np.clip(bridge(target,d1,STEP)-target,-3.,3.)
    # Retain the upper returns. Ease the unsupported underside back into
    # the original bank at the height of the lowest clusters on the lip.
    depth = map_coordinates(back,[(p[:,2]-start)/STEP,(p[:,1]-bottom)/STEP],order=1)-p[:,0]
    lip = p[depth>.68]
    low = np.full(len(zz),5.6 if sign>0 else 8.5)
    for i,t in enumerate(zz):
        hits = lip[abs(lip[:,2]-t)<.69,1]
        if len(hits)>=3:
            low[i] = np.partition(hits,2)[2]-floor[i]
    low = gaussian_filter1d(low,.42/STEP)
    # Where sand has banked up behind the wash, the road elevation
    # understates the ledge height. Recover the local shoulder from
    # clustered low returns that also support a second upper surface.
    ground = points[(points[:,3]==2)&(points[:,2]>start-1)&(points[:,2]<end+1)].copy()
    ground[:,0] = sign*(ground[:,0]-origin)
    d,idx = cKDTree(ground[:,[0,2]]).query(lip[:,[0,2]],k=4)
    lows = ground[idx,1]
    base = np.median(lows,axis=1)
    flat = (d[:,0]<.31)&(d[:,3]<.94)&(np.ptp(lows,axis=1)<.42)&(lip[:,1]-base>3.6)
    shelf = np.zeros(len(zz))
    for i,t in enumerate(zz):
        cluster = base[flat&(abs(lip[:,2]-t)<.82)]
        if len(cluster)>0:
            shelf[i] = np.percentile(cluster,92)-floor[i]
    if sign>0:
        # Raised terraces far above the mapped road are not a driving
        # surface. Ignore them when estimating the height of the sand.
        shelf = np.minimum(shelf,2.17)
    guard = gaussian_filter1d(np.clip(shelf,0.,6.1),.81/STEP)
    minimum = np.maximum((2.82 if sign>0 else 4.34),guard+2.84)
    reach = np.clip(low-.32,minimum+1.28,minimum+4.2)
    roll = np.maximum(minimum,reach-1.87-.31*np.sin(1.22*zz))
    rough = aggregate(zz,yy,trust,np.random.default_rng(-start))
    target -= rough*(1.-.52*trust)
    rise = y-floor[:,None]
    foot = smooth(roll[:,None],reach[:,None],rise+.05*np.cos(5.33*z)+.55*rough)
    foot += (1.-foot)*smooth(minimum[:,None],minimum[:,None]+.98,rise)*(1.-smooth(.28,.76,d1))
    if sign>0:
        # The lower shelves continue past the first cluster of overhang
        # samples, then turn into the bank around Z -2577. Ease out the cap
        # earlier. Let the lower lobes carry on around the curve.
        crest = smooth(123.,133.,y)
        margin = end-z-.68*crest+.25*np.sin(.89*y)+rough
        ramp = smooth(.29,6.1+4.6*crest,margin)*smooth(.3,4.78,z-start+.23*np.sin(.58*y))
    else:
        margin = np.minimum(z-start,(end-z)*1.54)
        ramp = smooth(.16,2.25,margin+.11*np.sin(1.37*y))
    weight = foot*extent*ramp*smooth(.35,3.25,top-y)
    weight *= 1.-smooth(1.14,3.58,d1)
    inner = gaussian_filter(back,(.55/STEP,.36/STEP))+.76
    if sign>0:
        # Shallow handoff through the observed recession. Keep the buried
        # strip off the road side of the half-metre contour.
        inner -= .57*smooth(-2587.,-2581.,z)*smooth(.16,.64,weight)
    side = inner+(target-inner)*weight
    side = gaussian_filter(np.maximum(side,back-4.5),.53)
    side += (gaussian_filter(side,.26/STEP)-side)*(1.-smooth(.05,.62,weight))
    print(label, 'face points', len(p), 'road Y', np.round([floor.min(),floor.max()],2),
          'lip heights', np.round(np.percentile(low,[10,50,90]),2),flush=True)
    return side,back,zz,yy,weight,bank


def geometry(site,height,points):
    _,sign,origin,_,_,_,_,budget,_ = site
    side,back,zz,yy,weight,bank = section(site,height,points)
    v,f = triangulate(side,back,zz,yy,budget,bank,support=weight>.01)
    # Close the return inside the native terrain even where the DEM follows
    # a shallow crown. Keep every exposed vertex tied to its measured section.
    reveal = map_coordinates(weight,[(v[:,2]-zz[0])/STEP,(v[:,1]-yy[0])/STEP],order=1,mode='nearest')
    gap = np.maximum(0.,v[:,1]+1.87-bank(v[:,0],v[:,2]))

    # Decimation can rotate a narrow triangle away from the road.
    # Untangle its projection onto the wall chart before quantization,
    # preserving depth, boundary and all well oriented neighborhoods.
    edges = np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    ids,count = np.unique(edges,axis=0,return_counts=True)
    rim = np.unique(ids[count==1])
    blend = 1.-smooth(.023,.17,reveal)
    blend[rim] = 1.
    v[:,1] -= gap*blend
    a,b = np.concatenate((ids,ids[:,::-1])).T
    degree = np.bincount(a)
    for _ in range(22):
        q = np.rint(v[:,1:]*500)
        u = q[f[:,1]]-q[f[:,0]]
        w = q[f[:,2]]-q[f[:,0]]
        wrong = np.unique(f[u[:,0]*w[:,1]-u[:,1]*w[:,0]>=-1])
        if not len(wrong):
            break
        mean = np.column_stack([np.bincount(a,weights=col[b])/degree for col in v[:,1:].T])
        amount = np.zeros(len(v))
        amount[wrong] = .17
        amount[b[amount[a]>0]] = .17
        amount[wrong] = .47
        amount[rim] = 0.
        v[:,1:] += (mean-v[:,1:])*amount[:,None]
    # A nearly collinear triplet can still rotate under the final 2 mm
    # rounding. Move its middle point up to two quantization steps in
    # the chart, normal to the longest edge. Never shift a buried seam.
    q = np.rint(v*500)*.002
    a,b,c = q[f].transpose(1,0,2)
    mid = (a+b+c)/3
    turned = (np.cross(b-a,c-a)[:,0]>1.e-10)&(mid[:,1]>bank(mid[:,0],mid[:,2]))
    for face in f[turned]:
        edge = q[face,1:]-q[np.roll(face,1),1:]
        j = np.argmax(np.linalg.norm(edge,axis=1))
        k = face[(j+1)%3]
        if k not in rim:
            dy,dz = edge[j]
            v[k,1:] = q[k,1:]+.004*np.array([dz,-dy])/np.hypot(dy,dz)
    v,f = refine(v,f)
    out = v.copy()
    out[:,0] = origin+sign*v[:,0]
    center = np.rint((out.min(0)+out.max(0))*.5).astype(int)
    return out,f if sign>0 else f[:,::-1],center,(side,zz,yy,v,f)


def build(site,height,points):
    _,sign,origin,*_ = site
    out,faces,center,(side,zz,yy,v,f) = geometry(site,height,points)
    print('vertices',len(v),'triangles',len(f),'center',center,flush=True)
    contact = local_shade(side,zz,yy,v,f)
    body,shade = encode(out,faces,contact,center=center,units=500)
    # Reflect the west bank into world space before baking directional sky
    # coverage. Only the new volume above the original DEM is an occluder.
    local = (np.arange(96)+.5-48)*(EXTENT/96)
    x,y,z = [coord+local for coord in center]
    iz,iy = np.meshgrid((z-zz[0])/STEP,(y-yy[0])/STEP,indexing='xy')
    front = map_coordinates(side,[iz,iy],order=1,cval=1.e6)
    floor = height(*np.meshgrid(x,z,indexing='ij'))
    solid = (sign*(x[:,None,None]-origin)>front[None,:,:])&(y[None,:,None]>floor[:,None,:])
    return body+sky_coverage(solid,local)+shade.tobytes()


def evidence(site,height,points,screen):
    # Repeat the original candidate screen before fitting. The only input
    # to this screen is the base DEM and the unmodified USGS tile.
    _,sign,origin,start,end,_,_,_,station = site
    pts = points[(abs(points[:,0]-origin)<18)&(points[:,2]>start-4)&(points[:,2]<end+4)]
    # Match the local float precision of next-faces.py at distance thresholds.
    shift = np.array([32000.,0.,-4608.])
    pts = pts.copy()
    pts[:,:3] = (pts[:,:3]-shift).astype('f4')+shift
    candidates = screen['projections'](pts,[])
    high = min(candidates,key=lambda g:abs(np.median(g[:,2])-station))
    lo,hi = high[:,[0,2]].min(0),high[:,[0,2]].max(0)
    low = pts[(pts[:,0]>lo[0]-1)&(pts[:,0]<hi[0]+1)&(pts[:,2]>lo[1]-1)&(pts[:,2]<hi[1]+1)&
              (pts[:,1]<np.percentile(high[:,1],10)-2)&(pts[:,1]<height(pts[:,0],pts[:,2])+.6)]
    d,idx = cKDTree(low[:,[0,2]]).query(high[:,[0,2]],k=4)
    base = low[idx]
    floor = np.median(base[:,:,1],axis=1)
    stable = (d[:,0]<.20)&(d[:,3]<.82)&(np.ptp(base[:,:,1],axis=1)<.42)&(high[:,1]-floor>3.6)
    ground = stable&(np.ptp(base[:,:,4],axis=1)>0)&np.any(base[:,:,3]==2,axis=1)
    print('upper bounds XZ',lo.round(2),hi.round(2),'paired',stable.sum(),
          'floor Y',np.percentile(floor[stable],[10,50,90]).round(2))
    return high,ground,floor


def check(site,dest,height,points,screen,audit,holdouts):
    name,sign,origin,start,end,_,_,_,station = site
    data = zlib.decompress(dest.read_bytes())
    if struct.unpack_from('<III',data)!=(6,1,0):
        raise ValueError('Expected one v6 block without floor edits')
    v,f,offset = audit['block'](data,12)
    if offset+4*96**3+len(v)!=len(data):
        raise ValueError('Bad byte count')
    print(name,dest.stat().st_size,'bytes',len(v),'vertices',len(f),'triangles',
          'bounds',v.min(0).round(3),v.max(0).round(3))
    tri = v[f]
    audit['seams'](tri,height)
    mid = tri.mean(axis=1)
    normals = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    area = .5*np.linalg.norm(normals,axis=1)
    exposed = mid[:,1]>height(mid[:,0],mid[:,2])+.01
    turned = exposed&(normals[:,0]*sign>0)
    print('exposed centroid area',round(area[exposed].sum(),4),
          'turned from road',turned.sum(),round(area[turned].sum(),6),'m2')
    if not area.all() or f.max()>=len(v):
        raise ValueError('Invalid triangle in packed outcrop')
    zz = np.arange(start-9.,end+9.,.03)
    road = np.column_stack((route(site)(zz),zz))[::-sign]
    audit['envelope'](tri,road,height)
    plan = tri[:,:,[0,2]]
    mean = plan.mean(axis=1)
    radius = np.linalg.norm(plan-mean[:,None,:],axis=2).max(1)
    lateral = cKDTree(road).query(mean)[0]-radius-.5*np.linalg.norm(np.diff(road,axis=0),axis=1).max()
    print('horizontal clearance from route',round(lateral.min(),3))
    frame = ((origin,0),(sign,0),0,0)
    high,ground,floor = evidence(site,height,points,screen)
    repeat = audit['repeated'](high,.6)
    strong = ground&repeat
    print('repeated upper',repeat.sum(),'repeated ground pairs',strong.sum())
    loc = audit['local'](frame,high)
    front = audit['front'](frame,tri)
    rays = loc[:,1:]
    before = audit['dem_face'](frame,height,road,rays)
    added = audit['hit'](front,0,rays)
    after = np.minimum(before,added)
    print('horizontal rays reaching new face first',sum(added<before),'of',len(high))
    report = audit['summary']
    report('DEM',before-loc[:,0])
    report('combined',after-loc[:,0])
    report('repeated pairs',(after-loc[:,0])[strong])
    # Vertical clearance at well supported low surfaces. Upper returns
    # themselves can be on an inclined bench where the DEM rises abruptly.
    base = height(high[:,0],high[:,2])
    flat = strong&(abs(base-floor)<.20)
    gap = audit['hit'](tri,1,high[flat][:,[0,2]])-base[flat]
    print('flat samples',len(gap),'below 2.35 m',sum(gap<2.35),'min',round(gap.min(),3))
    if np.any(gap<2.35) or lateral.min()<=2.5:
        raise ValueError('Insufficient room at a supported lower surface or road')
    for level in ((121,125,129) if sign>0 else (131,139,145)):
        q = np.array([[level,-sign*station]])
        x = origin+sign*min(audit['hit'](front,0,q)[0],audit['dem_face'](frame,height,road,q)[0])
        print('section Z',station,'Y',level,'X',round(x,3))
    # The original profile recommendations used a broader, unfiltered
    # cloud in a 3.4 by 2 m window. Compare the same quantiles if available.
    cache = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582652.cliff.npy'
    if cache.exists():
        raw = np.load(cache,mmap_mode='r')
        x0 = 32897 if sign>0 else 32715
        use = (abs(raw[:,2]-4608-station)<1.7)&(abs(raw[:,0]+32000-x0)<12)
        sample = raw[use]+[32000.,104.,-4608.]
        for level in ((121,125,129) if sign>0 else (131,139,145)):
            row = sample[abs(sample[:,1]-level)<1.]
            if not len(row):
                continue
            q = row[:,1:]*[1,-sign]
            forecast = np.minimum(audit['hit'](front,0,q),audit['dem_face'](frame,height,road,q))
            xs = np.column_stack((row[:,0],origin+sign*forecast))
            print('window',station,level,len(q),'survey and fitted X',
                  np.percentile(xs,8 if sign>0 else 92,axis=0).round(3),
                  'median point error',round(np.median(abs(xs[:,0]-xs[:,1])),3))
    if sign>0:
        # Check the extended southern shoulder separately. Include all
        # points in the section, even where they already agree with the DEM.
        px,py,pz = points[:,:3].T
        zone = (px>32893)&(px<32906)&(py>121.)&(py<125.7)
        shoulder = points[zone&(pz>-2596.67)&(pz< -2575.33)]
        reach = audit['local'](frame,shoulder)
        original = audit['dem_face'](frame,height,road,reach[:,1:])
        added = audit['hit'](front,0,reach[:,1:])
        residual = np.minimum(original,added)-reach[:,0]
        report('south DEM',original-reach[:,0])
        report('south fitted',residual)
        for t in [-2596,-2595,-2590,-2588,-2583,-2580,-2579,-2578,-2577,-2576]:
            use = abs(shoulder[:,2]-t)<.67
            print('south Z',t,'n',sum(use),'median projection / error',
                  np.round([np.median((original-reach[:,0])[use]),np.median(residual[use])],3))
    if holdouts:
        test = np.zeros(len(high))
        if sign>0:
            south = np.full(len(shoulder),np.nan)
        for strip in np.unique(high[:,4]):
            subset = high[:,4]==strip
            vertices,faces,center,_ = geometry(site,height,points[points[:,4]!=strip])
            body,_ = encode(vertices,faces,np.zeros(len(vertices)),center=center,units=500)
            p,idx,_ = audit['block'](body,0)
            face = audit['front'](frame,p[idx])
            test[subset] = np.minimum(before[subset],audit['hit'](face,0,rays[subset]))-loc[subset,0]
            if sign>0:
                at = shoulder[:,4]==strip
                raw = audit['hit'](face,0,reach[at,1:])
                south[at] = np.minimum(original[at],raw)-reach[at,0]
            report('omit '+str(int(strip)),test[subset])
        report('all held out',test)
        report('pairs held out',test[strong])
        if sign>0:
            report('south held out',south[np.isfinite(south)])


def run(folder,verify,holdouts,bank):
    dem = grid()
    height = sampler(dem)
    points = survey()
    screen = runpy.run_path(str(ROOT/'scripts/next-faces.py'))
    screen['base'].dem = dem
    audit = runpy.run_path(str(ROOT/'scripts/north-audit.py'))
    for site,filename in zip(SITES,['elephant-north.bin','west.bin']):
        if bank and Path(filename).stem!=bank:
            continue
        dest = folder/filename
        if not verify:
            block = struct.pack('<III',6,1,0)+build(site,height,points)
            dest.write_bytes(zlib.compress(block,9))
        check(site,dest,height,points,screen,audit,holdouts)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=CACHE)
    parser.add_argument('--verify',action='store_true',help='Only check existing binaries')
    parser.add_argument('--holdouts',action='store_true',help='Refit without each flight strip')
    parser.add_argument('--bank',choices=['elephant-north','west'],help='Build or check a single bank')
    args = parser.parse_args()
    run(args.folder,args.verify,args.holdouts,args.bank)

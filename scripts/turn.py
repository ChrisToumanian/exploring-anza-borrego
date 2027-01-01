"""Fit the projecting east bank on the inside of the Fish Creek turn.

Run from the project root with python -B scripts/turn.py. Uses a
USGS D24 tile in .cache and writes one v6 block with 2 mm units.
"""
import argparse
import json
import runpy
import struct
import zlib
from pathlib import Path

import laspy
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree

from north import axes, surface, refine
from elephant import triangulate, local_shade, EXTENT
from strata import smooth
from shelves import CACHE, ROOT, sampler, grid, sky_coverage, encode

# Station increases north-east. The 5:12 inward ray crosses both shoulders
# of the broad projection, avoiding the line of sight along either flank.
SITE = ((33162.,-2958.),(12/13,5/13),-24,12,111,138,.08,33800)
FRAME = SITE[:4]
DEST = CACHE/'turn.bin'
Q = runpy.run_path(str(ROOT/'scripts/north-audit.py'))


def samples():
    path = CACHE/'USGS_LPC_CA_SanDiegoCo_D24_11SNS583652.laz'
    pieces = []
    with laspy.open(path) as source:
        for batch in source.chunk_iterator(400000):
            x,z = np.asarray(batch.x)-550000,3650000-np.asarray(batch.y)
            ok = (x>33108)&(x<33230)&(z>-3013)&(z<-2893)
            ok &= np.isin(batch.classification,[1,2])&(batch.withheld==0)&(batch.number_of_returns==1)
            pieces.append(np.column_stack((x[ok],batch.z[ok],z[ok],
                                           batch.classification[ok],batch.point_source_id[ok])))
    return np.concatenate(pieces)


def route():
    all_roads = json.loads((ROOT/'src/roads.json').read_text())
    road = np.asarray(next(r['points'] for r in all_roads if r['name']=='Fish Creek Wash'))
    line = road[(road[:,0]>33000)&(road[:,1]>-3030)&(road[:,1]<-2870)][::-1]
    z = np.arange(-2900.,-2998.,-.025)
    return np.column_stack((np.interp(z,line[:,1],line[:,0]),z))


def bake(site,side,ss,yy,center,height):
    # Use the same 66 m sky grid as Elephant Trees. Only geometry
    # extending out from the existing earth contributes to this volume.
    c,n,t = axes(site)
    local = (np.arange(96)+.5-48)*(EXTENT/96)
    x,y,z = [v+local for v in center]
    x,z = np.meshgrid(x,z,indexing='ij')
    offset = np.stack([x-c[0],z-c[1]],axis=-1)
    depth,station = offset@n,offset@t
    floor = height(x,z)
    solid = np.empty((96,96,96),bool)
    for i,level in enumerate(y):
        index = [(station-ss[0])/site[6],np.full_like(depth,(level-yy[0])/site[6])]
        limit = map_coordinates(side,index,order=1,cval=1.e6)
        solid[:,i,:] = (depth>limit)&(level>floor)
    return sky_coverage(solid,local)


def section(terrain,samples):
    side,back,ss,yy,bank,weight = surface(SITE,terrain,samples)
    # Stop on the near buttress. Above the northern saddle the next
    # intersection is a second ridge tens of metres from the wash.
    s,y = np.meshgrid(ss,yy,indexing='ij')
    top = 135.6-17.1*smooth(3.8,12.,s)+.37*np.cos(.9*s)
    blend = smooth(.12,3.5,top-y)*(1.-smooth(14.1,17.5,gaussian_filter(back,4.8)))
    inner = gaussian_filter(back,4.8)+.84
    side = inner+(side-inner)*blend
    weight *= blend
    v,f = triangulate(side,back,ss,yy,SITE[-1],bank,support=weight>.01)
    step = SITE[6]
    at = [(v[:,2]-ss[0])/step,(v[:,1]-yy[0])/step]
    reveal = map_coordinates(weight,at,order=1,mode='nearest')
    # Roll the return into native ground without altering the face.
    edge = np.sort(f[:,[0,1,1,2,2,0]].reshape(-1,2),axis=1)
    ids,count = np.unique(edge,axis=0,return_counts=True)
    rim = np.unique(ids[count==1])
    fade = 1.-smooth(.028,.18,reveal)
    fade[rim] = 1.
    v[:,1] -= np.maximum(0.,v[:,1]+1.92-bank(v[:,0],v[:,2]))*fade
    # A nearly collinear triangle can reverse its facing after the
    # 2 mm quantization. Unfold its projection into the station / Y
    # plane, keeping the measured depth and buried border unchanged.
    c,n,t = axes(SITE)
    a,b = np.concatenate((ids,ids[:,::-1])).T
    degree = np.bincount(a)
    for _ in range(16):
        uv = (np.rint((c+n*v[:,:1]+t*v[:,2:])*500.)*.002-c)@t
        chart = np.column_stack((np.rint(v[:,1]*500.)*.002,uv))
        u,w,r = chart[f].transpose(1,0,2)
        wrong = (w[:,0]-u[:,0])*(r[:,1]-u[:,1]) >= (r[:,0]-u[:,0])*(w[:,1]-u[:,1])-1.e-6
        wrong &= np.min(reveal[f],axis=1)>.08
        if not wrong.any():
            break
        amount = np.zeros(len(v))
        amount[np.unique(f[wrong])] = .45
        amount[rim] = 0.
        mean = np.column_stack([np.bincount(a,weights=w[b])/degree for w in v[:,1:].T])
        v[:,1:] += (mean-v[:,1:])*amount[:,None]
    v,f = refine(v,f)
    xz = c+n*v[:,:1]+t*v[:,2:]
    out = np.column_stack((xz[:,0],v[:,1],xz[:,1]))
    center = np.rint((out.min(0)+out.max(0))*.5).astype(int)
    return out,f[:,::-1],center,(side,ss,yy,v,f)


def build(terrain,raw,path):
    out,faces,center,(side,ss,yy,v,f) = section(terrain,raw)
    contact = local_shade(side,ss,yy,v,f,SITE[6])
    body,shade = encode(out,faces,contact,center=center,units=500)
    sky = bake(SITE,side,ss,yy,center,terrain)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(zlib.compress(struct.pack('<III',6,1,0)+body+sky+shade.tobytes(),9))


def unpack(path):
    data = zlib.decompress(path.read_bytes())
    print('version/count/edits and centre',struct.unpack_from('<6i',data),flush=True)
    if struct.unpack_from('<III',data)!=(6,1,0):
        raise ValueError('Expected a single v6 section and unchanged drive surface')
    v,f,rest = Q['block'](data,12)
    assert len(data)==rest+4*96**3+len(v)
    assert f.max()<len(v)
    print(path.stat().st_size,'bytes',len(v),'vertices',len(f),'faces',
          'bounds',v.min(0).round(3),v.max(0).round(3),flush=True)
    return v[f]


def validate(tri,terrain,cloud,holdouts):
    road = route()
    Q['seams'](tri,terrain)
    Q['envelope'](tri,road,terrain)
    mid = tri.mean(axis=1)
    normal = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    area = np.linalg.norm(normal,axis=1)*.5
    visible = mid[:,1]>terrain(mid[:,0],mid[:,2])+.01
    flipped = visible & (normal[:,[0,2]]@FRAME[1]>0.)
    print('degenerate',np.sum(area==0.),'exposed area',round(area[visible].sum(),3),
          'turned',flipped.sum(),'area',round(area[flipped].sum(),4))
    assert area.min()>0 and not flipped.any()
    mean = mid[:,[0,2]]
    radius = np.linalg.norm(tri[:,:,[0,2]]-mean[:,None,:],axis=2).max(1)
    stride = np.linalg.norm(np.diff(road,axis=0),axis=1).max()
    bound = cKDTree(road).query(mean)[0]-radius-.5*stride
    print('minimum clearance to route',round(bound.min(),3))
    assert bound.min()>2.5
    floor = Q['profile'](road,cloud)
    _,high,all_high,lo,hi = Q['samples'](cloud,road,FRAME,floor)
    keep = high[:,1]<137.
    repeated = (lo&hi)[keep]
    high = high[keep]
    print('supported',len(high),'of',len(all_high),'points')
    loc = Q['local'](FRAME,high)
    face = Q['front'](FRAME,tri)
    before = Q['dem_face'](FRAME,terrain,road,loc[:,1:])
    after = np.minimum(before,Q['hit'](face,0,loc[:,1:]))
    show = Q['summary']
    show('DEM',before-loc[:,0])
    show('sections',after-loc[:,0])
    show('confirmed',(after-loc[:,0])[repeated])
    assert len(high)>300 and repeated.sum()>290
    assert np.percentile(abs(after-loc[:,0]),90)<.18
    base = terrain(high[:,0],high[:,2])
    flat = base<111.
    gap = Q['hit'](tri,1,high[flat][:,[0,2]])-base[flat]
    print('flat samples',len(gap),'below 2.35 m',sum(gap<2.35),'min',round(gap.min(),3))
    assert not np.any(gap<2.35)
    for s in [-19,-14,-9,-4,-2,0,2,4,8,12]:
        use = abs(loc[:,2]-s)<1.01
        if use.any():
            print('S',s,use.sum(),np.round([np.median(data[use]-loc[use,0]) for data in (before,after)],3))
    # Verify continuous handoff against the exact piecewise bilinear
    # grid and quantized triangles. A projection can meet a real cliff
    # abruptly, so report the slope as well as any uncovered edge.
    stations = np.arange(SITE[2]-.1,SITE[3]+.12,.05)
    levels = np.array([113.,114.,115.,116.,118.,121.,125.,129.,133.])
    probes = np.stack(np.meshgrid(levels,stations,indexing='ij'),axis=-1)
    query = probes.reshape(-1,2)
    back = Q['dem_face'](FRAME,terrain,road,query).reshape(probes.shape[:2])
    side = Q['hit'](face,0,query).reshape(back.shape)
    offset = np.maximum(0.,back-side)
    assert not np.any(offset[:,[0,-1]]>0.)
    edge = (stations[:-1]<SITE[2]+3.)|(stations[1:]>SITE[3]-3.)
    delta = abs(np.diff(offset,axis=1))[:,edge]
    print('projection change near ends per 5 cm P90/P99/max',
          np.round(np.percentile(delta,[90,99,100]),3))
    assert delta.max()<.09
    print('sections Y',levels)
    for s in [-20,-10,-4,0,4,8]:
        k = np.argmin(abs(stations-s))
        print('station',s,'before',back[:,k].round(3))
        print('station',s,'after ',np.minimum(back[:,k],side[:,k]).round(3))
    if holdouts:
        test = np.zeros(len(high))
        for strip in np.unique(high[:,4]):
            mask = high[:,4]==strip
            vertices,faces,center,_ = section(terrain,cloud[cloud[:,4]!=strip])
            body,_ = encode(vertices,faces,np.zeros(len(vertices)),center=center,units=500)
            p,f,_ = Q['block'](body,0)
            alt = Q['front'](FRAME,p[f])
            test[mask] = np.minimum(before[mask],Q['hit'](alt,0,loc[mask,1:]))-loc[mask,0]
            show('omit '+str(int(strip)),test[mask])
        show('held out',test)
        show('confirmed test',test[repeated])
        assert np.percentile(abs(test),90)<.30


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=DEST)
    parser.add_argument('--verify',action='store_true',help='Check existing block without writing')
    parser.add_argument('--holdouts',action='store_true',help='Refit without each flight strip')
    args = parser.parse_args()
    cloud = samples()
    terrain = sampler(grid())
    if not args.verify:
        build(terrain,cloud,args.output)
    validate(unpack(args.output),terrain,cloud,args.holdouts)


if __name__=='__main__':
    main()

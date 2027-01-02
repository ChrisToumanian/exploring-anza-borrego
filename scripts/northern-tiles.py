"""Stage streamed 2048 m pages for the northern and eastern drive from the repository root."""
import concurrent.futures as cf
import json, math, os, sys, zlib
from pathlib import Path
import cv2
import numpy as np
import rasterio as rio
from rasterio.windows import Window, from_bounds
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling
from shapely.geometry import Polygon, LineString, MultiLineString, box
import gorge
from shapely.ops import unary_union

root=Path.cwd()
cache=root/'.cache'
park='--park' in sys.argv
stage=cache/('park-land' if park else 'northern-land')
out=stage/'land'
old=root/'public/land'
N=2048
cv2.setNumThreads(1)

def plan():
    if park:
        return park_plan()
    boundary=Polygon(json.loads((root/'src/boundary-data.js').read_text().split(' = ')[-1].strip(' ;\n')))
    if boundary.bounds[2]<58000: raise ValueError('Awaiting expanded boundary')
    if '--meadows' in sys.argv:
        # Both stages (this module and northern-seams.py) leave the existing
        # elevations, imagery, upgraded cells and manifest offsets intact.
        patch={(2,-18):2,(2,-17):2}
        base={(i,j):k for i,j,k in json.loads((old/'index.json').read_bytes()) if (i,j) not in patch}
        return base,patch
    routes=json.loads((root/'src/roads.json').read_bytes())
    roads=MultiLineString([r['points'] for r in routes])
    highways=MultiLineString([r['points'] for r in json.loads((root/'src/highways.json').read_bytes())])
    # Aim for 1 m data over the full accessible landmarks and their approach.
    core=unary_union([box(17500,-32200,25000,-25500),
        LineString([(21400,-30130),(21100,-31800),(20837,-35190)]).buffer(1300),
        box(14500,-41200,19400,-36200),
        LineString([(36874,-22681),(36809,-26350)]).buffer(2000),
        LineString([(28670,-19393),(32945,-21562)]).buffer(1450)])
    # Original south tile order is retained in the combined manifest.
    base={(i,j):k for i,j,k in json.loads((old/'index.json').read_bytes())[:271]}
    new={}
    x0,z0,x1,z1=boundary.bounds
    for j in range(math.floor(z0/N)-1,math.ceil(z1/N)+1):
        for i in range(math.floor(x0/N)-1,math.ceil(x1/N)+1):
            if (i,j) in base: continue
            b=box(i*N,j*N,(i+1)*N,(j+1)*N)
            if b.distance(boundary)>1450:continue
            oldside=any((i+u,j+v) in base for u,v in ((-1,0),(0,-1),(1,0),(0,1)))
            if b.intersects(core) or b.distance(highways)<400:k=1
            elif oldside or b.distance(core)<2300 or b.distance(roads)<180 or b.distance(boundary.boundary)<1025:k=2
            else:k=4
            new[i,j]=k
    # The dune crest at Blow Sand Hill straddles two existing 2 m pages.
    for key in ((13,-10),(14,-10)):new[key]=1
    return base,new

def park_plan():
    # Use the original, full resolution geometry. The rendered minimap
    # simplifies edges, which can erase small detached parcels.
    from shapely.geometry import shape
    boundary=shape(json.loads((cache/'park-borders/playable.json').read_bytes()))
    roads=cache/'park-roads/fit/highways.json'
    if not roads.exists(): roads=root/'src/highways.json'
    highways=MultiLineString([r['points'] for r in json.loads(roads.read_bytes())])
    base={(i,j):k for i,j,k in json.loads((old/'index.json').read_bytes())[:806]}
    improved={(0,-12),(3,-19),(4,-14),(6,-12),(5,-11),(6,-15),(4,-15),(5,-15),(6,-11)}
    new={}
    # A driving quartet can reach 1024 m from a vehicle. Retain every
    # diagonal neighbour as well, with headroom for swap hysteresis.
    for j in range(-33,22):
        for i in range(-10,35):
            if (i,j) in base:
                if (i,j) in improved:new[i,j]=2
                continue
            b=box(i*N,j*N,(i+1)*N,(j+1)*N)
            distance=b.distance(boundary)
            road=b.distance(highways)
            if distance>1500 and road>1550:continue
            rail=(i,j) in ((12,12),(12,13),(12,14),(13,13))
            # Never force a finer existing tile to move its edge to
            # accommodate a newly introduced coarse neighbour.
            edge=min(base.get((i+u,j+v),4) for u,v in ((-1,0),(0,-1),(1,0),(0,1)))
            new[i,j]=min(edge,1 if rail else 2 if road<240 or distance<100 else 4)
    return base,new

def pack(h):
    q=np.rint((h+256)*16).astype('<u2')
    q[1:]-=q[:-1]
    q[:,1:]-=q[:,:-1]
    return zlib.compress(q.view(np.uint8).reshape(-1,2).T.tobytes(),5)

def unpack(p,n):
    q=np.frombuffer(zlib.decompress(p.read_bytes()),np.uint8).reshape(2,-1).T.copy().view('<u2').reshape(n,n)
    return np.cumsum(np.cumsum(q,axis=1,dtype=np.uint16),axis=0,dtype=np.uint16).astype(np.float32)*.0625-256

def sample_wide(field,x,z,n,pitch,offset):
    u=(x+18432+offset+np.arange(n,dtype=np.float32)*pitch)/20
    v=(z+61440+offset+np.arange(n,dtype=np.float32)*pitch)/20
    return cv2.remap(field,*np.meshgrid(u,v),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)

def native_rim():
    files=[cache/f'USGS_OPR_CA_SanDiegoCo_D24_11SNS{e}{n}.tif'
           for e in (570,571,572) for n in (679,680)]
    gorge.X,gorge.Z,gorge.COUNT=20736,-30720,1
    a=gorge.mosaic(files)
    h=(a[:-1,:-1]+a[1:,:-1]+a[:-1,1:]+a[1:,1:])*.25
    assert h.shape==(3073,3073) and np.isfinite(h).all()
    np.save(stage/'fonts.npy',h)
    return h[::2,::2]

def grids(i,j):
    x,z=i*N,j*N
    for e in range((550000+x-1)//10000,(550000+x+N+1)//10000+1):
        for north in range((3650000-z-N-1)//10000+1,(3650000-z+1)//10000+2):
            yield e,north

def infill(x,z,k):
    # Keep native 1/3 arc-second detail in unpublished 1 m survey gaps,
    # chiefly the northeastern county line. Sample on a common 8 m lattice.
    size=N//8+1
    field=sample_wide(wide,x,z,size,8,0)
    transform=from_origin(550000+x-4,3650000-z+4,8,8)
    for path in sorted(cache.glob('USGS_13_n3?w11?.tif')):
        with rio.open(path) as f:
            reproject(rio.band(f,1),field,dst_transform=transform,dst_crs='EPSG:32611',
                      src_nodata=f.nodata,init_dest_nodata=False,resampling=Resampling.bilinear)
    index=np.arange(N//k+1,dtype=np.float32)*k/8
    return cv2.remap(field,*np.meshgrid(index,index),cv2.INTER_LINEAR)

def dem(i,j,k):
    x,z=i*N,j*N
    a=np.full((N+2,N+2),-9999,dtype=np.float32)
    for e,north in grids(i,j):
        # Each later valid sample supersedes an earlier survey.
        for p in sources[e,north]:
            with rio.open(p) as f:
                left=round(550000+x-1-f.bounds.left)
                top=round(f.bounds.top-(3650000-z+1))
                l,t=max(0,-left),max(0,-top)
                r,b=min(N+2,f.width-left),min(N+2,f.height-top)
                if l>=r or t>=b:continue
                tile=f.read(1,window=Window(left+l,top+t,r-l,b-t))
                np.copyto(a[t:b,l:r],tile,where=tile>-200)
    h=(a[:-1:k,:-1:k]+a[1::k,:-1:k]+a[:-1:k,1::k]+a[1::k,1::k])*.25
    # A single invalid pixel is enough to invalidate a four-post average.
    ok=a>-200
    miss=~(ok[:-1:k,:-1:k]&ok[1::k,:-1:k]&ok[:-1:k,1::k]&ok[1::k,1::k])
    if miss.any():
        fallback=infill(x,z,k)
        h[miss]=fallback[miss]
    if i==10 and j==-15:
        assert k==1
        # Retain the native rim and remove any transition at the surveyed border.
        d=np.minimum(np.arange(1537),np.arange(1536,-1,-1))
        w=np.minimum(1,np.minimum(d[:,None],d)/40).astype(np.float32)
        q=h[:1537,256:1793]
        q+=(rim-q)*(w*w*(3-2*w))
    assert np.isfinite(h).all() and h.min()>-200 and h.max()<3750
    return h,float(miss.mean())

def quads():
    for f in json.loads((stage/'naip-wide.txt').read_bytes())['features']:
        fname=f['assets']['image']['href'].split('/')[-1]
        p=cache/fname
        if not p.exists():p=cache/('ov_'+fname)
        yield box(*f['properties']['proj:bbox']),p

def image(i,j,k):
    n=N//k
    x,y=550000+i*N,3650000-j*N
    area=box(x,y-N,x+N,y)
    rgb=np.zeros((n,n,3),np.uint8)
    for bounds,p in aerial:
        if not bounds.intersects(area):continue
        with rio.open(p,**({'OVERVIEW_LEVEL':0} if p.name.startswith('ov_') else {})) as f:
            w=from_bounds(x,y-N,x+N,y,transform=f.transform)
            l=max(0,int(w.col_off)-4)
            t=max(0,int(w.row_off)-4)
            r=min(f.width,math.ceil(w.col_off+w.width)+4)
            b=min(f.height,math.ceil(w.row_off+w.height)+4)
            if l>=r or t>=b:continue
            a=f.read([1,2,3],window=Window(l,t,r-l,b-t)).transpose(1,2,0)
            u=(np.arange(n,dtype=np.float32)+.5)*k/f.res[0]+w.col_off-l-.5
            v=(np.arange(n,dtype=np.float32)+.5)*k/f.res[1]+w.row_off-t-.5
            if f.res[0]<.76*k:a=cv2.GaussianBlur(a,(7,7),.45*k/f.res[0])
            piece=cv2.remap(a,*np.meshgrid(u.astype('float32'),v.astype('float32')),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
            valid=(v[:,None]>=0)&(u[None,:]>=0)&(v[:,None]<b-t)&(u[None,:]<r-l)&(piece[:,:,0]>5)
            np.copyto(rgb,piece,where=valid[:,:,None])
    missing=rgb[:,:,0]<4
    if missing.any():
        fill=sample_wide(satellite,i*N,j*N,n,k,k*.5)
        rgb[missing]=(fill[missing].astype('float32')*.60+35).clip(0,255)
    ok,encoded=cv2.imencode('.webp',cv2.cvtColor(rgb,cv2.COLOR_RGB2BGR),[cv2.IMWRITE_WEBP_QUALITY,81 if k==1 else 73])
    assert ok
    return encoded.tobytes(),float(missing.mean())

def make(ij):
    i,j=ij
    k=new[ij]
    dest=out/f'{i}_{j}'
    statsfile=stage/f'{i}_{j}.stats'
    stats=[i,j,k,0,0,0,0]
    if statsfile.exists() and '--rebuild' not in sys.argv:
        previous=json.loads(statsfile.read_bytes())
        if previous[2]==k:stats=previous
    extra=any(g in {(54,368),(58,369),(58,370),(59,369),(59,370)} for g in grids(i,j))
    changed=False
    if not stats[3] or ('--infill' in sys.argv and (stats[5]>0 or extra)):
        h,missing=dem(i,j,k)
        heights=pack(h)
        dest.with_suffix('.bin').write_bytes(heights)
        stats[3],stats[5]=len(heights),round(missing,6)
        changed=True
    if not stats[4] and '--dem-only' not in sys.argv:
        photo,holes=image(i,j,k)
        dest.with_suffix('.webp').write_bytes(photo)
        stats[4],stats[6]=len(photo),round(holes,6)
        changed=True
    if not changed:return
    statsfile.write_text(json.dumps(stats))
    print(*stats,flush=True)

def ready(ij):
    i,j=ij
    area=box(550000+i*N,3650000-(j+1)*N,550000+(i+1)*N,3650000-j*N)
    if '--dem-only' not in sys.argv and any(not p.exists() for b,p in aerial if b.intersects(area)):return False
    return all(all(p.exists() for p in sources[g]) for g in grids(i,j))

def source_files():
    result={}
    for grid in {g for ij in new for g in grids(*ij)}:
        e,n=grid
        paths=[]
        for project in ['CA_Eastern_SanDiegoCo_2016','CA_SaltonSea_EarthMRI_2021_D21','CA_SanDiegoCo_D24']:
            inventory=cache/'northern-land'/(project+('.txt' if '2016' in project else '-all.txt'))
            if park:inventory=stage/(project+'.txt')
            listing=inventory.read_text().splitlines()
            if '2016' in project and (n<369 if park else e!=58 or n not in (369,370)):continue
            if 'EarthMRI' in project and e<58 and not (park and e>=55 and n>=369):continue
            for url in listing:
                if f'_x{e}y{n}_' in url and url.endswith('.tif'):paths.append(cache/url.split('/')[-1])
        result[grid]=[p for p in paths if p.exists()] if park and '--available' in sys.argv else paths
    return result

if __name__=='__main__':
    from collections import Counter
    out.mkdir(exist_ok=True)
    base,new=plan()
    print('Old',len(base),'new',Counter(new.values()),flush=True)
    if '--plan' in sys.argv:sys.exit(0)
    wide=np.load(cache/'wide/regional.npy',mmap_mode='r')
    satellite=cv2.imread(str(cache/'wide/satellite.webp'))[:,:,::-1].copy()
    assert wide.shape==satellite.shape[:2]==(5120,5120)
    rim=native_rim() if (10,-15) in new else None
    aerial=list(quads())
    sources=source_files()
    tasks=[ij for ij in sorted(new,key=new.get) if ready(ij)]
    print('Ready',len(tasks),'of',len(new),flush=True)
    if len(tasks)!=len(new) and '--partial' not in sys.argv:
        raise RuntimeError('Source files missing, rerun northern-sources.py first')
    with rio.Env(GDAL_CACHEMAX=160*1024*1024):
        with cf.ThreadPoolExecutor(int(os.environ.get('TILE_WORKERS','3'))) as ex:
            list(ex.map(make,tasks))
    manifest=[[i,j,k] for (i,j),k in {**base,**new}.items()]
    (stage/'pending-index.json').write_text(json.dumps(manifest,separators=(',',':')))

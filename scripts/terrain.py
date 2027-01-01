"""Prepare streamed bare-earth tiles and the continuous mountain horizon."""
from pathlib import Path
import json, re, sys, zlib, math, time
from concurrent.futures import ThreadPoolExecutor
from download import cache
import numpy as np
from shapely.geometry import Polygon, box, MultiLineString
import rasterio as rio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from rasterio.windows import Window, from_bounds
from PIL import Image
import cv2
cv2.setNumThreads(1)
root=cache.parent
target=root/'public'/'land'
target.mkdir(exist_ok=True,parents=True)
bounds=Polygon(json.loads((root/'src/boundary-data.js').read_text().split(' = ')[-1].strip(' ;\n')))
roads=MultiLineString([r['points'] for r in json.loads((root/'src/roads.json').read_bytes())])
span=2048
x0,z0=-24576,-36864
size=4608
step=16
def data_tiles():
    items=[]
    for z in range(-12,12):
        for x in range(-2,19):
            b=box(x*span,z*span,(x+1)*span,(z+1)*span)
            if b.distance(bounds)>1050: continue
            k=1 if b.distance(roads)<150 else 2
            items.append((x,z,k))
    items.sort(key=lambda t:abs(t[0]-15)+abs(t[1]+2))
    return items

def pack(h,path):
    # Store the mixed second difference as two byte planes to expose runs to DEFLATE.
    q=np.rint((h+256)*16).astype('<u2')
    q[1:]-=q[:-1]
    q[:,1:]-=q[:,:-1]
    path.write_bytes(zlib.compress(q.view(np.uint8).reshape(-1,2).T.tobytes(),4))

def regional():
    h=np.full((size,size),-9999,dtype=np.float32)
    transform=from_origin(550000+x0-step/2,3650000-z0+step/2,step,step)
    for p in cache.glob('USGS_13_*.tif'):
        with rio.open(p) as f:
            reproject(rio.band(f,1),h,dst_transform=transform,dst_crs='EPSG:32611',src_nodata=f.nodata,dst_nodata=-9999,init_dest_nodata=False,resampling=Resampling.bilinear,num_threads=4)
    print('regional',h.min(),h.max(),(h<-500).sum(),flush=True)
    h[h<-500]=0
    np.save(cache/'regional.npy',h)
    pack(h,target/'ranges.bin')
    with rio.open(cache/'TCI.tif') as f:
        win=from_bounds(550000+x0-8,3650000-z0-size*step+8,550000+x0+size*step-8,3650000-z0+8,transform=f.transform)
        rgb=f.read([1,2,3],window=win,out_shape=(3,size,size),resampling=Resampling.bilinear).transpose(1,2,0)
    print('Satellite',np.percentile(rgb[1600:3100,1800:3600],[5,50,95],axis=(0,1)))
    Image.fromarray(rgb).save(target/'satellite.webp',quality=85,method=3)

def elevation(t):
    i,j,k=t
    dest=target/f'{i}_{j}.bin'
    if dest.exists() and '--rebuild' not in sys.argv:return
    n=span//k
    x,z=span*i,span*j
    a=np.full((span+2,span+2),-9999,dtype='float32')
    # One pixel of overlap on all sides. The USGS raster centres are at half-metres.
    for e in range((550000+x-1)//10000,(550000+x+span+1)//10000+1):
        for north in range((3650000-z-span-1)//10000+1,(3650000-z+1)//10000+2):
            for p in sorted(cache.glob(f'USGS_1M_11_x{e}y{north}_*.tif')):
                with rio.open(p) as f:
                    left=round(550000+x-1-f.bounds.left)
                    top=round(f.bounds.top-(3650000-z+1))
                    l,t=max(0,-left),max(0,-top)
                    r,b=min(span+2,f.width-left),min(span+2,f.height-top)
                    if l>=r or t>=b:continue
                    tile=f.read(1,window=Window(left+l,top+t,r-l,b-t))
                    np.copyto(a[t:b,l:r],tile,where=tile>-200)
    missing=a<-200
    if missing.any():
        h=np.load(cache/'regional.npy',mmap_mode='r')
        xx,zz=np.meshgrid(np.arange(span+2,dtype=np.float32)+x-1,np.arange(span+2,dtype=np.float32)+z-1)
        fallback=cv2.remap(h,(xx-x0+.5)/step,(zz-z0+.5)/step,cv2.INTER_LINEAR)
        a[missing]=fallback[missing]
    h=(a[:-1:k,:-1:k]+a[1::k,:-1:k]+a[:-1:k,1::k]+a[1::k,1::k])*.25
    # Match the 2 m grid exactly along tile seams, even on 1 m quads.
    if k==1:
        for edge in (h[0],h[-1],h[:,0],h[:,-1]):
            edge[1::2]=(edge[0:-1:2]+edge[2::2])*.5
    pack(h,dest)
    print(f'{dest.name} {k} {h.min():.1f} {h.max():.1f} {missing.sum()} {dest.stat().st_size}',flush=True)
def main():
    tiles=data_tiles()
    (target/'index.json').write_text(json.dumps(tiles,separators=(',',':')))
    print(len(tiles),'tiles,',sum(t[2]==1 for t in tiles),'full resolution')
    if not (cache/'regional.npy').exists():regional()
    with rio.Env(GDAL_CACHEMAX=256*1024*1024):
        with ThreadPoolExecutor(4) as ex:list(ex.map(elevation,tiles))

if __name__=='__main__':main()

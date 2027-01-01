"""Four OPR inserts in one 2049² layer. E/N source names follow USGS 11SNS."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.ndimage import map_coordinates
from shapely.geometry import LineString
from scipy.spatial import cKDTree
import rasterio as rio
from download import cache,usgs,download
from terrain import pack

root=cache.parent
roads=json.loads((root/'src/roads.json').read_text())
target=root/'public/land/landmark-survey.bin'
sites=json.loads((root/'src/landmark-grids.json').read_text())

def get(t):
    i,j=t
    project=1 if i<575 else 2
    url=usgs+f'OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_{project}_D24/TIFF/USGS_OPR_CA_SanDiegoCo_D24_11SNS{i}{j%1000:03}.tif'
    download(url)
    with rio.open(cache/url.split('/')[-1]) as src:
        assert src.res==(.5,.5) and src.shape==(2000,2000)
        assert src.bounds.left==i*1000 and src.bounds.bottom==j*1000
        return src.read(1)

def smooth(x):
    a=np.clip(x,0.,1.)
    return a*a*(3.-2.*a)

def slot(h,x,z):
    # D24 sees the north wall but interpolates across the rock shoulders.
    # Restore two rounded buttresses and leave the surveyed drop in the road.
    t=x-14255.5
    # Line up the two approaches. Keep the measured climb and the ledge
    # behind it while moving only the reconstructed toes of the rocks.
    line=-6985-(x-14242)/np.tan(1.746)
    r=z-line-.035*np.sin(1.15*t)
    surface=map_coordinates(h,[(line-z[0,0])*4,
                         (x-x[0,0])*4],order=1)
    near=smooth((16-abs(t))/5)
    open_lane=near*smooth((1.93-abs(r))/.48)
    bed=surface+.027*r+.021*np.sin(t*3+.4*r)
    h+=open_lane*(bed-h)
    for side,center,extent,rise in [(1,-.24,2.92,1.68),(-1,.46,3.36,2.47),(1,-3.7,1.94,.75)]:
        u=(t-center)/extent
        v=(r*side-(2.67 if rise>1 else 3.11))/1.28
        d=(abs(u)**2.6+abs(v)**3.2)
        shape=np.maximum(0,1.-d)**.38
        rock=rise*shape*(1.+.045*np.sin(4*t+r)-.05*np.cos(t+3*r))
        h+=near*smooth((side*r-1.40)/.34)*smooth(shape/.45)*np.maximum(bed+rock-h,0)

def ruts(h,x,z,name,lo,hi,depth):
    # Fine paired cuts follow the mapped corridor. The measured longitudinal
    # profile, cross-slope, bends and fans remain in the 50 cm survey.
    road=LineString(next(r['points'] for r in roads if r['name']==name))
    mark=np.arange(lo,hi,.2)
    ctr=np.array([road.interpolate(s).coords[0] for s in mark])
    along=np.gradient(ctr,axis=0)/.2
    near=(x>=ctr[:,0].min()-4)&(x<=ctr[:,0].max()+4)&(z>=ctr[:,1].min()-4)&(z<=ctr[:,1].max()+4)
    pts=np.stack([x[near],z[near]],axis=1)
    dist,idx=cKDTree(ctr).query(pts)
    d=mark[idx]-lo
    lateral=np.sum((pts-ctr[idx])*along[idx,::-1]*[-1,1],axis=1)
    wav=lateral+.15*np.sin(.53*d)+.1*np.cos(.19*d)
    trough=np.exp(-((np.abs(wav)-.76)/.27)**2)
    cut=depth*(.62+.21*np.sin(d*.73+lateral)+.17*np.cos(d*.43))*(trough-.15*np.exp(-wav*wav*8))
    h[near]-=smooth((3-dist)/1.4)*smooth(d/4)*smooth((hi-lo-d)/4)*cut

def build():
    atlas=np.zeros((2049,2049),dtype='f4')
    for index,(name,x0,z0,step) in enumerate(sites):
        x,z=np.meshgrid(np.arange(1024)*step+x0,np.arange(1024)*step+z0)
        e=(550000+x0)//1000
        n=int((3650000-z0-1024*step)//1000)
        east=range(e,int((550000+x.max()+1)//1000)+1)
        north=range(int((3650000-z0+1)//1000),n-1,-1)
        keys=[(i,j) for j in north for i in east]
        with ThreadPoolExecutor(3) as ex: tiles=dict(zip(keys,ex.map(get,keys)))
        src=np.block([[tiles[i,j] for i in east] for j in north])
        h=map_coordinates(src,[(z-3650000+1000*(north[0]+1))*2-.5,
                          (x+550000-1000*east[0])*2-.5],order=1)
        assert h.min()>100 and h.max()<1500
        if name=='squeeze':slot(h,x,z)
        if name=='heart':ruts(h,x,z,'Pinyon Drop-off',312,364,.126)
        if name=='diablo':ruts(h,x,z,'Diablo Dropoff',2170,2402,.095)
        j,i=divmod(index,2)
        atlas[j*1024:(j+1)*1024,i*1024:(i+1)*1024]=h
        print(name,h.min(),h.max(),flush=True)
    pack(atlas,target)
    print(target.name,target.stat().st_size)
if __name__=='__main__':build()

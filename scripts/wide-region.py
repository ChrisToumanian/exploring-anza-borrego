"""Reproject the 3DEP 1/3 arcsecond DEM and July 23 2025 Sentinel-2 bands to the enlarged game grid."""
from pathlib import Path
import numpy as np
from PIL import Image
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.warp import reproject,Resampling
from rasterio.windows import from_bounds, bounds
from terrain import pack
import shutil,sys

root=Path(__file__).resolve().parents[1]
cache=root/'.cache'
output=cache/'wide'
output.mkdir(exist_ok=True)
side=5120
pitch=20
frame=from_origin(550000-18432-pitch/2,3650000+61440+pitch/2,pitch,pitch)
extent=bounds(rio.windows.Window(0,0,side,side),frame)

def dem():
    h=np.full((side,side),-9999,'f4')
    for p in sorted(cache.glob('USGS_13_n3[34]w11[67].tif')):
        with rio.open(p) as src:
            reproject(rio.band(src,1),h,dst_transform=frame,dst_crs='EPSG:32611',
                      src_nodata=src.nodata,init_dest_nodata=False,resampling=Resampling.bilinear,num_threads=2)
    # USGS stops at Mexico. Use GLO-30 only beyond the southern edge of
    # that survey, more than 13 km outside the playable polygon.
    from download import download
    for lon in [116,117]:
        tile=f'Copernicus_DSM_COG_10_N32_00_W{lon}_00_DEM'
        download(f'https://copernicus-dem-30m.s3.amazonaws.com/{tile}/{tile}.tif')
        with rio.open(cache/(tile+'.tif')) as src:
            extension=np.full_like(h,-9999.)
            reproject(rio.band(src,1),extension,dst_transform=frame,dst_crs='EPSG:32611',
                      src_nodata=src.nodata,init_dest_nodata=False,resampling=Resampling.bilinear)
            np.copyto(h,extension,where=h<-200)
    print('3DEP extent',extent,'elevation',h.min(),h.max(),flush=True)
    assert h.min()>-170 and h.max()<3600
    np.save(output/'regional.npy',h)
    pack(h,output/'ranges.bin')

def composite():
    rgb=np.zeros((side,side,3),dtype='uint8')
    for i,band in enumerate(['B04','B03','B02']):
        raw=np.zeros((side,side),dtype='uint16')
        for tile in ['NS','NT','PS','PT']:
            url=(f'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
                 f'11/S/{tile}/2025/7/S2B_11S{tile}_20250723_0_L2A/{band}.tif')
            source=cache/(band+'.tif') if tile=='NS' else url
            name=output/(tile+'-'+band+'.npz')
            if not name.exists():
                with rio.open(source) as src:
                    window=from_bounds(*extent,transform=src.transform)
                    w=window.intersection(rio.windows.Window(0,0,src.width,src.height))
                    # Snap to 2x overview pixels. Overlapping scenes are from one pass.
                    a,b=int(w.col_off//2)*2,int(w.row_off//2)*2
                    c,d=min(src.width,int(np.ceil((w.col_off+w.width)/2))*2),min(src.height,int(np.ceil((w.row_off+w.height)/2))*2)
                    read=rio.windows.Window(a,b,c-a,d-b)
                    data=src.read(1,window=read,out_shape=((d-b)//2,(c-a)//2),resampling=Resampling.bilinear)
                    transform=src.window_transform(read)*rio.Affine.scale(2)
                    np.savez(name,band=data,transform=tuple(transform))
            with np.load(name) as part:
                reproject(part['band'],raw,src_crs='EPSG:32611',src_transform=rio.Affine(*part['transform'][:6]),
                          dst_transform=frame,dst_crs='EPSG:32611',src_nodata=0,init_dest_nodata=False,resampling=Resampling.bilinear)
            print(name.name,int((raw==0).sum()),flush=True)
        assert not (raw==0).any()
        rgb[:,:,i]=np.sqrt(np.clip(raw.astype('f4')/6400,0,1))*255
    Image.fromarray(rgb).save(output/'satellite.webp',quality=86,method=3)

if __name__=='__main__':
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                 GDAL_HTTP_MAX_RETRY=3,GDAL_CACHEMAX=2**27):
        if not (output/'ranges.bin').exists():dem()
        if not (output/'satellite.webp').exists():composite()
    if '--install' in sys.argv:
        for f in ['ranges.bin','satellite.webp']:shutil.copyfile(output/f,root/'public'/'land'/f)

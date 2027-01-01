"""Build a signed distance field around the 2025-07-23 Salton Sea."""
from pathlib import Path
import argparse
import zlib
import numpy as np
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling
from rasterio.windows import Window, from_bounds
from scipy.ndimage import binary_fill_holes, distance_transform_edt, label, gaussian_filter

root = Path(__file__).resolve().parents[1]
cache = root/'.cache/basin'
land = root/'public/land'
west,north = 36096,-60480
width,depth = 682,721
cell = 64
oversample = 4
step = cell//oversample
shape = ((depth-1)*oversample+1,(width-1)*oversample+1)
frame = from_origin(550000+west-step/2,3650000-north+step/2,step,step)
crs = 'EPSG:32611'


def near_ir():
    """Read clipped 20 m overviews of the near-infrared band only."""
    path = cache/'shore-20250723-B08.npy'
    if path.exists():
        return np.load(path)
    cache.mkdir(exist_ok=True,parents=True)
    band = np.zeros(shape,dtype='u2')
    bounds = rio.transform.array_bounds(*shape,frame)
    for tile in ['NS','PS','NT','PT']:
        url = ('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
               f'11/S/{tile}/2025/7/S2B_11S{tile}_20250723_0_L2A/B08.tif')
        with rio.open(url) as src:
            w = from_bounds(*bounds,transform=src.transform)
            w = w.intersection(Window(0,0,src.width,src.height))
            i,j = int(w.col_off//2)*2,int(w.row_off//2)*2
            a = min(src.width,int(np.ceil((w.col_off+w.width)/2))*2)
            b = min(src.height,int(np.ceil((w.row_off+w.height)/2))*2)
            rect = Window(i,j,a-i,b-j)
            data = src.read(1,window=rect,out_shape=((b-j)//2,(a-i)//2),resampling=Resampling.bilinear)
            transform = src.window_transform(rect)*rio.Affine.scale(2)
            reproject(data,band,src_crs=src.crs,src_transform=transform,dst_crs=crs,
                      dst_transform=frame,src_nodata=0,init_dest_nodata=False,
                      resampling=Resampling.bilinear)
            print(tile,data.shape,flush=True)
    assert (band>0).mean()>.999
    np.save(path,band)
    return band


def dem():
    # Match the shipped 20 m 3DEP horizon, including the half-cell shift.
    buf = zlib.decompress((land/'ranges.bin').read_bytes())
    a,b = np.frombuffer(buf,dtype='u1').reshape(2,5120,5120)
    raw = a+b.astype('u2')*256
    raw.cumsum(0,dtype='u2',out=raw)
    raw.cumsum(1,dtype='u2',out=raw)
    h = np.empty(shape,dtype='f')
    reproject(raw,h,src_crs=crs,src_transform=from_origin(550000-18432-10,3650000+61440+10,20,20),
              dst_crs=crs,dst_transform=frame,resampling=Resampling.bilinear)
    return h/16-256


def water(band,h):
    zones,_ = label((h< -65)&(band>0)&(band<940))
    seed = zones[round((-34000-north)/step),round((60000-west)/step)]
    assert seed!=0
    lake = binary_fill_holes(zones==seed)
    area = lake.sum()*step**2/1e6
    print(f'Connected area {area:.3f} km²')
    assert 730<area<810
    return lake


def grid(lake):
    # Distances are evaluated on the fine grid. A half-cell correction
    # places the boundary between the last dry and first wet samples.
    wet = distance_transform_edt(lake).astype('f')
    wet -= distance_transform_edt(~lake).astype('f')
    wet -= .5*np.sign(wet)
    dist = gaussian_filter(wet,.96)[::oversample,::oversample]*step
    signed = np.clip(np.rint(128+dist/4),0,255).astype('u1')
    print('64 m area',round(np.sum(signed>128)*cell**2/1e6,3),'km²')
    return signed


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path,nargs='?',default=land/'shore.bin')
    args = parser.parse_args()
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                 GDAL_HTTP_MAX_RETRY=3,GDAL_CACHEMAX=2**27):
        signed = grid(water(near_ir(),dem()))
    print(args.output.write_bytes(zlib.compress(signed.tobytes(),9)),'bytes')

"""Static relief and material for the basin using the measured sunset azimuth.

Run after wide-region.py. Sample four 32 m receivers per 64 m texel.
Store the merged linear result with square-root encoding.
"""
import sys
import numpy as np
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.warp import Resampling,reproject
from PIL import Image
from download import cache
from sunlight import illuminate, SUN_SLOPE

out=cache/'basin'
out.mkdir(exist_ok=True)
land=cache.parent/'public/land'
# Includes the Santa Rosas and the Chocolate Mountains across the lake.
pitch=64
nx,nz=2048,1920
x0,z0=-23552,-79872
frame=from_origin(550000+x0-pitch/2,3650000-z0+pitch/2,pitch,pitch)
spacing=pitch//2
subgrid=frame*rio.Affine.scale(.5)
def source():
    if (out/'rgb.npy').is_file():return np.load(out/'rgb.npy')
    rgb=np.empty((nz,nx,3),dtype='u1')
    for i,band in enumerate(['B04','B03','B02']):
        raw=np.zeros((nz,nx),dtype='u2')
        for tile in ['NS','NT','PS','PT']:
            url=('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
                 f'11/S/{tile}/2025/7/S2B_11S{tile}_20250723_0_L2A/{band}.tif')
            filename=out/(tile+'-'+band+'.npz')
            if not filename.exists():
                with rio.open(cache/(band+'.tif') if tile=='NS' else url) as src:
                    # 40 m overview. Each file is cached independently.
                    n=round(src.width/4)
                    data=src.read(1,out_shape=(n,n),resampling=Resampling.bilinear)
                    transform=src.transform*rio.Affine.scale(src.width/n)
                    np.savez(filename,data=data,transform=tuple(transform))
            part=np.load(filename)
            reproject(part['data'],raw,src_crs='EPSG:32611',src_transform=rio.Affine(*part['transform'][:6]),
                      dst_transform=frame,dst_crs='EPSG:32611',src_nodata=0,
                      init_dest_nodata=False,resampling=Resampling.bilinear)
            print(filename.name,int((raw==0).sum()),flush=True)
        # A small region can fall outside the swath. Fade in from neutral.
        rgb[:,:,i]=np.where(raw>0,np.sqrt(np.clip(raw.astype('f4')/6400,0,1))*255,[172,151,132][i])
        assert (raw>0).mean()>.98
    np.save(out/'rgb.npy',rgb)
    return rgb

def dem():
    target=out/'h32.npy'
    if target.is_file():return np.load(target)
    h=np.full((nz*2,nx*2),-9999,'f4')
    for p in sorted(cache.glob('USGS_13_n3[34]w11[67].tif')):
        with rio.open(p) as src:
            reproject(rio.band(src,1),h,dst_transform=subgrid,dst_crs='EPSG:32611',
                      src_nodata=src.nodata,init_dest_nodata=False,resampling=Resampling.bilinear,num_threads=2)
    for p in sorted(cache.glob('Copernicus_DSM_COG_10_N32_00_W11[67]_00_DEM.tif')):
        with rio.open(p) as src:
            other=np.zeros_like(h)
            reproject(rio.band(src,1),other,dst_transform=subgrid,dst_crs='EPSG:32611',
                      src_nodata=src.nodata,resampling=Resampling.bilinear)
            np.copyto(h,other,where=(h<-200)&(other>0))
    h[h<-200]=0
    np.save(target,h)
    return h

def average(a):
    return (a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])*.25

def lighting(h):
    # 12.3 km towards the sun catches long afternoon shadows cast over
    # the alluvial fans. Keep this calculation independent of the camera.
    margin=12288//spacing
    field=np.pad(h,((0,int(.54*margin)+2),(margin,0)),mode='edge')
    light=illuminate(field,spacing,margin,len(h)).astype('f4')/255
    del field
    dz,dx=np.gradient(h,spacing)
    inv=1/np.sqrt(1+dx*dx+dz*dz)
    diffuse=np.clip((dx-.54*dz+SUN_SLOPE)*inv/np.sqrt(1+.54**2+SUN_SLOPE**2),0,1)
    bounce=np.maximum(0,(.63*dx-.54*dz+.54)*inv)
    direct=average(diffuse*(.018+.982*light))
    del dx,dz,diffuse,light

    # Use the four-sided shelter model from relief.glsl at the available
    # 32 m spacing. Shade before reducing so opposing faces keep their
    # individual sun and sky access even at a sharp ridge.
    ring=np.pad(h,1,mode='edge')
    gap=np.zeros_like(h)
    sky=np.zeros_like(h)
    for neighbor in (ring[1:-1,:-2],ring[1:-1,2:],ring[:-2,1:-1],ring[2:,1:-1]):
        slope=(neighbor-h)/spacing
        gap+=.25*slope
        sky+=.25*slope/np.sqrt(1+slope*slope)
    ao=np.clip(1-.45*np.maximum(0,gap)*inv-.64*sky,.67,1.18)
    return direct,average(bounce*ao),average(ao)

def shade(rgb,h):
    direct,bounce,ao=lighting(h)
    value=rgb.astype('f4')/255
    lum=value @ np.array([.30,.57,.13],dtype='f4')
    # Suppress deep daytime shadows in the reflectance before applying
    # the sunset field, leaving dark outcrops visible.
    # Keep this transfer identical to the nearer terrain in surface.glsl.
    t=np.clip((lum-.18)/.49,0,1)
    recover=.85*(1-t*t*(3-2*t))
    lit=np.empty_like(value)
    for i,(soil,rock,scale,ambient,fill,sun) in enumerate([
        (.665,.60,.805,.44,.192,1.289),(.59,.51,.773,.495,.149,.411),(.51,.44,.76,.67,.106,.132)]):
        col=value[:,:,i]
        col=col+(rock-.88*col)*recover
        col=1.07*col-.07*lum
        albedo=np.clip((.81*col+.19*soil)*scale,.075,1)**2.3
        lit[:,:,i]=albedo*(ambient*ao+fill*bounce+sun*direct)
    return np.uint8(np.round(255*np.sqrt(np.minimum(1,lit))))

if __name__=='__main__':
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                 GDAL_HTTP_MAX_RETRY=3,GDAL_CACHEMAX=2**27):
        rgb,h=source(),dem()
    print(rgb.shape,h.min(),h.max())
    image=shade(rgb,h)
    target=(land if '--install' in sys.argv else out)/'ranges-dusk.webp'
    Image.fromarray(image).save(target,quality=91,method=5)
    print(target,target.stat().st_size)

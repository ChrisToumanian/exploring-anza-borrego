from download import download,sentinel,cache
from terrain import size,x0,z0,step,target
from concurrent.futures import ThreadPoolExecutor
import rasterio as rio, numpy as np
from PIL import Image
bands=['B04.tif','B03.tif','B02.tif']
with ThreadPoolExecutor(3) as ex:
    list(ex.map(download,[sentinel.replace('TCI.tif',b) for b in bands]))
rgb=[]
for b in bands:
    with rio.open(cache/b) as f:
        w=rio.windows.from_bounds(550000+x0-8,3650000-z0-size*step+8,550000+x0+size*step-8,3650000-z0+8,transform=f.transform)
        data=f.read(1,window=w,out_shape=(size,size),resampling=rio.enums.Resampling.bilinear).astype('float32')
        print(b,np.percentile(data[1600:3100,1800:3600],[1,5,50,95,99]))
        rgb.append(np.sqrt(np.clip(data/6400,0,1))*255)
Image.fromarray(np.stack(rgb,axis=2).astype('uint8')).save(target/'satellite.webp',quality=86,method=3)

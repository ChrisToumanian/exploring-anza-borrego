"""Compile CDFW ds165 vegetation polygons to a small CPU-only upland mask."""
from download import cache, download
from pathlib import Path
import numpy as np
import pyogrio
from shapely import from_wkb,transform
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
from base64 import b64encode
import itertools

p=cache/'rail-study/ds165.zip'
if not p.exists():
    download('https://filelib.wildlife.ca.gov/public/BDB/GIS/BIOS/Public_Datasets/100_199/ds165.zip')
    p=cache/'ds165.zip'
ds='/vsizip/'+p.as_posix()+'/ds165.gdb'
meta,_,wkb,(codes,)=pyogrio.raw.read(ds,columns=['CWHRCode'])
project=Transformer.from_crs(meta['crs'],32611,always_xy=True)
families={'MCH':1,'CRC':1,'MCP':1,'ACS':1,'PJN':2,'JUN':2,'MHW':3,'COW':3,'JPN':3,'VRI':4,'MRI':4,'DRI':4}
def pieces():
    for code,b in zip(codes,wkb):
        if code in families:
            yield transform(from_wkb(b),project.transform,interleaved=False),families[code]
# 48 m pixels with jittered sampling in the scatter pass. No GPU sampler.
grid=rasterize(pieces(),out_shape=(2176,1024),transform=from_origin(550000-16896,3650000+62208,48,48),dtype='uint8')
runs=bytearray()
for code,items in itertools.groupby(grid.ravel()):
    size=len(list(items))
    while size>0:
        count=min(size,65535)
        runs.extend((code,count>>8,count&255))
        size-=count
print(np.bincount(grid.ravel()),len(runs))
(cache.parent/'src/upland-data.js').write_text("// CDFW ds165. Rebuild with scripts/park-vegetation.py.\nexport const coverRuns='"+b64encode(runs).decode()+"'\n")

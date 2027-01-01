"""Get public USDA NAIP RGBIR COGs for the play area. No account or API key."""
from download import cache, download
from shapely.geometry import Polygon, box
import requests, concurrent.futures as cf, json
search = "https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=naip&bbox=-116.5,32.75,-116.05,33.2&datetime=2024-01-01/2024-12-31&limit=200"
def catalog():
    target = cache/'naip.json'
    if not target.exists():
        r=requests.get(search,timeout=60)
        r.raise_for_status()
        target.write_bytes(r.content)
    return json.loads(target.read_bytes())['features']

def near(f):
    x,y,X,Y=f['properties']['proj:bbox']
    return abs((x+X)*.5-580000)+abs((y+Y)*.5-3655000)

def fetch_overview(i):
    """Only transfer the 1.2 m pyramid and coarser bands from each large GeoTIFF."""
    import time, rasterio
    url=i['assets']['image']['href']
    out=cache/('ov_'+url.split('/')[-1])
    if out.exists():return
    def read(start,end):
        r=requests.get(url,headers={'Range':f'bytes={start}-{end}'},timeout=100)
        r.raise_for_status()
        assert len(r.content)==end-start+1
        return r.content
    for retry in range(4):
        try:
            first=read(0,131071)
            with rasterio.io.MemoryFile(first) as mf, mf.open() as f:
                offset=int(f.get_tag_item("BLOCK_OFFSET_0_0","TIFF",bidx=1))
            data=read(len(first),offset-1)
            temp=out.with_suffix('.part')
            temp.write_bytes(first+data)
            with rasterio.open(temp,OVERVIEW_LEVEL=0) as ds:ds.read(1,window=((ds.height-8,ds.height),(ds.width-8,ds.width)))
            temp.replace(out)
            print(out.name,offset,flush=True)
            return
        except Exception as e:
            print(out.name,str(e)[:90],flush=True)
            time.sleep(2**retry)
    raise RuntimeError(out.name)
if __name__=='__main__':
    import sys
    # Conservative envelope around the S2 and SR78 limits for source imagery selection.
    roi=Polygon([(548000,3660000),(570000,3670000),(581500,3670000),(586000,3659000),(586000,3626000),(573000,3632000),(564000,3646000),(546000,3650000)])
    items=sorted((f for f in catalog() if roi.intersects(box(*f['properties']['proj:bbox']))),key=near)
    print(len(items),'NAIP quads',flush=True)
    if '--full' in sys.argv:
        with cf.ThreadPoolExecutor(5) as ex:list(ex.map(download,[i['assets']['image']['href'] for i in items[:5]]))
    else:
        with cf.ThreadPoolExecutor(10) as ex:list(ex.map(fetch_overview,items[5:]))

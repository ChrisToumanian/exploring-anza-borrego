"""Extra USGS and USDA inputs for the park. Reuse the original north/south caches."""
import concurrent.futures as cf
import json, re
from shapely.geometry import shape, box
from download import cache, download, requests
from aerial import fetch_overview

stage=cache/'park-land'
stage.mkdir(exist_ok=True)
area=shape(json.loads((cache/'park-borders/playable.json').read_bytes()))
def needed(x,z,X,Z):
    return area.distance(box(x,z,X,Z))<4510

def grids():
    for name in ['CA_SanDiegoCo_D24','CA_Eastern_SanDiegoCo_2016','CA_SaltonSea_EarthMRI_2021_D21']:
        catalog=stage/f'{name}.txt'
        if not catalog.exists():
            # The project text file misses some of the western grids.
            # Use the actual TIFF listing to retain the full available scan.
            prefix='https://prd-tnm.s3.amazonaws.com/'
            r=requests.get(prefix,params={'list-type':2,'prefix':f'StagedProducts/Elevation/1m/Projects/{name}/TIFF/'},timeout=60)
            r.raise_for_status()
            assert '<IsTruncated>true' not in r.text
            catalog.write_text('\n'.join(prefix+key for key in re.findall(r'<Key>(.*?)</Key>',r.text)))
        for url in catalog.read_text().splitlines():
            if not url.endswith('.tif'):continue
            m=re.search(r'_x([0-9]+)y([0-9]+)',url)
            if not m:continue
            e,n=map(int,m.groups())
            if 'Eastern' in name and n<369:continue
            if 'EarthMRI' in name and e<58 and not (e>=55 and n>=369):continue
            x,z=(e-55)*10000,(365-n)*10000
            if needed(x,z,x+10000,z+10000) and not (cache/url.split('/')[-1]).exists():yield url

def aerials():
    catalog=stage/'naip-wide.txt'
    if not catalog.exists():
        url='https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=naip&bbox=-116.72,32.54,-115.69,33.62&datetime=2024-01-01/2024-12-31&limit=750'
        r=requests.get(url,timeout=80)
        r.raise_for_status()
        catalog.write_bytes(r.content)
    for item in json.loads(catalog.read_bytes())['features']:
        filename=item['assets']['image']['href'].split('/')[-1]
        if (cache/filename).exists() or (cache/('ov_'+filename)).exists():continue
        x,z,X,Z=item['properties']['proj:bbox']
        if needed(x-550000,3650000-Z,X-550000,3650000-z):yield item

if __name__=='__main__':
    with cf.ThreadPoolExecutor(3) as a, cf.ThreadPoolExecutor(4) as b:
        data=list(grids())
        print('Downloading',len(data),'DEM grids',flush=True)
        jobs=[a.submit(download,url) for url in data]
        quads=list(aerials())
        print('Downloading',len(quads),'NAIP pyramids',flush=True)
        jobs.extend(b.submit(fetch_overview,i) for i in quads)
        for job in cf.as_completed(jobs):
            if job.exception():print('Failed',job.exception(),flush=True)

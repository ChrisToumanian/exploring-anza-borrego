"""Cache public bare-earth grids and NAIP pyramids for the expanded area."""
import concurrent.futures as cf
import json, re, sys
from shapely.geometry import Polygon, box
from download import cache, usgs, download, requests
from aerial import fetch_overview

stage=cache/'northern-land'
stage.mkdir(exist_ok=True)
area=Polygon([(-1100,-12131),(11200,-42400),(41300,-42300),(56802,-15814),
              (68140,-9623),(59900,5800),(34060,21900),(0,0)]).buffer(4200)

def index(name,url):
    out=stage/(name+'.txt')
    if not out.exists():
        r=requests.get(url,timeout=60)
        r.raise_for_status()
        out.write_bytes(r.content)
    return out

def lidar():
    projects=['CA_SanDiegoCo_D24','CA_SaltonSea_EarthMRI_2021_D21']
    links=[]
    for project in projects:
        path=index(project,usgs+'1m/Projects/'+project+'/0_file_download_links.txt')
        # The S3 product inventory contains additional survey grid cells
        # omitted from the project's bulk-download text file.
        extra=[(54,368),(58,369),(58,370)] if 'D24' in project else [(58,369),(58,370),(59,369),(59,370)]
        urls=path.read_text().splitlines()
        urls.extend(usgs+f'1m/Projects/{project}/TIFF/USGS_1M_11_x{i}y{j}_{project}.tif' for i,j in extra)
        (stage/(project+'-all.txt')).write_text('\n'.join(dict.fromkeys(urls)))
        for url in dict.fromkeys(urls):
            match=re.search(r'_11_x(\d+)y(\d+)_',url)
            if not match:continue
            i,j=map(int,match.groups())
            x,z=(i-55)*10000,(365-j)*10000
            if not area.intersects(box(x,z,x+10000,z+10000)):continue
            if (cache/url.split('/')[-1]).exists():continue
            if 'EarthMRI' in project and i<58:continue
            links.append(url)
    links.sort(key=lambda url: ('x57y369' not in url,'x56y369' not in url,'x58y368' not in url))
    return links

def imagery():
    out=index('naip-wide','https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=naip&bbox=-116.60,32.70,-115.65,33.49&datetime=2024-01-01/2024-12-31&limit=500')
    quads=[]
    for item in json.loads(out.read_bytes())['features']:
        fname=item['assets']['image']['href'].split('/')[-1]
        if (cache/fname).exists() or (cache/('ov_'+fname)).exists():continue
        x,z,X,Z=item['properties']['proj:bbox']
        if area.intersects(box(x-550000,3650000-Z,X-550000,3650000-z)):
            quads.append(item)
    def priority(i):
        x,z,X,Z=i['properties']['proj:bbox']
        return abs((x+X)/2-571000)+abs((z+Z)/2-3681000)
    return sorted(quads,key=priority)

def rim():
    base=usgs+'OPR/Projects/CA_SanDiegoCo_D24/CA_SanDiegoCo_1_D24/TIFF/'
    for i in [571,570,572]:
        for j in [680,679]:
            yield base+f'USGS_OPR_CA_SanDiegoCo_D24_11SNS{i}{j}.tif'

def clark():
    name='CA_Eastern_SanDiegoCo_2016'
    source=index(name,usgs+'1m/Projects/'+name+'/0_file_download_links.txt')
    for url in source.read_text().splitlines():
        if re.search(r'x58y(?:370|369)',url):yield url

if __name__=='__main__':
    if '--rim' in sys.argv:
        with cf.ThreadPoolExecutor(5) as pool:list(pool.map(download,rim()))
        sys.exit(0)
    if '--clark' in sys.argv:
        with cf.ThreadPoolExecutor(2) as pool:list(pool.map(download,clark()))
        sys.exit(0)
    dems,images=list(rim())+lidar()+list(clark()),imagery()
    print(len(dems),'DEM files and',len(images),'NAIP overviews',flush=True)
    with cf.ThreadPoolExecutor(4) as a, cf.ThreadPoolExecutor(6) as b:
        jobs=[a.submit(download,url) for url in dems]+[b.submit(fetch_overview,i) for i in images]
        for job in cf.as_completed(jobs):
            if job.exception():print('Failed',job.exception(),flush=True)

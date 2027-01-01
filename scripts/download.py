"""Fetch public 3DEP lidar, regional DEMs and a clear Sentinel-2 scene into a local cache."""
import concurrent.futures as cf
from pathlib import Path
import time, requests, re

cache = Path(__file__).resolve().parents[1]/'.cache'
cache.mkdir(exist_ok=True)
usgs='https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/'
lidar=usgs+'1m/Projects/CA_SanDiegoCo_D24/'
sentinel='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/TCI.tif'
def download(url):
    out=cache/url.split('/')[-1]
    if out.exists():return
    for i in range(4):
        try:
            with requests.get(url,stream=True,timeout=90) as r:
                r.raise_for_status()
                tmp=out.with_suffix('.part')
                with open(tmp,'wb') as f:
                    for chunk in r.iter_content(524288):f.write(chunk)
                if tmp.stat().st_size!=int(r.headers.get('Content-Length',tmp.stat().st_size)):raise ValueError("Truncated download")
                tmp.replace(out)
                print(out.name,out.stat().st_size,flush=True)
                return
        except Exception as e:
            print(str(e)[:150],flush=True)
            time.sleep(3+i*4)
    raise RuntimeError(out.name)

if __name__=='__main__':
    index=requests.get(lidar+'0_file_download_links.txt',timeout=30).text.splitlines()
    # The northernmost terrain row reaches 480 m into grid y368, beyond SR 78.
    urls = [s for s in index if re.search('x5[4-8]y36[3-7]|x5[6-8]y368',s)]
    urls.sort(key=lambda s: ('x57y366' not in s,'x56y366' not in s,'x57y365' not in s))
    regional = [usgs+f'13/TIFF/current/n{n}w117/USGS_13_n{n}w117.tif' for n in [33,34]]
    with cf.ThreadPoolExecutor(5) as ex:
        list(ex.map(download,urls[:3]+[sentinel]+regional+urls[3:]))

"""Download CC0 surface scans and a photographic pure sky. Keep full HDR in cache."""
from download import cache, download
import requests, concurrent.futures as cf
from pathlib import Path
import shutil
dst=cache.parent/'public'/'materials'
dst.mkdir(exist_ok=True,parents=True)
def maps(name):
    m=requests.get('https://api.polyhaven.com/files/'+name,timeout=30).json()
    if 'hdri' in m:
        return [('sunset.hdr' if name.startswith('qwantani') else 'sky.hdr',m['hdri']['4k']['hdr']['url'])]
    return [(name+'-'+typ+'.jpg',m[typ]['2k']['jpg']['url']) for typ in ['Diffuse','nor_gl']]
def fetch(pair):
    name,url=pair
    download(url)
    if name.endswith('.hdr'):
        shutil.copyfile(cache/url.split('/')[-1],dst/name)

with cf.ThreadPoolExecutor(4) as ex:
    list(ex.map(fetch, sum(ex.map(maps,['qwantani_sunset_puresky','kloofendal_48d_partly_cloudy_puresky','gravelly_sand','dry_ground_rocks','quarry_wall_02']),[])))

"""Download the USGS San Diego D24 lidar tiles used in the Fish Creek study."""
import concurrent.futures as cf
from pathlib import Path
import requests
import time
from download import cache

root='https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/CA_SanDiegoCo_D24/'
names=['582651','582652','582653','583653','583652','582650','582654','583654']
def get(url,index,length):
    path=cache/(url.split('/')[-1]+'.'+str(index))
    end=min(index+4194304,length)
    if path.exists() and path.stat().st_size==end-index:return path
    for attempt in range(5):
        try:
            response=requests.get(url,headers={'Range':f'bytes={index}-{end-1}'},timeout=80)
            response.raise_for_status()
            if response.status_code!=206 or len(response.content)!=end-index:raise ValueError('Bad byte range')
            path.write_bytes(response.content)
            return path
        except Exception:
            if attempt==4:raise
            time.sleep(3+4*attempt)

def fetch(name,workers):
    filename='USGS_LPC_CA_SanDiegoCo_D24_11SNS'+name+'.laz'
    target=cache/filename
    if target.exists():return
    unit=1 if int(name[-3:])>=654 else 2
    url=root+f'CA_SanDiegoCo_{unit}_D24/LAZ/'+filename
    request=requests.get(url,headers={'Range':'bytes=0-49'},timeout=90)
    size=int(request.headers['Content-Range'].split('/')[-1])
    print(name,size,flush=True)
    parts=list(workers.map(lambda n:get(url,n,size),range(0,size,4194304)))
    tmp=target.with_suffix('.partial')
    with tmp.open('wb') as fp:
        for piece in parts: fp.write(piece.read_bytes())
    assert tmp.stat().st_size==size
    tmp.replace(target)
    for piece in parts:piece.unlink()
    print('ready',name,flush=True)

if __name__=='__main__':
    with cf.ThreadPoolExecutor(8) as workers:
        for name in names:fetch(name,workers)

"""Reproject and tile NAIP colour into the same metre frame as the lidar."""
from terrain import *
from aerial import catalog
def sources():
    out=[]
    for feature in catalog():
        path=cache/feature['assets']['image']['href'].split('/')[-1]
        alt=cache/('ov_'+path.name)
        if path.exists() or alt.exists():
            out.append((box(*feature['properties']['proj:bbox']),path if path.exists() else alt))
    return out

def color(tile):
    i,j,k=tile
    dest=target/f'{i}_{j}.webp'
    if dest.exists():return
    x,y=550000+i*span,3650000-j*span
    quad=box(x,y-span,x+span,y)
    n=span//k
    rgb=np.zeros((n,n,3),np.uint8)
    seen=False
    for b,path in files:
        if not quad.intersects(b):continue
        seen=True
        kwargs={'OVERVIEW_LEVEL':0} if path.name.startswith('ov_') else {}
        with rio.open(path,**kwargs) as f:
            w=from_bounds(x,y-span,x+span,y,transform=f.transform)
            # Explicit base reads also work for COGs containing only overview data.
            l=max(0,int(w.col_off)-3)
            t=max(0,int(w.row_off)-3)
            r=min(f.width,math.ceil(w.col_off+w.width)+3)
            bot=min(f.height,math.ceil(w.row_off+w.height)+3)
            if l>=r or t>=bot: continue
            image=f.read([1,2,3],window=Window(l,t,r-l,bot-t)).transpose(1,2,0)
            u=(np.arange(n,dtype=np.float32)+.5)*k/f.res[0]+w.col_off-l-.5
            v=(np.arange(n,dtype=np.float32)+.5)*k/f.res[1]+w.row_off-t-.5
            if f.res[0]<.76*k:image=cv2.GaussianBlur(image,(5,5),.45*k/f.res[0])
            piece=cv2.remap(image,*np.meshgrid(u.astype("float32"),v.astype("float32")),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
            valid=(v[:,None]>=0)&(u[None,:]>=0)&(v[:,None]<bot-t)&(u[None,:]<r-l)&(piece[:,:,0]>5)
            np.copyto(rgb,piece,where=valid[:,:,None])
    if not seen:return
    holes=(rgb[:,:,0]<4)
    if holes.any():
        if '--fill' not in sys.argv:return
        with rio.open(cache/'TCI.tif') as f:
            window=from_bounds(x,y-span,x+span,y,transform=f.transform)
            fill=f.read([1,2,3],window=window,out_shape=(3,n,n),resampling=Resampling.bilinear).transpose(1,2,0)
        rgb[holes]=(fill[holes].astype('float32')*.60+35).clip(0,255)
    Image.fromarray(rgb).save(dest,quality=81 if k==1 else 76,method=2)
    print(dest.name,dest.stat().st_size,'fallback',int(holes.sum()),flush=True)

if __name__=='__main__':
    tiles=data_tiles()
    for attempt in range(40):
        files=sources()
        print('COGs ready',len(files),flush=True)
        with rio.Env(GDAL_CACHEMAX=200*1024*1024):
            with ThreadPoolExecutor(3) as ex:list(ex.map(color,tiles))
        if '--wait' not in sys.argv or len(files)>=39: break
        time.sleep(25)

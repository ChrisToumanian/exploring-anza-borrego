"""Estimate wind deposits from the shipped 3DEP and ortho pages."""
from pathlib import Path
import json
import warnings
import zlib
import numpy as np
import rasterio as rio
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import gaussian_filter, map_coordinates

root=Path(__file__).resolve().parents[1]
land=root/'public/land'
fields=json.loads((root/'src/dunes.json').read_text())
steps={(x,z):k for x,z,k in json.loads((land/'index.json').read_text())}

# Approximate extents traced in scene metres on the local ortho. The
# polygons limit the classifier to mapped sand bodies and their aprons.
# Local brightness, texture and topography refine the boundaries below.
regions={
    'Blowsand Hill':[
        (1,[(28635,-19561),(28751,-19596),(28741,-19476),(28728,-19410),
            (28754,-19340),(28730,-19258),(28666,-19201),(28590,-19267),
            (28604,-19339),(28631,-19424)]),
        (.79,[(28597,-19476),(28740,-19448),(28766,-19314),(28737,-19237),
             (28809,-19048),(28953,-18944),(28867,-18667),(28229,-18659),
             (28492,-18991),(28525,-19191)]),
        (.71,[(28812,-19797),(29041,-19792),(28923,-19422),(28993,-19154),
              (29305,-19431),(29365,-19254),(29045,-18903),(28787,-18903),
              (28832,-19268),(28753,-19563)])],
    "Devil's Slide":[
        (1,[(32641,-21422),(32814,-21609),(33213,-21625),(33155,-21418),
            (32932,-21246),(32756,-21212)]),
        (.75,[(31630,-21536),(32206,-21467),(32631,-21275),(33016,-21273),
              (33310,-21518),(33618,-21429),(33228,-21149),(32683,-21050),
              (32320,-21004),(31824,-21080)]),
        (.70,[(31420,-20707),(32191,-20791),(32519,-20616),(32921,-20667),
              (32749,-20288),(32134,-20227),(31650,-20390)])],
    'Superstition':[
        (.93,[(55604,1890),(56418,2155),(57391,1966),(57914,2322),
              (59073,2122),(59729,3129),(60261,4299),(59490,4548),
              (58103,4262),(57087,3436),(55687,2620)]),
        (1,[(58284,2550),(59132,2027),(59448,2691),(59024,2957),(58153,3088)]),
        (.72,[(55600,942),(56225,379),(57153,208),(58061,891),(57980,1244),
              (56883,1052),(56512,1244)])],
    'Blow Sand Canyon':[
        (.77,[(25812,-22386),(26133,-22316),(26138,-21932),(26409,-21793),
              (26512,-21583),(26383,-21423),(26130,-21461),(25970,-21987)]),
        (.64,[(26090,-21284),(26347,-21466),(26627,-21004),(26591,-20520),
              (26142,-20426),(26195,-20726)])]
}

def smooth(lo,hi,t):
    t=np.clip((t-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)

def elevation(i,j):
    raw=zlib.decompress((land/f'{i}_{j}.bin').read_bytes())
    n=2048//steps[i,j]+1
    low,high=np.frombuffer(raw,'u1').reshape(2,n,n)
    h=low+256*high.astype('u2')
    h.cumsum(0,dtype='u2',out=h)
    h.cumsum(1,dtype='u2',out=h)
    return h.astype('f')/16-256

def field(name,x,z,step,w,h,**_):
    rr,cc=np.indices((h,w))
    east=x+cc*step
    south=z+rr*step
    frame=from_origin(x-step*.5,-z+step*.5,step,step)
    limit=np.zeros((h,w),'f')
    for strength,outline in regions[name]:
        geom={'type':'Polygon','coordinates':[[[a,-b] for a,b in outline]]}
        area=rasterize([geom],out_shape=(h,w),transform=frame)
        limit=np.maximum(limit,strength*gaussian_filter(area.astype('f'),3.3))
    limit*=smooth(0,8,np.minimum.reduce([rr,cc,h-1-rr,w-1-cc]))
    level=np.zeros((h,w),'f')
    value=np.zeros_like(level)
    for i in np.unique(east//2048):
        for j in np.unique(south//2048):
            mask=(east//2048==i)&(south//2048==j)
            if (i,j) not in steps:continue
            a=east[mask]-2048*i
            b=south[mask]-2048*j
            k=steps[i,j]
            level[mask]=map_coordinates(elevation(i,j),[b/k,a/k],order=1)
            # The texture has no embedded transform. Its texel centres are
            # half a pixel into the same 2048 m square as the DEM.
            with warnings.catch_warnings():
                warnings.simplefilter('ignore',rio.errors.NotGeoreferencedWarning)
                with rio.open(land/f'{i}_{j}.webp') as src:
                    g=src.read(2).astype('f')
            pitch=2048/g.shape[0]
            radius=max(2.5,step*.54)/pitch
            p=np.array([b/pitch-.5,a/pitch-.5])
            def mean(t):
                return map_coordinates(gaussian_filter(t,radius),p,order=1,mode='nearest')
            intensity=mean(g)
            spread=np.sqrt(np.maximum(0,mean(g*g)-intensity*intensity))
            pale=smooth(171,196,intensity)
            uniform=1-smooth(3,13,spread)
            value[mask]=pale*(.29+.71*uniform)
    dz,dx=np.gradient(level,step)
    # Smooth windward slopes can still be very steep. Reject rough scarps
    # and the abrupt bedrock edges beside sand-filled gullies.
    slope=1-smooth(.65,.88,np.hypot(dx,dz))
    curvature=np.abs(gaussian_filter(level,1.2)-level)/step
    smoothface=1-smooth(.14,.34,curvature)
    grains=limit*gaussian_filter(value,.72)*slope*smoothface
    out=np.uint8(np.rint(np.clip(grains,0,1)*255))
    print(name,round(float(grains.sum()*step*step/1e6),3),'weighted km2')
    assert not (out[:,[0,-1]].any() or out[[0,-1]].any())
    return out

if __name__=='__main__':
    raw=b''.join(field(**area).tobytes() for area in fields)
    print((land/'dunes.bin').write_bytes(zlib.compress(raw,9)),'bytes')

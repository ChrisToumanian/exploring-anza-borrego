"""Derive the hardpan extent from shipped 3DEP pages for the Clark photo material."""
import json
import numpy as np

from scipy.ndimage import gaussian_filter, label, binary_fill_holes

from sunlight import LAND, unpack

def extent():
    # Raster samples every 12 m, evaluated from the smoothed height field.
    # The lake tilts east. A single height cutoff misses the eastern fan.
    tiles={(i,j):k for i,j,k in json.loads((LAND/'index.json').read_text())}
    h=np.zeros((1024,1536),'f4')
    for j in range(2):
        for i in range(3):
            key=(7+i,-20+j)
            step=4//tiles[key]
            h[j*512:(j+1)*512,i*512:(i+1)*512]=unpack('%d_%d'%key)[:-1:step,:-1:step]
    h=gaussian_filter(h,3)
    dz,dx=np.gradient(h,4.)
    x,z=np.meshgrid(14336+np.arange(1536)*4,-40960+np.arange(1024)*4)
    x=x-16000
    residual=h-168.465-.00015*np.maximum(0,x)-.00013*np.maximum(0,z+38800)
    grade=np.hypot(dx,dz)
    zones,n=label((grade<.007)&(residual<.38)&(h<169.46))
    core=binary_fill_holes(zones==zones[500,650])
    assert .12<core.mean()<.6
    # Dusty apron, no hard polygon at the edge of seasonal inundation.
    w=gaussian_filter(core.astype('f4'),10)*.72+gaussian_filter(core.astype('f4'),30)*.28
    w*=np.clip((.022-grade)/.014,0,1)
    w=gaussian_filter(w,2)[::3,::3]
    w=np.uint8(np.round(w*255))
    w[:3,:]=w[-3:,:]=w[:,:3]=w[:,-3:]=0
    w.tofile(LAND/'clark.bin')
    print('Mask',w.shape,'effective square km',w.sum()*144/255e6)

if __name__=='__main__':extent()

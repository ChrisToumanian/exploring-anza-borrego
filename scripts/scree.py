"""Estimate coarse debris from the local DEM, point roughness and uphill relief."""
import argparse
import json
from scipy.spatial import cKDTree
from pathlib import Path
import zlib
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter
from shelves import grid, sampler, CACHE, ROOT, smooth

# A texel covers four metres. Match the pre-existing dry channel datum.
shape = (1152,384)
j,i = np.indices(shape,dtype='f4')
x,z = 31874+i*4,-4606+j*4


def rockfall():
    dem = grid()
    h = sampler(dem)
    small = h(x,z)
    # Contrast direct returns with the interpolated half-metre survey.
    # Single high returns get no special treatment. Require nearby
    # structure and taper confidence where fewer strips cover a cell.
    high = np.zeros(shape,'f4')
    total = high.copy()
    files = sorted(CACHE.glob('USGS_LPC_CA_SanDiegoCo_D24_*.cliff.npy'))
    if len(files)!=8:
        raise FileNotFoundError('Build the eight wash-volume.py point caches first.')
    for path in files:
        pts = np.load(path,mmap_mode='r')
        for k in range(0,len(pts),400000):
            X,Y,Z = (pts[k:k+400000]+np.array([32000,104,-4608],'f4')).T
            col,row = (X-31872)//4,(Z+4608)//4
            key = (row*shape[1]+col).astype('i4')
            ok = (col>=0)&(col<shape[1])&(row>=0)&(row<shape[0])
            key = key[ok]
            dist = Y[ok]-h(X[ok],Z[ok])
            mass = smooth(.065,.49,dist)*(1-smooth(.84,1.9,dist))
            high += np.bincount(key,weights=mass,minlength=i.size).reshape(shape)
            total += np.bincount(key,minlength=i.size).reshape(shape)

    blur = lambda a,r: gaussian_filter(a,r,mode='nearest')
    broad = blur(small,.87)
    gz,gx = np.gradient(broad,4.)
    slope = np.hypot(gx,gz)
    def uphill(d):
        s = d/(4*np.maximum(.06,slope))
        return map_coordinates(broad,[j+gz*s,i+gx*s],order=1,mode='nearest')
    rough = np.zeros(shape,'f4')
    for b in (-1.5,-.5,.5,1.5):
        for a in (-1.5,-.5,.5,1.5):
            residual = (h(x+a,z+b)-small-gx*a-gz*b)/np.sqrt(1+slope*slope)
            rough += np.minimum(np.abs(residual),.38)/16
    support = smooth(8,110,blur(total,.81))
    mass = blur(high,.81)/np.maximum(5,blur(total,.81))
    rough = .62*smooth(.047,.19,rough)+.38*smooth(.012,.143,mass)*support
    # Loose material settles along concave ramps below scarps. Choose
    # the 6–35 m uphill direction from the broad relief, with a smaller
    # contribution from adjacent high points near a bend.
    source = np.maximum((uphill(12)-broad)/12,(uphill(30)-broad)/30)
    escarpment = smooth(.72,1.56,source)
    headwall = smooth(10,29,maximum_filter(broad,9)-broad)
    concave = smooth(-.94,2.64,.5*(uphill(10)+uphill(-10))-broad)
    pocket = smooth(.02,.48,.56*rough+.48*blur(rough,1.12))
    coarse = np.clip(.36*escarpment+.32*headwall+.58*pocket,0,1)
    body = (.10+.75*coarse)*(.23+.77*concave)
    # The fan traced in DSC_3921 has rock lower than the 4 m support grid.
    # Taper its outer boundary across 7–18 m and vary it with the terrain.
    a,b = x-32499,z+1607
    r = np.hypot((.64*a+.768*b)/55,(.768*a-.64*b)/28)
    fan = 1-smooth(.74,1.27,r+.105*(1-rough))
    edge = np.minimum.reduce((i,j,shape[0]-1-j,shape[1]-1-i))
    coverage = smooth(5,19,edge)*smooth(.12,.42,slope)*(1-smooth(.76,1.08,slope))
    # Do not cover the unusual folded rock, its viewing line, or its sand.
    coverage *= smooth(13,32,np.hypot(x-32572.7,z+1422.8))
    # Keep the drivable corridors clear, including their shoulders. This
    # runs offline so terrain tiles give the same result from any direction.
    segments = []
    for source in ('roads','highways'):
        for road in json.loads((ROOT/'src'/(source+'.json')).read_bytes()):
            points = np.asarray(road['points'])
            for a,b in zip(points,points[1:]):
                if min(a[0],b[0])>33448 or max(a[0],b[0])<31832: continue
                if min(a[1],b[1])>40 or max(a[1],b[1])<-4648: continue
                segments.append(np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/2.)+1)))
    lines = cKDTree(np.concatenate(segments))
    dist = lines.query(np.stack((x,z),axis=-1),distance_upper_bound=24)[0]
    coverage *= smooth(8.5,15.,dist)
    density = coverage*np.maximum(body,fan*(.79+.21*pocket))
    size = np.maximum(.68*coarse+.32*pocket,.81*fan)
    print('Mean density %.4f, area > 0.5 %d m2, peak %.3f' % (density.mean(),16*(density>.5).sum(),density.max()))
    for X,Z in [(32499,-1605),(32534,-1576),(32614,-1392),(32897,-2516),(32443,-783)]:
        row,col = int((Z+4608)/4),int((X-31872)/4)
        print(X,Z,'density',round(float(density[row,col]),3),'slope',round(float(slope[row,col]),3))
    # Split the two byte planes for compression. Interpolate on the GPU.
    packed = np.stack((density,size*smooth(.0,.12,density)))
    return zlib.compress(np.rint(63*packed).astype('u1').tobytes(),9)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path,nargs='?',default=ROOT/'public/land/scree.bin')
    data = rockfall()
    parser.parse_args().output.write_bytes(data)
    print('Compressed bytes',len(data))

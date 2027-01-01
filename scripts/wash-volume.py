"""Reconstruct measured cliff normals in 3D along the length of Fish Creek.

Each eight metre brick samples the same inclusive 9x9x9 world grid as its
neighbours. The texture stores confidence-weighted normals and signed relief.
A zero sample means no evidence. No data is extrapolated across an empty
laser shadow, and the DEM remains the sole source of driveable elevations.
"""
import argparse
import json
import time
import zlib
from pathlib import Path
import laspy
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates

root=Path(__file__).resolve().parents[1]
cache=root/'.cache'
origin=np.array([32000,104,-4608])
shape=np.array([176,36,576])
span=8
tile=span+1
roads=json.loads((root/'src/roads.json').read_bytes())
route=np.array(next(r['points'] for r in roads if r['name']=='Fish Creek Wash'))[498:702]
# Continuous sampling along the driving line. Avoid equating a sparse OSM
# vertex with the whole trail, especially through long open stretches.
line=np.concatenate([np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/2))) for a,b in zip(route,route[1:])])
road=cKDTree(line)

def survey():
    # The 50 cm DEM gradients orient the PCA normals out of the ground.
    grids=[]
    for j in range(3):
        buf=zlib.decompress((root/f'public/land/gorge{j}.bin').read_bytes())
        q=np.frombuffer(buf,dtype='u1').reshape(2,-1)
        q=(q[0].astype('uint16')+q[1].astype('uint16')*256).reshape(3073,3073)
        h=q.cumsum(0,dtype='uint16').cumsum(1,dtype='uint16').astype('f4')/16-256
        grids.append(h if j==2 else h[:-1])
    dem=gaussian_filter(np.concatenate(grids),1.25)
    return dem

def extraction(path):
    dest=path.with_suffix('.cliff.npy')
    if dest.exists():return np.load(dest,mmap_mode='r')
    groups=[]
    with laspy.open(path) as las:
        count=las.header.point_count
        for batch in las.chunk_iterator(1_000_000):
            p=np.stack([batch.x-550000,batch.z,3650000-np.asarray(batch.y)],axis=1)
            q=p-origin
            valid=(batch.classification<=2)&(q.min(axis=1)>=0)&((q<span*shape).all(axis=1))
            p=p[valid]
            if len(p)==0:continue
            # At centimetre precision subtract a nearby origin before storing.
            ids=((p[:,0]//4).astype('i4')<<12)+(-p[:,2]//4).astype('i4')
            g,ix=np.unique(ids,return_inverse=True)
            d,_=road.query(np.stack([(g>>12)*4+2,-((g&4095)*4+2)],axis=1))
            groups.append((p[d[ix.ravel()]<100]-origin).astype('f4'))
    result=np.concatenate(groups) if groups else np.empty((0,3),'f4')
    np.save(dest,result)
    print(path.name,'kept',len(result),'of',count,flush=True)
    return result

def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def gradient(dem,p):
    ix=(p[:,0]+128)*2
    iz=p[:,2]*2
    def at(a,b):return map_coordinates(dem,[iz+b,ix+a],mode='nearest',order=1)
    grad=np.stack([at(-2,0)-at(2,0),np.full(len(p),2.),at(0,-2)-at(0,2)],axis=1)
    return grad/np.linalg.norm(grad,axis=1)[:,None]

def estimate(samples,tree,dem,voxels):
    dist,idx=tree.query(voxels,k=22,distance_upper_bound=2.45,workers=5)
    valid=(dist[:,0]<1.95)&(dist[:,5]<2.05)
    out=np.zeros((len(voxels),4),dtype='i1')
    if not np.any(valid):return out
    pt=voxels[valid]
    dist=dist[valid]
    idx=idx[valid]
    # Fit the local surface in 3D. Weight from the closest observation,
    # not the laser's horizontal distance to a top-down pixel.
    d2=dist**2-dist[:,0:1]**2
    w=np.exp(-d2/.87)
    w/=w.sum(axis=1,keepdims=True)
    dif=samples[np.minimum(len(samples)-1,idx)]-pt[:,None,:]
    center=(dif*w[:,:,None]).sum(axis=1)
    delta=dif-center[:,None,:]
    cov=delta.transpose(0,2,1)@(delta*w[:,:,None])
    eig,base=np.linalg.eigh(cov)
    n=base[:,:,0]
    g=gradient(dem,pt)
    dot=(g*n).sum(axis=1)
    n[dot<0]*=-1
    d,_=road.query((pt+origin)[:,[0,2]],workers=3)
    # Confidence accounts for the density and conditioning of each fit.
    confidence=(1-smooth(57,88,d))*(1-smooth(.78,1.95,dist[:,0]))
    confidence*=smooth(.01,.089,eig[:,1])*(1-smooth(.12,.64,eig[:,0]/(eig[:,1]+1e-8)))
    confidence*=smooth(.067,.46,np.abs(dot))*smooth(.05,.31,1-g[:,1])
    offset=(n*center).sum(axis=1)
    out[valid,:3]=np.rint(n*confidence[:,None]*127).astype('i1')
    out[valid,3]=np.rint(np.clip(offset/.95,-1,1)*confidence*127).astype('i1')
    return out

def pack(filelist,dem,chunk,save):
    start=time.time()
    z0=chunk*512
    def section(path):
        data=extraction(path)
        return data[(data[:,2]>=z0-6)&(data[:,2]<z0+518)]
    samples=np.concatenate([section(p) for p in filelist])
    if len(samples)==0:
        raise ValueError('No survey data in section '+str(chunk))
    # Only query voxel centres actually close to the observed 3D surface.
    base=shape*span+1
    def encode(v):return (v[:,2]*base[1]+v[:,1])*base[0]+v[:,0]
    def decode(key):return np.stack([key%base[0],key//base[0]%base[1],key//(base[0]*base[1])],axis=1)
    site=decode(np.unique(encode(np.rint(samples).astype('i4'))))
    site=site[gradient(dem,site)[:,1]<.979]
    neighborhood=np.mgrid[-2:3,-2:3,-2:3].reshape(3,-1).T
    neighborhood=neighborhood[np.sum(neighborhood**2,axis=1)<=9]
    chunks=[]
    for start_k in range(0,len(site),48000):
        around=(site[start_k:start_k+48000,None,:]+neighborhood[None,:,:]).reshape(-1,3)
        chunks.append(np.unique(encode(around)))
    idx=np.unique(np.concatenate(chunks))
    del chunks
    vox=decode(idx)
    inside=(vox.min(axis=1)>=0)&(vox<span*shape).all(axis=1)&(vox[:,2]>=z0)&(vox[:,2]<=z0+512)
    idx=idx[inside]
    del vox
    print('query',len(idx),'grid nodes from',len(samples),'returns',flush=True)
    tree=cKDTree(samples)
    values=np.empty((len(idx),4),dtype='i1')
    for s in range(0,len(idx),24000):
        values[s:s+24000]=estimate(samples,tree,dem,decode(idx[s:s+24000]))
        if s%480000==0:print(s,round(time.time()-start,2),'seconds',flush=True)
    valid=np.any(values!=0,axis=1)
    idx,values=idx[valid],values[valid]
    del tree,dem,samples
    # Write the same measurement into all adjacent bricks sharing a corner.
    pos=decode(idx)
    pages=np.zeros((64,36,176),dtype='<u2')
    for delta in np.ndindex((2,2,2)):
        ix,iy,iz=((pos-delta)//span).T
        pages[(iz-z0//8).clip(0,63),iy.clip(0),ix.clip(0)]=1
    count=int(pages.sum())
    assert count<65535
    pages[pages>0]=np.arange(1,count+1)
    num=28
    layers=(count+num*num-1)//(num*num)
    edge=tile*num
    assert layers<=14, layers
    atlas=np.zeros((layers*tile,edge,edge,4),dtype='i1')
    for delta in np.ndindex((2,2,2)):
        ii=(pos-delta)//span
        v=(ii>=0).all(axis=1)
        for axis,k in enumerate(delta):
            if k:v&=pos[:,axis]%span==0
        v&=(ii[:,2]>=z0//8)&(ii[:,2]<z0//8+64)
        ix,iy,iz=ii[v].T
        p=pages[iz-z0//8,iy,ix].astype('i4')-1
        dx,dy,dz=(pos[v]-ii[v]*span).T
        atlas[(p//num//num)*tile+dz,(p//num%num)*tile+dy,(p%num)*tile+dx]=values[v]
    header=np.array([chunk,layers,num,span,count,len(idx)],dtype='<u4')
    result=zlib.compress(header.tobytes()+pages.tobytes()+(atlas.astype('i2')+128).astype('u1').tobytes(),7)
    save.write_bytes(result)
    print('pack',header,'edge',edge,'size',len(result),'time',round(time.time()-start,2),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=cache/'cliffs')
    parser.add_argument('--chunks',type=int,nargs='+',default=list(range(9)))
    parser.add_argument('--extract-only',action='store_true')
    args=parser.parse_args()
    files=sorted(cache.glob('USGS_LPC_CA_SanDiegoCo_D24_11SNS*.laz'))
    if args.extract_only:
        for path in files:extraction(path)
    else:
        args.output.mkdir(exist_ok=True,parents=True)
        dem=survey()
        for chunk in args.chunks:
            pack(files,dem,chunk,args.output/f'section{chunk}.bin')

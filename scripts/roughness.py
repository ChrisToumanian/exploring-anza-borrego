"""Measure unresolved surface relief in the Fish Creek survey, see calibration.md."""
from pathlib import Path
import json
import zlib
import numpy as np
import laspy
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates

import argparse
from tempfile import TemporaryDirectory
tile='USGS_LPC_CA_SanDiegoCo_D24_11SNS582651'

def prepare(cache,here):
    binary=here/(tile+'-local.npy')
    if not binary.exists():
        # Filter noise and edge buffers. Keep unclassified returns on faces
        # since only using ground class would discard much of the rock.
        with laspy.open(cache/(tile+'.laz')) as src:
            scratch=np.empty((src.header.point_count,5),dtype='f4')
            k=0
            for chunk in src.chunk_iterator(500_000):
                valid=np.isin(chunk.classification,[1,2]) & ~np.asarray(chunk.withheld,dtype=bool)
                n=int(valid.sum())
                scratch[k:k+n]=np.column_stack([chunk.x[valid]-582000.,chunk.y[valid]-3651000.,chunk.z[valid],chunk.classification[valid],chunk.point_source_id[valid]])
                k+=n
        # Sort into 10 m strips for fast bounded-memory spatial queries.
        scratch=scratch[:k]
        key=np.minimum(99,(scratch[:,0]/10).astype(int))
        points=np.lib.format.open_memmap(binary,mode='w+',dtype='f4',shape=scratch.shape)
        order=np.argsort(key,kind='stable')
        for start in range(0,k,500_000):
            take=order[start:start+500_000]
            points[start:start+len(take)]=scratch[take]
        del points,scratch
    return np.load(binary,mmap_mode='r')


def heights(land,name,n):
    b=np.frombuffer(zlib.decompress((land/(name+'.bin')).read_bytes()),'u1')
    q=b.reshape(2,-1).T.copy().view('<u2').reshape(n,n)
    for axis in (0,1):
        np.cumsum(q,axis=axis,dtype=np.uint16,out=q)
    return q.astype(np.float32)/16-256

def dem_tiles(land):
    # Extract the same packed grids and bilinear origin as src/land.js.
    g1=heights(land,'gorge1',3073)[2144:-1,256:2257]
    g2=heights(land,'gorge2',3073)[:1073,256:2257]
    p1=heights(land,'15_-1',2049)[48:1049,1280:-1]
    p2=heights(land,'16_-1',2049)[48:1049,:233]
    return np.vstack((g1,g2))[::-1].copy(),np.hstack((p1,p2))[::-1].copy()

def dot(a,b):
    return np.einsum('...i,...i->...',a,b)

def plane(delta,mask):
    # Three rounds of orthogonal total least squares with bounded influence.
    w=mask.astype(float)
    for iteration in range(3):
        w=w/np.maximum(w.sum(1,keepdims=True),1e-6)
        mu=(w[:,None]@delta)[:,0]
        centered=delta-mu[:,None]
        cov=centered.transpose(0,2,1)@(centered*w[...,None])
        eig,axes=np.linalg.eigh(cov)
        normal=axes[:,:,0]
        normal*=np.where(normal[:,2:]<0,-1,1)
        err=dot(centered,normal[:,None])
        rms=np.sqrt(np.maximum(eig[:,0],0))
        if iteration<2:
            cutoff=np.maximum(.025,1.65*rms)
            w=mask/(1+(err/cutoff[:,None])**2)
    signed=dot(mu,normal)
    valid=(mask.sum(1)>=10)&(eig[:,0]<.36*eig[:,1])&(eig[:,1]>.10*eig[:,2])
    return normal,signed,rms,valid,err

def angle(n,m):
    return np.rad2deg(np.arccos(np.minimum(abs(dot(n,m)),1)))

def anchors(points):
    # One deterministic random return per occupied 7 m cube per strip.
    # Keep processing bounded to 50 m wide strips plus a 5 m border.
    rng=np.random.default_rng(678)
    counts=np.bincount((points[:,0]/10).astype(int))
    offsets=np.r_[0,counts.cumsum()]
    for k in range(0,100,5):
        rows=points[offsets[max(0,k-1)]:offsets[min(100,k+6)]]
        mask=((rows[:,0]>=max(5,10*k))&(rows[:,0]<min(995,10*k+50))&
              (rows[:,1]>5)&(rows[:,1]<995))
        data=rows[mask]
        keys=(data[:,:3]/7).astype('i4')@[501*501,501,1]
        ids=rng.permutation(len(keys))
        take=np.unique(keys[ids],return_index=True)[1]
        core=data[ids[take]]
        tree=cKDTree(rows[:,:3])
        for start in range(0,len(core),160):
            centers=core[start:start+160]
            q=centers[:,:3].astype(float)
            d,idx=tree.query(q,k=768,distance_upper_bound=3.5,workers=3)
            nei=rows[np.minimum(idx,len(rows)-1)]
            yield centers,nei,d
        print('completed strip',k+5,flush=True)

def process(centers,nei,d):
    q=centers[:,:3].astype(float)
    delta=nei[:,:,:3]-q[:,None]
    stats=dict(e=q[:,0],n=q[:,1],z=q[:,2],cls=centers[:,3])
    ref=[]
    for radius,count,tag in ((.8,64,'08'),(1.6,220,'16'),(3.5,768,'35')):
        m=d[:,:count]<radius
        n,shift,rms,ok,err=plane(delta[:,:count],m)
        ref.append((n,shift,rms,ok,err))
        stats['r'+tag]=np.where(ok,rms,np.nan)
        stats['count'+tag]=m.sum(1)
    for i,j,t in [(0,1,'short'),(1,2,'long')]:
        n,shift,_,ok,_=ref[i]
        nb,base,_,okb,_=ref[j]
        both=ok&okb
        stats['angle_'+t]=np.where(both,angle(n,nb),np.nan)
        stats['offset_'+t]=np.where(both,abs(shift*np.sign(dot(n,nb))-base),np.nan)
    n,shift,rms,ok,err=ref[1]
    stats['slope']=np.where(ok,np.rad2deg(np.arccos(np.clip(n[:,2],0,1))),np.nan)
    stats['north']=n[:,1]
    stats['east']=n[:,0]
    return stats


def bilinear(dem,step,x,y):
    xx=np.clip(x/step,0,dem.shape[1]-1.01)
    yy=np.clip(y/step,0,dem.shape[0]-1.01)
    i,j=xx.astype(int),yy.astype(int)
    fx,fy=xx-i,yy-j
    a,b,c,d=dem[j,i],dem[j,i+1],dem[j+1,i],dem[j+1,i+1]
    dx=(b-a)*(1-fy)+(d-c)*fy
    dy=(c-a)*(1-fx)+(d-b)*fx
    return a+(c-a)*fy+dx*fx,dx/step,dy/step

def project(dem,step,xyz,normal):
    # Intersect the DEM along the local scan normal. Reject undercuts and
    # grazing rays. The linearized vertical-error approximation can be very
    # misleading close to a sharp step, hence solve the bilinear surface.
    x,y,z=xyz.T
    nx,ny,nz=normal.T
    t=np.zeros_like(z)
    for _ in range(4):
        h,dx,dy=bilinear(dem,step,x+nx*t,y+ny*t)
        err=h-z-nz*t
        deriv=nz-dx*nx-dy*ny
        t+=np.clip(err/np.maximum(.35,deriv),-1.5,1.5)
    ok=(deriv>.48*np.sqrt(1+dx*dx+dy*dy))&(abs(err)<.015)&(abs(t)<2.5)
    return t,ok

def evaluate(centers,nei,d,dems):
    q=centers[:,:3].astype(float)
    delta=nei[:,:160,:3]-q[:,None]
    use=d[:,:160]<1.6
    row,col=np.nonzero(use)
    P=nei[row,col,:3].astype(float)
    short=plane(delta[:,:64],d[:,:64]<.8)
    middle=plane(delta,use)
    N=middle[0]
    stats={}
    for dem,step,key in zip(dems,(.5,1.,2.),('fine','mid','coarse')):
        t,matched=project(dem,step,P,N[row])
        support=use.copy()
        support[row,col]=matched
        diff=np.zeros(use.shape)
        diff[row,col]=np.where(matched,t,0)
        deformed=delta+diff[:,:,None]*N[:,None,:]
        stats[key+'_abs']=np.where(support[:,0],abs(diff[:,0]),np.nan)
        # Use the exact same return locations to fit both actual and rendered
        # surfaces, then compare normals and remove each local affine trend.
        for clip,radius,tag in ((64,.8,'08'),(160,1.6,'16')):
            mask=support[:,:clip]&(d[:,:clip]<radius)
            pn,ps,pr,good,pe=plane(delta[:,:clip],mask)
            dn,ds,dr,dok,de=plane(deformed[:,:clip],mask)
            reliable=(mask.sum(1)>=.8*(d[:,:clip]<radius).sum(1))&good&dok
            # Residual signal projected onto both normals. Remove gross
            # local trend by fitting original and DEM patch separately.
            err=pe-de*np.sign(dot(pn,dn))[:,None]
            # A robust RMS with 2.5 sigma soft winsorization, bounded by
            # a centimetre scale to avoid instability after quantization.
            wt=mask
            for _ in range(3):
                rms=np.sqrt((wt*err**2).sum(1)/np.maximum(wt.sum(1),1))
                wt=mask/(1+(err/np.maximum(.025,1.65*rms[:,None]))**2)
            for stat,value in zip(('raw','dem','error','angle'),(pr,dr,rms,angle(pn,dn))):
                stats[key+'_'+stat+tag]=np.where(reliable,value,np.nan)
    return stats


def collect(centers,nei,d):
    q=centers[:,:3].astype(float)
    delta=nei[:,:,:3]-q[:,None]
    n,_,_,ok,_=plane(delta[:,:220],d[:,:220]<1.6)
    idx=ok&(n[:,2]<np.cos(np.deg2rad(35)))
    n=n[idx]
    slope=np.rad2deg(np.arccos(n[:,2]))
    delta=delta[idx]
    d=d[idx]
    # The residual height axis is normal to the broadest fitted plane.
    normal,_,rms,good,_=plane(delta,d<3.5)
    good&=(angle(n,normal)<25)&((d<3.5).sum(1)>70)&(rms<.45)
    slope,normal,delta,d=slope[good],normal[good],delta[good],d[good]
    along=np.cross([0.,0.,1.],normal)
    along/=np.linalg.norm(along,axis=1)[:,None]
    up=np.cross(normal,along)
    # Independently sample up-slope and cross-slope pairs. Keep pairs
    # within 22.5 degrees of the selected direction in the tangent plane.
    x=abs(dot(delta,along[:,None]))
    y=abs(dot(delta,up[:,None]))
    h=abs(dot(delta,normal[:,None]))
    dist=np.sqrt(x*x+y*y)
    selected=(d<3.5)&(dist<3.25)&(dist>.25)&(np.minimum(x,y)<.38268*dist)
    i,j=np.nonzero(selected)
    # Restrict the main signal to pairs from one flight line; scan-to-scan
    # offsets can produce false geometric structure at small separations.
    same=nei[idx][good][i,j,4]==centers[idx][good][i,4]
    return np.column_stack([slope[i],dist[i,j],h[i,j],(y[i,j]>x[i,j]),same])


def median(data):
    return float(np.round(np.nanmedian(data),6))

def summarize(a,lags,dems):
    slope=a['slope']
    flat=(slope<4)&(a['z']<150)
    baseline=round(median(a['r08'][flat]),3)
    results=dict(tile=tile,anchors=len(slope),valid=int(np.isfinite(slope).sum()),
                 low_wash_sample=int(flat.sum()),low_wash_floor_m=baseline,
                 bands=[],directional_lags=[])
    for low in range(0,90,10):
        high=low+10
        m=(slope>=low)&(slope<high)
        row=dict(slope_min_deg=low,slope_max_deg=high,patch_count=int(m.sum()))
        for t in ('08','16','35'):
            row['rms'+t+'_m']=median(a['r'+t][m])
            row['samples'+t]=int(np.isfinite(a['r'+t][m]).sum())
        for t in ('short','long'):
            row[t+'_angle_deg']=median(a['angle_'+t][m])
            row[t+'_offset_m']=median(a['offset_'+t][m])
        results['bands'].append(row)
    for key,dem,step in zip(('fine','mid','coarse'),dems,(.5,1.,2.)):
        def at(dx,dy):
            return map_coordinates(dem,[(a['n']+dy)/step,(a['e']+dx)/step],order=1)
        gradient=np.hypot(at(step,0)-at(-step,0),at(0,step)-at(0,-step))/(2*step)
        gridSlope=np.rad2deg(np.arctan(gradient))
        for row in results['bands']:
            lo,hi=row['slope_min_deg'],row['slope_max_deg']
            m=(slope>=lo)&(slope<hi)
            g=(gridSlope>=lo)&(gridSlope<hi)
            info=row[key]=dict(grid_m=step)
            for radius in ('08','16'):
                raw,rendered=[a[key+'_'+v+radius] for v in ('raw','dem')]
                # Estimate an uncorrelated amplitude budget, distinct from
                # the actual pointwise scan-minus-DEM residual.
                budget=np.sqrt(np.maximum(0,raw**2-rendered**2-baseline**2))
                info[radius]=dict(
                    matched=int(np.isfinite(raw[m]).sum()),
                    laser_rms_m=median(raw[m]),
                    grid_rms_m=median(rendered[m]),
                    detrended_residual_m=median(a[key+'_error'+radius][m]),
                    angle_deg=median(a[key+'_angle'+radius][m]),
                    remaining_by_scan_slope_m=median(budget[m]),
                    remaining_by_grid_slope_m=median(budget[g]))
    # The largest lag is limited to the local fit window. Same-flight
    # point pairs only. Values flattening over a single bin are insufficient
    # evidence of geological periodicity.
    slope,dist,h,up,same=lags.T
    for lo,hi in [(35,50),(50,65),(65,90.001)]:
        for orient in (0,1):
            mask=(slope>=lo)&(slope<hi)&(up==orient)&(same==1)
            lag=((dist[mask]-.25)*4).astype(int)
            height=h[mask]
            results['directional_lags'].append(dict(
                slope_min_deg=lo,slope_max_deg=min(90,hi),
                direction='upslope' if orient else 'across',samples=int(mask.sum()),
                lag_centers_m=(.375+.25*np.arange(12)).tolist(),
                median_abs_delta_m=[median(height[lag==i]) for i in range(12)]))
    return results

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,default=Path('.cache'))
    parser.add_argument('--land',type=Path,default=Path('public/land'))
    parser.add_argument('--out',type=Path,default=Path('.cache/roughness.json'))
    options=parser.parse_args()
    options.out.parent.mkdir(parents=True,exist_ok=True)
    fine,mid=dem_tiles(options.land)
    dems=fine,mid,mid[::2,::2].copy()
    batches=[]
    lags=[]
    with TemporaryDirectory(dir=options.out.parent) as tmp:
        points=prepare(options.cache,Path(tmp))
        count=len(points)
        try:
            for args in anchors(points):
                batches.append({**process(*args),**evaluate(*args,dems)})
                lags.append(collect(*args))
        finally:
            del points
    data={k:np.concatenate([batch[k] for batch in batches]) for k in batches[0]}
    result=summarize(data,np.vstack(lags),dems)
    result['returns']=count
    options.out.write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print(f"Wrote {options.out} with {result['valid']} fitted patches")

if __name__=='__main__':
    main()

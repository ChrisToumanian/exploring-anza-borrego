"""Reconstruct the wall laterally to retain overhangs lost from a DEM."""
import sys
from pathlib import Path
import laspy
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter,median_filter

# Profile of a northeast-facing cliff in local metres. In contrast to a top-down
# DEM we want all returns on the face, including unclassified returns.
def samples(path):
    points=[]
    with laspy.open(path) as las:
        for chunk in las.chunk_iterator(800_000):
            dx=chunk.x-582572.7
            dz=3651422.8-np.asarray(chunk.y)
            x=np.cos(.652)*dx-np.sin(.652)*dz
            z=np.sin(.652)*dx+np.cos(.652)*dz
            y=chunk.z-131.3
            valid=(np.abs(z)<22)&(y>.56)&(y<22)&(x>-9)&(x<5)&(chunk.classification<=2)
            points.append(np.array([z[valid],y[valid],x[valid]]).T)
    pts=np.concatenate(points)
    tree=cKDTree(pts[:,:2])
    dist,idx=tree.query(pts[:,:2],k=8)
    med=np.median(pts[idx,2],axis=1)
    ok=np.abs(pts[:,2]-med)<1.05
    print(len(pts),'returns,',ok.sum(),'on the wall')
    return pts[ok]

def lateral(pts):
    # Increasing Z runs from right to left in the photograph.
    y,z=np.mgrid[0:20:201j,-18:18:361j]
    query=np.stack([z,np.maximum(y,1.25)],axis=-1)
    uv=pts[:,:2]
    dist,idx=cKDTree(uv).query(query,k=5)
    wall=LinearNDInterpolator(uv,pts[:,2])(query)
    fallback=np.median(pts[idx,2],axis=2)
    weight=np.clip((dist[:,:,0]-.55)/1.68,0,1)
    wall=np.where(np.isnan(wall),fallback,wall*(1-weight)+weight*fallback)
    wall=gaussian_filter(median_filter(wall,3),1.45)
    return wall

if __name__=='__main__':
    data=lateral(samples(sys.argv[1]))
    np.rint(1000*data).astype('<i2').tofile(Path('.cache/wall-depth.bin'))

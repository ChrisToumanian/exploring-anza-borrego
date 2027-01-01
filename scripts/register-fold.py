"""Relate the wider 2024 face to the 2016 stereo reconstruction.

The projective transform handles most of the change in view. Local offsets
account for parallax where the two camera positions disagreed. Only geometric
coordinates enter this step. Texture packing is separate.
"""
from pathlib import Path
import json
import sys
import cv2 as cv
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

cv.setRNGSeed(9)

def points(file):
    img=cv.imread(file,cv.IMREAD_REDUCED_GRAYSCALE_2)
    kp,d=cv.SIFT_create(nfeatures=35000,contrastThreshold=.012).detectAndCompute(img,None)
    return np.asarray([p.pt for p in kp])*1250/img.shape[1], d

def register(wide, anchor, relief):
    x,a=points(wide)
    y,b=points(anchor)
    matches=cv.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=100)).knnMatch(a,b,k=2)
    pairs=[(m.queryIdx,m.trainIdx) for m,n in matches if m.distance<n.distance*.79]
    left,right=np.transpose(pairs)
    X=x[left]
    Y=y[right]
    H,_=cv.findHomography(X,Y,cv.USAC_MAGSAC,16.0)
    def project(x):
        q=np.c_[x,np.ones(len(x))]@H.T
        return q[:,:2]/q[:,2:3]
    res=Y-project(X)
    good=np.linalg.norm(res,axis=1)<65
    assert good.sum()>200
    X,res=X[good],res[good]
    print(len(X),'observations within 65 pixels of the plane')
    # Filter stray matches with the neighbouring displacements.
    d,i=cKDTree(X).query(X,k=9)
    keep=np.linalg.norm(res-np.median(res[i],axis=1),axis=1)<16
    X,res=X[keep],res[keep]
    rows,cols=241,401
    y,x=np.mgrid[0:750:complex(rows),0:1250:complex(cols)]
    query=np.column_stack([x.ravel(),y.ravel()])
    d,i=cKDTree(X).query(query,k=14)
    w=1/(14**2+d*d)
    shift=np.sum(w[...,None]*res[i],axis=1)/w.sum(axis=1)[:,None]
    uv=(project(query)+shift)/[1250,1250*2/3]
    edge=np.minimum(uv,1-uv)
    weight=np.clip(edge.min(axis=1)/.099,0,1)
    weight=weight*weight*(3-2*weight)
    grid=relief['height'],relief['width']
    def sample(key):
        pos=(uv[:,::-1]*(np.asarray(grid)-1)).T
        return map_coordinates(np.asarray(relief[key]).reshape(grid),pos,order=1,mode='nearest')
    amount=weight*(.33+.67*sample('confidence'))
    return dict(width=cols,height=rows,meters=np.round(16*sample('data')*amount,4).tolist(),
                weight=np.round(amount,3).tolist())

if __name__=='__main__':
    result=register(sys.argv[1], sys.argv[2], json.loads(Path(sys.argv[3]).read_text()))
    Path('.cache/registered.json').write_text(json.dumps(result,separators=(',',':')))

"""Estimate the 2016 Split Mountain relief from 24 mm Canon EOS 6D photos.

Run with a directory containing IMG_7965.CR2 through IMG_7968.CR2
  python scripts/anticline-stereo.py "path/to/2016 originals" --output relief.json
Tested using opencv-python 5.1, Pillow 13, scipy 1.18 and numpy 2.6.

No texture brightness, assumed strata shape or existing terrain contributes to
the displacement. Scale is relative. For a facade spanning 16 m, multiply
data by 16 for signed metres along the outward wall normal. Distances refer to
the fitted plane through the full width of the anchor image, IMG_7968.CR2.
Indices run from the top left, row-major, with the corners at pixel centers
(0,0) and (width-1,height-1). UVs refer to the uncropped original image.

The ground is masked by a hand-traced footline. Values below that line are
extended from the last rock sample. Confidence measures proximity to matched
features only. It goes to zero on the ground and in unsupported areas, mostly
at the upper right. It is not a statistical error bound. Relief omits overall
tilt, and a single-valued depth map cannot describe occluded surfaces.
"""
from pathlib import Path
import argparse
import json
import re
import cv2 as cv
import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, median_filter
from scipy.optimize import least_squares
from scipy.spatial import cKDTree

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="Folder containing the four CR2 originals")
parser.add_argument("--output", type=Path, default=Path("relief.json"))
args = parser.parse_args()
SRC = args.source

cv.setNumThreads(5)
cv.setRNGSeed(186)
def image(n):
    raw=SRC/f'IMG_79{n}.CR2'
    c=Image.open(raw)
    assert c.getexif().get_ifd(34665)[37386]==24 and c.size==(5472,3648)
    b=raw.read_bytes()
    for x in re.finditer(b'\xff\xd8\xff',b):
        end=b.find(b'\xff\xd9',x.start())
        if end-x.start()<500000:continue
        im=cv.imdecode(np.frombuffer(b[x.start():end+2],np.uint8),cv.IMREAD_REDUCED_GRAYSCALE_2)
        if im is not None and im.shape==(1824,2736): return im
    raise RuntimeError(raw)

def features(n):
    img=image(n)
    k,d=cv.SIFT_create(nfeatures=36000,contrastThreshold=.013).detectAndCompute(img,None)
    p=np.array([i.pt for i in k],float)
    return p,np.sqrt(d/(np.sum(d,axis=1,keepdims=True)+.001))

def match_pairs():
    pairs={}
    p,d=features(68)
    for n in (65,66,67):
        q,e=features(n)
        m=cv.FlannBasedMatcher(dict(algorithm=1,trees=4),dict(checks=40)).knnMatch(d,e,k=2)
        a,b=np.array([(i.queryIdx,i.trainIdx) for i,j in m if i.distance<.74*j.distance]).T
        l,r=p[a],q[b]
        H,M=cv.findHomography(l,r,cv.USAC_MAGSAC,3)
        err=np.linalg.norm(cv.perspectiveTransform(l[None,:,:],H)[0]-r,axis=1)
        F,M=cv.findFundamentalMat(l,r,cv.USAC_MAGSAC,1.5,.999,20000)
        pairs[n]=l,r
        print('View',n,'ratio-test matches',len(l),'fundamental inliers',M.sum(),
              'median departure from planar motion (px)',round(np.median(err),2))
    return pairs

K=np.array([[1824.,0.,1368],[0.,1824.,912],[0.,0.,1.]])
def undistort(p,k=-.12,j=.06):
    return cv.undistortPoints(p,K,np.array([k,j,0.,0.])).reshape(-1,2)
def h(p):
    return np.column_stack([p,np.ones(len(p))])


def cross(v):
    x,y,z=v
    return np.array([[0,-z,y],[z,0,-x],[-y,x,0]])

def setup(n):
    l,r=pairs[n]
    a,b=undistort(l),undistort(r)
    E,m=cv.findEssentialMat(a,b,np.eye(3),cv.RANSAC,.999,1.4/1824)
    c,R,t,m=cv.recoverPose(E,a,b,np.eye(3),mask=m)
    C=(-R.T@t).ravel()
    assert c>500
    return [*cv.Rodrigues(R)[0].ravel(),*C[1:]/C[0]],(l,r)

def decode(params):
    R=cv.Rodrigues(params[:3])[0]
    return R,-R@np.array([1.,*params[3:]])

def rays(l,r,pose,lens):
    R,t=decode(pose)
    E=cross(t)@R
    a,b=undistort(l,*lens),undistort(r,*lens)
    line=h(a)@E.T
    residual=(line*h(b)).sum(axis=1)/np.linalg.norm(line[:,:2],axis=1)*1824
    return a,b,R,t,residual

def fit_all():
    views=[67,66,65]
    setups=[setup(n) for n in views]
    poses,observations=zip(*setups)
    params=np.array([-.12,.06,*np.ravel(poses)])
    def residuals(p):
        return [rays(l,r,pose,p[:2])[-1] for pose,(l,r) in zip(p[2:].reshape(-1,5),observations)]
    for limit in (3.,1.3):
        mask=[abs(r)<limit for r in residuals(params)]
        def error(p):
            return np.concatenate([r[m] for r,m in zip(residuals(p),mask)])
        sol=least_squares(error,params,method='lm',ftol=1e-6)
        params=sol.x
        print('Fit k1,k2',params[:2],'error px',np.std(sol.fun))
    output=[]
    for n,pose,(l,r) in zip(views,params[2:].reshape(-1,5),observations):
        a,b,R,t,res=rays(l,r,pose,params[:2])
        X=cv.triangulatePoints(np.eye(3,4),np.column_stack((R,t)),a.T,b.T)
        Z=X[2]/X[3]
        valid=(abs(res)<1.0)&(Z>1)&(Z<6)
        print(n,'count',sum(valid),'camera',-R.T@t,'median',np.median(Z[valid]))
        output.append((l[valid],a[valid],Z[valid]))
    l0,a0,d0=output[0]
    tree=cKDTree(l0)
    for l,a,d in output[1:]:
        dist,idx=tree.query(l)
        common=dist<.2
        scale=d0[idx[common]]/d[common]
        d*=np.median(scale)
        print('common features',sum(common),'ratio scatter %',np.percentile(abs(scale/np.median(scale)-1)*100,[50,95]))
    l,a,d=[np.concatenate(group) for group in zip(*output)]
    return dict(l=l,a=a,d=d,k=params[:2])


pairs=match_pairs()
cv.setRNGSeed(186)
p=fit_all()
uv=p['l']/[2736,1824];rays3=h(p['a']);d=p['d']
def foot(x):
    # Mask out foreground floor and stop just above the toe.
    return np.interp(x,[0,.19,.29,.59,.79,.85,1],[.715,.765,.81,.84,.82,.79,.78])

good=(uv[:,1]<foot(uv[:,0]))&(d>2.98)&(d<5.6)
uv,rays3,d=uv[good],rays3[good],d[good]
data=uv*[1,2/3]
# Reject isolated depth outliers independently of epipolar residuals.
tree=cKDTree(data)
dist,ind=tree.query(data,k=15)
local=d[ind]
median=np.median(local,axis=1)
mad=np.median(abs(local-median[:,None]),axis=1)
good=(abs(d-median)<.105+4*mad)
uv,rays3,d,data=uv[good],rays3[good],d[good],data[good]
# One weighted vote per populated coarse cell to balance feature density.
cell=(uv*[50,34]).astype(int);cell=cell[:,1]*50+cell[:,0]
w=np.bincount(cell)[cell]**(-.5)
n=np.linalg.lstsq(rays3*w[:,None],w/d,rcond=None)[0]
xyz=rays3*d[:,None]
R=h(undistort(np.array([[0.,912.],[2736.,912.]]),*p['k']))
edges=R/(R@n)[:,None]
width=np.linalg.norm(edges[1]-edges[0])
relief=(1-xyz@n)/(np.linalg.norm(n)*width)
print('depth samples',len(d),'plane normal',n/np.linalg.norm(n),'width',width,'data range',np.percentile(16*relief,[0,1,10,50,90,99,100]))
# Combine duplicate matches before interpolation.
data,j=np.unique(data,axis=0,return_inverse=True)
j=j.ravel()
relief=np.bincount(j,relief)/np.bincount(j)
cols,rows=241,161
v,u=np.mgrid[0:1:complex(rows),0:1:complex(cols)]
query=np.stack([u,np.minimum(v,foot(u))*2/3],axis=-1)
dist,idx=cKDTree(data).query(query,k=7)
nearest=dist[:,:,0]
interp=LinearNDInterpolator(data,relief)(query)
local=np.median(relief[idx],axis=-1)
interp=np.where(np.isfinite(interp),interp,local)
# Outside well-observed regions use nearest measured patch, taper to plane.
mix=np.clip((nearest-.015)/.045,0,1)
blend=interp*(1-mix)+local*mix
confidence=np.clip((.070-nearest)/.055,0,1)
confidence[v>foot(u)]=0
grid=gaussian_filter(median_filter(blend,size=3),sigma=1.1)
grid*=gaussian_filter(np.clip((.18-nearest)/.10,0,1),sigma=2.0)
out=dict(width=cols,height=rows,units="image_width",positive="toward_camera",origin="top_left",data=np.round(grid,6).ravel().tolist(),confidence=np.round(confidence,3).ravel().tolist())
args.output.write_text(json.dumps(out,separators=(',',':')))
print('grid 16m range',np.percentile(grid*16,[0,1,5,50,95,99,100]))
print('confidence',np.mean(confidence[v<=foot(u)]))

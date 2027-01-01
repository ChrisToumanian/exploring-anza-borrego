"""Measure exposed rock edges near the Fish Creek start from D24 and the local archive."""
import argparse
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
POSES = {
    3918: (32612.04,133.78,-1391.54,353.15,1.,14.37,495.06),
    3921: (32614.106,133.622,-1392.599,341.227,1.738,13.880,507.51),
    3922: (32614.189,133.633,-1392.487,348.047,2.355,14.883,404.01),
}


def camera(n):
    x,y,z,a,r,t,f = POSES[n]
    a,r,t = np.radians([a,r,t])
    forward = [np.sin(a)*np.cos(t),np.sin(t),-np.cos(a)*np.cos(t)]
    right = np.array([np.cos(a),0.,np.sin(a)])
    up = np.cross(right,forward)
    axes = np.array([right*np.cos(r)+up*np.sin(r),up*np.cos(r)-right*np.sin(r),forward])
    return np.array([x,y,z]),axes,f


def project(p,n=3918):
    eye,axes,f = camera(n)
    d = (p-eye)@axes.T
    return d[:,:2]/d[:,2:]*[f,-f]+[300,200],d[:,2]


def rays(uv,n=3918):
    eye,axes,f = camera(n)
    return np.column_stack(((uv-[300,200])/[f,-f],np.ones(len(uv))))@axes


def survey():
    path = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.cliff.npy'
    if not path.exists():
        import laspy
        pieces = []
        with laspy.open(path.with_name(path.name.replace('.cliff.npy','.laz'))) as source:
            for scan in source.chunk_iterator(400000):
                keep = ((scan.x>582588)&(scan.x<582644)&(scan.y>3651398)&
                        (scan.y<3651488)&(scan.z>131)&(scan.z<181)&(scan.classification<=2))
                pieces.append(np.column_stack((scan.x[keep]-550000,scan.z[keep],
                                               3650000-np.asarray(scan.y[keep]))))
        return np.concatenate(pieces)
    p = np.load(path,mmap_mode='r')
    mask = (p[:,0]>588)&(p[:,0]<644)&(p[:,2]>3120)&(p[:,2]<3210)&(p[:,1]>27)&(p[:,1]<77)
    return p[mask]+[32000,104,-4608]


def depth_map(uv,d):
    # A local front envelope rejects ridge returns farther along the same ray.
    tree = cKDTree(uv)
    def at(q):
        r,id = tree.query(q,k=32)
        z = d[id]
        selected = np.where(r<np.maximum(5.,1.2*r[:,[4]]),z,np.inf)
        front = selected.min(axis=1)
        nearest = (z-front[:,None])<1.65
        weight = np.exp(-.5*(r/4.)**2)*nearest
        return (weight*z).sum(1)/weight.sum(1),r[:,0]
    return at

def trace(coords,depth):
    # Hand traces in a 900 x 1500 view of the 3918 rectangle
    # (260,75) through (410,325) at the reference 600 x 400 scale.
    q = np.array(coords)/6.+[260.,75.]
    d,r = depth(q)
    return camera(3918)[0]+rays(q)*d[:,None]


BEDS = {
    'cap': [(55,197),(121,176),(192,178),(240,171),(290,172),(333,175)],
    'upper lip': [(38,385),(82,355),(150,320),(211,312),(281,307)],
    'overhang': [(46,520),(100,495),(160,461),(221,445),(268,438)],
    'sill': [(173,541),(230,529),(304,519),(376,500),(463,495)],
    'lens': [(73,688),(154,661),(233,656),(326,646),(435,617)],
    'lens R': [(509,662),(588,633),(681,602)],
    'seam': [(179,798),(282,769),(351,749),(433,729)],
    'seam R': [(504,733),(581,699),(677,664)],
    'red top': [(312,873),(397,849),(476,824),(563,804),(650,781),(713,765)],
    'red base': [(155,1002),(268,980),(354,970),(454,944),(568,920),(655,907),(728,898)],
    'lower': [(36,1116),(124,1094),(206,1070),(315,1048),(420,1038)],
    'grey': [(57,1228),(158,1208),(275,1186),(349,1167),(454,1141),(533,1112),(687,1086),(782,1067)],
    'plates': [(57,1335),(168,1305),(275,1282),(420,1249),(575,1198),(708,1169)],
    'toe': [(102,1426),(195,1421),(265,1418),(360,1401),(480,1371)],
}
JOINTS = {
    'cap': [(312,230),(311,277)],
    'upper': [(278,336),(277,389),(285,436)],
    'upper R': [(503,365),(514,410),(526,449)],
    'left': [(192,660),(183,722),(185,787)],
    'left 2': [(281,646),(264,687),(251,741),(232,780)],
    'main': [(516,614),(488,716),(484,768),(470,857),(452,942)],
    'red mid': [(565,806),(553,850),(562,881),(550,916)],
    'red R': [(684,799),(680,828),(656,891),(658,908)],
    'right': [(721,601),(720,679)],
}


def views(folder,n):
    import cv2
    cv2.setNumThreads(2)
    # Subsample to half resolution then restrict SIFT to the exposed tower.
    image = cv2.imread(str(folder/f'DSC_{n}.JPG'),cv2.IMREAD_REDUCED_COLOR_2)
    scale = image.shape[1]/600.
    bounds = {3918:(245,430),3921:(330,545),3922:(275,462)}[n]
    x0,x1 = [int(x*scale) for x in bounds]
    gray = cv2.cvtColor(image[:int(330*scale),x0:x1],cv2.COLOR_BGR2GRAY)
    key,desc = cv2.SIFT_create(18000,contrastThreshold=.017).detectAndCompute(gray,None)
    pixels = (np.array([k.pt for k in key])+[x0,0])/scale
    return image,pixels,desc


def stereo(a,b,n):
    import cv2
    cv2.setRNGSeed(371)
    matcher = cv2.FlannBasedMatcher(dict(algorithm=1,trees=6),dict(checks=80))
    pairs = matcher.knnMatch(a[2],b[2],k=2)
    ids = np.array([(p.queryIdx,p.trainIdx) for p,q in pairs if p.distance<.65*q.distance])
    u,v = a[1][ids[:,0]],b[1][ids[:,1]]
    ray1,ray2 = rays(u),rays(v,n)
    eye1,eye2 = camera(3918)[0],camera(n)[0]
    normal = np.cross(ray1,ray2)
    dep = np.sum(np.cross(eye2-eye1,ray2)*normal,axis=1)/np.sum(normal**2,axis=1)
    world = eye1+ray1*dep[:,None]
    error = np.linalg.norm(project(world,n)[0]-v,axis=1)
    keep = (error<.42)&(dep>38)&(dep<68)&(u[:,0]>263)&(u[:,0]<412)&(u[:,1]>80)&(u[:,1]<318)
    return u[keep],dep[keep],error[keep]


def plane(points):
    from scipy.optimize import least_squares
    q = np.concatenate([line-line.mean(0) for line in points])
    def err(ab):
        return (q[:,1]-q[:,[0,2]]@ab)
    ab = least_squares(err,[.14,.0],loss='soft_l1',f_scale=.10).x
    return ab,np.percentile(abs(err(ab)),[50,90])


def calibrated(u,dep,depth):
    dlaser,nearest=depth(u)
    use = (u[:,0]>290)&(u[:,0]<400)&(u[:,1]>185)&(u[:,1]<300)&(nearest<4.)
    bias=np.median((dep[use]-dlaser[use])*(55./dep[use])**2)
    dep=dep-bias*(dep/55.)**2
    tie=cKDTree(u)
    def depths(q):
        r,ix=tie.query(q,k=20)
        return np.median(dep[ix],axis=1),r[:,0]
    print('calibrate',round(bias,3),use.sum(),'resid',np.percentile(abs(dep[use]-dlaser[use]),[50,90]).round(2))
    return depths


def phase(p):
    return p[...,1]-.15*(p[...,0]-32605.)-.02*(p[...,2]+1445.)


PATCHES = {
    'cap brick': (227,135,313,166),
    'under cap': (205,199,280,255),
    'lip': (165,325,260,409),
    'buff': (270,630,426,741),
    'red slab': (573,821,643,895),
    'lower': (148,1084,341,1151),
    'plates': (156,1286,378,1378),
}

def material(images,depth):
    for name,(x0,y0,x1,y1) in PATCHES.items():
        x,y = np.meshgrid(np.linspace(x0,x1,24),np.linspace(y0,y1,18))
        points = trace(np.column_stack((x.ravel(),y.ravel())),depth)
        stats = []
        for n,image in images.items():
            uv,_ = project(points,n)
            i,j = np.rint(uv*image.shape[1]/600.).astype(int).T
            stats.append(np.median(image[j,i,::-1],axis=0).round().astype(int))
        print(name,'median sRGB',np.array(stats).ravel())


def thin_beds(image,depth):
    from scipy.signal import find_peaks
    from scipy.ndimage import gaussian_filter1d
    # Local dark troughs in 3918. Subtract the slowly varying face tone,
    # then use stereo to estimate vertical scale from the ends of each scan.
    grey = np.mean(image,axis=2)
    scale = image.shape[1]/600.
    for name,(x0,y0,x1,y1) in {
        'fine toe': (142,1290,287,1450),
        'lower': (375,1135,490,1285),
        'red partings': (523,596,672,702),
        'buff seams': (293,590,413,680),
    }.items():
        spaces = []
        for x in np.arange(x0,x1,6):
            segment = [[x,y0],[x,y1]]
            h = phase(trace(segment,depth))
            q = np.rint((np.array(segment)/6.+[260.,75.])*scale).astype(int)
            i = q[0,0]
            signal = grey[q[0,1]:q[1,1],i-1:i+2].mean(1)
            trough = gaussian_filter1d(signal,9)-gaussian_filter1d(signal,.9)
            idx = find_peaks(trough,prominence=9,distance=4)[0]
            spaces.extend(np.diff(idx)*abs(h[1]-h[0])/len(signal))
        if spaces:
            print(name,len(spaces),'gap p25/50/75, m',np.percentile(spaces,[25,50,75]).round(3))


def recess(depth,laser):
    # Typical face distance by X at fixed heights. Positive Z faces the
    # camera. Compare stereo Z with the local high Z percentile in D24.
    px,py = np.meshgrid(np.arange(280.,387.,.8),np.arange(85.,246.,.8))
    uv = np.column_stack((px.ravel(),py.ravel()))
    d,r = depth(uv)
    cloud = camera(3918)[0]+rays(uv)*d[:,None]
    x,y,z = cloud.T

    print('Cleft: Z+1445 m by X, from X32606 to X32615')
    a,b,c = laser.T
    for level in (145.,149.,151.,153.,155.,157.,159.):
        row = (abs(y-level)<.45)&(r<=3.5)
        pairs = []
        for xx in np.arange(32606.,32616.,1.):
            sel = row & (abs(x-xx)<.5)
            src = (abs(b-level)<.55)&(abs(a-xx)<.55)&(c<-1434.)&(c>-1457.)
            pairs.append([np.median(z[sel]) if sel.any() else np.nan,
                          np.percentile(c[src],85) if src.any() else np.nan])
        for label,values in zip(('photo','D24'),np.array(pairs).T):
            print(level,label,np.round(values+1445,2))


def fit(label,depth,subset):
    ab,residual = plane([trace(BEDS[k],depth) for k in subset])
    print(label,len(subset),'lines: dY/dX,dY/dZ',ab.round(3),
          'absolute residual p50/90 m',residual.round(3))
    return ab


def run(folder):
    p = survey()
    uv,d = project(p)
    u,v = uv.T
    mask = (u>218)&(u<485)&(v>50)&(v<335)&(d>34)&(d<83)
    depth = depth_map(uv[mask],d[mask])
    keys = list(BEDS)[1:]  # exclude the interrupted cap from plane fitting
    fit('D24 lower wall',depth,keys[5:])
    source = views(folder,3918)
    images = {3918:source[0]}
    pairs = []
    for n in (3921,3922):
        target = views(folder,n)
        images[n] = target[0]
        u,dep,err = stereo(source,target,n)
        print(n,len(u),'matches, median reprojection error px',round(np.median(err),3))
        pairs.append(calibrated(u,dep,depth))
        fit(n,pairs[-1],keys)

    def fused(q):
        d1,r1 = pairs[0](q)
        d2,r2 = pairs[1](q)
        return (d1+d2)*.5,(r1+r2)*.5

    fit('Paired',fused,keys)
    jack = [plane([trace(BEDS[k],fused) for k in keys if k!=i])[0] for i in keys]
    print('Leave-one-trace-out slope range',np.round([np.min(jack,0),np.max(jack,0)],3))
    for name,coords in BEDS.items():
        xyz = trace(coords,fused)
        print(name,'phase m',round(np.median(phase(xyz)),2),xyz[0].round(2),xyz[-1].round(2))
    for name,coords in JOINTS.items():
        xyz = trace(coords,fused)
        print('joint',name,xyz[0].round(2),xyz[-1].round(2))
    recess(fused,p)
    material(images,fused)
    thin_beds(source[0],fused)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('photos',type=Path,help='folder containing DSC_3918, 3921 and 3922 JPGs')
    run(parser.parse_args().photos)

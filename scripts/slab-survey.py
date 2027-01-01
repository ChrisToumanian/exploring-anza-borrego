"""Measure the fallen slab opposite the fold using local D24 and three camera poses."""
import argparse
import json
from pathlib import Path
import runpy

import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
TOWER = runpy.run_path(str(ROOT/'scripts/tower-check.py'))
ORIGIN = np.array([32601.,-1427.5])
# Right along the exposed side, then toward the camera, in XZ.
AXES = np.array([[.96,-.28],[.28,.96]])
FRAMES = (3918,3921,3922)

# Hand marks in crops of 3000 x 2000 previews. Each row identifies one
# landmark across the three frames, not three independent features.
MARKS = np.array([
    [[165,243],[125,231],[142,217]],  # left foot
    [[201,190],[157,179],[169,174]],
    [[235,178],[192,165],[200,163]],
    [[258,162],[215,149],[218,151]],
    [[310,157],[267,145],[260,146]],
    [[357,132],[313,119],[302,130]],  # deep split at upper edge
    [[369,104],[324,93],[310,110]],
    [[396,93], [353,83], [331,99]],   # rounded top
    [[416,104],[370,91],[349,108]],
    [[485,232],[443,226],[404,216]],  # right foot
    [[423,227],[375,212],[353,207]],
])/5+np.array([[145,288],[228,288],[181,268]])


def cloud():
    # The cache, where available, uses scene XYZ then classification and
    # point-source ID. Retain multiple returns for comparison with single hits.
    def select(x,z):
        return (x > 32590) & (x < 32606) & (z > -1434) & (z < -1422)

    cache = ROOT/'.cache/tower-full.npy'
    if cache.exists():
        q = np.load(cache, mmap_mode='r')
        return q[select(q[:,0],q[:,2])]

    import laspy
    blocks = []
    path = ROOT/'.cache/USGS_LPC_CA_SanDiegoCo_D24_11SNS582651.laz'
    with laspy.open(path) as source:
        for part in source.chunk_iterator(500000):
            x, z = np.asarray(part.x)-550000, 3650000-np.asarray(part.y)
            ok = select(x,z)
            blocks.append(np.column_stack([x[ok],part.z[ok],z[ok],part.classification[ok],
                                           part.point_source_id[ok],part.intensity[ok],
                                           part.number_of_returns[ok]]))
    return np.concatenate(blocks)


def local(xyz):
    u,d = ((xyz[:,[0,2]]-ORIGIN) @ AXES.T).T
    return np.column_stack([u,d,xyz[:,1]])


def plane(label, rows):
    design = np.c_[rows[:,:2],np.ones(len(rows))]
    abc = np.linalg.lstsq(design,rows[:,2],rcond=None)[0]
    residual = abs(rows[:,2]-design@abc)
    print(label,len(rows),'Y = a*u + b*d + c',abc.round(3),
          'median abs error',round(np.median(residual),3))


def road_distance(xz):
    roads = json.loads((ROOT/'src/roads.json').read_bytes())
    route = np.array(next(r['points'] for r in roads if r['name'] == 'Fish Creek Wash'))
    a,b = route[:-1],route[1:]
    delta = b-a
    lengths = np.maximum(1.e-10,np.sum(delta**2,axis=1))
    t = np.sum((xz[:,None,:]-a)*delta,axis=2)/lengths
    near = a+np.clip(t,0.,1.)[:,:,None]*delta
    distance = np.linalg.norm(near-xz[:,None,:],axis=2)
    i,j = np.unravel_index(np.argmin(distance),distance.shape)
    print('From XZ',xz[i].round(2),'to road',near[i,j].round(2),round(distance[i,j],2),'m')


def survey():
    q = cloud()
    dem = TOWER['terrain']()
    y = map_coordinates(dem,[(q[:,2]+3072)*2,(q[:,0]-31872)*2],order=1)
    extra = q[:,1]-y
    along, depth, _ = local(q).T
    for limit in (.60,.90):
        left = q[(along < -3) & (depth > -3.1) & (depth < 2.5) & (extra > limit)]
        print('Low western platform above',limit,'m',len(left),'returns',
              np.unique(left[:,4],return_counts=True)[1],'by strip')
        print('  Bounds XYZ',left[:,:3].min(0).round(2),left[:,:3].max(0).round(2),
              'peak',left[left[:,1].argmax(),:3].round(2))
        road_distance(left[:,[0,2]])
    for limit in (1.46,1.20):
        p = q[extra > limit]
        repeated = np.zeros(len(p),bool)
        print('Above grid',limit,'m',len(p),'returns',int((p[:,3]==1).sum()),'class 1',
              int((p[:,6]==1).sum()),'single')
        for strip in np.unique(p[:,4]):
            use = p[:,4] == strip
            repeated[use] = cKDTree(p[~use,:3]).query(p[use,:3])[0] < .4
            print('  Strip',int(strip),use.sum(),'peak Y',p[use,1].max().round(2))
        print('  Repeated within 40 cm',repeated.sum())
    hi = p[p[:,1].argmax(),:3]
    print('Peak XYZ',hi.round(2),'maximum excess above grid',round(max(extra),3))
    print('Peak u,d,Y',local(hi[None])[0].round(3))
    road_distance(ORIGIN[None])
    road_distance(p[:,[0,2]])
    stations = local(p)
    u,d = stations[:,:2].T
    print('u,d,Y bounds',stations.min(0).round(3),stations.max(0).round(3))
    plane('Back',stations[(u < .1) & (d < -.6)])
    plane('Top',stations[(u < .05) & (d > -.5) & (d < .85)])
    plane('Front',stations[(u > -2) & (u < .2) & (d > .9)])
    print('Station u, min/max d, highest Y within 20 cm')
    for pos in np.arange(-2.5,1.76,.25):
        use = abs(u-pos) < .2
        if use.any():
            print(f'{pos:+.2f} {d[use].min():+.2f} {d[use].max():+.2f} {p[use,1].max():.2f}')
    core = (extra > .90) & (along > -3)
    print('Main mass above .90 m',core.sum(),'returns',
          q[core,:3].min(0).round(2),q[core,:3].max(0).round(2))
    print('  u,d,Y bounds',local(q[core]).min(0).round(2),local(q[core]).max(0).round(2))
    road_distance(q[core][:,[0,2]])
    return hi


def photos(peak):
    # Orthogonal least squares intersection of the three viewing rays.
    lhs = np.zeros((len(MARKS),3,3))
    rhs = np.zeros((len(MARKS),3,1))
    projections = []
    for i,n in enumerate(FRAMES):
        eye,a,r,t,f = TOWER['VIEWS'][n][:5]
        eye = eye+TOWER['ALIGNMENT']
        projections.append(TOWER['camera'](eye,a,r,t,f))
        a,r,t = np.radians([a,r,t])
        forward = [np.sin(a)*np.cos(t),np.sin(t),-np.cos(a)*np.cos(t)]
        right = np.array([np.cos(a),0,np.sin(a)])
        up = np.cross(right,forward)
        axes = np.array([right*np.cos(r)+up*np.sin(r),up*np.cos(r)-right*np.sin(r),forward])
        rays = np.c_[(MARKS[:,i]-[300,200])/[f,-f],np.ones(len(MARKS))] @ axes
        rays /= np.linalg.norm(rays,axis=1)[:,None]
        normal = np.eye(3)-rays[:,:,None]*rays[:,None,:]
        lhs += normal
        rhs += normal @ eye[:,None]
    p = np.linalg.solve(lhs,rhs).squeeze(2)
    errors = np.array([np.linalg.norm(project(p)-MARKS[:,i],axis=1)
                       for i,project in enumerate(projections)])
    print('Photo mark XYZ estimates',p.round(2),sep='\n')
    print('Tie error p50/p90 px',np.percentile(errors,[50,90]).round(2))
    print('Foot-to-foot plan distance',round(np.linalg.norm((p[9]-p[0])[[0,2]]),2),
          'crest rise above left foot',round(p[7,1]-p[0,1],2))
    for i,project in enumerate(projections):
        print(FRAMES[i],'D24 peak',project(peak).round(1),'marked top',MARKS[7,i])
    # Five representative cuts from DSC_3917. Crop origin (2065,1281)
    # in the upright 4200 x 2800 preview.
    cuts = np.array([[154,530,280,717],[258,483,411,694],[467,409,611,607],
                     [542,402,714,628],[671,329,905,637]])
    print('Seam angles from image vertical',
          np.degrees(np.arctan2(cuts[:,2]-cuts[:,0],cuts[:,3]-cuts[:,1])).round(1))
    # Across the grain in the 4200px preview. Approximate field of view
    # from a 70mm full-frame equivalent focal length and nominal distance.
    scale = 36/(4200*70/36)
    print('Projected width m, flange',np.round(np.array([170,205])*scale,2),
          'dark seam',np.round(np.array([12,23])*scale,2))


def check_runtime():
    """Compare vertical residuals on the actual triangles used for contact."""
    import subprocess
    q = cloud()
    base = map_coordinates(TOWER['terrain'](),[(q[:,2]+3072)*2,(q[:,0]-31872)*2],order=1)
    u,d,_ = local(q).T
    extra = q[:,1]-base
    command = """
        import {slabSurface} from './src/slab.js'
        import {readFileSync} from 'node:fs'
        const {heightAt}=slabSurface()
        const points=JSON.parse(readFileSync(0,'utf8'))
        console.log(JSON.stringify(points.map(([x,y,z])=>heightAt(x,z)-y)))
    """
    for title,mask in [('Main',extra>1.2),('Companion',(u< -3)&(d> -3.1)&(d<2.5)&(extra>.60))]:
        result = subprocess.run(['node','--input-type=module','-e',command],cwd=ROOT,
            input=json.dumps(q[mask,:3].tolist()),capture_output=True,check=True,text=True)
        diff = np.array(json.loads(result.stdout),dtype=float)
        assert np.isfinite(diff).all()
        print(title,len(diff),'absolute vertical residuals p50, p90 (m)',
              np.percentile(abs(diff),[50,90]).round(3))


def colours(path):
    from PIL import Image, ImageOps
    # Offset and rectangle centres in the resized, upright images.
    for n,w,origin,patches in [
        (3917,4200,(2065,1281),[(437,535,40,75),(821,282,50,40),(825,479,45,28)]),
        (3918,3000,(725,1440),[(313,207,45,42),(409,119,11,11),(418,164,22,18)])
    ]:
        with Image.open(path/f'DSC_{n}.JPG') as image:
            im = ImageOps.exif_transpose(image)
            im.thumbnail((w,w))
            for x,y,width,h in patches:
                i,j = x+origin[0],y+origin[1]
                chip = im.crop((i-width//2,j-h//2,i+width//2,j+h//2))
                print(n,x,y,'median RGB',np.median(np.asarray(chip),axis=(0,1)))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--colours',type=Path,help='Optional folder containing the two local JPEGs')
    parser.add_argument('--check-runtime',action='store_true',help='Compare the game mesh to D24')
    args = parser.parse_args()
    photos(survey())
    if args.check_runtime:
        check_runtime()
    if args.colours:
        colours(args.colours)

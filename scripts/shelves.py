"""Recover detached upper returns that a single-height DEM cannot retain."""
import argparse
from pathlib import Path
import zlib
import json
import struct

import numpy as np
import laspy
import fast_simplification
from strata import side_field, side_samples, vertex_cover, restore_planes
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt, grey_closing
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.cache'
route=np.array(next(t['points'] for t in json.loads((ROOT/'src/roads.json').read_bytes()) if t['name']=='Fish Creek Wash'))[498:702]
road=cKDTree(np.concatenate([np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/2))) for a,b in zip(route,route[1:])]))

def ground(path):
    out=path.with_suffix('.shelf.npy')
    if out.exists():
        return np.load(out,mmap_mode='r')
    pieces=[]
    with laspy.open(path) as las:
        for part in las.chunk_iterator(800000):
            valid=part.classification==2
            pts=np.column_stack((part.x[valid]-550000,part.z[valid],3650000-np.asarray(part.y[valid])))
            x,y,z=pts.T
            good=(x>=31920)&(x<33360)&(z>-4576)&(z<-32)
            pts=pts[good]
            if not len(pts):continue
            # Filter in coarse bins, retaining centimetres in local space.
            key=((pts[:,0]//4).astype('i4')<<12)+(-pts[:,2]//4).astype('i4')
            cells,inv=np.unique(key,return_inverse=True)
            dist=road.query(np.stack([(cells>>12)*4+2,-((cells&4095)*4+2)],axis=1))[0]
            pieces.append(pts[dist[inv.ravel()]<87])
    pts=np.concatenate(pieces) if pieces else np.empty((0,3))
    np.save(out,pts)
    return pts

def pairs(p):
    if not len(p):return np.empty((0,4))
    ix=cKDTree(p[:,[0,2]]).query_pairs(.20,output_type='ndarray')
    h0,h1=p[ix[:,0],1],p[ix[:,1],1]
    ok=np.abs(h1-h0)>=6.
    ids=ix[ok]
    top,low=np.where((h1[ok]>h0[ok])[:,None],ids[:,::-1],ids).T
    return np.column_stack((p[top],p[low,1]))

def clusters(points):
    q=points*[1,.31,1,.23]
    tree=cKDTree(q)
    graph=tree.sparse_distance_matrix(tree,1.37,output_type='coo_matrix')
    count,labels=connected_components(graph,directed=False)
    for label in range(count):
        group=points[labels==label]
        if len(group)<17:continue
        if np.linalg.norm(np.ptp(group[:,[0,2]],axis=0))<2.0:continue
        yield group

def sources():
    paths=sorted(CACHE.glob('USGS_LPC_CA_SanDiegoCo_D24_11SNS*.laz'))
    if len(paths)!=8:raise ValueError('Run cloud-download.py first')
    matches=[]
    for file in paths:
        dest=file.with_suffix('.pairs.npy')
        if not dest.exists():np.save(dest,pairs(ground(file)))
        subset=np.load(dest)
        matches.append(subset)
        print(file.stem[-6:],len(subset),flush=True)
    return paths,sorted(clusters(np.concatenate(matches)),key=lambda g:float(g[:,2].mean()))

def grid():
    layers=[]
    for index in range(3):
        raw=zlib.decompress((ROOT/f'public/land/gorge{index}.bin').read_bytes())
        a,b=np.frombuffer(raw,'u1').reshape(2,3073,3073)
        h=(a+b.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2').astype('f4')/16-256
        layers.append(h if index==2 else h[:-1])
    dem=np.vstack(layers)
    return dem

def sampler(dem):
    return lambda x,z:map_coordinates(dem,[(z+4608)*2,(x-31872)*2],order=1,mode='nearest')

def smooth(a,b,x):
    f=np.clip((x-a)/(b-a),0,1)
    return f*f*(3-2*f)

def carve(dem,group,points):
    # Only resolve the lower surface where several nearby returns see the
    # wash. The second, perched ledge has a sloping lower tier, excluded here.
    ref=np.median(group[:,3])
    if np.ptp(group[:,3])>3.0 or ref>140:return []
    lower=points[(points[:,1]>ref-1)&(points[:,1]<ref+1.02)]
    if len(lower)<20:return []
    lo,hi=group.min(axis=0),group.max(axis=0)
    axis=lambda a,b:np.arange(np.floor(a-5),np.ceil(b+5),.5)
    x,z=np.meshgrid(axis(lo[0],hi[0]),axis(lo[2],hi[2]))
    plan=np.stack([x,z],axis=2)
    d,i=cKDTree(lower[:,[0,2]]).query(plan,k=8)
    w=np.exp(-3.5*(d**2-d[:,:,:1]**2))
    h=(w*lower[i,1]).sum(2)/w.sum(2)
    support=gaussian_filter(.62*d[:,:,0]+.38*d[:,:,3],.82)
    # Isolated gaps between flight strips leave false peaks surrounded
    # by wash on all sides. Close only those narrow gaps inside the support.
    support=-grey_closing(-support,footprint=np.add.outer(np.arange(-3,4)**2,np.arange(-3,4)**2)<=9,mode='nearest')
    reach=gaussian_filter(cKDTree(group[:,[0,2]]).query(plan)[0],.9)
    change=(1.-smooth(.51,1.36,support))*(1.-smooth(2.0,4.1,reach))
    row=((z+4608)*2).astype(int)
    col=((x-31872)*2).astype(int)
    old=dem[row,col]
    # Reduce remnants from the top interpolating down across the wash.
    # Preserve centimetre-scale variation on the original exposed ground.
    proposed=np.minimum(old,h+.10)
    replace=old-change*(old-proposed)*smooth(.04,.25,old-proposed)
    use=(old-replace)>.02
    packed=np.rint(replace[use]*64).astype('<u2')
    dem[row[use],col[use]]=packed/64
    return list(zip(col[use],row[use]-6144,packed))

def shelter(solid,x,y,z,origin,step):
    # A small volume per shelf measures how much of the upper hemisphere
    # is blocked by the part that projects out beyond the height grid.
    # Cast from each cell through the volume. Use equal solid-angle bands
    # to avoid a singular shadow extending vertically down from the rim.
    side=96
    spacing=.4375
    local=(np.arange(side)+.5-side/2)*spacing
    pos=[(local+offset-base)/step for offset,base in zip(origin,(x,y,z))]
    ix=np.meshgrid(*pos,indexing='ij',sparse=False)
    rock=map_coordinates(solid,ix,order=1,mode='constant',cval=-2.)>0.
    return sky_coverage(rock, local)


def sky_coverage(rock, local):
    side=len(local)
    cover=np.zeros(rock.shape,'f4')
    east=np.zeros_like(cover)
    south=np.zeros_like(cover)
    for i in range(48):
        angle=i*2.39996323
        rise=(i+.5)/48
        radius=np.sqrt(1.-rise**2)
        ray=np.array([np.cos(angle)*radius,rise,np.sin(angle)*radius])
        blocked=np.zeros_like(rock)
        for shift in np.unique(np.rint(np.arange(1.,28.,.84)[:,None]*ray).astype(int),axis=0):
            src=tuple(slice(max(0,j),min(side,side+j)) for j in shift)
            dst=tuple(slice(max(0,-j),min(side,side-j)) for j in shift)
            np.logical_or(blocked[dst],rock[src],out=blocked[dst])
        cover+=blocked
        east+=blocked*np.float32(ray[0])
        south+=blocked*np.float32(ray[2])
    span=side*(local[1]-local[0])/42.
    taper=1.-smooth(16.*span,20.*span,np.abs(local))
    # Store the first horizontal moment of blocked directions as well
    # as the fraction. A vertical face receives light from the outside
    # and should not be dark because of solid rock behind it.
    scale=taper[:,None,None]*taper[None,:,None]*taper[None,None,:]/48
    result=np.zeros((side,side,side,4),'u1')
    for i,a in enumerate((cover,east,south)):
        v=gaussian_filter(a,.96)*scale
        result[:,:,:,i]=np.rint(v*127 if not i else 128+v*384).clip(0,255)
    return result.transpose(2,1,0,3).tobytes()

def ledge(paths,group,dem,*,side=None,lighting=True):
    # Each group has two independently observed heights at approximately
    # the same horizontal location. Extend upper observations sideways only
    # where neighboring returns actually support this second sheet.
    step=1/12
    scale=.125/step
    lo=group.min(axis=0)
    hi=group.max(axis=0)
    samples=[]
    for path in paths:
        cloud=ground(path)
        near=(cloud[:,0]>lo[0]-7)&(cloud[:,0]<hi[0]+7)&(cloud[:,2]>lo[2]-7)&(cloud[:,2]<hi[2]+7)
        samples.append(cloud[near])
    points=np.concatenate(samples)
    local=dem.copy()
    changes=carve(local,group,points)
    surface=sampler(local)
    evidence=cKDTree(group[:,[0,2]])
    dist,id=evidence.query(points[:,[0,2]])
    good=((dist<6.5)&(points[:,1]>group[id,1]-2.7)&(points[:,1]<group[id,1]+5.))
    upper=points[good]
    axis=lambda a,b:np.arange(np.floor(a),np.ceil(b)+step,step)
    xx,zz=axis(lo[0]-5,hi[0]+5),axis(lo[2]-5,hi[2]+5)
    x,z=np.meshgrid(xx,zz,indexing='ij')
    plan=np.stack([x,z],axis=2)
    d,k=evidence.query(plan,k=8)
    weights=np.exp(-1.6*(d**2-d[:,:,:1]**2))
    floor=(weights*group[k,3]).sum(2)/weights.sum(2)
    # Robust local upper quantile suppresses points striking the exposed
    # side below the lip. Avoid extrapolating a plane past its support.
    cloud=cKDTree(upper[:,[0,2]])
    delta,idx=cloud.query(plan,k=13)
    y=upper[idx,1]
    median=np.median(y,axis=2)
    w=np.exp(-5*(delta**2-delta[:,:,:1]**2))*smooth(-1.,-.14,y-median[:,:,None])
    top=(w*y).sum(2)/w.sum(2)
    top=gaussian_filter(top,1.05*scale)
    # Signed distance across the rim. The shell closes beneath the
    # observed surface. Its hidden underside is inferred, never promoted
    # to a vehicle elevation sample.
    inside=gaussian_filter((delta[:,:,0]<.285).astype('f4'),2.15*scale)>.49
    groundY=surface(x,z)
    # Connect the lip to the rock behind it. Occlusion often leaves a
    # strip up to 2 metres wide with neither upper nor lower side hits.
    # Closing the plan together with the cliff mass prevents a thin,
    # unattached curtain of rock where the underside rolls back.
    inside|=groundY>floor+4.
    pad=int(18*scale)
    padded=np.pad(inside,pad,mode='edge')
    closed=distance_transform_edt(distance_transform_edt(~padded)*step<=1.65)*step>1.65
    inside=closed[pad:-pad,pad:-pad]
    margin=(distance_transform_edt(inside)-distance_transform_edt(~inside))*step
    margin=gaussian_filter(margin,1.25*scale)
    reach=gaussian_filter(d[:,:,0],1.65*scale)
    # Do not taper the roof below shelf-side observations outside the
    # narrow band of paired ground returns. Relax only the downward taper.
    if side is None:side=side_samples(paths,group)
    if len(side):
        near=cKDTree(side[:,[0,2]]).query(plan)[0]
        reach-=np.maximum(0.,reach-1.12-1.24*near)*(1.-smooth(3.14,4.48,reach))
    sink=smooth(1.3,4.3,reach)
    top-=sink*np.maximum(0.,top-groundY+.63)
    yy=axis(np.min(floor)+1.5,np.max(top)+.6)
    solid=side_field(side,group,x,z,yy,floor,top,groundY,margin,reach,step)
    if np.max(solid)<=0:return
    vertices,faces,_,_=marching_cubes(solid,0.,spacing=(step,step,step),allow_degenerate=False)
    v=vertices.astype('f8')+np.array([xx[0],yy[0],zz[0]])
    # The marching cubes library orders the faces inward for this sign.
    tri=v[faces]
    if np.mean(np.einsum('ij,ij->i',np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),tri.mean(1)-v.mean(0)))<0:
        faces=faces[:,::-1]
    # Cull triangles buried more than 1.35 m under the base terrain. Retain
    # a generous overlap so the geometry remains sealed at clipmap changes.
    buried=v[:,1]+1.35<surface(v[:,0],v[:,2])
    # A long simplified edge can cross an oblique recess even if its
    # endpoints are fully buried. Leave a horizontal safety margin too.
    for dx,dz in ((.22,0.),(-.22,0.),(0.,.22),(0.,-.22)):
        buried &= v[:,1]+.45<surface(v[:,0]+dx,v[:,2]+dz)
    faces=faces[~np.all(buried[faces],axis=1)]
    if len(faces)==0:return
    # Remove islands without a substantial attachment to the terrain.
    a,b=faces.ravel(),faces[:,[1,2,0]].ravel()
    graph=coo_matrix((np.ones(len(a)),(a,b)),shape=(len(v),len(v)))
    count,ids=connected_components(graph,directed=False)
    attachment=v[:,1]+.30<surface(v[:,0],v[:,2])
    keep=(np.bincount(ids)>100)&(np.bincount(ids,weights=attachment)>50)
    faces=faces[keep[ids[faces[:,0]]]]
    if len(faces)==0:return
    selected,indices=np.unique(faces,return_inverse=True)
    # Reduce the uniform lattice on gently curved or planar regions.
    # The camera tests actual triangles, including the larger planar ones.
    offset=v[selected].mean(0)
    reduced,f=fast_simplification.simplify(v[selected]-offset,indices.reshape(-1,3).astype('i4'),target_reduction=.743)
    ix=((reduced+offset)[:,[0,2]]-[xx[0],zz[0]])/step
    depth=map_coordinates(top,ix.T,order=1,mode='nearest')-(reduced+offset)[:,1]
    reduced=restore_planes(reduced,f,depth)
    if not lighting:
        return reduced+offset,f,changes,b'',np.zeros(len(reduced),'u1')
    center=np.round((reduced+offset).mean(0))
    extra=np.minimum(solid,yy[None,:,None]-groundY[:,None,:])
    shade=shelter(extra,xx[0],yy[0],zz[0],center,step)
    contact=vertex_cover(solid,[xx[0],yy[0],zz[0]],step,reduced+offset,f)
    print('near occlusion',np.percentile(contact,[1,50,90,99]),flush=True)
    return reduced+offset,f,changes,shade,contact

def encode(v,f,contact,*,center=None,units=1000):
    # Local offsets, at millimetre precision or 2 mm for tall faces.
    if center is None:center=np.round(v.mean(axis=0)).astype('<i4')
    q=np.rint((v-center)*units)
    if np.max(abs(q))>32767 or len(q)>=65536:raise ValueError('split shelf')
    # Weld vertices that coincide at millimetre precision. Distinct
    # normals at one position can pull a tiny crack open in the vertex
    # shader even when the undisplaced geometry looks closed.
    q,weld=np.unique(q,axis=0,return_inverse=True)
    weld=weld.ravel()
    contact=np.rint(np.bincount(weld,weights=contact)/np.bincount(weld)).astype('u1')
    f=weld[f]
    # Remove degenerate faces and both sides of a vanishing sliver.
    a,b,c=q[f].transpose(1,0,2)
    f=f[np.any(np.cross(b-a,c-a)!=0,axis=1)]
    _,ids,counts=np.unique(np.sort(f,axis=1),axis=0,return_inverse=True,return_counts=True)
    f=f[counts[ids.ravel()]==1]
    return struct.pack('<3iII',*center,len(q),len(f))+q.astype('<i2').tobytes()+f.astype('<u2').tobytes(),contact

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=CACHE/'shelves.bin')
    args=parser.parse_args()
    paths,groups=sources()
    dem=grid()
    blocks=[]
    edits=[]
    for j,g in enumerate(groups):
        if len(g)<60:continue
        mesh=ledge(paths,g,dem)
        if mesh is None:continue
        vertices,faces,changes,shade,contact=mesh
        print('floor',len(changes),'median,range',np.median(g[:,3]),np.ptp(g[:,3]))
        edits.extend(changes)
        print('mesh',j,len(g),len(vertices),len(faces),vertices.min(0).round(1),vertices.max(0).round(1))
        body,contact=encode(vertices,faces,contact)
        blocks.append(body+shade+contact.tobytes())
    body=struct.pack('<III',5,len(blocks),len(edits))+np.asarray(edits,dtype='<u2').tobytes()+b''.join(blocks)
    args.output.write_bytes(zlib.compress(body,9))
    print(args.output,args.output.stat().st_size)

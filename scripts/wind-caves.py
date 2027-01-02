"""Build the Wind Caves shell from D24 heights, laser returns and field notes.
Usage from the game root: python scripts/wind-caves.py
"""
from pathlib import Path
import struct
import zlib
import numpy as np
import laspy
import fast_simplification
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes

root = Path(__file__).resolve().parents[1]
cache = root / '.cache'
# Local UTM frame. Columns advance east, rows south, heights are absolute.
x0, z0, y0 = 32866, -663, 205
width, depth, height = 82, 68, 29
step = .10
grid = lambda start, length, dx: start + np.arange(round(length/dx)+1, dtype='f')*dx

def terrain():
    b = zlib.decompress((root/'public/land/gorge2.bin').read_bytes())
    a, b = np.frombuffer(b, 'u1').reshape(2,3073,3073)
    h = (a+b.astype('u2')*256).cumsum(0,dtype='u2').cumsum(1,dtype='u2')
    i,j = 2*(x0-31872),2*(z0+1536)
    return h[j:j+2*depth+1,i:i+2*width+1].astype('f')/16-256

def observations():
    tile = cache/'USGS_LPC_CA_SanDiegoCo_D24_11SNS582650.laz'
    path = cache/'wind-caves-xyz.npy'
    if not path.exists():
        pieces = []
        with laspy.open(tile) as f:
            for las in f.chunk_iterator(600000):
                x = np.asarray(las.x)-550000-x0
                z = 3650000-np.asarray(las.y)-z0
                ok = ((x>=0)&(x<=width)&(z>=0)&(z<=depth)&
                      (las.withheld==0)&(las.classification<=2))
                pieces.append(np.column_stack((x[ok],las.z[ok],z[ok])))
        np.save(path,np.vstack(pieces))
    return np.load(path).T

def ramp(lo,hi,x):
    k = np.clip((x-lo)/(hi-lo),0,1)
    return k*k*(3-2*k)

def footprint(x,z):
    # Individual fins, with gravel between them. Positive on the rock.
    mask = np.full(x.shape,-20.,dtype='f')
    for a,b,w,l,skew in [
        (876,-631,5.7,15.2,.06),(889,-627,8.3,14,.24),
        (900,-640,7.2,14.2,.24),(902,-624,5.3,11,.23),
        (913,-642,6.1,13.6,.24),(916,-630,10.7,15,.18),
        (916,-617,6.2,8.8,.44),(921,-609,3.3,6,.1),
        (935,-637,7.8,21,-.21),(932,-616,6.1,10,-.1)]:
        s = z-b
        d = np.hypot((x-32000-a-s*skew)/w,s/l)
        mask = np.maximum(mask,min(l,w)*(1-d))
    return mask

def shell():
    dem = terrain()
    z,x = np.meshgrid(grid(z0,depth,step),grid(x0,width,step),indexing='ij')
    # Keep local x in centimetre precision before adding the scene origin.
    I,J = np.indices(x.shape,dtype='f')
    base = nd.map_coordinates(dem,[I*.2,J*.2],order=1)
    px,h,pz = observations()
    idx = (np.rint(pz/step).astype(int),np.rint(px/step).astype(int))
    print(len(px),'local returns',flush=True)
    # Prefer the outside envelope at a ledge. A little overlap beyond an
    # observed lip is needed to keep a continuous skin above the lower bed.
    samples = np.full_like(x,-500.)
    np.maximum.at(samples,idx,h)
    collar = nd.maximum_filter(samples,size=5)
    local = nd.gaussian_filter(np.where(collar>0,collar,base),1.8)
    roof = base+np.clip((local-.08-base)*.77,-.12,1.45)
    roof = nd.gaussian_filter(roof,1.9)
    mask = footprint(x,z)
    # Feather the perimeter down through the unmodified ground. In the
    # interior the new shell takes over and the old heightfield is buried.
    roof -= np.maximum(0,.86-mask)**2*.88
    floor = nd.minimum_filter(base, size=83)
    floor = nd.gaussian_filter(floor,7)
    floor = np.minimum(floor-.8,roof-2.9)
    floor = np.maximum(floor,base-8)
    under = base+(floor-base)*ramp(-.25,1.28,mask)
    changes = np.minimum(dem,under[::5,::5])
    y = grid(y0,height,step)
    # Signed field, positive inside. Filtering in XYZ rounds a sandstone
    # shoulder without turning upright faces back into ramps.
    field = np.empty((*x.shape,len(y)),dtype='f')
    for j,h in enumerate(y):
        field[:,:,j] = np.minimum(roof-h,mask+.9)
    np.clip(field,-.68,.68,out=field)
    nd.gaussian_filter(field,(3.4,3.4,3.4),output=field)
    return field,changes

# Photo estimates. Local X omits 32000 m for readability. Each
# component has an XYZ centre, three half spans and optional xz skew and
# vertical cant along Z. Joined components open onto a common room.
def carve(field,a,b,c,w,h,l,skew=0,dip=0):
    center = np.array([c-z0,a+32000-x0,b-y0])
    reach = np.array([l,w+abs(skew)*l,h+abs(dip)*l])*1.12+.43
    slices = tuple(slice(i,j) for i,j in zip(
        np.maximum(0,np.floor((center-reach)/step).astype(int)),
        np.minimum(field.shape,np.ceil((center+reach)/step).astype(int))))
    area = field[slices]
    z,x,y = [np.arange(s.start,s.stop,dtype='f')*step-q for s,q in zip(slices,center)]
    z,x,y = z[:,None,None],x[None,:,None],y[None,None,:]
    u = x-skew*z
    v = y-dip*z
    warp = .043*np.sin(u*3.3+z*1.4+b)+.043*np.sin(z*4.1+u*1.1+c)
    # Asymmetric, weathered underside and a flatter, sand-worn sill.
    t = (v+warp*np.minimum(h,.72))/h
    r = np.sqrt((u/w)**2+(z/l)**2+t*t*(1-.2*np.clip(t,-1,1)))
    cut = (r-1)*min(w,h,l)
    k = min(.228,h*.51)
    area[:] = np.minimum(area,cut)-np.maximum(0,k-np.abs(area-cut))**2/(4*k)


def openings(field):
    # DSC_3856–3861. A pierced hood. The thin central pier separates a
    # taller side window from a rising, two-lobed opening to the west.
    holes = [
        (913.5,223.46,-646.95,2.4,1.34,2.06,.19),
        (913.02,223.51,-649.22,1.19,1.06,2.6,.26),
        (910.72,223.21,-647.56,2.5,.82,1.07,.15,.24),
        (911.06,223.86,-646.78,2.67,.926,.966,.15,.15),
        (915.79,223.69,-646.2,2.07,.87,1.62,.18,-.16),
        (910,222.14,-645.39,1.54,.255,.28),
        (909,222.78,-643.25,1.68,.30,.21,0,-.29),
        (908.91,222.81,-642.4,1.46,.46,.48),
        # DSC_1054/3848 and DSC_3864. Long, shallow upper ledge above
        # the pocked apron. A separate skew opening below its right end.
        (909.69,223.10,-634.5,3.92,.858,2.3,-.41,-.14),
        (909.2,222.86,-632.14,3.53,.56,1.67,-.39,-.09),
        (909.37,221.11,-623.07,2.67,1.03,1.21,.18,.29),
        (910.69,221.39,-622.05,2.02,.76,1.30,-.4),
        (905,220.1,-636.43,2.66,.7,1.78,.29),
        (903.18,219.82,-634.2,2.97,.51,1.32,.14),
        (902.8,219.29,-628.23,2.14,.64,1.88,.31),
        (903.29,219.38,-626.16,2.09,.48,.92,.21),
        (906.8,219.51,-624.84,2.45,.49,1.30,.65),
        # Reverse of the fin, cleft at its north end and tapering arch.
        (921.8,224.31,-634.16,3.25,1.31,2.13,.12,-.14),
        (923.65,224.07,-632.04,2.16,1.21,1.42,.16),
        (922.20,223.61,-627.18,3.15,1.07,2.52,.17,-.27),
        (923.88,222.38,-624.25,2.47,.68,1.07),
        (920.4,225.39,-638.64,1.1,.56,2.94,.76),
        (913.5,221.04,-614.86,2.4,.87,1.52,.17),
        (922.63,220.93,-604.91,1.49,.69,1.78,-.17),
        # IMG_0046–0050 and DSC_3871. A deep chamber with a low, wide
        # mouth and a sill above the gravel. It looks across the wash.
        (897.88,218.31,-642.19,2.76,1.14,2.21,.26),
        (895.98,218.31,-642.98,2.57,.766,2.16,.46,.074),
        (899.81,218.08,-643.46,1.41,.76,1.83,.3),
        (896.87,217.80,-648.32,2.21,.52,1.22,.22,.14),
        (897.78,216.22,-638.60,2.13,.49,2.24,.2),
        (897.79,217.72,-637.12,1.58,.45,.69,.17),
        (899.93,217.49,-634.5,2.34,.67,1.29,.65,.16),
        (901.01,216.74,-630.35,1.62,.69,1.52,.07),
        # West bank of the gully and the lower caves by the approach.
        (894.1,217.45,-631.62,2.88,1.09,2.08,.19),
        (892.67,217.49,-633.76,2.19,.73,1.41,.39,-.38),
        (895.1,216.57,-625.35,2.73,.74,2.68,.25),
        (896.34,216.74,-622.49,1.52,.56,1.45),
        (885.19,217.03,-627.14,2.86,.82,1.82,.28),
        (885.16,215.81,-625.39,3.24,.57,2.15,.36),
        (886.04,215.95,-621.67,2.94,.73,1.92,.25),
        (883.46,215.67,-631.24,1.89,.42,1.83,.04),
        (875.29,212.5,-634.68,2.71,.91,2.72,.27),
        (874.42,212.34,-630.84,2.63,.76,1.65,.06),
        (876.48,213.06,-622.32,2.15,.54,2.78,.24),
        (876.91,213.03,-619.02,1.57,.42,1.62,.14),
        (931.5,225.36,-639.71,3.32,.97,2.44,-.39),
        (933.89,225.96,-643.05,2.71,.91,1.58,-.22),
        (931.16,224.03,-634.31,1.87,.88,1.34,-.21),
        (929.6,223.57,-630.48,1.72,.81,2.25,-.25),
        (928.85,222.52,-620.34,2.62,.81,1.5,.06),
        (928.84,221.84,-615.51,2.28,.56,1.9)]
    for hole in holes:
        carve(field,*hole)
    # Concentrate the minor pits just below resistant beds. Find the
    # actual face intersection for each one, so even shallow pits open.
    rng = np.random.default_rng(1038)
    for start,end,side,rows in [
        (907,917,1,[(-650,-641,223.0,11),(-636,-622,221.74,15)]),
        (897,905,1,[(-649,-635,217.48,12),(-635,-622,218.86,16)]),
        (883,892,1,[(-634,-618,216.17,18)]),
        (871,879,1,[(-640,-619,212.44,14)]),
        (929,918,-1,[(-639,-622,223.43,17)]),
        (900,890,-1,[(-637,-620,216.21,23)]),
        (926,938,1,[(-642,-624,224.51,19)])]:
        for lo,hi,h,n in rows:
            for pos in np.sort(rng.uniform(lo,hi,n)):
                y = h+rng.normal(0,.68)
                q = field[round((pos-z0)/step),:,round((y-y0)/step)]
                dx = np.arange((start+32000-x0)*10,(end+32000-x0)*10,side)
                hit = dx[q[dx]>0]
                if not hit.size or hit[0]==dx[0]: continue
                x = hit[0]*step+x0-32000
                w = rng.uniform(.12,.51)
                carve(field,x+side*w*.26,y,pos,w*1.82,w*rng.uniform(.54,1.05),
                      w*rng.uniform(.71,1.57),rng.uniform(-.44,.44),rng.uniform(-.28,.28))

def weather(field):
    # Vary the hardness within each bed. Undercut thin weak layers,
    # retaining the smooth crowns. Apply in the solid before meshing so
    # even the inside of the window and its silhouette follow the beds.
    rng = np.random.default_rng(3906)
    i,j,k = np.where(np.abs(field)<.36)
    x,y,z = j*step-40,k*step-15,i*step-30
    def noise(span):
        grid = rng.normal(size=tuple(np.ceil(np.array(field.shape)/span).astype(int)+2))
        return nd.map_coordinates(grid,[i/span[0],j/span[1],k/span[2]],order=1)
    patches = noise((14,14,8))
    bed = y-.078*x+.057*z+.042*patches
    facies = nd.map_coordinates(rng.normal(size=480),[240+bed*9],order=1)
    cut = .048*noise((8,7,4))+.009*noise((3,3,2))+.031*patches
    cut += (.017+.011*np.tanh(patches))*facies
    field[i,j,k] += cut*ramp(.33,.16,np.abs(field[i,j,k]))


def make_mesh(field,changes):
    # Close the lower shell underneath the remaining terrain.
    under = nd.zoom(changes,(field.shape[0]/changes.shape[0],field.shape[1]/changes.shape[1]),order=1)
    for i,v in enumerate(grid(y0,height,step)):
        np.minimum(field[:,:,i],v-under+1.16,out=field[:,:,i])
    # A narrow rounding radius preserves the thin lips and rock bridges.
    nd.gaussian_filter(field,1.06,output=field)
    pts,faces,_,_ = marching_cubes(field,0.,gradient_direction='ascent',allow_degenerate=False)
    pts = pts[:,[1,2,0]]*step
    a,b = faces.ravel(),faces[:,[1,2,0]].ravel()
    graph = coo_matrix((np.ones(len(a),dtype='u1'),(a,b)),shape=(len(pts),len(pts)))
    _,label = connected_components(graph,directed=False)
    faces = faces[np.bincount(label)[label[faces[:,0]]]>1600]
    # Cut away the buried closing faces. Retain the return below the toe.
    low = nd.map_coordinates(under,[pts[:,2]/step,pts[:,0]/step],order=1)
    faces = faces[(pts[:,1]+y0-low)[faces].max(axis=1)>-.7]
    ids,inv = np.unique(faces,return_inverse=True)
    pts,faces = fast_simplification.simplify(pts[ids].astype('f8'),inv.reshape(-1,3).astype('i4'),
                                             target_count=46000,agg=6.5)
    # Move the simplified rims along short local edges. The reverse
    # pass retains the volume of each opening. Freeze the buried seam.
    i=np.r_[faces[:,0],faces[:,1],faces[:,2]]
    j=np.r_[faces[:,1],faces[:,2],faces[:,0]]
    w=1./np.maximum(.07,np.linalg.norm(pts[i]-pts[j],axis=1))
    graph=coo_matrix((w,(i,j)),shape=(len(pts),len(pts))).tocsr()
    graph=graph+graph.T
    norm=np.asarray(graph.sum(axis=1))
    keep=ramp(.0,.65,pts[:,1]+y0-nd.map_coordinates(under,[pts[:,2]/step,pts[:,0]/step],order=1))
    for k in [.52,-.39]*4:
        delta=graph@pts/norm-pts
        pts+=k*keep[:,None]*np.clip(delta,-.045,.045)
    return pts,faces


def bake(field,pts,faces):
    pts = pts.astype('f')
    print(len(pts),'vertices',len(faces),'triangles',flush=True)
    # Check orientation against increasing air, then estimate shelter
    # along a sphere of rays with an extra ray in the actual sun direction.
    def sample(p):
        return nd.map_coordinates(field,[p[:,2]/step,p[:,0]/step,p[:,1]/step],
                                  order=1,mode='constant',cval=-1)
    a,b,c = pts[faces].transpose(1,0,2)
    normals = np.zeros_like(pts)
    n = np.cross(b-a,c-a)
    for vertex in faces.T:
        np.add.at(normals,vertex,n)
    normals /= np.maximum(1e-9,np.linalg.norm(normals,axis=1,keepdims=True))
    if np.mean(sample(pts+.12*normals))>np.mean(sample(pts-.12*normals)):
        normals *= -1
        faces = faces[:,::-1]
    sky = np.zeros(len(pts))
    weights = np.zeros(len(pts))
    for j in range(37):
        y = 2*(j+.5)/36-1
        a = j*2.3999632
        r = np.sqrt(max(0,1-y*y))
        v = np.array([np.cos(a)*r,y,np.sin(a)*r] if j<36 else [-.875,.107,.472],dtype='f')
        factor = np.maximum(0,np.sum(normals*v,axis=1))
        use = np.flatnonzero(factor>.005)
        origin = pts[use]+.059*normals[use]
        exposed = np.ones(len(use),dtype='f')
        for t in [.14,.29,.49,.75,1.05,1.42,1.89,2.53,3.25,4.13,5.45,7.22]:
            s = sample(origin+t*v)
            exposed = np.minimum(exposed,ramp(-.04-.03*t,.04+.03*t,-s))
        if j==36:
            sun = np.zeros(len(pts))
            sun[use] = exposed
        else:
            weights += factor
            sky[use] += factor[use]*exposed
    shade = np.stack([sky/np.maximum(weights,.1),sun],axis=1)
    return pts,faces,shade

if __name__=='__main__':
    field,changes = shell()
    print('Carving sandstone',flush=True)
    openings(field)
    weather(field)
    full = make_mesh(field,changes)
    small = fast_simplification.simplify(*full,target_count=11000,agg=6.5)
    data = [struct.pack('<4s5i',b'WC02',x0,y0,z0,2*width+1,2*depth+1)]
    data.append(np.rint(changes*64).astype('<u2').tobytes())
    for pts,faces in [full,small]:
        pts,faces,shade = bake(field,pts,faces)
        assert len(pts)<65536 and np.all(pts>=0)
        data.append(struct.pack('<2I',len(pts),len(faces)))
        data.append(np.rint(pts*500).astype('<u2').tobytes())
        data.append(np.rint(shade*255).astype('u1').tobytes())
        data.append(faces.astype('<u2').tobytes())
    payload = zlib.compress(b''.join(data),8)
    print(len(payload),'bytes')
    (root/'public/land/wind-caves.bin').write_bytes(payload)

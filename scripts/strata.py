"""Build an implicit, layered side between overlapping Fish Creek surveys.

Near an overhang a map cell can contain a rim, one or more projecting
beds and wash. Fit the side in 3D and blend the missing parts in a frame
defined by the upper returns. No layer here supplies a driving elevation.
"""
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.spatial import cKDTree


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def side_samples(paths, group):
    """Use the same XYZ cache as wash-volume.py, including unclassified hits."""
    pieces = []
    center = group[:, [0, 2]].mean(axis=0)
    origin = np.array([32000., 104., -4608.])
    tree = cKDTree(group[:, [0, 2]])
    for path in paths:
        name = path.with_suffix('.cliff.npy')
        if not name.exists():
            raise FileNotFoundError(f'{name} missing. Build the cache with wash-volume.py first.')
        p = np.load(name, mmap_mode='r')
        nearby = ((abs(p[:, 0] - (center[0]-origin[0])) < 28) &
                  (abs(p[:, 2] - (center[1]-origin[2])) < 28))
        q = p[nearby] + origin
        if not len(q):
            continue
        d, idx = tree.query(q[:, [0, 2]])
        keep = (d < 3.1) & (q[:, 1] > group[idx, 3]+1.5) & (q[:, 1] < group[idx, 1]-1.5)
        pieces.append(q[keep])
    pts = np.vstack(pieces)
    # An isolated hit in the shadow can be vegetation or a near miss
    # on the opposite bed. Require two neighbors before moving the side.
    if len(pts):
        pts = pts[cKDTree(pts).query(pts, k=3)[0][:, 2] < 1.05]
    return pts


def fit_profile(volume, points, xyz, step, station, origin, axis):
    """Move a whole cross section toward the returns before the local fit.

    Estimating this first offset in a wall chart lets the fitted face move
    more than the radius of the 3D kernel. A kernel centered only on the
    hits would add detached pieces where the mapped face is metres away.
    """
    if len(points) == 0:
        return 0.
    q = (points-xyz)/step
    diff = map_coordinates(volume, q.T, order=1, cval=-10.)
    valid = (diff > -3.15) & (diff < 1.15)
    start = np.floor(station.min())-1.
    i = np.rint(((points[:, [0, 2]]-origin)@axis-start)/step).astype(int)
    j = np.rint(q[:, 1]).astype(int)
    shape = (int((station.max()-start)/step)+3, volume.shape[1])
    sigma = np.array([.81, .92])/step

    def blur(values):
        a = np.zeros(shape, 'f4')
        np.add.at(a, (i[valid], j[valid]), values)
        return gaussian_filter(a, sigma, mode='constant', truncate=2.8)

    count = blur(1.)
    offset = blur(-np.clip(diff[valid], -2.20, .44))/np.maximum(count, 1.e-8)
    mass = count * (2*np.pi) * np.prod(sigma)
    offset *= smooth(.20, 2.6, mass)
    a = (station-start)/step
    at = a.astype(int)
    f = (a-at).astype('f4')
    return ((1.-f[:, :, None])*offset[at]+f[:, :, None]*offset[at+1]).transpose(0, 2, 1)


def fit_field(volume, points, xyz, step):
    """Pull the local implicit contour toward supported samples, in metres."""
    if not len(points):
        return 0.
    indices = (points-xyz)/step
    offsets = map_coordinates(volume, indices.T, order=1, cval=5.)
    # Do not bridge the open space all the way to an unrelated outcrop.
    use = np.abs(offsets) < 1.4
    q = np.rint(indices[use]).astype(int)
    valid = np.all((q >= 0) & (q < np.array(volume.shape)), axis=1)
    ids = tuple(q[valid].T)
    size = np.array([.46, .37, .46])/step

    def blur(value):
        a = np.zeros_like(volume)
        np.add.at(a, ids, value)
        gaussian_filter(a, size, output=a, truncate=2.8)
        return a

    n = blur(1.)
    shift = blur(-np.clip(offsets[use][valid], -.94, .94))
    shift /= np.maximum(n, 1.e-9)
    density = n * (2*np.pi)**1.5 * np.prod(size)
    return shift*smooth(.23, 1.88, density)


def frame(group):
    plan = group[:, [0, 2]]
    origin = plan.mean(0)
    axis = np.linalg.eigh(np.cov(plan.T))[1][:, -1]
    if axis[0] < 0:
        axis *= -1
    # Apparent slope along the lip, excluding the cross-slope above it.
    plane = np.linalg.lstsq(plan-origin, group[:, 1]-group[:, 1].mean(), rcond=None)[0]
    return origin, axis, np.clip(plane@axis, -.31, .31)


def bed_profile(station, yy, group, dip):
    """Unequal inclined beds, cut by joints of limited vertical extent.

    The observed cliff supplies strike and apparent slope. Projected widths
    and bevels follow the photographic study, with one seeded profile per
    exposure. Work on a thin horizontal/vertical chart, then sample it in 3D.
    """
    coarse = np.floor(group[:, [0, 2]].mean(0)).astype(int)
    rng = np.random.default_rng(int(coarse[0]*65536-coarse[1]))
    step = .04
    low = np.floor(station.min())-1.
    line = np.arange(low, station.max()+1., step)
    s = line[:, None]
    height = yy[None, :] - np.median(group[:, 3])
    u = height - dip*s
    # Low-frequency curvature and two small meanders fracture straight
    # geometric outlines. Their scale stays below the thickness of a bed.
    def noise(scale):
        dims = np.ceil(np.array(u.shape)*[step, yy[1]-yy[0]]/scale).astype(int)+4
        a, b = np.indices(u.shape)
        at = 1+a*step/scale, 1+b*(yy[1]-yy[0])/scale
        return map_coordinates(rng.standard_normal(dims), at, order=3)

    u += .062*noise(2.85)+.012*noise(.59)+.006*noise(.19)
    t = s+.043*noise(1.47)+.011*noise(.32)
    # Short, cross-cutting faults can displace several beds together.
    # The erosion fields below are independent of the bedding contacts.
    worn = .16+.84*smooth(-1., .64, noise(3.84)+.13*noise(.62))
    faults = np.zeros_like(t)
    for center in np.arange(low+2., line[-1], 4.1):
        slope = rng.uniform(-.47, .44)
        y0 = rng.uniform(2., height.max()-1.)
        run = t-center+slope*(height-y0)
        reach = 1.-smooth(.8, 3.2, abs(height-y0))
        u += reach*(smooth(-.045, .045, run)-.5)*rng.uniform(-.42,.47)
        faults -= reach*.28*(1.-smooth(.007, .19, abs(run)))
    beds = [u.min()-1.]
    while beds[-1] < u.max()+1.:
        beds.append(beds[-1]+rng.uniform(.30, 1.17))
    beds = np.array(beds)
    which = np.searchsorted(beds, u)-1
    depth = np.empty_like(u)
    for i, (a, b) in enumerate(zip(beds[:-1], beds[1:])):
        sel = which == i
        h = u[sel]-a
        width = b-a
        strength = rng.uniform(.3, 1.)
        # Bed-relative joints, including occasional oblique splits.
        lean = rng.uniform(-.3, .35)
        if rng.random() < .24:
            lean += rng.choice([-1., 1.])*.69
        along = t[sel] + lean*h
        joints = [low-3.]
        while joints[-1] < line[-1]+3.:
            joints.append(joints[-1]+rng.uniform(2.2, 6.8)*width+.36)
        joints = np.asarray(joints)
        k = np.searchsorted(joints, along)-1
        left = along-joints[k]
        right = joints[k+1]-along
        joint = np.minimum(left, right)
        # Adjacent fragments have different projection and two slight
        # plane tilts. Erode corners more strongly than intact faces.
        def varied(amount):
            return rng.uniform(-amount, amount, len(joints))[k]

        slab = rng.uniform(-.19, .14)+varied(.187)
        slab += varied(.13)*(h/width-.5) + varied(.14)*(left-right)/(left+right)
        slab += strength*.12*(h/width-.5)
        face = np.minimum(h, width-h)
        bevel = np.maximum(.0, (.17+.15*strength)*width - face-.54*joint)
        seam = .134*(1.-smooth(.004, .059+.082*strength, joint))
        foot = .17*(1.-smooth(.0, .11*width+.07, face))
        vein = (1.-smooth(.006, .08, abs(h-.24*width))) * rng.uniform(0., .071)
        depth[sel] = slab - bevel*.89 - seam*.82 - foot*.71 - vein
    # Persistent discontinuities through more than one short bed. Taper the
    # depth of the joint as it approaches the neighboring resistant plane.
    fracture = t + u*.18 + .13*np.abs(u*.85 + t*.24)
    for start in np.arange(line[0], line[-1], 5.):
        y = rng.uniform(3., height.max()-.5)
        crack = abs(fracture-start-rng.uniform(-1.5, 1.5))
        depth -= .18*(1.-smooth(.004, .12, crack))*(1.-smooth(.72, 2.6, abs(u-y)))
    depth = depth*worn+faults+.021*noise(.74)+.013*noise(.21)
    # The photographed wall retreats sharply over small groups of layers.
    # Place this change below the rim and leave the open floor untouched.
    rise = height+.72*np.sin(.47*s)+.22*np.sin(1.33*s)
    buttress = smooth(3.2, 5.7, rise)*(1.-smooth(6.4, 9.1, rise))
    depth += buttress*(.19*np.sin(.9*s)+.27*np.sin(.34*s+.04*height))
    i = (station-low)/step
    a = i.astype(int)
    f = ((i-a)[:, None, :]).astype('f4')
    depth = depth.astype('f4')
    return (depth[a].transpose(0, 2, 1)*(1.-f) +
            depth[a+1].transpose(0, 2, 1)*f)


def lower_contour(ground, yy, step):
    """Positive inside rock. Smooth the plan contours across grid stair steps."""
    out = np.empty((ground.shape[0], len(yy), ground.shape[1]), 'f4')
    for j, h in enumerate(yy):
        rock = ground >= h
        if rock.all() or not rock.any():
            out[:, j] = 8. if rock.all() else -8.
            continue
        d = distance_transform_edt(rock)-distance_transform_edt(~rock)
        out[:, j] = (d-.5*np.sign(d))*step
    return gaussian_filter(out, (.31/step, .18/step, .31/step), mode='nearest')


def side_field(pts, group, x, z, yy, floor, top, ground, margin, reach, step):
    origin, axis, dip = frame(group)
    station = (x-origin[0])*axis[0]+(z-origin[1])*axis[1]
    pattern = bed_profile(station, yy, group, dip)
    xyz = np.array([x[0, 0], yy[0], z[0, 0]])
    # Don't chase observations concealed behind the two-dimensional terrain.
    heights = map_coordinates(ground, ((pts[:, [0, 2]]-xyz[[0, 2]])/step).T, order=1)
    pts = pts[pts[:, 1] > heights-.12]

    def field(a):
        return a[:, None, :].astype('f4')

    h = yy[None, :, None].astype('f4')
    headroom = h-field(floor)
    below = field(top)-h
    # Preserve the measured outer lip. Below it, gradually trade the
    # top-down projection for the actual position of the wall at height h.
    lower = lower_contour(ground, yy, step)
    ratio = np.maximum(0., below) / field(np.maximum(1., top-floor-4.35))
    # Remove tiny undulations inherited from interpolating individual
    # laser hits down the full cliff. Leave the measured lip untouched.
    mean = gaussian_filter(margin, .65/step)
    neutral = field(np.clip(mean-margin, -.26, .26))
    upper = field(margin)+.02 - (.68*ratio+1.65*ratio*ratio)
    upper += neutral*smooth(.31, 1.63, below)
    blend = smooth(2.8, field(np.maximum(6.8, .57*(top-floor))), headroom)
    edge = lower + .26 + blend*(upper-lower-.26)
    # Keep both the driveable wash and the measured top intact. Terminate
    # the lower extension inside rock instead of cutting a visible rectangle.
    inside = field(1.-smooth(3.08, 4.42, reach))*smooth(2.42, 3.42, headroom)
    detail = smooth(.34, 1.63, below)*inside
    edge += pattern*detail
    edge += fit_profile(edge, pts, xyz, step, station, origin, axis)*detail
    shift = fit_field(edge, pts, xyz, step)
    edge += shift*detail
    edge -= (1.-inside)*1.44*smooth(.18, 1.18, below)
    solid = np.minimum(np.minimum(below, headroom-2.45),
                       np.minimum(edge, field(4.52-reach)))
    print('side hits', len(pts), 'axis', axis.round(2), 'apparent dip',
          round(np.degrees(np.arctan(dip)), 2), flush=True)
    # Restrict rounding to sharp edges and keep the sampled roof at the
    # original smoothing radius. Thin lips need less blur than the roof.
    broad = gaussian_filter(solid, .95)
    fine = gaussian_filter(solid, .30)
    return broad + detail*(fine-broad)


def restore_planes(vertices, tri, depth):
    """Sharpen planar groups without moving the observed rim or the wash.

    Neighbors must agree in both position and orientation. Three short
    bilateral passes estimate a normal per face. Move vertices a few cm
    toward their incident planes, retaining shared edges and winding.
    """
    def unit(n):
        return n/np.maximum(1.e-12, np.linalg.norm(n, axis=1)[:, None])

    def plane(v):
        a, b, c = v[tri].transpose(1, 0, 2)
        return np.cross(b-a, c-a)

    face = plane(vertices)
    guide = unit(face)
    strength = smooth(.3, 1.56, depth)[:, None]
    radius = np.linalg.norm(face, axis=1)**.5
    # Work in chunks to bound scratch space on the largest surface.
    mid = vertices[tri].mean(1)
    dist, ids = cKDTree(mid).query(mid, k=26, workers=4)
    w = np.exp(-.5*(dist/.24)**2) * np.clip(radius[ids], .02, .26)
    for _ in range(4):
        out = np.empty_like(guide)
        for start in range(0, len(tri), 8192):
            r = slice(start, start+8192)
            sample = guide[ids[r]]
            cosine = np.einsum('ijk,ik->ij', sample, guide[r])
            mask = w[r]*np.exp(np.minimum(0., cosine-1.)/.066)
            out[r] = np.einsum('ijk,ij->ik', sample, mask)
        guide = unit(out)

    result = vertices.copy()
    divisor = np.bincount(tri.ravel(), minlength=len(vertices)).clip(1)
    for _ in range(10):
        diff = result[tri]
        diff = diff.mean(1)[:, None, :]-diff
        offset = np.einsum('ijk,ik->ij', diff, guide)
        for j in range(3):
            movement = np.bincount(tri.ravel(), (offset*guide[:, j, None]).ravel())
            result[:, j] += .84*strength[:, 0]*movement/divisor
    move = result-vertices
    result = vertices+move/np.maximum(1., np.linalg.norm(move, axis=1)[:, None]/.053)
    # Do not turn a sliver inside-out at a face boundary.
    for _ in range(12):
        bad = (plane(result)*face).sum(1) <= .18*(face*face).sum(1)
        if not bad.any():
            break
        result[tri[bad]] = vertices[tri[bad]]
    return result

def vertex_cover(solid, xyz, step, vertices, triangles):
    """Near-field cosine-weighted occlusion on the actual projected surface."""
    normals = np.zeros_like(vertices)
    a, b, c = vertices[triangles].transpose(1, 0, 2)
    face = np.cross(b-a, c-a)
    for i in range(3):
        np.add.at(normals, triangles[:, i], face)
    normals /= np.maximum(1.e-9, np.linalg.norm(normals, axis=1)[:, None])
    origin = (vertices-xyz + normals*.043)/step
    total = np.zeros(len(vertices))
    blocked = np.zeros(len(vertices))
    for i in range(54):
        az = i*2.39996323
        dy = 2.*(i+.5)/54-1.
        radius = np.sqrt(1.-dy*dy)
        ray = np.array([np.cos(az)*radius, dy, np.sin(az)*radius])
        t = (normals*ray).sum(1)
        use = t > .03
        visibility = np.zeros(use.sum())
        pos = origin[use]
        # Short rays find dark joints. The coarser volume covers the
        # broad skylight loss from the whole overhang.
        for distance in [.089, .145, .225, .335, .51, .74, 1.05]:
            val = map_coordinates(solid, (pos+ray*distance/step).T, order=1, cval=-2.)
            hit = smooth(-.02, .024, val)*(1.-.8*distance)
            visibility = np.maximum(visibility, hit)
        blocked[use] += t[use]*visibility
        total[use] += t[use]
    return np.rint(255.*blocked/np.maximum(1., total)).clip(0, 255).astype('u1')

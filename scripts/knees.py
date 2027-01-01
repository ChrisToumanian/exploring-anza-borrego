"""Build Elephant Knees from the local USGS 3DEP tiles after terrain.py and gorge.py.

Run from the repo root using the terrain Python environment with scipy.
An adaptive triangulated surface retains the two summits and the fluting
visible from Wind Caves, where the ordinary distant grid has 16–32 m cells.
"""
import argparse
from pathlib import Path
import struct
import zlib

import numpy as np
import rasterio
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import Delaunay


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache'
LAND = ROOT / 'public/land'
X, Z, WIDTH, DEPTH = 31488, 352, 1408, 1024
STEP = 16


def survey():
    # Long baseline for the fixed, low western sun. The tile has six metres
    # of overlap with its neighbours. Align centres to integer scene posts.
    with rasterio.open(CACHE / 'USGS_1M_11_x58y365_CA_SanDiegoCo_D24.tif') as tile:
        a = tile.read(1, window=tile.window(580000, 3646800, 583100, 3650000))
    h = .25 * (a[:-1, :-1] + a[1:, :-1] + a[:-1, 1:] + a[1:, 1:])
    # The 50 cm OPR tiles used for the gorge continue south to Z=1000.
    # Sample the four surrounding native points along the full northern face.
    for e in (581, 582):
        with rasterio.open(CACHE / f'USGS_OPR_CA_SanDiegoCo_D24_11SNS{e}649.tif') as tile:
            b = tile.read(1)
        # OPR centres are a quarter metre either side of an integer post.
        c = .25 * (b[1:-1:2, 1:-1:2] + b[2::2, 1:-1:2] +
                   b[1:-1:2, 2::2] + b[2::2, 2::2])
        h[:999, (e-580)*1000:(e-580)*1000+999] = c
    patch = h[Z-1:Z+DEPTH, X-30001:X-30000+WIDTH]
    if patch.shape != (DEPTH+1, WIDTH+1) or not (patch.min() > 100 and 303 < patch.max() < 304):
        raise ValueError('Check USGS height, tile alignment and summit')
    return h, patch


def triangulate(height):
    z, x = np.indices(height.shape)
    # Crest line and both shoulders are sampled explicitly to keep sharp
    # breaks even if a neighbouring gully has greater interpolation error.
    crest = np.argmax(height[:1000-Z], axis=0)
    main = (x >= 128) & (x <= 1312)
    north = main & (z >= 216) & (z < crest + 42)
    selected = (x % STEP == 0) & (z % STEP == 0)
    selected |= (x % 8 == 0) & (z % 8 == 0) & (z > 112) & (z < 784) & main
    selected |= (x % 4 == 0) & (z % 4 == 0) & north
    selected |= (x % 2 == 0) & (abs(z-crest) <= 2) & main
    p = np.column_stack(np.nonzero(selected))
    tri = Delaunay(p)
    # Add posts at measured peaks and hollows missed by the first pass.
    # Evaluate all 1 m samples over the fluted face and hold a vertex budget.
    q = np.column_stack(np.nonzero(north & ~selected))
    ids = tri.find_simplex(q)
    transform = tri.transform[ids]
    uv = np.einsum('nij,nj->ni', transform[:, :2], q-transform[:, 2])
    corners = height[tuple(p.T)][tri.simplices[ids]]
    estimate = (corners[:, :2]*uv).sum(axis=1)+corners[:, 2]*(1-uv.sum(axis=1))
    error = np.abs(estimate-height[tuple(q.T)])
    priority = error * (.55 + .45*np.clip((height[tuple(q.T)]-185)/45, 0, 1))
    # Pick at most one new sample per 2 m square.
    cells = (q[:, 0]//2)*(WIDTH//2+1) + q[:, 1]//2
    order = np.argsort(-priority, kind='stable')
    ranked = np.sort(np.unique(cells[order], return_index=True)[1])
    extra = q[order[ranked[:56000-len(p)]]]
    selected[tuple(extra.T)] = True
    p = np.column_stack(np.nonzero(selected))
    # Positive orientation in (z,x) gives an upward normal in Three.js.
    return p, Delaunay(p), crest


def smooth(a, b, v):
    t = np.clip((v-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def lighting(h, patch, p, crest):
    z, x = p.T
    y = patch[z, x]
    # Fit slopes over the scale of a display pixel at 1.5–2 km. Wider sky
    # samples locate real gullies independently of the light in the ortho.
    gz, gx = np.gradient(gaussian_filter(patch, 1.25))
    normal = np.column_stack((-gx[z, x], np.ones_like(y), -gz[z, x]))
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    def sample(dx, dz):
        return map_coordinates(h, [z+Z-1+dz, x+X-30001+dx], order=1, mode='nearest')
    occlusion = 0
    for r in (5, 18):
        for dx, dz in ((r, 0), (-r, 0), (0, r), (0, -r)):
            s = (sample(dx, dz)-y)/r
            occlusion += s / np.sqrt(1+s*s) / 8
    # Fixed Qwantani sunset direction from src/light.js. Retain the dark
    # channels in shadow even from a vehicle standing in full sunlight.
    pitch = np.tan(np.pi*(.5-954/2048))
    access = np.ones_like(y)
    for d in np.geomspace(1.7, 1580., 36):
        s = (sample(-d/np.hypot(1,.54), .54*d/np.hypot(1,.54))-y-.28)/d
        access = np.minimum(access, 1.-smooth(pitch-.022, pitch+.022, s))
    # The local orthos vary in absolute exposure. Use relative luminance
    # over a few metres as texture, avoiding double lighting of the flutes.
    tiles = []
    for i in (15, 16):
        with Image.open(LAND / f'{i}_0.webp') as im:
            tiles.append(np.asarray(im.convert('L').resize((2048, 2048)), dtype=np.float32))
    a = np.hstack(tiles)[Z:Z+DEPTH+1, X-30720:X-30720+WIDTH+1]
    grain = np.clip((a-gaussian_filter(a, 8))[z, x]/190., -.12, .12)
    # Follow the actual ridge, including the lower eastern continuation.
    # Band depth and colours are visual estimates from the Wind Caves view.
    roof = gaussian_filter1d(patch[crest, np.arange(WIDTH+1)], 5)
    drop = roof[x]-y
    crown = smooth(204, 250, y) * (1.-smooth(9., 20., drop-grain*19))
    ambient = np.clip(1.-1.03*occlusion+grain, .58, 1.22)
    fields = np.column_stack((normal[:, 0]*.5+.5, normal[:, 2]*.5+.5,
                              access, (ambient-.55)/.70, crown))
    return np.rint(fields*255).clip(0,255).astype('u1')


def compare(patch, mesh, posts):
    """Compare the full-weight ridge and the ordinary range grid to the same source."""
    raw = np.load(CACHE / 'regional.npy', mmap_mode='r')
    region = raw[(36864+Z)//16:(36864+Z+DEPTH)//16+1,
                 (24576+X)//16:(24576+X+WIDTH)//16+1]
    region = np.rint(region*16)/16
    z, x = np.indices(patch.shape)
    baseline = map_coordinates(region, (z/16, x/16), order=1)
    # Duplicate the visual transition of src/knees.js at full strength.
    u, y, v = posts.T
    inset = np.minimum.reduce([u, WIDTH-u, v, DEPTH-v])
    start = baseline[v.astype(int), u.astype(int)]
    sampled = start+(y/32-start)*smooth(38,166,inset)
    sampled -= 56*(1-smooth(0,32,inset))
    sampled += .18*smooth(0,32,inset)*(1-smooth(64,152,inset))
    fitted = LinearNDInterpolator(mesh, sampled)(z, x)
    if not np.isfinite(fitted).all():
        raise ValueError('Uncovered survey cell')
    flank = ((z >= 268) & (z < 650) & (x >= 220) & (x <= 1152) &
             (patch > 202) & (z < np.argmax(patch[:645], axis=0)+15))
    print(int(flank.sum()), 'face samples, 541 sight lines from Wind Caves')
    azimuth = np.deg2rad(np.linspace(192, 219, 541))
    d = np.arange(1100, 2170, .5)[:, None]
    q = (-633-Z-np.cos(azimuth)*d, 32914-X+np.sin(azimuth)*d)

    def skyline(height):
        slope = (map_coordinates(height, q, order=1, cval=-9999.)-226.46)/d
        return slope.max(axis=0), d[slope.argmax(axis=0), 0]

    reference, distance = skyline(patch)
    for name, field in [('regional', baseline), ('survey mesh', fitted)]:
        profile, _ = skyline(field)
        rms = np.mean((field[flank]-patch[flank])**2)**.5
        outline = np.mean(((profile-reference)*distance)**2)**.5
        print(f'{name} RMS, face {rms:.3f} m, skyline {outline:.3f} m')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='measure face and skyline interpolation error')
    args = parser.parse_args()
    surface, patch = survey()
    p, mesh, crest = triangulate(patch)
    triangles = mesh.simplices
    triangles = triangles[np.argsort(triangles.min(axis=1), kind='stable')]
    light = lighting(surface, patch, p, crest)
    posts = np.column_stack((p[:, 1], np.rint(patch[tuple(p.T)]*32), p[:, 0]))
    if len(p) >= 65536 or triangles.min() < 0 or triangles.max() >= len(p):
        raise ValueError('Invalid triangle index')
    header = struct.pack('<4sII', b'EKN1', len(p), len(triangles)*3)
    payload = header + posts.astype('<u2').tobytes() + triangles.astype('<u2').tobytes() + light.tobytes()
    out = LAND / 'knees.bin'
    out.write_bytes(zlib.compress(payload, 9))
    i = np.argmax(posts[:, 1])
    print(out.name, len(p), 'posts', len(triangles), 'triangles', out.stat().st_size, 'bytes')
    print('Summit x,y,z', X+posts[i, 0], posts[i, 1]/32, Z+posts[i, 2])
    if args.check:
        compare(patch, mesh, posts)


if __name__ == '__main__':
    main()

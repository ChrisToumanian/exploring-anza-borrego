"""Bake visibility toward the fixed sunset from the shipped terrain grids.

Run after terrain.py and gorge.py. Only the packed land files are needed.
"""
from pathlib import Path
import json
import zlib

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1]
LAND = ROOT/'public/land'
PAGE = 1536
SIDE = 4*PAGE
SUN_SLOPE = np.tan(np.pi*(.5-954/2048))*np.hypot(1, .54)


def unpack(name, n=None):
    stream = zlib.decompress((LAND/(name+'.bin')).read_bytes())
    if n is None:
        n = round((len(stream)//2)**.5)
    words = np.frombuffer(stream, 'u1').reshape(2, -1).T.copy().view('<u2').reshape(n, n)
    for axis in (0, 1):
        np.cumsum(words, axis=axis, dtype=np.uint16, out=words)
    return words.astype('f4')/16-256


def regional():
    terrain = unpack('ranges', 4608)
    # Scene x=-8192..40960, z=-24576..24576. Use an extra up-sun margin.
    x = np.arange(-192, SIDE+1, dtype='f4')*.5+1024
    z = np.arange(SIDE+105, dtype='f4')*.5+768
    result = np.empty((len(z),len(x)), 'f4')
    for j in range(0, len(z), 128):
        q = np.broadcast_arrays(z[j:j+128, None], x[None, :])
        result[j:j+128] = map_coordinates(terrain, q, order=1)
    # Fill with 1–2 m DEMs wherever present. Sample a small area rather
    # than a single, potentially spiky pixel at the centre of each post.
    for i,j,k in json.loads((LAND/'index.json').read_text()):
        tile = unpack(f'{i}_{j}', 2048//k+1)
        pitch = 8//k
        a, b = 192+(i+4)*256, (j+12)*256
        window = result[b:b+257, a:a+257]
        signal = np.zeros_like(window)
        for dx in (-2, 2):
            for dz in (-2, 2):
                u = np.clip(np.arange(257)*pitch + dx//k, 0, len(tile)-1)
                v = np.clip(np.arange(257)*pitch + dz//k, 0, len(tile)-1)
                signal += .25*tile[np.ix_(v,u)]
        window[:] = signal
    return result


def gorge():
    # One metre centres in the gorge, extending toward the sun through the
    # neighbouring tiles. Include all upstream blockers across page joins.
    result = np.empty((4609+830, 1537+1536), 'f4')
    for i in (14,15,16):
        for j in (-3,-2,-1,0):
            x, z = i*2048-30336, j*2048+4608
            left, right = max(0,x), min(result.shape[1],x+2049)
            top, bottom = max(0,z), min(result.shape[0],z+2049)
            if right<=left or bottom<=top:
                continue
            tile = unpack(f'{i}_{j}')
            n = len(tile)
            q = np.broadcast_arrays(np.arange(top-z, bottom-z)[:,None],
                                    np.arange(left-x, right-x)[None,:])
            result[top:bottom,left:right] = map_coordinates(tile, np.array(q)*((n-1)/2048), order=1)
    for j in range(3):
        result[j*PAGE:j*PAGE+PAGE+1,1536:] = unpack(f'gorge{j}',3073)[::2,::2]
    return result


def illuminate(h, pitch, pad, height):
    # A fixed set of reach distances for every receiver. For a horizontal
    # projection toward (-1,.54), the expected rise per metre west is
    # tan(elevation)*hypot(1,.54). Linear interpolation keeps the rays on
    # that bearing, including at sub-cell offsets across the nearest bank.
    offsets = np.unique(np.rint(np.geomspace(1,pad,44)).astype(int))
    width = h.shape[1]-pad
    visible = np.empty((height,width), 'f4')
    for first in range(0,height,128):
        last = min(first+128,height)
        level = h[first:last,pad:]
        slope = np.zeros_like(level)
        for d in offsets:
            shift = .54*d
            k = int(shift)
            t = np.float32(shift-k)
            q = h[first+k:last+k+1,pad-d:pad-d+width]
            blocker = q[:-1]+t*(q[1:]-q[:-1])
            rise = (blocker-level-np.float32(.23+.052*pitch))/np.float32(d*pitch)
            np.maximum(slope,rise,out=slope)
        u = np.clip(.5+(SUN_SLOPE-slope)/.043, 0, 1)
        visible[first:last] = u*u*(3-2*u)
    return (np.rint(gaussian_filter(visible,.46)*15)*17).astype('u1')


def main():
    stream = zlib.compressobj(6)
    data = bytearray()
    for field, columns in ((illuminate(regional(),8,192,SIDE+1),4),
                           (illuminate(gorge(),1,1536,4609),1)):
        print(field.shape, 'mean visibility', float(field.mean()/255), flush=True)
        for y in range(0,len(field)-1,PAGE):
            for x in range(0,columns*PAGE,PAGE):
                page = field[y:y+PAGE+1,x:x+PAGE+1]
                data.extend(stream.compress(page.tobytes()))
    data.extend(stream.flush())
    (LAND/'sunlight.bin').write_bytes(data)
    print('sunlight.bin',len(data),'bytes')


if __name__=='__main__':
    main()

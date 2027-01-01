"""Bake visibility toward the fixed sunset from the shipped terrain grids.

Run after wide-region.py, northern-tiles.py and gorge.py using packed land files.
"""
from dataclasses import dataclass
from pathlib import Path
import json
import zlib

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1]
LAND = ROOT/'public/land'
PAGE = 1536
SUN_SLOPE = np.tan(np.pi*(.5-954/2048))*np.hypot(1, .54)


def unpack(name, n=None):
    stream = zlib.decompress((LAND/(name+'.bin')).read_bytes())
    if n is None:
        n = round((len(stream)//2)**.5)
    words = np.frombuffer(stream, 'u1').reshape(2, -1).T.copy().view('<u2').reshape(n, n)
    for axis in (0, 1):
        np.cumsum(words, axis=axis, dtype=np.uint16, out=words)
    return words.astype('f4')/16-256


@dataclass
class Field:
    x0: int
    z0: int
    columns: int
    rows: int
    pitch: int

    def prepare(self, terrain):
        # Include the same up-sun margins for every receiver before splitting
        # into pages. Sampling across a page join must see the next blockers.
        self.pad = 1536//self.pitch
        self.x = self.x0 + np.arange(-self.pad, self.columns*PAGE+1)*self.pitch
        self.z = self.z0 + np.arange(self.rows*PAGE+2+int(.54*self.pad))*self.pitch
        self.h = np.empty((len(self.z), len(self.x)), 'f4')
        u = (self.x.astype('f4')+18432)/20
        v = (self.z.astype('f4')+61440)/20
        for j in range(0, len(v), 128):
            q = np.broadcast_arrays(v[j:j+128, None], u[None, :])
            self.h[j:j+128] = map_coordinates(terrain, q, order=1)

    def overlay(self, i, j, k, tile):
        x, z = i*2048, j*2048
        left, right = np.searchsorted(self.x, [x, x+2049])
        top, bottom = np.searchsorted(self.z, [z, z+2049])
        if left==right or top==bottom:
            return
        u, v = self.x[left:right]-x, self.z[top:bottom]-z
        window = self.h[top:bottom, left:right]
        if self.pitch == 1:
            if k == 1:
                window[:] = tile[np.ix_(v, u)]
            else:
                window[:] = map_coordinates(tile, np.broadcast_arrays(v[:,None]/k, u[None,:]/k), order=1)
            return
        # Average a small footprint around each coarse post to suppress isolated spikes.
        radius = self.pitch//4
        window.fill(0)
        for dx in (-radius, radius):
            for dz in (-radius, radius):
                col = np.clip((u+dx)//k, 0, len(tile)-1)
                row = np.clip((v+dz)//k, 0, len(tile)-1)
                window += .25*tile[np.ix_(row,col)]


def fields():
    # Page ranges 0..15, 16..18, 19..27, 28. Keep in sync with sunlight.glsl.
    inner = Field(-8192, -24576, 4, 4, 8)
    gorge = Field(31872, -4608, 1, 3, 1)
    wide = Field(-3072, -46080, 3, 3, 16)
    fonts = Field(20736, -30720, 1, 1, 1)
    grids = [inner, gorge, wide, fonts]
    terrain = unpack('ranges', 5120)
    for grid in grids:
        grid.prepare(terrain)
    del terrain
    tiles = json.loads((LAND/'index.json').read_text())
    if [10, -15, 1] not in tiles:
        raise ValueError('Missing 1 m Fonts Point terrain')
    for i,j,k in tiles:
        tile = unpack(f'{i}_{j}', 2048//k+1)
        for grid in grids:
            grid.overlay(i,j,k,tile)
    for j in range(3):
        gorge.h[j*PAGE:j*PAGE+PAGE+1,gorge.pad:] = unpack(f'gorge{j}',3073)[::2,::2]
    return grids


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


def bake(target):
    stream = zlib.compressobj(6)
    data = bytearray()
    for grid in fields():
        field = illuminate(grid.h, grid.pitch, grid.pad, grid.rows*PAGE+1)
        del grid.h
        print(field.shape, 'mean visibility', float(field.mean()/255), flush=True)
        for y in range(0,len(field)-1,PAGE):
            for x in range(0,grid.columns*PAGE,PAGE):
                page = field[y:y+PAGE+1,x:x+PAGE+1]
                data.extend(stream.compress(page.tobytes()))
    data.extend(stream.flush())
    target.write_bytes(data)
    print(target,len(data),'bytes')


if __name__=='__main__':
    bake(LAND/'sunlight.bin')

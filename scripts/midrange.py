"""Assemble the 4 m atlas, or build the 8 m outer layer from it."""
import argparse
import json
import zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from terrain import pack, root, target

out = target/'mid'
manifest = root/'src/mid-manifest.json'
survey = {(i,j):k for i,j,k in json.loads((target/'index.json').read_bytes())}
pages = sorted({(i//2,j//2) for i,j in survey},key=lambda p:(p[1],p[0]))
fonts = [(i,j) for j in range(-9,-6) for i in range(4,7)]
cells = 512                   # per quadrant at either output spacing
fade = 40                     # 160 m into the adjacent survey


def unpack(path,n):
    planes = np.frombuffer(zlib.decompress(path.read_bytes()),'u1').reshape(2,n,n)
    h = planes[1].astype('u2')
    h <<= 8
    h += planes[0]
    h.cumsum(1,dtype='u2',out=h)
    h.cumsum(0,dtype='u2',out=h)
    return h


def horizon(ranges,i,j,stride=1):
    # Interpolate in sixteenths, with integer weights on the common 4 m
    # lattice. This makes shared edges independent of local float origins.
    coord = np.arange(2*cells+1,dtype='i4')
    u,x = np.divmod((i*2*cells+coord)*stride+18432//4,5)
    v,z = np.divmod((j*2*cells+coord)*stride+61440//4,5)
    # The new northern tip and the quartet apron can cross the regional
    # footprint. Clamp just the backdrop as the renderer does. Negative
    # NumPy indices here would wrap south and fabricate a vertical cliff.
    u=np.clip(u,-1,ranges.shape[1]-1)
    v=np.clip(v,-1,ranges.shape[0]-1)
    v,z = v[:,None],z[:,None]
    u2,v2=np.minimum(u+1,ranges.shape[1]-1),np.minimum(v+1,ranges.shape[0]-1)
    u,v=np.maximum(u,0),np.maximum(v,0)
    a = ranges[v,u]*(5-x)+ranges[v,u2]*x
    b = ranges[v2,u]*(5-x)+ranges[v2,u2]*x
    return (a*(5-z)+b*z).astype('f')*(1/(16*25))-256


def blend(data,far,i,j):
    # Distance to the union of missing rectangles. Include diagonal
    # neighbours or an inside corner can split two otherwise valid edges.
    d = np.arange(cells+1,dtype='f')
    w = np.full(data.shape,fade,dtype='f')
    for dx,u in [(-1,d),(1,cells-d)]:
        if (i+dx,j) not in survey:
            np.minimum(w,u,out=w)
        if (i,j+dx) not in survey:
            np.minimum(w,u[:,None],out=w)
        for dz,v in [(-1,d),(1,cells-d)]:
            if (i+dx,j+dz) not in survey:
                corner = np.hypot(v[:,None],u)
                np.minimum(w,corner,out=w)
    rim = w<fade
    t = w[rim]/fade
    data[rim] = far[rim]+t*t*(3-2*t)*(data[rim]-far[rim])


def bake(ranges,key,mid=None):
    i,j = key
    outer = mid is not None
    far = horizon(ranges,i,j,2 if outer else 1)
    if outer:
        # The 4 m atlas already includes the full 160 m transition.
        # Round the fallback to its height precision for edge comparisons.
        far = np.rint((far+256)*16)/16-256
    source = mid if outer else survey
    h = far.copy()
    for row in range(2):
        for col in range(2):
            x,z = 2*i+col,2*j+row
            if (x,z) not in source:
                continue
            y0,x0 = row*cells,col*cells
            part = np.s_[y0:y0+cells+1,x0:x0+cells+1]
            if outer:
                raw = unpack(out/f'{x}_{z}.bin',2*cells+1)
                data = raw[::2,::2].astype('f')/16-256
                for dx,dz,edge in [(-1,0,np.s_[:,0]),(1,0,np.s_[:,-1]),
                                   (0,-1,np.s_[0,:]),(0,1,np.s_[-1,:])]:
                    if (x+dx,z+dz) not in source:
                        assert np.array_equal(data[edge],far[part][edge]), (x,z,'horizon')
            else:
                k = survey[x,z]
                if k not in (1,2,4):
                    raise ValueError(f'Incompatible page {x}_{z} at {k} m')
                raw = unpack(target/f'{x}_{z}.bin',2048//k+1)
                data = raw[::4//k,::4//k].astype('f')/16-256
                blend(data,far[part],x,z)
            if col and (x-1,z) in source:
                assert np.array_equal(h[part][:,0],data[:,0]), (x,z,'west')
            if row and (x,z-1) in source:
                assert np.array_equal(h[part][0],data[0]), (x,z,'north')
            h[part] = data
    path = (target/'outer' if outer else out)/f'{i}_{j}.bin'
    expected = np.rint((h+256)*16)
    saved = unpack(path,2*cells+1) if path.exists() else None
    if saved is None or not np.array_equal(saved,expected):
        pack(h,path)
        saved = unpack(path,2*cells+1)
    assert np.array_equal(saved,expected),key
    return key,path.stat().st_size,[a.copy() for a in (saved[0],saved[-1],saved[:,0],saved[:,-1])]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--fonts',action='store_true',help='Only bake the 3 by 3 Fonts Point preview')
    mode.add_argument('--outer',action='store_true',help='Read the complete 4 m atlas and build 8 m pages')
    parser.add_argument('--workers',default=3,type=int)
    args = parser.parse_args()
    if args.outer:
        mid = {tuple(key) for key in json.loads(manifest.read_bytes())}
        if mid!=set(pages):
            raise ValueError('Build the full 4 m atlas before its outer layer')
        pageset = sorted({(i//2,j//2) for i,j in mid},key=lambda p:(p[1],p[0]))
        dest = root/'src/outer-manifest.json'
        (target/'outer').mkdir(exist_ok=True)
    else:
        mid = None
        pageset = fonts if args.fonts else pages
        dest = manifest
        out.mkdir(exist_ok=True)
    ranges = unpack(target/'ranges.bin',5120)
    total = 0
    edges = {}
    with ThreadPoolExecutor(args.workers) as pool:
        for key,size,rim in pool.map(lambda p:bake(ranges,p,mid),pageset):
            edges[key] = rim
            total += size
            if len(edges)%24==0:
                print(len(edges),'pages',total,'bytes',flush=True)
    joins = 0
    for (i,j),(n,s,w,e) in edges.items():
        if (i-1,j) in edges:
            assert np.array_equal(w,edges[i-1,j][3]),(i,j,'west')
            joins += 1
        if (i,j-1) in edges:
            assert np.array_equal(n,edges[i,j-1][1]),(i,j,'north')
            joins += 1
    # A local Fonts comparison must not shrink an existing world manifest.
    if not args.fonts or not dest.exists():
        dest.write_text(json.dumps(pageset,separators=(',',':'))+'\n')
    print(len(edges),'pages',joins,'matched edges',total,'bytes')


if __name__=='__main__':
    main()

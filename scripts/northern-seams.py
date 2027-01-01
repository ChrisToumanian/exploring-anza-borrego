"""Reconcile the staged DEM boundary posts, verify, then install on --install."""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, os, runpy, shutil, sys, zlib
import numpy as np

builder=runpy.run_path(str(Path(__file__).with_name('northern-tiles.py')))
base,new=builder['plan']()
stage,out,old=(builder[key] for key in ('stage','out','old'))
manifest={**base,**new}
N=builder['N']

def path(key):
    return (out if key in new else old)/f'{key[0]}_{key[1]}.bin'

def borders(key):
    # Summing over either axis cancels one of the two deltas. Only
    # materialise the four edges, in sixteenths of a metre.
    n=N//manifest[key]+1
    raw=zlib.decompress(path(key).read_bytes())
    q=np.frombuffer(raw,np.uint8).reshape(2,-1).T.copy().view('<u2').reshape(n,n)
    return [np.cumsum(side,dtype=np.uint16).astype(np.int32) for side in
            (q[0],q[:,0],q.sum(axis=0,dtype=np.uint16),q.sum(axis=1,dtype=np.uint16))]

def compare(pool):
    # Original edges win ties. At a LOD change both sides must meet the
    # coarser linear profile even if the fine tile sampled a sharper ridge.
    order=sorted(manifest,key=lambda key:(key in new,-manifest[key]))
    corners,joins={},defaultdict(list)
    for key,edges in zip(order,pool.map(borders,order)):
        i,j=key
        nw,ne,sw,se=key,(i+1,j),(i,j+1),(i+1,j+1)
        for side,(a,b) in enumerate(((nw,ne),(nw,sw),(sw,se),(ne,se))):
            line=edges[side]
            corners.setdefault(a,line[0])
            corners.setdefault(b,line[-1])
            joins[a,b].append((key,side,line))
    changes=defaultdict(dict)
    worst=[]
    for (a,b),entries in joins.items():
        if len(entries)!=2 or all(key not in new for key,_,_ in entries):continue
        k=max(manifest[key] for key,_,_ in entries)
        ref,_,values=entries[0]
        target=values[::k//manifest[ref]].copy()
        target[0],target[-1]=corners[a],corners[b]
        for key,side,actual in entries:
            ratio=k//manifest[key]
            goal=np.interp(np.arange(len(actual))/ratio,np.arange(len(target)),target)
            error=np.abs(actual-goal)
            if error.max()<=.5 or (key not in new and error.max()<=1 and not error[::ratio].any()):continue
            assert key in new, f'Input seam needs attention at {a} {b}'
            changes[key][side]=np.rint(goal)/16-256
            worst.append((error.max()/16,key,side))
    print('Pages with edge corrections',len(changes),'largest (m)',sorted(worst,reverse=True)[:6],flush=True)
    return changes

def match(task):
    key,sides=task
    p=path(key)
    h=builder['unpack'](p,N//manifest[key]+1)
    for i,edge in sides.items():
        (h[0],h[:,0],h[-1],h[:,-1])[i][:]=edge
    packed=builder['pack'](h)
    tmp=p.with_suffix('.part')
    tmp.write_bytes(packed)
    tmp.replace(p)

if __name__=='__main__':
    expected=[[i,j,k] for (i,j),k in manifest.items()]
    assert json.loads((stage/'pending-index.json').read_bytes())==expected
    with ThreadPoolExecutor(int(os.environ.get('TILE_WORKERS','4'))) as pool:
        changes=compare(pool)
        if changes:
            list(pool.map(match,changes.items()))
            assert not compare(pool)
    if '--install' in sys.argv:
        files=[]
        for (i,j),k in new.items():
            meta=json.loads((stage/f'{i}_{j}.stats').read_bytes())
            assert meta[:3]==[i,j,k] and meta[3] and meta[4]
            for ext in ('bin','webp'):
                file=out/f'{i}_{j}.{ext}'
                assert file.stat().st_size>1024,file
                files.append(file)
        for file in files:
            shutil.copyfile(file,old/file.name)
        shutil.copyfile(stage/'pending-index.json',old/'index.json')
        print('Installed',len(new),'pages;',sum(p.stat().st_size for p in files),'bytes')

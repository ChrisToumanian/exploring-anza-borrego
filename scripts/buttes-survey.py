"""Promote the Borrego Mountain approach to one metre with exact shared posts.

Run after northern-tiles and northern-seams. The Slot and Hawk inserts stay
separate, with a half-metre spacing on the final approach. Before installing,
require source coverage and preserve all existing intermediate grid samples.
"""
import importlib.util
import json
from pathlib import Path
import numpy as np
import rasterio as rio

source = Path(__file__).with_name('northern-tiles.py')
spec = importlib.util.spec_from_file_location('survey', source)
survey = importlib.util.module_from_spec(spec)
spec.loader.exec_module(survey)
index = survey.old/'index.json'
manifest = json.loads(index.read_bytes())
survey.new = {(10,-11), (11,-11)}
survey.aerial = list(survey.quads())
survey.sources = survey.source_files()
staged = {}
for i,j in sorted(survey.new):
    assert survey.ready((i,j))
    dest = survey.old/f'{i}_{j}'
    step = next(k for a,b,k in manifest if (a,b)==(i,j))
    prior = survey.unpack(dest.with_suffix('.bin'),2048//step+1)
    field,missing = survey.dem(i,j,1)
    assert missing == 0
    # Keep the shared rim identical, including along the north-south
    # page boundary that bisects the bottom of the descent.
    for edge,old in zip((field[0],field[-1],field[:,0],field[:,-1]),
                        (prior[0],prior[-1],prior[:,0],prior[:,-1])):
        edge[:] = np.interp(np.arange(2049)/step, np.arange(len(old)),old)
    diff=np.abs(np.rint(field[::4,::4]*16)-prior[::4//step,::4//step]*16)
    assert diff.max() <= 1
    field[::4,::4] = prior[::4//step,::4//step]
    # When a 2 m tile becomes a 1 m tile, odd posts at a 1 m neighbour
    # now coincide too. Copy the measured posts rather than rounding
    # their 2 m interpolant to sixteenths of a metre.
    for a,b,edge,opposite in (
        (i,j-1,field[0],-1), (i,j+1,field[-1],0),
        (i-1,j,field[:,0],-1), (i+1,j,field[:,-1],0)):
        if (a,b) in survey.new or [a,b,1] not in manifest:continue
        adjacent=survey.unpack(survey.old/f'{a}_{b}.bin',2049)
        edge[:]=adjacent[opposite] if a==i else adjacent[:,opposite]
    encoded,holes = survey.image(i,j,1)
    assert holes == 0
    staged[dest] = (survey.pack(field),encoded)
    print(i,j,'metres',field.min(),field.max(),'elevation + ortho bytes',len(staged[dest][0]),len(encoded))

for dest,(binary,image) in staged.items():
    dest.with_suffix('.bin').write_bytes(binary)
    dest.with_suffix('.webp').write_bytes(image)
for row in manifest:
    if tuple(row[:2]) in survey.new:row[2]=1
index.write_text(json.dumps(manifest,separators=(',',':')),encoding='utf8')

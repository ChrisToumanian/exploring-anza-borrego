"""Compare display luma and warm/cool separation on matched side captures."""
from pathlib import Path
from PIL import Image
import numpy as np
import sys
from scipy.ndimage import gaussian_filter

regions=[
    ('west upper',340,106,756,295),
    ('west lower',364,340,744,535),
    ('join upper',711,200,799,323),
    ('join lower',726,372,811,530),
    ('edge upper',857,200,945,323),
    ('edge lower',912,372,997,530),
    ('fold upper',960,195,1300,353),
    ('fold lower',1020,378,1340,532),
    ('left pillar',40,172,190,514),
]
for path in ['docs/screenshots/west-angles.jpg',*sys.argv[1:]]:
    print(Path(path).name)
    with Image.open(path) as image:
        if image.size != (1701, 1097):
            raise ValueError(f'Expected 1701 x 1097 foldSide capture, got {image.size}')
        p=np.asarray(image.convert('RGB'),dtype=float)
    y=p@np.array([.2126,.7152,.0722])
    smooth=gaussian_filter(y,2)
    print('Panel           RGB             mean  p10  p50 p90    R-B   (R-B)/Y   dark mid bright')
    for name,x0,y0,x1,y1 in regions:
        r=np.s_[y0:y1,x0:x1]
        rgb=p[r]
        luma=y[r]
        rb=rgb[:,:,0]-rgb[:,:,2]
        lo,hi=np.percentile(smooth[r],[25,75])
        masks=[smooth[r]<lo,(smooth[r]>=lo)&(smooth[r]<=hi),smooth[r]>hi]
        parts=[100*rb[m].mean()/luma[m].mean() for m in masks]
        print(f'{name:12}',*(f'{v:5.1f}' for v in (*rgb.mean((0,1)),luma.mean(),*np.percentile(luma,[10,50,90]),rb.mean(),100*rb.mean()/luma.mean(),*parts)))

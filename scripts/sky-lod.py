"""Build the Low preset's Radiance mip from the shipped linear RGBE data."""
from pathlib import Path
import cv2
import numpy as np

materials = Path(__file__).resolve().parents[1] / 'public' / 'materials'
for name in ('sunset', 'sky'):
    src = cv2.imread(str(materials / (name + '.hdr')), cv2.IMREAD_UNCHANGED)
    if src is None or src.shape != (2048, 4096, 3) or not np.isfinite(src).all():
        raise ValueError('Unexpected source panorama ' + name)
    if name == 'sunset':
        # Match the red-channel solar limiter in light.js before area
        # integration so a single hot solar pixel cannot flood a 4x4 cell.
        src *= (20 / np.maximum(src[:, :, 2], 20))[:, :, None]
    mip = cv2.resize(src, (1024, 512), interpolation=cv2.INTER_AREA)
    target = materials / (name + '-low.hdr')
    if not cv2.imwrite(str(target), mip):
        raise OSError(target)
    print(target.name, target.stat().st_size)

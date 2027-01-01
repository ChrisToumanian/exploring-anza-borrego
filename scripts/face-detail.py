"""CPU-only face/edge comparison on matched foldSide opening captures."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, maximum_filter, uniform_filter


PANELS = [
    ('upper left', 335, 99, 937, 202, 210, 191),
    ('upper right', 566, 99, 1220, 202, 210, 191),
    ('lower', 352, 340, 1050, 472, 448, 196),
]


def fields(path):
    with Image.open(path) as im:
        if im.size != (1701, 1097):
            raise ValueError(f'Expected matching 1701 x 1097 foldSide capture, got {im.size}')
        y = np.asarray(im)[:, :, :3] @ np.array([.2126, .7152, .0722])
    light = np.maximum(40, blur(y, 9))
    denoise = blur(y, .72)
    fine = denoise - blur(y, 2.3)
    gradient = np.hypot(*np.gradient(denoise))
    edge = np.hypot(*np.gradient(blur(y, 2.6)))
    neighborhood = maximum_filter(edge, size=11)
    patch = np.sqrt(uniform_filter((fine / light) ** 2, size=9).clip(0))
    return y, light, fine, gradient, edge, neighborhood, patch


def rms(a):
    return np.sqrt(np.mean(a * a))


def compare():
    reference = {}
    for frame, path in enumerate(['docs/screenshots/west-angles.jpg', *sys.argv[1:]]):
        y, light, fine, sharp, edge, neighborhood, patch = fields(path)
        print(Path(path).name)
        print('Panel                mean flat% p10% p50% p90% edge90 rel90% ratio')
        for name, x, z, u, v, w, h in PANELS:
            for i, (cx, cy) in enumerate(((x, z), (u, v))):
                area = np.s_[cy:cy+h, cx:cx+w]
                label = f'{"photo" if i else "west"} {name}'
                # Select interior and edge pixels in the original control only.
                # Use the same pixels in each candidate to avoid moving the goal.
                if not frame:
                    flat = neighborhood[area] < np.percentile(neighborhood[area], 25)
                    crease = edge[area] > np.percentile(edge[area], 90)
                    reference[label] = flat, crease
                flat, crease = reference[label]
                detail = fine[area]
                values = [
                    y[area].mean(),
                    100 * rms((detail / light[area])[flat]),
                    *np.percentile(100 * patch[area][flat], (10, 50, 90)),
                    np.percentile(sharp[area][crease], 90),
                    np.percentile(100 * (sharp[area] / light[area])[crease], 90),
                    rms(detail[crease]) / rms(detail[flat]),
                ]
                print(f'{label:18}', ' '.join(f'{q:5.2f}' for q in values))


if __name__ == '__main__':
    compare()

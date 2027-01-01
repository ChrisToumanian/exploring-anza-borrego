"""Fetch San Diego County 50 cm OPR data and pack three Fish Creek height grids."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio as rio
from rasterio.transform import from_origin
from rasterio.windows import Window

from download import cache, download, usgs
from terrain import pack


X, Z = 31872, -4608
SPAN, STEP, COUNT = 1536, 0.5, 3
CELLS = int(SPAN / STEP)


def sources():
    base = usgs + 'OPR/Projects/CA_SanDiegoCo_D24/'
    for east in range(581, 584):
        for north in range(649, 655):
            project = 1 if north == 654 else 2
            name = f'USGS_OPR_CA_SanDiegoCo_D24_11SNS{east}{north}.tif'
            yield base + f'CA_SanDiegoCo_{project}_D24/TIFF/' + name


def mosaic(paths):
    # One extra pixel on each side. The OPR samples are at +/- 25 cm
    # from each grid vertex, including vertices on survey tile boundaries.
    left = 550000 + X - STEP
    top = 3650000 - Z + STEP
    rows, cols = COUNT * CELLS + 2, CELLS + 2
    pixels = np.full((rows, cols), np.nan, dtype=np.float32)
    for path in paths:
        with rio.open(path) as src:
            col = round((src.bounds.left - left) / STEP)
            row = round((top - src.bounds.top) / STEP)
            expected = from_origin(left + col * STEP, top - row * STEP, STEP, STEP)
            if src.transform != expected:
                raise ValueError(f'{path.name} is off the 50 cm survey grid')
            x0, x1 = max(0, col), min(cols, col + src.width)
            y0, y1 = max(0, row), min(rows, row + src.height)
            window = Window(x0 - col, y0 - row, x1 - x0, y1 - y0)
            pixels[y0:y1, x0:x1] = src.read(1, window=window, masked=True).filled(np.nan)
    missing = pixels.size - np.count_nonzero(np.isfinite(pixels))
    if missing or pixels.min() < -256 or pixels.max() >= 3840:
        raise ValueError(f'Incomplete or invalid OPR coverage ({missing} missing samples)')
    return pixels


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=cache / 'gorge',
                        help='Output directory, e.g. --out public/land')
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    urls = list(sources())
    with ThreadPoolExecutor(4) as workers:
        list(workers.map(download, urls))
    pixels = mosaic(cache / url.rsplit('/', 1)[1] for url in urls)

    # Adjacent tiles use the same two rows of source centres for their
    # shared edge. Average before terrain.pack's 1/16 metre quantization.
    previous = None
    for index in range(COUNT):
        block = pixels[index * CELLS:(index + 1) * CELLS + 2]
        h = (block[:-1, :-1] + block[1:, :-1] + block[:-1, 1:] + block[1:, 1:]) * .25
        if previous is not None and not np.array_equal(previous, h[0]):
            raise ValueError(f'Mismatched edge at gorge{index}')
        previous = h[-1].copy()
        dest = out / f'gorge{index}.bin'
        pack(h, dest)
        print(f'{dest.name} ({X}, {Z + index * SPAN}) {h.shape} '
              f'{h.min():.3f} to {h.max():.3f} m, {dest.stat().st_size} bytes', flush=True)


if __name__ == '__main__':
    main()

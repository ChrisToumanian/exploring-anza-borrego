"""Pack a distant 3DEP horizon and the Sentinel-2 water footprint on 2025-07-23."""
from pathlib import Path
import numpy as np
import rasterio as rio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from scipy.ndimage import label, binary_fill_holes
from download import cache, download, usgs
from terrain import pack

side, step = 1024, 192
x0, z0 = -55296, -98304
frame = from_origin(550000+x0-step/2, 3650000-z0+step/2, step, step)


def elevation():
    heights = np.full((side, side), -9999, dtype=np.float32)
    for lat in [33, 34]:
        for lon in [116, 117]:
            name = f'n{lat}w{lon}'
            file = f'USGS_13_{name}.tif'
            download(usgs+f'13/TIFF/current/{name}/'+file)
            with rio.open(cache/file) as src:
                reproject(rio.band(src, 1), heights, dst_transform=frame,
                          dst_crs='EPSG:32611', src_nodata=src.nodata,
                          dst_nodata=-9999, init_dest_nodata=False,
                          resampling=Resampling.bilinear, num_threads=3)
    heights[heights < -200] = 0
    return heights


def near_ir():
    # Read only the 160 m overviews, ~1 MB per tile, and cache the mosaic.
    path = cache/'salton-20250723-b08.npy'
    if path.exists():
        return np.load(path)
    band = np.zeros((side, side), dtype=np.uint16)
    for tile in ['NS', 'PS', 'NT', 'PT']:
        url = ('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
               f'11/S/{tile}/2025/7/S2B_11S{tile}_20250723_0_L2A/B08.tif')
        with rio.open(url) as src:
            assert src.overviews(1)[-1] == 16
            n = round(src.width/16)
            overview = src.read(1, out_shape=(n, n))
            scale = src.width/n
            reproject(overview, band, src_transform=src.transform*rio.Affine.scale(scale),
                      src_crs=src.crs, dst_transform=frame, dst_crs='EPSG:32611',
                      src_nodata=0, init_dest_nodata=False, resampling=Resampling.bilinear)
    np.save(path, band)
    return band


if __name__ == '__main__':
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                 CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_CACHEMAX=2**28):
        band, h = near_ir(), elevation()
    # Dark near-IR connected to open water. A DEM-only contour includes
    # retired shorelines at different heights on different survey tiles.
    zones, _ = label((h < -65) & (band > 0) & (band < 940))
    sea = zones[round((-34000-z0)/step), round((60000-x0)/step)]
    assert sea != 0
    water = binary_fill_holes(zones == sea)
    area = water.sum()*step**2/1e6
    iz, ix = np.where(water)
    print(f'{area:.1f} km2, X {x0+step*ix.min()}..{x0+step*ix.max()}, '
          f'Z {z0+step*iz.min()}..{z0+step*iz.max()}')
    assert 680 < area < 900
    # One spare value in the signed terrain codec. This never enters
    # heightAt, the driveable area ends well short of the lake.
    h = np.maximum(h, -73)
    h[water] = -128
    file = Path(__file__).resolve().parents[1]/'public/land/salton.bin'
    pack(h, file)
    print(file, file.stat().st_size)

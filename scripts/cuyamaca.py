"""Build the west-basin shoreline and meadow cover in the game's UTM frame."""
from pathlib import Path
import json
import zlib

import numpy as np
import rasterio as rio
from rasterio.features import shapes
from rasterio.windows import from_bounds
from scipy import ndimage as nd
from shapely.geometry import shape

root = Path(__file__).resolve().parents[1]
cache = root/'.cache'
west, north = -14500, -3600
width, height = 920, 630
step = 10


def band(name):
    # Same overpass as satellite.webp. Use full 10 m cells for the lake.
    local = cache/'cuyamaca'/f'{name}.npy'
    if local.exists():
        return np.load(local)
    local.parent.mkdir(exist_ok=True)
    url = ('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
           f'11/S/NS/2025/7/S2B_11SNS_20250723_0_L2A/{name}.tif')
    left, top = 550000 + west, 3650000 - north
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                 GDAL_HTTP_MAX_RETRY=2), rio.open(url) as src:
        w = from_bounds(left, top-height*step, left+width*step, top, transform=src.transform)
        assert src.crs.to_epsg() == 32611 and w.width == width and w.height == height
        data = src.read(1, window=w)
        np.save(local, data)
        return data


def build():
    dem = np.load(cache/'wide'/'regional.npy', mmap_mode='r')
    red, infrared = band('B04').astype('f'), band('B08').astype('f')
    x, z = np.meshgrid(west+5+step*np.arange(width), north+5+step*np.arange(height))
    ground = nd.map_coordinates(dem, ((z+61440)/20, (x+18432)/20), order=1)
    # Reject shadowed timber with elevation and connectivity. Keep the
    # peninsula and the exposed basin east of the dike as dry land.
    regions, _ = nd.label((infrared < 1000) & (ground > 1395) & (ground < 1420))
    seed = regions[345, 370]  # x -10795, z -145
    assert seed > 0
    lake = regions == seed
    assert 3300 < lake.sum() < 3800
    signed = nd.distance_transform_edt(lake) - nd.distance_transform_edt(~lake)
    signed = nd.gaussian_filter(signed - .5*np.sign(signed), .58)
    shore = np.clip(np.rint(128 + 10*step*signed), 0, 255).astype('u1')
    crop = shore[310:440, 280:410]
    assert np.count_nonzero(crop) == np.count_nonzero(shore)

    # Match the 20 m regional colour layer. Retain canopy and meadow
    # differences without storing a second colour photograph.
    ndvi = (infrared-red) / np.maximum(infrared+red, 1)
    cover = ndvi.reshape(height//2, 2, width//2, 2).mean(axis=(1, 3))
    cover = np.clip(np.rint((cover-.10)*300), 0, 255).astype('u1')
    packed = zlib.compress(crop.tobytes()+cover.tobytes(), 9)
    (root/'public/land/cuyamaca.bin').write_bytes(packed)
    # Simplify only for map display. Positive Z points south.
    frame = rio.Affine(step, 0, west, 0, step, north)
    polygon, = (shape(p) for p, _ in shapes(lake.astype('u1'), mask=lake, transform=frame))
    shore = polygon.simplify(15).exterior.coords
    outline = [[int(x), int(z)] for x, z in shore[:-1]]
    (root/'src/cuyamaca-map.json').write_text(json.dumps(outline, separators=(',', ':'))+'\n')
    print(f'{lake.sum()*step**2} m² open water, {len(packed)} bytes')


if __name__ == '__main__':
    build()

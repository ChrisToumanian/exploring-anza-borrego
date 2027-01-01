from download import download, usgs
from concurrent.futures import ThreadPoolExecutor
from terrain import regional
with ThreadPoolExecutor(2) as ex:list(ex.map(download,[usgs+f'13/TIFF/current/n{n}w116/USGS_13_n{n}w116.tif' for n in [33,34]]))
regional()

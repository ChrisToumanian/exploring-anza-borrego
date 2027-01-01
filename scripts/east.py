"""Fill the eastern edge of the San Diego lidar mosaic with Salton Sea EarthMRI."""
from download import usgs, download
import requests, re, concurrent.futures as cf
index=requests.get(usgs+'1m/Projects/CA_SaltonSea_EarthMRI_2021_D21/0_file_download_links.txt',timeout=30).text.splitlines()
with cf.ThreadPoolExecutor(3) as ex:list(ex.map(download,[s for s in index if re.search('x58y36[3-7]',s)]))

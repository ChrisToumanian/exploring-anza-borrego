from aerial import catalog,fetch_overview
from concurrent.futures import ThreadPoolExecutor
# Border quads that fall outside the driving polygon but can still be visible.
with ThreadPoolExecutor(3) as ex:
    list(ex.map(fetch_overview,[f for f in catalog() if f['id'][5:15] in ['3311660_ne','3311653_sw','3311653_se']]))

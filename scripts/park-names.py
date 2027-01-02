"""Derive labels in the new terrain from the USGS domestic names gazetteer."""
import csv,io,json,zipfile
from shapely.geometry import shape,Point
from pyproj import Transformer
from download import download,cache
p=cache/'DomesticNames_CA_Text.zip'
if not p.exists():download('https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/'+p.name)
area=shape(json.loads((cache/'park-borders/park.json').read_bytes()))
convert=Transformer.from_crs(4269,32611,always_xy=True)
names=[]
with zipfile.ZipFile(p) as g:
    file=io.TextIOWrapper(g.open('Text/DomesticNames_CA.txt'),encoding='utf-8-sig')
    for row in csv.DictReader(file,delimiter='|'):
        if row['county_name'] not in ('Riverside','San Diego','Imperial'):continue
        lon,lat=float(row['prim_long_dec']),float(row['prim_lat_dec'])
        if not (-116.7<lon<-115.9 and 32.5<lat<33.65):continue
        x,y=convert.transform(lon,lat)
        x,z=round(x-550000),round(3650000-y)
        if row['feature_class'] not in ('Summit','Valley','Plain','Range','Flat','Ridge','Cliff','Basin','Spring','Gap','Canyon','Locale'):continue
        if not area.contains(Point(x,z)):continue
        names.append([x,z,row['feature_name'],row['feature_class']])
selected = {
    'Alcoholic Pass','Alder Canyon','Combs Peak','Deering Canyon','Fig Tree Valley',
    'Goat Canyon','Jacumba Mountains','Mortero Canyon','Nance Canyon','Ocotillo Flat',
    'Piedras Grandes','Pinyon Spring','Rockhouse Canyon','Santa Catarina Spring',
    'The Thimble','Tierra Blanca Mountains','Tule Canyon','Valley of the Thousand Springs',
    'Villager Peak','Volcanic Hills','Carrizo Gorge','Indian Canyon','Buck Ridge',
    'Butler Canyon','Chariot Mountain','Collins Valley','Cougar Canyon','Coyote Canyon',
    'Garnet Mountain','Granite Mountain','Horse Canyon','Jackass Flat','Lower Willows',
    'Middle Willows','San Ysidro Mountain','Sheep Canyon','Table Mountain','Yucca Valley',
    'Salvador Canyon','Monkey Hill','Bucksnort Mountain','Indian Hill','Red Hill','Medicine Canyon'
}
extra=[[x,z,name]+([True] if kind=='Summit' else []) for x,z,name,kind in names if name in selected]
(cache.parent/'src/park-names.json').write_text('[\n  '+',\n  '.join(json.dumps(r) for r in sorted(extra,key=lambda v:v[1]))+'\n]\n')
print(len(extra))

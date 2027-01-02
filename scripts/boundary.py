"""Rebuild the road and wash extracts and the playable boundary. See docs/boundary.md."""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import requests
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, substring, unary_union

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer"
OVERPASS = "https://overpass-api.de/api/interpreter"
HEADERS = {"User-Agent": "Exploring-Anza-Borrego/0.1 (https://github.com/ChrisToumanian/exploring-anza-borrego)"}
UTM = Transformer.from_crs(4326, 32611, always_xy=True)
# Split the requests to keep individual Overpass responses small. Overlap
# is intentional. A given OSM way is imported once, keyed by its way ID.
QUERIES = {
    "main": 'way["highway"~"^(trunk|primary|secondary|tertiary|motorway)(_link)?$"](32.755,-116.42,33.42,-115.60);',
    "fork": 'way["highway"="primary"](33.094,-116.485,33.110,-116.455);',
    "west": 'way["ref"="CA 78"](33.08,-116.51,33.16,-116.4);',
    "fish": 'way["name"~"Fish Creek|Split Mountain",i](32.965,-116.17,33.18,-115.99);',
    "base": 'way["highway"~"^(track|unclassified|service|tertiary|secondary|residential|road)$"]["name"](32.78,-116.48,33.16,-116.08);',
    "ow": 'way["highway"~"^(track|unclassified|service|residential|road|path|tertiary)$"]["name"](33.118,-116.225,33.298,-115.92);',
    "fonts": 'way["highway"]["name"](33.21,-116.33,33.412,-116.15);',
    "links": 'way["highway"="track"]["name"](33.113,-116.38,33.36,-115.795);',
    "southeast": 'way["highway"="track"]["name"](32.79,-116.13,33.159,-115.68);',
    "north": 'way["highway"="track"]["name"](33.29,-116.2,33.4,-115.93);',
    "local": 'way["highway"~"^(track|unclassified|service)$"](33.148,-116.20,33.246,-116.054);',
}


def read(cache, key, endpoint, params):
    path = cache / (key + ".json")
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    r = requests.get(endpoint, params=params, headers=HEADERS, timeout=120)
    r.raise_for_status()
    data = r.json()
    if any(data.get(k) for k in ("error", "remark", "exceededTransferLimit")):
        raise RuntimeError("Incomplete response from " + endpoint)
    path.write_text(r.text, encoding="utf-8")
    return data


def projected(lon, lat):
    e, n = UTM.transform(lon, lat)
    return e - 550000, 3650000 - n


def points(line):
    return [[round(x, 2), round(z, 2)] for x, z in line.coords]


def read_ways(cache):
    ways = {}
    dates = []
    for name, query in QUERIES.items():
        result = read(cache, name, OVERPASS, {"data": "[out:json][timeout:90];" + query + "out geom;"})
        dates.append(result["osm3s"]["timestamp_osm_base"])
        for way in result["elements"]:
            xy = [projected(node["lon"], node["lat"]) for node in way["geometry"]]
            ways[way["id"]] = way["tags"], LineString(points(LineString(xy)))
    print("OSM snapshots", min(dates), "to", max(dates))
    return ways


def crop(line, a, b):
    return substring(line, line.project(a), line.project(b))


def southern_route(cache, start):
    roads = {}
    for layer, names in [(1, ["State Hwy 78", "Co Hwy S2"]), (2, ["Sweeny Pass Rd", "Imperial Hwy"])]:
        data = read(cache, f"census{layer}", f"{TIGER}/{layer}/query", {
            "geometry": "-116.55,32.70,-116.03,33.18", "geometryType": "esriGeometryEnvelope",
            "inSR": 4326, "spatialRel": "esriSpatialRelIntersects",
            "outSR": 4326, "outFields": "NAME", "returnGeometry": "true", "f": "json",
            "where": "NAME IN (" + ", ".join(f"'{name}'" for name in names) + ")",
        })
        for feature in data["features"]:
            [path] = feature["geometry"]["paths"]
            name = feature["attributes"]["NAME"]
            if name in roads:
                raise ValueError("Recheck TIGER joins for " + name)
            roads[name] = LineString([projected(*xy) for xy in path])
    s2 = roads["Co Hwy S2"]
    sw, imperial = roads["Sweeny Pass Rd"], roads["Imperial Hwy"]
    bend = s2.intersection(sw)
    junction = sw.intersection(imperial)
    route = crop(s2, s2.intersection(roads["State Hwy 78"]), bend)
    # 1 m LiDAR road profile replaces a 1.35 km TIGER chord near Agua Caliente.
    correction = [(9360,1204),(9440,1194),(9560,1183),(9700,1169),(9820,1158),
                  (9900,1149),(9960,1144),(10020,1140),(10060,1137),(10100,1135),
                  (10140,1137),(10200,1141),(10280,1148),(10360,1155),(10460,1161),
                  (10540,1160),(10660,1157),(10760,1155),(10800,1153)]
    a, b = (route.project(Point(correction[i])) for i in (0, -1))
    assert 1400 < b-a < 1500
    first, last = points(substring(route, 0, a)), points(substring(route, b, route.length))
    # Snap the TIGER junction to the OSM junction to avoid a small gap.
    stage = LineString([start, *first[1:-1], *correction, *last[1:]])
    pass_road = LineString(points(crop(sw, bend, junction)))
    end = crop(imperial, junction, Point(34100,21820))
    return stage, pass_road, LineString(points(end))


def merge(lines):
    return linemerge(MultiLineString(lines))


def build_limits(cache, ways):
    # Follow the eastbound carriageway through the short split in 78.
    # Keep the parallel westbound pavement as a separate line.
    westbound = (480772058, 480772061, 1110467699)
    h78 = merge([path for i, (t, path) in ways.items() if t.get("name") == "Route 78"
                 and t.get("highway") == "primary" and "78" in t.get("ref", "") and i not in westbound])
    split = merge([ways[i][1] for i in westbound])
    assert h78.geom_type == "LineString" and h78.coords[0][0] < 0
    stage, sweeny, imperial = southern_route(cache, h78.coords[0])

    # Both directions of SR 86 extend beyond the junction with SR 78.
    h86 = merge([line for t,line in ways.values() if t.get("highway") == "trunk"
                 and "86" in t.get("ref", "") and t.get("oneway") == "yes"])
    legs = h86.intersection(box(-3000, -42250, 68000, 5000))
    south, north = sorted(legs.geoms, key=lambda a: a.coords[0][0])
    assert south.coords[-1][0] == north.coords[0][0] == 68000
    s22 = merge([path for t,path in ways.values() if t.get("ref") == "CR S22"
                 and t.get("name") in ("Borrego Salton Seaway", "South Marina Drive")])
    if s22.coords[0][0] > s22.coords[-1][0]:
        s22 = s22.reverse()
    s22 = substring(s22, 0, s22.project(s22.intersection(north)))
    sm = merge([line for t,line in ways.values() if t.get("name") == "Split Mountain Road"])
    fork = sm.project(Point(ways[560629537][1].coords[-1]))
    paved = substring(sm, sm.length, fork)
    dirt = substring(sm, fork, 0)
    highways = [
        ("State Route 78", h78), ("Great Southern Overland Stage Route", stage),
        ("Sweeney Pass Road", sweeny), ("Imperial Highway", imperial),
        ("State Route 78", split), ("State Route 86", south), ("State Route 86", north),
        ("Borrego Salton Sea Way", s22), ("Split Mountain Road", paved),
    ]
    # Non-road sides are deliberate game limits. Leave both sides of 86
    # inside the play area and include Superstition Mountain on the return.
    # Follow the west side of Borrego Springs past Galleta Meadows, then
    # rejoin the existing diagonal to Clark Dry Lake at the same bearing.
    region = Polygon([stage.coords[0], (5100,-26300), (5920,-35550),
                      (8740,-35705), (9153.5,-35950), (11800,-42250),
                      *north.reverse().coords, south.coords[-1], (59900,5800),
                      *imperial.reverse().coords, *sweeny.reverse().coords, *stage.reverse().coords])
    assert region.is_valid
    ring = unary_union([region, south, north, h78, s22]).buffer(44, quad_segs=7).simplify(.34)
    assert ring.geom_type == "Polygon" and not ring.interiors
    data = points(orient(ring, sign=1).exterior)[:-1]
    region = Polygon(data)
    assert region.is_valid and region.exterior.is_ccw and 2700e6 < region.area < 2800e6
    for name, path in highways:
        assert region.contains(path) and region.exterior.distance(path) >= 43.5, name
    assert all(line.intersects(side) for line in (h78, s22) for side in (south, north))
    return region, data, [{"name": n, "points": points(g)} for n,g in highways], dirt


def build_routes(region, ways, dirt):
    # Three unnamed OSM sand tracks reach Blow Sand Hill. The shared
    # destination label is ours. No straight lines to the summit are added.
    hill = {435424985, 673545823, 673545824}
    extra = {"Buckboard Trail", "Wells Fargo Trail", "Agua Caliente Springs Airport", "Rockhouse Canyon Road"}
    paths = defaultdict(list)
    for i, (tags, path) in ways.items():
        name = "Blow Sand Hill" if i in hill else tags.get("name", "").strip()
        if not name or name.isnumeric() or name == "Split Mountain Road":
            continue
        if tags.get("highway") != "track":
            if tags.get("highway") not in ("residential", "service", "unclassified", "road"):
                continue
            if tags.get("surface") not in ("dirt", "sand", "unpaved", "ground", "gravel") and name not in extra:
                continue
        if any(tags.get(k) in ("no", "private") for k in ("access", "vehicle", "motor_vehicle")):
            continue
        if tags.get("surface") in ("paved", "asphalt", "concrete"):
            continue
        paths["Fonts Point Wash" if name == "Fonts Wash" else name].append(path)
    paths["Split Mountain Road"] = [dirt]
    allowed = region.buffer(-5)
    routes = []
    for name in sorted(paths):
        drawing = merge(paths[name])
        if not allowed.covers(drawing):
            drawing = drawing.intersection(allowed)
        for line in drawing.geoms if hasattr(drawing, "geoms") else [drawing]:
            if line.geom_type != "LineString" or line.length < 25:
                continue
            if name == "Fish Creek Wash" and line.coords[0][0] > line.coords[-1][0]:
                line = line.reverse()
            routes.append({"name": name, "points": points(line)})
    return routes


def array_text(items):
    return "[\n" + ",\n".join(json.dumps(row, separators=(",", ":")) for row in items) + "\n]"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache" / "road-sources")
    parser.add_argument("--out", type=Path, default=SRC)
    parser.add_argument("--limits-only", action="store_true",
                        help="Refresh the polygon alone if mapped roads are unchanged")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    ways = read_ways(args.cache)
    region, data, highways, dirt = build_limits(args.cache, ways)
    routes = build_routes(region, ways, dirt)
    wash = next(road for road in routes if road["name"] == "Fish Creek Wash")
    assert wash["points"][-1] == highways[-1]["points"][-1] == points(dirt)[0]
    print(len(data), "vertices,", round(region.area / 1e6, 2), "km2,", region.bounds)
    args.out.mkdir(parents=True, exist_ok=True)
    if args.limits_only:
        if routes != json.loads((SRC/'roads.json').read_bytes()) or highways != json.loads(
                (ROOT/'scripts/highways-mapped.json').read_bytes()):
            raise ValueError("Road changes require a complete rebuild")
    # Keep an explicit preview folder useful for inspecting upstream nodes.
    # A rebuild into src must publish one shared fitted path to every consumer.
    if not args.limits_only and args.out.resolve() == SRC.resolve():
        from grades import bridge_matches
        from highway_curves import curves
        bridges = bridge_matches(highways, args.cache)
        fitted = curves(highways, routes, bridges, data)
        (ROOT/"scripts/highways-mapped.json").write_text(array_text(highways)+"\n", encoding="utf-8")
        (args.out/"bridges.json").write_text(array_text(bridges)+"\n", encoding="utf-8")
        highways = fitted
        print("Rebuild profile and deck data with python scripts/grades.py and node scripts/openings.mjs.")
    (args.out / "boundary-data.js").write_text(
        "// Generated by scripts/boundary.py. See docs/boundary.md.\n"
        "export const boundary = " + array_text(data) + ";\n", encoding="utf-8")
    if args.limits_only:
        return
    for name, items in (("roads", routes), ("highways", highways)):
        distance = sum(LineString(row["points"]).length for row in items)
        print(name, len(items), "lines,", round(distance / 1000, 2), "km")
        (args.out / (name+".json")).write_text(array_text(items)+"\n", encoding="utf-8")


if __name__ == "__main__":
    main()

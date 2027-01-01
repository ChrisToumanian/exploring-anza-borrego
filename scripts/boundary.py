"""Rebuild game limits and the separate OpenStreetMap vehicle route extract."""
from collections import defaultdict
from pathlib import Path
import json

import requests
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, substring

SRC = Path(__file__).resolve().parents[1] / "src"
TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation_LargeScale/MapServer"
OVERPASS = "https://overpass-api.de/api/interpreter"
HEADERS = {"User-Agent": "Exploring-Anza-Borrego/0.1 (https://github.com/ChrisToumanian/exploring-anza-borrego)"}
MERCATOR = Transformer.from_crs(4326, 3857, always_xy=True)
UTM = Transformer.from_crs(4326, 32611, always_xy=True)
FROM_MERCATOR = Transformer.from_crs(3857, 32611, always_xy=True)


def fetch(endpoint, params):
    response = requests.get(endpoint, params=params, headers=HEADERS, timeout=90)
    response.raise_for_status()
    data = response.json()
    if any(data.get(k) for k in ("error", "remark", "exceededTransferLimit")):
        raise RuntimeError("Incomplete response from " + endpoint)
    return data


def world(e, n):
    return (e - 550000, 3650000 - n)


def roads_from_census(layer, names):
    data = fetch(f"{TIGER}/{layer}/query", {
        "geometry": "-116.55,32.70,-116.03,33.18", "geometryType": "esriGeometryEnvelope",
        "inSR": 4326, "spatialRel": "esriSpatialRelIntersects",
        "outSR": 4326, "outFields": "NAME", "returnGeometry": "true", "f": "json",
        "where": "NAME IN (" + ", ".join(f"'{name}'" for name in names) + ")",
    })
    roads = {}
    for feature in data["features"]:
        [path] = feature["geometry"]["paths"]
        name = feature["attributes"]["NAME"]
        if name in roads:
            raise ValueError(f"Recheck TIGER joins for {name}")
        roads[name] = LineString([world(*UTM.transform(x, y)) for x, y in path])
    return [roads[name] for name in names]


def east_edge():
    # Inner contour of the red line in the 1174 x 1009 reference. Shift west
    # by two pixels to stay inside the ink despite simplifying and map error.
    pixels = [
        (825,107),(823,114),(802,145),(802,163),(804,171),(815,188),(825,198),
        (839,208),(857,226),(888,266),(909,286),(914,298),(918,324),(918,346),
        (925,414),(925,553),(928,596),(933,624),(937,692),(936,762),(930,814),
        (927,825),(922,864),(918,881),(915,934),(913,941),(913,963),(915,979),
    ]
    x, y = MERCATOR.transform(-116.475489, 33.096709)
    s = 0.0179224  # pixels per Web Mercator metre
    return LineString([world(*FROM_MERCATOR.transform(x + (u - 2 - 166.18) / s,
                                                      y - (v - 235.69) / s))
                       for u, v in pixels])


def enclosed_area(arcs):
    return Polygon([xy for arc in arcs for xy in list(arc.coords)[:-1]])


def build_limits():
    hwy78, s2 = roads_from_census(1, ["State Hwy 78", "Co Hwy S2"])
    sweeny, imperial = roads_from_census(2, ["Sweeny Pass Rd", "Imperial Hwy"])
    east = east_edge()
    # The Census alias "Co Hwy S2" continues east along the old alignment.
    # Follow the pavement south at its junction with Sweeny Pass Road.
    pieces = [hwy78, east, imperial, sweeny, s2]
    arcs = []
    for i, road in enumerate(pieces):
        a = road.intersection(pieces[i-1])
        b = road.intersection(pieces[(i+1) % len(pieces)])
        if a.geom_type != "Point" or b.geom_type != "Point":
            raise ValueError("Recheck road junctions before updating limits")
        arcs.append(substring(road, road.project(a), road.project(b)))
    region = enclosed_area(arcs)
    assert region.is_valid and 790e6 < region.area < 810e6
    # TIGER bridges this gentle S2 bend with a 1.35 km straight segment.
    # Retain the more restrictive of that chord and the road picked from
    # USGS 1 m ground profiles at the x55/x56 tile seam (see the notes).
    s2_bend = [
        (9360, 1204), (9440, 1194), (9560, 1183), (9700, 1169),
        (9820, 1158), (9900, 1149), (9960, 1144), (10020, 1140),
        (10060, 1137), (10100, 1135), (10140, 1137), (10200, 1141),
        (10280, 1148), (10360, 1155), (10460, 1161), (10540, 1160),
        (10660, 1157), (10760, 1155), (10800, 1153),
    ]
    # The ring runs east to west along S2. Replace the single long chord
    # in the rendered road too so its visible path follows the pavement.
    route = arcs[4].reverse()
    start = route.project(Point(s2_bend[0]))
    end = route.project(Point(s2_bend[-1]))
    assert 1400 < end - start < 1500
    before = list(substring(route, 0, start).coords)
    after = list(substring(route, end, route.length).coords)
    stage = LineString(before[:-1] + s2_bend + after[1:])
    region = region.intersection(enclosed_area([*arcs[:-1], stage.reverse()]))
    # Allow for centerline width and only then simplify sub-metre bends.
    clipped = orient(region.buffer(-6).simplify(0.25), sign=1)
    points = [[round(x, 2), round(z, 2)] for x, z in list(clipped.exterior.coords)[:-1]]
    first = points.index(min(points))
    points = points[first:] + points[:first]
    result = Polygon(points)
    assert result.is_valid and result.within(region) and result.exterior.is_ccw
    assert result.boundary.distance(region.boundary) > 5.5
    # The road can be seen beyond the limit from inside the play area.
    # Preserve 2 km past each end of SR 78 and the far end of S2.
    north = substring(hwy78, hwy78.project(Point(arcs[0].coords[0])) - 2000,
                      hwy78.project(Point(arcs[0].coords[-1])) + 2000)
    south = substring(imperial, imperial.length, imperial.project(Point(arcs[2].coords[0])) - 2000)
    highways = [
        {"name": name, "points": [[round(x, 2), round(z, 2)] for x, z in line.coords]}
        for name, line in [("State Route 78", north), ("Great Southern Overland Stage Route", stage),
                           ("Sweeney Pass Road", arcs[3].reverse()), ("Imperial Highway", south)]
    ]
    assert min(LineString(h["points"]).distance(result) for h in highways) > 5.5
    return result, points, highways


def build_routes(region):
    # OpenStreetMap contributors, ODbL 1.0. This extract is kept separate
    # from the TIGER-derived game boundary and all imagery and elevation data.
    query = ('[out:json][timeout:60];way["highway"~"^(track|unclassified|service|'
             'tertiary|secondary|residential|road)$"]["name"]'
             '(32.78,-116.48,33.16,-116.08);out geom;')
    response = fetch(OVERPASS, {"data": query})
    by_name = defaultdict(list)
    for way in response["elements"]:
        tags = way["tags"]
        name = tags["name"].strip()
        if not name or name.isnumeric() or name == "Great Southern Overland Stage Route":
            continue
        if any(tags.get(k) in ("no", "private") for k in ("access", "vehicle", "motor_vehicle")):
            continue
        path = [world(*UTM.transform(n["lon"], n["lat"])) for n in way["geometry"]]
        by_name[name].append(path)
    routes = []
    inset = region.buffer(-4)
    for name in sorted(by_name):
        drawing = linemerge(MultiLineString(by_name[name])).intersection(inset)
        parts = drawing.geoms if hasattr(drawing, "geoms") else [drawing]
        for line in parts:
            if line.geom_type != "LineString" or line.length < 25:
                continue
            coords = [[round(x, 2), round(z, 2)] for x, z in line.coords]
            routes.append({"name": name, "points": coords})
    assert {"Fish Creek Wash", "Split Mountain Road", "Sandstone Canyon",
            "Arroyo Seco del Diablo", "Arroyo Tapiado"} <= {r["name"] for r in routes}
    print("OSM snapshot", response["osm3s"]["timestamp_osm_base"])
    print(len(routes), "polylines,", round(sum(LineString(r["points"]).length
                                            for r in routes) / 1000, 1), "km")
    return routes


def array_text(items):
    return "[\n" + ",\n".join(json.dumps(row, separators=(",", ":")) for row in items) + "\n]"


if __name__ == "__main__":
    limits, data, highways = build_limits()
    print(len(data), "boundary vertices,", round(limits.area / 1e6, 2), "km^2", limits.bounds)
    routes = build_routes(limits)
    (SRC / "boundary-data.js").write_text(
        "// Generated by scripts/boundary.py. See docs/boundary.md.\n"
        "export const boundary = " + array_text(data) + ";\n", encoding="utf-8")
    (SRC / "roads.json").write_text(array_text(routes) + "\n", encoding="utf-8")
    (SRC / "highways.json").write_text(array_text(highways) + "\n", encoding="utf-8")

"""Turns the borders of six Nordic grid regions into the small map in the carbon advisor demo.

Needs shapely, and SE_1, SE_2, SE_3, SE_4, NO_1 and FI.geojson from entsoe-py (MIT licence):
https://github.com/EnergieID/entsoe-py/tree/master/entsoe/geo/geojson

    python scripts/make-regions.py folder-with-geojson src/data/regions.json
"""

import json
import math
import sys
from pathlib import Path

import shapely
from shapely.geometry import shape

EARTH = 6371
LAT0, LON0 = math.radians(62.5), math.radians(17)
REGIONS = ["SE_1", "SE_2", "SE_3", "SE_4", "NO_1", "FI"]
CITIES = {"Stockholm": (18.07, 59.33), "Lulea": (22.15, 65.58)}
DETAIL_KM = 4
SMALLEST_ISLAND_KM2 = 250


def flat(lon, lat):
    """Kilometres east and south of 62.5 N, 17 E, keeping areas true."""
    lon, lat = math.radians(lon), math.radians(lat)
    k = math.sqrt(2 / (1 + math.sin(LAT0) * math.sin(lat) + math.cos(LAT0) * math.cos(lat) * math.cos(lon - LON0)))
    x = EARTH * k * math.cos(lat) * math.sin(lon - LON0)
    y = -EARTH * k * (math.cos(LAT0) * math.sin(lat) - math.sin(LAT0) * math.cos(lat) * math.cos(lon - LON0))
    return x, y


def load(file):
    data = json.loads(file.read_text(encoding="utf8"))
    whole = shapely.union_all([shape(f["geometry"]).buffer(0) for f in data.get("features", [data])])
    return shapely.transform(whole, lambda points: [flat(*p) for p in points])


def draw(region, left, top):
    parts = [p for p in getattr(region, "geoms", [region]) if p.area > SMALLEST_ISLAND_KM2]
    path = ""
    for part in parts:
        holes = [r for r in part.interiors if shapely.Polygon(r).area > SMALLEST_ISLAND_KM2]
        for ring in [part.exterior, *holes]:
            points = [(round(x - left), round(y - top)) for x, y in ring.coords[:-1]]
            points = [p for i, p in enumerate(points) if i == 0 or p != points[i - 1]]
            path += "M" + "L".join(f"{x} {y}" for x, y in points) + "z"
    return path


def main(folder, out):
    regions = [load(Path(folder) / f"{name}.geojson") for name in REGIONS]
    left, top, right, bottom = shapely.total_bounds(regions)
    result = {
        "width": round(right - left),
        "height": round(bottom - top),
        "regions": {name: draw(r.simplify(DETAIL_KM), left, top) for name, r in zip(REGIONS, regions)},
        "places": {name: [round(flat(*at)[0] - left), round(flat(*at)[1] - top)] for name, at in CITIES.items()},
    }
    Path(out).write_text(json.dumps(result), encoding="utf8")


if __name__ == "__main__":
    main(*sys.argv[1:])

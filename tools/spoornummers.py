"""Spoornummers uit OpenStreetMap: perronranden met ref (railway=platform / platform_edge) en sporen met
railway:track_ref, in Nederland. Het spel koppelt daarmee de spoornummers uit de dienstregeling (GTFS) aan het
echte spoor, zodat een trein over de wissels naar het gekozen perronspoor rijdt.
Uitvoer: spoornummers.json {"s": [[soort (0 = perronrand, 1 = spoor), ref, x0, y0, dx, dy, ...], ...]} in RD-meters.
Lukt Overpass niet, dan blijft het vorige bestand staan (exit 0, geen uitvoer)."""
import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from rd import naar_rd  # noqa: E402

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
UA = "ov-simulator-datapijplijn (github.com/brennyc86/ov-simulator)"
VRAAG = """[out:json][timeout:600];
area["ISO3166-1"="NL"][admin_level=2]->.a;
(way["railway"="platform"]["ref"](area.a);
 way["railway"="platform_edge"]["ref"](area.a);
 way["public_transport"="platform"]["train"="yes"]["ref"](area.a);
 way["railway"="rail"]["railway:track_ref"](area.a););
out geom;"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--uit", default="data")
    a = ap.parse_args()
    data = None
    for ronde in range(3):
        for url in OVERPASS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": VRAAG}).encode(), headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=900) as r:
                    data = json.load(r)
                print(f"  spoornummers van {url}", flush=True)
                break
            except Exception as e:  # noqa: BLE001
                print(f"  {url}: {e}", flush=True)
        if data:
            break
        time.sleep(60)
    if not data:
        print("  geen spoornummers (Overpass niet bereikbaar); vorige blijven staan")
        return
    uit = []
    for e in data.get("elements", []):
        t, geo = e.get("tags", {}), e.get("geometry") or []
        if len(geo) < 2:
            continue
        spoor = t.get("railway") == "rail"
        ref = (t.get("railway:track_ref") if spoor else t.get("ref")) or ""
        if not ref.strip():
            continue
        pts, px, py = [], None, None
        for g in geo:
            x, y = (int(round(v)) for v in naar_rd(g["lat"], g["lon"]))
            pts += [x, y] if px is None else [x - px, y - py]
            px, py = x, y
        uit.append([1 if spoor else 0, ref.strip(), *pts])
    os.makedirs(a.uit, exist_ok=True)
    with open(os.path.join(a.uit, "spoornummers.json"), "w", encoding="utf-8") as f:
        json.dump({"uitleg": "[0 perronrand / 1 spoor, ref, x0, y0, dx, dy, ...] RD-meters, uit OSM", "s": uit}, f, separators=(",", ":"))
    print(f"  {sum(1 for x in uit if not x[0])} perronranden en {sum(1 for x in uit if x[0])} sporen met een nummer")


if __name__ == "__main__":
    main()

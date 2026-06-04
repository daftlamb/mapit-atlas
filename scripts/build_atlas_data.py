import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "data" / "atlas" / "atlas-data.js"


PLACES = [
    {
        "id": "italy",
        "key": "Italy",
        "label": "Italy",
        "query": "Italy",
        "bounds": [6.2, 36.2, 18.8, 47.3],
        "aliases": ["Italia"],
        "landMask": "admin",
    },
    {
        "id": "iceland",
        "key": "Iceland",
        "label": "Iceland",
        "query": "Iceland",
        "bounds": [-25, 63, -13, 67.8],
        "aliases": [],
        "landMask": "gshhg",
    },
    {
        "id": "japan",
        "key": "Japan",
        "label": "Japan",
        "query": "Japan",
        "bounds": [128, 30, 146, 46],
        "aliases": ["日本"],
        "landMask": "gshhg",
    },
    {
        "id": "china",
        "key": "China",
        "label": "China",
        "query": "China",
        "bounds": [73, 18, 135, 54],
        "aliases": ["中国", "中國", "PRC", "People Republic of China", "People's Republic of China"],
        "include": ["Taiwan", "Hong Kong", "Macau"],
        "landMask": "admin",
        "policy": {"includes": ["Taiwan, China", "Hong Kong SAR, China", "Macao SAR, China"]},
    },
    {
        "id": "taiwan-china",
        "key": "Taiwan",
        "label": "Taiwan, China",
        "query": "Taiwan",
        "bounds": [119.4, 21.5, 122.4, 25.6],
        "aliases": ["Taiwan", "台湾", "台灣", "中国台湾", "中國台灣"],
        "landMask": "gshhg",
    },
    {
        "id": "hong-kong-sar-china",
        "key": "HongKong",
        "label": "Hong Kong SAR, China",
        "query": "Hong Kong",
        "bounds": [113.75, 22.05, 114.55, 22.6],
        "aliases": ["Hong Kong", "香港", "中国香港", "中國香港"],
        "landMask": "gshhg",
    },
    {
        "id": "macao-sar-china",
        "key": "Macau",
        "label": "Macao SAR, China",
        "query": "Macau",
        "bounds": [113.45, 22.05, 113.65, 22.25],
        "aliases": ["Macau", "Macao", "澳门", "澳門", "中国澳门", "中國澳門"],
        "landMask": "gshhg",
    },
    {
        "id": "mediterranean",
        "key": "Mediterranean",
        "label": "Mediterranean",
        "query": "Mediterranean",
        "bounds": [-6, 30, 37, 46.5],
        "aliases": [],
        "landMask": "gshhg",
    },
]


def read_window_json(path, name):
    text = path.read_text(encoding="utf-8")
    match = re.search(rf"window\.{re.escape(name)}\s*=\s*(.*?);(?:\n|$)", text, re.S)
    if not match:
        return {}
    return json.loads(match.group(1))


def build():
    natural = read_window_json(ROOT / "data" / "natural-earth-regions.js", "NATURAL_EARTH_REGIONS")
    coast = read_window_json(ROOT / "data" / "gshhg-coastlines.js", "GSHHG_COASTLINES")
    land = read_window_json(ROOT / "data" / "gshhg-coastlines.js", "GSHHG_LAND_POLYGONS")
    countries = {}
    for place in PLACES:
      key = place["key"]
      country = {
          "id": place["id"],
          "label": place["label"],
          "query": place["query"],
          "bounds": place["bounds"],
          "aliases": place.get("aliases", []),
          "include": place.get("include", []),
          "landMask": place.get("landMask", "admin"),
          "policy": place.get("policy", {}),
          "admin": natural.get(key),
          "coastline": coast.get(key, []),
          "land": land.get(key, []),
      }
      countries[place["id"]] = country
    aliases = {}
    for country in countries.values():
      names = [country["label"], country["query"], country["id"], *country["aliases"]]
      for name in names:
        aliases[name.lower()] = country["id"]
    payload = {
        "version": 1,
        "source": "local atlas pack: Natural Earth admin + GSHHG h L1 coastline",
        "policy": "domestic-cn",
        "aliases": aliases,
        "countries": countries,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        "window.MAPIT_ATLAS_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUT_PATH}")
    for country in countries.values():
      print(
          f"{country['id']}: admin={len(country['admin'] or [])} coastline={len(country['coastline'])} land={len(country['land'])}"
      )


if __name__ == "__main__":
    build()

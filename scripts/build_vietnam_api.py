"""Static data API: api/vietnam/v1/*.json, also read by the film in projects/cubes/.

Usage: python scripts/build_vietnam_api.py RAW_LINES RAW_CUBES   (numpy, scipy, shapely, pillow, tifffile, imagecodecs, netCDF4, pandas, rasterio)
RAW_LINES is the RAW_DIR of build_lines_data.py.
RAW_CUBES holds: fires/{2022..2025}.csv (NASA FIRMS, VIIRS S-NPP, Vietnam), ntl2024.tif (harmonised night lights, figshare 9828827 v10),
crops/CROPGRIDSv1.08_{rice,coffee}.nc (figshare 22491997 v9).
osm_poi.csv (hospitals are used, from the Geofabrik extract of 2 October 2025: fclass, src, name, x, y), jde/zones.dta (GESIS 10.7802/2762, built-up areas),
wc/N..E...npz (ESA WorldCover 2021, every 16th pixel), loss/{10N,20N,30N}_100E.tif (Hansen GFC-2025-v1.13, lossyear).
One row per land cell of 0.09 x 0.0936 degrees, about 10 x 10 km. null = the source does not cover the cell.
"""
import collections, csv, json, math, sys
from pathlib import Path
import netCDF4, numpy as np, pandas as pd, rasterio, shapely, tifffile
from PIL import Image
from rasterio.features import rasterize
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from shapely.geometry import shape

ROOT, RAW, NEW = Path(__file__).resolve().parents[1], Path(sys.argv[1]), Path(sys.argv[2])
OUT = ROOT / "api/vietnam/v1"; BASE = "https://huylvu.github.io/api/vietnam/v1"
feats = [f for f in json.load(open(ROOT / "other/energy-checking/vietnam-admin-34.geojson"))["features"] if f["properties"].get("ten_tinh")]
geoms = [shapely.make_valid(shape(f["geometry"])) for f in feats]; names = [f["properties"]["ten_tinh"] for f in feats]
CODE = [str(f["properties"].get("ma_tinh") or f["properties"].get("ma") or i + 1).zfill(2) for i, f in enumerate(feats)]
land = shapely.union_all(geoms); shapely.prepare(land); [shapely.prepare(g) for g in geoms]
W, E, N, DY, DX, NR = 102.10, 109.60, 23.45, .09, .0936, 167; NC = math.ceil((E - W) / DX)
lon, lat = W + DX * (np.arange(NC) + .5), N - DY * (np.arange(NR) + .5); X, Y = np.meshgrid(lon, lat); K = math.cos(math.radians(16))
# a cell is land when at least 40% of a 5 x 5 raster inside it is land
share = np.mean([shapely.contains_xy(land, X + a * DX, Y + b * DY) for a in np.linspace(-.4, .4, 5) for b in np.linspace(-.4, .4, 5)], axis=0); mask = share >= .4
rr, cc = np.nonzero(mask); cx, cy = lon[cc], lat[rr]; n = len(cx); cells = cKDTree(np.c_[cx * K, cy])
isl = sorted({(round(math.floor((p.centroid.x - W) / DX) * DX + W + DX / 2, 4), round(N - math.floor((N - p.centroid.y) / DY) * DY - DY / 2, 4)) for g, m in zip(geoms, names) if m in ("Đà Nẵng", "Khánh Hòa")
              for p in shapely.get_parts(g) if p.centroid.x > 109.6 and (p.centroid.y < 12 or p.centroid.x > 111)}, key=lambda p: (-p[1], p[0]))
ix, iy = np.array(isl).T
tree = shapely.STRtree(geoms)

def province(x, y):
    """Index of the province that holds each point, or of the nearest one, and the distance to it in degrees."""
    x, y = np.asarray(x, float), np.asarray(y, float); k = np.full(len(x), -1); far = np.zeros(len(x))
    for i, g in enumerate(geoms): k[shapely.contains_xy(g, x, y)] = i
    out = np.nonzero(k < 0)[0]
    if len(out):
        near, d = tree.query_nearest(shapely.points(x[out], y[out]), return_distance=True, all_matches=False); k[out[near[0]]] = near[1]; far[out[near[0]]] = d
    return k, far
def add(x, y, w):
    """Total per cell; a point on the coast goes to the nearest land cell within 25 km."""
    d, k = cells.query(np.c_[np.asarray(x) * K, y]); w = np.broadcast_to(np.asarray(w, float), d.shape); ok = d < .225
    return np.bincount(k[ok], w[ok], n), float(w[~ok].sum())
def by_prov(x, y, w):
    x, y = np.asarray(x, float), np.asarray(y, float); w = np.broadcast_to(np.asarray(w, float), x.shape); t = np.zeros(len(geoms))
    for s in range(0, len(x), 50000):
        p, d = province(x[s:s + 50000], y[s:s + 50000]); ok = d < .225; t += np.bincount(p[ok], w[s:s + 50000][ok], len(geoms))
    return t
pc, _ = province(cx, cy); pi, _ = province(ix, iy)
def mean_prov(v): return np.bincount(pc, v, len(geoms)) / np.maximum(np.bincount(pc, minlength=len(geoms)), 1)
V, IV, PV, FACT = {}, {}, {}, {}

# people
with tifffile.TiffFile(RAW / "pop2025.tif") as t:
    a = t.asarray().astype(float); sx, sy, _ = t.pages[0].tags["ModelPixelScaleTag"].value; tp = t.pages[0].tags["ModelTiepointTag"].value
a[~(a > 0)] = 0; i, j = np.nonzero(a); x, y, w = tp[3] + (j + .5) * sx, tp[4] - (i + .5) * sy, a[i, j]
V["population"], lost = add(x, y, w); PV["population"] = by_prov(x, y, w); FACT["population"] = dict(total=w.sum(), lost=lost)
# fires seen by satellite: vegetation fires, normal or high confidence, mean per year
Q = [(float(q["longitude"]), float(q["latitude"])) for yr in range(2022, 2026) for q in csv.DictReader(open(NEW / f"fires/{yr}.csv")) if q["type"] == "0" and q["confidence"] != "l"]
x, y = np.array(Q).T; v, lost = add(x, y, .25); V["fires"] = v; PV["fires"] = by_prov(x, y, .25); FACT["fires"] = dict(per_year=len(Q) / 4, lost=lost)
# climate, mean of 2016 to 2025, by season and for the year
near = lambda q, ax: np.abs(ax[:, None] - q[None]).argmin(0)
def sample(r, la, lo):
    """Mean of a regular raster over 3 x 3 points in each cell; sea pixels take the mean of nearby land."""
    m = np.ma.masked_invalid(r); ok = (~np.ma.getmaskarray(m)).astype(float); v = np.ma.filled(m, 0).astype(float); v = np.where(ok > 0, v, gaussian_filter(v * ok, 1.5) / np.maximum(gaussian_filter(ok, 1.5), 1e-6))
    return np.mean([v[near(cy + b * DY, la), near(cx + a * DX, lo)] for a in (-.33, 0, .33) for b in (-.33, 0, .33)], axis=0)
C = {}
for v in ("tmax", "tmin", "ppt"):
    C[v] = 0
    for yr in range(2016, 2026):
        with netCDF4.Dataset(RAW / f"terra/{v}_{yr}.nc") as d: C[v] = C[v] + d[v][:].astype(float) / 10; la, lo = np.array(d["lat"][:]), np.array(d["lon"][:])
SEASON = dict(winter=(12, 1, 2), spring=(3, 4, 5), summer=(6, 7, 8), autumn=(9, 10, 11))
for name, a, f in (("temperature", (C["tmax"] + C["tmin"]) / 2, np.ma.mean), ("rainfall", C["ppt"], np.ma.sum)):
    for k, m in dict(year=range(1, 13), **SEASON).items(): key = name if k == "year" else f"{name}_{k}"; V[key] = sample(f(a[[i - 1 for i in m]], axis=0), la, lo); PV[key] = mean_prov(V[key])
# fine dust, one map a year
PM = {}
for yr in range(1998, 2026):
    with netCDF4.Dataset(RAW / f"pm/{yr}.nc") as d: la, lo = np.array(d["lat"][:]), np.array(d["lon"][:]); a, b = np.searchsorted(la, (7.5, 24.5)); c, e = np.searchsorted(lo, (101.5, 110.5)); v = sample(d["GWRPM25"][a:b, c:e], la[a:b], lo[c:e]); PM[yr] = mean_prov(v)
V["pm25"] = v; PV["pm25"] = PM[2025]
# height above the sea
T_ = np.vstack([np.hstack([np.asarray(Image.open(RAW / f"dem/{x}-{y}.png").convert("RGB")).astype(float) @ [256, 1, 1 / 256] - 32768 for x in range(100, 106)]) for y in range(55, 62)])
def height(x, y): return np.maximum(T_[((1 - np.arcsinh(np.tan(np.radians(y))) / np.pi) / 2 * 32768 - 55 * 256).astype(int), ((x + 180) / 360 * 32768 - 100 * 256).astype(int)], 0)
V["elevation"] = np.mean([height(cx + a * DX, cy + b * DY) for a in np.linspace(-.45, .45, 9) for b in np.linspace(-.45, .45, 9)], axis=0); PV["elevation"] = mean_prov(V["elevation"])
# storms of 34 knots or more passing within 100 km, 1980 to 2025
T = collections.defaultdict(list)
for q in csv.DictReader(open(RAW / "ib.csv")):
    if q["SEASON"].strip().isdigit() and 1980 <= int(q["SEASON"]) <= 2025 and q["USA_WIND"].strip() and float(q["USA_WIND"]) >= 34 and q["TRACK_TYPE"] == "main":
        x, y = float(q["LON"]), float(q["LAT"])
        if 100 < x < 120 and 5 < y < 26: T[q["SID"]].append((x, y))
def storms(px, py):
    c = np.zeros(len(px)); k = np.cos(np.radians(py))
    for t in T.values():
        hit = np.zeros(len(px), bool)
        for (x0, y0), (x1, y1) in zip(t, t[1:] or t):
            ax, ay = (x0 - px) * k, y0 - py; dx, dy = (x1 - px) * k - ax, (y1 - py) - ay; u = np.clip(-(ax * dx + ay * dy) / np.maximum(dx * dx + dy * dy, 1e-12), 0, 1); hit |= np.hypot(ax + u * dx, ay + u * dy) * 111.2 < 100
        c += hit
    return c
V["typhoons"] = storms(cx, cy); IV["typhoons"] = storms(ix, iy); PV["typhoons"] = mean_prov(V["typhoons"])
# rice and coffee, hectares harvested in 2020 (counted once per harvest)
for name in ("rice", "coffee"):
    with netCDF4.Dataset(NEW / f"crops/CROPGRIDSv1.08_{name}.nc") as d:
        la, lo = np.array(d["lat"][:]), np.array(d["lon"][:]); i, j = np.nonzero((la > 8) & (la < 24))[0], np.nonzero((lo > 101.8) & (lo < 110))[0]; a = np.ma.filled(d["harvarea"][i, j], 0).astype(float)
    a[~(a > 0)] = 0; p, q = np.nonzero(a); o = [(u, v) for u in (-.02, -.01, 0, .01, .02) for v in (-.02, -.01, 0, .01, .02)]
    x = np.concatenate([lo[j[q]] + u for u, _ in o]); y = np.concatenate([la[i[p]] + v for _, v in o]); w = np.tile(a[p, q] / 25, 25); ins = shapely.contains_xy(land, x, y)
    # a source square on the coast or the border keeps the part of its hectares that falls inside Vietnam
    V[name], lost = add(x[ins], y[ins], w[ins]); PV[name] = by_prov(x[ins], y[ins], w[ins]); FACT[name] = dict(total=w[ins].sum(), lost=lost)
# earthquakes since 1900 with their centre within 50 km
q = np.array([(float(q["longitude"]), float(q["latitude"])) for q in csv.DictReader(open(RAW / "usgs.csv"))]); qt = cKDTree(np.c_[q[:, 0] * K, q[:, 1]])
for px, py, S in ((cx, cy, V),): S["earthquakes"] = np.array([len(b) for b in qt.query_ball_point(np.c_[px * K, py], 50 / 111.2)], float)
inside = shapely.contains_xy(land, q[:, 0], q[:, 1]); PV["earthquakes"] = by_prov(q[inside, 0], q[inside, 1], 1); FACT["earthquakes"] = dict(inside=int(inside.sum()), all=len(q))
# power plants in operation, MW, from the Grid Atlas file (Global Integrated Power Tracker)
ATLAS = ROOT / "other/energy-checking"; rows = [r for r in json.load(open(ATLAS / "vietnam-integrated-power.json"))["rows"] if r["status"] == "operating"]
def points(key, x, y, w=1):
    V[key], lost = add(x, y, w); PV[key] = by_prov(x, y, w); FACT[key] = dict(total=float(np.broadcast_to(w, np.shape(x)).sum()), lost=round(lost, 1), n=len(x))
for key, typ in (("wind_power", "wind"), ("solar_power", "utility-scale solar"), ("hydropower", "hydropower"), ("coal_power", "coal"), ("gas_power", "oil/gas"), ("bio_power", "bioenergy")): points(key, *np.array([(r["longitude"], r["latitude"], r["capacityMw"]) for r in rows if r["type"] == typ]).T)
def along(ways):
    """Pieces of up to 1 km: middle and length."""
    o = []
    for c in ways:
        c = np.asarray(c, float)[:, :2]
        for (x0, y0), (x1, y1) in zip(c, c[1:]):
            km = math.hypot((x1 - x0) * math.cos(math.radians((y0 + y1) / 2)), y1 - y0) * 111.2; k = max(1, math.ceil(km)); u = (np.arange(k) + .5) / k; o.append(np.c_[x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, np.full(k, km / k)])
    o = np.vstack(o); return o[shapely.contains_xy(land, o[:, 0], o[:, 1])].T
points("power_lines", *along([f["geometry"]["coordinates"] for f in json.load(open(ATLAS / "vietnam-tx-lines.geojson"))["features"] if f["properties"]["power"] == "line"]))
def inside(p): p = np.array(p, float); return p[shapely.distance(land, shapely.points(p)) < .02].T
for key, f in (("substations", "substations"), ("data_centers", "datacenters")): points(key, *inside([g["geometry"]["coordinates"][:2] for g in json.load(open(ATLAS / f"vietnam-{f}.geojson"))["features"]]))
# things on OpenStreetMap; one place drawn twice (a point and its building) counts once
def once(p):
    p = sorted(p, key=lambda q: not q[2]); t = cKDTree([(x * .96, y) for x, y, _ in p]); keep = [True] * len(p)
    for i, (x, y, n) in enumerate(p): keep[i] = not any(j < i and keep[j] and (not n or n == p[j][2]) for j in t.query_ball_point((x * .96, y), .1 / 111.2))
    return [q[:2] for q, k in zip(p, keep) if k]
def osm(f): return [((q := e.get("center", e))["lon"], q["lat"], e.get("tags", {}).get("name", "").lower().strip()) for e in json.load(open(RAW / f"{f}.json"))["elements"]]
for key, f in (("cafes", "cafe"), ("places_of_worship", "worship"), ("dams", "dams"), ("golf_courses", "golf")): points(key, *inside(once(osm(f))))
points("railways", *along([[(q["lon"], q["lat"]) for q in e["geometry"]] for e in json.load(open(RAW / "rail.json"))["elements"] if not e.get("tags", {}).get("service")]))
poi = pd.read_csv(NEW / "osm_poi.csv").fillna("")
for key, f in (("hospitals", "hospital"),): points(key, *inside(once([(x, y, n.lower().strip()) for x, y, n in poi[poi.fclass == f][["x", "y", "name"]].itertuples(index=False)])))
# industrial and economic zones: hectares built up, on the last satellite image of each zone
z = pd.read_stata(NEW / "jde/zones.dta").sort_values(["year", "month"]).groupby("sez_code").tail(1); points("industrial_zones", z.x_coord.to_numpy(float), z.y_coord.to_numpy(float), z.sez_area.to_numpy(float))
# land cover: share of the Vietnamese land of each cell
def tally(a, W0, N0, dx, dy, values):
    """Pixels of each value per cell, and all pixels, inside Vietnam."""
    from rasterio.transform import from_origin
    m = rasterize([(land, 1)], a.shape, transform=from_origin(W0, N0, dx, dy)).astype(bool); i, j = np.nonzero(m); w = np.cos(np.radians(N0 - (i + .5) * dy)); q = ((N - N0 + (i + .5) * dy) / DY).astype(int) * NC + ((W0 + (j + .5) * dx - W) / DX).astype(int); v = a[i, j]
    p = np.digitize(q, np.arange(NR * NC)) - 1; return [np.bincount(p, w * np.isin(v, k), NR * NC) for k in values], np.bincount(p, w, NR * NC)
WC = dict(tree_cover=[10], cropland=[40], built_up=[50], water=[80], mangrove=[95]); G, A = np.zeros((len(WC), NR * NC)), np.zeros(NR * NC)
for f in sorted((NEW / "wc").glob("*.npz")):
    with np.load(f) as q: g, t = tally(q["a"], q["b"][0], q["b"][3], 3 / 2250, 3 / 2250, WC.values()); G += g; A += t
cell = rr * NC + cc; own = np.bincount(pc, A[cell], len(geoms))
for k, g in zip(WC, G): V[k] = 100 * g[cell] / np.maximum(A[cell], 1e-9); PV[k] = np.bincount(pc, g[cell], len(geoms)) / own * 100; FACT[k] = dict(country=round(100 * g[cell].sum() / A[cell].sum(), 1))
# forest lost since 2001, hectares; the count of 30 m pixels is kept in a small file
f = NEW / "loss/cells.npy"
if not f.exists():
    g = np.zeros(NR * NC)
    for t, top in (("10N", 10), ("20N", 20), ("30N", 30)):
        with rasterio.open(NEW / f"loss/{t}_100E.tif") as d:
            res = d.transform.a; c0 = int((W - 100) / res)
            for r0 in range(0, d.height, 4000):
                n0 = top - r0 * res
                if n0 < 8 or n0 - 4000 * res > N: continue
                a = d.read(1, window=((r0, min(d.height, r0 + 4000)), (c0, d.width))) > 0; i, j = np.nonzero(a); y, x = n0 - (i + .5) * res, 100 + (c0 + j + .5) * res; k = shapely.contains_xy(land, x, y); y, x = y[k], x[k]
                g += np.bincount((np.clip((N - y) / DY, 0, NR - 1).astype(int)) * NC + np.clip((x - W) / DX, 0, NC - 1).astype(int), (res * 111200) ** 2 * np.cos(np.radians(y)) / 1e4, NR * NC)
    np.save(f, g)
g = np.load(f); V["forest_loss"] = g[cell]; PV["forest_loss"] = np.bincount(pc, g[cell], len(geoms)); FACT["forest_loss"] = dict(total=g.sum(), lost=g.sum() - g[cell].sum())
# night lights, 2024, 0 to 63
with tifffile.TiffFile(NEW / "ntl2024.tif") as t: a = t.asarray(); s = t.pages[0].tags["ModelPixelScaleTag"].value[0]; tp = t.pages[0].tags["ModelTiepointTag"].value
def light(x, y): return np.maximum(a[((tp[4] - y) / s).astype(int), ((x - tp[3]) / s).astype(int)].astype(float), 0)
o = np.linspace(-.45, .45, 11); g = [(u, v) for u in o for v in o]; V["night_lights"], IV["night_lights"] = (np.mean([light(px + u * DX, py + v * DY) for u, v in g], axis=0) for px, py in ((cx, cy), (ix, iy))); PV["night_lights"] = mean_prov(V["night_lights"])

GEM = ("March 2026", "Global Energy Monitor, Global Integrated Power Tracker", "https://globalenergymonitor.org/projects/global-integrated-power-tracker/", "CC BY 4.0")
OSM = ("OpenStreetMap contributors", "https://www.openstreetmap.org/copyright", "ODbL 1.0"); FEW = "What volunteers have mapped, not a full count"
TC = ("2016-2025", "TerraClimate", "https://www.climatologylab.org/terraclimate.html", "CC0"); WCV = ("2021", "ESA WorldCover 10 m v200", "https://esa-worldcover.org/", "CC BY 4.0", "Share of the land and inland water of the cell, from every 16th pixel in each direction")
CROP = ("2020", "CROPGRIDS v1.08", "https://doi.org/10.6084/m9.figshare.22491997.v9", "CC BY 4.0"); PLANT = "Plants in operation, one point per plant or unit; some positions are approximate"
META = {  # id: group, name, unit, decimals, how provinces are made, years, source, link, licence, note
 "population": ("People", "Population", "people", 0, "total", "2025", "WorldPop Global 2 R2025A", "https://www.worldpop.org/", "CC BY 4.0", "Modelled estimate, not a census count"),
 "night_lights": ("People", "Night lights", "brightness, 0 to 63", 1, "mean of cells", "2024", "Li et al., harmonised DMSP and VIIRS", "https://doi.org/10.6084/m9.figshare.9828827.v10", "See the source page", "The scale stops at 63, so the centres of big cities look alike"),
 "built_up": ("People", "Built-up land", "% of land", 1, "share of land", *WCV),
 "industrial_zones": ("People", "Industrial zones", "hectares built up", 1, "total", "2017-2022", "Tafese, Lay and Tran, Vietnam Special Economic Zone Satellite Imagery Dataset", "https://doi.org/10.7802/2762", "Open access; exact licence to be confirmed, see the source page", "608 industrial and economic zones; built-up area on the last satellite image, mostly 2020; each zone is one point"),
 "temperature": ("Climate", "Temperature", "°C", 1, "mean of cells", *TC, "Mean of the daily high and low"),
 **{f"temperature_{k}": ("Climate", f"Temperature, {k}", "°C", 1, "mean of cells", *TC, "Mean of the daily high and low, " + m) for k, m in zip(SEASON, ("December to February", "March to May", "June to August", "September to November"))},
 "rainfall": ("Climate", "Rainfall", "mm per year", 0, "mean of cells", *TC, "Modelled, 4 km source grid"),
 **{f"rainfall_{k}": ("Climate", f"Rainfall, {k}", "mm in three months", 0, "mean of cells", *TC, "Modelled, " + m) for k, m in zip(SEASON, ("December to February", "March to May", "June to August", "September to November"))},
 "typhoons": ("Climate", "Typhoons", "storms within 100 km", 0, "mean of cells", "1980-2025", "NOAA IBTrACS v04r01", "https://www.ncei.noaa.gov/products/international-best-track-archive", "Public domain", "Storms with winds of 34 knots or more at that point of the track"),
 "pm25": ("Climate", "Fine dust", "µg/m³ of PM2.5", 1, "mean of cells", "2025", "SatPM2.5 V5.GL.07.02, Washington University in St. Louis", "https://www.satpm.org/satpm-v5-gl-07-02", "CC BY 4.0", "Yearly mean from satellites, a model and ground stations. Every year since 1998 by province is in series/pm25.json"),
 "elevation": ("Nature", "Elevation", "m", 0, "mean of cells", "", "Terrain Tiles", "https://registry.opendata.aws/terrain-tiles/", "Open, see the source page", "Mean height of the cell"),
 "tree_cover": ("Nature", "Tree cover", "% of land", 1, "share of land", *WCV[:-1], WCV[-1] + ". Includes rubber, coffee under trees and other planted trees"),
 "forest_loss": ("Nature", "Tree cover lost", "hectares since 2001", 0, "total of cells", "2001-2025", "Hansen et al., Global Forest Change v1.13", "https://storage.googleapis.com/earthenginepartners-hansen/GFC-2025-v1.13/download.html", "CC BY 4.0", "All loss, with no minimum canopy cover, so the total is higher than on Global Forest Watch, which counts only land with more than 30% canopy in 2000; includes the harvest of planted forest, and trees may have grown back"),
 "mangrove": ("Nature", "Mangrove", "% of land", 2, "share of land", *WCV),
 "water": ("Nature", "Inland water", "% of land", 1, "share of land", *WCV),
 "fires": ("Nature", "Fires", "fire detections per year", 1, "total", "2022-2025", "NASA FIRMS, VIIRS S-NPP 375 m", "https://firms.modaps.eosdis.nasa.gov/country/", "Open, credit NASA FIRMS", "Vegetation fires seen from space, normal or high confidence. Includes farm burning; one fire can be seen several times"),
 "earthquakes": ("Nature", "Earthquakes", "earthquakes within 50 km", 0, "centres inside the province", "1900-2026", "USGS earthquake catalogue", "https://earthquake.usgs.gov/earthquakes/search/", "Public domain", "Small and early earthquakes are missing"),
 "cropland": ("Farming", "Cropland", "% of land", 1, "share of land", *WCV[:-1], WCV[-1] + ". Yearly crops only: coffee, rubber and fruit trees count as trees"),
 "rice": ("Farming", "Rice", "hectares harvested", 0, "total", *CROP, "Land harvested twice a year counts twice"),
 "coffee": ("Farming", "Coffee", "hectares harvested", 0, "total", *CROP, "Modelled from statistics and maps"),
 "hydropower": ("Energy", "Hydropower", "MW", 0, "total", *GEM, PLANT),
 "coal_power": ("Energy", "Coal power", "MW", 0, "total", *GEM, PLANT),
 "gas_power": ("Energy", "Oil and gas power", "MW", 0, "total", *GEM, PLANT),
 "solar_power": ("Energy", "Solar power", "MW", 0, "total", *GEM, PLANT),
 "wind_power": ("Energy", "Wind power", "MW", 0, "total", *GEM, PLANT + ". Farms more than 25 km from land are left out"),
 "bio_power": ("Energy", "Bioenergy", "MW", 0, "total", *GEM, PLANT),
 "power_lines": ("Energy", "Power lines", "km", 1, "total", "2026", *OSM, FEW + ". Routes, not circuits"),
 "substations": ("Energy", "Substations", "substations", 0, "total", "2026", *OSM, FEW),
 "data_centers": ("Energy", "Data centres", "data centres", 0, "total", "2026", *OSM, FEW),
 "hospitals": ("Places", "Hospitals", "hospitals", 0, "total", "October 2025", *OSM, FEW + ". Includes some district health centres"),
 "places_of_worship": ("Places", "Places of worship", "places", 0, "total", "December 2026", *OSM, FEW),
 "cafes": ("Places", "Cafés", "cafés", 0, "total", "December 2026", *OSM, FEW),
 "dams": ("Places", "Dams", "dams", 0, "total", "December 2026", *OSM, FEW),
 "railways": ("Places", "Railways", "km", 1, "total", "December 2026", *OSM, "Tracks in use, without yards and sidings; double track counts twice"),
 "golf_courses": ("Places", "Golf courses", "golf courses", 0, "total", "December 2026", *OSM, FEW),
}
FIELD = {"earthquakes": "earthquake_centres"}  # name in the province files, where it means something else than in the cells
def rnd(v, d): v = round(float(v), d); return int(v) if d == 0 else v
def save(path, o): p = OUT / path; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(o, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
xy = [[round(float(a), 3), round(float(b), 3)] for a, b in zip(np.r_[cx, ix], np.r_[cy, iy])]; pr = [CODE[k] for k in np.r_[pc, pi]]
col = {k: [rnd(q, m[3]) for q in V[k]] + ([rnd(q, m[3]) for q in IV[k]] if k in IV else [None] * len(ix)) for k, m in META.items()}
info = {k: dict(id=k, group=m[0], name=m[1], unit=m[2], years=m[5], province_value=m[4], province_field=FIELD.get(k, k), province_unit="earthquakes with their centre in the province" if k == "earthquakes" else m[2], source=m[6], source_url=m[7], licence=m[8], note=m[9], url=f"{BASE}/layers/{k}.json") for k, m in META.items()}
P = [dict(code=CODE[i], name=names[i], **{FIELD.get(k, k): rnd(PV[k][i], m[3]) for k, m in META.items()}) for i in sorted(range(len(geoms)), key=lambda i: CODE[i])]
save("index.json", dict(name="Vietnam data API", version="v1", updated="2026-12-27", cell="0.09 degrees north-south, 0.0936 degrees east-west, about 10 x 10 km", cells=len(xy), notes=["The last %d rows of cells.json and of each layer are squares that hold islands of Hoàng Sa and Trường Sa. Typhoons and night lights are worked out there; the other layers are null." % len(ix), "Province totals are made from the source data, not from the cells, so they can differ slightly: a point more than 25 km from any land cell counts for a province but not for a cell."], files=dict(cells=f"{BASE}/cells.json", provinces=f"{BASE}/provinces.json", province=f"{BASE}/provinces/{{code}}.json", layer=f"{BASE}/layers/{{id}}.json", pm25_by_year=f"{BASE}/series/pm25.json"), layers=list(info.values())))
save("cells.json", dict(about=f"{BASE}/index.json", island_rows=len(ix), columns=["lon", "lat", "province"] + list(META), rows=[[*p, c, *(col[k][i] for k in META)] for i, (p, c) in enumerate(zip(xy, pr))]))
save("provinces.json", P); [save(f"provinces/{p['code']}.json", p) for p in P]
order = sorted(range(len(geoms)), key=lambda i: CODE[i])
save("series/pm25.json", dict(name="Fine dust by year", unit="µg/m³ of PM2.5", province_value="mean of cells", source=META["pm25"][6], source_url=META["pm25"][7], licence=META["pm25"][8], years=list(PM), provinces=[dict(code=CODE[i], name=names[i], values=[rnd(PM[y][i], 1) for y in PM]) for i in order]))
for k in META: save(f"layers/{k}.json", dict(info[k], columns=["lon", "lat", "value", "province"], rows=[[*p, v, c] for p, v, c in zip(xy, col[k], pr)]))
print("cells", n, "islands", len(ix), "provinces", len(P), CODE[:3])
for k in META:
    v = V[k]; i = int(v.argmax()); print(f"{k:19} sum {v.sum():14.0f} mean {v.mean():9.2f} max {v.max():11.1f} at {names[pc[i]]:18} p50/90/99 {np.percentile(v, [50, 90, 99]).round(1)} {FACT.get(k, '')} prov total {PV[k].sum():.0f}")

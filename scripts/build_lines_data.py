"""Data for the line map and the point map: projects/vietnam/data.json and projects/grid/data.json.

Usage: python scripts/build_lines_data.py RAW_DIR   (numpy, scipy, shapely, pillow, tifffile, imagecodecs, netCDF4)
RAW_DIR holds: dem/{x}-{y}.png (Terrarium tiles, zoom 7), terra/{tmax,tmin,ppt}_{2016..2025}.nc (TerraClimate, 101.5-110.5 E, 8-24 N),
pm/{1998..2025}.nc (SatPM2.5 V5.GL.07.02, Asia, 0.05 degrees), pm_country.csv (its published country averages), ib.csv (IBTrACS v04r01, West Pacific),
pop2025.tif (WorldPop R2025A, 2025, 1 km), usgs.csv (USGS earthquakes since 1900), cafe, dams, turbines, worship .json (Overpass).
Power data comes from other/energy-checking. Line map: one byte per land cell and layer, 255 = the highest cell. Point map: lists of points.
"""
import base64, collections, csv, json, math, re, sys, unicodedata
from pathlib import Path
import netCDF4, numpy as np, shapely, tifffile
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from shapely.geometry import shape

ROOT, RAW = Path(__file__).resolve().parents[1], Path(sys.argv[1])
ATLAS = ROOT / "other/energy-checking"
prov = [f for f in json.load(open(ATLAS / "vietnam-admin-34.geojson"))["features"] if f["properties"].get("ten_tinh")]
land = shapely.union_all([shapely.make_valid(shape(f["geometry"])) for f in prov])
shapely.prepare(land)
W, E, N = 102.10, 109.60, 23.45
def grid(dx, dy, rows):
    global DX, DY, NC, NR, lon, lat, X, Y, mask
    DX, DY, NR = dx, dy, rows; NC = round((E - W) / DX); lon, lat = W + DX * (np.arange(NC) + .5), N - DY * (np.arange(NR) + .5)
    X, Y = np.meshgrid(lon, lat); mask = shapely.contains_xy(land, X, Y)
grid(.05, .2, 75)  # the line map: 75 slices
isl = [[round(p.centroid.x, 3), round(p.centroid.y, 3)] for f in prov if f["properties"]["ten_tinh"] in ("Đà Nẵng", "Khánh Hòa")
       for p in getattr(shape(f["geometry"]), "geoms", []) if p.centroid.x > 109.6 and (p.centroid.y < 12 or p.centroid.x > 111)]
isl = [list(p) for p in sorted({(round(a / .08) * .08, round(b / .08) * .08) for a, b in isl})]  # one mark per 0.08 degree
isl = [[round(a, 2), round(b, 2)] for a, b in isl]

def smooth(g, km):
    """Gaussian blur, sigma in km, not leaking over the border."""
    s = (km / (111.2 * DY), km / (111.2 * math.cos(math.radians(16)) * DX))
    return gaussian_filter(g * mask, s) / np.maximum(gaussian_filter(mask.astype(float), s), .15) * mask

def spread(g, km):
    """Gaussian blur for totals (MW, people, km): what would leak over the border stays inside, so equal sources count the same."""
    s = (km / (111.2 * DY), km / (111.2 * math.cos(math.radians(16)) * DX)); w = np.maximum(gaussian_filter(mask.astype(float), s), .02)
    return gaussian_filter(np.where(mask, g / w, 0), s) * mask

def bin_points(P):
    """Sum of weights per cell. Points just outside the grid mask (coast) move to the nearest land cell within 25 km."""
    g = np.zeros((NR, NC)); r, c = np.nonzero(mask); lost = 0
    for x, y, w in P:
        i, j = int((N - y) / DY), int((x - W) / DX)
        if not (0 <= i < NR and 0 <= j < NC and mask[i, j]):
            d = ((lon[c] - x) * .96) ** 2 + (lat[r] - y) ** 2; k = d.argmin()
            if d[k] > .225 ** 2: lost += w; continue
            i, j = r[k], c[k]
        g[i, j] += w
    return g, lost

def pack(g, gamma=1, lo=0, top=None):
    v = np.clip((g - lo) / ((top or g[mask].max()) - lo), 0, 1) ** gamma
    return base64.b64encode(np.round(v[mask] * 255).astype(np.uint8).tobytes()).decode()

def along(ways):
    """Length in km of each short piece of line, placed at its middle."""
    for w in ways:
        for (x0, y0), (x1, y1) in zip(w, w[1:]):
            km = math.hypot((x1 - x0) * math.cos(math.radians((y0 + y1) / 2)), y1 - y0) * 111.2
            k = max(1, math.ceil(km / 2))
            for t in range(k): yield x0 + (x1 - x0) * (t + .5) / k, y0 + (y1 - y0) * (t + .5) / k, km / k

def write(name, layers, facts, isl_values):
    runs = []
    for r in mask:
        d = np.diff(np.concatenate([[0], r.astype(int), [0]])); runs.append([int(v) for ab in zip(np.nonzero(d > 0)[0], np.nonzero(d < 0)[0]) for v in ab])
    out = ROOT / "projects" / name; out.mkdir(parents=True, exist_ok=True)
    (out / "data.json").write_text(json.dumps(dict(w=W, n=N, dx=DX, dy=DY, h=round(DY * NR, 2), nc=NC, runs=runs, isl=isl, islv=isl_values, points=name == "grid", layers=layers), separators=(",", ":")))
    print(name, (out / "data.json").stat().st_size, json.dumps(facts, ensure_ascii=False, indent=1))

def top(g):
    i, j = np.unravel_index((g * mask).argmax(), g.shape); q = shapely.Point(lon[j], lat[i])
    return [f["properties"]["ten_tinh"] for f in prov if shapely.make_valid(shape(f["geometry"])).contains(q)], round(float(lon[j]), 2), round(float(lat[i]), 2), round(float(g[i, j]), 2)

F, L, ISL = {}, {}, {}  # ISL: values on the islands, only where the data reach them
KM = 13  # blur of the counts, in km
# --- height
T = np.vstack([np.hstack([np.asarray(Image.open(RAW / f"dem/{x}-{y}.png").convert("RGB")).astype(float) @ [256, 1, 1 / 256] - 32768 for x in range(100, 106)]) for y in range(55, 62)])
def tile(x, y): return (x + 180) / 360 * 128 * 256 - 100 * 256, (1 - np.arcsinh(np.tan(np.radians(y))) / np.pi) / 2 * 128 * 256 - 55 * 256
def cell_mean(value):
    """Mean of value(lon, lat) over a 5 x 11 raster inside each cell."""
    return np.mean([value(X + a * DX, Y + b * DY) for a in np.linspace(-.4, .4, 5) for b in np.linspace(-.45, .45, 11)], axis=0)
def height(x, y): px, py = tile(x, y); return np.maximum(T[py.astype(int), px.astype(int)], 0)
dem = cell_mean(height) * mask; L["elevation"] = pack(dem); F["elevation"] = top(dem)
# --- climate by season, TerraClimate, mean of 2016 to 2025; one scale for the four seasons
def filled(a):
    """Sea cells take the mean of nearby land, so that coastal cells have a value."""
    ok = ~np.ma.getmaskarray(a) & np.isfinite(np.ma.filled(a, np.nan)); v = np.where(ok, np.ma.filled(a, 0), 0).astype(float)
    return np.where(ok, v, gaussian_filter(v, 1.5) / np.maximum(gaussian_filter(ok.astype(float), 1.5), 1e-6))
def regular(a, la, lo):
    """Cell means of a regular lat-lon raster."""
    a = filled(a); near = lambda q, axis: np.clip(np.round((q - axis[0]) / (axis[-1] - axis[0]) * (len(axis) - 1)).astype(int), 0, len(axis) - 1)
    return cell_mean(lambda x, y: a[near(y, la), near(x, lo)])
YEARS = range(2016, 2026); C = {}
for v in ("tmax", "tmin", "ppt"):
    C[v] = 0
    for y in YEARS:
        with netCDF4.Dataset(RAW / f"terra/{v}_{y}.nc") as d: C[v] = C[v] + d[v][:].astype(float) / len(YEARS); la, lo = np.array(d["lat"][:]), np.array(d["lon"][:])
SEASONS = dict(winter=(12, 1, 2), spring=(3, 4, 5), summer=(6, 7, 8), autumn=(9, 10, 11))
for name, a, f in (("temp", (C["tmax"] + C["tmin"]) / 2, np.ma.mean), ("rain", C["ppt"], np.ma.sum)):
    G = {s: regular(f(a[[k - 1 for k in m]], axis=0), la, lo) for s, m in SEASONS.items()}; low, hi = min(g[mask].min() for g in G.values()), max(g[mask].max() for g in G.values())
    for s, g in G.items(): L[f"{name}_{s}"] = pack(g, lo=low if name == "temp" else 0, top=hi); F[f"{name}_{s}"] = [round(float(q), 1) for q in (g[mask].min(), np.average(g[mask], weights=np.cos(np.radians(Y[mask]))), g[mask].max())] + [top(g)]
# --- fine dust by year, SatPM2.5; heights start at 5, the WHO guideline, one scale for all years
G = {}
for y in range(1998, 2026):
    with netCDF4.Dataset(RAW / f"pm/{y}.nc") as d: la, lo = np.array(d["lat"][:]), np.array(d["lon"][:]); a, b = np.searchsorted(la, (7.5, 24.5)); c, e = np.searchsorted(lo, (101.5, 110.5)); G[y] = regular(np.ma.masked_invalid(d["GWRPM25"][a:b, c:e]), la[a:b], lo[c:e])
hi = max(g[mask].max() for g in G.values()); L["air"] = [pack(g, lo=5, top=hi) for g in G.values()]
pub = {int(q["Year"]): q for q in csv.DictReader(open(RAW / "pm_country.csv", encoding="utf-8-sig")) if q["Region"] == "Vietnam"}; km2 = np.cos(np.radians(Y[mask]))
F["air"] = {y: [round(float(np.average(g[mask], weights=km2)), 1), "published mean", pub[y]["Geographic-Mean PM2.5 [ug/m3]"], "by people", pub[y]["Population-Weighted PM2.5 [ug/m3]"], "min max", round(float(g[mask].min()), 1), round(float(g[mask].max()), 1), top(g)[:3]] for y, g in G.items()}
# --- storms since 1980 passing within 100 km at 34 knots or more
rows = csv.DictReader(open(RAW / "ib.csv")); near = collections.defaultdict(list); last = 0
for r in rows:
    if r["SEASON"].strip().isdigit() and 1980 <= int(r["SEASON"]) <= 2025 and r["USA_WIND"].strip() and float(r["USA_WIND"]) >= 34 and r["TRACK_TYPE"] == "main":
        x, y = float(r["LON"]), float(r["LAT"])
        if 100 < x < 120 and 5 < y < 26: near[r["SID"]].append((x, y)); last = max(last, int(r["SEASON"]))
def storms(px, py):
    n = np.zeros(np.shape(px))
    for t in near.values():
        hit = np.zeros(np.shape(px), bool)
        for (x0, y0), (x1, y1) in zip(t, t[1:] or t):
            k = np.cos(np.radians(py)); ax, ay, bx, by = (x0 - px) * k, y0 - py, (x1 - px) * k, y1 - py
            dx, dy = bx - ax, by - ay; u = np.clip(-(ax * dx + ay * dy) / np.maximum(dx * dx + dy * dy, 1e-12), 0, 1)
            hit |= np.hypot(ax + u * dx, ay + u * dy) * 111.2 < 100
        n += hit
    return n
st = storms(X, Y) * mask; sti = storms(np.array([p[0] for p in isl]), np.array([p[1] for p in isl])); sm = smooth(st, 9); m = max(sti.max(), sm.max())
L["storms"] = pack(sm, top=m); ISL["storms"] = [round(v / m * 255) for v in sti]; F["storms"] = [top(st), "seasons to", last, "islands max", int(sti.max()), isl[int(sti.argmax())]]
# --- people
with tifffile.TiffFile(RAW / "pop2025.tif") as t:
    a = t.asarray().astype(float); sx, sy, _ = t.pages[0].tags["ModelPixelScaleTag"].value; tp = t.pages[0].tags["ModelTiepointTag"].value
a[a < 0] = 0; i, j = np.nonzero(a); pop, lost = bin_points(zip(tp[3] + (j + .5) * sx, tp[4] - (i + .5) * sy, a[i, j])); g = spread(pop, KM); L["people"] = pack(g, .55); F["people"] = [round(a.sum()), top(g), "lost", round(lost)]
# --- things on the map
for name, gamma in (("dams", .7), ("turbines", .5), ("cafe", .45)):
    el = json.load(open(RAW / f"{name}.json"))["elements"]; P = [(e.get("lon") or e["center"]["lon"], e.get("lat") or e["center"]["lat"], 1) for e in el]
    g, lost = bin_points(P); g = spread(g, KM); L[name] = pack(g, gamma); F[name] = [len(P), top(g), "lost", lost]
# --- places of worship, by the religion tag and the Vietnamese name
def kind(g):
    n = unicodedata.normalize("NFC", g.get("name", "")).lower().strip(); faith = g.get("religion", "").lower()
    # clear names come before the tag, which is sometimes wrong
    if re.match(r"(nhà thờ (họ|tộc|tổ|dòng họ|chi|phái|gia tộc)|từ đường)\b", n): return "other"  # family and craft halls
    if re.search(r"giáo xứ|giáo họ|tin lành|cathedral", n): return "church"
    if faith not in ("vietnamese_folk", "chinese_folk", "taoist", "caodaism") and re.match(r"(chùa|tịnh xá|tịnh thất|thiền viện|tu viện (?!đức|dòng|thánh))", n): return "pagoda"
    if re.match(r"đình\b", n): return "temple"
    if faith == "muslim": return "mosque"
    if faith in ("hindu", "sikh", "bahai", "jewish", "shinto"): return "other"
    if faith == "caodaism" or n.startswith(("thánh thất", "điện thờ phật mẫu")): return "caodai"
    if faith == "christian": return "church"
    if re.match(r"(đình|đền|miếu|miễu|nghè|phủ|lăng|dinh|điện)\b", n) or faith in ("vietnamese_folk", "chinese_folk", "taoist", "confucian"): return "temple"
    if faith == "buddhist" or re.match(r"(chùa|chua|tịnh xá|tịnh thất|thiền viện|tu viện|niệm phật)\b", n): return "pagoda"
    if re.match(r"(nhà thờ|nhà nguyện|giáo xứ|giáo họ|thánh đường|hội thánh)\b", n): return "church"
    return "other"
W0 = []  # one site drawn twice (a point and its building): within 100 m, and the same name or one of them without a name
for e in sorted(json.load(open(RAW / "worship.json"))["elements"], key=lambda e: "name" not in e.get("tags", {})):
    q, n = e.get("center", e), e.get("tags", {}).get("name", "").lower().strip(); W0.append((q["lon"], q["lat"], n, kind(e.get("tags", {}))))
tree = cKDTree([(x * .96, y) for x, y, *_ in W0]); keep = [True] * len(W0); P = collections.defaultdict(list)
for i, (x, y, n, k) in enumerate(W0):
    if any(j < i and keep[j] and (not n or n == W0[j][2]) for j in tree.query_ball_point((x * .96, y), .1 / 111.2)): keep[i] = False
    else: P[k].append((x, y, 1))
P["all"] = [p for k in list(P) for p in P[k]]; F["worship"] = {}
for k in ("all", "pagoda", "church", "temple", "caodai", "mosque"):
    far = [p for p in P[k] if p[0] > 110.5]; g, lost = bin_points([p for p in P[k] if p[0] <= 110.5]); g = spread(g, KM); L["worship_" + k] = pack(g, .55); F["worship"][k] = [len(P[k]), top(g), "lost", lost, "islands", len(far)]
    if far:  # pagodas on the islands: the mark nearest to each one stands up
        v = [0] * len(isl)
        for x, y, _ in far: v[min(range(len(isl)), key=lambda i: (isl[i][0] - x) ** 2 + (isl[i][1] - y) ** 2)] = 90
        ISL["worship_" + k] = v
F["worship"]["other"] = len(P["other"])
Q = [(float(q["longitude"]), float(q["latitude"]), 1, q["time"][:10], float(q["mag"])) for q in csv.DictReader(open(RAW / "usgs.csv"))]
g, lost = bin_points([q[:3] for q in Q]); near_ = [q for q in Q if land.distance(shapely.Point(q[0], q[1])) < .225]; g = spread(g, KM); L["quakes"] = pack(g, .6)
F["quakes"] = [len(Q) - lost, len(near_), min(q[3] for q in near_), "strongest", max(near_, key=lambda q: q[4]), top(g)]
write("vietnam", L, F, ISL)

grid(.04, .09, 167)  # fine dots for the point map
# --- the power grid, as points: [lon, lat, MW or kV, name]
F, L = {}, {}
O = [r for r in json.load(open(ATLAS / "vietnam-integrated-power.json"))["rows"] if r["status"] == "operating"]
for key, typ in (("hydro", "hydropower"), ("coal", "coal"), ("gas", "oil/gas"), ("solar", "utility-scale solar"), ("wind", "wind")):
    G = collections.defaultdict(list)
    for r in O:
        if r["type"] == typ: G[r["projectName"]].append(r)
    L[key] = []
    for name, U in G.items():  # one point per plant, at the capacity-weighted middle of its units
        mw = sum(r["capacityMw"] for r in U); L[key].append([round(sum(r[c] * r["capacityMw"] for r in U) / mw, 3) for c in ("longitude", "latitude")] + [round(mw), re.sub(r" (power station|power plant|hydroelectric plant|solar project|solar farm|wind farm|solar power plant)$", "", name)])
    L[key].sort(key=lambda p: -p[2]); F[key] = [len(L[key]), "plants", round(sum(r["capacityMw"] for r in O if r["type"] == typ)), "MW", L[key][:3]]
def kv(v):
    v = max([float(x) for x in re.findall(r"\d+(?:\.\d+)?", str(v or 0))] or [0]); v = v / 1000 if v > 1000 else v
    return 500 if v >= 400 else 220 if v >= 200 else 110 if v >= 60 else 0
dots, km = {}, collections.Counter()
for f in json.load(open(ATLAS / "vietnam-tx-lines.geojson"))["features"]:
    if f["properties"]["power"] != "line": continue
    c = kv(f["properties"].get("voltage"))
    for x, y, d in along([f["geometry"]["coordinates"]]):
        if land.contains(shapely.Point(x, y)): km[c] += d; k = (round(x / .032), round(y / .03)); dots[k] = max(dots.get(k, 0), c)  # one dot per 3 km square, highest voltage
L["lines"] = [[round(a * .032, 3), round(b * .03, 3), c] for (a, b), c in sorted(dots.items(), key=lambda q: q[1])]; F["lines"] = [len(dots), {k: round(v) for k, v in km.items()}, round(sum(km.values()))]
S = [(f["geometry"]["coordinates"], kv(f["properties"]["voltageKv"])) for f in json.load(open(ATLAS / "vietnam-substations.geojson"))["features"]]
L["substations"] = sorted([[round(p[0], 3), round(p[1], 3), c] for p, c in S if land.contains(shapely.Point(*p[:2]))], key=lambda p: p[2]); F["substations"] = [len(L["substations"]), collections.Counter(p[2] for p in L["substations"])]
write("grid", L, F, {}); print("land cells", int(mask.sum()), "islands", len(isl))

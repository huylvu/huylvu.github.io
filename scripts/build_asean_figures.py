"""Figures for /projects/asean/, written to scripts/pages/asean/*.svg|html.
Usage: python3 scripts/build_asean_figures.py ne_50m_admin0.geojson adm2.geojson
Numbers: scripts/pages/asean/data.json (UN Comtrade, World Bank, Oxford tracker). Shapes: Natural Earth 1:50m, and geoBoundaries/OCHA
for Hoang Sa and Truong Sa. Cambodia's 2019 months on Comtrade repeat those of Laos, so Cambodia is left out of every comparison with 2019."""
import json, math, sys
from pathlib import Path
from shapely.geometry import shape, box
from shapely.affinity import translate
from shapely.ops import unary_union

OUT = Path(__file__).with_name("pages") / "asean"; D = json.loads((OUT / "data.json").read_text())
NAME = dict(BRN="Brunei", KHM="Cambodia", IDN="Indonesia", LAO="Laos", MYS="Malaysia", MMR="Myanmar", PHL="Philippines", SGP="Singapore", THA="Thailand", VNM="Vietnam")
LAND = {f["properties"]["ADM0_A3"]: shape(f["geometry"]).buffer(0) for f in json.load(open(sys.argv[1]))["features"]}
isl = [p for f in json.load(open(sys.argv[2]))["features"] if f["properties"]["shapeName"] in ("Hoang Sa", "Truong Sa") for p in [shape(f["geometry"])]]
def path(g, T, tol, least=0.0):
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon" or p.area < least: continue
        q = p.simplify(tol)
        if not q.is_empty: out.append("M" + "L".join("%.1f %.1f" % T(*c[:2]) for c in q.exterior.coords[:-1]) + "Z")
    return "".join(out)
def flat(bounds, w):
    x0, y0, x1, y1 = bounds; s = w / (x1 - x0); return (lambda x, y: ((x - x0) * s, (y1 - y) * s)), (y1 - y0) * s
def islands(T, r, label=True):
    s = []
    for g, lab in zip(isl, ("Hoàng Sa", "Trường Sa")):
        for p in g.geoms: s.append('<circle class="isl" cx="%.1f" cy="%.1f" r="%s"/>' % (*T(p.centroid.x, p.centroid.y), r))
        if label: x, y = T(g.envelope.centroid.x, g.bounds[1]); s.append(f'<text class="sea" x="{x:.0f}" y="{y + 22:.0f}" text-anchor="middle">{lab}</text>')
    return "".join(s)
def arc(a, b, lift=.22):
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; d = math.dist(a, b); return "M%.0f %.0fQ%.0f %.0f %.0f %.0f" % (*a, mx, my - d * lift, *b)

# 1. the ten
b = (91.5, -11.6, 140.9, 28.8); T, h = flat(b, 1000); c = box(*b); s = [f'<svg class="ten" viewBox="0 0 1000 {h:.0f}" aria-hidden="true">']
for k, g in LAND.items():
    if k not in NAME and g.intersects(c): s.append(f'<path d="{path(g.intersection(c), T, .06, .02)}"/>')
AT = dict(BRN=(115.3, 4.2, "start"), KHM=(105, 12.6), IDN=(113.8, -2.6), LAO=(102.3, 19.6), MYS=(101.4, 3.9), MMR=(95.9, 21.2), PHL=(122.8, 12.6), SGP=(105.0, 0.2, "start"), THA=(101, 15.4), VNM=(109.5, 12.4, "start"))
for i, k in enumerate(["MMR", "THA", "LAO", "KHM", "VNM", "MYS", "SGP", "BRN", "IDN", "PHL"]): s.append(f'<path class="on" style="--i:{i}" d="{path(LAND[k].intersection(c), T, .04, .004)}"/>')
x, y = T(103.82, 1.35); s.append(f'<circle class="dot" cx="{x:.0f}" cy="{y:.0f}" r="6"/>')
for k, (x, y, *e) in AT.items(): x, y = T(x, y); s.append(f'<text x="{x:.0f}" y="{y + 9:.0f}" text-anchor="{e[0] if e else "middle"}">{NAME[k]}</text>')
(OUT / "ten.svg").write_text("".join(s) + islands(T, 2.4) + "</svg>")

# 2. exports as a share of GDP
S = sorted(D["share"].items(), key=lambda x: -x[1])
(OUT / "share.html").write_text('<ol class="months share" aria-hidden="true">' + "".join(f'<li class="{"last" if v > 100 else ""}" style="--v:{v};--i:{i}"><b>{v:.0f}%</b><i></i><span>{NAME[k]}</span></li>' for i, (k, v) in enumerate(S)) + "</ol>")

# 3. two grids: how strict, how much support. Same order of countries in both.
P = [f"{y}{m:02d}" for y in (2020, 2021, 2022) for m in range(1, 13)]; order = sorted(NAME, key=lambda k: -sum(D["money"][k].values()))
def grid(data, cls):
    rows = "".join(f'<b>{NAME[k]}</b><p>' + "".join(f'<i style="--a:{data[k][p] / 100:.2f}"></i>' for p in P) + "</p>" for k in order)
    return f'<div class="grid {cls}" aria-hidden="true">{rows}<b></b><p class="years"><span>2020</span><span>2021</span><span>2022</span></p></div>'
(OUT / "strict.html").write_text(grid(D["strict"], "strict")); (OUT / "money.html").write_text(grid(D["money"], "money"))

# 4. exports against the same month of 2019: seven countries with every month on record
SEVEN = "IDN MYS MMR PHL SGP THA VNM".split(); E = D["exports"]; tot = lambda p: sum(E[p][k] for k in SEVEN)
dev = [100 * (tot(p) / tot("2019" + p[4:]) - 1) for p in P]; top, low = 52, 28
s = "".join(f'<li class="{"up" if v > 0 else "down"}{" worst" if v == min(dev) else ""}{" late" if i > 4 else ""}" style="--v:{abs(v):.1f};--i:{i if i < 5 else i - 5}"><i></i>' + (f"<b>{'+' if v > 0 else '−'}{abs(v):.0f}%</b>" if v in (min(dev), max(dev)) else "") + "</li>" for i, v in enumerate(dev))
(OUT / "dev.html").write_text(f'<div class="dev" aria-hidden="true"><ol>{s}</ol><p class="years"><span>2020</span><span>2021</span><span>2022</span></p></div>')
two = lambda y, k: E[f"{y}04"][k] + E[f"{y}05"][k]
R = sorted([(100 * (two(2020, k) / two(2019, k) - 1), k) for k in NAME if k != "KHM"])
(OUT / "fall.html").write_text('<ul class="fall" aria-hidden="true">' + "".join(f'<li class="{"down" if v < 0 else "up"}" style="--v:{abs(v):.1f};--i:{i}"><span>{NAME[k]}</span><i></i><b>{"+" if v > 0 else "−"}{abs(v):.0f}%</b></li>' for i, (v, k) in enumerate(R)) + "</ul>")

# 5. 36,930 rows, ten to a square
def field(cls, cols, rows, rest):
    assert cols * rows + rest == 3693
    return f'<svg class="field {cls}" viewBox="0 0 {cols * 10} {rows * 10 + 10}" preserveAspectRatio="xMinYMin meet" aria-hidden="true"><defs><pattern id="{cls}" width="10" height="10" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="6" height="6"/></pattern></defs><rect width="{cols * 10}" height="{rows * 10}" style="fill:url(#{cls})"/><rect y="{rows * 10}" width="{rest * 10}" height="10" style="fill:url(#{cls})"/></svg>'
(OUT / "field.svg").write_text(field("wide", 107, 34, 55) + field("tall", 60, 61, 33))

# 6. where the exports went in 2019: world map with the Pacific in the middle
b = (-28, -48, 328, 72); T, h = flat(b, 1600); c = box(*b); s = [f'<svg class="flows" viewBox="0 0 1600 {h:.0f}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">']
for k, g in LAND.items():
    if k == "ATA": continue
    d = path(unary_union([g.intersection(c), translate(g, 360).intersection(c)]), T, .25, .6)
    if d: s.append(f'<path class="{"home" if k in NAME else ""}" d="{d}"/>')
pt = lambda k: T(*(lambda x, y: (x + 360 if x < -28 else x, y))(*D["places"][k][:2]))
F = sorted([f for f in D["flows"] if f[1] not in NAME], key=lambda f: -f[2])[:130]
for i, (a, z, v) in enumerate(F): s.append(f'<path class="arc" pathLength="1" style="--i:{i};stroke-width:{max(.8, (v / 1000) ** .5 * 1.1):.1f}" d="{arc(pt(a), pt(z))}"/>')
(OUT / "flows.svg").write_text("".join(s) + islands(T, 1.3, False) + "</svg>")

# 7. gravity: Malaysia's buyers in 2019, first against their size, then against their distance
from math import log10
X1 = [log10(g) for _, g, _, _ in D["mys"]]; Y1 = [log10(v) for *_, v in D["mys"]]; X2 = [log10(d) for _, _, d, _ in D["mys"]]; Y2 = [log10(v / g) for _, g, _, v in D["mys"]]
def norm(a, lo=None, hi=None): lo, hi = lo if lo is not None else min(a), hi if hi is not None else max(a); return [min(1, max(0, (x - lo) / (hi - lo))) for x in a]
x1, y1, x2, y2 = norm(X1), norm(Y1), norm(X2), norm(Y2)
SHOW = dict(USA="United States", CHN="China", SGP="Singapore", JPN="Japan", DEU="Germany", BRN="Brunei", BRA="Brazil", THA="Thailand")
s = "".join(f'<li{(" class=\"named left wide\"" if k == "CHN" else " class=\"named wide\"" if k in ("THA", "DEU") else " class=named") if SHOW.get(k) else ""} style="--a:{x1[i]:.3f};--b:{y1[i]:.3f};--c:{x2[i]:.3f};--d:{y2[i]:.3f}">{"<span>" + SHOW[k] + "</span>" if SHOW.get(k) else ""}</li>' for i, (k, *_) in enumerate(D["mys"]))
(OUT / "gravity.html").write_text(f'<div class="gravity" aria-hidden="true"><p class="ya"><span>More exports</span><span>More exports per dollar of the buyer’s economy</span></p><ul>{s}</ul><p class="xa"><span>Bigger economy</span><span>Farther away</span></p></div>')

# 8. ASEAN's own pacts with others
b = (64, -48, 180, 51); T, h = flat(b, 1000); c = box(*b); s = [f'<svg class="pacts" viewBox="0 0 1000 {h:.0f}" aria-hidden="true">']; WITH = dict(CHN=("China", 104, 35), JPN=("Japan", 138, 36.5), KOR=("South Korea", 127.8, 36.4), IND=("India", 79, 22), AUS=("Australia", 134, -25), NZL=("New Zealand", 172.5, -42), HKG=("Hong Kong", 114.2, 22.3))
for k, g in LAND.items():
    if g.intersects(c): s.append(f'<path class="{"home" if k in NAME else "with" if k in WITH else ""}" d="{path(g.intersection(c), T, .15, .15 if k != "HKG" else 0)}"/>')
A = {k: T(*(D["places"][k][:2])) for k in NAME}; hub = T(109, 6)
for i, k in enumerate(NAME):
    for m in list(NAME)[i + 1:]: s.append(f'<path class="tie" pathLength="1" style="--i:0" d="{arc(A[k], A[m], .1)}"/>')
for i, (k, (lab, x, y)) in enumerate(WITH.items()):
    for m in NAME: s.append(f'<path class="tie out" pathLength="1" style="--i:{i + 2}" d="{arc(A[m], T(x, y), .12)}"/>')
for k, (lab, x, y) in WITH.items():
    x, y = T(x, y); e, dx, dy = dict(CHN=("end", -12, 6), JPN=("start", 14, -14), KOR=("end", -8, -14), HKG=("start", 14, 4), NZL=("end", -12, 34)).get(k, ("middle", 0, 34 if k == "AUS" else -14)); s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="6"/><text x="{x + dx:.0f}" y="{y + dy:.0f}" text-anchor="{e}">{lab}</text>')
(OUT / "pacts.svg").write_text("".join(s) + islands(T, 1.7) + "</svg>")
print("dev", [round(v) for v in dev]); print("fall", [(k, round(v)) for v, k in R]); print({p.name: p.stat().st_size for p in OUT.iterdir()})

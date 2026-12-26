"""Figures for /projects/tobacco/, written to scripts/pages/tobacco/*.svg|html.
Usage: python3 scripts/build_tobacco_figures.py gadm41_VNM_3.json adm2.geojson
Shapes: GADM 4.1 (wards, districts) and geoBoundaries/OCHA (Vietnam with Hoang Sa and Truong Sa).
Numbers: DEPOCEN Working Paper 200 (2025). Shop counts by ward are read off its Figure 1, monthly bars off Figure 4,
price pairs off Figure 7. Dots are placed at random inside each ward and never at a shop's real position."""
import json, math, random, sys
from pathlib import Path
from shapely.geometry import shape, Point, box
from shapely.ops import unary_union
OUT = Path(__file__).with_name("pages") / "tobacco"; OUT.mkdir(exist_ok=True)
rnd = random.Random(2025)
HN = [("Hoàn Kiếm", [("Hàng Buồm", 14), ("Hàng Bông", 14), ("Hàng Bài", 13), ("Tràng Tiền", 9)]), ("Đống Đa", [("Láng Hạ", 20), ("Kim Liên", 15), ("Nam Đồng", 6), ("Phương Liên", 6)]),
      ("Hà Đông", [("Phúc La", 12), ("Vạn Phúc", 12), ("Biên Giang", 10), ("Hà Cầu", 6)]), ("Gia Lâm", [("Trâu Quỳ", 25), ("Đa Tốn", 12), ("Văn Đức", 9), ("Dương Xá", 4)])]
SHOPS = json.loads((OUT / "hcmc.json").read_text())
MONTHS = [("Jan", 9, 0), ("Feb", 3, 0), ("Mar", 3, 0), ("Apr", 3, 0), ("May", 8, 1), ("Jun", 23, 1), ("Jul", 5, 0), ("Aug", 17, 2), ("Sep", 11, 1), ("Oct", 20, 2), ("Nov", 31, 8), ("Dec", 49, 6)]
key = lambda s: s.replace(" ", "")
W = {}
for f in json.load(open(sys.argv[1]))["features"]:
    p = f["properties"]
    if p["NAME_1"] in ("HàNội", "HồChíMinh"): W[(p["NAME_1"], p["NAME_2"], p["NAME_3"])] = shape(f["geometry"]).buffer(0)

def frame(bounds, w, pad=0.0):
    """lon/lat bounds -> function to a w-wide box, and its height"""
    x0, y0, x1, y1 = bounds; k = math.cos(math.radians((y0 + y1) / 2)); s = (w - 2 * pad) / ((x1 - x0) * k)
    return (lambda x, y: ((x - x0) * k * s + pad, (y1 - y) * s + pad)), (y1 - y0) * s + 2 * pad
def path(g, T, tol, least=0.0):
    out = []
    for p in getattr(g, "geoms", [g]):
        if p.geom_type != "Polygon": continue
        q = p.simplify(tol)
        if q.is_empty or p.area < least: continue
        out.append("M" + "L".join("%.1f %.1f" % T(*c[:2]) for c in q.exterior.coords[:-1]) + "Z")
    return "".join(out)
def scatter(g, n, T, gap):
    pts, tries = [], 0; x0, y0, x1, y1 = g.bounds
    while len(pts) < n:
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1); tries += 1
        if tries % 300 == 0: gap *= .92
        if g.contains(Point(x, y)):
            a = T(x, y)
            if all(math.dist(a, b) > gap for b in pts): pts.append(a)
    return pts
dot = lambda p, r, i: f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{r}" style="--i:{i}"/>'
def districts(city):
    D = {}
    for (c, d, w), g in W.items():
        if c == city: D.setdefault(d, []).append(g)
    return {d: unary_union(g).buffer(.0002).buffer(-.0002) for d, g in D.items()}

# 1. Vietnam
J = json.load(open(sys.argv[2]))["features"]
isl = {n: shape(f["geometry"]) for f in J for n in [f["properties"]["shapeName"]] if n in ("Hoang Sa", "Truong Sa")}
land = unary_union([shape(f["geometry"]).buffer(.004) for f in J if f["properties"]["shapeName"] not in isl])
b = unary_union([land] + list(isl.values())).bounds; T, h = frame(b, 600, 8); h += 34
s = [f'<svg class="vn" viewBox="0 0 600 {h:.0f}" aria-hidden="true"><path class="land" d="{path(land, T, .02, .004)}"/>']
for n, lab in (("Hoang Sa", "Hoàng Sa"), ("Truong Sa", "Trường Sa")):
    for p in isl[n].geoms: s.append('<circle class="isl" cx="%.1f" cy="%.1f" r="1.6"/>' % T(p.centroid.x, p.centroid.y))
    c = isl[n].envelope; x, y = T(c.centroid.x, c.bounds[1]); s.append(f'<text class="small" x="{x:.0f}" y="{y + 22:.0f}" text-anchor="middle">{lab}</text>')
for lab, x, y in (("Hanoi", 105.84, 21.02), ("Ho Chi Minh City", 106.68, 10.77)):
    x, y = T(x, y); s.append(f'<circle class="ring" cx="{x:.1f}" cy="{y:.1f}" r="15"/><circle class="city" cx="{x:.1f}" cy="{y:.1f}" r="7"/><text x="{x + 24:.0f}" y="{y + 8:.0f}">{lab}</text>')
(OUT / "vietnam.svg").write_text("".join(s) + "</svg>")

# 2. Hanoi: the four districts
D = districts("HàNội"); four = [key(d) for d, _ in HN]
b = unary_union([D[d] for d in four]).bounds; m = .035; b = (b[0] - m, b[1] - m, b[2] + m, b[3] + m); T, h = frame(b, 900); clip = box(*b)
s = [f'<svg class="hn" viewBox="0 0 900 {h:.0f}" aria-hidden="true">']
for d, g in D.items():
    if d not in four and g.intersects(clip): s.append(f'<path d="{path(g.intersection(clip), T, .0006)}"/>')
for i, (d, _) in enumerate(HN):
    g = D[key(d)]; c = g.representative_point(); x, y = T(c.x, c.y)
    s.append(f'<path class="on" style="--i:{i}" d="{path(g, T, .0004)}"/>')
for i, (d, _) in enumerate(HN):
    g = D[key(d)]; c = g.centroid; x, y = T(c.x, c.y); dx, dy = {"Hoàn Kiếm": (46, -44), "Đống Đa": (-150, -30)}.get(d, (0, 8))
    if dx: s.append(f'<path class="lead" d="M{x:.0f} {y:.0f}L{x + dx * .8:.0f} {y + dy * .8:.0f}"/>')
    s.append(f'<text style="--i:{i}" x="{x + dx:.0f}" y="{y + dy:.0f}" text-anchor="{"start" if dx > 0 else "end" if dx < 0 else "middle"}">{d}</text>')
(OUT / "hanoi.svg").write_text("".join(s) + "</svg>")

# 3. Sixteen wards, one dot per shop on the paper's map
assert sum(n for _, w in HN for _, n in w) == 187
s, i = ['<div class="wards" aria-hidden="true">'], 0
for a, (d, ws) in enumerate(HN):
    s.append(f'<div class="district"><b>{d}</b><ul>')
    for j, (name, n) in enumerate(ws):
        g = W[("HàNội", key(d), key(name))]; x0, y0, x1, y1 = g.bounds; k = math.cos(math.radians(21)); z = 108 / max((x1 - x0) * k, y1 - y0); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        T = lambda x, y: ((x - cx) * k * z + 60, (cy - y) * z + 60)
        P = scatter(g.buffer(-5 / z) if g.buffer(-5 / z).area > g.area * .3 else g, n, T, 15)
        s.append(f'<li style="--w:{a * 4 + j}"><svg viewBox="0 0 120 120"><path d="{path(g, T, 1 / z)}"/>' + "".join(dot(p, 3.4, i + q) for q, p in enumerate(P)) + f'</svg>{name}</li>'); i += n
    s.append("</ul></div>")
(OUT / "wards.html").write_text("".join(s) + "</div>")

# 4. Ho Chi Minh City
assert sum(n for *_, n in SHOPS) == 205
D = districts("HồChíMinh"); hit = unary_union([W[("HồChíMinh", d, w)] for d, w, _ in SHOPS]); b = hit.bounds; m = .012; b = (b[0] - m, b[1] - m, b[2] + m, b[3] + m); clip = box(*b); T, h = frame(b, 620)
s = [f'<svg class="hc" viewBox="-130 0 790 {h:.0f}" aria-hidden="true">'] + [f'<path d="{path(g.intersection(clip), T, .0005)}"/>' for g in D.values() if g.intersects(clip)]; i = 0
for d, w, n in SHOPS:
    g = W[("HồChíMinh", d, w)]
    for p in scatter(g, n, T, 9): s.append(dot(p, 4.2, i)); i += 1
for d, lab in (("Quận1", "District 1"), ("Quận11", "District 11"), ("Quận4", "District 4"), ("TânPhú", "Tân Phú"), ("NhàBè", "Nhà Bè")):
    q = [W[("HồChíMinh", a, w)] for a, w, _ in SHOPS if a == d]; c = unary_union(q).centroid; x, y = T(c.x, c.y); dx, dy = {"Quận1": (120, -40), "Quận11": (-90, 70), "Quận4": (130, 44), "TânPhú": (-96, 10), "NhàBè": (-150, 60)}[d]
    s.append(f'<path class="lead" d="M{x:.0f} {y:.0f}L{x + dx * .92:.0f} {y + dy * .92 - 7:.0f}"/><text x="{x + dx:.0f}" y="{y + dy:.0f}" text-anchor="{"start" if dx > 0 else "end"}">{lab}</text>')
(OUT / "hcmc.svg").write_text("".join(s) + "</svg>")

# 5. 5,366 prices, one square each, in a wide and a tall version
def field(cls, cols, rows, rest):
    assert cols * rows + rest == 5366
    return f'<svg class="field {cls}" viewBox="0 0 {cols * 10} {rows * 10 + 10}" preserveAspectRatio="xMinYMin meet" aria-hidden="true"><defs><pattern id="{cls}" width="10" height="10" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="6" height="6"/></pattern></defs><rect width="{cols * 10}" height="{rows * 10}" style="fill:url(#{cls})"/><rect y="{rows * 10}" width="{rest * 10}" height="10" style="fill:url(#{cls})"/></svg>'
(OUT / "field.svg").write_text(field("wide", 129, 41, 77) + field("tall", 73, 73, 37))
# price bars, left edge in thousand dong -> number of varieties, from Figure 3B
LEGAL = [(4.5, 5), (9.5, 42), (14.5, 34), (19.5, 18), (24.5, 7), (29.5, 7), (34.5, 6), (39.5, 6), (49.5, 1)]
ILLEGAL = [(7.6, 1), (17.6, 5), (22.6, 9), (27.6, 5), (32.6, 8), (37.6, 10), (42.6, 4), (47.6, 6), (52.6, 2), (57.6, 2), (62.6, 1), (67.6, 3), (77.6, 1), (87.6, 2), (92.6, 1), (97.6, 4), (112.6, 1)]
bar = lambda x, n, k, i, top=42: f'<i class="{k}" style="left:{100 * x / 120:.2f}%;width:{100 * 4.7 / 120:.2f}%;height:{n / top * 100:.1f}%;--i:{i}"></i>'
(OUT / "hist.html").write_text('<div class="hist" aria-hidden="true"><div class="legal"><span>Legal</span>' + "".join(bar(x, n, "le", i) for i, (x, n) in enumerate(LEGAL)) + '</div><div class="ticks">' + "".join(f'<span style="left:{100 * t / 120:.2f}%">{t},000</span>' for t in (10, 20, 30, 40, 60, 80, 100)) + '</div><div class="illegal"><span>Illegal</span>' + "".join(bar(x, n, "il", i, 11) for i, (x, n) in enumerate(ILLEGAL)) + "</div></div>")
(OUT / "deaths.svg").write_text('<svg class="deaths" viewBox="0 0 800 500" aria-hidden="true"><defs><pattern id="pd" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="5"/></pattern></defs><rect width="800" height="500" fill="url(#pd)"/></svg>')

# 6. Months, and price before and after
(OUT / "months.html").write_text('<ol class="months" aria-hidden="true">' + "".join(f'<li class="{"after" if i > 4 else ""}{" last" if m == "Dec" else ""}{" june" if m == "Jun" else ""}" style="--v:{a};--i:{i}"><b>{a}</b><i></i><span>{m}</span></li>' for i, (m, a, _) in enumerate(MONTHS)) + "</ol>")
P = json.loads((OUT / "prices.json").read_text()); rows = sorted([(a, b, 0) for a, b in P["L"]] + [(a, b, 1) for a, b in P["I"]]); lo, hi = 7000, 51500; X = lambda v: 100 * (v - lo) / (hi - lo)
(OUT / "prices.html").write_text(f'<div class="prices" aria-hidden="true"><div class="bands"><p style="left:0;width:{X(20000):.2f}%">Under 20,000 </p><p style="left:{X(20000):.2f}%;width:{X(30000) - X(20000):.2f}%">20,000–30,000 </p><p style="left:{X(30000):.2f}%;width:{100 - X(30000):.2f}%">Over 30,000 dong a pack </p></div><div class="rows">' + "".join(f'<i class="{"il" if k else "le"}" style="left:{X(a):.2f}%;width:{X(b) - X(a):.2f}%;top:{100 * (i + .5) / len(rows):.2f}%;--i:{i}"></i>' for i, (a, b, k) in enumerate(rows)) + "</div></div>")
print("ok", {p.name: p.stat().st_size for p in OUT.iterdir()})

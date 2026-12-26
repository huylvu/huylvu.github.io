/* A map drawn as slices from west to east. Plays once, then stops; it only draws when something moves. */
(function () {
    var box = document.querySelector('.map'), cv = box.querySelector('canvas'), g = cv.getContext('2d'), name = box.querySelector('.name div'), pick = box.querySelector('.pick');
    var set = JSON.parse(document.getElementById('layers').textContent), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var LEFT = -.04, RIGHT = .3, BG = '251,253,252', K = .961, TAU = Math.PI * 2, D, rows = [], n = 0, W, H, S, P, LE, small, cy, HT, Z = 1, SKIP = 2;
    function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; } function ease(x) { x = clamp(x); return x * x * (3 - 2 * x); } function mix(a, b, t) { return a + (b - a) * t; }
    function ramp(hex) { var c = hex.split(' ').map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }), o = new Float32Array(768); for (var i = 0; i < 256; i++) { var t = i / 255 * (c.length - 1), k = Math.min(c.length - 2, t | 0); for (var j = 0; j < 3; j++) o[i * 3 + j] = mix(c[k][j], c[k + 1][j], t - k); } return o; }

    /* what is on screen: from layer a to layer b, wave position w, roll 0..1 (flat map to ring), spin of the ring, yaw */
    var s = { a: -1, b: 0, w: 0, roll: 0, spin: 0, yaw: 0, dir: 0 }, hs = new Float32Array(2), ch = [0, 0, 0];
    function wave(u, v) { var d = s.dir === 0 ? 1 - v : s.dir === 1 ? u : s.dir === 2 ? v : 1 - u; return s.w >= 1 ? 1 : ease((s.w * 1.45 - d) / .45); }
    function cell(i, t) { var A = s.a < 0 ? 0 : set[s.a].v[i], B = set[s.b].v[i]; return mix(A, B, t) / 255; }
    function hue(ha, hb, t) { var B = set[s.b].c, A = s.a < 0 ? B : set[s.a].c, i = (ha | 0) * 3, j = (hb | 0) * 3; for (var k = 0; k < 3; k++) ch[k] = mix(A[i + k], B[j + k], t) | 0; return ch[0] + ',' + ch[1] + ',' + ch[2]; }

    /* ground position -> screen */
    var cyaw, syaw, out = [0, 0];
    function put(lon, v) {
        var x, y, b = s.roll, R = 15.03;
        if (b <= 0) { x = (lon - (102.1 + LE) / 2) * K; y = (.5 - v) * R; }
        else {
            var wide = (LE - 102.1) * K, u = (lon - 102.1) / (LE - 102.1), r = lon < 109.6 ? (lon - 102.1) / 7.5 * .84 : .84 + (lon - 109.6) / (LE - 109.6) * .16;
            var k = mix(wide / TAU, 1.1, b) / b, h = mix(R, small ? 3.9 : 4.9, b), an = (mix(u, r, b) - .5) * TAU * b + s.spin, q = k + (1 - v) * h;
            x = q * Math.sin(an); y = q * Math.cos(an) - (k + h / 2) * (1 - b * b);
        }
        out[0] = W / 2 + S * Z * (x * cyaw - y * syaw); out[1] = cy - S * Z * (x * syaw + y * cyaw) * P;
    }
    var px = new Float32Array(400), py = new Float32Array(400), ph = new Float32Array(400), pc = new Array(400);
    function strip(m, alpha) {
        var top = 0, i, tall = 1e9, low = 0; for (i = 0; i < m; i++) { if (ph[i] > top) top = ph[i]; tall = Math.min(tall, py[i] - ph[i] * HT); low += py[i] / m; }
        var x0 = px[0], x1 = px[m - 1]; if (Math.abs(x1 - x0) < 1) x1 = x0 + 1; var flat = g.createLinearGradient(x0, 0, x1, 0), fill = top > .02 ? g.createLinearGradient(x0, 0, x1, 0) : 0, last = '';
        for (i = 0; i < m; i++) { var key = pc[i] + (ph[i] * 24 | 0); if (key === last && i < m - 1) continue; last = key; var at = clamp((px[i] - x0) / (x1 - x0)); flat.addColorStop(at, 'rgb(' + pc[i] + ')'); if (fill) fill.addColorStop(at, 'rgba(' + pc[i] + ',' + Math.min(.72, ph[i] * 1.6).toFixed(2) + ')'); }
        g.globalAlpha = alpha;
        if (fill) {
            g.beginPath(); g.moveTo(px[0], py[0]); for (i = 0; i < m; i++) g.lineTo(px[i], py[i] - ph[i] * HT); for (i = m - 1; i >= 0; i--) g.lineTo(px[i], py[i]); g.closePath();
            g.fillStyle = 'rgb(' + BG + ')'; g.fill(); g.fillStyle = fill; g.fill();
            var fade = g.createLinearGradient(0, tall, 0, low); fade.addColorStop(0, 'rgba(' + BG + ',0)'); fade.addColorStop(1, 'rgba(' + BG + ',.9)'); g.fillStyle = fade; g.fill();
        }
        g.beginPath(); for (i = 0; i < m; i++) g.lineTo(px[i], py[i] - ph[i] * HT); g.strokeStyle = flat; g.stroke(); g.globalAlpha = 1;
    }
    function point(m, lon, v, i) { put(lon, v); px[m] = out[0]; py[m] = out[1]; var t = wave((lon - 102.1) / 7.5, v); if (i < 0) { ph[m] = 0; pc[m] = hue(0, 0, t); } else { ph[m] = cell(i, t); pc[m] = hue(s.a < 0 ? 0 : set[s.a].v[i], set[s.b].v[i], t); } }

    function draw() {
        cyaw = Math.cos(s.yaw); syaw = Math.sin(s.yaw); Z = 1;
        if (s.roll > 0 && s.roll < 1) { var bend = s.roll, reach = mix((LE - 102.1) * K / TAU, 1.1, bend) / bend + mix(15.03, small ? 3.9 : 4.9, bend); Z = Math.min(1, W * .45 / (S * reach * Math.sin(Math.min(Math.PI / 2, Math.PI * bend)))); }
        g.fillStyle = 'rgb(' + BG + ')'; g.fillRect(0, 0, W, H); g.lineJoin = 'round'; g.lineWidth = mix(Math.max(.7, Math.min(1.15, S / 34)), .85, clamp(s.roll));
        var r, k, i, m, v;
        if (D.points) { points(); islands(); return; }
        if (s.roll <= 0) rows.forEach(function (row) { for (k = 0; k < row.runs.length; k++) { var q = row.runs[k]; for (i = q[0], m = 0; i < q[1]; i++, m++) point(m, D.w + (i + .5) * D.dx, row.v, q[2] + i - q[0]); if (m === 1) { px[1] = px[0] + 2; py[1] = py[0]; ph[1] = ph[0]; pc[1] = pc[0]; m = 2; } strip(m, 1); } });
        else {
            var bits = [], sea = clamp(s.roll * 1.6); /* short pieces, sorted from back to front */
            rows.forEach(function (row, j) {
                var al = j % SKIP ? 1 - clamp(s.roll * 1.8) : 1; if (al <= 0) return;
                for (var c = 0, e; c < D.nc + 24; c = e) { /* cut where land meets sea */ var on = c < D.nc && row.at[c] >= 0; for (e = c + 1; e < c + 12 && e !== D.nc && e < D.nc + 24 && (e > D.nc || (row.at[e] >= 0) === on); e++); put(lonOf((c + e) / 2), row.v); bits.push([out[1], row, c, e, on ? al : al * sea]); }
            });
            bits.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (b) { if (b[4] <= 0) return; for (i = b[2], m = 0; i <= b[3]; i = i === b[3] ? i + 1 : Math.min(i + 2, b[3]), m++) { var id = i < D.nc ? b[1].at[i] : -1; point(m, lonOf(i), b[1].v, id); } strip(m, b[4]); });
        }
        islands();
    }
    function lonOf(i) { return !i ? D.w : i < D.nc ? D.w + (i + .5) * D.dx : 109.6 + (i - D.nc) / 24 * (LE - 109.6); }
    function tint(va, vb, A, B, t) { var grey = [128, 138, 135], a = va ? [0, 1, 2].map(function (k) { return set[s.a].c[A * 3 + k]; }) : grey, b = vb ? [0, 1, 2].map(function (k) { return set[s.b].c[B * 3 + k]; }) : grey; return [0, 1, 2].map(function (k) { return mix(a[k], b[k], t) | 0; }).join(','); } /* grey: no value here */
    /* point map: the land as fine dots, one circle per plant (area = capacity), small dots for lines and substations */
    var COL = { 500: '#e0353f', 220: '#7a3fd6', 110: '#1f8fd6', 0: '#8f9a97' }, base = [], big = 0;
    function prepare() {
        rows.forEach(function (row) { row.at.forEach(function (id, i) { if (id >= 0 && i % 2 === 0) base.push([D.w + (i + .5) * D.dx, row.v]); }); });
        function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }).join(','); }
        set.forEach(function (l) {
            l.pts = []; (l.parts || [l.id]).forEach(function (id) {
                var own = set.filter(function (q) { return q.id === id; })[0], net = id === 'lines' || id === 'substations';
                D.layers[id].forEach(function (p) {
                    var c = net ? rgb(l.parts ? '#a9b3b0' : COL[p[2]]) : own.c, k; if (!net) { k = (l.parts ? 120 : Math.round(90 + 165 * Math.sqrt(Math.min(1, p[2] / 2400)))) * 3; c = [c[k] | 0, c[k + 1] | 0, c[k + 2] | 0].join(','); }
                    l.pts.push([p[0], (D.n - p[1]) / 15.03, net ? (id === 'lines' ? 0 : p[2] === 500 ? 3.6 : p[2] === 220 ? 2.7 : p[2] ? 1.9 : 1.3) : p[2], c, net ? 0 : 1, p[3], own.name]);
                });
            });
        });
    }
    function radius(p) { return p[4] ? Math.max(small ? .9 : 1.25, Math.sqrt(p[2]) * S * .0105) : p[2] ? p[2] * (small ? .62 : 1) : small ? .55 : .85; }
    function pop(p, t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * (1 + 1.1 * Math.sin(Math.PI * t) * (1 - t)); }
    function points() {
        var i, p, t, q, z;
        base.forEach(function (b) { put(b[0], b[1]); t = wave((b[0] - 102.1) / 7.5, b[1]); q = Math.sin(Math.PI * t); z = (small ? .8 : 1.15) + q * .9; g.fillStyle = q > .04 ? 'rgba(90,105,101,' + (.42 + q * .4).toFixed(2) + ')' : 'rgba(90,105,101,.42)'; g.fillRect(out[0] - z / 2, out[1] - z / 2 - q * S * .22, z, z); });
        [s.a, s.b].forEach(function (k, turn) {
            if (k < 0 || (turn === 0 && (s.w >= 1 || k === s.b))) return;
            for (i = 0; i < set[k].pts.length; i++) {
                p = set[k].pts[i]; t = wave(clamp((p[0] - 102.1) / 7.5), clamp(p[1])); z = turn ? pop(p, t) : 1 - t; if (z <= .01) continue;
                put(p[0], p[1]); var R = radius(p) * z, x = out[0], y = out[1];
                if (!p[4] && !p[2]) { g.fillStyle = 'rgb(' + p[3] + ')'; g.fillRect(x - R, y - R, R * 2, R * 2); continue; }
                g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = 'rgba(' + p[3] + (p[4] && R > 2.5 ? ',.42)' : ',.85)'); g.fill(); if (p[4] && R > 2.5) { g.strokeStyle = 'rgb(' + p[3] + ')'; g.lineWidth = 1.1; g.stroke(); }
            }
        });
        key();
    }
    function key() { /* legend, lower left */
        var a = 1 - clamp(s.roll * 2.2), l = set[s.b], x = small ? 22 : Math.max(24, W * .04), y = H - (H < 520 ? 52 : small ? 142 : 92); if (a <= 0) return;
        g.globalAlpha = a; g.font = (small ? 11 : 13) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'left';
        if (l.id === 'lines' || l.id === 'substations') [[500, '500 kV'], [220, '220 kV'], [110, '110 kV'], [0, 'Lower or not given']].reverse().forEach(function (q, i) { var yy = y - i * (small ? 16 : 20); g.fillStyle = COL[q[0]]; g.beginPath(); g.arc(x + 4, yy - 4, 3.6, 0, TAU); g.fill(); g.fillStyle = '#5c6462'; g.fillText(q[1], x + 16, yy); });
        else {
            var yy = y; if (l.parts) l.parts.slice(2).reverse().forEach(function (id) { var o = set.filter(function (q) { return q.id === id; })[0], c = o.c; g.fillStyle = 'rgb(' + [c[360] | 0, c[361] | 0, c[362] | 0] + ')'; g.beginPath(); g.arc(x + 4, yy - 4, 4, 0, TAU); g.fill(); g.fillStyle = '#5c6462'; g.fillText(o.name, x + 16, yy); yy -= small ? 16 : 20; });
            var w = 0; if (l.parts) { if (small) { yy = y; w = 120; } else yy -= 14; } [1000, 100].forEach(function (mw) { var R = Math.sqrt(mw) * S * .0105; g.strokeStyle = '#5c6462'; g.lineWidth = 1; g.beginPath(); g.arc(x + w + R, yy - 4, R, 0, TAU); g.stroke(); g.fillStyle = '#5c6462'; var s_ = mw === 1000 ? '1,000 MW' : '100 MW'; g.fillText(s_, x + w + R * 2 + 6, yy); w += R * 2 + 20 + g.measureText(s_).width; });
        }
        g.globalAlpha = 1;
    }
    function near(mx, my) { /* the plant under the pointer */
        var best = null, d = 1e9; cyaw = Math.cos(s.yaw); syaw = Math.sin(s.yaw); set[s.b].pts.forEach(function (p) { if (!p[4]) return; put(p[0], p[1]); var q = Math.hypot(out[0] - mx, out[1] - my) - Math.max(radius(p), 5); if (q <= (radius(p) < 6 ? 4 : 0) && q + radius(p) < d) { d = q + radius(p); best = [p, out[0], out[1]]; } }); return best;
    }
    function islands() {
        var a = 1 - clamp(s.roll * 2.2) , va = s.a >= 0 && D.islv[set[s.a].id], vb = D.islv[set[s.b].id];
        g.lineWidth = small ? 1.2 : 1.6;
        D.isl.forEach(function (p, i) {
            var q = seat(p), v = mix((D.n - q[1]) / 15.03, Math.min(.985, (D.n - q[1]) / 15.03), clamp(s.roll)), t = wave(1, clamp(v)), A = va ? va[i] : 0, B = vb ? vb[i] : 0, h = mix(A, B, t) / 255; put(q[0], v);
            var x = out[0], y = out[1], c = tint(va, vb, A, B, t), d = (small ? .9 : 2.6) * (1 - .45 * clamp(s.roll));
            if (h > .02) { var f = g.createLinearGradient(0, y - h * HT, 0, y); f.addColorStop(0, 'rgba(' + c + ',.5)'); f.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = f; g.fillRect(x - d, y - h * HT, d * 2, h * HT); }
            g.strokeStyle = 'rgb(' + c + ')'; g.beginPath(); g.moveTo(x - d, y - h * HT); g.lineTo(x + d, y - h * HT); g.stroke();
        });
        if (a <= 0) return; g.globalAlpha = a; g.fillStyle = '#5c6462'; g.font = (small ? 11 : 13) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'center';
        [['Hoàng Sa', 112.1, 15.55, 110.8, 113.3], ['Trường Sa', 113.6, 6.75, 109.5, 117.7]].forEach(function (l) { var low = 0; if (small) [l[3], l[4]].forEach(function (x) { var q = seat([x, l[2] - .15]); put(q[0], (D.n - q[1]) / 15.03); low = Math.max(low, out[1]); }); var q = seat([l[1], l[2]]); put(q[0], (D.n - q[1]) / 15.03); g.fillText(l[0], out[0], Math.max(low, out[1]) + 14); });
        if (small) { g.strokeStyle = '#b9c2bf'; g.lineWidth = 1; [[110.8, 15.4, 113.3, 17.5], [109.5, 6.6, 117.7, 12]].forEach(function (f) { g.beginPath(); [[0, 1], [2, 1], [2, 3], [0, 3]].forEach(function (c) { var q = seat([f[c[0]], f[c[1]]]); put(q[0], (D.n - q[1]) / 15.03); g.lineTo(out[0], out[1]); }); g.closePath(); g.stroke(); }); }
        g.globalAlpha = 1;
    }
    /* on a phone the two archipelagos sit in frames closer to the coast */
    function seat(p) { return !small ? p : p[1] > 13 ? [p[0] - .75, p[1]] : [109.85 + (p[0] - 109.5) * .36, 8.6 + (p[1] - 6.6) * .36]; }

    function size() {
        var r = Math.min(devicePixelRatio || 1, 2); W = box.clientWidth; H = box.clientHeight; small = W < 640; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
        LE = small ? 112.95 : 117.4; P = small ? .86 : .78; var up = H < 520 ? 54 : small ? 178 : 158, down = H < 520 ? 44 : small ? 130 : 84, room = H - up - down;
        /* fit what the turning map really covers, peaks and labels included */
        var x0 = 0, x1 = 0, y0 = 1e9, y1 = -1e9, TOP = D.points ? 1.1 : 1.8, roll = s.roll, keep = s.yaw; S = 1; cy = 0; s.roll = 0;
        [LEFT, (LEFT + RIGHT) / 2, RIGHT].forEach(function (a) { cyaw = Math.cos(a); syaw = Math.sin(a);
            function see(lon, v) { put(lon, v); x0 = Math.min(x0, out[0] - W / 2); x1 = Math.max(x1, out[0] - W / 2); y0 = Math.min(y0, out[1]); y1 = Math.max(y1, out[1]); }
            rows.forEach(function (row) { row.runs.forEach(function (q) { see(D.w + q[0] * D.dx, row.v); see(D.w + q[1] * D.dx, row.v); }); }); D.isl.forEach(function (p) { p = seat(p); see(p[0], (D.n - p[1]) / 15.03); }); });
        s.roll = roll; s.yaw = keep; S = Math.min(W * (small ? .94 : .9) / (2 * Math.max(-x0, x1)), (room - 22) / (y1 - y0 + TOP)); HT = S * 1.75; SKIP = Math.max(2, Math.ceil(2.5 / ((small ? 3.9 : 4.9) / 167 * S * P))); cy = up - S * (y0 - TOP) + Math.max(0, (room - 22 - S * (y1 - y0 + TOP)) / 2);
    }

    /* the film: every layer in turn, then the map rolls into a ring, turns once and opens again */
    var EACH = 2300, FLOW = 1150, N = set.length, ROLL = 1500, TURN = 4200, END = N * EACH + ROLL * 2 + TURN, t0 = 0, film = false, move = null, drag = 0, yaw0 = LEFT, raf = 0, prev = 0, title = -1;
    var ringA = Math.min(2, N - 1), ringB = Math.min(4, N - 1) === N - 1 ? 1 : 4;
    var LAST = 0;
    function at(t) {
        var i = Math.min(N - 1, t / EACH | 0); s.roll = 0; s.spin = 0; s.yaw = yaw0 + (RIGHT - LEFT) * clamp(t / END) + drag;
        if (t < N * EACH) { s.a = i - 1; s.b = i; s.w = clamp((t - i * EACH) / FLOW); s.dir = i % 4; return i; }
        t -= N * EACH; s.dir = 1;
        if (t < ROLL) { s.a = N - 1; s.b = N - 1; s.w = 1; s.roll = ease(t / ROLL); return N - 1; }
        t -= ROLL;
        if (t < TURN) { s.roll = 1; s.spin = TAU * ease(t / TURN); var q = t / TURN * 3 | 0, seq = [N - 1, ringA, ringB, LAST]; s.a = seq[q]; s.b = seq[q + 1]; s.w = clamp((t - q * TURN / 3) / FLOW); return s.b; }
        s.a = s.b = LAST; s.w = 1; s.roll = 1 - ease((t - TURN) / ROLL); return LAST;
    }
    function label(i) {
        if (i === title) return; var first = title < 0; title = i; [].forEach.call(pick.querySelectorAll('[data-i]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-i') === i)); });
        function set_() { name.querySelector('h2').textContent = set[title].name; name.querySelector('p').textContent = set[title].note; name.classList.remove('off'); }
        if (first) set_(); else { name.classList.add('off'); setTimeout(set_, 220); }
    }
    function tick(now) {
        raf = 0; if (document.hidden || !seen) { prev = 0; return; } if (prev && now - prev < 30) { raf = requestAnimationFrame(tick); return; }
        var dt = prev ? Math.min(now - prev, 80) : 33; prev = now; var go = false;
        if (film) { t0 += dt; label(at(Math.min(t0, END))); if (t0 >= END) { film = false; yaw0 = s.yaw - drag; again.hidden = false; } else go = true; }
        else if (move) { move.t += dt; s.w = clamp(move.t / FLOW); s.roll = move.roll * (1 - ease(move.t / FLOW)); if (move.t < FLOW) go = true; else { move = null; s.a = s.b; s.w = 1; s.roll = 0; } }
        draw(); if (go) wake(); else prev = 0;
    }
    function wake() { if (!raf) raf = requestAnimationFrame(tick); }
    function show(i) { if (film) { film = false; yaw0 = s.yaw - drag; again.hidden = false; } var wasRing = s.roll; s.a = s.w > .5 ? s.b : s.a; s.b = i; s.w = 0; s.spin = 0; s.dir = i % 4; move = { t: still ? FLOW : 0, roll: wasRing }; label(i); wake(); }
    function play() { yaw0 = LEFT; drag = 0; t0 = 0; move = null; film = true; again.hidden = true; wake(); }

    var again = document.createElement('button'), seen = true; again.className = 'again'; again.type = 'button'; again.textContent = 'Play again'; again.onclick = play;
    set.forEach(function (l, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.setAttribute('data-i', i); b.onclick = function () { show(i); }; pick.appendChild(b); }); pick.appendChild(again); again.hidden = true;
    fetch(box.getAttribute('data-src')).then(function (r) { return r.json(); }).then(function (d) {
        D = d; d.runs.forEach(function (q, j) { var row = { v: (j + .5) / d.runs.length, runs: [], at: new Int32Array(d.nc).fill(-1) }; for (var k = 0; k < q.length; k += 2) { row.runs.push([q[k], q[k + 1], n]); for (var i = q[k]; i < q[k + 1]; i++) row.at[i] = n++; } rows.push(row); });
        set.forEach(function (l) { l.c = ramp(l.colors); if (d.points) return; var b = atob(d.layers[l.id]); l.v = new Uint8Array(n); for (var i = 0; i < n; i++) l.v[i] = b.charCodeAt(i); });
        if (d.points) { prepare(); LAST = N - 1; ringA = 3; ringB = 5; }
        size(); label(0); if (still) { at(FLOW); wake(); } else play();
        var hash = location.hash.match(/^#t=(\d+)$/); if (hash) { film = false; label(at(+hash[1])); draw(); } /* one fixed moment, for pictures */
        addEventListener('resize', function () { size(); draw(); }); document.addEventListener('visibilitychange', wake);
        new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) wake(); }).observe(box);
        var x0 = null, d0; cv.addEventListener('pointerdown', function (e) { x0 = e.clientX; d0 = drag; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', function (e) { if (x0 === null) return; var base = film ? s.yaw - drag : yaw0; drag = Math.max(-.35 - base, Math.min(.6 - base, d0 + (e.clientX - x0) / W * 1.6)); if (!film) s.yaw = yaw0 + drag; wake(); });
        if (d.points) {
            var tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.appendChild(tip);
            var hide = function () { tip.hidden = true; }, look = function (e) { var b = box.getBoundingClientRect(), f = film || move || s.roll > 0 || (x0 !== null && Math.abs(e.clientX - x0) > 4) ? null : near(e.clientX - b.left, e.clientY - b.top); if (!f) return hide(); tip.textContent = f[0][5] + ' · ' + f[0][6] + ', ' + f[0][2].toLocaleString('en-US') + ' MW'; tip.hidden = false; tip.style.left = Math.max(8, Math.min(W - tip.offsetWidth - 8, f[1] - tip.offsetWidth / 2)) + 'px'; tip.style.top = f[2] - radius(f[0]) - tip.offsetHeight - 8 + 'px'; };
            cv.addEventListener('pointermove', look); cv.addEventListener('click', look); cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); }); pick.addEventListener('click', hide);
        }
        ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { x0 = null; }); });
        addEventListener('keydown', function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); show((title + d + N) % N); } });
    });
})();

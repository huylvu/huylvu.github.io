/* Vietnam in lines: 75 slices from west to east. The film plays once and stops; nothing is drawn while nothing moves.
   A layer may have kinds (group, opt), be flatter than the rest (tall), or hold one map per year (years, means). */
(function () {
    var box = document.querySelector('.map'), cv = box.querySelector('canvas'), g = cv.getContext('2d'), name = box.querySelector('.name'), foot = box.querySelector('.foot'), pick = foot.querySelector('.pick'), sub = foot.querySelector('.seasons'), note = foot.querySelector('.note'), sign = box.querySelector('.sign');
    var cfg = JSON.parse(document.getElementById('layers').textContent), set = cfg.layers, still = matchMedia('(prefers-reduced-motion: reduce)').matches, by = {};
    var BG = '251,253,252', K = .961, TAU = Math.PI * 2, YAW0 = 0, YAW1 = .24, D, rows = [], W, H, S, P, LE, small, cy, HT, LW, RO, ER, EY, Z = 1, SEA = 24;
    set.forEach(function (l, i) { by[l.id] = i; });
    function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; } function ease(x) { x = clamp(x); return x * x * (3 - 2 * x); } function mix(a, b, t) { return a + (b - a) * t; }
    function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
    function ramp(hex) { var c = hex.split(' ').map(rgb), o = new Float32Array(768); for (var i = 0; i < 256; i++) { var t = i / 255 * (c.length - 1), k = Math.min(c.length - 2, t | 0); for (var j = 0; j < 3; j++) o[i * 3 + j] = mix(c[k][j], c[k + 1][j], t - k); } return o; }

    /* what is on screen: layer a turning into b (w 0..1), roll (flat map to ring), spin, mark (ring to emblem), yaw */
    var s = { a: -1, b: 0, w: 1, ns: 0, roll: 0, spin: 0, mark: 0, yaw: YAW0 };
    function wave(u, v) { var soft = s.roll > .5 ? .8 : .4; return s.w >= 1 ? 1 : ease((s.w * (1 + soft) - (s.ns ? v : u)) / soft); }
    function hue(ha, hb, t) { var B = set[s.b].c, A = s.a < 0 ? B : set[s.a].c, i = (ha | 0) * 3, j = (hb | 0) * 3; return (mix(A[i], B[j], t) | 0) + ',' + (mix(A[i + 1], B[j + 1], t) | 0) + ',' + (mix(A[i + 2], B[j + 2], t) | 0); }

    /* ground to screen. Rolled up, the south is the outer edge and the lines close into circles */
    var cyaw, syaw, out = [0, 0];
    function put(lon, v) {
        var x, y, b = s.roll, wide = (LE - 102.1) * K, u = (lon - 102.1) / (LE - 102.1);
        if (b <= 0) { x = (u - .5) * wide; y = (.5 - v) * D.h; }
        else {
            var r = lon < 109.6 ? (lon - 102.1) / 7.5 * .86 : .86 + (lon - 109.6) / (LE - 109.6) * .14, k = mix(wide / TAU, RO * .15, b) / b, h = mix(D.h, RO * .85, b), an = (mix(u, r, b) - .5) * TAU * b + s.spin, q = k + v * h;
            x = q * Math.sin(an); y = (k + h / 2) * (1 - b * b) - q * Math.cos(an);
        }
        out[0] = W / 2 + S * Z * (x * cyaw - y * syaw); out[1] = cy - S * Z * (x * syaw + y * cyaw) * P;
    }
    var px = new Float32Array(400), py = new Float32Array(400), ph = new Float32Array(400), pc = new Array(400);
    function point(m, lon, v, id) {
        put(lon, v); px[m] = out[0]; py[m] = out[1]; var t = wave((lon - 102.1) / 7.5, v), A = id < 0 || s.a < 0 ? 0 : set[s.a].v[id], B = id < 0 ? 0 : set[s.b].v[id];
        ph[m] = mix(s.a < 0 ? 0 : A * set[s.a].tall, B * set[s.b].tall, t) / 255; pc[m] = hue(A, B, t);
    }
    function under(m, k) { g.beginPath(); g.moveTo(px[0], py[0]); for (var i = 0; i < m; i++) g.lineTo(px[i], py[i] - ph[i] * HT * k); g.lineTo(px[m - 1], py[m - 1]); for (i = m - 2; i > 0; i--) g.lineTo(px[i], py[i]); g.closePath(); }
    function strip(m, alpha, ends) {
        var x0 = px[0], x1 = px[m - 1], top = 0, i, last = ''; if (Math.abs(x1 - x0) < 1) x1 = x0 + 1; for (i = 0; i < m; i++) if (ph[i] > top) top = ph[i];
        var line = g.createLinearGradient(x0, 0, x1, 0); for (i = 0; i < m; i++) { if (pc[i] === last && i < m - 1) continue; last = pc[i]; line.addColorStop(clamp((px[i] - x0) / (x1 - x0)), 'rgb(' + last + ')'); }
        g.globalAlpha = alpha;
        if (top > .015) { /* colour under the line, washed out step by step towards the ground */
            under(m, 1); g.fillStyle = 'rgb(' + BG + ')'; g.fill(); g.globalAlpha = alpha * .74; g.fillStyle = line; g.fill(); g.globalAlpha = alpha;
            var n = top * HT > 26 ? 9 : top * HT > 9 ? 5 : 3; g.fillStyle = 'rgba(' + BG + ',' + (1 - Math.pow(.1, 1 / n)).toFixed(3) + ')'; for (i = n; i > 0; i--) { under(m, i / (n + 1)); g.fill(); }
        }
        g.beginPath(); for (i = 0; i < m; i++) g.lineTo(px[i], py[i] - ph[i] * HT); g.strokeStyle = line; g.stroke();
        if (ends) [0, m - 1].forEach(function (i) { var h = ph[i] * HT; if (h < 5) return; var f = g.createLinearGradient(0, py[i] - h, 0, py[i]); f.addColorStop(0, 'rgba(' + pc[i] + ',.8)'); f.addColorStop(1, 'rgba(' + pc[i] + ',0)'); g.strokeStyle = f; g.beginPath(); g.moveTo(px[i], py[i] - h); g.lineTo(px[i], py[i]); g.stroke(); });
        g.globalAlpha = 1;
    }
    function lonOf(i) { return !i ? D.w : i < D.nc ? D.w + (i + .5) * D.dx : 109.6 + (i - D.nc) / SEA * (LE - 109.6); }

    function draw() {
        var k, i, m; cyaw = Math.cos(s.yaw); syaw = Math.sin(s.yaw); Z = 1; g.globalAlpha = 1; g.fillStyle = 'rgb(' + BG + ')'; g.fillRect(0, 0, W, H); g.lineJoin = 'round'; g.lineWidth = LW * (1 + .35 * clamp(s.roll));
        if (s.roll > 0 && s.roll < 1) { var b = s.roll, reach = mix((LE - 102.1) * K / TAU, RO * .15, b) / b + mix(D.h, RO * .85, b); Z = Math.min(1, W * .46 / (S * reach * Math.sin(Math.min(Math.PI / 2, Math.PI * b)))); }
        if (s.mark > 0) { Z *= 1 - .3 * Math.sin(Math.PI * Math.min(1, s.mark * 1.1)); return emblem(); }
        if (s.roll <= 0) rows.forEach(function (row) { row.runs.forEach(function (q) { for (i = q[0], m = 0; i < q[1]; i++, m++) point(m, D.w + (i + .5) * D.dx, row.v, q[2] + i - q[0]); if (m === 1) { px[1] = px[0] + 2; py[1] = py[0]; ph[1] = ph[0]; pc[1] = pc[0]; m = 2; } strip(m, 1, set[s.b].tall === 1); }); });
        else {
            var bits = [], sea = clamp(s.roll * 2.2); /* short pieces, back to front */
            rows.forEach(function (row) { for (var c = 0, e; c < D.nc + SEA; c = e) { var on = c < D.nc && row.at[c] >= 0; for (e = c + 1; e < c + 8 && e !== D.nc && e < D.nc + SEA && (e > D.nc || (row.at[e] >= 0) === on); e++); put(lonOf((c + e) / 2), row.v); bits.push([out[1], row, c, e, on ? 1 : sea]); } });
            bits.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (b) { for (i = b[2], m = 0; i <= b[3]; i++, m++) { var id = i < D.nc ? b[1].at[i] : -1; point(m, lonOf(i), b[1].v, id); } strip(m, b[4]); });
        }
        islands();
    }

    /* the ring opens and its 75 lines settle into a disc of red stripes with a gold star */
    var RED = rgb('#da251d'), GOLD = rgb('#f7b500'), star = [];
    for (var q = 0; q < 10; q++) star.push([Math.sin(q * Math.PI / 5) * (q % 2 ? .25 : .66), -Math.cos(q * Math.PI / 5) * (q % 2 ? .25 : .66)]);
    function cut(y) { var x = []; star.forEach(function (a, i) { var b = star[(i + 1) % 10]; if ((a[1] <= y) !== (b[1] <= y)) x.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }); return x.sort(function (a, b) { return a - b; }); }
    function emblem() {
        var R = ER, n = rows.length, total = D.nc + SEA, base = set[s.b].c, bands = [];
        rows.forEach(function (row, j) {
            var y = (j + .5) / n * 2 - 1, c = Math.sqrt(1 - y * y), xs = cut(y), t = ease(s.mark * 1.4 - .4 * j / n), gap = j % 5 > 2, i, on = -1; g.lineWidth = mix(LW, 2 * R / n + 1, t);
            function hit(x) { for (var k = 0; k < xs.length; k += 2) if (x > xs[k] && x < xs[k + 1]) return 1; return 0; }
            function pen(k) { var C = k ? GOLD : RED; g.strokeStyle = 'rgb(' + [0, 1, 2].map(function (q) { return mix(base[q], C[q], ease(t * 1.5)) | 0; }) + ')'; g.globalAlpha = gap && !k ? 1 - t : 1; }
            if (t >= 1) { /* settled: exact edges */ bands.push([j, gap]); return; }
            for (i = 0; i <= total; i++) {
                var f = i / total, X = (f * 2 - 1) * c, k = hit(X), id = i < D.nc ? row.at[i] : -1; put(lonOf(i), row.v); var x = mix(out[0], W / 2 + X * R, t), yy2 = mix(out[1] - (id < 0 ? 0 : set[s.b].v[id] / 255 * HT * (1 - t)), EY + y * R, t);
                if (k !== on) { if (on >= 0) { g.lineTo(x, yy2); g.stroke(); } on = k; pen(k); g.beginPath(); g.moveTo(x, yy2); } else g.lineTo(x, yy2);
            }
            g.stroke();
        });
        g.globalAlpha = 1; if (!bands.length) return; var bh = 2 * R / n;
        [[RED, function () { g.arc(W / 2, EY, R, 0, TAU); }], [GOLD, function () { star.forEach(function (p) { g.lineTo(W / 2 + p[0] * R, EY + p[1] * R); }); g.closePath(); }]].forEach(function (f, k) {
            g.save(); g.beginPath(); f[1](); g.clip(); g.beginPath(); bands.forEach(function (b) { if (k || !b[1]) g.rect(W / 2 - R, EY - R + b[0] * bh, 2 * R, bh); }); g.fillStyle = 'rgb(' + f[0] + ')'; g.fill(); g.restore();
        });
    }

    function islands() {
        var va = s.a >= 0 && D.islv[set[s.a].id], vb = D.islv[set[s.b].id], grey = [128, 138, 135], a = 1 - clamp(s.roll * 2.2), fade = 1 - .65 * clamp(s.roll); g.lineWidth = small ? 1.2 : 1.6;
        D.isl.forEach(function (p, i) {
            var q = seat(p), v = (D.n - q[1]) / D.h; if (s.roll > 0) v = mix(v, Math.min(.985, v), clamp(s.roll)); var t = wave(1, clamp(v)), A = va ? va[i] : 0, B = vb ? vb[i] : 0, h = mix(A, B, t) / 255; put(q[0], v);
            var x = out[0], y = out[1], ca = A ? set[s.a].c.subarray(A * 3, A * 3 + 3) : grey, cb = B ? set[s.b].c.subarray(B * 3, B * 3 + 3) : grey, c = [0, 1, 2].map(function (k) { return mix(ca[k], cb[k], t) | 0; }), d = (small ? .9 : 2.6) * (1 - .45 * clamp(s.roll)); g.globalAlpha = fade;
            if (h > .02) { var f = g.createLinearGradient(0, y - h * HT, 0, y); f.addColorStop(0, 'rgba(' + c + ',.5)'); f.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = f; g.fillRect(x - d, y - h * HT, d * 2, h * HT); }
            g.strokeStyle = 'rgb(' + c + ')'; g.beginPath(); g.moveTo(x - d, y - h * HT); g.lineTo(x + d, y - h * HT); g.stroke();
        });
        g.globalAlpha = a; if (a <= 0) { g.globalAlpha = 1; return; } g.fillStyle = '#5c6462'; g.font = (small ? 11 : 13) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'center';
        function at(lon, lat) { var q = seat([lon, lat]); put(q[0], (D.n - q[1]) / D.h); }
        [['Hoàng Sa', 112.1, 15.55, 110.8, 113.3], ['Trường Sa', 113.6, 6.75, 109.5, 117.7]].forEach(function (l) { var low = 0; if (small) [l[3], l[4]].forEach(function (x) { at(x, l[2] - .15); low = Math.max(low, out[1]); }); if (H < 520 && !small && l[0] === 'Hoàng Sa') { at(113.1, 16.2); g.textAlign = 'left'; g.fillText(l[0], out[0], out[1]); g.textAlign = 'center'; return; } at(l[1], l[2]); g.fillText(l[0], out[0], Math.max(low, out[1]) + 14); });
        if (small) { g.strokeStyle = '#b9c2bf'; g.lineWidth = 1; [[110.8, 15.4, 113.3, 17.5], [109.5, 6.6, 117.7, 12]].forEach(function (f) { g.beginPath(); [[0, 1], [2, 1], [2, 3], [0, 3]].forEach(function (c) { at(f[c[0]], f[c[1]]); g.lineTo(out[0], out[1]); }); g.closePath(); g.stroke(); }); }
        g.globalAlpha = 1;
    }
    /* on a phone the two archipelagos sit in frames closer to the coast */
    function seat(p) { return !small ? p : p[1] > 13 ? [p[0] - .75, p[1]] : [109.85 + (p[0] - 109.5) * .36, 8.6 + (p[1] - 6.6) * .36]; }

    function size() {
        var r = Math.min(devicePixelRatio || 1, 2); W = box.clientWidth; H = box.clientHeight; small = W < 640; cv.width = W * r; cv.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
        LE = small ? 112.95 : 117.4; P = small ? .93 : .89; var low = H < 520, up = low ? 50 : small ? 124 : Math.min(150, H * .15), down = foot.offsetHeight + (low ? 6 : 18), room = H - up - down;
        var x0 = 0, x1 = 0, y0 = 1e9, y1 = -1e9, keep = s.roll, pad = 1.6; S = 1; Z = 1; cy = 0; RO = 1; s.roll = 0; /* fit what the turning map really covers, peaks and labels included */
        [YAW0, YAW1].forEach(function (a) { cyaw = Math.cos(a); syaw = Math.sin(a);
            function see(lon, v) { put(lon, v); x0 = Math.min(x0, out[0] - W / 2); x1 = Math.max(x1, out[0] - W / 2); y0 = Math.min(y0, out[1]); y1 = Math.max(y1, out[1]); }
            rows.forEach(function (row) { row.runs.forEach(function (q) { see(D.w + q[0] * D.dx, row.v); see(D.w + q[1] * D.dx, row.v); }); }); D.isl.forEach(function (p) { p = seat(p); see(p[0], (D.n - p[1]) / D.h); }); });
        s.roll = keep; S = Math.min(W * (small ? .94 : .9) / (2 * Math.max(-x0, x1)), (room - 36) / (y1 - y0 + pad)); HT = S * 1.7; cy = up - S * (y0 - pad) + Math.max(0, (room - 36 - S * (y1 - y0 + pad)) / 2);
        RO = Math.min(W * .43, room * .52) / S; ER = Math.min(W * .4, (room - 44) / 2); EY = up + ER; if (room - 44 - 2 * ER > 0) EY += (room - 44 - 2 * ER) / 2; sign.style.top = EY + ER + 14 + 'px'; sign.style.bottom = 'auto'; LW = Math.max(.9, Math.min(2.1, S * D.dy * P * .27));
    }

    /* the film */
    var FLOW = 560, plan = [], END = 0, RING0, ROLL = 1100, RINGS = cfg.ring, ONE = 820, OPEN = 1300, t0 = 0, film = false, move = null, tour = 0, drag = 0, yaw0 = YAW0, raf = 0, prev = 0, title = -2;
    cfg.film.forEach(function (f, i) { plan.push({ t: END, i: by[f[0]], was: i ? by[cfg.film[i - 1][0]] : -1, quiet: f[2] === 0 }); END += f[1]; }); RING0 = END; END += ROLL + RINGS.length * ONE + OPEN + 1200;
    function at(t) {
        s.roll = s.spin = s.mark = 0; s.yaw = yaw0 + (YAW1 - YAW0) * clamp(t / RING0) + drag;
        if (t < RING0) { for (var k = plan.length - 1; plan[k].t > t; k--); var p = plan[k]; s.a = p.was; s.b = p.i; s.w = clamp((t - p.t) / (p.quiet ? 460 : FLOW)); s.ns = !!set[p.i].group && p.was >= 0 && set[p.was].group === set[p.i].group ? 1 : 0; if (set[p.i].years) turn((t - p.t - 700) / (cfg.film[k][1] - 1300) * (set[p.i].f.length - 1)); return p.quiet ? -1 : p.i; }
        t -= RING0; s.ns = 0; s.a = s.b = plan[plan.length - 1].i; s.w = 1; s.roll = ease(t / ROLL); s.yaw = yaw0 + (YAW1 - YAW0) * (1 - ease(t / ROLL)) + drag; if (t < ROLL * .5) return -1;
        var u = t - ROLL * .5, n = RINGS.length, k2 = Math.min(n - 1, u / ONE | 0); s.a = k2 ? by[RINGS[k2 - 1]] : s.b; s.b = by[RINGS[k2]]; s.w = clamp((u - k2 * ONE) / 520); s.spin = 1.5 * ease((t - ROLL * .6) / (n * ONE)); 
        t -= ROLL + n * ONE; if (t > 0) { s.a = s.b; s.w = 1; s.mark = clamp(t / OPEN); s.roll = 1 - .97 * ease(s.mark); s.spin = 1.5 * (1 - ease(s.mark)); } return -1;
    }
    /* the dust layer holds one map per year; n = 0 is the first year, fractions are in between */
    var air = -1, yr = -1, run = false, line = null, stop = null, lead = null; set.forEach(function (l, i) { l.tall = l.tall || 1; if (l.years) air = i; });
    function turn(n) {
        var l = set[air], k, u, i, a, b; n = Math.max(0, Math.min(l.f.length - 1, n)); if (n === yr) return; yr = n; k = Math.min(l.f.length - 2, n | 0); u = n - k; a = l.f[k]; b = l.f[k + 1];
        for (i = 0; i < l.v.length; i++) l.v[i] = a[i] + (b[i] - a[i]) * u + .5; if (title === air) stamp();
    }
    function stamp() { var l = set[air], k = Math.round(yr), y = l.years[0] + k; name.querySelector('h2').textContent = l.name + ' in ' + y; note.textContent = l.note.replace('{y}', y).replace('{m}', l.means[k].toFixed(1)); if (line) line.value = y; if (lead) lead.textContent = run || film ? 'Pause' : 'Play'; }
    function options(l) { /* the row above the layer names: seasons, kinds, or a line of years */
        var g0 = l && (l.group || (l.years && l.id)) || ''; if (sub.getAttribute('data-g') === g0) return; if (!l && film) return; sub.setAttribute('data-g', g0); sub.textContent = ''; line = lead = null; if (!g0) return;
        if (l.years) {
            lead = document.createElement('button'); lead.type = 'button'; lead.onclick = function () { if (film) { show(air, true); return; } if (!run && yr >= l.f.length - 1) turn(0); run = !run; stamp(); wake(); };
            line = document.createElement('input'); line.type = 'range'; line.min = l.years[0]; line.max = l.years[1]; line.step = 1; line.setAttribute('aria-label', 'Year'); line.oninput = function () { var y = +line.value; if (film) show(air, true); run = false; turn(y - l.years[0]); stamp(); wake(); };
            var a = document.createElement('span'), b = document.createElement('span'); a.textContent = l.years[0]; b.textContent = l.years[1]; [lead, a, line, b].forEach(function (e) { sub.appendChild(e); }); return;
        }
        set.forEach(function (m, i) { if (m.group !== g0) return; var b = document.createElement('button'); b.type = 'button'; b.textContent = m.opt; b.setAttribute('data-k', i); b.onclick = function () { show(i); }; sub.appendChild(b); });
    }
    function label(i) {
        if (i === title) return; title = i; var l = set[i], home = i < 0 ? -1 : by[l.group || l.id];
        name.classList.toggle('off', i < 0); if (l) name.querySelector('h2').textContent = l.title || l.name;
        note.textContent = l ? l.note : ' '; options(l); sub.classList.toggle('on', !!(l && (l.group || l.years))); if (i === air) stamp();
        [].forEach.call(pick.querySelectorAll('[data-i]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-i') === home)); }); [].forEach.call(sub.children, function (b) { if (b.hasAttribute('data-k')) b.setAttribute('aria-pressed', String(+b.getAttribute('data-k') === i)); });
    }
    function tick(now) {
        raf = 0; if (document.hidden || !seen) { prev = 0; return; } if (prev && now - prev < 15) { raf = requestAnimationFrame(tick); return; }
        var dt = prev ? Math.min(now - prev, 60) : 16, go = false; prev = now;
        if (film) { t0 += dt; label(at(Math.min(t0, END))); sign.classList.toggle('on', s.mark >= .85); if (t0 >= END) { film = false; again.hidden = false; } else go = true; }
        else if (move) { move.t += dt; s.w = clamp(move.t / FLOW); if (move.t < FLOW) go = true; else { move = null; s.a = s.b; s.w = 1; } }
        if (run && !move && !film) { turn(yr + dt / 200); if (yr >= set[air].f.length - 1) { run = false; stamp(); } else go = true; }
        draw(); if (move && move.old) { g.globalAlpha = 1 - ease(move.t / 380); g.drawImage(move.old, 0, 0, W, H); g.globalAlpha = 1; } if (go) wake(); else prev = 0;
    }
    function wake() { if (!raf) raf = requestAnimationFrame(tick); }
    function show(i, keep) {
        clearTimeout(tour); run = false; if (i === air && !keep) { run = !still && s.b !== air; if (run) turn(0); else if (still) turn(1e9); } if (film) yaw0 = s.yaw - drag; else if (s.mark > 0) yaw0 = YAW0 + .1; film = false; again.hidden = false; sign.classList.remove('on'); var g0 = set[s.b].group;
        var old = null; if (s.roll > 0) { old = document.createElement('canvas'); old.width = cv.width; old.height = cv.height; old.getContext('2d').drawImage(cv, 0, 0); s.mark = s.roll = 0; s.a = -1; s.yaw = yaw0 + drag; } else s.a = s.w > .5 ? s.b : s.a; s.spin = 0; s.b = i; s.w = 0; s.ns = set[i].group && g0 === set[i].group ? 1 : 0; if (keep) s.a = s.b; move = { t: still ? FLOW : 0, old: still ? null : old }; label(i); if (i === air) stamp(); wake();
    }
    /* a year: the four seasons in turn */
    function year(i) { show(i); if (!still && set[i + 1] && set[i + 1].auto && set[i + 1].group === set[i].group) tour = setTimeout(function () { year(i + 1); }, 1700); }
    function play() { clearTimeout(tour); run = false; yaw0 = YAW0; drag = 0; t0 = 0; move = null; film = true; again.hidden = true; sign.classList.remove('on'); wake(); }

    var again = document.createElement('button'), seen = true; again.className = 'again'; again.type = 'button'; again.textContent = 'Play again'; again.onclick = play;
    set.forEach(function (l, i) { if (l.group && l.group !== l.id) return; var b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.setAttribute('data-i', i); b.onclick = function () { if (l.auto) year(i); else show(i); }; pick.appendChild(b); }); pick.appendChild(again); again.hidden = true;
    fetch(box.getAttribute('data-src')).then(function (r) { return r.json(); }).then(function (d) {
        var n = 0; D = d; d.runs.forEach(function (q, j) { var row = { v: (j + .5) / d.runs.length, runs: [], at: new Int32Array(d.nc).fill(-1) }; for (var k = 0; k < q.length; k += 2) { row.runs.push([q[k], q[k + 1], n]); for (var i = q[k]; i < q[k + 1]; i++) row.at[i] = n++; } rows.push(row); });
        function read(q) { var b = atob(q), v = new Uint8Array(n); for (var i = 0; i < n; i++) v[i] = b.charCodeAt(i); return v; }
        set.forEach(function (l) { l.c = ramp(l.colors); if (l.years) { l.f = d.layers[l.id].map(read); l.v = new Uint8Array(n); } else l.v = read(d.layers[l.id]); }); turn(1e9);
        size(); label(0); if (still) { at(FLOW); wake(); again.hidden = false; } else play();
        var hash = location.hash.match(/^#t=(\d+)$/); if (hash) { film = false; label(at(Math.min(+hash[1], END))); sign.classList.toggle('on', s.mark >= .85); draw(); } /* one fixed moment, for pictures */
        addEventListener('resize', function () { size(); draw(); }); document.addEventListener('visibilitychange', wake); new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) wake(); }).observe(box);
        var x0 = null, d0; cv.addEventListener('pointerdown', function (e) { x0 = e.clientX; d0 = drag; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', function (e) { if (x0 === null || s.mark > 0) return; var base = film ? s.yaw - drag : yaw0; drag = Math.max(-.35 - base, Math.min(.6 - base, d0 + (e.clientX - x0) / W * 1.6)); if (!film) s.yaw = yaw0 + drag; wake(); });
        ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { x0 = null; }); });
        addEventListener('keydown', function (e) { if (e.target.tagName === 'INPUT') return; var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); show(((title < 0 ? s.b : title) + d + set.length) % set.length); } });
    });
})();

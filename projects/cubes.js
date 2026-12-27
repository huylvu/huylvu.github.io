/* Vietnam in cubes: one column per 10 km cell, read from the static API (api/vietnam/v1/cells.json).
   The same cubes fly from map to object to map. The film plays once and stops; nothing is drawn while nothing moves. */
(function () {
    var box = document.querySelector('.map'), cv = box.querySelector('canvas'), name = box.querySelector('.name'), title = name.querySelector('h2'), note = box.querySelector('.note'), pick = box.querySelector('.pick'), tabs = box.querySelector('.groups'), tip = box.querySelector('.tip'), sign = box.querySelector('.sign');
    var cfg = JSON.parse(document.getElementById('layers').textContent), LAY = cfg.layers, FILM = [], STACK = 3, TAU = Math.PI * 2;
    LAY.forEach(function (l, i) { if (!l.extra) FILM.push(i); }); /* the other layers have no object: their columns fly from map to map */
    var gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { box.classList.add('flat'); return; }
    var BG = [.984, .996, .992], SHADE = [.815, .826, .842], freeze = /#t=(\d+)/.exec(location.hash), still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---- small maths ---- */
    function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; } function ease(x) { x = clamp(x); return x * x * (3 - 2 * x); } function mix(a, b, t) { return a + (b - a) * t; }
    function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
    function ramp(s) { var c = s.split(' ').map(rgb); return function (t) { t = clamp(t) * (c.length - 1); var k = Math.min(c.length - 2, t | 0), u = t - k; return [0, 1, 2].map(function (j) { return mix(c[k][j], c[k + 1][j], u); }); }; }
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function noise(x, y, z) { var s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }
    function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; } function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; } function unit(a) { var l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }
    function look(eye, to, up) { var f = unit([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]), r = unit(cross(up, f)), u = cross(f, r); return new Float32Array([r[0], u[0], f[0], 0, r[1], u[1], f[1], 0, r[2], u[2], f[2], 0, -dot(r, eye), -dot(u, eye), -dot(f, eye), 1]); }
    function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
    function qaxis(x, y, z, a) { var s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; }

    /* ---- shaders ---- */
    var COMMON = `#version 300 es
precision highp float;
layout(location=0) in vec3 corner; layout(location=1) in vec3 normal;
layout(location=2) in vec4 pa; layout(location=3) in vec3 sa; layout(location=4) in vec3 ca;
layout(location=5) in vec4 pb; layout(location=6) in vec3 sb; layout(location=7) in vec3 cb; layout(location=8) in vec4 rn;
uniform float T, reach, vortex, ga, gb; uniform vec4 qa, qb; uniform vec3 oa, ob; uniform vec4 bladeA, bladeB; uniform mat4 VP, LP;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec4 qm(vec4 a, vec4 b){ return vec4(a.w*b.xyz + b.w*a.xyz + cross(a.xyz,b.xyz), a.w*b.w - dot(a.xyz,b.xyz)); }
vec2 turn(vec2 p, float a){ float c=cos(a), s=sin(a); return vec2(p.x*c - p.y*s, p.x*s + p.y*c); }
void place(out vec3 world, out vec3 nor, out vec3 col, out float t){
  vec3 la = pa.xyz, lb = pb.xyz; vec4 ra = qa, rb = qb;
  if (pa.w > .5) { la.xy = bladeA.xy + turn(la.xy - bladeA.xy, bladeA.z); ra = qm(qa, vec4(0,0,sin(bladeA.z*.5),cos(bladeA.z*.5))); }
  if (pb.w > .5) { lb.xy = bladeB.xy + turn(lb.xy - bladeB.xy, bladeB.z); rb = qm(qb, vec4(0,0,sin(bladeB.z*.5),cos(bladeB.z*.5))); }
  vec3 A = rot(qa, la) + oa, B = rot(qb, lb) + ob;
  float r0 = clamp(length(vortex > .5 ? A.xy : B.xy) / reach, 0., 1.), d = r0*(vortex > .5 ? .60 : .36) + rn.x*(vortex > .5 ? .06 : .20);
  t = clamp(T*(vortex > .5 ? 1.66 : 1.56) - d, 0., 1.); float e = t*t*(3.-2.*t), bell = sin(3.14159*t); vec3 P;
  if (vortex > .5) {
    float go = smoothstep(0., .55, t), land = smoothstep(.45, 1., t), an = rn.w*6.28318 - 3.14159 - 4.6*t*t, wide = mix(64., 44., t) + 20.*(rn.y - .5);
    vec2 a = turn(A.xy, -.9*go*go), b = turn(B.xy, 2.3*(1.-land)*(1.-land)); vec3 ring = vec3(cos(an)*wide, sin(an)*wide, 10. + 22.*rn.z);
    P = mix(mix(vec3(a, A.z), ring, go), vec3(b, B.z), land);
  } else {
    P = mix(A, B, e) + bell*vec3((rn.yz-.5)*15., 5. + 20.*rn.y); P.xy = turn(P.xy, -.32*bell);
  }
  vec3 s = mix(sa, sb, e); s = mix(s, vec3(1.35), bell*.8*step(.01, max(sa.x, sb.x)));
  vec4 q = mix(ra, rb * (dot(ra, rb) < 0. ? -1. : 1.), e); q = normalize(q); vec3 ax = normalize(vec3(rn.yz, fract(rn.w*97.)) - .5 + .001); float an = bell*(vortex > .5 ? 2.2 : 3.)*(rn.x + .3); q = qm(vec4(ax*sin(an*.5), cos(an*.5)), q);
  world = P + rot(q, corner*s); world.z = max(world.z, .0); nor = rot(q, normal); col = mix(ca*ga, cb*gb, smoothstep(.15,.85,t));
}`;
    var VS = COMMON + `
out vec3 vN, vC, vW; out vec2 vU; out vec4 vL; out float vQ;
void main(){ float t; place(vW, vN, vC, t); vQ = 1.; vU = abs(normal.x) > .5 ? corner.yz : abs(normal.y) > .5 ? corner.xz : corner.xy; vL = LP*vec4(vW + vN*.35, 1.); gl_Position = VP*vec4(vW, 1.); }`;
    var FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN, vC, vW; in vec2 vU; in vec4 vL; in float vQ; uniform sampler2DShadow sh; uniform vec3 sun, eye; out vec4 o;
float lit(vec3 p){ float s = 0.; for (int i=0;i<4;i++) s += texture(sh, vec3(p.xy + (vec2(i&1, i>>1)-.5)*.00055, p.z - .0012)); return s*.25; }
void main(){ vec3 n = normalize(vN); float d = max(dot(n, sun), 0.), l = d > 0. ? lit(vL.xyz*.5+.5) : 0.; vec2 u = vU*2.;
  vec3 c = vC*(.91 + .15*d*mix(.1, 1., l) - .13*(1.-l)*step(.05, d)); float up = max(dot(n, normalize(eye - vW)), 0.);
  float edge = max(abs(u.x), abs(u.y)), gap = smoothstep(.76, 1., edge); c *= 1. - .20*gap*(.4 + .6*up);
  c += (1.-c)*.34*l*d*smoothstep(.62, .1, length(u - vec2(-.28,.28))); o = vec4(c, 1.); }`;
    var SVS = COMMON + `
void main(){ vec3 w, n, c; float t; place(w, n, c, t); gl_Position = LP*vec4(w, 1.); }`, SFS = `#version 300 es
precision mediump float; void main(){}`;
    var GVS = `#version 300 es
layout(location=0) in vec3 corner; uniform mat4 VP, LP; out vec4 vL; void main(){ vec3 w = vec3(corner.xy*1600., 0.); vL = LP*vec4(w,1.); gl_Position = VP*vec4(w,1.); }`;
    var GFS = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec4 vL; uniform sampler2DShadow sh; uniform vec3 bg, shade; out vec4 o;
void main(){ vec3 p = vL.xyz*.5+.5; float s = 0.; if (any(lessThan(p, vec3(0.))) || any(greaterThan(p, vec3(1.)))) s = 1.; else for (int i=0;i<9;i++) s += texture(sh, vec3(p.xy + (vec2(i%3, i/3)-1.)*.0004, p.z - .0008))/9.; o = vec4(mix(shade, bg, s), 1.); }`;
    var QVS = `#version 300 es
layout(location=0) in vec3 corner; out vec2 u; void main(){ u = corner.xy + .5; gl_Position = vec4(corner.xy*2., 0., 1.); }`;
    var QFS = `#version 300 es
precision highp float; in vec2 u; uniform sampler2D im; uniform float k; uniform vec4 part; out vec4 o; void main(){ o = vec4(texture(im, min(u*part.xy, part.zw)).rgb*k, k); }`;
    function prog(v, f) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { var h = gl.createShader(s[0]); gl.shaderSource(h, s[1]); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); while (n--) { var i = gl.getActiveUniform(p, n); u[i.name] = gl.getUniformLocation(p, i.name); } return { p: p, u: u }; }
    var main = prog(VS, FS), shad = prog(SVS, SFS), ground = prog(GVS, GFS), quad = prog(QVS, QFS);

    /* ---- objects, as voxels: y is up, z comes towards the reader, about 100 units tall ---- */
    var N = 0;
    function solid(x0, x1, y0, y1, z0, z1, f) { return function (s, put) { for (var x = x0; x <= x1; x += s) for (var y = y0; y <= y1; y += s) for (var z = z0; z <= z1; z += s) { var c = f(x, y, z); if (c) put(x, y, z, c); } }; }
    function stamp(list) { return function (s, put) { list.forEach(function (b) { var R = b.r + s, i0 = Math.ceil((b.x - R) / s), i1 = (b.x + R) / s, j0 = Math.ceil((b.y - R) / s), j1 = (b.y + R) / s, k0 = Math.ceil((b.z - R) / s), k1 = (b.z + R) / s; for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) for (var k = k0; k <= k1; k++) { var x = i * s, y = j * s, z = k * s; if (Math.hypot(x - b.x, y - b.y, z - b.z) <= b.r) put(x, y, z, b.c); } }); }; }
    /* keep the skin of the object; the voxel size is the smallest one that uses at most n cubes */
    function skin(fill, n) {
        function go(s) { var m = new Map(), out = []; fill(s, function (x, y, z, c) { var i = Math.round(x / s) + 500, j = Math.round(y / s) + 500, k = Math.round(z / s) + 500; m.set(i * 1048576 + j * 1024 + k, [x, y, z, c]); }); m.forEach(function (v, q) { if (!(m.has(q + 1) && m.has(q - 1) && m.has(q + 1024) && m.has(q - 1024) && m.has(q + 1048576) && m.has(q - 1048576))) out.push(v); }); return out; }
        var s = 2.4, v = go(s); for (var i = 0; i < 5; i++) { var q = s * Math.sqrt(v.length / n) * (i ? 1.004 : 1.01); if (v.length <= n && v.length > n * .94) break; s = q; v = go(s); } while (v.length > n) { s *= 1.015; v = go(s); } return { v: v, s: s };
    }
    var fireC = ramp('#fff04a #ffd22e #ff9a1f #f4511e #dc2a22 #9c1a24'), stormC = ramp('#e0218a #c02ad0 #7a35dd #4a5fe8 #55b8f2 #a8ecf6 #f4fdff');
    function tongue(cx, cz, h, r, lean) { return function (x, y, z) { var u = y / h; if (u < 0 || u > 1) return 0; var R = r * 1.72 * Math.pow(u + .06, .42) * Math.pow(1 - u, .85), dx = x - cx - lean * u * u * h - h * .075 * Math.sin(u * 5.2 + cx * .12), dz = z - cz; return Math.hypot(dx, dz) < R ? 1 + Math.atan2(dz, dx) : 0; }; }
    var tongues = [[tongue(1, 0, 104, 27, -.06), 104], [tongue(-20, 6, 60, 17, -.16), 60], [tongue(21, 5, 72, 17, .16), 72]];
    var white = [.97, .97, .96], OBJ = {
        fires: { elev: .22, fill: solid(-46, 46, 0, 104, -34, 34, function (x, y, z) { for (var i = 0; i < 3; i++) { var a = tongues[i][0](x, y, z); if (a) { var u = y / tongues[i][1]; return fireC(u * .86 - .02 + .13 * Math.sin(a * 4 + u * 8) * (.3 + u)); } } }) },
        rainfall: { elev: .16, fill: solid(-38, 38, 0, 100, -38, 38, function (x, y, z) { var r = Math.hypot(x, z), v = (y - 36) / 64, R = v < 0 ? Math.sqrt(Math.max(0, 1296 - (y - 36) * (y - 36))) : 36 * Math.pow(1 - v, 1.35) * (1 + 1.2 * v); if (r > R) return 0; if (z > 0 && Math.hypot((x + 17) / 5, (y - 36) / 12) < 1) return [.93, .98, 1]; return ramp('#1f78d8 #2f97ee #58b8f8')(y / 100 - x / 160 + .1); }) },
        typhoons: { elev: 1.12, spin: -.5, fill: solid(-72, 72, -8, 8, -72, 72, function (x, y, z) { var r = Math.hypot(x, z), a = Math.atan2(z, x); if (r < 6.5 || r > 71) return 0; var hh = 1.2 + 6.5 * Math.pow(1 - r / 72, .8), w = r < 30 ? 9 : 1.12 * Math.pow(1 - (r - 30) / 42, .7), q = (a - 2.1 * Math.log(r / 20)) / Math.PI; q = Math.abs(q - Math.round(q)) * Math.PI; return q < w && Math.abs(y) < hh ? stormC((r - 6) / 62) : 0; }) },
        rice: { elev: .14, fill: (function () {
            var L = [], gold = ramp('#f7d560 #eeb52a #d9931c'), green = ramp('#2f8a34 #57b83f #93d957');
            /* an ear: a stem that rises and bends over, with long grains hanging on both sides; [foot, top, side, height, reach] */
            [[-7, -13, -1, 88, 30], [-3, -5, -1, 103, 24], [2, 6, 1, 97, 27], [6, 15, 1, 80, 31], [0, 1, 1, 70, 17], [-5, -16, -1, 66, 27]].forEach(function (p, k) {
                for (var i = 0; i <= 90; i++) { var u = i / 90, v = Math.max(0, u - .5) / .5, x, y, z = 5 * Math.sin(k * 2.4) * u + (k > 3 ? 8 * u : 0); if (u < .5) { x = mix(p[0], p[1], u * 2); y = p[3] * (u * 2) * .86; } else { var a = v * 2.5; x = p[1] + p[2] * p[4] * (1 - Math.cos(a)) / 1.8; y = p[3] * .86 + p[3] * .14 * Math.sin(Math.min(a, 1.57)) - (a > 1.57 ? 34 * (1 - Math.cos(a - 1.57)) * 1.7 : 0); }
                    L.push({ x: x, y: y, z: z, r: 1.25, c: green(.2 + u * .6) }); if (v > .22 && i % 4 === 0) for (var g = -1; g < 2; g += 2) { var c = gold(rnd()); for (var q = 0; q < 4; q++) L.push({ x: x + g * (2.2 + q * .55), y: y - 1 - q * 1.7, z: z + g * 1.6, r: [1.7, 2.3, 2.1, 1.3][q], c: c }); } } });
            [[-9, -46, 56], [-6, -30, 76], [7, 34, 72], [9, 50, 50], [3, 17, 62], [-2, -14, 50]].forEach(function (p, k) { for (var i = 0; i <= 60; i++) { var u = i / 60, w = 3.6 * Math.pow(Math.sin(Math.PI * Math.min(1, .12 + u * .88)), .7) + .5; for (var j = -1; j <= 1; j++) L.push({ x: mix(p[0], p[1], u * u) + j * w * .5, y: p[2] * Math.sin(u * 1.9) / .95, z: 8 * Math.sin(k * 2) * u, r: Math.max(1.15, w * .5), c: green(.15 + u * .75) }); } });
            return stamp(L); })() },
        coffee: { elev: .30, fill: (function () { /* a phin on a glass: condensed milk, coffee, steel filter */
            return solid(-42, 42, 0, 100, -42, 42, function (x, y, z) { var r = Math.hypot(x, z), R = 25 + y * .10;
                if (y < 58) { if (r > R) return 0; if (y < 3) return [.86, .92, .94]; if (y < 17) return [.98, .92, .78]; if (y < 45) return ramp('#7a451f #4a2412 #2e150b')((y - 15) / 14); return r > R - 3 ? [.86, .92, .94] : 0; }
                if (y < 62) return r < 41 ? (r > 37 ? [.72, .75, .79] : [.84, .86, .89]) : 0;
                if (y < 88) { if (r < 25) return Math.floor((y - 62) / 3.2) % 4 === 3 ? [.66, .69, .74] : [.80, .82, .86]; return Math.abs(z) < 4 && x > 25 && x < 40 && (y > 82 || y < 68 || x > 35) ? [.62, .65, .70] : 0; }
                if (y < 91) return r < 28 ? [.90, .92, .94] : 0; return y < 99 && r < 5.5 ? [.55, .58, .63] : 0; }); })() },
        earthquakes: { elev: .52, yaw: -.55, fill: solid(-54, 54, -4, 52, -34, 34, function (x, y, z) { var right = x > 4 + z * .22, q = y - (right ? -3.5 : 4); if (Math.abs(x) > 52 || Math.abs(z) > 33 || q < 0 || q > 44) return 0; if (Math.abs(x - 4 - z * .22) < .6 && q > 42) return 0; return [rgb('#3a1c5e'), rgb('#6d2371'), rgb('#b13070'), rgb('#e8553f'), rgb('#f68a3d'), rgb('#f7b765'), rgb('#f6dcab')][Math.min(6, Math.floor((q + 1.6 * Math.sin(x * .06 + z * .05)) / 6.3))] || rgb('#3a1c5e'); }) },
        wind_power: { elev: .30, blade: [0, 72], fill: (function () { var disc = solid(-44, 44, 0, 5, -44, 44, function (x, y, z) { return Math.hypot(x, z) < 43 ? ramp('#4fae35 #74cc48')(noise(Math.round(x / 3), 1, Math.round(z / 3))) : 0; }), tower = solid(-5, 5, 5, 76, -5, 5, function (x, y, z) { return Math.hypot(x, z) < 4.6 - y * .028 ? white : 0; });
            return function (s, put) { disc(s, put); tower(s, put); for (var x = -4.5; x <= 4.5; x += s) for (var y = 67.5; y <= 76.5; y += s) for (var z = -6; z <= 9; z += s) if (Math.hypot(x, y - 72) < 4.6) put(x, y, z, white); for (var k = 0; k < 3; k++) { var a = k * TAU / 3 + .3; for (var r = 4; r < 42; r += s * .7) { var w = r < 12 ? 2.6 : mix(4.2, 1.4, (r - 12) / 30); for (var q = -w; q <= w; q += s * .7) { var c = (r > 32 ? rgb('#3b86ea') : white).slice(); c.blade = 1; put(Math.cos(a) * r - Math.sin(a) * q, 72 + Math.sin(a) * r + Math.cos(a) * q, 11, c); } } } }; })() },
        night_lights: { elev: .20, glow: 1, fill: solid(-36, 36, 0, 102, -36, 36, function (x, y, z) { var r = Math.hypot(x, z), R; if (y < 26) { R = y < 5 ? 7 + y * 1.3 : 14.5 + 1.6 * Math.sin(y * 1.25); return r < R ? (Math.sin(y * 1.25) > 0 ? [.70, .73, .80] : [.50, .53, .62]) : 0; } R = y > 52 ? Math.sqrt(Math.max(0, 1190 - (y - 67) * (y - 67))) : mix(14.5, Math.sqrt(1190 - 225), ease((y - 26) / 26)); return r < R ? ramp('#e8b52e #ffd84e #ffe98a')(.35 + y / 260 - x / 120) : 0; }) }
    };
    var FONT = { V: '10001100011000110001010100101000100', i: '00100000000110000100001000010001110', e: '00000000000111010001111111000001110', t: '01000010001110001000010000100100110', n: '00000000001011011001100011000110001', a: '00000000000111000001011111000101111', m: '00000000001101010101101011000110001', d: '00001000010110110011100011000101111', A: '01110100011000110001111111000110001', P: '11110100011000111110100001000010000', I: '01110001000010000100001000010001110' };
    function finale(n) { /* a red disc in stripes, a gold star, and the name in pixels */
        var out = [], s = 1.18, R = 47, red = rgb('#da251d'), gold = rgb('#ffcd00'), star = [], k, word = 'Vietnam data API', px = 1.55, x0; for (k = 0; k < 10; k++) star.push([Math.sin(k * Math.PI / 5) * (k % 2 ? 11.8 : 31), Math.cos(k * Math.PI / 5) * (k % 2 ? 11.8 : 31)]);
        function inside(x, y) { for (var c = 0, i = 0, j = 9; i < 10; j = i++) { var a = star[i], b = star[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
        for (var j = -40; j <= 40; j++) for (var i = -40; i <= 40; i++) { var x = i * s, y = j * s; if (Math.hypot(x, y) > R) continue; var g = inside(x, y); if (!g && (j + 40) % 5 > 2) continue; out.push([x, y + 62, 0, g ? gold : red, s]); if (g) out.push([x, y + 62, s, gold, s]); }
        x0 = -(word.length * 6 - 1) / 2 * px; word.split('').forEach(function (ch, c) { var f = FONT[ch]; if (f) for (var q = 0; q < 35; q++) if (f[q] === '1') out.push([x0 + (c * 6 + q % 5 + .5) * px, 4 - (q / 5 | 0) * px, 0, [.16, .17, .19], px]); });
        return out.slice(0, n);
    }

    /* ---- states: 10 numbers per cube (x y z blade, size, colour) ---- */
    var C, MAPS = [], OBJS = [], ORDER, CX = 0, CY = 0, B0 = .9, HIGH = 11;
    function base(D) {
        C = D.rows.map(function (r) { return { lon: r[0], lat: r[1], code: r[2], v: r.slice(3), x: Math.round((r[0] - 102.10) / .0936 - .5), y: -Math.round((23.45 - r[1]) / .09 - .5) }; });
        var x1 = Math.max.apply(0, C.map(function (c) { return c.x; })), y0 = Math.min.apply(0, C.map(function (c) { return c.y; })); CX = x1 / 2; CY = y0 / 2; C.forEach(function (c) { c.x -= CX; c.y -= CY; c.isle = c.lon > 109.7; });
        N = C.length * STACK; ORDER = rank(C.length * STACK, function (i) { var c = C[i / STACK | 0]; return [c.x, c.y]; });
    }
    /* cubes are paired by direction from the middle, so that neighbours travel together */
    function rank(n, at) { var a = []; for (var i = 0; i < n; i++) { var p = at(i); a.push([Math.floor((Math.atan2(p[1], p[0]) + Math.PI) / TAU * 40), Math.hypot(p[0], p[1]), i]); } return a.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1]; }).map(function (p) { return p[2]; }); }
    function mapState(k) {
        var l = LAY[k], col = ramp(l.colors), f = new Float32Array(N * 10), v = C.map(function (c) { return c.v[k]; }), s = v.filter(function (x) { return x !== null; }).sort(function (a, b) { return a - b; }), lo = l.from === 'min' ? s[0] : 0, hi = s[Math.floor((s.length - 1) * (l.top || 1))] || 1, grey = [.66, .70, .715];
        l.at = C.map(function (c, i) { var q = v[i], u = q === null ? 0 : Math.pow(clamp((q - lo) / (hi - lo)), l.gamma), h = B0 + u * HIGH * (l.tall || 1), w = q === null ? grey : col(u); for (var j = 0; j < STACK; j++) f.set([c.x, c.y, h * (j + .5) / STACK, 0, .97, .97, h / STACK, w[0], w[1], w[2]], (i * STACK + j) * 10); return h; });
        return { f: f, q: [0, 0, 0, 1], o: [0, 0, 0] };
    }
    function objState(id) {
        var o = OBJ[id] || { elev: 0 }, w = OBJ[id] ? skin(o.fill, N) : null, v = w ? w.v : finale(N), f = new Float32Array(N * 10), lift = OBJ[id] ? 50 : 40;
        var order = rank(N, function (i) { var p = v[i % v.length]; return o.elev > 1 ? [p[0], -p[2]] : [p[0], p[1] - lift]; });
        for (var j = 0; j < N; j++) { var i = order[j], p = v[i % v.length], c = p[3], s = (w ? w.s : p[4]) * .98 * (i < v.length ? 1 : .5); f.set([p[0], p[1], p[2], c.blade || 0, s, s, s, c[0], c[1], c[2]], ORDER[j] * 10); }
        return { f: f, id: id, conf: o, n: v.length };
    }

    /* ---- buffers ---- */
    var vao = gl.createVertexArray(), cube = gl.createBuffer(), bufs = [], rb = gl.createBuffer(), bound = [null, null];
    function faces() { var o = []; [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(function (n) { var u = n[0] ? [0, 1, 0] : [1, 0, 0], v = cross(n, u); [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (c) { for (var i = 0; i < 3; i++) o.push((n[i] + u[i] * c[0] + v[i] * c[1]) / 2); o.push(n[0], n[1], n[2]); }); }); return new Float32Array(o); }
    function setup() {
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, cube); gl.bufferData(gl.ARRAY_BUFFER, faces(), gl.STATIC_DRAW); [0, 1].forEach(function (i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); });
        for (var i = 2; i < 9; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
        var r = new Float32Array(N * 4); for (i = 0; i < N * 4; i++) r[i] = rnd(); ORDER.forEach(function (c, j) { r[c * 4 + 3] = j / N; }); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, r, gl.STATIC_DRAW); gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 0, 0);
    }
    function bind(slot, st) { if (bound[slot] === st) return; bound[slot] = st; if (!st.b) { st.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, st.b); gl.bufferData(gl.ARRAY_BUFFER, st.f, gl.STATIC_DRAW); } gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, st.b); var l = slot ? 5 : 2; gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(l + 1, 3, gl.FLOAT, false, 40, 16); gl.vertexAttribPointer(l + 2, 3, gl.FLOAT, false, 40, 28); }

    /* ---- targets ---- */
    var SH = 2048, shT = gl.createTexture(), shF = gl.createFramebuffer(), ms = gl.createFramebuffer(), one = gl.createFramebuffer(), acc = gl.createFramebuffer(), rc = gl.createRenderbuffer(), rd = gl.createRenderbuffer(), t1 = gl.createTexture(), t2 = gl.createTexture(), half = gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'), pw = 0, ph = 0, qw = 0, qh = 0, W = 0, H = 0;
    gl.bindTexture(gl.TEXTURE_2D, shT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH); [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    function targets() {
        [[t1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, one], [t2, half ? gl.RGBA16F : gl.RGBA8, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, acc]].forEach(function (q) { gl.bindTexture(gl.TEXTURE_2D, q[0]); gl.texImage2D(gl.TEXTURE_2D, 0, q[1], pw, ph, 0, q[2], q[3], null); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); }); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); }); gl.bindFramebuffer(gl.FRAMEBUFFER, q[4]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q[0], 0); });
        gl.bindRenderbuffer(gl.RENDERBUFFER, rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA8, pw, ph); gl.bindRenderbuffer(gl.RENDERBUFFER, rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, pw, ph); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rd);
    }

    /* ---- camera: one fixed place; the map can be turned a little ---- */
    var ELEV = 1.13, FOV = .34, yaw = 0, drag = 0, dist = 700, sx = 0, sy = 0, VP, eye, SUN = unit([-.62, .42, .86]), LP, REACH = 120;
    function camera() {
        var y = yaw + drag, far = dist * (1 + .42 * Math.abs(drag)), d = [Math.sin(y) * -Math.cos(ELEV), -Math.cos(y) * Math.cos(ELEV), Math.sin(ELEV)]; eye = d.map(function (v) { return v * far; }); var V = look(eye, [0, 0, 0], [0, 0, 1]), f = 1 / Math.tan(FOV / 2), n = far * .3, r = far * 2.4, P = new Float32Array([f * H / W, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]);
        VP = mul(P, V);
    }
    function project(x, y, z) { var m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * W / 2, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * H / 2]; }
    function lamp() { var V = look(SUN.map(function (v) { return v * 400; }), [0, 0, 0], [0, 1, 0]), h = 150; LP = mul(new Float32Array([1 / h, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / 350, 0, 0, 0, -400 / 350, 1]), V); }
    /* objects stand facing the reader, seen from their own height */
    function pose(st, sway) {
        if (st.q) return st; var o = st.conf, lean = Math.PI / 2 - ELEV;
        /* local y (up) to screen up, local z to the reader, then tipped by elev */
        var q = qmul(qaxis(0, 0, 1, -yaw - drag), qmul(qaxis(1, 0, 0, lean + o.elev), qaxis(0, 1, 0, st.id === 'end' ? 0 : (o.yaw || 0) + sway * (o.elev > 1 ? 3 : 1)))), c = o.elev > 1 ? 0 : st.id === 'end' ? 42 : 50, up = turnv(q, [0, c, 0]);
        return { q: q, o: [-up[0], -up[1], (o.elev > 1 ? 34 : st.id === 'end' ? 24 : 40) - up[2]] };
    }
    function turnv(q, v) { var a = cross(q, v).map(function (x, i) { return x + q[3] * v[i]; }), b = cross(q, a); return v.map(function (x, i) { return x + 2 * b[i]; }); }

    /* ---- one frame: s = {a, b, T, vortex, sway, blade, glow}; moving frames are averaged for the blur ---- */
    function uniforms(p, s) {
        var u = p.u, A = pose(s.a, s.sway), B = pose(s.b, s.sway), ba = s.a.conf && s.a.conf.blade || [0, 0], bb = s.b.conf && s.b.conf.blade || [0, 0]; gl.uniform1f(u.T, s.T); gl.uniform1f(u.reach, REACH); gl.uniform1f(u.vortex, s.vortex ? 1 : 0); gl.uniform4fv(u.qa, A.q); gl.uniform4fv(u.qb, B.q); gl.uniform3fv(u.oa, A.o); gl.uniform3fv(u.ob, B.o);
        gl.uniform4f(u.bladeA, ba[0], ba[1], s.blade, 0); gl.uniform4f(u.bladeB, bb[0], bb[1], s.blade, 0); gl.uniform1f(u.ga, s.a.conf && s.a.conf.glow ? s.glow : 1); gl.uniform1f(u.gb, s.b.conf && s.b.conf.glow ? s.glow : 1); gl.uniformMatrix4fv(u.LP, false, LP); if (u.VP) gl.uniformMatrix4fv(u.VP, false, VP);
    }
    function pass(s) {
        bind(0, s.a); bind(1, s.b); gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(shad.p); uniforms(shad, s); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, N);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, qw, qh); gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shT);
        gl.useProgram(ground.p); gl.uniformMatrix4fv(ground.u.VP, false, VP); gl.uniformMatrix4fv(ground.u.LP, false, LP); gl.uniform3fv(ground.u.bg, BG); gl.uniform3fv(ground.u.shade, SHADE); gl.depthMask(false); gl.drawArraysInstanced(gl.TRIANGLES, 24, 6, 1); gl.depthMask(true);
        gl.enable(gl.CULL_FACE); gl.useProgram(main.p); uniforms(main, s); gl.uniform3fv(main.u.sun, SUN); gl.uniform3fv(main.u.eye, eye); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, N); gl.disable(gl.CULL_FACE);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one); gl.blitFramebuffer(0, 0, qw, qh, 0, 0, qw, qh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    function copy(tex, to, k, add) { gl.bindFramebuffer(gl.FRAMEBUFFER, to); if (to) gl.viewport(0, 0, qw, qh); else gl.viewport(0, 0, pw, ph); gl.disable(gl.DEPTH_TEST); if (add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND); gl.useProgram(quad.p); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(quad.u.k, k); gl.uniform4f(quad.u.part, qw / pw, qh / ph, (qw - .5) / pw, (qh - .5) / ph); gl.drawArraysInstanced(gl.TRIANGLES, 24, 6, 1); gl.disable(gl.BLEND); }
    function render(t, n) { /* n moments spread over the time the shutter is open */
        var s = scene(t); if (!s) return; camera(); if (!half || !s.moving) n = 1; var part = n < 2 || freeze ? 1 : Math.min(1, Math.sqrt(3.8e6 / (pw * ph))); qw = Math.round(pw * part); qh = Math.round(ph * part);
        if (n < 2) { pass(s); copy(t1, null, 1); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, acc); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); for (var i = 0; i < n; i++) { pass(scene(t - 15 * (1 - (i + 1) / n))); copy(t1, acc, 1 / n, true); } copy(t2, null, 1); }
        words(s);
    }

    /* ---- the film ---- */
    var IN = 1050, SHOW = 520, OUT = 900, HOLD = 1150, FIRST = 1500, ENDHOLD = 2600, clips = [], END = 0;
    function map(k) { return MAPS[k] || (MAPS[k] = mapState(k)); }
    function reel(list, from) { /* list of layers to visit; from = the layer on screen */
        clips = []; END = 0; function cut(d, o) { o.t = END; o.d = d; END += d; clips.push(o); }
        if (from < 0) { cut(FIRST, { a: MAPS[list[0]], b: MAPS[list[0]], l: list[0] }); from = list[0]; list = list.slice(1); }
        list.forEach(function (k) { map(k); if (!OBJ[LAY[k].id]) { cut(OUT, { a: MAPS[from], b: MAPS[k], l: k, v: 0 }); cut(300, { a: MAPS[k], b: MAPS[k], l: k }); from = k; return; } var o = obj(LAY[k].id); cut(IN, { a: MAPS[from], b: o, l: from, v: 1 }); cut(SHOW, { a: o, b: o, l: -1 }); cut(OUT, { a: o, b: MAPS[k], l: k, v: 0 }); cut(HOLD, { a: MAPS[k], b: MAPS[k], l: k }); from = k; });
        return from;
    }
    function obj(id) { return OBJS[id] || (OBJS[id] = objState(id)); }
    function scene(t) {
        t = Math.max(0, Math.min(END - 1, t)); for (var i = clips.length - 1; i > 0 && clips[i].t > t; i--); var c = clips[i], u = (t - c.t) / c.d, flying = c.v !== undefined, since = c.b.conf ? t - c.t - (flying ? IN : 0) : t - c.t + SHOW;
        yaw = film ? .10 * Math.sin(t / 5200) : yaw; return { a: c.a, b: c.b, T: flying ? u : 1, vortex: c.v === 1, moving: flying || !!(c.a.conf && c.a.conf.blade), sway: Math.min(.4, .08 + since / 2600), blade: -t / 260, glow: .62 + .43 * ease((since + 60) / 260), l: !flying ? c.l : c.v ? (u < .16 ? c.l : -1) : (u > .55 ? c.l : -1), end: c.b.id === 'end' && (!flying || u > .9) };
    }
    /* the layers sit in groups; one group is open at a time */
    var open = '', held = false;
    function group(g, follow) { if (g !== open) { open = g; [].forEach.call(tabs.querySelectorAll('[data-g]'), function (b) { b.setAttribute('aria-expanded', String(b.getAttribute('data-g') === g)); }); [].forEach.call(pick.children, function (b) { b.hidden = b.getAttribute('data-group') !== g; }); pick.scrollLeft = 0; } var on = follow && pick.querySelector('[aria-pressed=true]'); if (on) pick.scrollLeft = on.offsetLeft - (pick.clientWidth - on.offsetWidth) / 2; }
    var shown = -2, isles = [].slice.call(box.querySelectorAll('.isle'));
    function words(s) {
        if (s.l !== shown) { shown = s.l; name.classList.toggle('off', s.l < 0); var l = LAY[s.l]; if (l) { title.textContent = l.name; note.textContent = l.note; } else note.textContent = '\u00a0'; [].forEach.call(pick.querySelectorAll('[data-i]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-i') === s.l)); }); isles.forEach(function (e) { e.classList.toggle('on', s.l >= 0); }); if (l && !(film && held)) group(l.group, true); }
        if (s.l >= 0) isles.forEach(function (e, i) { var q = ISLE[i], p = project((q[0] - 102.10) / .0936 - .5 - CX, -((23.45 - q[1]) / .09 - .5) - CY, 0); e.style.transform = 'translate(-50%,0) translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)'; });
    }
    var ISLE = [[112.1, 15.35], [114.7, 12.75]];

    /* ---- running: 30 frames a second while something moves, then nothing ---- */
    var film = true, clock = 0, prev = 0, raf = 0, now = 0, seen = true, again, cur = -1;
    function wake() { if (!raf && !freeze) raf = requestAnimationFrame(tick); }
    function tick(ms) {
        raf = 0; if (document.hidden || !seen) { prev = 0; return; } if (prev && ms - prev < 30) { raf = requestAnimationFrame(tick); return; }
        clock += prev ? Math.min(ms - prev, 70) : 0; prev = ms; var on = clock < END - 1; if (!on) clock = END - 1; render(clock, 5); if (on) wake(); else { prev = 0; if (film) { film = false; again.hidden = false; if (sign) sign.classList.add('on'); } }
    }
    function start() { film = true; held = false; drag = 0; cur = reel(FILM, -1); var o = obj('end'); clips.push({ t: END, d: IN, a: MAPS[cur], b: o, l: cur, v: 1 }); END += IN; clips.push({ t: END, d: ENDHOLD, a: o, b: o, l: -1 }); END += ENDHOLD; cur = -1; clock = 0; prev = 0; again.hidden = true; wake(); }
    function show(k) { map(k); held = false; var c = scene(clock), from = c.b.conf ? -1 : LAY.length ? MAPS.indexOf(c.b) : -1; film = false; again.hidden = false; drag = 0; if (from === k && !c.moving) { render(clock, 1); return; } if (still) { clips = [{ t: 0, d: 10, a: MAPS[k], b: MAPS[k], l: k }]; END = 10; clock = 9; render(9, 1); return; } if (from < 0) { clips = []; END = 0; clips.push({ t: 0, d: OUT, a: c.b, b: MAPS[k], l: k, v: 0 }, { t: OUT, d: 300, a: MAPS[k], b: MAPS[k], l: k }); END = OUT + 300; } else reel([k], from); clock = 0; prev = 0; wake(); }
    function size() {
        var r = Math.min(devicePixelRatio || 1, 3); W = box.clientWidth; H = box.clientHeight; r = Math.min(r, Math.sqrt(8.4e6 / (W * H))); if (freeze) r = devicePixelRatio || 1; pw = cv.width = Math.round(W * r); ph = cv.height = Math.round(H * r); targets(); gl.viewport(0, 0, pw, ph);
        /* fit the map between the title and the notes */
        var up = name.offsetTop + name.offsetHeight + (H < 520 ? 4 : 18), down = H - (box.querySelector('.foot').offsetHeight || 0) - (H < 520 ? 10 : 34), keep = [yaw, drag]; if (/#.*square/.test(location.hash)) { up = H * .155; down = H * .93; } yaw = drag = 0; sx = sy = 0; dist = 700;
        for (var i = 0; i < 6; i++) { camera(); var a = 1e9, b = -1e9, c = 1e9, d = -1e9; C.forEach(function (q) { var p = project(q.x, q.y, 3); a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }); dist *= Math.max((b - a) / (W * .90), (d - c) / (down - up - 20)); sy += 2 * ((c + d) / 2 - (up + down) / 2) / H; sx -= 2 * ((a + b) / 2 - W / 2) / W; }
        yaw = keep[0]; drag = keep[1]; render(clock, 5);
    }

    fetch(box.getAttribute('data-src')).then(function (r) { return r.json(); }).then(function (D) {
        var first = 3; LAY.forEach(function (l) { l.col = D.columns.indexOf(l.id) - first; }); var rows = D.rows; D.rows = rows.map(function (r) { return r.slice(0, 3).concat(LAY.map(function (l) { return r[first + l.col]; })); }); base(D); setup(); lamp(); FILM.forEach(map);
        LAY.forEach(function (l, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.setAttribute('data-i', i); b.setAttribute('data-group', l.group); b.onclick = function () { show(i); }; pick.appendChild(b); });
        cfg.groups.forEach(function (g) { var b = document.createElement('button'); b.type = 'button'; b.textContent = g; b.setAttribute('data-g', g); b.onclick = function () { held = true; group(g); }; tabs.appendChild(b); }); group(LAY[0].group);
        again = document.createElement('button'); again.type = 'button'; again.className = 'again'; again.textContent = 'Play again'; again.hidden = true; again.onclick = start; pick.parentNode.appendChild(again);
        LAY.forEach(function (l) { if (OBJ[l.id] && l.id !== LAY[0].id) obj(l.id); }); start(); if (freeze) clock = +freeze[1]; size();
        if (still) { film = false; clips = [{ t: 0, d: 10, a: MAPS[0], b: MAPS[0], l: 0 }]; END = 10; clock = 9; again.hidden = false; render(9, 1); }
        window.cubesFilm = { end: END, draw: function (t, n) { clock = t; render(t, n || 12); gl.finish(); }, counts: OBJS };
        addEventListener('resize', size); document.addEventListener('visibilitychange', wake); if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) wake(); }).observe(box);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
        var down = null, press = 0; cv.addEventListener('pointerdown', function (e) { down = [e.clientX, drag]; press = drag; }); addEventListener('pointerup', function () { down = null; }); cv.addEventListener('click', function (e) { if (Math.abs(drag - (press || 0)) < .01) hover(e, 22); });
        cv.addEventListener('pointermove', function (e) { if (down) { if (Math.abs(e.clientX - down[0]) < 4) return; drag = Math.max(-.6, Math.min(.6, down[1] - (e.clientX - down[0]) / 500)); tip.hidden = true; if (!raf) render(clock, 1); return; } hover(e); }); cv.addEventListener('pointerleave', function () { tip.hidden = true; });
        fetch(box.getAttribute('data-places')).then(function (r) { return r.json(); }).then(function (p) { p.forEach(function (q) { PROV[q.code] = q.name; }); });
    });
    var PROV = {};
    function hover(e, wide) { /* the value of the column under the pointer */
        if (raf || shown < 0) { tip.hidden = true; return; } var b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, best = null, near = 1e9, l = LAY[shown]; C.forEach(function (c, i) { var p = project(c.x, c.y, l.at[i]), d = Math.hypot(p[0] - x, p[1] - y); if (d < near) { near = d; best = c; } }); if (near > (wide || 9)) { tip.hidden = true; return; }
        var v = best.v[shown]; tip.textContent = (PROV[best.code] || '') + ': ' + (v === null ? 'no data' : v.toLocaleString('en-US') + ' ' + l.unit); tip.hidden = false; tip.style.left = Math.max(6, Math.min(x + 14, W - tip.offsetWidth - 8)) + 'px'; tip.style.top = y - 38 + 'px';
    }
})();

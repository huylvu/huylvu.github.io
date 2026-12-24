/* Living crowd: one painting, 76 hand-placed heads, warped in a vertex shader.
   Everyone breathes, sways, blinks and looks around. The figure in the middle (index 0) stays still.
   Two versions of the painting: by day one man in white among black suits, by night the reverse. */
(function () {
  var cv = document.getElementById('crowd'); if (!cv) return;
  var W0 = 1400, H0 = 930, root = document.documentElement, N = 76, NE = 12;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  function fail() { root.classList.add('no-crowd'); }
  if (!gl || gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) < N * 2 + 8) { fail(); return; }

  var EYES = [[0, 689, 291, 709, 291], [5, 812, 692, 836, 692], [7, 565, 646, 587, 643], [8, 945, 602, 966, 606], [18, 893, 472, 913, 472], [11, 429, 557, 450, 557], [20, 535, 428, 552, 428], [25, 838, 380, 852, 380], [21, 410, 402, 426, 402], [17, 1051, 467, 1072, 467], [27, 944, 355, 961, 355], [28, 482, 356, 498, 356]];

  var VS = 'precision highp float; attribute vec2 a; attribute vec4 n0, n1; uniform vec4 H[' + N + '], M[' + N + ']; uniform vec4 cam; uniform vec2 res, mouse; uniform float t; varying vec2 q;' +
    /* n0, n1: the eight heads that move this point the most, worked out once in near() */
    'void add(inout vec2 p, vec2 a, float f){ if(f<0.) return; int i=int(f+.5); vec4 h4=H[i], m=M[i]; vec2 d=a-h4.xy; float r=h4.z;' +
    '  vec2 b=(d-vec2(0.,2.4*r))/(1.7*r); float wt=exp(-dot(b,b)); p+=wt*r*vec2(m.z*.9,-m.w);' +
    '  vec2 h=d/(vec2(1.05,1.2)*r); float k=dot(h,h), wh=exp(-k*k*.45); vec2 n=d-vec2(0.,1.15*r); p+=wh*m.z*vec2(-n.y,n.x); p.y-=wh*m.w*r*.6;' +
    '  float wi=exp(-dot(d,d)/(r*r*.5)); p+=wi*m.xy*r; }' +
    'void main(){ vec2 p=a; q=a;' +
    ' add(p,a,n0.x); add(p,a,n0.y); add(p,a,n0.z); add(p,a,n0.w); add(p,a,n1.x); add(p,a,n1.y); add(p,a,n1.z); add(p,a,n1.w);' +
    ' float sky=1.-smoothstep(90.,170.,a.y), far=smoothstep(110.,135.,a.y)*(1.-smoothstep(190.,240.,a.y));' +
    ' p.x+=sky*5.*sin(t*.45+a.y*.017+a.x*.008); p.y+=sky*4.*sin(t*.37+a.x*.011);' +
    ' p+=far*vec2(1.6*sin(a.x*.13+t*1.1),1.5*sin(a.x*.19+a.y*.23+t*1.7));' +
    ' p+=mouse*(smoothstep(120.,900.,a.y)-.3)*18.;' +
    ' vec2 s=(p-cam.xy)*cam.z; s.y+=cam.w; s=s/res*2.; gl_Position=vec4(s.x,-s.y,0.,1.); }';
  /* cam.xy is the painting point shown at the horizontal centre; cam.w is a vertical pixel shift */
  var FS = 'precision highp float; varying vec2 q; uniform sampler2D tex, tex2; uniform vec4 E[3]; uniform float B[3]; uniform vec4 F; uniform float night, dim, hov, any;' +
    'vec3 paper=vec3(.922,.902,.851), ink=vec3(.043,.039,.051);' +
    'vec2 uv(vec2 p){ vec2 u=vec2(p.x/1400.,abs(p.y)/930.); u.x=1.-abs(1.-abs(u.x)); return clamp(u,.001,.999); }' +
    'float n;' +
    'vec3 T(vec2 p){ vec2 u=uv(p); return n<=0.?texture2D(tex,u).rgb:n>=1.?texture2D(tex2,u).rgb:mix(texture2D(tex,u).rgb,texture2D(tex2,u).rgb,n); }' +
    /* the change of clothes spreads outward from the man in the middle */
    'void main(){ float far=.7*length((q-vec2(697.,430.))/vec2(1000.,800.)); n=smoothstep(far,far+.25,night*1.2); if(night>.995) n=1.; vec3 c=T(q);' +
    ' if(any>.0) for(int i=0;i<3;i++){ if(B[i]>.01){ float s=E[i].z-E[i].x; for(int k=0;k<2;k++){ vec2 e=k==0?E[i].xy:E[i].zw; vec2 d=q-e; vec2 n=d/vec2(s*.33,s*.2); float w=(1.-smoothstep(.55,1.,length(n)))*B[i]; if(w>0.){ vec3 lid=T(e+vec2(d.x,d.y*.35+s*.52)); lid*=1.-.16*smoothstep(.0,.07*s,d.y)*(1.-smoothstep(.07*s,.16*s,d.y)); c=mix(c,lid,w);} } } }' +
    ' c=pow(c,vec3(.92))*1.04; float lum=dot(c,vec3(.3,.59,.11));' +
    ' float up=1.-smoothstep(-70.,75.,q.y); c=mix(c,mix(paper,ink,n),up);' +
    ' vec2 d=(q-vec2(F.x,F.y+F.z*1.6))/vec2(F.z*2.6,F.z*4.2); float lit=exp(-pow(dot(d,d),1.5))*F.w;' +
        ' float deep=smoothstep(185.,430.,q.y); vec3 nc=c*mix(vec3(.2,.22,.3),vec3(.8,.8,.84),deep); nc=mix(nc,c*vec3(1.,.985,.95),lit*mix(.55,1.,deep)); nc=mix(c*1.45,nc,smoothstep(96.,165.,q.y));' +
    ' c=mix(c,nc,n); c*=1.-smoothstep(905.,960.,q.y)*n; c=mix(c,paper,smoothstep(905.,960.,q.y)*(1.-n));' +
    ' vec3 fog=mix(c,paper,.9*(1.-lit)), dusk=c*mix(.13,1.,lit); c=mix(c,mix(fog,dusk,n),dim); c*=mix(1.,mix(.4,1.,lit),hov*smoothstep(130.,260.,q.y));' +
    ' gl_FragColor=vec4(c,1.); }';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { fail(); return; }
  gl.useProgram(pr);
  var U = {}; ['H', 'M', 'cam', 'res', 'mouse', 't', 'E', 'B', 'F', 'night', 'dim', 'hov', 'any', 'tex', 'tex2'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });

  /* grid runs past the painting; the texture is mirrored there */
  var nx = 220, ny = 225, x0 = -260, x1 = 1660, y0 = -620, y1 = 1500, V = new Float32Array((nx + 1) * (ny + 1) * 2), I = new Uint16Array(nx * ny * 6), i, j, k = 0;
  for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++) { V[k++] = x0 + (x1 - x0) * i / nx; V[k++] = y0 + (y1 - y0) * j / ny; }
  for (k = 0, j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var o = j * (nx + 1) + i; I[k++] = o; I[k++] = o + 1; I[k++] = o + nx + 1; I[k++] = o + 1; I[k++] = o + nx + 2; I[k++] = o + nx + 1; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
  var la = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);

  var heads, P = [], M = new Float32Array(N * 4), B3 = new Float32Array(3), E3 = new Float32Array(12), ready = false, quality = 1, slow = 0, W = 1, H = 1, small = false;
  var cam = null, goal = null, focus = [697, 287, 46, 1], fgoal = focus.slice(), dim = 0, dgoal = 0, hov = 0, night = 0, mx = 0, my = 0, mox = 0, moy = 0, ptr = null, hot = -1;
  var scene = { head: 0, side: 'C' }, last = 0, tm = 0, tags = [].slice.call(document.querySelectorAll('.who'));
  function headOf(el) { return +(small && el.dataset.headM ? el.dataset.headM : el.dataset.head); }
  function isNight() { return root.getAttribute('data-theme') === 'dark'; }

  function size(keep) {
    var d = Math.min(devicePixelRatio || 1, 1.5) * quality; W = cv.clientWidth; H = cv.clientHeight; small = W < 800;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d); gl.viewport(0, 0, cv.width, cv.height); place(); if (!keep || !cam) cam = goal.slice();
  }
  /* Work out where the camera must sit so head h appears at (sx, sy), never showing past the painting's edge */
  function place() {
    if (!heads) return;
    var h = heads[scene.head], hero = scene.side === 'C', s, sx, sy, base = Math.max(W / W0 * 1.05, H * .52 / (H0 - 243));
    if (scene.mast) { s = Math.max(W / W0 * 1.12, small ? 1.3 : 1.7); sx = W * (small ? .78 : .74); sy = H * .42; }
    else if (hero) { s = base; sx = W / 2; sy = H * .5 + 44 * s; }
    else { s = small ? Math.max(base, 1.25) : Math.max(base * 1.7, H * .135 / h[2]); s = Math.min(s, 2.35); sx = W * (small ? .5 : scene.side === 'L' ? .24 : .76); sy = H * (small ? .25 : .45); }
    var cx = h[0] - (sx - W / 2) / s; cx = Math.max(W / 2 / s, Math.min(W0 - W / 2 / s, cx)); if (W / s > W0) cx = W0 / 2;
    var w = sy - H / 2, cy = h[1], bottom = (H0 - cy) * s + w; if (!small && bottom < H / 2) w += H / 2 - bottom + 2;
    goal = [cx, cy, s, w]; fgoal = [h[0], h[1], h[2], 1]; dgoal = hero ? 0 : scene.mast ? .8 : 1;
    if (!cam) cam = goal.slice();
  }
  function toScreen(x, y) { return [(x - cam[0]) * cam[2] + W / 2, (y - cam[1]) * cam[2] + cam[3] + H / 2]; }

  /* for every point of the grid, the heads close enough to move it, heaviest first */
  function near() {
    var n = V.length / 2, L = new Float32Array(n * 8).fill(-1);
    for (var v = 0; v < n; v++) { var x = V[2 * v], y = V[2 * v + 1], a = [];
      for (var g = 0; g < N; g++) { var h = heads[g], r = h[2], dx = x - h[0], dy = y - h[1]; if (Math.abs(dx) > r * 4 || dy < -r * 2.5 || dy > r * 6.5) continue; var bx = dx / 1.7 / r, by = (dy - 2.4 * r) / 1.7 / r, k = dx * dx / 1.1 / r / r + dy * dy / 1.44 / r / r, w = r * Math.max(Math.exp(-bx * bx - by * by), Math.exp(-k * k * .45), Math.exp(-(dx * dx + dy * dy) / r / r * 2)); if (w > .05) a.push([w, g]); }
      a.sort(function (p, q) { return q[0] - p[0]; }); for (g = 0; g < 8 && g < a.length; g++) L[v * 8 + g] = a[g][1]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, L, gl.STATIC_DRAW);
    ['n0', 'n1'].forEach(function (u, q) { var l = gl.getAttribLocation(pr, u); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, q * 16); });
  }

  var waiting = [];
  window.Crowd = {
    ready: function (f) { if (ready) f(); else waiting.push(f); },
    go: function (el) { var n = { head: headOf(el), side: small && el.dataset.side !== 'C' ? 'S' : el.dataset.side, mast: el.dataset.mast !== undefined }; if (n.head === scene.head && n.side === scene.side && n.mast === scene.mast) return; scene = n; place(); if (calm && ready) { cam = goal.slice(); frame(performance.now()); } poke(); },
    redraw: function () { if (calm && ready) frame(performance.now()); poke(); }, poke: poke
  };

  /* Rest: nothing is drawn once the page has been left alone for a while. People slow down, then stop, and wake at the first move. */
  var until = 0, rate = 1, running = false;
  function awake() { return performance.now() < until; }
  function poke(ms) { until = Math.max(until, performance.now() + (ms || 5000)); if (!running && ready && !calm) { running = true; last = performance.now() - 33; requestAnimationFrame(loop); } }
  function travelling() { return Math.abs(goal[0] - cam[0]) + Math.abs(goal[3] - cam[3]) > .6 || Math.abs(goal[2] / cam[2] - 1) > .002 || Math.abs(dgoal - dim) > .01 || night !== (isNight() ? 1 : 0); }
  function loop(now) {
    if (document.hidden || cv.getBoundingClientRect().bottom <= 0) { running = false; return; }
    var go = travelling(), gap = go ? 14 : 31; if (now - last < gap - 1) { requestAnimationFrame(loop); return; }
    rate = Math.max(0, Math.min(1, rate + (awake() ? 1 : -1) * Math.min(.05, (now - last) / 1000) / 1.2));
    if (!rate && !go) { running = false; return; }
    frame(now, go ? Math.max(rate, .5) : rate, gap); requestAnimationFrame(loop);
  }
  ['pointermove', 'pointerdown', 'scroll', 'keydown', 'focusin', 'touchmove'].forEach(function (v) { addEventListener(v, function () { poke(); }, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poke(); }); addEventListener('blur', function () { until = Math.min(until, performance.now() + 1500); });

  function frame(now, pace, gap) {
    var raw = (now - last) / 1000, dt = Math.min(.05, raw || .016); if (raw > .2) raw = 0; last = now; if (!calm) tm += dt * (pace === undefined ? 1 : pace);
    var e = calm ? 1 : 1 - Math.exp(-dt * 2.4), n, p, h, c;
    if (cam[1] !== goal[1]) { /* re-express the camera around the new head so the flight is straight */ cam[3] += (goal[1] - cam[1]) * cam[2]; cam[1] = goal[1]; }
    cam[0] += (goal[0] - cam[0]) * e; cam[2] *= Math.pow(goal[2] / cam[2], e); cam[3] += (goal[3] - cam[3]) * e;
    var fg = hot >= 0 ? heads[hot].concat(1) : fgoal; for (n = 0; n < 4; n++) focus[n] += ((n < 3 ? fg[n] : 1) - focus[n]) * Math.min(1, e * 1.6);
    dim += (dgoal - dim) * e; hov += ((hot >= 0 ? 1 : 0) - hov) * Math.min(1, e * 1.6); var ng = isNight() ? 1 : 0; if (!have[ng]) load(ng); else { night += (ng - night) * Math.min(1, e * .8); if (Math.abs(ng - night) < .004) night = ng; }
    mox += (mx - mox) * e; moy += (my - moy) * e;
    var look = null;
    if (hot >= 0) look = heads[hot]; else if (ptr) look = [(ptr[0] - W / 2) / cam[2] + cam[0], (ptr[1] - H / 2 - cam[3]) / cam[2] + cam[1]];
    for (n = 0; n < N; n++) {
      p = P[n]; h = heads[n]; c = n * 4;
      if (tm > p.next) { p.gx = (Math.random() * 2 - 1) * .24; p.gy = (Math.random() * 2 - 1) * .09; p.next = tm + 1.5 + Math.random() * 5; }
      var gx = p.gx, gy = p.gy;
      if (look && n !== hot) { var dx = look[0] - h[0], dy = look[1] - h[1], L = Math.sqrt(dx * dx + dy * dy) + h[2] * 2; gx = dx / L * .3; gy = dy / L * .16; }
      if (n === 0) { gx = gy = 0; } else if (n === scene.head) { gx *= .45; gy *= .45; }
      var r = calm ? 0 : 1 - Math.exp(-dt * p.rate * (pace === undefined ? 1 : pace)); p.x += (gx - p.x) * r; p.y += (gy - p.y) * r;
      var still = n === 0 ? .18 : 1;
      M[c] = p.x; M[c + 1] = p.y;
      M[c + 2] = calm ? 0 : still * (.045 * Math.sin(tm * p.f + p.ph) + .03 * Math.sin(tm * p.f * .43 + p.ph * 2.)) + p.x * .12;
      M[c + 3] = calm ? 0 : (n === 0 ? .025 : .055) * Math.sin(tm * p.b + p.ph * 3.);
    }
    var shut = 0, Bl; B3.fill(0); for (n = 0; n < NE; n++) { var bt = (tm + n * 1.7) % (3.4 + n * .37); Bl = calm ? 0 : bt < .18 ? Math.sin(bt / .18 * Math.PI) : 0; if (Bl > .01 && shut < 3) { B3[shut] = Bl; E3.set(EYES[n].slice(1), 4 * shut++); } }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(U.M, M); gl.uniform1fv(U.B, B3); gl.uniform4fv(U.E, E3); gl.uniform4f(U.cam, cam[0], cam[1], cam[2], cam[3]); gl.uniform2f(U.res, W, H);
    gl.uniform2f(U.mouse, mox, moy); gl.uniform1f(U.t, tm); gl.uniform4fv(U.F, focus); gl.uniform1f(U.night, night); gl.uniform1f(U.dim, dim); gl.uniform1f(U.hov, hov);
    gl.uniform1f(U.any, shut);
    /* only draw the rows of the grid that are on screen */
    var top = (-H / 2 - cam[3]) / cam[2] + cam[1] - 60, bot = (H / 2 - cam[3]) / cam[2] + cam[1] + 60, rh = (y1 - y0) / ny;
    var ra = Math.max(0, Math.floor((top - y0) / rh)), rb = Math.min(ny, Math.ceil((bot - y0) / rh));
    gl.drawElements(gl.TRIANGLES, Math.max(0, rb - ra) * nx * 6, gl.UNSIGNED_SHORT, ra * nx * 12);
    /* step the resolution down once if this machine cannot keep up */
    if (!calm && quality > .5) { slow = raw * 1000 > (gap || 31) * 1.7 ? slow + 1 : Math.max(0, slow - .5); if (slow > 25) { quality *= .75; slow = 0; size(true); } }
    tags.forEach(function (g) { var q = headOf(g), a = heads[q], s = toScreen(a[0] + M[q * 4 + 2] * a[2], a[1] + a[2] * 1.95); g.style.transform = 'translate(' + s[0].toFixed(1) + 'px,' + s[1].toFixed(1) + 'px) translate(-50%,0)'; });
  }
  addEventListener('pointermove', function (e) { if (e.pointerType === 'touch') return; var b = cv.getBoundingClientRect(); ptr = [e.clientX - b.left, e.clientY - b.top]; mx = -(e.clientX / innerWidth - .5); my = -(e.clientY / innerHeight - .5) * .5; }, { passive: true });
  document.addEventListener('mouseleave', function () { ptr = null; mx = my = 0; });
  tags.forEach(function (g) {
    function on() { hot = headOf(g); } function off() { hot = -1; }
    g.addEventListener('mouseenter', on); g.addEventListener('mouseleave', off); g.addEventListener('focus', on); g.addEventListener('blur', off); g.addEventListener('click', off);
  });
  var rz; addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (Math.abs(cv.clientWidth - W) < 2 && Math.abs(cv.clientHeight - H) < 90) return; size(true); if (calm) frame(performance.now()); }, 120); });
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); fail(); });

  var have = [null, null], asked = [0, 0], small0 = innerWidth * (devicePixelRatio || 1) < 1100 ? '-small' : '';
  function load(n) {
    if (asked[n]) return asked[n]; var img = new Image(); img.decoding = 'async'; img.src = '/site/crowd' + (n ? '-night' : '') + small0 + '.webp';
    return asked[n] = img.decode().then(function () {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      if (!have[1 - n]) { gl.activeTexture(gl.TEXTURE1 - n); gl.bindTexture(gl.TEXTURE_2D, t); } have[n] = t; if (calm && ready) frame(performance.now());
    });
  }
  gl.uniform1i(U.tex, 0); gl.uniform1i(U.tex2, 1);
  Promise.all([fetch('/site/heads.json').then(function (r) { return r.json(); }), load(isNight() ? 1 : 0)]).then(function (r) {
    heads = r[0]; var g = document.querySelector('[data-mast]'); W = cv.clientWidth; small = W < 800; if (g) scene = { head: headOf(g), side: g.dataset.side, mast: true };
    P = heads.map(function (h, n) { return { x: 0, y: 0, gx: 0, gy: 0, next: Math.random() * 4, rate: 1.6 + Math.random() * 3.2, f: .7 + Math.random() * .8, b: 1.1 + Math.random() * .5, ph: n * 2.4 }; });
    var Hh = new Float32Array(N * 4); heads.forEach(function (h, n) { Hh.set([h[0], h[1], h[2], 0], n * 4); }); gl.uniform4fv(U.H, Hh);
    near();
    size(); night = isNight() ? 1 : 0; dim = dgoal; focus = fgoal.slice(); ready = true; root.classList.add('crowd-on'); waiting.forEach(function (f) { f(); });
    if (calm) frame(performance.now()); else poke(12000);
    setTimeout(function () { load(0); load(1); }, 2500);
  }).catch(fail);
})();

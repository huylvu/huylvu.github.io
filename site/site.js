(function () {
  var root = document.documentElement, btn = document.getElementById('theme'), secs = [].slice.call(document.querySelectorAll('[data-scene]')), cur = null;
  root.classList.add('js');
  function dark() { return root.getAttribute('data-theme') === 'dark'; }
  function paint() {
    btn.textContent = dark() ? 'Light' : 'Dark';
    if (window.Crowd) Crowd.redraw(); dispatchEvent(new Event('themechange'));
  }
  btn.addEventListener('click', function () { if (dark()) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', 'dark'); try { localStorage.setItem('theme', dark() ? 'dark' : 'light'); } catch (e) {} paint(); });
  function pick() {
    var y = innerHeight * .55, s = secs[0]; secs.forEach(function (x) { if (x.getBoundingClientRect().top < y) s = x; });
    if (s === cur) return; cur = s; secs.forEach(function (x) { x.classList.toggle('on', x === s); });
    document.body.dataset.side = s.dataset.side; document.body.dataset.at = s.id; if (window.Crowd) Crowd.go(s);
  }
  /* Opening a person and going back are camera moves, not page scrolling. */
  var home = document.getElementById('back'), from = null;
  function jump(s, push) { if (push) history.pushState(null, '', s === secs[0] ? location.pathname : '#' + s.id); var h = document.documentElement.style; h.scrollBehavior = 'auto'; window.scrollTo(0, s === secs[0] ? 0 : s.getBoundingClientRect().top + pageYOffset); h.scrollBehavior = ''; pick(); }
  function goBack() {
    if (cur === secs[0]) return; jump(secs[0], true); if (from) from.focus({ preventScroll: true }); from = null; }
  if (home) {
    home.addEventListener('click', goBack);
    addEventListener('keydown', function (e) { if (e.key === 'Escape') goBack(); });
    document.querySelectorAll('.who, .doors a').forEach(function (a) { a.addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); from = e.detail ? null : a; var t = document.querySelector(a.hash), h = t.querySelector('h2'); jump(t, true); h.tabIndex = -1; h.focus({ preventScroll: true }); }); });
    /* the browser's own Back and Forward buttons do the same */
    addEventListener('popstate', function () { var t = location.hash && document.querySelector(location.hash); t = t && t.closest('.scene'); jump(secs.indexOf(t) >= 0 ? t : secs[0]); });
    /* clicking the crowd, anywhere outside the text, also steps back */
    document.querySelector('main').addEventListener('click', function (e) { if (cur !== secs[0] && !e.target.closest('.scene > div') && !String(getSelection())) goBack(); });
  }
  if (secs.length) { addEventListener('scroll', pick, { passive: true }); addEventListener('resize', function () { cur = null; pick(); }); pick(); }
  paint();
  document.querySelectorAll('.abstract-toggle, .project-toggle').forEach(function (b) {
    var ab = b.classList.contains('abstract-toggle'), c = ab ? b.closest('.abstract-row').querySelector('.abstract-content') : b.nextElementSibling;
    function flip() {
      var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); c.classList.toggle('open', open);
      if (ab) b.textContent = open ? '\u2212 Abstract' : '+ Abstract';
      c.style.maxHeight = c.scrollHeight + 'px'; if (open) setTimeout(function () { if (c.classList.contains('open')) c.style.maxHeight = 'none'; }, 500); else { c.offsetHeight; c.style.maxHeight = null; }
    }
    b.addEventListener('click', flip); if (!ab) b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  });
  var chips = document.querySelectorAll('.filter-chip');
  chips.forEach(function (b) { b.addEventListener('click', function () { chips.forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); }); document.querySelectorAll('.entry').forEach(function (e) { e.hidden = b.dataset.topic !== 'all' && e.dataset.topic !== b.dataset.topic; }); }); });
})();

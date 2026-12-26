/* scroll position picks the beat; CSS does the rest. Nothing runs between beats. */
(function () {
    var film = document.getElementById('film'), stage = film.querySelector('.stage'), play = stage.querySelector('.play');
    var parts = [].slice.call(stage.querySelectorAll('[data-on]')).map(function (e) { return [e, e.getAttribute('data-on').split(' ').map(Number)]; });
    var n = 1 + Math.max.apply(0, parts.map(function (p) { return Math.max.apply(0, p[1]); })), beat = -1, timer = 0, still = matchMedia('(prefers-reduced-motion: reduce)').matches, slow = (film.getAttribute('data-slow') || '').split(' ').map(Number);
    document.documentElement.classList.add('js'); film.style.setProperty('--n', n); play.hidden = false;
    function step() { return (film.offsetHeight - stage.offsetHeight) / (n - 1); }
    function videos(seen) {
        parts.forEach(function (p) {
            var v = p[0].querySelector('video'); if (!v || still) return;
            var on = seen && p[1].indexOf(beat) >= 0;
            if (!v.src && seen && p[1][0] - beat <= 1 && p[1][0] >= beat) { v.src = v.getAttribute('data-src'); v.preload = 'auto'; }
            if (on) { var q = v.play(); if (q) q.catch(function () {}); } else v.pause();
        });
    }
    function look() {
        var y = scrollY - film.offsetTop, b = Math.max(0, Math.min(n - 1, Math.round(y / step()))), seen = y < film.offsetHeight - 80 && !document.hidden;
        if (b !== beat) {
            beat = b; parts.forEach(function (p) { p[0].classList.toggle('on', p[1].indexOf(b) >= 0); p[0].classList.toggle('second', p[1][1] === b); });
            stage.style.setProperty('--p', b / (n - 1));
        }
        videos(seen); inside = y < film.offsetHeight - stage.offsetHeight + 40; document.body.classList.toggle('reading', film.getBoundingClientRect().bottom < 90);
    }
    function go(b, smooth) { scrollTo({ top: film.offsetTop + b * step(), behavior: smooth ? 'smooth' : 'auto' }); }
    function stop() { clearTimeout(timer); timer = 0; play.textContent = 'Play'; }
    function next() { if (beat >= n - 1) return stop(); go(beat + 1); timer = setTimeout(next, slow.indexOf(beat + 1) >= 0 ? 5200 : 3600); }
    play.addEventListener('click', function () { if (timer) return stop(); play.textContent = 'Pause'; if (beat >= n - 1) { go(0); look(); timer = setTimeout(next, 3000); } else next(); });
    ['wheel', 'touchmove'].forEach(function (e) { addEventListener(e, function () { if (timer) stop(); }, { passive: true }); });
    addEventListener('keydown', function (e) {
        if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
        if (scrollY > film.offsetTop + film.offsetHeight - stage.offsetHeight + 40) return;
        e.preventDefault(); if (timer) stop(); go(Math.max(0, Math.min(n - 1, beat + (e.key === 'ArrowRight' ? 1 : -1))));
    });
    var due = 0, was, inside = true; function soon() { if (!due) due = requestAnimationFrame(function () { due = 0; look(); }); }
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', function () { if (Math.abs(step() - was) > 1) { was = step(); if (inside) go(beat); } soon(); }); document.addEventListener('visibilitychange', function () { if (document.hidden && timer) stop(); look(); });
    was = step(); look();
})();

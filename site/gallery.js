/* Opens a picture larger; arrow keys move through every picture on the page. Prompts can be copied. */
(function () {
  var shots = [].slice.call(document.querySelectorAll('.shot')), all = [], at = 0;
  shots.forEach(function (s) { JSON.parse(s.dataset.images).forEach(function (im, k) { all.push({ s: s, im: im, k: k }); }); });
  var d = document.createElement('dialog'); d.className = 'viewer';
  d.innerHTML = '<div class="pic"><img alt=""></div><div class="words"><h2></h2><p></p><button type="button" class="get copy">Copy prompt</button></div><nav><button type="button" data-go="-1">← Previous</button><button type="button" data-go="1">Next →</button><button type="button" data-close>Close</button></nav>';
  document.body.appendChild(d);
  var img = d.querySelector('img'), h = d.querySelector('h2'), p = d.querySelector('p'), copy = d.querySelector('.copy');
  function show(i) { at = (i + all.length) % all.length; var a = all[at]; img.src = a.im.src; img.alt = a.im.alt; h.textContent = a.s.querySelector('h2').textContent; p.textContent = a.s.querySelector('.full').textContent; copy.hidden = !a.s.hasAttribute('data-prompt'); copy.textContent = 'Copy prompt'; }
  shots.forEach(function (s) { s.querySelector('button').addEventListener('click', function () { show(all.findIndex(function (a) { return a.s === s; })); d.showModal(); }); });
  d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (e.target === d || (b && b.hasAttribute('data-close'))) d.close(); else if (b && b.dataset.go) show(at + +b.dataset.go); });
  d.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
  copy.addEventListener('click', function () { navigator.clipboard.writeText(p.textContent).then(function () { copy.textContent = 'Copied'; }, function () { copy.textContent = 'Could not copy'; }); });
})();

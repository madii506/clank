/* CLANK docs: the live fee table from chain, the engine's model and tag, and the table of contents that follows you. */
(function () {
  'use strict';
  var K = window.CLANK, $ = function (s) { return document.querySelector(s); };
  function fees(s) { var f = s.fees || {}, rows = [], b = function (x) { return (x / 100).toFixed(2) + '%'; };
    if (f.curve) rows.push('<tr><td><b>Bonding curve</b></td><td>' + Math.round(s.curve.startMcapSol) + '–' + Math.round(s.curve.gradMcapSol) + '</td><td><b>' + b(f.curve.creator) + '</b></td><td>' + b(f.curve.protocol) + '</td><td>' + b(f.curve.lp) + '</td></tr>');
    (f.amm || []).forEach(function (t, i) { var nx = f.amm[i + 1]; rows.push('<tr><td>PumpSwap tier ' + (i + 1) + '</td><td>' + Math.round(t.fromSol).toLocaleString('en-US') + (nx ? '–' + Math.round(nx.fromSol).toLocaleString('en-US') : '+') + '</td><td><b>' + b(t.creator) + '</b></td><td>' + b(t.protocol) + '</td><td>' + b(t.lp) + '</td></tr>'); });
    if (f.ammFlat) rows.push('<tr><td>Other PumpSwap pools</td><td>any</td><td><b>' + b(f.ammFlat.creator) + '</b></td><td>' + b(f.ammFlat.protocol) + '</td><td>' + b(f.ammFlat.lp) + '</td></tr>');
    $('#feeTable tbody').innerHTML = rows.join('') || '<tr><td colspan="5">The fee configs could not be read right now.</td></tr>';
    if (s.engine) { if (s.engine.ai) $('#docModel').textContent = s.engine.ai; if (s.engine.tag) $('#docTag').textContent = s.engine.tag; } }
  function toc() { var links = Array.prototype.slice.call(document.querySelectorAll('.toc a')), ids = links.map(function (a) { return a.getAttribute('href').slice(1); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; var i = ids.indexOf(e.target.id); links.forEach(function (a, j) { a.classList.toggle('on', j === i); }); }); }, { rootMargin: '-6% 0px -74% 0px' });
    ids.forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); }); }
  document.addEventListener('DOMContentLoaded', function () { toc(); K.get('stats').then(fees, function (e) { $('#feeTable tbody').innerHTML = '<tr><td colspan="5">The chain could not be read right now: ' + K.esc(e.message) + '</td></tr>'; }); });
})();

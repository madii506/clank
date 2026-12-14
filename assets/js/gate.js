/* CLANK entry page: the clanker boots, reads the chain line by line, and waits for you to press enter. Every number here is live. */
(function () {
  'use strict';
  var K = window.CLANK, $ = function (s) { return document.querySelector(s); }, esc = K.esc;
  var head = null, entered = false, statsP = K.get('stats'), pulseP = K.get('pulse'), radarP = K.get('radar', { bot: 'all' }), flowP = K.get('flow');
  var SPIN = '|/-\\';

  // ---------------------------------------------------------------- the boot log: each line spins until its read comes back from chain or Jupiter
  var LINES = [
    ['solana mainnet', function () { return statsP.then(function (s) { return 'slot <b>' + s.slot.toLocaleString('en-US') + '</b>' + (s.solUsd ? ' · SOL <b>$' + s.solUsd.toFixed(2) + '</b>' : ''); }); }],
    ['pump.fun global', function () { return statsP.then(function (s) { var c = s.curve; return '<b>1B</b> supply · leaves the curve at <b>' + Math.round(c.gradMcapSol) + ' SOL</b> cap, ' + c.gradRaiseSol.toFixed(1) + ' SOL raised'; }); }],
    ['fee config · curve', function () { return statsP.then(function (s) { var f = s.fees.curve; return 'creator <b>' + (f.creator / 100).toFixed(2) + '%</b> · protocol ' + (f.protocol / 100).toFixed(2) + '%'; }); }],
    ['fee config · pumpswap', function () { return statsP.then(function (s) { var a = s.fees.amm; return '<b>' + a.length + '</b> tiers · creator <b>' + (a[1].creator / 100).toFixed(2) + '%</b> → ' + (a[a.length - 1].creator / 100).toFixed(2) + '%'; }); }],
    ['pump.fun mint authority', function () { return pulseP.then(function (p) { return '<b>' + p.items.length + '</b> newest creates · launcher took the creator seat in <b>' + p.payerSeats + '</b>'; }); }],
    ['jupiter token lists', function () { return radarP.then(function (r) { return '<b>' + r.scanned + '</b> tokens · ' + K.ORDER.map(function (b) { return '<em style="color:' + K.BOTC[b] + '">' + b + '</em> ' + r.bots[b].passed; }).join(' · '); }); }],
    ['creator fees · 24h', function () { return flowP.then(function (f) { return '<b>' + K.usd(f.totalUsd, 0) + '</b> across the ' + f.rows.length + ' busiest pump.fun coins'; }); }],
    ['engine', function () { return statsP.then(function (s) { var e = s.engine; $('#gEngine').className = 'chip ' + K.engineChip(e).cls; $('#gEngine').innerHTML = '<i></i>' + K.engineChip(e).text;
      return (e.configured ? (e.live ? '<i>keeper live</i>' : 'keeper <b>dry</b>') : '<em>not switched on yet</em>') + (e.ai ? ' · model <b>' + esc(e.ai.split('/').pop()) + '</b>' : ''); }); }]
  ];
  function boot() { var box = $('#boot'), i = 0; box.innerHTML = '';
    (function next() { if (i >= LINES.length) { var r = document.createElement('span'); r.className = 'l'; r.innerHTML = '<i>ready.</i> press enter'; box.appendChild(r); $('#enter').classList.add('ready'); return; }
      var L = LINES[i++], el = document.createElement('span'), lab = '> ' + L[0] + ' ', dots = '.'.repeat(Math.max(2, 26 - L[0].length)) + ' '; el.className = 'l'; box.appendChild(el);
      var shown = 0, full = lab + dots; (function type() { shown = Math.min(full.length, shown + 3); el.textContent = full.slice(0, shown); if (shown < full.length) return setTimeout(type, 14);
        var k = 0, spin = setInterval(function () { el.innerHTML = esc(full) + SPIN[k++ % 4]; }, 80), started = Date.now();
        L[1]().then(function (v) { return v; }, function (e) { return '<u>unavailable: ' + esc(String(e.message || e).slice(0, 60)) + '</u>'; }).then(function (v) {
          setTimeout(function () { clearInterval(spin); el.innerHTML = esc(full) + v; setTimeout(next, K.REDUCED ? 0 : 90); }, Math.max(0, 260 - (Date.now() - started))); }); })(); })(); }

  // ---------------------------------------------------------------- pump.fun, right now
  function pulse() { K.get('pulse').then(function (p) { var L = (p.items || []).slice(0, K.MOBILE ? 4 : 6); $('#gPulseAge').textContent = 'live · ' + K.ago(Math.floor(p.at / 1000));
      $('#gPulseList').innerHTML = L.length ? L.map(function (x, i) { return '<div class="pulse-row" style="--i:' + i + '"><span class="t">' + K.ago(x.time) + '</span><span><b>$' + esc(x.symbol) + '</b> <span class="nm">' + esc(x.name) + '</span></span><span class="seat ' + (x.seat === 'other' ? 'other' : '') + '">' + (x.seat === 'other' ? 'creator: another wallet' : 'creator: the launcher') + '</span></div>'; }).join('') : '<div class="dim2 mono" style="font-size:12px">No creates read right now.</div>'; },
    function () { $('#gPulseAge').textContent = 'offline'; }); }

  // ---------------------------------------------------------------- enter
  function enter() { if (entered) return; entered = true; var b = $('#enter'); b.classList.remove('ready'); b.textContent = '[ ENTERING ]'; if (head) { head.set('#ff5a1f', '#ff5a1f'); head.busy(true); } setTimeout(function () { K.go('/home'); }, K.REDUCED ? 0 : 260); }

  document.addEventListener('DOMContentLoaded', function () {
    head = K.clanker($('#gHead'), { assemble: 2.1, cells: K.MOBILE ? 44 : 58, scale: 0.98, churn: 0.016, fps: K.MOBILE ? 18 : 24, glitch: 2.6 });
    var t = $('#gTitle'); if (t && !K.REDUCED) { setTimeout(function () { K.scramble(t, 1100); }, 250); setInterval(function () { if (!document.hidden && !entered) K.scramble(t, 520); }, 7000); }
    boot(); pulse(); setInterval(function () { if (!document.hidden) pulse(); }, 20000);
    $('#enter').addEventListener('click', enter);
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !(e.target.closest && e.target.closest('a,input,textarea'))) { e.preventDefault(); enter(); } });
  });
})();

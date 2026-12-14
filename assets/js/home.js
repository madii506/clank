/* CLANK home: live numbers, the rails, the five clankers, the radar, a real launch's anatomy, fee math, the high-water mark, the log. */
(function () {
  'use strict';
  var K = window.CLANK, CFGS = window.CLANK_CONFIG || {}, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var gsap = window.gsap, ST = window.ScrollTrigger; if (gsap && ST) gsap.registerPlugin(ST);
  var STATS = null, CONF = null, RADAR = null, BOT = 'cupsey', userPicked = false, slotBase = null, slotTick = null, PROBE = null, ASK = {}, askT = null;
  var esc = K.esc, usd = K.usd, pct = K.pct, hrs = K.hrs;

  // ---------------------------------------------------------------- hero
  function hero() { var cv = $('#heroHead'); if (cv) K.clanker(cv, { assemble: 1.8, cells: K.MOBILE ? 52 : 64, scale: 0.96, churn: 0.014, glitch: 3.4 }); $$('.diff .ln').forEach(function (l, i) { l.style.setProperty('--i', i); });
    if (!K.REDUCED) { setTimeout(function () { K.scramble($('#hl1'), 700); }, 80); setTimeout(function () { K.scramble($('#hl2'), 900); }, 380); }
    if (gsap && ST && !K.REDUCED && !K.MOBILE) { gsap.to('.hero-art', { yPercent: 18, scale: 0.92, opacity: 0.35, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero-copy', { yPercent: -10, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: '30% top', end: 'bottom top', scrub: true } }); } }

  // ---------------------------------------------------------------- live numbers (one stats read feeds the strip, section 01, the rails, fee math)
  function chip(en) { var c = K.engineChip(en); return '<span class="chip ' + c.cls + '"><i></i>' + c.text + '</span>'; }
  function fillStats(s) { STATS = s; var f = s.fees || {}, cur = f.curve, amm = f.amm || [], top = amm.length > 1 ? amm[1] : null, low = amm.length ? amm[amm.length - 1] : null;
    slotBase = { slot: s.slot, t: Date.now() }; if (!slotTick) { K.countUp($('#sSlot'), s.slot, function (x) { return Math.round(x).toLocaleString('en-US'); }, 900); slotTick = setInterval(function () { if (document.hidden || !slotBase) return; $('#sSlot').textContent = (slotBase.slot + Math.floor((Date.now() - slotBase.t) / 400)).toLocaleString('en-US'); }, 400); }
    $('#sSol').textContent = s.solUsd ? '$' + s.solUsd.toFixed(2) : '—';
    if (cur) { var c = (cur.creator / 100).toFixed(2) + '%'; $('#sFee').textContent = c; $('#cCurve').textContent = c; $('#rCurve').textContent = c; $('#fCurve').innerHTML = (cur.creator / 100).toFixed(2) + '<small>%</small>'; }
    if (top && low) { var t = (top.creator / 100).toFixed(2) + '%', l = (low.creator / 100).toFixed(2) + '%'; $('#cAmm').textContent = t + ' falling to ' + l; $('#rAmm').textContent = t + ' → ' + l; $('#fAmm').innerHTML = (top.creator / 100).toFixed(2) + '<small>%</small>'; }
    if (s.curve) { $('#gRaise').textContent = s.curve.gradRaiseSol.toFixed(2) + ' SOL'; $('#gCap').textContent = Math.round(s.curve.gradMcapSol) + ' SOL' + (s.solUsd ? ' · ' + usd(s.curve.gradMcapSol * s.solUsd) : ''); $('#gFee').textContent = s.curve.migrationFeeSol.toFixed(3) + ' SOL'; }
    $('#sCoins').textContent = s.coins != null ? String(s.coins) : '—'; $('#sEngine').innerHTML = chip(s.engine);
    if (f.curveConfig) $('#fcAddrs').innerHTML = '<a href="' + K.solscan(f.curveConfig) + '" target="_blank" rel="noopener">curve ' + K.short(f.curveConfig) + '</a> and <a href="' + K.solscan(f.ammConfig) + '" target="_blank" rel="noopener">PumpSwap ' + K.short(f.ammConfig) + '</a>';
    if (s.engine && s.engine.ai) { $('#gModel').textContent = 'on: ' + s.engine.ai; }
    feeChart(); calc(); }

  // ---------------------------------------------------------------- 02 the rails: a pinned horizontal ride + five small glyph scenes
  var SCENES = {
    launch: function (c, w, h, t) { var p = (t % 2.8) / 2.8, cx = w * 0.3, cy = h * 0.52, r = h * 0.3 * (p < 0.12 ? 1.25 - p * 2 : 1);
      c.fillStyle = '#ff5a1f'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); c.fillStyle = '#131417'; c.beginPath(); c.arc(cx, cy, r * 0.66, 0, 7); c.fill();
      c.fillStyle = '#ff5a1f'; c.font = '800 ' + (r * 0.9) + 'px GeistMono, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', cx, cy + r * 0.04);
      c.fillStyle = '#8e959f'; for (var i = 0; i < 5; i++) if (((t * 5) | 0) % 6 > i) c.fillRect(w * 0.47 + i * w * 0.035, cy - h * 0.025, w * 0.02, h * 0.05);
      K.head(c, w * 0.76, h * 0.58, h * 0.5, { eye: '#ffffff', bulb: p > 0.5 ? '#ff5a1f' : '#3b1a10', lx: -0.8 }); },
    accrue: function (c, w, h, t) { var bx = w * 0.32, by = h * 0.22, bw = w * 0.36, bh = h * 0.62, lvl = ((t % 7) / 7) * 0.86 + 0.08;
      c.fillStyle = '#c3c9d1'; c.fillRect(bx - 4, by, 4, bh); c.fillRect(bx + bw, by, 4, bh); c.fillRect(bx - 4, by + bh, bw + 8, 4);
      c.fillStyle = '#ff5a1f'; c.fillRect(bx, by + bh * (1 - lvl), bw, bh * lvl);
      for (var i = 0; i < 9; i++) { var ph = (t * 0.9 + K.hash(i, 3)) % 1, x = bx + bw * (0.1 + 0.8 * K.hash(i, 7)), y = h * 0.02 + ph * (by + bh * (1 - lvl) - h * 0.02); c.fillStyle = '#ffb08a'; c.fillRect(x, y, w * 0.012, h * 0.05); }
      c.fillStyle = '#e3e6ea'; c.font = '700 ' + h * 0.13 + 'px GeistMono, monospace'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('vault', w * 0.74, h * 0.5); },
    claim: function (c, w, h, t) { var p = (t % 3.2) / 3.2, bx = w * 0.08, by = h * 0.3, bw = w * 0.22, bh = h * 0.5, lvl = Math.max(0.05, 0.9 - p * 0.85);
      c.fillStyle = '#c3c9d1'; c.fillRect(bx - 3, by, 3, bh); c.fillRect(bx + bw, by, 3, bh); c.fillRect(bx - 3, by + bh, bw + 6, 3); c.fillStyle = '#ff5a1f'; c.fillRect(bx, by + bh * (1 - lvl), bw, bh * lvl);
      for (var i = 0; i < 7; i++) { var q = (p * 2.2 + i / 7) % 1; c.fillStyle = '#ff5a1f'; c.fillRect(bx + bw + w * 0.03 + q * w * 0.36, h * 0.55 + Math.sin(q * 6) * h * 0.04, w * 0.016, h * 0.06); }
      K.head(c, w * 0.8, h * 0.58, h * 0.52, { eye: p > 0.6 ? '#ff5a1f' : '#ffffff', bulb: '#ff5a1f', lx: -0.9 }); },
    trade: function (c, w, h, t) { var n = 16, cw = w / (n + 2), off = (t * 1.6) % 1, base = Math.floor(t * 1.6);
      c.fillStyle = '#2b2c31'; c.fillRect(0, h * 0.22, w, 2); c.fillRect(0, h * 0.8, w, 2);
      var y = h * 0.5; for (var i = -1; i < n + 1; i++) { var k = base + i, r1 = K.hash(k, 1), r2 = K.hash(k, 2), up = r1 > 0.42, body = h * (0.06 + r2 * 0.2), x = (i - off + 1) * cw;
        var y2 = Math.max(h * 0.25, Math.min(h * 0.77, y + (up ? -body : body))); c.fillStyle = up ? '#9cff3d' : '#ff5252'; c.fillRect(x, Math.min(y, y2), cw * 0.55, Math.max(3, Math.abs(y2 - y))); c.fillRect(x + cw * 0.24, Math.min(y, y2) - h * 0.05, cw * 0.08, Math.abs(y2 - y) + h * 0.1); y = y2; }
      c.fillStyle = '#e3e6ea'; c.font = '700 ' + h * 0.1 + 'px GeistMono, monospace'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('take', 4, h * 0.05); c.textBaseline = 'bottom'; c.fillText('stop', 4, h * 0.97); },
    share: function (c, w, h, t) { var cx = w * 0.22, cy = h * 0.5; c.fillStyle = '#ff5a1f'; c.beginPath(); c.arc(cx, cy, h * 0.2, 0, 7); c.fill();
      var cols = 8, rows = 3; for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) { var x = w * 0.46 + i * w * 0.065, y = h * 0.25 + j * h * 0.25, ph = (t * 0.7 + K.hash(i, j)) % 1;
        c.fillStyle = ph > 0.85 ? '#ff5a1f' : '#e3e6ea'; c.fillRect(x, y, w * 0.03, h * 0.12); if (ph < 0.6) { var q = ph / 0.6; c.fillStyle = '#ffb08a'; c.fillRect(cx + (x - cx) * q, cy + (y - cy) * q, w * 0.014, h * 0.05); } } } };
  function rails() { $$('#track canvas[data-scene]').forEach(function (cv) { var fn = SCENES[cv.getAttribute('data-scene')]; K.loop(new K.Glyphs(cv, { fpx: 7.2, churn: 0.01, draw: fn }), K.MOBILE ? 12 : 18); });
    var line = $('#railLine'), coin = line && line.querySelector('.coin'); function drawLine() { if (!line) return; var n = Math.ceil(line.clientWidth / 9.6) + 2, s = ''; for (var i = 0; i < n; i++) s += i % 5 === 0 ? '╪' : '═'; line.firstChild && line.firstChild.nodeType === 3 ? (line.firstChild.nodeValue = s) : line.insertBefore(document.createTextNode(s), coin); }
    drawLine(); addEventListener('resize', drawLine);
    function prog(p) { if (coin) coin.style.transform = 'translateX(' + (p * (line.clientWidth - 14)) + 'px)'; var k = Math.min(5, 1 + Math.floor(p * 5 * 0.999)); $('#railsCount').textContent = '0' + k + ' / 05'; }
    var track = $('#track'), pin = $('#railsPin');
    if (gsap && ST && !K.MOBILE && !K.REDUCED) { var dist = function () { return Math.max(0, track.scrollWidth - innerWidth + 40); };
      gsap.to(track, { x: function () { return -dist(); }, ease: 'none', scrollTrigger: { trigger: pin, start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1, onUpdate: function (st) { prog(st.progress); } } });
    } else { track.style.overflowX = 'auto'; track.style.width = 'auto'; track.style.scrollSnapType = 'x mandatory'; $$('.station', track).forEach(function (s) { s.style.scrollSnapAlign = 'center'; }); pin.style.height = 'auto'; pin.style.paddingBottom = '40px';
      track.addEventListener('scroll', function () { prog(track.scrollLeft / Math.max(1, track.scrollWidth - track.clientWidth)); }, { passive: true }); } }

  // ---------------------------------------------------------------- 03 the clankers
  function rulesText(r) { var L = []; if (r.ageMaxH != null) L.push('under ' + hrs(r.ageMaxH) + ' old'); if (r.ageMinH != null) L.push('at least ' + Math.round(r.ageMinH / 24) + ' days old');
    if (r.mcapMin != null) L.push(r.mcapMax ? 'market cap ' + usd(r.mcapMin) + ' to ' + usd(r.mcapMax) : 'market cap over ' + usd(r.mcapMin)); if (r.liqMin != null) L.push('liquidity of ' + usd(r.liqMin) + ' or more');
    if (r.organicMin != null) L.push('organic score ' + r.organicMin + ' or higher'); if (r.holdersMin != null) L.push(r.holdersMin + ' holders or more'); if (r.ch1hMin != null) L.push(r.ch1hMin > 0 ? 'up ' + r.ch1hMin + '% or more in the last hour' : 'green over the last hour');
    if (r.ch5mMin != null) L.push('last 5 minutes not below ' + r.ch5mMin + '%'); if (r.topMax != null) L.push('top holders own under ' + r.topMax + '%'); L.push('mint and freeze authority switched off'); return L; }
  var heads = {};
  function bots() { var box = $('#bots'); box.innerHTML = K.ORDER.map(function (b) { return '<button class="bot" role="tab" data-b="' + b + '" style="--c:' + K.BOTC[b] + '"><span class="pass" data-pass="' + b + '">—</span><canvas aria-hidden="true"></canvas><b>' + b + '</b><span>' + esc(CONF.bots[b].style) + '</span></button>'; }).join('');
    $$('.bot', box).forEach(function (el, i) { var b = el.getAttribute('data-b'); heads[b] = K.clanker(el.querySelector('canvas'), { eye: K.BOTC[b], bulb: K.BOTC[b], cells: 40, scale: 0.92, phase: i * 1.3, fps: K.MOBILE ? 10 : 14, churn: 0.01 });
      el.addEventListener('click', function () { userPicked = true; pick(b); }); el.addEventListener('mouseenter', function () { if (heads[b]) heads[b].busy(true); }); el.addEventListener('mouseleave', function () { if (heads[b]) heads[b].busy(false); }); });
    pick('cupsey'); setInterval(function () { if (userPicked || document.hidden) return; var r = $('#clankers').getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) return; var i = K.ORDER.indexOf(BOT); pick(K.ORDER[(i + 1) % K.ORDER.length]); }, 6500); }
  function pick(b) { BOT = b; var B = CONF.bots[b], d = $('#dossier'); d.style.setProperty('--c', K.BOTC[b]); $$('.bot').forEach(function (x) { var on = x.getAttribute('data-b') === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    $('#dName').textContent = b; $('#dStyle').textContent = B.style; $('#dLine').textContent = B.line;
    $('#dParams').innerHTML = [['Looks every', B.every >= 60 ? (B.every / 60) + ' h' : B.every + ' min'], ['Max position', B.maxPos + '%'], ['Max open', B.maxOpen], ['Stop loss', '−' + B.stop + '%'], ['Take profit', '+' + B.take + '%'], ['Max hold', hrs(B.maxHoldH)]].map(function (p) { return '<div><i>' + p[0] + '</i><b>' + p[1] + '</b></div>'; }).join('');
    $('#dRules').innerHTML = rulesText(B.rules).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    $('#dScore').innerHTML = 'Ranks what passes by <b>' + esc(B.scoreLine) + '</b>. Slippage cap ' + (B.slipBps / 100) + '%, price impact cap ' + B.maxImpact + '%.';
    K.scramble($('#dName'), 500); live(); clearTimeout(askT); var c0 = ASK[b]; if (!(c0 && Date.now() - c0.t < 290e3) && $('#askA')) { $('#askH').textContent = 'Asking the model about ' + b + '\'s candidates…'; $('#askA').textContent = '…'; $('#askChip').className = 'chip'; $('#askChip').innerHTML = '<i></i>thinking'; } askT = setTimeout(function () { ask(b); }, 450); }
  function live() { var big = $('#dPass'), list = $('#dCands'); if (!RADAR) { big.innerHTML = '—'; list.innerHTML = '<div class="empty" style="padding:24px">Reading Jupiter…</div>'; return; }
    var R = RADAR.bots[BOT]; if (!R) return; big.innerHTML = R.passed + ' <small>of ' + R.scanned + ' tokens</small>';
    list.innerHTML = R.top.length ? R.top.slice(0, 4).map(function (t) { return '<div class="cand">' + K.icon(t) + '<div><b>' + esc(t.symbol) + '</b><small>' + usd(t.mcap) + ' cap · organic ' + t.organic + ' · ' + hrs(t.ageH) + '</small></div><div class="r"><b class="' + ((t.ch1h || 0) >= 0 ? 'ok' : 'bad') + '">' + pct(t.ch1h) + '</b><small>1h</small></div></div>'; }).join('') : '<div class="empty" style="padding:24px"><b>Nothing passes right now.</b>Its rules are strict on purpose. It waits.</div>'; }

  // ---------------------------------------------------------------- 04 radar
  var RB = 'cupsey';
  function radarTabs() { $('#radarTabs').innerHTML = K.ORDER.map(function (b) { return '<button data-rb="' + b + '"' + (b === RB ? ' class="on"' : '') + '><span class="dot" style="--c:' + K.BOTC[b] + '"></span>' + b + '</button>'; }).join('');
    $$('#radarTabs button').forEach(function (x) { x.addEventListener('click', function () { RB = x.getAttribute('data-rb'); $$('#radarTabs button').forEach(function (y) { y.classList.toggle('on', y === x); }); radarTable(); }); }); }
  var rowI = 0; function row(t, near) { var C = t.checks || []; return '<tr style="--i:' + (rowI++) + '"><td><span class="tok">' + K.icon(t) + esc(t.symbol) + (t.verified ? ' <span class="dim2">✓</span>' : '') + '</span></td><td class="n">' + usd(t.mcap) + '</td><td class="n">' + usd(t.liq) + '</td><td class="n">' + t.organic + '</td><td class="n">' + hrs(t.ageH) + '</td><td class="n ' + ((t.ch1h || 0) >= 0 ? 'up' : 'dn') + '">' + pct(t.ch1h) + '</td><td class="n ' + ((t.ch24h || 0) >= 0 ? 'up' : 'dn') + '">' + pct(t.ch24h) + '</td><td><span class="checks" title="' + esc(C.map(function (c) { return (c.ok ? '✓ ' : '✗ ') + c.k + ' (' + c.v + ')'; }).join('\n')) + '">' + C.map(function (c) { return '<i' + (c.ok ? '' : ' class="x"') + '></i>'; }).join('') + '</span>' + (near ? ' <span class="dim2">' + esc(t.missed) + '</span>' : '') + '</td></tr>'; }
  function radarTable() { if (!RADAR) return; rowI = 0; var R = RADAR.bots[RB], tb = $('#radarTable tbody'); probeView(); var lists = RADAR.lists || {}, okL = Object.keys(lists).filter(function (k) { return typeof lists[k] === 'number'; }).length;
    $('#radarMeta').innerHTML = '<span>scanned <b>' + RADAR.scanned + '</b> tokens</span><span><b style="color:' + K.BOTC[RB] + '">' + R.passed + '</b> pass ' + RB + '</span><span>lists <b>' + okL + '/' + Object.keys(lists).length + '</b> answered</span>' + Object.keys(R.fails || {}).sort(function (a, b) { return R.fails[b] - R.fails[a]; }).slice(0, 2).map(function (k) { return '<span>most fail: <b>' + esc(k) + '</b> (' + R.fails[k] + ')</span>'; }).join('');
    tb.innerHTML = (R.top.length ? R.top.map(function (t) { return row(t); }).join('') : '<tr><td colspan="8"><div class="empty"><b>Nothing passes ' + RB + '\'s rules right now.</b>That is a real answer, not an error: these rules are strict, and the clanker waits.</div></td></tr>') +
      (R.near.length ? '<tr><td colspan="8" class="dim2" style="font-size:11px;letter-spacing:.06em;text-transform:uppercase">One rule away</td></tr>' + R.near.slice(0, 5).map(function (t) { return row(t, true); }).join('') : '');
    $('#radarNear').innerHTML = R.near.length ? '<b>near misses:</b> ' + R.near.slice(0, 6).map(function (t) { return '<span>' + esc(t.symbol) + ' <em>✗ ' + esc(t.missed) + '</em></span>'; }).join('') : ''; ageTick(); }
  function ageTick() { if (!RADAR) return; var s = Math.round((Date.now() - RADAR.at) / 1000); $('#radarAge').textContent = 'updated ' + (s < 5 ? 'just now' : s + 's ago'); }
  function loadRadar() { return K.get('radar', { bot: 'all' }).then(function (r) { RADAR = r; live(); radarTable(); marquee(); $$('[data-pass]').forEach(function (el) { var b = el.getAttribute('data-pass'); el.textContent = (r.bots[b] ? r.bots[b].passed : 0) + ' pass'; }); }, function (e) {
      $('#radarTable tbody').innerHTML = '<tr><td colspan="8"><div class="empty"><b>Jupiter didn\'t answer.</b>' + esc(e.message) + '. Trying again in a minute.</div></td></tr>'; $('#radarAge').textContent = 'offline'; $('#dChip').className = 'chip err'; $('#dChip').innerHTML = '<i></i>offline'; if (!RADAR) { $('#dPass').textContent = '—'; $('#dCands').innerHTML = '<div class="empty" style="padding:24px">Jupiter is not answering right now.</div>'; } }); }
  function marquee() { var items = []; K.ORDER.forEach(function (b) { (RADAR.bots[b].top || []).slice(0, 3).forEach(function (t) { items.push('<span><span class="dot" style="--c:' + K.BOTC[b] + '"></span>' + b + ' sees <b>' + esc(t.symbol) + '</b> ' + usd(t.mcap) + ' <span class="' + ((t.ch1h || 0) >= 0 ? 'ok' : 'bad') + '">' + pct(t.ch1h) + '</span></span>'); }); });
    if (items.length < 4) return; var h = items.join(''); $('#mq').innerHTML = h + h; }

  // ---------------------------------------------------------------- 05 anatomy
  function anatomy() { K.get('anatomy').then(function (a) { $('#aProg').textContent = K.short(a.program); $('#aBytes').textContent = a.accounts.length + ' accounts · ' + a.dataBytes + ' bytes of data';
      $('#aList').innerHTML = a.accounts.map(function (x, i) { var hl = x.name === 'user' || x.name === 'mint'; return '<div class="acc' + (hl ? ' hl' : '') + '"><span class="i">' + String(i).padStart(2, '0') + '</span><span class="nm">' + esc(x.name) + '</span><span class="ad">' + K.short(x.address, 6) + '</span><span class="fl">' + (x.signer ? '<i class="s">sig</i>' : '') + (x.writable ? '<i>w</i>' : '') + '</span>' + (x.role ? '<span class="role">' + esc(x.role) + '</span>' : '') + '</div>'; }).join('');
      $('#aArg').innerHTML = 'args.creator = <b>' + K.short(a.args.creator, 6) + '</b> &nbsp;← the clanker, not you<br><span class="dim2">creator vault (where fees land): ' + K.short(a.args.creatorVault, 6) + '</span>';
      var rows = $$('#aList .acc'), io = new IntersectionObserver(function (es) { if (!es[0].isIntersecting) return; io.disconnect(); rows.forEach(function (r, i) { setTimeout(function () { r.classList.add('in'); }, K.REDUCED ? 0 : i * 70); }); }, { threshold: 0.2 }); io.observe($('#anat'));
      var R = a.real, dep = $('#deposits'); if (R && R.created) { var names = { mint: 'mint account', bonding_curve: 'bonding curve', associated_bonding_curve: 'curve token account' };
        dep.innerHTML = '<div><span>Deposits the <a class="cp" target="_blank" rel="noopener" href="' + K.solscan(R.sig, 'tx') + '">latest launch on chain</a> paid · ' + K.ago(R.time) + '</span><b>' + R.depositsSol.toFixed(4) + ' SOL</b></div>' + R.created.map(function (c) { return '<div><span>' + esc(names[c.role] || c.role || 'other new account') + ' <span class="dim2">' + K.short(c.address) + '</span></span><b>' + c.sol.toFixed(5) + '</b></div>'; }).join('') + '<div><span>network fee</span><b>' + R.feeSol.toFixed(6) + '</b></div>'; }
      else dep.innerHTML = '<div><span>Deposits a real launch paid</span><b>' + (R && R.error ? 'chain read failed' : 'no recent launch found') + '</b></div>'; }, function (e) { $('#aList').innerHTML = '<div class="empty"><b>Could not build it right now.</b>' + esc(e.message) + '</div>'; }); }

  // ---------------------------------------------------------------- 06 fee math
  var X0 = Math.log10(10), X1 = Math.log10(200000); function xs(v, W) { return 40 + (Math.log10(Math.max(10, v)) - X0) / (X1 - X0) * (W - 52); }
  function feeChart() { if (!STATS || !STATS.fees || !STATS.fees.amm.length) { $('#feeSvg').innerHTML = '<text x="20" y="130">fee config not readable right now</text>'; return; }
    var W = 640, H = 260, top = 20, bot = 220, ys = function (b) { return bot - (b / 100) * (bot - top); }, f = STATS.fees, cm = STATS.curve, amm = f.amm, out = [];
    [0, 25, 50, 75, 100].forEach(function (b) { out.push('<line x1="40" x2="' + (W - 12) + '" y1="' + ys(b) + '" y2="' + ys(b) + '" stroke="#1c1c21"/><text x="4" y="' + (ys(b) + 3) + '">' + (b / 100).toFixed(2) + '%</text>'); });
    [10, 100, 1000, 10000, 100000].forEach(function (v) { out.push('<text x="' + (xs(v, W) - 10) + '" y="' + (bot + 18) + '">' + (v >= 1000 ? v / 1000 + 'K' : v) + '</text>'); }); out.push('<text x="' + (W - 70) + '" y="' + (bot + 34) + '">mcap, SOL</text>');
    var bars = [{ a: cm.startMcapSol, b: cm.gradMcapSol, fee: f.curve.creator, curve: true, label: 'bonding curve' }];
    amm.forEach(function (t, i) { var nx = i + 1 < amm.length ? amm[i + 1].fromSol : 200000; var a = Math.max(t.fromSol, cm.gradMcapSol); if (nx > a) bars.push({ a: a, b: nx, fee: t.creator, p: t.protocol, lp: t.lp, tier: i + 1, from: t.fromSol, to: i + 1 < amm.length ? amm[i + 1].fromSol : null }); });
    bars.forEach(function (b, i) { var x = xs(b.a, W), w = Math.max(2, xs(b.b, W) - x - 1.5); out.push('<rect class="bar' + (b.curve ? ' c' : '') + '" data-i="' + i + '" x="' + x + '" y="' + ys(b.fee) + '" width="' + w + '" height="' + (bot - ys(b.fee)) + '"/>'); });
    out.push('<line x1="' + xs(cm.gradMcapSol, W) + '" x2="' + xs(cm.gradMcapSol, W) + '" y1="' + (top - 6) + '" y2="' + bot + '" stroke="#ff5a1f" stroke-dasharray="3 3"/><text x="' + (xs(cm.gradMcapSol, W) + 4) + '" y="' + (top + 2) + '" style="fill:#ff7d4a">graduation</text>');
    var svg = $('#feeSvg'); svg.innerHTML = out.join(''); var tip = $('#feeTip'), box = $('#feeChart');
    $$('rect.bar', svg).forEach(function (r) { r.addEventListener('mouseenter', function (e) { var b = bars[+r.getAttribute('data-i')]; $$('rect.bar', svg).forEach(function (q) { q.classList.toggle('on', q === r); });
        var rng = Math.round(b.a).toLocaleString('en-US') + '–' + (b.to || b.curve ? Math.round(b.b).toLocaleString('en-US') : '…') + ' SOL', d = STATS.solUsd ? ' (' + usd(b.a * STATS.solUsd) + '–' + usd(b.b * STATS.solUsd) + ')' : '';
        tip.innerHTML = (b.curve ? '<b>Bonding curve</b>' : '<b>PumpSwap tier ' + b.tier + '</b>') + '<br>' + rng + d + '<br>creator <b>' + (b.fee / 100).toFixed(2) + '%</b>' + (b.curve ? ' · protocol ' + (f.curve.protocol / 100).toFixed(2) + '%' : ' · protocol ' + (b.p / 100).toFixed(2) + '% · LP ' + (b.lp / 100).toFixed(2) + '%');
        tip.style.opacity = 1; var br = box.getBoundingClientRect(), rr = r.getBoundingClientRect(); tip.style.left = Math.min(br.width - 230, Math.max(8, rr.left - br.left - 40)) + 'px'; tip.style.top = Math.max(8, rr.top - br.top - 86) + 'px'; });
      r.addEventListener('mouseleave', function () { tip.style.opacity = 0; r.classList.remove('on'); }); });
    if (gsap && !K.REDUCED) gsap.from($$('rect.bar', svg), { scaleY: 0, transformOrigin: '50% 100%', duration: 0.7, stagger: 0.025, ease: 'power3.out', scrollTrigger: ST ? { trigger: '#feeChart', start: 'top 80%' } : undefined }); }
  function lg(v, a, b) { return Math.pow(10, a + (b - a) * v / 1000); }
  function calc() { if (!STATS || !STATS.fees || !STATS.fees.curve) return; var vol = lg(+$('#vIn').value, Math.log10(5000), Math.log10(10e6)), cap = lg(+$('#mIn').value, Math.log10(8000), Math.log10(250e6)), su = STATS.solUsd || 0;
    $('#vOut').textContent = usd(vol); $('#mOut').textContent = usd(cap); if (!su) { $('#cOut').textContent = '—'; $('#cWhy').textContent = 'needs the SOL price, which is not answering right now'; return; }
    var capSol = cap / su, f = STATS.fees, rate, where; if (capSol < STATS.curve.gradMcapSol) { rate = f.curve.creator; where = 'the bonding curve rate'; } else { var t = f.amm[0], k = 0; f.amm.forEach(function (x, i) { if (capSol >= x.fromSol) { t = x; k = i; } }); rate = t.creator; where = 'PumpSwap tier ' + (k + 1) + ' (' + Math.round(t.fromSol).toLocaleString('en-US') + '+ SOL cap)'; }
    var day = vol * rate / 10000; $('#cOut').innerHTML = usd(day, 0) + ' <small>a day · ' + (day / su).toFixed(2) + ' SOL</small>';
    $('#cWhy').innerHTML = 'to its clanker, at <b>' + (rate / 100).toFixed(2) + '%</b>, ' + where + '. A ' + usd(cap) + ' cap is ' + Math.round(capSol).toLocaleString('en-US') + ' SOL at today\'s price. This is arithmetic on your inputs, not a forecast.'; }

  // ---------------------------------------------------------------- 07 high-water mark
  var HW = [{ c: 1, e: 1, p: 0, paid: 0, mark: 0, pay: 0 }, { c: 1, e: 1.3, p: 0.3, paid: 0.21, mark: 0.3, pay: 0.21 }, { c: 1, e: 0.94, p: 0.15, paid: 0.21, mark: 0.3, pay: 0 }, { c: 1, e: 1.29, p: 0.5, paid: 0.35, mark: 0.5, pay: 0.14 }], hk = 0, hUser = false;
  function hwm(k) { hk = k; $$('.hstep').forEach(function (s) { s.classList.toggle('on', +s.getAttribute('data-k') === k); }); var W = 520, H = 280, L = 50, R = 500, T = 24, B = 236, x = function (i) { return L + i * (R - L) / 3; }, y = function (v) { return B - v / 0.6 * (B - T); }, o = [];
    [0, 0.2, 0.4, 0.6].forEach(function (v) { o.push('<line x1="' + L + '" x2="' + R + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#1c1c21"/><text x="8" y="' + (y(v) + 4) + '">' + v.toFixed(1) + '</text>'); });
    o.push('<polyline points="' + HW.map(function (s, i) { return x(i) + ',' + y(s.p); }).join(' ') + '" fill="none" stroke="#2a2a31" stroke-width="2" stroke-dasharray="2 6"/>'); var pts = HW.slice(0, k + 1).map(function (s, i) { return x(i) + ',' + y(s.p); }).join(' '); var mk = ''; HW.slice(0, k + 1).forEach(function (s, i) { mk += (i ? ' L' : 'M') + x(i) + ',' + y(s.mark) + (i < k ? ' L' + x(i + 1) + ',' + y(s.mark) : ''); });
    HW.slice(0, k + 1).forEach(function (s, i) { if (s.pay) o.push('<rect x="' + (x(i) - 14) + '" y="' + y(s.pay) + '" width="28" height="' + (B - y(s.pay)) + '" fill="#ff5a1f" opacity=".85"/><text x="' + (x(i) - 16) + '" y="' + (y(s.pay) - 6) + '" style="fill:#ff7d4a">+' + s.pay.toFixed(2) + '</text>'); });
    o.push('<path d="' + mk + '" fill="none" stroke="#ff5a1f" stroke-width="2" stroke-dasharray="6 5"/>'); o.push('<polyline points="' + pts + '" fill="none" stroke="#ededf0" stroke-width="2.5"/>');
    HW.slice(0, k + 1).forEach(function (s, i) { o.push('<circle cx="' + x(i) + '" cy="' + y(s.p) + '" r="5" fill="#09090a" stroke="#ededf0" stroke-width="2"/>'); });
    ['fees in', 'win', 'lose', 'recover'].forEach(function (t, i) { o.push('<text x="' + (x(i) - 16) + '" y="' + (B + 22) + '"' + (i === k ? ' style="fill:#ededf0"' : '') + '>' + t + '</text>'); });
    o.push('<text x="' + (R - 150) + '" y="' + (T - 6) + '"><tspan style="fill:#ededf0">— profit</tspan>  <tspan style="fill:#ff7d4a">- - mark</tspan>  <tspan style="fill:#ff5a1f">▮ paid</tspan></text>');
    $('#hwmSvg').innerHTML = o.join(''); var s = HW[k], f2 = function (v) { return v.toFixed(2); }; [['#lC', s.c], ['#lE', s.e], ['#lP', s.p], ['#lPay', s.paid]].forEach(function (p) { var el = $(p[0]), from = parseFloat(el.textContent) || 0; if (K.REDUCED) { el.textContent = f2(p[1]); return; } var t0 = performance.now(); (function f(now) { var q = Math.min(1, (now - t0) / 500); el.textContent = f2(from + (p[1] - from) * q); if (q < 1) requestAnimationFrame(f); })(t0); }); }
  function hwmInit() { $$('.hstep').forEach(function (s) { s.addEventListener('click', function () { hUser = true; hwm(+s.getAttribute('data-k')); }); }); hwm(0);
    setInterval(function () { if (hUser || document.hidden) return; var r = $('#holders').getBoundingClientRect(); if (r.top > innerHeight * 0.6 || r.bottom < 200) return; hwm((hk + 1) % 4); }, 3200); }

  // ---------------------------------------------------------------- 09 log
  var SYM = {};
  function line(x) { var k = x.kv || {}, sym = SYM[k.mint] || (k.mint ? K.short(k.mint) : ''), s = '';
    if (x.op === 'launch') s = '<b>' + esc(k.sym || sym) + '</b> launched · clanker: ' + esc(k.bot);
    else if (x.op === 'claim') s = 'claimed <b>' + K.sol(k.sol / 1e9) + '</b> of creator fees · ' + esc(sym);
    else if (x.op === 'buy') s = esc(k.by || '') + ' bought <b>' + esc(k.sym || '') + '</b> for ' + K.sol(k.sol / 1e9) + ' · ' + esc(sym) + (k.why ? ' · <span class="dim2">"' + esc(k.why) + '"</span>' : '');
    else if (x.op === 'sell') s = esc(k.by || '') + ' sold <b>' + esc(k.sym || '') + '</b> for ' + K.sol(k.sol / 1e9) + ' · ' + esc(k.why || '') + ' ' + pct(+k.pnl) + ' · ' + esc(sym);
    else if (x.op === 'pay') s = 'paid <b>' + K.sol(k.sol / 1e9) + '</b> to ' + esc(k.n) + ' holders · ' + esc(sym) + (k.part ? ' <span class="dim2">' + (/batches/.test(k.part) ? esc(k.part) : 'batch ' + esc(k.part)) + '</span>' : '');
    else s = esc(x.text);
    return '<div class="log-row"><span class="t">' + K.ago(x.time) + '</span><span class="op ' + esc(x.op) + '">' + esc(x.op) + '</span><span class="x">' + s + '</span><a target="_blank" rel="noopener" href="' + K.solscan(x.sig, 'tx') + '">tx ↗</a></div>'; }
  function feed() { Promise.all([K.get('feed', { n: 100 }), K.get('coins').catch(function () { return { coins: [] }; })]).then(function (r) { var f = r[0]; (r[1].coins || []).forEach(function (c) { SYM[c.mint] = c.symbol; });
      var tag = $('#tagAddr'); tag.textContent = K.short(f.tag, 6); tag.href = K.solscan(f.tag); tag.target = '_blank'; tag.rel = 'noopener'; $('#logAge').textContent = f.items.length ? f.items.length + ' lines' : 'listening';
      var items = []; f.items.forEach(function (x) { var p = items[items.length - 1]; if (p && p.op === 'pay' && x.op === 'pay' && p.kv.mint === x.kv.mint) { p.kv = Object.assign({}, p.kv, { sol: (+p.kv.sol) + (+x.kv.sol), n: (+p.kv.n) + (+x.kv.n), part: (p._b = (p._b || 1) + 1) + ' batches' }); return; } items.push(Object.assign({}, x, { kv: Object.assign({}, x.kv) })); });
      $('#logList').innerHTML = items.length ? items.slice(0, 30).map(line).join('') : '<div class="empty"><pre>  [■ ■]\n  /|=|\\\n   z z</pre><b>No lines yet.</b>The first one appears the moment a coin launches through CLANK.<br>Watch the tag address on <a class="cp" target="_blank" rel="noopener" href="' + K.solscan(f.tag) + '">Solscan</a>.</div>'; },
    function (e) { $('#logList').innerHTML = '<div class="empty"><b>The log is unreachable right now.</b>' + esc(e.message) + '</div>'; $('#logAge').textContent = 'offline'; }); }

  // ---------------------------------------------------------------- 10 $CLANK
  function coin() { var b = CFGS.clankBot || 'fleet'; $('#clankBot').textContent = b === 'fleet' ? 'the fleet, all five clankers,' : b; $('#clankSub').textContent = 'pump.fun · creator: ' + (b === 'fleet' ? 'the fleet' : b);
    var box = $('#caBox'); if (CFGS.ca) { box.innerHTML = '<div class="ca"><code>' + esc(CFGS.ca) + '</code><button class="btn btn-p btn-s" data-copy="' + esc(CFGS.ca) + '" data-copy-label="Address copied">Copy</button></div><div class="links"><a class="btn btn-o btn-s" target="_blank" rel="noopener" href="https://pump.fun/coin/' + esc(CFGS.ca) + '">Buy on pump.fun</a><a class="btn btn-o btn-s" target="_blank" rel="noopener" href="https://dexscreener.com/solana/' + esc(CFGS.ca) + '">Chart</a><a class="btn btn-o btn-s" href="/coin/' + esc(CFGS.ca) + '">Its clanker</a>' + (CFGS.x ? '<a class="btn btn-o btn-s" target="_blank" rel="noopener" href="' + esc(CFGS.x) + '">X</a>' : '') + '</div>'; }
    else box.innerHTML = '<div class="ca-pend"><b>The address isn\'t out yet.</b> It appears here and in the pinned post at the same moment. Anyone posting one before that is not us.</div>';
    var x = $('#xLink'); if (CFGS.x && x) { x.hidden = false; x.href = CFGS.x; x.target = '_blank'; x.rel = 'noopener'; } }

  // ---------------------------------------------------------------- side rail: which station you're at
  function railNav() { var rail = $('.rail'), links = $$('.rail a'), ids = links.map(function (a) { return a.getAttribute('data-s'); }); setTimeout(function () { rail.classList.add('on'); }, 1200);
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; var i = ids.indexOf(e.target.id); links.forEach(function (a, j) { a.classList.toggle('on', j === i); a.classList.toggle('done', j < i); });
      $$('.nav-links a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id); }); }); }, { rootMargin: '-45% 0px -50% 0px' });
    ids.forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); }); }

  // ---------------------------------------------------------------- 02 follow the fees: newest pump.fun launches and what the busiest coins paid their creators
  var seen = {};
  function pulse() { K.get('pulse').then(function (p) { var L = (p.items || []).slice(0, 10), fresh = Object.keys(seen).length > 0;
      $('#pulseList').innerHTML = L.length ? L.map(function (x, i) { var nw = fresh && !seen[x.sig]; seen[x.sig] = 1; return '<div class="pulse-row' + (nw ? ' new' : '') + '" style="--i:' + i + '"><span class="t">' + K.ago(x.time) + '</span><span><b>$' + esc(x.symbol) + '</b>' + (x.buys ? ' <span class="dim2">+ buy</span>' : '') + '<span class="nm">' + esc(x.name) + ' · <a class="cp" target="_blank" rel="noopener" href="' + K.solscan(x.sig, 'tx') + '">tx</a></span></span><span class="seat' + (x.seat === 'other' ? ' other' : '') + '">' + (x.seat === 'other' ? 'creator: another wallet' : 'creator: the launcher') + '</span></div>'; }).join('') : '<div class="empty">No creates read right now.</div>';
      L.forEach(function (x) { seen[x.sig] = 1; }); $('#pulseAge').textContent = 'live · refreshes every 20s';
      $('#pulseSum').innerHTML = L.length ? 'In the newest <b>' + p.items.length + '</b> launches, the wallet that paid took the creator seat <b>' + p.payerSeats + '</b> times. Every trade of those coins pays that wallet. A CLANK coin pays a clanker.' : ''; },
    function (e) { $('#pulseList').innerHTML = '<div class="empty"><b>pump.fun didn\'t answer.</b>' + esc(e.message) + '</div>'; $('#pulseAge').textContent = 'offline'; }); }
  function flow() { K.get('flow').then(function (f) { var tb = $('#flowTable tbody');
      tb.innerHTML = f.rows.map(function (r, i) { return '<tr style="--i:' + i + '"><td><span class="tok">' + K.icon(r) + esc(r.symbol) + '</span></td><td class="n">' + usd(r.mcap) + '</td><td class="n">' + usd(r.vol24h) + '</td><td class="n" title="' + esc(r.where) + '">' + (r.bps / 100).toFixed(2) + '%</td><td class="n"><b style="color:var(--fg)">' + usd(r.feesUsd, 0) + '</b></td></tr>'; }).join('') || '<tr><td colspan="5"><div class="empty">No pump.fun coins in Jupiter\'s lists right now.</div></td></tr>';
      K.countUp($('#flowTotal'), f.totalUsd, function (x) { return usd(x, 0); }, 1300); $('#flowSub').innerHTML = 'a day in creator fees from these ' + f.rows.length + ' coins' + (f.totalSol ? ' (' + f.totalSol.toFixed(1) + ' SOL)' : '') + '. <em>On CLANK, that stream would fund a clanker.</em>';
      $('#flowNote').textContent = f.note; $('#flowAge').textContent = 'updated ' + K.ago(Math.floor(f.at / 1000)); var sf = $('#sFlow'); if (sf) sf.textContent = usd(f.totalUsd, 0); },
    function (e) { $('#flowTable tbody').innerHTML = '<tr><td colspan="5"><div class="empty"><b>Couldn\'t read it right now.</b>' + esc(e.message) + '</div></td></tr>'; $('#flowAge').textContent = 'offline'; $('#flowTotal').textContent = '—'; $('#flowSub').textContent = 'the read failed; it retries every two minutes'; }); }

  var sym = function (s) { return '$' + esc(String(s || '').replace(/^\$+/, '')); }; // Jupiter symbols sometimes carry their own $
  // ---------------------------------------------------------------- ask a clanker: the real model on the real candidates (cached five minutes, nothing bought)
  function ask(b) { var A = $('#askA'), H = $('#askH'), chip = $('#askChip'); if (!A) return; $('#ask').style.setProperty('--c', K.BOTC[b]); var c = ASK[b];
    var show = function (r) { if (BOT !== b) return; if (!r.candidates.length) { H.textContent = b + ' has nothing to pick'; A.innerHTML = 'Nothing passes its rules right now, so there is nothing to ask the model about. It waits.'; chip.className = 'chip'; chip.innerHTML = '<i></i>idle'; return; }
      var ago = '<small>' + r.candidates.length + ' candidates · ' + (r.model ? 'model ' + esc(r.model) : 'no model') + ' · asked ' + K.ago(Math.floor(r.at / 1000)) + ' · refreshes every 5 min · nothing was bought</small>';
      if (r.model && r.pick) { H.textContent = b + '\'s pick, right now'; chip.className = 'chip live'; chip.innerHTML = '<i></i>model answered'; type(A, '<b>' + sym(r.pick.symbol) + '</b> <q>' + esc(r.why) + '</q>' + ago); }
      else if (r.model) { H.textContent = b + ' passed'; chip.className = 'chip live'; chip.innerHTML = '<i></i>model answered'; type(A, 'Looked at ' + r.candidates.map(function (x) { return sym(x.symbol); }).slice(0, 4).join(', ') + ' and bought nothing: <q>' + esc(r.why) + '</q>' + ago); }
      else { H.textContent = b + '\'s pick by formula'; chip.className = 'chip off'; chip.innerHTML = '<i></i>' + (r.error ? 'model unavailable' : 'model off'); type(A, '<b>' + sym(r.fallback.symbol) + '</b> tops its score. The model didn\'t answer here' + (r.error ? ' (' + esc(String(r.error).slice(0, 60)) + ')' : '') + ', so the keeper would buy the top score.' + ago); } };
    if (c && Date.now() - c.t < 290e3) return show(c.r); H.textContent = 'Asking the model about ' + b + '\'s candidates…'; A.textContent = '…'; chip.className = 'chip'; chip.innerHTML = '<i></i>thinking';
    K.get('ask', { bot: b }).then(function (r) { ASK[b] = { t: Date.now(), r: r }; show(r); }, function (e) { if (BOT === b) { H.textContent = 'Couldn\'t ask right now'; A.textContent = e.message; chip.className = 'chip err'; chip.innerHTML = '<i></i>offline'; } }); }
  function type(el, html) { if (K.REDUCED) { el.innerHTML = html; return; } var tmp = document.createElement('div'); tmp.innerHTML = html; var full = tmp.textContent, n = 0; el._ty = (el._ty || 0) + 1; var id = el._ty;
    (function f() { if (el._ty !== id) return; n = Math.min(full.length, n + 3); el.textContent = full.slice(0, n); if (n < full.length) setTimeout(f, 12); else el.innerHTML = html; })(); }

  // ---------------------------------------------------------------- probe: a live Jupiter quote for the selected clanker's top pick, checked against its caps
  function loadProbe() { K.get('probe').then(function (p) { PROBE = p; probeView(); }, function () { var el = $('#probe'); if (el) el.innerHTML = '<span class="lab">Live Jupiter quote</span><span>unavailable right now</span>'; }); }
  function probeView() { var el = $('#probe'); if (!el || !PROBE) return; var q = PROBE.bots[RB], B = CONF && CONF.bots[RB];
    if (!q) { el.innerHTML = '<span class="lab">Live Jupiter quote</span><span>' + RB + ' has no candidate to quote right now.</span>'; return; }
    if (q.error) { el.innerHTML = '<span class="lab">Live Jupiter quote</span><span>' + PROBE.sizeSol + ' SOL → $' + esc(q.symbol) + ': ' + esc(q.error) + '</span>'; return; }
    el.innerHTML = '<span class="lab">Live Jupiter quote</span><span><b>' + PROBE.sizeSol + ' SOL</b> → <b>' + (q.tokens != null ? Math.round(q.tokens).toLocaleString('en-US') : '?') + ' $' + esc(q.symbol) + '</b></span><span>price impact <b class="' + (q.pass ? 'ok' : 'bad') + '">' + q.impactPct.toFixed(2) + '%</b> vs ' + RB + '\'s cap ' + q.capPct + '% ' + (q.pass ? '<span class="ok">✓ would sign</span>' : '<span class="bad">✗ would skip</span>') + '</span><span>slippage ' + q.slipPct + '%</span>' + (q.route.length ? '<span>route ' + q.route.map(esc).join(' → ') + '</span>' : '') + '<span class="dim2">quoted ' + K.ago(Math.floor(PROBE.at / 1000)) + '</span>'; }

  // ---------------------------------------------------------------- verify a memo
  function verifyInit() { var f = $('#verify'); if (!f) return; f.addEventListener('submit', function (e) { e.preventDefault(); var t = $('#vMemo').value.trim(), o = $('#vOut'); if (!t) { o.className = 'vout'; o.textContent = 'Paste a memo first.'; return; } o.className = 'vout'; o.textContent = 'Checking…';
    K.get('verify', { t: t }).then(function (r) { o.className = 'vout ' + (r.ok ? 'ok' : 'bad'); o.textContent = (r.ok ? '✓ ' : '✗ ') + r.why + (r.op ? ' · ' + r.op + (r.kv && r.kv.mint ? ' · coin ' + K.short(r.kv.mint) : '') : ''); }, function (e2) { o.className = 'vout bad'; o.textContent = e2.message; }); }); }

  // ---------------------------------------------------------------- motion: the marquee speeds up with your scroll, sections light up as they arrive
  function marqueeMotion() { var mq = $('#mq'); if (!mq || K.REDUCED) return; mq.style.animation = 'none'; var x = 0, last = performance.now(), boost = 0, lastY = scrollY;
    (function f(now) { var dt = Math.min(64, now - last); last = now; var v = Math.abs(scrollY - lastY); lastY = scrollY; boost = Math.max(boost * 0.92, Math.min(14, v * 0.4)); x -= (0.045 + boost * 0.02) * dt; var half = mq.scrollWidth / 2; if (half > 0 && -x >= half) x += half; mq.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)'; requestAnimationFrame(f); })(last); }
  function arrivals() { if (K.REDUCED || !('IntersectionObserver' in window)) return; var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }); }, { threshold: 0.08 });
    $$('.sec').forEach(function (s) { io.observe(s); });
    var fio = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; fio.disconnect(); var b = $$('.fact b'); [[0, 0.30, 2], [1, 0.95, 2], [2, 70, 0]].forEach(function (q) { var el = b[q[0]]; if (!el) return; var target = parseFloat(el.textContent) || q[1], t0 = performance.now(); (function f(now) { var p = Math.min(1, (now - t0) / 1200), e2 = 1 - Math.pow(1 - p, 3); el.innerHTML = (target * e2).toFixed(q[2]) + '<small>%</small>'; if (p < 1) requestAnimationFrame(f); })(t0); }); }); }, { threshold: 0.4 }); var fx = $('.facts'); if (fx) fio.observe(fx); }

  // ---------------------------------------------------------------- go
  document.addEventListener('DOMContentLoaded', function () {
    K.smooth(); hero(); rails(); railNav(); hwmInit(); coin(); verifyInit(); marqueeMotion(); arrivals(); K.reveals(); K.tilt('.station, .fact, .coin-card, .payrules > div, .bot');
    pulse(); flow(); loadProbe(); setInterval(function () { if (!document.hidden) pulse(); }, 20000); setInterval(function () { if (!document.hidden) flow(); }, 120000); setInterval(function () { if (!document.hidden) loadProbe(); }, 90000); setInterval(function () { if (!document.hidden) K.get('stats').then(function (s) { slotBase = { slot: s.slot, t: Date.now() }; }, function () { }); }, 30000);
    K.get('stats').then(fillStats, function (e) { $('#sEngine').innerHTML = chip(null); $('#feeSvg').innerHTML = '<text x="20" y="130" style="fill:#a6a6b0">chain read failed: ' + esc(e.message) + '</text>'; });
    K.get('config').then(function (c) { CONF = c; bots(); radarTabs(); loadRadar(); setInterval(function () { if (!document.hidden) loadRadar(); }, 60000); setInterval(ageTick, 5000); }, function () { $('#bots').innerHTML = '<div class="empty">The engine is unreachable right now.</div>'; });
    anatomy(); feed(); setInterval(function () { if (!document.hidden) feed(); }, 30000);
    ['#vIn', '#mIn'].forEach(function (s) { $(s).addEventListener('input', calc); });
    if (ST) { addEventListener('load', function () { ST.refresh(); }); setTimeout(function () { ST.refresh(); }, 1500); }
  });
})();

/* CLANK core: data, formatting, the ASCII clanker renderer, the glyph field, reveals and the nav. Shared by every page. */
(function () {
  'use strict';
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches, MOBILE = matchMedia('(max-width: 720px)').matches;
  var BOTC = { cupsey: '#33c6ff', cented: '#a98bff', sharo: '#ff5a1f', duval: '#ff5ca8', decu: '#9cff3d', fleet: '#ededf0' };
  var ORDER = ['cupsey', 'cented', 'sharo', 'duval', 'decu'];
  var STEEL = { steel: '#e3e6ea', steelHi: '#f3f5f7', steelLo: '#c3c9d1', nut: '#8e959f', nutIn: '#6c737d', visor: '#131417' };

  // ---------------------------------------------------------------- data
  var API = '/api/clank';
  function get(a, q) { var u = API + '?a=' + a + (q ? '&' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&') : '');
    return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('error ' + r.status)); return j; }); }); }
  function post(a, b) { return fetch(API + '?a=' + a, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('error ' + r.status)); return j; }); }); }
  var once = {}; function shared(a, q) { var k = a + JSON.stringify(q || {}); return once[k] || (once[k] = get(a, q).catch(function (e) { delete once[k]; throw e; })); }

  // ---------------------------------------------------------------- formatting
  function usd(x, d) { if (x == null || !isFinite(x)) return '—'; var a = Math.abs(x); return (x < 0 ? '-' : '') + (a >= 1e9 ? '$' + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? '$' + (a / 1e6).toFixed(2) + 'M' : a >= 1e4 ? '$' + (a / 1e3).toFixed(1) + 'K' : a >= 100 ? '$' + Math.round(a).toLocaleString('en-US') : '$' + a.toFixed(d == null ? 2 : d)); }
  function sol(x, d) { if (x == null || !isFinite(x)) return '—'; return (+x).toFixed(d == null ? (Math.abs(x) >= 100 ? 1 : Math.abs(x) >= 1 ? 3 : 4) : d) + ' SOL'; }
  function pct(x, d) { if (x == null || !isFinite(x)) return '—'; return (x > 0 ? '+' : '') + x.toFixed(d == null ? 1 : d) + '%'; }
  function hrs(h) { if (h == null) return '—'; return h < 1 ? Math.max(1, Math.round(h * 60)) + 'm' : h < 48 ? h.toFixed(h < 10 ? 1 : 0) + 'h' : Math.round(h / 24) + 'd'; }
  function short(a, n) { a = String(a || ''); n = n || 4; return a.length > 2 * n + 1 ? a.slice(0, n) + '…' + a.slice(-n) : a; }
  function ago(t) { if (!t) return '—'; var s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? Math.round(s) + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago'; }
  function num(x) { return x == null ? '—' : Math.round(x).toLocaleString('en-US'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(t, cls) { var l = esc((t.symbol || '?').slice(0, 2)); if (t.icon && /^https:\/\//.test(t.icon)) return '<span class="' + (cls || 'ic') + '">' + l + '<img loading="lazy" alt="" src="/api/clank?a=img&u=' + encodeURIComponent(t.icon) + '"></span>'; return '<span class="' + (cls || 'ic') + '">' + l + '</span>'; }
  var solscan = function (k, kind) { return 'https://solscan.io/' + (kind || 'account') + '/' + k; };

  // ---------------------------------------------------------------- toast + copy
  var tEl; function toast(m) { if (!tEl) { tEl = document.createElement('div'); tEl.className = 'toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); } tEl.textContent = m; tEl.classList.add('on'); clearTimeout(tEl._t); tEl._t = setTimeout(function () { tEl.classList.remove('on'); }, 2200); }
  function copy(text, label) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast((label || 'Copied') + ' ✓'); }, function () { toast('Copy failed: select it by hand'); }); }
  document.addEventListener('error', function (e) { var t = e.target; if (!t || t.tagName !== 'IMG') return; var fb = t.getAttribute('data-fb'); if (fb && t.getAttribute('src') !== fb) { t.setAttribute('src', fb); return; } if (t.closest('.ic')) t.remove(); }, true);
  document.addEventListener('load', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('ic')) t.parentNode.classList.add('has'); }, true);
  document.addEventListener('click', function (e) { var c = e.target.closest('[data-copy]'); if (c) { e.preventDefault(); copy(c.getAttribute('data-copy'), c.getAttribute('data-copy-label')); } });

  // ---------------------------------------------------------------- the clanker head, drawn with canvas paths (same geometry as the brand art)
  function rr(x, y, w, h, r) { var c = this; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function head(c, cx, cy, s, o) { o = o || {}; var hw = s / 2, hh = s * 0.43, eye = o.eye || '#ffffff', bulb = o.bulb || '#ff5a1f', lx = (o.lx || 0) * s * 0.045, ly = (o.ly || 0) * s * 0.03, bl = o.blink || 0;
    c.save(); c.translate(cx, cy); if (o.tilt) c.rotate(o.tilt);
    c.save(); c.translate(0, -hh); c.rotate(-9 * Math.PI / 180); c.translate(0, hh); c.fillStyle = STEEL.nut; c.fillRect(-s * 0.035, -hh - s * 0.16, s * 0.07, s * 0.17); c.fillStyle = bulb; c.beginPath(); c.arc(0, -hh - s * 0.2, s * 0.07, 0, 7); c.fill(); c.restore();
    [-1, 1].forEach(function (k) { c.fillStyle = STEEL.nutIn; c.fillRect(k > 0 ? hw - s * 0.02 : -hw - s * 0.05, -s * 0.06, s * 0.07, s * 0.12); c.fillStyle = STEEL.nut; c.beginPath(); for (var i = 0; i < 6; i++) { var a = Math.PI / 6 + i * Math.PI / 3, X = k * (hw + s * 0.06) + s * 0.09 * Math.cos(a), Y = s * 0.09 * Math.sin(a); i ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.closePath(); c.fill(); c.fillStyle = STEEL.nutIn; c.beginPath(); c.arc(k * (hw + s * 0.06), 0, s * 0.036, 0, 7); c.fill(); });
    c.save(); rr.call(c, -hw, -hh, s, hh * 2, s * 0.17); c.clip(); c.fillStyle = STEEL.steel; c.fillRect(-hw, -hh, s, hh * 2); c.fillStyle = STEEL.steelHi; c.fillRect(-hw, -hh, s, s * 0.1); c.fillStyle = STEEL.steelLo; c.fillRect(hw - s * 0.12, -hh, s * 0.12, hh * 2); c.fillRect(-hw, hh - s * 0.07, s, s * 0.07); c.restore();
    c.fillStyle = STEEL.nutIn; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { c.beginPath(); c.arc(p[0] * (hw - s * 0.095), p[1] * (hh - s * 0.1), s * 0.03, 0, 7); c.fill(); });
    c.save(); c.translate(s * 0.2, -s * 0.31); c.rotate(-7 * Math.PI / 180); c.translate(-s * 0.2, s * 0.31); c.fillStyle = STEEL.steelLo; rr.call(c, s * 0.1, -s * 0.37, s * 0.2, s * 0.12, s * 0.018); c.fill(); c.restore();
    c.fillStyle = STEEL.visor; rr.call(c, -s * 0.34, -s * 0.2, s * 0.68, s * 0.33, s * 0.095); c.fill();
    c.fillStyle = eye; [-1, 1].forEach(function (k) { c.beginPath(); c.ellipse(k * s * 0.15 + lx, -s * 0.035 + ly, s * 0.08, Math.max(0.5, s * 0.08 * (1 - bl)), 0, 0, 7); c.fill(); });
    c.fillStyle = STEEL.nutIn; for (var i = -2; i <= 2; i++) { rr.call(c, i * s * 0.07 - s * 0.02, s * 0.18, s * 0.04, s * 0.12, s * 0.02); c.fill(); }
    c.restore(); }

  // ---------------------------------------------------------------- glyph renderer: draw a scene at one pixel per cell, read it back, print it as coloured ASCII
  var RAMP = ' .:-=+*%#@';
  function hash(i, j) { var h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function Glyphs(cv, o) { this.cv = cv; this.o = o; this.ctx = cv.getContext('2d'); this.off = document.createElement('canvas'); this.oc = this.off.getContext('2d', { willReadFrequently: true }); this.t0 = performance.now(); this.vis = true; this.resize(); }
  Glyphs.prototype.resize = function () { var o = this.o, w = this.cv.clientWidth || 300, h = this.cv.clientHeight || 150, dpr = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 2);
    this.w = w; this.h = h; this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var f = typeof o.fpx === 'function' ? o.fpx(w, h) : o.fpx || 10; this.fpx = f; this.cw = f * 0.6; this.ch = f * 1.02; this.cols = Math.ceil(w / this.cw); this.rows = Math.ceil(h / this.ch); this.off.width = this.cols; this.off.height = this.rows; };
  Glyphs.prototype.frame = function (now) { var o = this.o, t = (now - this.t0) / 1000, oc = this.oc, c = this.ctx, cols = this.cols, rows = this.rows, cw = this.cw, ch = this.ch;
    oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, cols, rows); oc.setTransform(1 / cw, 0, 0, 1 / ch, 0, 0); o.draw(oc, this.w, this.h, t);
    var d = oc.getImageData(0, 0, cols, rows).data; c.clearRect(0, 0, this.w, this.h); c.font = (o.weight || 700) + ' ' + this.fpx + 'px GeistMono, ui-monospace, monospace'; c.textBaseline = 'top';
    var asm = o.assemble ? Math.min(1, t / o.assemble) : 1, buckets = {}, churn = o.churn == null ? 0.012 : o.churn, tick = Math.floor(t * 9), gl = null;
    if (o.glitch && asm >= 1) { var ph = t % o.glitch; if (ph < 0.16) { var g0 = Math.floor(hash(Math.floor(t / o.glitch), 3) * rows * 0.8); gl = [g0, g0 + 1 + Math.floor(hash(Math.floor(t * 20), 5) * 4), (hash(Math.floor(t * 30), 9) - 0.5) * 6 | 0]; } }
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) { var k = (j * cols + i) * 4, a = d[k + 3] / 255; if (a < 0.32) continue;
      var R = d[k], G = d[k + 1], B = d[k + 2], L = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255, ch2, col;
      if (L < 0.12) { if ((i + j) % 3) continue; ch2 = '.'; col = '#2b2c31'; }
      else { var sat = Math.max(R, G, B) - Math.min(R, G, B); var lv = Math.min(RAMP.length - 1, 2 + Math.floor(L * (RAMP.length - 2))); if (churn && hash(i + tick, j) < churn) lv = Math.max(2, lv - 1 - (hash(j, i + tick) * 2 | 0));
        ch2 = sat > 70 ? '@' : RAMP[lv]; col = 'rgb(' + (R & 240) + ',' + (G & 240) + ',' + (B & 240) + ')'; }
      var x = i * cw, y = j * ch; if (gl && j >= gl[0] && j < gl[1]) x += gl[2] * cw; if (asm < 1) { var hsh = hash(i, j), p = Math.max(0, Math.min(1, (asm - hsh * 0.45) / 0.55)), e = 1 - Math.pow(1 - p, 3); if (p <= 0) continue; x += (hash(j, i) - 0.5) * this.w * 0.9 * (1 - e); y += (hsh - 0.5) * this.h * 0.9 * (1 - e) - 30 * (1 - e); }
      (buckets[col] || (buckets[col] = [])).push(x, y, ch2); }
    for (var cc in buckets) { var L2 = buckets[cc]; c.fillStyle = cc; for (var n = 0; n < L2.length; n += 3) c.fillText(L2[n + 2], L2[n], L2[n + 1]); }
    if (o.after) o.after(c, this.w, this.h, t); };
  // run a renderer at a capped frame rate, only while on screen and the tab is visible
  var LOOPS = [];
  function loop(r, fps) { var item = { r: r, fps: fps || 20, last: 0, vis: true }; LOOPS.push(item);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) { item.vis = e.isIntersecting; }); }, { rootMargin: '120px' }).observe(r.cv);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { r.resize(); if (REDUCED) r.frame(performance.now() + 9e6); }) : null; if (ro) ro.observe(r.cv);
    if (REDUCED) { r.o.assemble = 0; r.frame(performance.now() + 9e6); } return item; }
  function tickAll(now) { if (!document.hidden) for (var i = 0; i < LOOPS.length; i++) { var it = LOOPS[i]; if (!it.vis || REDUCED) continue; if (now - it.last >= 1000 / it.fps - 2) { it.last = now; try { it.r.frame(now); } catch (e) { } } } requestAnimationFrame(tickAll); }
  requestAnimationFrame(tickAll);

  // a living clanker: blinks, follows the pointer, pulses its antenna
  var pointer = { x: -9999, y: -9999, moved: 0 };
  addEventListener('pointermove', function (e) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.moved = performance.now(); }, { passive: true });
  function clanker(cv, o) { o = o || {}; var st = { lx: 0, ly: 0, blinkAt: 1.5 + Math.random() * 3, eye: o.eye || '#ffffff', bulb: o.bulb || '#ff5a1f' };
    var g = new Glyphs(cv, { fpx: o.fpx || function (w, h) { return Math.max(5, Math.min(w, h * 1.1) / (o.cells || 62)); }, assemble: o.assemble, churn: o.churn, weight: o.weight, glitch: o.glitch,
      draw: function (c, w, h, t) { var s = Math.min(w / 1.5, h / 1.32) * (o.scale || 0.95), cx = w / 2 + (o.dx || 0) * w, cy = h * 0.585 + Math.sin(t * 1.3 + (o.phase || 0)) * s * 0.012;
        if (o.follow !== false) { var r = cv.getBoundingClientRect(), tx = (pointer.x - (r.left + cx)) / (innerWidth * 0.5), ty = (pointer.y - (r.top + cy)) / (innerHeight * 0.5); if (performance.now() - pointer.moved > 4000) { tx = Math.sin(t * 0.5 + (o.phase || 0)) * 0.6; ty = Math.cos(t * 0.37) * 0.3; } st.lx += (Math.max(-1, Math.min(1, tx)) - st.lx) * 0.12; st.ly += (Math.max(-1, Math.min(1, ty)) - st.ly) * 0.12; }
        var bl = 0; if (t > st.blinkAt) { var p = (t - st.blinkAt) / 0.18; bl = p < 1 ? Math.sin(p * Math.PI) : 0; if (p >= 1) st.blinkAt = t + 2.2 + Math.random() * 4.5; }
        var pulse = (Math.sin(t * (o.busy ? 9 : 2.6)) + 1) / 2, bulb = pulse > 0.35 ? st.bulb : '#3b1a10';
        head(c, cx, cy, s, { eye: st.eye, bulb: bulb, lx: st.lx, ly: st.ly, blink: bl, tilt: o.tilt ? Math.sin(t * 0.8) * 0.03 : 0 }); } });
    g.set = function (eye, bulb) { st.eye = eye; st.bulb = bulb || eye; }; g.busy = function (b) { o.busy = b; };
    loop(g, o.fps || (MOBILE ? 16 : 22)); return g; }

  // the CLANK wordmark in glyphs, with a slow light sweep
  function wordmark(cv, text) { var g = new Glyphs(cv, { fpx: function (w) { return Math.max(6, w / 150); }, churn: 0.02,
    draw: function (c, w, h, t) { var fs = Math.min(h * 0.92, w / (text.length * 0.62)); c.font = '800 ' + fs + 'px GeistMono, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      var x0 = (Math.sin(t * 0.45) * 0.5 + 0.5) * w * 1.4 - w * 0.2, gr = c.createLinearGradient(x0 - w * 0.18, 0, x0 + w * 0.18, 0); gr.addColorStop(0, '#9a9aa3'); gr.addColorStop(0.5, '#ff5a1f'); gr.addColorStop(1, '#9a9aa3');
      c.fillStyle = gr; c.fillText(text, w / 2, h / 2 + fs * 0.04); } }); loop(g, 14); return g; }

  // ---------------------------------------------------------------- the background glyph field: sparse dots that thicken around the pointer
  function field() { var cv = document.getElementById('field'); if (!cv) return; var c = cv.getContext('2d'), W, H, dpr, cw, chh, cols, rows, f = MOBILE ? 12 : 13;
    function rs() { dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; c.setTransform(dpr, 0, 0, dpr, 0, 0); cw = f * 0.62; chh = f * 1.55; cols = Math.ceil(W / cw); rows = Math.ceil(H / chh); }
    rs(); addEventListener('resize', rs);
    var last = 0, sy = 0; function fr(now) { requestAnimationFrame(fr); if (document.hidden || now - last < 70) return; last = now; var t = now / 1000; sy = (window.scrollY || 0) * 0.15;
      // the glow follows a moving pointer and fades out a second after it stops, so it never parks on top of the content
      var idle = now - pointer.moved, fade = !pointer.moved ? 0 : Math.max(0, Math.min(1, 1 - (idle - 700) / 900));
      c.clearRect(0, 0, W, H); c.font = '500 ' + f + 'px GeistMono, monospace'; c.textBaseline = 'top'; var px = pointer.x, py = pointer.y, R = MOBILE || fade <= 0 ? 0 : 150 * fade;
      var off = Math.floor(sy / chh), fy = sy % chh;
      for (var j = 0; j < rows + 1; j++) { var jj = j + off; for (var i = 0; i < cols; i++) { var h0 = hash(i, jj), x = i * cw, y = j * chh - fy, dx = x - px, dy = y - py, d = Math.sqrt(dx * dx + dy * dy), near = R ? Math.max(0, 1 - d / R) : 0;
        if (h0 > 0.075 + near * 0.55) continue; var tw = hash(jj, i + Math.floor(t * 0.7 + h0 * 9)); var ch2 = near > 0.55 ? '+*#'[tw * 3 | 0] : near > 0.2 ? ':+'[tw * 2 | 0] : '.:'[tw > 0.82 ? 1 : 0];
        c.fillStyle = near > 0.5 ? 'rgba(255,90,31,' + (0.18 + near * 0.32) + ')' : 'rgba(255,255,255,' + (0.05 + near * 0.22 + (tw > 0.93 ? 0.06 : 0)) + ')'; c.fillText(ch2, x, y); } } }
    if (REDUCED) { last = -1e9; fr(performance.now()); } else requestAnimationFrame(fr); }

  // ---------------------------------------------------------------- text scramble (glyphs resolve into the real text)
  var GL = '!<>-_\\/[]{}=+*^?#%@01';
  function scramble(el, dur) { if (REDUCED || el._scr) return; el._scr = 1; var txt = el.textContent, n = txt.length, t0 = performance.now(); dur = dur || Math.min(1200, 400 + n * 18);
    (function f(now) { var p = Math.min(1, (now - t0) / dur), out = ''; for (var i = 0; i < n; i++) { var c = txt[i]; if (c === ' ' || c === '\n') { out += c; continue; } var at = (i / n) * 0.7; out += p >= at + 0.3 ? c : p >= at ? GL[(Math.random() * GL.length) | 0] : ' '; } el.textContent = out; if (p < 1) requestAnimationFrame(f); else { el.textContent = txt; el._scr = 0; } })(t0); }
  // count up to a number when it scrolls into view
  function countUp(el, to, fmt, dur) { if (REDUCED || !isFinite(to)) { el.textContent = fmt(to); return; } var t0 = performance.now(); dur = dur || 1100; (function f(now) { var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(to * e); if (p < 1) requestAnimationFrame(f); })(t0); }

  // ---------------------------------------------------------------- headings: each word rises into place (the real text is always there, nothing is replaced)
  function words(el) { if (!el || el._words) return el; el._words = 1; var i = 0, base = +el.getAttribute('data-delay') || 0;
    (function walk(node) { Array.prototype.slice.call(node.childNodes).forEach(function (n) { if (n.nodeType === 1) { if (n.tagName !== 'BR') walk(n); return; } if (n.nodeType !== 3 || !n.nodeValue.trim()) return;
      var f = document.createDocumentFragment(); n.nodeValue.split(/(\s+)/).forEach(function (p) { if (!p) return; if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(p)); return; } var w = document.createElement('span'); w.className = 'w'; w.style.transitionDelay = (base + Math.min(i++ * 45, 540)) + 'ms'; w.textContent = p; f.appendChild(w); }); n.parentNode.replaceChild(f, n); }); })(el);
    return el; }

  // ---------------------------------------------------------------- reveals: quick, early, and nothing can stay hidden
  function reveals(root) { var els = Array.prototype.slice.call((root || document).querySelectorAll('.rv:not(.vis), [data-words]:not(.vis)')); els.forEach(function (e) { if (e.hasAttribute('data-words')) words(e); e.classList.add('armed'); });
    var show = function (e) { e.classList.add('vis'); }; if (!('IntersectionObserver' in window) || REDUCED) { els.forEach(show); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.bottom < 0) { show(e.target); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -4% 0px', threshold: 0 });
    els.forEach(function (e) { io.observe(e); });
    // a jump (End key, an anchor, a restored scroll) can skip past elements: anything above the bottom of the screen is shown
    var sweep = function () { els = els.filter(function (e) { if (e.classList.contains('vis')) return false; if (e.getBoundingClientRect().top < innerHeight) { show(e); return false; } return true; }); };
    var q = 0; addEventListener('scroll', function () { if (q) return; q = 1; setTimeout(function () { q = 0; sweep(); }, 180); }, { passive: true }); setTimeout(sweep, 1200); }

  // ---------------------------------------------------------------- nav + smooth scroll
  function nav() { var n = document.querySelector('.nav'); if (!n) return; var f = function () { n.classList.toggle('solid', (window.scrollY || 0) > 20); }; f(); addEventListener('scroll', f, { passive: true });
    var b = document.querySelector('.burger'), m = document.querySelector('.menu'); if (b && m) { b.addEventListener('click', function () { var on = m.classList.toggle('on'); b.setAttribute('aria-expanded', on); b.textContent = on ? '×' : '≡'; }); m.addEventListener('click', function (e) { if (e.target.closest('a')) { m.classList.remove('on'); b.textContent = '≡'; } }); }
    var bar = document.querySelector('.progress'); if (bar) addEventListener('scroll', function () { var h = document.documentElement.scrollHeight - innerHeight; bar.style.width = (h > 0 ? (window.scrollY / h) * 100 : 0) + '%'; }, { passive: true }); }
  var lenis = null;
  function smooth() { if (REDUCED || !window.Lenis || MOBILE) return null; try { lenis = new window.Lenis({ duration: 1.1, smoothWheel: true, wheelMultiplier: 0.95 }); if (window.gsap && window.ScrollTrigger) { lenis.on('scroll', window.ScrollTrigger.update); window.gsap.ticker.add(function (t) { lenis.raf(t * 1000); }); window.gsap.ticker.lagSmoothing(0); } else { (function r(t) { lenis.raf(t); requestAnimationFrame(r); })(performance.now()); }
    document.addEventListener('click', function (e) { var a = e.target.closest('a[href^="#"]'); if (!a) return; var id = a.getAttribute('href'); if (id.length < 2) return; var el = document.querySelector(id); if (!el) return; e.preventDefault(); lenis.scrollTo(el, { offset: -70, duration: 1.3 }); history.replaceState(null, '', id); }); } catch (e) { lenis = null; } return lenis; }

  // ---------------------------------------------------------------- the glyph wipe: covers the screen in glyphs before a page change, uncovers it after
  function wipe(out, done) { if (REDUCED) { if (done) done(); return; } var cv = document.createElement('canvas'); cv.className = 'wipe'; document.body.appendChild(cv); var c = cv.getContext('2d'), W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); var f = 13, cw = f * 0.62, ch = f * 1.3, cols = Math.ceil(W / cw), rows = Math.ceil(H / ch), del = [], dur = out ? 420 : 520, t0 = performance.now();
    for (var i = 0; i < cols; i++) del.push(hash(i, 7) * 0.34 + Math.sin(i / cols * Math.PI) * 0.06);
    c.font = '700 ' + f + 'px GeistMono, monospace'; c.textBaseline = 'top';
    (function fr(now) { var p = Math.min(1, (now - t0) / dur); c.clearRect(0, 0, W, H);
      for (var i = 0; i < cols; i++) { var q = Math.max(0, Math.min(1, (p - del[i]) / 0.62)), e = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2, n = Math.round(rows * e), x = i * cw;
        if (out) { if (n <= 0) continue; c.fillStyle = '#09090a'; c.fillRect(x, 0, cw + 0.5, n * ch); for (var j = Math.max(0, n - 3); j < n; j++) { c.fillStyle = j === n - 1 ? '#ff5a1f' : 'rgba(237,237,240,' + (0.15 + (j - n + 3) * 0.2) + ')'; c.fillText(GL[(hash(i, j + (now / 60 | 0)) * GL.length) | 0], x, j * ch); } }
        else { var top = n; c.fillStyle = '#09090a'; c.fillRect(x, top * ch, cw + 0.5, H - top * ch); if (top < rows) { c.fillStyle = '#ff5a1f'; c.fillText(GL[(hash(i, top + (now / 60 | 0)) * GL.length) | 0], x, top * ch); for (var k = 1; k < 3 && top + k < rows; k++) { c.fillStyle = 'rgba(237,237,240,' + (0.5 - k * 0.15) + ')'; c.fillText(GL[(hash(i + k, top) * GL.length) | 0], x, (top + k) * ch); } } } }
      if (p < 1) requestAnimationFrame(fr); else if (out) { if (done) done(); setTimeout(function () { cv.remove(); }, 1500); } else cv.remove(); })(t0); }
  function wipeIn() { var on = false; try { on = sessionStorage.getItem('clank:wipe') === '1'; sessionStorage.removeItem('clank:wipe'); } catch (e) { } if (on) wipe(false); }
  function go(href) { try { sessionStorage.setItem('clank:wipe', '1'); } catch (e) { } wipe(true, function () { location.href = href; }); }
  document.addEventListener('click', function (e) { var a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (er) { return; } if (u.origin !== location.origin || /^\/(api|m)\b|\.(png|jpe?g|svg|zip|json)$/.test(u.pathname)) return; if (u.pathname === location.pathname && u.search === location.search) return;
    e.preventDefault(); go(u.href); });
  addEventListener('pageshow', function (e) { if (e.persisted) document.querySelectorAll('.wipe').forEach(function (w) { w.remove(); }); });
  // buttons: the label shuffles through glyphs for a moment on hover
  document.addEventListener('mouseover', function (e) { if (REDUCED || MOBILE) return; var b = e.target.closest('.btn'); if (!b || b._hv || (e.relatedTarget && b.contains(e.relatedTarget))) return; var tn = null; for (var i = 0; i < b.childNodes.length; i++) if (b.childNodes[i].nodeType === 3 && b.childNodes[i].nodeValue.trim()) { tn = b.childNodes[i]; break; } if (!tn) return;
    b._hv = 1; var txt = tn.nodeValue, n = txt.length, t0 = performance.now(); (function f(now) { var p = Math.min(1, (now - t0) / 320), o = ''; for (var k = 0; k < n; k++) { var ch2 = txt[k]; o += ch2 === ' ' || p > k / n * 0.6 + 0.4 ? ch2 : GL[(Math.random() * GL.length) | 0]; } tn.nodeValue = o; if (p < 1) requestAnimationFrame(f); else { tn.nodeValue = txt; setTimeout(function () { b._hv = 0; }, 200); } })(t0); });
  // cards lean toward the pointer a little
  function tilt(sel) { if (REDUCED || MOBILE || !matchMedia('(hover:hover)').matches) return; document.querySelectorAll(sel).forEach(function (el) { if (el._tilt) return; el._tilt = 1; el.classList.add('tilt');
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.classList.add('tilting'); el.style.transform = 'perspective(900px) rotateX(' + (-y * 5).toFixed(2) + 'deg) rotateY(' + (x * 6).toFixed(2) + 'deg) translateY(-2px)'; });
    el.addEventListener('pointerleave', function () { el.classList.remove('tilting'); el.style.transform = ''; }); }); }

  // engine status chip text
  function engineChip(en) { if (!en) return { cls: 'err', text: 'engine unreachable' }; if (!en.configured) return { cls: 'off', text: 'engine not switched on yet' }; if (!en.live) return { cls: 'off', text: 'keeper in dry mode' }; return { cls: 'live', text: 'keeper live' }; }

  window.CLANK = { REDUCED: REDUCED, MOBILE: MOBILE, BOTC: BOTC, ORDER: ORDER, get: get, post: post, shared: shared, usd: usd, sol: sol, pct: pct, hrs: hrs, short: short, ago: ago, num: num, esc: esc, icon: icon, solscan: solscan, toast: toast, copy: copy,
    head: head, Glyphs: Glyphs, loop: loop, wipe: wipe, go: go, tilt: tilt, clanker: clanker, wordmark: wordmark, field: field, scramble: scramble, words: words, countUp: countUp, reveals: reveals, nav: nav, smooth: smooth, engineChip: engineChip, hash: hash, get lenis() { return lenis; }, pointer: pointer };
  document.addEventListener('DOMContentLoaded', function () { nav(); field(); wipeIn(); });
})();

/* 404: a clanker that lost its signal. Its eyes are off and its antenna flickers. */
(function () { 'use strict'; var K = window.CLANK; document.addEventListener('DOMContentLoaded', function () { var cv = document.getElementById('lost'); if (!cv) return;
  K.loop(new K.Glyphs(cv, { fpx: function (w, h) { return Math.max(5, Math.min(w, h * 1.1) / 46); }, churn: 0.05, draw: function (c, w, h, t) { var s = Math.min(w / 1.5, h / 1.32) * 0.92, flick = Math.random() > 0.85;
    K.head(c, w / 2, h * 0.585 + Math.sin(t * 0.9) * 3, s, { eye: flick ? '#3a3a43' : '#2b2c31', bulb: flick ? '#ff5a1f' : '#3b1a10', tilt: Math.sin(t * 0.6) * 0.06 - 0.08 }); } }), 14); }); })();

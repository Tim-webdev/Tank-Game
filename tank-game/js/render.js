/* render.js - procedural art: tank sprites, desert ground, props and effects drawn on the canvas. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var TAU = Math.PI * 2;
  var SS = 2;                         // sprite supersampling factor

  TF.rng = function (seed) {          // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function vgrad(c, y0, y1, a, b) { var g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  var PALETTES = {
    player:  { hull: ['#dbe9f2', '#8ea8b8'], edge: '#46606f', tur: ['#6cc0ff', '#2272d8'], turEdge: '#134a96', wheel: '#38e6ff', wheelEdge: '#0b7a96', track: '#2c3640', barrel: '#33414d', accent: '#ffffff' },
    soldier: { hull: ['#ffd95c', '#b9791c'], edge: '#6b3f06', tur: ['#ffcf3a', '#a8650e'], turEdge: '#5e3604', wheel: '#e0a030', wheelEdge: '#6b3f06', track: '#3a2d1a', barrel: '#4a3a22', accent: '#fff3b0' },
    scout:   { hull: ['#fff29a', '#d9a62c'], edge: '#7a5410', tur: ['#ffe060', '#c88a1a'], turEdge: '#6b4408', wheel: '#f0c040', wheelEdge: '#7a5410', track: '#3a2d1a', barrel: '#4a3a22', accent: '#ffffff' },
    heavy:   { hull: ['#e49a4c', '#7c3d12'], edge: '#3e1c05', tur: ['#d4781f', '#6a2f0a'], turEdge: '#341503', wheel: '#b8651f', wheelEdge: '#3e1c05', track: '#2a1e14', barrel: '#2e2218', accent: '#ffd9a0' },
    giant:   { hull: ['#f2b447', '#8a4a10'], edge: '#3a1a02', tur: ['#ff9a2e', '#8f3d08'], turEdge: '#2e1202', wheel: '#c8741c', wheelEdge: '#3a1a02', track: '#241a10', barrel: '#2a1e14', accent: '#ffe2a8' },
    wreck:   { hull: ['#6a6e72', '#3c4044'], edge: '#232628', tur: ['#7a7e82', '#45494d'], turEdge: '#232628', wheel: '#55595c', wheelEdge: '#232628', track: '#2a2c2e', barrel: '#2a2c2e', accent: '#8a8e92' }
  };

  /* Draw one tank (facing +x) into two canvases: hull and turret. */
  function buildTank(key, scale, opts) {
    var P = PALETTES[key], L = 50 * scale, W = 38 * scale, u = SS;
    var hull = mk((L + 14) * u, (W + 14) * u), c = hull.getContext('2d');
    c.scale(u, u); c.translate((L + 14) / 2, (W + 14) / 2);
    // tracks
    c.fillStyle = P.track;
    rr(c, -L * 0.48, -W * 0.5, L * 0.96, W * 0.24, W * 0.1); c.fill();
    rr(c, -L * 0.48, W * 0.26, L * 0.96, W * 0.24, W * 0.1); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 1;
    for (var i = 0; i < 14; i++) {
      var tx = -L * 0.45 + i * (L * 0.9 / 13);
      c.beginPath(); c.moveTo(tx, -W * 0.5); c.lineTo(tx, -W * 0.26); c.moveTo(tx, W * 0.26); c.lineTo(tx, W * 0.5); c.stroke();
    }
    // wheels
    for (var s = -1; s <= 1; s += 2) for (var k = 0; k < 5; k++) {
      var wx = -L * 0.36 + k * L * 0.18, wy = s * W * 0.38, wr = W * 0.095;
      c.fillStyle = P.wheel; c.beginPath(); c.arc(wx, wy, wr, 0, TAU); c.fill();
      c.strokeStyle = P.wheelEdge; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(wx - wr * 0.25, wy - wr * 0.25, wr * 0.32, 0, TAU); c.fill();
    }
    // body
    c.fillStyle = vgrad(c, -W * 0.34, W * 0.34, P.hull[0], P.hull[1]);
    rr(c, -L * 0.43, -W * 0.33, L * 0.86, W * 0.66, W * 0.14); c.fill();
    c.strokeStyle = P.edge; c.lineWidth = 1.4; c.stroke();
    // sloped front plate + rear grille
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.beginPath(); c.moveTo(L * 0.43, -W * 0.28); c.lineTo(L * 0.22, -W * 0.28); c.lineTo(L * 0.22, W * 0.28); c.lineTo(L * 0.43, W * 0.28); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1;
    for (var g = 0; g < 4; g++) { c.beginPath(); c.moveTo(-L * 0.4 + g * L * 0.045, -W * 0.2); c.lineTo(-L * 0.4 + g * L * 0.045, W * 0.2); c.stroke(); }
    // side armour studs
    c.fillStyle = P.accent;
    for (var r = 0; r < 3; r++) { c.beginPath(); c.arc(-L * 0.05 + r * L * 0.13, -W * 0.27, W * 0.03, 0, TAU); c.arc(-L * 0.05 + r * L * 0.13, W * 0.27, W * 0.03, 0, TAU); c.fill(); }
    if (opts && opts.spikes) {                         // giant tank spikes
      c.fillStyle = '#3a2410';
      for (var sp = 0; sp < 7; sp++) {
        var sx = -L * 0.38 + sp * L * 0.13;
        c.beginPath(); c.moveTo(sx - 4, -W * 0.33); c.lineTo(sx, -W * 0.46); c.lineTo(sx + 4, -W * 0.33); c.fill();
        c.beginPath(); c.moveTo(sx - 4, W * 0.33); c.lineTo(sx, W * 0.46); c.lineTo(sx + 4, W * 0.33); c.fill();
      }
    }
    // turret (pivot at canvas centre)
    var TL = L * 0.66, TH = W * 0.74;
    var turret = mk(TL * 2 * u, TH * u), t = turret.getContext('2d');
    t.scale(u, u); t.translate(TL, TH / 2);
    var by = Math.max(2, W * 0.085);
    if (opts && opts.twin) {                            // side cannons
      t.fillStyle = P.barrel; rr(t, 0, -W * 0.2 - by * 0.6, TL * 0.82, by * 1.2, 2); t.fill();
      rr(t, 0, W * 0.2 - by * 0.6, TL * 0.82, by * 1.2, 2); t.fill();
    }
    t.fillStyle = P.barrel; rr(t, 0, -by, TL * 0.96, by * 2, 2); t.fill();
    t.fillStyle = 'rgba(255,255,255,0.18)'; t.fillRect(2, -by, TL * 0.9, by * 0.7);
    t.fillStyle = P.edge; rr(t, TL * 0.82, -by * 1.35, TL * 0.16, by * 2.7, 2); t.fill();      // muzzle brake
    t.fillStyle = vgrad(t, -W * 0.3, W * 0.3, P.tur[0], P.tur[1]);
    rr(t, -TL * 0.34, -W * 0.3, TL * 0.74, W * 0.6, W * 0.22); t.fill();
    t.strokeStyle = P.turEdge; t.lineWidth = 1.4; t.stroke();
    t.fillStyle = 'rgba(255,255,255,0.35)'; t.beginPath(); t.ellipse(-TL * 0.04, -W * 0.12, W * 0.18, W * 0.09, -0.3, 0, TAU); t.fill();
    t.fillStyle = P.turEdge; t.beginPath(); t.arc(-TL * 0.12, W * 0.04, W * 0.09, 0, TAU); t.fill();   // hatch
    t.fillStyle = P.accent; t.beginPath(); t.arc(-TL * 0.12, W * 0.04, W * 0.05, 0, TAU); t.fill();
    if (key !== 'wreck' && key !== 'player') {          // antenna
      t.strokeStyle = '#2a2018'; t.lineWidth = 1; t.beginPath(); t.moveTo(-TL * 0.3, -W * 0.2); t.lineTo(-TL * 0.62, -W * 0.34); t.stroke();
    }
    return { hull: hull, turret: turret, L: L, W: W };
  }

  var sprites = {};
  var Render = TF.Render = {
    sprites: sprites,

    /* Build all sprites; yields progress through cb so the loading bar is real. */
    buildSprites: function (cb, done) {
      var jobs = [
        ['player', 1, {}], ['soldier', 1, {}], ['scout', 0.8, {}], ['heavy', 1.3, {}],
        ['giant', 2.5, { spikes: true, twin: true }], ['wreck', 1, {}]
      ];
      var i = 0;
      (function next() {
        if (i >= jobs.length) { done(); return; }
        var j = jobs[i++];
        sprites[j[0]] = buildTank(j[0], j[1], j[2]);
        cb(i / jobs.length);
        setTimeout(next, 0);
      })();
    },

    /* ---------- ground ---------- */
    makeGround: function (level, decor, pads, buildings) {
      var W = TF.WORLD_W, H = TF.WORLD_H, f = 0.7, th = level.theme, R = TF.rng(level.seed * 977 + 5);
      var cv = mk(W * f, H * f), c = cv.getContext('2d');
      c.scale(f, f);
      c.fillStyle = rgba(th.sand, 1); c.fillRect(0, 0, W, H);
      var rg = c.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.7);
      rg.addColorStop(0, rgba(th.light, 0.35)); rg.addColorStop(1, 'rgba(0,0,0,0.18)');
      c.fillStyle = rg; c.fillRect(0, 0, W, H);
      // dune ridges
      c.lineCap = 'round';
      for (var i = 0; i < 150; i++) {
        var x = R() * W, y = R() * H, len = 220 + R() * 520, ang = -0.5 + R() * 1.0 + (R() < 0.5 ? 0 : Math.PI);
        var wd = 6 + R() * 22, bend = (R() - 0.5) * 200;
        var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
        var cx = (x + x2) / 2 + Math.cos(ang + 1.57) * bend, cy = (y + y2) / 2 + Math.sin(ang + 1.57) * bend;
        c.strokeStyle = rgba(th.ridge, 0.16 + R() * 0.22); c.lineWidth = wd;
        c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, x2, y2); c.stroke();
        c.strokeStyle = rgba(th.light, 0.2 + R() * 0.15); c.lineWidth = wd * 0.4;
        c.beginPath(); c.moveTo(x - wd * 0.5, y - wd * 0.4); c.quadraticCurveTo(cx - wd * 0.5, cy - wd * 0.4, x2 - wd * 0.5, y2 - wd * 0.4); c.stroke();
      }
      // grain
      for (i = 0; i < 2600; i++) {
        c.fillStyle = R() < 0.5 ? rgba(th.ridge, 0.18) : rgba(th.light, 0.2);
        c.fillRect(R() * W, R() * H, 2 + R() * 3, 2 + R() * 3);
      }
      // concrete under buildings
      buildings.forEach(function (b) {
        c.fillStyle = 'rgba(120,114,100,0.45)';
        var pad = 34, jx = 10;
        c.beginPath();
        c.moveTo(b.x - b.hw - pad, b.y - b.hh - pad + jx); c.lineTo(b.x + b.hw + pad - jx, b.y - b.hh - pad);
        c.lineTo(b.x + b.hw + pad, b.y + b.hh + pad - jx); c.lineTo(b.x - b.hw - pad + jx, b.y + b.hh + pad); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(60,56,48,0.35)'; c.lineWidth = 2;
        for (var k = 0; k < 6; k++) { c.beginPath(); var px = b.x + (R() - 0.5) * (b.hw + pad) * 2, py = b.y + (R() - 0.5) * (b.hh + pad) * 2; c.moveTo(px, py); c.lineTo(px + (R() - 0.5) * 50, py + (R() - 0.5) * 50); c.stroke(); }
      });
      // spawner pads
      pads.forEach(function (p) {
        c.fillStyle = 'rgba(40,34,26,0.45)'; c.beginPath(); c.arc(p.x, p.y, 58, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,200,60,0.55)'; c.lineWidth = 4; c.setLineDash([14, 10]); c.beginPath(); c.arc(p.x, p.y, 50, 0, TAU); c.stroke(); c.setLineDash([]);
      });
      // decor: dead trees, bones, stones
      decor.forEach(function (d) {
        c.save(); c.translate(d.x, d.y); c.rotate(d.a);
        if (d.t === 'tree') {
          c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 6; c.beginPath(); c.moveTo(4, 5); c.lineTo(4, -40); c.stroke();
          c.strokeStyle = '#6a4424'; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -42); c.moveTo(0, -18); c.lineTo(-18, -34); c.moveTo(0, -28); c.lineTo(15, -44); c.moveTo(-10, -26); c.lineTo(-16, -48); c.stroke();
        } else if (d.t === 'bones') {
          c.strokeStyle = '#e8e0cc'; c.lineWidth = 3; c.beginPath(); c.moveTo(-40, 0); c.lineTo(40, 0); c.stroke();
          c.lineWidth = 2; for (var b = -30; b <= 30; b += 10) { c.beginPath(); c.moveTo(b, -14); c.quadraticCurveTo(b + 4, 0, b, 14); c.stroke(); }
        } else {
          c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(3, 4, d.s, d.s * 0.7, 0, 0, TAU); c.fill();
          c.fillStyle = rgba(th.rock, 1); c.beginPath(); c.ellipse(0, 0, d.s, d.s * 0.7, 0, 0, TAU); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.2)'; c.beginPath(); c.ellipse(-d.s * 0.2, -d.s * 0.2, d.s * 0.5, d.s * 0.3, 0, 0, TAU); c.fill();
        }
        c.restore();
      });
      // cliff border
      var M = TF.WORLD_MARGIN, rk = th.rock;
      function cliffPoly(px, py, sz) {
        var n = 7, pts = [];
        for (var q = 0; q < n; q++) { var a = q / n * TAU + R() * 0.4, rd = sz * (0.7 + R() * 0.5); pts.push([px + Math.cos(a) * rd, py + Math.sin(a) * rd]); }
        c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); pts.forEach(function (p, j) { j ? c.lineTo(p[0] + 6, p[1] + 8) : c.moveTo(p[0] + 6, p[1] + 8); }); c.fill();
        var sh = 0.55 + R() * 0.35;
        c.fillStyle = 'rgb(' + Math.floor(rk[0] * sh) + ',' + Math.floor(rk[1] * sh) + ',' + Math.floor(rk[2] * sh) + ')';
        c.beginPath(); pts.forEach(function (p, j) { j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); c.lineTo(pts[1][0], pts[1][1]); c.lineTo(px, py); c.fill();
        c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.moveTo(pts[3][0], pts[3][1]); c.lineTo(pts[4][0], pts[4][1]); c.lineTo(px, py); c.fill();
      }
      var bg = 'rgb(' + Math.floor(rk[0] * 0.42) + ',' + Math.floor(rk[1] * 0.42) + ',' + Math.floor(rk[2] * 0.42) + ')';
      c.fillStyle = bg; c.fillRect(0, 0, W, M * 0.7); c.fillRect(0, H - M * 0.7, W, M * 0.7); c.fillRect(0, 0, M * 0.7, H); c.fillRect(W - M * 0.7, 0, M * 0.7, H);
      for (var gx = -20; gx < W + 40; gx += 46) { cliffPoly(gx, 14 + R() * 30, 62 + R() * 26); cliffPoly(gx + 20, H - 14 - R() * 30, 62 + R() * 26); }
      for (var gy = -20; gy < H + 40; gy += 46) { cliffPoly(14 + R() * 30, gy, 62 + R() * 26); cliffPoly(W - 14 - R() * 30, gy + 20, 62 + R() * 26); }
      for (i = 0; i < 26; i++) { cliffPoly(R() * W, R() < 0.5 ? 20 + R() * 40 : H - 20 - R() * 40, 36 + R() * 24); }
      return cv;
    },

    /* ---------- props ---------- */
    drawRock: function (c, o) {
      var th = o.rock, pts = o.pts;
      c.fillStyle = 'rgba(0,0,0,0.24)'; c.beginPath();
      for (var i = 0; i < pts.length; i++) { var px = o.x + 9 + Math.cos(pts[i][0]) * o.r * pts[i][1], py = o.y + 12 + Math.sin(pts[i][0]) * o.r * pts[i][1]; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.fill();
      c.fillStyle = 'rgb(' + (th[0] * 0.7 | 0) + ',' + (th[1] * 0.7 | 0) + ',' + (th[2] * 0.7 | 0) + ')'; c.beginPath();
      for (i = 0; i < pts.length; i++) { px = o.x + Math.cos(pts[i][0]) * o.r * pts[i][1]; py = o.y + Math.sin(pts[i][0]) * o.r * pts[i][1]; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.fill();
      c.fillStyle = 'rgb(' + Math.min(255, th[0] * 1.05 | 0) + ',' + Math.min(255, th[1] * 1.05 | 0) + ',' + Math.min(255, th[2] * 1.05 | 0) + ')'; c.beginPath();
      for (i = 0; i < pts.length; i++) { px = o.x - o.r * 0.12 + Math.cos(pts[i][0]) * o.r * pts[i][1] * 0.62; py = o.y - o.r * 0.14 + Math.sin(pts[i][0]) * o.r * pts[i][1] * 0.62; i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.ellipse(o.x - o.r * 0.25, o.y - o.r * 0.3, o.r * 0.28, o.r * 0.14, -0.5, 0, TAU); c.fill();
    },
    drawBuilding: function (c, o) {
      var x = o.x - o.hw, y = o.y - o.hh, w = o.hw * 2, h = o.hh * 2;
      c.fillStyle = 'rgba(0,0,0,0.26)'; rr(c, x + 12, y + 14, w, h, 10); c.fill();
      if (o.btype === 'hut') {
        c.fillStyle = vgrad(c, y, y + h, '#8e9088', '#5d5f5a'); rr(c, x, y, w, h, Math.min(w, h) * 0.32); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.16)'; rr(c, x + 5, y + 5, w - 10, h * 0.32, 12); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2;
        var long = w > h;
        for (var i = 1; i < 9; i++) { c.beginPath(); if (long) { c.moveTo(x + w * i / 9, y + 4); c.lineTo(x + w * i / 9, y + h - 4); } else { c.moveTo(x + 4, y + h * i / 9); c.lineTo(x + w - 4, y + h * i / 9); } c.stroke(); }
      } else {
        c.fillStyle = vgrad(c, y, y + h, '#aaa597', '#7d786b'); rr(c, x, y, w, h, 6); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#8e897c'; rr(c, x + 8, y + 8, w - 16, h - 16, 4); c.fill();
        c.fillStyle = '#6d695d'; c.fillRect(x + w * 0.62, y + 14, 26, 22); c.fillRect(x + w * 0.62, y + h - 38, 26, 22);
        c.strokeStyle = '#4d4a42'; c.lineWidth = 1.5; c.beginPath(); c.arc(x + w * 0.62 + 13, y + 25, 8, 0, TAU); c.stroke();
        c.fillStyle = '#c5c2b6'; c.beginPath(); c.arc(x + w * 0.28, y + h * 0.5, Math.min(w, h) * 0.2, 0, TAU); c.fill();
        c.strokeStyle = '#6d695d'; c.beginPath(); c.arc(x + w * 0.28, y + h * 0.5, Math.min(w, h) * 0.2, 0, TAU); c.stroke();
        c.fillStyle = '#2c3a44'; c.fillRect(x + 6, y + h - 6, 24, 5);
      }
    },
    drawCrate: function (c, o) {
      var s = o.r * 0.95;
      c.save(); c.translate(o.x, o.y);
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.save(); c.rotate(o.rot); c.fillRect(-s + 7, -s + 9, s * 2, s * 2); c.restore();
      c.rotate(o.rot);
      c.fillStyle = '#9fb2c6'; rr(c, -s, -s + 4, s * 2, s * 2, 3); c.fill();
      var shade = o.flash > 0 ? '#ffd9d9' : '#ffffff';
      c.fillStyle = vgrad(c, -s, s, shade, '#dfe8f2'); rr(c, -s, -s, s * 2, s * 2 - 3, 3); c.fill();
      c.strokeStyle = 'rgba(80,100,130,0.45)'; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = 'rgba(80,100,130,0.25)'; c.beginPath(); c.moveTo(-s * 0.7, -s * 0.7); c.lineTo(s * 0.7, s * 0.55); c.moveTo(s * 0.7, -s * 0.7); c.lineTo(-s * 0.7, s * 0.55); c.stroke();
      if (o.hp < o.maxHp) { c.strokeStyle = 'rgba(40,50,70,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-s * 0.3, -s); c.lineTo(-s * 0.05, -s * 0.2); c.lineTo(-s * 0.4, s * 0.3); c.stroke(); }
      c.restore();
    },
    drawBarrel: function (c, o) {
      var r = o.r;
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(o.x + 5, o.y + 7, r, r * 0.9, 0, 0, TAU); c.fill();
      var g = c.createRadialGradient(o.x - r * 0.3, o.y - r * 0.3, 2, o.x, o.y, r);
      g.addColorStop(0, o.flash > 0 ? '#fff' : '#e65a4a'); g.addColorStop(1, '#8e2318');
      c.fillStyle = g; c.beginPath(); c.arc(o.x, o.y, r, 0, TAU); c.fill();
      c.strokeStyle = '#4a0f08'; c.lineWidth = 1.5; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(o.x, o.y, r * 0.62, 0, TAU); c.stroke();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(o.x, o.y, r * 0.22, 0, TAU); c.fill();
    },
    drawPalmTrunk: function (c, o) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(o.x + 10, o.y + 12, 26, 12, 0.5, 0, TAU); c.fill();
      c.fillStyle = '#6e4a28'; c.beginPath(); c.arc(o.x, o.y, o.r, 0, TAU); c.fill();
      c.strokeStyle = '#3e2810'; c.lineWidth = 1.5; c.stroke();
    },
    drawPalmCanopy: function (c, o, time) {
      c.save(); c.translate(o.x, o.y - 6);
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * TAU + o.seed + Math.sin(time * 1.2 + o.seed + i) * 0.05;
        c.save(); c.rotate(a);
        c.fillStyle = i % 2 ? '#3f9a3f' : '#52b04a';
        c.beginPath(); c.moveTo(4, 0); c.quadraticCurveTo(30, -17, 58, 2); c.quadraticCurveTo(30, 12, 4, 0); c.fill();
        c.strokeStyle = 'rgba(20,70,20,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(4, 0); c.lineTo(54, 1); c.stroke();
        c.restore();
      }
      c.fillStyle = '#7a5230'; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill();
      c.restore();
    },
    drawPad: function (c, p, time, active) {
      var pulse = 0.5 + 0.5 * Math.sin(time * 3 + p.x);
      c.strokeStyle = 'rgba(255,210,70,' + (0.25 + 0.3 * pulse + (active ? 0.4 : 0)) + ')';
      c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, 30 + pulse * 5 + (active ? 14 : 0), 0, TAU); c.stroke();
    },

    /* ---------- tanks ---------- */
    drawTankShadow: function (c, t) {
      var S = sprites[t.sprite]; if (!S) return;
      c.save(); c.translate(t.x + 8 * t.scale, t.y + 11 * t.scale); c.rotate(t.bodyA);
      c.fillStyle = 'rgba(0,0,0,0.26)'; rr(c, -S.L * 0.48, -S.W * 0.5, S.L * 0.96, S.W, S.W * 0.2); c.fill();
      c.restore();
    },
    drawTank: function (c, t, time) {
      var S = sprites[t.sprite]; if (!S) return;
      var sc = t.spawnT > 0 ? 1 - t.spawnT / 0.6 : 1;
      c.save(); c.translate(t.x, t.y); if (sc < 1) c.scale(0.4 + 0.6 * sc, 0.4 + 0.6 * sc);
      c.globalAlpha = sc < 1 ? 0.3 + 0.7 * sc : 1;
      c.save(); c.rotate(t.bodyA);
      c.drawImage(S.hull, -S.hull.width / 2 / SS, -S.hull.height / 2 / SS, S.hull.width / SS, S.hull.height / SS);
      if (t.flash > 0) { c.globalAlpha = Math.min(0.7, t.flash * 4); c.fillStyle = '#fff'; rr(c, -S.L * 0.45, -S.W * 0.5, S.L * 0.9, S.W, S.W * 0.15); c.fill(); c.globalAlpha = 1; }
      c.restore();
      c.save(); c.rotate(t.turretA); c.translate(-t.recoil, 0);
      c.drawImage(S.turret, -S.turret.width / 2 / SS, -S.turret.height / 2 / SS, S.turret.width / SS, S.turret.height / SS);
      if (t.flash > 0) { c.globalAlpha = Math.min(0.6, t.flash * 4); c.fillStyle = '#fff'; rr(c, -S.L * 0.2, -S.W * 0.28, S.L * 0.46, S.W * 0.56, S.W * 0.2); c.fill(); }
      c.restore();
      if (t.telegraph > 0) {                                  // boss charge warning
        c.globalAlpha = 0.35 + 0.35 * Math.sin(time * 30); c.strokeStyle = '#ff3b30'; c.lineWidth = 5;
        c.beginPath(); c.arc(0, 0, t.r + 10, 0, TAU); c.stroke();
      }
      c.restore();
      if (t.shield > 0) {
        c.save(); c.globalAlpha = (t.shield < 2 ? 0.3 + 0.3 * Math.sin(time * 20) : 0.55);
        c.strokeStyle = '#6fe0ff'; c.lineWidth = 3; c.fillStyle = 'rgba(80,200,255,0.18)';
        c.beginPath(); c.arc(t.x, t.y, t.r + 9, 0, TAU); c.fill(); c.stroke(); c.restore();
      }
    },
    drawWreck: function (c, w) {
      var S = sprites.wreck; if (!S) return;
      c.save(); c.translate(w.x, w.y); c.scale(w.s, w.s); c.globalAlpha = 0.9;
      c.save(); c.rotate(w.a);
      c.drawImage(S.hull, -S.hull.width / 2 / SS, -S.hull.height / 2 / SS, S.hull.width / SS, S.hull.height / SS);
      c.restore(); c.save(); c.translate(w.tx * w.s, w.ty * w.s); c.rotate(w.ta);
      c.drawImage(S.turret, -S.turret.width / 2 / SS, -S.turret.height / 2 / SS, S.turret.width / SS, S.turret.height / SS);
      c.restore(); c.restore();
    },
    drawHealthBar: function (c, t) {
      var w = Math.max(34, t.r * 2), h = 5, x = t.x - w / 2, y = t.y - t.r - 18 - (t.scale > 2 ? 14 : 0), f = Math.max(0, t.hp / t.maxHp);
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
      c.fillStyle = f > 0.5 ? '#5df28a' : (f > 0.25 ? '#ffd23f' : '#ff4d3d'); c.fillRect(x, y, w * f, h);
    },

    /* ---------- bullets / pickups / particles ---------- */
    drawBullet: function (c, b) {
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, tx = b.x - b.vx / sp * (b.big ? 22 : 15), ty = b.y - b.vy / sp * (b.big ? 22 : 15);
      c.lineCap = 'round';
      c.strokeStyle = b.team === 0 ? 'rgba(90,200,255,0.35)' : 'rgba(255,120,40,0.35)'; c.lineWidth = b.r * 3.4;
      c.beginPath(); c.moveTo(tx, ty); c.lineTo(b.x, b.y); c.stroke();
      c.strokeStyle = b.team === 0 ? '#d8f6ff' : '#ffd36a'; c.lineWidth = b.r * 1.7;
      c.beginPath(); c.moveTo(tx, ty); c.lineTo(b.x, b.y); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, b.r * 0.8, 0, TAU); c.fill();
    },
    drawPickup: function (c, p, time) {
      var bob = Math.sin(time * 4 + p.x) * 3, col = TF.PICKUPS[p.type].color, y = p.y + bob;
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x + 3, p.y + 14, 12, 5, 0, 0, TAU); c.fill();
      c.fillStyle = col; c.globalAlpha = 0.25 + 0.15 * Math.sin(time * 6); c.beginPath(); c.arc(p.x, y, 24, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.fillStyle = '#1b2430'; c.beginPath(); c.arc(p.x, y, 15, 0, TAU); c.fill();
      c.strokeStyle = col; c.lineWidth = 3; c.stroke();
      c.fillStyle = col; c.strokeStyle = col;
      if (p.type === 'repair') { c.fillRect(p.x - 3, y - 8, 6, 16); c.fillRect(p.x - 8, y - 3, 16, 6); }
      else if (p.type === 'rapid') { c.beginPath(); c.moveTo(p.x + 2, y - 9); c.lineTo(p.x - 6, y + 2); c.lineTo(p.x, y + 2); c.lineTo(p.x - 2, y + 9); c.lineTo(p.x + 6, y - 2); c.lineTo(p.x, y - 2); c.closePath(); c.fill(); }
      else { c.lineWidth = 2.5; c.beginPath(); c.moveTo(p.x, y - 9); c.lineTo(p.x + 8, y - 5); c.lineTo(p.x + 6, y + 4); c.lineTo(p.x, y + 9); c.lineTo(p.x - 6, y + 4); c.lineTo(p.x - 8, y - 5); c.closePath(); c.stroke(); }
    },
    drawParticles: function (c, list, n) {
      for (var i = 0; i < n; i++) {
        var p = list[i]; if (!p.alive) continue;
        var k = p.life / p.max;           // 1 -> 0
        switch (p.type) {
          case 'smoke':
            c.globalAlpha = Math.min(0.55, k * 0.7); c.fillStyle = p.color;
            c.beginPath(); c.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, TAU); c.fill(); break;
          case 'fire':
            c.globalAlpha = Math.min(1, k * 1.4); c.fillStyle = k > 0.6 ? '#fff2a8' : (k > 0.3 ? '#ffa826' : '#e8452a');
            c.beginPath(); c.arc(p.x, p.y, p.size * (0.5 + k * 0.7), 0, TAU); c.fill(); break;
          case 'spark':
            c.globalAlpha = k; c.strokeStyle = p.color; c.lineWidth = 2; c.lineCap = 'round';
            c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); c.stroke(); break;
          case 'ring':
            c.globalAlpha = k * 0.8; c.strokeStyle = p.color; c.lineWidth = 3 + 6 * k;
            c.beginPath(); c.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, TAU); c.stroke(); break;
          case 'flash':
            c.globalAlpha = k * 0.85; c.fillStyle = '#fff6c8';
            c.beginPath(); c.arc(p.x, p.y, p.size * (0.4 + (1 - k) * 0.8), 0, TAU); c.fill(); break;
          case 'dust':
            c.globalAlpha = k * 0.35; c.fillStyle = p.color;
            c.beginPath(); c.arc(p.x, p.y, p.size + (1 - k) * p.grow, 0, TAU); c.fill(); break;
          case 'debris':
            c.globalAlpha = Math.min(1, k * 2); c.fillStyle = p.color;
            c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.8); c.restore(); break;
        }
      }
      c.globalAlpha = 1;
    }
  };
})(window.TF);

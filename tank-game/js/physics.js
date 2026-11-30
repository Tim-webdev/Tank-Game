/* physics.js - math helpers, collision tests and a spatial hash for static obstacles. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var TAU = Math.PI * 2;

  var Physics = TF.Physics = {
    TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    normAngle: function (a) { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; },
    angleDiff: function (from, to) { return Physics.normAngle(to - from); },
    turnToward: function (cur, target, maxStep) {
      var d = Physics.normAngle(target - cur);
      if (Math.abs(d) <= maxStep) return target;
      return cur + (d > 0 ? maxStep : -maxStep);
    },
    dist2: function (ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; },

    /* push circle c ({x,y,r}) out of a circle obstacle; returns penetration depth (0 = none) */
    pushOutCircle: function (c, ox, oy, or) {
      var dx = c.x - ox, dy = c.y - oy, min = c.r + or, d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return 0;
      var d = Math.sqrt(d2);
      if (d < 0.0001) { dx = 1; dy = 0; d = 1; }
      var pen = min - d;
      c.x += dx / d * pen; c.y += dy / d * pen;
      return pen;
    },
    /* push circle out of an axis-aligned rect given by centre + half extents */
    pushOutRect: function (c, rx, ry, hw, hh) {
      var nx = Physics.clamp(c.x, rx - hw, rx + hw), ny = Physics.clamp(c.y, ry - hh, ry + hh);
      var dx = c.x - nx, dy = c.y - ny, d2 = dx * dx + dy * dy;
      if (d2 >= c.r * c.r) return 0;
      if (d2 > 0.0001) {
        var d = Math.sqrt(d2), pen = c.r - d;
        c.x += dx / d * pen; c.y += dy / d * pen;
        return pen;
      }
      // centre inside the rect: push out along the shallowest axis
      var px = hw - Math.abs(c.x - rx), py = hh - Math.abs(c.y - ry);
      if (px < py) { c.x += (c.x < rx ? -1 : 1) * (px + c.r); return px + c.r; }
      c.y += (c.y < ry ? -1 : 1) * (py + c.r); return py + c.r;
    },

    /* segment (x1,y1)->(x2,y2) vs circle: returns t in [0,1] of first hit or -1 */
    segCircle: function (x1, y1, x2, y2, cx, cy, r) {
      var dx = x2 - x1, dy = y2 - y1, fx = x1 - cx, fy = y1 - cy;
      var a = dx * dx + dy * dy;
      var c = fx * fx + fy * fy - r * r;
      if (c <= 0) return 0;                       // starts inside
      if (a < 1e-9) return -1;
      var b = 2 * (fx * dx + fy * dy);
      var disc = b * b - 4 * a * c;
      if (disc < 0) return -1;
      var t = (-b - Math.sqrt(disc)) / (2 * a);
      return (t >= 0 && t <= 1) ? t : -1;
    },
    /* segment vs AABB (centre + half extents), slab method */
    segRect: function (x1, y1, x2, y2, rx, ry, hw, hh) {
      var dx = x2 - x1, dy = y2 - y1, tmin = 0, tmax = 1;
      var lo = rx - hw, hi = rx + hw;
      if (Math.abs(dx) < 1e-9) { if (x1 < lo || x1 > hi) return -1; }
      else {
        var t1 = (lo - x1) / dx, t2 = (hi - x1) / dx;
        if (t1 > t2) { var s = t1; t1 = t2; t2 = s; }
        if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return -1;
      }
      lo = ry - hh; hi = ry + hh;
      if (Math.abs(dy) < 1e-9) { if (y1 < lo || y1 > hi) return -1; }
      else {
        var u1 = (lo - y1) / dy, u2 = (hi - y1) / dy;
        if (u1 > u2) { var q = u1; u1 = u2; u2 = q; }
        if (u1 > tmin) tmin = u1; if (u2 < tmax) tmax = u2;
        if (tmin > tmax) return -1;
      }
      return tmin;
    },

    /* Uniform-grid spatial hash for static obstacles. Items: {x,y,r | hw,hh, alive}. */
    Grid: function (w, h, cell) {
      this.cell = cell; this.cols = Math.ceil(w / cell) + 1; this.rows = Math.ceil(h / cell) + 1;
      this.cells = new Array(this.cols * this.rows);
      for (var i = 0; i < this.cells.length; i++) this.cells[i] = [];
      this.stamp = 0;
    }
  };

  var G = Physics.Grid.prototype;
  function ext(o) { return o.shape === 'r' ? [o.hw, o.hh] : [o.r, o.r]; }
  G.insert = function (o) {
    var e = ext(o), c = this.cell;
    var x0 = Math.max(0, Math.floor((o.x - e[0]) / c)), x1 = Math.min(this.cols - 1, Math.floor((o.x + e[0]) / c));
    var y0 = Math.max(0, Math.floor((o.y - e[1]) / c)), y1 = Math.min(this.rows - 1, Math.floor((o.y + e[1]) / c));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) this.cells[y * this.cols + x].push(o);
  };
  /* collect unique alive items overlapping the box into out[] */
  G.query = function (minX, minY, maxX, maxY, out) {
    out.length = 0;
    var c = this.cell, st = ++this.stamp;
    var x0 = Math.max(0, Math.floor(minX / c)), x1 = Math.min(this.cols - 1, Math.floor(maxX / c));
    var y0 = Math.max(0, Math.floor(minY / c)), y1 = Math.min(this.rows - 1, Math.floor(maxY / c));
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var cell = this.cells[y * this.cols + x];
      for (var i = 0; i < cell.length; i++) {
        var o = cell[i];
        if (o.alive && o._q !== st) { o._q = st; out.push(o); }
      }
    }
    return out;
  };
  /* first obstacle hit by a segment: returns {o, t} or null. skip: optional predicate */
  var tmp = [];
  G.raycast = function (x1, y1, x2, y2, pad, skip) {
    this.query(Math.min(x1, x2) - pad, Math.min(y1, y2) - pad, Math.max(x1, x2) + pad, Math.max(y1, y2) + pad, tmp);
    var best = null, bt = 2;
    for (var i = 0; i < tmp.length; i++) {
      var o = tmp[i];
      if (skip && skip(o)) continue;
      var t = o.shape === 'r'
        ? Physics.segRect(x1, y1, x2, y2, o.x, o.y, o.hw + pad, o.hh + pad)
        : Physics.segCircle(x1, y1, x2, y2, o.x, o.y, o.r + pad);
      if (t >= 0 && t < bt) { bt = t; best = o; }
    }
    return best ? { o: best, t: bt } : null;
  };
})(window.TF);

/* game.js - world, battle simulation, rendering loop pieces, effects and rules. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var P = TF.Physics, R = null, TAU = Math.PI * 2;
  var BOUND = 82;                    // playable inset from the world edge
  var MAX_PARTICLES = 700;

  function Game(canvas) {
    R = TF.Render;
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.view = { w: 800, h: 600, scale: 1, dpr: 1 };
    this.cam = { x: 0, y: 0 };
    this.time = 0; this.state = 'idle'; this.mode = 'attract';
    this.player = new TF.Player();
    this.enemies = []; this.bullets = []; this.bulletPool = []; this.pickups = [];
    this.obstacles = []; this.grid = null; this.spawners = []; this.decor = [];
    this.particles = []; this.pIdx = 0;
    for (var i = 0; i < MAX_PARTICLES; i++) this.particles.push({ alive: false });
    this.wrecks = []; this.marks = []; this.texts = [];
    this.ground = null; this.level = null;
    this.shakeAmt = 0; this.fx = 1; this.quality = 'auto'; this.dprCap = 1.5;
    this.fps = 60; this.lowFpsT = 0; this.fxCooldown = 0;
    this.input = { move: { x: 0, y: 0 }, aim: null, firing: false, assist: true, autoAim: false };
    this.hooks = { onCountdown: function () {}, onEnd: function () {}, onHit: function () {}, onBoss: function () {} };
    this.stats = null; this.allies = []; this.respawns = []; this.tmp = []; this.slowT = 0;
    this.settings = { showFps: false, aimAssist: true };
  }
  TF.Game = Game;

  /* ------------------------------------------------------------------ view */
  Game.prototype.setQuality = function (q) {
    this.quality = q;
    this.dprCap = q === 'low' ? 1 : (q === 'high' ? 2 : 1.5);
    this.fx = q === 'low' ? 0.4 : (q === 'high' ? 1 : 0.75);
    this.resize(this.view.w, this.view.h);
  };
  Game.prototype.resize = function (w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    this.view.w = w; this.view.h = h; this.view.dpr = dpr;
    this.view.scale = P.clamp(Math.min(w, h) / 560, 0.5, 1.7);
    this.canvas.width = Math.max(1, Math.round(w * dpr)); this.canvas.height = Math.max(1, Math.round(h * dpr));
  };

  /* ------------------------------------------------------------------ world building */
  Game.prototype.buildWorld = function (level) {
    var W = TF.WORLD_W, H = TF.WORLD_H, rnd = TF.rng(level.seed);
    this.level = level; this.obstacles = []; this.decor = []; this.spawners = [];
    this.grid = new P.Grid(W, H, 120);
    this.enemies = []; this.bullets = []; this.pickups = []; this.wrecks = []; this.marks = []; this.texts = [];
    this.respawns = []; this.allies = [];
    for (var i = 0; i < this.particles.length; i++) this.particles[i].alive = false;
    var self = this, buildings = [], placed = [];
    var start = { x: W / 2, y: H - 240 };
    this.playerStart = start; this.bossStart = { x: W / 2, y: 260 };

    var pads = [[250, 250], [W - 250, 250], [W / 2, 220], [240, H / 2 - 40], [W - 240, H / 2 - 40], [260, H - 260], [W - 260, H - 260]];
    pads.forEach(function (p) { self.spawners.push({ x: p[0], y: p[1], t: 0, glow: 0 }); });

    function add(o) { o.alive = true; o._q = 0; o.flash = 0; self.obstacles.push(o); self.grid.insert(o); return o; }
    function bounds(o) { return o.shape === 'r' ? Math.max(o.hw, o.hh) : o.r; }
    function free(x, y, r, gap) {
      if (x < BOUND + r + 30 || x > W - BOUND - r - 30 || y < BOUND + r + 30 || y > H - BOUND - r - 30) return false;
      if (P.dist2(x, y, start.x, start.y) < Math.pow(230 + r, 2)) return false;
      if (P.dist2(x, y, self.bossStart.x, self.bossStart.y) < Math.pow(150 + r, 2)) return false;
      for (var s = 0; s < self.spawners.length; s++) if (P.dist2(x, y, self.spawners[s].x, self.spawners[s].y) < Math.pow(85 + r, 2)) return false;
      for (var k = 0; k < placed.length; k++) { var q = placed[k]; if (P.dist2(x, y, q.x, q.y) < Math.pow(r + q.r + gap, 2)) return false; }
      return true;
    }
    function note(x, y, r) { placed.push({ x: x, y: y, r: r }); }
    function building(x, y, w, h, bt) {
      var o = add({ kind: 'building', shape: 'r', x: x, y: y, hw: w / 2, hh: h / 2, btype: bt, destructible: false });
      buildings.push(o); note(x, y, Math.sqrt(w * w + h * h) / 2);
    }
    function crate(x, y) { add({ kind: 'crate', shape: 'c', x: x, y: y, r: 19, hp: 30, maxHp: 30, destructible: true, rot: rnd() * 0.8 - 0.4 }); }
    function barrel(x, y) { add({ kind: 'barrel', shape: 'c', x: x, y: y, r: 14, hp: 20, maxHp: 20, destructible: true }); }

    // building clusters
    var cands = [[0.2, 0.3], [0.8, 0.3], [0.2, 0.62], [0.8, 0.62], [0.5, 0.42], [0.5, 0.7]];
    for (i = cands.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), tmp = cands[i]; cands[i] = cands[j]; cands[j] = tmp; }
    var nClusters = 2 + (level.id % 2);
    for (i = 0; i < nClusters; i++) {
      var cx = cands[i][0] * W, cy = cands[i][1] * H;
      var horizontal = rnd() < 0.5;
      if (horizontal) { building(cx - 70, cy - 70, 200, 78, 'hut'); building(cx - 70, cy + 30, 200, 78, 'hut'); building(cx + 110, cy - 20, 110, 118, 'block'); }
      else { building(cx - 60, cy - 60, 78, 190, 'hut'); building(cx + 40, cy - 60, 78, 190, 'hut'); if (rnd() < 0.7) building(cx - 10, cy + 150, 130, 100, 'block'); }
      for (var b = 0; b < 4 + Math.floor(rnd() * 3); b++) {
        var bx = cx + (rnd() - 0.5) * 380, by = cy + (rnd() - 0.5) * 340;
        if (free(bx, by, 14, 40) && !self.grid.raycast(bx, by, bx + 0.1, by, 36)) { barrel(bx, by); note(bx, by, 14); }
      }
    }
    // rocks
    var tries = 0, n = 0;
    while (n < level.rocks && tries++ < 600) {
      var rr = 28 + rnd() * 30, x = BOUND + rnd() * (W - BOUND * 2), y = BOUND + rnd() * (H - BOUND * 2);
      if (!free(x, y, rr, 110)) continue;
      if (self.grid.raycast(x, y, x + 0.1, y, rr + 40)) continue;
      var pts = [], m = 8; for (var q = 0; q < m; q++) pts.push([q / m * TAU + rnd() * 0.3, 0.78 + rnd() * 0.3]);
      add({ kind: 'rock', shape: 'c', x: x, y: y, r: rr * 0.88, destructible: false, pts: pts, vis: rr, rock: level.theme.rock });
      self.obstacles[self.obstacles.length - 1].r = rr * 0.86; note(x, y, rr); n++;
    }
    // palms
    tries = 0; n = 0;
    while (n < level.palms && tries++ < 400) {
      x = BOUND + rnd() * (W - BOUND * 2); y = BOUND + rnd() * (H - BOUND * 2);
      if (!free(x, y, 10, 70)) continue;
      if (self.grid.raycast(x, y, x + 0.1, y, 40)) continue;
      add({ kind: 'palm', shape: 'c', x: x, y: y, r: 10, destructible: false, seed: rnd() * TAU }); note(x, y, 10); n++;
    }
    // crate rows (white cubes)
    tries = 0; n = 0;
    while (n < level.crateRows && tries++ < 400) {
      var len = 3 + Math.floor(rnd() * 5), ang = rnd() * Math.PI, sx = BOUND + 60 + rnd() * (W - BOUND * 2 - 120), sy = BOUND + 60 + rnd() * (H - BOUND * 2 - 120);
      var ok = true, cs = [];
      for (var c = 0; c < len; c++) {
        var px = sx + Math.cos(ang) * c * 40, py = sy + Math.sin(ang) * c * 40;
        if (!free(px, py, 19, 4) || self.grid.raycast(px, py, px + 0.1, py, 22)) { ok = false; break; }
        cs.push([px, py]);
      }
      if (!ok) continue;
      cs.forEach(function (p) { crate(p[0], p[1]); note(p[0], p[1], 19); }); n++;
    }
    // ground decor
    var trees = 0; tries = 0;
    while (trees < 16 && tries++ < 200) { x = BOUND + rnd() * (W - BOUND * 2); y = BOUND + rnd() * (H - BOUND * 2); this.decor.push({ t: 'tree', x: x, y: y, a: (rnd() - 0.5) * 0.3 }); trees++; }
    this.decor.push({ t: 'bones', x: 420 + rnd() * 400, y: 900 + rnd() * 250, a: rnd() * TAU });
    for (i = 0; i < 46; i++) this.decor.push({ t: 'stone', x: BOUND + rnd() * (W - BOUND * 2), y: BOUND + rnd() * (H - BOUND * 2), a: rnd() * TAU, s: 4 + rnd() * 8 });
    this.ground = R.makeGround(level, this.decor, this.spawners, buildings);
  };

  /* ------------------------------------------------------------------ modes */
  Game.prototype.resetStats = function () {
    this.stats = { kills: 0, props: 0, bosses: 0, bestCombo: 0, score: 0, killScore: 0, propScore: 0, bonus: 0, timeBonus: 0, combo: 0, comboT: 0, damageTaken: 0 };
  };

  Game.prototype.startBattle = function (levelId) {
    var lv = TF.LEVELS[levelId - 1];
    this.mode = 'battle'; this.buildWorld(lv); this.resetStats();
    this.timeLeft = lv.time; this.spawned = 0; this.spawnT = 1.2; this.bossSpawned = false;
    this.player.setup(TF.Progress.playerStats(), this.playerStart.x, this.playerStart.y);
    this.state = 'countdown'; this.countT = 3.4; this.lastCount = 4; this.endT = 0; this.slowT = 0; this.shakeAmt = 0;
    this.hpMul = 1 + (levelId - 1) * 0.08;
    this.updateCamera(10, this.player.x, this.player.y);
    if (lv.objective === 'boss') {
      var b = this.spawnEnemy('giant', this.bossStart.x, this.bossStart.y, true);
      b.maxHp = b.hp = lv.bossHp; b.spawnT = 0; b.reload = 3; this.boss = b; this.bossSpawned = true;
      this.hooks.onBoss(b);
    } else this.boss = null;
  };

  /* Menu backdrop: idle blue tanks fighting a few gold tanks. */
  Game.prototype.startAttract = function () {
    this.mode = 'attract'; this.state = 'attract';
    this.buildWorld(TF.LEVELS[0]); this.resetStats();
    var self = this, cx = TF.WORLD_W / 2, cy = TF.WORLD_H / 2 + 60;
    this.allies = [];
    [[-60, 20], [10, 60], [-10, -45]].forEach(function (o, i) {
      var t = new TF.Tank(); t.sprite = 'player'; t.team = 0; t.x = cx + o[0]; t.y = cy + o[1]; t.bodyA = -0.2 + i * 0.15; t.turretA = t.bodyA;
      t.dmg = 40; t.cd = 1.6; t.bspeed = 600; t.turretTurn = 4; t.reload = i * 0.7; self.allies.push(t);
    });
    this.attractSlots = [[330, -90], [380, 40], [300, 150]];
    this.attractSlots.forEach(function (s, i) { self.respawns.push({ t: 0.2 + i * 0.4, slot: i }); });
    this.cam.x = cx - 400; this.cam.y = cy - 300;
  };
  Game.prototype.attractSpawn = function (slot) {
    var s = this.attractSlots[slot], e = new TF.Enemy(Math.random() < 0.3 ? 'heavy' : 'soldier', TF.WORLD_W / 2 + s[0], TF.WORLD_H / 2 + 60 + s[1], 1);
    e.bodyA = Math.PI + (Math.random() - 0.5) * 0.4; e.turretA = e.bodyA; e.slot = slot; e.spawnT = 0.6; this.enemies.push(e);
  };

  /* ------------------------------------------------------------------ helpers */
  Game.prototype.nearestEnemy = function (x, y, range, needLOS) {
    var best = null, bd = range * range;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i]; if (!e.alive || e.spawnT > 0.3) continue;
      var d = P.dist2(x, y, e.x, e.y);
      if (d < bd && (!needLOS || this.lineClear(x, y, e.x, e.y, 3))) { bd = d; best = e; }
    }
    return best;
  };
  Game.prototype.lineClear = function (x1, y1, x2, y2, pad) { return !this.grid.raycast(x1, y1, x2, y2, pad); };
  Game.prototype.blocked = function (t, ang, len) {
    var ex = t.x + Math.cos(ang) * len, ey = t.y + Math.sin(ang) * len, W = TF.WORLD_W, H = TF.WORLD_H;
    if (ex < BOUND + t.r * 0.6 || ex > W - BOUND - t.r * 0.6 || ey < BOUND + t.r * 0.6 || ey > H - BOUND - t.r * 0.6) return true;
    var skip = t.boss ? function (o) { return o.destructible || o.kind === 'palm'; } : null;
    return !!this.grid.raycast(t.x, t.y, ex, ey, t.r * 0.8, skip);
  };
  Game.prototype.shake = function (a) { this.shakeAmt = Math.min(24, Math.max(this.shakeAmt, a)); };

  /* ------------------------------------------------------------------ particles & fx */
  Game.prototype.emit = function (type, x, y, vx, vy, life, size, color, grow) {
    var n = this.particles.length, p = null;
    for (var i = 0; i < 24; i++) { var q = this.particles[(this.pIdx + i) % n]; if (!q.alive) { p = q; this.pIdx = (this.pIdx + i + 1) % n; break; } }
    if (!p) { p = this.particles[this.pIdx]; this.pIdx = (this.pIdx + 1) % n; }
    p.alive = true; p.type = type; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life;
    p.size = size; p.color = color; p.grow = grow || 0; p.rot = Math.random() * TAU; p.vr = (Math.random() - 0.5) * 12;
    return p;
  };
  var SMOKE_LIGHT = 'rgb(240,226,170)', SMOKE_DARK = 'rgb(70,62,54)';
  Game.prototype.muzzleFx = function (x, y, a, sc) {
    var fx = this.fx, i, s;
    this.emit('flash', x, y, 0, 0, 0.1, 20 * sc, '#fff', 0);
    for (i = 0; i < Math.ceil(5 * fx); i++) { s = 150 + Math.random() * 250; var aa = a + (Math.random() - 0.5) * 0.7; this.emit('spark', x, y, Math.cos(aa) * s, Math.sin(aa) * s, 0.18, 2, '#ffe28a'); }
    for (i = 0; i < Math.ceil(3 * fx); i++) { aa = a + (Math.random() - 0.5) * 0.9; s = 40 + Math.random() * 80; this.emit('smoke', x, y, Math.cos(aa) * s, Math.sin(aa) * s, 0.5 + Math.random() * 0.3, 4 * sc, SMOKE_LIGHT, 12 * sc); }
  };
  Game.prototype.dustFx = function (x, y, n) {
    var th = this.level.theme, col = 'rgb(' + Math.min(255, th.light[0]) + ',' + Math.min(255, th.light[1]) + ',' + Math.min(255, th.light[2]) + ')';
    n = Math.ceil(n * this.fx);
    for (var i = 0; i < n; i++) this.emit('dust', x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.6 + Math.random() * 0.4, 6, col, 14);
  };
  Game.prototype.sparkFx = function (x, y, n, color) {
    n = Math.ceil(n * this.fx);
    for (var i = 0; i < n; i++) { var a = Math.random() * TAU, s = 80 + Math.random() * 220; this.emit('spark', x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + Math.random() * 0.2, 2, color || '#ffd36a'); }
  };
  Game.prototype.explosion = function (x, y, size, noShake) {
    var fx = this.fx, i, a, s;
    this.emit('flash', x, y, 0, 0, 0.18, 46 * size, '#fff', 0);
    this.emit('ring', x, y, 0, 0, 0.45, 10 * size, '#ffd36a', 70 * size);
    var nf = Math.ceil(9 * size * fx);
    for (i = 0; i < nf; i++) { a = Math.random() * TAU; s = (30 + Math.random() * 110) * size; this.emit('fire', x, y, Math.cos(a) * s, Math.sin(a) * s, 0.35 + Math.random() * 0.35, (9 + Math.random() * 10) * size, '#f90', 0); }
    var ns = Math.ceil(7 * size * fx);
    for (i = 0; i < ns; i++) { a = Math.random() * TAU; s = (20 + Math.random() * 70) * size; this.emit('smoke', x, y, Math.cos(a) * s, Math.sin(a) * s - 10, 0.9 + Math.random() * 0.9, (8 + Math.random() * 8) * size, SMOKE_DARK, 22 * size); }
    this.sparkFx(x, y, 10 * size, '#ffb347');
    var nd = Math.ceil(5 * size * fx);
    for (i = 0; i < nd; i++) { a = Math.random() * TAU; s = (60 + Math.random() * 200) * size; this.emit('debris', x, y, Math.cos(a) * s, Math.sin(a) * s, 0.7 + Math.random() * 0.5, 4 + Math.random() * 5, '#3c4044'); }
    if (!noShake) this.shake(4 + size * 4);
  };
  Game.prototype.floatText = function (x, y, text, color) {
    if (this.texts.length > 24) this.texts.shift();
    this.texts.push({ x: x, y: y, text: text, color: color || '#fff', life: 1.1 });
  };

  /* ------------------------------------------------------------------ bullets */
  Game.prototype.spawnBullet = function (x, y, a, speed, dmg, team, r, big, owner) {
    var b = this.bulletPool.pop() || {};
    b.x = x; b.y = y; b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; b.dmg = dmg; b.team = team; b.r = r;
    b.big = !!big; b.life = 1.7; b.owner = owner; b.trail = 0;
    this.bullets.push(b);
  };
  Game.prototype.removeBullet = function (i) {
    var b = this.bullets[i]; this.bullets[i] = this.bullets[this.bullets.length - 1]; this.bullets.pop(); b.owner = null; this.bulletPool.push(b);
  };

  Game.prototype.updateBullets = function (dt) {
    var W = TF.WORLD_W, H = TF.WORLD_H;
    for (var i = this.bullets.length - 1; i >= 0; i--) {
      var b = this.bullets[i];
      b.life -= dt;
      var nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      if (b.life <= 0 || nx < 40 || nx > W - 40 || ny < 40 || ny > H - 40) { this.sparkFx(b.x, b.y, 3); this.removeBullet(i); continue; }
      // closest hit among obstacles and tanks
      var hitT = 2, hitO = null, hitTank = null;
      var h = this.grid.raycast(b.x, b.y, nx, ny, b.r * 0.6);
      if (h) { hitT = h.t; hitO = h.o; }
      if (b.team === 0) {
        for (var e = 0; e < this.enemies.length; e++) {
          var en = this.enemies[e]; if (!en.alive) continue;
          var t = P.segCircle(b.x, b.y, nx, ny, en.x, en.y, en.r + b.r * 0.4);
          if (t >= 0 && t < hitT) { hitT = t; hitTank = en; hitO = null; }
        }
      } else if (this.player.alive) {
        var pl = this.player, t2 = P.segCircle(b.x, b.y, nx, ny, pl.x, pl.y, pl.r + b.r * 0.4);
        if (t2 >= 0 && t2 < hitT) { hitT = t2; hitTank = pl; hitO = null; }
      }
      if (hitT <= 1) {
        var hx = b.x + (nx - b.x) * hitT, hy = b.y + (ny - b.y) * hitT;
        if (hitTank) {
          if (hitTank === this.player) { if (hitTank.damage(b.dmg, this)) { this.sparkFx(hx, hy, 8, '#ff9060'); TF.Audio.playerHit(); } else this.sparkFx(hx, hy, 4, '#6fe0ff'); }
          else {
            var killed = hitTank.damage(b.dmg, this);
            this.sparkFx(hx, hy, 6); this.emit('flash', hx, hy, 0, 0, 0.08, 14, '#fff', 0); if (this.mode !== 'attract') TF.Audio.hit();
            if (killed) this.killEnemy(hitTank, true);
          }
        } else if (hitO) {
          if (hitO.destructible) this.damageProp(hitO, b.dmg, b.team === 0);
          else { this.sparkFx(hx, hy, 5, '#ffe9b0'); TF.Audio.hit(); }
        }
        this.emit('dust', hx, hy, 0, 0, 0.4, 5, SMOKE_LIGHT, 12);
        this.removeBullet(i); continue;
      }
      b.x = nx; b.y = ny;
      b.trail -= dt;
      if (b.trail <= 0) { b.trail = b.big ? 0.025 : 0.035; this.emit('smoke', b.x - b.vx * 0.012, b.y - b.vy * 0.012, 0, 0, 0.45, b.r * 0.9, SMOKE_LIGHT, b.r * 2.2); }
    }
  };

  /* ------------------------------------------------------------------ props & pickups */
  Game.prototype.damageProp = function (o, dmg, byPlayer) {
    if (!o.alive) return;
    o.hp -= dmg; o.flash = 0.1;
    if (o.hp > 0) { TF.Audio.crate(); this.sparkFx(o.x, o.y, 3, '#fff'); return; }
    o.alive = false;
    if (o.kind === 'barrel') {
      this.explosion(o.x, o.y, 1.3); TF.Audio.explode(1.2);
      this.blast(o.x, o.y, 100, 60, true);
      if (byPlayer) this.addScore(20, o.x, o.y, 'prop');
    } else {
      TF.Audio.crate();
      for (var i = 0; i < Math.ceil(7 * this.fx); i++) { var a = Math.random() * TAU, s = 80 + Math.random() * 200; this.emit('debris', o.x, o.y, Math.cos(a) * s, Math.sin(a) * s, 0.8, 6 + Math.random() * 6, '#f4f8ff'); }
      this.dustFx(o.x, o.y, 4);
      if (byPlayer) this.addScore(10, o.x, o.y, 'prop');
      if (Math.random() < 0.1) this.dropPickup(o.x, o.y);
    }
    if (this.mode === 'battle' && byPlayer) this.stats.props++;
  };
  /* explosion damage in radius (barrels): hurts tanks and chains other barrels, destroys crates */
  Game.prototype.blast = function (x, y, radius, dmg, hurtPlayer) {
    var r2 = radius * radius, i, d2, falloff;
    for (i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i]; if (!e.alive) continue;
      d2 = P.dist2(x, y, e.x, e.y);
      if (d2 < r2) {
        falloff = 1 - Math.sqrt(d2) / radius * 0.5;
        if (e.damage(dmg * falloff * (e.boss ? 0.5 : 1), this)) this.killEnemy(e, true);
        else if (!e.boss) { var d = Math.sqrt(d2) || 1; e.kx += (e.x - x) / d * 260; e.ky += (e.y - y) / d * 260; }
      }
    }
    var pl = this.player;
    if (hurtPlayer && pl.alive && this.mode === 'battle') {
      d2 = P.dist2(x, y, pl.x, pl.y);
      if (d2 < r2) { pl.damage(dmg * (1 - Math.sqrt(d2) / radius * 0.5) * 0.6, this); var dd = Math.sqrt(d2) || 1; pl.kx += (pl.x - x) / dd * 300; pl.ky += (pl.y - y) / dd * 300; }
    }
    var list = this.grid.query(x - radius, y - radius, x + radius, y + radius, []);
    for (i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.destructible && o.alive && P.dist2(x, y, o.x, o.y) < r2) this.delayedBreak(o);
    }
  };
  Game.prototype.delayedBreak = function (o) {
    var self = this;
    setTimeout(function () { if (o.alive && self.level) self.damageProp(o, 999, true); }, 60 + Math.random() * 120);
  };
  Game.prototype.dropPickup = function (x, y) {
    var r = Math.random(), type = r < 0.5 ? 'repair' : (r < 0.75 ? 'rapid' : 'shield');
    this.pickups.push({ x: x, y: y, type: type, life: 14 });
  };
  Game.prototype.collectPickup = function (p) {
    var pl = this.player, info = TF.PICKUPS[p.type];
    if (p.type === 'repair') pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.35);
    else if (p.type === 'rapid') pl.rapid = 8;
    else pl.shield = 6;
    this.floatText(pl.x, pl.y - 40, info.name, info.color);
    TF.Audio.pickup();
    this.sparkFx(p.x, p.y, 10, info.color);
  };

  /* ------------------------------------------------------------------ scoring & kills */
  Game.prototype.addScore = function (base, x, y, kind) {
    var st = this.stats, mult = 1;
    if (kind === 'kill') {
      st.combo++; st.comboT = 3; st.bestCombo = Math.max(st.bestCombo, st.combo);
      mult = 1 + 0.25 * Math.min(st.combo - 1, 4);
    }
    var pts = Math.round(base * mult);
    st.score += pts;
    if (kind === 'kill') st.killScore += pts; else st.propScore += pts;
    this.floatText(x, y - 24, '+' + pts + (kind === 'kill' && st.combo > 1 ? '  x' + st.combo : ''), kind === 'kill' ? '#ffd23f' : '#ffffff');
  };

  Game.prototype.killEnemy = function (e, byPlayer) {
    if (e.dead) return; e.dead = true; e.alive = false;
    var big = e.scale > 1.2, size = e.boss ? 3.2 : (big ? 1.7 : 1.1);
    this.explosion(e.x, e.y, size, this.mode === 'attract'); if (this.mode !== 'attract') TF.Audio.explode(size);
    var a = Math.random() * TAU;
    this.wrecks.push({ x: e.x, y: e.y, a: e.bodyA, s: e.scale, tx: Math.cos(a) * 16, ty: Math.sin(a) * 16, ta: Math.random() * TAU });
    if (this.wrecks.length > 40) this.wrecks.shift();
    if (this.mode === 'attract') { this.respawns.push({ t: 2.2, slot: e.slot }); return; }
    if (byPlayer) {
      this.stats.kills++;
      this.addScore(e.score, e.x, e.y, 'kill');
      if (e.boss) this.stats.bosses++;
      var chance = e.type === 'heavy' ? 0.35 : (e.type === 'soldier' ? 0.12 : 0.07);
      if (!e.boss && Math.random() < chance) this.dropPickup(e.x, e.y);
    }
    if (e.boss) {
      this.shake(24); this.slowT = 0.9;
      for (var i = 0; i < this.enemies.length; i++) { var o = this.enemies[i]; if (o !== e && o.alive) { o.alive = false; o.dead = true; this.explosion(o.x, o.y, 1.1, true); this.wrecks.push({ x: o.x, y: o.y, a: o.bodyA, s: o.scale, tx: 6, ty: 4, ta: 1 }); } }
    }
  };

  Game.prototype.spawnEnemy = function (type, x, y, noFx) {
    var e = new TF.Enemy(type, x, y, this.hpMul || 1);
    this.enemies.push(e);
    if (!noFx) { this.dustFx(x, y, 8); this.emit('ring', x, y, 0, 0, 0.5, 20, '#ffd23f', 50); }
    return e;
  };
  Game.prototype.bossPhase2 = function (b) {
    this.floatText(b.x, b.y - 100, 'ENRAGED!', '#ff5a4a'); this.shake(12); TF.Audio.bigShoot();
    for (var i = 0; i < 3; i++) { var a = i / 3 * TAU; this.spawnEnemy('soldier', b.x + Math.cos(a) * 130, b.y + Math.sin(a) * 130); }
  };
  Game.prototype.bossBarrage = function (b) {
    this.emit('ring', b.x, b.y, 0, 0, 0.6, 40, '#ff5a4a', 140);
    var n = 16, off = Math.random() * TAU;
    for (var i = 0; i < n; i++) { var a = off + i / n * TAU; this.spawnBullet(b.x + Math.cos(a) * 70, b.y + Math.sin(a) * 70, a, 300, 10, 1, 6, true, b); }
    this.shake(8); TF.Audio.bigShoot(); this.floatText(b.x, b.y - 90, 'BARRAGE!', '#ffb347');
  };
  Game.prototype.onPlayerHit = function (amount) {
    this.stats.damageTaken += amount; this.shake(6); this.hooks.onHit(amount);
  };

  /* ------------------------------------------------------------------ spawning waves */
  Game.prototype.updateSpawners = function (dt) {
    var lv = this.level, alive = 0, i;
    for (i = 0; i < this.enemies.length; i++) if (this.enemies[i].alive && !this.enemies[i].boss) alive++;
    for (i = 0; i < this.spawners.length; i++) if (this.spawners[i].glow > 0) this.spawners[i].glow -= dt;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = lv.spawnEvery * (0.8 + Math.random() * 0.4);
    if (alive >= lv.maxAlive) return;
    if (lv.objective === 'kills' && this.stats.kills + alive + (this.enemies.length ? 0 : 0) >= lv.target) return;
    // choose a pad far enough from the player
    var pl = this.player, pads = [];
    for (i = 0; i < this.spawners.length; i++) if (P.dist2(this.spawners[i].x, this.spawners[i].y, pl.x, pl.y) > 340 * 340) pads.push(this.spawners[i]);
    if (!pads.length) return;
    var pad = pads[Math.floor(Math.random() * pads.length)];
    var keys = Object.keys(lv.mix), total = 0, k;
    for (k = 0; k < keys.length; k++) total += lv.mix[keys[k]];
    var roll = Math.random() * total, type = keys[0];
    for (k = 0; k < keys.length; k++) { roll -= lv.mix[keys[k]]; if (roll <= 0) { type = keys[k]; break; } }
    pad.glow = 0.8;
    this.spawnEnemy(type, pad.x + (Math.random() - 0.5) * 30, pad.y + (Math.random() - 0.5) * 30);
  };

  /* ------------------------------------------------------------------ simulation */
  Game.prototype.resolveTank = function (t) {
    var W = TF.WORLD_W, H = TF.WORLD_H, list = this.grid.query(t.x - t.r - 4, t.y - t.r - 4, t.x + t.r + 4, t.y + t.r + 4, this.tmp);
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (t.boss && (o.destructible || o.kind === 'palm')) {       // the Giant Tank crushes props
        var near = o.shape === 'r' ? false : P.dist2(t.x, t.y, o.x, o.y) < Math.pow(t.r + o.r, 2);
        if (near) { if (o.kind === 'palm') { o.alive = false; this.dustFx(o.x, o.y, 6); } else this.damageProp(o, 999, false); }
        continue;
      }
      if (o.shape === 'r') P.pushOutRect(t, o.x, o.y, o.hw, o.hh); else P.pushOutCircle(t, o.x, o.y, o.r);
    }
    var m = t.r * 0.5;
    t.x = P.clamp(t.x, BOUND + m, W - BOUND - m); t.y = P.clamp(t.y, BOUND + m, H - BOUND - m);
  };
  Game.prototype.resolveTanks = function () {
    var pl = this.player, list = this.enemies, i, j, a, b, dx, dy, d, min, pen, wa, wb;
    var all = pl.alive ? [pl] : [];
    for (i = 0; i < list.length; i++) if (list[i].alive) all.push(list[i]);
    for (i = 0; i < all.length; i++) for (j = i + 1; j < all.length; j++) {
      a = all[i]; b = all[j]; dx = b.x - a.x; dy = b.y - a.y; min = (a.r + b.r) * 0.92;
      if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
      d = Math.sqrt(dx * dx + dy * dy); if (d >= min) continue; if (d < 0.01) { dx = 1; dy = 0; d = 1; }
      pen = min - d; wa = b.r / (a.r + b.r); wb = a.r / (a.r + b.r);
      if (a.boss) { wa = 0.05; wb = 0.95; } else if (b.boss) { wa = 0.95; wb = 0.05; }
      a.x -= dx / d * pen * wa; a.y -= dy / d * pen * wa; b.x += dx / d * pen * wb; b.y += dy / d * pen * wb;
      // boss body slam
      if (a === pl || b === pl) {
        var other = a === pl ? b : a;
        if (other.boss && other.touchCd <= 0 && pl.alive) {
          other.touchCd = 0.8;
          var chg = other.charging > 0, nx = (pl.x - other.x), ny = (pl.y - other.y), nd = Math.sqrt(nx * nx + ny * ny) || 1;
          pl.damage(chg ? 34 : 14, this); pl.kx += nx / nd * (chg ? 650 : 380); pl.ky += ny / nd * (chg ? 650 : 380);
          TF.Audio.playerHit(); this.shake(10);
        }
      }
    }
  };

  Game.prototype.tankFx = function (t, dt) {
    var sp = Math.sqrt(t.vx * t.vx + t.vy * t.vy);
    if (sp < 25) return;
    t.fxAcc = (t.fxAcc || 0) + sp * dt;
    if (t.fxAcc > 22) {
      t.fxAcc = 0;
      var bx = t.x - Math.cos(t.bodyA) * t.r * 0.9, by = t.y - Math.sin(t.bodyA) * t.r * 0.9;
      this.dustFx(bx, by, t.scale > 1.5 ? 2 : 1);
      var px = -Math.sin(t.bodyA) * t.scale * 14, py = Math.cos(t.bodyA) * t.scale * 14;
      this.marks.push({ x: t.x + px, y: t.y + py, x2: t.x + px - Math.cos(t.bodyA) * 18, y2: t.y + py - Math.sin(t.bodyA) * 18, life: 7, w: 3 * t.scale });
      this.marks.push({ x: t.x - px, y: t.y - py, x2: t.x - px - Math.cos(t.bodyA) * 18, y2: t.y - py - Math.sin(t.bodyA) * 18, life: 7, w: 3 * t.scale });
      if (this.marks.length > 170) this.marks.splice(0, this.marks.length - 170);
    }
  };

  Game.prototype.updateParticles = function (dt) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i]; if (!p.alive) continue;
      p.life -= dt; if (p.life <= 0) { p.alive = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.type === 'smoke' || p.type === 'dust') { var k = Math.max(0, 1 - 2.2 * dt); p.vx *= k; p.vy *= k; }
      else if (p.type === 'debris') { p.rot += p.vr * dt; var k2 = Math.max(0, 1 - 2 * dt); p.vx *= k2; p.vy *= k2; }
      else if (p.type === 'spark') { p.vx *= 0.96; p.vy *= 0.96; }
    }
    for (i = this.texts.length - 1; i >= 0; i--) { var t = this.texts[i]; t.life -= dt; t.y -= 28 * dt; if (t.life <= 0) this.texts.splice(i, 1); }
    for (i = this.marks.length - 1; i >= 0; i--) { this.marks[i].life -= dt; if (this.marks[i].life <= 0) this.marks.splice(i, 1); }
  };

  Game.prototype.updateCamera = function (dt, tx, ty) {
    var vw = this.view.w / this.view.scale, vh = this.view.h / this.view.scale, W = TF.WORLD_W, H = TF.WORLD_H;
    var gx = tx - vw / 2, gy = ty - vh / 2;
    gx = vw >= W ? (W - vw) / 2 : P.clamp(gx, 0, W - vw);
    gy = vh >= H ? (H - vh) / 2 : P.clamp(gy, 0, H - vh);
    var k = 1 - Math.exp(-7 * dt);
    this.cam.x += (gx - this.cam.x) * k; this.cam.y += (gy - this.cam.y) * k;
  };

  Game.prototype.update = function (rawDt) {
    var dt = rawDt;
    if (this.slowT > 0) { this.slowT -= rawDt; dt = rawDt * 0.35; }
    this.time += dt;
    var i, e;
    // adaptive quality
    this.fps += (1 / Math.max(rawDt, 0.001) - this.fps) * 0.05;
    if (this.quality === 'auto') {
      if (this.fxCooldown > 0) this.fxCooldown -= rawDt;
      if (this.fps < 40) { this.lowFpsT += rawDt; if (this.lowFpsT > 2 && this.fxCooldown <= 0 && this.fx > 0.35) { this.fx = Math.max(0.3, this.fx - 0.25); this.fxCooldown = 4; this.lowFpsT = 0; if (this.dprCap > 1) { this.dprCap = 1; this.resize(this.view.w, this.view.h); } } }
      else this.lowFpsT = 0;
    }
    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - 40 * dt);

    if (this.mode === 'attract') { this.updateAttract(dt); return; }

    if (this.state === 'countdown') {
      this.countT -= dt;
      var n = Math.ceil(this.countT - 0.4);          // 3,2,1,0(GO)
      if (n !== this.lastCount) { this.lastCount = n; this.hooks.onCountdown(Math.max(0, n)); }
      this.updateParticles(dt); this.updateCamera(dt, this.player.x, this.player.y);
      if (this.countT <= 0.4) { this.state = 'playing'; this.player.shield = Math.max(this.player.shield, 1); }
      return;
    }

    var pl = this.player, playing = this.state === 'playing', ending = this.state === 'ending';
    if (playing || ending) {
      var inp = playing && pl.alive ? this.input : { move: { x: 0, y: 0 }, aim: null, firing: false, assist: false, autoAim: false };
      if (pl.alive) pl.update(this, dt, inp);
      this.resolveTank(pl); if (pl.alive) this.tankFx(pl, dt);
      for (i = 0; i < this.enemies.length; i++) {
        e = this.enemies[i]; if (!e.alive) continue;
        e.update(this, dt); this.resolveTank(e); this.tankFx(e, dt);
      }
      this.resolveTanks();
      if (playing) this.updateSpawners(dt);
      this.updateBullets(dt);
      // cleanup dead enemies
      for (i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
      // pickups
      for (i = this.pickups.length - 1; i >= 0; i--) {
        var pk = this.pickups[i]; pk.life -= dt;
        if (pk.life <= 0) { this.pickups.splice(i, 1); continue; }
        if (pl.alive && P.dist2(pk.x, pk.y, pl.x, pl.y) < Math.pow(pl.r + 20, 2)) { this.collectPickup(pk); this.pickups.splice(i, 1); }
      }
      // props flash timers
      for (i = 0; i < this.obstacles.length; i++) if (this.obstacles[i].flash > 0) this.obstacles[i].flash -= dt;
      // combo
      if (this.stats.comboT > 0) { this.stats.comboT -= dt; if (this.stats.comboT <= 0) this.stats.combo = 0; }
      this.updateParticles(dt);
      var ax = pl.x, ay = pl.y;
      if (pl.alive) { ax += Math.cos(pl.turretA) * 60; ay += Math.sin(pl.turretA) * 60; }
      this.updateCamera(dt, ax, ay);
    }

    if (playing) {
      this.timeLeft -= dt;
      var lv = this.level, won = false;
      if (lv.objective === 'kills') won = this.stats.kills >= lv.target;
      else won = this.boss && !this.boss.alive;
      if (!pl.alive) { this.finish('defeat'); }
      else if (won) { this.finish('victory'); }
      else if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish('timeout'); }
    } else if (ending) {
      this.endT -= rawDt;
      if (this.endT <= 0) { this.state = 'ended'; this.hooks.onEnd(this.result); }
    }
  };

  Game.prototype.finish = function (outcome) {
    var st = this.stats, pl = this.player;
    if (outcome === 'victory') {
      st.timeBonus = Math.floor(this.timeLeft) * 10; st.bonus = 300 * this.level.id; st.score += st.timeBonus + st.bonus;
      for (var i = 0; i < this.enemies.length; i++) { var o = this.enemies[i]; if (o.alive) { o.alive = false; o.dead = true; this.explosion(o.x, o.y, 1.1, true); this.wrecks.push({ x: o.x, y: o.y, a: o.bodyA, s: o.scale, tx: 5, ty: 3, ta: 2 }); } }
      TF.Audio.victory();
    } else {
      if (outcome === 'defeat') { this.explosion(pl.x, pl.y, 2); TF.Audio.explode(2); this.wrecks.push({ x: pl.x, y: pl.y, a: pl.bodyA, s: 1, tx: 10, ty: -6, ta: 1 }); }
      TF.Audio.defeat();
    }
    this.result = { outcome: outcome, levelId: this.level.id, score: st.score, stats: st, timeLeft: Math.max(0, Math.floor(this.timeLeft)) };
    this.state = 'ending'; this.endT = outcome === 'victory' ? 1.8 : 1.5;
  };

  Game.prototype.updateAttract = function (dt) {
    var i, e, a;
    for (i = 0; i < this.allies.length; i++) {
      a = this.allies[i]; a.tickTimers(dt);
      var tg = this.nearestEnemy(a.x, a.y, 900, false);
      if (tg) {
        var ang = Math.atan2(tg.y - a.y, tg.x - a.x);
        a.turretA = P.turnToward(a.turretA, ang, a.turretTurn * dt);
        if (a.reload <= 0 && tg.spawnT <= 0 && Math.abs(P.angleDiff(a.turretA, ang)) < 0.08) { a.fire(this, 1); a.reload = a.cd * (1 + Math.random() * 0.8); }
      }
    }
    for (i = 0; i < this.enemies.length; i++) { e = this.enemies[i]; e.tickTimers(dt); }
    this.updateBullets(dt);
    for (i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
    for (i = this.respawns.length - 1; i >= 0; i--) { var r = this.respawns[i]; r.t -= dt; if (r.t <= 0) { this.attractSpawn(r.slot); this.respawns.splice(i, 1); } }
    this.updateParticles(dt);
    var cx = TF.WORLD_W / 2 + 120, cy = TF.WORLD_H / 2 + 40;
    this.updateCamera(dt, cx + Math.sin(this.time * 0.12) * 90, cy + Math.cos(this.time * 0.09) * 50);
  };

  /* ------------------------------------------------------------------ rendering */
  Game.prototype.render = function () {
    var c = this.ctx, v = this.view, s = v.scale * v.dpr, cam = this.cam;
    var shx = 0, shy = 0;
    if (this.shakeAmt > 0) { shx = (Math.random() - 0.5) * this.shakeAmt; shy = (Math.random() - 0.5) * this.shakeAmt; }
    var vw = v.w / v.scale, vh = v.h / v.scale, W = TF.WORLD_W, H = TF.WORLD_H, th = this.level ? this.level.theme : { rock: [100, 70, 40] };
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgb(' + (th.rock[0] * 0.4 | 0) + ',' + (th.rock[1] * 0.4 | 0) + ',' + (th.rock[2] * 0.4 | 0) + ')';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.ground) return;
    c.setTransform(s, 0, 0, s, (-cam.x * v.scale + shx) * v.dpr, (-cam.y * v.scale + shy) * v.dpr);
    var x0 = cam.x - 80, y0 = cam.y - 80, x1 = cam.x + vw + 80, y1 = cam.y + vh + 80, f = 0.7, i;

    // ground (only the visible slice)
    var sx = Math.max(0, cam.x), sy = Math.max(0, cam.y), ex = Math.min(W, cam.x + vw), ey = Math.min(H, cam.y + vh);
    if (ex > sx && ey > sy) c.drawImage(this.ground, sx * f, sy * f, (ex - sx) * f, (ey - sy) * f, sx, sy, ex - sx, ey - sy);

    // track marks
    c.lineCap = 'round';
    for (i = 0; i < this.marks.length; i++) {
      var m = this.marks[i]; if (m.x < x0 || m.x > x1 || m.y < y0 || m.y > y1) continue;
      c.strokeStyle = 'rgba(70,46,18,' + Math.min(0.32, m.life * 0.06) + ')'; c.lineWidth = m.w;
      c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(m.x2, m.y2); c.stroke();
    }
    for (i = 0; i < this.wrecks.length; i++) { var w = this.wrecks[i]; if (w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1) R.drawWreck(c, w); }
    for (i = 0; i < this.spawners.length; i++) { var sp = this.spawners[i]; if (sp.x > x0 && sp.x < x1 && sp.y > y0 && sp.y < y1) R.drawPad(c, sp, this.time, sp.glow > 0); }

    // static props (culled)
    var o, drawCanopy = [];
    for (i = 0; i < this.obstacles.length; i++) {
      o = this.obstacles[i]; if (!o.alive) continue;
      var ext = o.shape === 'r' ? Math.max(o.hw, o.hh) + 30 : (o.vis || o.r) + 40;
      if (o.x + ext < x0 || o.x - ext > x1 || o.y + ext < y0 || o.y - ext > y1) continue;
      switch (o.kind) {
        case 'rock': R.drawRock(c, o); break;
        case 'building': R.drawBuilding(c, o); break;
        case 'crate': R.drawCrate(c, o); break;
        case 'barrel': R.drawBarrel(c, o); break;
        case 'palm': R.drawPalmTrunk(c, o); drawCanopy.push(o); break;
      }
    }
    for (i = 0; i < this.pickups.length; i++) R.drawPickup(c, this.pickups[i], this.time);

    // tanks
    var pl = this.player, t;
    for (i = 0; i < this.allies.length; i++) R.drawTankShadow(c, this.allies[i]);
    for (i = 0; i < this.enemies.length; i++) R.drawTankShadow(c, this.enemies[i]);
    if (this.mode === 'battle' && pl.alive) R.drawTankShadow(c, pl);
    for (i = 0; i < this.allies.length; i++) R.drawTank(c, this.allies[i], this.time);
    for (i = 0; i < this.enemies.length; i++) { t = this.enemies[i]; if (t.x > x0 - 100 && t.x < x1 + 100 && t.y > y0 - 100 && t.y < y1 + 100) R.drawTank(c, t, this.time); }
    if (this.mode === 'battle' && pl.alive) R.drawTank(c, pl, this.time);

    for (i = 0; i < this.bullets.length; i++) R.drawBullet(c, this.bullets[i]);
    R.drawParticles(c, this.particles, this.particles.length);
    for (i = 0; i < drawCanopy.length; i++) R.drawPalmCanopy(c, drawCanopy[i], this.time);

    // health bars
    for (i = 0; i < this.enemies.length; i++) { t = this.enemies[i]; if (t.alive && !t.boss && t.showBar > 0 && t.spawnT <= 0) R.drawHealthBar(c, t); }
    if (this.mode === 'battle' && pl.alive) R.drawHealthBar(c, pl);

    // floating text
    c.textAlign = 'center'; c.font = 'bold 17px "Trebuchet MS", Arial, sans-serif'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.75)';
    for (i = 0; i < this.texts.length; i++) {
      var tx = this.texts[i]; c.globalAlpha = Math.min(1, tx.life * 2); c.fillStyle = tx.color;
      c.strokeText(tx.text, tx.x, tx.y); c.fillText(tx.text, tx.x, tx.y);
    }
    c.globalAlpha = 1;

    // aiming reticle (mouse)
    if (this.mode === 'battle' && this.state === 'playing' && pl.alive && this.input.aim && this.input.aim.type === 'pointer') {
      var ax = pl.aimMarker.x, ay = pl.aimMarker.y;
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
      c.beginPath(); c.arc(ax, ay, 13, 0, TAU); c.moveTo(ax - 20, ay); c.lineTo(ax - 7, ay); c.moveTo(ax + 7, ay); c.lineTo(ax + 20, ay); c.moveTo(ax, ay - 20); c.lineTo(ax, ay - 7); c.moveTo(ax, ay + 7); c.lineTo(ax, ay + 20); c.stroke();
    }
    // off-screen enemy markers
    if (this.mode === 'battle' && pl.alive) this.drawMarkers(c, v);
    if (this.mode === 'battle' && this.settings.showFps) {
      c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(8, v.h - 28, 70, 20);
      c.fillStyle = '#9ff'; c.font = '12px monospace'; c.textAlign = 'left'; c.fillText('FPS ' + Math.round(this.fps), 14, v.h - 14);
    }
  };

  /* small arrows at the screen edge pointing at off-screen enemies / the boss */
  Game.prototype.drawMarkers = function (c, v) {
    var cam = this.cam, vw = v.w / v.scale, vh = v.h / v.scale, cx = cam.x + vw / 2, cy = cam.y + vh / 2, n = 0;
    for (var i = 0; i < this.enemies.length && n < 8; i++) {
      var e = this.enemies[i]; if (!e.alive) continue;
      if (e.x > cam.x - 20 && e.x < cam.x + vw + 20 && e.y > cam.y - 20 && e.y < cam.y + vh + 20) continue;
      if (!e.boss && P.dist2(e.x, e.y, cx, cy) > 900 * 900) continue;
      var a = Math.atan2(e.y - cy, e.x - cx), mx = vw / 2 - 26, my = vh / 2 - 26, k = Math.min(Math.abs(mx / Math.cos(a)), Math.abs(my / Math.sin(a)));
      var px = cx + Math.cos(a) * k, py = cy + Math.sin(a) * k;
      c.save(); c.translate(px, py); c.rotate(a); c.globalAlpha = 0.8; c.fillStyle = e.boss ? '#ff4d3d' : '#ffd23f';
      var sz = e.boss ? 13 : 8; c.beginPath(); c.moveTo(sz, 0); c.lineTo(-sz * 0.7, -sz * 0.8); c.lineTo(-sz * 0.4, 0); c.lineTo(-sz * 0.7, sz * 0.8); c.closePath(); c.fill(); c.restore(); n++;
    }
    c.globalAlpha = 1;
  };
})(window.TF);

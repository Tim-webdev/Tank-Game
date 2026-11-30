/* player.js - base Tank class (shared by enemies) and the Player tank. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var P = TF.Physics;

  function Tank() {
    this.x = 0; this.y = 0; this.r = 21; this.scale = 1;
    this.bodyA = 0; this.turretA = 0; this.vx = 0; this.vy = 0;
    this.hp = 100; this.maxHp = 100; this.alive = true; this.team = 0;
    this.speed = 100; this.turn = 5; this.turretTurn = 8;
    this.cd = 0.5; this.reload = 0; this.dmg = 10; this.bspeed = 480; this.spread = 0.05; this.burst = 1;
    this.recoil = 0; this.flash = 0; this.showBar = 0; this.spawnT = 0; this.shield = 0; this.telegraph = 0;
    this.sprite = 'soldier'; this.trackDist = 0; this.kx = 0; this.ky = 0;
  }
  TF.Tank = Tank;

  /* Drive toward a desired direction (dx,dy of length <= 1). Tanks reverse instead of spinning 180 degrees. */
  Tank.prototype.drive = function (dx, dy, dt) {
    var mag = Math.sqrt(dx * dx + dy * dy), maxSpeed = this.speed, target = 0, dir = 1;
    if (mag > 0.05) {
      var want = Math.atan2(dy, dx), diff = P.angleDiff(this.bodyA, want);
      if (Math.abs(diff) > Math.PI * 0.55) { want = P.normAngle(want + Math.PI); diff = P.angleDiff(this.bodyA, want); dir = -0.75; }
      this.bodyA = P.turnToward(this.bodyA, want, this.turn * dt);
      var align = Math.max(0, Math.cos(P.angleDiff(this.bodyA, want)));
      target = maxSpeed * Math.min(1, mag) * (0.2 + 0.8 * align * align) * dir;
    }
    var fx = Math.cos(this.bodyA), fy = Math.sin(this.bodyA);
    var cur = this.vx * fx + this.vy * fy;                    // current forward speed
    var acc = (Math.abs(target) > Math.abs(cur) ? 7 : 11) * dt;
    cur += (target - cur) * Math.min(1, acc);
    this.vx = fx * cur; this.vy = fy * cur;
    this.x += (this.vx + this.kx) * dt; this.y += (this.vy + this.ky) * dt;
    var kd = Math.max(0, 1 - 6 * dt); this.kx *= kd; this.ky *= kd;
    this.trackDist += Math.abs(cur) * dt;
  };

  Tank.prototype.tickTimers = function (dt) {
    if (this.reload > 0) this.reload -= dt;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - 60 * dt);
    if (this.flash > 0) this.flash -= dt;
    if (this.showBar > 0) this.showBar -= dt;
    if (this.spawnT > 0) this.spawnT -= dt;
    if (this.shield > 0) this.shield -= dt;
  };

  Tank.prototype.muzzle = function (a) {
    var len = this.scale * 36;
    return { x: this.x + Math.cos(a) * len, y: this.y + Math.sin(a) * len };
  };

  /* Fire `burst` shells in a spread around the turret direction. */
  Tank.prototype.fire = function (game, damageMul) {
    this.reload = this.cd;
    var n = this.burst, a0 = this.turretA, big = this.scale > 1.2;
    for (var i = 0; i < n; i++) {
      var off = n === 1 ? 0 : (i - (n - 1) / 2) * this.spread * 1.6;
      var a = a0 + off + (Math.random() - 0.5) * this.spread;
      var m = this.muzzle(a0);
      game.spawnBullet(m.x, m.y, a, this.bspeed, this.dmg * (damageMul || 1), this.team, big ? 7 : 5, big, this);
    }
    this.recoil = big ? 10 : 6;
    var m2 = this.muzzle(a0);
    game.muzzleFx(m2.x, m2.y, a0, this.scale);
    if (game.mode === 'attract') { /* silent menu backdrop */ } else if (this.team === 0) TF.Audio.shoot(); else if (big) TF.Audio.bigShoot(); else TF.Audio.enemyShoot();
  };

  /* ---------------------------------------------------------------- */
  function Player() {
    Tank.call(this);
    this.team = 0; this.sprite = 'player'; this.r = 21; this.turn = 7.5; this.turretTurn = 14;
    this.rapid = 0; this.aimMarker = { x: 0, y: 0 };
  }
  Player.prototype = Object.create(Tank.prototype);
  Player.prototype.constructor = Player;
  TF.Player = Player;

  Player.prototype.setup = function (stats, x, y) {
    this.x = x; this.y = y; this.maxHp = stats.maxHp; this.hp = stats.maxHp;
    this.dmg = stats.damage; this.cd = stats.cooldown; this.speed = stats.speed;
    this.bspeed = 640; this.spread = 0.03; this.bodyA = -Math.PI / 2; this.turretA = -Math.PI / 2;
    this.alive = true; this.vx = this.vy = this.kx = this.ky = 0; this.shield = 1.5; this.rapid = 0; this.reload = 0;
  };

  Player.prototype.update = function (game, dt, input) {
    this.tickTimers(dt);
    if (this.rapid > 0) this.rapid -= dt;
    var mv = input.move;
    this.drive(mv.x, mv.y, dt);

    // choose aim
    var target = null, enemy;
    if (input.aim && input.aim.type === 'stick') target = input.aim.angle;
    else if (input.aim && input.aim.type === 'pointer') {
      var wx = game.cam.x + input.aim.x / game.view.scale, wy = game.cam.y + input.aim.y / game.view.scale;
      target = Math.atan2(wy - this.y, wx - this.x);
      this.aimMarker.x = wx; this.aimMarker.y = wy;
    }
    if (target === null && input.assist && (input.firing || input.autoAim)) {
      enemy = game.nearestEnemy(this.x, this.y, 620, true);
      if (enemy) target = Math.atan2(enemy.y - this.y, enemy.x - this.x);
    }
    if (target === null) {
      var sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      target = sp > 20 ? Math.atan2(this.vy, this.vx) : this.turretA;
    }
    this.turretA = P.turnToward(this.turretA, target, this.turretTurn * dt);

    // fire
    if (input.firing && this.reload <= 0 && Math.abs(P.angleDiff(this.turretA, target)) < 0.35) {
      var cdSave = this.cd;
      if (this.rapid > 0) this.cd = cdSave * 0.5;
      this.fire(game, 1);
      this.cd = cdSave;
    }
  };

  Player.prototype.damage = function (amount, game) {
    if (this.shield > 0 || !this.alive) return false;
    this.hp -= amount; this.flash = 0.2;
    game.onPlayerHit(amount);
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
    return true;
  };
})(window.TF);

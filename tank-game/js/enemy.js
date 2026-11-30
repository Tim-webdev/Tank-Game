/* enemy.js - enemy tanks and their AI (approach / strafe / retreat, line of sight, lead aiming, boss patterns). */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var P = TF.Physics;

  function Enemy(type, x, y, hpMul) {
    TF.Tank.call(this);
    var c = TF.ENEMY_TYPES[type];
    this.type = type; this.cfg = c; this.team = 1; this.sprite = type === 'giant' ? 'giant' : type;
    this.x = x; this.y = y; this.r = c.r; this.scale = c.scale;
    this.maxHp = Math.round(c.hp * (hpMul || 1)); this.hp = this.maxHp;
    this.speed = c.speed; this.turn = c.turn; this.turretTurn = c.turret;
    this.cd = c.cd; this.dmg = c.dmg; this.bspeed = c.bspeed; this.spread = c.spread; this.burst = c.burst;
    this.boss = !!c.boss; this.score = c.score;
    this.bodyA = Math.random() * P.TAU; this.turretA = this.bodyA;
    this.spawnT = 0.6; this.reload = 0.8 + Math.random() * 0.8;
    this.thinkT = Math.random() * 0.3; this.mode = 'approach'; this.moveAng = this.bodyA; this.moveMag = 1;
    this.side = Math.random() < 0.5 ? 1 : -1; this.sideT = 1 + Math.random() * 3;
    this.hasLOS = false; this.stuckT = 0; this.avoidT = 0; this.lx = x; this.ly = y; this.lastCheck = 0;
    // boss state
    this.barrageT = 8; this.chargeT = 11; this.charging = 0; this.windup = 0; this.phase2 = false; this.chargeAng = 0; this.pause = 0;
    this.touchCd = 0;
  }
  Enemy.prototype = Object.create(TF.Tank.prototype);
  Enemy.prototype.constructor = Enemy;
  TF.Enemy = Enemy;

  Enemy.prototype.damage = function (amount, game) {
    this.hp -= amount; this.flash = 0.12; this.showBar = 3;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; return true; }
    if (this.boss && !this.phase2 && this.hp < this.maxHp * 0.5) {
      this.phase2 = true; this.speed *= 1.3; this.cd *= 0.75;
      game.bossPhase2(this);
    }
    return false;
  };

  Enemy.prototype.steer = function (game, ang) {
    var len = this.r * 2 + 34;
    if (!game.blocked(this, ang, len)) return ang;
    var offs = [0.55, 1.1, 1.7, 2.4];
    for (var i = 0; i < offs.length; i++) {
      var a = ang + offs[i] * this.side;
      if (!game.blocked(this, a, len)) return a;
      a = ang - offs[i] * this.side;
      if (!game.blocked(this, a, len)) return a;
    }
    this.side = -this.side;
    return ang + Math.PI * 0.8 * this.side;
  };

  Enemy.prototype.update = function (game, dt) {
    this.tickTimers(dt);
    if (this.touchCd > 0) this.touchCd -= dt;
    if (this.spawnT > 0) return;
    var pl = game.player, tgt = pl.alive ? pl : null;

    if (this.boss) { if (this.updateBoss(game, dt, tgt)) return; }

    this.sideT -= dt; if (this.sideT <= 0) { this.side = -this.side; this.sideT = 2 + Math.random() * 3; }
    this.thinkT -= dt;
    var dx = 0, dy = 0, dist = 9999, toAng = this.bodyA;
    if (tgt) { dx = tgt.x - this.x; dy = tgt.y - this.y; dist = Math.sqrt(dx * dx + dy * dy); toAng = Math.atan2(dy, dx); }

    if (this.thinkT <= 0) {
      this.thinkT = 0.25 + Math.random() * 0.2;
      if (tgt) {
        this.hasLOS = game.lineClear(this.x, this.y, tgt.x, tgt.y, 5);
        var pref = this.cfg.pref;
        var want, mag = 1;
        if (!this.hasLOS || dist > pref * 1.15) { want = toAng; }
        else if (dist < pref * 0.5 && !this.boss && this.type !== 'heavy') { want = toAng + Math.PI; }
        else { want = toAng + Math.PI / 2 * this.side; mag = 0.55; }
        if (this.avoidT > 0) { want = this.moveAng + 1.4 * this.side; mag = 1; }
        this.moveAng = this.steer(game, want); this.moveMag = mag;
      } else {                                           // no target: wander
        this.moveAng = this.steer(game, this.moveAng + (Math.random() - 0.5) * 0.8); this.moveMag = 0.4;
        this.hasLOS = false;
      }
    }
    if (this.avoidT > 0) this.avoidT -= dt;

    // separation from allies
    var sx = 0, sy = 0, list = game.enemies;
    for (var i = 0; i < list.length; i++) {
      var o = list[i]; if (o === this || !o.alive) continue;
      var ex = this.x - o.x, ey = this.y - o.y, d2 = ex * ex + ey * ey, rr = (this.r + o.r) * 1.6;
      if (d2 < rr * rr && d2 > 0.01) { var d = Math.sqrt(d2); sx += ex / d * (1 - d / rr); sy += ey / d * (1 - d / rr); }
    }
    var mx = Math.cos(this.moveAng) * this.moveMag + sx * 1.2, my = Math.sin(this.moveAng) * this.moveMag + sy * 1.2;
    this.drive(mx, my, dt);

    // stuck detection
    this.lastCheck += dt;
    if (this.lastCheck > 0.6) {
      var moved = Math.abs(this.x - this.lx) + Math.abs(this.y - this.ly);
      if (moved < this.speed * 0.12 && this.moveMag > 0.3 && tgt) { this.avoidT = 0.9; this.side = Math.random() < 0.5 ? 1 : -1; }
      this.lx = this.x; this.ly = this.y; this.lastCheck = 0;
    }

    // aiming with target leading
    var aimA = this.turretA;
    if (tgt) {
      var t = dist / this.bspeed, k = this.cfg.aim;
      var px = tgt.x + tgt.vx * t * k, py = tgt.y + tgt.vy * t * k;
      aimA = Math.atan2(py - this.y, px - this.x);
    }
    this.turretA = P.turnToward(this.turretA, aimA, this.turretTurn * dt);
    if (tgt && this.reload <= 0 && this.hasLOS && dist < this.cfg.range && this.pause <= 0 &&
        Math.abs(P.angleDiff(this.turretA, aimA)) < 0.13) {
      this.fire(game, 1);
      this.reload = this.cd * (0.85 + Math.random() * 0.4);
    }
  };

  /* Giant Tank special attacks. Returns true when the normal AI should be skipped this tick. */
  Enemy.prototype.updateBoss = function (game, dt, tgt) {
    if (this.pause > 0) this.pause -= dt;
    if (this.pause > 0 && this.windup <= 0 && this.charging <= 0) {      // standing still (barrage recovery)
      this.drive(0, 0, dt);
      if (tgt) this.turretA = P.turnToward(this.turretA, Math.atan2(tgt.y - this.y, tgt.x - this.x), this.turretTurn * dt);
      return true;
    }
    // charge sequence
    if (this.windup > 0) {
      this.windup -= dt; this.telegraph = this.windup;
      if (tgt) this.chargeAng = Math.atan2(tgt.y - this.y, tgt.x - this.x);
      this.bodyA = P.turnToward(this.bodyA, this.chargeAng, 5 * dt);
      this.turretA = this.bodyA;
      if (this.windup <= 0) { this.charging = 0.85; this.telegraph = 0; TF.Audio.bigShoot(); game.shake(10); }
      return true;
    }
    if (this.charging > 0) {
      this.charging -= dt;
      var cs = 430;
      this.vx = Math.cos(this.chargeAng) * cs; this.vy = Math.sin(this.chargeAng) * cs;
      this.bodyA = this.chargeAng;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.trackDist += cs * dt;
      game.dustFx(this.x - Math.cos(this.chargeAng) * 40, this.y - Math.sin(this.chargeAng) * 40, 2);
      if (game.blocked(this, this.chargeAng, 50)) { this.charging = 0; game.shake(8); }
      if (this.charging <= 0) { this.vx = this.vy = 0; this.pause = 0.6; }
      return true;
    }
    this.telegraph = 0;
    if (!tgt) return false;
    this.chargeT -= dt; this.barrageT -= dt;
    if (this.chargeT <= 0 && this.hp < this.maxHp * 0.8) {
      this.chargeT = this.phase2 ? 7 : 11; this.windup = 0.9; this.chargeAng = Math.atan2(tgt.y - this.y, tgt.x - this.x);
      game.floatText(this.x, this.y - 90, 'CHARGE!', '#ff5a4a');
      return true;
    }
    if (this.barrageT <= 0) {
      this.barrageT = this.phase2 ? 6 : 9; this.pause = 1.0;
      game.bossBarrage(this);
    }
    return false;
  };
})(window.TF);

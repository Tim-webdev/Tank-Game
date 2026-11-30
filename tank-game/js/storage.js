/* storage.js - local profile, progression and leaderboard.
 * Re-implements the original server's BattleController / CurrencyController rules locally:
 *  - battle result => leaderboard (top 20); qualifying runs reward gold = score, gem = score/2, exp = score
 *  - exp table => level ups, each level up grants that level's gold/gem reward
 *  - energy regenerates 1 point / 30 s
 */
(function (TF) {
  'use strict';

  var memory = {};
  var storageOk = true;
  function read(key) {
    try { var v = window.localStorage.getItem(key); return v === null ? (memory[key] || null) : v; }
    catch (e) { storageOk = false; return memory[key] || null; }
  }
  function write(key, val) {
    memory[key] = val;
    try { window.localStorage.setItem(key, val); } catch (e) { storageOk = false; }
  }

  function defaultSettings() {
    return { music: 0.5, sfx: 0.8, quality: 'auto', controls: 'joystick', showFps: false,
      aimAssist: true, autoFire: false, vibration: true };
  }
  function newProfile(name) {
    return {
      name: name, created: Date.now(), level: 1, exp: 0, gold: 0, gem: 0,
      energy: TF.START_ENERGY, energyStamp: Date.now(),
      unlocked: 1, best: {}, upgrades: { armor: 0, damage: 0, reload: 0, engine: 0 },
      stats: { kills: 0, props: 0, bosses: 0, wins: 0, battles: 0, bestScore: 0, bestCombo: 0 },
      claimed: {}
    };
  }

  var db = { last: '', profiles: {}, board: [], settings: defaultSettings() };

  var Progress = TF.Progress = {
    current: null,
    persistent: function () { return storageOk; },

    load: function () {
      var raw = read(TF.SAVE_KEY);
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            db.last = parsed.last || '';
            db.profiles = parsed.profiles || {};
            db.board = Array.isArray(parsed.board) ? parsed.board : [];
            db.settings = Object.assign(defaultSettings(), parsed.settings || {});
          }
        } catch (e) { /* corrupted save: start fresh */ }
      }
    },
    save: function () { write(TF.SAVE_KEY, JSON.stringify(db)); },

    settings: function () { return db.settings; },
    lastName: function () { return db.last; },
    leaderboard: function () { return db.board.slice(); },

    /* login (name only, like the original's account login) */
    validName: function (name) {
      name = (name || '').trim().replace(/\s+/g, ' ');
      if (name.length < 2) return 'Commander name must be at least 2 characters.';
      if (name.length > 16) return 'Commander name must be 16 characters or fewer.';
      if (!/^[A-Za-z0-9 _\-]+$/.test(name)) return 'Use only letters, numbers, spaces, "_" and "-".';
      return '';
    },
    login: function (name) {
      name = name.trim().replace(/\s+/g, ' ');
      var key = name.toLowerCase();
      if (!db.profiles[key]) db.profiles[key] = newProfile(name);
      var p = db.profiles[key];
      // fill fields added in later versions
      var base = newProfile(name);
      p.upgrades = Object.assign(base.upgrades, p.upgrades || {});
      p.stats = Object.assign(base.stats, p.stats || {});
      p.best = p.best || {}; p.claimed = p.claimed || {};
      db.last = name;
      Progress.current = p;
      Progress.tickEnergy();
      Progress.save();
      return p;
    },
    logout: function () { Progress.current = null; db.last = ''; Progress.save(); },
    resetCurrent: function () {
      if (!Progress.current) return;
      var name = Progress.current.name;
      db.profiles[name.toLowerCase()] = newProfile(name);
      db.board = db.board.filter(function (e) { return e.name.toLowerCase() !== name.toLowerCase(); });
      Progress.current = db.profiles[name.toLowerCase()];
      Progress.save();
    },

    /* energy: +1 / 30 s, may exceed max (like the original's 177/60) but only regenerates below max */
    tickEnergy: function () {
      var p = Progress.current; if (!p) return false;
      var now = Date.now(), step = TF.ENERGY_REGEN_SECONDS * 1000, changed = false;
      if (p.energy >= TF.ENERGY_MAX) { p.energyStamp = now; return false; }
      var gained = Math.floor((now - p.energyStamp) / step);
      if (gained > 0) {
        p.energy = Math.min(TF.ENERGY_MAX, p.energy + gained);
        p.energyStamp = p.energy >= TF.ENERGY_MAX ? now : p.energyStamp + gained * step;
        changed = true;
      }
      return changed;
    },
    energySecondsToNext: function () {
      var p = Progress.current; if (!p || p.energy >= TF.ENERGY_MAX) return 0;
      return Math.max(0, Math.ceil((TF.ENERGY_REGEN_SECONDS * 1000 - (Date.now() - p.energyStamp)) / 1000));
    },
    spendEnergy: function (n) {
      var p = Progress.current;
      Progress.tickEnergy();
      if (p.energy < n) return false;
      if (p.energy >= TF.ENERGY_MAX) p.energyStamp = Date.now();
      p.energy -= n;
      Progress.save();
      return true;
    },
    refillEnergy: function () {
      var p = Progress.current;
      if (p.gem < TF.ENERGY_REFILL_GEM_COST) return 'Not enough gems.';
      if (p.energy >= TF.ENERGY_MAX) return 'Energy is already full.';
      p.gem -= TF.ENERGY_REFILL_GEM_COST; p.energy = TF.ENERGY_MAX; p.energyStamp = Date.now();
      Progress.save();
      return '';
    },

    expNeeded: function (level) {
      var row = TF.EXP_TABLE[level - 1];
      return row ? row[1] : 0;
    },
    isMaxLevel: function (level) { return level >= TF.EXP_TABLE.length; },

    /* upgrades */
    upgradeCost: function (id) {
      var u = TF.UPGRADES.filter(function (x) { return x.id === id; })[0];
      var lv = Progress.current.upgrades[id];
      return lv >= u.max ? null : u.costs[lv];
    },
    buyUpgrade: function (id) {
      var p = Progress.current, cost = Progress.upgradeCost(id);
      if (cost === null) return 'Already at maximum level.';
      if (p.gold < cost) return 'Not enough gold.';
      p.gold -= cost; p.upgrades[id]++;
      Progress.save();
      return '';
    },

    /* tank stats derived from level + upgrades */
    playerStats: function () {
      var p = Progress.current, u = p.upgrades;
      return {
        maxHp: 130 + (p.level - 1) * 2 + u.armor * 18,
        damage: 20 * (1 + u.damage * 0.12) * (1 + (p.level - 1) * 0.004),
        cooldown: 0.42 * Math.pow(0.92, u.reload),
        speed: 215 * (1 + u.engine * 0.06)
      };
    },

    /* missions */
    missionValue: function (m) { return Progress.current.stats[m.stat] || 0; },
    missionReady: function (m) { return !Progress.current.claimed[m.id] && Progress.missionValue(m) >= m.goal; },
    claimMission: function (id) {
      var p = Progress.current;
      var m = TF.MISSIONS.filter(function (x) { return x.id === id; })[0];
      if (!m || !Progress.missionReady(m)) return null;
      p.claimed[id] = true; p.gold += m.gold; p.gem += m.gem;
      Progress.save();
      return m;
    },
    claimableCount: function () {
      return TF.MISSIONS.filter(Progress.missionReady).length;
    },

    /* apply a finished battle. Returns a summary used by the result screen. */
    applyBattleResult: function (levelId, score, outcome, stats) {
      var p = Progress.current;
      var s = p.stats;
      s.battles++; s.kills += stats.kills; s.props += stats.props; s.bosses += stats.bosses;
      if (outcome === 'victory') s.wins++;
      s.bestScore = Math.max(s.bestScore, score);
      s.bestCombo = Math.max(s.bestCombo, stats.bestCombo);
      if (outcome === 'victory' && levelId >= p.unlocked && levelId < TF.LEVELS.length) p.unlocked = levelId + 1;
      var prevBest = p.best[levelId] || 0;
      if (score > prevBest) p.best[levelId] = score;

      // Leaderboard rule from the original server: only the top RANK_SIZE results count.
      var board = db.board.slice().sort(function (a, b) { return b.score - a.score; });
      var minScore = board.length >= TF.RANK_SIZE ? board[board.length - 1].score : -1;
      var qualifies = score > 0 && (board.length < TF.RANK_SIZE || score > minScore);
      var rank = 0;
      if (qualifies) {
        board.push({ name: p.name, level: p.level, score: score, time: Date.now(), stage: levelId });
        board.sort(function (a, b) { return b.score - a.score; });
        board = board.slice(0, TF.RANK_SIZE);
        db.board = board;
        for (var i = 0; i < board.length; i++) {
          if (board[i].name === p.name && board[i].score === score) { rank = i + 1; break; }
        }
      }
      // Original: qualifying run => gold = score, gem = score / 2, exp = score.
      // Local adaptation: non-qualifying runs earn a 25% consolation instead of nothing.
      var mult = qualifies ? 1 : 0.25;
      var gold = Math.floor(score * mult), gem = Math.floor(score / 2 * mult), exp = Math.floor(score * mult);
      p.gold += gold; p.gem += gem;

      var oldLevel = p.level, levelGold = 0, levelGem = 0;
      p.exp += exp;
      for (var n = 0; n < TF.EXP_TABLE.length; n++) {      // same loop as addPlayerExp()
        var row = TF.EXP_TABLE[p.level - 1];
        if (!TF.EXP_TABLE[p.level]) break;                   // no next level
        if (p.exp < row[1]) break;
        p.exp -= row[1]; p.level++;
        levelGold += row[2]; levelGem += row[3];
      }
      p.gold += levelGold; p.gem += levelGem;
      Progress.save();
      return { qualifies: qualifies, rank: rank, gold: gold, gem: gem, exp: exp,
        oldLevel: oldLevel, newLevel: p.level, levelGold: levelGold, levelGem: levelGem,
        newBest: score > prevBest, unlockedNext: outcome === 'victory' && levelId < TF.LEVELS.length };
    }
  };
})(window.TF);

/* ui.js - DOM screens: loading, login, menu, mission select, HUD, pause, results and dialogs. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cb = {}, hudCache = {}, selectedLevel = 1, modalOnClose = null, tipTimer = null;

  var ICON = {
    energy: '<svg viewBox="0 0 32 32"><path d="M18 2 6 18h8l-2 12 14-18h-9z" fill="#b66bff" stroke="#4b1f80" stroke-width="2" stroke-linejoin="round"/></svg>',
    gem: '<svg viewBox="0 0 32 32"><path d="M16 3 4 12l12 17 12-17z" fill="#4cc9ff" stroke="#0b5a80" stroke-width="2" stroke-linejoin="round"/><path d="M4 12h24M11 12l5 17 5-17M16 3l-5 9M16 3l5 9" stroke="#0b5a80" stroke-width="1.3" fill="none"/></svg>',
    gold: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="#ffc83d" stroke="#8a5a08" stroke-width="2"/><circle cx="16" cy="16" r="7.5" fill="none" stroke="#c98a0c" stroke-width="2"/><path d="M16 11v10M13 13.5h5a1.5 1.5 0 0 1 0 3h-4a1.5 1.5 0 0 0 0 3h5" stroke="#8a5a08" stroke-width="1.6" fill="none"/></svg>',
    trophy: '<svg viewBox="0 0 32 32"><path d="M9 4h14v8a7 7 0 0 1-14 0zM9 7H4v2a5 5 0 0 0 5 5M23 7h5v2a5 5 0 0 1-5 5M16 19v5M10 28h12M12 24h8v4h-8z" fill="#ffc83d" stroke="#8a5a08" stroke-width="2" stroke-linejoin="round"/></svg>',
    scroll: '<svg viewBox="0 0 32 32"><path d="M8 4h16a2 2 0 0 1 2 2v18a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V6a2 2 0 0 1 2-2z" fill="#f3e6c4" stroke="#7a5a2a" stroke-width="2"/><path d="M11 10h10M11 15h10M11 20h6" stroke="#7a5a2a" stroke-width="2" stroke-linecap="round"/></svg>',
    wrench: '<svg viewBox="0 0 32 32"><path d="M22 4a7 7 0 0 0-6 9L5 24a3 3 0 0 0 4 4l11-11a7 7 0 0 0 9-6l-4 3-4-1-1-4 3-4a7 7 0 0 0-1-1z" fill="#9fb0c3" stroke="#3a4656" stroke-width="2" stroke-linejoin="round"/></svg>',
    help: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="#3fb7ff" stroke="#0b5a80" stroke-width="2"/><path d="M12 12.5a4 4 0 1 1 6 3.5c-1.5 1-2 1.7-2 3.5M16 23v1" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>',
    gear: '<svg viewBox="0 0 32 32"><path d="M14 3h4l1 4 3 1.5 3.5-2 2.8 2.8-2 3.5L27 16l4 1v4l-4 1-1.5 3 2 3.5-2.8 2.8-3.5-2L19 31h-4l-1-4-3-1.500-3.500 2-2.800-2.800 2-3.500L5 18l-4-1v-4l4-1 1.500-3-2-3.500 2.800-2.800 3.500 2L13 7z" transform="translate(0 -1) scale(.95)" fill="#dfe8f2" stroke="#3a4656" stroke-width="1.6" stroke-linejoin="round"/><circle cx="16" cy="16" r="4.5" fill="#26323f"/></svg>',
    pause: '<svg viewBox="0 0 32 32"><rect x="8" y="6" width="5.5" height="20" rx="1.5" fill="#fff"/><rect x="18.500" y="6" width="5.500" height="20" rx="1.500" fill="#fff"/></svg>',
    full: '<svg viewBox="0 0 32 32"><path d="M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var TIPS = ['Shoot crates and barrels: explosive barrels hurt every tank nearby.', 'Chain kills within 3 seconds to build a combo multiplier.',
    'Green repair kits, yellow rapid-fire and blue shields drop from wrecks and crates.', 'Keep moving. Enemy tanks lead their shots.',
    'Gold from battles buys upgrades in the Garage.', 'The Giant Tank charges when it flashes red. Sidestep it!'];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.floor(n).toLocaleString('en-US'); }

  var UI = TF.UI = {
    ICON: ICON,

    init: function (callbacks) {
      cb = callbacks;
      Array.prototype.forEach.call(document.querySelectorAll('[data-ico]'), function (el) { el.innerHTML = ICON[el.getAttribute('data-ico')] || ''; });
      $('btn-settings').innerHTML = ICON.gear; $('btn-pause').innerHTML = ICON.pause;
      $('btn-hud-fs').innerHTML = ICON.full; $('btn-menu-fs').innerHTML = ICON.full;
      var fsOk = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
      if (fsOk) { $('btn-hud-fs').classList.remove('hidden'); $('btn-menu-fs').classList.remove('hidden'); }
      UI.fullscreenSupported = fsOk;

      $('login-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var err = TF.Progress.validName($('name-input').value);
        $('login-error').textContent = err;
        if (err) { TF.Audio.deny(); return; }
        cb.login($('name-input').value);
      });
      function bind(id, fn) { $(id).addEventListener('click', function () { TF.Audio.unlock(); TF.Audio.click(); fn(); }); }
      bind('btn-start', function () { UI.showLevels(); });
      bind('btn-levels-back', function () { UI.screen('menu'); });
      bind('btn-deploy', function () { cb.deploy(selectedLevel); });
      bind('btn-settings', function () { UI.showSettings(false); });
      bind('btn-pause-settings', function () { UI.showSettings(true); });
      bind('btn-rank', UI.showRank); bind('btn-missions', UI.showMissions); bind('btn-garage', UI.showGarage); bind('btn-help', UI.showHelp);
      bind('btn-pause', function () { cb.pause(); });
      bind('btn-resume', function () { cb.resume(); });
      bind('btn-restart', function () { cb.restart(); });
      bind('btn-quit', function () {
        UI.modal('Leave battle?', '<p>Your progress in this battle will be lost and no rewards are given.</p>',
          [{ text: 'Keep Fighting', cls: '' }, { text: 'Quit to Menu', cls: 'danger', fn: function () { cb.quit(); } }]);
      });
      bind('btn-next', function () { cb.next(); }); bind('btn-retry', function () { cb.retry(); }); bind('btn-res-menu', function () { cb.menu(); });
      bind('btn-hud-fs', function () { cb.fullscreen(); }); bind('btn-menu-fs', function () { cb.fullscreen(); });
      $('modal-close').addEventListener('click', UI.closeModal);
      $('modal').addEventListener('pointerdown', function (e) { if (e.target === $('modal')) UI.closeModal(); });
    },

    /* ---------- screens ---------- */
    screen: function (name) {
      Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (s) { s.classList.remove('active'); });
      if (name) $('screen-' + name).classList.add('active');
      document.body.classList.toggle('playing', name === null);
      $('hud').classList.toggle('hidden', name !== null);
      UI.closeModal(true);
    },
    setLoading: function (p, text) {
      $('load-fill').style.width = Math.round(p * 100) + '%'; if (text) $('load-text').textContent = text;
      if (!tipTimer) { var i = Math.floor(Math.random() * TIPS.length); $('load-tip').textContent = 'Tip: ' + TIPS[i]; tipTimer = true; }
    },
    showLogin: function (lastName) { $('name-input').value = lastName || ''; $('login-error').textContent = ''; UI.screen('login'); },
    fatal: function (msg) { $('fatal-text').textContent = msg; $('fatal').classList.remove('hidden'); $('fatal').classList.add('active'); },

    /* ---------- main menu ---------- */
    showMenu: function () { UI.screen('menu'); UI.refreshMenu(); },
    refreshMenu: function () {
      var p = TF.Progress.current; if (!p) return;
      TF.Progress.tickEnergy();
      $('pf-level').textContent = p.level; $('pf-name').textContent = p.name;
      var need = TF.Progress.expNeeded(p.level), max = TF.Progress.isMaxLevel(p.level);
      $('pf-exp-fill').style.width = (max ? 100 : Math.min(100, p.exp / need * 100)) + '%';
      $('pf-exp-text').textContent = max ? 'MAX' : fmt(p.exp) + '/' + fmt(need);
      $('res-energy').textContent = p.energy + '/' + TF.ENERGY_MAX; $('lv-energy').textContent = p.energy + '/' + TF.ENERGY_MAX;
      var secs = TF.Progress.energySecondsToNext();
      $('res-energy-timer').textContent = secs > 0 ? '+1 in ' + secs + 's' : '';
      $('res-gem').textContent = fmt(p.gem); $('res-gold').textContent = fmt(p.gold);
      $('dot-missions').classList.toggle('hidden', TF.Progress.claimableCount() === 0);
    },

    /* ---------- mission select ---------- */
    showLevels: function () {
      var p = TF.Progress.current;
      selectedLevel = Math.min(p.unlocked, TF.LEVELS.length);
      UI.screen('levels'); UI.renderLevels(); UI.refreshMenu();
    },
    renderLevels: function () {
      var p = TF.Progress.current, list = $('level-list'); list.innerHTML = '';
      TF.LEVELS.forEach(function (lv) {
        var locked = lv.id > p.unlocked, b = document.createElement('button');
        b.className = 'lv-card' + (locked ? ' locked' : '') + (lv.id === selectedLevel ? ' sel' : '');
        b.innerHTML = (lv.objective === 'boss' ? '<span class="tag">BOSS</span>' : '') +
          '<span class="num">' + lv.id + '</span><span class="nm">' + esc(lv.name) + '</span><span class="muted small">' + esc(lv.desc) + '</span>' +
          '<span class="meta"><span>Time ' + lv.time + 's</span><span>' + (lv.objective === 'boss' ? 'Boss ' + fmt(lv.bossHp) + ' HP' : 'Target ' + lv.target) + '</span></span>' +
          '<span class="meta"><span>' + (locked ? 'Locked: win mission ' + (lv.id - 1) : 'Best: ' + fmt(p.best[lv.id] || 0)) + '</span></span>';
        b.addEventListener('click', function () {
          TF.Audio.unlock();
          if (locked) { TF.Audio.deny(); UI.toast('Win mission ' + (lv.id - 1) + ' to unlock this one.', 'bad'); return; }
          TF.Audio.click(); selectedLevel = lv.id; UI.renderLevels();
        });
        list.appendChild(b);
      });
      var lv = TF.LEVELS[selectedLevel - 1];
      $('level-info').textContent = 'Mission ' + lv.id + ': ' + lv.name + '  |  Costs ' + TF.ENERGY_COST + ' energy';
    },

    /* ---------- HUD ---------- */
    initHud: function (game) {
      hudCache = {}; var lv = game.level;
      $('boss-bar').classList.toggle('hidden', lv.objective !== 'boss');
      $('boss-name').textContent = lv.objective === 'boss' ? TF.ENEMY_TYPES[lv.boss].name : '';
      $('hud-combo').classList.add('hidden'); $('hud-buffs').innerHTML = '';
      UI.updateHud(game);
    },
    updateHud: function (game) {
      var st = game.stats, pl = game.player, lv = game.level, c = hudCache;
      function set(key, id, val, prop) { if (c[key] !== val) { c[key] = val; $(id)[prop || 'textContent'] = val; } }
      set('score', 'hud-score', fmt(st.score));
      set('obj', 'hud-objective', lv.objective === 'kills' ? 'Destroy tanks ' + Math.min(st.kills, lv.target) + '/' + lv.target : 'Destroy the ' + TF.ENEMY_TYPES[lv.boss].name);
      var hpPct = Math.round(pl.hp / pl.maxHp * 100);
      if (c.hp !== hpPct) { c.hp = hpPct; $('hud-hp-fill').style.width = hpPct + '%'; $('hud-hp-fill').style.background = hpPct > 50 ? '' : (hpPct > 25 ? 'linear-gradient(#ffe27a,#e0a020)' : 'linear-gradient(#ff7a6a,#c01f12)'); }
      set('hpt', 'hud-hp-text', Math.ceil(pl.hp) + ' / ' + Math.round(pl.maxHp));
      var t = Math.ceil(game.timeLeft);
      if (c.time !== t) { c.time = t; $('hud-time').textContent = t; $('hud-time').classList.toggle('low', t <= 10); $('hud-ring').style.strokeDashoffset = (119.4 * (1 - Math.max(0, game.timeLeft) / lv.time)).toFixed(1); }
      var combo = st.combo > 1 ? st.combo : 0;
      if (c.combo !== combo) { c.combo = combo; var el = $('hud-combo'); el.classList.toggle('hidden', !combo); if (combo) { el.textContent = 'COMBO x' + combo; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; } }
      var buffs = (pl.rapid > 0 ? 'R' : '') + (pl.shield > 1.2 ? 'S' : '');
      if (c.buffs !== buffs) { c.buffs = buffs; $('hud-buffs').innerHTML = (pl.rapid > 0 ? '<span class="buff" style="color:#ffd23f">RAPID FIRE</span>' : '') + (pl.shield > 1.2 ? '<span class="buff" style="color:#4cc9ff">SHIELD</span>' : ''); }
      if (game.boss) {
        var b = game.boss, bp = Math.max(0, b.hp / b.maxHp * 100);
        if (c.bossw2 !== bp.toFixed(1)) { c.bossw2 = bp.toFixed(1); $('boss-fill').style.width = bp.toFixed(1) + '%'; }
        set('bosst', 'boss-text', Math.ceil(b.hp) + '/' + b.maxHp);
      }
    },
    flashDamage: function () { var el = $('damage-flash'); el.classList.add('on'); setTimeout(function () { el.classList.remove('on'); }, 60); },
    countdown: function (n) {
      var el = $('countdown'); el.textContent = n > 0 ? n : 'GO!';
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      TF.Audio.countdown(n === 0);
    },

    /* ---------- pause / result ---------- */
    showPause: function () { UI.screen('pause'); document.body.classList.add('playing'); $('hud').classList.remove('hidden'); },
    hidePause: function () { UI.screen(null); },
    showResult: function (result, sum) {
      var win = result.outcome === 'victory', st = result.stats, lv = TF.LEVELS[result.levelId - 1];
      var title = $('res-title'); title.className = win ? 'win' : (result.outcome === 'timeout' ? 'time' : 'lose');
      title.textContent = win ? 'Victory!' : (result.outcome === 'timeout' ? "Time's Up" : 'Tank Destroyed');
      $('res-sub').textContent = 'Mission ' + lv.id + ' - ' + lv.name;
      $('res-score').textContent = fmt(result.score);
      var rows = [['Tanks destroyed', st.kills + ' (' + fmt(st.killScore) + ')'], ['Crates & barrels', st.props + ' (' + fmt(st.propScore) + ')'], ['Best combo', 'x' + st.bestCombo]];
      if (win) { rows.push(['Mission bonus', '+' + fmt(st.bonus)]); rows.push(['Time bonus', '+' + fmt(st.timeBonus)]); }
      $('res-table').innerHTML = rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('');
      $('res-rewards').innerHTML = '<div class="res"><span class="ico">' + ICON.gold + '</span><b>+' + fmt(sum.gold + sum.levelGold) + '</b></div>' +
        '<div class="res"><span class="ico">' + ICON.gem + '</span><b>+' + fmt(sum.gem + sum.levelGem) + '</b></div>' +
        '<div class="res"><b>EXP +' + fmt(sum.exp) + '</b></div>';
      var notes = [];
      if (sum.qualifies) notes.push('<div class="good">Leaderboard rank #' + sum.rank + '! Full rewards earned.</div>');
      else notes.push('<div class="info">Not in the top ' + TF.RANK_SIZE + ': 25% consolation rewards.</div>');
      if (sum.newLevel > sum.oldLevel) notes.push('<div class="good">LEVEL UP! ' + sum.oldLevel + ' &rarr; ' + sum.newLevel + ' (+' + fmt(sum.levelGold) + ' gold, +' + fmt(sum.levelGem) + ' gems)</div>');
      if (sum.newBest) notes.push('<div class="good">New personal best!</div>');
      if (win && result.levelId < TF.LEVELS.length) notes.push('<div class="good">Mission ' + (result.levelId + 1) + ' unlocked.</div>');
      $('res-notes').innerHTML = notes.join('');
      $('btn-next').classList.toggle('hidden', !(win && result.levelId < TF.LEVELS.length));
      $('btn-retry').textContent = 'Retry (' + TF.ENERGY_COST + ' energy)';
      UI.screen('result');
      document.body.classList.remove('playing');
    },

    /* ---------- dialogs ---------- */
    modal: function (title, html, buttons, onClose) {
      $('modal-title').textContent = title; $('modal-body').innerHTML = html;
      var foot = $('modal-foot'); foot.innerHTML = ''; modalOnClose = onClose || null;
      (buttons || []).forEach(function (b) {
        var el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.text;
        el.addEventListener('click', function () { TF.Audio.click(); UI.closeModal(); if (b.fn) b.fn(); });
        foot.appendChild(el);
      });
      $('modal').classList.remove('hidden');
      return $('modal-body');
    },
    closeModal: function (silent) {
      if ($('modal').classList.contains('hidden')) return;
      $('modal').classList.add('hidden');
      var f = modalOnClose; modalOnClose = null; if (f && silent !== true) f();
    },
    toast: function (msg, kind) {
      var el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.textContent = msg;
      $('toasts').appendChild(el); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3100);
    },

    showRank: function () {
      var board = TF.Progress.leaderboard(), me = TF.Progress.current.name, html;
      if (!board.length) html = '<p class="muted">No battles recorded yet. Deploy and claim the first spot!</p>';
      else html = '<table class="rank-table"><tr><th>#</th><th>Commander</th><th>Lv</th><th>Mission</th><th style="text-align:right">Score</th></tr>' +
        board.map(function (e, i) { return '<tr class="' + (e.name === me ? 'me' : '') + '"><td class="r">' + (i + 1) + '</td><td>' + esc(e.name) + '</td><td>' + e.level + '</td><td>' + (e.stage || '-') + '</td><td class="s">' + fmt(e.score) + '</td></tr>'; }).join('') + '</table>';
      html += '<p class="muted small">Top ' + TF.RANK_SIZE + ' scores recorded on this device.</p>';
      UI.modal('Leaderboard', html, []);
    },

    showMissions: function () {
      var P = TF.Progress, p = P.current;
      function render() {
        var html = TF.MISSIONS.map(function (m) {
          var v = Math.min(P.missionValue(m), m.goal), done = !!p.claimed[m.id], ready = P.missionReady(m);
          return '<div class="row"><div class="grow"><div class="t">' + esc(m.name) + '</div><div class="d">' + esc(m.desc) + '</div><div class="bar"><i style="width:' + (v / m.goal * 100) + '%"></i></div>' +
            '<div class="d">' + fmt(v) + ' / ' + fmt(m.goal) + ' &middot; Reward: ' + fmt(m.gold) + ' gold, ' + m.gem + ' gems</div></div>' +
            '<button class="btn small ' + (ready ? 'primary' : '') + '" data-claim="' + m.id + '" ' + (ready ? '' : 'disabled') + '>' + (done ? 'Claimed' : (ready ? 'Claim' : 'Locked')) + '</button></div>';
        }).join('');
        var body = UI.modal('Missions', html, []);
        Array.prototype.forEach.call(body.querySelectorAll('[data-claim]'), function (b) {
          b.addEventListener('click', function () {
            var m = P.claimMission(b.getAttribute('data-claim'));
            if (m) { TF.Audio.pickup(); UI.toast('Reward claimed: ' + fmt(m.gold) + ' gold, ' + m.gem + ' gems', 'good'); render(); UI.refreshMenu(); }
          });
        });
      }
      render();
    },

    showGarage: function () {
      var P = TF.Progress, p = P.current;
      function render() {
        var html = TF.UPGRADES.map(function (u) {
          var lv = p.upgrades[u.id], cost = P.upgradeCost(u.id), pips = '';
          for (var i = 0; i < u.max; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
          return '<div class="row"><div class="grow"><div class="t">' + esc(u.name) + ' <span class="muted small">Lv ' + lv + '/' + u.max + '</span></div><div class="d">' + esc(u.desc) + '</div><div class="pips">' + pips + '</div></div>' +
            '<button class="btn small primary" data-up="' + u.id + '" ' + (cost === null ? 'disabled' : '') + '>' + (cost === null ? 'MAX' : fmt(cost) + ' gold') + '</button></div>';
        }).join('');
        html += '<div class="row"><div class="grow"><div class="t">Refill Energy</div><div class="d">Restore energy to ' + TF.ENERGY_MAX + ' (' + p.energy + ' now)</div></div>' +
          '<button class="btn small" data-refill="1">' + TF.ENERGY_REFILL_GEM_COST + ' gems</button></div>';
        html += '<div class="muted small">You have ' + fmt(p.gold) + ' gold and ' + fmt(p.gem) + ' gems.</div>';
        var body = UI.modal('Garage', html, []);
        Array.prototype.forEach.call(body.querySelectorAll('[data-up]'), function (b) {
          b.addEventListener('click', function () {
            var err = P.buyUpgrade(b.getAttribute('data-up'));
            if (err) { TF.Audio.deny(); UI.toast(err, 'bad'); } else { TF.Audio.levelUp(); UI.toast('Upgrade installed!', 'good'); render(); UI.refreshMenu(); }
          });
        });
        body.querySelector('[data-refill]').addEventListener('click', function () {
          var err = P.refillEnergy();
          if (err) { TF.Audio.deny(); UI.toast(err, 'bad'); } else { TF.Audio.pickup(); UI.toast('Energy refilled!', 'good'); render(); UI.refreshMenu(); }
        });
      }
      render();
    },

    showHelp: function () {
      var html = '<div class="help"><h4>Objective</h4><ul><li>Destroy enemy tanks (or the Giant Tank) before the timer runs out.</li><li>Score points, level up, and climb the leaderboard.</li></ul>' +
        '<h4>Desktop controls</h4><ul><li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys: drive</li><li>Mouse: aim &middot; Click or <kbd>Space</kbd>: fire</li><li><kbd>Esc</kbd> / <kbd>P</kbd>: pause &middot; <kbd>M</kbd>: mute &middot; <kbd>F</kbd>: fullscreen</li></ul>' +
        '<h4>Touch controls</h4><ul><li>Left thumb: virtual joystick (or D-pad in Settings)</li><li>Right thumb: hold FIRE. Tap to auto-aim, or drag the button to aim manually.</li></ul>' +
        '<h4>Battlefield</h4><ul><li>White crates break and can drop pickups. Red barrels explode and hurt everyone nearby.</li><li><b style="color:#5df28a">Repair</b>, <b style="color:#ffd23f">Rapid Fire</b> and <b style="color:#4cc9ff">Shield</b> pickups help you survive.</li><li>Kill tanks quickly in a row for a combo multiplier.</li></ul>' +
        '<h4>Progression</h4><ul><li>Battle score becomes gold, gems and EXP. Top-20 scores earn full rewards.</li><li>Energy regenerates by 1 every 30 seconds. Spend gold in the Garage.</li></ul>' +
        '<h4>About</h4><p class="muted small">A browser conversion of the zfoo "The Fight of Tanks" demo. Its server rules (EXP table, leaderboard, rewards, energy) are re-created locally. The original game has no real-time multiplayer, so this version is single-player.</p></div>';
      UI.modal('How to Play', html, [{ text: 'Got it', cls: 'primary' }]);
    },

    showSettings: function (inBattle) {
      var s = TF.Progress.settings();
      function row(label, ctl) { return '<div class="set-row"><label>' + label + '</label>' + ctl + '</div>'; }
      function sw(id, on) { return '<input type="checkbox" class="switch" id="' + id + '" ' + (on ? 'checked' : '') + '>'; }
      function seg(id, opts, cur) { return '<div class="seg" id="' + id + '">' + opts.map(function (o) { return '<button data-v="' + o[0] + '" class="' + (o[0] === cur ? 'on' : '') + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
      var html = row('Music volume', '<input type="range" id="set-music" min="0" max="1" step="0.05" value="' + s.music + '">') +
        row('Effects volume', '<input type="range" id="set-sfx" min="0" max="1" step="0.05" value="' + s.sfx + '">') +
        row('Graphics', seg('set-quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']], s.quality)) +
        row('Touch controls', seg('set-controls', [['joystick', 'Joystick'], ['dpad', 'D-Pad']], s.controls)) +
        row('Aim assist (touch / keyboard)', sw('set-assist', s.aimAssist)) +
        row('Auto-fire (touch)', sw('set-autofire', s.autoFire)) +
        row('Vibration on hit', sw('set-vib', s.vibration)) +
        row('Show FPS', sw('set-fps', s.showFps));
      var btns = [];
      if (UI.fullscreenSupported) btns.push({ text: 'Toggle Fullscreen', fn: function () { cb.fullscreen(); } });
      if (!inBattle) { btns.push({ text: 'Switch Commander', fn: function () { cb.logout(); } }); btns.push({ text: 'Reset Progress', cls: 'danger', fn: function () {
        UI.modal('Reset progress?', '<p>This erases your level, currency, upgrades and scores for this commander.</p>', [{ text: 'Cancel' }, { text: 'Reset', cls: 'danger', fn: function () { cb.resetProgress(); } }]); } }); }
      btns.push({ text: 'Done', cls: 'primary' });
      var body = UI.modal('Settings', html, btns, function () { TF.Progress.save(); });
      function bindSeg(id, key) {
        Array.prototype.forEach.call(body.querySelectorAll('#' + id + ' button'), function (b) {
          b.addEventListener('click', function () {
            TF.Audio.click(); s[key] = b.getAttribute('data-v');
            Array.prototype.forEach.call(body.querySelectorAll('#' + id + ' button'), function (o) { o.classList.toggle('on', o === b); });
            cb.settingsChanged();
          });
        });
      }
      bindSeg('set-quality', 'quality'); bindSeg('set-controls', 'controls');
      function bindRange(id, key) { $(id).addEventListener('input', function () { s[key] = parseFloat(this.value); cb.settingsChanged(); }); $(id).addEventListener('change', function () { TF.Audio.click(); }); }
      function bindSwitch(id, key) { $(id).addEventListener('change', function () { s[key] = this.checked; TF.Audio.click(); cb.settingsChanged(); }); }
      bindRange('set-music', 'music'); bindRange('set-sfx', 'sfx');
      bindSwitch('set-assist', 'aimAssist'); bindSwitch('set-autofire', 'autoFire'); bindSwitch('set-vib', 'vibration'); bindSwitch('set-fps', 'showFps');
    }
  };
})(window.TF);

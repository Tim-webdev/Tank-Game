/* main.js - bootstrap, game flow (menu <-> battle), main loop and settings. */
(function (TF) {
  'use strict';
  var canvas, game, wrap, last = 0, acc = 0, STEP = 1 / 60, running = false, currentLevel = 1, muted = false, inBattle = false, started = false;

  function boot() {
    canvas = document.getElementById('game-canvas'); wrap = document.getElementById('game-wrap');
    if (!canvas.getContext || !canvas.getContext('2d')) { TF.UI.fatal('Your browser does not support HTML5 canvas.'); return; }
    TF.Progress.load();
    game = new TF.Game(canvas); TF.game = game;
    TF.UI.init({
      login: doLogin, deploy: deploy, pause: pauseBattle, resume: resumeBattle, restart: restartBattle, quit: quitBattle,
      next: function () { deploy(currentLevel + 1); }, retry: function () { deploy(currentLevel); }, menu: toMenu,
      settingsChanged: applySettings, fullscreen: toggleFullscreen, logout: logout, resetProgress: resetProgress
    });
    TF.Controls.init({ pause: function () { if (inBattle) (game.state === 'paused' ? resumeBattle : pauseBattle)(); }, mute: toggleMute, fullscreen: toggleFullscreen });
    game.hooks.onCountdown = function (n) { TF.UI.countdown(n); };
    game.hooks.onHit = function () {
      TF.UI.flashDamage();
      var s = TF.Progress.settings(); if (s.vibration && navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
    };
    game.hooks.onEnd = onBattleEnd;
    applySettings();

    window.addEventListener('resize', resize); window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap);
    document.addEventListener('visibilitychange', function () { if (document.hidden && inBattle && game.state === 'playing') pauseBattle(); });
    window.addEventListener('blur', function () { if (inBattle && game.state === 'playing') pauseBattle(); });
    document.addEventListener('fullscreenchange', resize); document.addEventListener('webkitfullscreenchange', resize);
    window.addEventListener('error', function (e) { if (e && e.message && !/ResizeObserver/.test(e.message)) TF.UI.fatal('Unexpected error: ' + e.message); });
    resize();

    // loading: build sprites, then show login
    var t0 = performance.now();
    TF.UI.screen('loading'); TF.UI.setLoading(0.05, 'Loading assets...');
    TF.Render.buildSprites(function (p) { TF.UI.setLoading(0.1 + p * 0.7, 'Painting tanks...'); }, function () {
      TF.UI.setLoading(0.85, 'Building battlefield...');
      setTimeout(function () {
        game.startAttract(); TF.UI.setLoading(1, 'Ready!');
        setTimeout(function () { TF.UI.showLogin(TF.Progress.lastName()); }, Math.max(100, 500 - (performance.now() - t0)));
      }, 30);
    });
    running = true; requestAnimationFrame(frame);
    setInterval(function () { if (TF.Progress.current && !inBattle) TF.UI.refreshMenu(); }, 1000);
    if (!TF.Progress.persistent()) setTimeout(function () { TF.UI.toast('Saving is unavailable in this browser. Progress will be lost on reload.', 'bad'); }, 1500);
  }

  function resize() { game.resize(wrap.clientWidth || window.innerWidth, wrap.clientHeight || window.innerHeight); }

  function applySettings() {
    var s = TF.Progress.settings();
    TF.Audio.setVolumes(s.music, muted ? 0 : s.sfx);
    if (muted) TF.Audio.setVolumes(0, 0);
    game.setQuality(s.quality === 'medium' ? 'medium' : s.quality);
    game.settings.showFps = s.showFps; game.settings.aimAssist = s.aimAssist;
    TF.Controls.setScheme(s.controls); TF.Controls.autoFire = s.autoFire;
  }
  function toggleMute() {
    muted = !muted; var s = TF.Progress.settings();
    TF.Audio.setVolumes(muted ? 0 : s.music, muted ? 0 : s.sfx);
    TF.UI.toast(muted ? 'Sound muted' : 'Sound on');
  }
  function toggleFullscreen() {
    var d = document, el = d.documentElement;
    try {
      if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); }
      else if (el.requestFullscreen || el.webkitRequestFullscreen) {
        var p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
        if (p && p.then) p.then(function () { if (screen.orientation && screen.orientation.lock && TF.Controls.touchMode) screen.orientation.lock('landscape').catch(function () {}); }).catch(function () { TF.UI.toast('Fullscreen was blocked by the browser.', 'bad'); });
      } else TF.UI.toast('Fullscreen is not supported here.', 'bad');
    } catch (e) { TF.UI.toast('Fullscreen is not available.', 'bad'); }
  }

  /* ---------- flow ---------- */
  function doLogin(name) {
    TF.Audio.unlock(); TF.Audio.click();
    TF.Progress.login(name); applySettings();
    TF.Audio.playMusic(3);
    TF.UI.showMenu();
    var p = TF.Progress.current;
    if (!p.seenHelp) { p.seenHelp = true; TF.Progress.save(); setTimeout(TF.UI.showHelp, 300); }
  }
  function logout() { TF.Progress.logout(); TF.UI.showLogin(''); }
  function resetProgress() { TF.Progress.resetCurrent(); TF.UI.showMenu(); TF.UI.toast('Progress reset.', 'good'); }

  function toMenu() {
    inBattle = false; TF.Controls.enabled = false; TF.Controls.reset();
    game.startAttract(); TF.Audio.playMusic(3); TF.UI.showMenu();
  }
  function deploy(levelId) {
    var P = TF.Progress, p = P.current;
    levelId = Math.max(1, Math.min(levelId, TF.LEVELS.length));
    if (levelId > p.unlocked) { TF.UI.toast('That mission is still locked.', 'bad'); return; }
    if (!P.spendEnergy(TF.ENERGY_COST)) {
      TF.Audio.deny();
      TF.UI.modal('Not enough energy', '<p>Each deployment costs ' + TF.ENERGY_COST + ' energy. You have ' + p.energy + '. Energy regenerates by 1 every ' + TF.ENERGY_REGEN_SECONDS + ' seconds.</p><p class="muted small">You can also refill it in the Garage for ' + TF.ENERGY_REFILL_GEM_COST + ' gems.</p>',
        [{ text: 'Refill (' + TF.ENERGY_REFILL_GEM_COST + ' gems)', cls: 'primary', fn: function () {
          var err = P.refillEnergy(); if (err) { TF.UI.toast(err, 'bad'); } else { TF.UI.toast('Energy refilled!', 'good'); TF.UI.refreshMenu(); } } }, { text: 'Close' }]);
      return;
    }
    currentLevel = levelId; inBattle = true; TF.Controls.reset(); TF.Controls.enabled = true;
    game.startBattle(levelId);
    TF.UI.screen(null); TF.UI.initHud(game);
    TF.Audio.playMusic(TF.LEVELS[levelId - 1].music);
    acc = 0;
  }
  function pauseBattle() {
    if (!inBattle || game.state === 'paused' || game.state === 'ended') return;
    if (game.state !== 'playing' && game.state !== 'countdown') return;
    game.prevState = game.state; game.state = 'paused'; TF.Controls.reset(); TF.UI.showPause();
  }
  function resumeBattle() {
    if (game.state !== 'paused') return;
    TF.UI.closeModal(true); game.state = game.prevState || 'playing'; TF.UI.hidePause(); last = performance.now();
  }
  function restartBattle() { TF.UI.closeModal(true); inBattle = false; game.state = 'idle'; deploy(currentLevel); }
  function quitBattle() { toMenu(); }

  function onBattleEnd(result) {
    inBattle = false; TF.Controls.enabled = false; TF.Controls.reset();
    var sum = TF.Progress.applyBattleResult(result.levelId, result.score, result.outcome, result.stats);
    TF.UI.showResult(result, sum);
    if (sum.newLevel > sum.oldLevel) setTimeout(function () { TF.Audio.levelUp(); }, 600);
    TF.Audio.playMusic(3);
  }

  /* ---------- main loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
    if (document.hidden) return;
    var st = game.state;
    if (st !== 'paused' && st !== 'idle') {
      if (inBattle && st === 'playing') {
        var C = TF.Controls, inp = game.input;
        inp.move = C.getMove(); inp.aim = C.getAim(); inp.firing = C.isFiring();
        inp.assist = game.settings.aimAssist; inp.autoAim = C.touchMode && game.settings.aimAssist;
      }
      acc += dt; var steps = 0;
      while (acc >= STEP && steps < 3) { game.update(STEP); acc -= STEP; steps++; }
      if (steps === 3) acc = 0;
    }
    game.render();
    if (inBattle && game.stats && game.level) TF.UI.updateHud(game);
  }

  window.addEventListener('DOMContentLoaded', function () {
    try { boot(); } catch (e) { console.error(e); TF.UI.fatal('Failed to start: ' + e.message); }
  });
})(window.TF);

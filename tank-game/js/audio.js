/* audio.js - fully procedural sound effects and background music (Web Audio API).
 * No audio files are needed, which keeps the game tiny and fast to load. */
window.TF = window.TF || {};
(function (TF) {
  'use strict';

  var ctx = null, master = null, musicGain = null, sfxGain = null, noiseBuf = null;
  var vol = { music: 0.5, sfx: 0.8 };
  var lastPlay = {};
  var musicTimer = null, curTrack = -1, nextStepTime = 0, step = 0, desiredTrack = -1;

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* Each track: tempo, bar roots (semitones from A2=45), scale, and 16-step patterns. */
  var TRACKS = [
    { name: 'Giant Tank', bpm: 132, base: 40, roots: [0, 0, -4, -2], scale: [0, 3, 5, 7, 10, 12, 15],
      bass: [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0], lead: [4,-1,5,-1, 4,-1,2,-1, 5,-1,6,-1, 4,2,1,-1],
      kick: [1,0,0,0, 1,0,0,0, 1,0,0,1, 1,0,0,0], snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1], hat: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1], wave: 'sawtooth' },
    { name: 'Desert Run', bpm: 112, base: 45, roots: [0, -2, -4, -2], scale: [0, 2, 3, 7, 9, 12, 14],
      bass: [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0], lead: [0,-1,2,3, -1,2,-1,0, 3,-1,4,-1, 2,-1,1,-1],
      kick: [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0], snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], hat: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,1,1,0], wave: 'square' },
    { name: 'Iron March', bpm: 100, base: 43, roots: [0, 3, -2, -4], scale: [0, 2, 3, 5, 7, 8, 10],
      bass: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0], lead: [2,-1,-1,4, -1,-1,3,-1, 2,-1,-1,1, -1,0,-1,-1],
      kick: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0], snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], hat: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,1], wave: 'triangle' },
    { name: 'Headquarters', bpm: 90, base: 45, roots: [0, -4, -2, -5], scale: [0, 3, 5, 7, 10, 12, 14],
      bass: [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0], lead: [3,-1,-1,-1, 4,-1,-1,2, -1,-1,3,-1, -1,1,-1,-1],
      kick: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0], snare: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0], hat: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0], wave: 'triangle' }
  ];

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = vol.music * 0.35; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = vol.sfx; sfxGain.connect(master);
      var len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; return false; }
    return true;
  }

  function gate(name, ms) {            // limit how often a sound can retrigger
    var now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < ms) return false;
    lastPlay[name] = now; return true;
  }
  function tone(type, f0, f1, dur, gain, delay, dest) {
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, gain, f0, f1, type, delay, dest) {
    var t = ctx.currentTime + (delay || 0);
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || sfxGain);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  var Audio = TF.Audio = {
    unlock: function () {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (desiredTrack >= 0 && curTrack !== desiredTrack) Audio.playMusic(desiredTrack);
    },
    setVolumes: function (music, sfx) {
      vol.music = music; vol.sfx = sfx;
      if (ctx) { musicGain.gain.value = music * 0.35; sfxGain.gain.value = sfx; }
    },
    suspend: function () { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume: function () { if (ctx && ctx.state === 'suspended') ctx.resume(); },

    /* ---- sound effects ---- */
    shoot: function () {
      if (!ctx || !gate('shoot', 40)) return;
      noise(0.16, 0.5, 2600, 200, 'lowpass');
      tone('square', 220, 70, 0.14, 0.25);
    },
    enemyShoot: function () {
      if (!ctx || !gate('eshoot', 70)) return;
      noise(0.14, 0.22, 1800, 160, 'lowpass');
      tone('sawtooth', 160, 60, 0.12, 0.1);
    },
    bigShoot: function () {
      if (!ctx || !gate('bshoot', 80)) return;
      noise(0.4, 0.7, 1400, 80, 'lowpass');
      tone('sawtooth', 110, 35, 0.35, 0.35);
    },
    hit: function () {
      if (!ctx || !gate('hit', 50)) return;
      noise(0.08, 0.3, 4000, 800, 'bandpass'); tone('square', 520, 180, 0.07, 0.12);
    },
    playerHit: function () {
      if (!ctx || !gate('phit', 90)) return;
      noise(0.22, 0.5, 900, 120, 'lowpass'); tone('sawtooth', 140, 50, 0.2, 0.3);
    },
    crate: function () {
      if (!ctx || !gate('crate', 50)) return;
      noise(0.18, 0.4, 3000, 400, 'bandpass'); tone('triangle', 300, 120, 0.1, 0.12);
    },
    explode: function (size) {
      if (!ctx || !gate('expl', 60)) return;
      var s = size || 1;
      noise(0.5 + 0.35 * s, 0.9, 2200, 60, 'lowpass');
      tone('sine', 120, 28, 0.45 + 0.3 * s, 0.7);
      if (s > 1.5) noise(1.2, 0.7, 900, 40, 'lowpass', 0.08);
    },
    pickup: function () {
      if (!ctx) return;
      tone('square', 660, 660, 0.08, 0.18); tone('square', 990, 990, 0.12, 0.18, 0.07);
    },
    click: function () { if (ctx && gate('click', 30)) tone('square', 520, 380, 0.05, 0.12); },
    deny: function () { if (ctx) { tone('sawtooth', 180, 120, 0.12, 0.18); tone('sawtooth', 140, 90, 0.16, 0.18, 0.1); } },
    countdown: function (go) {
      if (!ctx) return;
      tone('square', go ? 880 : 440, go ? 880 : 440, go ? 0.35 : 0.14, 0.22);
    },
    levelUp: function () {
      if (!ctx) return;
      [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, f, 0.22, 0.28, i * 0.1); });
    },
    victory: function () {
      if (!ctx) return;
      [523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone('square', f, f, 0.2, 0.2, i * 0.13); });
    },
    defeat: function () {
      if (!ctx) return;
      [392, 349, 311, 262].forEach(function (f, i) { tone('sawtooth', f, f * 0.97, 0.35, 0.2, i * 0.22); });
    },

    /* ---- music ---- */
    playMusic: function (idx) {
      desiredTrack = idx;
      if (!ctx) return;
      if (curTrack === idx && musicTimer) return;
      Audio.stopMusic(true);
      curTrack = idx; step = 0; nextStepTime = ctx.currentTime + 0.1;
      musicTimer = setInterval(schedule, 90);
    },
    stopMusic: function (keepDesired) {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      curTrack = -1;
      if (!keepDesired) desiredTrack = -1;
    },
    trackCount: function () { return TRACKS.length; }
  };

  function schedule() {
    if (!ctx || curTrack < 0) return;
    var tr = TRACKS[curTrack];
    var spb = 60 / tr.bpm / 4;                       // seconds per 16th
    while (nextStepTime < ctx.currentTime + 0.35) {
      var i = step % 16, bar = Math.floor(step / 16) % tr.roots.length;
      var root = tr.base + tr.roots[bar], t = nextStepTime - ctx.currentTime;
      if (tr.bass[i]) tone(tr.wave, mtof(root), mtof(root), spb * 1.7, 0.5, t, musicGain);
      var li = tr.lead[i];
      if (li >= 0) tone(tr.wave === 'square' ? 'triangle' : 'square', mtof(root + 24 + tr.scale[li % tr.scale.length]), 0, spb * 1.9, 0.16, t, musicGain);
      if (tr.kick[i]) tone('sine', 140, 40, 0.16, 0.9, t, musicGain);
      if (tr.snare[i]) noise(0.12, 0.35, 3200, 900, 'bandpass', t, musicGain);
      if (tr.hat[i]) noise(0.04, 0.12, 9000, 7000, 'highpass', t, musicGain);
      step++; nextStepTime += spb;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) Audio.suspend(); else Audio.resume();
  });
})(window.TF);

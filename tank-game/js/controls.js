/* controls.js - keyboard, mouse and touch input (virtual joystick, fire button, D-pad). */
window.TF = window.TF || {};
(function (TF) {
  'use strict';

  var keys = {};
  var dpad = { up: false, down: false, left: false, right: false };
  var joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, radius: 54 };
  var fireTouch = { id: -1, cx: 0, cy: 0, active: false, aiming: false, angle: 0 };
  var mouse = { x: 0, y: 0, active: false, down: false };
  var els = {};
  var hooks = { pause: function () {}, mute: function () {}, fullscreen: function () {} };

  var Controls = TF.Controls = {
    enabled: false,       // true only while a battle is running
    touchMode: false,
    mouse: mouse,
    autoFire: false,

    init: function (h) {
      Object.assign(hooks, h || {});
      els.wrap = document.getElementById('game-wrap');
      els.canvas = document.getElementById('game-canvas');
      els.joyZone = document.getElementById('joy-zone');
      els.joyBase = document.getElementById('joy-base');
      els.joyKnob = document.getElementById('joy-knob');
      els.dpad = document.getElementById('dpad');
      els.fire = document.getElementById('btn-fire');
      els.fireKnob = document.getElementById('fire-knob');

      Controls.touchMode = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      applyTouchMode();

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', Controls.reset);

      // mouse aim / fire on the canvas
      els.canvas.addEventListener('pointermove', onCanvasMove);
      els.canvas.addEventListener('pointerdown', onCanvasDown);
      window.addEventListener('pointerup', onWindowUp);
      window.addEventListener('pointercancel', onWindowUp);
      els.wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

      // any real touch turns on the touch controls
      window.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'touch' && !Controls.touchMode) { Controls.touchMode = true; applyTouchMode(); }
      }, true);

      // joystick
      els.joyZone.addEventListener('pointerdown', onJoyDown);
      els.joyZone.addEventListener('pointermove', onJoyMove);
      els.joyZone.addEventListener('pointerup', onJoyUp);
      els.joyZone.addEventListener('pointercancel', onJoyUp);

      // fire button (drag to aim)
      els.fire.addEventListener('pointerdown', onFireDown);
      els.fire.addEventListener('pointermove', onFireMove);
      els.fire.addEventListener('pointerup', onFireUp);
      els.fire.addEventListener('pointercancel', onFireUp);

      // d-pad
      Array.prototype.forEach.call(els.dpad.querySelectorAll('button'), function (b) {
        var dir = b.getAttribute('data-dir');
        function on(e) { e.preventDefault(); dpad[dir] = true; b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch (x) {} }
        function off() { dpad[dir] = false; b.classList.remove('down'); }
        b.addEventListener('pointerdown', on);
        b.addEventListener('pointerup', off);
        b.addEventListener('pointercancel', off);
        b.addEventListener('lostpointercapture', off);
      });
    },

    setScheme: function (scheme) { document.body.setAttribute('data-controls', scheme); },

    reset: function () {
      keys = {}; dpad.up = dpad.down = dpad.left = dpad.right = false;
      joy.id = -1; joy.x = joy.y = 0; fireTouch.id = -1; fireTouch.active = false; fireTouch.aiming = false;
      mouse.down = false;
      if (els.joyBase) { els.joyBase.classList.remove('active'); els.joyBase.style.left = ''; els.joyBase.style.top = ''; els.joyKnob.style.transform = 'translate(-50%,-50%)'; }
      if (els.fire) els.fire.classList.remove('down');
      if (els.fireKnob) els.fireKnob.style.transform = '';
      Array.prototype.forEach.call(document.querySelectorAll('#dpad button'), function (b) { b.classList.remove('down'); });
    },

    /* movement vector, length <= 1 */
    getMove: function () {
      var x = 0, y = 0;
      if (keys.KeyA || keys.ArrowLeft || dpad.left) x -= 1;
      if (keys.KeyD || keys.ArrowRight || dpad.right) x += 1;
      if (keys.KeyW || keys.ArrowUp || dpad.up) y -= 1;
      if (keys.KeyS || keys.ArrowDown || dpad.down) y += 1;
      if (x !== 0 && y !== 0) { x *= 0.7071; y *= 0.7071; }
      if (joy.id !== -1) {
        var jx = joy.x / joy.radius, jy = joy.y / joy.radius, m = Math.sqrt(jx * jx + jy * jy);
        if (m > 0.12) { if (m > 1) { jx /= m; jy /= m; } x = jx; y = jy; }
      }
      return { x: x, y: y };
    },
    isFiring: function () {
      return !!(keys.Space || mouse.down || fireTouch.active || (Controls.autoFire && Controls.touchMode));
    },
    /* explicit aim: returns {type:'pointer',x,y} | {type:'stick',angle} | null */
    getAim: function () {
      if (fireTouch.active && fireTouch.aiming) return { type: 'stick', angle: fireTouch.angle };
      if (mouse.active && !Controls.touchMode) return { type: 'pointer', x: mouse.x, y: mouse.y };
      return null;
    },
    /* position info for drawing the touch aim marker */
    firePressed: function () { return fireTouch.active; }
  };

  function applyTouchMode() { document.body.classList.toggle('touch', Controls.touchMode); }

  /* ---------- keyboard ---------- */
  var BLOCK = { Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  function onKeyDown(e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (Controls.enabled && BLOCK[e.code]) e.preventDefault();
    if (e.repeat) { return; }
    if (Controls.touchMode && /^(Key[WASD]|Arrow|Space)/.test(e.code)) { Controls.touchMode = false; applyTouchMode(); }
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'KeyP') hooks.pause();
    else if (e.code === 'KeyM') hooks.mute();
    else if (e.code === 'KeyF') hooks.fullscreen();
  }
  function onKeyUp(e) { keys[e.code] = false; }

  /* ---------- mouse ---------- */
  function canvasPos(e) {
    var r = els.canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  }
  function onCanvasMove(e) {
    if (e.pointerType !== 'mouse') return;
    canvasPos(e); mouse.active = true;
    if (Controls.touchMode) { Controls.touchMode = false; applyTouchMode(); }
  }
  function onCanvasDown(e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    canvasPos(e); mouse.active = true; mouse.down = true;
  }
  function onWindowUp(e) { if (e.pointerType === 'mouse') mouse.down = false; }

  /* ---------- virtual joystick ---------- */
  function onJoyDown(e) {
    if (e.pointerType === 'mouse' || joy.id !== -1) return;
    e.preventDefault();
    var r = els.joyZone.getBoundingClientRect();
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    els.joyBase.style.left = (e.clientX - r.left) + 'px';
    els.joyBase.style.top = (e.clientY - r.top) + 'px';
    els.joyKnob.style.transform = 'translate(-50%,-50%)';
    els.joyBase.classList.add('active');
    try { els.joyZone.setPointerCapture(e.pointerId); } catch (x) {}
  }
  function onJoyMove(e) {
    if (e.pointerId !== joy.id) return;
    var dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, m = Math.sqrt(dx * dx + dy * dy);
    if (m > joy.radius) { dx = dx / m * joy.radius; dy = dy / m * joy.radius; }
    joy.x = dx; joy.y = dy;
    els.joyKnob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  }
  function onJoyUp(e) {
    if (e.pointerId !== joy.id) return;
    joy.id = -1; joy.x = joy.y = 0;
    els.joyBase.classList.remove('active');
    els.joyBase.style.left = ''; els.joyBase.style.top = '';
    els.joyKnob.style.transform = 'translate(-50%,-50%)';
  }

  /* ---------- fire button ---------- */
  function onFireDown(e) {
    if (fireTouch.id !== -1) return;
    e.preventDefault();
    var r = els.fire.getBoundingClientRect();
    fireTouch.id = e.pointerId; fireTouch.cx = r.left + r.width / 2; fireTouch.cy = r.top + r.height / 2;
    fireTouch.active = true; fireTouch.aiming = false;
    els.fire.classList.add('down');
    try { els.fire.setPointerCapture(e.pointerId); } catch (x) {}
    onFireMove(e);
  }
  function onFireMove(e) {
    if (e.pointerId !== fireTouch.id) return;
    var dx = e.clientX - fireTouch.cx, dy = e.clientY - fireTouch.cy, m = Math.sqrt(dx * dx + dy * dy);
    if (m > 26) {
      fireTouch.aiming = true; fireTouch.angle = Math.atan2(dy, dx);
      var k = Math.min(m, 60) / m;
      els.fireKnob.style.transform = 'translate(calc(-50% + ' + (dx * k) + 'px), calc(-50% + ' + (dy * k) + 'px))';
    } else {
      fireTouch.aiming = false;
      els.fireKnob.style.transform = '';
    }
  }
  function onFireUp(e) {
    if (e.pointerId !== fireTouch.id) return;
    fireTouch.id = -1; fireTouch.active = false; fireTouch.aiming = false;
    els.fire.classList.remove('down');
    els.fireKnob.style.transform = '';
  }
})(window.TF);

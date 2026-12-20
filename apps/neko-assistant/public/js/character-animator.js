/* =====================================================================
   character-animator.js — NekoCharacterAnimator (Bagian 2)
   Mesin animasi karakter Neko Assistant tanpa dependensi eksternal.

   Fitur:
   - Eye tracking (mousemove / touchmove) berbasis vektor & sudut,
     interpolasi lerp 0.12 di requestAnimationFrame, offset maksimum
     (default 4px pada panggung 220px), kembali ke tengah setelah 4 detik
     tidak ada interaksi / pointer keluar, plus pandangan idle acak.
   - Kedip acak rekursif 2800–5500ms, menukar eyeballs -> eyelids_closed
     selama 110–140ms, 20% peluang kedip ganda dengan jeda 150ms.
   - Telinga: ayunan idle ±5.5° (3.2s), kedutan acak 3–6s (-10.5° -> 3.5° -> 0°
     dalam 520ms), serta kedutan kedua telinga + kedip cepat saat
     hover / klik.
   - API state: setState('idle' | 'listening' | 'thinking' | 'speaking').

   Pemakaian:
     const animator = new NekoCharacterAnimator(stageEl, {
       maxOffset: 4,              // px pada panggung 220px (3.5–4.5)
       earLeftOrigin: '26.8% 22.1%',
       earRightOrigin: '83.0% 25.9%',
       autoStart: true
     });
     animator.setState('thinking');
   ===================================================================== */
(function (global) {
  'use strict';

  var STATES = ['idle', 'listening', 'thinking', 'speaking'];
  var DEFAULTS = {
    maxOffset: 4,                       // px (skala panggung 220px)
    referenceSize: 220,                 // lebar acuan untuk skala maxOffset
    eyeLerp: 0.12,
    idleReturnDelay: 4000,              // ms tanpa interaksi -> mata kembali ke tengah
    blinkMinDelay: 2800,
    blinkMaxDelay: 5500,
    blinkMinDuration: 110,
    blinkMaxDuration: 140,
    doubleBlinkChance: 0.2,
    doubleBlinkGap: 150,
    earTwitchMinDelay: 3000,
    earTwitchMaxDelay: 6000,
    earTwitchDuration: 520,
    idleGlanceMinDelay: 2800,
    idleGlanceMaxDelay: 5600,
    idleGlanceHoldMin: 800,
    idleGlanceHoldMax: 1500,
    earLeftOrigin: '26.8% 22.1%',
    earRightOrigin: '83.0% 25.9%',
    assetBase: null,                    // mis. 'assets/character' (dipakai buildStageElement)
    autoStart: true
  };

  /* ---------- util ---------- */
  function rand(min, max) { return min + Math.random() * (max - min); }
  function randInt(min, max) { return Math.round(rand(min, max)); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function now() { return (global.performance && performance.now) ? performance.now() : Date.now(); }
  function raf(fn) { return (global.requestAnimationFrame || function (cb) { return setTimeout(function () { cb(now()); }, 16); })(fn); }
  function caf(id) { (global.cancelAnimationFrame || clearTimeout)(id); }

  /**
   * Membangun elemen panggung karakter lengkap dengan 6 layer <img>.
   * @param {string} assetBase  basis URL folder asset, mis. "assets/character"
   * @param {Object} [opts]     { className, alt, draggable }
   * @returns {HTMLElement}
   */
  function buildStageElement(assetBase, opts) {
    opts = opts || {};
    var base = String(assetBase || 'assets/character').replace(/\/+$/, '');
    var stage = document.createElement('div');
    stage.className = 'neko-avatar-stage' + (opts.className ? ' ' + opts.className : '');
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', opts.alt || 'Neko Assistant');
    var layers = [
      ['neko-layer-ear-left', 'ear_left.png'],
      ['neko-layer-ear-right', 'ear_right.png'],
      ['neko-layer-base-body', 'base_body.png'],
      ['neko-layer-eyeballs', 'eyeballs.png'],
      ['neko-layer-eyelids-closed', 'eyelids_closed.png'],
      ['neko-layer-glasses-lashes', 'glasses_and_lashes.png']
    ];
    layers.forEach(function (item) {
      var img = document.createElement('img');
      img.className = 'neko-layer ' + item[0];
      img.src = base + '/' + item[1];
      img.alt = '';
      img.draggable = false;
      img.setAttribute('aria-hidden', 'true');
      stage.appendChild(img);
    });
    return stage;
  }

  /* =====================================================================
     Kelas NekoCharacterAnimator
     ===================================================================== */
  function NekoCharacterAnimator(stageEl, options) {
    if (!(this instanceof NekoCharacterAnimator)) {
      return new NekoCharacterAnimator(stageEl, options);
    }
    if (!stageEl || stageEl.nodeType !== 1) {
      throw new Error('NekoCharacterAnimator: elemen panggung (.neko-avatar-stage) wajib diberikan.');
    }
    this.stage = stageEl;
    this.options = Object.assign({}, DEFAULTS, options || {});
    this.state = 'idle';
    this.destroyed = false;

    /* referensi elemen */
    this.eyeballs = stageEl.querySelector('.neko-layer-eyeballs');
    this.eyelids = stageEl.querySelector('.neko-layer-eyelids-closed');
    this.earLeft = stageEl.querySelector('.neko-layer-ear-left');
    this.earRight = stageEl.querySelector('.neko-layer-ear-right');
    if (!this.eyeballs || !this.eyelids) {
      console.warn('NekoCharacterAnimator: layer .neko-layer-eyeballs / .neko-layer-eyelids-closed tidak ditemukan.');
    }

    /* vektor mata */
    this._eye = { x: 0, y: 0, tx: 0, ty: 0, rafId: null, running: false };
    this._pointer = { active: false, lastTime: 0 };
    this._timers = { blink: null, doubleBlink: null, blinkEnd: null, earTwitch: null, earTwitchEnd: null, idleReturn: null, idleGlance: null, idleGlanceHold: null };
    this._blinking = false;
    this._lastTwitchAt = 0;
    this._hoverBound = false;

    /* terapkan origin telinga & offset */
    this.setEarOrigins(this.options.earLeftOrigin, this.options.earRightOrigin);
    this.stage.style.setProperty('--neko-max-offset', this.options.maxOffset + 'px');

    /* state awal */
    this.setState(this.stage.getAttribute('data-state') || 'idle');

    if (this.options.autoStart !== false) this.start();
  }

  NekoCharacterAnimator.STATES = STATES.slice();
  NekoCharacterAnimator.DEFAULTS = Object.assign({}, DEFAULTS);
  NekoCharacterAnimator.buildStageElement = buildStageElement;

  /* ---------- siklus hidup ---------- */
  NekoCharacterAnimator.prototype.start = function () {
    if (this._bound || this.destroyed) return this;
    this._bound = true;
    var self = this;

    this._onPointerMove = function (e) { self._handlePointer(e.clientX, e.clientY, 'mouse'); };
    this._onTouchMove = function (e) {
      if (e.touches && e.touches.length) self._handlePointer(e.touches[0].clientX, e.touches[0].clientY, 'touch');
    };
    this._onTouchStart = function (e) {
      if (e.touches && e.touches.length) {
        self._handlePointer(e.touches[0].clientX, e.touches[0].clientY, 'touch');
        self._reactToStage();
      }
    };
    /* Pointer keluar dari jendela/dokumen: reset pandangan ke tengah.
       mouseout dari elemen anak (relatedTarget terisi) bukan keluar dokumen, jadi abaikan
       agar pandangan tidak berkedip ke tengah saat kursor melintasi elemen lain. */
    this._onMouseLeave = function (e) {
      if (e && e.relatedTarget) return;
      self._pointer.active = false;
      self._setEyeTarget(0, 0);
    };
    this._onBlur = function () { self._pointer.active = false; self._setEyeTarget(0, 0); };
    this._onStageEnter = function () { self._reactToStage(); };
    this._onStageClick = function () { self._reactToStage(); };

    global.addEventListener('mousemove', this._onPointerMove, { passive: true });
    global.addEventListener('touchmove', this._onTouchMove, { passive: true });
    global.addEventListener('mouseout', this._onMouseLeave, { passive: true });
    global.addEventListener('blur', this._onBlur);
    this.stage.addEventListener('touchstart', this._onTouchStart, { passive: true });
    this.stage.addEventListener('mouseenter', this._onStageEnter);
    this.stage.addEventListener('click', this._onStageClick);

    /* mulai loop kedip & kedutan telinga */
    this._scheduleBlink();
    this._scheduleEarTwitch();
    this._scheduleIdleGlance();
    return this;
  };

  NekoCharacterAnimator.prototype.destroy = function () {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this._bound) {
      global.removeEventListener('mousemove', this._onPointerMove);
      global.removeEventListener('touchmove', this._onTouchMove);
      global.removeEventListener('mouseout', this._onMouseLeave);
      global.removeEventListener('blur', this._onBlur);
      this.stage.removeEventListener('touchstart', this._onTouchStart);
      this.stage.removeEventListener('mouseenter', this._onStageEnter);
      this.stage.removeEventListener('click', this._onStageClick);
    }
    Object.keys(this._timers).forEach(function (k) { clearTimeout(this._timers[k]); }, this);
    if (this._eye.rafId != null) caf(this._eye.rafId);
    this._eye.running = false;
    clearTimeout(this._blinkOffTimer);
  };

  /* ---------- API state ---------- */
  NekoCharacterAnimator.prototype.setState = function (state) {
    if (STATES.indexOf(state) === -1) state = 'idle';
    this.state = state;
    STATES.forEach(function (s) { this.stage.classList.remove('state-' + s); }, this);
    this.stage.classList.add('state-' + state);
    this.stage.setAttribute('data-state', state);
    return this;
  };

  NekoCharacterAnimator.prototype.getState = function () { return this.state; };

  NekoCharacterAnimator.prototype.setEarOrigins = function (left, right) {
    if (left) {
      this.options.earLeftOrigin = left;
      this.stage.style.setProperty('--ear-left-origin', left);
    }
    if (right) {
      this.options.earRightOrigin = right;
      this.stage.style.setProperty('--ear-right-origin', right);
    }
    return this;
  };

  NekoCharacterAnimator.prototype.setMaxOffset = function (px) {
    var v = clamp(Number(px) || 0, 0, 12);
    this.options.maxOffset = v;
    this.stage.style.setProperty('--neko-max-offset', v + 'px');
    return this;
  };

  /* ---------- eye tracking ---------- */
  NekoCharacterAnimator.prototype._handlePointer = function (clientX, clientY, source) {
    if (this.destroyed) return;
    this._pointer.active = true;
    this._pointer.lastTime = now();

    var rect = this.stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var dx = clientX - cx;
    var dy = clientY - cy;
    var dist = Math.sqrt(dx * dx + dy * dy);

    /* skala offset mengikuti ukuran panggung (acuan 220px) */
    var effectiveMax = this.options.maxOffset * (rect.width / this.options.referenceSize);
    var refDist = Math.max(rect.width * 1.4, 200);
    if (dist < 1e-3) {
      this._setEyeTarget(0, 0);
    } else {
      /* arah via sudut vektor, besar offset bertambah dengan jarak pointer */
      var angle = Math.atan2(dy, dx);
      var strength = clamp(dist / refDist, 0.18, 1);
      var mag = effectiveMax * strength;
      this._setEyeTarget(Math.cos(angle) * mag, Math.sin(angle) * mag);
    }

    /* jadwalkan kembalinya mata ke tengah setelah 4 detik tanpa interaksi */
    clearTimeout(this._timers.idleReturn);
    var self = this;
    this._timers.idleReturn = setTimeout(function () {
      if (self._pointer.active && now() - self._pointer.lastTime >= self.options.idleReturnDelay - 40) {
        self._pointer.active = false;
        self._setEyeTarget(0, 0);
      }
    }, this.options.idleReturnDelay);
  };

  NekoCharacterAnimator.prototype._setEyeTarget = function (tx, ty) {
    this._eye.tx = tx;
    this._eye.ty = ty;
    this._ensureEyeRaf();
  };

  NekoCharacterAnimator.prototype._ensureEyeRaf = function () {
    if (this._eye.running || this.destroyed) return;
    this._eye.running = true;
    var self = this;
    function step() {
      if (self.destroyed) { self._eye.running = false; return; }
      var e = self._eye;
      var lerp = self.options.eyeLerp;
      e.x += (e.tx - e.x) * lerp;
      e.y += (e.ty - e.y) * lerp;
      var dx = e.tx - e.x;
      var dy = e.ty - e.y;
      if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) {
        e.x = e.tx; e.y = e.ty;
      }
      self._applyEye();
      if (e.x !== e.tx || e.y !== e.ty) {
        e.rafId = raf(step);
      } else {
        e.rafId = null;
        e.running = false;
      }
    }
    this._eye.rafId = raf(step);
  };

  NekoCharacterAnimator.prototype._applyEye = function () {
    if (!this.eyeballs) return;
    var x = Math.round(this._eye.x * 100) / 100;
    var y = Math.round(this._eye.y * 100) / 100;
    this.eyeballs.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
  };

  /* ---------- pandangan idle acak ---------- */
  NekoCharacterAnimator.prototype._scheduleIdleGlance = function () {
    var self = this;
    clearTimeout(this._timers.idleGlance);
    this._timers.idleGlance = setTimeout(function () {
      if (self.destroyed) return;
      var idleFor = now() - self._pointer.lastTime;
      if (!self._pointer.active || idleFor >= self.options.idleReturnDelay) {
        /* pilih arah pandangan acak */
        var rect = self.stage.getBoundingClientRect();
        var w = rect.width || self.options.referenceSize;
        var effMax = self.options.maxOffset * (w / self.options.referenceSize);
        var angle = rand(0, Math.PI * 2);
        var mag = effMax * rand(0.45, 0.95);
        var gx = Math.cos(angle) * mag;
        var gy = Math.sin(angle) * mag * 0.8;
        self._setEyeTarget(gx, gy);
        clearTimeout(self._timers.idleGlanceHold);
        self._timers.idleGlanceHold = setTimeout(function () {
          if (!self.destroyed) self._setEyeTarget(0, 0);
        }, rand(self.options.idleGlanceHoldMin, self.options.idleGlanceHoldMax));
      }
      self._scheduleIdleGlance();
    }, rand(this.options.idleGlanceMinDelay, this.options.idleGlanceMaxDelay));
  };

  /* ---------- kedip ---------- */
  NekoCharacterAnimator.prototype._scheduleBlink = function () {
    var self = this;
    clearTimeout(this._timers.blink);
    this._timers.blink = setTimeout(function () {
      if (self.destroyed) return;
      self.blink();
      self._scheduleBlink();
    }, rand(this.options.blinkMinDelay, this.options.blinkMaxDelay));
  };

  /**
   * Kedipkan mata. @param {boolean} [quick] true = kedip singkat tanpa peluang ganda.
   */
  NekoCharacterAnimator.prototype.blink = function (quick) {
    if (this.destroyed || this._blinking) return this;
    var self = this;
    this._blinking = true;
    var dur = randInt(this.options.blinkMinDuration, this.options.blinkMaxDuration);
    this.stage.classList.add('is-blinking');

    clearTimeout(this._blinkOffTimer);
    this._blinkOffTimer = setTimeout(function () {
      self.stage.classList.remove('is-blinking');
      self._blinking = false;
      /* 20% peluang kedip ganda dengan jeda 150ms */
      if (!quick && Math.random() < self.options.doubleBlinkChance) {
        clearTimeout(self._timers.doubleBlink);
        self._timers.doubleBlink = setTimeout(function () {
          if (!self.destroyed) self.blink(true);
        }, self.options.doubleBlinkGap);
      }
    }, dur);
    return this;
  };

  /* ---------- telinga ---------- */
  NekoCharacterAnimator.prototype._scheduleEarTwitch = function () {
    var self = this;
    clearTimeout(this._timers.earTwitch);
    this._timers.earTwitch = setTimeout(function () {
      if (self.destroyed) return;
      var side = Math.random() < 0.5 ? 'left' : 'right';
      self.twitchEar(side, true);
      self._scheduleEarTwitch();
    }, rand(this.options.earTwitchMinDelay, this.options.earTwitchMaxDelay));
  };

  /**
   * Kedutkan telinga: 'left' | 'right' | 'both'.
   * @param {string} side
   * @param {boolean} [isRandom] true bila dipicu jadwal acak (tidak mengganggu animasi hover).
   */
  NekoCharacterAnimator.prototype.twitchEar = function (side, isRandom) {
    if (this.destroyed) return this;
    if (isRandom && this._hoverTwitching) return this;
    var self = this;
    var dur = this.options.earTwitchDuration;
    var targets = [];
    if (side === 'left' || side === 'both') targets.push({ el: this.earLeft, cls: 'twitch-left' });
    if (side === 'right' || side === 'both') targets.push({ el: this.earRight, cls: 'twitch-right' });
    if (!targets.length) return this;

    if (side === 'both') {
      this._hoverTwitching = true;
      clearTimeout(this._hoverTwitchTimer);
      this._hoverTwitchTimer = setTimeout(function () { self._hoverTwitching = false; }, dur + 60);
    }
    targets.forEach(function (t) {
      if (!t.el) return;
      t.el.classList.remove(t.cls);
      /* reflow agar animasi CSS dapat diulang */
      void t.el.offsetWidth;
      t.el.classList.add(t.cls);
    });
    clearTimeout(this._timers.earTwitchEnd);
    this._timers.earTwitchEnd = setTimeout(function () {
      targets.forEach(function (t) { if (t.el) t.el.classList.remove(t.cls); });
    }, dur + 30);
    return this;
  };

  /* hover / klik pada karakter: kedutkan kedua telinga + kedip cepat */
  NekoCharacterAnimator.prototype._reactToStage = function () {
    var t = now();
    if (t - this._lastTwitchAt < 450) return;   // hindari pemicu ganda (mouseenter + click)
    this._lastTwitchAt = t;
    this.twitchEar('both');
    if (!this._blinking) this.blink(true);
  };

  /* ---------- auto-init deklaratif ---------- */
  function autoInit() {
    if (!global.document) return;
    var nodes = document.querySelectorAll('[data-neko-animator]');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el._nekoAnimator) return;
      var opts = {};
      try { opts = JSON.parse(el.getAttribute('data-neko-options') || '{}'); } catch (err) { opts = {}; }
      el._nekoAnimator = new NekoCharacterAnimator(el, opts);
    });
  }

  if (global.document) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoInit, { once: true });
    } else {
      autoInit();
    }
  }

  global.NekoCharacterAnimator = NekoCharacterAnimator;
})(typeof window !== 'undefined' ? window : this);

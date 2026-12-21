(function (global) {
  'use strict';

  // 明亮星铃 Lydian-Pentatonic 音阶（连撞步步升调带来极强多巴胺正反馈）
  var SCALE = [392.0, 440.0, 493.88, 554.37, 587.33, 659.25, 739.99, 783.99, 880.0, 987.77, 1108.73, 1174.66, 1318.51, 1479.98];

  function PinballAudio() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.ambDuck = null;
    this.muted = false;
    this.lastTickAt = 0;
    this.lastHitAudioMs = 0;
    this.hitBurstCount = 0;
    this.ambTimer = null;
    this.ambStep = 0;
    this._bindVisibility();
  }

  PinballAudio.prototype._stopTimers = function () {
    if (this.ambTimer) {
      clearInterval(this.ambTimer);
      this.ambTimer = null;
    }
  };

  PinballAudio.prototype._pauseBg = function () {
    this._stopTimers();
    if (!this.ctx) return;
    try {
      var sp = this.ctx.suspend();
      if (sp && typeof sp.catch === 'function') sp.catch(function () {});
    } catch (e) {}
  };

  PinballAudio.prototype._resumeFg = function () {
    if (!this.ctx || this.muted || document.hidden) return;
    try {
      var rp = this.ctx.resume();
      if (rp && typeof rp.catch === 'function') rp.catch(function () {});
      this._startStarAmbience();
    } catch (e) {}
  };

  PinballAudio.prototype._bindVisibility = function () {
    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) self._pauseBg();
      else self._resumeFg();
    });
    global.addEventListener('pagehide', function () { self._pauseBg(); });
    global.addEventListener('blur', function () { self._pauseBg(); });
    global.addEventListener('pageshow', function () { self._resumeFg(); });
    global.addEventListener('focus', function () { self._resumeFg(); });
  };

  PinballAudio.prototype.ensure = function () {
    if (this.muted) return false;
    if (!this.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        var comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.ratio.value = 6;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.7;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.92;
        this.sfxBus.connect(this.master);

        // 观星台八音盒/竖琴星空氛围层（真正响应设置里的环境音！）
        this.ambDuck = this.ctx.createGain();
        this.ambDuck.gain.value = 1.0;
        this.ambDuck.connect(this.master);

        this.ambBus = this.ctx.createGain();
        this.ambBus.gain.value = 0.14;
        var lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1650;
        this.ambBus.connect(lp);
        lp.connect(this.ambDuck);

        this._startStarAmbience();
      } catch (e) {
        return false;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
      try { this.ctx.resume(); } catch (e) {}
    }
    return !!this.ctx;
  };

  PinballAudio.prototype._startStarAmbience = function () {
    var self = this;
    if (this.ambTimer) return;
    var arp = [0, 4, 7, 6, 4, -1, 2, 5, 9, 7, 5, -1, 0, 3, 7, -1];
    this.ambTimer = setInterval(function () {
      if (!self.ctx || self.muted || document.hidden || self.ctx.state !== 'running') return;
      var step = self.ambStep++;
      var idx = arp[step % arp.length];
      if (idx < 0) return;
      var now = self.ctx.currentTime;
      var f = SCALE[idx] * 0.5;
      var o = self.ctx.createOscillator();
      var g = self.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      o.connect(g);
      g.connect(self.ambBus);
      o.start(now);
      o.stop(now + 1.2);
    }, 520);
  };

  PinballAudio.prototype.duckAmb = function (amt, dur) {
    if (!this.ctx || !this.ambDuck) return;
    var now = this.ctx.currentTime;
    try {
      this.ambDuck.gain.cancelScheduledValues(now);
      this.ambDuck.gain.setValueAtTime(this.ambDuck.gain.value, now);
      this.ambDuck.gain.linearRampToValueAtTime(amt, now + 0.02);
      this.ambDuck.gain.linearRampToValueAtTime(1.0, now + (dur || 0.35));
    } catch (e) {}
  };

  PinballAudio.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    if (!this.ctx) return;
    if (this.muted) {
      this._pauseBg();
    } else if (!document.hidden) {
      this._resumeFg();
    }
  };

  PinballAudio.prototype._bell = function (freq, startTime, gainAmt, dur, type) {
    var osc = this.ctx.createOscillator();
    var over = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = type || 'sine';
    over.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    over.frequency.setValueAtTime(freq * 2.0, startTime);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainAmt, startTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(g);
    over.connect(g);
    g.connect(this.sfxBus);
    osc.start(startTime);
    over.start(startTime);
    osc.stop(startTime + dur + 0.02);
    over.stop(startTime + dur + 0.02);
  };

  PinballAudio.prototype.playRatchet = function () {
    var nowMs = performance.now();
    if (nowMs - this.lastTickAt < 45) return;
    this.lastTickAt = nowMs;
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._bell(920 + Math.random() * 140, now, 0.055, 0.035, 'triangle');
  };

  PinballAudio.prototype.playLaunch = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.19);
  };

  PinballAudio.prototype.playPegHit = function (combo, kind) {
    if (!this.ensure()) return;
    // 同帧连爆微错峰瀑布琶音（防多振荡器叠爆刺耳，高连击追加八度泛音！）
    var ms = performance.now();
    if (ms - this.lastHitAudioMs < 35) {
      this.hitBurstCount = Math.min(6, this.hitBurstCount + 1);
    } else {
      this.hitBurstCount = 0;
    }
    this.lastHitAudioMs = ms;
    var now = this.ctx.currentTime + this.hitBurstCount * 0.026;
    var idx = Math.min(SCALE.length - 1, Math.max(0, combo));
    var freq = SCALE[idx] * (0.985 + Math.random() * 0.03);

    if (kind === 'gold') {
      this._bell(freq, now, 0.25, 0.38, 'sine');
      this._bell(freq * 1.5, now + 0.02, 0.14, 0.4, 'triangle');
      if (combo >= 12) this._bell(freq * 2.0, now + 0.035, 0.09, 0.32, 'sine');
    } else if (kind === 'bomb') {
      if (this.hitBurstCount <= 1) this._boom(now, 0.4);
      this._bell(freq * 0.75, now, 0.22, 0.32, 'sawtooth');
      this.duckAmb(0.35, 0.3);
    } else if (kind === 'portal') {
      this._bell(freq * 1.25, now, 0.19, 0.28, 'sine');
      this._bell(freq * 1.75, now + 0.04, 0.15, 0.28, 'sine');
    } else if (kind === 'armor') {
      this._bell(320, now, 0.2, 0.15, 'square');
    } else {
      this._bell(freq, now, 0.16, 0.22, 'sine');
    }
  };

  PinballAudio.prototype.playNotReady = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._bell(210, now, 0.1, 0.06, 'square');
  };

  // 星座星轨光弦共鸣和弦
  PinballAudio.prototype.playConstellationChord = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var notes = [587.33, 739.99, 880.0, 1174.66];
    for (var i = 0; i < notes.length; i++) {
      this._bell(notes[i], now + i * 0.035, 0.18, 0.48, 'sine');
    }
    this.duckAmb(0.38, 0.42);
  };

  PinballAudio.prototype._boom = function (startTime, gainAmt) {
    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(36, startTime + 0.26);
    g.gain.setValueAtTime(gainAmt, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.28);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(startTime);
    osc.stop(startTime + 0.3);
  };

  PinballAudio.prototype.playWall = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._bell(240 + Math.random() * 40, now, 0.09, 0.07, 'triangle');
  };

  PinballAudio.prototype.playPulse = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.16);
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.24);
    this._bell(1174.66, now + 0.04, 0.16, 0.28, 'triangle');
  };

  PinballAudio.prototype.playCatch = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._bell(587.33, now, 0.22, 0.25, 'triangle');
    this._bell(880.0, now + 0.07, 0.24, 0.34, 'sine');
    this._bell(1174.66, now + 0.14, 0.22, 0.42, 'sine');
  };

  PinballAudio.prototype.playFeverWin = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var chord = [392.0, 493.88, 587.33, 739.99, 880.0, 1174.66];
    for (var i = 0; i < chord.length; i++) {
      this._bell(chord[i], now + i * 0.075, 0.24, 0.65, 'sine');
    }
    this._boom(now, 0.35);
    this.duckAmb(0.25, 0.8);
  };

  PinballAudio.prototype.playFail = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._bell(392, now, 0.2, 0.26, 'triangle');
    this._bell(329.6, now + 0.15, 0.2, 0.34, 'triangle');
    this._bell(261.6, now + 0.32, 0.22, 0.45, 'sine');
  };

  global.PinballAudio = new PinballAudio();
})(window);

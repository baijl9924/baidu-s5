(function (global) {
  'use strict';

  function SwitchboardAudio() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.rainBus = null;
    this.staticGain = null;
    this.muted = false;
    this.manualPaused = false;
    this.noiseBuf = null;
    this.rainRunning = false;
    this._bindVisibility();
  }

  SwitchboardAudio.prototype._safeSuspend = function () {
    if (!this.ctx) return;
    try {
      var sp = this.ctx.suspend();
      if (sp && typeof sp.catch === 'function') sp.catch(function () {});
    } catch (e) {}
  };

  SwitchboardAudio.prototype._safeResume = function () {
    if (!this.ctx || this.muted || this.manualPaused || document.hidden) return;
    try {
      var rp = this.ctx.resume();
      if (rp && typeof rp.catch === 'function') rp.catch(function () {});
    } catch (e) {}
  };

  SwitchboardAudio.prototype._pauseBg = function () {
    this._safeSuspend();
  };

  SwitchboardAudio.prototype._resumeFg = function () {
    this._safeResume();
  };

  SwitchboardAudio.prototype.setManualPaused = function (paused) {
    this.manualPaused = !!paused;
    if (this.manualPaused) {
      this.setEavesdropStatic(false, false);
      this._safeSuspend();
    } else {
      this._safeResume();
    }
  };

  SwitchboardAudio.prototype._bindVisibility = function () {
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

  SwitchboardAudio.prototype.ensure = function () {
    if (this.muted) return false;
    if (!this.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        var comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.72;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.9;
        this.sfxBus.connect(this.master);

        this.rainBus = this.ctx.createGain();
        this.rainBus.gain.value = 0.12;
        this.rainBus.connect(this.master);

        var sr = this.ctx.sampleRate;
        var len = Math.floor(sr * 3.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, sr);
        var ch = this.noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

        // 3 秒无接缝粉红噪声夜雨（Paul Kellet 滤波）
        this.pinkBuf = this.ctx.createBuffer(1, len, sr);
        var pd = this.pinkBuf.getChannelData(0);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (var j = 0; j < len; j++) {
          var w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          pd[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09;
          b6 = w * 0.115926;
        }
        this._startRainAndStatic();
      } catch (e) {
        return false;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden && !this.manualPaused) {
      this._safeResume();
    }
    return !!this.ctx;
  };

  SwitchboardAudio.prototype._startRainAndStatic = function () {
    if (!this.ctx || !this.pinkBuf || this.rainRunning) return;
    var src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    src.loop = true;
    var lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 780;
    src.connect(lp);
    lp.connect(this.rainBus);
    src.start();

    // 民国老式电话碳粒话筒带通底噪（仅在拨动窃听开关时柔和浮现！）
    var st = this.ctx.createBufferSource();
    st.buffer = this.noiseBuf;
    st.loop = true;
    var bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 2.4;
    this.staticGain = this.ctx.createGain();
    this.staticGain.gain.value = 0.0001;
    st.connect(bp);
    bp.connect(this.staticGain);
    this.staticGain.connect(this.master);
    st.start();

    this.rainRunning = true;
  };

  SwitchboardAudio.prototype.setEavesdropStatic = function (active, isSpike) {
    if (!this.ctx || !this.staticGain) return;
    var target = active ? (isSpike ? 0.14 : 0.055) : 0.0001;
    try {
      this.staticGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    } catch (e) {}
  };

  SwitchboardAudio.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    if (!this.ctx) return;
    if (this.muted) {
      this._safeSuspend();
    } else if (!document.hidden && !this.manualPaused) {
      this._safeResume();
    }
  };

  SwitchboardAudio.prototype.playRing = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    for (var b = 0; b < 5; b++) {
      var t = now + b * 0.065;
      var o1 = this.ctx.createOscillator();
      var o2 = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(1180, t);
      o2.frequency.setValueAtTime(1480, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      o1.connect(g); o2.connect(g); g.connect(this.sfxBus);
      o1.start(t); o2.start(t);
      o1.stop(t + 0.06); o2.stop(t + 0.06);
    }
  };

  SwitchboardAudio.prototype.playPlugSnap = function (pitchShift) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = 'triangle';
    var base = (pitchShift || 1) * (260 + Math.random() * 25);
    o.frequency.setValueAtTime(base * 2.2, now);
    o.frequency.exponentialRampToValueAtTime(base * 0.5, now + 0.065);
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(now);
    o.stop(now + 0.08);

    if (this.noiseBuf) {
      var ns = this.ctx.createBufferSource();
      ns.buffer = this.noiseBuf;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      var ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      ns.connect(bp); bp.connect(ng); ng.connect(this.sfxBus);
      ns.start(now); ns.stop(now + 0.06);
    }
  };

  SwitchboardAudio.prototype.playSwitchToggle = function (on) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(on ? 520 : 340, now);
    o.frequency.exponentialRampToValueAtTime(on ? 880 : 190, now + 0.04);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.055);
  };

  SwitchboardAudio.prototype.playClueStamp = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var freqs = [523.25, 659.25, 783.99];
    for (var i = 0; i < freqs.length; i++) {
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freqs[i], now + i * 0.055);
      g.gain.setValueAtTime(0.18, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.2);
      o.connect(g); g.connect(this.sfxBus);
      o.start(now + i * 0.055);
      o.stop(now + i * 0.055 + 0.22);
    }
  };

  SwitchboardAudio.prototype.playSpikePreWarn = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var steps = [
      { t: 0.0, f1: 480, f2: 560, g: 0.09 },
      { t: 0.45, f1: 620, f2: 740, g: 0.11 },
      { t: 0.95, f1: 820, f2: 1020, g: 0.14 }
    ];
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i];
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(s.f1, now + s.t);
      o.frequency.exponentialRampToValueAtTime(s.f2, now + s.t + 0.18);
      g.gain.setValueAtTime(s.g, now + s.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + s.t + 0.22);
      o.connect(g); g.connect(this.sfxBus);
      o.start(now + s.t);
      o.stop(now + s.t + 0.24);
    }
  };

  SwitchboardAudio.prototype.playSpikeAlert = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(760, now);
    o.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.18);
  };

  SwitchboardAudio.prototype.playBreakerPull = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.4);
  };

  SwitchboardAudio.prototype.playWarning = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(160, now);
    o.frequency.linearRampToValueAtTime(118, now + 0.26);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    o.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.3);
  };

  global.SwitchboardAudio = new SwitchboardAudio();
})(window);

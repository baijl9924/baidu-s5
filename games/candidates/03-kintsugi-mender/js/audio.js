(function (global) {
  'use strict';

  // 温润疗愈五声音阶（F大调陶埙与古琴泛音）
  var CHIMES = [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0];

  function CraftAudio() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.muted = false;
    this.noiseBuf = null;
    this.pinkBuf = null;
    this.dripTimer = null;
    this.lastBrushAt = 0;
    this.lastGoldAt = 0;
    this._tickPhase = 0;
    this._bindVisibility();
  }

  CraftAudio.prototype._stopTimers = function () {
    if (this.dripTimer) {
      clearInterval(this.dripTimer);
      this.dripTimer = null;
    }
  };

  CraftAudio.prototype._pauseBg = function () {
    this._stopTimers();
    if (!this.ctx) return;
    try {
      var sp = this.ctx.suspend();
      if (sp && typeof sp.catch === 'function') sp.catch(function () {});
    } catch (e) {}
  };

  CraftAudio.prototype._resumeFg = function () {
    if (!this.ctx || this.muted || document.hidden) return;
    try {
      var rp = this.ctx.resume();
      if (rp && typeof rp.catch === 'function') rp.catch(function () {});
      this._startEavesDrip();
    } catch (e) {}
  };

  CraftAudio.prototype._bindVisibility = function () {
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

  CraftAudio.prototype.ensure = function () {
    if (this.muted) return false;
    if (!this.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        var comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.66;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.88;
        this.sfxBus.connect(this.master);

        this.ambBus = this.ctx.createGain();
        this.ambBus.gain.value = 0.085;
        this.ambBus.connect(this.master);

        var sr = this.ctx.sampleRate;
        var len = Math.floor(sr * 2.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, sr);
        var d = this.noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

        // 粉红噪声夜雨（Paul Kellet 近似，比刺耳白噪柔和十倍）
        this.pinkBuf = this.ctx.createBuffer(1, len, sr);
        var pd = this.pinkBuf.getChannelData(0);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (var j = 0; j < len; j++) {
          var white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          pd[j] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }

        var rain = this.ctx.createBufferSource();
        rain.buffer = this.pinkBuf;
        rain.loop = true;
        var hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 180;
        var lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 680;
        rain.connect(hp);
        hp.connect(lp);
        lp.connect(this.ambBus);
        rain.start();

        this._startEavesDrip();
      } catch (e) {
        return false;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
      try { this.ctx.resume(); } catch (e) {}
    }
    return !!this.ctx;
  };

  CraftAudio.prototype._startEavesDrip = function () {
    var self = this;
    if (this.dripTimer) return;
    this.dripTimer = setInterval(function () {
      if (!self.ctx || self.muted || document.hidden || self.ctx.state !== 'running') return;
      if (Math.random() > 0.48) return;
      var now = self.ctx.currentTime;
      var o = self.ctx.createOscillator();
      var g = self.ctx.createGain();
      var baseF = 540 + Math.random() * 240;
      o.type = 'sine';
      o.frequency.setValueAtTime(baseF, now);
      o.frequency.exponentialRampToValueAtTime(baseF * 1.38, now + 0.075);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      o.connect(g);
      g.connect(self.ambBus);
      o.start(now);
      o.stop(now + 0.12);
    }, 1800);
  };

  CraftAudio.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    if (!this.ctx) return;
    if (this.muted) {
      this._pauseBg();
    } else if (!document.hidden) {
      this._resumeFg();
    }
  };

  // ASMR 软毛刷拂尘轻沙声（低刺耳度柔滤）
  CraftAudio.prototype.playBrushSwish = function () {
    var nowMs = performance.now();
    if (nowMs - this.lastBrushAt < 78) return;
    this.lastBrushAt = nowMs;
    if (!this.ensure() || !this.pinkBuf) return;
    var now = this.ctx.currentTime;
    var src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    var bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150 + Math.random() * 320, now);
    bp.Q.value = 1.1;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    src.start(now, Math.random() * 1.1);
    src.stop(now + 0.12);
  };

  // 瓷片磁吸归位清脆温润磬音
  CraftAudio.prototype.playPorcelainSnap = function (idx) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var f = CHIMES[idx % CHIMES.length] * (0.992 + Math.random() * 0.016);
    var o1 = this.ctx.createOscillator();
    var o2 = this.ctx.createOscillator();
    var lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    var g = this.ctx.createGain();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(f, now);
    o2.frequency.setValueAtTime(f * 2.0, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.sfxBus);
    o1.start(now); o2.start(now);
    o1.stop(now + 0.56); o2.stop(now + 0.56);
  };

  // 漆粉入缝微光古琴泛音（低柔不刺耳）
  CraftAudio.prototype.playGoldTrace = function (progress01) {
    var nowMs = performance.now();
    if (nowMs - this.lastGoldAt < 95) return;
    this.lastGoldAt = nowMs;
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var idx = Math.min(CHIMES.length - 1, Math.floor(progress01 * CHIMES.length));
    var f = CHIMES[idx];
    var o = this.ctx.createOscillator();
    var o2 = this.ctx.createOscillator();
    var lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    var g = this.ctx.createGain();
    o.type = 'sine';
    o2.type = 'triangle';
    o.frequency.setValueAtTime(f * (0.99 + Math.random() * 0.02), now);
    o2.frequency.setValueAtTime(f * 1.5, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.sfxBus);
    o.start(now); o2.start(now);
    o.stop(now + 0.36); o2.stop(now + 0.36);
  };

  // 第三夜老怀表重新上弦后的清脆机械擒纵滴答声
  CraftAudio.prototype.playWatchTick = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._tickPhase = (this._tickPhase + 1) % 2;
    var freq = this._tickPhase === 0 ? 2280 : 1840;
    var o = this.ctx.createOscillator();
    var bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 6.0;
    var g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.024);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    o.connect(bp); bp.connect(g); g.connect(this.sfxBus);
    o.start(now); o.stop(now + 0.038);
  };

  // 器物竣工温润和弦
  CraftAudio.prototype.playCompleteChord = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var notes = [0, 2, 3, 5, 7];
    for (var i = 0; i < notes.length; i++) {
      var t = now + i * 0.11;
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(CHIMES[notes[i]], t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + 0.9);
    }
  };

  global.CraftAudio = new CraftAudio();
})(window);

(function (global) {
  'use strict';

  var SCALE_HZ = [293.66, 329.63, 392.00, 440.00, 493.88, 587.33, 659.25, 783.99];
  var MELODY_PATTERN = [0, 2, 3, 5, 4, 3, 2, 1, 0, 3, 5, 6, 5, 3, 2, 0];
  var BASS_PATTERN   = [0, -1, 2, -1, 3, -1, 2, -1, 0, -1, 4, -1, 3, -1, 2, -1];
  var BELL_MODES     = [1.0, 2.32, 3.87, 5.41, 7.12];
  var LAYER_IDS      = ['butter', 'cheese', 'matcha', 'azuki', 'wasabi'];
  var LAYER_PANS     = { butter: -0.22, cheese: 0.18, matcha: -0.15, azuki: 0.24, wasabi: 0.0 };

  function AudioEngine() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.volume = 0.82;
    this.isPlaying = false;
    this.isPaused = false;
    this.inBackground = false;

    // 5 条命名母线 + 保护节点
    this.masterGain = null;
    this.masterComp = null;
    this.masterHpf = null;
    this.cueLimiter = null;
    this.ambBus = null;
    this.ambFilter = null;
    this.sfxBus = null;
    this.voiceBus = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.cueBus = null;

    // 5 种馅料独立持久化乐器分层增益节点
    this.layerGains = {};

    // 12 阶滚降柔和谐波周期波 + 10 阶古筝拨弦周期波
    this.voiceWave = null;
    this.kotoWave = null;

    // 预烘焙噪声缓冲
    this.pinkNoiseBuf = null;
    this.brownNoiseBuf = null;

    // 炭火环境层
    this.ambSource = null;
    this.ambGain = null;

    // 音频级双振荡器五度拉丝弦音 + LFO 颤音节点
    this.stretchOsc1 = null;
    this.stretchOsc2 = null;
    this.stretchOsc2Gain = null;
    this.stretchLfo = null;
    this.stretchLfoGain = null;
    this.stretchGain = null;
    this.stretchFilter = null;

    // 防抽吸闪避截止时间戳
    this._duckUntil = 0;

    // Lookahead 节拍调度器（25ms 轮询 / 110ms 窗口）
    this.lookaheadId = 0;
    this.nextNoteTime = 0;
    this.stepIndex = 0;
    this.actIndex = 0;
    this.heatLevel = 0.35;
    // 常驻复用的乐器激活表（零每帧/定时 GC 分配）
    this.activeLayers = { butter: false, cheese: false, matcha: false, azuki: false, wasabi: false };

    // SFX 30ms 节流表
    this.lastSfxMs = {};
  }

  AudioEngine.prototype.init = function () {
    if (this.ready) return true;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      var ctx = new AC();
      this.ctx = ctx;

      // 主输出：HPF 45Hz -> masterComp -> masterGain -> destination
      this.masterHpf = ctx.createBiquadFilter();
      this.masterHpf.type = 'highpass';
      this.masterHpf.frequency.value = 45;

      this.masterComp = ctx.createDynamicsCompressor();
      this.masterComp.threshold.value = -12;
      this.masterComp.knee.value = 12;
      this.masterComp.ratio.value = 8;
      this.masterComp.attack.value = 0.003;
      this.masterComp.release.value = 0.12;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : (this.volume * this.volume);

      this.masterHpf.connect(this.masterComp);
      this.masterComp.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // ambBus（LPF 1.8kHz，初始静默压零直至真正开炉）
      this.ambFilter = ctx.createBiquadFilter();
      this.ambFilter.type = 'lowpass';
      this.ambFilter.frequency.value = 1800;
      this.ambBus = ctx.createGain();
      this.ambBus.gain.value = 0.0001;
      this.ambBus.connect(this.ambFilter);
      this.ambFilter.connect(this.masterHpf);

      // sfxBus
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.72;
      this.sfxBus.connect(this.masterHpf);

      // voiceBus
      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = 0.70;
      this.voiceBus.connect(this.masterHpf);

      // musicBus -> musicDuck -> masterHpf
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.36;
      this.musicDuck = ctx.createGain();
      this.musicDuck.gain.value = 1.0;
      this.musicBus.connect(this.musicDuck);
      this.musicDuck.connect(this.masterHpf);

      // 5 种馅料持久化分层增益 + 可选微立体声像（带老内核降级）
      this.layerGains = {};
      for (var li = 0; li < LAYER_IDS.length; li++) {
        var lid = LAYER_IDS[li];
        var lg = ctx.createGain();
        lg.gain.value = 0.0001;
        if (typeof ctx.createStereoPanner === 'function') {
          try {
            var pan = ctx.createStereoPanner();
            pan.pan.value = LAYER_PANS[lid] || 0;
            lg.connect(pan);
            pan.connect(this.musicBus);
          } catch (panErr) {
            lg.connect(this.musicBus);
          }
        } else {
          lg.connect(this.musicBus);
        }
        this.layerGains[lid] = lg;
      }

      // cueBus -> 独立快启限幅保护 -> masterGain（绝不被主压缩抽吸）
      this.cueBus = ctx.createGain();
      this.cueBus.gain.value = 0.74;
      this.cueLimiter = ctx.createDynamicsCompressor();
      this.cueLimiter.threshold.value = -6;
      this.cueLimiter.knee.value = 6;
      this.cueLimiter.ratio.value = 12;
      this.cueLimiter.attack.value = 0.002;
      this.cueLimiter.release.value = 0.08;
      this.cueBus.connect(this.cueLimiter);
      this.cueLimiter.connect(this.masterGain);

      // 烘焙 12 阶滚降柔和谐波 PeriodicWave + 10 阶古筝拨弦 PeriodicWave
      this._bakeVoiceWave();
      this._bakeKotoWave();
      this._bakeNoiseBuffers();
      this._startAmbience();
      this.ready = true;
      return true;
    } catch (e) {
      return false;
    }
  };

  AudioEngine.prototype._bakeVoiceWave = function () {
    var ctx = this.ctx;
    if (!ctx || typeof ctx.createPeriodicWave !== 'function') return;
    try {
      var real = new Float32Array(13);
      var imag = new Float32Array(13);
      for (var h = 1; h <= 12; h++) {
        imag[h] = 1 / Math.pow(h, 1.55);
      }
      this.voiceWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    } catch (e) {
      this.voiceWave = null;
    }
  };

  // 10 阶抹茶古筝专属拨弦谐波周期波（模拟距码 1/5 处拨弦梳状泛音）
  AudioEngine.prototype._bakeKotoWave = function () {
    var ctx = this.ctx;
    if (!ctx || typeof ctx.createPeriodicWave !== 'function') return;
    try {
      var real = new Float32Array(11);
      var imag = new Float32Array(11);
      for (var h = 1; h <= 10; h++) {
        imag[h] = Math.sin(h * Math.PI * 0.21) / Math.pow(h, 1.32);
      }
      this.kotoWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    } catch (e) {
      this.kotoWave = null;
    }
  };

  AudioEngine.prototype._bakeNoiseBuffers = function () {
    var ctx = this.ctx;
    var sr = ctx.sampleRate;
    var len = sr * 3;

    // 粉噪缓冲（风声/豆粉/蒸汽/木琴敲击/太鼓木边）
    var pink = ctx.createBuffer(1, len, sr);
    var pOut = pink.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pOut[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    this.pinkNoiseBuf = pink;

    // 棕噪 + 备长炭微裂纹无缝 3 秒循环缓冲
    var brown = ctx.createBuffer(1, len, sr);
    var bOut = brown.getChannelData(0);
    var last = 0;
    for (var j = 0; j < len; j++) {
      var w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      var crackle = (Math.random() < 0.00055) ? (Math.random() * 0.45 - 0.225) : 0;
      bOut[j] = last * 1.4 + crackle;
    }
    var fadeN = Math.min(2048, len >> 3);
    for (var k = 0; k < fadeN; k++) {
      var t = k / fadeN;
      bOut[len - fadeN + k] = bOut[len - fadeN + k] * (1 - t) + bOut[k] * t;
    }
    this.brownNoiseBuf = brown;
  };

  AudioEngine.prototype._startAmbience = function () {
    if (!this.ctx || !this.brownNoiseBuf) return;
    if (this.ambSource) {
      try { this.ambSource.stop(); this.ambSource.disconnect(); } catch (e) {}
    }
    var src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    src.loop = true;
    var g = this.ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(g);
    g.connect(this.ambBus);
    src.start(0);
    this.ambSource = src;
    this.ambGain = g;
  };

  AudioEngine.prototype.unlock = function () {
    if (!this.ready) this.init();
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended' && !this.inBackground && !this.isPaused) {
      this.ctx.resume().catch(function () {});
    }
  };

  AudioEngine.prototype._ensureSchedulerRunning = function () {
    if (!this.ctx || !this.isPlaying || this.isPaused || this.inBackground || this.muted) return;
    if (!this.lookaheadId) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      var self = this;
      this.lookaheadId = global.setInterval(function () {
        self._scheduleLookahead();
      }, 25);
    }
  };

  AudioEngine.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    if (this.ctx && this.masterGain) {
      var now = this.ctx.currentTime;
      var target = this.muted ? 0 : (this.volume * this.volume);
      this.masterGain.gain.setTargetAtTime(target, now, 0.015);
      if (this.muted) {
        // 静音时彻底停调度、停拉丝并挂起 ctx，杜绝后台/静音空转功耗
        this.stopMusicSchedulerOnly();
        this.stopStretchSound();
        if (this.ambBus) this.ambBus.gain.setTargetAtTime(0.0001, now, 0.02);
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(function () {});
        }
      } else if (!this.inBackground && !this.isPaused) {
        if (this.ambBus) {
          this.ambBus.gain.setTargetAtTime(this.isPlaying ? 0.24 : 0.0001, now, 0.05);
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(function () {});
        }
        this._ensureSchedulerRunning();
      }
    }
  };

  AudioEngine.prototype.toggleMute = function () {
    this.setMuted(!this.muted);
    return this.muted;
  };

  AudioEngine.prototype.setGameContext = function (actIndex, heatLevel, sealedList) {
    this.actIndex = actIndex || 0;
    this.heatLevel = Math.max(0, Math.min(1, heatLevel || 0));

    // 原地复用常驻 activeLayers 对象，零每周期临时分配
    var map = this.activeLayers;
    for (var ri = 0; ri < LAYER_IDS.length; ri++) {
      map[LAYER_IDS[ri]] = false;
    }
    var activeCount = 0;
    if (sealedList) {
      for (var i = 0; i < sealedList.length; i++) {
        var sid = sealedList[i];
        if (Object.prototype.hasOwnProperty.call(map, sid) && !map[sid]) {
          map[sid] = true;
          activeCount++;
        }
      }
    }

    // 多轨自适应增益让位（N >= 3 时按 1 / (N/2)^0.25 柔和收敛，防主压缩器过载）
    var layerTarget = activeCount >= 3 ? (1 / Math.pow(activeCount / 2, 0.25)) : 1.0;

    if (this.ctx) {
      var now = this.ctx.currentTime;
      for (var li = 0; li < LAYER_IDS.length; li++) {
        var lid = LAYER_IDS[li];
        var lg = this.layerGains[lid];
        if (lg) {
          lg.gain.setTargetAtTime(map[lid] ? layerTarget : 0.0001, now, 0.16);
        }
      }
      if (this.ambGain && this.ambFilter) {
        var silentAmb = !this.isPlaying || this.isPaused || this.inBackground || this.muted;
        var ambLvl = silentAmb
          ? 0.0001
          : (0.14 + this.heatLevel * 0.26 + this.actIndex * 0.045);
        this.ambGain.gain.setTargetAtTime(ambLvl, now, 0.10);
        this.ambFilter.frequency.setTargetAtTime(920 + this.heatLevel * 860, now, 0.12);
      }
    }
  };

  AudioEngine.prototype.startMusic = function () {
    if (!this.ready) this.init();
    if (!this.ctx) return;
    this.isPlaying = true;
    this.isPaused = false;
    this.inBackground = false;
    if (!this.muted) {
      if (this.ambBus) {
        this.ambBus.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.06);
      }
      if (this.ambGain) {
        this.ambGain.gain.setTargetAtTime(0.16 + this.heatLevel * 0.22, this.ctx.currentTime, 0.08);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
    }
    this.stopMusicSchedulerOnly();
    this._ensureSchedulerRunning();
  };

  AudioEngine.prototype.stopMusicSchedulerOnly = function () {
    if (this.lookaheadId) {
      global.clearInterval(this.lookaheadId);
      this.lookaheadId = 0;
    }
  };

  AudioEngine.prototype.stopMusic = function () {
    this.isPlaying = false;
    this.isPaused = false;
    this.stopMusicSchedulerOnly();
    this.stopStretchSound();
    if (this.ctx) {
      var now = this.ctx.currentTime;
      if (this.ambBus) {
        this.ambBus.gain.setTargetAtTime(0.0001, now, 0.04);
      }
      if (this.ambGain) {
        this.ambGain.gain.setTargetAtTime(0.0001, now, 0.04);
      }
    }
  };

  // 手动暂停同步压零炭火底噪并挂起音频上下文
  AudioEngine.prototype.pauseForMenu = function () {
    this.isPaused = true;
    this.stopMusicSchedulerOnly();
    this.stopStretchSound();
    if (this.ctx) {
      var now = this.ctx.currentTime;
      if (this.ambBus) {
        this.ambBus.gain.setTargetAtTime(0.0001, now, 0.025);
      }
      if (this.ambGain) {
        this.ambGain.gain.setTargetAtTime(0.0001, now, 0.025);
      }
      this.ctx.suspend().catch(function () {});
    }
  };

  AudioEngine.prototype.resumeFromMenu = function () {
    this.isPaused = false;
    if (typeof document !== 'undefined' && !document.hidden) {
      this.inBackground = false;
    }
    if (!this.ctx || this.inBackground || this.muted) return;
    var now = this.ctx.currentTime;
    if (this.ambBus) {
      this.ambBus.gain.setTargetAtTime(this.isPlaying ? 0.24 : 0.0001, now, 0.05);
    }
    if (this.ambGain && this.isPlaying) {
      this.ambGain.gain.setTargetAtTime(0.14 + this.heatLevel * 0.26, now, 0.06);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    this._ensureSchedulerRunning();
  };

  AudioEngine.prototype.resetForNewRound = function () {
    this.stepIndex = 0;
    this.actIndex = 0;
    this.heatLevel = 0.35;
    for (var ri = 0; ri < LAYER_IDS.length; ri++) {
      this.activeLayers[LAYER_IDS[ri]] = false;
    }
    this.isPaused = false;
    this._duckUntil = 0;
    this.stopStretchSound();
    if (this.ctx) {
      var now = this.ctx.currentTime;
      for (var li = 0; li < LAYER_IDS.length; li++) {
        var lg = this.layerGains[LAYER_IDS[li]];
        if (lg) lg.gain.setTargetAtTime(0.0001, now, 0.05);
      }
      if (this.musicDuck) {
        this.musicDuck.gain.cancelScheduledValues(now);
        this.musicDuck.gain.setValueAtTime(Math.max(0.0001, this.musicDuck.gain.value), now);
        this.musicDuck.gain.setTargetAtTime(1.0, now, 0.03);
      }
      if (this.isPlaying) {
        this.nextNoteTime = now + 0.05;
      }
    }
  };

  AudioEngine.prototype.suspendBackground = function () {
    this.inBackground = true;
    this.stopMusicSchedulerOnly();
    this.stopStretchSound();
    if (this.ctx) {
      var now = this.ctx.currentTime;
      if (this.ambBus) {
        this.ambBus.gain.setTargetAtTime(0.0001, now, 0.02);
      }
      if (this.ambGain) {
        this.ambGain.gain.setTargetAtTime(0.0001, now, 0.02);
      }
      this.ctx.suspend().catch(function () {});
    }
  };

  AudioEngine.prototype.resumeForeground = function () {
    this.inBackground = false;
    if (!this.ctx || this.isPaused || this.muted) return;
    var now = this.ctx.currentTime;
    if (this.ambBus) {
      this.ambBus.gain.setTargetAtTime(this.isPlaying ? 0.24 : 0.0001, now, 0.06);
    }
    if (this.ambGain) {
      this.ambGain.gain.setTargetAtTime(this.isPlaying ? (0.14 + this.heatLevel * 0.26) : 0.0001, now, 0.06);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    this._ensureSchedulerRunning();
  };

  // Lookahead 调度器：防漂移钳位 + 单次循环 guard < 8 熔断
  AudioEngine.prototype._scheduleLookahead = function () {
    if (!this.ctx || this.ctx.state !== 'running' || !this.isPlaying || this.isPaused || this.inBackground) return;
    var now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.12) {
      this.nextNoteTime = now + 0.04;
    }
    var horizon = now + 0.11;
    var bpm = this.actIndex === 0 ? 86 : (this.actIndex === 1 ? 96 : 108);
    var stepDur = 60 / bpm / 2;

    var guard = 0;
    while (this.nextNoteTime < horizon && guard < 8) {
      this._scheduleStep(this.stepIndex, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 16;
      guard++;
    }
  };

  AudioEngine.prototype._scheduleStep = function (step, t, dur) {
    var noteIdx = MELODY_PATTERN[step];
    var hz = SCALE_HZ[noteIdx];

    // 基础和风木琴主旋律 + 温暖低音托底
    if (step % 2 === 0 || this.actIndex >= 1) {
      this._playBaseKotoPluck(hz, t, dur * 0.92, 0.125);
    }
    var bassIdx = BASS_PATTERN[step];
    if (bassIdx >= 0) {
      this._playBaseWarmBass(SCALE_HZ[bassIdx] * 0.5, t, dur * 1.55, 0.145);
    }
    // 第三幕红烬心跳柔和木鱼
    if (this.actIndex === 2 && (step % 4 === 0 || step % 4 === 2)) {
      this._playWoodBlock(step % 4 === 0 ? 168 : 212, t, 0.055, 0.105);
    }

    // 5 种馅料真物理建模乐器分层（各自接入持久化 layerGains[id]）
    if (this.activeLayers.butter && (step % 4 === 1 || step === 14)) {
      this._playButterMarimba(hz * 1.5, t, dur * 1.25);
    }
    if (this.activeLayers.cheese && (step % 2 === 1)) {
      this._playCheesePluckBass(SCALE_HZ[noteIdx] * 0.5, t, dur * 0.85);
    }
    if (this.activeLayers.matcha && (step % 4 === 0)) {
      this._playMatchaGuzheng(hz, t, dur * 2.1);
    }
    if (this.activeLayers.azuki && (step % 4 === 2 || step === 15)) {
      this._playAzukiWindChime(hz * 2.0, t);
    }
    if (this.activeLayers.wasabi && (step === 3 || step === 7 || step === 11 || step === 14 || step === 15)) {
      this._playWasabiTaiko(t, step === 14 || step === 15);
    }
  };

  AudioEngine.prototype._playBaseKotoPluck = function (freq, t, dur, peak) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var flt = ctx.createBiquadFilter();
    var g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(2100, t);
    flt.frequency.exponentialRampToValueAtTime(720, t + Math.max(0.06, dur));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, dur));
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + Math.max(0.06, dur) + 0.02);
    osc.onended = function () { try { osc.disconnect(); flt.disconnect(); g.disconnect(); } catch (e) {} };
  };

  AudioEngine.prototype._playBaseWarmBass = function (freq, t, dur, peak) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var flt = ctx.createBiquadFilter();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(620, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.08, dur));
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + Math.max(0.09, dur) + 0.02);
    osc.onended = function () { try { osc.disconnect(); flt.disconnect(); g.disconnect(); } catch (e) {} };
  };

  AudioEngine.prototype._playWoodBlock = function (freq, t, dur, peak) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.18, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.022);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + dur + 0.015);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 1. 黄油：温暖木琴（基频 + 3.98x 非谐木条泛音 + 10ms 1250Hz BP 柔毡槌击瞬态）
  AudioEngine.prototype._playButterMarimba = function (freq, t, dur) {
    var ctx = this.ctx;
    var dest = this.layerGains.butter || this.musicBus;
    var o1 = ctx.createOscillator();
    var g1 = ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, t);
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(0.11, t + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur));
    o1.connect(g1);
    g1.connect(dest);
    o1.start(t);
    o1.stop(t + Math.max(0.13, dur) + 0.02);
    o1.onended = function () { try { o1.disconnect(); g1.disconnect(); } catch (e) {} };

    // 3.98x 非谐木条泛音
    var o2 = ctx.createOscillator();
    var g2 = ctx.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 3.98, t);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.052, t + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
    o2.connect(g2);
    g2.connect(dest);
    o2.start(t);
    o2.stop(t + 0.06);
    o2.onended = function () { try { o2.disconnect(); g2.disconnect(); } catch (e) {} };

    // 10ms 1250Hz BP 柔毡槌击木条瞬态
    if (this.pinkNoiseBuf) {
      var mSrc = ctx.createBufferSource();
      mSrc.buffer = this.pinkNoiseBuf;
      var mbp = ctx.createBiquadFilter();
      mbp.type = 'bandpass';
      mbp.frequency.setValueAtTime(1250, t);
      mbp.Q.value = 2.2;
      var mg = ctx.createGain();
      mg.gain.setValueAtTime(0.0001, t);
      mg.gain.linearRampToValueAtTime(0.095, t + 0.002);
      mg.gain.exponentialRampToValueAtTime(0.0001, t + 0.011);
      mSrc.connect(mbp);
      mbp.connect(mg);
      mg.connect(dest);
      mSrc.start(t, Math.random() * 1.5, 0.018);
      mSrc.onended = function () { try { mSrc.disconnect(); mbp.disconnect(); mg.disconnect(); } catch (e) {} };
    }
  };

  // 2. 芝士：弹润低音拨弦（柔和 voiceWave + 1.028->1.0 弹性拨弦微弯音 + 1100->340Hz 谐振低通）
  AudioEngine.prototype._playCheesePluckBass = function (freq, t, dur) {
    var ctx = this.ctx;
    var dest = this.layerGains.cheese || this.musicBus;
    var osc = ctx.createOscillator();
    if (this.voiceWave) osc.setPeriodicWave(this.voiceWave);
    else osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.028, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.048);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(340, t + 0.16);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.115, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur));

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + Math.max(0.13, dur) + 0.02);
    osc.onended = function () { try { osc.disconnect(); lp.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 3. 抹茶：清雅弯音古筝（专属 10 阶 kotoWave + 押手弯音 + 桐木双级带通共鸣）
  AudioEngine.prototype._playMatchaGuzheng = function (freq, t, dur) {
    var ctx = this.ctx;
    var dest = this.layerGains.matcha || this.musicBus;
    var osc = ctx.createOscillator();
    if (this.kotoWave) osc.setPeriodicWave(this.kotoWave);
    else osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.038, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.105);

    // 桐木双级带通：上弦亮音带通 + 460Hz 琴腔木共振带通
    var bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(Math.min(2300, freq * 2.05), t);
    bp1.Q.value = 1.75;

    var bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(460, t);
    bp2.Q.value = 1.4;

    var bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.65;

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.115, t + 0.010);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.24, dur));

    osc.connect(bp1);
    osc.connect(bp2);
    bp1.connect(g);
    bp2.connect(bodyGain);
    bodyGain.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + Math.max(0.26, dur) + 0.02);
    osc.onended = function () { try { osc.disconnect(); bp1.disconnect(); bp2.disconnect(); bodyGain.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 4. 红豆黑糖：脆亮和风风铃（3 阶自由管模态 1.0 / 2.756 / 5.404，严格截断 9.5kHz）
  AudioEngine.prototype._playAzukiWindChime = function (freq, t) {
    var ctx = this.ctx;
    var dest = this.layerGains.azuki || this.musicBus;
    var ratios = [1.0, 2.756, 5.404];
    var amps = [0.076, 0.040, 0.020];
    var decs = [0.58, 0.34, 0.18];
    for (var i = 0; i < 3; i++) {
      var modeFreq = freq * ratios[i];
      if (modeFreq > 9500) continue; // 截断 9.5kHz 以上刺耳超高频
      (function (f, a, d) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(a, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        osc.connect(g);
        g.connect(dest);
        osc.start(t);
        osc.stop(t + d + 0.02);
        osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
      })(modeFreq, amps[i], decs[i]);
    }
  };

  // 5. 芥末：灵动小太鼓（真拆分 don 鼓心 182->104Hz vs ka 木框 1480Hz 粉噪 + 940->620Hz）
  AudioEngine.prototype._playWasabiTaiko = function (t, isKa) {
    var ctx = this.ctx;
    var dest = this.layerGains.wasabi || this.musicBus;
    if (!isKa) {
      // don：鼓心牛皮膜弹性扫频
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(182, t);
      osc.frequency.exponentialRampToValueAtTime(104, t + 0.074);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.145, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.14);
      osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
    } else {
      // ka：硬木框 940->620Hz 脆击 + 1480Hz 粉噪木边瞬态
      var wood = ctx.createOscillator();
      var wg = ctx.createGain();
      wood.type = 'triangle';
      wood.frequency.setValueAtTime(940, t);
      wood.frequency.exponentialRampToValueAtTime(620, t + 0.028);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(0.115, t + 0.002);
      wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.044);
      wood.connect(wg);
      wg.connect(dest);
      wood.start(t);
      wood.stop(t + 0.055);
      wood.onended = function () { try { wood.disconnect(); wg.disconnect(); } catch (e) {} };

      if (this.pinkNoiseBuf) {
        var nSrc = ctx.createBufferSource();
        nSrc.buffer = this.pinkNoiseBuf;
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1480, t);
        bp.Q.value = 2.8;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(0.16, t + 0.002);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
        nSrc.connect(bp);
        bp.connect(ng);
        ng.connect(dest);
        nSrc.start(t, Math.random() * 1.5, 0.045);
        nSrc.onended = function () { try { nSrc.disconnect(); bp.disconnect(); ng.disconnect(); } catch (e) {} };
      }
    }
  };

  AudioEngine.prototype._allowSfx = function (tag) {
    var now = performance.now();
    var prev = this.lastSfxMs[tag] || 0;
    if (now - prev < 30) return false;
    this.lastSfxMs[tag] = now;
    return true;
  };

  AudioEngine.prototype._jitter = function () {
    return 1 + (Math.random() * 0.10 - 0.05);
  };

  // 防连续发声抽吸突跳：cancelScheduledValues 后显式锚定当前增益值防老内核跳变
  AudioEngine.prototype._duckMusic = function (durSec) {
    if (!this.ctx || !this.musicDuck) return;
    var now = this.ctx.currentTime;
    var releaseAt = Math.max(this._duckUntil, now + Math.max(0.18, durSec || 0.25));
    this._duckUntil = releaseAt;
    var g = this.musicDuck.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.setTargetAtTime(0.708, now, 0.02);
    g.setTargetAtTime(1.0, releaseAt, 0.09);
  };

  // 独立单音节共振峰发声单元（杜绝单振荡器中段 setValueAtTime 硬跳频，支持元音共振峰自然位移）
  AudioEngine.prototype._triggerVoiceSyllable = function (startT, dur, f0Start, f0End, f1Start, f1End, f2Start, f2End, peakGain) {
    var ctx = this.ctx;
    var f0Peak = Math.max(f0Start, f0End);
    var safeF1Start = Math.max(f1Start, f0Peak * 1.30);
    var safeF1End = Math.max(f1End, f0Peak * 1.30);

    var osc = ctx.createOscillator();
    if (this.voiceWave) osc.setPeriodicWave(this.voiceWave);
    else osc.type = 'triangle';
    osc.frequency.setValueAtTime(f0Start, startT);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, f0End), startT + dur * 0.86);

    var bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(safeF1Start, startT);
    bp1.frequency.exponentialRampToValueAtTime(safeF1End, startT + dur * 0.85);
    bp1.Q.value = 5.0;
    var f1Gain = ctx.createGain();
    f1Gain.gain.value = 0.68;

    var bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(f2Start, startT);
    bp2.frequency.exponentialRampToValueAtTime(f2End, startT + dur * 0.85);
    bp2.Q.value = 5.6;
    var f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.36;

    var bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(f0Peak * 1.45, startT);
    var bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.25;

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startT);
    env.gain.linearRampToValueAtTime(peakGain, startT + Math.min(0.024, dur * 0.22));
    env.gain.exponentialRampToValueAtTime(0.0001, startT + dur);

    osc.connect(bp1);
    osc.connect(bp2);
    osc.connect(bodyLp);
    bp1.connect(f1Gain);
    bp2.connect(f2Gain);
    bodyLp.connect(bodyGain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    bodyGain.connect(env);
    env.connect(this.voiceBus);

    osc.start(startT);
    osc.stop(startT + dur + 0.025);
    osc.onended = function () {
      try {
        osc.disconnect(); bp1.disconnect(); bp2.disconnect();
        f1Gain.disconnect(); f2Gain.disconnect();
        bodyLp.disconnect(); bodyGain.disconnect(); env.disconnect();
      } catch (e) {}
    };
  };

  // 8/8 态棚录级共振峰角色声线：双音节独立发声单元 + 元音共振峰位移 + sleepy 620Hz 粉噪暖息呼噜
  AudioEngine.prototype.playVoice = function (mood) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('voice_' + mood)) return;

    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var cfg = {
      sleepy:  { f0a: 222, f0b: 192, f1a: 500, f1b: 460, f2a: 1080, f2b: 980,  dur: 0.30, gain: 0.19, twoSyl: false },
      crave:   { f0a: 325, f0m: 382, f0b: 445, f1a: 620, f1b: 760,  f2a: 1420, f2b: 1740, dur: 0.30, gain: 0.24, twoSyl: true },
      giggle:  { f0a: 368, f0m: 425, f0b: 492, f1a: 740, f1b: 880,  f2a: 1760, f2b: 2040, dur: 0.28, gain: 0.24, twoSyl: true },
      stretch: { f0a: 305, f0b: 465, f1a: 680, f1b: 820, f2a: 1520, f2b: 1820, dur: 0.28, gain: 0.22, twoSyl: false },
      puff:    { f0a: 268, f0b: 228, f1a: 540, f1b: 490, f2a: 1220, f2b: 1120, dur: 0.20, gain: 0.22, twoSyl: false },
      panic:   { f0a: 408, f0m: 472, f0b: 540, f1a: 820, f1b: 960,  f2a: 1920, f2b: 2180, dur: 0.29, gain: 0.25, twoSyl: true },
      charred: { f0a: 272, f0b: 202, f1a: 530, f1b: 470, f2a: 1160, f2b: 1040, dur: 0.30, gain: 0.22, twoSyl: false },
      cheer:   { f0a: 392, f0m: 475, f0b: 575, f1a: 860, f1b: 1020, f2a: 1980, f2b: 2280, dur: 0.34, gain: 0.26, twoSyl: true }
    }[mood] || { f0a: 340, f0b: 420, f1a: 680, f1b: 760, f2a: 1560, f2b: 1700, dur: 0.22, gain: 0.22, twoSyl: false };

    if (cfg.twoSyl) {
      var d1 = cfg.dur * 0.44;
      var gap = 0.022;
      var d2 = cfg.dur - d1 - gap;
      this._triggerVoiceSyllable(
        now, d1,
        cfg.f0a * j, cfg.f0m * j,
        cfg.f1a, (cfg.f1a + cfg.f1b) * 0.5,
        cfg.f2a, (cfg.f2a + cfg.f2b) * 0.5,
        cfg.gain * 0.90
      );
      this._triggerVoiceSyllable(
        now + d1 + gap, Math.max(0.10, d2),
        cfg.f0m * 0.96 * j, cfg.f0b * j,
        (cfg.f1a + cfg.f1b) * 0.5, cfg.f1b,
        (cfg.f2a + cfg.f2b) * 0.5, cfg.f2b,
        cfg.gain
      );
    } else {
      this._triggerVoiceSyllable(
        now, cfg.dur,
        cfg.f0a * j, cfg.f0b * j,
        cfg.f1a, cfg.f1b,
        cfg.f2a, cfg.f2b,
        cfg.gain
      );
    }

    // sleepy 专属 620Hz 粉噪暖息呼噜
    if (mood === 'sleepy' && this.pinkNoiseBuf) {
      var pSrc = ctx.createBufferSource();
      pSrc.buffer = this.pinkNoiseBuf;
      var pbp = ctx.createBiquadFilter();
      pbp.type = 'bandpass';
      pbp.frequency.setValueAtTime(620 * j, now);
      pbp.Q.value = 2.4;
      var pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.11, now + 0.08);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      pSrc.connect(pbp);
      pbp.connect(pg);
      pg.connect(this.voiceBus);
      pSrc.start(now, Math.random() * 1.4, 0.36);
      pSrc.onended = function () { try { pSrc.disconnect(); pbp.disconnect(); pg.disconnect(); } catch (e) {} };
    }

    this._duckMusic(cfg.dur);
  };

  // 脆壳戳泡「噗嗤！」泄压声
  AudioEngine.prototype.playBubblePop = function () {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('pop')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();

    var osc = ctx.createOscillator();
    var g1 = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240 * j, now);
    osc.frequency.exponentialRampToValueAtTime(680 * j, now + 0.055);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.28, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g1);
    g1.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.09);
    osc.onended = function () { try { osc.disconnect(); g1.disconnect(); } catch (e) {} };

    if (this.pinkNoiseBuf) {
      var nSrc = ctx.createBufferSource();
      nSrc.buffer = this.pinkNoiseBuf;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100 * j, now);
      bp.frequency.exponentialRampToValueAtTime(980 * j, now + 0.16);
      bp.Q.value = 1.8;
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now + 0.01);
      g2.gain.linearRampToValueAtTime(0.32, now + 0.03);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      nSrc.connect(bp);
      bp.connect(g2);
      g2.connect(this.sfxBus);
      nSrc.start(now, Math.random() * 1.5, 0.22);
      nSrc.onended = function () { try { nSrc.disconnect(); bp.disconnect(); g2.disconnect(); } catch (e) {} };
    }
  };

  // 黏润咕嘟冒泡声
  AudioEngine.prototype.playBubbleRise = function () {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('bubble_rise')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 * j, now);
    osc.frequency.exponentialRampToValueAtTime(340 * j, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.13);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 音频级双振荡器五度拉丝弦紧（osc2Gain=0.42 平衡 + 黄金带 6.8Hz 丝滑提亮 + 危险带 11Hz+ 扯向 1.54x）
  AudioEngine.prototype.updateStretchSound = function (ratio, isDanger, isGold) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) {
      this.stopStretchSound();
      return;
    }
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var clamped = Math.max(0, Math.min(1, ratio));
    if (!this.stretchOsc1) {
      var osc1 = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var osc2Gain = ctx.createGain();
      var lfo = ctx.createOscillator();
      var lfoGain = ctx.createGain();
      var flt = ctx.createBiquadFilter();
      var g = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc2Gain.gain.value = 0.42;
      lfo.type = 'sine';
      lfo.frequency.value = 6.2;
      lfoGain.gain.value = 2.4;

      flt.type = 'lowpass';
      flt.frequency.value = 950;
      g.gain.value = 0.0001;

      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);
      osc1.connect(flt);
      osc2.connect(osc2Gain);
      osc2Gain.connect(flt);
      flt.connect(g);
      g.connect(this.sfxBus);

      osc1.start(now);
      osc2.start(now);
      lfo.start(now);

      this.stretchOsc1 = osc1;
      this.stretchOsc2 = osc2;
      this.stretchOsc2Gain = osc2Gain;
      this.stretchLfo = lfo;
      this.stretchLfoGain = lfoGain;
      this.stretchFilter = flt;
      this.stretchGain = g;
    }

    var targetHz = 215 + clamped * 335;
    var fifthRatio = isDanger ? 1.54 : 1.498;
    var lfoRate = isDanger ? (11.5 + clamped * 3.8) : (isGold ? 6.8 : (5.6 + clamped * 2.2));
    var lfoDepth = isDanger ? 14.5 : (isGold ? 4.4 : (2.2 + clamped * 2.6));
    var cutoffHz = 760 + clamped * 760 + (isGold && !isDanger ? 340 : 0);

    this.stretchOsc1.frequency.setTargetAtTime(targetHz, now, 0.024);
    this.stretchOsc2.frequency.setTargetAtTime(targetHz * fifthRatio, now, isDanger ? 0.04 : 0.024);
    this.stretchLfo.frequency.setTargetAtTime(lfoRate, now, 0.03);
    this.stretchLfoGain.gain.setTargetAtTime(lfoDepth, now, 0.03);
    this.stretchFilter.frequency.setTargetAtTime(cutoffHz, now, 0.03);
    this.stretchGain.gain.setTargetAtTime(0.050 + clamped * 0.095, now, 0.025);
  };

  AudioEngine.prototype.stopStretchSound = function () {
    if (!this.stretchOsc1 || !this.ctx) return;
    var osc1 = this.stretchOsc1;
    var osc2 = this.stretchOsc2;
    var osc2Gain = this.stretchOsc2Gain;
    var lfo = this.stretchLfo;
    var lfoGain = this.stretchLfoGain;
    var flt = this.stretchFilter;
    var g = this.stretchGain;
    this.stretchOsc1 = null;
    this.stretchOsc2 = null;
    this.stretchOsc2Gain = null;
    this.stretchLfo = null;
    this.stretchLfoGain = null;
    this.stretchFilter = null;
    this.stretchGain = null;
    try {
      var now = this.ctx.currentTime;
      g.gain.setTargetAtTime(0.0001, now, 0.015);
      osc1.stop(now + 0.08);
      if (osc2) osc2.stop(now + 0.08);
      if (lfo) lfo.stop(now + 0.08);
      osc1.onended = function () {
        try {
          osc1.disconnect();
          if (osc2) osc2.disconnect();
          if (osc2Gain) osc2Gain.disconnect();
          if (lfo) lfo.disconnect();
          if (lfoGain) lfoGain.disconnect();
          flt.disconnect();
          g.disconnect();
        } catch (e) {}
      };
    } catch (e) {}
  };

  // 轻戳软弹 / 揉抚软糯声
  AudioEngine.prototype.playSquish = function (intensity) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('squish')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    var fStart = (145 + (intensity || 0.5) * 60) * j;
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.45, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(fStart * 0.85, now + 0.11);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.14);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 翻面嗖声（音高抛物弧 + 带通粉噪掠风）与落地回弹噗通
  AudioEngine.prototype.playFlipWhoosh = function (isGold) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('flip')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 * j, now);
    osc.frequency.exponentialRampToValueAtTime((isGold ? 620 : 460) * j, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(260 * j, now + 0.28);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.32);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };

    // 带通粉噪空翻掠风层
    if (this.pinkNoiseBuf) {
      var wSrc = ctx.createBufferSource();
      wSrc.buffer = this.pinkNoiseBuf;
      var wbp = ctx.createBiquadFilter();
      wbp.type = 'bandpass';
      wbp.frequency.setValueAtTime(540 * j, now);
      wbp.frequency.exponentialRampToValueAtTime((isGold ? 1820 : 1420) * j, now + 0.13);
      wbp.frequency.exponentialRampToValueAtTime(680 * j, now + 0.26);
      wbp.Q.value = 1.5;
      var wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now);
      wg.gain.linearRampToValueAtTime(isGold ? 0.28 : 0.22, now + 0.055);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
      wSrc.connect(wbp);
      wbp.connect(wg);
      wg.connect(this.sfxBus);
      wSrc.start(now, Math.random() * 1.4, 0.30);
      wSrc.onended = function () { try { wSrc.disconnect(); wbp.disconnect(); wg.disconnect(); } catch (e) {} };
    }
  };

  AudioEngine.prototype.playLandThump = function () {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('land')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 * j, now);
    osc.frequency.exponentialRampToValueAtTime(68 * j, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.17);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 拉丝崩断声
  AudioEngine.prototype.playSnap = function () {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    if (!this._allowSfx('snap')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * j, now);
    osc.frequency.exponentialRampToValueAtTime(110 * j, now + 0.13);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.18);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 竹纸扇呼风声
  AudioEngine.prototype.playFanWhoosh = function (cooling) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted || !this.pinkNoiseBuf) return;
    if (!this._allowSfx('fan')) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((cooling ? 1300 : 620) * j, now);
    bp.frequency.exponentialRampToValueAtTime((cooling ? 520 : 1200) * j, now + 0.22);
    bp.Q.value = 1.2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now, Math.random() * 1.4, 0.28);
    src.onended = function () { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {} };
  };

  // 锁泡清叮（走 cueBus 防抽吸）
  AudioEngine.prototype.playLockChime = function (noteHz) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var base = (noteHz || 783.99) * (0.98 + (j - 0.95) * 0.4);
    var freqs = [base, base * 1.5];
    for (var i = 0; i < freqs.length; i++) {
      (function (f, delay, amp, cueBus) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(amp, now + delay + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.42);
        osc.connect(g);
        g.connect(cueBus);
        osc.start(now + delay);
        osc.stop(now + delay + 0.45);
        osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
      })(freqs[i], i * 0.055, i === 0 ? 0.24 : 0.16, this.cueBus);
    }
  };

  // 封馅炼金和弦
  AudioEngine.prototype.playAlchemyChord = function (isCombo) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var notes = isCombo ? [587.33, 739.99, 880.00, 1174.66] : [587.33, 783.99, 880.00];
    for (var i = 0; i < notes.length; i++) {
      (function (f, delay, cueBus) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + delay);
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(0.18, now + delay + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.55);
        osc.connect(g);
        g.connect(cueBus);
        osc.start(now + delay);
        osc.stop(now + delay + 0.60);
        osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
      })(notes[i], i * 0.05, this.cueBus);
    }
  };

  // 第三幕收口音效（海苔 3 段错峰脆折 2700/3850/4700Hz / 豆粉扫频粉幕 + 5 颗高 Q 落粒）
  AudioEngine.prototype.playFinisher = function (kind) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted || !this.pinkNoiseBuf) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();

    if (kind === 'nori') {
      var noriFreqs = [2700, 3850, 4700];
      var noriDelays = [0, 0.046, 0.094];
      var noriGains = [0.28, 0.24, 0.20];
      for (var ni = 0; ni < 3; ni++) {
        (function (f, del, pk, buf, bus) {
          var src = ctx.createBufferSource();
          src.buffer = buf;
          var bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(f * j, now + del);
          bp.Q.value = 2.2;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now + del);
          g.gain.linearRampToValueAtTime(pk, now + del + 0.007);
          g.gain.exponentialRampToValueAtTime(0.0001, now + del + 0.068);
          src.connect(bp);
          bp.connect(g);
          g.connect(bus);
          src.start(now + del, Math.random() * 1.4, 0.085);
          src.onended = function () { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {} };
        })(noriFreqs[ni], noriDelays[ni], noriGains[ni], this.pinkNoiseBuf, this.sfxBus);
      }
    } else {
      // 豆粉扫频粉幕
      var veil = ctx.createBufferSource();
      veil.buffer = this.pinkNoiseBuf;
      var vbp = ctx.createBiquadFilter();
      vbp.type = 'bandpass';
      vbp.frequency.setValueAtTime(4200 * j, now);
      vbp.frequency.exponentialRampToValueAtTime(2400 * j, now + 0.40);
      vbp.Q.value = 1.9;
      var vg = ctx.createGain();
      vg.gain.setValueAtTime(0.0001, now);
      vg.gain.linearRampToValueAtTime(0.22, now + 0.04);
      vg.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      veil.connect(vbp);
      vbp.connect(vg);
      vg.connect(this.sfxBus);
      veil.start(now, Math.random() * 1.2, 0.48);
      veil.onended = function () { try { veil.disconnect(); vbp.disconnect(); vg.disconnect(); } catch (e) {} };

      // 5 颗高 Q 细粉落粒
      var grainFreqs = [3100, 3820, 4460, 3520, 5080];
      var grainDelays = [0.04, 0.10, 0.17, 0.24, 0.31];
      for (var gi = 0; gi < 5; gi++) {
        (function (gf, gd, buf, bus) {
          var gs = ctx.createBufferSource();
          gs.buffer = buf;
          var gbp = ctx.createBiquadFilter();
          gbp.type = 'bandpass';
          gbp.frequency.setValueAtTime(gf * j, now + gd);
          gbp.Q.value = 6.8;
          var gg = ctx.createGain();
          gg.gain.setValueAtTime(0.0001, now + gd);
          gg.gain.linearRampToValueAtTime(0.16, now + gd + 0.004);
          gg.gain.exponentialRampToValueAtTime(0.0001, now + gd + 0.026);
          gs.connect(gbp);
          gbp.connect(gg);
          gg.connect(bus);
          gs.start(now + gd, Math.random() * 1.4, 0.036);
          gs.onended = function () { try { gs.disconnect(); gbp.disconnect(); gg.disconnect(); } catch (e) {} };
        })(grainFreqs[gi], grainDelays[gi], this.pinkNoiseBuf, this.sfxBus);
      }
    }
    this.playLockChime(kind === 'nori' ? 659.25 : 880.00);
  };

  // 出炉 5 阶模态黄铜铃（1.0 / 2.32 / 3.87 / 5.41 / 7.12，走 cueBus + 快启限幅）
  AudioEngine.prototype.playBrassBell = function () {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running' || this.muted) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var j = this._jitter();
    var baseHz = 740 * (0.985 + (j - 0.95) * 0.3);
    var amps = [0.26, 0.16, 0.10, 0.06, 0.035];
    var decays = [1.45, 0.95, 0.62, 0.40, 0.24];

    for (var i = 0; i < BELL_MODES.length; i++) {
      (function (freq, amp, dec, cueBus) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dec);
        osc.connect(g);
        g.connect(cueBus);
        osc.start(now);
        osc.stop(now + dec + 0.04);
        osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
      })(baseHz * BELL_MODES[i], amps[i], decays[i], this.cueBus);
    }

    if (this.pinkNoiseBuf) {
      var nSrc = ctx.createBufferSource();
      nSrc.buffer = this.pinkNoiseBuf;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200 * j;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      nSrc.connect(hp);
      hp.connect(ng);
      ng.connect(this.cueBus);
      nSrc.start(now, 0.1, 0.025);
      nSrc.onended = function () { try { nSrc.disconnect(); hp.disconnect(); ng.disconnect(); } catch (e) {} };
    }
  };

  global.MochiAudio = new AudioEngine();
})(window);

(function (global) {
  'use strict';

  // 五声音阶（D大调宫商角徵羽：D4..D6）
  var PENTATONIC = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
  // 洞箫低音域五声（A2..A4，用于空山竹林吟唱与Boss低沉气鸣）
  var XIAO_SCALE = [110.0, 146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0];
  // 真实薄钢刀刃非谐波弯曲模态比（Euler-Bernoulli 自由/夹持复合钢刃模态）
  var STEEL_MODES = [1.0, 2.756, 4.18, 5.404, 6.82];
  // 中国古刹青铜禅钟非谐波泛音模态比
  var BELL_MODES = [1.0, 2.008, 2.76, 4.07, 5.43];

  function sliderToGain(v) {
    var c = Math.max(0, Math.min(1, v));
    return c <= 0 ? 0 : c * c;
  }

  function SoundEngine() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.sfxHurtDip = null;
    this.uiBus = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.guzhengBody = null;
    this.slowMoFilter = null;
    this.slowMoAmbDuck = null;
    this.slowMoActive = false;
    this.delayIn = null;
    this.sfxDelaySend = null;
    this.musicDelaySend = null;
    this.rainDelaySend = null;
    this.ambienceBus = null;
    this.rainGain = null;
    this.rainHighGain = null;
    this.rainLowGain = null;
    this.muted = false;
    this.pinkNoiseBuffer = null;
    this.whiteNoiseBuffer = null;
    this.rainNode = null;
    this.rainLowNode = null;
    this.rainLfo = null;
    this.schedulerTimer = null;
    this.dropTimer = null;
    this.nextNoteTime = 0;
    this.musicStep = 0;
    this.bossMode = false;
    this.comboHeat = 0;
    this.rainLevel = 0.25;
    this.volMusic = 1.0;
    this.volSfx = 1.0;
    this.volRain = 1.0;
    this._ksCache = {};
    this._ksCacheKeys = [];
    this._prewarmQueue = [];
    this._prewarmTimer = null;
    this._prewarmIdleId = null;
    this._prewarmDone = false;
    this._lastSlashVariant = -1;
    this._lastLandVariant = -1;
    this._lastPropBreakMs = 0;
    this._lastTitleSwipeMs = 0;
    this._lastLeafCutMs = 0;
    this._lastTitleOmenMs = 0;
    this._lastTriPreviewMs = 0;
    this._lastPhaseBellMs = 0;
    this._lastTalismanCastMs = 0;
    this._lastSynergyMs = 0;
    this._bindVisibility();
  }

  SoundEngine.prototype._stopPrewarm = function () {
    if (this._prewarmTimer) {
      clearTimeout(this._prewarmTimer);
      this._prewarmTimer = null;
    }
    if (this._prewarmIdleId && typeof global.cancelIdleCallback === 'function') {
      try { global.cancelIdleCallback(this._prewarmIdleId); } catch (e) {}
      this._prewarmIdleId = null;
    }
  };

  SoundEngine.prototype._stopTimers = function () {
    this._stopPrewarm();
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.dropTimer) {
      clearTimeout(this.dropTimer);
      this.dropTimer = null;
    }
  };

  SoundEngine.prototype._pauseForBackground = function () {
    this._stopTimers();
    if (!this.ctx) return;
    try {
      var sp = this.ctx.suspend();
      if (sp && typeof sp.catch === 'function') sp.catch(function () {});
    } catch (e) {}
  };

  SoundEngine.prototype._resumeFromForeground = function () {
    if (!this.ctx || this.muted || document.hidden) return;
    try {
      var rp = this.ctx.resume();
      if (rp && typeof rp.catch === 'function') rp.catch(function () {});
      this.nextNoteTime = this.ctx.currentTime + 0.08;
      this._startBambooDrops();
      this._startLookaheadMusic();
      if (!this._prewarmDone && this._prewarmQueue.length > 0) {
        this._schedulePrewarmStep();
      }
    } catch (e) {}
  };

  SoundEngine.prototype._bindVisibility = function () {
    var self = this;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self._pauseForBackground();
      } else {
        self._resumeFromForeground();
      }
    });
    window.addEventListener('pagehide', function () {
      self._pauseForBackground();
    });
    window.addEventListener('blur', function () {
      self._pauseForBackground();
    });
    window.addEventListener('pageshow', function () {
      self._resumeFromForeground();
    });
    window.addEventListener('focus', function () {
      self._resumeFromForeground();
    });
  };

  SoundEngine.prototype._makePanner = function (panVal) {
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      try {
        var p = this.ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, panVal || 0));
        return p;
      } catch (e) {}
    }
    var g = this.ctx.createGain();
    g.gain.value = 1.0;
    return g;
  };

  SoundEngine.prototype._pickNonRepeating = function (count, lastKey) {
    var idx = Math.floor(Math.random() * count);
    if (count > 1 && idx === this[lastKey]) {
      idx = (idx + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    this[lastKey] = idx;
    return idx;
  };

  SoundEngine.prototype.ensure = function () {
    if (this.muted) return false;
    if (!this.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();

        // 母带链路：去直流次声高通 -> 温润高频搁架(-3.5dB@5.8kHz 去数码刺耳感) -> 音乐性压缩 -> 安全限幅 -> 净空修剪
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.72;

        var subCut = this.ctx.createBiquadFilter();
        subCut.type = 'highpass';
        subCut.frequency.value = 28;
        subCut.Q.value = 0.7;

        var warmShelf = this.ctx.createBiquadFilter();
        warmShelf.type = 'highshelf';
        warmShelf.frequency.value = 5800;
        warmShelf.gain.value = -3.5;

        var comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 14;
        comp.ratio.value = 5.0;
        comp.attack.value = 0.003;
        comp.release.value = 0.16;

        var limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -2.4;
        limiter.knee.value = 2.0;
        limiter.ratio.value = 20;
        limiter.attack.value = 0.001;
        limiter.release.value = 0.065;

        var outTrim = this.ctx.createGain();
        outTrim.gain.value = 0.85;

        this.master.connect(subCut);
        subCut.connect(warmShelf);
        warmShelf.connect(comp);
        comp.connect(limiter);
        limiter.connect(outTrim);
        outTrim.connect(this.ctx.destination);

        // 战斗音效总线（附受创瞬时闷耳低通滤波器，平时完全通透）
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.88 * sliderToGain(this.volSfx);
        this.sfxHurtDip = this.ctx.createBiquadFilter();
        this.sfxHurtDip.type = 'lowpass';
        this.sfxHurtDip.frequency.value = 16000;
        this.sfxHurtDip.Q.value = 0.7;
        this.sfxBus.connect(this.sfxHurtDip);
        this.sfxHurtDip.connect(this.master);

        // 干声 UI 竹木石印总线（始终清晰居中，不受慢镜与回响沾染）
        this.uiBus = this.ctx.createGain();
        this.uiBus.gain.value = 0.74 * sliderToGain(this.volSfx);
        this.uiBus.connect(this.master);

        // 音乐闪避层 + 慢镜低通层
        this.musicDuck = this.ctx.createGain();
        this.musicDuck.gain.value = 1.0;

        this.slowMoFilter = this.ctx.createBiquadFilter();
        this.slowMoFilter.type = 'lowpass';
        this.slowMoFilter.frequency.value = 12500;
        this.slowMoFilter.Q.value = 0.72;
        this.musicDuck.connect(this.slowMoFilter);
        this.slowMoFilter.connect(this.master);

        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.34 * sliderToGain(this.volMusic);
        this.musicBus.connect(this.musicDuck);

        // 古筝桐木共鸣箱体总线（245Hz 气腔 + 450Hz 桐木面板共振 + 5.4kHz 丝弦温润截止）
        this.guzhengBody = this.ctx.createGain();
        this.guzhengBody.gain.value = 1.0;
        var woodCavity = this.ctx.createBiquadFilter();
        woodCavity.type = 'peaking';
        woodCavity.frequency.value = 245;
        woodCavity.Q.value = 2.1;
        woodCavity.gain.value = 3.4;

        var woodBoard = this.ctx.createBiquadFilter();
        woodBoard.type = 'peaking';
        woodBoard.frequency.value = 455;
        woodBoard.Q.value = 1.8;
        woodBoard.gain.value = 2.4;

        var woodLp = this.ctx.createBiquadFilter();
        woodLp.type = 'lowpass';
        woodLp.frequency.value = 5400;
        woodLp.Q.value = 0.65;

        this.guzhengBody.connect(woodCavity);
        woodCavity.connect(woodBoard);
        woodBoard.connect(woodLp);
        woodLp.connect(this.musicBus);

        // 空山幽谷立体声双素数抽头回响（早期反射 43ms + 0.19s / 0.31s 互馈阻尼回谷）
        this.delayIn = this.ctx.createGain();
        this.delayIn.gain.value = 0.30;

        // 分轨回响发送门控（确保任一分轨滑块归零时，其山谷湿声亦彻底静音）
        this.sfxDelaySend = this.ctx.createGain();
        this.sfxDelaySend.gain.value = sliderToGain(this.volSfx);
        this.sfxDelaySend.connect(this.delayIn);

        this.musicDelaySend = this.ctx.createGain();
        this.musicDelaySend.gain.value = sliderToGain(this.volMusic);
        this.musicDelaySend.connect(this.delayIn);

        this.rainDelaySend = this.ctx.createGain();
        this.rainDelaySend.gain.value = 0.35 * sliderToGain(this.volRain);
        this.rainDelaySend.connect(this.delayIn);

        var earlyDelay = this.ctx.createDelay(0.15);
        earlyDelay.delayTime.value = 0.043;
        var earlyLp = this.ctx.createBiquadFilter();
        earlyLp.type = 'lowpass';
        earlyLp.frequency.value = 3100;
        var earlyGain = this.ctx.createGain();
        earlyGain.gain.value = 0.22;
        this.delayIn.connect(earlyDelay);
        earlyDelay.connect(earlyLp);
        earlyLp.connect(earlyGain);
        earlyGain.connect(this.musicDuck);

        var tapL = this.ctx.createDelay(0.6);
        tapL.delayTime.value = 0.19;
        var hpL = this.ctx.createBiquadFilter();
        hpL.type = 'highpass';
        hpL.frequency.value = 250;
        var lpL = this.ctx.createBiquadFilter();
        lpL.type = 'lowpass';
        lpL.frequency.value = 2200;
        var fbL = this.ctx.createGain();
        fbL.gain.value = 0.27;
        var crossLR = this.ctx.createGain();
        crossLR.gain.value = 0.13;
        var panL = this._makePanner(-0.42);

        var tapR = this.ctx.createDelay(0.6);
        tapR.delayTime.value = 0.31;
        var hpR = this.ctx.createBiquadFilter();
        hpR.type = 'highpass';
        hpR.frequency.value = 230;
        var lpR = this.ctx.createBiquadFilter();
        lpR.type = 'lowpass';
        lpR.frequency.value = 1850;
        var fbR = this.ctx.createGain();
        fbR.gain.value = 0.25;
        var crossRL = this.ctx.createGain();
        crossRL.gain.value = 0.13;
        var panR = this._makePanner(0.42);

        var canyonMix = this.ctx.createGain();
        canyonMix.gain.value = 0.68;

        this.delayIn.connect(tapL);
        this.delayIn.connect(tapR);

        tapL.connect(hpL);
        hpL.connect(lpL);
        lpL.connect(fbL);
        fbL.connect(tapL);
        lpL.connect(crossLR);
        crossLR.connect(tapR);
        lpL.connect(panL);
        panL.connect(canyonMix);

        tapR.connect(hpR);
        hpR.connect(lpR);
        lpR.connect(fbR);
        fbR.connect(tapR);
        lpR.connect(crossRL);
        crossRL.connect(tapL);
        lpR.connect(panR);
        panR.connect(canyonMix);

        canyonMix.connect(this.musicDuck);

        // 雨声环境总线（含独立慢镜闪避层，绝不覆盖玩家音量滑块）
        this.ambienceBus = this.ctx.createGain();
        this.ambienceBus.gain.value = 0.22 * sliderToGain(this.volRain);
        this.slowMoAmbDuck = this.ctx.createGain();
        this.slowMoAmbDuck.gain.value = 1.0;
        this.ambienceBus.connect(this.slowMoAmbDuck);
        this.slowMoAmbDuck.connect(this.slowMoFilter);

        this._createPinkNoiseBuffer();
        this._startRain();
        this._startBambooDrops();
        this._startLookaheadMusic();
        this._startPrewarm();
      } catch (e) {
        return false;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
      try {
        var rp = this.ctx.resume();
        if (rp && typeof rp.catch === 'function') rp.catch(function () {});
        this.nextNoteTime = this.ctx.currentTime + 0.08;
      } catch (e) {}
    }
    return !!this.ctx;
  };

  // ==================== 空闲帧分批预热核心五声 Karplus-Strong 波形缓存 ====================
  SoundEngine.prototype._startPrewarm = function () {
    if (this._prewarmDone || !this.ctx) return;
    this._prewarmQueue = [
      // 首斩连击与首小节主干五声（覆盖高低八度与标准明度，彻底消除首斩微抖）
      [PENTATONIC[0], 0.54, 0.56, 0.22, 0],
      [PENTATONIC[0] * 0.5, 0.94, 0.60, 0.22, 0],
      [PENTATONIC[1], 0.54, 0.56, 0.22, 0],
      [PENTATONIC[2], 0.54, 0.56, 0.22, 0],
      [PENTATONIC[2] * 0.5, 0.94, 0.48, 0.22, 0],
      [PENTATONIC[3], 0.54, 0.56, 0.22, 0],
      [PENTATONIC[3] * 0.5, 0.94, 0.48, 0.22, 0],
      [PENTATONIC[4], 0.54, 0.56, 0.22, 0],
      [PENTATONIC[5], 0.74, 0.66, 0.16, 0],
      [PENTATONIC[5] * 0.5, 1.27, 0.60, 0.22, 0],
      [PENTATONIC[6], 0.62, 0.65, 0.22, 0],
      [PENTATONIC[7], 0.72, 0.68, 0.22, 0],
      [PENTATONIC[8], 0.85, 0.65, 0.16, 0],
      [PENTATONIC[0], 0.54, 0.56, 0.22, 1],
      [PENTATONIC[3], 0.54, 0.56, 0.22, 1],
      [PENTATONIC[5], 0.74, 0.66, 0.16, 1]
    ];
    this._schedulePrewarmStep();
  };

  SoundEngine.prototype._schedulePrewarmStep = function () {
    var self = this;
    if (this._prewarmDone || !this.ctx || this.muted || document.hidden) return;
    if (this._prewarmTimer || this._prewarmIdleId) return;
    if (this._prewarmQueue.length === 0) {
      this._prewarmDone = true;
      return;
    }
    var runBatch = function () {
      self._prewarmTimer = null;
      self._prewarmIdleId = null;
      if (!self.ctx || self.muted || document.hidden) return;
      var item = self._prewarmQueue.shift();
      if (item) {
        try {
          self._getGuzhengBuffer(item[0], item[1], item[2], item[3], item[4]);
        } catch (e) {}
      }
      if (self._prewarmQueue.length === 0) {
        self._prewarmDone = true;
      } else {
        self._schedulePrewarmStep();
      }
    };
    if (typeof global.requestIdleCallback === 'function') {
      try {
        this._prewarmIdleId = global.requestIdleCallback(runBatch, { timeout: 180 });
        return;
      } catch (e) {}
    }
    this._prewarmTimer = setTimeout(runBatch, 45);
  };

  // Paul Kellet 7 极点温润粉红噪声（3.6s 首尾交叉淡化无缝循环）+ 短白噪瞬态缓冲
  SoundEngine.prototype._createPinkNoiseBuffer = function () {
    var sr = this.ctx.sampleRate;
    var len = Math.floor(sr * 3.6);
    var pinkBuf = this.ctx.createBuffer(1, len, sr);
    var pData = pinkBuf.getChannelData(0);
    var whiteBuf = this.ctx.createBuffer(1, Math.floor(sr * 1.2), sr);
    var wData = whiteBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (i < wData.length) wData[i] = w;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    var xfade = Math.min(Math.floor(sr * 0.10), Math.floor(len * 0.1));
    for (var k = 0; k < xfade; k++) {
      var t = k / xfade;
      pData[k] = pData[k] * t + pData[len - xfade + k] * (1 - t);
    }
    this.pinkNoiseBuffer = pinkBuf;
    this.whiteNoiseBuffer = whiteBuf;
  };

  // ==================== 分数延迟 Karplus-Strong 真实古筝波导合成 ====================
  SoundEngine.prototype._getGuzhengBuffer = function (freq, durSec, brightness, pluckPos, variant) {
    var sr = this.ctx.sampleRate;
    var qFreq = Math.max(80, Math.min(2400, freq));
    var key = Math.round(qFreq * 2) + '_' + Math.round(durSec * 10) + '_' + Math.round(brightness * 10) + '_' + (variant || 0);
    if (this._ksCache[key]) return this._ksCache[key];

    var totalSamples = Math.max(256, Math.floor(sr * durSec));
    var buf = this.ctx.createBuffer(1, totalSamples, sr);
    var out = buf.getChannelData(0);

    // 弦阻尼因子（控制高频泛音比基频衰减更快的真实丝弦特性）
    var damp = Math.max(0.14, Math.min(0.46, 0.44 - brightness * 0.24));
    // 精确分数延迟补偿低通滤波群延迟，确保跨八度严丝合缝
    var exactDelay = Math.max(4.0, (sr / qFreq) - damp);
    var dInt = Math.floor(exactDelay);
    var dFrac = exactDelay - dInt;
    var excLen = dInt + 3;

    var raw = new Float32Array(totalSamples);
    var prevW = 0;
    var tempExc = new Float32Array(excLen);
    var smoothCoeff = 0.52 + brightness * 0.26;
    for (var i = 0; i < excLen; i++) {
      var r = Math.random() * 2 - 1;
      prevW = smoothCoeff * r + (1 - smoothCoeff) * prevW;
      tempExc[i] = prevW;
    }

    // 靠近筝码拨弦位置的梳状滤波抵消（营造古筝特有的清脆木质码音）
    var pluckOffset = Math.max(2, Math.min(excLen - 1, Math.floor(exactDelay * (pluckPos || 0.22))));
    var mean = 0;
    for (var j = 0; j < excLen; j++) {
      var comb = tempExc[j] - 0.52 * (j >= pluckOffset ? tempExc[j - pluckOffset] : 0);
      var fundSeed = 0.26 * Math.sin((2 * Math.PI * j) / exactDelay);
      raw[j] = comb * 0.78 + fundSeed;
      mean += raw[j];
    }
    mean /= excLen;
    for (var m = 0; m < excLen; m++) {
      raw[m] -= mean;
    }

    // 按频率自适应衰减系数，使高音清越不骤断、低音浑厚有余韵
    var decay = Math.pow(0.0018, 1 / Math.max(24, qFreq * durSec));
    if (decay > 0.9985) decay = 0.9985;

    for (var n = excLen; n < totalSamples; n++) {
      var i0 = n - dInt;
      var s0 = raw[i0] * (1 - dFrac) + raw[i0 - 1] * dFrac;
      var s1 = raw[i0 - 1] * (1 - dFrac) + raw[i0 - 2] * dFrac;
      raw[n] = decay * ((1 - damp) * s0 + damp * s1);
    }

    // 一阶去直流 + 峰值归一 + 极短义甲柔和起振/尾音淡出
    var prevX = 0;
    var prevY = 0;
    var peak = 0.0001;
    for (var u = 0; u < totalSamples; u++) {
      var x = raw[u];
      var y = x - prevX + 0.995 * prevY;
      prevX = x;
      prevY = y;
      out[u] = y;
      var ay = y < 0 ? -y : y;
      if (ay > peak) peak = ay;
    }

    var norm = 0.84 / peak;
    var atkSamples = Math.min(Math.floor(sr * 0.0022), Math.floor(totalSamples * 0.1));
    var relSamples = Math.min(Math.floor(sr * 0.032), Math.floor(totalSamples * 0.25));
    for (var v = 0; v < totalSamples; v++) {
      var env = 1.0;
      if (v < atkSamples) env = v / atkSamples;
      else if (v > totalSamples - relSamples) env = (totalSamples - v) / relSamples;
      out[v] = out[v] * norm * env;
    }

    if (this._ksCacheKeys.length >= 64) {
      var oldest = this._ksCacheKeys.shift();
      delete this._ksCache[oldest];
    }
    this._ksCache[key] = buf;
    this._ksCacheKeys.push(key);
    return buf;
  };

  // 双层竹林夜雨：高层竹梢细雨（含缓风呼吸调制）+ 低层青瓦泥地暖雨声
  SoundEngine.prototype._startRain = function () {
    if (!this.ctx || !this.pinkNoiseBuffer || this.rainNode) return;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.36 + this.rainLevel * 0.78;
    this.rainGain.connect(this.ambienceBus);

    // 高频竹叶细雨层
    var srcHi = this.ctx.createBufferSource();
    srcHi.buffer = this.pinkNoiseBuffer;
    srcHi.loop = true;

    var hpHi = this.ctx.createBiquadFilter();
    hpHi.type = 'highpass';
    hpHi.frequency.value = 980;
    var lpHi = this.ctx.createBiquadFilter();
    lpHi.type = 'lowpass';
    lpHi.frequency.value = 3900;
    lpHi.Q.value = 0.55;

    this.rainHighGain = this.ctx.createGain();
    this.rainHighGain.gain.value = 0.34 + this.rainLevel * 0.34;
    var panHi = this._makePanner(-0.14);

    // 极缓风势呼吸 LFO，让雨势如穿林山风般起伏自然
    var windLfo = this.ctx.createOscillator();
    var windDepth = this.ctx.createGain();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.13;
    windDepth.gain.value = 0.065;
    windLfo.connect(windDepth);
    windDepth.connect(this.rainHighGain.gain);
    windLfo.start();
    this.rainLfo = windLfo;

    srcHi.connect(hpHi);
    hpHi.connect(lpHi);
    lpHi.connect(this.rainHighGain);
    this.rainHighGain.connect(panHi);
    panHi.connect(this.rainGain);
    srcHi.start(0, 0.12);
    this.rainNode = srcHi;

    // 低频檐瓦暖雨层（异速异相位错开循环，杜绝相位梳状与循环缝隙）
    var srcLo = this.ctx.createBufferSource();
    srcLo.buffer = this.pinkNoiseBuffer;
    srcLo.loop = true;
    srcLo.playbackRate.value = 0.93;

    var hpLo = this.ctx.createBiquadFilter();
    hpLo.type = 'highpass';
    hpLo.frequency.value = 145;
    var lpLo = this.ctx.createBiquadFilter();
    lpLo.type = 'lowpass';
    lpLo.frequency.value = 1080;
    lpLo.Q.value = 0.65;

    this.rainLowGain = this.ctx.createGain();
    this.rainLowGain.gain.value = 0.72;
    var panLo = this._makePanner(0.14);

    srcLo.connect(hpLo);
    hpLo.connect(lpLo);
    lpLo.connect(this.rainLowGain);
    this.rainLowGain.connect(panLo);
    panLo.connect(this.rainGain);
    srcLo.start(0, 1.47);
    this.rainLowNode = srcLo;
  };

  // 空山竹叶檐滴水声（真实气泡向上滑频 + 极微竹叶水花瞬态）
  SoundEngine.prototype._triggerWaterDrop = function (atTime, scale) {
    if (!this.ctx || !this.ambienceBus || this.volRain <= 0.005) return;
    var st = Math.max(this.ctx.currentTime, atTime);
    var f0 = 560 + Math.random() * 620;
    var amp = (0.028 + Math.random() * 0.018) * (0.42 + this.rainLevel * 0.65) * (scale || 1.0);
    var pan = this._makePanner((Math.random() - 0.5) * 0.75);
    pan.connect(this.ambienceBus);

    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, st);
    osc.frequency.exponentialRampToValueAtTime(f0 * (1.38 + Math.random() * 0.16), st + 0.044);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(amp, st + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.088);
    osc.connect(g);
    g.connect(pan);
    if (this.rainDelaySend) g.connect(this.rainDelaySend);
    osc.start(st);
    osc.stop(st + 0.095);

    if (this.pinkNoiseBuffer) {
      var spl = this.ctx.createBufferSource();
      spl.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4600, f0 * 2.4);
      bp.Q.value = 3.8;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(amp * 0.85, st);
      sg.gain.exponentialRampToValueAtTime(0.0001, st + 0.014);
      spl.connect(bp);
      bp.connect(sg);
      sg.connect(pan);
      spl.start(st, Math.random() * 2.2, 0.02);
    }
  };

  SoundEngine.prototype._startBambooDrops = function () {
    var self = this;
    if (this.dropTimer) return;
    function scheduleNext() {
      var density = 1.35 - self.rainLevel * 0.65;
      var waitMs = Math.max(700, (1250 + Math.random() * 2200) * density);
      self.dropTimer = setTimeout(function () {
        if (self.ctx && !self.muted && !document.hidden && self.ctx.state === 'running') {
          var now = self.ctx.currentTime;
          self._triggerWaterDrop(now, 1.0);
          // 偶发竹节承露连滴
          if (Math.random() < 0.28 + self.rainLevel * 0.18) {
            self._triggerWaterDrop(now + 0.09 + Math.random() * 0.09, 0.62);
          }
        }
        scheduleNext();
      }, waitMs);
    }
    scheduleNext();
  };

  SoundEngine.prototype.setRainIntensity = function (level) {
    this.rainLevel = Math.max(0.08, Math.min(1.0, level || 0.25));
    if (this.ctx) {
      var now = this.ctx.currentTime;
      try {
        if (this.rainGain) {
          this.rainGain.gain.setTargetAtTime(0.32 + this.rainLevel * 0.82, now, 0.35);
        }
        if (this.rainHighGain) {
          this.rainHighGain.gain.setTargetAtTime(0.28 + this.rainLevel * 0.42, now, 0.35);
        }
      } catch (e) {}
    }
  };

  // ==================== 气韵洞箫（气息管鸣 + 延迟气息揉音） ====================
  SoundEngine.prototype._playXiaoNote = function (freq, startTime, gainAmt, dur, bus) {
    if (!this.ctx) return;
    var st = Math.max(this.ctx.currentTime, startTime);
    var dest = bus || this.musicBus;
    var isMusic = (dest === this.musicBus || dest === this.guzhengBody);
    var delaySend = isMusic ? this.musicDelaySend : this.sfxDelaySend;
    var atk = Math.min(dur * 0.34, 0.38);
    var rel = Math.min(dur * 0.38, 0.46);
    var stopAt = st + dur + 0.06;

    var noteBus = this.ctx.createGain();
    noteBus.gain.setValueAtTime(0.0001, st);
    noteBus.gain.linearRampToValueAtTime(gainAmt, st + atk);
    noteBus.gain.setValueAtTime(gainAmt * 0.88, Math.max(st + atk + 0.02, st + dur - rel));
    noteBus.gain.exponentialRampToValueAtTime(0.0001, st + dur);

    var lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 3.8, st);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), st + dur);

    var pan = this._makePanner((Math.random() - 0.5) * 0.28);
    noteBus.connect(lp);
    lp.connect(pan);
    pan.connect(dest);
    if (delaySend) pan.connect(delaySend);

    // 气息延时揉音 LFO
    var vib = this.ctx.createOscillator();
    var vibG = this.ctx.createGain();
    vib.type = 'sine';
    vib.frequency.value = 4.6 + Math.random() * 0.5;
    vibG.gain.setValueAtTime(0.0001, st);
    vibG.gain.linearRampToValueAtTime(9.5, st + Math.min(dur * 0.5, 0.45));
    vib.connect(vibG);

    var ratios = [1.0, 2.0, 3.0];
    var weights = [0.68, 0.22, 0.07];
    for (var i = 0; i < ratios.length; i++) {
      var osc = this.ctx.createOscillator();
      var og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratios[i], st);
      // 洞箫起吹微弱上滑气口（-32 cents -> 0）
      osc.detune.setValueAtTime(-32, st);
      osc.detune.setTargetAtTime(0, st, 0.075);
      vibG.connect(osc.detune);
      og.gain.value = weights[i];
      osc.connect(og);
      og.connect(noteBus);
      osc.start(st);
      osc.stop(stopAt);
    }
    vib.start(st);
    vib.stop(stopAt);

    // 吹口竹管边缘气声（高Q窄带粉噪）
    if (this.pinkNoiseBuffer) {
      var br = this.ctx.createBufferSource();
      br.buffer = this.pinkNoiseBuffer;
      br.loop = true;
      var bp1 = this.ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = freq;
      bp1.Q.value = 10.5;
      var bp2 = this.ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = Math.min(3600, freq * 2.04);
      bp2.Q.value = 5.5;
      var bg1 = this.ctx.createGain();
      bg1.gain.value = 0.55;
      var bg2 = this.ctx.createGain();
      bg2.gain.value = 0.24;
      br.connect(bp1);
      bp1.connect(bg1);
      bg1.connect(noteBus);
      br.connect(bp2);
      bp2.connect(bg2);
      bg2.connect(noteBus);
      br.start(st, Math.random() * 2.2);
      br.stop(stopAt);
    }
  };

  // ==================== 空腔木鱼 / 梆子（真实木腔双模态 + 槌头瞬态） ====================
  SoundEngine.prototype._woodblock = function (pitch, startTime, gainAmt, bus, noJitter) {
    if (!this.ctx) return;
    var st = Math.max(this.ctx.currentTime, startTime);
    var dest = bus || this.sfxBus;
    var jitter = noJitter ? 1.0 : (0.97 + Math.random() * 0.06);
    var f = pitch * jitter;
    var modes = [1.0, 2.58];
    var durs = [0.052, 0.024];
    var gains = [1.0, 0.42];
    for (var i = 0; i < modes.length; i++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * modes[i] * 1.03, st);
      osc.frequency.exponentialRampToValueAtTime(f * modes[i], st + durs[i]);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(gainAmt * gains[i], st + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, st + durs[i]);
      osc.connect(g);
      g.connect(dest);
      osc.start(st);
      osc.stop(st + durs[i] + 0.01);
    }
    if (this.pinkNoiseBuffer) {
      var kn = this.ctx.createBufferSource();
      kn.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(3600, f * 1.85);
      bp.Q.value = 3.4;
      var kg = this.ctx.createGain();
      kg.gain.setValueAtTime(gainAmt * 0.65, st);
      kg.gain.exponentialRampToValueAtTime(0.0001, st + 0.012);
      kn.connect(bp);
      bp.connect(kg);
      kg.connect(dest);
      kn.start(st, Math.random() * 2.0, 0.016);
    }
  };

  // ==================== 高精度 Lookahead 动态古筝 + 洞箫 + 战鼓配乐 ====================
  SoundEngine.prototype._startLookaheadMusic = function () {
    var self = this;
    if (this.schedulerTimer) return;
    var phrases = [
      [0, -1, 2, 3, 5, -1, 3, 2, 4, -1, 3, 1, 0, -1, -1, -1],
      [5, -1, 7, 5, 3, 2, 0, -1, 2, 3, 5, -1, 3, -1, 0, -1],
      [3, -1, 5, -1, 4, 3, 2, 0, 1, -1, 2, 3, 0, -1, -1, -1]
    ];
    var bossPhrase = [0, 3, 5, 3, 7, 5, 4, 3, 5, 7, 8, 7, 5, 3, 2, 0];
    var xiaoCalm = [1, 4, 6, 4]; // D3, A3, D4, A3
    var xiaoBoss = [0, 1, 4, 2]; // A2, D3, A3, E3
    var stepDur = 0.32;
    var lookaheadSec = 0.12;
    this.nextNoteTime = this.ctx.currentTime + 0.08;

    this.schedulerTimer = setInterval(function () {
      if (!self.ctx || self.muted || document.hidden || self.ctx.state !== 'running') return;
      if (self.nextNoteTime < self.ctx.currentTime - 0.15) {
        self.nextNoteTime = self.ctx.currentTime + 0.04;
      }
      while (self.nextNoteTime < self.ctx.currentTime + lookaheadSec) {
        var step = self.musicStep++;
        var t = self.nextNoteTime;
        var barPos = step % 16;
        var phraseIdx = Math.floor(step / 16);
        var arr = self.bossMode ? bossPhrase : phrases[phraseIdx % phrases.length];
        var idx = arr[barPos];

        if (idx >= 0) {
          var isDownbeat = (barPos % 4 === 0);
          var humanize = 0.92 + Math.random() * 0.16;
          var accent = (isDownbeat ? 1.12 : 0.78) * humanize;
          var oct = self.bossMode ? 1.0 : 0.5;
          var heatPitch = self.comboHeat >= 2 ? 1.2599 : (self.comboHeat >= 1 ? 1.1225 : 1.0);
          var noteFreq = PENTATONIC[idx] * oct * heatPitch;
          var noteDur = self.bossMode ? 0.58 : (isDownbeat ? 1.15 : 0.82);

          // 偶发古筝传统上滑倚音（揉弦/托劈韵味）
          if (!self.bossMode && barPos === 4 && idx > 0 && Math.random() < 0.45) {
            self._pluck(PENTATONIC[idx - 1] * oct * heatPitch, Math.max(self.ctx.currentTime, t - 0.048), 0.11, 0.22, self.guzhengBody, false, { brightness: 0.48 });
          }

          self._pluck(noteFreq, t, 0.23 * accent, noteDur, self.guzhengBody, true, {
            brightness: self.bossMode ? 0.68 : (self.comboHeat > 0 ? 0.64 : (isDownbeat ? 0.60 : 0.48)),
            vibrato: (!self.bossMode && isDownbeat && noteDur >= 0.9) || (self.bossMode && barPos === 8),
            bendCents: (barPos === 0 && phraseIdx % 2 === 1) ? -110 : 0
          });
        }

        // 洞箫悠远长吟（每小节首拍呼应雨夜竹林；Boss 战化作低沉肃杀气鸣）
        if (barPos === 0 && (self.bossMode || phraseIdx % 2 === 0)) {
          var xArr = self.bossMode ? xiaoBoss : xiaoCalm;
          var xHeat = self.comboHeat >= 2 ? 1.2599 : (self.comboHeat >= 1 ? 1.1225 : 1.0);
          var xFreq = XIAO_SCALE[xArr[phraseIdx % xArr.length]] * xHeat;
          self._playXiaoNote(xFreq, t + 0.04, self.bossMode ? 0.16 : 0.13, self.bossMode ? 1.85 : 2.55, self.musicBus);
        }

        // 战鼓与木鱼梆子律动（探索期克制空灵，50+ 连斩与 Boss 战紧迫沉稳）
        if (barPos % 8 === 0) {
          self._drum(self.bossMode ? 80 : 60, t, (self.bossMode || self.comboHeat >= 1) ? 0.28 : 0.13, self.musicBus);
        } else if ((self.bossMode || self.comboHeat >= 2) && (barPos % 4 === 2 || barPos === 15)) {
          self._drum(102, t, self.bossMode ? 0.15 : 0.11, self.musicBus);
        }

        if (self.bossMode && (barPos === 3 || barPos === 11)) {
          self._woodblock(660, t, 0.075, self.musicBus);
        } else if (!self.bossMode && barPos === 12 && phraseIdx % 2 === 1) {
          self._woodblock(540, t, 0.048, self.musicBus);
        }

        var heatTempo = self.comboHeat >= 2 ? 0.88 : (self.comboHeat >= 1 ? 0.94 : 1.0);
        self.nextNoteTime += (self.bossMode ? 0.275 : stepDur) * heatTempo;
      }
    }, 25);
  };

  SoundEngine.prototype.setBossMode = function (on) {
    this.bossMode = !!on;
  };

  SoundEngine.prototype.setComboHeat = function (tier) {
    var t = typeof tier === 'number' ? tier : 0;
    this.comboHeat = t >= 80 ? 2 : (t >= 50 ? 1 : 0);
  };

  SoundEngine.prototype.setSlowMo = function (on) {
    var flag = !!on;
    if (flag === this.slowMoActive) return;
    this.slowMoActive = flag;
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    try {
      if (this.slowMoFilter) {
        this.slowMoFilter.frequency.setTargetAtTime(flag ? 420 : 12500, now, 0.045);
      }
      if (this.slowMoAmbDuck) {
        this.slowMoAmbDuck.gain.setTargetAtTime(flag ? 0.56 : 1.0, now, 0.055);
      }
    } catch (e) {}
  };

  SoundEngine.prototype.setVolumes = function (vols) {
    if (!vols || typeof vols !== 'object') return;
    if (typeof vols.music === 'number') this.volMusic = Math.max(0, Math.min(1, vols.music));
    if (typeof vols.sfx === 'number') this.volSfx = Math.max(0, Math.min(1, vols.sfx));
    if (typeof vols.rain === 'number') this.volRain = Math.max(0, Math.min(1, vols.rain));
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    try {
      if (this.musicBus) this.musicBus.gain.setTargetAtTime(0.34 * sliderToGain(this.volMusic), now, 0.04);
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(0.88 * sliderToGain(this.volSfx), now, 0.04);
      if (this.uiBus) this.uiBus.gain.setTargetAtTime(0.74 * sliderToGain(this.volSfx), now, 0.04);
      if (this.ambienceBus) this.ambienceBus.gain.setTargetAtTime(0.22 * sliderToGain(this.volRain), now, 0.04);
      if (this.musicDelaySend) this.musicDelaySend.gain.setTargetAtTime(sliderToGain(this.volMusic), now, 0.04);
      if (this.sfxDelaySend) this.sfxDelaySend.gain.setTargetAtTime(sliderToGain(this.volSfx), now, 0.04);
      if (this.rainDelaySend) this.rainDelaySend.gain.setTargetAtTime(0.35 * sliderToGain(this.volRain), now, 0.04);
    } catch (e) {}
  };

  SoundEngine.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    if (!this.ctx) return;
    if (this.muted) {
      this._pauseForBackground();
    } else if (!document.hidden) {
      this._resumeFromForeground();
    }
  };

  SoundEngine.prototype.duck = function (amount, releaseSec) {
    if (!this.ctx || !this.musicDuck) return;
    var now = this.ctx.currentTime;
    var safeAmt = Math.max(0.08, Math.min(1.0, amount || 0.4));
    try {
      this.musicDuck.gain.cancelScheduledValues(now);
      this.musicDuck.gain.setValueAtTime(this.musicDuck.gain.value, now);
      this.musicDuck.gain.linearRampToValueAtTime(safeAmt, now + 0.014);
      this.musicDuck.gain.linearRampToValueAtTime(1.0, now + (releaseSec || 0.34));
    } catch (e) {}
  };

  // ==================== 真实物理古筝拨弦（Karplus-Strong + 桐木体 + 揉弦） ====================
  SoundEngine.prototype._pluck = function (freq, startTime, gainAmt, dur, bus, sendDelay, opts) {
    if (!this.ctx) return;
    var st = Math.max(this.ctx.currentTime, startTime);
    var options = opts || {};
    var safeFreq = Math.max(82, Math.min(2200, freq));
    var safeDur = Math.max(0.12, Math.min(2.2, dur || 0.65));
    var brightness = typeof options.brightness === 'number' ? options.brightness : 0.58;
    var variant = Math.floor(Math.random() * 2);

    var ksBuf = this._getGuzhengBuffer(safeFreq, Math.max(0.45, safeDur + 0.12), brightness, options.pluckPos || 0.22, variant);
    var src = this.ctx.createBufferSource();
    src.buffer = ksBuf;
    // 微量自然弦音抖动（±4 cents）
    var microDetune = (Math.random() - 0.5) * 8;
    if (options.bendCents) {
      src.detune.setValueAtTime(options.bendCents + microDetune, st);
      src.detune.setTargetAtTime(microDetune, st, 0.024);
    } else {
      src.detune.setValueAtTime(microDetune, st);
    }

    // 传统古筝左手「揉弦」延时颤音
    if (options.vibrato && safeDur >= 0.45) {
      var vib = this.ctx.createOscillator();
      var vg = this.ctx.createGain();
      vib.type = 'sine';
      vib.frequency.value = 5.3 + Math.random() * 0.7;
      vg.gain.setValueAtTime(0.0001, st);
      vg.gain.setValueAtTime(0.0001, st + 0.12);
      vg.gain.linearRampToValueAtTime(13.5, st + Math.min(0.42, safeDur * 0.55));
      vg.gain.linearRampToValueAtTime(3.0, st + safeDur);
      vib.connect(vg);
      vg.connect(src.detune);
      vib.start(st);
      vib.stop(st + safeDur + 0.05);
    }

    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(gainAmt, st + 0.003);
    g.gain.setValueAtTime(gainAmt, st + Math.min(0.025, safeDur * 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, st + safeDur);

    var dest = bus || this.sfxBus;
    var isMusic = (dest === this.musicBus || dest === this.guzhengBody);
    var delaySend = isMusic ? this.musicDelaySend : this.sfxDelaySend;
    src.connect(g);
    g.connect(dest);
    if (sendDelay && delaySend) {
      g.connect(delaySend);
    }
    src.start(st);
    src.stop(st + safeDur + 0.04);
  };

  // ==================== 真实皮面战鼓（基频沉降 + 1.593 圆膜泛音 + 鼓槌皮击瞬态） ====================
  SoundEngine.prototype._drum = function (freq, startTime, gainAmt, bus) {
    if (!this.ctx) return;
    var st = Math.max(this.ctx.currentTime, startTime);
    var dest = bus || this.sfxBus;
    var jitter = 0.975 + Math.random() * 0.05;
    var f = freq * jitter;

    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * 1.85, st);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, f * 0.68), st + 0.052);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f * 0.52), st + 0.24);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(gainAmt, st + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.26);
    osc.connect(g);
    g.connect(dest);
    osc.start(st);
    osc.stop(st + 0.28);

    // 圆鼓面 (1,1) 贝塞尔非谐波皮张泛音（1.593倍频，短促收束）
    var skin = this.ctx.createOscillator();
    var sg = this.ctx.createGain();
    skin.type = 'sine';
    skin.frequency.setValueAtTime(f * 1.593 * 1.25, st);
    skin.frequency.exponentialRampToValueAtTime(Math.max(55, f * 1.593 * 0.85), st + 0.075);
    sg.gain.setValueAtTime(0.0001, st);
    sg.gain.linearRampToValueAtTime(gainAmt * 0.24, st + 0.002);
    sg.gain.exponentialRampToValueAtTime(0.0001, st + 0.085);
    skin.connect(sg);
    sg.connect(dest);
    skin.start(st);
    skin.stop(st + 0.095);

    // 鼓槌敲击牛皮瞬态
    if (this.pinkNoiseBuffer) {
      var thump = this.ctx.createBufferSource();
      thump.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.max(220, Math.min(620, f * 3.8));
      bp.Q.value = 1.5;
      var tg = this.ctx.createGain();
      tg.gain.setValueAtTime(gainAmt * 0.52, st);
      tg.gain.exponentialRampToValueAtTime(0.0001, st + 0.024);
      thump.connect(bp);
      bp.connect(tg);
      tg.connect(dest);
      thump.start(st, Math.random() * 2.2, 0.03);
    }
  };

  // ==================== 剑意充能就绪（清冽古筝泛音轻拨 + 极微青铜余韵） ====================
  SoundEngine.prototype.playChargeReady = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._pluck(880, now, 0.082, 0.24, this.sfxBus, false, { brightness: 0.65, pluckPos: 0.16 });
    var sh = this.ctx.createOscillator();
    var sg = this.ctx.createGain();
    sh.type = 'sine';
    sh.frequency.setValueAtTime(1318.51, now);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.024, now + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    sh.connect(sg);
    sg.connect(this.sfxBus);
    sh.start(now);
    sh.stop(now + 0.16);
  };

  // ==================== 慢镜锁敌 · 竹鞘微鸣 + 青铜刀镡轻叩 ====================
  SoundEngine.prototype.playSheathDraw = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var jitter = 0.96 + Math.random() * 0.08;

    // 极轻钢刃擦鞘微嘶（50ms，克制不刺耳）
    if (this.whiteNoiseBuffer) {
      var slide = this.ctx.createBufferSource();
      slide.buffer = this.whiteNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(4350 * jitter, now + 0.052);
      bp.Q.value = 5.2;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.048, now + 0.012);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
      slide.connect(bp);
      bp.connect(sg);
      sg.connect(this.sfxBus);
      slide.start(now, Math.random() * 0.8, 0.07);
    }

    // 青铜刀镡微韵（双模态轻响）
    var tsuba = [1480 * jitter, 2410 * jitter];
    for (var i = 0; i < tsuba.length; i++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tsuba[i], now);
      osc.frequency.exponentialRampToValueAtTime(tsuba[i] * 0.985, now + 0.085);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.036 : 0.018, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (i === 0 ? 0.095 : 0.055));
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  };

  SoundEngine.prototype.playAimTick = function (locked) {
    if (!this.ensure()) return;
    if (locked) {
      this.playSheathDraw();
      return;
    }
    var now = this.ctx.currentTime;
    this._woodblock(760, now, 0.046, this.sfxBus);
  };

  // ==================== 踏石落瓦脚步拟音（多变体去机械重复） ====================
  SoundEngine.prototype.playLand = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var v = this._pickNonRepeating(3, '_lastLandVariant');
    var pitchScale = [0.94, 1.0, 1.07][v];

    // 足跟落地沉叩
    this._drum(98 * pitchScale, now, 0.10, this.sfxBus);

    // 鞋底擦青石/木梁摩擦声
    if (this.pinkNoiseBuffer) {
      var scuff = this.ctx.createBufferSource();
      scuff.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(720 * pitchScale, now);
      bp.frequency.exponentialRampToValueAtTime(420 * pitchScale, now + 0.048);
      bp.Q.value = 1.65;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.054);
      scuff.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      scuff.start(now, Math.random() * 2.2, 0.06);
    }

    // 极微碎砂砾颗粒声
    if (this.whiteNoiseBuffer) {
      var grit = this.ctx.createBufferSource();
      grit.buffer = this.whiteNoiseBuffer;
      var hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2650 * pitchScale;
      hp.Q.value = 1.8;
      var gg = this.ctx.createGain();
      gg.gain.setValueAtTime(0.024, now + 0.006);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      grit.connect(hp);
      hp.connect(gg);
      gg.connect(this.sfxBus);
      grit.start(now + 0.006, Math.random() * 0.7, 0.03);
    }
  };

  // ==================== 踏雾轻功（丝袍拂风 + 淡雾气旋） ====================
  SoundEngine.prototype.playMistStep = function () {
    if (!this.ensure() || !this.pinkNoiseBuffer) return;
    var now = this.ctx.currentTime;
    var jitter = 0.94 + Math.random() * 0.12;

    var silk = this.ctx.createBufferSource();
    silk.buffer = this.pinkNoiseBuffer;
    var bp1 = this.ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(840 * jitter, now);
    bp1.frequency.exponentialRampToValueAtTime(320 * jitter, now + 0.16);
    bp1.Q.value = 1.35;
    var g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.16, now + 0.022);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    silk.connect(bp1);
    bp1.connect(g1);
    g1.connect(this.sfxBus);
    silk.start(now, Math.random() * 2.2, 0.20);

    if (this.whiteNoiseBuffer) {
      var mist = this.ctx.createBufferSource();
      mist.buffer = this.whiteNoiseBuffer;
      var bp2 = this.ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(2450 * jitter, now);
      bp2.frequency.exponentialRampToValueAtTime(1220 * jitter, now + 0.12);
      bp2.Q.value = 2.1;
      var g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.linearRampToValueAtTime(0.042, now + 0.018);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      mist.connect(bp2);
      bp2.connect(g2);
      g2.connect(this.sfxBus);
      mist.start(now, Math.random() * 0.7, 0.14);
    }

    // 极轻竹笛气韵点缀
    var puff = this.ctx.createOscillator();
    var pg = this.ctx.createGain();
    puff.type = 'sine';
    puff.frequency.setValueAtTime(587.33 * jitter, now);
    puff.frequency.exponentialRampToValueAtTime(440 * jitter, now + 0.11);
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(0.022, now + 0.018);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    puff.connect(pg);
    pg.connect(this.sfxBus);
    puff.start(now);
    puff.stop(now + 0.13);
  };

  // ==================== 三层居合拔刀破风斩（每次随机音色/音高，杜绝重复感） ====================
  SoundEngine.prototype.playSlash = function (intensity) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var variant = this._pickNonRepeating(3, '_lastSlashVariant');
    var vBias = [0.96, 1.0, 1.04][variant];
    var jitter = vBias * (0.955 + Math.random() * 0.09); // 总计约 ±6%
    var pwr = Math.max(0.4, Math.min(1.4, intensity || 1.0));

    // 层 A：18ms 凛冽高钢出鞘刃光（3.2~5.5kHz 窄带共振扫频）
    if (this.whiteNoiseBuffer) {
      var sheen = this.ctx.createBufferSource();
      sheen.buffer = this.whiteNoiseBuffer;
      var sBp = this.ctx.createBiquadFilter();
      sBp.type = 'bandpass';
      sBp.frequency.setValueAtTime(3400 * jitter, now);
      sBp.frequency.exponentialRampToValueAtTime(5200 * jitter, now + 0.020);
      sBp.Q.value = 5.0;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.14 * pwr, now + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      sheen.connect(sBp);
      sBp.connect(sg);
      sg.connect(this.sfxBus);
      sheen.start(now, Math.random() * 0.7, 0.03);
    }
    var edgeOsc = this.ctx.createOscillator();
    var edgeG = this.ctx.createGain();
    edgeOsc.type = 'sine';
    edgeOsc.frequency.setValueAtTime(3750 * jitter, now);
    edgeOsc.frequency.exponentialRampToValueAtTime(2250 * jitter, now + 0.022);
    edgeG.gain.setValueAtTime(0.0001, now);
    edgeG.gain.linearRampToValueAtTime(0.038 * pwr, now + 0.002);
    edgeG.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    edgeOsc.connect(edgeG);
    edgeG.connect(this.sfxBus);
    edgeOsc.start(now);
    edgeOsc.stop(now + 0.03);

    // 层 B：双带通定向破风切气（1800Hz -> 320Hz 主气流 + 高频刃风边缘）
    if (this.pinkNoiseBuffer) {
      var air = this.ctx.createBufferSource();
      air.buffer = this.pinkNoiseBuffer;
      var aBp = this.ctx.createBiquadFilter();
      aBp.type = 'bandpass';
      aBp.frequency.setValueAtTime(1850 * jitter, now);
      aBp.frequency.exponentialRampToValueAtTime(320 * jitter, now + 0.145);
      aBp.Q.value = 1.55 + Math.random() * 0.4;
      var ag = this.ctx.createGain();
      ag.gain.setValueAtTime(0.0001, now);
      ag.gain.linearRampToValueAtTime(0.38 * pwr, now + 0.011);
      ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.165);
      air.connect(aBp);
      aBp.connect(ag);
      ag.connect(this.sfxBus);
      air.start(now, Math.random() * 2.1, 0.18);
    }
    if (this.whiteNoiseBuffer) {
      var cut = this.ctx.createBufferSource();
      cut.buffer = this.whiteNoiseBuffer;
      var cBp = this.ctx.createBiquadFilter();
      cBp.type = 'bandpass';
      cBp.frequency.setValueAtTime(2850 * jitter, now + 0.005);
      cBp.frequency.exponentialRampToValueAtTime(740 * jitter, now + 0.115);
      cBp.Q.value = 2.4;
      var cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now + 0.005);
      cg.gain.linearRampToValueAtTime(0.11 * pwr, now + 0.016);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
      cut.connect(cBp);
      cBp.connect(cg);
      cg.connect(this.sfxBus);
      cut.start(now + 0.005, Math.random() * 0.7, 0.135);
    }

    // 层 C：衣袖振腕低频体感沉力（140Hz -> 65Hz）
    var body = this.ctx.createOscillator();
    var bg = this.ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(142 * jitter, now);
    body.frequency.exponentialRampToValueAtTime(64 * jitter, now + 0.072);
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.16 * pwr, now + 0.005);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.088);
    body.connect(bg);
    bg.connect(this.sfxBus);
    body.start(now);
    body.stop(now + 0.095);
  };

  // ==================== 真·钢刃交击弹反（非谐波钢刃模态 + 8ms 钢撞瞬态 + 武道低频沉拳 + 禅钟余韵） ====================
  SoundEngine.prototype.playParry = function (perfect) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var jitter = 0.965 + Math.random() * 0.07;
    var base = (perfect ? 760 : 620) * jitter;
    var baseDur = perfect ? 0.62 : 0.27;

    // 1. 真实 5 阶非谐波钢刃弯曲模态 [1.0, 2.756, 4.18, 5.404, 6.82]
    for (var i = 0; i < STEEL_MODES.length; i++) {
      var modeFreq = base * STEEL_MODES[i];
      if (modeFreq > 6200) continue;
      var mDur = baseDur / (1 + i * 0.58);
      var mAmp = (perfect ? 0.165 : 0.115) / (1 + i * 0.72);

      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(modeFreq * 1.006, now);
      osc.frequency.exponentialRampToValueAtTime(modeFreq * 0.992, now + mDur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(mAmp, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + mDur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (perfect && i <= 1 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(now);
      osc.stop(now + mDur + 0.02);

      // 主模态微弱双刃拍频颤鸣（模拟两把钢刀咬合震颤）
      if (i <= 1) {
        var beat = this.ctx.createOscillator();
        var bg = this.ctx.createGain();
        beat.type = 'sine';
        beat.frequency.setValueAtTime(modeFreq + (i === 0 ? 5.8 : 9.4), now);
        beat.frequency.exponentialRampToValueAtTime((modeFreq + 4.5) * 0.993, now + mDur * 0.85);
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(mAmp * 0.52, now + 0.003);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + mDur * 0.88);
        beat.connect(bg);
        bg.connect(this.sfxBus);
        beat.start(now);
        beat.stop(now + mDur);
      }
    }

    // 2. 锐利 8ms 钢刃硬撞瞬态（火花迸裂质感）
    if (this.whiteNoiseBuffer) {
      var crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuffer;
      var cBp = this.ctx.createBiquadFilter();
      cBp.type = 'bandpass';
      cBp.frequency.value = (perfect ? 3850 : 3100) * jitter;
      cBp.Q.value = 1.45;
      var cg = this.ctx.createGain();
      cg.gain.setValueAtTime(perfect ? 0.34 : 0.22, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + (perfect ? 0.014 : 0.010));
      crack.connect(cBp);
      cBp.connect(cg);
      cg.connect(this.sfxBus);
      crack.start(now, Math.random() * 0.7, 0.022);
    }

    // 3. 下盘定桩低频武道沉拳（120Hz -> 48Hz）
    this._drum(perfect ? 118 : 102, now, perfect ? 0.42 : 0.24, this.sfxBus);

    // 4. 完美弹反专属：空山古刹禅钟 / 古筝泛音回谷绽放
    if (perfect) {
      this._woodblock(1120, now, 0.085, this.sfxBus);
      this._pluck(587.33, now + 0.012, 0.19, 0.72, this.sfxBus, true, { brightness: 0.72, pluckPos: 0.16 });
      this._pluck(880.0, now + 0.026, 0.13, 0.85, this.sfxBus, true, { brightness: 0.65, pluckPos: 0.15 });
    }

    this.duck(perfect ? 0.30 : 0.48, perfect ? 0.40 : 0.24);
  };

  // ==================== 斩杀拟音（利刃切风 + 泼墨溅纸 + 沉闷战鼓 + 五声古筝清鸣） ====================
  SoundEngine.prototype.playKill = function (combo, heavy) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var c = Math.max(1, combo || 1);
    // 音高上限优雅封顶在 A5(880Hz)，高连斩昂扬悦耳绝不尖锐刺耳
    var idx = Math.min(8, c - 1);
    var freq = PENTATONIC[idx] * (0.985 + Math.random() * 0.03);

    // 1. 干净利落的切肉/破风刃声
    if (this.pinkNoiseBuffer) {
      var slice = this.ctx.createBufferSource();
      slice.buffer = this.pinkNoiseBuffer;
      var sBp = this.ctx.createBiquadFilter();
      sBp.type = 'bandpass';
      sBp.frequency.setValueAtTime(2550, now);
      sBp.frequency.exponentialRampToValueAtTime(520, now + 0.068);
      sBp.Q.value = 1.9;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(heavy ? 0.24 : 0.18, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.078);
      slice.connect(sBp);
      sBp.connect(sg);
      sg.connect(this.sfxBus);
      slice.start(now, Math.random() * 2.1, 0.09);
    }

    // 2. 浓墨挥洒溅落宣纸声（带通液态滤波 + 两点错落墨滴）
    if (this.whiteNoiseBuffer) {
      var ink = this.ctx.createBufferSource();
      ink.buffer = this.whiteNoiseBuffer;
      var iBp = this.ctx.createBiquadFilter();
      iBp.type = 'bandpass';
      iBp.frequency.setValueAtTime(1180, now + 0.008);
      iBp.frequency.exponentialRampToValueAtTime(410, now + 0.095);
      iBp.Q.value = 2.7;
      var ig = this.ctx.createGain();
      ig.gain.setValueAtTime(0.0001, now + 0.008);
      ig.gain.linearRampToValueAtTime(heavy ? 0.14 : 0.095, now + 0.018);
      ig.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      ink.connect(iBp);
      iBp.connect(ig);
      ig.connect(this.sfxBus);
      ink.start(now + 0.008, Math.random() * 0.7, 0.115);

      var drop = this.ctx.createOscillator();
      var dg = this.ctx.createGain();
      var df = 460 + Math.random() * 240;
      drop.type = 'sine';
      drop.frequency.setValueAtTime(df, now + 0.028);
      drop.frequency.exponentialRampToValueAtTime(df * 1.44, now + 0.062);
      dg.gain.setValueAtTime(0.0001, now + 0.028);
      dg.gain.linearRampToValueAtTime(0.042, now + 0.032);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
      drop.connect(dg);
      dg.connect(this.sfxBus);
      drop.start(now + 0.028);
      drop.stop(now + 0.075);
    }

    // 3. 沉实闷响战鼓
    this._drum(heavy ? 78 : 104, now, heavy ? 0.44 : 0.26, this.sfxBus);

    // 4. 递升五声古筝清鸣（重斩或高连击叠五度共鸣）
    this._pluck(freq, now + 0.008, heavy ? 0.30 : 0.23, heavy ? 0.62 : 0.42, this.sfxBus, true, {
      brightness: heavy ? 0.68 : 0.56,
      vibrato: heavy
    });
    if (heavy) {
      this._pluck(freq * 0.5, now + 0.042, 0.20, 0.68, this.sfxBus, false, { brightness: 0.45 });
    }
    if (c >= 3 || heavy) {
      var fifth = Math.min(1174.66, freq * 1.498);
      this._pluck(fifth, now + 0.028, 0.14, 0.55, this.sfxBus, true, { brightness: 0.62 });
    }

    this.duck(heavy ? 0.36 : 0.50, heavy ? 0.34 : 0.22);
  };

  // ==================== 回响剑痕共鸣二段斩（清越弦鸣 + 残风回刃） ====================
  SoundEngine.prototype.playEchoResonance = function (step) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var idx = Math.min(8, Math.max(2, (step || 1) + 1));
    var f = PENTATONIC[idx];

    this._pluck(f, now, 0.26, 0.62, this.sfxBus, true, { brightness: 0.66, vibrato: true });
    this._pluck(Math.min(1174.66, f * 1.498), now + 0.045, 0.19, 0.72, this.sfxBus, true, { brightness: 0.70 });

    // 剑痕金属丝弦泛音微光
    var harm = this.ctx.createOscillator();
    var hg = this.ctx.createGain();
    harm.type = 'sine';
    harm.frequency.setValueAtTime(Math.min(3600, f * 2.004), now + 0.015);
    hg.gain.setValueAtTime(0.0001, now + 0.015);
    hg.gain.linearRampToValueAtTime(0.055, now + 0.045);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    harm.connect(hg);
    hg.connect(this.sfxBus);
    if (this.sfxDelaySend) hg.connect(this.sfxDelaySend);
    harm.start(now + 0.015);
    harm.stop(now + 0.54);

    if (this.pinkNoiseBuffer) {
      var whip = this.ctx.createBufferSource();
      whip.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.095);
      bp.Q.value = 2.0;
      var wg = this.ctx.createGain();
      wg.gain.setValueAtTime(0.14, now);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      whip.connect(bp);
      bp.connect(wg);
      wg.connect(this.sfxBus);
      whip.start(now, Math.random() * 2.0, 0.11);
    }

    this._drum(126, now, 0.24, this.sfxBus);
  };

  // ==================== 交错剑痕 · 墨莲绽放（古刹青铜禅钟 + 五声古筝盛放） ====================
  SoundEngine.prototype.playLotusBurst = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var root = 293.66; // D4

    // 1. 深沉幽远青铜禅钟（含真实双频微拍与低音钟嗡）
    var hum = this.ctx.createOscillator();
    var humG = this.ctx.createGain();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(root * 0.5, now);
    humG.gain.setValueAtTime(0.0001, now);
    humG.gain.linearRampToValueAtTime(0.17, now + 0.018);
    humG.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);
    hum.connect(humG);
    humG.connect(this.sfxBus);
    if (this.sfxDelaySend) humG.connect(this.sfxDelaySend);
    hum.start(now);
    hum.stop(now + 1.15);

    for (var i = 0; i < BELL_MODES.length; i++) {
      var pf = root * BELL_MODES[i];
      var dur = 0.98 / (1 + i * 0.42);
      var amp = 0.145 / (1 + i * 0.68);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pf, now);
      osc.frequency.exponentialRampToValueAtTime(pf * 0.992, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (i <= 2 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(now);
      osc.stop(now + dur + 0.03);

      // 铜钟铸造厚薄不均产生的自然悠长拍频
      if (i === 0 || i === 1) {
        var bOsc = this.ctx.createOscillator();
        var bG = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(pf + (i === 0 ? 1.8 : 2.9), now);
        bG.gain.setValueAtTime(0.0001, now);
        bG.gain.linearRampToValueAtTime(amp * 0.55, now + 0.014);
        bG.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.92);
        bOsc.connect(bG);
        bG.connect(this.sfxBus);
        bOsc.start(now);
        bOsc.stop(now + dur);
      }
    }

    // 2. 墨莲花瓣绽开气流
    if (this.pinkNoiseBuffer) {
      var bloom = this.ctx.createBufferSource();
      bloom.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, now);
      bp.frequency.exponentialRampToValueAtTime(1950, now + 0.09);
      bp.frequency.exponentialRampToValueAtTime(560, now + 0.36);
      bp.Q.value = 1.6;
      var bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.24, now + 0.035);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      bloom.connect(bp);
      bp.connect(bg);
      bg.connect(this.sfxBus);
      bloom.start(now, Math.random() * 2.0, 0.40);
    }

    // 3. 古筝五声和弦齐放 + 深沉大鼓
    this._pluck(440.0, now + 0.016, 0.16, 0.78, this.sfxBus, true, { brightness: 0.65 });
    this._pluck(587.33, now + 0.038, 0.15, 0.85, this.sfxBus, true, { brightness: 0.68, vibrato: true });
    this._drum(72, now, 0.46, this.sfxBus);
    this.duck(0.26, 0.48);
  };

  // ==================== 撞盾 / 铁骨伞格挡（空腔铁伞闷叩 + 刃锋滑刮） ====================
  SoundEngine.prototype.playClangBlocked = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var jitter = 0.95 + Math.random() * 0.10;

    // 1. 铁骨盾/伞面受撞空腔闷响
    this._drum(90 * jitter, now, 0.28, this.sfxBus);
    var hollow = this.ctx.createOscillator();
    var hg = this.ctx.createGain();
    hollow.type = 'sine';
    hollow.frequency.setValueAtTime(225 * jitter, now);
    hollow.frequency.exponentialRampToValueAtTime(142 * jitter, now + 0.11);
    hg.gain.setValueAtTime(0.18, now);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
    hollow.connect(hg);
    hg.connect(this.sfxBus);
    hollow.start(now);
    hollow.stop(now + 0.135);

    // 2. 阻尼钝铁模态
    var ironModes = [385, 920, 1610, 2480];
    for (var i = 0; i < ironModes.length; i++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      var dur = 0.15 / (1 + i * 0.45);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(ironModes[i] * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(ironModes[i] * jitter * 0.89, now + dur);
      g.gain.setValueAtTime(0.13 / (1 + i * 0.65), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    }

    // 3. 刀刃擦铁甲滑开刮擦声
    if (this.whiteNoiseBuffer) {
      var scrape = this.ctx.createBufferSource();
      scrape.buffer = this.whiteNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2650 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(1380 * jitter, now + 0.055);
      bp.Q.value = 4.2;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.15, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);
      scrape.connect(bp);
      bp.connect(sg);
      sg.connect(this.sfxBus);
      scrape.start(now, Math.random() * 0.7, 0.07);
    }
  };

  // ==================== 硬撞红光反噬（不谐双钢死锁 + 碎骨木裂 + 凶险低频坠落） ====================
  SoundEngine.prototype.playRedClash = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var jitter = 0.96 + Math.random() * 0.08;

    // 1. 不谐双钢刃死锁撞击（小二度/三全音凶厉金属咬合）
    var lockA = [505, 1390, 2110];
    var lockB = [546, 1505, 2295];
    for (var i = 0; i < lockA.length; i++) {
      var dur = 0.30 / (1 + i * 0.45);
      var amp = 0.14 / (1 + i * 0.6);
      var oA = this.ctx.createOscillator();
      var oB = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      oA.type = 'sine';
      oB.type = 'sine';
      oA.frequency.setValueAtTime(lockA[i] * jitter, now);
      oA.frequency.exponentialRampToValueAtTime(lockA[i] * jitter * 0.86, now + dur);
      oB.frequency.setValueAtTime(lockB[i] * jitter, now);
      oB.frequency.exponentialRampToValueAtTime(lockB[i] * jitter * 0.84, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      oA.connect(g);
      oB.connect(g);
      g.connect(this.sfxBus);
      oA.start(now);
      oB.start(now);
      oA.stop(now + dur + 0.02);
      oB.stop(now + dur + 0.02);
    }

    // 2. 猛烈铁花迸裂 + 筋骨闷裂双段脆响
    if (this.whiteNoiseBuffer) {
      var spark = this.ctx.createBufferSource();
      spark.buffer = this.whiteNoiseBuffer;
      var sBp = this.ctx.createBiquadFilter();
      sBp.type = 'bandpass';
      sBp.frequency.value = 3150 * jitter;
      sBp.Q.value = 1.6;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.28, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      spark.connect(sBp);
      sBp.connect(sg);
      sg.connect(this.sfxBus);
      spark.start(now, Math.random() * 0.6, 0.03);
    }
    if (this.pinkNoiseBuffer) {
      var crunchTimes = [0.004, 0.030];
      var crunchFreqs = [880, 510];
      for (var c = 0; c < crunchTimes.length; c++) {
        var cr = this.ctx.createBufferSource();
        cr.buffer = this.pinkNoiseBuffer;
        var cBp = this.ctx.createBiquadFilter();
        cBp.type = 'bandpass';
        cBp.frequency.value = crunchFreqs[c] * jitter;
        cBp.Q.value = 2.1;
        var cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.24 - c * 0.06, now + crunchTimes[c]);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + crunchTimes[c] + 0.062);
        cr.connect(cBp);
        cBp.connect(cg);
        cg.connect(this.sfxBus);
        cr.start(now + crunchTimes[c], Math.random() * 2.0, 0.07);
      }
    }

    // 3. 凶险低频震荡坠落（98Hz -> 34Hz）
    var sub = this.ctx.createOscillator();
    var subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.38, now + 0.006);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    sub.connect(subG);
    subG.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.38);

    this.duck(0.24, 0.45);
  };

  // ==================== 红伞铁骨崩裂（三根错落竹骨脆断 + 油纸撕裂） ====================
  SoundEngine.prototype.playUmbrellaBreak = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;

    // 1. 三根错落竹伞骨干脆折断（0ms / 24ms / 54ms）
    var snapTimes = [0, 0.024, 0.054];
    var snapFreqs = [1620, 2140, 1310];
    for (var i = 0; i < snapTimes.length; i++) {
      var st = now + snapTimes[i];
      var sf = snapFreqs[i] * (0.94 + Math.random() * 0.12);
      if (this.whiteNoiseBuffer) {
        var sn = this.ctx.createBufferSource();
        sn.buffer = this.whiteNoiseBuffer;
        var bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = sf;
        bp.Q.value = 3.5;
        var sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.22 - i * 0.03, st);
        sg.gain.exponentialRampToValueAtTime(0.0001, st + 0.028);
        sn.connect(bp);
        bp.connect(sg);
        sg.connect(this.sfxBus);
        sn.start(st, Math.random() * 0.7, 0.035);
      }
      this._woodblock(sf * 0.56, st, 0.11 - i * 0.015, this.sfxBus);
    }

    // 2. 油纸伞面纤维撕裂（带颤动包络）
    if (this.pinkNoiseBuffer) {
      var rip = this.ctx.createBufferSource();
      rip.buffer = this.pinkNoiseBuffer;
      var rBp = this.ctx.createBiquadFilter();
      rBp.type = 'bandpass';
      rBp.frequency.setValueAtTime(2450, now + 0.012);
      rBp.frequency.exponentialRampToValueAtTime(760, now + 0.19);
      rBp.Q.value = 1.4;
      var rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.0001, now + 0.012);
      rg.gain.linearRampToValueAtTime(0.25, now + 0.026);
      rg.gain.linearRampToValueAtTime(0.14, now + 0.075);
      rg.gain.linearRampToValueAtTime(0.20, now + 0.105);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      rip.connect(rBp);
      rBp.connect(rg);
      rg.connect(this.sfxBus);
      rip.start(now + 0.012, Math.random() * 2.0, 0.22);
    }

    this._drum(136, now, 0.24, this.sfxBus);
  };

  // ==================== 敌阵现身（远山战号 + 青铜暗锣 + 双击战鼓） ====================
  SoundEngine.prototype.playWaveSummon = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;

    // 远山青铜暗锣渐涌
    var gongModes = [146.83, 224.0, 388.0, 610.0];
    for (var i = 0; i < gongModes.length; i++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      var dur = 0.85 / (1 + i * 0.35);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(gongModes[i], now);
      osc.frequency.exponentialRampToValueAtTime(gongModes[i] * 0.985, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.095 / (1 + i * 0.65), now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (i <= 1 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    // 低沉军号/低箫苍凉一吹
    this._playXiaoNote(146.83, now + 0.02, 0.14, 0.68, this.sfxBus);

    // 沉稳战鼓双叩
    this._drum(74, now, 0.26, this.sfxBus);
    this._drum(92, now + 0.17, 0.22, this.sfxBus);
  };

  // ==================== 受创拟音（皮甲钝击 + 屏息断气 + 瞬时耳鸣闷低通） ====================
  SoundEngine.prototype.playHurt = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;

    // 1. 沉重钝击体感（低频拳击/皮甲受创）
    this._drum(58, now, 0.48, this.sfxBus);
    var thud = this.ctx.createOscillator();
    var tLp = this.ctx.createBiquadFilter();
    tLp.type = 'lowpass';
    tLp.frequency.value = 460;
    var tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    tg.gain.setValueAtTime(0.28, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    thud.connect(tLp);
    tLp.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(now);
    thud.stop(now + 0.29);

    // 2. 闷声断气衣料冲击
    if (this.pinkNoiseBuffer) {
      var breath = this.ctx.createBufferSource();
      breath.buffer = this.pinkNoiseBuffer;
      var bLp = this.ctx.createBiquadFilter();
      bLp.type = 'lowpass';
      bLp.frequency.setValueAtTime(980, now);
      bLp.frequency.exponentialRampToValueAtTime(220, now + 0.19);
      var bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.28, now);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      breath.connect(bLp);
      bLp.connect(bg);
      bg.connect(this.sfxBus);
      breath.start(now, Math.random() * 2.0, 0.23);
    }

    // 3. 瞬时受创闷耳低通下潜（不刺耳却极具痛感临场感）
    if (this.sfxHurtDip) {
      try {
        this.sfxHurtDip.frequency.cancelScheduledValues(now);
        this.sfxHurtDip.frequency.setValueAtTime(840, now);
        this.sfxHurtDip.frequency.exponentialRampToValueAtTime(16000, now + 0.30);
      } catch (e) {}
    }

    this.duck(0.22, 0.48);
  };

  // ==================== 破晓通关（朝阳古筝五声刮奏 + 幽远古刹晨钟） ====================
  SoundEngine.prototype.playChapterClear = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var notes = [0, 1, 2, 3, 4, 5, 7, 8];
    var offsets = [0, 0.065, 0.125, 0.19, 0.26, 0.335, 0.425, 0.535];
    for (var i = 0; i < notes.length; i++) {
      var isFinal = (i === notes.length - 1);
      this._pluck(PENTATONIC[notes[i]], now + offsets[i], isFinal ? 0.28 : 0.18 + i * 0.01, isFinal ? 1.35 : 0.68, this.sfxBus, true, {
        brightness: 0.54 + i * 0.025,
        vibrato: isFinal
      });
    }

    // 尾音伴以一声宁静晨钟
    var bellT = now + 0.54;
    var bellPartials = [146.83, 293.66, 589.5, 810.0];
    for (var b = 0; b < bellPartials.length; b++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      var bDur = 1.45 / (1 + b * 0.42);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bellPartials[b], bellT);
      g.gain.setValueAtTime(0.0001, bellT);
      g.gain.linearRampToValueAtTime(0.11 / (1 + b * 0.7), bellT + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, bellT + bDur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (b <= 1 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(bellT);
      osc.stop(bellT + bDur + 0.04);
    }
  };

  // ==================== 器物感 UI 触控拟音（竹板 / 朱印石章 / 漆木榫卯 / 警示青石） ====================
  SoundEngine.prototype.playUiTap = function (kind) {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var dest = this.uiBus || this.sfxBus;
    var mode = kind || 'default';

    if (mode === 'primary') {
      // 朱砂石印落纸：沉润石叩 + 轻巧古筝宫徵微韵
      var seal = this.ctx.createOscillator();
      var sg = this.ctx.createGain();
      seal.type = 'sine';
      seal.frequency.setValueAtTime(192, now);
      seal.frequency.exponentialRampToValueAtTime(92, now + 0.048);
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.18, now + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.056);
      seal.connect(sg);
      sg.connect(dest);
      seal.start(now);
      seal.stop(now + 0.062);

      this._woodblock(940, now, 0.095, dest, true);
      this._pluck(587.33, now + 0.01, 0.065, 0.20, dest, false, { brightness: 0.55 });
      return;
    }

    if (mode === 'toggle') {
      // 漆木拨扣：两段式干脆落榫微响
      this._woodblock(880, now, 0.072, dest, true);
      this._woodblock(1180, now + 0.022, 0.045, dest, true);
      return;
    }

    if (mode === 'danger') {
      // 青石钝叩警示：厚重克制，绝非刺耳蜂鸣
      this._woodblock(420, now, 0.095, dest, true);
      this._drum(105, now, 0.14, dest);
      return;
    }

    // 'default'：温润竹板轻叩
    this._woodblock(690, now, 0.085, dest, true);
  };

  // ==================== 一刃劈幕转场音（钢锋斜劈 + 破风分屏） ====================
  SoundEngine.prototype.playBladeCutTransition = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    // 1. 极锐斜劈高钢清啸（匹配 0.96s 舒缓劈幕）
    var sheen = this.ctx.createOscillator();
    var sg = this.ctx.createGain();
    sheen.type = 'sine';
    sheen.frequency.setValueAtTime(4100, now);
    sheen.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.11, now + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    sheen.connect(sg);
    sg.connect(this.sfxBus);
    if (this.sfxDelaySend) sg.connect(this.sfxDelaySend);
    sheen.start(now);
    sheen.stop(now + 0.23);

    // 2. 撕裂宣纸与山风错位低啸（随双半画幅滑开延展）
    if (this.pinkNoiseBuffer) {
      var tear = this.ctx.createBufferSource();
      tear.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, now + 0.02);
      bp.frequency.exponentialRampToValueAtTime(290, now + 0.58);
      bp.Q.value = 1.3;
      var tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.linearRampToValueAtTime(0.22, now + 0.025);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      tear.connect(bp);
      bp.connect(tg);
      tg.connect(this.sfxBus);
      tear.start(now, Math.random() * 1.4, 0.64);
    }
    this._drum(74, now + 0.08, 0.20, this.sfxBus);
  };

  // ==================== 百斩封神 · 万剑归鞘专属宏大古钟与古筝齐鸣 ====================
  SoundEngine.prototype.playHundredCombo = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this.duck(0.22, 0.95);
    // 1. 庄严青铜大钟基音 + 非谐泛音
    var bell = [146.83, 294.2, 405.5, 597.4, 798.0];
    for (var i = 0; i < bell.length; i++) {
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      var d = 1.9 / (1 + i * 0.45);
      o.type = 'sine';
      o.frequency.setValueAtTime(bell[i], now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16 / (1 + i * 0.65), now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(g);
      g.connect(this.sfxBus);
      if (i <= 2 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      o.start(now);
      o.stop(now + d + 0.05);
    }
    // 2. 六音疾速五声古筝琶音（万剑归鞘齐鸣）
    var run = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0];
    for (var k = 0; k < run.length; k++) {
      this._pluck(run[k] * 1.1225, now + 0.03 + k * 0.042, 0.16, 0.85, this.guzhengBody || this.sfxBus, true, { brightness: 0.78 });
    }
    // 3. 归鞘钢扣清脆锁响
    this._woodblock(1120, now + 0.34, 0.14, this.sfxBus, true);
    this._drum(64, now + 0.02, 0.28, this.sfxBus);
  };

  // ==================== 残墨大将「终焉一刀」骤然静音 -> 绝影刀线 -> 空山古钟 ====================
  SoundEngine.prototype.playBossFinaleSilence = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    // 1. 0.00s -> 0.29s：全总线瞬间真空骤静，留出极强呼吸张力
    try {
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(0.001, now + 0.018);
      this.master.gain.setValueAtTime(0.001, now + 0.28);
      this.master.gain.linearRampToValueAtTime(0.72, now + 0.305);
    } catch (e) {}
    this.duck(0.08, 1.9);

    // 2. 0.30s：极细朱砂刀线贯穿画面（高钢撕裂 + 沉稳低频断空）
    var cutT = now + 0.30;
    var razor = this.ctx.createOscillator();
    var rg = this.ctx.createGain();
    razor.type = 'sine';
    razor.frequency.setValueAtTime(5200, cutT);
    razor.frequency.exponentialRampToValueAtTime(1180, cutT + 0.22);
    rg.gain.setValueAtTime(0.0001, cutT);
    rg.gain.linearRampToValueAtTime(0.14, cutT + 0.004);
    rg.gain.exponentialRampToValueAtTime(0.0001, cutT + 0.28);
    razor.connect(rg);
    rg.connect(this.sfxBus);
    if (this.sfxDelaySend) rg.connect(this.sfxDelaySend);
    razor.start(cutT);
    razor.stop(cutT + 0.30);

    if (this.whiteNoiseBuffer) {
      var slice = this.ctx.createBufferSource();
      slice.buffer = this.whiteNoiseBuffer;
      var sbp = this.ctx.createBiquadFilter();
      sbp.type = 'bandpass';
      sbp.frequency.setValueAtTime(3400, cutT);
      sbp.frequency.exponentialRampToValueAtTime(580, cutT + 0.24);
      sbp.Q.value = 1.8;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.28, cutT);
      sg.gain.exponentialRampToValueAtTime(0.0001, cutT + 0.26);
      slice.connect(sbp);
      sbp.connect(sg);
      sg.connect(this.sfxBus);
      slice.start(cutT, 0.1, 0.28);
    }

    // 3. 0.34s：深沉空山古钟 + 0.85s 破晓古筝散音和弦
    var bellT = now + 0.34;
    var partials = [110.0, 220.4, 303.6, 447.8, 598.0];
    for (var p = 0; p < partials.length; p++) {
      var bo = this.ctx.createOscillator();
      var bg = this.ctx.createGain();
      var bd = 2.4 / (1 + p * 0.42);
      bo.type = 'sine';
      bo.frequency.setValueAtTime(partials[p], bellT);
      bg.gain.setValueAtTime(0.0001, bellT);
      bg.gain.linearRampToValueAtTime(0.18 / (1 + p * 0.65), bellT + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, bellT + bd);
      bo.connect(bg);
      bg.connect(this.sfxBus);
      if (p <= 2 && this.sfxDelaySend) bg.connect(this.sfxDelaySend);
      bo.start(bellT);
      bo.stop(bellT + bd + 0.05);
    }
    this._drum(56, cutT + 0.01, 0.34, this.sfxBus);
    var dawn = [293.66, 440.0, 587.33, 739.99];
    for (var dIdx = 0; dIdx < dawn.length; dIdx++) {
      this._pluck(dawn[dIdx], now + 0.92 + dIdx * 0.11, 0.14, 1.45, this.guzhengBody || this.sfxBus, true, { brightness: 0.56, vibrato: dIdx === 3 });
    }
  };

  // ==================== 居合断刃 · 破绽斩青铜寺钟与钢锋共鸣 ====================
  SoundEngine.prototype.playIaiCleave = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this.duck(0.55, 0.28);
    // 1. 极锐朱砂居合拔刀高钢啸鸣
    var razor = this.ctx.createOscillator();
    var rg = this.ctx.createGain();
    razor.type = 'triangle';
    razor.frequency.setValueAtTime(3400, now);
    razor.frequency.exponentialRampToValueAtTime(760, now + 0.14);
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.18, now + 0.004);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    razor.connect(rg);
    rg.connect(this.sfxBus);
    if (this.sfxDelaySend) rg.connect(this.sfxDelaySend);
    razor.start(now);
    razor.stop(now + 0.18);

    // 2. 清越古寺铜钟双泛音 (D4 + A4 + D5)
    var bell = [293.66, 440.0, 587.33];
    for (var i = 0; i < bell.length; i++) {
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      var d = 0.65 / (1 + i * 0.35);
      o.type = 'sine';
      o.frequency.setValueAtTime(bell[i], now + 0.012);
      g.gain.setValueAtTime(0.0001, now + 0.012);
      g.gain.linearRampToValueAtTime(0.16 / (1 + i * 0.45), now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.012 + d);
      o.connect(g);
      g.connect(this.sfxBus);
      if (this.sfxDelaySend) g.connect(this.sfxDelaySend);
      o.start(now + 0.012);
      o.stop(now + 0.04 + d);
    }
    this._drum(76, now, 0.24, this.sfxBus);
  };

  // ==================== 惊蛰雷墨震波 ====================
  SoundEngine.prototype.playShockwaveBell = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    var notes = [220.0, 329.63, 440.0];
    for (var i = 0; i < notes.length; i++) {
      var o = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(notes[i], now + i * 0.015);
      g.gain.setValueAtTime(0.0001, now + i * 0.015);
      g.gain.linearRampToValueAtTime(0.14 / (1 + i * 0.3), now + 0.025 + i * 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      o.connect(g);
      g.connect(this.sfxBus);
      o.start(now + i * 0.015);
      o.stop(now + 0.45);
    }
    this._drum(68, now, 0.20, this.sfxBus);
  };

  // ==================== 折间择印 · 石刻朱印落卷 ====================
  SoundEngine.prototype.playSealStamp = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this._drum(88, now, 0.22, this.sfxBus);
    this._woodblock(1180, now + 0.01, 0.14, this.sfxBus, true);
    var triad = [587.33, 739.99, 880.0];
    for (var i = 0; i < triad.length; i++) {
      this._pluck(triad[i], now + 0.04 + i * 0.055, 0.13, 0.72, this.guzhengBody || this.sfxBus, true, { brightness: 0.7 });
    }
  };

  // ==================== 场景劈裂：朱砂油灯爆燃 / 玄墨陶坛碎裂 ====================
  SoundEngine.prototype.playPropBreak = function (kind) {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastPropBreakMs < 38) return;
    this._lastPropBreakMs = nowMs;

    var now = this.ctx.currentTime;
    var isLantern = kind === 'lantern';
    var jitter = 0.94 + Math.random() * 0.12;

    // 1. 陶瓷/灯骨脆裂多点高频碎响（4 枚错落瓷片落地弹跳拟音）
    var shardFreqs = isLantern ? [2480, 3360, 4120, 2920] : [1380, 2140, 2860, 1740];
    var shardDelays = [0, 0.016, 0.036, 0.062];
    for (var i = 0; i < shardFreqs.length; i++) {
      var st = now + shardDelays[i];
      var sf = shardFreqs[i] * jitter * (0.96 + Math.random() * 0.08);
      var dur = (isLantern ? 0.068 : 0.082) / (1 + i * 0.18);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(sf * 1.04, st);
      osc.frequency.exponentialRampToValueAtTime(sf * 0.91, st + dur);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime((isLantern ? 0.11 : 0.13) / (1 + i * 0.25), st + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(st);
      osc.stop(st + dur + 0.015);
    }

    // 2. 脆裂瞬态白噪（14ms 壳体裂开瞬间）
    if (this.whiteNoiseBuffer) {
      var snap = this.ctx.createBufferSource();
      snap.buffer = this.whiteNoiseBuffer;
      var sBp = this.ctx.createBiquadFilter();
      sBp.type = 'bandpass';
      sBp.frequency.value = (isLantern ? 3600 : 2550) * jitter;
      sBp.Q.value = 1.9;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.28, now + 0.003);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
      snap.connect(sBp);
      sBp.connect(sg);
      sg.connect(this.sfxBus);
      snap.start(now, Math.random() * 0.7, 0.034);
    }

    // 3. 爆燃火焰气浪（油灯）或 泼墨冲击波（陶坛）
    if (this.pinkNoiseBuffer) {
      var blast = this.ctx.createBufferSource();
      blast.buffer = this.pinkNoiseBuffer;
      var bBp = this.ctx.createBiquadFilter();
      bBp.type = 'bandpass';
      if (isLantern) {
        bBp.frequency.setValueAtTime(340, now);
        bBp.frequency.exponentialRampToValueAtTime(1420, now + 0.055);
        bBp.frequency.exponentialRampToValueAtTime(310, now + 0.28);
        bBp.Q.value = 1.25;
      } else {
        bBp.frequency.setValueAtTime(1120, now);
        bBp.frequency.exponentialRampToValueAtTime(340, now + 0.24);
        bBp.Q.value = 1.85;
      }
      var bg = this.ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(isLantern ? 0.30 : 0.26, now + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
      blast.connect(bBp);
      bBp.connect(bg);
      bg.connect(this.sfxBus);
      if (this.sfxDelaySend) bg.connect(this.sfxDelaySend);
      blast.start(now, Math.random() * 1.8, 0.32);
    }

    // 4. 气浪低频沉拳 + 爽感五声点睛
    this._drum(isLantern ? 82 : 68, now, 0.36, this.sfxBus);
    if (isLantern) {
      this._pluck(659.25, now + 0.018, 0.14, 0.50, this.sfxBus, true, { brightness: 0.72 });
    } else {
      // 墨坛溅滴气泡双音
      for (var d = 0; d < 2; d++) {
        var dt0 = now + 0.042 + d * 0.048;
        var df = (520 + d * 190) * jitter;
        var drop = this.ctx.createOscillator();
        var dg = this.ctx.createGain();
        drop.type = 'sine';
        drop.frequency.setValueAtTime(df, dt0);
        drop.frequency.exponentialRampToValueAtTime(df * 1.48, dt0 + 0.038);
        dg.gain.setValueAtTime(0.0001, dt0);
        dg.gain.linearRampToValueAtTime(0.058, dt0 + 0.004);
        dg.gain.exponentialRampToValueAtTime(0.0001, dt0 + 0.046);
        drop.connect(dg);
        dg.connect(this.sfxBus);
        drop.start(dt0);
        drop.stop(dt0 + 0.055);
      }
    }

    this.duck(0.42, 0.30);
  };

  // ==================== 三痕成阵 · 墨狱封杀（古筝七弦扫弦 + 青铜禅钟 + 三段十字绝杀钢锋） ====================
  SoundEngine.prototype.playTriSealBurst = function () {
    if (!this.ensure()) return;
    var now = this.ctx.currentTime;
    this.duck(0.18, 0.88);

    // 1. 庄严青铜古刹禅钟共鸣（含低沉钟嗡 + 非谐泛音微拍）
    var bellRoot = 146.83; // D3
    var subHum = this.ctx.createOscillator();
    var subG = this.ctx.createGain();
    subHum.type = 'sine';
    subHum.frequency.setValueAtTime(bellRoot * 0.5, now);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.20, now + 0.016);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
    subHum.connect(subG);
    subG.connect(this.sfxBus);
    if (this.sfxDelaySend) subG.connect(this.sfxDelaySend);
    subHum.start(now);
    subHum.stop(now + 1.60);

    for (var i = 0; i < BELL_MODES.length; i++) {
      var pf = bellRoot * BELL_MODES[i];
      var bDur = 1.48 / (1 + i * 0.42);
      var bAmp = 0.16 / (1 + i * 0.65);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pf, now);
      osc.frequency.exponentialRampToValueAtTime(pf * 0.992, now + bDur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(bAmp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + bDur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (i <= 2 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(now);
      osc.stop(now + bDur + 0.04);

      if (i <= 1) {
        var bOsc = this.ctx.createOscillator();
        var bG = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(pf + (i === 0 ? 1.9 : 3.2), now);
        bG.gain.setValueAtTime(0.0001, now);
        bG.gain.linearRampToValueAtTime(bAmp * 0.52, now + 0.015);
        bG.gain.exponentialRampToValueAtTime(0.0001, now + bDur * 0.9);
        bOsc.connect(bG);
        bG.connect(this.sfxBus);
        bOsc.start(now);
        bOsc.stop(now + bDur);
      }
    }

    // 2. 古筝七弦疾扫琶音（结阵骤亮定格期间直冲云霄）
    var gliss = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99, 880.0];
    for (var k = 0; k < gliss.length; k++) {
      this._pluck(gliss[k], now + 0.01 + k * 0.024, 0.145 + k * 0.006, 0.88, this.guzhengBody || this.sfxBus, true, {
        brightness: 0.62 + k * 0.025,
        pluckPos: 0.16,
        vibrato: k === gliss.length - 1
      });
    }

    // 3. 110ms 顿帧后连续三道十字绝杀钢锋斩裂声
    var cutOffsets = [0.11, 0.165, 0.225];
    for (var c = 0; c < cutOffsets.length; c++) {
      var ct = now + cutOffsets[c];
      var cFreq = 3900 + c * 420;
      if (this.whiteNoiseBuffer) {
        var sl = this.ctx.createBufferSource();
        sl.buffer = this.whiteNoiseBuffer;
        var bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(cFreq, ct);
        bp.frequency.exponentialRampToValueAtTime(680, ct + 0.09);
        bp.Q.value = 2.6;
        var sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.0001, ct);
        sg.gain.linearRampToValueAtTime(0.24 - c * 0.02, ct + 0.005);
        sg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.095);
        sl.connect(bp);
        bp.connect(sg);
        sg.connect(this.sfxBus);
        sl.start(ct, Math.random() * 0.6, 0.11);
      }
      var ping = this.ctx.createOscillator();
      var pg = this.ctx.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(1760 * (1 + c * 0.14), ct);
      ping.frequency.exponentialRampToValueAtTime(1180 * (1 + c * 0.10), ct + 0.10);
      pg.gain.setValueAtTime(0.0001, ct);
      pg.gain.linearRampToValueAtTime(0.065, ct + 0.004);
      pg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.11);
      ping.connect(pg);
      pg.connect(this.sfxBus);
      ping.start(ct);
      ping.stop(ct + 0.12);
    }

    this._drum(62, now, 0.44, this.sfxBus);
    this._drum(82, now + 0.11, 0.34, this.sfxBus);
  };

  // ==================== 卷首活体试斩 · 清风拂刃与削竹叶清音 ====================
  SoundEngine.prototype.playTitleSwipe = function (speedNorm) {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastTitleSwipeMs < 115) return;
    this._lastTitleSwipeMs = nowMs;
    var now = this.ctx.currentTime;
    var spd = Math.max(0.45, Math.min(1.25, speedNorm || 0.8));
    var jitter = 0.94 + Math.random() * 0.12;
    if (this.pinkNoiseBuffer) {
      var air = this.ctx.createBufferSource();
      air.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2150 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(520 * jitter, now + 0.11);
      bp.Q.value = 2.0;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16 * spd, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
      air.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      air.start(now, Math.random() * 1.8, 0.14);
    }
  };

  SoundEngine.prototype.playLeafCut = function (chainIdx) {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastLeafCutMs < 42) return;
    this._lastLeafCutMs = nowMs;
    var now = this.ctx.currentTime;
    var jitter = 0.96 + Math.random() * 0.08;
    // 1. 轻脆削叶瞬态（18ms）
    if (this.whiteNoiseBuffer) {
      var sn = this.ctx.createBufferSource();
      sn.buffer = this.whiteNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3400 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(1650 * jitter, now + 0.022);
      bp.Q.value = 3.2;
      var sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.13, now + 0.002);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
      sn.connect(bp);
      bp.connect(sg);
      sg.connect(this.sfxBus);
      sn.start(now, Math.random() * 0.7, 0.032);
    }
    // 2. 清越五声古筝泛音应和（令封面试刀自带韵律）
    var noteIdx = Math.max(0, (chainIdx || 0)) % 8;
    this._pluck(PENTATONIC[noteIdx], now + 0.004, 0.14, 0.48, this.sfxBus, true, { brightness: 0.68, pluckPos: 0.15 });
  };

  // ==================== 卷首斩三叶彩蛋 · 「开鞘吉兆！」五声古筝清脆泛音 ====================
  SoundEngine.prototype.playTitleOmen = function () {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastTitleOmenMs < 320) return;
    this._lastTitleOmenMs = nowMs;
    var now = this.ctx.currentTime;
    // 清脆五声上行古筝泛音（D5 E5 F#5 A5 D6）
    var notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
    for (var i = 0; i < notes.length; i++) {
      var st = now + i * 0.048;
      this._pluck(notes[i], st, 0.145 + i * 0.008, i === notes.length - 1 ? 1.05 : 0.62, this.guzhengBody || this.sfxBus, true, {
        brightness: 0.78,
        pluckPos: 0.12,
        vibrato: i === notes.length - 1
      });
      // 清透泛音晶铃伴奏
      var h = this.ctx.createOscillator();
      var hg = this.ctx.createGain();
      h.type = 'sine';
      h.frequency.setValueAtTime(Math.min(3600, notes[i] * 2.0), st);
      hg.gain.setValueAtTime(0.0001, st);
      hg.gain.linearRampToValueAtTime(0.032, st + 0.008);
      hg.gain.exponentialRampToValueAtTime(0.0001, st + (i === notes.length - 1 ? 0.56 : 0.26));
      h.connect(hg);
      hg.connect(this.sfxBus);
      if (this.sfxDelaySend) hg.connect(this.sfxDelaySend);
      h.start(st);
      h.stop(st + 0.60);
    }
    this._woodblock(1180, now + 0.015, 0.072, this.sfxBus, true);
  };

  // ==================== 三痕准闭合慢镜预影 · 极轻玉磬与古筝泛音提示 ====================
  SoundEngine.prototype.playTriPreviewLock = function () {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastTriPreviewMs < 220) return;
    this._lastTriPreviewMs = nowMs;
    var now = this.ctx.currentTime;
    this._woodblock(980, now, 0.046, this.sfxBus, true);
    this._pluck(880.0, now + 0.006, 0.088, 0.34, this.sfxBus, true, { brightness: 0.72, pluckPos: 0.14 });
    var chime = this.ctx.createOscillator();
    var cg = this.ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(1174.66, now + 0.012);
    cg.gain.setValueAtTime(0.0001, now + 0.012);
    cg.gain.linearRampToValueAtTime(0.038, now + 0.024);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    chime.connect(cg);
    cg.connect(this.sfxBus);
    chime.start(now + 0.012);
    chime.stop(now + 0.30);
  };

  // ==================== 第七折 Boss 转阶 · 青铜古刹禅钟低鸣 + 天裂墨电惊雷 ====================
  SoundEngine.prototype.playBossPhaseBell = function (phase) {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastPhaseBellMs < 240) return;
    this._lastPhaseBellMs = nowMs;
    var now = this.ctx.currentTime;
    var isFinal = phase >= 3;
    var root = isFinal ? 98.0 : 110.0; // G2 / A2 深沉古刹巨钟

    this.duck(0.20, 1.05);

    // 1. 瞬时天裂墨电劈空声（白噪高频撕裂 + 滚雷低沉回荡）
    if (this.whiteNoiseBuffer) {
      var crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuffer;
      var cBp = this.ctx.createBiquadFilter();
      cBp.type = 'bandpass';
      cBp.frequency.setValueAtTime(4200, now);
      cBp.frequency.exponentialRampToValueAtTime(640, now + 0.14);
      cBp.Q.value = 1.65;
      var cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(isFinal ? 0.32 : 0.26, now + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      crack.connect(cBp);
      cBp.connect(cg);
      cg.connect(this.sfxBus);
      if (this.sfxDelaySend) cg.connect(this.sfxDelaySend);
      crack.start(now, Math.random() * 0.5, 0.18);
    }

    if (this.pinkNoiseBuffer) {
      var thunder = this.ctx.createBufferSource();
      thunder.buffer = this.pinkNoiseBuffer;
      var tLp = this.ctx.createBiquadFilter();
      tLp.type = 'lowpass';
      tLp.frequency.setValueAtTime(340, now + 0.015);
      tLp.frequency.exponentialRampToValueAtTime(86, now + 0.82);
      tLp.Q.value = 0.85;
      var tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now + 0.015);
      tg.gain.linearRampToValueAtTime(isFinal ? 0.30 : 0.24, now + 0.055);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      thunder.connect(tLp);
      tLp.connect(tg);
      tg.connect(this.sfxBus);
      thunder.start(now + 0.015, Math.random() * 1.4, 0.92);
    }

    // 2. 古刹青铜禅钟低鸣（深沉钟嗡 + 5 阶非谐泛音 + 慢速双频拍音）
    var bellT = now + 0.03;
    var hum = this.ctx.createOscillator();
    var humG = this.ctx.createGain();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(root * 0.5, bellT);
    humG.gain.setValueAtTime(0.0001, bellT);
    humG.gain.linearRampToValueAtTime(isFinal ? 0.22 : 0.19, bellT + 0.025);
    humG.gain.exponentialRampToValueAtTime(0.0001, bellT + 2.15);
    hum.connect(humG);
    humG.connect(this.sfxBus);
    if (this.sfxDelaySend) humG.connect(this.sfxDelaySend);
    hum.start(bellT);
    hum.stop(bellT + 2.20);

    for (var i = 0; i < BELL_MODES.length; i++) {
      var pf = root * BELL_MODES[i];
      var bDur = (isFinal ? 2.25 : 1.95) / (1 + i * 0.40);
      var bAmp = (isFinal ? 0.175 : 0.155) / (1 + i * 0.62);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pf, bellT);
      osc.frequency.exponentialRampToValueAtTime(pf * 0.992, bellT + bDur);
      g.gain.setValueAtTime(0.0001, bellT);
      g.gain.linearRampToValueAtTime(bAmp, bellT + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, bellT + bDur);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (i <= 2 && this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(bellT);
      osc.stop(bellT + bDur + 0.04);

      if (i <= 1) {
        var bOsc = this.ctx.createOscillator();
        var bG = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(pf + (i === 0 ? 1.55 : 2.65), bellT);
        bG.gain.setValueAtTime(0.0001, bellT);
        bG.gain.linearRampToValueAtTime(bAmp * 0.56, bellT + 0.02);
        bG.gain.exponentialRampToValueAtTime(0.0001, bellT + bDur * 0.92);
        bOsc.connect(bG);
        bG.connect(this.sfxBus);
        bOsc.start(bellT);
        bOsc.stop(bellT + bDur);
      }
    }

    this._drum(isFinal ? 50 : 58, now, isFinal ? 0.44 : 0.36, this.sfxBus);
  };

  // ==================== 双印共鸣 · 古筝高音泛音加花 ====================
  SoundEngine.prototype.playSealSynergy = function () {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastSynergyMs < 180) return;
    this._lastSynergyMs = nowMs;
    var now = this.ctx.currentTime;
    var notes = [587.33, 739.99, 880.0, 1174.66];
    for (var i = 0; i < notes.length; i++) {
      this._pluck(notes[i], now + i * 0.036, 0.13, 0.68, this.guzhengBody || this.sfxBus, true, {
        brightness: 0.78,
        pluckPos: 0.14,
        vibrato: i === notes.length - 1
      });
    }
    var bell = this.ctx.createOscillator();
    var bg = this.ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(1174.66, now + 0.02);
    bg.gain.setValueAtTime(0.0001, now + 0.02);
    bg.gain.linearRampToValueAtTime(0.052, now + 0.032);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    bell.connect(bg);
    bg.connect(this.sfxBus);
    if (this.sfxDelaySend) bg.connect(this.sfxDelaySend);
    bell.start(now + 0.02);
    bell.stop(now + 0.58);
  };

  // ==================== 墨符咒师 · 凝符施咒（幽玄符纸轻震 + 空灵道铃） ====================
  SoundEngine.prototype.playTalismanCast = function () {
    if (!this.ensure()) return;
    var nowMs = performance.now();
    if (nowMs - this._lastTalismanCastMs < 85) return;
    this._lastTalismanCastMs = nowMs;
    var now = this.ctx.currentTime;
    var jitter = 0.95 + Math.random() * 0.10;
    // 1. 灵符离手振纸声
    if (this.pinkNoiseBuffer) {
      var paper = this.ctx.createBufferSource();
      paper.buffer = this.pinkNoiseBuffer;
      var bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.11);
      bp.Q.value = 3.0;
      var pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.15, now + 0.012);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);
      paper.connect(bp);
      bp.connect(pg);
      pg.connect(this.sfxBus);
      paper.start(now, Math.random() * 1.9, 0.14);
    }
    // 2. 玄门铜铃双音滑鸣
    var freqs = [554.37 * jitter, 830.61 * jitter];
    for (var i = 0; i < freqs.length; i++) {
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i] * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.12, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.98, now + 0.24);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.085 : 0.05, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (this.sfxDelaySend) g.connect(this.sfxDelaySend);
      osc.start(now);
      osc.stop(now + 0.27);
    }
  };

  global.BladeAudio = new SoundEngine();
})(window);

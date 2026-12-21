(function (global) {
  'use strict';

  var AudioCtx = global.AudioContext || global.webkitAudioContext;
  var ctx = null;
  var masterGain = null;
  var sfxGain = null;
  var drySfxGain = null;
  var wetSfxGain = null;
  var ambienceGain = null;
  var ambienceDuckGain = null;
  var reverbHpFilter = null;
  var reverbNode = null;
  var reverbWetGain = null;
  var compressor = null;

  var soundEnabled = true;
  var ambienceEnabled = true;
  var unlocked = false;
  var ambienceRunning = false;

  /* 连续环境音声源节点 */
  var noiseNode = null;
  var windFilter = null;
  var windLfo = null;
  var windLfoGain = null;
  var windLevel = null;

  var blazeNode = null;
  var blazeFilter = null;
  var blazeLfo = null;
  var blazeLfoGain = null;
  var blazeFlutterGain = null;
  var blazeLevel = null;

  var droneOsc1 = null;
  var droneOsc2 = null;
  var droneOsc3 = null;
  var droneOsc3Gain = null;
  var droneFilter = null;
  var droneLfo = null;
  var droneLfoGain = null;
  var droneLevel = null;

  /* 离散环境音定时器 */
  var tickTimer = null;
  var tickPhase = 0;
  var crackleTimer = null;
  var collectStreak = 0;
  var lastCollectAt = 0;
  var cachedNoiseBuffer = null;

  var CHIME_SCALE = [587.33, 659.25, 739.99, 880.00, 987.77, 1174.66];
  var SMOOTH_TC = 0.6;
  var AMBIENCE_GAIN = 0.34;

  /* 五帧自适应声景预设 */
  var SCENE_MOODS = [
    /* Frame 1 (index 0): 1998 户外冬夜雪崖 — 凛冽风声、无壁炉、微弱怀表 */
    {
      windLevel: 0.52,
      windFreq: 420,
      windQ: 1.9,
      lfoFreq: 0.22,
      lfoDepth: 145,
      blazeLevel: 0,
      droneLevel: 0,
      crackleProb: 0,
      crackleInterval: 680,
      crackleGain: 0,
      watchMode: 'watch',
      watchInterval: 1000,
      watchGain: 0.026,
      watchClickGain: 0.014
    },
    /* Frame 2 (index 1): 2006 阁楼病榻 — 闷室微风、清脆擒纵怀表、远处微火 */
    {
      windLevel: 0.22,
      windFreq: 240,
      windQ: 1.4,
      lfoFreq: 0.12,
      lfoDepth: 65,
      blazeLevel: 0,
      droneLevel: 0,
      crackleProb: 0.22,
      crackleInterval: 780,
      crackleGain: 0.48,
      watchMode: 'watch',
      watchInterval: 1000,
      watchGain: 0.068,
      watchClickGain: 0.085
    },
    /* Frame 3 (index 2 / embers): 2014 钟房密火 — 熊熊低频火舌、密集炭爆、沉重慢齿轮 */
    {
      windLevel: 0.18,
      windFreq: 270,
      windQ: 1.2,
      lfoFreq: 0.18,
      lfoDepth: 75,
      blazeLevel: 0.46,
      droneLevel: 0,
      crackleProb: 0.85,
      crackleInterval: 260,
      crackleGain: 1.15,
      watchMode: 'gear',
      watchInterval: 1500,
      watchGain: 0.088,
      watchClickGain: 0.05
    },
    /* Frame 4 (index 3): 2018 宴会厅壁炉 — 温暖炉火噼啪、窗外稳劲暴雪风 */
    {
      windLevel: 0.28,
      windFreq: 310,
      windQ: 1.5,
      lfoFreq: 0.15,
      lfoDepth: 95,
      blazeLevel: 0.05,
      droneLevel: 0,
      crackleProb: 0.55,
      crackleInterval: 520,
      crackleGain: 0.85,
      watchMode: 'watch',
      watchInterval: 1000,
      watchGain: 0.042,
      watchClickGain: 0.032
    },
    /* Frame 5 (index 4): 2018 零点终审 — 高塔夜风、低沉大提琴弦鸣持续音 (D2+A2) */
    {
      windLevel: 0.34,
      windFreq: 350,
      windQ: 1.7,
      lfoFreq: 0.14,
      lfoDepth: 105,
      blazeLevel: 0,
      droneLevel: 0.24,
      crackleProb: 0,
      crackleInterval: 680,
      crackleGain: 0,
      watchMode: 'watch',
      watchInterval: 1000,
      watchGain: 0.054,
      watchClickGain: 0.048
    }
  ];

  var currentMood = SCENE_MOODS[0];

  function isPageHidden() {
    return typeof document !== 'undefined' && !!document.hidden;
  }

  function safeCatch(promiseLike) {
    if (promiseLike && typeof promiseLike.catch === 'function') {
      promiseLike.catch(function () {});
    } else if (promiseLike && typeof promiseLike.then === 'function') {
      promiseLike.then(function () {}, function () {});
    }
  }

  function jitterPitch(freq) {
    return freq * (0.96 + Math.random() * 0.08);
  }

  function jitterGain(gainVal) {
    return gainVal * (0.84 + Math.random() * 0.34);
  }

  function createWarmReverbBuffer(audioCtx, durationSec) {
    var sampleRate = audioCtx.sampleRate || 44100;
    var length = Math.max(1, Math.floor(sampleRate * durationSec));
    var buffer = audioCtx.createBuffer(2, length, sampleRate);
    var ch, data, i, decay, lp, white;
    for (ch = 0; ch < 2; ch++) {
      data = buffer.getChannelData(ch);
      lp = 0;
      for (i = 0; i < length; i++) {
        white = Math.random() * 2 - 1;
        /* 低通阻尼模拟天鹅绒剧场暖混响 */
        lp = lp * 0.68 + white * 0.32;
        decay = Math.pow(1 - (i / length), 2.6);
        data[i] = lp * decay * 0.55;
      }
    }
    return buffer;
  }

  function ensureContext() {
    if (!AudioCtx || isPageHidden()) {
      return null;
    }
    if (!ctx) {
      try {
        ctx = new AudioCtx();

        masterGain = ctx.createGain();
        masterGain.gain.value = soundEnabled ? 0.85 : 0;

        drySfxGain = ctx.createGain();
        drySfxGain.gain.value = 0.9;
        sfxGain = drySfxGain;

        wetSfxGain = ctx.createGain();
        wetSfxGain.gain.value = 0.9;

        ambienceGain = ctx.createGain();
        ambienceGain.gain.value = (soundEnabled && ambienceEnabled) ? AMBIENCE_GAIN : 0;

        ambienceDuckGain = ctx.createGain();
        ambienceDuckGain.gain.value = 1.0;

        drySfxGain.connect(masterGain);
        wetSfxGain.connect(masterGain);

        /* 200Hz 高通净化 + 0.7s 暖剧场混响发送（仅共鸣音效入混响） */
        if (typeof ctx.createConvolver === 'function') {
          try {
            reverbHpFilter = ctx.createBiquadFilter();
            reverbHpFilter.type = 'highpass';
            reverbHpFilter.frequency.value = 200;
            reverbHpFilter.Q.value = 0.707;
            reverbNode = ctx.createConvolver();
            reverbNode.buffer = createWarmReverbBuffer(ctx, 0.7);
            reverbWetGain = ctx.createGain();
            reverbWetGain.gain.value = 0.16;
            wetSfxGain.connect(reverbHpFilter);
            reverbHpFilter.connect(reverbNode);
            reverbNode.connect(reverbWetGain);
            reverbWetGain.connect(masterGain);
          } catch (eRev) {
            reverbHpFilter = null;
            reverbNode = null;
            reverbWetGain = null;
          }
        }

        ambienceGain.connect(ambienceDuckGain);
        ambienceDuckGain.connect(masterGain);

        if (typeof ctx.createDynamicsCompressor === 'function') {
          compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -10;
          compressor.knee.value = 18;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.005;
          compressor.release.value = 0.18;
          masterGain.connect(compressor);
          compressor.connect(ctx.destination);
        } else {
          masterGain.connect(ctx.destination);
        }

        cachedNoiseBuffer = createWhiteNoiseBuffer(ctx, 0.5);
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended' && soundEnabled && !isPageHidden()) {
      try {
        safeCatch(ctx.resume());
      } catch (e2) {}
    }
    return ctx;
  }

  function createWhiteNoiseBuffer(audioCtx, durationSec) {
    var sampleRate = audioCtx.sampleRate || 44100;
    var length = Math.floor(sampleRate * durationSec);
    var buffer = audioCtx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.88;
    }
    return buffer;
  }

  /* 3 秒无缝循环布朗噪声（尾段 120ms 与头段 120ms 等功率交叉淡化，彻底消除循环接缝砰声） */
  function createNoiseBuffer(audioCtx, durationSec) {
    var sampleRate = audioCtx.sampleRate || 44100;
    var length = Math.floor(sampleRate * durationSec);
    var fadeLen = Math.min(Math.floor(sampleRate * 0.12), Math.floor(length * 0.25));
    var totalLen = length + fadeLen;
    var raw = new Float32Array(totalLen);
    var lastOut = 0.0;
    var i, white;
    for (i = 0; i < totalLen; i++) {
      white = Math.random() * 2 - 1;
      lastOut = (lastOut + (0.04 * white)) / 1.04;
      raw[i] = lastOut * 2.8;
    }
    var buffer = audioCtx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (i = 0; i < length; i++) {
      data[i] = raw[i];
    }
    var t, fadeIn, fadeOut;
    for (i = 0; i < fadeLen; i++) {
      t = i / fadeLen;
      fadeIn = Math.sin(t * Math.PI * 0.5);
      fadeOut = Math.cos(t * Math.PI * 0.5);
      data[i] = raw[i] * fadeIn + raw[length + i] * fadeOut;
    }
    return buffer;
  }

  function anchorSmoothParam(param, target, now, tc) {
    if (!param) {
      return;
    }
    var cur = param.value;
    if (typeof cur === 'number' && isFinite(cur)) {
      param.setValueAtTime(cur, now);
    }
    param.cancelScheduledValues(now);
    if (typeof cur === 'number' && isFinite(cur)) {
      param.setValueAtTime(cur, now);
    }
    param.setTargetAtTime(target, now, tc);
  }

  function pauseAmbienceTimers() {
    if (tickTimer) {
      global.clearTimeout(tickTimer);
      tickTimer = null;
    }
    if (crackleTimer) {
      global.clearTimeout(crackleTimer);
      crackleTimer = null;
    }
  }

  function scheduleTick() {
    if (tickTimer) {
      global.clearTimeout(tickTimer);
      tickTimer = null;
    }
    if (!ambienceRunning || isPageHidden()) {
      return;
    }
    var delay = (currentMood && currentMood.watchInterval) ? currentMood.watchInterval : 1000;
    tickTimer = global.setTimeout(function () {
      tickTimer = null;
      if (isPageHidden()) {
        return;
      }
      if (soundEnabled && ambienceEnabled && ctx && ctx.state === 'running') {
        if (currentMood && currentMood.watchMode === 'gear') {
          playClockGearClank();
        } else {
          playPocketWatchTick();
        }
      }
      scheduleTick();
    }, delay);
  }

  function scheduleCrackle() {
    if (crackleTimer) {
      global.clearTimeout(crackleTimer);
      crackleTimer = null;
    }
    if (!ambienceRunning || isPageHidden()) {
      return;
    }
    var baseInterval = (currentMood && currentMood.crackleInterval) ? currentMood.crackleInterval : 680;
    var jittered = Math.max(120, Math.round(baseInterval * (0.72 + Math.random() * 0.56)));
    crackleTimer = global.setTimeout(function () {
      crackleTimer = null;
      if (isPageHidden()) {
        return;
      }
      if (soundEnabled && ambienceEnabled && ctx && ctx.state === 'running') {
        if (currentMood && currentMood.crackleProb > 0 && Math.random() < currentMood.crackleProb) {
          playHearthCrackle();
        }
      }
      scheduleCrackle();
    }, jittered);
  }

  function startAmbience() {
    if (ambienceRunning || !soundEnabled || !ambienceEnabled || isPageHidden()) {
      return;
    }
    var c = ensureContext();
    if (!c) {
      return;
    }
    try {
      var now = c.currentTime;
      var buf = createNoiseBuffer(c, 3.0);

      /* 1. 风雪层（800ms 柔滑淡入） */
      noiseNode = c.createBufferSource();
      noiseNode.buffer = buf;
      noiseNode.loop = true;

      windFilter = c.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(currentMood.windFreq, now);
      windFilter.Q.setValueAtTime(currentMood.windQ, now);

      windLfo = c.createOscillator();
      windLfoGain = c.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(currentMood.lfoFreq, now);
      windLfoGain.gain.setValueAtTime(currentMood.lfoDepth, now);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      windLfo.start(now);

      windLevel = c.createGain();
      windLevel.gain.setValueAtTime(0.0001, now);
      windLevel.gain.setTargetAtTime(Math.max(0.0001, currentMood.windLevel), now, 0.28);

      noiseNode.connect(windFilter);
      windFilter.connect(windLevel);
      windLevel.connect(ambienceGain);
      noiseNode.start(now);

      /* 2. 钟房烈焰低中频咆哮层 (LP 300Hz, Q=1.1 + 0.9Hz 慢脉动，手机外放清晰透出) */
      blazeNode = c.createBufferSource();
      blazeNode.buffer = buf;
      blazeNode.loop = true;

      blazeFilter = c.createBiquadFilter();
      blazeFilter.type = 'lowpass';
      blazeFilter.frequency.setValueAtTime(300, now);
      blazeFilter.Q.setValueAtTime(1.1, now);

      blazeFlutterGain = c.createGain();
      blazeFlutterGain.gain.setValueAtTime(0.85, now);

      blazeLfo = c.createOscillator();
      blazeLfoGain = c.createGain();
      blazeLfo.type = 'sine';
      blazeLfo.frequency.setValueAtTime(0.9, now);
      blazeLfoGain.gain.setValueAtTime(0.28, now);
      blazeLfo.connect(blazeLfoGain);
      blazeLfoGain.connect(blazeFlutterGain.gain);
      blazeLfo.start(now);

      blazeLevel = c.createGain();
      blazeLevel.gain.setValueAtTime(0.0001, now);
      if (currentMood.blazeLevel > 0) {
        blazeLevel.gain.setTargetAtTime(currentMood.blazeLevel, now, 0.28);
      } else {
        blazeLevel.gain.setValueAtTime(0, now + 0.02);
      }

      blazeNode.connect(blazeFilter);
      blazeFilter.connect(blazeFlutterGain);
      blazeFlutterGain.connect(blazeLevel);
      blazeLevel.connect(ambienceGain);
      blazeNode.start(now, 1.35);

      /* 3. 零点终审室内大提琴低音持续弦鸣 (D2=73.42Hz + A2=110Hz + D3=146.83Hz 谐波 via LP 520Hz) */
      droneOsc1 = c.createOscillator();
      droneOsc2 = c.createOscillator();
      droneOsc3 = c.createOscillator();
      droneOsc3Gain = c.createGain();
      droneOsc1.type = 'sawtooth';
      droneOsc1.frequency.setValueAtTime(73.42, now);
      droneOsc2.type = 'triangle';
      droneOsc2.frequency.setValueAtTime(110.0, now);
      droneOsc3.type = 'triangle';
      droneOsc3.frequency.setValueAtTime(146.83, now);
      droneOsc3Gain.gain.setValueAtTime(0.38, now);

      droneFilter = c.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.setValueAtTime(520, now);
      droneFilter.Q.setValueAtTime(1.1, now);

      droneLfo = c.createOscillator();
      droneLfoGain = c.createGain();
      droneLfo.type = 'sine';
      droneLfo.frequency.setValueAtTime(0.18, now);
      droneLfoGain.gain.setValueAtTime(34, now);
      droneLfo.connect(droneLfoGain);
      droneLfoGain.connect(droneFilter.frequency);
      droneLfo.start(now);

      droneLevel = c.createGain();
      droneLevel.gain.setValueAtTime(0.0001, now);
      if (currentMood.droneLevel > 0) {
        droneLevel.gain.setTargetAtTime(currentMood.droneLevel, now, 0.28);
      } else {
        droneLevel.gain.setValueAtTime(0, now + 0.02);
      }

      droneOsc1.connect(droneFilter);
      droneOsc2.connect(droneFilter);
      droneOsc3.connect(droneOsc3Gain);
      droneOsc3Gain.connect(droneFilter);
      droneFilter.connect(droneLevel);
      droneLevel.connect(ambienceGain);
      droneOsc1.start(now);
      droneOsc2.start(now);
      droneOsc3.start(now);

      ambienceRunning = true;
      scheduleTick();
      scheduleCrackle();
    } catch (e) {}
  }

  function setSceneMood(frameIndex, weather) {
    var idx = (typeof frameIndex === 'number' && frameIndex >= 0 && frameIndex < SCENE_MOODS.length)
      ? frameIndex
      : 0;
    if (weather === 'embers') {
      idx = 2;
    }
    currentMood = SCENE_MOODS[idx];

    if (ambienceRunning && ctx) {
      var now = ctx.currentTime;
      try {
        if (windLevel) {
          anchorSmoothParam(windLevel.gain, currentMood.windLevel, now, SMOOTH_TC);
        }
        if (windFilter) {
          anchorSmoothParam(windFilter.frequency, currentMood.windFreq, now, SMOOTH_TC);
          anchorSmoothParam(windFilter.Q, currentMood.windQ, now, SMOOTH_TC);
        }
        if (windLfo && windLfoGain) {
          anchorSmoothParam(windLfo.frequency, currentMood.lfoFreq, now, SMOOTH_TC);
          anchorSmoothParam(windLfoGain.gain, currentMood.lfoDepth, now, SMOOTH_TC);
        }
        if (blazeLevel) {
          anchorSmoothParam(blazeLevel.gain, currentMood.blazeLevel, now, SMOOTH_TC);
        }
        if (droneLevel) {
          anchorSmoothParam(droneLevel.gain, currentMood.droneLevel, now, SMOOTH_TC);
        }
      } catch (e) {}
      scheduleTick();
      scheduleCrackle();
    }
  }

  function duckAmbience(targetLevel, holdSec, releaseSec) {
    if (!ctx || !ambienceDuckGain) {
      return;
    }
    var now = ctx.currentTime;
    try {
      anchorSmoothParam(ambienceDuckGain.gain, targetLevel, now, 0.04);
      ambienceDuckGain.gain.setTargetAtTime(1.0, now + holdSec, releaseSec);
    } catch (e) {}
  }

  /* 怀表擒纵滴答（主体三角波 + 2.5ms HP 5200Hz 金属擒纵轻响） */
  function playPocketWatchTick() {
    if (!ctx || !ambienceGain || isPageHidden()) {
      return;
    }
    var now = ctx.currentTime;
    tickPhase = 1 - tickPhase;
    var freq = tickPhase ? 2550 : 2100;
    var bodyPeak = (currentMood && currentMood.watchGain) ? currentMood.watchGain : 0.05;
    var clickPeak = ((currentMood && currentMood.watchClickGain) ? currentMood.watchClickGain : 0.04) * 1.4;
    try {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.018);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(bodyPeak, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      osc.connect(g);
      g.connect(ambienceGain);
      osc.start(now);
      osc.stop(now + 0.03);

      /* +2.5ms 高通 5200Hz 金属擒纵微颤点击 */
      if (clickPeak > 0.001) {
        if (!cachedNoiseBuffer) {
          cachedNoiseBuffer = createWhiteNoiseBuffer(ctx, 0.5);
        }
        var src = ctx.createBufferSource();
        src.buffer = cachedNoiseBuffer;
        var hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5200, now);
        hp.Q.setValueAtTime(1.4, now);

        var cg = ctx.createGain();
        var clickDur = 0.0025;
        cg.gain.setValueAtTime(0.0001, now);
        cg.gain.linearRampToValueAtTime(clickPeak, now + 0.0006);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + clickDur);

        src.connect(hp);
        hp.connect(cg);
        cg.connect(ambienceGain);
        src.start(now, Math.random() * 0.42);
        src.stop(now + clickDur + 0.005);
      }
    } catch (e) {}
  }

  /* 钟房慢速黄铜齿轮咬合沉响 (1500ms, 420Hz / 340Hz) */
  function playClockGearClank() {
    if (!ctx || !ambienceGain || isPageHidden()) {
      return;
    }
    var now = ctx.currentTime;
    tickPhase = 1 - tickPhase;
    var freq = tickPhase ? 420 : 340;
    var peak = (currentMood && currentMood.watchGain) ? currentMood.watchGain : 0.085;
    try {
      var osc1 = ctx.createOscillator();
      var g1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc1.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.095);
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(peak, now + 0.004);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc1.connect(g1);
      g1.connect(ambienceGain);
      osc1.start(now);
      osc1.stop(now + 0.125);

      var osc2 = ctx.createOscillator();
      var g2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.38, now);
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.linearRampToValueAtTime(peak * 0.38, now + 0.003);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc2.connect(g2);
      g2.connect(ambienceGain);
      osc2.start(now);
      osc2.stop(now + 0.08);

      if (!cachedNoiseBuffer) {
        cachedNoiseBuffer = createWhiteNoiseBuffer(ctx, 0.5);
      }
      var src = ctx.createBufferSource();
      src.buffer = cachedNoiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.Q.setValueAtTime(3.2, now);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(peak * 0.65, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(ambienceGain);
      src.start(now, Math.random() * 0.42);
      src.stop(now + 0.025);
    } catch (e) {}
  }

  /* 真实噪声驱动木炭火星噼啪（2.5-6ms BP 3800-7600Hz + 30% 双爆木裂 1100-1700Hz） */
  function playHearthCrackle() {
    if (!ctx || !ambienceGain || isPageHidden()) {
      return;
    }
    var now = ctx.currentTime;
    var scale = (currentMood && typeof currentMood.crackleGain === 'number') ? currentMood.crackleGain : 1.0;
    if (scale <= 0) {
      return;
    }
    try {
      if (!cachedNoiseBuffer) {
        cachedNoiseBuffer = createWhiteNoiseBuffer(ctx, 0.5);
      }
      /* 炭火高频微爆 */
      var dur1 = 0.0025 + Math.random() * 0.0035;
      var src1 = ctx.createBufferSource();
      src1.buffer = cachedNoiseBuffer;
      var bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(3800 + Math.random() * 3800, now);
      bp1.Q.setValueAtTime(2.0 + Math.random() * 2.5, now);

      var g1 = ctx.createGain();
      var peak1 = (0.14 + Math.random() * 0.105) * scale;
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(peak1, now + 0.0008);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + dur1);

      src1.connect(bp1);
      bp1.connect(g1);
      g1.connect(ambienceGain);
      src1.start(now, Math.random() * 0.42);
      src1.stop(now + dur1 + 0.006);

      /* 30% 概率触发双爆木柴清脆裂响 (1100-1700Hz) */
      if (Math.random() < 0.30) {
        var t2 = now + 0.008 + Math.random() * 0.022;
        var dur2 = 0.005 + Math.random() * 0.004;
        var src2 = ctx.createBufferSource();
        src2.buffer = cachedNoiseBuffer;
        var bp2 = ctx.createBiquadFilter();
        bp2.type = 'bandpass';
        bp2.frequency.setValueAtTime(1100 + Math.random() * 600, t2);
        bp2.Q.setValueAtTime(2.4 + Math.random() * 1.6, t2);

        var g2 = ctx.createGain();
        var peak2 = (0.12 + Math.random() * 0.088) * scale;
        g2.gain.setValueAtTime(0.0001, t2);
        g2.gain.linearRampToValueAtTime(peak2, t2 + 0.0008);
        g2.gain.exponentialRampToValueAtTime(0.0001, t2 + dur2);

        src2.connect(bp2);
        bp2.connect(g2);
        g2.connect(ambienceGain);
        src2.start(t2, Math.random() * 0.42);
        src2.stop(t2 + dur2 + 0.008);
      }
    } catch (e) {}
  }

  function unlock() {
    unlocked = true;
    var c = ensureContext();
    if (c && soundEnabled && ambienceEnabled) {
      startAmbience();
    }
  }

  function updateGains() {
    if (!ctx || !masterGain || !ambienceGain) {
      return;
    }
    var now = ctx.currentTime;
    try {
      anchorSmoothParam(masterGain.gain, soundEnabled ? 0.85 : 0, now, 0.03);
      anchorSmoothParam(ambienceGain.gain, (soundEnabled && ambienceEnabled) ? AMBIENCE_GAIN : 0, now, 0.05);
    } catch (e) {}
  }

  function setSoundEnabled(flag) {
    soundEnabled = !!flag;
    if (!soundEnabled) {
      pauseAmbienceTimers();
    } else if (unlocked && !isPageHidden()) {
      ensureContext();
      if (ambienceEnabled) {
        startAmbience();
        if (ambienceRunning) {
          scheduleTick();
          scheduleCrackle();
        }
      }
    }
    updateGains();
  }

  function setAmbienceEnabled(flag) {
    ambienceEnabled = !!flag;
    if (!ambienceEnabled) {
      pauseAmbienceTimers();
    } else if (soundEnabled && unlocked && !isPageHidden()) {
      ensureContext();
      startAmbience();
      if (ambienceRunning) {
        scheduleTick();
        scheduleCrackle();
      }
    }
    updateGains();
  }

  function playNoiseBurst(duration, filterFreq, qVal, gainPeak, endFilterFreq, useWet) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    var c = ensureContext();
    var bus = (useWet && wetSfxGain) ? wetSfxGain : drySfxGain;
    if (!c || !bus) {
      return;
    }
    var now = c.currentTime;
    try {
      if (!cachedNoiseBuffer) {
        cachedNoiseBuffer = createWhiteNoiseBuffer(c, 0.5);
      }
      var src = c.createBufferSource();
      src.buffer = cachedNoiseBuffer;
      src.loop = duration > 0.45;
      var flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(filterFreq, now);
      if (endFilterFreq && endFilterFreq > 0) {
        flt.frequency.exponentialRampToValueAtTime(endFilterFreq, now + duration);
      }
      flt.Q.setValueAtTime(qVal, now);

      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.008, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(flt);
      flt.connect(g);
      g.connect(bus);
      var maxOffset = Math.max(0, 0.5 - duration - 0.03);
      var offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
      src.start(now, offset);
      src.stop(now + duration + 0.02);
    } catch (e) {}
  }

  function playTone(freq, type, startDelay, duration, peakGain, endFreq, useWet) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    var c = ensureContext();
    var bus = (useWet && wetSfxGain) ? wetSfxGain : drySfxGain;
    if (!c || !bus) {
      return;
    }
    var now = c.currentTime + (startDelay || 0);
    try {
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.008, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch (e) {}
  }

  function playFilteredTone(freq, type, startDelay, duration, peakGain, attackSec, filterStart, filterEnd, filterQ, useWet) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    var c = ensureContext();
    var bus = (useWet && wetSfxGain) ? wetSfxGain : drySfxGain;
    if (!c || !bus) {
      return;
    }
    var now = c.currentTime + (startDelay || 0);
    try {
      var osc = c.createOscillator();
      var flt = c.createBiquadFilter();
      var g = c.createGain();
      osc.type = type || 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterStart || 420, now);
      if (filterEnd && filterEnd > 0) {
        flt.frequency.exponentialRampToValueAtTime(filterEnd, now + duration);
      }
      flt.Q.setValueAtTime(filterQ || 1.0, now);

      var atk = Math.min(attackSec || 0.04, duration * 0.45);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peakGain, now + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(flt);
      flt.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    } catch (e) {}
  }

  function playInspect() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.065, jitterPitch(1900), 1.4, jitterGain(0.095), 0, false);
    playTone(jitterPitch(1320), 'triangle', 0, 0.045, jitterGain(0.11), jitterPitch(780), false);
    playTone(jitterPitch(460), 'sine', 0.02, 0.07, jitterGain(0.09), jitterPitch(320), false);
  }

  /* 轻柔收镜合匣声（关闭放大镜特写时播放，干声不拖尾） */
  function playInspectClose() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.055, jitterPitch(1450), 1.3, jitterGain(0.065), jitterPitch(880), false);
    playTone(jitterPitch(520), 'sine', 0, 0.055, jitterGain(0.058), jitterPitch(340), false);
  }

  function playCollect() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    var nowMs = Date.now();
    if (nowMs - lastCollectAt < 3500) {
      collectStreak = Math.min(collectStreak + 1, CHIME_SCALE.length - 1);
    } else {
      collectStreak = 0;
    }
    lastCollectAt = nowMs;

    var base = CHIME_SCALE[collectStreak];
    playTone(base, 'sine', 0, 0.42, jitterGain(0.16), 0, true);
    playTone(base * 2, 'triangle', 0.01, 0.24, jitterGain(0.06), 0, true);
    playTone(base * 1.5, 'sine', 0.055, 0.34, jitterGain(0.09), 0, true);
  }

  /* 木活字按入槽位：按填空进度 D4(293.66Hz) -> A4(440Hz) 微升，末槽附黄铜就绪清响 */
  function playPlaceWord(filledCount, totalSlots) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    var ratio = 0;
    if (typeof filledCount === 'number' && typeof totalSlots === 'number' && totalSlots > 1) {
      ratio = Math.max(0, Math.min(1, (filledCount - 1) / (totalSlots - 1)));
    }
    var woodFreq = jitterPitch(293.66 + ratio * (440.00 - 293.66));
    playNoiseBurst(0.032, jitterPitch(950 + ratio * 240), 2.2, jitterGain(0.095), 0, false);
    playTone(woodFreq, 'triangle', 0, 0.062, jitterGain(0.165), woodFreq * 0.54, false);
    playTone(woodFreq * 2, 'sine', 0.005, 0.045, jitterGain(0.06), woodFreq * 1.5, false);

    if (typeof filledCount === 'number' && typeof totalSlots === 'number' && totalSlots > 0 && filledCount >= totalSlots) {
      playTone(440.00, 'triangle', 0.05, 0.32, 0.085, 0, true);
      playTone(587.33, 'sine', 0.085, 0.42, 0.095, 0, true);
      playTone(880.00, 'sine', 0.12, 0.36, 0.055, 0, true);
    }
  }

  /* 槽位已满时的柔和木质轻弹提示 */
  function playSlotFullBounce() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.026, jitterPitch(660), 2.1, jitterGain(0.062), 0, false);
    playTone(jitterPitch(215), 'triangle', 0, 0.052, jitterGain(0.095), jitterPitch(155), false);
    playTone(jitterPitch(178), 'sine', 0.052, 0.046, jitterGain(0.062), jitterPitch(146), false);
  }

  function playRemoveWord() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.03, jitterPitch(1400), 1.3, jitterGain(0.06), 0, false);
    playTone(jitterPitch(260), 'sine', 0, 0.055, jitterGain(0.1), jitterPitch(350), false);
  }

  /* 羊皮纸翻页轻刷声 (BP 1800 -> 2600Hz, 75ms，纯干声) */
  function playPageFlip() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.075, jitterPitch(1800), 1.1, jitterGain(0.08), jitterPitch(2600), false);
    playTone(jitterPitch(420), 'sine', 0.012, 0.045, jitterGain(0.038), jitterPitch(540), false);
  }

  /* 轻巧黄铜搭扣 UI 点击声（纯干声） */
  function playUiClick() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.024, jitterPitch(2600), 2.4, jitterGain(0.065), 0, false);
    playTone(jitterPitch(1120), 'triangle', 0, 0.026, jitterGain(0.068), jitterPitch(760), false);
  }

  function playTabSwitch() {
    playPageFlip();
  }

  function playHint() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playTone(440, 'sine', 0, 0.36, 0.11, 0, true);
    playTone(659.25, 'triangle', 0.09, 0.44, 0.1, 0, true);
    playTone(880, 'sine', 0.18, 0.4, 0.06, 0, true);
  }

  function playWrong(isClose) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    if (isClose) {
      playTone(jitterPitch(392.00), 'triangle', 0, 0.22, jitterGain(0.12), 0, false);
      playTone(jitterPitch(349.23), 'sine', 0.14, 0.32, jitterGain(0.12), 0, false);
    } else {
      playNoiseBurst(0.045, jitterPitch(500), 2.0, jitterGain(0.09), 0, false);
      playTone(jitterPitch(175), 'triangle', 0, 0.11, jitterGain(0.15), jitterPitch(130), false);
      playTone(jitterPitch(145), 'triangle', 0.12, 0.14, jitterGain(0.14), jitterPitch(110), false);
    }
  }

  /* 火漆印章下砸前的 110ms 急坠风声 (BP 1200 -> 420Hz, gain 0.10) */
  function playWaxDropWhoosh() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.11, 1200, 1.35, 0.10, 420, false);
  }

  function playWaxSealSuccess() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    duckAmbience(0.30, 1.05, 0.45);
    playNoiseBurst(0.095, 420, 1.1, 0.19, 0, true);
    playTone(110, 'sine', 0, 0.24, 0.33, 46, false);
    playTone(195, 'triangle', 0.015, 0.14, 0.15, 92, true);

    var chord = [293.66, 369.99, 440.00, 587.33, 659.25, 880.00];
    var i;
    for (i = 0; i < chord.length; i++) {
      playTone(chord[i], i < 2 ? 'triangle' : 'sine', 0.11 + i * 0.032, 1.18, i < 2 ? 0.1 : 0.085, 0, true);
    }
  }

  /* 白桦庄园青铜钟楼洪钟（146.83Hz D3 + 147.6Hz 拍频 + 2x / 2.756x / 4.07x 泛音，2.4s） */
  function playBirchClocktowerBell() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.04, 1150, 1.8, 0.11, 0, true);
    playTone(146.83, 'sine', 0, 2.4, 0.18, 0, true);
    playTone(147.60, 'sine', 0, 2.25, 0.14, 0, true);
    playTone(146.83 * 2, 'triangle', 0.004, 1.75, 0.095, 0, true);
    playTone(146.83 * 2.756, 'sine', 0.006, 1.25, 0.065, 0, true);
    playTone(146.83 * 4.07, 'sine', 0.008, 0.78, 0.042, 0, true);
  }

  function playEndingChord(tone) {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    duckAmbience(0.22, 1.85, 0.60);
    var notes, i;
    if (tone === 'true') {
      playBirchClocktowerBell();
      notes = [293.66, 369.99, 440.00, 587.33, 739.99, 880.00];
      for (i = 0; i < notes.length; i++) {
        playTone(notes[i], i === 0 ? 'triangle' : 'sine', 0.24 + i * 0.075, 1.75, 0.095, 0, true);
      }
    } else if (tone === 'dark') {
      /* 暗结局：110Hz 低通大提琴锯齿弦鸣缓升 + 下行沉郁 A 小调闷钟 */
      playFilteredTone(110.00, 'sawtooth', 0, 2.35, 0.14, 0.42, 460, 190, 1.2, true);
      playFilteredTone(164.81, 'triangle', 0.08, 2.15, 0.075, 0.36, 420, 210, 0.9, true);
      notes = [659.25, 523.25, 440.00, 329.63, 220.00];
      for (i = 0; i < notes.length; i++) {
        playFilteredTone(notes[i], i === notes.length - 1 ? 'triangle' : 'sine', 0.14 + i * 0.15, 1.45, 0.075, 0.04, 980, 420, 0.8, true);
      }
    } else if (tone === 'fate') {
      /* 宿命结局：开放 Dsus2 泛音微光 + 余烬长风轻叹 */
      playNoiseBurst(1.35, 560, 1.55, 0.085, 220, true);
      notes = [293.66, 329.63, 440.00, 587.33, 659.25, 880.00];
      for (i = 0; i < notes.length; i++) {
        playTone(notes[i], i < 2 ? 'triangle' : 'sine', 0.06 + i * 0.095, 1.85, i < 2 ? 0.08 : 0.068, 0, true);
      }
      playTone(589.20, 'sine', 0.32, 1.55, 0.042, 0, true);
    } else {
      /* 失察结局：孤寂停摆怀表一响 → 悬而未决的减和弦浓雾音簇 */
      playNoiseBurst(0.014, 5200, 2.0, 0.11, 0, false);
      playTone(2180, 'triangle', 0, 0.035, 0.10, 1480, false);
      playTone(1760, 'sine', 0.012, 0.24, 0.048, 1710, true);
      notes = [220.00, 261.63, 311.13, 369.99, 466.16];
      for (i = 0; i < notes.length; i++) {
        playFilteredTone(notes[i], i === 0 ? 'triangle' : 'sine', 0.26 + i * 0.085, 1.95, 0.072, 0.22, 680, 280, 1.1, true);
      }
    }
  }

  function playGoldSealSuccess() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playWaxSealSuccess();
    var shimmer = [739.99, 880.00, 1174.66];
    var i;
    for (i = 0; i < shimmer.length; i++) {
      playTone(shimmer[i], 'sine', 0.24 + i * 0.055, 0.95, 0.068, 0, true);
    }
  }

  function playSwapWords() {
    if (!soundEnabled || isPageHidden()) {
      return;
    }
    playNoiseBurst(0.032, jitterPitch(1950), 1.8, jitterGain(0.075), 0, false);
    playTone(jitterPitch(360), 'triangle', 0, 0.065, jitterGain(0.11), jitterPitch(540), false);
    playTone(jitterPitch(520), 'sine', 0.04, 0.075, jitterGain(0.095), jitterPitch(680), false);
  }

  function suspendAudioCtx() {
    pauseAmbienceTimers();
    if (!ctx) {
      return;
    }
    try {
      if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
        var sp = ctx.suspend();
        if (sp && typeof sp.catch === 'function') {
          sp.catch(function () {});
        }
      }
    } catch (e) {}
  }

  function resumeAudioCtx() {
    if (!ctx || isPageHidden()) {
      return;
    }
    try {
      if (soundEnabled && unlocked) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          var rp = ctx.resume();
          if (rp && typeof rp.catch === 'function') {
            rp.catch(function () {});
          }
        }
        if (ambienceRunning && ambienceEnabled) {
          scheduleTick();
          scheduleCrackle();
        }
      }
    } catch (e) {}
  }

  function handleVisibilityChange() {
    if (isPageHidden()) {
      suspendAudioCtx();
    } else {
      resumeAudioCtx();
    }
  }

  function handlePageHide() {
    suspendAudioCtx();
  }

  function handleWindowBlur() {
    suspendAudioCtx();
  }

  function handleWindowFocus() {
    if (!isPageHidden()) {
      resumeAudioCtx();
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', handleVisibilityChange, false);
  }
  if (global && global.addEventListener) {
    global.addEventListener('pagehide', handlePageHide, false);
    global.addEventListener('pageshow', handleVisibilityChange, false);
    global.addEventListener('blur', handleWindowBlur, false);
    global.addEventListener('focus', handleWindowFocus, false);
  }

  global.SnowAudio = {
    unlock: unlock,
    setSoundEnabled: setSoundEnabled,
    setAmbienceEnabled: setAmbienceEnabled,
    setSceneMood: setSceneMood,
    isSoundEnabled: function () { return soundEnabled; },
    isAmbienceEnabled: function () { return ambienceEnabled; },
    playInspect: playInspect,
    playInspectClose: playInspectClose,
    playCollect: playCollect,
    playPlaceWord: playPlaceWord,
    playSwapWords: playSwapWords,
    playSlotFullBounce: playSlotFullBounce,
    playRemoveWord: playRemoveWord,
    playPageFlip: playPageFlip,
    playUiClick: playUiClick,
    playTabSwitch: playTabSwitch,
    playHint: playHint,
    playWrong: playWrong,
    playWaxDropWhoosh: playWaxDropWhoosh,
    playWaxSealSuccess: playWaxSealSuccess,
    playGoldSealSuccess: playGoldSealSuccess,
    playEndingChord: playEndingChord
  };
}(typeof window !== 'undefined' ? window : global));

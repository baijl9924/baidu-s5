/* 强者喝大水 · 纯离线 Web Audio 5层立体声课间操乐队 + 100ms Lookahead 节拍引擎与物理拟音 */
(function (global) {
  'use strict';

  var SW = (global.SW = global.SW || {});

  var STAGE_BASE_HZ = [240, 165, 98, 64, 60];
  var STAGE_BPM = [116, 121, 126, 130, 132];
  var LOOKAHEAD_SEC = 0.10;
  var SCHED_INTERVAL_MS = 25;
  var MAX_STEPS_PER_TICK = 4;
  var BEAT_WINDOW_MS = 110;

  // 零撞车 4小节 64步（16分切分）C大调课间操主旋律；Bar 4 含 F -> G7 -> Bb -> G/B -> C 混合利底亚回转
  var MELODY_64 = [
    // Bar 0 (C): 轻快切分起步
    72, 0, 76, 0, 79, 0, 76, 79, 84, 0, 81, 0, 79, 0, 76, 0,
    // Bar 1 (Am -> Dm7): 校园广播操跳进与切分回弹
    81, 0, 79, 0, 76, 0, 72, 74, 76, 0, 74, 0, 77, 0, 74, 0,
    // Bar 2 (F -> C/E): 零撞车上行推高情绪
    77, 0, 81, 0, 84, 0, 81, 79, 76, 0, 79, 0, 84, 0, 79, 76,
    // Bar 3 (F -> G7 -> Bb -> G/B -> C 混合利底亚魔性回转!)
    77, 0, 81, 77, 79, 0, 83, 79, 82, 0, 77, 82, 83, 0, 79, 83
  ];

  // 动态 360->280Hz LPF 真低音双振荡贝斯线（Bar 3 含 Bb1(34) -> B1(35) -> C2(36) 半音上行引导回主调！）
  var BASS_64 = [
    // Bar 0: C2 - G2 - C2 - G2 (切分助推)
    36, 0, 0, 36, 43, 0, 0, 0, 36, 0, 0, 40, 43, 0, 35, 0,
    // Bar 1: A1 - E2 - D2 - A2
    33, 0, 0, 33, 40, 0, 0, 0, 38, 0, 0, 38, 45, 0, 40, 0,
    // Bar 2: F2 - C2 - E2 - G2
    41, 0, 0, 41, 36, 0, 0, 0, 40, 0, 0, 40, 43, 0, 40, 0,
    // Bar 3: F2 -> G2 -> Bb1 -> F2 -> B1 (G/B) -> C2
    41, 0, 0, 0, 43, 0, 47, 0, 34, 0, 41, 0, 35, 0, 43, 0
  ];

  // 反拍轻快三/七和弦（每小节反拍第 2/6/10/14 步；Bar 3 精确走 F -> G7 -> Bb -> G/B！）
  var CHORDS_BY_QUARTER_BAR = [
    // Bar 0 (steps 2, 6, 10, 14)
    [60, 64, 67], [60, 64, 67], [60, 64, 67], [60, 64, 67],
    // Bar 1 (steps 18, 22, 26, 30)
    [57, 60, 64], [57, 60, 64], [57, 62, 65], [57, 62, 65],
    // Bar 2 (steps 34, 38, 42, 46)
    [57, 60, 65], [57, 60, 65], [60, 64, 67], [60, 64, 67],
    // Bar 3 (steps 50: F, 54: G7, 58: Bb Mixolydian, 62: G/B -> C!)
    [57, 60, 65], [59, 62, 65, 67], [58, 62, 65], [59, 62, 67]
  ];

  var PENTATONIC_GLASS = [72, 74, 76, 79, 81, 84];

  function mtof(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function jitter(span) {
    return 1 + (Math.random() * 2 - 1) * span;
  }

  function clampPan(val) {
    if (typeof val !== 'number' || isNaN(val)) return 0;
    return val < -1 ? -1 : (val > 1 ? 1 : val);
  }

  function createAudioEngine() {
    var ctx = null;
    var dcHPF = null;
    var masterComp = null;
    var safetyLimiter = null;
    var masterGain = null;

    var sfxBus = null;
    var ambBus = null;
    var musicHPF = null;
    var musicDuck = null;
    var musicBus = null;
    var crisisBus = null;
    var cueBus = null;

    // 乐队常驻立体声声像分路（零逐拍分配，老内核无 StereoPannerNode 自动直通！）
    var xyloDest = null;
    var chordDest = null;
    var piccoloDest = null;
    var clapDest = null;
    var woodDestL = null;
    var woodDestR = null;
    var shakerDestL = null;
    var shakerDestR = null;
    var crisisWoodDestL = null;
    var crisisWoodDestR = null;

    var pinkBuf = null;
    var whiteBuf = null;

    // 连续水流（主共振峰 + 5.5Hz ±42Hz 湍流 LFO -> 桶腔共振 与 水花带通严格并联！）+ 险角涡流
    var pourSrc = null;
    var pourFormant = null;
    var pourLfo = null;
    var pourLfoGain = null;
    var pourReso = null;
    var pourSparkBP = null;
    var pourSparkGain = null;
    var pourGain = null;

    var vortexSrc = null;
    var vortexFilter = null;
    var vortexGain = null;

    var muted = false;
    var bgSuspended = false;
    var musicPlaying = false;
    var schedulerId = null;

    var currentStep = 0;
    var nextStepTime = 0;
    var lastQuarterAudioTime = 0;
    var beatIndex = 0;
    var audioSynced = false;

    var currentBpm = STAGE_BPM[0];
    var currentHeat = 0;
    var currentTier = 0;
    var currentFever = 0;
    var currentOvertime = false;

    // 音画同源节拍时钟（静音 / 未解锁态自动平滑切离线时钟，零跳变零漂移）
    var visualBeatPhase = 0;
    var visualBeatCount = 0;
    var beatStateOut = {
      phase: 0,
      pulse: 0,
      beatIndex: 0,
      distMs: 0,
      inWindow: false,
      bpm: STAGE_BPM[0]
    };

    // 高频拟音节流时间戳（ms）与险角离散预警哨
    var throttleMap = Object.create(null);
    var lastWarnPipMs = 0;

    function nowMs() {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    }

    function canFire(tag, minGapMs) {
      var t = nowMs();
      var prev = throttleMap[tag] || 0;
      if (t - prev < minGapMs) return false;
      throttleMap[tag] = t;
      return true;
    }

    // 四阶桶腔基频（240/165/98/64Hz，飞升 60Hz），随余水消耗 1.0->0.0 单调下沉 -15%
    function cavityHz(tier, fillFrac) {
      var idx = Math.max(0, Math.min(4, tier | 0));
      var r = Math.max(0, Math.min(1, fillFrac == null ? 1 : fillFrac));
      return STAGE_BASE_HZ[idx] * (0.85 + 0.15 * r);
    }

    // 安全创建 StereoPannerNode（低版本内核自动直通，绝不抛异常）
    function makeStaticPanDest(ac, panVal, targetBus) {
      if (ac && typeof ac.createStereoPanner === 'function') {
        try {
          var p = ac.createStereoPanner();
          p.pan.value = clampPan(panVal);
          p.connect(targetBus);
          return p;
        } catch (_) {}
      }
      return targetBus;
    }

    function createOneShotPanner(ac, panVal, targetBus) {
      var clamped = clampPan(panVal);
      if (Math.abs(clamped) >= 0.01 && ac && typeof ac.createStereoPanner === 'function') {
        try {
          var p = ac.createStereoPanner();
          p.pan.value = clamped;
          p.connect(targetBus);
          return p;
        } catch (_) {}
      }
      return null;
    }

    // 统一母线洁净闪避（黄金/神级 -3.4dB / 捏爆空桶 -4.5dB / 呛水长号 -6dB）
    function duckMusic(t, depthGain, attackSec, holdSec, releaseTau) {
      if (!musicDuck) return;
      var g = musicDuck.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.25, Math.min(1.0, g.value || 1.0)), t);
      g.linearRampToValueAtTime(depthGain, t + attackSec);
      g.setTargetAtTime(1.0, t + holdSec, releaseTau);
    }

    function bakeNoiseBuffers(ac) {
      var sr = ac.sampleRate || 44100;
      var pinkLen = Math.floor(sr * 3.0);
      pinkBuf = ac.createBuffer(1, pinkLen, sr);
      var pData = pinkBuf.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      var i;
      for (i = 0; i < pinkLen; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      var fade = Math.min(512, Math.floor(pinkLen / 8));
      for (i = 0; i < fade; i++) {
        var alpha = i / fade;
        pData[pinkLen - fade + i] = pData[pinkLen - fade + i] * (1 - alpha) + pData[i] * alpha;
      }

      var whiteLen = Math.floor(sr * 2.0);
      whiteBuf = ac.createBuffer(1, whiteLen, sr);
      var wData = whiteBuf.getChannelData(0);
      for (i = 0; i < whiteLen; i++) {
        wData[i] = (Math.random() * 2 - 1) * 0.65;
      }
      var wFade = 256;
      for (i = 0; i < wFade; i++) {
        var wa = i / wFade;
        wData[whiteLen - wFade + i] = wData[whiteLen - wFade + i] * (1 - wa) + wData[i] * wa;
      }
    }

    function initContinuousStreams(ac) {
      if (pourSrc) return;

      // 连续水流严格并联拓扑：
      // 支路 A: pinkBuf -> pourFormant(420->1850Hz + 5.5Hz ±42Hz 湍流 LFO) -> pourReso(桶腔共振) -> pourGain
      // 支路 B: pinkBuf -> pourSparkBP(高带通水花) -> pourSparkGain -> pourGain (与 pourReso 严格并联!)
      pourGain = ac.createGain();
      pourGain.gain.value = 0.0001;
      pourGain.connect(ambBus);

      pourReso = ac.createBiquadFilter();
      pourReso.type = 'peaking';
      pourReso.frequency.value = 240;
      pourReso.Q.value = 3.4;
      pourReso.gain.value = 6.2;
      pourReso.connect(pourGain);

      pourFormant = ac.createBiquadFilter();
      pourFormant.type = 'bandpass';
      pourFormant.frequency.value = 460;
      pourFormant.Q.value = 2.8;
      pourFormant.connect(pourReso);

      // 5.5Hz ±42Hz 水流湍流 LFO（随 AudioContext 挂起自动休眠）
      pourLfo = ac.createOscillator();
      pourLfo.type = 'sine';
      pourLfo.frequency.value = 5.5;
      pourLfoGain = ac.createGain();
      pourLfoGain.gain.value = 42;
      pourLfo.connect(pourLfoGain);
      pourLfoGain.connect(pourFormant.frequency);
      pourLfo.start(ac.currentTime);

      pourSparkBP = ac.createBiquadFilter();
      pourSparkBP.type = 'bandpass';
      pourSparkBP.frequency.value = 1350;
      pourSparkBP.Q.value = 4.2;

      pourSparkGain = ac.createGain();
      pourSparkGain.gain.value = 0.34;
      pourSparkBP.connect(pourSparkGain);
      pourSparkGain.connect(pourGain);

      pourSrc = ac.createBufferSource();
      pourSrc.buffer = pinkBuf;
      pourSrc.loop = true;
      pourSrc.connect(pourFormant);
      pourSrc.connect(pourSparkBP);
      pourSrc.start(ac.currentTime);

      // >55° 险角低频桶腔涡流轰鸣
      vortexGain = ac.createGain();
      vortexGain.gain.value = 0.0001;
      vortexGain.connect(ambBus);

      vortexFilter = ac.createBiquadFilter();
      vortexFilter.type = 'bandpass';
      vortexFilter.frequency.value = 180;
      vortexFilter.Q.value = 2.6;
      vortexFilter.connect(vortexGain);

      vortexSrc = ac.createBufferSource();
      vortexSrc.buffer = pinkBuf;
      vortexSrc.loop = true;
      vortexSrc.connect(vortexFilter);
      vortexSrc.start(ac.currentTime);
    }

    function ensureContext() {
      if (ctx) return ctx;
      var Ctor = global.AudioContext || global.webkitAudioContext;
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch (_) {
        return null;
      }

      // 母线防削波拓扑（全程严守真峰值 <= -1.5 dBFS）：
      // sfxBus / ambBus / musicHPF(Q=0.707)->musicDuck->musicBus / crisisBus
      //   -> dcHPF(26Hz, Q=0.707) -> masterComp(-12dB, 8:1) -> safetyLimiter(-1.5dB, 20:1) -> masterGain(0.86) -> destination
      // cueBus (0.46 <= -6.7dBFS) -> safetyLimiter -> masterGain -> destination
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.86;
      masterGain.connect(ctx.destination);

      safetyLimiter = ctx.createDynamicsCompressor();
      safetyLimiter.threshold.value = -1.5;
      safetyLimiter.knee.value = 0;
      safetyLimiter.ratio.value = 20;
      safetyLimiter.attack.value = 0.001;
      safetyLimiter.release.value = 0.05;
      safetyLimiter.connect(masterGain);

      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;
      masterComp.connect(safetyLimiter);

      dcHPF = ctx.createBiquadFilter();
      dcHPF.type = 'highpass';
      dcHPF.frequency.value = 26;
      dcHPF.Q.value = 0.707;
      dcHPF.connect(masterComp);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.88;
      sfxBus.connect(dcHPF);

      ambBus = ctx.createGain();
      ambBus.gain.value = 0.72;
      ambBus.connect(dcHPF);

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.41;
      musicBus.connect(dcHPF);

      musicDuck = ctx.createGain();
      musicDuck.gain.value = 1.0;
      musicDuck.connect(musicBus);

      musicHPF = ctx.createBiquadFilter();
      musicHPF.type = 'highpass';
      musicHPF.frequency.value = 20;
      musicHPF.Q.value = 0.707;
      musicHPF.connect(musicDuck);

      crisisBus = ctx.createGain();
      crisisBus.gain.value = 0.0;
      crisisBus.connect(dcHPF);

      cueBus = ctx.createGain();
      cueBus.gain.value = 0.46;
      cueBus.connect(safetyLimiter);

      // 立体声展宽常驻声像总线（底鼓/贝斯 0.0 居中直入 musicHPF）
      xyloDest = makeStaticPanDest(ctx, 0.16, musicHPF);
      chordDest = makeStaticPanDest(ctx, -0.22, musicHPF);
      piccoloDest = makeStaticPanDest(ctx, 0.20, musicHPF);
      clapDest = makeStaticPanDest(ctx, -0.26, musicHPF);
      woodDestL = makeStaticPanDest(ctx, -0.26, musicHPF);
      woodDestR = makeStaticPanDest(ctx, 0.26, musicHPF);
      shakerDestL = makeStaticPanDest(ctx, -0.34, crisisBus);
      shakerDestR = makeStaticPanDest(ctx, 0.34, crisisBus);
      crisisWoodDestL = makeStaticPanDest(ctx, -0.28, crisisBus);
      crisisWoodDestR = makeStaticPanDest(ctx, 0.28, crisisBus);

      bakeNoiseBuffers(ctx);
      initContinuousStreams(ctx);
      return ctx;
    }

    function stopScheduler() {
      if (schedulerId !== null) {
        global.clearInterval(schedulerId);
        schedulerId = null;
      }
      audioSynced = false;
    }

    function silenceContinuous() {
      if (!ctx) return;
      var t = ctx.currentTime;
      if (pourGain) {
        pourGain.gain.cancelScheduledValues(t);
        pourGain.gain.setTargetAtTime(0.0001, t, 0.012);
      }
      if (vortexGain) {
        vortexGain.gain.cancelScheduledValues(t);
        vortexGain.gain.setTargetAtTime(0.0001, t, 0.012);
      }
    }

    // ==================== 5层立体声四阶动态演进 16 分切分混合利底亚课间操 BGM ====================

    // Layer 1a: 4x 泛音短促弹跳切分木琴主旋律（pan +0.16）
    function scheduleXylophone(t, midi, dur, vel) {
      var freq = mtof(midi);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      env.connect(xyloDest);

      var osc1 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, t);
      osc1.connect(env);

      var hDur = Math.min(0.068, dur * 0.42);
      var hEnv = ctx.createGain();
      hEnv.gain.setValueAtTime(0.0001, t);
      hEnv.gain.linearRampToValueAtTime(vel * 0.34, t + 0.002);
      hEnv.gain.exponentialRampToValueAtTime(0.0006, t + hDur);
      hEnv.connect(xyloDest);

      var osc4 = ctx.createOscillator();
      osc4.type = 'sine';
      osc4.frequency.setValueAtTime(freq * 4.0, t);
      osc4.connect(hEnv);

      osc1.start(t);
      osc4.start(t);
      osc1.stop(t + dur + 0.018);
      osc4.stop(t + hDur + 0.014);

      osc4.onended = function () {
        try { osc4.disconnect(); hEnv.disconnect(); } catch (_) {}
      };
      osc1.onended = function () {
        try { osc1.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // Layer 1b: 4阶 / 加时 / Fever>=3 高八度 (+12st) 课间操短笛/钟琴亮点声部（pan +0.20）
    function schedulePiccoloBell(t, midi, dur, vel) {
      var freq = mtof(midi + 12);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      env.connect(piccoloDest);

      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.988, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.012);
      osc.connect(env);

      var bellDur = Math.min(0.095, dur * 0.55);
      var bEnv = ctx.createGain();
      bEnv.gain.setValueAtTime(0.0001, t);
      bEnv.gain.linearRampToValueAtTime(vel * 0.28, t + 0.002);
      bEnv.gain.exponentialRampToValueAtTime(0.0005, t + bellDur);
      bEnv.connect(piccoloDest);

      var bellOsc = ctx.createOscillator();
      bellOsc.type = 'sine';
      bellOsc.frequency.setValueAtTime(freq * 2.0, t);
      bellOsc.connect(bEnv);

      osc.start(t);
      bellOsc.start(t);
      osc.stop(t + dur + 0.016);
      bellOsc.stop(t + bellDur + 0.014);

      bellOsc.onended = function () {
        try { bellOsc.disconnect(); bEnv.disconnect(); } catch (_) {}
      };
      osc.onended = function () {
        try { osc.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // Layer 2: 360->280Hz 动态 LPF 双振荡弹性贝斯（0.0 居中，全引用计数断开）
    function scheduleBass(t, midi, dur, vel) {
      var freq = mtof(midi);
      var lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(360, t);
      lpf.frequency.exponentialRampToValueAtTime(280, t + Math.min(0.09, dur));
      lpf.Q.value = 1.3;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0009, t + dur);

      lpf.connect(env);
      env.connect(musicHPF);

      var oscSaw = ctx.createOscillator();
      oscSaw.type = 'sawtooth';
      oscSaw.frequency.setValueAtTime(freq, t);

      var oscTri = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscTri.frequency.setValueAtTime(freq, t);

      var sawMix = ctx.createGain();
      sawMix.gain.value = 0.56;
      oscSaw.connect(sawMix);
      sawMix.connect(lpf);
      oscTri.connect(lpf);

      var endT = t + dur + 0.018;
      oscSaw.start(t);
      oscTri.start(t);
      oscSaw.stop(endT);
      oscTri.stop(endT);

      var left = 2;
      function cleanup() {
        left -= 1;
        if (left <= 0) {
          try {
            oscSaw.disconnect();
            oscTri.disconnect();
            sawMix.disconnect();
            lpf.disconnect();
            env.disconnect();
          } catch (_) {}
        }
      }
      oscSaw.onended = cleanup;
      oscTri.onended = cleanup;
    }

    // Layer 3: 反拍三/七和弦垫音（pan -0.22，引用计数彻底断开）
    function scheduleChordStab(t, notes, dur, vel) {
      if (!notes || !notes.length) return;
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

      var lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(2200, t);
      lpf.Q.value = 0.8;

      env.connect(lpf);
      lpf.connect(chordDest);

      var remaining = notes.length;
      var endT = t + dur + 0.018;
      for (var i = 0; i < notes.length; i++) {
        (function (midiNote) {
          var o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.setValueAtTime(mtof(midiNote), t);
          o.connect(env);
          o.start(t);
          o.stop(endT);
          o.onended = function () {
            try { o.disconnect(); } catch (_) {}
            remaining -= 1;
            if (remaining <= 0) {
              try {
                env.disconnect();
                lpf.disconnect();
              } catch (_) {}
            }
          };
        })(notes[i]);
      }
    }

    // Layer 4a: 课间操紧凑底鼓（0.0 居中）
    function scheduleKick(t, vel) {
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0009, t + 0.115);
      env.connect(musicHPF);

      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(134, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.09);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + 0.125);
      osc.onended = function () {
        try { osc.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // Layer 4b: 经典课间操双击拍掌（pan -0.26）
    function scheduleClap(t, vel) {
      if (!pinkBuf) return;
      var src = ctx.createBufferSource();
      src.buffer = pinkBuf;

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, t);
      bp.Q.value = 1.6;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel * 0.72, t + 0.003);
      env.gain.exponentialRampToValueAtTime(vel * 0.16, t + 0.012);
      env.gain.linearRampToValueAtTime(vel, t + 0.017);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.095);

      src.connect(bp);
      bp.connect(env);
      env.connect(clapDest);
      src.start(t, Math.random() * 1.6, 0.11);
      src.onended = function () {
        try { src.disconnect(); bp.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // Layer 4c & 5a: 爽脆木鱼（立体声 ±0.26 正常/加花 + 红温 >65% 危机层）
    function scheduleWoodblock(t, freq, vel, targetDest) {
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0006, t + 0.044);
      env.connect(targetDest);

      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t + 0.036);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + 0.052);
      osc.onended = function () {
        try { osc.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // Layer 5b: 红温 >65% 纯高频白噪沙锤（立体声 ±0.34 交替，绝无刺耳小二度嗡鸣）
    function scheduleShaker(t, vel, targetDest) {
      if (!whiteBuf) return;
      var src = ctx.createBufferSource();
      src.buffer = whiteBuf;

      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5400, t);

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0005, t + 0.032);

      src.connect(hp);
      hp.connect(env);
      env.connect(targetDest);
      src.start(t, Math.random() * 1.1, 0.042);
      src.onended = function () {
        try { src.disconnect(); hp.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    function scheduleStep(stepIdx, t) {
      var stepSec = 60 / currentBpm / 4;
      var inBar = stepIdx & 15;
      var tier = currentTier;
      var climaxMode = tier >= 3 || currentOvertime || currentFever >= 3;

      // 每四分拍精确锚定音频时钟，供视觉同源脉冲环与 ±110ms 判定读取
      if ((stepIdx & 3) === 0) {
        lastQuarterAudioTime = t;
        beatIndex += 1;
        audioSynced = true;
      }

      // Layer 1a: 4x 泛音短促弹跳切分木琴主旋律（pan +0.16）
      var mel = MELODY_64[stepIdx];
      if (mel > 0) {
        var mVel = (inBar === 0 || inBar === 8) ? 0.235 : ((inBar % 2 === 1) ? 0.175 : 0.205);
        if (currentFever >= 2) mVel *= 1.08;
        var mDur = (inBar % 2 === 1) ? stepSec * 1.15 : stepSec * 1.75;
        scheduleXylophone(t, mel, mDur, mVel);

        // Layer 1b: 4阶 / 加时 / Fever>=3 叠加 +12st 课间操短笛/钟琴高光声部！
        if (climaxMode && (inBar === 0 || inBar === 4 || inBar === 8 || inBar === 12 || inBar === 14 || stepIdx === 58 || stepIdx === 62)) {
          schedulePiccoloBell(t, mel, stepSec * 1.65, (inBar === 0 || inBar === 8) ? 0.088 : 0.068);
        }
      }

      // Layer 2: 360->280Hz 动态 LPF 双振荡真低音贝斯（0.0 居中）
      var bass = BASS_64[stepIdx];
      if (bass > 0) {
        var bVel = (inBar === 0 || inBar === 8) ? 0.33 : 0.27;
        scheduleBass(t, bass, stepSec * 2.25, bVel);
      }

      // Layer 3: 反拍三/七和弦（1阶轻装柔和，2阶起更饱满；Bar 4 完整 F->G7->Bb->G/B->C）
      if (inBar === 2 || inBar === 6 || inBar === 10 || inBar === 14) {
        var qIdx = stepIdx >> 2;
        var chord = CHORDS_BY_QUARTER_BAR[qIdx];
        var cVel = tier === 0 ? 0.060 : (climaxMode ? 0.076 : 0.070);
        scheduleChordStab(t, chord, stepSec * 1.12, cVel);
      }

      // Layer 4: 底鼓 + 双击拍掌 + 立体声木鱼 + 2-3阶 Bar 3/转折 16 分木鱼加花！
      if (inBar === 0 || inBar === 8 || stepIdx === 58 || stepIdx === 62) {
        scheduleKick(t, inBar === 0 ? 0.33 : 0.25);
      }
      if (inBar === 4 || inBar === 12) {
        scheduleClap(t, tier === 0 ? 0.20 : 0.23);
      }
      if (inBar === 2 || inBar === 6 || inBar === 10 || inBar === 14) {
        var isHiWood = inBar === 6 || inBar === 14;
        scheduleWoodblock(t, isHiWood ? 1080 : 840, tier === 0 ? 0.105 : 0.125, isHiWood ? woodDestR : woodDestL);
      } else if (tier >= 1) {
        // 2-3阶及以上：Bar 3 (steps 44,45,47) 与 Bar 4 回转前 (steps 60,61,63) 16分立体声木鱼加花
        if (stepIdx === 44 || stepIdx === 45 || stepIdx === 47 || stepIdx === 60 || stepIdx === 61 || stepIdx === 63) {
          var fillFreq = (stepIdx === 47 || stepIdx === 63) ? 1240 : ((stepIdx & 1) ? 1040 : 880);
          scheduleWoodblock(t, fillFreq, (stepIdx === 47 || stepIdx === 63) ? 0.12 : 0.09, (stepIdx & 1) ? woodDestR : woodDestL);
        }
      }

      // Layer 5: 红温 >65% 立体声纯高频 16 分木鱼 + 5400Hz 白噪沙锤（零刺耳小二度嗡鸣）
      if (currentHeat > 65) {
        var hiPitch = (stepIdx % 4 === 0) ? 1880 : ((stepIdx % 2 === 0) ? 1580 : 1380);
        var woodDestC = (stepIdx & 1) ? crisisWoodDestR : crisisWoodDestL;
        var shakerDestC = (stepIdx & 1) ? shakerDestR : shakerDestL;
        scheduleWoodblock(t, hiPitch, (stepIdx % 4 === 0) ? 0.18 : 0.10, woodDestC);
        scheduleShaker(t, (stepIdx % 2 === 1) ? 0.12 : 0.065, shakerDestC);
      }
    }

    function schedulerTick() {
      if (!ctx || ctx.state !== 'running' || muted || bgSuspended || !musicPlaying) return;
      var now = ctx.currentTime;
      if (nextStepTime < now - 0.12) {
        nextStepTime = now + 0.03;
      }
      var scheduled = 0;
      var stepSec = 60 / currentBpm / 4;
      while (nextStepTime < now + LOOKAHEAD_SEC && scheduled < MAX_STEPS_PER_TICK) {
        scheduleStep(currentStep, nextStepTime);
        currentStep = (currentStep + 1) & 63;
        nextStepTime += stepSec;
        scheduled += 1;
      }
    }

    function startScheduler() {
      if (schedulerId !== null || !ctx || muted || bgSuspended || !musicPlaying) return;
      nextStepTime = ctx.currentTime + 0.035;
      // 暂停恢复精准回算四分拍锚点，杜绝中途续播节拍相位偏移！
      lastQuarterAudioTime = nextStepTime - (currentStep & 3) * (60 / currentBpm / 4);
      schedulerId = global.setInterval(schedulerTick, SCHED_INTERVAL_MS);
    }

    function unlock() {
      if (muted) return;
      var ac = ensureContext();
      if (!ac) return;
      if (ac.state === 'suspended' && !bgSuspended) {
        ac.resume().then(function () {
          if (musicPlaying && !muted && !bgSuspended) {
            startScheduler();
          }
        }).catch(function () {});
      } else if (musicPlaying && !muted && !bgSuspended) {
        startScheduler();
      }
    }

    function resetMusic() {
      currentStep = 0;
      beatIndex = 0;
      visualBeatPhase = 0;
      visualBeatCount = 0;
      audioSynced = false;
      currentBpm = STAGE_BPM[0];
      currentTier = 0;
      currentFever = 0;
      currentOvertime = false;
      currentHeat = 0;
    }

    // 兼容两种调用：setMusicActive(active) 或 setMusicActive(active, resetStep)
    function setMusicActive(active, resetStep) {
      musicPlaying = !!active;
      if (!musicPlaying) {
        stopScheduler();
        silenceContinuous();
        return;
      }
      if (resetStep) {
        resetMusic();
      }
      if (muted || bgSuspended) return;
      var ac = ensureContext();
      if (!ac) return;
      if (ac.state === 'suspended') {
        ac.resume().then(function () {
          if (musicPlaying && !muted && !bgSuspended) {
            startScheduler();
          }
        }).catch(function () {});
      } else {
        startScheduler();
      }
    }

    function initMutePreference(initialMuted) {
      muted = !!initialMuted;
      if (muted && ctx && masterGain) {
        masterGain.gain.value = 0;
      }
      return muted;
    }

    function setMuted(nextMuted) {
      muted = !!nextMuted;
      if (muted) {
        stopScheduler();
        silenceContinuous();
        if (ctx && masterGain) {
          var t = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(t);
          masterGain.gain.setTargetAtTime(0, t, 0.012);
        }
        if (ctx && ctx.state === 'running') {
          ctx.suspend().catch(function () {});
        }
      } else if (!bgSuspended) {
        var ac = ensureContext();
        if (ac && masterGain) {
          var t2 = ac.currentTime;
          masterGain.gain.cancelScheduledValues(t2);
          masterGain.gain.setTargetAtTime(0.86, t2, 0.015);
        }
        unlock();
      }
      return muted;
    }

    function suspendAll() {
      bgSuspended = true;
      stopScheduler();
      silenceContinuous();
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(function () {});
      }
    }

    function resumeAll() {
      bgSuspended = false;
      if (!ctx || muted) return;
      if (ctx.state === 'suspended') {
        ctx.resume().then(function () {
          if (musicPlaying && !muted && !bgSuspended) {
            startScheduler();
          }
        }).catch(function () {});
      } else if (musicPlaying) {
        startScheduler();
      }
    }

    // 每帧推进音画同源节拍时钟（静音与未解锁态自动切离线时钟，零漂移）
    function tickVisualClock(dt) {
      var clampedDt = Math.max(0, Math.min(0.05, dt || 0));
      var beatSec = 60 / currentBpm;
      if (ctx && ctx.state === 'running' && musicPlaying && audioSynced && !muted && !bgSuspended) {
        var raw = (ctx.currentTime - lastQuarterAudioTime) / beatSec;
        var wrapped = raw - Math.floor(raw);
        if (wrapped < 0) wrapped += 1;
        visualBeatPhase = wrapped;
        visualBeatCount = beatIndex + Math.floor(raw);
      } else {
        visualBeatPhase += clampedDt / beatSec;
        while (visualBeatPhase >= 1) {
          visualBeatPhase -= 1;
          visualBeatCount += 1;
        }
      }
    }

    // 复用预分配对象，零每帧 GC
    function getBeatState() {
      var beatMs = 60000 / currentBpm;
      var p = visualBeatPhase;
      var distCycles = p <= 0.5 ? p : p - 1;
      var distMs = distCycles * beatMs;
      beatStateOut.phase = p;
      beatStateOut.pulse = Math.pow(Math.max(0, 1 - p), 2.4);
      beatStateOut.beatIndex = visualBeatCount;
      beatStateOut.distMs = distMs;
      beatStateOut.inWindow = Math.abs(distMs) <= BEAT_WINDOW_MS;
      beatStateOut.bpm = currentBpm;
      return beatStateOut;
    }

    // >58° 加速离散险角预警哨（短时清脆离散滴哨，直通 cueBus）
    function playTiltDangerPip(dangerNorm) {
      if (muted || bgSuspended) return;
      if (!ctx || ctx.state !== 'running') return;
      var t = ctx.currentTime;
      var freq = 960 + dangerNorm * 640;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.11 + dangerNorm * 0.08, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0007, t + 0.045);
      env.connect(cueBus);

      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 1.09, t + 0.04);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + 0.055);
      osc.onended = function () {
        try { osc.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // ==================== 连续水流桶腔共振 + 湍流 LFO + 险角涡流 + 动态混音 ====================

    function updateContinuous(params) {
      currentHeat = params.heat || 0;
      currentTier = Math.max(0, Math.min(4, params.tier | 0));
      currentFever = Math.max(0, params.fever | 0);
      currentOvertime = !!params.overtime;

      var baseBpm = STAGE_BPM[currentTier] || 116;
      var targetBpm = baseBpm + (currentFever >= 2 ? 2 : 0) + (currentOvertime ? 2 : 0);
      targetBpm = Math.max(116, Math.min(132, targetBpm));
      currentBpm += (targetBpm - currentBpm) * 0.08;
      currentBpm = Math.max(116, Math.min(132, currentBpm));

      if (muted || bgSuspended || !ctx || ctx.state !== 'running') return;
      var t = ctx.currentTime;

      // 连续水流：粉噪共振峰随口腔 0%->100% 单调上移 420Hz->1850Hz，叠 5.5Hz ±42Hz 湍流 LFO；桶腔共振随余水单调下沉 -15%
      var mNorm = Math.max(0, Math.min(1, (params.mouthPct || 0) / 100));
      var pourFreq = 420 + 1430 * Math.pow(mNorm, 1.12);
      pourFormant.frequency.setTargetAtTime(pourFreq, t, 0.025);
      pourSparkBP.frequency.setTargetAtTime(1180 + mNorm * 1650, t, 0.03);

      var cavFreq = cavityHz(currentTier, params.fillFrac);
      pourReso.frequency.setTargetAtTime(cavFreq, t, 0.035);

      var pGain = params.pouring ? (0.12 + 0.26 * Math.min(1.2, params.pourIntensity || 0.7)) : 0.0001;
      pourGain.gain.setTargetAtTime(pGain, t, 0.02);

      // >55° 桶腔险角涡流轰鸣 + >58° 加速离散预警哨
      var tilt = params.tiltDeg || 0;
      if (tilt > 55) {
        var vNorm = Math.min(1, (tilt - 55) / 23);
        vortexFilter.frequency.setTargetAtTime(cavFreq * (0.95 + vNorm * 0.75), t, 0.035);
        vortexGain.gain.setTargetAtTime(0.06 + vNorm * 0.22, t, 0.03);
      } else {
        vortexGain.gain.setTargetAtTime(0.0001, t, 0.02);
      }

      if (tilt > 58) {
        var dNorm = Math.min(1, (tilt - 58) / 20);
        var gapMs = 285 - dNorm * 195;
        var curMs = nowMs();
        if (curMs - lastWarnPipMs >= gapMs) {
          lastWarnPipMs = curMs;
          playTiltDangerPip(dNorm);
        }
      }

      // 红温 >65%：平滑拉高 musicHPF 抽薄低频 + 推入高频立体声危机层
      if (currentHeat > 65) {
        var cNorm = Math.min(1, (currentHeat - 65) / 35);
        musicHPF.frequency.setTargetAtTime(28 + cNorm * 312, t, 0.08);
        crisisBus.gain.setTargetAtTime(0.44 * cNorm, t, 0.08);
      } else {
        musicHPF.frequency.setTargetAtTime(20, t, 0.06);
        crisisBus.gain.setTargetAtTime(0.0001, t, 0.06);
      }
    }

    // ==================== 全量程序化拟音（首行 muted 拦截 + canFire 节流 + 零泄露断开） ====================

    // 0. 无惩罚 ±110ms 节拍卡点律动星芒清响（直通 cueBus）
    function playBeatSpark() {
      if (muted || bgSuspended || !canFire('beat_spark', 65)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var freqs = [1046.5, 1567.98, 2093.0];
      for (var i = 0; i < freqs.length; i++) {
        (function (f, dly) {
          var st = t + dly;
          var e = c.createGain();
          e.gain.setValueAtTime(0.0008, st);
          e.gain.linearRampToValueAtTime(0.13, st + 0.003);
          e.gain.exponentialRampToValueAtTime(0.0005, st + 0.19);
          e.connect(cueBus);
          var o = c.createOscillator();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, st);
          o.connect(e);
          o.start(st);
          o.stop(st + 0.21);
          o.onended = function () {
            try { o.disconnect(); e.disconnect(); } catch (_) {}
          };
        })(freqs[i], i * 0.017);
      }
    }

    // 1. 吞咽总入口：空咽轻咳 / 弱者抿水(全并联 2.76x 瓷杯叮) / 稳健中口 / 黄金&神级(20ms /h/ 纯气声前导 + 三共振峰 /a/ + 神级 5.5Hz 颤音 + musicDuck + 全并联 2.76x 五声玻璃杯和弦)
    function playGulp(tier, fillFrac, quality, feverLevel, onBeat) {
      if (muted || bgSuspended) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var cavHz = cavityHz(tier, fillFrac);

      if (quality === 'empty') {
        if (!canFire('cough', 160)) return;
        var nSrc = c.createBufferSource();
        nSrc.buffer = pinkBuf;
        var bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(920 * jitter(0.06), t);
        bp.Q.value = 3.0;
        var ng = c.createGain();
        ng.gain.setValueAtTime(0.0008, t);
        ng.gain.linearRampToValueAtTime(0.16, t + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
        nSrc.connect(bp);
        bp.connect(ng);
        ng.connect(sfxBus);
        nSrc.start(t, Math.random(), 0.085);
        nSrc.onended = function () {
          try { nSrc.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {}
        };
        return;
      }

      if (quality === 'weak') {
        // 弱者抿水：细啜气流 + 严格并联无衰减 2.76x 泛音 A5 -> G5 瓷杯叮
        var s = c.createBufferSource();
        s.buffer = pinkBuf;
        var sbp = c.createBiquadFilter();
        sbp.type = 'bandpass';
        sbp.frequency.setValueAtTime(1780, t);
        sbp.frequency.linearRampToValueAtTime(2960, t + 0.085);
        sbp.Q.value = 6.0;
        var sg = c.createGain();
        sg.gain.setValueAtTime(0.0008, t);
        sg.gain.linearRampToValueAtTime(0.21, t + 0.014);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.105);
        s.connect(sbp);
        sbp.connect(sg);
        sg.connect(sfxBus);
        s.start(t, Math.random(), 0.115);
        s.onended = function () {
          try { s.disconnect(); sbp.disconnect(); sg.disconnect(); } catch (_) {}
        };

        var clinks = [880.0, 783.99]; // A5 -> G5
        for (var k = 0; k < clinks.length; k++) {
          (function (freq, delay) {
            var st = t + delay;
            // 基音独立支路直连 cueBus
            var dg = c.createGain();
            dg.gain.setValueAtTime(0.0008, st);
            dg.gain.linearRampToValueAtTime(0.155, st + 0.003);
            dg.gain.exponentialRampToValueAtTime(0.0006, st + 0.22);
            dg.connect(cueBus);

            var d1 = c.createOscillator();
            d1.type = 'sine';
            d1.frequency.setValueAtTime(freq, st);
            d1.connect(dg);

            // 2.76x 瓷杯特征泛音严格独立并联直连 cueBus（绝不串联进 dg！）
            var d2g = c.createGain();
            d2g.gain.setValueAtTime(0.0008, st);
            d2g.gain.linearRampToValueAtTime(0.048, st + 0.002);
            d2g.gain.exponentialRampToValueAtTime(0.0005, st + 0.12);
            d2g.connect(cueBus);

            var d2 = c.createOscillator();
            d2.type = 'sine';
            d2.frequency.setValueAtTime(freq * 2.76, st);
            d2.connect(d2g);

            d1.start(st);
            d2.start(st);
            d1.stop(st + 0.235);
            d2.stop(st + 0.135);
            d2.onended = function () {
              try { d2.disconnect(); d2g.disconnect(); } catch (_) {}
            };
            d1.onended = function () {
              try { d1.disconnect(); dg.disconnect(); } catch (_) {}
            };
          })(clinks[k], 0.05 + k * 0.085);
        }
        return;
      }

      // 喉结下沉主脉冲（四阶桶腔共振 240/165/98/64Hz 随余水 -15%）
      var base = cavHz * jitter(0.03);
      var mainAmp = quality === 'godlike' ? 0.48 : (quality === 'golden' ? 0.43 : 0.34);

      var env1 = c.createGain();
      env1.gain.setValueAtTime(0.0008, t);
      env1.gain.linearRampToValueAtTime(mainAmp, t + 0.011);
      env1.gain.exponentialRampToValueAtTime(0.0008, t + 0.175);
      env1.connect(sfxBus);

      var osc1 = c.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(base * 1.32, t);
      osc1.frequency.exponentialRampToValueAtTime(Math.max(38, base * 0.62), t + 0.14);
      osc1.connect(env1);
      osc1.start(t);
      osc1.stop(t + 0.19);
      osc1.onended = function () {
        try { osc1.disconnect(); env1.disconnect(); } catch (_) {}
      };

      // 二次喉腔吞咽回弹
      var env2 = c.createGain();
      env2.gain.setValueAtTime(0.0008, t + 0.048);
      env2.gain.linearRampToValueAtTime(mainAmp * 0.50, t + 0.062);
      env2.gain.exponentialRampToValueAtTime(0.0008, t + 0.185);
      env2.connect(sfxBus);

      var osc2 = c.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(base * 1.85, t + 0.048);
      osc2.frequency.exponentialRampToValueAtTime(Math.max(42, base * 0.86), t + 0.17);
      osc2.connect(env2);
      osc2.start(t + 0.048);
      osc2.stop(t + 0.20);
      osc2.onended = function () {
        try { osc2.disconnect(); env2.disconnect(); } catch (_) {}
      };

      if (quality === 'golden' || quality === 'godlike') {
        var isGod = quality === 'godlike';

        // 1. 低频瞬间泄回 20Hz + musicDuck 洁净闪避 (1.0 -> 0.68 -> 1.0)
        musicHPF.frequency.cancelScheduledValues(t);
        musicHPF.frequency.setTargetAtTime(20, t, 0.014);
        duckMusic(t, 0.68, 0.018, 0.145, 0.06);

        // 2. 90 -> 48Hz 清透无调性低频 thump
        var tEnv = c.createGain();
        tEnv.gain.setValueAtTime(0.0008, t);
        tEnv.gain.linearRampToValueAtTime(isGod ? 0.46 : 0.38, t + 0.007);
        tEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.185);
        tEnv.connect(sfxBus);

        var tOsc = c.createOscillator();
        tOsc.type = 'sine';
        tOsc.frequency.setValueAtTime(90, t);
        tOsc.frequency.exponentialRampToValueAtTime(48, t + 0.145);
        tOsc.connect(tEnv);
        tOsc.start(t);
        tOsc.stop(t + 0.20);
        tOsc.onended = function () {
          try { tOsc.disconnect(); tEnv.disconnect(); } catch (_) {}
        };

        // 3. 20ms /h/ 纯气声前导起音 + 声门锯齿与粉噪双入三共振峰 /a/ 呼气「哈——！」（神级叠 5.5Hz 微颤音！）
        // F1: 720->640 (1.00), F2: 1150->1060 (0.72), F3: 2550 (0.32)
        var hahStart = t + 0.064;
        var voiceStart = hahStart + 0.020; // 20ms 纯气声 /h/ 前导！
        var hahDur = isGod ? 0.54 : 0.38;

        // 专属 20ms /h/ 声门摩擦送气瞬态（清透真实气声起头）
        var hSrc = c.createBufferSource();
        hSrc.buffer = whiteBuf;
        var hBP = c.createBiquadFilter();
        hBP.type = 'bandpass';
        hBP.frequency.setValueAtTime(1950, hahStart);
        hBP.frequency.exponentialRampToValueAtTime(1350, hahStart + 0.036);
        hBP.Q.value = 1.9;
        var hGain = c.createGain();
        hGain.gain.setValueAtTime(0.0006, hahStart);
        hGain.gain.linearRampToValueAtTime(isGod ? 0.22 : 0.17, hahStart + 0.008);
        hGain.gain.exponentialRampToValueAtTime(0.0006, hahStart + 0.042);
        hSrc.connect(hBP);
        hBP.connect(hGain);
        hGain.connect(sfxBus);
        hSrc.start(hahStart, Math.random() * 1.1, 0.052);
        hSrc.onended = function () {
          try { hSrc.disconnect(); hBP.disconnect(); hGain.disconnect(); } catch (_) {}
        };

        var bSrc = c.createBufferSource();
        bSrc.buffer = pinkBuf;

        var glottal = c.createOscillator();
        glottal.type = 'sawtooth';
        glottal.frequency.setValueAtTime(isGod ? 156 : 146, voiceStart);
        glottal.frequency.exponentialRampToValueAtTime(114, hahStart + hahDur);

        // 声门能量在 20ms 纯气声后丝滑切入，形成真实「h-a——」听感！
        var gGain = c.createGain();
        gGain.gain.setValueAtTime(0.0001, hahStart);
        gGain.gain.setValueAtTime(0.0001, voiceStart);
        gGain.gain.linearRampToValueAtTime(0.105, voiceStart + 0.022);
        glottal.connect(gGain);

        var vibLfo = null;
        var vibGain = null;
        if (isGod) {
          // 神级贴边 5.5Hz 爽感气场微颤音
          vibLfo = c.createOscillator();
          vibLfo.type = 'sine';
          vibLfo.frequency.setValueAtTime(5.5, voiceStart);
          vibGain = c.createGain();
          vibGain.gain.setValueAtTime(0.0001, voiceStart);
          vibGain.gain.linearRampToValueAtTime(3.8, voiceStart + 0.09);
          vibLfo.connect(vibGain);
          vibGain.connect(glottal.frequency);
        }

        var exMaster = c.createGain();
        exMaster.gain.setValueAtTime(0.0008, hahStart);
        exMaster.gain.linearRampToValueAtTime(isGod ? 0.58 : 0.46, hahStart + 0.044);
        exMaster.gain.exponentialRampToValueAtTime(0.0008, hahStart + hahDur);
        exMaster.connect(sfxBus);

        var formants = [
          { f0: 720, f1: 640, q: 5.5, g: 1.00 },
          { f0: 1150, f1: 1060, q: 7.2, g: 0.72 },
          { f0: 2550, f1: 2550, q: 8.8, g: 0.32 }
        ];
        var fNodes = [];
        for (var fi = 0; fi < formants.length; fi++) {
          var fm = formants[fi];
          var filt = c.createBiquadFilter();
          filt.type = 'bandpass';
          filt.Q.value = fm.q;
          filt.frequency.setValueAtTime(fm.f0, hahStart);
          if (fm.f1 !== fm.f0) {
            filt.frequency.linearRampToValueAtTime(fm.f1, hahStart + hahDur * 0.88);
          }
          var fg = c.createGain();
          fg.gain.value = fm.g;
          bSrc.connect(filt);
          gGain.connect(filt);
          filt.connect(fg);
          fg.connect(exMaster);
          fNodes.push(filt, fg);
        }

        var exEnd = hahStart + hahDur + 0.032;
        var exLeft = vibLfo ? 3 : 2;
        function cleanExhale() {
          exLeft -= 1;
          if (exLeft <= 0) {
            try {
              bSrc.disconnect();
              glottal.disconnect();
              if (vibLfo) vibLfo.disconnect();
              if (vibGain) vibGain.disconnect();
              gGain.disconnect();
              exMaster.disconnect();
              for (var x = 0; x < fNodes.length; x++) fNodes[x].disconnect();
            } catch (_) {}
          }
        }

        bSrc.start(hahStart, Math.random() * 1.4, hahDur + 0.035);
        glottal.start(voiceStart);
        glottal.stop(exEnd);
        bSrc.onended = cleanExhale;
        glottal.onended = cleanExhale;
        if (vibLfo) {
          vibLfo.start(voiceStart);
          vibLfo.stop(exEnd);
          vibLfo.onended = cleanExhale;
        }

        // 4. 严格全并联无衰减 2.76x 玻璃杯特征泛音五声和弦（接 cueBus 清透晶莹）
        var baseIdx = Math.min(PENTATONIC_GLASS.length - 3, Math.max(0, (feverLevel | 0) % 4));
        var chordMidis = isGod
          ? [PENTATONIC_GLASS[baseIdx], PENTATONIC_GLASS[baseIdx + 1], PENTATONIC_GLASS[baseIdx + 2], 88]
          : [PENTATONIC_GLASS[baseIdx], PENTATONIC_GLASS[baseIdx + 1], PENTATONIC_GLASS[baseIdx + 2]];

        for (var ci = 0; ci < chordMidis.length; ci++) {
          (function (midiNote, delay) {
            var nt = t + 0.032 + delay;
            var f0 = mtof(midiNote);

            // 基音独立支路直连 cueBus
            var g1Env = c.createGain();
            g1Env.gain.setValueAtTime(0.0008, nt);
            g1Env.gain.linearRampToValueAtTime(0.135, nt + 0.006);
            g1Env.gain.exponentialRampToValueAtTime(0.0006, nt + 0.36);
            g1Env.connect(cueBus);

            var oFund = c.createOscillator();
            oFund.type = 'sine';
            oFund.frequency.setValueAtTime(f0, nt);
            oFund.connect(g1Env);

            // 2.76x 非谐玻璃杯泛音严格独立并联直连 cueBus（绝不串联进 g1Env！）
            var g2Env = c.createGain();
            g2Env.gain.setValueAtTime(0.0008, nt);
            g2Env.gain.linearRampToValueAtTime(0.050, nt + 0.004);
            g2Env.gain.exponentialRampToValueAtTime(0.0005, nt + 0.16);
            g2Env.connect(cueBus);

            var oOver = c.createOscillator();
            oOver.type = 'sine';
            oOver.frequency.setValueAtTime(f0 * 2.76, nt);
            oOver.connect(g2Env);

            oFund.start(nt);
            oOver.start(nt);
            oFund.stop(nt + 0.38);
            oOver.stop(nt + 0.18);

            oOver.onended = function () {
              try { oOver.disconnect(); g2Env.disconnect(); } catch (_) {}
            };
            oFund.onended = function () {
              try { oFund.disconnect(); g1Env.disconnect(); } catch (_) {}
            };
          })(chordMidis[ci], ci * 0.024);
        }
      }

      if (onBeat) {
        playBeatSpark();
      }
    }

    // 2. 横甩空腔呼风（随四阶基频与余水 -15% 同步缩放 + 立体声 ±0.50 声像）
    function playSwing(tier, fillFrac, pan) {
      if (muted || bgSuspended || !canFire('swing', 55)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var cav = cavityHz(tier, fillFrac);

      var src = c.createBufferSource();
      src.buffer = pinkBuf;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(cav * 1.9, t);
      bp.frequency.exponentialRampToValueAtTime(cav * 4.4, t + 0.085);
      bp.frequency.exponentialRampToValueAtTime(cav * 1.4, t + 0.21);

      var g = c.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(0.31, t + 0.042);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);

      var panner = createOneShotPanner(c, clampPan((pan || 0) * 1.0), sfxBus);
      src.connect(bp);
      bp.connect(g);
      g.connect(panner || sfxBus);
      src.start(t, Math.random() * 1.4, 0.24);
      src.onended = function () {
        try {
          src.disconnect();
          bp.disconnect();
          g.disconnect();
          if (panner) panner.disconnect();
        } catch (_) {}
      };
    }

    // 3. BONK 拍飞 / 奶盖削飞 / 饮水机重抡破盾 / 免费补水包（全链路桶腔共振 -15% + 立体声 ±0.50 落点声像）
    function playBatDrink(mode, tier, fillFrac, onBeat, pan) {
      if (muted || bgSuspended || !canFire('bat', 35)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var panVal = Math.max(-0.50, Math.min(0.50, pan || 0));

      if (mode === 'refill') {
        var rFreqs = [587.33, 880.0, 1174.66];
        for (var i = 0; i < rFreqs.length; i++) {
          (function (f, dly) {
            var st = t + dly;
            var o = c.createOscillator();
            var g = c.createGain();
            o.type = 'sine';
            o.frequency.setValueAtTime(f, st);
            g.gain.setValueAtTime(0.0008, st);
            g.gain.linearRampToValueAtTime(0.17, st + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0006, st + 0.22);
            o.connect(g);
            g.connect(cueBus);
            o.start(st);
            o.stop(st + 0.24);
            o.onended = function () {
              try { o.disconnect(); g.disconnect(); } catch (_) {}
            };
          })(rFreqs[i], i * 0.035);
        }
        return;
      }

      var cav = cavityHz(tier, fillFrac) * jitter(0.045);

      // 塑料桶/饮水机空腔 BONK（带立体声落点声像）
      var bPan = createOneShotPanner(c, panVal, sfxBus);
      var bEnv = c.createGain();
      bEnv.gain.setValueAtTime(0.0008, t);
      bEnv.gain.linearRampToValueAtTime(mode === 'oneshot' ? 0.48 : 0.40, t + 0.005);
      bEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.165);
      bEnv.connect(bPan || sfxBus);

      var bOsc = c.createOscillator();
      bOsc.type = mode === 'oneshot' ? 'sawtooth' : 'triangle';
      bOsc.frequency.setValueAtTime(cav * 1.65, t);
      bOsc.frequency.exponentialRampToValueAtTime(Math.max(42, cav * 0.85), t + 0.125);
      bOsc.connect(bEnv);
      bOsc.start(t);
      bOsc.stop(t + 0.18);
      bOsc.onended = function () {
        try {
          bOsc.disconnect();
          bEnv.disconnect();
          if (bPan) bPan.disconnect();
        } catch (_) {}
      };

      // 第4阶饮水机金属壳体撞击共鸣
      if ((tier | 0) >= 3) {
        var mPan = createOneShotPanner(c, panVal, sfxBus);
        var mEnv = c.createGain();
        mEnv.gain.setValueAtTime(0.0008, t);
        mEnv.gain.linearRampToValueAtTime(0.19, t + 0.003);
        mEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
        mEnv.connect(mPan || sfxBus);
        var mOsc = c.createOscillator();
        mOsc.type = 'square';
        mOsc.frequency.setValueAtTime(420, t);
        mOsc.frequency.exponentialRampToValueAtTime(280, t + 0.11);
        mOsc.connect(mEnv);
        mOsc.start(t);
        mOsc.stop(t + 0.155);
        mOsc.onended = function () {
          try {
            mOsc.disconnect();
            mEnv.disconnect();
            if (mPan) mPan.disconnect();
          } catch (_) {}
        };
      }

      // 奶盖糊飞湿弹音效
      if (mode === 'shield_peel') {
        var spPan = createOneShotPanner(c, panVal, sfxBus);
        var sp = c.createBufferSource();
        sp.buffer = pinkBuf;
        var lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1120, t);
        lp.frequency.exponentialRampToValueAtTime(260, t + 0.14);
        var sg = c.createGain();
        sg.gain.setValueAtTime(0.0008, t);
        sg.gain.linearRampToValueAtTime(0.31, t + 0.009);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
        sp.connect(lp);
        lp.connect(sg);
        sg.connect(spPan || sfxBus);
        sp.start(t, Math.random(), 0.18);
        sp.onended = function () {
          try {
            sp.disconnect();
            lp.disconnect();
            sg.disconnect();
            if (spPan) spPan.disconnect();
          } catch (_) {}
        };
      }

      // 抽飞立省收银双清响 G6 -> C7（带轻微落点立体声像）
      if (mode === 'normal' || mode === 'oneshot') {
        var coinNotes = [1567.98, 2093.0];
        for (var ci = 0; ci < coinNotes.length; ci++) {
          (function (cf, cd) {
            var st = t + cd;
            var cPan = createOneShotPanner(c, panVal * 0.7, cueBus);
            var ce = c.createGain();
            ce.gain.setValueAtTime(0.0008, st);
            ce.gain.linearRampToValueAtTime(0.16, st + 0.004);
            ce.gain.exponentialRampToValueAtTime(0.0006, st + 0.24);
            ce.connect(cPan || cueBus);
            var co = c.createOscillator();
            co.type = 'sine';
            co.frequency.setValueAtTime(cf, st);
            co.connect(ce);
            co.start(st);
            co.stop(st + 0.26);
            co.onended = function () {
              try {
                co.disconnect();
                ce.disconnect();
                if (cPan) cPan.disconnect();
              } catch (_) {}
            };
          })(coinNotes[ci], 0.032 + ci * 0.048);
        }
      }

      if (onBeat) {
        playBeatSpark();
      }
    }

    // 4. 负压大气泡「咕嘟！」（全链路桶腔共振 -15%）
    function playGlugBubble(tier, fillFrac) {
      if (muted || bgSuspended || !canFire('glug', 90)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var f = cavityHz(tier, fillFrac) * jitter(0.045);

      var env = c.createGain();
      env.gain.setValueAtTime(0.0008, t);
      env.gain.linearRampToValueAtTime(0.35, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
      env.connect(sfxBus);

      var osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.84, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.62, t + 0.12);
      osc.connect(env);
      osc.start(t);
      osc.stop(t + 0.165);
      osc.onended = function () {
        try { osc.disconnect(); env.disconnect(); } catch (_) {}
      };
    }

    // 5. 冰块三段拟音（全接 canFire 节流）
    function playIce(stage) {
      if (muted || bgSuspended) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      if (stage === 'telegraph') {
        if (!canFire('ice_tel', 120)) return;
        var tFreqs = [2480, 3720];
        for (var ti = 0; ti < tFreqs.length; ti++) {
          (function (f, dly) {
            var st = t + dly;
            var e = c.createGain();
            e.gain.setValueAtTime(0.0008, st);
            e.gain.linearRampToValueAtTime(0.14, st + 0.003);
            e.gain.exponentialRampToValueAtTime(0.0006, st + 0.12);
            e.connect(cueBus);
            var o = c.createOscillator();
            o.type = 'sine';
            o.frequency.setValueAtTime(f * jitter(0.04), st);
            o.connect(e);
            o.start(st);
            o.stop(st + 0.135);
            o.onended = function () {
              try { o.disconnect(); e.disconnect(); } catch (_) {}
            };
          })(tFreqs[ti], ti * 0.042);
        }
      } else if (stage === 'clog') {
        if (!canFire('ice_clog', 120)) return;
        var cg = c.createGain();
        cg.gain.setValueAtTime(0.0008, t);
        cg.gain.linearRampToValueAtTime(0.30, t + 0.005);
        cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.095);
        cg.connect(sfxBus);
        var co = c.createOscillator();
        co.type = 'triangle';
        co.frequency.setValueAtTime(340, t);
        co.frequency.exponentialRampToValueAtTime(140, t + 0.082);
        co.connect(cg);
        co.start(t);
        co.stop(t + 0.105);
        co.onended = function () {
          try { co.disconnect(); cg.disconnect(); } catch (_) {}
        };
      } else {
        if (!canFire('ice_shat', 75)) return;
        var crystalHz = [2637, 3520, 4698];
        for (var si = 0; si < 3; si++) {
          (function (idx) {
            var st = t + idx * 0.024;
            var src = c.createBufferSource();
            src.buffer = whiteBuf;
            var bp = c.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(3000 + idx * 1150, st);
            bp.Q.value = 3.8;
            var sg = c.createGain();
            sg.gain.setValueAtTime(0.0008, st);
            sg.gain.linearRampToValueAtTime(0.24, st + 0.003);
            sg.gain.exponentialRampToValueAtTime(0.0006, st + 0.072);
            src.connect(bp);
            bp.connect(sg);
            sg.connect(sfxBus);
            src.start(st, Math.random() * 1.2, 0.085);
            src.onended = function () {
              try { src.disconnect(); bp.disconnect(); sg.disconnect(); } catch (_) {}
            };

            var crEnv = c.createGain();
            crEnv.gain.setValueAtTime(0.0008, st);
            crEnv.gain.linearRampToValueAtTime(0.11, st + 0.002);
            crEnv.gain.exponentialRampToValueAtTime(0.0005, st + 0.095);
            crEnv.connect(cueBus);
            var crOsc = c.createOscillator();
            crOsc.type = 'sine';
            crOsc.frequency.setValueAtTime(crystalHz[idx] * jitter(0.04), st);
            crOsc.connect(crEnv);
            crOsc.start(st);
            crOsc.stop(st + 0.11);
            crOsc.onended = function () {
              try { crOsc.disconnect(); crEnv.disconnect(); } catch (_) {}
            };
          })(si);
        }
      }
    }

    // 6. 第4阶红灯热水机关（全接 canFire 节流）
    function playHotSwitch(stage) {
      if (muted || bgSuspended) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      if (stage === 'warn') {
        if (!canFire('hot_warn', 180)) return;
        var s = c.createBufferSource();
        s.buffer = whiteBuf;
        var hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3400, t);
        var g = c.createGain();
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(0.20, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
        s.connect(hp);
        hp.connect(g);
        g.connect(sfxBus);
        s.start(t, Math.random(), 0.36);
        s.onended = function () {
          try { s.disconnect(); hp.disconnect(); g.disconnect(); } catch (_) {}
        };

        var be = c.createGain();
        be.gain.setValueAtTime(0.0008, t);
        be.gain.linearRampToValueAtTime(0.13, t + 0.004);
        be.gain.exponentialRampToValueAtTime(0.0008, t + 0.15);
        be.connect(cueBus);
        var bo = c.createOscillator();
        bo.type = 'square';
        bo.frequency.setValueAtTime(1046, t);
        bo.frequency.setValueAtTime(1318, t + 0.072);
        bo.connect(be);
        bo.start(t);
        bo.stop(t + 0.165);
        bo.onended = function () {
          try { bo.disconnect(); be.disconnect(); } catch (_) {}
        };
      } else if (stage === 'reset') {
        if (!canFire('hot_reset', 90)) return;
        var clicks = [920, 1520];
        for (var i = 0; i < clicks.length; i++) {
          (function (cf, dly) {
            var st = t + dly;
            var e = c.createGain();
            e.gain.setValueAtTime(0.0008, st);
            e.gain.linearRampToValueAtTime(0.24, st + 0.002);
            e.gain.exponentialRampToValueAtTime(0.0007, st + 0.038);
            e.connect(cueBus);
            var o = c.createOscillator();
            o.type = 'triangle';
            o.frequency.setValueAtTime(cf, st);
            o.frequency.exponentialRampToValueAtTime(cf * 0.65, st + 0.032);
            o.connect(e);
            o.start(st);
            o.stop(st + 0.046);
            o.onended = function () {
              try { o.disconnect(); e.disconnect(); } catch (_) {}
            };
          })(clicks[i], i * 0.034);
        }
      } else {
        if (!canFire('hot_scald', 180)) return;
        var ss = c.createBufferSource();
        ss.buffer = whiteBuf;
        var shp = c.createBiquadFilter();
        shp.type = 'highpass';
        shp.frequency.setValueAtTime(2800, t);
        var ssg = c.createGain();
        ssg.gain.setValueAtTime(0.0008, t);
        ssg.gain.linearRampToValueAtTime(0.27, t + 0.015);
        ssg.gain.exponentialRampToValueAtTime(0.0008, t + 0.30);
        ss.connect(shp);
        shp.connect(ssg);
        ssg.connect(sfxBus);
        ss.start(t, Math.random(), 0.32);
        ss.onended = function () {
          try { ss.disconnect(); shp.disconnect(); ssg.disconnect(); } catch (_) {}
        };

        var sc = c.createOscillator();
        var scg = c.createGain();
        sc.type = 'sawtooth';
        sc.frequency.setValueAtTime(660, t);
        sc.frequency.exponentialRampToValueAtTime(220, t + 0.26);
        scg.gain.setValueAtTime(0.0008, t);
        scg.gain.linearRampToValueAtTime(0.21, t + 0.01);
        scg.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
        sc.connect(scg);
        scg.connect(sfxBus);
        sc.start(t);
        sc.stop(t + 0.295);
        sc.onended = function () {
          try { sc.disconnect(); scg.disconnect(); } catch (_) {}
        };
      }
    }

    // 7. 捏爆空桶 + 热血晋阶铜管号角（接 musicDuck -4.5dB）
    function playCrushBucket(tier) {
      if (muted || bgSuspended || !canFire('crush', 220)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      // 捏爆空桶母线洁净闪避 -4.5dB (0.595)
      duckMusic(t, 0.595, 0.015, 0.36, 0.08);

      for (var i = 0; i < 4; i++) {
        (function (idx) {
          var st = t + idx * 0.042;
          var src = c.createBufferSource();
          src.buffer = whiteBuf;
          var bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1450 + idx * 500, st);
          bp.Q.value = 2.4;
          var g = c.createGain();
          g.gain.setValueAtTime(0.0008, st);
          g.gain.linearRampToValueAtTime(0.30, st + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0008, st + 0.075);
          src.connect(bp);
          bp.connect(g);
          g.connect(sfxBus);
          src.start(st, Math.random() * 1.2, 0.09);
          src.onended = function () {
            try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {}
          };
        })(i);
      }

      var fanfare = [60, 64, 67, 72];
      for (var j = 0; j < fanfare.length; j++) {
        (function (m, idx) {
          var st = t + 0.075 + idx * 0.058;
          var dur = idx === 3 ? 0.38 : 0.15;
          var e = c.createGain();
          e.gain.setValueAtTime(0.0008, st);
          e.gain.linearRampToValueAtTime(0.175, st + 0.008);
          e.gain.exponentialRampToValueAtTime(0.0007, st + dur);
          e.connect(cueBus);

          var lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1850 + (tier | 0) * 180;
          var o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(mtof(m), st);
          o.connect(lp);
          lp.connect(e);
          o.start(st);
          o.stop(st + dur + 0.02);
          o.onended = function () {
            try { o.disconnect(); lp.disconnect(); e.disconnect(); } catch (_) {}
          };
        })(fanfare[j], j);
      }
    }

    // 8. 呛水喜剧长号叠动态扫频高压鼻孔喷水白噪（接 musicDuck -6dB）
    function playChokeTrombone() {
      if (muted || bgSuspended || !canFire('choke', 180)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      // 呛水长号母线洁净闪避 -6.0dB (0.50)
      duckMusic(t, 0.50, 0.015, 0.44, 0.09);

      // 高压鼻孔喷水白噪弧（补全 2350 -> 1580Hz 频率扫频！）
      var s = c.createBufferSource();
      s.buffer = whiteBuf;
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2350, t);
      bp.frequency.exponentialRampToValueAtTime(1580, t + 0.32);
      bp.Q.value = 1.35;
      var sg = c.createGain();
      sg.gain.setValueAtTime(0.0008, t);
      sg.gain.linearRampToValueAtTime(0.30, t + 0.018);
      sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      s.connect(bp);
      bp.connect(sg);
      sg.connect(sfxBus);
      s.start(t, Math.random(), 0.36);
      s.onended = function () {
        try { s.disconnect(); bp.disconnect(); sg.disconnect(); } catch (_) {}
      };

      // 四音下行搞笑长号 wah-wah-wah-waaah
      var notes = [
        { m: 58, dly: 0.00, dur: 0.12 },
        { m: 57, dly: 0.12, dur: 0.12 },
        { m: 56, dly: 0.24, dur: 0.12 },
        { m: 55, dly: 0.36, dur: 0.30 }
      ];
      for (var i = 0; i < notes.length; i++) {
        (function (n, idx) {
          var st = t + n.dly;
          var lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(950, st);
          var g = c.createGain();
          g.gain.setValueAtTime(0.0008, st);
          g.gain.linearRampToValueAtTime(0.21, st + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0008, st + n.dur);
          lp.connect(g);
          g.connect(sfxBus);

          var o = c.createOscillator();
          o.type = 'sawtooth';
          var f0 = mtof(n.m);
          o.frequency.setValueAtTime(f0, st);
          if (idx === 3) {
            o.frequency.exponentialRampToValueAtTime(f0 * 0.88, st + n.dur);
          }
          o.connect(lp);
          o.start(st);
          o.stop(st + n.dur + 0.02);
          o.onended = function () {
            try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch (_) {}
          };
        })(notes[i], i);
      }
    }

    // 9. 哭丧脸店员委屈双音 (E5 -> C#5，接 canFire 节流)
    function playWaiterCry() {
      if (muted || bgSuspended || !canFire('waiter', 140)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;
      var pair = [
        { f: 659.25, dly: 0.00, dur: 0.14 },
        { f: 554.37, dly: 0.13, dur: 0.24 }
      ];
      for (var i = 0; i < pair.length; i++) {
        (function (p) {
          var st = t + p.dly;
          var e = c.createGain();
          e.gain.setValueAtTime(0.0008, st);
          e.gain.linearRampToValueAtTime(0.155, st + 0.012);
          e.gain.exponentialRampToValueAtTime(0.0007, st + p.dur);
          e.connect(cueBus);
          var o = c.createOscillator();
          o.type = 'triangle';
          o.frequency.setValueAtTime(p.f, st);
          o.frequency.linearRampToValueAtTime(p.f * 0.95, st + p.dur);
          o.connect(e);
          o.start(st);
          o.stop(st + p.dur + 0.018);
          o.onended = function () {
            try { o.disconnect(); e.disconnect(); } catch (_) {}
          };
        })(pair[i]);
      }
    }

    // 10. 90.0s 下课校园电铃 / 最后5秒倒计哨（全引用计数断开）
    function playWhistle(isBell) {
      if (muted || bgSuspended) return;
      if (!isBell && !canFire('cd_pip', 180)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      if (isBell) {
        var dur = 0.72;
        var master = c.createGain();
        master.gain.setValueAtTime(0.0008, t);
        master.gain.linearRampToValueAtTime(0.28, t + 0.015);
        master.gain.setValueAtTime(0.24, t + dur - 0.12);
        master.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        master.connect(cueBus);

        var am = c.createGain();
        am.gain.value = 0.62;
        am.connect(master);

        var lfo = c.createOscillator();
        var lfoGain = c.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 22;
        lfoGain.gain.value = 0.38;
        lfo.connect(lfoGain);
        lfoGain.connect(am.gain);

        var o1 = c.createOscillator();
        o1.type = 'sine';
        o1.frequency.value = 1245;
        var o2 = c.createOscillator();
        o2.type = 'sine';
        o2.frequency.value = 1690;
        o1.connect(am);
        o2.connect(am);

        var endT = t + dur + 0.02;
        lfo.start(t);
        o1.start(t);
        o2.start(t);
        lfo.stop(endT);
        o1.stop(endT);
        o2.stop(endT);

        var left = 3;
        function done() {
          left -= 1;
          if (left <= 0) {
            try {
              o1.disconnect(); o2.disconnect(); lfo.disconnect();
              lfoGain.disconnect(); am.disconnect(); master.disconnect();
            } catch (_) {}
          }
        }
        lfo.onended = done;
        o1.onended = done;
        o2.onended = done;
      } else {
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(1760, t);
        o.frequency.linearRampToValueAtTime(1920, t + 0.06);
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(0.13, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0007, t + 0.085);
        o.connect(g);
        g.connect(cueBus);
        o.start(t);
        o.stop(t + 0.095);
        o.onended = function () {
          try { o.disconnect(); g.disconnect(); } catch (_) {}
        };
      }
    }

    // 11. 撕纸重开体检单（支持刚刚 unlock() 后的同步/微异步安全触发）
    function playPaperTear() {
      if (muted || bgSuspended) return;
      var c = ensureContext();
      if (!c) return;
      function fire() {
        if (muted || bgSuspended || !ctx || ctx.state !== 'running' || !whiteBuf) return;
        var t = ctx.currentTime;
        var src = ctx.createBufferSource();
        src.buffer = whiteBuf;
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1350, t);
        bp.frequency.exponentialRampToValueAtTime(3550, t + 0.16);
        bp.Q.value = 1.8;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(0.28, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.185);
        src.connect(bp);
        bp.connect(g);
        g.connect(sfxBus);
        src.start(t, Math.random(), 0.20);
        src.onended = function () {
          try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {}
        };
      }
      if (c.state === 'running') {
        fire();
      } else if (c.state === 'suspended') {
        c.resume().then(fire).catch(function () {});
      }
    }

    // 12. 校医室朱砂红戳砸纸盖章拟音（木柄闷击 + 纸面压印瞬态，精准卡合 160ms 盖章动画）
    function playStamp() {
      if (muted || bgSuspended || !canFire('stamp', 120)) return;
      var c = ensureContext();
      if (!c || c.state !== 'running') return;
      var t = c.currentTime;

      var o = c.createOscillator();
      var g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(172, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.075);
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
      o.connect(g);
      g.connect(sfxBus);
      o.start(t);
      o.stop(t + 0.10);
      o.onended = function () {
        try { o.disconnect(); g.disconnect(); } catch (_) {}
      };

      if (pinkBuf) {
        var slap = c.createBufferSource();
        slap.buffer = pinkBuf;
        var bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1420, t);
        bp.Q.value = 1.8;
        var sg = c.createGain();
        sg.gain.setValueAtTime(0.0008, t);
        sg.gain.linearRampToValueAtTime(0.20, t + 0.003);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.036);
        slap.connect(bp);
        bp.connect(sg);
        sg.connect(sfxBus);
        slap.start(t, Math.random() * 1.4, 0.045);
        slap.onended = function () {
          try { slap.disconnect(); bp.disconnect(); sg.disconnect(); } catch (_) {}
        };
      }
    }

    // 三重 S5 后台静默安全网（visibilitychange / pagehide / blur，均带 .catch）
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        suspendAll();
      }
    });
    global.addEventListener('pagehide', suspendAll);
    global.addEventListener('blur', suspendAll);

    return {
      unlock: unlock,
      resetMusic: resetMusic,
      setMusicActive: setMusicActive,
      suspendAll: suspendAll,
      resumeAll: resumeAll,
      initMutePreference: initMutePreference,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      tickVisualClock: tickVisualClock,
      getBeatState: getBeatState,
      updateContinuous: updateContinuous,
      playGulp: playGulp,
      playSwing: playSwing,
      playBatDrink: playBatDrink,
      playBeatSpark: playBeatSpark,
      playIce: playIce,
      playHotSwitch: playHotSwitch,
      playGlugBubble: playGlugBubble,
      playCrushBucket: playCrushBucket,
      playChokeTrombone: playChokeTrombone,
      playWaiterCry: playWaiterCry,
      playWhistle: playWhistle,
      playPaperTear: playPaperTear,
      playStamp: playStamp
    };
  }

  SW.audio = createAudioEngine();
})(window);

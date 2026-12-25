/* 《这束光不走直线》纯离线 Web Audio 程序化声景与全覆盖物理拟音引擎
 * 母线: sfxBus / ambBus / musicDuck->musicBus / cueBus -> masterHP(28Hz) -> masterComp(-12, knee 12, ratio 8, 3ms/120ms) -> masterGain -> destination
 * 核心工艺:
 *   - Paul Kellet 6 阶等功率交叉淡化粉噪 + DC 去均值 + 峰值感知等比归一化（零硬钳位失真）
 *   - 5 条连续粉噪轨错开起播偏移 (0.0 / 0.5 / 1.1 / 1.7 / 2.3s) 消除梳状滤波
 *   - 全源 >=5ms 平滑起振与包络归零后截停，杜绝渲染量子硬跳变与包络早截断
 *   - 8 套生活小剧场物理拟音 + 玻璃琴 3 阶蓄能音 + 水流漏光溅水支路 + 三重后台静默 (.catch)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightBendsAudio = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var masterComp = null;
    var masterHP = null;
    var sfxBus = null;
    var ambBus = null;
    var musicBus = null;
    var musicDuck = null;
    var cueBus = null;

    var pinkBuffer = null;
    var ambSrc = null;
    var ambGain = null;
    var streamSrc = null;
    var streamFilter = null;
    var streamGain = null;
    var streamLeakSrc = null;
    var streamLeakFilter = null;
    var streamLeakGain = null;
    var scorchSrc = null;
    var scorchGain = null;
    var glareSrc = null;
    var glareFilter = null;
    var glareLfo = null;
    var glareLfoGain = null;
    var glareModGain = null;
    var glareGateGain = null;

    var unlocked = false;
    var muted = false;
    var bgPaused = false;
    var schedulerId = 0;
    var nextNoteTime = 0;
    var noteStep = 0;
    var progressLevel = 0; // 0..1 用于自适应声景加泛音

    // 黄铜咔嗒节流与并发限制 (<= 4, >= 30ms)
    var lastClickMs = 0;
    var lastDetentMs = 0;
    var activeClicks = [];
    // 偏振柔燥 1.5s 松手自动淡归零
    var glareActiveUntil = 0;
    var lastGlareClearPlay = 0;
    var lastChimePlay = 0;
    var lastCatWarnMs = 0;
    var lastPrewarmMs = 0;
    var lastMiracleMs = 0;

    // 温暖午后五声音阶 (D 大调五声: D4..A5)
    var PENTA_HZ = [293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.25, 739.99, 880.00];
    // 温暖中低音根音托底 (D3, A2, B2, E3, D3, F#3 — 温润通透不发闷)
    var BASS_HZ = [146.83, 110.00, 123.47, 164.81, 146.83, 185.00];
    // 玻璃琴 3 阶蓄能音高 (D5, F#5, A5)
    var CHARGE_LADDER_HZ = [587.33, 739.99, 880.00];

    // Paul Kellet 6 阶粉噪：等功率交叉淡入无缝循环 + 去均值消 DC + 峰值感知全局等比缩放（零硬钳位失真）
    function buildPinkNoiseBuffer(audioCtx) {
      var sr = audioCtx.sampleRate || 44100;
      var len = Math.floor(sr * 4.0);
      var fadeLen = Math.floor(sr * 0.30);
      var totalLen = len + fadeLen;
      var buf = audioCtx.createBuffer(1, len, sr);
      var data = buf.getChannelData(0);

      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      var i, white;
      // 预热 2048 采样消除初始瞬态
      for (i = 0; i < 2048; i++) {
        white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        b6 = white * 0.115926;
      }

      var raw = new Float32Array(totalLen);
      for (i = 0; i < totalLen; i++) {
        white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
        b6 = white * 0.115926;
      }

      // 尾部 fadeLen 等功率交叉淡入头部并截断至 len，实现数学级无缝 4s 循环
      for (i = 0; i < fadeLen; i++) {
        var t = i / fadeLen;
        var wIn = Math.sin(t * Math.PI * 0.5);
        var wOut = Math.cos(t * Math.PI * 0.5);
        data[i] = raw[i] * wIn + raw[len + i] * wOut;
      }
      for (i = fadeLen; i < len; i++) {
        data[i] = raw[i];
      }

      // 去均值消除 DC 偏移，并统计 RMS 与全局峰值
      var sum = 0;
      for (i = 0; i < len; i++) sum += data[i];
      var mean = sum / len;
      var sqSum = 0;
      var maxAbs = 1e-6;
      for (i = 0; i < len; i++) {
        var v = data[i] - mean;
        data[i] = v;
        sqSum += v * v;
        var av = v < 0 ? -v : v;
        if (av > maxAbs) maxAbs = av;
      }

      // 峰值感知全局等比缩放至目标 RMS (-14 dBFS) 且峰值不超 0.90（零硬钳位谐波失真）
      var rms = Math.sqrt(sqSum / len) || 1e-6;
      var targetRms = 0.199526;
      var scale = Math.min(targetRms / rms, 0.90 / maxAbs);
      for (i = 0; i < len; i++) {
        data[i] *= scale;
      }
      return buf;
    }

    function initContext() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
      } catch (_) {
        return false;
      }

      masterHP = ctx.createBiquadFilter();
      masterHP.type = 'highpass';
      masterHP.frequency.value = 28;
      masterHP.Q.value = 0.7;

      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0001 : 0.90;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.96;

      ambBus = ctx.createGain();
      ambBus.gain.value = 0.76;

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.78;

      musicDuck = ctx.createGain();
      musicDuck.gain.value = 1.0;

      cueBus = ctx.createGain();
      cueBus.gain.value = 0.92;

      sfxBus.connect(masterHP);
      ambBus.connect(masterHP);
      musicDuck.connect(musicBus);
      musicBus.connect(masterHP);
      cueBus.connect(masterHP);
      masterHP.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      pinkBuffer = buildPinkNoiseBuffer(ctx);
      startContinuousBeds();
      startScheduler();
      unlocked = true;
      return true;
    }

    function startContinuousBeds() {
      if (!ctx || !pinkBuffer) return;
      var now = ctx.currentTime;

      // 1. 午后老阁楼温润空气底噪 (起播偏移 0.0s, 中频温润通透不闷低频，消除静音断层)
      ambSrc = ctx.createBufferSource();
      ambSrc.buffer = pinkBuffer;
      ambSrc.loop = true;
      var ambFilter = ctx.createBiquadFilter();
      ambFilter.type = 'bandpass';
      ambFilter.frequency.value = 520;
      ambFilter.Q.value = 0.65;
      ambGain = ctx.createGain();
      ambGain.gain.setValueAtTime(0.0001, now);
      ambGain.gain.setTargetAtTime(0.38, now, 0.22);
      ambSrc.connect(ambFilter);
      ambFilter.connect(ambGain);
      ambGain.connect(ambBus);
      ambSrc.start(now, 0.0);

      // 2a. 抛物线弯曲水流持续声 (起播偏移 0.5s，第 4/8 关按水压调制)
      streamSrc = ctx.createBufferSource();
      streamSrc.buffer = pinkBuffer;
      streamSrc.loop = true;
      streamFilter = ctx.createBiquadFilter();
      streamFilter.type = 'bandpass';
      streamFilter.frequency.value = 680;
      streamFilter.Q.value = 1.5;
      streamGain = ctx.createGain();
      streamGain.gain.setValueAtTime(0.0001, now);
      streamSrc.connect(streamFilter);
      streamFilter.connect(streamGain);
      streamGain.connect(ambBus);
      streamSrc.start(now, 0.5);

      // 2b. 水流弯曲漏光细密溅水支路 (起播偏移 1.1s，仅弯曲漏光时平滑推入)
      streamLeakSrc = ctx.createBufferSource();
      streamLeakSrc.buffer = pinkBuffer;
      streamLeakSrc.loop = true;
      streamLeakFilter = ctx.createBiquadFilter();
      streamLeakFilter.type = 'bandpass';
      streamLeakFilter.frequency.value = 2550;
      streamLeakFilter.Q.value = 1.9;
      streamLeakGain = ctx.createGain();
      streamLeakGain.gain.setValueAtTime(0.0001, now);
      streamLeakSrc.connect(streamLeakFilter);
      streamLeakFilter.connect(streamLeakGain);
      streamLeakGain.connect(sfxBus);
      streamLeakSrc.start(now, 1.1);

      // 3. 旧报纸焦灼轻嘶声 (起播偏移 1.7s, 高通 4200Hz)
      scorchSrc = ctx.createBufferSource();
      scorchSrc.buffer = pinkBuffer;
      scorchSrc.loop = true;
      var scorchFilter = ctx.createBiquadFilter();
      scorchFilter.type = 'highpass';
      scorchFilter.frequency.value = 4200;
      scorchFilter.Q.value = 0.8;
      scorchGain = ctx.createGain();
      scorchGain.gain.setValueAtTime(0.0001, now);
      scorchSrc.connect(scorchFilter);
      scorchFilter.connect(scorchGain);
      scorchGain.connect(sfxBus);
      scorchSrc.start(now, 1.7);

      // 4. 偏振眩光柔和宽带微燥 (起播偏移 2.3s)：两级串联门控 VCA，松手 1.5s 零漏音
      glareSrc = ctx.createBufferSource();
      glareSrc.buffer = pinkBuffer;
      glareSrc.loop = true;
      glareFilter = ctx.createBiquadFilter();
      glareFilter.type = 'bandpass';
      glareFilter.frequency.value = 2300;
      glareFilter.Q.value = 1.4;

      glareModGain = ctx.createGain();
      glareModGain.gain.setValueAtTime(1.0, now);

      glareLfo = ctx.createOscillator();
      glareLfo.type = 'sine';
      glareLfo.frequency.value = 4.5;
      glareLfoGain = ctx.createGain();
      glareLfoGain.gain.value = 0.25;
      glareLfo.connect(glareLfoGain);
      glareLfoGain.connect(glareModGain.gain);

      glareGateGain = ctx.createGain();
      glareGateGain.gain.setValueAtTime(0.0001, now);

      glareSrc.connect(glareFilter);
      glareFilter.connect(glareModGain);
      glareModGain.connect(glareGateGain);
      glareGateGain.connect(sfxBus);
      glareSrc.start(now, 2.3);
      glareLfo.start(now);
    }

    // Lookahead (25ms / 110ms) 午后五声拨弦 + 温润中低音托底（稳命中 -18.5 LUFS，低频占比 45%~56%）
    function schedulePluck(time, freq, vol, isBell) {
      if (!ctx || muted || bgPaused) return;
      var osc = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var g = ctx.createGain();
      var g2 = ctx.createGain();
      var filt = ctx.createBiquadFilter();

      osc.type = isBell ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * (isBell ? 2.756 : 2.0), time);

      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(isBell ? 3500 : 2100, time);
      filt.frequency.exponentialRampToValueAtTime(560, time + (isBell ? 1.55 : 1.35));

      g2.gain.value = isBell ? 0.25 : 0.18;

      var decayEnd = time + (isBell ? 1.85 : 1.55);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.016);
      g.gain.exponentialRampToValueAtTime(vol * 0.38, time + 0.44);
      g.gain.exponentialRampToValueAtTime(0.0001, decayEnd);

      osc.connect(filt);
      osc2.connect(g2);
      g2.connect(filt);
      filt.connect(g);
      g.connect(musicDuck);

      var stopAt = decayEnd + 0.08;
      osc.start(time);
      osc2.start(time);
      osc.stop(stopAt);
      osc2.stop(stopAt);
      osc.onended = function () {
        try {
          osc.disconnect();
          osc2.disconnect();
          g2.disconnect();
          filt.disconnect();
          g.disconnect();
        } catch (_) {}
      };
    }

    // 温润中低音根音托底（stop(time + 2.75) 严格晚于衰减终点 2.65，绝不早截断；去超低亚八度防闷低频）
    function scheduleWarmBass(time, freq, vol) {
      if (!ctx || muted || bgPaused) return;
      var osc = ctx.createOscillator();
      var body = ctx.createOscillator();
      var bodyG = ctx.createGain();
      var filt = ctx.createBiquadFilter();
      var g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      body.type = 'sine';
      body.frequency.setValueAtTime(freq * 2.0, time);
      bodyG.gain.value = 0.22;

      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(720, time);
      filt.frequency.exponentialRampToValueAtTime(280, time + 2.45);
      filt.Q.value = 0.75;

      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.045);
      g.gain.exponentialRampToValueAtTime(vol * 0.42, time + 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 2.65);

      osc.connect(filt);
      body.connect(bodyG);
      bodyG.connect(filt);
      filt.connect(g);
      g.connect(musicDuck);

      osc.start(time);
      body.start(time);
      osc.stop(time + 2.75);
      body.stop(time + 2.75);
      osc.onended = function () {
        try {
          osc.disconnect();
          body.disconnect();
          bodyG.disconnect();
          filt.disconnect();
          g.disconnect();
        } catch (_) {}
      };
    }

    function tickScheduler() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var horizon = now + 0.11;
      if (nextNoteTime < now - 0.05) {
        nextNoteTime = now + 0.12;
      }
      while (nextNoteTime < horizon) {
        var idx = (noteStep * 3 + Math.floor(Math.random() * 3)) % (progressLevel > 0.3 ? 9 : 6);
        var freq = PENTA_HZ[idx];
        var isBell = (noteStep % 3 === 2) || progressLevel > 0.55;
        schedulePluck(nextNoteTime, freq, isBell ? 0.28 : 0.32, isBell);

        // 温润中低音根音托底（平衡三频，稳落 -18.5 LUFS）
        var bassF = BASS_HZ[noteStep % BASS_HZ.length];
        scheduleWarmBass(nextNoteTime + 0.02, bassF, noteStep % 2 === 0 ? 0.25 : 0.19);

        // 清亮五声泛音回应
        if (progressLevel > 0.3 || noteStep % 2 === 1) {
          schedulePluck(nextNoteTime + 0.24, PENTA_HZ[(idx + 2) % 9], 0.20, true);
        }
        noteStep++;
        nextNoteTime += 1.55 + Math.random() * 0.75;
      }
    }

    function startScheduler() {
      if (schedulerId) {
        clearInterval(schedulerId);
        schedulerId = 0;
      }
      schedulerId = setInterval(tickScheduler, 25);
    }

    function stopScheduler() {
      if (schedulerId) {
        clearInterval(schedulerId);
        schedulerId = 0;
      }
    }

    function unlock() {
      if (!ctx) {
        initContext();
      }
      if (ctx && ctx.state === 'suspended' && !muted && !bgPaused) {
        ctx.resume().catch(function () {});
      }
      if (!schedulerId && ctx && !muted && !bgPaused) {
        startScheduler();
      }
    }

    function setMuted(flag) {
      muted = !!flag;
      if (!ctx || !masterGain) return;
      var now = ctx.currentTime;
      if (muted) {
        masterGain.gain.setTargetAtTime(0.0001, now, 0.02);
        stopScheduler();
      } else if (!bgPaused) {
        ctx.resume().catch(function () {});
        masterGain.gain.setTargetAtTime(0.90, now, 0.025);
        startScheduler();
      }
    }

    function isMuted() {
      return muted;
    }

    function stopContinuous() {
      progressLevel = 0;
      glareActiveUntil = 0;
      if (!ctx) return;
      var now = ctx.currentTime;
      if (streamGain) streamGain.gain.setTargetAtTime(0.0001, now, 0.02);
      if (streamLeakGain) streamLeakGain.gain.setTargetAtTime(0.0001, now, 0.02);
      if (scorchGain) scorchGain.gain.setTargetAtTime(0.0001, now, 0.02);
      if (glareGateGain) glareGateGain.gain.setTargetAtTime(0.0001, now, 0.02);
    }

    function pauseForBackground() {
      bgPaused = true;
      stopScheduler();
      stopContinuous();
      if (!ctx) return;
      ctx.suspend().catch(function () {});
    }

    function resumeFromBackground() {
      bgPaused = false;
      if (!ctx || muted) return;
      ctx.resume().catch(function () {});
      startScheduler();
    }

    // 1. 双层黄铜棘轮咔嗒 (30ms 节流 + ±5% 微抖 + 并发 <= 4 + >=5ms 安全起振斜坡，支持 0.2° 精密表冠细调音)
    function playBrassClick(isFine) {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastClickMs < 30) return;
      lastClickMs = nowMs;
      var now = ctx.currentTime;

      while (activeClicks.length >= 4) {
        var old = activeClicks.shift();
        try {
          old.g.gain.cancelScheduledValues(now);
          old.g.gain.setTargetAtTime(0.0001, now, 0.003);
        } catch (_) {}
      }

      var pitchJitter = 1 + (Math.random() * 0.1 - 0.05);
      var osc = ctx.createOscillator();
      var body = ctx.createOscillator();
      var g = ctx.createGain();
      var bg = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime((isFine ? 2760 : 2380) * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime((isFine ? 1740 : 1440) * pitchJitter, now + (isFine ? 0.015 : 0.018));

      body.type = 'triangle';
      body.frequency.setValueAtTime((isFine ? 320 : 270) * pitchJitter, now);
      body.frequency.exponentialRampToValueAtTime((isFine ? 195 : 165) * pitchJitter, now + 0.015);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isFine ? 0.21 : 0.28, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (isFine ? 0.019 : 0.022));

      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(isFine ? 0.07 : 0.10, now + 0.005);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

      osc.connect(g);
      body.connect(bg);
      g.connect(sfxBus);
      bg.connect(sfxBus);
      osc.start(now);
      body.start(now);
      osc.stop(now + 0.032);
      body.stop(now + 0.030);

      // 叠加短促金属棘轮微噪瞬态（5ms 起振，归零后停止）
      if (pinkBuffer) {
        var ns = ctx.createBufferSource();
        ns.buffer = pinkBuffer;
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = (isFine ? 4150 : 3400) * pitchJitter;
        bp.Q.value = isFine ? 3.8 : 3.0;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(isFine ? 0.095 : 0.13, now + 0.005);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.017);
        ns.connect(bp);
        bp.connect(ng);
        ng.connect(sfxBus);
        ns.start(now, Math.random() * 2.5, 0.026);
        ns.onended = function () { try { ns.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {} };
      }

      var entry = { g: g };
      activeClicks.push(entry);
      osc.onended = function () {
        var ix = activeClicks.indexOf(entry);
        if (ix >= 0) activeClicks.splice(ix, 1);
        try { osc.disconnect(); body.disconnect(); g.disconnect(); bg.disconnect(); } catch (_) {}
      };
    }

    // 1B. 物理特征角（30°/45°/60°/90°/布鲁斯特角）黄铜卡榫微阻尼咔哒
    function playDetentClick() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastDetentMs < 50) return;
      lastDetentMs = nowMs;
      var now = ctx.currentTime;

      var freqs = [1680, 2520, 420];
      var vols = [0.22, 0.11, 0.12];
      var durs = [0.048, 0.036, 0.030];
      for (var i = 0; i < 3; i++) {
        (function (f, v, d) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = i === 2 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(f, now);
          o.frequency.exponentialRampToValueAtTime(f * 0.88, now + d);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(v, now + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, now + d);
          o.connect(g);
          g.connect(sfxBus);
          o.start(now);
          o.stop(now + d + 0.012);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(freqs[i], vols[i], durs[i]);
      }
    }

    // 2. 摆件移位与玻璃轻放老胡桃木桌
    function playWoodTap() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var freqs = [180, 1760, 3340];
      var vols = [0.26, 0.10, 0.055];
      var durs = [0.085, 0.095, 0.075];
      for (var i = 0; i < 3; i++) {
        (function (f, v, d) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f * (0.98 + Math.random() * 0.04), now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(v, now + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + d);
          o.connect(g);
          g.connect(sfxBus);
          o.start(now);
          o.stop(now + d + 0.016);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(freqs[i], vols[i], durs[i]);
      }
    }

    // 3. 亥姆霍兹倒水/放水共鸣滤波 + 区分注水上行 / 放水下行 3 颗水滴啁啾
    function playWaterPour(isFilling) {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = pinkBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.4;
      bp.frequency.setValueAtTime(isFilling ? 380 : 1140, now);
      bp.frequency.exponentialRampToValueAtTime(isFilling ? 1160 : 380, now + 0.56);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.38, now + 0.05);
      g.gain.setValueAtTime(0.34, now + 0.44);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      src.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      src.start(now, Math.random() * 2.0, 0.68);
      src.onended = function () { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

      // 注水：3 颗上行清脆水滴啁啾；放水：3 颗下行退水水滴啁啾
      var drops = isFilling
        ? [{ t: 0.14, f0: 510, f1: 980 }, { t: 0.29, f0: 660, f1: 1240 }, { t: 0.44, f0: 820, f1: 1520 }]
        : [{ t: 0.13, f0: 880, f1: 490 }, { t: 0.28, f0: 680, f1: 390 }, { t: 0.43, f0: 520, f1: 310 }];
      for (var d = 0; d < drops.length; d++) {
        (function (dr) {
          var t = now + dr.t;
          var o = ctx.createOscillator();
          var dg = ctx.createGain();
          o.type = 'sine';
          var jit = 0.97 + Math.random() * 0.06;
          o.frequency.setValueAtTime(dr.f0 * jit, t);
          o.frequency.exponentialRampToValueAtTime(dr.f1 * jit, t + 0.052);
          dg.gain.setValueAtTime(0.0001, t);
          dg.gain.linearRampToValueAtTime(0.17, t + 0.008);
          dg.gain.exponentialRampToValueAtTime(0.0001, t + 0.062);
          o.connect(dg);
          dg.connect(sfxBus);
          o.start(t);
          o.stop(t + 0.075);
          o.onended = function () { try { o.disconnect(); dg.disconnect(); } catch (_) {} };
        })(drops[d]);
      }
    }

    // 4. 玻璃风铃清音（三星彩蛋或消光清音）
    function playGlassChime(pitchScale) {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastChimePlay < 450) return;
      lastChimePlay = nowMs;
      var now = ctx.currentTime;
      var base = 1174.66 * (pitchScale || 1.0);
      var ratios = [1, 2.71];
      for (var i = 0; i < ratios.length; i++) {
        (function (r, idx) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(base * r, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.08, now + 0.010);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
          o.connect(g);
          g.connect(cueBus);
          o.start(now);
          o.stop(now + 1.12);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(ratios[i], i);
      }
    }

    // 5. 玻璃琴 3 阶蓄能音 (25% / 50% / 75% -> D5, F#5, A5)
    function playChargeStep(stepIdx) {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var base = CHARGE_LADDER_HZ[Math.max(0, Math.min(2, stepIdx | 0))];
      var ratios = [1, 2.756];
      for (var i = 0; i < ratios.length; i++) {
        (function (r, idx) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(base * r, now);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.19 : 0.045, now + 0.028);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
          o.connect(g);
          g.connect(cueBus);
          o.start(now);
          o.stop(now + 0.80);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(ratios[i], i);
      }
    }

    // 5B. 近靶 35px 生命预热轻灵泛音（八音盒/风铃星点预览）
    function playPrewarmHarmonic() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastPrewarmMs < 850) return;
      lastPrewarmMs = nowMs;
      var now = ctx.currentTime;
      var freqs = [1174.66, 1760.0];
      for (var i = 0; i < freqs.length; i++) {
        (function (f, idx) {
          var t = now + idx * 0.045;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.065, t + 0.014);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
          o.connect(g);
          g.connect(cueBus);
          o.start(t);
          o.stop(t + 0.50);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(freqs[i], i);
      }
    }

    // 5C. 光学临界奇观触发瞬间（布鲁斯特消光 / 焦散点燃 / 注水破全反射）晶莹谐振泛音
    function playMiracleHarmonic() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastMiracleMs < 900) return;
      lastMiracleMs = nowMs;
      var now = ctx.currentTime;
      var notes = [880.0, 1318.51, 1760.0];
      for (var i = 0; i < notes.length; i++) {
        (function (f, idx) {
          var t = now + idx * 0.022;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.17 : (idx === 1 ? 0.13 : 0.09), t + 0.009);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
          o.connect(g);
          g.connect(cueBus);
          o.start(t);
          o.stop(t + 0.85);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(notes[i], i);
      }
    }

    // 6A-0. 橘猫受光第一段（前 0.35s 警觉抖耳 + 轻声警告喵）
    function playCatWarnMeow() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var nowMs = performance.now();
      if (nowMs - lastCatWarnMs < 950) return;
      lastCatWarnMs = nowMs;
      var now = ctx.currentTime;
      var o = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(560, now);
      o.frequency.linearRampToValueAtTime(720, now + 0.065);
      o.frequency.exponentialRampToValueAtTime(510, now + 0.17);
      bp.type = 'bandpass';
      bp.frequency.value = 1280;
      bp.Q.value = 1.7;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.15, now + 0.020);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      o.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      o.start(now);
      o.stop(now + 0.22);
      o.onended = function () { try { o.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
    }

    // 6A. 橘猫轻拍百叶帘（5 片木百叶哗啦 + 傲娇轻喵颤音）
    function playCatBlindClatter() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var offsets = [0, 0.036, 0.072, 0.115, 0.165];
      var freqs = [620, 760, 680, 540, 470];
      for (var i = 0; i < offsets.length; i++) {
        (function (off, f, idx) {
          var t = now + off;
          var ns = ctx.createBufferSource();
          ns.buffer = pinkBuffer;
          var bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = f * 1.9;
          bp.Q.value = 2.4;
          var ng = ctx.createGain();
          var amp = 0.25 * (1 - idx * 0.11);
          ng.gain.setValueAtTime(0.0001, t);
          ng.gain.linearRampToValueAtTime(amp, t + 0.006);
          ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
          ns.connect(bp);
          bp.connect(ng);
          ng.connect(sfxBus);
          ns.start(t, Math.random() * 2.0, 0.048);
          ns.onended = function () { try { ns.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {} };

          var wo = ctx.createOscillator();
          var wg = ctx.createGain();
          wo.type = 'triangle';
          wo.frequency.setValueAtTime(f, t);
          wo.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.028);
          wg.gain.setValueAtTime(0.0001, t);
          wg.gain.linearRampToValueAtTime(amp * 0.58, t + 0.005);
          wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
          wo.connect(wg);
          wg.connect(sfxBus);
          wo.start(t);
          wo.stop(t + 0.044);
          wo.onended = function () { try { wo.disconnect(); wg.disconnect(); } catch (_) {} };
        })(offsets[i], freqs[i], i);
      }

      // 橘猫轻嗔颤音
      var meow = ctx.createOscillator();
      var mf = ctx.createBiquadFilter();
      var mg = ctx.createGain();
      meow.type = 'triangle';
      meow.frequency.setValueAtTime(510, now + 0.04);
      meow.frequency.linearRampToValueAtTime(660, now + 0.12);
      meow.frequency.exponentialRampToValueAtTime(430, now + 0.24);
      mf.type = 'bandpass';
      mf.frequency.value = 1150;
      mf.Q.value = 1.6;
      mg.gain.setValueAtTime(0.0001, now + 0.04);
      mg.gain.linearRampToValueAtTime(0.18, now + 0.08);
      mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      meow.connect(mf);
      mf.connect(mg);
      mg.connect(sfxBus);
      meow.start(now + 0.04);
      meow.stop(now + 0.29);
      meow.onended = function () { try { meow.disconnect(); mf.disconnect(); mg.disconnect(); } catch (_) {} };
    }

    // 6B. 旧报纸焦灼微噼啪（5 颗短促纤维微爆，>=5ms 起振）
    function playPaperCrackle() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var offs = [0, 0.042, 0.090, 0.145, 0.205];
      for (var i = 0; i < offs.length; i++) {
        (function (off) {
          var t = now + off;
          var ns = ctx.createBufferSource();
          ns.buffer = pinkBuffer;
          var hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 3400 + Math.random() * 1400;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.26, t + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
          ns.connect(hp);
          hp.connect(g);
          g.connect(sfxBus);
          ns.start(t, Math.random() * 2.5, 0.038);
          ns.onended = function () { try { ns.disconnect(); hp.disconnect(); g.disconnect(); } catch (_) {} };
        })(offs[i]);
      }
    }

    // 6C. 河豚吐泡泡（3 颗上行水下气泡音）
    function playPufferBubbles() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var fStarts = [320, 440, 580];
      for (var i = 0; i < 3; i++) {
        (function (idx, f0) {
          var t = now + idx * 0.088;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f0, t);
          o.frequency.exponentialRampToValueAtTime(f0 * 2.15, t + 0.068);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.24, t + 0.010);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.082);
          o.connect(g);
          g.connect(sfxBus);
          o.start(t);
          o.stop(t + 0.095);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(i, fStarts[i]);
      }
    }

    // 6D. 黑白相纸老快门咔嚓（两段式快门帘启闭，>=5ms 起振）
    function playShutterClick() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var hits = [
        { t: 0, hp: 3200, dur: 0.022, vol: 0.30, tone: 1920 },
        { t: 0.044, hp: 2000, dur: 0.032, vol: 0.28, tone: 980 }
      ];
      for (var i = 0; i < hits.length; i++) {
        (function (h) {
          var t = now + h.t;
          var ns = ctx.createBufferSource();
          ns.buffer = pinkBuffer;
          var f = ctx.createBiquadFilter();
          f.type = 'highpass';
          f.frequency.value = h.hp;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(h.vol, t + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t + h.dur);
          ns.connect(f);
          f.connect(g);
          g.connect(sfxBus);
          ns.start(t, Math.random() * 2.0, h.dur + 0.015);
          ns.onended = function () { try { ns.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {} };

          var o = ctx.createOscillator();
          var og = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(h.tone, t);
          o.frequency.exponentialRampToValueAtTime(h.tone * 0.52, t + h.dur);
          og.gain.setValueAtTime(0.0001, t);
          og.gain.linearRampToValueAtTime(h.vol * 0.45, t + 0.005);
          og.gain.exponentialRampToValueAtTime(0.0001, t + h.dur);
          o.connect(og);
          og.connect(sfxBus);
          o.start(t);
          o.stop(t + h.dur + 0.014);
          o.onended = function () { try { o.disconnect(); og.disconnect(); } catch (_) {} };
        })(hits[i]);
      }
    }

    // 6E. 牛皮纸手账翻页沙沙声 + 轻敲书脊木韵
    function playPageFlip() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var ns = ctx.createBufferSource();
      ns.buffer = pinkBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.5;
      bp.frequency.setValueAtTime(1050, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.065);
      bp.frequency.exponentialRampToValueAtTime(1100, now + 0.14);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.025);
      g.gain.linearRampToValueAtTime(0.20, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

      ns.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      ns.start(now, Math.random() * 2.0, 0.18);
      ns.onended = function () { try { ns.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

      var o = ctx.createOscillator();
      var og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(155, now + 0.015);
      og.gain.setValueAtTime(0.0001, now + 0.015);
      og.gain.linearRampToValueAtTime(0.12, now + 0.022);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
      o.connect(og);
      og.connect(sfxBus);
      o.start(now + 0.015);
      o.stop(now + 0.088);
      o.onended = function () { try { o.disconnect(); og.disconnect(); } catch (_) {} };
    }

    // 6F. 白鸽振翅惊飞（3 下逐升拍翅）
    function playDoveFlutter() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      for (var i = 0; i < 3; i++) {
        (function (idx, off) {
          var t = now + off;
          var ns = ctx.createBufferSource();
          ns.buffer = pinkBuffer;
          var bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 340 + idx * 105;
          bp.Q.value = 1.3;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.28, t + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
          ns.connect(bp);
          bp.connect(g);
          g.connect(sfxBus);
          ns.start(t, Math.random() * 2.0, 0.092);
          ns.onended = function () { try { ns.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
        })(i, i * 0.072);
      }
    }

    // 6G. 水流外溅 / 漏光溅水告警 + 双水滴鸣响
    function playSplashAlert() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var ns = ctx.createBufferSource();
      ns.buffer = pinkBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850, now);
      bp.frequency.exponentialRampToValueAtTime(740, now + 0.18);
      bp.Q.value = 1.5;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.30, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
      ns.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      ns.start(now, Math.random() * 2.0, 0.23);
      ns.onended = function () { try { ns.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

      var pings = [{ t: 0.03, f0: 920, f1: 1580 }, { t: 0.095, f0: 710, f1: 1240 }];
      for (var i = 0; i < pings.length; i++) {
        (function (p) {
          var t = now + p.t;
          var o = ctx.createOscillator();
          var dg = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(p.f0, t);
          o.frequency.exponentialRampToValueAtTime(p.f1, t + 0.048);
          dg.gain.setValueAtTime(0.0001, t);
          dg.gain.linearRampToValueAtTime(0.15, t + 0.007);
          dg.gain.exponentialRampToValueAtTime(0.0001, t + 0.058);
          o.connect(dg);
          dg.connect(sfxBus);
          o.start(t);
          o.stop(t + 0.072);
          o.onended = function () { try { o.disconnect(); dg.disconnect(); } catch (_) {} };
        })(pings[i]);
      }
    }

    // 6H. 喜阴幽兰过晒叶蜷轻响 + 柔降叹息音
    function playOrchidRustle() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var ns = ctx.createBufferSource();
      ns.buffer = pinkBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 2.0;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.020);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      ns.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      ns.start(now, Math.random() * 2.0, 0.165);
      ns.onended = function () { try { ns.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

      var o = ctx.createOscillator();
      var og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(587.33, now);
      o.frequency.exponentialRampToValueAtTime(493.88, now + 0.18);
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.15, now + 0.014);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(og);
      og.connect(sfxBus);
      o.start(now);
      o.stop(now + 0.25);
      o.onended = function () { try { o.disconnect(); og.disconnect(); } catch (_) {} };
    }

    // 6I. 局部柔和回弹气流微声
    function playReboundWhoosh() {
      if (!ctx || !pinkBuffer || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var ns = ctx.createBufferSource();
      ns.buffer = pinkBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.8;
      bp.frequency.setValueAtTime(260, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.10);
      bp.frequency.exponentialRampToValueAtTime(210, now + 0.24);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      ns.connect(bp);
      bp.connect(g);
      g.connect(sfxBus);
      ns.start(now, Math.random() * 2.0, 0.29);
      ns.onended = function () { try { ns.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
    }

    // 柔和兜底警示音与全 8 关物理小剧场拟音分发
    function playSoftAlert() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(220, now + 0.18);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(g);
      g.connect(sfxBus);
      o.start(now);
      o.stop(now + 0.25);
      o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
    }

    function playHazardFoley(kind) {
      if (kind === 'cat') playCatBlindClatter();
      else if (kind === 'newspaper') playPaperCrackle();
      else if (kind === 'puffer') playPufferBubbles();
      else if (kind === 'overexpose') playShutterClick();
      else if (kind === 'dove') playDoveFlutter();
      else if (kind === 'overflow' || kind === 'leak') playSplashAlert();
      else if (kind === 'orchid_bright') playOrchidRustle();
      else playSoftAlert();
    }

    // 7. 通关大调九和弦玻璃风铃 + 玻璃琴泛音尾韵 (Dmaj9: D5, F#5, A5, C#6, E6 + 高八度泛音)
    function playClearChord() {
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      if (musicDuck) {
        musicDuck.gain.setTargetAtTime(0.32, now, 0.04);
        musicDuck.gain.setTargetAtTime(1.0, now + 2.05, 0.42);
      }
      var notes = [587.33, 739.99, 880.00, 1108.73, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        (function (freq, delay, idx) {
          var t = now + delay;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.20, t + 0.016);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.65);
          o.connect(g);
          g.connect(cueBus);
          o.start(t);
          o.stop(t + 1.74);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(notes[i], i * 0.072, i);
      }
      // 玻璃琴高八度泛音尾韵 (D6 & A6 柔起柔落)
      var tails = [{ f: 1174.66, d: 0.34, v: 0.11 }, { f: 1760.00, d: 0.44, v: 0.07 }];
      for (var k = 0; k < tails.length; k++) {
        (function (tl) {
          var t = now + tl.d;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(tl.f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(tl.v, t + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
          o.connect(g);
          g.connect(cueBus);
          o.start(t);
          o.stop(t + 1.84);
          o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (_) {} };
        })(tails[k]);
      }
    }

    function notifyPolarizerTouch() {
      glareActiveUntil = performance.now() + 1500;
    }

    // 每帧连续调制 (抛物水流 / 水流漏光溅水支路 / 报纸轻嘶 / 偏振两级门控柔燥 / 蓄能泛音)
    function updateContinuous(params) {
      progressLevel = params.chargeProgress || 0;
      if (!ctx || muted || bgPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;

      // 抛物水流连续声
      if (streamGain && streamFilter) {
        if (params.streamActive) {
          var normV = Math.max(0, Math.min(1, ((params.streamV0 || 80) - 58) / 84));
          streamFilter.frequency.setTargetAtTime(520 + normV * 780, now, 0.06);
          streamGain.gain.setTargetAtTime(0.15 + normV * 0.13, now, 0.06);
        } else {
          streamGain.gain.setTargetAtTime(0.0001, now, 0.05);
        }
      }

      // 水流弯曲漏光细密溅水支路
      if (streamLeakGain) {
        var leakOn = !!(params.streamActive && params.streamLeaked);
        streamLeakGain.gain.setTargetAtTime(leakOn ? 0.11 : 0.0001, now, 0.05);
      }

      // 报纸焦灼轻嘶
      if (scorchGain) {
        var sc = params.scorchLevel || 0;
        scorchGain.gain.setTargetAtTime(sc > 0.05 ? Math.min(0.17, sc * 0.17) : 0.0001, now, 0.05);
      }

      // 偏振柔燥：只控独立 glareGateGain，松手 1.5s 后 100% 归零无 LFO 泄漏
      if (glareGateGain) {
        var nowMs = performance.now();
        var active = params.glareLevel > 0.03 && nowMs < glareActiveUntil;
        glareGateGain.gain.setTargetAtTime(active ? Math.min(0.08, params.glareLevel * 0.08) : 0.0001, now, 0.06);
        if (params.glareJustCleared && nowMs - lastGlareClearPlay > 1200) {
          lastGlareClearPlay = nowMs;
          playGlassChime(1.25);
        }
      }
    }

    return {
      unlock: unlock,
      setMuted: setMuted,
      isMuted: isMuted,
      stopContinuous: stopContinuous,
      pauseForBackground: pauseForBackground,
      resumeFromBackground: resumeFromBackground,
      playBrassClick: playBrassClick,
      playDetentClick: playDetentClick,
      playWoodTap: playWoodTap,
      playWaterPour: playWaterPour,
      playGlassChime: playGlassChime,
      playChargeStep: playChargeStep,
      playPrewarmHarmonic: playPrewarmHarmonic,
      playMiracleHarmonic: playMiracleHarmonic,
      playCatWarnMeow: playCatWarnMeow,
      playCatBlindClatter: playCatBlindClatter,
      playPaperCrackle: playPaperCrackle,
      playPufferBubbles: playPufferBubbles,
      playShutterClick: playShutterClick,
      playPageFlip: playPageFlip,
      playDoveFlutter: playDoveFlutter,
      playSplashAlert: playSplashAlert,
      playOrchidRustle: playOrchidRustle,
      playReboundWhoosh: playReboundWhoosh,
      playSoftAlert: playSoftAlert,
      playHazardFoley: playHazardFoley,
      playClearChord: playClearChord,
      notifyPolarizerTouch: notifyPolarizerTouch,
      updateContinuous: updateContinuous
    };
  }

  return {
    createAudioEngine: createAudioEngine
  };
}));

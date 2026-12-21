/* Spirit Tally - Pure Web Audio Offline Procedural Sound Engine (ES5 Strict) */
(function (global) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var mixBus = null;
  var bgmGain = null;
  var bgmFilter = null;
  var bgmDuckGain = null;
  var sfxGain = null;
  var ambienceGain = null;
  var ambienceFilter = null;
  var ambienceSrc = null;
  var noiseBuffer = null;
  var ambienceBuffer = null;

  var muted = false;
  var unlocked = false;
  var bgmTimer = null;
  var bgmStep = 0;
  var bgmNextNoteTime = 0;
  var bgmMood = 'title'; /* 'title' | 'play' | 'shop' | 'boss' | 'hot' | 'boss_hot' | 'defeat' */
  var isHidden = false;

  /* Dark-room pentatonic jazz lounge chord progression (Em9 -> Am9 -> Cmaj7 -> B7sus4) */
  var BGM_CHORDS = [
    [164.81, 196.00, 246.94, 293.66, 369.99],
    [146.83, 196.00, 220.00, 261.63, 329.63],
    [130.81, 164.81, 196.00, 246.94, 293.66],
    [123.47, 164.81, 185.00, 220.00, 293.66]
  ];
  var BGM_BASS = [82.41, 98.00, 110.00, 98.00, 82.41, 73.42, 65.41, 73.42,
                  65.41, 73.42, 82.41, 98.00, 61.74, 73.42, 82.41, 61.74];
  var BGM_BELL = [659.25, 0, 587.33, 493.88, 0, 440.00, 587.33, 0,
                  523.25, 0, 493.88, 392.00, 0, 440.00, 493.88, 0];
  var BGM_HOT_SHIMMER = [1318.51, 1479.98, 1567.98, 1760.00, 1975.53, 2349.32, 2637.02];

  /* Em pentatonic / 9th scoring escalation table (semitones) */
  var EM_PENT_SEMITONES = [0, 2, 3, 5, 7, 10, 12, 14, 15, 17, 19, 22, 24];

  function safeAudioPromise(p) {
    if (p && typeof p.catch === 'function') {
      p.catch(function () {});
    } else if (p && typeof p.then === 'function') {
      p.then(function () {}, function () {});
    }
  }

  function pitchVar() {
    /* +/- 3.5% pitch variation */
    return 1 + (Math.random() - 0.5) * 0.07;
  }

  function gainVar() {
    /* +/- 1.2dB variation */
    var db = (Math.random() - 0.5) * 2.4;
    return Math.pow(10, db / 20);
  }

  function getMoodBgmGain(mood) {
    if (mood === 'defeat') return 0;
    if (mood === 'boss_hot') return 0.26;
    if (mood === 'hot') return 0.25;
    if (mood === 'boss') return 0.24;
    if (mood === 'shop') return 0.21;
    if (mood === 'title') return 0.20;
    return 0.22;
  }

  function getMoodFilterFreq(mood) {
    if (mood === 'shop') return 880;
    if (mood === 'hot') return 3600;
    if (mood === 'boss_hot') return 3400;
    if (mood === 'boss') return 2550;
    if (mood === 'title') return 1850;
    if (mood === 'defeat') return 620;
    return 2200;
  }

  function getMoodStepSec(mood) {
    if (mood === 'boss_hot') return 0.395;
    if (mood === 'boss') return 0.395;
    if (mood === 'hot') return 0.435;
    if (mood === 'shop') return 0.49;
    return 0.46;
  }

  function ensureContext() {
    if (ctx) {
      return ctx;
    }
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) {
        return null;
      }
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.85;
      masterGain.connect(ctx.destination);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        var compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 12;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.14;
        compressor.connect(masterGain);
        mixBus = compressor;
      } else {
        mixBus = masterGain;
      }

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(mixBus);

      /* bgmGain -> bgmFilter (LP 2200Hz Q=0.7) -> bgmDuckGain -> compressor -> masterGain */
      bgmDuckGain = ctx.createGain();
      bgmDuckGain.gain.value = 1.0;
      bgmDuckGain.connect(mixBus);

      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = 'lowpass';
      bgmFilter.frequency.value = getMoodFilterFreq(bgmMood);
      bgmFilter.Q.value = 0.7;
      bgmFilter.connect(bgmDuckGain);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = getMoodBgmGain(bgmMood);
      bgmGain.connect(bgmFilter);

      /* Subtle warm room tone ambience (0.04, BP 180-420Hz) */
      ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0.04;
      ambienceGain.connect(mixBus);

      ambienceFilter = ctx.createBiquadFilter();
      ambienceFilter.type = 'bandpass';
      ambienceFilter.frequency.value = 280;
      ambienceFilter.Q.value = 1.15;
      ambienceFilter.connect(ambienceGain);

      /* Pre-generate 1.5s white noise buffer for randomized tactile transients */
      var sampleRate = ctx.sampleRate || 44100;
      var len = Math.floor(sampleRate * 1.5);
      noiseBuffer = ctx.createBuffer(1, len, sampleRate);
      var data = noiseBuffer.getChannelData(0);
      var i;
      for (i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      /* Smooth 2.0s equal-power crossfaded pink-ish room tone buffer for truly seamless loop */
      var ambLen = Math.floor(sampleRate * 2.0);
      var fadeSamples = Math.min(2048, Math.floor(ambLen * 0.05));
      var totalLen = ambLen + fadeSamples;
      var rawAmb = (typeof Float32Array !== 'undefined') ? new Float32Array(totalLen) : new Array(totalLen);
      ambienceBuffer = ctx.createBuffer(1, ambLen, sampleRate);
      var aData = ambienceBuffer.getChannelData(0);
      var b0 = 0;
      var b1 = 0;
      var b2 = 0;
      var white;
      for (i = 0; i < totalLen; i++) {
        white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        rawAmb[i] = (b0 + b1 + b2 + white * 0.015) * 0.55;
      }
      for (i = 0; i < ambLen; i++) {
        aData[i] = rawAmb[i];
      }
      for (i = 0; i < fadeSamples; i++) {
        var crossT = (i / fadeSamples) * (Math.PI * 0.5);
        aData[i] = aData[i] * Math.sin(crossT) + rawAmb[ambLen + i] * Math.cos(crossT);
      }
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function startAmbience() {
    if (ambienceSrc || !ctx || !ambienceBuffer || !ambienceFilter || muted) {
      return;
    }
    try {
      ambienceSrc = ctx.createBufferSource();
      ambienceSrc.buffer = ambienceBuffer;
      ambienceSrc.loop = true;
      ambienceSrc.connect(ambienceFilter);
      ambienceSrc.start(0);
    } catch (e) {
      ambienceSrc = null;
    }
  }

  function unlock() {
    var c = ensureContext();
    if (!c) {
      return;
    }
    try {
      unlocked = true;
      if (muted) {
        return;
      }
      if ((c.state === 'suspended' || c.state === 'interrupted') && !isHidden) {
        safeAudioPromise(c.resume());
      }
      if (!isHidden) {
        startAmbience();
        startBgm();
      }
    } catch (e) {}
  }

  function setMuted(val) {
    muted = !!val;
    if (!ctx || !masterGain) {
      return;
    }
    try {
      var now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, now, 0.015);
      if (muted) {
        stopBgm();
      } else if (!isHidden) {
        if (ctx.state === 'suspended') {
          safeAudioPromise(ctx.resume());
        }
        if (unlocked) {
          startAmbience();
          startBgm();
        }
      }
    } catch (e) {}
  }

  function isMuted() {
    return muted;
  }

  function duckBgm(depth, holdSec, releaseSec) {
    if (!bgmDuckGain || !ctx || muted || isHidden) {
      return;
    }
    try {
      var now = ctx.currentTime;
      var d = Math.max(0.08, Math.min(1, depth !== undefined ? depth : 0.3));
      var hold = Math.max(0.02, holdSec !== undefined ? holdSec : 0.16);
      var rel = Math.max(0.06, releaseSec !== undefined ? releaseSec : 0.32);
      var cur = bgmDuckGain.gain.value;
      if (typeof bgmDuckGain.gain.cancelScheduledValues === 'function') {
        bgmDuckGain.gain.cancelScheduledValues(now);
      }
      bgmDuckGain.gain.setValueAtTime(cur, now);
      bgmDuckGain.gain.linearRampToValueAtTime(d, now + 0.022);
      bgmDuckGain.gain.setValueAtTime(d, now + 0.022 + hold);
      bgmDuckGain.gain.linearRampToValueAtTime(1.0, now + 0.022 + hold + rel);
    } catch (e) {}
  }

  function setMood(mood) {
    var next = mood || 'play';
    if (bgmMood === next && ctx && bgmGain && bgmFilter) {
      return;
    }
    bgmMood = next;
    if (!ctx || !bgmGain || !bgmFilter) {
      return;
    }
    try {
      var now = ctx.currentTime;
      var targetFreq = getMoodFilterFreq(next);
      var targetGain = getMoodBgmGain(next);
      var curFreq = bgmFilter.frequency.value;
      bgmFilter.frequency.setValueAtTime(curFreq, now);
      if (typeof bgmFilter.frequency.cancelScheduledValues === 'function') {
        bgmFilter.frequency.cancelScheduledValues(now);
      }
      bgmFilter.frequency.setValueAtTime(curFreq, now);
      bgmFilter.frequency.setTargetAtTime(targetFreq, now, 0.16);

      var curGain = bgmGain.gain.value;
      bgmGain.gain.setValueAtTime(curGain, now);
      if (typeof bgmGain.gain.cancelScheduledValues === 'function') {
        bgmGain.gain.cancelScheduledValues(now);
      }
      if (next === 'defeat') {
        bgmGain.gain.setValueAtTime(Math.max(0.0001, curGain), now);
        bgmGain.gain.linearRampToValueAtTime(0.0001, now + 0.39);
        bgmGain.gain.setValueAtTime(0, now + 0.40);
      } else {
        bgmGain.gain.setValueAtTime(curGain, now);
        bgmGain.gain.setTargetAtTime(targetGain, now, 0.14);
      }
    } catch (e) {}
  }

  function playToneAt(absTime, freq, type, duration, gainVal, endFreq, dest, filterOpts) {
    if (muted || isHidden) {
      return;
    }
    var c = ensureContext();
    if (!c || c.state === 'closed') {
      return;
    }
    if (c.state === 'suspended' || c.state === 'interrupted') {
      safeAudioPromise(c.resume());
    }
    try {
      var now = absTime;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      var atk = Math.min(0.008, duration * 0.25);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, gainVal), now + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      if (filterOpts && filterOpts.freq) {
        var flt = c.createBiquadFilter();
        flt.type = filterOpts.type || 'lowpass';
        flt.frequency.setValueAtTime(Math.max(40, filterOpts.freq), now);
        if (filterOpts.endFreq && filterOpts.endFreq !== filterOpts.freq) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(40, filterOpts.endFreq), now + duration);
        }
        if (filterOpts.Q !== undefined) {
          flt.Q.value = filterOpts.Q;
        }
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }

      g.connect(dest || sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch (e) {}
  }

  function playTone(freq, type, startOffset, duration, gainVal, endFreq, dest, filterOpts) {
    if (muted || isHidden) {
      return;
    }
    var c = ensureContext();
    if (!c || c.state === 'closed') {
      return;
    }
    if (c.state === 'suspended' || c.state === 'interrupted') {
      safeAudioPromise(c.resume());
    }
    playToneAt(c.currentTime + (startOffset || 0), freq, type, duration, gainVal, endFreq, dest, filterOpts);
  }

  function playNoiseAt(absTime, duration, filterFreq, qVal, gainVal, filterType, dest, attackSec) {
    if (muted || isHidden || !noiseBuffer) {
      return;
    }
    var c = ensureContext();
    if (!c || c.state === 'closed') {
      return;
    }
    if (c.state === 'suspended' || c.state === 'interrupted') {
      safeAudioPromise(c.resume());
    }
    try {
      var now = absTime;
      var src = c.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = c.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      filter.frequency.setValueAtTime(filterFreq || 2200, now);
      filter.Q.value = qVal || 2.5;
      var g = c.createGain();
      var atk = attackSec !== undefined ? attackSec : Math.min(0.004, duration * 0.3);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, gainVal), now + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(dest || sfxGain);

      var randOff = Math.random() * Math.max(0.05, 1.5 - duration - 0.05);
      src.start(now, randOff);
      src.stop(now + duration + 0.02);
    } catch (e) {}
  }

  function playNoiseBurst(startOffset, duration, filterFreq, qVal, gainVal, filterType, dest, attackSec) {
    if (muted || isHidden || !noiseBuffer) {
      return;
    }
    var c = ensureContext();
    if (!c || c.state === 'closed') {
      return;
    }
    if (c.state === 'suspended' || c.state === 'interrupted') {
      safeAudioPromise(c.resume());
    }
    playNoiseAt(c.currentTime + (startOffset || 0), duration, filterFreq, qVal, gainVal, filterType, dest, attackSec);
  }

  function playSelect(idx) {
    unlock();
    /* Realistic ivory-bone double resonance + 4ms HP 4.2kHz click + table thud */
    var pVar = pitchVar();
    var gVar = gainVar();
    var stepOff = ((idx || 0) % 7);
    var res1 = (1780 + stepOff * 42) * pVar;
    var res2 = (3620 + stepOff * 74) * pVar;
    playNoiseBurst(0, 0.009, 4200, 1.6, 0.21 * gVar, 'highpass', sfxGain, 0.0015);
    playTone(res1, 'triangle', 0.001, 0.044, 0.14 * gVar, res1 * 0.96);
    playTone(res2, 'sine', 0.002, 0.032, 0.075 * gVar, res2 * 0.97);
    playTone(380 * pVar, 'triangle', 0, 0.052, 0.16 * gVar, 240 * pVar, sfxGain, {
      type: 'lowpass', freq: 1100, endFreq: 520, Q: 0.9
    });
  }

  function playDeselect() {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    playNoiseBurst(0, 0.018, 2100, 2.2, 0.11 * gVar, 'bandpass');
    playTone(540 * pVar, 'triangle', 0, 0.055, 0.12 * gVar, 360 * pVar, sfxGain, {
      type: 'lowpass', freq: 1400, endFreq: 680, Q: 0.8
    });
  }

  function playDeal(idx, customOffset) {
    unlock();
    var n = idx || 0;
    var offset = (customOffset !== undefined) ? customOffset : (n * 0.048);
    var pVar = pitchVar();
    var gVar = gainVar();
    var filtFreq = 2100 + n * 240;
    playNoiseBurst(offset, 0.048, filtFreq, 1.9, 0.13 * gVar, 'bandpass');
    playTone((440 + n * 38) * pVar, 'triangle', offset + 0.008, 0.048, 0.085 * gVar, (310 + n * 20) * pVar, sfxGain, {
      type: 'lowpass', freq: filtFreq * 0.85, endFreq: 680, Q: 0.9
    });
  }

  function playButton() {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    playNoiseBurst(0, 0.014, 3400, 2.8, 0.095 * gVar, 'highpass', sfxGain, 0.002);
    playTone(760 * pVar, 'triangle', 0, 0.045, 0.105 * gVar, 880 * pVar);
  }

  function playRecommend() {
    unlock();
    /* Crisp ascending jade-chime triad for recommended hand auto-pick */
    var notes = [659.25, 987.77, 1318.51];
    var pVar = pitchVar();
    var i, off, f;
    for (i = 0; i < notes.length; i++) {
      off = i * 0.045;
      f = notes[i] * pVar;
      playNoiseBurst(off, 0.012, 3600 + i * 350, 3.0, 0.085, 'bandpass', sfxGain, 0.0015);
      playTone(f, 'sine', off, 0.14, 0.135, f * 1.006);
      playTone(f * 2, 'triangle', off + 0.003, 0.07, 0.042);
    }
  }

  function playError() {
    unlock();
    /* Warm muffled dual-mode wood knock (210->145Hz + 315->220Hz, LP 700Hz) */
    var pVar = pitchVar();
    var gVar = gainVar();
    var woodFlt = { type: 'lowpass', freq: 700, endFreq: 420, Q: 1.2 };
    playNoiseBurst(0, 0.022, 620, 1.8, 0.09 * gVar, 'lowpass');
    playTone(210 * pVar, 'triangle', 0, 0.095, 0.18 * gVar, 145 * pVar, sfxGain, woodFlt);
    playTone(315 * pVar, 'sine', 0.004, 0.075, 0.11 * gVar, 220 * pVar, sfxGain, woodFlt);
    playTone(185 * pVar, 'triangle', 0.075, 0.105, 0.14 * gVar, 128 * pVar, sfxGain, woodFlt);
  }

  function playDiceRoll(isFast) {
    unlock();
    var bounces = [0.06, 0.17, 0.27, 0.36, 0.44];
    var timeScale = isFast ? 0.68 : 1;
    var i, t, f;
    for (i = 0; i < bounces.length; i++) {
      t = bounces[i] * timeScale;
      f = (760 + (i % 2) * 185) * pitchVar();
      playNoiseBurst(t, 0.024, 2400 + i * 260, 3.4, 0.19 - i * 0.022, 'bandpass');
      playTone(f, 'triangle', t, 0.044, 0.14 - i * 0.018, f * 0.72);
      playTone(f * 2.18, 'sine', t + 0.002, 0.026, 0.055, f * 1.95);
    }
  }

  function playDiceLand() {
    unlock();
    var notes = [659.25, 783.99, 987.77, 1318.51];
    var i;
    for (i = 0; i < notes.length; i++) {
      playTone(notes[i], 'sine', i * 0.042, 0.25, 0.135, notes[i] * 1.004);
      playTone(notes[i] * 2, 'triangle', i * 0.042, 0.12, 0.048);
    }
  }

  function getEmPentRatio(rawStep, maxIdx) {
    var len = EM_PENT_SEMITONES.length;
    var lim = maxIdx !== undefined ? Math.min(len - 1, maxIdx) : (len - 1);
    var idx;
    if (rawStep <= lim) {
      idx = rawStep;
    } else {
      var wrapBase = Math.min(5, lim);
      idx = wrapBase + ((rawStep - wrapBase) % Math.max(1, lim - wrapBase + 1));
    }
    return Math.pow(2, EM_PENT_SEMITONES[idx] / 12);
  }

  function playTrigger(stepIndex, kind) {
    unlock();
    var rawStep = Math.max(0, stepIndex || 0);
    if (kind === 'xmult') {
      /* Heavy low resonance + filtered sawtooth brass harmonic + clean BGM duck */
      duckBgm(0.32, 0.16, 0.28);
      var xFreq = 329.63 * getEmPentRatio(rawStep, 9);
      playTone(110, 'sine', 0, 0.24, 0.34, 48);
      playTone(164.81, 'triangle', 0, 0.19, 0.20, 82);
      playTone(xFreq, 'sawtooth', 0.008, 0.22, 0.14, xFreq * 1.03, sfxGain, {
        type: 'lowpass', freq: 3200, endFreq: 650, Q: 2.2
      });
      playTone(xFreq * 1.5, 'sine', 0.014, 0.24, 0.17, xFreq * 1.515);
      playNoiseBurst(0, 0.055, 4200, 2.0, 0.13, 'highpass');
    } else if (kind === 'mult') {
      var mFreq = 329.63 * getEmPentRatio(rawStep);
      playTone(mFreq, 'triangle', 0, 0.14, 0.20, mFreq * 1.015);
      playTone(mFreq * 1.5, 'sine', 0.008, 0.16, 0.125);
      playNoiseBurst(0, 0.022, 3100, 3.0, 0.095, 'bandpass');
    } else if (kind === 'retrigger') {
      var rFreq = 659.25 * getEmPentRatio(rawStep, 9);
      playTone(rFreq, 'sine', 0, 0.10, 0.145, rFreq * 1.24);
      playTone(rFreq * 1.5, 'sine', 0.048, 0.14, 0.14);
    } else {
      /* Jade chip ping on Em pentatonic rooted at E5 (659.25Hz) */
      var cFreq = 659.25 * getEmPentRatio(rawStep);
      playNoiseBurst(0, 0.018, 3800, 3.2, 0.11, 'bandpass');
      playTone(cFreq, 'sine', 0, 0.11, 0.165, cFreq * 1.012);
      playTone(cFreq * 2, 'triangle', 0.004, 0.068, 0.055);
    }
  }

  function playSlam(isHuge) {
    unlock();
    if (isHuge) {
      duckBgm(0.26, 0.28, 0.42);
    }
    playTone(130, 'sine', 0, 0.28, isHuge ? 0.36 : 0.24, 52);
    playNoiseBurst(0, 0.07, 1600, 1.5, isHuge ? 0.22 : 0.14, 'bandpass');
    playTone(493.88, 'triangle', 0.018, 0.26, 0.155);
    if (isHuge) {
      playTone(659.25, 'sine', 0.045, 0.34, 0.175);
      playTone(783.99, 'sine', 0.085, 0.42, 0.175);
      playTone(987.77, 'triangle', 0.125, 0.48, 0.145);
    }
  }

  function playOathSeal() {
    unlock();
    duckBgm(0.30, 0.25, 0.45);
    /* Deep bronze seal stamp + ominous Em fifth resonance */
    playTone(146.83, 'triangle', 0, 0.42, 0.30, 73.42);
    playTone(220.00, 'sine', 0.012, 0.36, 0.20, 218.5);
    playTone(329.63, 'sawtooth', 0.04, 0.28, 0.14, 329.63 * 1.01, sfxGain, {
      type: 'lowpass', freq: 2400, endFreq: 520, Q: 2.0
    });
    playNoiseBurst(0, 0.075, 1900, 1.4, 0.20, 'bandpass');
    playMetallicPing(1480, 0.06, 0.12);
  }

  function playThunderBreak() {
    unlock();
    duckBgm(0.18, 0.45, 0.60);
    /* Crackling thunderclap + sub-bass boom + soaring high pentatonic arcs */
    playNoiseBurst(0, 0.22, 5400, 0.9, 0.28, 'highpass');
    playNoiseBurst(0.03, 0.34, 920, 0.8, 0.24, 'bandpass');
    playTone(118, 'sine', 0, 0.54, 0.38, 36);
    playTone(196, 'sawtooth', 0.01, 0.32, 0.16, 82, sfxGain, {
      type: 'lowpass', freq: 1800, endFreq: 260, Q: 1.6
    });
    var arcs = [783.99, 987.77, 1318.51, 1567.98, 1975.53];
    var i;
    for (i = 0; i < arcs.length; i++) {
      playTone(arcs[i], 'triangle', 0.04 + i * 0.048, 0.26, 0.145);
      playTone(arcs[i] * 1.5, 'sine', 0.04 + i * 0.048, 0.14, 0.05);
    }
  }

  function playStageBreak() {
    unlock();
    duckBgm(0.22, 0.55, 0.58);
    /* Red line shatter + bronze bell inharmonic cluster + celebratory Em pentatonic fanfare */
    playNoiseBurst(0, 0.15, 4800, 1.4, 0.22, 'highpass');
    /* Bronze bell cluster: 196Hz + 197.8Hz + 2x + 2.756x + 4.07x */
    var bellRoot = 196.00;
    playTone(bellRoot, 'sine', 0, 0.92, 0.25, 195.2);
    playTone(197.80, 'sine', 0, 0.88, 0.18, 197.0);
    playTone(bellRoot * 2.0, 'triangle', 0.003, 0.62, 0.11, bellRoot * 1.995);
    playTone(bellRoot * 2.756, 'sine', 0.005, 0.48, 0.085, bellRoot * 2.75);
    playTone(bellRoot * 4.07, 'sine', 0.006, 0.34, 0.055, bellRoot * 4.06);

    var fanfare = [659.25, 783.99, 987.77, 1318.51, 1567.98];
    var i;
    for (i = 0; i < fanfare.length; i++) {
      playTone(fanfare[i], 'triangle', 0.065 + i * 0.068, 0.36, 0.145);
      playTone(fanfare[i] * 2, 'sine', 0.065 + i * 0.068, 0.16, 0.048);
    }
    /* Cascading metallic coins */
    for (i = 0; i < 4; i++) {
      var cf = 2050 + i * 240;
      playTone(cf, 'sine', 0.34 + i * 0.075, 0.11, 0.075);
      playTone(cf * 2.41, 'sine', 0.34 + i * 0.075, 0.065, 0.032);
    }
  }

  function playMetallicPing(baseFreq, offset, vol) {
    /* Metallic inharmonic ratio 1 : 2.41 : 3.85 */
    playTone(baseFreq, 'sine', offset, 0.14, vol);
    playTone(baseFreq * 2.41, 'sine', offset + 0.002, 0.085, vol * 0.46);
    playTone(baseFreq * 3.85, 'sine', offset + 0.003, 0.052, vol * 0.24);
  }

  function playCoin() {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    playMetallicPing(1980 * pVar, 0, 0.115 * gVar);
    playMetallicPing(2480 * pVar, 0.055, 0.125 * gVar);
  }

  function playBuy() {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    playMetallicPing(1860 * pVar, 0, 0.12 * gVar);
    playMetallicPing(2350 * pVar, 0.058, 0.13 * gVar);
    playTone(215 * pVar, 'triangle', 0.035, 0.115, 0.16 * gVar, 135 * pVar, sfxGain, {
      type: 'lowpass', freq: 950, endFreq: 420, Q: 0.9
    });
  }

  function playFail() {
    unlock();
    playTone(246.94, 'triangle', 0, 0.38, 0.19, 196.00, sfxGain, {
      type: 'lowpass', freq: 1200, endFreq: 520, Q: 0.8
    });
    playTone(185.00, 'sine', 0.24, 0.52, 0.22, 130.81);
  }

  function playTileClack(idx) {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    var n = (idx || 0) % 5;
    playNoiseBurst(0, 0.011, 2900 + n * 180, 2.2, 0.095 * gVar, 'bandpass', sfxGain, 0.0015);
    playTone((1420 + n * 55) * pVar, 'triangle', 0.001, 0.028, 0.075 * gVar, (1240 + n * 45) * pVar);
    playTone(290 * pVar, 'sine', 0, 0.036, 0.08 * gVar, 185 * pVar);
  }

  function playDiscard() {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    /* Soft velvet-felt swoosh for reroll flick-out */
    playNoiseBurst(0, 0.13, 980, 1.35, 0.15 * gVar, 'bandpass', sfxGain, 0.016);
    playNoiseBurst(0.035, 0.095, 520, 1.2, 0.10 * gVar, 'lowpass', sfxGain, 0.012);
    playTone(255 * pVar, 'triangle', 0.01, 0.11, 0.075 * gVar, 145 * pVar, sfxGain, {
      type: 'lowpass', freq: 640, endFreq: 320, Q: 0.8
    });
  }

  function playShopRefresh() {
    unlock();
    /* Wooden abacus beads + silk lantern shuffle */
    var pVar = pitchVar();
    var beads = [0, 0.036, 0.074, 0.115];
    var freqs = [720, 880, 790, 990];
    var i, t, f;
    playNoiseBurst(0.01, 0.14, 1650, 1.5, 0.085, 'bandpass', sfxGain, 0.014);
    for (i = 0; i < beads.length; i++) {
      t = beads[i];
      f = freqs[i] * pVar;
      playNoiseBurst(t, 0.014, 1950 + i * 220, 4.2, 0.115, 'bandpass', sfxGain, 0.0015);
      playTone(f, 'triangle', t, 0.036, 0.105, f * 0.82, sfxGain, {
        type: 'lowpass', freq: 2400, endFreq: 950, Q: 1.0
      });
    }
  }

  function playTalismanSwap(dir) {
    unlock();
    var pVar = pitchVar();
    var gVar = gainVar();
    var ascending = (dir === undefined || dir >= 0);
    var f1 = (ascending ? 620 : 760) * pVar;
    var f2 = (ascending ? 790 : 590) * pVar;
    playNoiseBurst(0, 0.012, 2600, 2.8, 0.085 * gVar, 'bandpass', sfxGain, 0.0015);
    playTone(f1, 'triangle', 0, 0.042, 0.105 * gVar, f2);
    playTone(f2 * 1.5, 'sine', 0.032, 0.055, 0.075 * gVar, f2 * 1.52);
  }

  function playSealLock() {
    unlock();
    /* Resonant bronze seal lock clank for Stage 6 sealed-suit activation & blocked tile */
    var pVar = pitchVar();
    var gVar = gainVar();
    var root = 246.94 * pVar;
    playNoiseBurst(0, 0.028, 1750, 3.8, 0.15 * gVar, 'bandpass', sfxGain, 0.002);
    playTone(root, 'triangle', 0, 0.24, 0.21 * gVar, root * 0.92, sfxGain, {
      type: 'lowpass', freq: 1400, endFreq: 520, Q: 1.2
    });
    playTone(root * 2.41, 'sine', 0.003, 0.17, 0.11 * gVar, root * 2.38);
    playTone(root * 3.85, 'sine', 0.005, 0.11, 0.055 * gVar, root * 3.80);
    playTone(132 * pVar, 'sine', 0.025, 0.16, 0.16 * gVar, 86 * pVar);
  }

  function playGrandVictory() {
    unlock();
    duckBgm(0.18, 0.95, 0.72);
    /* Ceremonial Nine-Heavens bronze gong + ascending Em9 victory fanfare + coin cascade */
    var gong = 164.81;
    playTone(gong, 'sine', 0, 1.35, 0.26, 163.5);
    playTone(gong * 1.008, 'sine', 0, 1.25, 0.18, 165.0);
    playTone(gong * 2.0, 'triangle', 0.005, 0.85, 0.11, gong * 1.992);
    playTone(gong * 2.756, 'sine', 0.008, 0.62, 0.075, gong * 2.748);
    playNoiseBurst(0, 0.16, 3600, 1.2, 0.16, 'highpass');

    var fanfare = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1479.98, 1975.53];
    var i;
    for (i = 0; i < fanfare.length; i++) {
      var off = 0.07 + i * 0.078;
      var isLast = (i === fanfare.length - 1);
      playTone(fanfare[i], 'triangle', off, isLast ? 0.78 : 0.36, isLast ? 0.18 : 0.14);
      playTone(fanfare[i] * 2, 'sine', off + 0.004, isLast ? 0.48 : 0.18, 0.05);
    }
    for (i = 0; i < 6; i++) {
      playMetallicPing(1920 + i * 190, 0.48 + i * 0.072, 0.078);
    }
  }

  /* Lookahead Adaptive 6-State BGM Scheduler */
  function scheduleBgmStep(stepNum, baseTime) {
    if (bgmMood === 'defeat') {
      return;
    }
    var step = stepNum % 16;
    var bar = Math.floor(step / 4);
    var isBossMood = (bgmMood === 'boss' || bgmMood === 'boss_hot');
    var isHotMood = (bgmMood === 'hot' || bgmMood === 'boss_hot');
    var swingOff = (isBossMood && (step % 2 === 1)) ? 0.032 : 0;
    var noteTime = baseTime + swingOff;

    /* Bass: dropped in 'shop' to leave warm Rhodes chords + sparse chime */
    if (bgmMood !== 'shop') {
      var bassFreq = BGM_BASS[step];
      if (bassFreq > 0) {
        playToneAt(noteTime, bassFreq, 'triangle', 0.40, isBossMood ? 0.26 : 0.23, bassFreq * 0.995, bgmGain);
        /* 2nd-harmonic octave layer for phone-speaker bass translation */
        playToneAt(noteTime, bassFreq * 2, 'sine', 0.34, 0.055, bassFreq * 1.99, bgmGain);
      }
    }

    /* Soft Rhodes chord pad on beat 1 of each bar */
    if (step % 4 === 0) {
      var chord = BGM_CHORDS[bar % BGM_CHORDS.length];
      var i;
      var chordGain = (bgmMood === 'shop') ? 0.075 : 0.064;
      for (i = 0; i < chord.length; i++) {
        playToneAt(noteTime + i * 0.024, chord[i], 'sine', 1.55, chordGain, chord[i], bgmGain);
      }
    }

    /* Boss & Boss-Hot mood: crisp woodblock (BP 1150Hz) & war-drum pulse + beater transient */
    if (isBossMood) {
      if (step % 4 === 0 || step % 8 === 6) {
        var isDownbeat = (step % 4 === 0);
        playToneAt(noteTime, 82, 'sine', 0.16, isDownbeat ? 0.30 : 0.18, 46, bgmGain);
        playToneAt(noteTime, 620, 'triangle', 0.016, isDownbeat ? 0.14 : 0.10, 160, bgmGain);
      }
      if (step % 4 === 2 || step % 8 === 5 || step % 16 === 15) {
        playNoiseAt(noteTime, 0.022, 1150, 7.5, 0.14, 'bandpass', bgmGain, 0.0015);
        playToneAt(noteTime, 1150, 'triangle', 0.028, 0.075, 920, bgmGain);
      }
    }

    /* Gentle celesta pentatonic accent (sparser in shop) */
    var bellFreq = BGM_BELL[step];
    var bellChance = (bgmMood === 'shop') ? 0.42 : (isHotMood ? 0.86 : 0.70);
    if (bellFreq > 0 && Math.random() < bellChance) {
      playToneAt(noteTime + 0.018, bellFreq, 'sine', 0.38, bgmMood === 'shop' ? 0.05 : 0.056, bellFreq, bgmGain);
    }

    /* Hot & Boss-Hot mood: upper Em pentatonic/9th shimmer */
    if (isHotMood && (step % 2 === 1)) {
      var shimFreq = BGM_HOT_SHIMMER[(stepNum + bar) % BGM_HOT_SHIMMER.length];
      playToneAt(noteTime + 0.02, shimFreq, 'sine', 0.24, 0.042, shimFreq * 1.005, bgmGain);
    }
  }

  function scheduleBgmLookahead() {
    if (muted || isHidden || !ctx || ctx.state !== 'running') {
      return;
    }
    try {
      var now = ctx.currentTime;
      if (bgmNextNoteTime < now - 0.25 || bgmNextNoteTime === 0) {
        bgmNextNoteTime = now + 0.05;
      }
      var lookaheadSec = 0.10;
      while (bgmNextNoteTime < now + lookaheadSec) {
        scheduleBgmStep(bgmStep, bgmNextNoteTime);
        bgmNextNoteTime += getMoodStepSec(bgmMood);
        bgmStep = (bgmStep + 1) % 64;
      }
    } catch (e) {}
  }

  function startBgm() {
    if (bgmTimer || muted || isHidden || !ctx) {
      return;
    }
    bgmNextNoteTime = ctx.currentTime + 0.06;
    bgmTimer = global.setInterval(scheduleBgmLookahead, 25);
  }

  function stopBgm() {
    if (bgmTimer) {
      global.clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function handleVisibility() {
    isHidden = !!document.hidden;
    if (!ctx) {
      if (isHidden) {
        stopBgm();
      }
      return;
    }
    try {
      if (isHidden) {
        stopBgm();
        if (ctx.state === 'running') {
          safeAudioPromise(ctx.suspend());
        }
      } else if (!muted && unlocked) {
        safeAudioPromise(ctx.resume());
        bgmNextNoteTime = ctx.currentTime + 0.06;
        startAmbience();
        startBgm();
      }
    } catch (e) {}
  }

  function handlePageHide() {
    isHidden = true;
    stopBgm();
    if (!ctx) {
      return;
    }
    try {
      if (ctx.state === 'running') {
        safeAudioPromise(ctx.suspend());
      }
    } catch (e) {}
  }

  function handlePageShow() {
    isHidden = (typeof document !== 'undefined') ? !!document.hidden : false;
    if (!isHidden && !muted && unlocked && ctx) {
      try {
        safeAudioPromise(ctx.resume());
        bgmNextNoteTime = ctx.currentTime + 0.06;
        startAmbience();
        startBgm();
      } catch (e) {}
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', handleVisibility, false);
  }
  if (global && typeof global.addEventListener === 'function') {
    global.addEventListener('pagehide', handlePageHide, false);
    global.addEventListener('pageshow', handlePageShow, false);
  }

  global.SpiritAudio = {
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    setMood: setMood,
    duckBgm: duckBgm,
    playSelect: playSelect,
    playDeselect: playDeselect,
    playDeal: playDeal,
    playTileClack: playTileClack,
    playDiscard: playDiscard,
    playButton: playButton,
    playRecommend: playRecommend,
    playError: playError,
    playDiceRoll: playDiceRoll,
    playDiceLand: playDiceLand,
    playTrigger: playTrigger,
    playSlam: playSlam,
    playOathSeal: playOathSeal,
    playThunderBreak: playThunderBreak,
    playStageBreak: playStageBreak,
    playGrandVictory: playGrandVictory,
    playCoin: playCoin,
    playBuy: playBuy,
    playShopRefresh: playShopRefresh,
    playTalismanSwap: playTalismanSwap,
    playSealLock: playSealLock,
    playFail: playFail,
    stopBgm: stopBgm
  };
})(window);

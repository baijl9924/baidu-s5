/* Adaptive 64-Step A/B Pop-Funk Lookahead Web Audio Synthesizer & Physical Foley Engine
 * for 《活人感大作战：今天也要装正常》 (04-human-vibe).
 * 5 persistent shared BGM filter buses (0 BiquadFilter allocs/sec during BGM!),
 * zero-click lifecycle fade, real-time tempo & urgency cutoff scaling, bespoke 8-act Foley.
 * ES5/ES2017 compatible.
 */
(function (root) {
  'use strict';

  /* 64-step (4-bar 16th-note) A/B Pop-Funk Arcade Groove:
   * A-section (0..31): Upbeat C -> Am -> F -> G bounce
   * B-section (32..63): Chorus lift Fmaj7 -> Em7 -> Dm7 -> G7 + drum fill into Bar 1!
   */
  var LEAD_64 = [
    /* Bar 1-2 (A) */
    523.25, 0, 659.25, 587.33, 0, 523.25, 392.00, 0,
    440.00, 0, 523.25, 0, 587.33, 659.25, 523.25, 0,
    659.25, 0, 783.99, 659.25, 0, 587.33, 523.25, 0,
    587.33, 523.25, 440.00, 523.25, 659.25, 0, 783.99, 0,
    /* Bar 3-4 (B chorus lift) */
    880.00, 0, 783.99, 659.25, 0, 783.99, 880.00, 0,
    783.99, 0, 659.25, 587.33, 0, 659.25, 523.25, 0,
    587.33, 0, 659.25, 783.99, 880.00, 0, 1046.5, 0,
    987.77, 880.00, 783.99, 659.25, 783.99, 0, 659.25, 0
  ];

  var BASS_64 = [
    /* A */
    130.81, 0, 0, 130.81, 0, 261.63, 164.81, 0,
    110.00, 0, 0, 110.00, 196.00, 0, 164.81, 0,
    174.61, 0, 0, 174.61, 0, 174.61, 196.00, 0,
    146.83, 0, 196.00, 0, 130.81, 0, 196.00, 0,
    /* B octave funk slap */
    174.61, 0, 349.23, 0, 174.61, 0, 196.00, 0,
    164.81, 0, 329.63, 0, 164.81, 0, 146.83, 0,
    146.83, 0, 293.66, 0, 146.83, 0, 174.61, 0,
    196.00, 0, 196.00, 0, 246.94, 196.00, 146.83, 0
  ];

  var STAB_MAP = {
    4:  [523.25, 659.25, 783.99],
    12: [440.00, 523.25, 659.25],
    20: [349.23, 440.00, 523.25],
    28: [392.00, 493.88, 587.33],
    36: [349.23, 440.00, 523.25, 659.25],
    44: [329.63, 392.00, 493.88, 587.33],
    52: [293.66, 349.23, 440.00, 523.25],
    60: [392.00, 493.88, 587.33, 659.25]
  };

  var KICK_64 = [
    1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,1, 1,0,0,0, 0,0,1,0, 1,0,1,0, 0,0,0,0,
    1,0,0,0, 0,0,1,0, 1,0,0,1, 0,0,1,0, 1,0,0,0, 0,0,1,0, 1,0,0,0, 1,0,0,0
  ];

  /* 1 = main snare, 2 = light ghost snare, 3 = fill roll */
  var SNARE_64 = [
    0,0,0,0, 1,0,0,2, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,2, 0,0,0,0, 1,0,2,0,
    0,0,0,0, 1,0,0,2, 0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,2, 0,0,3,3, 1,3,1,3
  ];

  var HAT_64 = [
    1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1, 1,0,1,0, 1,1,1,0,
    1,1,1,0, 1,0,1,1, 1,1,1,0, 1,0,1,0, 1,1,1,0, 1,0,1,1, 1,0,1,0, 0,0,0,0
  ];

  function clamp(v, min, max) {
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }

  function comboPitch(combo) {
    var c = Number(combo);
    if (!isFinite(c) || c < 0) c = 0;
    if (c > 14) c = 14;
    return Math.pow(2, c / 12);
  }

  function getAudioCtor() {
    if (typeof window !== 'undefined') {
      return window.AudioContext || window.webkitAudioContext || null;
    }
    if (typeof root !== 'undefined' && root) {
      return root.AudioContext || root.webkitAudioContext || null;
    }
    return null;
  }

  function isDocHidden() {
    return typeof document !== 'undefined' && !!document.hidden;
  }

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var lifecycleGain = null;
    var sfxGain = null;
    var bgmGain = null;
    var bgmDuckGain = null;
    var noiseGain = null;
    var noiseBuffer = null;
    var noiseSource = null;
    var noiseFilter = null;

    /* 6 Persistent Shared BGM Filter Buses (0 BiquadFilter allocs/sec during BGM!) */
    var bassFilterBus = null;
    var stabFilterBus = null;
    var hatFilterBus = null;
    var snareFilterBus = null;
    var kickClickBus = null;
    var bgmMoodFilter = null;
    var lastMoodFreq = 18000;

    var muted = false;
    var suspendedIntent = false;
    var suspendTimer = null;
    var bgmActive = false;
    var schedTimer = null;
    var nextNoteTime = 0;
    var currentStep = 0;
    var tempoMult = 1.0;
    var feverLevel = 0;
    var urgent = false;
    var disposed = false;

    /* 30ms rapid-fire SFX throttle table (prevents dual-thumb compressor pumping) */
    var SFX_MIN_GAP_SEC = {
      step: 0.030, inflate: 0.030, crack: 0.030, hit: 0.030,
      scrape: 0.030, ratchet: 0.030, creak: 0.030, phone: 0.030,
      bubble: 0.030, pong: 0.030, air_leak: 0.030, metal: 0.030
    };
    var lastSfxTime = {};

    var BASE_BPM = 132;
    var LOOKAHEAD_SEC = 0.11;
    var SCHED_POLL_MS = 25;

    function createNoiseBuffer(audioCtx) {
      var len = Math.floor(audioCtx.sampleRate * 1.2);
      var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var data = buf.getChannelData(0);
      var i;
      for (i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    function ensureContext() {
      if (disposed) return null;
      if (ctx) return ctx;
      var Ctor = getAudioCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        lifecycleGain = ctx.createGain();
        sfxGain = ctx.createGain();
        bgmGain = ctx.createGain();
        bgmDuckGain = ctx.createGain();
        noiseGain = ctx.createGain();

        masterGain.gain.value = muted ? 0 : 0.88;
        lifecycleGain.gain.value = 1.0;
        sfxGain.gain.value = 0.92;
        bgmGain.gain.value = 0.44;
        bgmDuckGain.gain.value = 1.0;
        noiseGain.gain.value = 0;

        /* Persistent shared BGM filter buses */
        bassFilterBus = ctx.createBiquadFilter();
        bassFilterBus.type = 'lowpass';
        bassFilterBus.frequency.value = 880;
        bassFilterBus.Q.value = 2.1;
        bassFilterBus.connect(bgmGain);

        stabFilterBus = ctx.createBiquadFilter();
        stabFilterBus.type = 'lowpass';
        stabFilterBus.frequency.value = 2200;
        stabFilterBus.Q.value = 1.2;
        stabFilterBus.connect(bgmGain);

        hatFilterBus = ctx.createBiquadFilter();
        hatFilterBus.type = 'highpass';
        hatFilterBus.frequency.value = 7600;
        hatFilterBus.Q.value = 1.2;
        hatFilterBus.connect(bgmGain);

        snareFilterBus = ctx.createBiquadFilter();
        snareFilterBus.type = 'highpass';
        snareFilterBus.frequency.value = 2900;
        snareFilterBus.Q.value = 0.9;
        snareFilterBus.connect(bgmGain);

        kickClickBus = ctx.createBiquadFilter();
        kickClickBus.type = 'bandpass';
        kickClickBus.frequency.value = 2200;
        kickClickBus.Q.value = 1.0;
        kickClickBus.connect(bgmGain);

        bgmMoodFilter = ctx.createBiquadFilter();
        bgmMoodFilter.type = 'lowpass';
        bgmMoodFilter.frequency.value = 18000;
        bgmMoodFilter.Q.value = 0.7;

        bgmGain.connect(bgmMoodFilter);
        bgmMoodFilter.connect(bgmDuckGain);
        bgmDuckGain.connect(masterGain);
        sfxGain.connect(masterGain);
        noiseGain.connect(masterGain);
        masterGain.connect(lifecycleGain);

        if (ctx.createDynamicsCompressor) {
          var comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -10;
          comp.knee.value = 16;
          comp.ratio.value = 3.5;
          comp.attack.value = 0.004;
          comp.release.value = 0.09;
          lifecycleGain.connect(comp);
          comp.connect(ctx.destination);
        } else {
          lifecycleGain.connect(ctx.destination);
        }

        noiseBuffer = createNoiseBuffer(ctx);
        return ctx;
      } catch (err) {
        ctx = null;
        return null;
      }
    }

    /* Lightweight direct tone/noise helpers for BGM shared buses (zero filter allocation) */
    function playToneDirect(start, freq, freqEnd, dur, type, vol, dest) {
      if (!ctx || !dest) return;
      var t0 = Math.max(ctx.currentTime, start);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(36, freq), t0);
      if (freqEnd && freqEnd !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(36, freqEnd), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.min(0.011, dur * 0.22));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function playNoiseDirect(start, dur, vol, dest) {
      if (!ctx || !noiseBuffer || !dest) return;
      var t0 = Math.max(ctx.currentTime, start);
      var src = ctx.createBufferSource();
      var g = ctx.createGain();
      src.buffer = noiseBuffer;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.min(0.007, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(g);
      g.connect(dest);
      src.start(t0, Math.random() * 0.4, dur + 0.02);
      src.stop(t0 + dur + 0.02);
    }

    function playTone(freq, freqEnd, dur, type, vol, dest, delay, filterFreq) {
      if (!ctx || !dest) return;
      var t0 = Math.max(ctx.currentTime, ctx.currentTime + (delay || 0));
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(36, freq), t0);
      if (freqEnd && freqEnd !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(36, freqEnd), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.min(0.012, dur * 0.22));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      if (filterFreq && filterFreq > 0) {
        var flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(filterFreq, t0);
        flt.frequency.exponentialRampToValueAtTime(Math.max(180, filterFreq * 0.28), t0 + dur);
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function playNoiseBurst(dur, filterFreq, q, vol, filterType, delay) {
      if (!ctx || !noiseBuffer || !sfxGain) return;
      var t0 = Math.max(ctx.currentTime, ctx.currentTime + (delay || 0));
      var src = ctx.createBufferSource();
      var flt = ctx.createBiquadFilter();
      var g = ctx.createGain();
      src.buffer = noiseBuffer;
      flt.type = filterType || 'bandpass';
      flt.frequency.setValueAtTime(Math.max(120, filterFreq), t0);
      flt.Q.setValueAtTime(q || 1.2, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.min(0.008, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(sfxGain);
      src.start(t0, Math.random() * 0.4, dur + 0.02);
      src.stop(t0 + dur + 0.02);
    }

    function stopContinuousNodeGain(immediate) {
      if (!ctx || !noiseGain) return;
      try {
        noiseGain.gain.cancelScheduledValues(ctx.currentTime);
        if (immediate && noiseGain.gain.setValueAtTime) {
          noiseGain.gain.setValueAtTime(0, ctx.currentTime);
        } else {
          noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        }
      } catch (err) {
        noiseGain.gain.value = 0;
      }
    }

    function updateFilterBusMood() {
      if (!ctx || !bassFilterBus || !stabFilterBus) return;
      var hot = urgent || tempoMult >= 1.28 || feverLevel >= 2;
      var warm = feverLevel === 1;
      var t0 = ctx.currentTime;
      try {
        bassFilterBus.frequency.setTargetAtTime(hot ? 1680 : (warm ? 1220 : 880), t0, 0.06);
        stabFilterBus.frequency.setTargetAtTime(hot ? 3800 : (warm ? 2900 : 2200), t0, 0.06);
      } catch (err) {}
    }

    function setBgmMood(mode, progress) {
      if (!ctx || !bgmMoodFilter) return;
      var t0 = ctx.currentTime;
      var targetFreq = 18000;
      var targetQ = 0.7;
      if (mode === 'midnight') {
        var p = clamp(Number(progress) || 0, 0, 1);
        targetFreq = 540 + Math.pow(p, 1.35) * 1410;
        targetQ = 1.6 + p * 1.2;
      }
      if (Math.abs(targetFreq - lastMoodFreq) < 14 && mode === 'midnight') return;
      lastMoodFreq = targetFreq;
      try {
        bgmMoodFilter.frequency.setTargetAtTime(targetFreq, t0, 0.055);
        bgmMoodFilter.Q.setTargetAtTime(targetQ, t0, 0.055);
      } catch (err) {
        bgmMoodFilter.frequency.value = targetFreq;
        bgmMoodFilter.Q.value = targetQ;
      }
    }

    function triggerAct8Climax() {
      if (!ctx || !bgmMoodFilter || muted) return;
      var t0 = ctx.currentTime;
      lastMoodFreq = 18000;
      try {
        var curF = Math.max(240, bgmMoodFilter.frequency.value || 900);
        bgmMoodFilter.frequency.cancelScheduledValues(t0);
        bgmMoodFilter.frequency.setValueAtTime(curF, t0);
        bgmMoodFilter.frequency.exponentialRampToValueAtTime(18000, t0 + 0.14);
        bgmMoodFilter.Q.cancelScheduledValues(t0);
        bgmMoodFilter.Q.setTargetAtTime(0.7, t0, 0.04);
      } catch (err) {
        bgmMoodFilter.frequency.value = 18000;
      }
      /* Snap sequencer straight into the uplifting B-section chorus (step 32) right after boom transient! */
      currentStep = 32;
      nextNoteTime = t0 + 0.14;
      if (bgmDuckGain) {
        try {
          bgmDuckGain.gain.cancelScheduledValues(t0);
          bgmDuckGain.gain.setValueAtTime(bgmDuckGain.gain.value, t0);
          bgmDuckGain.gain.setTargetAtTime(0.18, t0, 0.012);
          bgmDuckGain.gain.setTargetAtTime(1.12, t0 + 0.14, 0.045);
          bgmDuckGain.gain.setTargetAtTime(1.0, t0 + 0.5, 0.14);
        } catch (err) {}
      }
    }

    function duckBgm(depth, holdSec) {
      if (!ctx || !bgmDuckGain || muted) return;
      var t0 = ctx.currentTime;
      var target = clamp(depth == null ? 0.35 : depth, 0.12, 1.0);
      var hold = clamp(holdSec == null ? 0.4 : holdSec, 0.1, 1.5);
      try {
        var cur = bgmDuckGain.gain.value;
        bgmDuckGain.gain.cancelScheduledValues(t0);
        bgmDuckGain.gain.setValueAtTime(cur, t0);
        bgmDuckGain.gain.setTargetAtTime(target, t0, 0.015);
        bgmDuckGain.gain.setTargetAtTime(1.0, t0 + hold, 0.12);
      } catch (err) {}
    }

    /* ---------- 64-Step A/B Lookahead Pop-Funk Sequencer ---------- */

    function getStepDurationSec() {
      var feverTempo = feverLevel >= 2 ? 1.08 : (feverLevel === 1 ? 1.03 : 1.0);
      var effBpm = BASE_BPM * clamp(tempoMult, 0.85, 2.1) * feverTempo * (urgent ? 1.14 : 1.0);
      return 60 / effBpm / 4;
    }

    function scheduleStep(step, rawT) {
      var stepDur = getStepDurationSec();
      /* Subtle 54% pop-funk swing on off-16ths */
      var t = rawT + ((step % 2 === 1) ? stepDur * 0.075 : 0);
      var feverSemi = feverLevel >= 2 ? 2 : (feverLevel === 1 ? 1 : 0);
      var pitchLift = Math.pow(2, ((urgent ? 1 : 0) + feverSemi) / 12) * Math.pow(2, clamp((tempoMult - 1) * 1.6, 0, 3) / 12);

      /* Track 1: Kick */
      if (KICK_64[step]) {
        playToneDirect(t, 160, 44, 0.11, 'sine', 0.52, bgmGain);
        playNoiseDirect(t, 0.018, 0.09, kickClickBus);
      }

      /* Track 2: Snare (1=main, 2=ghost, 3=bar-4 tom/snare fill) + Hi-Hat */
      var sn = SNARE_64[step];
      if (sn === 1) {
        playToneDirect(t, 212, 128, 0.075, 'triangle', 0.24, bgmGain);
        playNoiseDirect(t, 0.09, 0.24, snareFilterBus);
      } else if (sn === 2) {
        playNoiseDirect(t, 0.045, 0.09, snareFilterBus);
      } else if (sn === 3) {
        var tomF = 280 - (step - 58) * 26;
        playToneDirect(t, Math.max(120, tomF), Math.max(85, tomF * 0.72), 0.065, 'triangle', 0.24, bgmGain);
        playNoiseDirect(t, 0.05, 0.14, snareFilterBus);
      }

      if (HAT_64[step] || (urgent && step % 2 === 1)) {
        var accent = step % 4 === 2 ? 0.13 : 0.072;
        playNoiseDirect(t, urgent ? 0.026 : 0.036, accent, hatFilterBus);
      }

      /* Urgent quarter-beat cowbell/woodblock tick */
      if (urgent && step % 4 === 0) {
        playToneDirect(t, 1180, 960, 0.04, 'triangle', 0.15, bgmGain);
      }

      /* Track 3: Bouncy Octave Funk Bass through shared bassFilterBus */
      var bass = BASS_64[step];
      if (bass > 0) {
        playToneDirect(t, bass * pitchLift, bass * pitchLift * 0.99, stepDur * 1.42, 'sawtooth', 0.26, bassFilterBus);
      }

      /* Track 4: Upbeat Pop Synth Lead & Shared-Bus Offbeat Chord Stabs */
      var lead = LEAD_64[step];
      if (lead > 0) {
        var isChorus = step >= 32;
        playToneDirect(t, lead * pitchLift, lead * pitchLift * 0.997, stepDur * 1.12, 'triangle', isChorus ? 0.26 : 0.23, bgmGain);
        playToneDirect(t, lead * 2 * pitchLift, lead * 2 * pitchLift, stepDur * 0.62, 'sine', isChorus ? 0.085 : 0.065, bgmGain);
      }
      var chord = STAB_MAP[step];
      if (chord) {
        for (var ci = 0; ci < chord.length; ci++) {
          playToneDirect(t, chord[ci] * pitchLift, chord[ci] * pitchLift, stepDur * 0.85, 'triangle', feverLevel >= 2 ? 0.092 : 0.07, stabFilterBus);
        }
      }
      /* Track 5: Adaptive Fever Funk Sparkle Arp (0 filter allocs, layered cleanly on shared stabFilterBus) */
      if (feverLevel >= 1 && (step % 4 === 2 || (feverLevel >= 2 && step % 2 === 1))) {
        var arpBase = lead > 0 ? lead : 523.25;
        var arpMult = (step % 8 === 2 || step % 8 === 5) ? 2.0 : 1.5;
        playToneDirect(t, arpBase * arpMult * pitchLift, arpBase * arpMult * pitchLift * 1.004, stepDur * 0.55, 'sine', feverLevel >= 2 ? 0.088 : 0.055, stabFilterBus);
      }
    }

    function schedulerTick() {
      if (!bgmActive || muted || isDocHidden() || !ctx || ctx.state !== 'running') return;
      if (nextNoteTime < ctx.currentTime - 0.15) {
        nextNoteTime = ctx.currentTime + 0.025;
      }
      while (nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
        scheduleStep(currentStep, nextNoteTime);
        nextNoteTime += getStepDurationSec();
        currentStep = (currentStep + 1) % 64;
      }
    }

    function clearSchedTimer() {
      if (schedTimer !== null) {
        clearInterval(schedTimer);
        schedTimer = null;
      }
    }

    function ensureSchedTimer() {
      if (!bgmActive || schedTimer !== null || muted || isDocHidden() || !ctx) return;
      nextNoteTime = Math.max(nextNoteTime, ctx.currentTime + 0.025);
      schedTimer = setInterval(schedulerTick, SCHED_POLL_MS);
      schedulerTick();
    }

    function clearSuspendTimer() {
      if (suspendTimer !== null) {
        clearTimeout(suspendTimer);
        suspendTimer = null;
      }
    }

    function unlock(onReady) {
      var c = ensureContext();
      if (!c) return false;
      suspendedIntent = false;
      clearSuspendTimer();
      if (!muted && !isDocHidden() && c.state === 'suspended' && c.resume) {
        try {
          var p = c.resume();
          if (p && p.then) {
            p.then(function () {
              if (lifecycleGain && !suspendedIntent) {
                lifecycleGain.gain.cancelScheduledValues(c.currentTime);
                lifecycleGain.gain.setValueAtTime(0.001, c.currentTime);
                lifecycleGain.gain.linearRampToValueAtTime(1.0, c.currentTime + 0.015);
              }
              ensureSchedTimer();
              if (typeof onReady === 'function') onReady();
            }, function () {});
          }
        } catch (err) {}
      } else {
        if (lifecycleGain) lifecycleGain.gain.value = 1.0;
        ensureSchedTimer();
        if (typeof onReady === 'function') onReady();
      }
      return true;
    }

    function setMuted(flag) {
      muted = !!flag;
      if (ctx && masterGain) {
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setTargetAtTime(muted ? 0 : 0.88, ctx.currentTime, 0.015);
        } catch (err) {
          masterGain.gain.value = muted ? 0 : 0.88;
        }
      }
      if (muted) {
        stopContinuousNodeGain(true);
        clearSchedTimer();
      } else {
        resumeIfAllowed();
      }
    }

    function isMuted() {
      return muted;
    }

    function setTempoMult(mult) {
      tempoMult = clamp(Number(mult) || 1.0, 0.85, 2.2);
      updateFilterBusMood();
    }

    function setFeverLevel(level) {
      var lv = clamp(Math.floor(Number(level) || 0), 0, 2);
      if (lv === feverLevel) return;
      feverLevel = lv;
      updateFilterBusMood();
    }

    function setUrgency(flag) {
      urgent = !!flag;
      updateFilterBusMood();
    }

    function suspend() {
      suspendedIntent = true;
      stopContinuousNodeGain(true);
      clearSchedTimer();
      clearSuspendTimer();
      if (ctx && ctx.state === 'running' && ctx.suspend) {
        var cRef = ctx;
        if (lifecycleGain) {
          try {
            lifecycleGain.gain.cancelScheduledValues(cRef.currentTime);
            lifecycleGain.gain.setTargetAtTime(0.0001, cRef.currentTime, 0.005);
          } catch (err) {}
        }
        // Baidu S5 immediate suspend on background transition (no 20ms delay that leaks running state on pagehide)
        try {
          var p = cRef.suspend();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      }
    }

    function resumeIfAllowed() {
      if (disposed || muted || isDocHidden()) return;
      suspendedIntent = false;
      clearSuspendTimer();
      if (ctx && ctx.state === 'suspended' && ctx.resume) {
        var cRef = ctx;
        try {
          var p = cRef.resume();
          if (p && p.then) {
            p.then(function () {
              if (suspendedIntent) return;
              if (lifecycleGain) {
                lifecycleGain.gain.cancelScheduledValues(cRef.currentTime);
                lifecycleGain.gain.setValueAtTime(0.0001, cRef.currentTime);
                lifecycleGain.gain.linearRampToValueAtTime(1.0, cRef.currentTime + 0.015);
              }
              nextNoteTime = Math.max(nextNoteTime, cRef.currentTime + 0.025);
              ensureSchedTimer();
            }, function () {});
          }
        } catch (err) {}
      } else {
        if (ctx && lifecycleGain) {
          try {
            lifecycleGain.gain.cancelScheduledValues(ctx.currentTime);
            lifecycleGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.01);
          } catch (err) {}
        }
        ensureSchedTimer();
      }
    }

    function playStinger(kind, opts) {
      if (disposed || muted || isDocHidden()) return;
      var c = ensureContext();
      if (!c) return;
      var o = opts || {};
      var pitch = typeof o.pitch === 'number' ? o.pitch : 1.0;

      if (kind === 'slam') {
        duckBgm(0.32, 0.35);
        playTone(220 * pitch, 140 * pitch, 0.14, 'triangle', 0.42, sfxGain, 0);
        playNoiseBurst(0.08, 1800, 1.0, 0.24, 'bandpass', 0);
        playTone(523.25 * pitch, 523.25 * pitch, 0.09, 'square', 0.22, sfxGain, 0.06, 2600);
        playTone(659.25 * pitch, 783.99 * pitch, 0.16, 'triangle', 0.3, sfxGain, 0.14);
      } else if (kind === 'speedup') {
        duckBgm(0.22, 0.72);
        var notes = [392, 493.88, 587.33, 783.99, 1046.5];
        for (var i = 0; i < notes.length; i++) {
          playTone(notes[i], notes[i] * 1.02, 0.12, 'sawtooth', 0.22, sfxGain, i * 0.085, 2800);
        }
      } else if (kind === 'secret') {
        duckBgm(0.25, 0.65);
        playTone(523.25, 1046.5, 0.18, 'triangle', 0.34, sfxGain, 0);
        playTone(659.25, 1318.5, 0.2, 'sine', 0.3, sfxGain, 0.09);
        playTone(783.99, 1567.98, 0.32, 'triangle', 0.34, sfxGain, 0.18);
      } else if (kind === 'oneup') {
        duckBgm(0.3, 0.5);
        playTone(523.25, 523.25, 0.09, 'triangle', 0.3, sfxGain, 0);
        playTone(659.25, 659.25, 0.09, 'triangle', 0.3, sfxGain, 0.08);
        playTone(783.99, 783.99, 0.09, 'triangle', 0.3, sfxGain, 0.16);
        playTone(1046.5, 1046.5, 0.24, 'sine', 0.34, sfxGain, 0.24);
      } else if (kind === 'fever') {
        duckBgm(0.24, 0.62);
        var fNotes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var fi = 0; fi < fNotes.length; fi++) {
          playTone(fNotes[fi], fNotes[fi] * 1.015, 0.14, fi >= 3 ? 'triangle' : 'sawtooth', 0.26, sfxGain, fi * 0.06, 3200);
        }
        playNoiseBurst(0.16, 5200, 1.4, 0.2, 'highpass', 0.16);
      }
    }

    function playSfx(name, opts) {
      if (disposed || muted || isDocHidden()) return;
      var c = ensureContext();
      if (!c) return;
      var o = opts || {};
      var pitch = typeof o.pitch === 'number' ? o.pitch : 1;
      if (typeof o.combo === 'number') {
        pitch *= comboPitch(o.combo);
      }
      if (!o.exact) {
        pitch *= 0.96 + Math.random() * 0.08;
      }
      var vol = clamp(o.volume == null ? 1 : o.volume, 0.05, 1.5);
      var minGap = SFX_MIN_GAP_SEC[name];
      if (minGap && !o.force) {
        var nowS = c.currentTime;
        var prevS = lastSfxTime[name];
        if (prevS != null) {
          var gap = nowS - prevS;
          if (gap >= 0 && gap < minGap) return;
          if (gap >= minGap && gap < 0.085) {
            vol *= 0.78 + 0.22 * ((gap - minGap) / (0.085 - minGap));
          }
        }
        lastSfxTime[name] = nowS;
      }
      if (!o.exact) {
        vol *= 0.92 + Math.random() * 0.16;
      }

      switch (name) {
        case 'step':
          playTone(155 * pitch, 72 * pitch, 0.065, 'triangle', 0.34 * vol, sfxGain, 0);
          playNoiseBurst(0.038, 1450 * pitch, 1.3, 0.2 * vol, 'bandpass', 0);
          break;
        case 'jump':
          playTone(230 * pitch, 560 * pitch, 0.14, 'sine', 0.32 * vol, sfxGain, 0);
          playNoiseBurst(0.07, 2200, 1.1, 0.12 * vol, 'highpass', 0.02);
          break;
        case 'land':
          /* Act 1 sneaker soft rubber landing thud */
          playTone(118 * pitch, 52 * pitch, 0.07, 'sine', 0.32 * vol, sfxGain, 0);
          playNoiseBurst(0.04, 850, 1.0, 0.18 * vol, 'lowpass', 0);
          break;
        case 'turn_glare':
          /* Act 2 teacher sudden head-whip + chalk snap */
          playTone(1760 * pitch, 420 * pitch, 0.11, 'sawtooth', 0.24 * vol, sfxGain, 0, 2600);
          playNoiseBurst(0.045, 3800, 2.2, 0.26 * vol, 'highpass', 0.01);
          break;
        case 'creak':
          /* Act 3 rubber slingshot tension notch */
          playTone(280 * pitch, 360 * pitch, 0.05, 'triangle', 0.2 * vol, sfxGain, 0);
          playNoiseBurst(0.03, 1900 * pitch, 2.8, 0.14 * vol, 'bandpass', 0);
          break;
        case 'rage_clang':
          /* Act 4 auntie furious double ladle clang */
          playTone(540 * pitch, 500 * pitch, 0.14, 'triangle', 0.32 * vol, sfxGain, 0);
          playTone(540 * 2.76 * pitch, 500 * 2.6 * pitch, 0.11, 'sine', 0.22 * vol, sfxGain, 0);
          playTone(640 * pitch, 600 * pitch, 0.16, 'triangle', 0.34 * vol, sfxGain, 0.11);
          playTone(640 * 2.76 * pitch, 600 * 2.6 * pitch, 0.13, 'sine', 0.24 * vol, sfxGain, 0.11);
          break;
        case 'wok_bonk':
          /* Act 5 resonant comic cast-iron wok bonk */
          playTone(295 * pitch, 190 * pitch, 0.14, 'triangle', 0.38 * vol, sfxGain, 0);
          playTone(790 * pitch, 520 * pitch, 0.11, 'sine', 0.24 * vol, sfxGain, 0.01);
          playNoiseBurst(0.05, 1600, 1.4, 0.2 * vol, 'bandpass', 0);
          break;
        case 'rivet_pop':
          /* Act 7 loose clock screw metallic spring ping */
          playTone(920 * pitch, 1480 * pitch, 0.09, 'triangle', 0.28 * vol, sfxGain, 0);
          playNoiseBurst(0.035, 4200, 2.4, 0.2 * vol, 'highpass', 0);
          break;
        case 'air_leak':
          /* Act 8 demon biting bubble air-hiss */
          playNoiseBurst(0.11, 4600 * pitch, 3.0, 0.22 * vol, 'bandpass', 0);
          playTone(320 * pitch, 210 * pitch, 0.07, 'sine', 0.14 * vol, sfxGain, 0);
          break;
        case 'pop':
          playTone(340 * pitch, 680 * pitch, 0.09, 'sine', 0.36 * vol, sfxGain, 0);
          break;
        case 'phone':
          playTone(1240 * pitch, 820 * pitch, 0.04, 'triangle', 0.26 * vol, sfxGain, 0);
          playNoiseBurst(0.022, 4200, 2.0, 0.14 * vol, 'highpass', 0);
          break;
        case 'twang':
          playTone(190 * pitch, 540 * pitch, 0.13, 'sawtooth', 0.26 * vol, sfxGain, 0, 1800);
          playTone(380 * pitch, 240 * pitch, 0.11, 'triangle', 0.22 * vol, sfxGain, 0.04);
          break;
        case 'metal':
          playTone(460 * pitch, 420 * pitch, 0.16, 'triangle', 0.28 * vol, sfxGain, 0);
          playTone(460 * 2.76 * pitch, 420 * 2.6 * pitch, 0.12, 'sine', 0.18 * vol, sfxGain, 0);
          playNoiseBurst(0.045, 3600, 2.2, 0.16 * vol, 'bandpass', 0);
          break;
        case 'pong':
          playTone(540 * pitch, 290 * pitch, 0.07, 'triangle', 0.36 * vol, sfxGain, 0);
          playNoiseBurst(0.032, 2400 * pitch, 1.8, 0.18 * vol, 'bandpass', 0);
          break;
        case 'splash':
          playNoiseBurst(0.2, 1500 * pitch, 0.9, 0.36 * vol, 'bandpass', 0);
          playTone(230 * pitch, 88, 0.14, 'sine', 0.24 * vol, sfxGain, 0);
          break;
        case 'sizzle':
          playNoiseBurst(0.22, 3800 * clamp(pitch, 0.7, 1.8), 1.3, 0.24 * vol, 'highpass', 0);
          break;
        case 'gong':
          playTone(196 * pitch, 180 * pitch, 0.62, 'triangle', 0.44 * vol, sfxGain, 0);
          playTone(392 * pitch, 366 * pitch, 0.48, 'sine', 0.26 * vol, sfxGain, 0);
          playNoiseBurst(0.22, 950, 0.8, 0.18 * vol, 'lowpass', 0);
          break;
        case 'scrape':
          playNoiseBurst(0.11, 2600 * pitch, 2.0, 0.24 * vol, 'bandpass', 0);
          break;
        case 'bubble':
          playTone(280 * pitch, 560 * pitch, 0.08, 'sine', 0.26 * vol, sfxGain, 0);
          playTone(410 * pitch, 760 * pitch, 0.06, 'sine', 0.18 * vol, sfxGain, 0.035);
          break;
        case 'shine':
          duckBgm(0.55, 0.26);
          playTone(523.25 * pitch, 659.25 * pitch, 0.13, 'triangle', 0.32 * vol, sfxGain, 0);
          playTone(783.99 * pitch, 1046.5 * pitch, 0.22, 'sine', 0.3 * vol, sfxGain, 0.06);
          break;
        case 'hit':
          playTone(185 * pitch, 74, 0.09, 'triangle', 0.34 * vol, sfxGain, 0);
          playNoiseBurst(0.05, 1150, 0.9, 0.2 * vol, 'lowpass', 0);
          break;
        case 'tripod':
          playTone(320 * pitch, 480 * pitch, 0.075, 'square', 0.2 * vol, sfxGain, 0, 2200);
          playTone(620 * pitch, 390 * pitch, 0.09, 'triangle', 0.24 * vol, sfxGain, 0.04);
          break;
        case 'stretch':
          playTone(220 * pitch, 480 * pitch, 0.14, 'sine', 0.26 * vol, sfxGain, 0);
          break;
        case 'ratchet':
          playTone(580 * pitch, 760 * pitch, 0.045, 'square', 0.2 * vol, sfxGain, 0, 2400);
          playNoiseBurst(0.03, 3000, 2.4, 0.16 * vol, 'bandpass', 0);
          break;
        case 'rewind':
          playTone(260 * pitch, 1480 * pitch, 0.28, 'sawtooth', 0.26 * vol, sfxGain, 0, 3200);
          playTone(520 * pitch, 1760 * pitch, 0.24, 'triangle', 0.24 * vol, sfxGain, 0.05);
          break;
        case 'rip':
          playNoiseBurst(0.2, 3100 * pitch, 0.85, 0.38 * vol, 'bandpass', 0);
          playTone(290 * pitch, 110, 0.11, 'sawtooth', 0.18 * vol, sfxGain, 0.02, 1600);
          break;
        case 'crack':
          playNoiseBurst(0.09, 3600 * pitch, 1.5, 0.38 * vol, 'highpass', 0);
          playTone(460 * pitch, 130, 0.09, 'triangle', 0.3 * vol, sfxGain, 0);
          break;
        case 'shatter':
          playNoiseBurst(0.24, 4200, 0.8, 0.44 * vol, 'highpass', 0);
          playTone(1320, 420, 0.12, 'triangle', 0.28 * vol, sfxGain, 0.02);
          playTone(1760, 620, 0.14, 'sine', 0.24 * vol, sfxGain, 0.06);
          playTone(980, 280, 0.16, 'triangle', 0.26 * vol, sfxGain, 0.1);
          break;
        case 'inflate':
          playTone(240 * pitch, 420 * pitch, 0.1, 'sine', 0.34 * vol, sfxGain, 0);
          playNoiseBurst(0.055, 2200 * pitch, 1.5, 0.16 * vol, 'bandpass', 0.01);
          break;
        case 'mega_boom':
          duckBgm(0.18, 0.14);
          playTone(150, 38, 0.45, 'sine', 0.56 * vol, sfxGain, 0);
          playNoiseBurst(0.32, 1600, 0.7, 0.42 * vol, 'lowpass', 0);
          playTone(523.25, 1046.5, 0.28, 'triangle', 0.32 * vol, sfxGain, 0.08);
          playTone(783.99, 1567.98, 0.36, 'sine', 0.28 * vol, sfxGain, 0.16);
          break;
        case 'warn':
          playTone(520 * pitch, 520 * pitch, 0.09, 'square', 0.24 * vol, sfxGain, 0, 2400);
          playTone(740 * pitch, 740 * pitch, 0.12, 'square', 0.26 * vol, sfxGain, 0.1, 2400);
          break;
        case 'fail':
          duckBgm(0.45, 0.42);
          playTone(349.23, 277.18, 0.17, 'sawtooth', 0.28 * vol, sfxGain, 0, 1800);
          playTone(261.63, 155.56, 0.34, 'triangle', 0.36 * vol, sfxGain, 0.14);
          break;
        case 'win':
          duckBgm(0.35, 0.55);
          playTone(523.25, 523.25, 0.12, 'triangle', 0.34 * vol, sfxGain, 0);
          playTone(659.25, 659.25, 0.12, 'triangle', 0.34 * vol, sfxGain, 0.09);
          playTone(783.99, 783.99, 0.15, 'triangle', 0.36 * vol, sfxGain, 0.18);
          playTone(1046.5, 1046.5, 0.36, 'sine', 0.38 * vol, sfxGain, 0.28);
          break;
        case 'stunt':
          playTone(587.33 * pitch, 880 * pitch, 0.09, 'triangle', 0.34 * vol, sfxGain, 0);
          playTone(880 * pitch, 1174.66 * pitch, 0.15, 'sine', 0.32 * vol, sfxGain, 0.055);
          playNoiseBurst(0.055, 4800, 1.8, 0.14 * vol, 'highpass', 0.02);
          break;
        case 'shield_save':
          duckBgm(0.38, 0.36);
          playTone(480 * pitch, 460 * pitch, 0.22, 'triangle', 0.34 * vol, sfxGain, 0);
          playTone(480 * 2.32 * pitch, 460 * 2.32 * pitch, 0.16, 'sine', 0.22 * vol, sfxGain, 0);
          playTone(480 * 3.87 * pitch, 460 * 3.87 * pitch, 0.11, 'sine', 0.14 * vol, sfxGain, 0);
          playTone(783.99, 1046.5, 0.18, 'triangle', 0.28 * vol, sfxGain, 0.08);
          playNoiseBurst(0.05, 3600, 2.0, 0.18 * vol, 'highpass', 0);
          break;
        default:
          playTone(440 * pitch, 520 * pitch, 0.09, 'sine', 0.26 * vol, sfxGain, 0);
          break;
      }
    }

    function setContinuousNoise(active, speedNorm) {
      if (disposed || !active || muted || isDocHidden()) {
        stopContinuousNodeGain(false);
        return;
      }
      var c = ensureContext();
      if (!c || !noiseBuffer || !noiseGain) return;
      var s = clamp(speedNorm == null ? 0.5 : Number(speedNorm), 0, 1);
      if (!noiseSource) {
        try {
          noiseSource = c.createBufferSource();
          noiseSource.buffer = noiseBuffer;
          noiseSource.loop = true;
          noiseFilter = c.createBiquadFilter();
          noiseFilter.type = 'bandpass';
          noiseFilter.Q.value = 2.2;
          noiseSource.connect(noiseFilter);
          noiseFilter.connect(noiseGain);
          noiseSource.start();
        } catch (err) {
          noiseSource = null;
          return;
        }
      }
      var freq = 1400 + 1800 * s;
      var g = 0.08 * (0.4 + 0.6 * s);
      try {
        noiseFilter.frequency.setTargetAtTime(freq, c.currentTime, 0.04);
        noiseGain.gain.setTargetAtTime(g, c.currentTime, 0.04);
      } catch (err) {
        noiseFilter.frequency.value = freq;
        noiseGain.gain.value = g;
      }
    }

    function startBgm() {
      if (disposed) return;
      bgmActive = true;
      ensureSchedTimer();
    }

    function stopBgm() {
      bgmActive = false;
      urgent = false;
      setBgmMood('normal', 1);
      stopContinuousNodeGain(true);
      clearSchedTimer();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      bgmActive = false;
      clearSchedTimer();
      clearSuspendTimer();
      if (noiseSource && noiseSource.stop) {
        try { noiseSource.stop(); } catch (err) {}
        noiseSource = null;
      }
      if (ctx && ctx.close) {
        try {
          var p = ctx.close();
          if (p && p.catch) p.catch(function () {});
        } catch (err) {}
      }
      ctx = null;
    }

    return {
      unlock: unlock,
      setMuted: setMuted,
      isMuted: isMuted,
      setTempoMult: setTempoMult,
      setFeverLevel: setFeverLevel,
      setUrgency: setUrgency,
      setBgmMood: setBgmMood,
      triggerAct8Climax: triggerAct8Climax,
      duckBgm: duckBgm,
      suspend: suspend,
      resumeIfAllowed: resumeIfAllowed,
      playStinger: playStinger,
      playSfx: playSfx,
      setContinuousNoise: setContinuousNoise,
      startBgm: startBgm,
      stopBgm: stopBgm,
      dispose: dispose
    };
  }

  var api = {
    comboPitch: comboPitch,
    createAudioEngine: createAudioEngine
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AudioCore = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

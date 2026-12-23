(function (global) {
  'use strict';

  var PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
  var PAN_SLOTS = [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54];

  var ctx = null;
  var masterGain = null;
  var sfxGain = null;
  var uiGain = null;
  var panBuses = [];
  var noiseBuffer = null;
  var muted = false;
  var initialized = false;
  var visBound = false;
  var tensionAcc = 0;
  var tensionStep = 0;

  function resetTensionState() {
    tensionAcc = 0;
    tensionStep = 0;
  }

  function jitter(rate) {
    var span = rate || 0.04;
    return 1 + (Math.random() * 2 - 1) * span;
  }

  function suspendCtx() {
    resetTensionState();
    if (!ctx) return;
    try {
      if (ctx.state === 'running') {
        var ps = ctx.suspend();
        if (ps && typeof ps.catch === 'function') ps.catch(function () {});
      }
    } catch (e) {}
  }

  function resumeCtx() {
    if (!ctx || muted) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      if (ctx.state === 'suspended') {
        var pr = ctx.resume();
        if (pr && typeof pr.catch === 'function') pr.catch(function () {});
      }
    } catch (e) {}
  }

  function ensureContext() {
    if (muted) return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (!ctx) {
      var AC = global && (global.AudioContext || global.webkitAudioContext);
      if (!AC) return null;
      try {
        ctx = new AC();
        var hpf = ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 35;

        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.12;

        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.78;

        sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.86;

        uiGain = ctx.createGain();
        uiGain.gain.value = 0.78;

        sfxGain.connect(masterGain);
        uiGain.connect(masterGain);

        // Warm maple workbench 2-tap early reflection (strictly upstream of masterGain -> 100% muted on mute!)
        try {
          if (typeof ctx.createDelay === 'function') {
            var erLpf = ctx.createBiquadFilter();
            erLpf.type = 'lowpass';
            erLpf.frequency.value = 2400;
            erLpf.Q.value = 0.707;

            var erDelay1 = ctx.createDelay(0.05);
            erDelay1.delayTime.value = 0.016;
            var erGain1 = ctx.createGain();
            erGain1.gain.value = 0.11;

            var erDelay2 = ctx.createDelay(0.05);
            erDelay2.delayTime.value = 0.031;
            var erGain2 = ctx.createGain();
            erGain2.gain.value = 0.075;

            sfxGain.connect(erLpf);
            erLpf.connect(erDelay1);
            erDelay1.connect(erGain1);
            erLpf.connect(erDelay2);
            erDelay2.connect(erGain2);

            if (typeof ctx.createStereoPanner === 'function') {
              var erPanL = ctx.createStereoPanner();
              erPanL.pan.value = -0.28;
              var erPanR = ctx.createStereoPanner();
              erPanR.pan.value = 0.28;
              erGain1.connect(erPanL);
              erPanL.connect(masterGain);
              erGain2.connect(erPanR);
              erPanR.connect(masterGain);
            } else {
              erGain1.connect(masterGain);
              erGain2.connect(masterGain);
            }
          }
        } catch (erErr) {}

        masterGain.connect(hpf);
        hpf.connect(comp);
        comp.connect(ctx.destination);

        // Pre-allocate 7 static near-field stereo pan buses (zero per-shot node allocation)
        panBuses = [];
        if (typeof ctx.createStereoPanner === 'function') {
          for (var pi = 0; pi < PAN_SLOTS.length; pi++) {
            var pNode = ctx.createStereoPanner();
            pNode.pan.value = PAN_SLOTS[pi];
            pNode.connect(sfxGain);
            panBuses.push(pNode);
          }
        }

        // Pre-bake 1.0s reusable white noise buffer for randomized metallic transients
        var len = Math.floor(ctx.sampleRate * 1.0);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = noiseBuffer.getChannelData(0);
        for (var i = 0; i < len; i++) {
          ch[i] = Math.random() * 2 - 1;
        }
        initialized = true;
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      resumeCtx();
    }
    return ctx;
  }

  function getSfxBus(logicalX) {
    if (!panBuses.length || typeof logicalX !== 'number') return sfxGain;
    var norm = Math.max(0, Math.min(1, logicalX / 360));
    var idx = Math.max(0, Math.min(panBuses.length - 1, Math.round(norm * (panBuses.length - 1))));
    return panBuses[idx];
  }

  function bindVisibility() {
    if (visBound || typeof document === 'undefined') return;
    visBound = true;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        suspendCtx();
      } else {
        resumeCtx();
      }
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', suspendCtx);
      window.addEventListener('pageshow', resumeCtx);
      window.addEventListener('blur', suspendCtx);
      window.addEventListener('focus', resumeCtx);
    }
  }

  function playNoiseBurst(c, bus, startTime, duration, filterFreq, q, gainPeak) {
    if (!noiseBuffer) return;
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(q || 2.5, startTime);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.onended = function () {
      try {
        src.disconnect();
        filter.disconnect();
        g.disconnect();
      } catch (e) {}
    };
    var maxOff = Math.max(0, (noiseBuffer.duration || 1.0) - duration - 0.04);
    var offset = Math.random() * maxOff;
    src.start(startTime, offset, duration + 0.015);
  }

  function playNoiseSweep(c, bus, startTime, duration, fStart, fEnd, q, gainPeak, filterType) {
    if (!noiseBuffer) return;
    var src = c.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = c.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(Math.max(80, fStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), startTime + duration);
    filter.Q.setValueAtTime(q || 3.0, startTime);
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.exponentialRampToValueAtTime(gainPeak, startTime + Math.min(0.008, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.onended = function () {
      try {
        src.disconnect();
        filter.disconnect();
        g.disconnect();
      } catch (e) {}
    };
    var maxOff = Math.max(0, (noiseBuffer.duration || 1.0) - duration - 0.04);
    src.start(startTime, Math.random() * maxOff, duration + 0.02);
  }

  function playTone(c, bus, type, fStart, fEnd, startTime, duration, gainPeak) {
    var osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, fStart), startTime);
    if (fEnd && fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), startTime + duration);
    }
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.exponentialRampToValueAtTime(gainPeak, startTime + Math.min(0.007, duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(g);
    g.connect(bus);
    osc.onended = function () {
      try {
        osc.disconnect();
        g.disconnect();
      } catch (e) {}
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  var S5Audio = {
    init: function () {
      bindVisibility();
      return ensureContext();
    },

    setMuted: function (flag) {
      muted = !!flag;
      if (muted) resetTensionState();
      if (masterGain && ctx) {
        try {
          var nowT = ctx.currentTime;
          if (typeof masterGain.gain.cancelScheduledValues === 'function') {
            masterGain.gain.cancelScheduledValues(nowT);
          }
          masterGain.gain.setValueAtTime(muted ? 0 : 0.78, nowT);
        } catch (e) {}
      }
      if (muted) {
        suspendCtx();
      } else {
        resumeCtx();
      }
    },

    resetTension: function () {
      resetTensionState();
    },

    // RAF-driven zero-leak adaptive tension bed (0 setInterval, NEVER calls ensureContext!)
    tickTension: function (dt, level) {
      if (level <= 0 || muted || !ctx || ctx.state !== 'running' || (typeof document !== 'undefined' && document.hidden)) {
        resetTensionState();
        return;
      }
      var period = level >= 2 ? 0.48 : 0.62;
      tensionAcc += dt;
      if (tensionAcc < period) return;
      tensionAcc = tensionAcc % period;

      var t = ctx.currentTime;
      var alt = (tensionStep & 1) ? 0.89 : 1.0;
      if (level === 1) {
        // 4/5 danger: subtle 96.8 BPM mechanical escapement + soft even low-pulse
        playNoiseBurst(ctx, uiGain, t, 0.008, 3600 * alt, 6.5, 0.055);
        playTone(ctx, uiGain, 'triangle', 740 * alt, 520 * alt, t, 0.022, 0.042);
        if ((tensionStep & 1) === 0) {
          playTone(ctx, sfxGain, 'sine', 92, 54, t, 0.075, 0.085);
        }
      } else {
        // 5/5 rescue window: crisp 125 BPM escapement + warm Lub-Dub heartbeat
        playNoiseBurst(ctx, uiGain, t, 0.009, 4100 * alt, 6.0, 0.068);
        playTone(ctx, uiGain, 'triangle', 880 * alt, 640 * alt, t, 0.024, 0.052);
        playTone(ctx, sfxGain, 'sine', 108, 58, t, 0.085, 0.12);
        playTone(ctx, sfxGain, 'sine', 88, 50, t + 0.13, 0.075, 0.08);
      }
      tensionStep++;
    },

    isMuted: function () {
      return muted;
    },

    isInitialized: function () {
      return initialized;
    },

    // ASMR metallic ratchet unscrew clicks with near-field stereo panning
    playUnscrew: function (combo, holeIndex, logicalX, isFever) {
      bindVisibility();
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var holeBoost = (typeof holeIndex === 'number' && holeIndex >= 0) ? (holeIndex * 0.12) : 0;
      var feverBoost = isFever ? 1.12 : 1.0;
      var pitch = jitter(0.03) * (1 + Math.min(combo || 0, 8) * 0.035 + holeBoost) * feverBoost;
      playNoiseBurst(c, bus, t, 0.015, 3100 * pitch, 5.0, 0.24);
      playNoiseBurst(c, bus, t + 0.025, 0.015, 3900 * pitch, 5.5, 0.26);
      playNoiseBurst(c, bus, t + 0.048, 0.019, 4700 * pitch, 5.0, 0.28);
      playTone(c, bus, 'sine', 190 * pitch, 110, t, 0.035, 0.12);
      playTone(c, bus, 'triangle', 480 * pitch, 860 * pitch, t + 0.058, 0.08, 0.22);
      if (holeIndex === 2 || isFever) {
        playTone(c, bus, 'sine', 987.77 * feverBoost * jitter(0.02), 1174.66 * feverBoost, t + 0.074, 0.095, 0.14);
      }
    },

    playBoxLand: function (fillCount, logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var idx = Math.max(0, Math.min(PENTATONIC.length - 1, (fillCount || 1) - 1));
      var freq = PENTATONIC[idx] * jitter(0.025);
      playTone(c, bus, 'sine', freq, freq * 1.015, t, 0.13, 0.25);
      playTone(c, bus, 'triangle', freq * 2, freq * 1.98, t, 0.055, 0.11);
      playNoiseBurst(c, bus, t, 0.014, 4800, 3.8, 0.16);
    },

    playStagingLand: function (usedCount, logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var f = (285 + (usedCount || 1) * 26) * jitter(0.03);
      playTone(c, bus, 'triangle', f, f * 0.72, t, 0.085, 0.22);
      playNoiseBurst(c, bus, t, 0.018, 1650, 2.2, 0.17);
      if (usedCount === 4) {
        playTone(c, uiGain, 'triangle', 840, 820, t + 0.075, 0.07, 0.14);
        playTone(c, uiGain, 'triangle', 630, 610, t + 0.165, 0.085, 0.14);
      }
    },

    playReserveLand: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var p = jitter(0.04);
      playTone(c, uiGain, 'sine', 620 * p, 920 * p, t, 0.07, 0.16);
      playNoiseBurst(c, uiGain, t, 0.012, 3400 * p, 3.5, 0.11);
    },

    playRescueAlarm: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, uiGain, 'triangle', 587.33, 440, t, 0.11, 0.20);
      playTone(c, uiGain, 'triangle', 587.33, 440, t + 0.13, 0.14, 0.22);
      playTone(c, sfxGain, 'sine', 120, 68, t, 0.18, 0.24);
    },

    playRescueSaved: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, uiGain, 'sine', 523.25, 523.25, t, 0.14, 0.18);
      playTone(c, uiGain, 'sine', 659.25, 659.25, t + 0.06, 0.16, 0.18);
      playTone(c, uiGain, 'triangle', 1046.5, 1046.5, t + 0.12, 0.22, 0.20);
    },

    playRescueAirdrop: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playNoiseBurst(c, uiGain, t, 0.065, 2200, 1.8, 0.14);
      playTone(c, uiGain, 'sine', 783.99, 1046.5, t + 0.03, 0.15, 0.16);
    },

    // ---- Special Mechanic Bespoke ASMR Cues ----
    // 1. Blind-review kraft paper rip + metallic reveal flip
    playBlindRip: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.04);
      playNoiseSweep(c, bus, t, 0.095, 1900 * p, 5400 * p, 3.2, 0.24, 'bandpass');
      playNoiseBurst(c, bus, t + 0.032, 0.014, 4600 * p, 4.5, 0.14);
      playNoiseBurst(c, bus, t + 0.064, 0.014, 6100 * p, 4.5, 0.14);
      playTone(c, bus, 'sine', 783.99 * p, 880 * p, t + 0.10, 0.09, 0.18);
      playTone(c, bus, 'triangle', 1567.98 * p, 1567.98 * p, t + 0.105, 0.06, 0.09);
    },

    // 2a. Taut steel-brass chain clank when tapping a chain-locked bolt
    playChainTaut: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.04);
      playNoiseBurst(c, bus, t, 0.032, 2400 * p, 7.5, 0.18);
      playTone(c, bus, 'triangle', 420 * p, 360 * p, t, 0.055, 0.18);
      playTone(c, bus, 'sine', 617 * p, 580 * p, t + 0.006, 0.06, 0.14);
      playTone(c, bus, 'sine', 520 * p, 480 * p, t + 0.065, 0.045, 0.09);
    },

    // 2b. Crisp metallic chain snap + tumbling link pings
    playChainSnap: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.03);
      playNoiseBurst(c, bus, t, 0.022, 5800 * p, 4.0, 0.28);
      playTone(c, bus, 'triangle', 2100 * p, 680 * p, t, 0.055, 0.20);
      playTone(c, bus, 'sine', 1180 * p, 1140 * p, t + 0.028, 0.075, 0.14);
      playTone(c, bus, 'sine', 1735 * p, 1680 * p, t + 0.034, 0.06, 0.10);
      playTone(c, bus, 'sine', 920 * p, 890 * p, t + 0.078, 0.065, 0.11);
      playTone(c, bus, 'sine', 659.25, 987.77, t + 0.095, 0.11, 0.15);
    },

    // 3a. Advisor wax-seal crack decrement (ascending semitone domino support)
    playAdvisorCrack: function (logicalX, remaining, cascadeStep) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var semi = Math.pow(2, Math.min(cascadeStep || 0, 6) / 12);
      var p = jitter(0.03) * (remaining <= 1 ? 1.14 : 1.0) * semi;
      playNoiseBurst(c, bus, t, 0.024, 3400 * p, 4.8, 0.23);
      playTone(c, bus, 'triangle', 980 * p, 440 * p, t, 0.048, 0.17);
      playNoiseBurst(c, bus, t + 0.038, 0.016, 4600 * p, 5.0, 0.12);
    },

    // 3b. Advisor wax-seal full shatter & ascending harmonic release chime
    playAdvisorShatter: function (logicalX, cascadeStep) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var semi = Math.pow(2, Math.min(cascadeStep || 0, 6) / 12);
      var p = jitter(0.03) * semi;
      playTone(c, bus, 'sine', 230 * p, 85, t, 0.07, 0.21);
      playNoiseSweep(c, bus, t, 0.085, 2200 * p, 6200 * p, 2.8, 0.24, 'bandpass');
      playTone(c, bus, 'sine', 1640 * p, 1580 * p, t + 0.025, 0.06, 0.11);
      playTone(c, bus, 'sine', 2180 * p, 2100 * p, t + 0.055, 0.06, 0.09);
      playTone(c, bus, 'sine', 783.99 * semi, 783.99 * semi, t + 0.075, 0.15, 0.15);
      playTone(c, bus, 'sine', 1046.5 * semi, 1046.5 * semi, t + 0.095, 0.17, 0.15);
    },

    playBoxSeal: function (comboStreak, logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var step = Math.max(0, Math.min(PENTATONIC.length - 1, (comboStreak || 1) - 1));
      playTone(c, bus, 'sine', 165, 54, t, 0.115, 0.35);
      playNoiseBurst(c, bus, t, 0.036, 2600, 2.0, 0.29);
      var root = PENTATONIC[step] * jitter(0.015);
      playTone(c, bus, 'triangle', root, root, t + 0.035, 0.22, 0.20);
      playTone(c, bus, 'sine', root * 1.25, root * 1.25, t + 0.075, 0.22, 0.18);
      playTone(c, bus, 'sine', root * 1.5, root * 1.5, t + 0.115, 0.26, 0.19);
      if (step >= 2) {
        // Fever harmonic shimmer overtones (octave + 10th metallic bell)
        playTone(c, bus, 'sine', root * 2.0, root * 2.0, t + 0.15, 0.22, 0.105);
        playTone(c, bus, 'sine', root * 2.5, root * 2.5, t + 0.185, 0.20, 0.075);
      }
    },

    playHingeSwing: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.05);
      playTone(c, bus, 'triangle', 340 * p, 205 * p, t, 0.13, 0.16);
      playNoiseBurst(c, bus, t + 0.015, 0.042, 2300 * p, 5.2, 0.12);
    },

    // Area-resonant acrylic plate shatter & fall (slim bar crisp 1.24x -> large disc/rect deep 0.80x)
    playPlateFall: function (logicalX, plateArea) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.04);
      var normArea = Math.max(0, Math.min(1, ((plateArea || 10000) - 6200) / 8000));
      var sizeScale = 1.24 - normArea * 0.44;
      var durScale = 0.86 + normArea * 0.30;
      playNoiseBurst(c, bus, t, 0.042 * durScale, 2150 * sizeScale * p, 2.6, 0.25);
      playTone(c, bus, 'sine', 1480 * sizeScale * p, 1310 * sizeScale * p, t, 0.055 * durScale, 0.115);
      playTone(c, bus, 'sine', 380 * sizeScale * p, 148 * sizeScale * p, t, 0.14 * durScale, 0.18 + normArea * 0.05);
      playNoiseBurst(c, bus, t + 0.102 + normArea * 0.022, 0.024, 1780 * sizeScale * p, 3.1, 0.11 + normArea * 0.03);
    },

    playDrill: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, sfxGain, 'triangle', 290, 860, t, 0.17, 0.18);
      playNoiseBurst(c, sfxGain, t, 0.15, 3400, 3.2, 0.22);
    },

    playProp: function (type) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      if (type === 'packBox1') {
        this.playDrill();
        playTone(c, uiGain, 'triangle', 659.25, 987.77, t + 0.11, 0.16, 0.18);
      } else if (type === 'clearStaging') {
        playTone(c, uiGain, 'sine', 523.25, 1046.5, t, 0.17, 0.20);
        playTone(c, uiGain, 'triangle', 783.99, 1318.5, t + 0.055, 0.18, 0.16);
      } else {
        playTone(c, uiGain, 'triangle', 587.33, 880, t, 0.12, 0.18);
        playTone(c, uiGain, 'sine', 880, 1174.66, t + 0.085, 0.16, 0.18);
      }
    },

    playLocked: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.05);
      playTone(c, bus, 'sine', 210 * p, 98 * p, t, 0.06, 0.18);
      playNoiseBurst(c, bus, t, 0.018, 880 * p, 3.0, 0.14);
    },

    playClick: function () {
      bindVisibility();
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, uiGain, 'sine', 640 * jitter(0.03), 760, t, 0.042, 0.14);
    },

    playWin: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        playTone(c, sfxGain, 'triangle', notes[i], notes[i] * 1.005, t + i * 0.072, 0.28, 0.21);
      }
    },

    playScoreTick: function (progress) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var u = Math.max(0, Math.min(1, progress || 0));
      var freq = 680 + u * 440;
      playTone(c, uiGain, 'triangle', freq, freq * 1.04, t, 0.032, 0.065);
    },

    playStampSlam: function (isWin) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, sfxGain, 'sine', 145, 46, t, 0.12, 0.30);
      playNoiseBurst(c, sfxGain, t, 0.022, 2400, 2.4, 0.18);
      if (isWin) {
        playTone(c, uiGain, 'triangle', 659.25, 659.25, t + 0.04, 0.16, 0.13);
        playTone(c, uiGain, 'sine', 987.77, 987.77, t + 0.075, 0.19, 0.13);
      }
    },

    playFeverTrigger: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playNoiseSweep(c, sfxGain, t, 0.16, 1600, 5600, 2.4, 0.18, 'bandpass');
      playTone(c, sfxGain, 'triangle', 523.25, 523.25, t, 0.16, 0.18);
      playTone(c, sfxGain, 'triangle', 659.25, 659.25, t + 0.055, 0.18, 0.18);
      playTone(c, sfxGain, 'sine', 783.99, 783.99, t + 0.11, 0.20, 0.18);
      playTone(c, sfxGain, 'sine', 1046.5, 1046.5, t + 0.165, 0.28, 0.20);
    },

    playFeverMagnet: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      var p = jitter(0.03);
      playTone(c, bus, 'sine', 420 * p, 1240 * p, t, 0.13, 0.17);
      playNoiseSweep(c, bus, t, 0.11, 1800 * p, 4800 * p, 3.0, 0.13, 'bandpass');
    },

    playRushSuccess: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      playTone(c, bus, 'triangle', 880, 880, t, 0.16, 0.20);
      playTone(c, bus, 'sine', 1174.66, 1174.66, t + 0.065, 0.18, 0.20);
      playTone(c, bus, 'sine', 1567.98, 1567.98, t + 0.13, 0.26, 0.18);
      playNoiseBurst(c, bus, t + 0.06, 0.02, 5200, 3.8, 0.12);
    },

    playRushExpire: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, sfxGain, 'sine', 155, 58, t, 0.14, 0.28);
      playNoiseBurst(c, sfxGain, t, 0.028, 1900, 2.5, 0.18);
      playTone(c, uiGain, 'triangle', 460, 280, t, 0.12, 0.16);
      playTone(c, uiGain, 'triangle', 310, 195, t + 0.11, 0.15, 0.18);
    },

    playDebtClear: function (logicalX) {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      var bus = getSfxBus(logicalX);
      playTone(c, bus, 'sine', 659.25, 659.25, t, 0.12, 0.18);
      playTone(c, bus, 'triangle', 987.77, 1318.51, t + 0.06, 0.18, 0.18);
    },

    playLose: function () {
      var c = ensureContext();
      if (!c) return;
      var t = c.currentTime;
      playTone(c, sfxGain, 'triangle', 340, 220, t, 0.18, 0.20);
      playTone(c, sfxGain, 'sine', 215, 130, t + 0.18, 0.28, 0.22);
    }
  };

  bindVisibility();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Audio;
  }
  if (global) {
    global.S5Audio = S5Audio;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));

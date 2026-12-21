(function (root) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var bgmGain = null;
  var bgmDuckGain = null;
  var sfxGain = null;
  var uiGain = null;
  var noiseBuffer = null;

  var muted = false;
  var bgmMuted = false;
  var suspended = false;
  var endStingerNodes = [];

  // =========================================================================
  // 64-Step (4-Bar) Adaptive Electro-Swing BGM + Zero-Alloc Hardware Beat Clock
  // =========================================================================
  var GRID_SLOTS = 16;
  var scheduledGrid = [];
  for (var gi = 0; gi < GRID_SLOTS; gi++) {
    scheduledGrid.push({ stepTotal: -1, time: 0, stepDur: 0.125 });
  }
  var gridWriteIdx = 0;

  var beatStateOut = {
    beatAccum: 0,
    beatIdx: 0,
    beatPhase: 0,
    kickPulse: 0,
    offbeatPulse: 0,
    barPhase: 0,
    barIdx: 0,
    isBar4Fill: false,
    fillProgress: 0,
    bar1Crash: 0,
    bpm: 116
  };

  var bgmState = {
    running: false,
    timerId: null,
    mood: 'CHILL',
    sealed: false,
    urgent: false,
    skin: 'penguin',
    bpm: 116,
    targetBpm: 116,
    stepIdx: 0,
    stepTotal: 0,
    nextNoteTime: 0,
    beatAccum: 0,
    lastBeatCalcMs: (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(),
    lastAudioTime: 0
  };

  // Complete C Minor / C Major Pitch Table (Hz) — includes D2, E2, B2, B3, B4!
  var N = {
    C2: 65.41, D2: 73.42, Eb2: 77.78, E2: 82.41, F2: 87.31, G2: 98.00, Ab2: 103.83, A2: 110.00, Bb2: 116.54, B2: 123.47,
    C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196.00, Ab3: 207.65, A3: 220.00, Bb3: 233.08, B3: 246.94,
    C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392.00, Ab4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
    C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, G5: 783.99, Ab5: 830.61, A5: 880.00, Bb5: 932.33,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98
  };

  var PENTATONIC_STAMP = [N.C4, N.Eb4, N.F4, N.G4, N.Bb4, N.C5, N.Eb5, N.F5, N.G5, N.Bb5];
  var MAJOR_SWEEP_SCALE = [
    N.C4, N.D4, N.E4, N.G4, N.A4,
    N.C5, N.D5, N.E5, N.G5, N.A5,
    N.C6, N.D6, N.E6, N.G6
  ];

  // 4-Bar (64-step) Walking Bass: Cm7 -> Cm7/Fm7 -> AbMaj7/Fm7 -> Gm7
  var BASS_MINOR = [
    N.C2, 0, 0, N.C2,    N.Eb2, 0, N.F2, 0,    N.G2, 0, N.F2, 0,     N.Eb2, 0, N.Bb2, 0,
    N.C2, 0, N.C3, 0,    N.Bb2, 0, N.G2, 0,    N.F2, 0, N.Eb2, 0,    N.F2, 0, N.G2, 0,
    N.Ab2, 0, 0, N.Ab2,  N.C3, 0, N.Bb2, 0,    N.F2, 0, N.Ab2, 0,    N.G2, 0, N.F2, 0,
    N.G2, 0, N.Bb2, 0,   N.C3, 0, N.Bb2, 0,    N.G2, 0, N.F2, 0,     N.Eb2, 0, N.G2, 0
  ];

  // 4-Bar Celebratory C-Major Disco Bass with True Leading-Tone Walk (G2 -> A2 -> B2 -> C2!)
  var BASS_SEALED = [
    N.C2, 0, N.C3, 0,  N.E2, 0, N.G2, 0,   N.A2, 0, N.G2, 0,   N.E2, 0, N.G2, 0,
    N.F2, 0, N.C3, 0,  N.G2, 0, N.A2, 0,   N.C3, 0, N.G2, 0,   N.E2, 0, N.G2, 0,
    N.A2, 0, N.E2, 0,  N.G2, 0, N.A2, 0,   N.D2, 0, N.F2, 0,   N.G2, 0, N.A2, 0,
    N.G2, 0, N.G2, 0,  N.F2, 0, N.E2, 0,   N.D2, 0, N.G2, 0,   N.A2, 0, N.B2, 0
  ];

  var LEAD_CHILL = [
    N.G4, 0, N.Eb4, 0,   0, N.F4, N.G4, 0,     N.Bb4, 0, N.G4, 0,    0, N.F4, N.Eb4, 0,
    N.C4, 0, N.Eb4, 0,   N.F4, 0, N.G4, 0,     N.C5, 0, N.Bb4, 0,    N.G4, 0, 0, 0,
    N.Eb5, 0, N.C5, 0,   0, N.Bb4, N.Ab4, 0,   N.G4, 0, N.F4, 0,     N.Eb4, 0, N.F4, 0,
    N.G4, 0, N.Bb4, 0,   N.C5, 0, N.Bb4, 0,    N.G4, 0, N.F4, 0,     N.Eb4, 0, 0, 0
  ];

  var LEAD_PANIC = [
    N.C5, 0, N.Bb4, N.C5,  0, N.G4, N.Bb4, 0,   N.C5, N.Eb5, N.C5, 0,  N.Bb4, 0, N.G4, 0,
    N.F4, 0, N.G4, N.Bb4,  0, N.C5, N.Eb5, 0,   N.F5, 0, N.Eb5, N.C5,  N.Bb4, 0, N.G4, 0,
    N.Ab4, 0, N.C5, N.Eb5, 0, N.F5, N.Eb5, 0,   N.C5, 0, N.Bb4, N.Ab4, 0, N.G4, N.F4, 0,
    N.G4, N.Bb4, N.C5, 0,  N.Eb5, 0, N.F5, 0,   N.G5, 0, N.F5, N.Eb5,  N.C5, 0, N.Bb4, 0
  ];

  var LEAD_SEALED = [
    N.E5, 0, N.C5, 0,    N.D5, 0, N.E5, 0,     N.G5, 0, N.E5, 0,     N.D5, 0, N.C5, 0,
    N.A4, 0, N.C5, 0,    N.D5, 0, N.E5, 0,     N.G5, 0, N.A5, 0,     N.G5, 0, 0, 0,
    N.A5, 0, N.G5, 0,    N.E5, 0, N.D5, 0,     N.C5, 0, N.D5, 0,     N.E5, 0, N.G5, 0,
    N.G5, 0, N.A5, 0,    N.C6, 0, N.A5, 0,     N.G5, 0, N.E5, 0,     N.D5, 0, 0, 0
  ];

  var CHORDS_MINOR = [
    [N.C4, N.Eb4, N.G4],
    [N.C4, N.F4, N.Bb4],
    [N.Ab3, N.C4, N.Eb4],
    [N.G3, N.Bb3, N.F4]
  ];

  var CHORDS_SEALED = [
    [N.C4, N.E4, N.G4],
    [N.F4, N.A4, N.C5],
    [N.A3, N.C4, N.E4],
    [N.G3, N.D4, N.G4]
  ];

  function getNowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function safeResume(c) {
    if (!c || typeof c.resume !== 'function') return;
    try {
      var p = c.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function safeSuspend(c) {
    if (!c || typeof c.suspend !== 'function') return;
    try {
      var p = c.suspend();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  function resetScheduledGrid() {
    for (var i = 0; i < GRID_SLOTS; i++) {
      scheduledGrid[i].stepTotal = -1;
      scheduledGrid[i].time = 0;
    }
    gridWriteIdx = 0;
  }

  function buildSharedNoiseBuffer(c) {
    var frames = Math.floor(c.sampleRate * 0.45);
    var buf = c.createBuffer(1, frames, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < frames; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function ensureContext() {
    if (suspended || typeof window === 'undefined') return null;
    if (typeof document !== 'undefined' && document.hidden) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -7.0;
        comp.knee.value = 6;
        comp.ratio.value = 10;
        comp.attack.value = 0.0025;
        comp.release.value = 0.11;

        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.90;

        bgmGain = ctx.createGain();
        bgmGain.gain.value = bgmMuted ? 0 : 0.56;

        bgmDuckGain = ctx.createGain();
        bgmDuckGain.gain.value = 1.0;

        sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.86;

        uiGain = ctx.createGain();
        uiGain.gain.value = 0.68;

        bgmGain.connect(bgmDuckGain);
        bgmDuckGain.connect(masterGain);
        sfxGain.connect(masterGain);
        uiGain.connect(masterGain);
        masterGain.connect(comp);
        comp.connect(ctx.destination);

        noiseBuffer = buildSharedNoiseBuffer(ctx);
        bgmState.lastAudioTime = ctx.currentTime;
      } catch (e) {
        ctx = null;
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended' && !muted) {
      safeResume(ctx);
    }
    return ctx;
  }

  function duckBgm(dipTo, holdSec) {
    if (!ctx || !bgmDuckGain || muted || bgmMuted) return;
    try {
      var now = ctx.currentTime;
      var target = typeof dipTo === 'number' ? dipTo : 0.30;
      var dur = typeof holdSec === 'number' ? holdSec : 0.40;
      bgmDuckGain.gain.cancelScheduledValues(now);
      bgmDuckGain.gain.setValueAtTime(Math.max(0.05, bgmDuckGain.gain.value), now);
      bgmDuckGain.gain.linearRampToValueAtTime(target, now + 0.02);
      bgmDuckGain.gain.setTargetAtTime(1.0, now + dur, 0.16);
    } catch (e) {}
  }

  function computeTargetBpm() {
    if (bgmState.sealed) return 124;
    if (bgmState.urgent || bgmState.mood === 'PANIC' || bgmState.mood === 'COCKY') return 130;
    if (bgmState.mood === 'SWEAT') return 122;
    return 116;
  }

  function recordGridMark(stepTotal, time, stepDur) {
    var slot = scheduledGrid[gridWriteIdx];
    slot.stepTotal = stepTotal;
    slot.time = time;
    slot.stepDur = stepDur;
    gridWriteIdx = (gridWriteIdx + 1) % GRID_SLOTS;
  }

  function scheduleBgmStep(step, t, stepDur) {
    if (!ctx || muted || bgmMuted) return;
    var swingOffset = (step % 2 === 1) ? stepDur * 0.12 : 0;
    var time = t + swingOffset;

    var isSealed = bgmState.sealed;
    var isHot = !isSealed && (bgmState.urgent || bgmState.mood === 'PANIC' || bgmState.mood === 'COCKY');
    var isMid = !isSealed && (bgmState.mood === 'SWEAT' || isHot);
    var isFill = (step >= 56 && step <= 63);
    var bar = (step >> 4) & 3;
    var skin = bgmState.skin;

    var kickHit = (step % 4 === 0 && !isFill) || (step === 56) || (isHot && !isFill && (step % 16 === 10 || step % 16 === 14));
    if (kickHit) {
      var kOsc = ctx.createOscillator();
      var kGain = ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(isHot ? 150 : 134, time);
      kOsc.frequency.exponentialRampToValueAtTime(44, time + 0.085);
      kGain.gain.setValueAtTime(0.0001, time);
      kGain.gain.linearRampToValueAtTime(step % 4 === 0 ? 0.42 : 0.28, time + 0.005);
      kGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.115);
      kOsc.connect(kGain);
      kGain.connect(bgmGain);
      kOsc.start(time);
      kOsc.stop(time + 0.125);
    }

    if (step === 0 && noiseBuffer) {
      var crSrc = ctx.createBufferSource();
      crSrc.buffer = noiseBuffer;
      var crFilt = ctx.createBiquadFilter();
      crFilt.type = 'highpass';
      crFilt.frequency.setValueAtTime(5200, time);
      var crGain = ctx.createGain();
      crGain.gain.setValueAtTime(0.0001, time);
      crGain.gain.linearRampToValueAtTime(0.12, time + 0.006);
      crGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.21);
      crSrc.connect(crFilt);
      crFilt.connect(crGain);
      crGain.connect(bgmGain);
      crSrc.start(time);
      crSrc.stop(time + 0.22);
    }

    var snareHit = (!isFill && (step % 8 === 4)) ||
      (isFill && ((isMid || isSealed) ? (step === 56 || step === 58 || step === 60 || step === 61 || step === 62 || step === 63)
                                      : (step === 58 || step === 60 || step === 62 || step === 63)));
    if (snareHit && noiseBuffer) {
      var snSrc = ctx.createBufferSource();
      snSrc.buffer = noiseBuffer;
      var snFilt = ctx.createBiquadFilter();
      snFilt.type = 'bandpass';
      var baseSnFreq = skin === 'suanniao' ? 2450 : (isSealed ? 2350 : 1950);
      var snFreq = isFill ? (1600 + (step - 56) * 145) : baseSnFreq;
      snFilt.frequency.setValueAtTime(snFreq, time);
      snFilt.Q.value = skin === 'suanniao' ? 2.4 : 1.8;
      var snGain = ctx.createGain();
      var snVol = isFill ? (0.14 + (step - 56) * 0.022) : (isMid ? 0.27 : 0.21);
      snGain.gain.setValueAtTime(0.0001, time);
      snGain.gain.linearRampToValueAtTime(snVol, time + 0.004);
      snGain.gain.exponentialRampToValueAtTime(0.0001, time + (isFill ? 0.06 : 0.075));
      snSrc.connect(snFilt);
      snFilt.connect(snGain);
      snGain.connect(bgmGain);
      snSrc.start(time);
      snSrc.stop(time + 0.085);
    }

    if (isFill && (step === 58 || step === 60 || step === 62)) {
      var tomHi = step === 58 ? 210 : (step === 60 ? 175 : 145);
      var tomLo = step === 58 ? 128 : (step === 60 ? 102 : 80);
      var tOsc = ctx.createOscillator();
      var tGain = ctx.createGain();
      tOsc.type = 'sine';
      tOsc.frequency.setValueAtTime(tomHi, time);
      tOsc.frequency.exponentialRampToValueAtTime(tomLo, time + 0.09);
      tGain.gain.setValueAtTime(0.0001, time);
      tGain.gain.linearRampToValueAtTime(0.24, time + 0.004);
      tGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.105);
      tOsc.connect(tGain);
      tGain.connect(bgmGain);
      tOsc.start(time);
      tOsc.stop(time + 0.115);
    }

    var hatHit = !isFill && ((step % 4 === 2) || ((isMid || isSealed) && (step % 2 === 1)));
    if (hatHit && noiseBuffer) {
      var hSrc = ctx.createBufferSource();
      hSrc.buffer = noiseBuffer;
      var hFilt = ctx.createBiquadFilter();
      hFilt.type = 'highpass';
      hFilt.frequency.setValueAtTime(6800, time);
      var hGain = ctx.createGain();
      var hPeak = (step % 4 === 2) ? 0.13 : 0.068;
      var hDur = (step % 4 === 2) ? 0.048 : 0.025;
      hGain.gain.setValueAtTime(0.0001, time);
      hGain.gain.linearRampToValueAtTime(hPeak, time + 0.002);
      hGain.gain.exponentialRampToValueAtTime(0.0001, time + hDur);
      hSrc.connect(hFilt);
      hFilt.connect(hGain);
      hGain.connect(bgmGain);
      hSrc.start(time);
      hSrc.stop(time + hDur + 0.01);
    }

    var bassArr = isSealed ? BASS_SEALED : BASS_MINOR;
    var bassFreq = bassArr[step % 64];
    if (bassFreq > 0) {
      var bOsc = ctx.createOscillator();
      var bFilt = ctx.createBiquadFilter();
      var bGain = ctx.createGain();
      bOsc.type = 'triangle';
      bOsc.frequency.setValueAtTime(bassFreq, time);
      bFilt.type = 'lowpass';
      var bCut = skin === 'hajimi' ? 1100 : (isHot ? 960 : 660);
      bFilt.frequency.setValueAtTime(bCut, time);
      bFilt.frequency.exponentialRampToValueAtTime(skin === 'hajimi' ? 260 : 220, time + stepDur * 1.4);
      if (skin === 'hajimi') bFilt.Q.value = 2.6;
      bGain.gain.setValueAtTime(0.0001, time);
      bGain.gain.linearRampToValueAtTime(0.37, time + 0.007);
      bGain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.55);
      bOsc.connect(bFilt);
      bFilt.connect(bGain);
      bGain.connect(bgmGain);
      bOsc.start(time);
      bOsc.stop(time + stepDur * 1.65);
    }

    var leadArr = isSealed ? LEAD_SEALED : (isHot ? LEAD_PANIC : LEAD_CHILL);
    var leadFreq = leadArr[step % 64];
    if (leadFreq > 0) {
      var lOsc = ctx.createOscillator();
      var lFilt = ctx.createBiquadFilter();
      var lGain = ctx.createGain();
      lOsc.type = skin === 'suanniao' ? 'sine' : (isHot ? 'sawtooth' : 'triangle');
      if (skin === 'hajimi' && step % 4 === 0) {
        lOsc.frequency.setValueAtTime(leadFreq * 0.96, time);
        lOsc.frequency.linearRampToValueAtTime(leadFreq, time + 0.018);
      } else {
        lOsc.frequency.setValueAtTime(leadFreq, time);
      }
      lFilt.type = 'lowpass';
      lFilt.frequency.setValueAtTime(isHot ? 2650 : 2050, time);
      lFilt.frequency.exponentialRampToValueAtTime(640, time + stepDur * 1.15);
      if (skin === 'hajimi') lFilt.Q.value = 3.0;
      lGain.gain.setValueAtTime(0.0001, time);
      lGain.gain.linearRampToValueAtTime(isHot ? 0.145 : 0.185, time + 0.006);
      lGain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 1.25);
      lOsc.connect(lFilt);
      lFilt.connect(lGain);
      lGain.connect(bgmGain);
      lOsc.start(time);
      lOsc.stop(time + stepDur * 1.35);

      if (skin === 'suanniao') {
        var xOsc = ctx.createOscillator();
        var xGain = ctx.createGain();
        xOsc.type = 'sine';
        xOsc.frequency.setValueAtTime(leadFreq * 2, time);
        xGain.gain.setValueAtTime(0.0001, time);
        xGain.gain.linearRampToValueAtTime(0.055, time + 0.003);
        xGain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 0.45);
        xOsc.connect(xGain);
        xGain.connect(bgmGain);
        xOsc.start(time);
        xOsc.stop(time + stepDur * 0.5);
      }
    }

    if (!isFill && step % 8 === 2 && (isMid || isSealed || step % 16 === 10)) {
      var chord = (isSealed ? CHORDS_SEALED : CHORDS_MINOR)[bar];
      for (var ci = 0; ci < chord.length; ci++) {
        var cOsc = ctx.createOscillator();
        var cGain = ctx.createGain();
        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(chord[ci], time);
        cGain.gain.setValueAtTime(0.0001, time);
        cGain.gain.linearRampToValueAtTime(0.072, time + 0.005);
        cGain.gain.exponentialRampToValueAtTime(0.0001, time + stepDur * 0.9);
        cOsc.connect(cGain);
        cGain.connect(bgmGain);
        cOsc.start(time);
        cOsc.stop(time + stepDur);
      }
    }
  }

  function runBgmScheduler() {
    if (!ctx || !bgmState.running || muted || bgmMuted) return;
    if (ctx.state !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    var now = ctx.currentTime;
    if (bgmState.nextNoteTime < now - 0.15) {
      bgmState.nextNoteTime = now + 0.03;
    }
    var lookahead = 0.11;
    while (bgmState.nextNoteTime < now + lookahead) {
      bgmState.bpm += (bgmState.targetBpm - bgmState.bpm) * 0.25;
      if (Math.abs(bgmState.bpm - bgmState.targetBpm) < 0.2) bgmState.bpm = bgmState.targetBpm;

      var stepDur = (60 / bgmState.bpm) / 4;
      recordGridMark(bgmState.stepTotal, bgmState.nextNoteTime, stepDur);
      scheduleBgmStep(bgmState.stepIdx, bgmState.nextNoteTime, stepDur);

      bgmState.nextNoteTime += stepDur;
      bgmState.stepIdx = (bgmState.stepIdx + 1) % 64;
      bgmState.stepTotal++;
    }
  }

  function startBgm() {
    var c = ensureContext();
    if (!c) return;
    if (bgmState.running) return;
    bgmState.running = true;
    bgmState.targetBpm = computeTargetBpm();
    bgmState.bpm = bgmState.targetBpm;
    var curBeat = getBeatState();
    var stepDur = (60 / bgmState.bpm) / 4;
    var totalSteps = Math.floor(curBeat.beatAccum * 4);
    bgmState.stepTotal = totalSteps;
    bgmState.stepIdx = ((totalSteps % 64) + 64) % 64;
    bgmState.nextNoteTime = c.currentTime + Math.max(0.02, (1 - ((curBeat.beatPhase * 4) % 1)) * stepDur);
    bgmState.lastAudioTime = c.currentTime;
    syncBgmTimer();
  }

  function stopBgm() {
    bgmState.running = false;
    syncBgmTimer();
  }

  function syncBgmTimer() {
    if (bgmState.running && !suspended) {
      if (bgmState.timerId === null) bgmState.timerId = setInterval(runBgmScheduler, 25);
    } else if (bgmState.timerId !== null) {
      clearInterval(bgmState.timerId);
      bgmState.timerId = null;
    }
  }

  function setBgmMood(mood, sealed, urgent) {
    bgmState.mood = mood || 'CHILL';
    bgmState.sealed = !!sealed;
    bgmState.urgent = !!urgent;
    bgmState.targetBpm = computeTargetBpm();
  }

  function setSkin(skinId) {
    if (skinId === 'penguin' || skinId === 'suanniao' || skinId === 'hajimi') {
      bgmState.skin = skinId;
    }
  }

  // Zero-Allocation Hardware-Grid-Locked Beat Clock (includes Bar 4 Fill & Bar 1 Crash signals!)
  function getBeatState() {
    var nowMs = getNowMs();
    var exactBeat = null;

    if (ctx && ctx.state === 'running' && bgmState.running && !muted && !bgmMuted) {
      var lat = Math.min(0.06, ctx.outputLatency || ctx.baseLatency || 0);
      var ct = ctx.currentTime - lat;
      var bestSlot = null;
      for (var i = 0; i < GRID_SLOTS; i++) {
        var sl = scheduledGrid[i];
        if (sl.stepTotal >= 0 && sl.time <= ct) {
          if (!bestSlot || sl.time > bestSlot.time) bestSlot = sl;
        }
      }
      if (bestSlot) {
        var frac = Math.max(0, Math.min(1.5, (ct - bestSlot.time) / Math.max(0.04, bestSlot.stepDur)));
        exactBeat = (bestSlot.stepTotal + frac) * 0.25;
        bgmState.beatAccum = exactBeat;
        bgmState.lastAudioTime = ctx.currentTime;
        bgmState.lastBeatCalcMs = nowMs;
      }
    }

    if (exactBeat === null) {
      var dtSec = Math.max(0, Math.min(0.1, (nowMs - bgmState.lastBeatCalcMs) / 1000));
      bgmState.lastBeatCalcMs = nowMs;
      bgmState.bpm += (bgmState.targetBpm - bgmState.bpm) * Math.min(1, dtSec * 4);
      bgmState.beatAccum += dtSec * (bgmState.bpm / 60);
      exactBeat = bgmState.beatAccum;
    }

    var beatIdx = Math.floor(exactBeat);
    var beatPhase = exactBeat - beatIdx;
    var kickPulse = Math.exp(-beatPhase * 6.5);
    var offPhase = (beatPhase + 0.5) % 1;
    var offbeatPulse = Math.exp(-offPhase * 7.0);
    var barPhase = (exactBeat % 4) / 4;
    var barIdx = Math.floor(exactBeat / 4) % 4;
    var isBar4Fill = (barIdx === 3 && barPhase >= 0.5);

    beatStateOut.beatAccum = exactBeat;
    beatStateOut.beatIdx = beatIdx;
    beatStateOut.beatPhase = beatPhase;
    beatStateOut.kickPulse = kickPulse;
    beatStateOut.offbeatPulse = offbeatPulse;
    beatStateOut.barPhase = barPhase;
    beatStateOut.barIdx = barIdx;
    beatStateOut.isBar4Fill = isBar4Fill;
    beatStateOut.fillProgress = isBar4Fill ? (barPhase - 0.5) * 2 : 0;
    beatStateOut.bar1Crash = (barIdx === 0 && barPhase < 0.12) ? Math.exp(-barPhase * 28) : 0;
    beatStateOut.bpm = bgmState.bpm;
    return beatStateOut;
  }

  function setSuspended(flag) {
    if (suspended === flag) return;
    suspended = flag;
    // The audio clock freezes with the context, so keep already scheduled beats.
    syncBgmTimer();
    if (suspended) {
      safeSuspend(ctx);
    } else if (ctx && !muted) {
      bgmState.lastBeatCalcMs = getNowMs();
      safeResume(ctx);
      if (!bgmMuted && !bgmState.running) startBgm();
    }
  }

  function init() {
    var c = ensureContext();
    if (c && !muted && !bgmMuted) {
      startBgm();
    }
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
    if (masterGain && ctx) {
      try {
        var now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.90, now, 0.012);
      } catch (e) {
        masterGain.gain.value = muted ? 0 : 0.90;
      }
    }
    if (ctx) {
      if (muted) {
        stopBgm();
        setTimeout(function () {
          if (muted && ctx) safeSuspend(ctx);
        }, 32);
      } else if (!suspended && (typeof document === 'undefined' || !document.hidden)) {
        safeResume(ctx);
        resetScheduledGrid();
        if (!bgmMuted) startBgm();
      }
    }
  }

  function isMuted() { return muted; }

  function setBgmMuted(flag) {
    bgmMuted = !!flag;
    if (bgmGain && ctx) {
      try {
        bgmGain.gain.setTargetAtTime(bgmMuted ? 0 : 0.56, ctx.currentTime, 0.02);
      } catch (e) {
        bgmGain.gain.value = bgmMuted ? 0 : 0.56;
      }
    }
    if (bgmMuted) {
      stopBgm();
    } else if (!muted && ctx) {
      resetScheduledGrid();
      startBgm();
    }
  }

  function isBgmMuted() { return bgmMuted; }

  function stopEndStingers() {
    for (var i = 0; i < endStingerNodes.length; i++) {
      try { endStingerNodes[i].stop(); } catch (e) {}
    }
    endStingerNodes.length = 0;
  }

  function jitter(val, pct) {
    return val * (1 + (Math.random() * 2 - 1) * (pct || 0.03));
  }

  function playTone(opts) {
    if (muted) return;
    var c = ensureContext();
    if (!c) return;
    try {
      var now = c.currentTime + (opts.delay || 0);
      var dur = opts.dur || 0.12;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = opts.type || 'sine';
      var f1 = opts.jitter === 0 ? (opts.freq || 440) : jitter(opts.freq || 440, opts.jitter || 0.03);
      osc.frequency.setValueAtTime(f1, now);
      if (opts.freqEnd) {
        var f2 = opts.jitter === 0 ? opts.freqEnd : jitter(opts.freqEnd, opts.jitter || 0.03);
        if (opts.exp !== false && f1 > 0 && f2 > 0) {
          osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
        } else {
          osc.frequency.linearRampToValueAtTime(f2, now + dur);
        }
      }
      var peak = opts.vol || 0.28;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + (opts.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(opts.bus === 'ui' ? uiGain : sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
      if (opts.isEndStinger) endStingerNodes.push(osc);
    } catch (e) {}
  }

  function playNoiseBurst(dur, freq, vol, delay) {
    if (muted) return;
    var c = ensureContext();
    if (!c || !noiseBuffer) return;
    try {
      var now = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq || 1100, now);
      filter.Q.value = 1.6;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.20, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(sfxGain);
      src.start(now);
      src.stop(now + dur + 0.015);
    } catch (e) {}
  }

  function playStamp(stepCount, isSweep) {
    var scale = isSweep ? MAJOR_SWEEP_SCALE : PENTATONIC_STAMP;
    var rawIdx = Math.max(0, (stepCount || 1) - 1);
    var idx = isSweep ? Math.min(scale.length - 1, rawIdx) : (rawIdx % scale.length);
    var note = scale[idx];
    playTone({ type: 'triangle', freq: 178, freqEnd: 54, dur: 0.11, vol: 0.40, jitter: 0.02 });
    playTone({ type: 'sine', freq: note, freqEnd: note * 1.012, dur: 0.095, vol: 0.21, delay: 0.007, jitter: 0 });
    if (isSweep && idx >= 7) {
      playTone({ type: 'triangle', freq: note * 1.5, freqEnd: note * 1.5, dur: 0.065, vol: 0.09, delay: 0.012, jitter: 0 });
    }
    playNoiseBurst(0.05, 980, 0.22, 0);
  }

  // Heavy Rubber Certificate Stamp Slam (synced to #res-stamp landing frame!)
  function playCertStamp(isWin) {
    playTone({ type: 'triangle', freq: isWin ? 160 : 138, freqEnd: 46, dur: 0.11, vol: 0.36, jitter: 0 });
    playNoiseBurst(0.048, isWin ? 1280 : 860, 0.24, 0);
    if (isWin) {
      playTone({ type: 'sine', freq: N.C6, freqEnd: N.C6 * 1.01, dur: 0.09, vol: 0.16, delay: 0.015, jitter: 0 });
    }
  }

  function playTacticalCrit(tier) {
    if (tier >= 2) {
      duckBgm(0.54, 0.24);
      playTone({ type: 'triangle', freq: N.C4, freqEnd: N.C4, dur: 0.14, vol: 0.26, jitter: 0 });
      playTone({ type: 'triangle', freq: N.G4, freqEnd: N.G4, dur: 0.16, vol: 0.24, jitter: 0 });
      playTone({ type: 'sine', freq: N.C5, freqEnd: N.C5, dur: 0.18, vol: 0.26, jitter: 0 });
      playTone({ type: 'sine', freq: N.Eb5, freqEnd: N.G5, dur: 0.14, vol: 0.22, delay: 0.04, jitter: 0 });
    } else {
      playTone({ type: 'triangle', freq: N.G4, freqEnd: N.G4, dur: 0.11, vol: 0.22, jitter: 0 });
      playTone({ type: 'sine', freq: N.G5, freqEnd: N.G5, dur: 0.13, vol: 0.22, jitter: 0 });
      playTone({ type: 'sine', freq: N.Eb5, freqEnd: N.F5, dur: 0.11, vol: 0.18, delay: 0.035, jitter: 0 });
    }
  }

  function playStep(mood, skin) {
    if (skin === 'suanniao') {
      var sf = (mood === 'PANIC') ? 680 : 520;
      playTone({ type: 'sine', freq: sf, freqEnd: sf * 1.38, dur: 0.075, vol: 0.22 });
      playTone({ type: 'triangle', freq: sf * 1.2, freqEnd: sf * 0.92, dur: 0.055, vol: 0.14, delay: 0.045 });
      return;
    }
    if (skin === 'hajimi') {
      var hf = (mood === 'PANIC') ? 620 : 440;
      playTone({ type: 'triangle', freq: hf, freqEnd: hf * 1.45, dur: 0.065, vol: 0.20 });
      playTone({ type: 'sine', freq: hf * 1.4, freqEnd: hf * 0.85, dur: 0.085, vol: 0.18, delay: 0.05 });
      return;
    }
    if (mood === 'PANIC') {
      playTone({ type: 'square', freq: 520, freqEnd: 740, dur: 0.075, vol: 0.14 });
      playTone({ type: 'sine', freq: 680, freqEnd: 480, dur: 0.07, vol: 0.16, delay: 0.045 });
    } else if (mood === 'COCKY') {
      playTone({ type: 'triangle', freq: 440, freqEnd: 620, dur: 0.085, vol: 0.22 });
    } else if (mood === 'SWEAT') {
      playTone({ type: 'triangle', freq: 390, freqEnd: 540, dur: 0.085, vol: 0.22 });
    } else {
      playTone({ type: 'sine', freq: 320, freqEnd: 465, dur: 0.09, vol: 0.24 });
    }
  }

  function playFreeze() {
    playTone({ type: 'sawtooth', freq: 740, freqEnd: 410, dur: 0.09, vol: 0.14 });
    playTone({ type: 'triangle', freq: 480, freqEnd: 230, dur: 0.15, vol: 0.21, delay: 0.065 });
    playTone({ type: 'sine', freq: 1200, freqEnd: 900, dur: 0.11, vol: 0.12, delay: 0.13 });
  }

  function playSlip() {
    playTone({ type: 'sine', freq: 300, freqEnd: 960, dur: 0.12, vol: 0.24 });
    playTone({ type: 'sine', freq: 920, freqEnd: 360, dur: 0.13, vol: 0.22, delay: 0.11 });
  }

  function playPortal() {
    playTone({ type: 'sine', freq: 260, freqEnd: 920, dur: 0.15, vol: 0.24 });
    playTone({ type: 'triangle', freq: 520, freqEnd: 1180, dur: 0.17, vol: 0.17, delay: 0.04 });
    playTone({ type: 'sine', freq: 880, freqEnd: 440, dur: 0.13, vol: 0.17, delay: 0.14 });
  }

  function playSealAlert() {
    duckBgm(0.32, 0.35);
    playTone({ type: 'triangle', freq: N.C5, freqEnd: N.C5 * 1.01, dur: 0.11, vol: 0.26, jitter: 0 });
    playTone({ type: 'triangle', freq: N.E5, freqEnd: N.E5 * 1.01, dur: 0.13, vol: 0.26, delay: 0.075, jitter: 0 });
    playTone({ type: 'triangle', freq: N.G5, freqEnd: N.G5 * 1.01, dur: 0.24, vol: 0.30, delay: 0.15, jitter: 0 });
  }

  function playWin() {
    stopEndStingers();
    duckBgm(0.18, 0.72);
    var notes = [N.C5, N.E5, N.G5, N.C6];
    for (var i = 0; i < notes.length; i++) {
      playTone({
        type: i === notes.length - 1 ? 'triangle' : 'sine',
        freq: notes[i],
        freqEnd: notes[i] * 1.008,
        dur: i === notes.length - 1 ? 0.38 : 0.13,
        vol: i === notes.length - 1 ? 0.30 : 0.22,
        delay: i * 0.085,
        jitter: 0,
        isEndStinger: true
      });
    }
    playTone({ type: 'sine', freq: N.G5, freqEnd: N.G5, dur: 0.34, vol: 0.15, delay: 0.255, jitter: 0, isEndStinger: true });
  }

  function playLose() {
    stopEndStingers();
    duckBgm(0.16, 0.85);
    var seq = [
      { f1: 466.16, f2: 445, d: 0.19, t: 0.00 },
      { f1: 440.00, f2: 420, d: 0.19, t: 0.19 },
      { f1: 415.30, f2: 392, d: 0.19, t: 0.38 },
      { f1: 392.00, f2: 310, d: 0.42, t: 0.57 }
    ];
    for (var i = 0; i < seq.length; i++) {
      playTone({
        type: 'sawtooth',
        freq: seq[i].f1,
        freqEnd: seq[i].f2,
        dur: seq[i].d,
        vol: 0.16,
        delay: seq[i].t,
        jitter: 0,
        isEndStinger: true
      });
    }
  }

  function playUI() {
    playTone({ type: 'sine', freq: 540, freqEnd: 720, dur: 0.045, vol: 0.18, bus: 'ui' });
  }

  function playReject() {
    playTone({ type: 'square', freq: 210, freqEnd: 145, dur: 0.07, vol: 0.15, bus: 'ui', jitter: 0.02 });
  }

  function playUndo() {
    playTone({ type: 'triangle', freq: 620, freqEnd: 340, dur: 0.11, vol: 0.22, bus: 'ui', jitter: 0.02 });
    playTone({ type: 'sine', freq: 440, freqEnd: 580, dur: 0.08, vol: 0.16, delay: 0.06, bus: 'ui', jitter: 0.02 });
  }

  // Pure Upward 3-Note Neutral Sparkle (G5 -> C6 -> G6: 0% clash in C minor & C major, 100% uplifting!)
  function playBaitBonus() {
    playTone({ type: 'triangle', freq: N.G5, freqEnd: N.G5 * 1.008, dur: 0.08, vol: 0.22, jitter: 0 });
    playTone({ type: 'triangle', freq: N.C6, freqEnd: N.C6 * 1.008, dur: 0.095, vol: 0.24, delay: 0.055, jitter: 0 });
    playTone({ type: 'sine', freq: N.G6, freqEnd: N.G6 * 1.01, dur: 0.17, vol: 0.22, delay: 0.115, jitter: 0 });
  }

  function playDecoyPlace() {
    // Crisp wooden signpost stake thump + playful cardboard pop
    playTone({ type: 'triangle', freq: 240, freqEnd: 112, dur: 0.085, vol: 0.30, jitter: 0.02 });
    playTone({ type: 'sine', freq: N.G4, freqEnd: N.C5, dur: 0.09, vol: 0.22, delay: 0.028, jitter: 0 });
    playNoiseBurst(0.04, 1450, 0.18, 0.005);
  }

  function playDecoyBonk() {
    // Cartoon cardboard THWACK + spring BOING + dizzy comic chime!
    duckBgm(0.42, 0.32);
    playNoiseBurst(0.065, 760, 0.30, 0);
    playTone({ type: 'triangle', freq: 190, freqEnd: 580, dur: 0.14, vol: 0.32, delay: 0.02, jitter: 0.02 });
    playTone({ type: 'sine', freq: 560, freqEnd: 290, dur: 0.15, vol: 0.24, delay: 0.11, jitter: 0.02 });
    playTone({ type: 'sine', freq: N.C6, freqEnd: N.G5, dur: 0.12, vol: 0.17, delay: 0.18, jitter: 0 });
    playTone({ type: 'sine', freq: N.Eb5, freqEnd: N.C6, dur: 0.13, vol: 0.16, delay: 0.25, jitter: 0 });
  }

  function playTick(urgent) {
    playTone({
      type: urgent ? 'triangle' : 'sine',
      freq: urgent ? 880 : 640,
      freqEnd: urgent ? 760 : 580,
      dur: 0.042,
      vol: urgent ? 0.17 : 0.10,
      bus: 'ui',
      jitter: 0
    });
  }

  var S5Audio = {
    init: init,
    setSuspended: setSuspended,
    setMuted: setMuted,
    isMuted: isMuted,
    setBgmMuted: setBgmMuted,
    isBgmMuted: isBgmMuted,
    setBgmMood: setBgmMood,
    setSkin: setSkin,
    getBeatState: getBeatState,
    stopEndStingers: stopEndStingers,
    playStamp: playStamp,
    playCertStamp: playCertStamp,
    playTacticalCrit: playTacticalCrit,
    playStep: playStep,
    playFreeze: playFreeze,
    playSlip: playSlip,
    playPortal: playPortal,
    playSealAlert: playSealAlert,
    playWin: playWin,
    playLose: playLose,
    playUI: playUI,
    playReject: playReject,
    playUndo: playUndo,
    playBaitBonus: playBaitBonus,
    playDecoyPlace: playDecoyPlace,
    playDecoyBonk: playDecoyBonk,
    playTick: playTick
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Audio;
  }
  if (root) {
    root.S5Audio = S5Audio;
  }
})(typeof window !== 'undefined' ? window : globalThis);

/* Pure offline Web Audio Foley & tactile soundscape for 《稍微改一下》 (v2 3D overhaul).
 * Strictly follows h5-webaudio-craft bus topology and S5 lifecycle:
 * sfxBus / ambBus / musicDuck->musicBus -> masterComp -> masterGain -> destination
 * cueBus -> masterGain -> destination.
 * Pure AudioContext synthesis, no HTML media element, no AnalyserNode, no leaked interval.
 */
(function (global) {
  'use strict';

  var MR = (global.MinorRev = global.MinorRev || {});

  var ctx = null;
  var masterGain = null;
  var masterComp = null;
  var sfxBus = null;
  var ambBus = null;
  var musicBus = null;
  var musicDuck = null;
  var cueBus = null;

  var pinkBuf = null;
  var whiteBuf = null;
  var ambSource = null;
  var slideSource = null;
  var slideGain = null;
  var slideFilter = null;

  var muted = false;
  var unlocked = false;
  var lastSliceTs = 0;
  var lastWhooshTs = 0;
  var lastGrazeTs = 0;
  var lastBounceTs = 0;
  var beatAccum = 0;
  var beatStep = 0;

  function jitter(base, span) {
    return base * (1 + (Math.random() * 2 - 1) * (span || 0.05));
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch (_) {
      return null;
    }

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0.0001 : 0.85;
    masterGain.connect(ctx.destination);

    masterComp = ctx.createDynamicsCompressor();
    masterComp.threshold.value = -12;
    masterComp.knee.value = 12;
    masterComp.ratio.value = 8;
    masterComp.attack.value = 0.003;
    masterComp.release.value = 0.12;
    masterComp.connect(masterGain);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.96;
    sfxBus.connect(masterComp);

    ambBus = ctx.createGain();
    ambBus.gain.value = 0.20;
    ambBus.connect(masterComp);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.56;
    musicBus.connect(masterComp);

    musicDuck = ctx.createGain();
    musicDuck.gain.value = 1.0;
    musicDuck.connect(musicBus);

    cueBus = ctx.createGain();
    cueBus.gain.value = 0.92;
    cueBus.connect(masterGain);

    var sr = ctx.sampleRate || 44100;
    var pLen = Math.floor(sr * 3.0);
    pinkBuf = ctx.createBuffer(1, pLen, sr);
    var pData = pinkBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < pLen; i++) {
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

    var wLen = Math.floor(sr * 1.0);
    whiteBuf = ctx.createBuffer(1, wLen, sr);
    var wData = whiteBuf.getChannelData(0);
    for (var j = 0; j < wLen; j++) {
      wData[j] = (Math.random() * 2 - 1) * 0.82;
    }

    startAmbientLoops();
    return ctx;
  }

  function startAmbientLoops() {
    if (!ctx || !pinkBuf) return;
    if (!ambSource) {
      try {
        var src = ctx.createBufferSource();
        src.buffer = pinkBuf;
        src.loop = true;
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 280;
        var g = ctx.createGain();
        g.gain.value = 0.32;
        src.connect(lp);
        lp.connect(g);
        g.connect(ambBus);
        src.start();
        ambSource = src;
      } catch (_) {}
    }

    // Continuous subtle wood-paper slide friction voice modulated by real lateral velocity!
    if (!slideSource) {
      try {
        var sSrc = ctx.createBufferSource();
        sSrc.buffer = pinkBuf;
        sSrc.loop = true;
        slideFilter = ctx.createBiquadFilter();
        slideFilter.type = 'bandpass';
        slideFilter.frequency.value = 950;
        slideFilter.Q.value = 1.6;
        slideGain = ctx.createGain();
        slideGain.gain.value = 0.0001;
        sSrc.connect(slideFilter);
        slideFilter.connect(slideGain);
        slideGain.connect(sfxBus);
        sSrc.start();
        slideSource = sSrc;
      } catch (_) {}
    }
  }

  function updateSlideFriction(speedNorm, isPlaying) {
    if (!ctx || !slideGain || !slideFilter || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var target = (!muted && isPlaying && speedNorm > 0.06) ? Math.min(0.22, speedNorm * 0.18) : 0.0001;
    slideGain.gain.setTargetAtTime(target, now, 0.025);
    slideFilter.frequency.setTargetAtTime(750 + Math.min(1, speedNorm) * 1100, now, 0.03);
  }

  function unlock() {
    var c = ensureContext();
    if (!c) return;
    unlocked = true;
    if (!muted && c.state === 'suspended') {
      c.resume().catch(function () {});
    }
  }

  function applyMute(flag) {
    muted = !!flag;
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.85, ctx.currentTime, 0.015);
    }
  }

  function isMuted() { return muted; }

  function suspend() {
    if (!ctx) return;
    if (slideGain && ctx.state === 'running') {
      slideGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.01);
    }
    if (ctx.state === 'running') {
      ctx.suspend().catch(function () {});
    }
  }

  function resume() {
    if (!ctx || muted || !unlocked) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
  }

  function duckMusic(amount, holdSec) {
    if (!ctx || !musicDuck) return;
    var now = ctx.currentTime;
    musicDuck.gain.cancelScheduledValues(now);
    musicDuck.gain.setTargetAtTime(amount, now, 0.01);
    musicDuck.gain.setTargetAtTime(1.0, now + (holdSec || 0.16), 0.10);
  }

  // Razor whip-blade air sweep
  function playWhoosh(intensity) {
    if (muted || !ctx || ctx.state !== 'running' || !pinkBuf) return;
    var now = ctx.currentTime;
    if (now - lastWhooshTs < 0.04) return;
    lastWhooshTs = now;

    var lvl = Math.min(1.25, Math.max(0.5, intensity || 0.9));
    var src = ctx.createBufferSource();
    src.buffer = pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(jitter(2400, 0.06), now);
    bp.frequency.exponentialRampToValueAtTime(jitter(360, 0.06), now + 0.14);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.38 * lvl, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(now, Math.random() * 1.5, 0.18);
    src.onended = function () { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

    // Metallic blade whine
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(1950, 0.05), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(640, 0.05), now + 0.10);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.08 * lvl, now + 0.008);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(og); og.connect(sfxBus);
    osc.start(now); osc.stop(now + 0.12);
    osc.onended = function () { try { osc.disconnect(); og.disconnect(); } catch (_) {} };
  }

  // Heavy 300-page bound-book guillotine shear ("唰嚓咚!")
  function playPaperSlice(severity) {
    if (muted || !ctx || ctx.state !== 'running' || !whiteBuf || !pinkBuf) return;
    var now = ctx.currentTime;
    if (now - lastSliceTs < 0.038) return;
    lastSliceTs = now;

    var sev = Math.min(1.3, Math.max(0.6, severity || 0.95));
    duckMusic(0.45, 0.18);

    // Layer 1: Dense stacked-page guillotine shear
    var tear = ctx.createBufferSource();
    tear.buffer = whiteBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(jitter(3600, 0.06), now);
    bp.frequency.exponentialRampToValueAtTime(jitter(1200, 0.06), now + 0.13);
    bp.Q.value = 1.4;
    var tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.55 * sev, now + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    tear.connect(bp); bp.connect(tg); tg.connect(sfxBus);
    tear.start(now, Math.random() * 0.4, 0.18);
    tear.onended = function () { try { tear.disconnect(); bp.disconnect(); tg.disconnect(); } catch (_) {} };

    // Layer 2: Solid heavy wooden desk guillotine thump
    var thump = ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(jitter(190, 0.06), now);
    thump.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    var bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(0.48 * sev, now + 0.003);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thump.connect(bg); bg.connect(sfxBus);
    thump.start(now); thump.stop(now + 0.14);
    thump.onended = function () { try { thump.disconnect(); bg.disconnect(); } catch (_) {} };
  }

  // Sheared 3D paper chunk bouncing onto the walnut table!
  function playChunkBounce(vel) {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    if (now - lastBounceTs < 0.05) return;
    lastBounceTs = now;
    var lvl = Math.min(1, Math.max(0.18, vel || 0.5));
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(260, 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.045);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22 * lvl, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g); g.connect(sfxBus);
    osc.start(now); osc.stop(now + 0.06);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  function playGraze() {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    if (now - lastGrazeTs < 0.09) return;
    lastGrazeTs = now;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(1680, 0.04), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(2640, 0.04), now + 0.075);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g); g.connect(cueBus);
    osc.start(now); osc.stop(now + 0.10);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  function playPenCapClick() {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var freqs = [3100, 5400];
    for (var i = 0; i < freqs.length; i++) {
      var t0 = now + i * 0.022;
      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(jitter(freqs[i], 0.03), t0);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.42, t0 + 0.024);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.32 : 0.42, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.035);
      osc.connect(g); g.connect(cueBus);
      osc.start(t0); osc.stop(t0 + 0.04);
      osc.onended = (function (o, gn) {
        return function () { try { o.disconnect(); gn.disconnect(); } catch (_) {} };
      })(osc, g);
    }
  }

  // Heavy bound thesis snapping up onto its narrow 90° spine edge ("啪!")
  function playFoldSnap() {
    if (muted || !ctx || ctx.state !== 'running' || !pinkBuf) return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.055);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.28, now + 0.003);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(og); og.connect(sfxBus);
    osc.start(now); osc.stop(now + 0.07);
    osc.onended = function () { try { osc.disconnect(); og.disconnect(); } catch (_) {} };

    var src = ctx.createBufferSource();
    src.buffer = pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(2900, now + 0.06);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.25, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(now, Math.random() * 1.5, 0.08);
    src.onended = function () { try { src.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
  }

  function playGlassesGlint() {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var ratios = [1.0, 1.5, 2.38];
    for (var i = 0; i < ratios.length; i++) {
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 1620 * ratios[i];
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.12 / (i + 1), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32 - i * 0.06);
      osc.connect(g); g.connect(cueBus);
      osc.start(now); osc.stop(now + 0.35);
      osc.onended = (function (o, gn) {
        return function () { try { o.disconnect(); gn.disconnect(); } catch (_) {} };
      })(osc, g);
    }
  }

  function playPropSlice() {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jitter(2150, 0.08), now);
    osc.frequency.exponentialRampToValueAtTime(jitter(760, 0.08), now + 0.14);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(sfxBus);
    osc.start(now); osc.stop(now + 0.17);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  function playRoomShatter() {
    if (muted || !ctx || ctx.state !== 'running' || !whiteBuf) return;
    var now = ctx.currentTime;
    duckMusic(0.30, 0.28);
    var sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.48, now + 0.01);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sub.connect(sg); sg.connect(sfxBus);
    sub.start(now); sub.stop(now + 0.47);
    sub.onended = function () { try { sub.disconnect(); sg.disconnect(); } catch (_) {} };

    var crack = ctx.createBufferSource();
    crack.buffer = whiteBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    var cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.32, now + 0.008);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
    crack.connect(hp); hp.connect(cg); cg.connect(sfxBus);
    crack.start(now, 0, 0.32);
    crack.onended = function () { try { crack.disconnect(); hp.disconnect(); cg.disconnect(); } catch (_) {} };
  }

  function playStampWin() {
    if (muted || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(155, now);
    thump.frequency.exponentialRampToValueAtTime(40, now + 0.22);
    var tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.55, now + 0.006);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    thump.connect(tg); tg.connect(sfxBus);
    thump.start(now); thump.stop(now + 0.27);
    thump.onended = function () { try { thump.disconnect(); tg.disconnect(); } catch (_) {} };

    var chord = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < chord.length; i++) {
      var o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = chord[i];
      var og = ctx.createGain();
      var t0 = now + 0.10 + i * 0.04;
      og.gain.setValueAtTime(0.0001, t0);
      og.gain.linearRampToValueAtTime(0.08, t0 + 0.02);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
      o.connect(og); og.connect(musicBus);
      o.start(t0); o.stop(t0 + 0.62);
      o.onended = (function (osc, gn) {
        return function () { try { osc.disconnect(); gn.disconnect(); } catch (_) {} };
      })(o, og);
    }
  }

  function playShredderLose() {
    if (muted || !ctx || ctx.state !== 'running' || !whiteBuf) return;
    var now = ctx.currentTime;
    var motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(95, now);
    motor.frequency.linearRampToValueAtTime(72, now + 0.62);
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    var mg = ctx.createGain();
    mg.gain.setValueAtTime(0.0001, now);
    mg.gain.linearRampToValueAtTime(0.28, now + 0.03);
    mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    motor.connect(lp); lp.connect(mg); mg.connect(sfxBus);
    motor.start(now); motor.stop(now + 0.72);
    motor.onended = function () { try { motor.disconnect(); lp.disconnect(); mg.disconnect(); } catch (_) {} };

    var chew = ctx.createBufferSource();
    chew.buffer = whiteBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(860, now + 0.50);
    bp.Q.value = 1.5;
    var cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.32, now + 0.02);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.54);
    chew.connect(bp); bp.connect(cg); cg.connect(sfxBus);
    chew.start(now, 0, 0.56);
    chew.onended = function () { try { chew.disconnect(); bp.disconnect(); cg.disconnect(); } catch (_) {} };
  }

  // Dramatic taiko-like low tension pulse + subtle wooden hyoshigi clack (escalates across 300cm!)
  function tickTension(dt, progress01, isPlaying) {
    if (!isPlaying || muted || !ctx || ctx.state !== 'running') return;
    var bpm = 104 + progress01 * 58;
    var stepDur = 60 / bpm * 0.5;
    beatAccum += dt;
    if (beatAccum < stepDur) return;
    beatAccum -= stepDur;
    if (beatAccum > stepDur) beatAccum = 0;

    var now = ctx.currentTime;
    var step = beatStep % 8;
    beatStep++;

    // Deep resonant taiko/heartbeat hit on downbeats
    if (step === 0 || (progress01 > 0.30 && step === 4) || (progress01 > 0.65 && (step === 3 || step === 6))) {
      var drum = ctx.createOscillator();
      drum.type = 'sine';
      var baseF = step === 0 ? 78 : 66;
      drum.frequency.setValueAtTime(baseF * 1.4, now);
      drum.frequency.exponentialRampToValueAtTime(baseF * 0.58, now + 0.16);
      var dg = ctx.createGain();
      var lvl = (step === 0 ? 0.24 : 0.16) + progress01 * 0.10;
      dg.gain.setValueAtTime(0.0001, now);
      dg.gain.linearRampToValueAtTime(lvl, now + 0.006);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      drum.connect(dg); dg.connect(musicDuck);
      drum.start(now); drum.stop(now + 0.24);
      drum.onended = function () { try { drum.disconnect(); dg.disconnect(); } catch (_) {} };
    }

    // Crisp dry wooden clack on offbeats (tight arcade tension!)
    if (step === 2 || step === 6 || (progress01 > 0.55 && step % 2 === 1)) {
      var clack = ctx.createOscillator();
      clack.type = 'triangle';
      clack.frequency.setValueAtTime(step === 2 ? 1480 : 1220, now);
      clack.frequency.exponentialRampToValueAtTime(420, now + 0.018);
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.075 + progress01 * 0.04, now + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      clack.connect(cg); cg.connect(musicDuck);
      clack.start(now); clack.stop(now + 0.03);
      clack.onended = function () { try { clack.disconnect(); cg.disconnect(); } catch (_) {} };
    }
  }

  function resetPulse() {
    beatAccum = 0;
    beatStep = 0;
  }

  MR.audio = {
    unlock: unlock,
    applyMute: applyMute,
    isMuted: isMuted,
    suspend: suspend,
    resume: resume,
    updateSlideFriction: updateSlideFriction,
    playWhoosh: playWhoosh,
    playPaperSlice: playPaperSlice,
    playChunkBounce: playChunkBounce,
    playGraze: playGraze,
    playPenCapClick: playPenCapClick,
    playFoldSnap: playFoldSnap,
    playGlassesGlint: playGlassesGlint,
    playPropSlice: playPropSlice,
    playRoomShatter: playRoomShatter,
    playStampWin: playStampWin,
    playShredderLose: playShredderLose,
    tickTension: tickTension,
    resetPulse: resetPulse
  };
})(window);

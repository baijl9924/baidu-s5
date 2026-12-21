(function (global) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var busInput = null;
  var sfxGain = null;
  var ambienceDuckGain = null;
  var noiseBuffer = null;
  var hissNoiseBuffer = null;

  var ambientNode = null;
  var ambientGain = null;
  var ambientFilter = null;
  var ambientMasterFade = null;
  var tensionOvertoneGain = null;

  var currentTension = 0;
  var currentDeadwired = false;

  var isMuted = false;
  var isUnlocked = false;
  var heartbeatTimer = null;
  var heartbeatIntervalMs = 720;
  var wasHeartbeatActive = false;

  function safePromise(p) {
    if (p && typeof p.catch === 'function') {
      p.catch(function () {});
    } else if (p && typeof p.then === 'function') {
      p.then(function () {}, function () {});
    }
  }

  function jitter(pct) {
    var span = pct || 0.04;
    return 1 + (Math.random() * 2 - 1) * span;
  }

  function ensureContext() {
    if (ctx) {
      return ctx;
    }
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted ? 0 : 0.86;
      masterGain.connect(ctx.destination);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 12;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.15;
        compressor.connect(masterGain);
        busInput = compressor;
      } else {
        busInput = masterGain;
      }

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.92;
      sfxGain.connect(busInput);

      ambienceDuckGain = ctx.createGain();
      ambienceDuckGain.gain.value = 1.0;
      ambienceDuckGain.connect(busInput);

      buildNoiseBuffer();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function buildNoiseBuffer() {
    if (!ctx) {
      return;
    }
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;

    /* Separate 3.8s buffer for gaslight hiss to eliminate 2s spectral periodicity */
    var hissLen = Math.floor(ctx.sampleRate * 3.8);
    var hissBuf = ctx.createBuffer(1, hissLen, ctx.sampleRate);
    var hissData = hissBuf.getChannelData(0);
    for (var h = 0; h < hissLen; h++) {
      hissData[h] = Math.random() * 2 - 1;
    }
    hissNoiseBuffer = hissBuf;
  }

  function applyTensionNow(smoothSec) {
    if (!ctx || !ambientFilter || !ambientGain) {
      return;
    }
    try {
      var now = ctx.currentTime;
      var tau = smoothSec || 0.25;
      var targetCutoff = 170 + currentTension * (460 - 170);
      var targetGain = 0.05 + currentTension * (0.12 - 0.05);
      ambientFilter.frequency.setTargetAtTime(targetCutoff, now, tau);
      ambientGain.gain.setTargetAtTime(targetGain, now, tau);
      if (tensionOvertoneGain) {
        tensionOvertoneGain.gain.setTargetAtTime(currentDeadwired ? 0.035 : 0.0001, now, tau);
      }
    } catch (e) {
      /* ignore parameter scheduling errors */
    }
  }

  function setTension(level01, isDeadwired) {
    currentTension = Math.max(0, Math.min(1, Number(level01) || 0));
    currentDeadwired = !!isDeadwired;
    applyTensionNow(0.28);
  }

  function startAmbient() {
    if (!ctx || !ambienceDuckGain || !noiseBuffer || ambientNode) {
      return;
    }
    try {
      var now = ctx.currentTime;

      /* Smooth 600ms master ambience fade-in -> ambienceDuckGain */
      var fadeGain = ctx.createGain();
      fadeGain.gain.setValueAtTime(0.0001, now);
      fadeGain.gain.linearRampToValueAtTime(1.0, now + 0.6);
      fadeGain.connect(ambienceDuckGain);

      /* Exact D2/A2 harmonic drone: 73.42 Hz sine + 110.00 Hz triangle + quiet D3 (146.83 Hz) phone-speaker harmonic */
      var osc1 = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var osc3 = ctx.createOscillator();
      var osc3Gain = ctx.createGain();
      var droneNoise = ctx.createBufferSource();
      var filter = ctx.createBiquadFilter();
      var gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.value = 73.42;
      osc2.type = 'triangle';
      osc2.frequency.value = 110.0;
      osc3.type = 'triangle';
      osc3.frequency.value = 146.83;
      osc3Gain.gain.value = 0.36;

      droneNoise.buffer = noiseBuffer;
      droneNoise.loop = true;

      filter.type = 'lowpass';
      filter.frequency.value = 170 + currentTension * (460 - 170);
      filter.Q.value = 0.85;

      var oscGain = ctx.createGain();
      oscGain.gain.value = 0.24;

      var nGain = ctx.createGain();
      nGain.gain.value = 0.08;

      gain.gain.value = 0.05 + currentTension * (0.12 - 0.05);

      osc1.connect(oscGain);
      osc2.connect(oscGain);
      osc3.connect(osc3Gain);
      osc3Gain.connect(oscGain);
      oscGain.connect(filter);
      droneNoise.connect(nGain);
      nGain.connect(filter);
      filter.connect(gain);
      gain.connect(fadeGain);

      /* Subtle flickering gaslight hiss layer: dedicated 3.8s buffer, BP 3200Hz Q=1.5, slow 0.35Hz breathing AM */
      var hissSrc = ctx.createBufferSource();
      hissSrc.buffer = hissNoiseBuffer || noiseBuffer;
      hissSrc.loop = true;

      var hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 3200;
      hissFilter.Q.value = 1.5;

      var hissGain = ctx.createGain();
      hissGain.gain.value = 0.018;

      var hissLfo = ctx.createOscillator();
      var hissLfoDepth = ctx.createGain();
      hissLfo.type = 'sine';
      hissLfo.frequency.value = 0.35;
      hissLfoDepth.gain.value = 0.006;
      hissLfo.connect(hissLfoDepth);
      hissLfoDepth.connect(hissGain.gain);

      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(fadeGain);

      /* Uneasy Bb2 (116.54 Hz) metallic overtone for Deadwire / Final Duel */
      var oscBb = ctx.createOscillator();
      oscBb.type = 'triangle';
      oscBb.frequency.value = 116.54;
      var bbFilter = ctx.createBiquadFilter();
      bbFilter.type = 'lowpass';
      bbFilter.frequency.value = 880;
      bbFilter.Q.value = 1.6;
      var bbGain = ctx.createGain();
      bbGain.gain.value = currentDeadwired ? 0.035 : 0.0001;

      oscBb.connect(bbFilter);
      bbFilter.connect(bbGain);
      bbGain.connect(fadeGain);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      droneNoise.start(now);
      hissSrc.start(now, 0.37);
      hissLfo.start(now);
      oscBb.start(now);

      ambientNode = {
        osc1: osc1,
        osc2: osc2,
        osc3: osc3,
        noise: droneNoise,
        hissSrc: hissSrc,
        hissLfo: hissLfo,
        oscBb: oscBb
      };
      ambientFilter = filter;
      ambientGain = gain;
      ambientMasterFade = fadeGain;
      tensionOvertoneGain = bbGain;
    } catch (e) {
      /* Ignore ambient errors */
    }
  }

  function unlock() {
    var c = ensureContext();
    if (!c) {
      return;
    }
    if (c.state === 'suspended' && !document.hidden) {
      try {
        safePromise(c.resume());
      } catch (e) {
        /* ignore */
      }
    }
    if (!isUnlocked) {
      isUnlocked = true;
      startAmbient();
    }
  }

  function setMuted(muted) {
    isMuted = !!muted;
    if (masterGain && ctx) {
      try {
        var now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(isMuted ? 0 : 0.86, now, 0.02);
      } catch (e) {
        /* ignore */
      }
    }
  }

  function getMuted() {
    return isMuted;
  }

  function canPlay() {
    if (isMuted || document.hidden) {
      return false;
    }
    var c = ensureContext();
    if (!c || !sfxGain) {
      return false;
    }
    if (c.state === 'suspended') {
      try {
        safePromise(c.resume());
      } catch (e) {
        /* ignore */
      }
    }
    return true;
  }

  function tone(freqStart, freqEnd, duration, type, volume, delay, filterOpts) {
    if (!canPlay()) {
      return;
    }
    try {
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }

      var attack = Math.min(0.01, duration * 0.25);
      if (filterOpts && typeof filterOpts.attack === 'number') {
        attack = Math.min(duration * 0.65, filterOpts.attack);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(volume || 0.2, now + Math.max(0.003, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      if (filterOpts && filterOpts.type) {
        var flt = ctx.createBiquadFilter();
        flt.type = filterOpts.type;
        var fStart = Math.max(30, filterOpts.freq || 1400);
        flt.frequency.setValueAtTime(fStart, now);
        if (filterOpts.freqEnd && filterOpts.freqEnd !== fStart) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(30, filterOpts.freqEnd), now + duration);
        }
        flt.Q.value = typeof filterOpts.q === 'number' ? filterOpts.q : 1.0;
        osc.connect(flt);
        flt.connect(g);
      } else {
        osc.connect(g);
      }

      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch (e) {
      /* ignore transient WebAudio scheduling error */
    }
  }

  function noiseBurst(duration, filterType, freqStart, freqEnd, q, volume, delay) {
    if (!canPlay() || !noiseBuffer) {
      return;
    }
    try {
      var now = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = ctx.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      filter.frequency.setValueAtTime(Math.max(30, freqStart || 1000), now);
      if (freqEnd && freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
      }
      filter.Q.value = q || 1.2;

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(volume || 0.2, now + Math.min(0.008, duration * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(sfxGain);
      src.start(now, Math.random() * 0.8, duration + 0.03);
    } catch (e) {
      /* ignore */
    }
  }

  function duckAmbienceForLiveShot() {
    if (!ctx || !ambienceDuckGain) {
      return;
    }
    try {
      var t0 = ctx.currentTime;
      ambienceDuckGain.gain.cancelScheduledValues(t0);
      ambienceDuckGain.gain.setValueAtTime(Math.max(0.01, ambienceDuckGain.gain.value), t0);
      ambienceDuckGain.gain.linearRampToValueAtTime(0.06, t0 + 0.012);
      ambienceDuckGain.gain.setValueAtTime(0.06, t0 + 0.392);
      ambienceDuckGain.gain.linearRampToValueAtTime(1.0, t0 + 1.492);
    } catch (e) {
      /* ignore */
    }
  }

  function playBrassSwell(freq, duration, volume, delay) {
    /* Moody dark-gold brass blend: filtered sawtooth + warm triangle foundation (LP 1400Hz) */
    tone(freq, freq, duration, 'sawtooth', volume * 0.56, delay, {
      type: 'lowpass',
      freq: 1400,
      freqEnd: 780,
      q: 0.9,
      attack: Math.min(0.09, duration * 0.25)
    });
    tone(freq, freq, duration, 'triangle', volume * 0.62, delay, {
      type: 'lowpass',
      freq: 1400,
      q: 0.7,
      attack: Math.min(0.07, duration * 0.22)
    });
  }

  function playCashboxLatch(delay) {
    var d = delay || 0;
    noiseBurst(0.028, 'bandpass', 2400, 1200, 2.8, 0.16, d);
    tone(740, 310, 0.055, 'triangle', 0.18, d);
    tone(1820, 1180, 0.035, 'sine', 0.09, d + 0.022);
  }

  function playUiClick() {
    var j = jitter(0.04);
    tone(1150 * j, 620 * j, 0.04, 'triangle', 0.12, 0);
    noiseBurst(0.02, 'highpass', 2400 * j, 1800 * j, 1, 0.06, 0);
  }

  function playDealerThink() {
    /* Subtle clockwork escapement double-tick */
    var j = jitter(0.05);
    tone(2240 * j, 1480 * j, 0.018, 'triangle', 0.065, 0, { type: 'bandpass', freq: 2600, q: 3.0 });
    noiseBurst(0.014, 'bandpass', 3100 * j, 1900 * j, 3.2, 0.055, 0);
    tone(1980 * j, 1320 * j, 0.016, 'triangle', 0.048, 0.068, { type: 'bandpass', freq: 2400, q: 3.0 });
  }

  function playShellLoad(isLive, idx) {
    var j = jitter(0.035);
    var base = (isLive ? 1480 : 1860) * j;
    var shift = (idx || 0) * 32;
    tone(base + shift, (base + shift) * 0.52, 0.075, 'triangle', 0.22, 0);
    tone((isLive ? 260 : 340) * j, 110 * j, 0.06, 'sine', 0.16, 0.012);
    noiseBurst(0.035, 'bandpass', (isLive ? 2200 : 3100) * j, 1400 * j, 3.2, 0.16, 0);
  }

  function playCylinderSpin(speedScale) {
    if (!canPlay()) {
      return;
    }
    var sc = (typeof speedScale === 'number' && speedScale > 0) ? Math.max(0.25, Math.min(1.5, speedScale)) : 1.0;
    var j = jitter(0.03);
    var times = [0, 0.042, 0.086, 0.135, 0.19, 0.252, 0.324, 0.408, 0.506];
    for (var i = 0; i < times.length; i++) {
      var t = times[i] * sc;
      var pitch = (1950 - i * 95) * j;
      tone(pitch, pitch * 0.6, 0.026, 'square', 0.095, t, { type: 'bandpass', freq: 2600, q: 3.2 });
      noiseBurst(0.018, 'bandpass', (2900 - i * 120) * j, 1600, 3.6, 0.09, t);
    }
    /* Heavy brass lock-in clack scaled so it snaps shut right as beginTurn opens */
    var lockTime = 0.62 * sc;
    tone(720 * j, 210 * j, 0.09, 'triangle', 0.28, lockTime);
    tone(1680 * j, 920 * j, 0.06, 'sine', 0.18, lockTime);
    noiseBurst(0.05, 'bandpass', 1800, 900, 2.2, 0.2, lockTime);
  }

  function playAimRotate(toSelf) {
    var j = jitter(0.04);
    noiseBurst(0.09, 'bandpass', 720 * j, 480 * j, 2.0, 0.1, 0);
    tone((toSelf ? 160 : 240) * j, (toSelf ? 92 : 165) * j, 0.11, 'triangle', 0.14, 0);
  }

  function playHeartbeat() {
    /* Audible on phone speakers: sub thump + 2nd-harmonic chest thump (128->68Hz tri via LP 240Hz) + 160Hz LP blood rush */
    var j = jitter(0.03);
    tone(66 * j, 36 * j, 0.13, 'sine', 0.30, 0);
    tone(128 * j, 68 * j, 0.12, 'triangle', 0.24, 0, { type: 'lowpass', freq: 240, q: 1.0 });
    noiseBurst(0.04, 'lowpass', 160, 110, 0.85, 0.16, 0.004);

    tone(54 * j, 30 * j, 0.14, 'sine', 0.22, 0.17);
    tone(110 * j, 60 * j, 0.12, 'triangle', 0.18, 0.17, { type: 'lowpass', freq: 240, q: 1.0 });
    noiseBurst(0.04, 'lowpass', 160, 105, 0.85, 0.11, 0.174);
  }

  function clearHeartbeatTimerOnly() {
    if (heartbeatTimer !== null) {
      global.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function startHeartbeatLoop(intervalMs) {
    if (typeof document !== 'undefined' && document.hidden) {
      wasHeartbeatActive = true;
      return;
    }
    heartbeatIntervalMs = Math.max(360, Number(intervalMs) || 720);
    clearHeartbeatTimerOnly();
    wasHeartbeatActive = true;
    playHeartbeat();
    heartbeatTimer = global.setInterval(function () {
      playHeartbeat();
    }, heartbeatIntervalMs);
  }

  function stopHeartbeatLoop() {
    wasHeartbeatActive = false;
    clearHeartbeatTimerOnly();
  }

  function playTriggerWindup() {
    var j = jitter(0.04);
    tone(940 * j, 1480 * j, 0.045, 'triangle', 0.14, 0);
    noiseBurst(0.025, 'highpass', 3000 * j, 2200 * j, 1.8, 0.12, 0.02);
    tone(2100 * j, 1200 * j, 0.03, 'triangle', 0.11, 0.09, { type: 'bandpass', freq: 2600, q: 2.8 });
  }

  function playCasingClink(bounceIdx) {
    var idx = Math.max(1, Number(bounceIdx) || 1);
    var j = jitter(0.04);
    var f = (idx === 1 ? 3360 : 3680) * j;
    var vol = idx === 1 ? 0.11 : 0.072;
    /* Dual-peak metallic clink: f and f * 1.37 */
    tone(f, f * 0.88, idx === 1 ? 0.048 : 0.036, 'sine', vol, 0);
    tone(f * 1.37, f * 1.24, idx === 1 ? 0.034 : 0.024, 'triangle', vol * 0.65, 0, {
      type: 'bandpass',
      freq: f * 1.37,
      q: 2.4
    });
    noiseBurst(0.014, 'bandpass', 4400 * j, 2800 * j, 2.8, vol * 0.45, 0);
  }

  function playLiveShot(isSawedOff) {
    var scale = isSawedOff ? 1.18 : 1.0;
    var j = jitter(0.035);
    duckAmbienceForLiveShot();
    /* Heavy sub-bass cannon punch */
    tone((isSawedOff ? 142 : 120) * j, 24, isSawedOff ? 0.56 : 0.44, 'sine', Math.min(0.56, 0.46 * scale), 0);
    tone(205 * j, 42, 0.22, 'sawtooth', Math.min(0.28, 0.22 * scale), 0, {
      type: 'lowpass',
      freq: 1650,
      freqEnd: 240,
      q: 0.9
    });
    /* Crisp initial crack + long dark boom tail */
    noiseBurst(0.075, 'highpass', 1850 * j, 720 * j, 0.85, Math.min(0.42, 0.34 * scale), 0);
    noiseBurst(isSawedOff ? 0.65 : 0.5, 'lowpass', 1580 * j, 155, 0.75, Math.min(0.48, 0.38 * scale), 0.012);
    /* Metallic barrel resonance */
    tone(2380 * j, 1140 * j, 0.18, 'triangle', 0.11, 0.018);
  }

  function playBlankShot(isChainBonus, streak) {
    var j = jitter(0.04);
    /* Ultra-crisp filtered metal firing pin dry click (BP 2600Hz, Q=3.2) */
    tone(3350 * j, 1420 * j, 0.028, 'square', 0.22, 0, { type: 'bandpass', freq: 2600, q: 3.2 });
    tone(1680 * j, 720 * j, 0.04, 'triangle', 0.24, 0, { type: 'bandpass', freq: 2600, q: 3.2 });
    noiseBurst(0.036, 'highpass', 3600 * j, 2400 * j, 1.8, 0.22, 0.004);
    /* Subtle compressed air release */
    noiseBurst(0.09, 'bandpass', 4800 * j, 2600 * j, 1.6, 0.08, 0.02);
    if (isChainBonus) {
      /* Rising D-minor pentatonic streak brass-gold chord on consecutive self-blanks */
      var scaleNotes = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];
      var step = Math.min(3, Math.max(0, (Number(streak) || 1) - 1));
      var n1 = scaleNotes[step];
      var n2 = scaleNotes[step + 2];
      var n3 = scaleNotes[step + 4];
      tone(n1, n1, 0.36, 'triangle', 0.17, 0.11, { type: 'lowpass', freq: 1400, q: 0.8, attack: 0.025 });
      tone(n2, n2, 0.42, 'triangle', 0.15, 0.145, { type: 'lowpass', freq: 1500, q: 0.8, attack: 0.025 });
      tone(n3, n3, 0.48, 'sine', 0.14, 0.185, { type: 'lowpass', freq: 1800, q: 0.7, attack: 0.03 });
    }
  }

  function playItemPrism() {
    var j = jitter(0.03);
    tone(1280 * j, 1920 * j, 0.14, 'sine', 0.18, 0);
    tone(1920 * j, 2560 * j, 0.22, 'triangle', 0.14, 0.07);
    noiseBurst(0.03, 'highpass', 3500, 2800, 2.2, 0.08, 0);
  }

  function playItemChain() {
    var hits = [0, 0.09, 0.19];
    var freqs = [660, 910, 540];
    for (var i = 0; i < hits.length; i++) {
      var j = jitter(0.04);
      tone(freqs[i] * j, freqs[i] * 0.72 * j, 0.15, 'triangle', 0.16, hits[i], { type: 'bandpass', freq: 1800, q: 2.2 });
      tone(freqs[i] * 1.48 * j, freqs[i] * 1.12 * j, 0.13, 'triangle', 0.15, hits[i]);
      noiseBurst(0.06, 'bandpass', 2400 * j, 1100 * j, 2.6, 0.18, hits[i]);
    }
  }

  function playItemSaw() {
    var j = jitter(0.03);
    noiseBurst(0.14, 'bandpass', 1700 * j, 3200 * j, 2.8, 0.28, 0);
    tone(320 * j, 490 * j, 0.13, 'sawtooth', 0.14, 0, { type: 'bandpass', freq: 1200, q: 1.5 });
    noiseBurst(0.16, 'bandpass', 2900 * j, 1400 * j, 2.8, 0.3, 0.17);
    tone(460 * j, 240 * j, 0.15, 'sawtooth', 0.15, 0.17, { type: 'bandpass', freq: 1100, q: 1.5 });
    tone(1120 * j, 580 * j, 0.08, 'triangle', 0.16, 0.35);
  }

  function playItemEject() {
    var j = jitter(0.04);
    noiseBurst(0.08, 'bandpass', 1400 * j, 2800 * j, 2.2, 0.2, 0);
    tone(860 * j, 1420 * j, 0.07, 'triangle', 0.18, 0);
    tone(1620 * j, 980 * j, 0.04, 'triangle', 0.11, 0.055, { type: 'bandpass', freq: 2400, q: 2.8 });
  }

  function playItemSerum(failed) {
    if (failed) {
      tone(118, 82, 0.18, 'sawtooth', 0.24, 0, { type: 'lowpass', freq: 720, freqEnd: 240, q: 1.4 });
      noiseBurst(0.16, 'bandpass', 2100, 620, 2.4, 0.22, 0.02);
      noiseBurst(0.08, 'bandpass', 3200, 1100, 2.8, 0.18, 0.12);
      return;
    }
    noiseBurst(0.18, 'highpass', 3200, 6400, 1.4, 0.16, 0);
    tone(440, 660, 0.16, 'sine', 0.16, 0.06);
    tone(660, 880, 0.22, 'triangle', 0.16, 0.14);
  }

  function playItemInvert() {
    var j = jitter(0.03);
    tone(520 * j, 980 * j, 0.11, 'triangle', 0.18, 0);
    tone(980 * j, 390 * j, 0.18, 'sine', 0.2, 0.1);
    noiseBurst(0.07, 'bandpass', 2600, 1100, 3.0, 0.14, 0.05);
  }

  function playItemScramble() {
    /* Fast brass ratchet ticks + spring rewind whirr */
    for (var i = 0; i < 7; i++) {
      var j = jitter(0.04);
      var dt = i * 0.036;
      var f = (1120 + i * 165) * j;
      tone(f, f * 0.72, 0.026, 'triangle', 0.14, dt, { type: 'bandpass', freq: 2400, q: 2.6 });
      noiseBurst(0.015, 'highpass', 3200 * j, 1800 * j, 2.0, 0.07, dt);
    }
    tone(380, 620, 0.22, 'sine', 0.13, 0.22, { type: 'lowpass', freq: 1400, q: 1.0 });
  }

  function playItemSiphon() {
    /* Pneumatic brass grapple snap + iron claw latch + reel-back whirr */
    var j = jitter(0.03);
    noiseBurst(0.055, 'bandpass', 2800 * j, 1200 * j, 2.2, 0.2, 0);
    tone(680 * j, 1520 * j, 0.09, 'sawtooth', 0.12, 0, { type: 'bandpass', freq: 1800, q: 1.8 });
    /* Claw clamp */
    tone(1480 * j, 760 * j, 0.06, 'triangle', 0.2, 0.11);
    noiseBurst(0.045, 'highpass', 2600 * j, 1600 * j, 2.4, 0.16, 0.11);
    /* Winch yank back */
    tone(920 * j, 480 * j, 0.18, 'triangle', 0.15, 0.17, { type: 'bandpass', freq: 1500, q: 1.6 });
  }

  function playWagerSeal() {
    /* Heavy wax-stamp thud + bright gold coin ring + dark D5 tension swell */
    var j = jitter(0.03);
    tone(132 * j, 48, 0.19, 'sine', 0.3, 0);
    noiseBurst(0.045, 'lowpass', 720, 220, 1.0, 0.18, 0);
    tone(2240 * j, 2190 * j, 0.24, 'sine', 0.14, 0.05);
    tone(3360 * j, 3290 * j, 0.18, 'triangle', 0.09, 0.055);
    playBrassSwell(293.66, 0.36, 0.13, 0.06);
  }

  function playWagerOutcome(won) {
    if (won) {
      playCashboxLatch(0);
      tone(587.33, 587.33, 0.28, 'triangle', 0.16, 0.06, { type: 'lowpass', freq: 1800, q: 0.8 });
      tone(880.0, 880.0, 0.36, 'sine', 0.15, 0.13);
      tone(1174.66, 1174.66, 0.42, 'sine', 0.12, 0.2);
    } else {
      tone(220.0, 155.56, 0.26, 'sawtooth', 0.15, 0, { type: 'lowpass', freq: 900, freqEnd: 280, q: 1.4 });
      tone(146.83, 103.83, 0.34, 'sine', 0.22, 0.12);
      noiseBurst(0.09, 'bandpass', 1100, 420, 1.8, 0.14, 0.06);
    }
  }

  function playDeadwireSnap() {
    /* 3 crisp high-voltage relay arc noise bursts (BP 3400->900Hz) + capacitor whine (1650->110Hz) + 50Hz hum drop */
    noiseBurst(0.065, 'bandpass', 3400, 950, 2.6, 0.34, 0);
    noiseBurst(0.075, 'bandpass', 3200, 900, 2.8, 0.30, 0.085);
    noiseBurst(0.11, 'bandpass', 3400, 860, 2.4, 0.28, 0.175);

    /* Capacitor power-down whine */
    tone(1650, 110, 0.50, 'sawtooth', 0.22, 0.04, {
      type: 'lowpass',
      freq: 2200,
      freqEnd: 260,
      q: 1.8
    });

    /* Heavy breaker drop + 50Hz mains hum collapse */
    tone(55, 26, 0.44, 'sine', 0.32, 0.02);
    tone(100, 44, 0.36, 'triangle', 0.18, 0.03, { type: 'lowpass', freq: 210, q: 1.0 });
  }

  function playActClear() {
    /* Iron cashbox latch click + dark-gold D5/D-minor brass swell (LP 1400Hz) */
    playCashboxLatch(0);
    playBrassSwell(146.83, 0.62, 0.20, 0.08);  /* D3 */
    playBrassSwell(220.0, 0.58, 0.18, 0.18);   /* A3 */
    playBrassSwell(293.66, 0.68, 0.20, 0.30);  /* D4 */
    playBrassSwell(349.23, 0.62, 0.16, 0.42);  /* F4 */
    playBrassSwell(440.0, 0.85, 0.19, 0.52);   /* A4 */
  }

  function playCashoutEnding() {
    /* Double iron-cashbox latch + resolved warm D5/A4 brass exhale (safe_exit / cashout) */
    playCashboxLatch(0);
    playCashboxLatch(0.14);
    playBrassSwell(146.83, 0.92, 0.16, 0.24); /* warm D3 foundation */
    playBrassSwell(293.66, 0.96, 0.18, 0.28); /* D4 body */
    playBrassSwell(440.0, 1.12, 0.17, 0.36);  /* A4 open fifth */
    playBrassSwell(587.33, 1.24, 0.18, 0.48); /* D5 warm brass exhale */
    tone(587.33, 440.0, 0.72, 'sine', 0.08, 0.78, { type: 'lowpass', freq: 1200, q: 0.7, attack: 0.06 });
  }

  function playVictory() {
    /* Iron cashbox unlatch + low 73.42Hz D2 timpani + regal dark-gold 6-note brass fanfare (brass_lord) */
    playCashboxLatch(0);
    tone(73.42, 68.0, 0.56, 'sine', 0.34, 0.06, { attack: 0.012 });
    tone(146.83, 110.0, 0.22, 'triangle', 0.14, 0.06, { type: 'lowpass', freq: 320, q: 1.0, attack: 0.01 });
    noiseBurst(0.08, 'lowpass', 380, 140, 0.9, 0.16, 0.06);
    var notes = [146.83, 220.0, 293.66, 349.23, 440.0, 587.33];
    for (var i = 0; i < notes.length; i++) {
      var isLast = (i === notes.length - 1);
      playBrassSwell(notes[i], isLast ? 1.15 : 0.62, isLast ? 0.22 : 0.17, 0.08 + i * 0.11);
    }
    var climaxTime = 0.08 + (notes.length - 1) * 0.11;
    tone(73.42, 70.0, 0.94, 'sine', 0.38, climaxTime, { attack: 0.014 });
    noiseBurst(0.11, 'lowpass', 340, 110, 0.85, 0.18, climaxTime);
  }

  function playDefeat() {
    /* Dark D-minor brass descent + iron shutter latch lock */
    playBrassSwell(174.61, 0.52, 0.19, 0);      /* F3 */
    playBrassSwell(164.81, 0.58, 0.19, 0.24);   /* E3 */
    playBrassSwell(146.83, 0.72, 0.21, 0.48);   /* D3 */
    tone(110.0, 73.42, 0.92, 'sine', 0.28, 0.56);
    playCashboxLatch(0.86);
  }

  function suspendForBackground() {
    if (!ctx) {
      return;
    }
    var active = (heartbeatTimer !== null);
    clearHeartbeatTimerOnly();
    wasHeartbeatActive = wasHeartbeatActive || active;
    try {
      if (ctx.state === 'running') {
        safePromise(ctx.suspend());
      }
    } catch (e) {
      /* ignore */
    }
  }

  function handleVisibilityChange() {
    if (!ctx) {
      return;
    }
    if (document.hidden) {
      suspendForBackground();
    } else if (!isMuted && isUnlocked) {
      try {
        if (ctx.state === 'suspended') {
          safePromise(ctx.resume());
        }
      } catch (e) {
        /* ignore */
      }
      if (wasHeartbeatActive && heartbeatTimer === null) {
        startHeartbeatLoop(heartbeatIntervalMs);
      }
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof global !== 'undefined' && global.addEventListener) {
    global.addEventListener('pagehide', suspendForBackground);
    global.addEventListener('pageshow', handleVisibilityChange);
    global.addEventListener('blur', suspendForBackground);
    global.addEventListener('focus', handleVisibilityChange);
  }

  global.ChamberAudio = {
    unlock: unlock,
    setMuted: setMuted,
    getMuted: getMuted,
    setTension: setTension,
    playUiClick: playUiClick,
    playDealerThink: playDealerThink,
    playShellLoad: playShellLoad,
    playCylinderSpin: playCylinderSpin,
    playAimRotate: playAimRotate,
    playHeartbeat: playHeartbeat,
    startHeartbeatLoop: startHeartbeatLoop,
    stopHeartbeatLoop: stopHeartbeatLoop,
    playTriggerWindup: playTriggerWindup,
    playCasingClink: playCasingClink,
    playLiveShot: playLiveShot,
    playBlankShot: playBlankShot,
    playItemPrism: playItemPrism,
    playItemChain: playItemChain,
    playItemSaw: playItemSaw,
    playItemEject: playItemEject,
    playItemSerum: playItemSerum,
    playItemInvert: playItemInvert,
    playItemScramble: playItemScramble,
    playItemSiphon: playItemSiphon,
    playWagerSeal: playWagerSeal,
    playWagerOutcome: playWagerOutcome,
    playDeadwireSnap: playDeadwireSnap,
    playActClear: playActClear,
    playCashoutEnding: playCashoutEnding,
    playVictory: playVictory,
    playDefeat: playDefeat
  };
})(window);

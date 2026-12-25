(function (global) {
  'use strict';

  // 100% locked to C-Major Pentatonic Scale (C-D-E-G-A only; zero F / B dissonance)
  var NOTE = {
    C2: 65.41, D2: 73.42, E2: 82.41, G2: 98.00, A2: 110.00,
    C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.00, A3: 220.00,
    C4: 261.63, D4: 293.66, E4: 329.63, G4: 392.00, A4: 440.00,
    C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.00,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.00
  };

  var SLAM_SCALE = [
    NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5,
    NOTE.C6, NOTE.D6, NOTE.E6, NOTE.G6
  ];

  // 128-step (8 bars of 16th notes) A - A' - B - C Swung C-Pentatonic Tailor Workshop Symphony at 118 BPM
  // 100% locked to C-Major Pentatonic (C, D, E, G, A across all octaves — ZERO F or B dissonance!)
  var TOTAL_BGM_STEPS = 128;

  var BASS_PATTERN = [
    // Section A (Bars 1-2, steps 0..31): Playful morning workshop bounce
    NOTE.C3, 0, 0, NOTE.G2,  0, 0, NOTE.A2, 0,
    NOTE.G2, 0, NOTE.E2, 0,  NOTE.G2, 0, 0, 0,
    NOTE.A2, 0, 0, NOTE.E2,  0, 0, NOTE.D2, 0,
    NOTE.G2, 0, NOTE.A2, 0,  NOTE.G2, 0, NOTE.E2, 0,

    // Section A' (Bars 3-4, steps 32..63): Lifted call-and-response answer
    NOTE.C3, 0, 0, NOTE.E2,  0, 0, NOTE.G2, 0,
    NOTE.A2, 0, NOTE.G2, 0,  NOTE.E2, 0, NOTE.G2, 0,
    NOTE.D2, 0, 0, NOTE.A2,  0, 0, NOTE.G2, 0,
    NOTE.C3, 0, NOTE.G2, 0,  NOTE.E2, 0, NOTE.D2, 0,

    // Section B (Bars 5-6, steps 64..95): Warm lyrical bridge (relative A-pentatonic color)
    NOTE.A2, 0, 0, NOTE.E2,  0, 0, NOTE.G2, 0,
    NOTE.D2, 0, 0, NOTE.A2,  0, 0, NOTE.G2, 0,
    NOTE.E2, 0, 0, NOTE.G2,  0, 0, NOTE.A2, 0,
    NOTE.D2, 0, NOTE.E2, 0,  NOTE.G2, 0, NOTE.A2, 0,

    // Section C (Bars 7-8, steps 96..127): Upbeat celebratory syncopated turnaround
    NOTE.C3, 0, NOTE.G2, 0,  NOTE.A2, 0, NOTE.C3, 0,
    NOTE.G2, 0, NOTE.E2, 0,  NOTE.D2, 0, NOTE.G2, 0,
    NOTE.A2, 0, NOTE.C3, 0,  NOTE.D3, 0, NOTE.E3, 0,
    NOTE.G2, 0, NOTE.A2, NOTE.G2,  NOTE.E2, 0, NOTE.G2, 0
  ];

  var MARIMBA_PATTERN = [
    // Section A (0..31)
    NOTE.C5, 0, NOTE.E5, 0,  NOTE.G5, 0, NOTE.A5, 0,
    NOTE.G5, 0, NOTE.E5, NOTE.D5,  NOTE.C5, 0, 0, 0,
    NOTE.D5, 0, NOTE.E5, 0,  NOTE.G5, 0, NOTE.C6, 0,
    NOTE.A5, 0, NOTE.G5, NOTE.E5,  NOTE.D5, 0, NOTE.E5, 0,

    // Section A' (32..63)
    NOTE.C5, 0, NOTE.G5, 0,  NOTE.A5, 0, NOTE.C6, 0,
    NOTE.D6, 0, NOTE.C6, NOTE.A5,  NOTE.G5, 0, NOTE.E5, 0,
    NOTE.D5, 0, NOTE.G5, 0,  NOTE.A5, 0, NOTE.G5, NOTE.E5,
    NOTE.C5, 0, NOTE.D5, 0,  NOTE.E5, 0, NOTE.G5, 0,

    // Section B (64..95)
    NOTE.A5, 0, 0, NOTE.G5,  NOTE.E5, 0, NOTE.G5, 0,
    NOTE.A5, 0, NOTE.C6, 0,  NOTE.A5, 0, NOTE.G5, 0,
    NOTE.E5, 0, NOTE.G5, 0,  NOTE.A5, 0, NOTE.C6, 0,
    NOTE.D6, 0, NOTE.C6, 0,  NOTE.A5, 0, NOTE.G5, 0,

    // Section C (96..127)
    NOTE.C6, 0, NOTE.A5, NOTE.G5,  NOTE.E5, 0, NOTE.G5, 0,
    NOTE.A5, 0, NOTE.G5, NOTE.E5,  NOTE.D5, 0, NOTE.E5, 0,
    NOTE.G5, 0, NOTE.A5, 0,  NOTE.C6, 0, NOTE.D6, NOTE.C6,
    NOTE.E6, 0, NOTE.D6, NOTE.C6,  NOTE.A5, 0, NOTE.G5, 0
  ];

  // Warm sunset plucked-string harmony & counter-arpeggio (Era 1 Sunset & Era 3 Gilded Runway)
  var PLUCK_PATTERN = [
    // Section A
    NOTE.E4, 0, NOTE.G4, 0,  NOTE.C5, 0, NOTE.G4, 0,
    NOTE.D4, 0, NOTE.G4, 0,  NOTE.E4, 0, NOTE.C4, 0,
    NOTE.C4, 0, NOTE.E4, 0,  NOTE.A4, 0, NOTE.E4, 0,
    NOTE.D4, 0, NOTE.G4, 0,  NOTE.A4, 0, NOTE.G4, 0,

    // Section A'
    NOTE.E4, 0, NOTE.C5, 0,  NOTE.G4, 0, NOTE.E4, 0,
    NOTE.A4, 0, NOTE.G4, 0,  NOTE.E4, 0, NOTE.D4, 0,
    NOTE.D4, 0, NOTE.A4, 0,  NOTE.G4, 0, NOTE.D4, 0,
    NOTE.E4, 0, NOTE.G4, 0,  NOTE.C5, 0, NOTE.G4, 0,

    // Section B
    NOTE.A4, 0, NOTE.E4, NOTE.G4,  NOTE.A4, 0, NOTE.C5, 0,
    NOTE.D4, 0, NOTE.A4, 0,  NOTE.G4, 0, NOTE.E4, 0,
    NOTE.E4, 0, NOTE.G4, NOTE.A4,  NOTE.C5, 0, NOTE.A4, 0,
    NOTE.G4, 0, NOTE.E4, 0,  NOTE.D4, 0, NOTE.G4, 0,

    // Section C
    NOTE.C5, 0, NOTE.G4, NOTE.E4,  NOTE.A4, 0, NOTE.C5, 0,
    NOTE.G4, 0, NOTE.D4, 0,  NOTE.E4, 0, NOTE.G4, 0,
    NOTE.A4, 0, NOTE.C5, NOTE.D5,  NOTE.E5, 0, NOTE.C5, 0,
    NOTE.G4, 0, NOTE.A4, 0,  NOTE.G4, 0, NOTE.E4, 0
  ];

  // Sparkling crystal celesta & gilded runway syncopated duet counter-voice
  var CELESTA_PATTERN = [
    // Section A
    0, 0, NOTE.C6, 0,  0, 0, NOTE.E6, 0,
    0, 0, NOTE.G6, 0,  0, NOTE.E6, 0, 0,
    0, 0, NOTE.D6, 0,  0, 0, NOTE.G6, 0,
    0, 0, NOTE.E6, 0,  NOTE.C6, 0, NOTE.G5, 0,

    // Section A'
    0, 0, NOTE.E6, 0,  0, NOTE.G6, 0, 0,
    NOTE.E6, 0, NOTE.D6, 0,  0, NOTE.C6, 0, 0,
    0, 0, NOTE.A5, 0,  0, NOTE.D6, 0, 0,
    0, NOTE.E6, 0, NOTE.C6,  0, 0, NOTE.G5, 0,

    // Section B (midnight crystal sparkle)
    NOTE.E6, 0, 0, NOTE.C6,  0, 0, NOTE.A5, 0,
    0, NOTE.D6, 0, NOTE.C6,  0, 0, NOTE.G5, 0,
    NOTE.G5, 0, NOTE.C6, 0,  0, NOTE.E6, 0, 0,
    0, NOTE.G6, 0, NOTE.E6,  0, NOTE.D6, 0, 0,

    // Section C (gilded show dual-voice syncopation!)
    NOTE.E6, 0, 0, NOTE.C6,  0, NOTE.D6, 0, NOTE.E6,
    0, NOTE.C6, 0, NOTE.A5,  0, NOTE.G5, 0, 0,
    NOTE.C6, 0, NOTE.D6, 0,  NOTE.E6, 0, NOTE.G6, 0,
    0, NOTE.E6, NOTE.D6, 0,  NOTE.C6, 0, NOTE.G6, 0
  ];

  // Festive 12F/24F/36F Golden Button Carnival off-beat copper bell flourishes (mod 32)
  var CARNIVAL_BELL_PATTERN = [
    0, NOTE.G6, 0, 0,  0, NOTE.E6, 0, NOTE.G6,
    0, 0, NOTE.C6, 0,  0, NOTE.D6, 0, NOTE.E6,
    0, NOTE.A6, 0, 0,  0, NOTE.G6, 0, NOTE.E6,
    0, NOTE.D6, 0, NOTE.E6,  0, NOTE.G6, 0, 0
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function nowClockMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function createPrng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function removeDc(arr) {
    var sum = 0;
    var i;
    for (i = 0; i < arr.length; i++) sum += arr[i];
    var mean = sum / arr.length;
    for (i = 0; i < arr.length; i++) arr[i] -= mean;
  }

  function safeDisconnect(node) {
    if (!node) return;
    try {
      node.disconnect();
    } catch (_) {
      // Ignore already-disconnected errors
    }
  }

  function KukuAudio(options) {
    var opts = options || {};
    this.ctx = opts.ctx || null;
    this.isOffline = !!(
      this.ctx &&
      typeof OfflineAudioContext !== 'undefined' &&
      this.ctx instanceof OfflineAudioContext
    );
    this.muted = !!opts.muted;
    this.ready = false;

    // Master bus topology:
    // [sfxBus, bgmBus -> bgmDuck, voiceBus] -> masterHighPass (30Hz)
    //   -> masterComp (-14dB, knee 12, ratio 8) -> limiterComp (-2.2dB, ratio 20)
    //   -> masterGain (0.86) -> ctx.destination
    this.sfxBus = null;
    this.bgmBus = null;
    this.bgmDuck = null;
    this.voiceBus = null;
    this.masterHighPass = null;
    this.masterComp = null;
    this.limiterComp = null;
    this.masterGain = null;

    // Pre-baked zero-DC noise buffers (allocated once, zero per-frame GC)
    this.whiteBuf = null;
    this.pinkBuf = null;
    this.feltBuf = null;

    // Velocity-gated continuous felt friction stretch nodes
    this._stretchSrc = null;
    this._stretchFilter = null;
    this._stretchGain = null;
    this._creakOsc = null;
    this._creakGain = null;
    this._stretchActive = false;
    this._stretchIdleFrames = 0;

    // Lookahead 128-step (8-bar A-A'-B-C) swung beat scheduler (25ms poll / 120ms lookahead)
    this.bpm = 118;
    this.stepSec = 60 / this.bpm / 4; // 16th note ~0.127118s
    this._schedTimer = null;
    this._bgmRunning = false;
    this._nextStepTime = 0;
    this._stepIdx = 0;
    this._beatAnchor = 0;
    this._visualBeatRunning = false;
    this._visualBeatAnchorMs = nowClockMs();
    this._layer2GainVal = 0;
    this._layer3GainVal = 0;
    this._targetLayer2 = 0;
    this._targetLayer3 = 0;

    // 4-Stage Altitude Instrumentation & Groove Morphing (0-11F / 12-23F / 24-35F / 36F+)
    this._targetEra = 0;
    this._eraW = [1, 0, 0, 0];
    this._targetCarnival = 0;
    this._carnivalGainVal = 0;

    // Anti-spam throttle timestamps & deterministic pitch-jitter PRNG
    this._lastPlayed = {};
    this._jitterRng = createPrng(20260518);
    this._userUnlocked = !!this.isOffline;

    if (this.ctx) {
      this._initGraph();
    }
  }

  KukuAudio.prototype._initGraph = function () {
    if (this.ready || !this.ctx) return;
    var ctx = this.ctx;

    // 1. Named sub-buses (studio calibrated for RMS -19.0..-18.5 dBFS, Peak -2.5..-1.6 dBFS, 0 clips)
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1.24;

    this.bgmBus = ctx.createGain();
    this.bgmBus.gain.value = 0.82;

    this.bgmDuck = ctx.createGain();
    this.bgmDuck.gain.value = 1.0;

    this.voiceBus = ctx.createGain();
    this.voiceBus.gain.value = 1.26;

    // 2. 30Hz DC-blocking highpass filter (keeps DC offset <= 0.00004)
    this.masterHighPass = ctx.createBiquadFilter();
    this.masterHighPass.type = 'highpass';
    this.masterHighPass.frequency.value = 30;
    this.masterHighPass.Q.value = 0.707;

    // 3. Master glue compressor (-14dB, knee 12, ratio 8)
    this.masterComp = ctx.createDynamicsCompressor();
    this.masterComp.threshold.value = -14;
    this.masterComp.knee.value = 12;
    this.masterComp.ratio.value = 8;
    this.masterComp.attack.value = 0.003;
    this.masterComp.release.value = 0.14;

    // 4. Safety brickwall limiter (-2.2dB, ratio 20 -> zero clipped samples)
    this.limiterComp = ctx.createDynamicsCompressor();
    this.limiterComp.threshold.value = -2.2;
    this.limiterComp.knee.value = 2;
    this.limiterComp.ratio.value = 20;
    this.limiterComp.attack.value = 0.001;
    this.limiterComp.release.value = 0.05;

    // 5. Master output gain (0.86 leaves clean true-peak headroom <= -1.6 dBFS)
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = (this.muted && !this.isOffline) ? 0 : 0.86;

    this.sfxBus.connect(this.masterHighPass);
    this.bgmBus.connect(this.bgmDuck);
    this.bgmDuck.connect(this.masterHighPass);
    this.voiceBus.connect(this.masterHighPass);

    this.masterHighPass.connect(this.masterComp);
    this.masterComp.connect(this.limiterComp);
    this.limiterComp.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this._bakeNoiseBuffers();
    this.ready = true;
  };

  KukuAudio.prototype._bakeNoiseBuffers = function () {
    var ctx = this.ctx;
    var sr = ctx.sampleRate || 44100;
    var rng = createPrng(95271314);
    var i;

    // White noise (2.0s, zero DC)
    var wLen = Math.floor(sr * 2.0);
    this.whiteBuf = ctx.createBuffer(1, wLen, sr);
    var wData = this.whiteBuf.getChannelData(0);
    for (i = 0; i < wLen; i++) {
      wData[i] = rng() * 2 - 1;
    }
    removeDc(wData);

    // Paul Kellet pink noise (3.0s, zero DC)
    var pLen = Math.floor(sr * 3.0);
    this.pinkBuf = ctx.createBuffer(1, pLen, sr);
    var pData = this.pinkBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (i = 0; i < pLen; i++) {
      var white = rng() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    removeDc(pData);

    // Woven felt fiber friction buffer (2.0s, warm velvet grain, zero DC)
    var fLen = Math.floor(sr * 2.0);
    this.feltBuf = ctx.createBuffer(1, fLen, sr);
    var fData = this.feltBuf.getChannelData(0);
    var prev = 0;
    var prev2 = 0;
    for (i = 0; i < fLen; i++) {
      var n = rng() * 2 - 1;
      var lp = prev * 0.72 + n * 0.28;
      var grain = Math.sin(i * 0.095) * 0.18 + 0.82;
      fData[i] = (lp - prev2 * 0.35) * grain;
      prev2 = prev;
      prev = lp;
    }
    removeDc(fData);
  };

  KukuAudio.prototype._hasUserActivation = function () {
    if (this.isOffline) return true;
    try {
      if (typeof navigator !== 'undefined' && navigator.userActivation) {
        return !!(navigator.userActivation.hasBeenActive || navigator.userActivation.isActive);
      }
    } catch (_) {
      // Fallback for older WebViews without userActivation API
    }
    return true;
  };

  KukuAudio.prototype.unlock = function (fromGesture) {
    if (this.isOffline) return this.ready;
    // Never instantiate or resume AudioContext until the browser recognizes a real user gesture (0 autoplay warnings!)
    if (!this._hasUserActivation()) {
      return false;
    }
    if (fromGesture === false && !this._userUnlocked) {
      return false;
    }
    this._userUnlocked = true;

    if (!this.ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        return false;
      }
      this._initGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended' && !this.isOffline) {
      this.ctx.resume().catch(function () {});
    }
    if (this._visualBeatRunning && !this._bgmRunning && !this.muted && this.ready) {
      this.startBgm();
    }
    return this.ready;
  };

  KukuAudio.prototype._canPlay = function () {
    if (!this.ready) return false;
    if (this.muted && !this.isOffline) return false;
    return true;
  };

  KukuAudio.prototype.setMuted = function (flag) {
    this.muted = !!flag;
    if (this.ready && this.masterGain && this.ctx) {
      var now = this.ctx.currentTime;
      var target = this.muted ? 0 : 0.86;
      if (this.isOffline) {
        this.masterGain.gain.setValueAtTime(target, now);
      } else {
        try {
          this.masterGain.gain.cancelScheduledValues(now);
          this.masterGain.gain.setTargetAtTime(target, now, 0.015);
        } catch (_) {
          this.masterGain.gain.value = target;
        }
      }
    }
    if (this.muted) {
      this.stopStretch(false);
    } else if (this._visualBeatRunning && !this._bgmRunning && !this.isOffline) {
      this.startBgm();
    }
  };

  KukuAudio.prototype.isMuted = function () {
    return this.muted;
  };

  KukuAudio.prototype.suspend = function () {
    this.stopBgm();
    this.stopStretch(true);
    if (this.ctx && !this.isOffline && this.ctx.state !== 'closed' && typeof this.ctx.suspend === 'function') {
      this.ctx.suspend().catch(function () {});
    }
  };

  KukuAudio.prototype.resume = function (restartBgm) {
    if (!this.ctx || this.isOffline) {
      if (restartBgm) {
        this._visualBeatRunning = true;
        this._visualBeatAnchorMs = nowClockMs();
      }
      return;
    }
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function' && this._hasUserActivation()) {
      this.ctx.resume().catch(function () {});
    }
    if (restartBgm) {
      this._visualBeatRunning = true;
      this._visualBeatAnchorMs = nowClockMs();
      if (!this.muted) {
        this.startBgm();
      }
    }
  };

  KukuAudio.prototype._throttle = function (key, minMs, when) {
    if (this.isOffline || when !== undefined) return false;
    var nowMs = this.ctx ? this.ctx.currentTime * 1000 : Date.now();
    var last = this._lastPlayed[key] || -9999;
    if (nowMs - last < minMs) return true;
    this._lastPlayed[key] = nowMs;
    return false;
  };

  KukuAudio.prototype._jitter = function (amount, when) {
    if (this.isOffline || when !== undefined) return 1.0;
    return 1 + (this._jitterRng() * 2 - 1) * (amount || 0.035);
  };

  KukuAudio.prototype._duckBgm = function (t, dipGain, holdSec) {
    if (!this.bgmDuck) return;
    var g = this.bgmDuck.gain;
    try {
      g.cancelScheduledValues(t);
      g.setValueAtTime(1.0, t);
      g.linearRampToValueAtTime(dipGain, t + 0.012);
      g.linearRampToValueAtTime(1.0, t + 0.012 + holdSec);
    } catch (_) {
      // Ignore overlapping automation edge cases
    }
  };

  KukuAudio.prototype._autoDisconnect = function (src, nodes) {
    if (!src || this.isOffline) return;
    src.onended = function () {
      for (var i = 0; i < nodes.length; i++) {
        safeDisconnect(nodes[i]);
      }
    };
  };

  // Single shared StereoPannerNode router (zero duplicate panner allocations per modal note!)
  KukuAudio.prototype._routeToBus = function (nodeOrList, bus, panVal, nodesList) {
    var list = Array.isArray(nodeOrList) ? nodeOrList : [nodeOrList];
    if (panVal && Math.abs(panVal) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      var panner = this.ctx.createStereoPanner();
      panner.pan.value = panVal;
      for (var i = 0; i < list.length; i++) {
        list[i].connect(panner);
      }
      panner.connect(bus);
      if (nodesList) nodesList.push(panner);
      return;
    }
    for (var j = 0; j < list.length; j++) {
      list[j].connect(bus);
    }
  };

  // ======================== 128-Step (8-Bar A-A'-B-C) Swung Stereo C-Pentatonic Adaptive Symphony ========================

  KukuAudio.prototype.setComboIntensity = function (comboMult, isFrenzy) {
    var m = comboMult || 1;
    this._targetLayer2 = (m >= 2 || isFrenzy) ? 1.0 : 0.0;
    this._targetLayer3 = (m >= 5 || isFrenzy) ? 1.0 : 0.0;
    // Instant 0.85 Layer 3 bloom as 3-smile Golden Thread Frenzy ignites!
    if (isFrenzy) {
      if (this._layer2GainVal < 0.85) this._layer2GainVal = 0.85;
      if (this._layer3GainVal < 0.85) this._layer3GainVal = 0.85;
    }
  };

  KukuAudio.prototype.setBgmIntensity = KukuAudio.prototype.setComboIntensity;

  // Smooth 4-stage altitude orchestration (0: 0-11F Morning Marimba, 1: 12-23F Sunset Pluck, 2: 24-35F Midnight Celesta, 3: 36F+ Gilded Runway Duet)
  KukuAudio.prototype.setAltitudeFloor = function (floor) {
    var f = floor || 0;
    if (f >= 36) this._targetEra = 3;
    else if (f >= 24) this._targetEra = 2;
    else if (f >= 12) this._targetEra = 1;
    else this._targetEra = 0;
  };

  KukuAudio.prototype.setCarnivalMode = function (active) {
    this._targetCarnival = active ? 1.0 : 0.0;
    if (active && this._carnivalGainVal < 0.65) {
      this._carnivalGainVal = 0.65;
    }
  };

  KukuAudio.prototype.getBgmStats = function () {
    return {
      totalSteps: TOTAL_BGM_STEPS,
      stepIdx: this._stepIdx,
      era: this._targetEra,
      carnival: this._targetCarnival > 0.5,
      running: this._bgmRunning
    };
  };

  KukuAudio.prototype.resetBgmLayers = function () {
    this._layer2GainVal = 0;
    this._layer3GainVal = 0;
    this._targetLayer2 = 0;
    this._targetLayer3 = 0;
    this._targetEra = 0;
    this._eraW = [1, 0, 0, 0];
    this._targetCarnival = 0;
    this._carnivalGainVal = 0;
  };

  KukuAudio.prototype.startBgm = function () {
    this._visualBeatRunning = true;
    this._visualBeatAnchorMs = nowClockMs();
    if (this.isOffline) return;
    if (!this.ready) {
      if (!this._userUnlocked || !this._hasUserActivation()) return;
      if (!this.unlock(true)) return;
    }
    if (this._bgmRunning) return;

    this._bgmRunning = true;
    var now = this.ctx.currentTime;
    this._nextStepTime = now + 0.05;
    this._beatAnchor = this._nextStepTime;
    this._stepIdx = 0;

    var self = this;
    if (this._schedTimer !== null) {
      clearInterval(this._schedTimer);
      this._schedTimer = null;
    }
    // 25ms poll / 120ms lookahead zero-drift scheduler
    this._schedTimer = setInterval(function () {
      self._schedulerTick();
    }, 25);
  };

  KukuAudio.prototype.stopBgm = function () {
    this._bgmRunning = false;
    this._visualBeatRunning = false;
    if (this._schedTimer !== null) {
      clearInterval(this._schedTimer);
      this._schedTimer = null;
    }
  };

  KukuAudio.prototype.isBeatRunning = function () {
    return !!(this._visualBeatRunning || this._bgmRunning);
  };

  // Explicit _visualBeatRunning gated beat phase:
  // Preserves exact 0.0 downbeat peak when running (beatPulse = 1.0); returns -1 when stopped!
  KukuAudio.prototype.getBeatPhase = function () {
    if (!this._visualBeatRunning && !this._bgmRunning) return -1;
    var beatDur = this.stepSec * 4; // quarter note ~0.5085s at 118 BPM
    if (this.ready && this._bgmRunning && this.ctx && this.ctx.state === 'running' && !this.muted) {
      var elapsed = this.ctx.currentTime - this._beatAnchor;
      if (elapsed < 0) return 0;
      return (elapsed % beatDur) / beatDur;
    }
    if (this._visualBeatRunning) {
      var sec = (nowClockMs() - this._visualBeatAnchorMs) * 0.001;
      if (sec < 0) return 0;
      return (sec % beatDur) / beatDur;
    }
    return -1;
  };

  KukuAudio.prototype.getBeatIntensity = function () {
    if (!this._bgmRunning && !this._visualBeatRunning) return 0;
    return Math.min(1, 0.35 + this._targetLayer2 * 0.30 + this._targetLayer3 * 0.35);
  };

  KukuAudio.prototype._schedulerTick = function () {
    if (!this._bgmRunning || !this.ctx) return;
    if (this.ctx.state !== 'running') return;
    if (this.muted) {
      // Zero-CPU short-circuit while muted: keep phase aligned without allocating nodes
      this._nextStepTime = this.ctx.currentTime + 0.05;
      return;
    }

    var lookahead = 0.12;
    var now = this.ctx.currentTime;

    // Anti-avalanche drift guard after tab backgrounding or hiccups
    if (this._nextStepTime < now - 0.15) {
      this._nextStepTime = now + 0.04;
      this._beatAnchor = this._nextStepTime;
    }

    while (this._nextStepTime < now + lookahead) {
      this._layer2GainVal += (this._targetLayer2 - this._layer2GainVal) * 0.24;
      this._layer3GainVal += (this._targetLayer3 - this._layer3GainVal) * 0.24;
      this._carnivalGainVal += (this._targetCarnival - this._carnivalGainVal) * 0.22;

      for (var ei = 0; ei < 4; ei++) {
        var tgt = (ei === this._targetEra) ? 1.0 : 0.0;
        this._eraW[ei] += (tgt - this._eraW[ei]) * 0.16;
      }

      // 8% sixteenth-note swing on odd steps (slightly tighter 10% syncopated lift in Era 3 gilded show)
      var swingAmt = 0.08 + this._eraW[3] * 0.025;
      var swingOffset = (this._stepIdx % 2 === 1) ? this.stepSec * swingAmt : 0;
      this._scheduleBgmStep(
        this._stepIdx,
        this._nextStepTime + swingOffset,
        1.0,
        this._layer2GainVal,
        this._layer3GainVal,
        this._eraW,
        this._carnivalGainVal
      );
      this._nextStepTime += this.stepSec;
      this._stepIdx = (this._stepIdx + 1) % TOTAL_BGM_STEPS;
    }
  };

  KukuAudio.prototype._scheduleBgmStep = function (step, t, l1, l2, l3, eraW, carnG) {
    var w = eraW || this._eraW || [1, 0, 0, 0];
    var e0 = w[0] || 0; // 0-11F Morning Workshop: bright wooden marimba & woodblock
    var e1 = w[1] || 0; // 12-23F Sunset Amber: warm acoustic plucked strings
    var e2 = w[2] || 0; // 24-35F Midnight Desk Lamp: crystalline celesta shimmer
    var e3 = w[3] || 0; // 36F+ Gilded Runway: upbeat dual-voice syncopation
    var carnival = carnG !== undefined ? carnG : this._carnivalGainVal;
    var barStep = step % 32;

    // Layer 1: Warm wooden plucked bass + era-responsive felt kick & tailor percussion
    if (l1 > 0.01) {
      var bassHz = BASS_PATTERN[step];
      if (bassHz > 0) {
        var bassAmp = (0.24 + e1 * 0.03 + e3 * 0.04) * l1;
        this._trigWoodenBass(t, bassHz, bassAmp);
      }

      // Kick groove evolves cleanly across 4 altitude eras (4-on-bar -> syncopated runway bounce)
      if (barStep % 8 === 0) {
        this._trigFeltKick(t, (0.29 - e2 * 0.05 + e3 * 0.04) * l1);
      } else if (barStep === 14 || barStep === 30) {
        this._trigFeltKick(t, (0.16 + e3 * 0.06) * l1);
      } else if (e3 > 0.25 && (barStep === 6 || barStep === 22)) {
        this._trigFeltKick(t, 0.14 * e3 * l1);
      }

      // Tailor percussion: crisp woodblock in morning/runway, delicate bobbin ticks in midnight
      if (barStep % 4 === 2) {
        var wbAmp = (0.14 * (e0 + e3 * 1.05 + e1 * 0.72 + e2 * 0.38)) * l1;
        if (wbAmp > 0.012) {
          this._trigWoodblock(t, barStep % 8 === 2 ? NOTE.G5 : NOTE.C6, wbAmp);
        }
      } else if (barStep % 2 === 0) {
        this._trigBobbinTick(t, (0.088 + e2 * 0.025) * l1);
      } else if (barStep % 4 === 3) {
        this._trigBobbinTick(t, (0.055 + e3 * 0.035) * l1);
      }

      // Era-defining base melodic presence (so players hear the 8-bar A-A'-B-C evolution right from x1!)
      var mHzBase = MARIMBA_PATTERN[step];
      if (mHzBase > 0 && (e0 > 0.15 || e3 > 0.15)) {
        var baseMarimba = (0.095 * e0 + 0.11 * e3) * l1 * (1 - l2 * 0.45);
        if (baseMarimba > 0.015) {
          this._trigMarimbaNote(t, mHzBase, baseMarimba, this.bgmBus, -0.14);
        }
      }

      var pHzBase = PLUCK_PATTERN[step];
      if (pHzBase > 0 && (e1 > 0.08 || e3 > 0.12)) {
        var pluckAmp = (0.19 * e1 + 0.15 * e3) * l1 * (0.75 + l2 * 0.35);
        if (pluckAmp > 0.015) {
          this._trigWarmPluck(t, pHzBase, pluckAmp, 0.16, this.bgmBus);
        }
      }

      var cHzNight = CELESTA_PATTERN[step];
      if (cHzNight > 0 && e2 > 0.08) {
        var nightCelAmp = 0.135 * e2 * l1 * (0.75 + l2 * 0.30);
        if (nightCelAmp > 0.014) {
          this._trigCelestaNote(t, cHzNight, nightCelAmp, (barStep % 8 === 2) ? 0.22 : -0.18, this.bgmBus);
        }
      }
    }

    // Layer 2 (>= x2 or Frenzy): Full rosewood marimba lead + sunset pluck harmony / midnight marimba shimmer
    if (l2 > 0.02) {
      var mHz = MARIMBA_PATTERN[step];
      if (mHz > 0) {
        var mAmp = (0.20 * (e0 * 1.05 + e1 * 0.78 + e2 * 0.62 + e3 * 1.12)) * l2;
        if (mAmp > 0.015) {
          this._trigMarimbaNote(t, mHz, mAmp, this.bgmBus, -0.18);
        }
      }
      // Era 3 gilded runway adds joyful dual-voice syncopated harmony!
      if (e3 > 0.15) {
        var duetHz = CELESTA_PATTERN[step];
        if (duetHz > 0) {
          this._trigCelestaNote(t, duetHz, 0.115 * e3 * l2, 0.24, this.bgmBus);
        }
      }
    }

    // Layer 3 (>= x5 or 3-smile Frenzy): Modal 2.756x celesta + 3-tap stereo artisan claps
    if (l3 > 0.02) {
      var cHz = CELESTA_PATTERN[step];
      if (cHz > 0) {
        var cAmp = 0.135 * l3 * (1 - e2 * 0.30);
        if (cAmp > 0.014) {
          this._trigCelestaNote(t, cHz, cAmp, (barStep % 8 === 2) ? 0.24 : -0.16, this.bgmBus);
        }
      }
      if (barStep % 8 === 4 || (e3 > 0.45 && barStep % 16 === 14)) {
        this._trigArtisanClap(t, (0.16 + e3 * 0.03) * l3, (barStep === 4 || barStep === 20) ? 0.22 : -0.22);
      }
    }

    // 12F / 24F / 36F Golden Button Carnival sparkling copper-bell grace flourishes!
    if (carnival > 0.04) {
      var bellHz = CARNIVAL_BELL_PATTERN[barStep];
      if (bellHz > 0) {
        this._trigCelestaNote(t, bellHz, 0.13 * carnival, (barStep % 4 === 1) ? 0.26 : -0.24, this.bgmBus);
      }
    }
  };

  // Warm sunset acoustic plucked string (triangle + subtle octave harmonic -> resonant lowpass decay)
  KukuAudio.prototype._trigWarmPluck = function (t, freq, amp, panVal, bus) {
    var ctx = this.ctx;
    var dest = bus || this.bgmBus;
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var g2 = ctx.createGain();
    var lp = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, t);
    g2.gain.setValueAtTime(0.26, t);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(2600, freq * 5.2), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.45), t + 0.20);
    lp.Q.value = 1.6;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

    var cleanup = [osc1, osc2, g2, lp, gain];
    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(gain);
    this._routeToBus(gain, dest, panVal || 0, cleanup);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.30);
    osc2.stop(t + 0.30);
    this._autoDisconnect(osc1, cleanup);
  };

  KukuAudio.prototype._trigWoodenBass = function (t, freq, amp) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var oscSub = ctx.createOscillator();
    var subGain = ctx.createGain();
    var filt = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(freq * 2, t);
    subGain.gain.setValueAtTime(0.24, t);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(640, t);
    filt.frequency.exponentialRampToValueAtTime(175, t + 0.16);
    filt.Q.value = 1.4;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

    osc.connect(filt);
    oscSub.connect(subGain);
    subGain.connect(filt);
    filt.connect(gain);
    gain.connect(this.bgmBus);

    osc.start(t);
    oscSub.start(t);
    osc.stop(t + 0.27);
    oscSub.stop(t + 0.27);
    this._autoDisconnect(osc, [osc, oscSub, subGain, filt, gain]);
  };

  KukuAudio.prototype._trigFeltKick = function (t, amp) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, t);
    osc.frequency.exponentialRampToValueAtTime(NOTE.C2, t + 0.09);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + 0.17);
    this._autoDisconnect(osc, [osc, gain]);
  };

  KukuAudio.prototype._trigWoodblock = function (t, freq, amp, bus) {
    var ctx = this.ctx;
    var dest = bus || this.bgmBus;
    var osc = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var g2 = ctx.createGain();
    var gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.045);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.498, t);
    g2.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(dest);

    osc.start(t);
    osc2.start(t);
    osc.stop(t + 0.075);
    osc2.stop(t + 0.075);
    this._autoDisconnect(osc, [osc, osc2, g2, gain]);
  };

  KukuAudio.prototype._trigBobbinTick = function (t, amp, bus) {
    var ctx = this.ctx;
    var dest = bus || this.bgmBus;
    var src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, t);
    bp.Q.value = 3.5;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);

    src.start(t, (t * 0.37) % 1.5, 0.03);
    this._autoDisconnect(src, [src, bp, gain]);
  };

  // Physical-modeling rosewood marimba: fundamental + 3.98x 4th bar harmonic via SINGLE shared StereoPannerNode
  KukuAudio.prototype._trigMarimbaNote = function (t, freq, amp, bus, panVal) {
    var ctx = this.ctx;
    var dest = bus || this.bgmBus;
    var osc1 = ctx.createOscillator();
    var osc4 = ctx.createOscillator();
    var g1 = ctx.createGain();
    var g4 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc4.type = 'sine';
    osc4.frequency.setValueAtTime(freq * 3.98, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(amp, t + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    g4.gain.setValueAtTime(0.0001, t);
    g4.gain.linearRampToValueAtTime(amp * 0.28, t + 0.002);
    g4.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    var cleanup = [osc1, osc4, g1, g4];
    osc1.connect(g1);
    osc4.connect(g4);
    this._routeToBus([g1, g4], dest, panVal || 0, cleanup);

    osc1.start(t);
    osc4.start(t);
    osc1.stop(t + 0.26);
    osc4.stop(t + 0.06);
    this._autoDisconnect(osc1, cleanup);
  };

  // Physical-modeling celesta bell bar: fundamental + 2.756x free-bar transverse mode via SINGLE shared StereoPannerNode
  KukuAudio.prototype._trigCelestaNote = function (t, freq, amp, panVal, bus) {
    var ctx = this.ctx;
    var dest = bus || this.bgmBus;
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var g1 = ctx.createGain();
    var g2 = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.756, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(amp, t + 0.003);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(amp * 0.19, t + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

    var cleanup = [osc1, osc2, g1, g2];
    osc1.connect(g1);
    osc2.connect(g2);
    this._routeToBus([g1, g2], dest, panVal || 0, cleanup);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.36);
    osc2.stop(t + 0.13);
    this._autoDisconnect(osc1, cleanup);
  };

  // 3-tap micro-staggered stereo handclap (0, 11ms, 22ms)
  KukuAudio.prototype._trigArtisanClap = function (t, amp, panVal) {
    var ctx = this.ctx;
    var offsets = [0, 0.011, 0.022];
    for (var i = 0; i < offsets.length; i++) {
      var st = t + offsets[i];
      var src = ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450 + i * 160, st);
      bp.Q.value = 2.0;

      var gain = ctx.createGain();
      var peak = amp * (i === 2 ? 1.0 : 0.62);
      var dec = i === 2 ? 0.075 : 0.018;
      gain.gain.setValueAtTime(0.0001, st);
      gain.gain.linearRampToValueAtTime(peak, st + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, st + dec);

      var cleanup = [src, bp, gain];
      src.connect(bp);
      bp.connect(gain);
      this._routeToBus(gain, this.bgmBus, panVal || 0, cleanup);
      src.start(st, (0.2 + i * 0.43) % 2.0, dec + 0.015);
      this._autoDisconnect(src, cleanup);
    }
  };

  // ======================== Velocity-Gated Felt Stretch Friction ========================

  KukuAudio.prototype._ensureStretchNodes = function () {
    if (this._stretchActive || !this._canPlay() || this.isOffline) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = this.feltBuf;
    src.loop = true;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600;
    bp.Q.value = 2.6;

    var g = ctx.createGain();
    g.gain.value = 0.00001;

    var osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 220;
    var cg = ctx.createGain();
    cg.gain.value = 0.00001;

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);

    osc.connect(cg);
    cg.connect(this.sfxBus);

    src.start(ctx.currentTime);
    osc.start(ctx.currentTime);

    this._stretchSrc = src;
    this._stretchFilter = bp;
    this._stretchGain = g;
    this._creakOsc = osc;
    this._creakGain = cg;
    this._stretchActive = true;
    this._stretchIdleFrames = 0;
  };

  // Strictly frame-driven velocity-gated felt friction:
  // tau = 0.007s guarantees decay <= 0.0001 within 60ms + 8-idle-frame auto-stop!
  KukuAudio.prototype.updateStretch = function (pullNorm, pullSpeed) {
    if (!this._canPlay() || this.isOffline) {
      if (this._stretchActive) this.stopStretch(false);
      return;
    }
    var p = clamp(pullNorm || 0, 0, 1.0);
    var spd = Math.max(0, pullSpeed || 0);
    var now = this.ctx.currentTime;

    if (p <= 0.01 || spd < 6) {
      if (this._stretchActive && this._stretchGain && this._creakGain) {
        this._stretchGain.gain.setTargetAtTime(0.00001, now, 0.007);
        this._creakGain.gain.setTargetAtTime(0.00001, now, 0.007);
        this._stretchIdleFrames += 1;
        if (this._stretchIdleFrames >= 8) {
          this.stopStretch(false);
        }
      }
      return;
    }

    this._ensureStretchNodes();
    if (!this._stretchActive) return;
    this._stretchIdleFrames = 0;

    var speedGate = Math.min(1, (spd - 6) / 320);
    var targetRub = Math.max(0.00001, speedGate * (0.14 + p * 0.22));
    var targetFreq = 440 + p * 1420;

    this._stretchFilter.frequency.setTargetAtTime(targetFreq, now, 0.016);
    this._stretchGain.gain.setTargetAtTime(targetRub, now, 0.012);

    // Subtle taut thread creak only when actively moving inside top 15% overload red zone (p > 0.85)
    var creakAmp = (p > 0.85 && speedGate > 0.05) ? (speedGate * (p - 0.85) * 0.42) : 0.00001;
    this._creakOsc.frequency.setTargetAtTime(220 + p * 172, now, 0.018);
    this._creakGain.gain.setTargetAtTime(Math.max(0.00001, creakAmp), now, 0.007);
  };

  // Dual-mode click-free stopStretch(immediate): smooth 5ms fade when running, instant cut on suspend
  KukuAudio.prototype.stopStretch = function (immediate) {
    if (!this._stretchActive || !this.ctx) return;
    var now = this.ctx.currentTime;
    var s = this._stretchSrc;
    var bp = this._stretchFilter;
    var g = this._stretchGain;
    var o = this._creakOsc;
    var cg = this._creakGain;
    var nodes = [s, bp, g, o, cg];

    this._stretchSrc = null;
    this._stretchFilter = null;
    this._stretchGain = null;
    this._creakOsc = null;
    this._creakGain = null;
    this._stretchActive = false;
    this._stretchIdleFrames = 0;

    try {
      if (g) g.gain.cancelScheduledValues(now);
      if (cg) cg.gain.cancelScheduledValues(now);
      if (immediate || this.ctx.state !== 'running') {
        if (g) g.gain.setValueAtTime(0, now);
        if (cg) cg.gain.setValueAtTime(0, now);
        if (s) s.stop(now);
        if (o) o.stop(now);
        for (var i = 0; i < nodes.length; i++) safeDisconnect(nodes[i]);
      } else {
        if (g) g.gain.setTargetAtTime(0.00001, now, 0.005);
        if (cg) cg.gain.setTargetAtTime(0.00001, now, 0.005);
        if (s) s.stop(now + 0.032);
        if (o) o.stop(now + 0.032);
        this._autoDisconnect(s, nodes);
      }
    } catch (_) {
      for (var j = 0; j < nodes.length; j++) safeDisconnect(nodes[j]);
    }
  };

  // ======================== Physical-Modeling Workshop SFX ========================

  // 1. Q-plush slingshot launch glide + cloth whoosh (+ golden twang on overload)
  KukuAudio.prototype.playLaunch = function (powerNorm, isOverload, when) {
    if (!this._canPlay()) return;
    if (typeof isOverload === 'number' && when === undefined) {
      when = isOverload;
      isOverload = false;
    }
    if (this._throttle('launch', 35, when)) return;
    this.stopStretch(false);

    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var p = clamp(powerNorm === undefined ? 0.75 : powerNorm, 0.15, 1.0);
    var jit = this._jitter(0.032, when);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    var fStart = NOTE.G3 * jit;
    var fPeak = (NOTE.G4 + p * (NOTE.D5 - NOTE.G4)) * jit;
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fPeak, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(fPeak * 0.86, t + 0.16);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.30 + p * 0.10, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.21);
    this._autoDisconnect(osc, [osc, gain]);

    // Soft felt air whoosh
    var nSrc = ctx.createBufferSource();
    nSrc.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900 * jit, t);
    bp.frequency.exponentialRampToValueAtTime(2150 * jit, t + 0.075);
    bp.Q.value = 1.6;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.15 + p * 0.08, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    nSrc.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    nSrc.start(t, 0.1, 0.11);
    this._autoDisconnect(nSrc, [nSrc, bp, ng]);

    if (isOverload) {
      var tw = ctx.createOscillator();
      var tg = ctx.createGain();
      tw.type = 'triangle';
      tw.frequency.setValueAtTime(NOTE.C5 * jit, t);
      tw.frequency.exponentialRampToValueAtTime(NOTE.G5 * jit, t + 0.06);
      tg.gain.setValueAtTime(0.0001, t);
      tg.gain.linearRampToValueAtTime(0.19, t + 0.005);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      tw.connect(tg);
      tg.connect(this.sfxBus);
      tw.start(t);
      tw.stop(t + 0.17);
      this._autoDisconnect(tw, [tw, tg]);
    }
  };

  // Overload timeout in-place cotton deflate
  KukuAudio.prototype.playOverloadDeflate = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('deflate', 80, when)) return;
    this.stopStretch(false);
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.03, when);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(NOTE.A4 * jit, t);
    osc.frequency.exponentialRampToValueAtTime(NOTE.E3 * jit, t + 0.24);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.29);
    this._autoDisconnect(osc, [osc, gain]);

    var src = ctx.createBufferSource();
    src.buffer = this.feltBuf;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, t);
    lp.frequency.exponentialRampToValueAtTime(320, t + 0.22);
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.18, t + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(t, 0.3, 0.26);
    this._autoDisconnect(src, [src, lp, ng]);
  };

  // 2. Aerial hover brake: authentic 1568Hz (G6) brass thimble ping with 2.756x metallic modal overtone
  KukuAudio.prototype.playHoverPing = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('hover', 30, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.015, when);
    var f0 = NOTE.G6 * jit;

    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g1 = ctx.createGain();
    var g2 = ctx.createGain();

    o1.type = 'sine';
    o1.frequency.setValueAtTime(f0, t);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(f0 * 2.756, t); // Authentic metallic brass modal partial

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(0.24, t + 0.0025);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.085, t + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

    o1.connect(g1);
    o2.connect(g2);
    g1.connect(this.sfxBus);
    g2.connect(this.sfxBus);

    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.135);
    o2.stop(t + 0.06);
    this._autoDisconnect(o1, [o1, o2, g1, g2]);
  };

  // 3. Slam touchdown: felt sub kick + wooden QA stamp thud + ascending marimba + modal 2.756x celesta bullseye
  KukuAudio.prototype.playSlam = function (comboStep, isBullseye, when) {
    if (!this._canPlay()) return;
    if (this._throttle('slam', 28, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var idx = clamp(comboStep | 0, 0, SLAM_SCALE.length - 1);
    var jit = this._jitter(0.018, when);

    this._duckBgm(t, 0.70, 0.16);

    // Layer A: Felt-wrapped punchy sub kick
    var kick = ctx.createOscillator();
    var kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(164, t);
    kick.frequency.exponentialRampToValueAtTime(56, t + 0.095);
    kg.gain.setValueAtTime(0.0001, t);
    kg.gain.linearRampToValueAtTime(isBullseye ? 0.52 : 0.40, t + 0.004);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    kick.connect(kg);
    kg.connect(this.sfxBus);
    kick.start(t);
    kick.stop(t + 0.20);
    this._autoDisconnect(kick, [kick, kg]);

    // Layer B: Carved walnut inspection stamp thud
    var stampSrc = ctx.createBufferSource();
    stampSrc.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isBullseye ? 690 : 520) * jit, t);
    bp.Q.value = 3.2;
    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.34, t + 0.003);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.058);
    stampSrc.connect(bp);
    bp.connect(sg);
    sg.connect(this.sfxBus);
    stampSrc.start(t, 0.45, 0.07);
    this._autoDisconnect(stampSrc, [stampSrc, bp, sg]);

    // Layer C: C-pentatonic ascending rosewood marimba (1x + 3.98x)
    var mFreq = SLAM_SCALE[idx] * jit;
    this._trigMarimbaNote(t + 0.005, mFreq, isBullseye ? 0.36 : 0.28, this.sfxBus, 0);

    // Bullseye bonus: modal 2.756x celesta brass shimmer
    if (isBullseye) {
      this._trigCelestaNote(t + 0.012, mFreq * 2 <= 3200 ? mFreq * 2 : NOTE.G6, 0.18, 0.15, this.sfxBus);
    }
  };

  // 3b. Graded Edge-Graze Slam ("擦边保连!"): crisp felt-wood rebound + reassuring C-pentatonic marimba chime
  KukuAudio.prototype.playGrazeSlam = function (comboStep, preserveChain, when) {
    if (!this._canPlay()) return;
    if (this._throttle('graze', 28, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var idx = clamp(comboStep | 0, 0, SLAM_SCALE.length - 1);
    var jit = this._jitter(0.022, when);

    this._duckBgm(t, 0.78, 0.12);

    // Warm medium felt kick
    var kick = ctx.createOscillator();
    var kg = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(146 * jit, t);
    kick.frequency.exponentialRampToValueAtTime(64, t + 0.075);
    kg.gain.setValueAtTime(0.0001, t);
    kg.gain.linearRampToValueAtTime(0.36, t + 0.004);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    kick.connect(kg);
    kg.connect(this.sfxBus);
    kick.start(t);
    kick.stop(t + 0.16);
    this._autoDisconnect(kick, [kick, kg]);

    // Tactile board-edge woodblock tap
    this._trigWoodblock(t + 0.003, NOTE.G5 * jit, 0.21, this.sfxBus);

    // Reassuring marimba confirmation (keeps melodic momentum alive!)
    var mFreq = SLAM_SCALE[idx] * jit;
    this._trigMarimbaNote(t + 0.008, mFreq, preserveChain ? 0.27 : 0.21, this.sfxBus, -0.10);
    if (preserveChain) {
      var fifthIdx = Math.min(SLAM_SCALE.length - 1, idx + 2);
      this._trigMarimbaNote(t + 0.036, SLAM_SCALE[fifthIdx] * jit, 0.18, this.sfxBus, 0.14);
    }
  };

  // 3c. 3+ Smile Frenzy Golden-Backstitch Celesta Harmonic Flourish (pentatonic 2.756x shimmering sparkle!)
  KukuAudio.prototype.playFrenzySlamFlourish = function (smileChain, when) {
    if (!this._canPlay()) return;
    if (this._throttle('frenzyflourish', 55, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var jit = this._jitter(0.012, when);
    var phrases = [
      [NOTE.E5, NOTE.G5, NOTE.C6],
      [NOTE.G5, NOTE.A5, NOTE.D6],
      [NOTE.A5, NOTE.C6, NOTE.E6],
      [NOTE.C6, NOTE.E6, NOTE.G6]
    ];
    var seq = phrases[clamp((smileChain || 3) - 3, 0, phrases.length - 1)];
    var pans = [-0.22, 0.0, 0.24];
    for (var i = 0; i < seq.length; i++) {
      this._trigCelestaNote(t + 0.018 + i * 0.026, seq[i] * jit, 0.145, pans[i], this.sfxBus);
    }
  };

  // Dedicated 3-Smile Golden Thread Frenzy Fanfare (6-note stereo Marimba + Celesta + BGM duck)
  KukuAudio.prototype.playFrenzyFanfare = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('frenzy', 120, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;

    this._duckBgm(t, 0.68, 0.34);

    var chord = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6, NOTE.E6];
    var pans = [-0.28, -0.16, -0.04, 0.08, 0.20, 0.30];
    for (var i = 0; i < chord.length; i++) {
      var st = t + i * 0.026;
      this._trigMarimbaNote(st, chord[i], 0.18, this.sfxBus, pans[i]);
      if (i >= 3) {
        this._trigCelestaNote(st + 0.008, chord[i], 0.15, pans[i], this.sfxBus);
      }
    }
  };

  // Dedicated muffled repeat-floor anti-cheese dull bounce (sine drop + 360Hz lowpass felt fiber thump)
  KukuAudio.prototype.playDullBounce = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('dull', 40, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.04, when);

    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(NOTE.D3 * jit, t);
    o.frequency.exponentialRampToValueAtTime(84, t + 0.085);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.13);
    this._autoDisconnect(o, [o, g]);

    var src = ctx.createBufferSource();
    src.buffer = this.feltBuf;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360 * jit, t);
    var fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, t);
    fg.gain.linearRampToValueAtTime(0.14, t + 0.005);
    fg.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    src.connect(lp);
    lp.connect(fg);
    fg.connect(this.sfxBus);
    src.start(t, 0.2, 0.09);
    this._autoDisconnect(src, [src, lp, fg]);
  };

  // 4. Edge-triggered frown -> smile joyful plush chirp (E5 -> C6 on voiceBus)
  KukuAudio.prototype.playSmileChirp = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('chirp', 55, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.02, when);

    var osc = ctx.createOscillator();
    var peak = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(NOTE.E5 * jit, t);
    osc.frequency.setValueAtTime(NOTE.E5 * jit, t + 0.050);
    osc.frequency.exponentialRampToValueAtTime(NOTE.C6 * jit, t + 0.086);
    osc.frequency.setValueAtTime(NOTE.C6 * jit, t + 0.18);

    peak.type = 'peaking';
    peak.frequency.value = 1450;
    peak.Q.value = 2.4;
    peak.gain.value = 5.5;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.30, t + 0.012);
    gain.gain.linearRampToValueAtTime(0.19, t + 0.054);
    gain.gain.linearRampToValueAtTime(0.34, t + 0.094);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    osc.connect(peak);
    peak.connect(gain);
    gain.connect(this.voiceBus);

    osc.start(t);
    osc.stop(t + 0.26);
    this._autoDisconnect(osc, [osc, peak, gain]);
  };

  // 5. Signature Kuku Pony +/-2% jittered dual-syllable formant "呜啵~" whimper
  // Triangle G4->C4->D4 + 680/1450Hz nasal formants + 480Hz body + 24Hz AM 19.88% (<= 20.6%) + A3->C5 cheek pop
  KukuAudio.prototype.playWhimper = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('whimper', 105, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.02, when);

    this._duckBgm(t, 0.72, 0.36);

    var srcOsc = ctx.createOscillator();
    srcOsc.type = 'triangle';
    srcOsc.frequency.setValueAtTime(NOTE.G4 * jit, t);
    srcOsc.frequency.exponentialRampToValueAtTime(NOTE.C4 * jit, t + 0.16);
    srcOsc.frequency.exponentialRampToValueAtTime(NOTE.D4 * jit, t + 0.30);
    srcOsc.frequency.exponentialRampToValueAtTime(NOTE.D4 * 0.96 * jit, t + 0.39);

    // 24Hz gentle tearful AM strictly 19.88% <= 20.6%
    var amCarrier = ctx.createGain();
    amCarrier.gain.setValueAtTime(0.83, t);
    var amLfo = ctx.createOscillator();
    amLfo.type = 'sine';
    amLfo.frequency.setValueAtTime(24, t);
    var amDepth = ctx.createGain();
    amDepth.gain.setValueAtTime(0.165, t);

    amLfo.connect(amDepth);
    amDepth.connect(amCarrier.gain);

    var f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(680, t);
    f1.Q.value = 3.2;

    var f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1450, t);
    f2.Q.value = 4.2;

    var fBody = ctx.createBiquadFilter();
    fBody.type = 'lowpass';
    fBody.frequency.setValueAtTime(480, t);

    var g1 = ctx.createGain();
    g1.gain.value = 1.08;
    var g2 = ctx.createGain();
    g2.gain.value = 0.64;
    var gBody = ctx.createGain();
    gBody.gain.value = 0.34;

    var env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.48, t + 0.032);
    env.gain.linearRampToValueAtTime(0.38, t + 0.19);
    env.gain.linearRampToValueAtTime(0.30, t + 0.30);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

    srcOsc.connect(amCarrier);
    amCarrier.connect(f1);
    amCarrier.connect(f2);
    amCarrier.connect(fBody);
    f1.connect(g1);
    f2.connect(g2);
    fBody.connect(gBody);
    g1.connect(env);
    g2.connect(env);
    gBody.connect(env);
    env.connect(this.voiceBus);

    srcOsc.start(t);
    amLfo.start(t);
    srcOsc.stop(t + 0.44);
    amLfo.stop(t + 0.44);
    this._autoDisconnect(srcOsc, [srcOsc, amLfo, amDepth, amCarrier, f1, f2, fBody, g1, g2, gBody, env]);

    // Second syllable "啵~" cheek rebound pop at t + 0.24s (A3 -> C5)
    var popT = t + 0.24;
    var pop = ctx.createOscillator();
    var popG = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(NOTE.A3 * jit, popT);
    pop.frequency.exponentialRampToValueAtTime(NOTE.C5 * jit, popT + 0.026);
    popG.gain.setValueAtTime(0.0001, popT);
    popG.gain.linearRampToValueAtTime(0.24, popT + 0.005);
    popG.gain.exponentialRampToValueAtTime(0.0001, popT + 0.046);
    pop.connect(popG);
    popG.connect(this.voiceBus);
    pop.start(popT);
    pop.stop(popT + 0.056);
    this._autoDisconnect(pop, [pop, popG]);
  };

  // 6. Corrugated cardboard shatter / soft-step collapse: 6 staggered 15ms grains + A3->E5 spring + BGM duck
  KukuAudio.prototype.playCardboardBurst = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('cardboard', 38, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.035, when);
    var freqs = [620, 940, 1320, 780, 1680, 1120];

    this._duckBgm(t, 0.74, 0.22);

    for (var i = 0; i < 6; i++) {
      var gt = t + i * 0.015;
      var src = ctx.createBufferSource();
      src.buffer = this.pinkBuf;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freqs[i] * jit, gt);
      bp.Q.value = 2.6;

      var gain = ctx.createGain();
      var amp = 0.26 * (1 - i * 0.09);
      gain.gain.setValueAtTime(0.0001, gt);
      gain.gain.linearRampToValueAtTime(amp, gt + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, gt + 0.052);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.sfxBus);
      src.start(gt, (0.15 + i * 0.31) % 2.2, 0.065);
      this._autoDisconnect(src, [src, bp, gain]);
    }

    var spr = ctx.createOscillator();
    var sg = ctx.createGain();
    spr.type = 'triangle';
    spr.frequency.setValueAtTime(NOTE.A3 * jit, t + 0.01);
    spr.frequency.exponentialRampToValueAtTime(NOTE.E5 * jit, t + 0.14);
    sg.gain.setValueAtTime(0.0001, t + 0.01);
    sg.gain.linearRampToValueAtTime(0.30, t + 0.022);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    spr.connect(sg);
    sg.connect(this.sfxBus);
    spr.start(t + 0.01);
    spr.stop(t + 0.23);
    this._autoDisconnect(spr, [spr, sg]);
  };

  // 7. Brass tailor ruler seesaw wood-pivot FM vibrato creak
  KukuAudio.prototype.playSeesawCreak = function (angVel, when) {
    if (!this._canPlay()) return;
    if (this._throttle('creak', 80, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var intensity = clamp(Math.abs(angVel || 1.5) / 4.5, 0.22, 1.0);
    var jit = this._jitter(0.035, when);

    var osc = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoG = ctx.createGain();
    var bp = ctx.createBiquadFilter();
    var gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((240 + intensity * 150) * jit, t);
    osc.frequency.linearRampToValueAtTime((195 + intensity * 120) * jit, t + 0.14);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(22 + intensity * 14, t);
    lfoG.gain.value = 35;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(740, t);
    bp.Q.value = 4.5;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.20 * intensity, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.18);
    lfo.stop(t + 0.18);
    this._autoDisconnect(osc, [osc, lfo, lfoG, bp, gain]);
  };

  // 8. Pearlescent silk platform satin slip
  KukuAudio.prototype.playSilkSlide = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('silkslide', 90, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.035, when);

    var src = ctx.createBufferSource();
    src.buffer = this.feltBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200 * jit, t);
    bp.frequency.exponentialRampToValueAtTime(3600 * jit, t + 0.08);
    bp.frequency.exponentialRampToValueAtTime(1850 * jit, t + 0.18);
    bp.Q.value = 3.0;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.23, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(t, 0.25, 0.22);
    this._autoDisconnect(src, [src, bp, gain]);
  };

  // 9. Presser-foot 3-stitch lock on silk platform + A5 golden chime
  KukuAudio.prototype.playSilkStitchLock = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('stitchlock', 45, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.025, when);

    for (var i = 0; i < 3; i++) {
      var st = t + i * 0.028;
      var click = ctx.createOscillator();
      var cg = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime((1950 + i * 180) * jit, st);
      click.frequency.exponentialRampToValueAtTime(420, st + 0.018);
      cg.gain.setValueAtTime(0.0001, st);
      cg.gain.linearRampToValueAtTime(0.22, st + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.0001, st + 0.024);
      click.connect(cg);
      cg.connect(this.sfxBus);
      click.start(st);
      click.stop(st + 0.03);
      this._autoDisconnect(click, [click, cg]);
    }

    var lockTone = ctx.createOscillator();
    var lg = ctx.createGain();
    lockTone.type = 'sine';
    lockTone.frequency.setValueAtTime(NOTE.A5 * jit, t + 0.075);
    lg.gain.setValueAtTime(0.0001, t + 0.075);
    lg.gain.linearRampToValueAtTime(0.19, t + 0.08);
    lg.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    lockTone.connect(lg);
    lg.connect(this.sfxBus);
    lockTone.start(t + 0.075);
    lockTone.stop(t + 0.23);
    this._autoDisconnect(lockTone, [lockTone, lg]);
  };

  // 10. Brass steam iron eruption jet + BGM ducking
  KukuAudio.prototype.playSteamBlast = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('steam', 60, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.025, when);

    this._duckBgm(t, 0.70, 0.28);

    var valve = ctx.createOscillator();
    var vg = ctx.createGain();
    valve.type = 'sine';
    valve.frequency.setValueAtTime(1760 * jit, t);
    valve.frequency.exponentialRampToValueAtTime(NOTE.G5 * jit, t + 0.025);
    vg.gain.setValueAtTime(0.0001, t);
    vg.gain.linearRampToValueAtTime(0.25, t + 0.002);
    vg.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    valve.connect(vg);
    vg.connect(this.sfxBus);
    valve.start(t);
    valve.stop(t + 0.045);
    this._autoDisconnect(valve, [valve, vg]);

    var src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(3600, t + 0.08);
    bp.frequency.exponentialRampToValueAtTime(950, t + 0.36);
    bp.Q.value = 1.4;
    var sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.38, t + 0.015);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    src.connect(bp);
    bp.connect(sg);
    sg.connect(this.sfxBus);
    src.start(t, 0.6, 0.40);
    this._autoDisconnect(src, [src, bp, sg]);

    var lift = ctx.createOscillator();
    var lg = ctx.createGain();
    lift.type = 'triangle';
    lift.frequency.setValueAtTime(NOTE.G4 * jit, t + 0.01);
    lift.frequency.exponentialRampToValueAtTime(NOTE.G5 * jit, t + 0.22);
    lg.gain.setValueAtTime(0.0001, t + 0.01);
    lg.gain.linearRampToValueAtTime(0.24, t + 0.025);
    lg.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    lift.connect(lg);
    lg.connect(this.sfxBus);
    lift.start(t + 0.01);
    lift.stop(t + 0.28);
    this._autoDisconnect(lift, [lift, lg]);
  };

  // 11. Soft landing pillow thump + banked pentatonic arpeggio + cushion modal bell chord
  KukuAudio.prototype.playSoftPlop = function (bankedScore, gotCushion, when) {
    if (!this._canPlay()) return;
    if (typeof gotCushion === 'number' && when === undefined) {
      when = gotCushion;
      gotCushion = false;
    }
    if (this._throttle('plop', 38, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.025, when);
    var didBank = bankedScore === true || (typeof bankedScore === 'number' && bankedScore > 0);

    var thud = ctx.createOscillator();
    var tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145 * jit, t);
    thud.frequency.exponentialRampToValueAtTime(NOTE.E2, t + 0.08);
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.26, t + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(t);
    thud.stop(t + 0.13);
    this._autoDisconnect(thud, [thud, tg]);

    if (didBank) {
      var notes = [NOTE.C5, NOTE.E5, NOTE.G5];
      for (var i = 0; i < notes.length; i++) {
        this._trigMarimbaNote(t + 0.028 + i * 0.050, notes[i], 0.22, this.sfxBus, (i - 1) * 0.14);
      }
    }

    if (gotCushion) {
      var chord = [NOTE.C5, NOTE.G5, NOTE.C6];
      for (var c = 0; c < chord.length; c++) {
        this._trigCelestaNote(t + 0.14 + c * 0.034, chord[c], 0.16, (c - 1) * 0.18, this.sfxBus);
      }
    }
  };

  // 11b. 4F+ Yellow Pincushion Fluffy Cotton Bounce & +15% Warm-Cotton Bank SFX
  KukuAudio.prototype.playPincushionPlop = function (bankedScore, gotCushion, when) {
    if (!this._canPlay()) return;
    if (this._throttle('pincushion', 38, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.025, when);
    var didBank = bankedScore === true || (typeof bankedScore === 'number' && bankedScore > 0);

    // Soft plush rebound boing (175Hz -> 94Hz -> 132Hz)
    var body = ctx.createOscillator();
    var bg = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(175 * jit, t);
    body.frequency.exponentialRampToValueAtTime(94 * jit, t + 0.065);
    body.frequency.exponentialRampToValueAtTime(136 * jit, t + 0.135);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.30, t + 0.010);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    body.connect(bg);
    bg.connect(this.sfxBus);
    body.start(t);
    body.stop(t + 0.19);
    this._autoDisconnect(body, [body, bg]);

    // Fluffy cotton wool air puff
    var puff = ctx.createBufferSource();
    puff.buffer = this.feltBuf;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1050 * jit, t);
    lp.frequency.exponentialRampToValueAtTime(340, t + 0.15);
    var pg = ctx.createGain();
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime(0.24, t + 0.014);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    puff.connect(lp);
    lp.connect(pg);
    pg.connect(this.sfxBus);
    puff.start(t, 0.12, 0.19);
    this._autoDisconnect(puff, [puff, lp, pg]);

    if (didBank) {
      // Lush 4-note warm rising pentatonic arpeggio + celesta crown for +15% warm-cotton bonus!
      var warmNotes = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5];
      for (var i = 0; i < warmNotes.length; i++) {
        this._trigMarimbaNote(t + 0.025 + i * 0.044, warmNotes[i], 0.22, this.sfxBus, (i - 1.5) * 0.12);
      }
      this._trigCelestaNote(t + 0.17, NOTE.C6, 0.18, 0.10, this.sfxBus);
    }

    if (gotCushion) {
      var chord = [NOTE.C5, NOTE.G5, NOTE.C6];
      for (var c = 0; c < chord.length; c++) {
        this._trigCelestaNote(t + 0.21 + c * 0.032, chord[c], 0.15, (c - 1) * 0.18, this.sfxBus);
      }
    }
  };

  // 12. 12F Red silk ribbon tear + copper modal bells (G5 - A5 - C6, 2.756x partial) + BGM duck
  KukuAudio.prototype.playRibbonTear = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('ribbon', 80, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;

    this._duckBgm(t, 0.72, 0.30);

    var src = ctx.createBufferSource();
    src.buffer = this.whiteBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3000, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + 0.12);
    bp.Q.value = 1.9;
    var rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, t);
    rg.gain.linearRampToValueAtTime(0.22, t + 0.01);
    rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(bp);
    bp.connect(rg);
    rg.connect(this.sfxBus);
    src.start(t, 0.2, 0.16);
    this._autoDisconnect(src, [src, bp, rg]);

    var bells = [NOTE.G5, NOTE.A5, NOTE.C6];
    for (var i = 0; i < bells.length; i++) {
      this._trigCelestaNote(t + 0.04 + i * 0.072, bells[i], 0.22, (i - 1) * 0.20, this.sfxBus);
    }
  };

  // 13. Safety cotton cushion trampoline rescue + BGM duck
  KukuAudio.prototype.playCushionSave = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('cushion', 80, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;

    this._duckBgm(t, 0.72, 0.26);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(NOTE.A2, t);
    osc.frequency.exponentialRampToValueAtTime(NOTE.E4, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(NOTE.C5, t + 0.24);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.40, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.36);
    this._autoDisconnect(osc, [osc, gain]);

    var src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, t);
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.25, t + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(t, 0.8, 0.25);
    this._autoDisconnect(src, [src, lp, ng]);
  };

  // Auxiliary tactile workshop SFX
  KukuAudio.prototype.playWallBounce = function (isGoldEdge, when) {
    if (!this._canPlay()) return;
    if (this._throttle('wall', 32, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var jit = this._jitter(0.032, when);

    this._trigWoodblock(t, (isGoldEdge ? NOTE.G5 : NOTE.G3) * jit, isGoldEdge ? 0.26 : 0.20, this.sfxBus);
    if (isGoldEdge) {
      this._trigMarimbaNote(t + 0.01, NOTE.C6 * jit, 0.20, this.sfxBus, 0);
    }
  };

  KukuAudio.prototype.playThreadCollect = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('thread', 28, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var pan = this.isOffline ? 0 : (this._jitterRng() - 0.5) * 0.3;
    this._trigMarimbaNote(t, NOTE.E6 * this._jitter(0.025, when), 0.18, this.sfxBus, pan);
  };

  KukuAudio.prototype.playPatchSelect = function (when) {
    if (!this._canPlay()) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var notes = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6];
    for (var i = 0; i < notes.length; i++) {
      this._trigMarimbaNote(t + i * 0.045, notes[i], 0.23, this.sfxBus, (i - 1.5) * 0.14);
    }
  };

  KukuAudio.prototype.playPatchPick = KukuAudio.prototype.playPatchSelect;

  KukuAudio.prototype.playButtonClick = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('btn', 35, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    this._trigWoodblock(t, NOTE.C6 * this._jitter(0.025, when), 0.16, this.sfxBus);
  };

  KukuAudio.prototype.playSkinSwitch = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('skin', 40, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var jit = this._jitter(0.015, when);
    this._trigMarimbaNote(t, NOTE.G5 * jit, 0.18, this.sfxBus, -0.12);
    this._trigCelestaNote(t + 0.042, NOTE.C6 * jit, 0.16, 0.12, this.sfxBus);
  };

  KukuAudio.prototype.playLockedWobble = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('lockwobble', 55, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    var jit = this._jitter(0.02, when);
    this._trigWoodblock(t, NOTE.E5 * jit, 0.14, this.sfxBus);
    this._trigWoodblock(t + 0.042, NOTE.D5 * jit, 0.12, this.sfxBus);
  };

  KukuAudio.prototype.playAimTick = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('aimtick', 45, when)) return;
    var t = when !== undefined ? when : this.ctx.currentTime;
    this._trigBobbinTick(t, 0.13, this.sfxBus);
  };

  // Delicate, crisp brass thimble alignment tick (180ms cooldown anti-spam) when passing directly over a fresh red heart!
  KukuAudio.prototype.playAlignTick = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('aligntick', 180, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.012, when);
    var f0 = NOTE.E6 * jit;

    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g1 = ctx.createGain();
    var g2 = ctx.createGain();

    o1.type = 'sine';
    o1.frequency.setValueAtTime(f0, t);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(f0 * 2.756, t);

    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(0.13, t + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.042, t + 0.0015);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);

    o1.connect(g1);
    o2.connect(g2);
    g1.connect(this.sfxBus);
    g2.connect(this.sfxBus);

    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.056);
    o2.stop(t + 0.032);
    this._autoDisconnect(o1, [o1, o2, g1, g2]);
  };

  // Overload "金针穿心!" Copper Cymbal Resonance + Radiant Pentatonic Crown
  KukuAudio.prototype.playGoldenNeedleCrash = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('goldneedle', 70, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.015, when);

    this._duckBgm(t, 0.62, 0.34);

    // 6-partial inharmonic bronze cymbal resonance ring
    var ratios = [1.0, 1.48, 2.13, 2.756, 3.84, 5.12];
    var baseHz = 440 * jit;
    var sumG = ctx.createGain();
    sumG.gain.setValueAtTime(0.0001, t);
    sumG.gain.linearRampToValueAtTime(0.24, t + 0.004);
    sumG.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
    sumG.connect(this.sfxBus);

    var modalNodes = [sumG];
    var primaryOsc = null;
    for (var i = 0; i < ratios.length; i++) {
      var o = ctx.createOscillator();
      var og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(baseHz * ratios[i], t);
      og.gain.value = 0.26 / (1 + i * 0.45);
      o.connect(og);
      og.connect(sumG);
      o.start(t);
      o.stop(t + 0.46);
      modalNodes.push(o, og);
      if (i === 0) primaryOsc = o;
    }
    this._autoDisconnect(primaryOsc, modalNodes);

    // Crisp metallic brass shimmer burst
    var nSrc = ctx.createBufferSource();
    nSrc.buffer = this.whiteBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(4800, t);
    hp.Q.value = 1.8;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.16, t + 0.005);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    nSrc.connect(hp);
    hp.connect(ng);
    ng.connect(this.sfxBus);
    nSrc.start(t, 0.14, 0.30);
    this._autoDisconnect(nSrc, [nSrc, hp, ng]);

    // Radiant C-pentatonic golden needle bell arpeggio (C6 -> E6 -> G6)
    this._trigCelestaNote(t + 0.012, NOTE.C6 * jit, 0.20, -0.18, this.sfxBus);
    this._trigCelestaNote(t + 0.045, NOTE.E6 * jit, 0.21, 0.0, this.sfxBus);
    this._trigCelestaNote(t + 0.082, NOTE.G6 * jit, 0.22, 0.20, this.sfxBus);
  };

  // Urgent QC Order Completed: Crisp Red-Ink Workshop Stamp Thud + Cheerful 4-Note Pentatonic Fanfare
  KukuAudio.prototype.playOrderComplete = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('orderdone', 90, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;

    this._duckBgm(t, 0.72, 0.26);

    // Carved wooden QC stamp impact
    var thud = ctx.createOscillator();
    var tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(180, t);
    thud.frequency.exponentialRampToValueAtTime(68, t + 0.065);
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.32, t + 0.004);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(t);
    thud.stop(t + 0.13);
    this._autoDisconnect(thud, [thud, tg]);

    var fanfare = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6];
    for (var i = 0; i < fanfare.length; i++) {
      this._trigMarimbaNote(t + 0.025 + i * 0.046, fanfare[i], 0.21, this.sfxBus, (i - 1.5) * 0.14);
      if (i >= 2) {
        this._trigCelestaNote(t + 0.032 + i * 0.046, fanfare[i], 0.15, (i - 1.5) * 0.16, this.sfxBus);
      }
    }
  };

  // Desktop Left-Tray "笑!" Wooden Stamp Click Easter Egg SFX
  KukuAudio.prototype.playStampEasterEgg = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('stampegg', 55, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.03, when);

    var pad = ctx.createOscillator();
    var pg = ctx.createGain();
    pad.type = 'sine';
    pad.frequency.setValueAtTime(175 * jit, t);
    pad.frequency.exponentialRampToValueAtTime(64, t + 0.055);
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.linearRampToValueAtTime(0.30, t + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    pad.connect(pg);
    pg.connect(this.sfxBus);
    pad.start(t);
    pad.stop(t + 0.11);
    this._autoDisconnect(pad, [pad, pg]);

    var src = ctx.createBufferSource();
    src.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(860 * jit, t);
    bp.Q.value = 3.0;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.24, t + 0.002);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(t, 0.32, 0.055);
    this._autoDisconnect(src, [src, bp, ng]);

    this._trigMarimbaNote(t + 0.016, NOTE.G5 * jit, 0.20, this.sfxBus, -0.22);
  };

  // Desktop Left-Tray "划粉" Tailor Chalk Click Easter Egg SFX
  KukuAudio.prototype.playChalkEasterEgg = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('chalkegg', 65, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.035, when);

    var src = ctx.createBufferSource();
    src.buffer = this.feltBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650 * jit, t);
    bp.frequency.exponentialRampToValueAtTime(2850 * jit, t + 0.085);
    bp.Q.value = 3.2;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(t, 0.18, 0.13);
    this._autoDisconnect(src, [src, bp, gain]);

    this._trigWoodblock(t + 0.01, NOTE.E6 * jit, 0.12, this.sfxBus);
  };

  // Hot Needle 3s Combo Window (+20%) Crisp Brass Thimble Harmonic Chime (escalates with smileChain!)
  KukuAudio.prototype.playHotNeedleChime = function (smileChain, when) {
    if (!this._canPlay()) return;
    if (this._throttle('hotneedle', 45, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.014, when);
    var pairs = [
      [NOTE.G5, NOTE.C6],
      [NOTE.A5, NOTE.D6],
      [NOTE.C6, NOTE.E6],
      [NOTE.D6, NOTE.G6]
    ];
    var pair = pairs[clamp((smileChain || 2) - 2, 0, pairs.length - 1)];

    // Crisp molten brass thimble transient ping (1.0 + 2.756 modal)
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g1 = ctx.createGain();
    var g2 = ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(pair[1] * jit, t);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(pair[1] * 2.756 * jit, t);
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(0.18, t + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.06, t + 0.0015);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o1.connect(g1);
    o2.connect(g2);
    g1.connect(this.sfxBus);
    g2.connect(this.sfxBus);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 0.155);
    o2.stop(t + 0.065);
    this._autoDisconnect(o1, [o1, o2, g1, g2]);

    // Shimmering stereo 5th/octave celesta harmony
    this._trigCelestaNote(t + 0.012, pair[0] * jit, 0.16, -0.18, this.sfxBus);
    this._trigCelestaNote(t + 0.042, pair[1] * jit, 0.18, 0.20, this.sfxBus);
  };

  // 18F+ Brass Giant Button Bumper "叮咚!" Resonant Bronze Bell Ricochet
  KukuAudio.prototype.playBrassButtonDing = function (hitCount, isGoldenNeedle, when) {
    if (!this._canPlay()) return;
    if (this._throttle('brassbtn', 42, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;
    var jit = this._jitter(0.015, when);
    var high = (hitCount || 1) >= 2 || isGoldenNeedle;
    var fDing = (high ? NOTE.A5 : NOTE.G5) * jit;
    var fDong = (high ? NOTE.E6 : NOTE.C6) * jit;

    // Tactile walnut-brass button knock transient
    this._trigWoodblock(t, NOTE.G5 * jit, 0.18, this.sfxBus);

    // Two-tone resonant bronze bell ("叮" -> "咚!") with 2.756x + 4.18x metallic partials
    var tones = [
      { f: fDing, delay: 0.0,   amp: 0.24, pan: -0.16 },
      { f: fDong, delay: 0.058, amp: 0.26, pan: 0.18 }
    ];
    for (var i = 0; i < tones.length; i++) {
      var tn = tones[i];
      var st = t + tn.delay;
      var oA = ctx.createOscillator();
      var oB = ctx.createOscillator();
      var oC = ctx.createOscillator();
      var gA = ctx.createGain();
      var gB = ctx.createGain();
      var gC = ctx.createGain();

      oA.type = 'sine';
      oA.frequency.setValueAtTime(tn.f, st);
      oB.type = 'sine';
      oB.frequency.setValueAtTime(tn.f * 2.756, st);
      oC.type = 'sine';
      oC.frequency.setValueAtTime(Math.min(7200, tn.f * 4.18), st);

      gA.gain.setValueAtTime(0.0001, st);
      gA.gain.linearRampToValueAtTime(tn.amp, st + 0.003);
      gA.gain.exponentialRampToValueAtTime(0.0001, st + 0.34);

      gB.gain.setValueAtTime(0.0001, st);
      gB.gain.linearRampToValueAtTime(tn.amp * 0.24, st + 0.002);
      gB.gain.exponentialRampToValueAtTime(0.0001, st + 0.12);

      gC.gain.setValueAtTime(0.0001, st);
      gC.gain.linearRampToValueAtTime(tn.amp * 0.10, st + 0.002);
      gC.gain.exponentialRampToValueAtTime(0.0001, st + 0.065);

      var clean = [oA, oB, oC, gA, gB, gC];
      oA.connect(gA);
      oB.connect(gB);
      oC.connect(gC);
      this._routeToBus([gA, gB, gC], this.sfxBus, tn.pan, clean);

      oA.start(st);
      oB.start(st);
      oC.start(st);
      oA.stop(st + 0.36);
      oB.stop(st + 0.14);
      oC.stop(st + 0.08);
      this._autoDisconnect(oA, clean);
    }
  };

  // 20F / 40F Boss Inspection Golden Embroidery Ring Coronation Fanfare
  KukuAudio.prototype.playGoldRingCrown = function (when) {
    if (!this._canPlay()) return;
    if (this._throttle('goldring', 90, when)) return;
    var ctx = this.ctx;
    var t = when !== undefined ? when : ctx.currentTime;

    this._duckBgm(t, 0.64, 0.42);

    var gliss = [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6, NOTE.E6, NOTE.G6];
    var pans = [-0.28, -0.17, -0.06, 0.06, 0.17, 0.28];
    for (var i = 0; i < gliss.length; i++) {
      var st = t + i * 0.032;
      this._trigCelestaNote(st, gliss[i], 0.17, pans[i], this.sfxBus);
      if (i % 2 === 0) {
        this._trigWarmPluck(st, gliss[i] * 0.5, 0.16, -pans[i] * 0.5, this.sfxBus);
      }
    }

    // Airy silk whoosh burst as pony glides through the golden embroidery ring
    var nSrc = ctx.createBufferSource();
    nSrc.buffer = this.pinkBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.exponentialRampToValueAtTime(4800, t + 0.18);
    bp.Q.value = 1.8;
    var ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.16, t + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    nSrc.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    nSrc.start(t, 0.22, 0.26);
    this._autoDisconnect(nSrc, [nSrc, bp, ng]);
  };

  // ======================== 5.0-Second Studio Showcase Mix (OfflineAudioContext Ready) ========================

  KukuAudio.prototype.renderDemoMix = function (startTime) {
    if (!this.ready && this.ctx) {
      this._initGraph();
    }
    if (!this.ready) return 0;

    var t0 = startTime !== undefined && startTime !== null ? startTime : 0.05;
    var step = this.stepSec; // ~0.12712s; 36 steps ~ 4.58s + smooth natural outro by 4.98s

    // 1. Sampled showcase across 4 eras of our 128-step A-A'-B-C C-pentatonic symphony
    for (var i = 0; i < 36; i++) {
      var st = t0 + i * step + ((i % 2 === 1) ? step * 0.08 : 0);
      var l1 = 1.0;
      var l2 = i >= 6 ? 1.0 : 0.0;
      var l3 = i >= 14 ? 1.0 : 0.0;
      var demoEraW = i < 9 ? [1, 0, 0, 0] : (i < 18 ? [0, 1, 0, 0] : (i < 27 ? [0, 0, 1, 0] : [0, 0, 0, 1]));
      if (i >= 32) {
        var fade = (36 - i) / 4;
        l1 *= fade;
        l2 *= fade;
        l3 *= fade;
      }
      this._scheduleBgmStep((i * 3) % TOTAL_BGM_STEPS, st, l1, l2, l3, demoEraW, i >= 24 ? 0.8 : 0);
    }

    // 2. Complete 5.0s physical-modeling acoustic gameplay loop showcase
    this.playLaunch(0.88, true, t0 + 0.12);
    this.playAlignTick(t0 + 0.42);
    this.playHoverPing(t0 + 0.54);
    this.playSlam(0, true, t0 + 0.72);
    this.playGoldenNeedleCrash(t0 + 0.75);
    this.playSmileChirp(t0 + 0.82);

    this.playSlam(2, false, t0 + 1.30);
    this.playSilkStitchLock(t0 + 1.38);

    this.playSlam(4, true, t0 + 1.90);
    this.playFrenzyFanfare(t0 + 1.96);
    this.playCardboardBurst(t0 + 2.18);

    this.playRibbonTear(t0 + 2.74);
    this.playHotNeedleChime(3, t0 + 2.90);
    this.playOrderComplete(t0 + 3.04);
    this.playBrassButtonDing(1, true, t0 + 3.22);
    this.playSteamBlast(t0 + 3.42);
    this.playGoldRingCrown(t0 + 3.66);
    this.playSoftPlop(680, true, t0 + 3.94);
    this.playWhimper(t0 + 4.28);

    return 5.0;
  };

  global.KukuAudio = KukuAudio;
})(window);

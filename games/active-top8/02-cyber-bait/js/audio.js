/* Pure offline studio-mastered 4-bus Web Audio engine: 6-Wave Jiangnan Soundtrack, 60ms Coalescer & Beat Sync */
(function (root) {
  'use strict';

  var MAX_VOICES = 24;
  var PENTATONIC_C5_G6 = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

  // 6 distinct Jiangnan musical chapters (cycles smoothly in Endless W7+ with +4 BPM progressive lift)
  var WAVE_MOODS = [
    {
      // W1: Morning Dew Pentatonic (C Major Pentatonic — serene, warm wood bass & celadon dawn)
      id: 'morning_dew',
      bpm: 104,
      swing: 0,
      rainLevel: 0,
      scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
      bass: [130.81, 196.0, 164.81, 146.83],
      flute: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33],
      pluckPattern: [0, 2, 3, 5, 4, 3, 2, 1, 0, 3, 4, 6, 5, 4, 3, 2],
      pluckGain: 0.114,
      bassGain: 0.105,
      fluteGain: 0.066,
      padGain: 0.065,
      hasPad: true,
      hasWoodblock: false,
      hasWarmChords: false,
      hasWarDrums: false,
      hasBrass: false
    },
    {
      // W2: Lively Woodblock Bounce (G Major Pentatonic — sunny playful courtyard bounce)
      id: 'woodblock_bounce',
      bpm: 112,
      swing: 0,
      rainLevel: 0,
      scale: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99],
      bass: [196.0, 146.83, 164.81, 196.0, 220.0, 146.83, 196.0, 164.81],
      flute: [587.33, 783.99, 880.0, 783.99, 987.77, 880.0, 783.99, 659.25],
      pluckPattern: [2, 3, 5, 4, 2, 5, 6, 5, 3, 4, 6, 5, 4, 2, 3, 0],
      pluckGain: 0.155,
      bassGain: 0.160,
      fluteGain: 0.095,
      padGain: 0,
      hasPad: false,
      hasWoodblock: true,
      hasWarmChords: false,
      hasWarDrums: false,
      hasBrass: false
    },
    {
      // W3: Lotus Rain + A-Minor Pentatonic (trimmed 0.16 pink-noise rain bed so W3 never overshoots W4/W5!)
      id: 'lotus_rain',
      bpm: 106,
      swing: 0,
      rainLevel: 0.16,
      scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
      bass: [110.0, 130.81, 146.83, 164.81, 110.0, 146.83, 130.81, 98.0],
      flute: [440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25],
      pluckPattern: [0, 1, 3, 5, 4, 3, 1, 2, 0, 3, 4, 6, 5, 4, 3, 1],
      pluckGain: 0.145,
      bassGain: 0.165,
      fluteGain: 0.098,
      padGain: 0.058,
      hasPad: true,
      hasWoodblock: false,
      hasWarmChords: false,
      hasWarDrums: false,
      hasBrass: false
    },
    {
      // W4: Sunset Warm Chords (F Major / Lydian glow — lush staggered Maj7/Add9 strums)
      id: 'sunset_chords',
      bpm: 110,
      swing: 0,
      rainLevel: 0,
      scale: [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46],
      bass: [174.61, 146.83, 130.81, 196.0, 174.61, 164.81, 146.83, 130.81],
      flute: [523.25, 587.33, 698.46, 880.0, 783.99, 698.46, 587.33, 523.25],
      pluckPattern: [2, 4, 5, 7, 5, 4, 3, 2, 1, 3, 5, 6, 5, 4, 2, 0],
      chords: [
        [349.23, 440.0, 523.25, 659.25], // Fmaj7
        [293.66, 349.23, 440.0, 523.25], // Dm7
        [233.08, 293.66, 349.23, 440.0], // Bbmaj7
        [261.63, 329.63, 392.0, 587.33]  // Cadd9
      ],
      pluckGain: 0.195,
      bassGain: 0.225,
      fluteGain: 0.125,
      padGain: 0,
      hasPad: false,
      hasWoodblock: true,
      hasWarmChords: true,
      hasWarDrums: false,
      hasBrass: false
    },
    {
      // W5: Night-Market Swing (D Major Pentatonic with authentic 0.16 lantern-festival swing groove)
      id: 'night_market_swing',
      bpm: 118,
      swing: 0.16,
      rainLevel: 0,
      scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99],
      bass: [146.83, 220.0, 185.0, 164.81, 146.83, 196.0, 220.0, 164.81],
      flute: [587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25, 587.33],
      pluckPattern: [0, 2, 3, 5, 3, 6, 5, 4, 0, 3, 5, 7, 6, 5, 3, 2],
      pluckGain: 0.230,
      bassGain: 0.265,
      fluteGain: 0.155,
      padGain: 0,
      hasPad: false,
      hasWoodblock: true,
      hasWarmChords: false,
      hasWarDrums: false,
      hasBrass: false
    },
    {
      // W6: Full-Moon Boss (A Dorian — driving war drums + ceremonial bronze brass + soaring flute)
      id: 'dorian_boss',
      bpm: 124,
      swing: 0,
      rainLevel: 0,
      scale: [220.0, 246.94, 261.63, 293.66, 329.63, 369.99, 392.0, 440.0],
      bass: [110.0, 110.0, 146.83, 130.81, 110.0, 164.81, 146.83, 98.0],
      flute: [440.0, 523.25, 659.25, 739.99, 880.0, 783.99, 659.25, 587.33],
      pluckPattern: [0, 2, 4, 5, 7, 5, 4, 3, 0, 3, 4, 6, 7, 6, 4, 2],
      pluckGain: 0.235,
      bassGain: 0.275,
      fluteGain: 0.170,
      padGain: 0,
      hasPad: false,
      hasWoodblock: false,
      hasWarmChords: false,
      hasWarDrums: true,
      hasBrass: true
    }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function centsJitter(maxCents) {
    var cents = (Math.random() * 2 - 1) * maxCents;
    return Math.pow(2, cents / 1200);
  }

  function CyberPondAudio() {
    this.ctx = null;
    this.initialized = false;
    this.muted = false;
    this.volume = 0.90;
    this.activeVoices = 0;

    // 4 Named Buses + Dual-Bypass Studio Mastering Dynamics Chain
    this.ambBus = null;
    this.rainGain = null;
    this.musicBus = null;
    this.musicDuck = null;
    this.sfxBus = null;
    this.cueBus = null;
    this.masterComp = null;
    this.compMakeup = null;
    this.cueLimiter = null;
    this.dcHighPass = null;
    this.finalSafetyLimiter = null;
    this.masterGain = null;

    // Pre-baked zero-mean offline noise buffers
    this.pinkNoiseBuf = null;
    this.whiteNoiseBuf = null;
    this.ambSource = null;
    this.rainSource = null;

    // Lookahead BGM scheduler & lifecycle guards
    this._schedulerId = 0;
    this._pickSfxTimer = 0;
    this._nextNoteTime = 0;
    this._stepIndex = 0;
    this._bgmRunning = false;
    this._allowWake = false;
    this._intensityWave = 1;
    this._intensityFlood = 0;
    this._intensityFever = false;
    this._lastMoodIndex = -1;

    // Beat-sync state for audiovisual breathing glow
    this._lastBeatTime = -1;
    this._beatDur = 0.56;

    // 60ms Swallow Event Coalescer (strictly opens window on FIRST swallow!)
    this._swallowCount = 0;
    this._swallowMaxChain = 1;
    this._swallowStep = 0;
    this._coalesceStartMs = -1;

    // Debounce, micro-stagger & throttle timestamps
    this._lastFakeDuckMs = 0;
    this._lastDuckStartTime = -1;
    this._lastCrackTime = -1;
    this._lastSfxMs = {};
  }

  CyberPondAudio.prototype.init = function () {
    if (this.initialized) return;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (_) {
      return;
    }

    var ctx = this.ctx;
    var now = ctx.currentTime;

    // 1. Named Buses (calibrated for W1 ~ -28..-30 LUFS calm, active melee ~ -19..-21 LUFS)
    this.ambBus = ctx.createGain();
    this.ambBus.gain.setValueAtTime(0.14, now);

    this.rainGain = ctx.createGain();
    this.rainGain.gain.setValueAtTime(0.0001, now);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.setValueAtTime(0.76, now);

    this.musicDuck = ctx.createGain();
    this.musicDuck.gain.setValueAtTime(1.0, now);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.setValueAtTime(1.55, now);

    this.cueBus = ctx.createGain();
    this.cueBus.gain.setValueAtTime(1.42, now);

    // 2. Dual-Bypass Dynamics + Makeup + Pre-Limiter 28Hz DC HPF + Final Safety Limiter (<= -1.5 dBTP, 0 clips!)
    this.masterComp = ctx.createDynamicsCompressor();
    this.masterComp.threshold.setValueAtTime(-11, now);
    this.masterComp.knee.setValueAtTime(12, now);
    this.masterComp.ratio.setValueAtTime(6, now);
    this.masterComp.attack.setValueAtTime(0.003, now);
    this.masterComp.release.setValueAtTime(0.11, now);

    this.compMakeup = ctx.createGain();
    this.compMakeup.gain.setValueAtTime(1.10, now);

    this.cueLimiter = ctx.createDynamicsCompressor();
    this.cueLimiter.threshold.setValueAtTime(-4, now);
    this.cueLimiter.knee.setValueAtTime(4, now);
    this.cueLimiter.ratio.setValueAtTime(12, now);
    this.cueLimiter.attack.setValueAtTime(0.002, now);
    this.cueLimiter.release.setValueAtTime(0.08, now);

    this.dcHighPass = ctx.createBiquadFilter();
    this.dcHighPass.type = 'highpass';
    this.dcHighPass.frequency.setValueAtTime(28, now);
    this.dcHighPass.Q.setValueAtTime(0.707, now);

    this.finalSafetyLimiter = ctx.createDynamicsCompressor();
    this.finalSafetyLimiter.threshold.setValueAtTime(-1.5, now);
    this.finalSafetyLimiter.knee.setValueAtTime(0, now);
    this.finalSafetyLimiter.ratio.setValueAtTime(20, now);
    this.finalSafetyLimiter.attack.setValueAtTime(0.001, now);
    this.finalSafetyLimiter.release.setValueAtTime(0.06, now);

    // Zero cold-start muted pop: lock exact initial gain BEFORE connecting to destination!
    this.masterGain = ctx.createGain();
    var initGain = (this.muted || this.volume <= 0) ? 0 : this.volume * this.volume;
    this.masterGain.gain.setValueAtTime(initGain, now);

    // Wire mastering topology
    this.rainGain.connect(this.ambBus);
    this.ambBus.connect(this.masterComp);
    this.musicBus.connect(this.musicDuck);
    this.musicDuck.connect(this.masterComp);
    this.sfxBus.connect(this.masterComp);

    this.cueBus.connect(this.cueLimiter);

    this.masterComp.connect(this.compMakeup);
    this.compMakeup.connect(this.dcHighPass);
    this.cueLimiter.connect(this.dcHighPass);
    this.dcHighPass.connect(this.finalSafetyLimiter);
    this.finalSafetyLimiter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // 3. Pre-bake zero-mean reusable offline noise buffers
    this._bakeBuffers();
    this._startAmbience();
    this.initialized = true;
    this._syncMoodBeds(now);
  };

  CyberPondAudio.prototype._bakeBuffers = function () {
    var ctx = this.ctx;
    var sr = ctx.sampleRate;

    // 3.6s seamless zero-mean pink/brown pond water & lotus rain buffer
    var ambLen = Math.floor(sr * 3.6);
    var ambBuf = ctx.createBuffer(1, ambLen, sr);
    var ad = ambBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    var sum = 0;
    for (var i = 0; i < ambLen; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      b3 = 0.850 * b3 + w * 0.040;
      var s = (b0 + b1 + b2 + b3) * 0.36;
      ad[i] = s;
      sum += s;
    }
    var mean = sum / ambLen;
    for (var i2 = 0; i2 < ambLen; i2++) {
      ad[i2] -= mean;
    }
    var fade = Math.min(2400, Math.floor(ambLen * 0.1));
    for (var f = 0; f < fade; f++) {
      var t = f / fade;
      ad[f] = ad[f] * t + ad[ambLen - fade + f] * (1 - t);
    }
    // Re-center after loop crossfade for ultra-clean DC < 1e-5
    var sum2 = 0;
    for (var i3 = 0; i3 < ambLen; i3++) sum2 += ad[i3];
    var mean2 = sum2 / ambLen;
    for (var i4 = 0; i4 < ambLen; i4++) ad[i4] -= mean2;
    this.pinkNoiseBuf = ambBuf;

    // 0.4s zero-mean white noise burst buffer for splashes, bamboo chiff & lacquer crackle
    var wLen = Math.floor(sr * 0.4);
    var wBuf = ctx.createBuffer(1, wLen, sr);
    var wd = wBuf.getChannelData(0);
    var wSum = 0;
    for (var j = 0; j < wLen; j++) {
      wd[j] = Math.random() * 2 - 1;
      wSum += wd[j];
    }
    var wMean = wSum / wLen;
    for (var j2 = 0; j2 < wLen; j2++) {
      wd[j2] -= wMean;
    }
    this.whiteNoiseBuf = wBuf;
  };

  CyberPondAudio.prototype._startAmbience = function () {
    if (!this.ctx || !this.pinkNoiseBuf || this.ambSource) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    // Calm celadon pond water ripple bed
    var src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    src.loop = true;

    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(500, now);
    bp.Q.setValueAtTime(1.05, now);

    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.16, now);
    lfoGain.gain.setValueAtTime(135, now);
    lfo.connect(lfoGain);
    lfoGain.connect(bp.frequency);

    src.connect(bp);
    bp.connect(this.ambBus);
    src.start(now);
    lfo.start(now);
    this.ambSource = src;

    // Gentle pink-noise lotus rain bed (0.16 level exclusively on W3 & endless rain cycles!)
    var rSrc = ctx.createBufferSource();
    rSrc.buffer = this.pinkNoiseBuf;
    rSrc.loop = true;

    var rBp = ctx.createBiquadFilter();
    rBp.type = 'bandpass';
    rBp.frequency.setValueAtTime(1850, now);
    rBp.Q.setValueAtTime(0.85, now);

    var rLfo = ctx.createOscillator();
    var rLfoG = ctx.createGain();
    rLfo.frequency.setValueAtTime(0.24, now);
    rLfoG.gain.setValueAtTime(240, now);
    rLfo.connect(rLfoG);
    rLfoG.connect(rBp.frequency);

    rSrc.connect(rBp);
    rBp.connect(this.rainGain);
    rSrc.start(now);
    rLfo.start(now);
    this.rainSource = rSrc;
  };

  CyberPondAudio.prototype._applyMasterGain = function (now) {
    if (!this.masterGain || !this.ctx) return;
    var t = typeof now === 'number' ? now : this.ctx.currentTime;
    var target = (this.muted || this.volume <= 0) ? 0 : this.volume * this.volume;
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, t);
    this.masterGain.gain.setTargetAtTime(target, t, 0.015);
  };

  CyberPondAudio.prototype._getActiveMood = function () {
    var w = Math.max(1, this._intensityWave || 1);
    return WAVE_MOODS[(w - 1) % WAVE_MOODS.length];
  };

  CyberPondAudio.prototype._syncMoodBeds = function (now) {
    if (!this.ctx || !this.rainGain) return;
    var mood = this._getActiveMood();
    var t = typeof now === 'number' ? now : this.ctx.currentTime;
    var targetRain = mood.rainLevel > 0 ? mood.rainLevel : 0.0001;
    this.rainGain.gain.setTargetAtTime(targetRain, t, 0.30);
  };

  // Strictly refuse to wake AudioContext while paused, in pick/result modal, or muted!
  CyberPondAudio.prototype.unlock = function () {
    if (!this._allowWake || this.muted) {
      if (this.ctx && !this._allowWake && this.ctx.state === 'running') {
        this.ctx.suspend().catch(function () {});
      }
      return;
    }
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
  };

  CyberPondAudio.prototype.setMuted = function (mute) {
    this.muted = !!mute;
    this._applyMasterGain();
    if (this.muted) {
      // Strictly zero active intervals while muted!
      this.stopBgmScheduler();
      this._clearPickSfxTimer();
      this._swallowCount = 0;
      this._swallowMaxChain = 1;
      this._coalesceStartMs = -1;
    } else if (this._bgmRunning && this._allowWake) {
      if (!this.initialized) this.init();
      if (this.ctx) {
        if (this.ctx.state === 'running') {
          this.startBgmScheduler();
        } else if (this.ctx.state === 'suspended') {
          var self = this;
          this.ctx.resume().then(function () {
            if (!self.muted && self._bgmRunning && self._allowWake) {
              self.startBgmScheduler();
            }
          }).catch(function () {});
        }
      }
    }
  };

  CyberPondAudio.prototype.toggleMute = function () {
    this.setMuted(!this.muted);
    return this.muted;
  };

  CyberPondAudio.prototype.setIntensity = function (wave, flood, fever) {
    var nextWave = Math.max(1, wave || 1);
    var nextMoodIdx = (nextWave - 1) % WAVE_MOODS.length;
    this._intensityWave = nextWave;
    this._intensityFlood = flood || 0;
    this._intensityFever = !!fever;
    if (nextMoodIdx !== this._lastMoodIndex) {
      this._lastMoodIndex = nextMoodIdx;
      this._syncMoodBeds();
    }
  };

  CyberPondAudio.prototype.startBgm = function () {
    this._bgmRunning = true;
    this._allowWake = true;
    if (this.muted) {
      this.stopBgmScheduler();
      return;
    }
    this.unlock();
    this.startBgmScheduler();
  };

  CyberPondAudio.prototype.stopBgm = function () {
    this._bgmRunning = false;
    this._allowWake = false;
    this.stopBgmScheduler();
    this._clearPickSfxTimer();
  };

  CyberPondAudio.prototype._clearPickSfxTimer = function () {
    if (this._pickSfxTimer) {
      root.clearTimeout(this._pickSfxTimer);
      this._pickSfxTimer = 0;
    }
  };

  CyberPondAudio.prototype.startBgmScheduler = function () {
    if (!this.ctx || this.muted || !this._allowWake || this._schedulerId) return;
    this._nextNoteTime = this.ctx.currentTime + 0.04;
    var self = this;
    this._schedulerId = root.setInterval(function () {
      self._scheduleLookahead();
    }, 25);
  };

  CyberPondAudio.prototype.stopBgmScheduler = function () {
    if (this._schedulerId) {
      root.clearInterval(this._schedulerId);
      this._schedulerId = 0;
    }
  };

  // Pause modal: unconditionally stop scheduler, block gesture wake & suspend AudioContext!
  CyberPondAudio.prototype.pauseForMenu = function () {
    this._allowWake = false;
    this.stopBgmScheduler();
    this._clearPickSfxTimer();
    this._swallowCount = 0;
    this._swallowMaxChain = 1;
    this._coalesceStartMs = -1;
    if (this.ctx) {
      this.ctx.suspend().catch(function () {});
    }
  };

  // Pick modal: cleanly suspend AudioContext & stop scheduler while preserving _bgmRunning for post-pick restore!
  CyberPondAudio.prototype.pauseForPick = function () {
    this._allowWake = false;
    this.stopBgmScheduler();
    this._clearPickSfxTimer();
    this._swallowCount = 0;
    this._swallowMaxChain = 1;
    this._coalesceStartMs = -1;
    if (this.ctx) {
      this.ctx.suspend().catch(function () {});
    }
  };

  // Post-pick / resume gameplay restore: reliably resumes ctx & restarts BGM scheduler even after backgrounding!
  CyberPondAudio.prototype.resumeForGameplay = function () {
    this._allowWake = true;
    this._clearPickSfxTimer();
    if (this.muted) {
      this.stopBgmScheduler();
      return;
    }
    if (!this.initialized) this.init();
    if (!this.ctx) return;

    var self = this;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(function () {
        if (!self.muted && self._bgmRunning && self._allowWake) {
          self.startBgmScheduler();
        }
      }).catch(function () {});
    }
    if (this._bgmRunning) {
      this.startBgmScheduler();
    }
  };

  CyberPondAudio.prototype.suspendForBackground = function () {
    this.stopBgmScheduler();
    this._clearPickSfxTimer();
    this._swallowCount = 0;
    this._swallowMaxChain = 1;
    this._coalesceStartMs = -1;
    if (this.ctx) {
      this.ctx.suspend().catch(function () {});
    }
  };

  // Strictly preserve 'suspended' state when game is paused / pick / result / muted!
  CyberPondAudio.prototype.resumeFromForeground = function (shouldResume) {
    if (!this.ctx) return;
    if (!shouldResume || !this._allowWake || this.muted) {
      this.stopBgmScheduler();
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(function () {});
      }
      return;
    }
    var self = this;
    this.ctx.resume().then(function () {
      if (!self.muted && self._bgmRunning && self._allowWake) {
        self.startBgmScheduler();
      }
    }).catch(function () {});
    if (this._bgmRunning) {
      this.startBgmScheduler();
    }
  };

  // Zero-allocation beat-locked envelope (0..1) so boiling baits & lantern shimmer breathe with the Jiangnan beat!
  CyberPondAudio.prototype.getBeatPulse = function (fallbackTime) {
    if (this.ctx && !this.muted && this.ctx.state === 'running' && this._lastBeatTime >= 0 && this._beatDur > 0.05) {
      var elapsed = this.ctx.currentTime - this._lastBeatTime;
      if (elapsed >= 0) {
        var phase = (elapsed % this._beatDur) / this._beatDur;
        return Math.pow(1 - phase, 2.2);
      }
    }
    var ft = typeof fallbackTime === 'number' ? fallbackTime : 0;
    return 0.25 + 0.25 * Math.sin(ft * Math.PI * 3.4);
  };

  CyberPondAudio.prototype._isCtxReady = function () {
    if (!this.ctx) return false;
    if (this.ctx.state === 'running') return true;
    return (typeof root.OfflineAudioContext === 'function') && (this.ctx instanceof root.OfflineAudioContext);
  };

  CyberPondAudio.prototype._canSpawnVoice = function (count) {
    return !!(this.ctx && !this.muted && this._isCtxReady() && (this.activeVoices + (count || 1) <= MAX_VOICES));
  };

  CyberPondAudio.prototype._trackNode = function (srcNode, cleanupNodes) {
    var self = this;
    this.activeVoices++;
    srcNode.onended = function () {
      self.activeVoices = Math.max(0, self.activeVoices - 1);
      try { srcNode.disconnect(); } catch (_) {}
      if (cleanupNodes) {
        for (var i = 0; i < cleanupNodes.length; i++) {
          try { cleanupNodes[i].disconnect(); } catch (_) {}
        }
      }
    };
  };

  CyberPondAudio.prototype._throttle = function (key, minMs) {
    var now = Date.now();
    var prev = this._lastSfxMs[key] || 0;
    if (now - prev < minMs) return false;
    this._lastSfxMs[key] = now;
    return true;
  };

  // ==================== 6-WAVE MUSICAL STORYTELLING LOOKAHEAD BGM ====================

  CyberPondAudio.prototype._scheduleLookahead = function () {
    if (!this.ctx || this.muted || !this._isCtxReady()) return;
    var now = this.ctx.currentTime;
    var lookaheadSec = 0.115;

    // Catch-up clamp prevents stale note burst after tab suspension or stalls
    if (this._nextNoteTime < now - 0.15) {
      this._nextNoteTime = now + 0.02;
    }

    var mood = this._getActiveMood();
    var endlessCycle = Math.floor((Math.max(1, this._intensityWave) - 1) / WAVE_MOODS.length);
    var riskLift = this._intensityFlood >= 72 ? 4 : 0;
    var bpm = mood.bpm + Math.min(12, endlessCycle * 4) + riskLift + (this._intensityFever ? 8 : 0);
    var stepDur = 60 / bpm / 2; // eighth-note grid
    this._beatDur = stepDur * 2;

    while (this._nextNoteTime < now + lookaheadSec) {
      var swingOffset = (this._stepIndex % 2 === 1 && mood.swing > 0) ? stepDur * mood.swing : 0;
      var noteT = this._nextNoteTime + swingOffset;
      if (this._stepIndex % 2 === 0) {
        this._lastBeatTime = noteT;
      }
      this._scheduleStep(mood, this._stepIndex, noteT, stepDur);
      this._nextNoteTime += stepDur;
      this._stepIndex = (this._stepIndex + 1) % 32;
    }
  };

  CyberPondAudio.prototype._scheduleStep = function (mood, step, t, stepDur) {
    var ctx = this.ctx;
    var scale = mood.scale;
    var isHighTension = this._intensityFlood >= 55 || this._intensityFever;

    // 1. Porcelain Plucked Guzheng / Sanxian Ostinato
    var playPluck = (step % 2 === 0) || (mood.id !== 'morning_dew') || isHighTension;
    if (playPluck && this._canSpawnVoice(1)) {
      var pIdx = mood.pluckPattern[step % mood.pluckPattern.length];
      var gFreq = scale[pIdx % scale.length];
      var osc = ctx.createOscillator();
      var filt = ctx.createBiquadFilter();
      var gn = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(gFreq * centsJitter(3.5), t);
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(gFreq * 2.25, t);
      filt.Q.setValueAtTime(1.5, t);

      var pluckPeak = mood.pluckGain || 0.16;
      if (step % 4 === 0) pluckPeak *= 1.15;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.linearRampToValueAtTime(pluckPeak, t + 0.006);
      gn.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 1.65);

      osc.connect(filt);
      filt.connect(gn);
      gn.connect(this.musicBus);
      osc.start(t);
      osc.stop(t + stepDur * 1.72);
      this._trackNode(osc, [filt, gn]);
    }

    // 2. Warm Celadon Sustaining Drone / Dewdrop Glint (W1 Morning Dew & W3 Lotus Rain)
    if (mood.hasPad && step % 8 === 0 && this._canSpawnVoice(2)) {
      var padFreq = mood.bass[(step >> 3) % mood.bass.length];
      var pad = ctx.createOscillator();
      var padF = ctx.createBiquadFilter();
      var padG = ctx.createGain();
      pad.type = 'sine';
      pad.frequency.setValueAtTime(padFreq * 2, t);
      padF.type = 'lowpass';
      padF.frequency.setValueAtTime(920, t);
      padG.gain.setValueAtTime(0.0001, t);
      padG.gain.linearRampToValueAtTime(mood.padGain || 0.085, t + 0.09);
      padG.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 7.2);
      pad.connect(padF);
      padF.connect(padG);
      padG.connect(this.musicBus);
      pad.start(t);
      pad.stop(t + stepDur * 7.4);
      this._trackNode(pad, [padF, padG]);

      var dewFreq = scale[(step + 5) % scale.length] * 2;
      var dew = ctx.createOscillator();
      var dewG = ctx.createGain();
      dew.type = 'sine';
      dew.frequency.setValueAtTime(dewFreq * centsJitter(4), t + stepDur * 2);
      dewG.gain.setValueAtTime(0.0001, t + stepDur * 2);
      dewG.gain.linearRampToValueAtTime(0.068, t + stepDur * 2 + 0.006);
      dewG.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 3.8);
      dew.connect(dewG);
      dewG.connect(this.musicBus);
      dew.start(t + stepDur * 2);
      dew.stop(t + stepDur * 3.9);
      this._trackNode(dew, [dewG]);
    }

    // 3. W4 Sunset Warm Staggered Chords (Maj7/Add9 glowing strums on beats 1 & 9)
    if (mood.hasWarmChords && mood.chords && step % 8 === 0 && this._canSpawnVoice(4)) {
      var chord = mood.chords[(step >> 3) % mood.chords.length];
      for (var ci = 0; ci < chord.length; ci++) {
        if (!this._canSpawnVoice(1)) break;
        var ct = t + ci * 0.016;
        var co = ctx.createOscillator();
        var cg = ctx.createGain();
        co.type = 'triangle';
        co.frequency.setValueAtTime(chord[ci] * centsJitter(3), ct);
        cg.gain.setValueAtTime(0.0001, ct);
        cg.gain.linearRampToValueAtTime(0.118, ct + 0.025);
        cg.gain.exponentialRampToValueAtTime(0.0008, ct + stepDur * 6.5);
        co.connect(cg);
        cg.connect(this.musicBus);
        co.start(ct);
        co.stop(ct + stepDur * 6.6);
        this._trackNode(co, [cg]);
      }
    }

    // 4. Lively Woodblock & Bamboo Clapper Bounce (W2, W4, W5, or Flood >= 45%)
    if ((mood.hasWoodblock || this._intensityFlood >= 45) && !mood.hasWarDrums && this._canSpawnVoice(1)) {
      var hitWood = mood.id === 'night_market_swing'
        ? (step % 4 === 0 || step % 4 === 3 || step % 8 === 5)
        : (step % 4 === 0 || step % 8 === 6 || (mood.id === 'woodblock_bounce' && step % 4 === 2));
      if (hitWood) {
        var wb = ctx.createOscillator();
        var wg = ctx.createGain();
        wb.type = 'sine';
        var baseF = step % 4 === 0 ? 740 : (step % 2 === 1 ? 1120 : 960);
        wb.frequency.setValueAtTime(baseF * centsJitter(4), t);
        wb.frequency.exponentialRampToValueAtTime(baseF * 0.62, t + 0.032);
        var wGain = mood.id === 'night_market_swing' ? 0.135 : (mood.id === 'woodblock_bounce' ? 0.115 : 0.105);
        wg.gain.setValueAtTime(0.0001, t);
        wg.gain.linearRampToValueAtTime(wGain, t + 0.003);
        wg.gain.exponentialRampToValueAtTime(0.0008, t + 0.048);
        wb.connect(wg);
        wg.connect(this.musicBus);
        wb.start(t);
        wb.stop(t + 0.052);
        this._trackNode(wb, [wg]);
      }
    }

    // 5. Warm Plucked Wood Bass Pulse (grounded warmth across W1 -> W6!)
    var playBass = mood.id === 'morning_dew'
      ? (step % 8 === 0)
      : (step % 4 === 0 || (mood.id === 'night_market_swing' && step % 8 === 6));
    if (playBass && this._canSpawnVoice(1)) {
      var bFreq = mood.bass[(step >> 2) % mood.bass.length];
      var bo = ctx.createOscillator();
      var bf = ctx.createBiquadFilter();
      var bg = ctx.createGain();
      bo.type = 'triangle';
      bo.frequency.setValueAtTime(bFreq, t);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(540, t);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(mood.bassGain || 0.18, t + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 2.8);
      bo.connect(bf);
      bf.connect(bg);
      bg.connect(this.musicBus);
      bo.start(t);
      bo.stop(t + stepDur * 2.9);
      this._trackNode(bo, [bf, bg]);
    }

    // 6. W6 A-Dorian War Drums & Ceremonial Bronze Brass Stabs!
    if (mood.hasWarDrums && this._canSpawnVoice(2)) {
      if (step % 4 === 0 || step % 8 === 3 || step % 8 === 6) {
        var accent = step % 4 === 0;
        var dr = ctx.createOscillator();
        var dg = ctx.createGain();
        dr.type = 'sine';
        dr.frequency.setValueAtTime(accent ? 116 : 92, t);
        dr.frequency.exponentialRampToValueAtTime(48, t + 0.14);
        dg.gain.setValueAtTime(0.0001, t);
        dg.gain.linearRampToValueAtTime(accent ? 0.28 : 0.18, t + 0.005);
        dg.gain.exponentialRampToValueAtTime(0.0008, t + 0.17);
        dr.connect(dg);
        dg.connect(this.musicBus);
        dr.start(t);
        dr.stop(t + 0.18);
        this._trackNode(dr, [dg]);

        // Warm 260Hz membrane slap so mobile speakers feel war drums clearly!
        var dm = ctx.createOscillator();
        var dmg = ctx.createGain();
        dm.type = 'triangle';
        dm.frequency.setValueAtTime(accent ? 265 : 320, t);
        dm.frequency.exponentialRampToValueAtTime(160, t + 0.075);
        dmg.gain.setValueAtTime(0.0001, t);
        dmg.gain.linearRampToValueAtTime(accent ? 0.14 : 0.085, t + 0.004);
        dmg.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
        dm.connect(dmg);
        dmg.connect(this.musicBus);
        dm.start(t);
        dm.stop(t + 0.09);
        this._trackNode(dm, [dmg]);
      }
    }

    if (mood.hasBrass && (step % 8 === 0 || step % 16 === 10) && this._canSpawnVoice(2)) {
      var brFreq = scale[(step >> 2) % scale.length];
      var br = ctx.createOscillator();
      var brF = ctx.createBiquadFilter();
      var brG = ctx.createGain();
      br.type = 'sawtooth';
      br.frequency.setValueAtTime(brFreq * 0.97, t);
      br.frequency.linearRampToValueAtTime(brFreq, t + 0.035);
      brF.type = 'bandpass';
      brF.frequency.setValueAtTime(brFreq * 2.4, t);
      brF.Q.setValueAtTime(2.6, t);
      brG.gain.setValueAtTime(0.0001, t);
      brG.gain.linearRampToValueAtTime(0.135, t + 0.025);
      brG.gain.setValueAtTime(0.115, t + stepDur * 1.4);
      brG.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 2.2);
      br.connect(brF);
      brF.connect(brG);
      brG.connect(this.musicBus);
      br.start(t);
      br.stop(t + stepDur * 2.3);
      this._trackNode(br, [brF, brG]);
    }

    // 7. Expressive Multi-Harmonic Breathy 5.5Hz-Vibrato Bamboo Flute (Dizi)
    var fluteStep = this._intensityFever
      ? (step % 2 === 0)
      : (mood.id === 'morning_dew' ? (step % 8 === 4) : (step % 4 === 0));
    if (fluteStep && this._canSpawnVoice(3)) {
      var flIdx = (step >> (this._intensityFever ? 1 : 2)) % mood.flute.length;
      var fFreq = mood.flute[flIdx];
      var fPeak = this._intensityFever ? 0.175 : (mood.fluteGain || 0.105);
      this._playBambooFlute(fFreq, t, stepDur * (this._intensityFever ? 1.85 : 3.1), fPeak, this.musicBus);
    }

    // 8. Risk-Boil (flood >= 72%) Subtle Warm Golden Harmonic Lift on accented beats!
    if (this._intensityFlood >= 72 && step % 4 === 0 && this._canSpawnVoice(1)) {
      var rbIdx = mood.pluckPattern[step % mood.pluckPattern.length];
      var rbFreq = Math.min(2600, scale[rbIdx % scale.length] * 1.5);
      var rbOsc = ctx.createOscillator();
      var rbG = ctx.createGain();
      rbOsc.type = 'sine';
      rbOsc.frequency.setValueAtTime(rbFreq * centsJitter(3), t);
      rbG.gain.setValueAtTime(0.0001, t);
      rbG.gain.linearRampToValueAtTime(0.055, t + 0.015);
      rbG.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 2.4);
      rbOsc.connect(rbG);
      rbG.connect(this.musicBus);
      rbOsc.start(t);
      rbOsc.stop(t + stepDur * 2.5);
      this._trackNode(rbOsc, [rbG]);
    }
  };

  // Authentic breathy bamboo flute (dizi): onset glide 0.992->1.0 + 2nd triangle harmonic + delayed 5.5Hz vibrato + chiff!
  CyberPondAudio.prototype._playBambooFlute = function (freq, t, dur, peakGain, destBus) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var h2 = ctx.createOscillator();
    var h2Gain = ctx.createGain();
    var lp = ctx.createBiquadFilter();
    var env = ctx.createGain();

    var f0 = freq * centsJitter(3.5);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0 * 0.992, t);
    osc.frequency.linearRampToValueAtTime(f0, t + 0.032);

    h2.type = 'triangle';
    h2.frequency.setValueAtTime(f0 * 2.0, t);
    h2Gain.gain.setValueAtTime(0.16, t);

    var vib = ctx.createOscillator();
    var vibDepth = ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.5, t);
    vibDepth.gain.setValueAtTime(0.0001, t);
    vibDepth.gain.linearRampToValueAtTime(f0 * 0.012, t + Math.min(0.11, dur * 0.35));
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4800, f0 * 4.2), t);

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peakGain, t + 0.038);
    env.gain.setValueAtTime(peakGain * 0.85, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(lp);
    h2.connect(h2Gain);
    h2Gain.connect(lp);
    lp.connect(env);
    env.connect(destBus || this.musicBus);

    osc.start(t);
    h2.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.03);
    h2.stop(t + dur + 0.03);
    vib.stop(t + dur + 0.03);
    this._trackNode(osc, [h2, h2Gain, vib, vibDepth, lp, env]);

    // Embouchure breath chiff at note onset
    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var ch = ctx.createBufferSource();
      ch.buffer = this.whiteNoiseBuf;
      var cf = ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.setValueAtTime(Math.min(4200, f0 * 1.95), t);
      cf.Q.setValueAtTime(3.2, t);
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime(peakGain * 0.24, t + 0.014);
      cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
      ch.connect(cf);
      cf.connect(cg);
      cg.connect(destBus || this.musicBus);
      ch.start(t);
      ch.stop(t + 0.085);
      this._trackNode(ch, [cf, cg]);
    }
  };

  // ==================== 60MS SWALLOW EVENT COALESCER ====================

  CyberPondAudio.prototype.queueSwallow = function (chainTier) {
    if (this.muted) return;
    this._swallowCount++;
    var tier = chainTier || 1;
    if (tier > this._swallowMaxChain) {
      this._swallowMaxChain = tier;
    }
  };

  CyberPondAudio.prototype.tickCoalescer = function (nowMs) {
    if (this._swallowCount <= 0) {
      this._coalesceStartMs = -1;
      return;
    }
    // Open the 60ms accumulation window strictly on receipt of the FIRST swallow!
    if (this._coalesceStartMs < 0) {
      this._coalesceStartMs = nowMs;
      return;
    }
    if (nowMs - this._coalesceStartMs < 60) return;

    var count = this._swallowCount;
    var tier = this._swallowMaxChain;
    this._swallowCount = 0;
    this._swallowMaxChain = 1;
    this._coalesceStartMs = -1;

    if (!this._canSpawnVoice(1)) return;

    var ctx = this.ctx;
    var now = ctx.currentTime;
    var transpose = Math.pow(2, ((tier - 1) * 2) / 12);
    var baseIdx = this._swallowStep % PENTATONIC_C5_G6.length;
    this._swallowStep = (this._swallowStep + 1) % PENTATONIC_C5_G6.length;
    var rootFreq = PENTATONIC_C5_G6[baseIdx] * transpose;

    // Density-adaptive voicing: single (1-2) -> luminous 5th (3-6) -> rich 5-note Maj9 staggered arpeggio (>=7)!
    var intervals = [1.0];
    if (count >= 7) {
      intervals = [1.0, 1.25, 1.5, 1.875, 2.25];
    } else if (count >= 3) {
      intervals = [1.0, 1.5];
    }

    for (var i = 0; i < intervals.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var startT = now + i * 0.0068;
      var freq = Math.min(3400, rootFreq * intervals[i] * centsJitter(4));
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, startT);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.016, startT + 0.02);

      var amp = (count >= 7 ? 0.16 : 0.20) / Math.sqrt(intervals.length);
      g.gain.setValueAtTime(0.0001, startT);
      g.gain.linearRampToValueAtTime(amp, startT + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, startT + 0.17);

      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(startT);
      osc.stop(startT + 0.18);
      this._trackNode(osc, [g]);
    }

    // Subtle physical water-gulp texture when coalescing a dense multi-swallow (>=5 fish)
    if (count >= 5 && this.pinkNoiseBuf && this._canSpawnVoice(1) && this._throttle('swallow_gulp', 95)) {
      var gulp = ctx.createBufferSource();
      gulp.buffer = this.pinkNoiseBuf;
      var gbp = ctx.createBiquadFilter();
      gbp.type = 'bandpass';
      gbp.frequency.setValueAtTime(420, now);
      gbp.frequency.exponentialRampToValueAtTime(1180, now + 0.085);
      gbp.Q.setValueAtTime(2.0, now);
      var gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, now);
      gg.gain.linearRampToValueAtTime(0.15, now + 0.015);
      gg.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
      gulp.connect(gbp);
      gbp.connect(gg);
      gg.connect(this.sfxBus);
      gulp.start(now);
      gulp.stop(now + 0.14);
      this._trackNode(gulp, [gbp, gg]);
    }
  };

  // ==================== PROCEDURAL PHYSICAL SFX & EVENT CUES ====================

  CyberPondAudio.prototype.playUiClick = function (bright) {
    if (!this._throttle('ui', 30) || !this.ctx || this.muted) return;
    if (!this._isCtxReady()) {
      if (this._allowWake && this.ctx.state === 'suspended') {
        var self = this;
        this.ctx.resume().then(function () {
          if (!self.muted && self._allowWake) self._playUiClickNow(bright);
        }).catch(function () {});
      }
      return;
    }
    this._playUiClickNow(bright);
  };

  CyberPondAudio.prototype._playUiClickNow = function (bright) {
    if (!this._canSpawnVoice(1)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    var f = (bright ? 1280 : 960) * centsJitter(4);
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.86, now + 0.028);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.036);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.04);
    this._trackNode(osc, [g]);
  };

  CyberPondAudio.prototype.playBaitDrop = function (level) {
    if (!this._throttle('bait', 35) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    var f0 = level >= 2 ? 320 : 260;
    osc.frequency.setValueAtTime(f0 * centsJitter(4), now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.28, now + 0.085);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.115);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.125);
    this._trackNode(osc, [g]);

    if (level >= 2) {
      var ping = ctx.createOscillator();
      var pg = ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(1174.66 * centsJitter(4), now + 0.015);
      pg.gain.setValueAtTime(0.0001, now + 0.015);
      pg.gain.linearRampToValueAtTime(0.16, now + 0.022);
      pg.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
      ping.connect(pg);
      pg.connect(this.cueBus);
      ping.start(now + 0.015);
      ping.stop(now + 0.26);
      this._trackNode(ping, [pg]);
    }
  };

  // Dry porcelain empty-ladle hollow double-clink!
  CyberPondAudio.prototype.playLadleEmpty = function () {
    if (!this._throttle('empty', 80) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var freqs = [1640, 2940];
    for (var i = 0; i < freqs.length; i++) {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      var f = freqs[i] * centsJitter(4);
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.035);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.17 : 0.085, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.05);
      this._trackNode(osc, [g]);
    }
    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var tap = ctx.createBufferSource();
      tap.buffer = this.whiteNoiseBuf;
      var tf = ctx.createBiquadFilter();
      tf.type = 'bandpass';
      tf.frequency.setValueAtTime(2400, now);
      tf.Q.setValueAtTime(4.0, now);
      var tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.linearRampToValueAtTime(0.13, now + 0.002);
      tg.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);
      tap.connect(tf);
      tf.connect(tg);
      tg.connect(this.sfxBus);
      tap.start(now);
      tap.stop(now + 0.026);
      this._trackNode(tap, [tf, tg]);
    }
  };

  // Velocity-mapped water swipe sweep + silk-water glint on fast flicks!
  CyberPondAudio.prototype.playSwipe = function (speed) {
    if (!this._throttle('swipe', 40) || !this._canSpawnVoice(2) || !this.whiteNoiseBuf) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var vel = clamp(((typeof speed === 'number' ? speed : 650) - 200) / 1200, 0, 1);

    var src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    var fStart = 720 + vel * 620;
    var fEnd = 1580 + vel * 1820;
    bp.frequency.setValueAtTime(fStart * centsJitter(4), now);
    bp.frequency.exponentialRampToValueAtTime(fEnd, now + 0.095);
    bp.Q.setValueAtTime(1.3 + vel * 0.9, now);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16 + vel * 0.14, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.145);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.155);
    this._trackNode(src, [bp, g]);

    if (vel >= 0.45 && this._canSpawnVoice(1)) {
      var sh = ctx.createOscillator();
      var sg = ctx.createGain();
      sh.type = 'sine';
      sh.frequency.setValueAtTime(880 + vel * 440, now);
      sh.frequency.exponentialRampToValueAtTime(1320 + vel * 660, now + 0.075);
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.06 * vel, now + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
      sh.connect(sg);
      sg.connect(this.sfxBus);
      sh.start(now);
      sh.stop(now + 0.09);
      this._trackNode(sh, [sg]);
    }
  };

  // Water cannon 140->65Hz + warm 220-450Hz phone-speaker harmonic punch!
  CyberPondAudio.prototype.playVortexBoom = function (chainTier, isGold) {
    if (!this._throttle('vortex', 32) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var tier = chainTier || 1;

    var sub = ctx.createOscillator();
    var subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140 * (1 + (tier - 1) * 0.1), now);
    sub.frequency.exponentialRampToValueAtTime(65, now + 0.22);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.35, now + 0.006);
    subG.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
    sub.connect(subG);
    subG.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.27);
    this._trackNode(sub, [subG]);

    var warm = ctx.createOscillator();
    var wf = ctx.createBiquadFilter();
    var wg = ctx.createGain();
    warm.type = 'triangle';
    warm.frequency.setValueAtTime(380 * centsJitter(4), now);
    warm.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    wf.type = 'bandpass';
    wf.frequency.setValueAtTime(320, now);
    wf.Q.setValueAtTime(1.2, now);
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.linearRampToValueAtTime(0.28, now + 0.006);
    wg.gain.exponentialRampToValueAtTime(0.0008, now + 0.21);
    warm.connect(wf);
    wf.connect(wg);
    wg.connect(this.sfxBus);
    warm.start(now);
    warm.stop(now + 0.22);
    this._trackNode(warm, [wf, wg]);

    if (this.whiteNoiseBuf) {
      var n = ctx.createBufferSource();
      n.buffer = this.whiteNoiseBuf;
      var nf = ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(isGold ? 2150 : 1480, now);
      nf.frequency.exponentialRampToValueAtTime(480, now + 0.24);
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.21, now + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
      n.connect(nf);
      nf.connect(ng);
      ng.connect(this.sfxBus);
      n.start(now);
      n.stop(now + 0.26);
      this._trackNode(n, [nf, ng]);
    }

    // Mega Chain (>=3阶): layer rapid crisp 木鱼滚奏 (wooden-fish rhythmic roll)!
    if (tier >= 3) {
      this.playWoodfishRoll(now + 0.03);
    }
  };

  // Physical Water-Suction Whoosh + Low-End Splash Thump for Big Vortex Multi-Swallow (>=10 fish)!
  CyberPondAudio.prototype.playVortexSuction = function (swallowCount) {
    if (!this._throttle('suction', 180) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var heavy = (swallowCount || 10) >= 20;

    // 1. Filtered water-suction whoosh (bandpass rises into vortex pull then gulps down)
    if (this.pinkNoiseBuf && this._canSpawnVoice(1)) {
      var wn = ctx.createBufferSource();
      wn.buffer = this.pinkNoiseBuf;
      var wf = ctx.createBiquadFilter();
      wf.type = 'bandpass';
      wf.frequency.setValueAtTime(340, now);
      wf.frequency.exponentialRampToValueAtTime(heavy ? 1480 : 1220, now + 0.14);
      wf.frequency.exponentialRampToValueAtTime(220, now + 0.34);
      wf.Q.setValueAtTime(2.3, now);
      var wg = ctx.createGain();
      wg.gain.setValueAtTime(0.0001, now);
      wg.gain.linearRampToValueAtTime(heavy ? 0.36 : 0.28, now + 0.06);
      wg.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
      wn.connect(wf);
      wf.connect(wg);
      wg.connect(this.sfxBus);
      wn.start(now);
      wn.stop(now + 0.38);
      this._trackNode(wn, [wf, wg]);
    }

    // 2. Low-end splash thump + warm phone-speaker water body
    if (this._canSpawnVoice(1)) {
      var th = ctx.createOscillator();
      var thg = ctx.createGain();
      th.type = 'sine';
      th.frequency.setValueAtTime(heavy ? 156 : 132, now + 0.05);
      th.frequency.exponentialRampToValueAtTime(52, now + 0.28);
      thg.gain.setValueAtTime(0.0001, now + 0.05);
      thg.gain.linearRampToValueAtTime(heavy ? 0.34 : 0.26, now + 0.062);
      thg.gain.exponentialRampToValueAtTime(0.0008, now + 0.30);
      th.connect(thg);
      thg.connect(this.sfxBus);
      th.start(now + 0.05);
      th.stop(now + 0.32);
      this._trackNode(th, [thg]);
    }
  };

  // Rapid Crisp 木鱼滚奏 (Wooden-Fish Rhythmic Roll) for Mega Chains (>=3阶) & Influencer Jackpots!
  CyberPondAudio.prototype.playWoodfishRoll = function (startAt) {
    if (!this._throttle('woodfish', 160) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var baseT = typeof startAt === 'number' ? startAt : ctx.currentTime;
    var pitches = [620, 668, 735, 822, 938];

    for (var i = 0; i < pitches.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = baseT + i * 0.042;
      var f = pitches[i] * centsJitter(4);
      var o = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.76, t + 0.026);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f * 1.15, t);
      bp.Q.setValueAtTime(2.4, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18 + i * 0.022, t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.042);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      o.start(t);
      o.stop(t + 0.048);
      this._trackNode(o, [bp, g]);

      // Crisp dry-wood mallet knock transient on accented roll strikes
      if (i % 2 === 0 && this.whiteNoiseBuf && this._canSpawnVoice(1)) {
        var kn = ctx.createBufferSource();
        kn.buffer = this.whiteNoiseBuf;
        var kf = ctx.createBiquadFilter();
        kf.type = 'bandpass';
        kf.frequency.setValueAtTime(1850 + i * 160, t);
        kf.Q.setValueAtTime(5.2, t);
        var kg = ctx.createGain();
        kg.gain.setValueAtTime(0.0001, t);
        kg.gain.linearRampToValueAtTime(0.11, t + 0.002);
        kg.gain.exponentialRampToValueAtTime(0.0008, t + 0.016);
        kn.connect(kf);
        kf.connect(kg);
        kg.connect(this.sfxBus);
        kn.start(t);
        kn.stop(t + 0.020);
        this._trackNode(kn, [kf, kg]);
      }
    }
  };

  // Festive Lantern-Fish Jackpot ("抄底大捷！"): wooden-fish roll + water splash + warm gold fanfare!
  CyberPondAudio.prototype.playInfluencerJackpot = function () {
    if (!this._throttle('infjack', 140) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    this.playWoodfishRoll(now);
    this.playVortexSuction(14);
    var notes = [783.99, 1046.5, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + 0.06 + i * 0.048;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(notes[i] * centsJitter(3), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.17, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.36);
      this._trackNode(o, [g]);
    }
  };

  CyberPondAudio.prototype.playKoiRescue = function (multiplier, isDragon) {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var notes = isDragon ? [659.25, 880.0, 1046.5, 1318.51, 1567.98] : [659.25, 987.77, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.045;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i] * centsJitter(3), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.44);
      osc.connect(g);
      g.connect(this.cueBus);
      osc.start(t);
      osc.stop(t + 0.46);
      this._trackNode(osc, [g]);
    }
    // 听觉隐喻彩蛋：活人高高低低、带呼吸微偏移的温暖三角波人声尾韵
    var vBase = now + notes.length * 0.042 + 0.03;
    for (var j = 0; j < 3; j++) {
      if (!this._canSpawnVoice(1)) break;
      var vt = vBase + j * (0.068 + Math.random() * 0.025);
      var vf0 = 260 + Math.random() * 190;
      var vf1 = vf0 * (0.86 + Math.random() * 0.28);
      var vo = ctx.createOscillator();
      var vg = ctx.createGain();
      vo.type = 'triangle';
      vo.frequency.setValueAtTime(vf0, vt);
      vo.frequency.exponentialRampToValueAtTime(vf1, vt + 0.075);
      vg.gain.setValueAtTime(0.0001, vt);
      vg.gain.linearRampToValueAtTime(0.075, vt + 0.008);
      vg.gain.exponentialRampToValueAtTime(0.0008, vt + 0.095);
      vo.connect(vg);
      vg.connect(this.sfxBus);
      vo.start(vt);
      vo.stop(vt + 0.11);
      this._trackNode(vo, [vg]);
    }
  };

  CyberPondAudio.prototype.playDualClear = function () {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var freqs = [523.25, 783.99, 1046.5, 1567.98];
    for (var i = 0; i < freqs.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.025;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.21, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
      osc.connect(g);
      g.connect(this.cueBus);
      osc.start(t);
      osc.stop(t + 0.38);
      this._trackNode(osc, [g]);
    }
  };

  // Fake Koi Expose: 600ms debounce ONLY on musicDuck (-15dB 220ms); lacquer crackle + paperclip ping + micro-staggered duck honk ALWAYS play!
  CyberPondAudio.prototype.playFakeExpose = function () {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var nowMs = Date.now();

    // 1. Clean -15dB (0.178) 220ms comedy vacuum (600ms debounce ONLY on musicDuck!)
    if (this.musicDuck && (nowMs - this._lastFakeDuckMs >= 600)) {
      this._lastFakeDuckMs = nowMs;
      this.musicDuck.gain.cancelScheduledValues(now);
      this.musicDuck.gain.setValueAtTime(this.musicDuck.gain.value, now);
      this.musicDuck.gain.linearRampToValueAtTime(0.178, now + 0.012);
      this.musicDuck.gain.setValueAtTime(0.178, now + 0.232);
      this.musicDuck.gain.linearRampToValueAtTime(1.0, now + 0.43);
    }

    // 2. Dry fake-gold lacquer crackle (14ms stagger on simultaneous dual exposes)
    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var crackT = now;
      if (this._lastCrackTime >= 0 && crackT < this._lastCrackTime + 0.014) {
        crackT = this._lastCrackTime + 0.014;
      }
      this._lastCrackTime = crackT;
      var crack = ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuf;
      var cf = ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.setValueAtTime(2650, crackT);
      cf.Q.setValueAtTime(2.6, crackT);
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, crackT);
      cg.gain.linearRampToValueAtTime(0.28, crackT + 0.004);
      cg.gain.exponentialRampToValueAtTime(0.0008, crackT + 0.075);
      crack.connect(cf);
      cf.connect(cg);
      cg.connect(this.sfxBus);
      crack.start(crackT);
      crack.stop(crackT + 0.085);
      this._trackNode(crack, [cf, cg]);
    }

    // 3. High-frequency silver paperclip metallic ding (2860Hz & 4620Hz)
    if (this._canSpawnVoice(2)) {
      var clipFreqs = [2860, 4620];
      for (var c = 0; c < clipFreqs.length; c++) {
        var cp = ctx.createOscillator();
        var cpg = ctx.createGain();
        cp.type = 'sine';
        cp.frequency.setValueAtTime(clipFreqs[c] * centsJitter(4), now + 0.014);
        cpg.gain.setValueAtTime(0.0001, now + 0.014);
        cpg.gain.linearRampToValueAtTime(c === 0 ? 0.125 : 0.065, now + 0.017);
        cpg.gain.exponentialRampToValueAtTime(0.0008, now + 0.125);
        cp.connect(cpg);
        cpg.connect(this.sfxBus);
        cp.start(now + 0.014);
        cp.stop(now + 0.135);
        this._trackNode(cp, [cpg]);
      }
    }

    // 4. Dual-formant rubber duck honk with +/-4 cents jitter + 15ms simultaneous micro-stagger!
    this._playDuckHonk(now + 0.03, 0.24);
  };

  CyberPondAudio.prototype.playFakeMisscoop = function () {
    if (!this._throttle('misscoop', 120) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    this._playDuckHonk(now, 0.22);
    // 机器人客服平调方波彩蛋（固定 262Hz 等距机械音）
    for (var i = 0; i < 3; i++) {
      if (!this._canSpawnVoice(1)) break;
      var bt = now + 0.08 + i * 0.075;
      var bo = ctx.createOscillator();
      var bf = ctx.createBiquadFilter();
      var bg = ctx.createGain();
      bo.type = 'square';
      bo.frequency.setValueAtTime(262, bt);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(1100, bt);
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(0.055, bt + 0.005);
      bg.gain.exponentialRampToValueAtTime(0.0008, bt + 0.055);
      bo.connect(bf);
      bf.connect(bg);
      bg.connect(this.sfxBus);
      bo.start(bt);
      bo.stop(bt + 0.065);
      this._trackNode(bo, [bf, bg]);
    }
  };

  // 第 4/5 塘开口说话听觉彩蛋：机器人 0.36s 处 262Hz 固定平调方波 vs 活人 0.78s 处高低起伏温暖三角波
  CyberPondAudio.prototype.playTurTalk = function () {
    if (!this._throttle('turTalk', 600) || !this._canSpawnVoice(4)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var i;
    for (i = 0; i < 4; i++) {
      if (!this._canSpawnVoice(1)) break;
      var bt = now + 0.36 + i * 0.068;
      var bo = ctx.createOscillator();
      var bf = ctx.createBiquadFilter();
      var bg = ctx.createGain();
      bo.type = 'square';
      bo.frequency.setValueAtTime(262, bt);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(980, bt);
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(0.028, bt + 0.004);
      bg.gain.exponentialRampToValueAtTime(0.0008, bt + 0.044);
      bo.connect(bf);
      bf.connect(bg);
      bg.connect(this.sfxBus);
      bo.start(bt);
      bo.stop(bt + 0.052);
      this._trackNode(bo, [bf, bg]);
    }
    for (i = 0; i < 4; i++) {
      if (!this._canSpawnVoice(1)) break;
      var vt = now + 0.76 + i * (0.088 + Math.random() * 0.032);
      var vf0 = 220 + Math.random() * 185;
      var vf1 = vf0 * (0.85 + Math.random() * 0.30);
      var vo = ctx.createOscillator();
      var vg = ctx.createGain();
      vo.type = 'triangle';
      vo.frequency.setValueAtTime(vf0, vt);
      vo.frequency.exponentialRampToValueAtTime(vf1, vt + 0.075);
      vg.gain.setValueAtTime(0.0001, vt);
      vg.gain.linearRampToValueAtTime(0.052, vt + 0.007);
      vg.gain.exponentialRampToValueAtTime(0.0008, vt + 0.088);
      vo.connect(vg);
      vg.connect(this.sfxBus);
      vo.start(vt);
      vo.stop(vt + 0.098);
      this._trackNode(vo, [vg]);
    }
  };

  // 伪人开口冒 AI 味气泡时的极轻量机械平调嘟声（严格节流，不抢 BGM）
  CyberPondAudio.prototype.playFakeChatter = function () {
    if (!this._throttle('fakeChatter', 900) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    for (var i = 0; i < 3; i++) {
      if (!this._canSpawnVoice(1)) break;
      var bt = now + i * 0.068;
      var bo = ctx.createOscillator();
      var bf = ctx.createBiquadFilter();
      var bg = ctx.createGain();
      bo.type = 'square';
      bo.frequency.setValueAtTime(262, bt);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(980, bt);
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(0.026, bt + 0.004);
      bg.gain.exponentialRampToValueAtTime(0.0008, bt + 0.042);
      bo.connect(bf);
      bf.connect(bg);
      bg.connect(this.sfxBus);
      bo.start(bt);
      bo.stop(bt + 0.05);
      this._trackNode(bo, [bf, bg]);
    }
  };

  CyberPondAudio.prototype._playDuckHonk = function (startT, dur) {
    if (!this._canSpawnVoice(2)) return;
    var ctx = this.ctx;

    // 15ms micro-stagger prevents in-phase summing spikes when two Fake Koi expose together!
    var st = startT;
    if (this._lastDuckStartTime >= 0 && st < this._lastDuckStartTime + 0.015) {
      st = this._lastDuckStartTime + 0.015;
    }
    this._lastDuckStartTime = st;

    var jit = centsJitter(4);
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(248 * jit, st);
    osc.frequency.linearRampToValueAtTime(192 * jit, st + dur);

    var vib = ctx.createOscillator();
    var vibG = ctx.createGain();
    vib.frequency.setValueAtTime(16, st);
    vibG.gain.setValueAtTime(18, st);
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    var f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(780 * jit, st);
    f1.Q.setValueAtTime(5.2, st);

    var f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1680 * jit, st);
    f2.Q.setValueAtTime(6.0, st);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(0.36, st + 0.015);
    g.gain.setValueAtTime(0.32, st + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0008, st + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(g);
    f2.connect(g);
    g.connect(this.cueBus);

    osc.start(st);
    vib.start(st);
    osc.stop(st + dur + 0.02);
    vib.stop(st + dur + 0.02);
    this._trackNode(osc, [vib, vibG, f1, f2, g]);
  };

  // Flood >= 65% Heartbeat: BOTH Lub (245->175Hz) & Dub (264->185Hz) route through 280Hz Q=1.1 bandpass (>=14% energy in 220-450Hz)!
  CyberPondAudio.prototype.playHeartbeat = function (flood) {
    if (!this._throttle('hb', 350) || !this._canSpawnVoice(4)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var intensity = flood >= 88 ? 0.30 : 0.19;

    for (var beat = 0; beat < 2; beat++) {
      var bt = now + beat * 0.145;
      var beatScale = beat === 0 ? 1.0 : 0.88;

      // Sub chest thump
      var o1 = ctx.createOscillator();
      var g1 = ctx.createGain();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(beat === 0 ? 78 : 84, bt);
      o1.frequency.exponentialRampToValueAtTime(beat === 0 ? 52 : 56, bt + 0.10);
      g1.gain.setValueAtTime(0.0001, bt);
      g1.gain.linearRampToValueAtTime(intensity * beatScale, bt + 0.01);
      g1.gain.exponentialRampToValueAtTime(0.0008, bt + 0.11);
      o1.connect(g1);
      g1.connect(this.sfxBus);
      o1.start(bt);
      o1.stop(bt + 0.12);
      this._trackNode(o1, [g1]);

      // Warm phone-speaker presence layer routed through 280Hz Q=1.1 bandpass on BOTH Lub & Dub!
      if (this._canSpawnVoice(1)) {
        var o2 = ctx.createOscillator();
        var bp = ctx.createBiquadFilter();
        var g2 = ctx.createGain();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(beat === 0 ? 245 : 264, bt);
        o2.frequency.exponentialRampToValueAtTime(beat === 0 ? 175 : 185, bt + 0.095);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(280, bt);
        bp.Q.setValueAtTime(1.1, bt);
        g2.gain.setValueAtTime(0.0001, bt);
        g2.gain.linearRampToValueAtTime(intensity * beatScale * 1.15, bt + 0.008);
        g2.gain.exponentialRampToValueAtTime(0.0008, bt + 0.10);
        o2.connect(bp);
        bp.connect(g2);
        g2.connect(this.sfxBus);
        o2.start(bt);
        o2.stop(bt + 0.11);
        this._trackNode(o2, [bp, g2]);
      }
    }
  };

  CyberPondAudio.prototype.playPufferArm = function () {
    if (!this._throttle('parm', 120) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoG = ctx.createGain();
    var g = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.34);

    lfo.frequency.setValueAtTime(18, now);
    lfoG.gain.setValueAtTime(24, now);
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
    this._trackNode(osc, [lfo, lfoG, g]);
  };

  CyberPondAudio.prototype.playPufferBoom = function () {
    if (!this._throttle('pboom', 60) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, now);
    o.frequency.exponentialRampToValueAtTime(48, now + 0.25);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(now);
    o.stop(now + 0.29);
    this._trackNode(o, [g]);
  };

  // Ascending C-pentatonic elastic pinball bounce!
  CyberPondAudio.prototype.playPufferBounce = function (bounceIdx) {
    if (!this._throttle('pbounce', 38) || !this._canSpawnVoice(1)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var idx = clamp(typeof bounceIdx === 'number' ? Math.floor(bounceIdx) : 0, 0, PENTATONIC_C5_G6.length - 1);
    var targetF = PENTATONIC_C5_G6[idx] * centsJitter(4);

    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(targetF * 0.72, now);
    o.frequency.exponentialRampToValueAtTime(targetF * 1.06, now + 0.068);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.10);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(now);
    o.stop(now + 0.11);
    this._trackNode(o, [g]);
  };

  // Crystalline 青瓷碎裂拟音: crisp filtered transient snap + multi-bandpass high-Q ceramic clink resonances!
  CyberPondAudio.prototype.playCeramicCrack = function (heavy) {
    if (!this._throttle('crack', 45) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    // 1. Crisp filtered ceramic fracture transient snap
    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var sn = ctx.createBufferSource();
      sn.buffer = this.whiteNoiseBuf;
      var sf = ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.setValueAtTime(heavy ? 4100 : 3400, now);
      sf.Q.setValueAtTime(3.6, now);
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(heavy ? 0.30 : 0.16, now + 0.002);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.048 : 0.026));
      sn.connect(sf);
      sf.connect(sg);
      sg.connect(this.sfxBus);
      sn.start(now);
      sn.stop(now + 0.055);
      this._trackNode(sn, [sf, sg]);
    }

    // 2. Multi-bandpass high-Q porcelain modal clink resonances (Jingdezhen non-harmonic glaze modes!)
    var ratios = heavy ? [1.0, 2.32, 3.87, 5.41] : [1.0, 2.32, 3.87];
    var base = heavy ? 780 : 1120;
    for (var i = 0; i < ratios.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var f = Math.min(5400, base * ratios[i] * centsJitter(5));
      var o = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, now);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f, now);
      bp.Q.setValueAtTime(8.5, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime((heavy ? 0.22 : 0.12) / (1 + i * 0.55), now + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.34 : 0.12));
      o.connect(bp);
      bp.connect(g);
      g.connect(this.cueBus);
      o.start(now);
      o.stop(now + (heavy ? 0.36 : 0.135));
      this._trackNode(o, [bp, g]);
    }

    // 3. Staggered falling ceramic shard clinks on heavy armor break!
    if (heavy) {
      var shardOffsets = [0.032, 0.072, 0.118];
      var shardFreqs = [2680, 3540, 4420];
      for (var k = 0; k < shardOffsets.length; k++) {
        if (!this._canSpawnVoice(1)) break;
        var st = now + shardOffsets[k];
        var so = ctx.createOscillator();
        var sbp = ctx.createBiquadFilter();
        var sg2 = ctx.createGain();
        var sf2 = shardFreqs[k] * centsJitter(6);
        so.type = 'sine';
        so.frequency.setValueAtTime(sf2, st);
        sbp.type = 'bandpass';
        sbp.frequency.setValueAtTime(sf2, st);
        sbp.Q.setValueAtTime(11.0, st);
        sg2.gain.setValueAtTime(0.0001, st);
        sg2.gain.linearRampToValueAtTime(0.11 / (1 + k * 0.35), st + 0.002);
        sg2.gain.exponentialRampToValueAtTime(0.0008, st + 0.095);
        so.connect(sbp);
        sbp.connect(sg2);
        sg2.connect(this.sfxBus);
        so.start(st);
        so.stop(st + 0.105);
        this._trackNode(so, [sbp, sg2]);
      }
    }
  };

  CyberPondAudio.prototype.playMegaphone = function () {
    if (!this._throttle('mega', 200) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(290, now);
    o.frequency.linearRampToValueAtTime(420, now + 0.16);
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, now);
    f.Q.setValueAtTime(3.2, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.25, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    o.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    o.start(now);
    o.stop(now + 0.30);
    this._trackNode(o, [f, g]);
  };

  // Signature Boss Sonic Spam Ring Shatter: Celadon Glass-Shatter Cascade + Resonant Counter-Gong!
  CyberPondAudio.prototype.playSonicShatter = function () {
    if (!this._throttle('shatter', 60) || !this._canSpawnVoice(4)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    // 1. Deep bronze counter-gong body (feels like a legendary celadon parry!)
    var gongFreqs = [185.0, 278.0];
    for (var gIdx = 0; gIdx < gongFreqs.length; gIdx++) {
      if (!this._canSpawnVoice(1)) break;
      var go = ctx.createOscillator();
      var gg = ctx.createGain();
      go.type = gIdx === 0 ? 'sine' : 'triangle';
      go.frequency.setValueAtTime(gongFreqs[gIdx] * centsJitter(3), now);
      go.frequency.exponentialRampToValueAtTime(gongFreqs[gIdx] * 0.94, now + 0.48);
      gg.gain.setValueAtTime(0.0001, now);
      gg.gain.linearRampToValueAtTime(gIdx === 0 ? 0.22 : 0.13, now + 0.008);
      gg.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);
      go.connect(gg);
      gg.connect(this.cueBus);
      go.start(now);
      go.stop(now + 0.55);
      this._trackNode(go, [gg]);
    }

    // 2. Multi-bandpass high-Q celadon porcelain shatter cascade
    var shards = [1180, 1890, 2740, 3860];
    for (var i = 0; i < shards.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var st = now + i * 0.016;
      var sfq = shards[i] * centsJitter(5);
      var o = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = i % 2 === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(sfq, st);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(sfq, st);
      bp.Q.setValueAtTime(9.0, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.20 / (1 + i * 0.22), st + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 0.24);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.cueBus);
      o.start(st);
      o.stop(st + 0.26);
      this._trackNode(o, [bp, g]);
    }

    // 3. Crystalline ceramic transient snap & scattering shard noise
    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var sp = ctx.createBufferSource();
      sp.buffer = this.whiteNoiseBuf;
      var sf = ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.setValueAtTime(4200, now);
      sf.Q.setValueAtTime(3.8, now);
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.28, now + 0.0025);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
      sp.connect(sf);
      sf.connect(sg);
      sg.connect(this.sfxBus);
      sp.start(now);
      sp.stop(now + 0.085);
      this._trackNode(sp, [sf, sg]);
    }
  };

  CyberPondAudio.prototype.playKoiStartle = function () {
    if (!this._throttle('startle', 100) || !this._canSpawnVoice(1)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(620, now);
    o.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.17, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(now);
    o.stop(now + 0.17);
    this._trackNode(o, [g]);
  };

  CyberPondAudio.prototype.playFeverStart = function () {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.04;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(notes[i], t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.36);
      this._trackNode(o, [g]);
    }
  };

  // Joyful celadon wind-chime shimmer when wave quota is reached ("目标达成 · 清塘收网！")
  CyberPondAudio.prototype.playQuotaReached = function () {
    if (!this._throttle('quota', 250) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var chime = [783.99, 1046.5, 1318.51, 1567.98];
    for (var i = 0; i < chime.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.036;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = i % 2 === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(chime[i] * centsJitter(3), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.40);
      this._trackNode(o, [g]);
    }
  };

  // Warm steam-sizzle shimmer + golden 5th lift when crossing into Risk Boil (flood >= 72%)!
  CyberPondAudio.prototype.playRiskBoilEnter = function () {
    if (!this._throttle('riskboil', 3200) || !this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    if (this.whiteNoiseBuf && this._canSpawnVoice(1)) {
      var sz = ctx.createBufferSource();
      sz.buffer = this.whiteNoiseBuf;
      var sf = ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.setValueAtTime(2400, now);
      sf.frequency.exponentialRampToValueAtTime(3800, now + 0.22);
      sf.Q.setValueAtTime(2.2, now);
      var sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.11, now + 0.025);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.25);
      sz.connect(sf);
      sf.connect(sg);
      sg.connect(this.sfxBus);
      sz.start(now);
      sz.stop(now + 0.27);
      this._trackNode(sz, [sf, sg]);
    }

    var notes = [587.33, 880.0];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.045;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(notes[i] * centsJitter(3), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.36);
      this._trackNode(o, [g]);
    }
  };

  CyberPondAudio.prototype.playWaveClear = function (wave) {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var lift = Math.pow(2, ((Math.min(6, wave || 1) - 1) * 0.5) / 12);
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.055;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = i === notes.length - 1 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(notes[i] * lift, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.19, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.44);
      this._trackNode(o, [g]);
    }
  };

  // Delicate one-shot bamboo chime when pre-aim cyan-gold chain locks onto >=2 targets!
  CyberPondAudio.prototype.playAimLockCue = function (isDual) {
    if (!this._throttle('aimlock', 120) || !this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var notes = isDual ? [1046.5, 1567.98] : [880.0, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.028;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(notes[i] * centsJitter(3), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.088 : 0.058, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.145);
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.155);
      this._trackNode(o, [g]);
    }
  };

  // Tactile bamboo-cylinder slip rattle («竹签沙沙摇晃拟音») for 摇筒换签!
  CyberPondAudio.prototype.playBambooShake = function () {
    if (!this._throttle('bshake', 140) || this.muted) return;
    if (!this.initialized) this.init();
    if (!this.ctx) return;

    var self = this;
    if (!this._isCtxReady()) {
      if (this.ctx.state === 'suspended') {
        this._clearPickSfxTimer();
        this.ctx.resume().then(function () {
          if (self.muted) return;
          self._playBambooShakeNow();
          if (!self._allowWake && self.ctx) {
            self._pickSfxTimer = root.setTimeout(function () {
              self._pickSfxTimer = 0;
              if (!self._allowWake && self.ctx && self.ctx.state === 'running') {
                self.ctx.suspend().catch(function () {});
              }
            }, 420);
          }
        }).catch(function () {});
      }
      return;
    }
    this._playBambooShakeNow();
  };

  CyberPondAudio.prototype._playBambooShakeNow = function () {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    // 5 micro-staggered hollow bamboo slip clacks inside wooden fortune tube
    var clackOffsets = [0, 0.042, 0.086, 0.132, 0.184];
    var clackFreqs = [760, 940, 820, 1080, 1240];
    for (var i = 0; i < clackOffsets.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + clackOffsets[i];
      var f = clackFreqs[i] * centsJitter(8);
      var o = ctx.createOscillator();
      var bp = ctx.createBiquadFilter();
      var g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.028);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f * 1.12, t);
      bp.Q.setValueAtTime(4.2, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16 + (i === 4 ? 0.04 : 0), t + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.042);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + 0.048);
      this._trackNode(o, [bp, g]);
    }

    // 2 dry bamboo rustle whispers ("沙沙")
    if (this.whiteNoiseBuf) {
      var rustleTimes = [0.008, 0.095];
      for (var r = 0; r < rustleTimes.length; r++) {
        if (!this._canSpawnVoice(1)) break;
        var rt = now + rustleTimes[r];
        var src = ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuf;
        var rf = ctx.createBiquadFilter();
        rf.type = 'bandpass';
        rf.frequency.setValueAtTime(2150 + r * 550, rt);
        rf.frequency.exponentialRampToValueAtTime(3250, rt + 0.085);
        rf.Q.setValueAtTime(3.1, rt);
        var rg = ctx.createGain();
        rg.gain.setValueAtTime(0.0001, rt);
        rg.gain.linearRampToValueAtTime(0.095, rt + 0.012);
        rg.gain.exponentialRampToValueAtTime(0.0008, rt + 0.095);
        src.connect(rf);
        rf.connect(rg);
        rg.connect(this.cueBus);
        src.start(rt);
        src.stop(rt + 0.105);
        this._trackNode(src, [rf, rg]);
      }
    }
  };

  CyberPondAudio.prototype.playSlipPick = function (hasResonance) {
    if (!this.ctx || this.muted) return;
    if (!this._isCtxReady()) {
      if (this._allowWake && this.ctx.state === 'suspended') {
        var self = this;
        this.ctx.resume().then(function () {
          if (!self.muted && self._allowWake) self._playSlipPickNow(hasResonance);
        }).catch(function () {});
      }
      return;
    }
    this._playSlipPickNow(hasResonance);
  };

  CyberPondAudio.prototype._playSlipPickNow = function (hasResonance) {
    if (!this._canSpawnVoice(2)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    // Crisp bamboo slip knock
    var kn = ctx.createOscillator();
    var kg = ctx.createGain();
    kn.type = 'sine';
    kn.frequency.setValueAtTime(880 * centsJitter(4), now);
    kn.frequency.exponentialRampToValueAtTime(520, now + 0.036);
    kg.gain.setValueAtTime(0.0001, now);
    kg.gain.linearRampToValueAtTime(0.22, now + 0.003);
    kg.gain.exponentialRampToValueAtTime(0.0008, now + 0.052);
    kn.connect(kg);
    kg.connect(this.cueBus);
    kn.start(now);
    kn.stop(now + 0.058);
    this._trackNode(kn, [kg]);

    var bellNotes = hasResonance ? [587.33, 880.0, 1174.66, 1760.0] : [783.99, 1046.5];
    for (var i = 0; i < bellNotes.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + 0.035 + i * 0.038;
      var b = ctx.createOscillator();
      var bg = ctx.createGain();
      b.type = 'triangle';
      b.frequency.setValueAtTime(bellNotes[i] * centsJitter(3), t);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(hasResonance ? 0.18 : 0.16, t + 0.006);
      bg.gain.exponentialRampToValueAtTime(0.0008, t + (hasResonance ? 0.48 : 0.28));
      b.connect(bg);
      bg.connect(this.cueBus);
      b.start(t);
      b.stop(t + (hasResonance ? 0.50 : 0.30));
      this._trackNode(b, [bg]);
    }
  };

  CyberPondAudio.prototype.playBossArrive = function () {
    if (!this._canSpawnVoice(4)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    var partials = [1.0, 1.41, 1.87, 2.53];
    for (var i = 0; i < partials.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var gOsc = ctx.createOscillator();
      var gg = ctx.createGain();
      gOsc.type = i === 0 ? 'sine' : 'triangle';
      gOsc.frequency.setValueAtTime(112 * partials[i], now);
      gg.gain.setValueAtTime(0.0001, now);
      gg.gain.linearRampToValueAtTime(0.22 / (i * 0.75 + 1), now + 0.015);
      gg.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
      gOsc.connect(gg);
      gg.connect(this.cueBus);
      gOsc.start(now);
      gOsc.stop(now + 0.98);
      this._trackNode(gOsc, [gg]);
    }

    if (this._canSpawnVoice(1)) {
      var hr = ctx.createOscillator();
      var hf = ctx.createBiquadFilter();
      var hg = ctx.createGain();
      hr.type = 'sawtooth';
      hr.frequency.setValueAtTime(220, now + 0.08);
      hr.frequency.linearRampToValueAtTime(293.66, now + 0.45);
      hf.type = 'bandpass';
      hf.frequency.setValueAtTime(840, now + 0.08);
      hf.Q.setValueAtTime(2.4, now + 0.08);
      hg.gain.setValueAtTime(0.0001, now + 0.08);
      hg.gain.linearRampToValueAtTime(0.21, now + 0.16);
      hg.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);
      hr.connect(hf);
      hf.connect(hg);
      hg.connect(this.cueBus);
      hr.start(now + 0.08);
      hr.stop(now + 0.68);
      this._trackNode(hr, [hf, hg]);
    }
  };

  CyberPondAudio.prototype.playVictory = function () {
    if (!this._canSpawnVoice(4)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (var i = 0; i < fanfare.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.075;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = i >= 4 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(fanfare[i], t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.21, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (i === fanfare.length - 1 ? 0.85 : 0.38));
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + (i === fanfare.length - 1 ? 0.88 : 0.40));
      this._trackNode(o, [g]);
    }
    if (this._canSpawnVoice(3)) {
      this._playBambooFlute(1046.5, now + 0.36, 0.58, 0.17, this.cueBus);
    }
  };

  CyberPondAudio.prototype.playGameOver = function () {
    if (!this._canSpawnVoice(3)) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;
    var drops = [440, 392, 329.63, 246.94];
    for (var i = 0; i < drops.length; i++) {
      if (!this._canSpawnVoice(1)) break;
      var t = now + i * 0.12;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(drops[i], t);
      o.frequency.exponentialRampToValueAtTime(drops[i] * 0.68, t + 0.11);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.21, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (i === drops.length - 1 ? 0.48 : 0.16));
      o.connect(g);
      g.connect(this.cueBus);
      o.start(t);
      o.stop(t + (i === drops.length - 1 ? 0.50 : 0.18));
      this._trackNode(o, [g]);
    }
    if (this._canSpawnVoice(1)) {
      var wd = ctx.createOscillator();
      var wg = ctx.createGain();
      wd.type = 'triangle';
      wd.frequency.setValueAtTime(165, now + 0.42);
      wd.frequency.exponentialRampToValueAtTime(88, now + 0.65);
      wg.gain.setValueAtTime(0.0001, now + 0.42);
      wg.gain.linearRampToValueAtTime(0.19, now + 0.435);
      wg.gain.exponentialRampToValueAtTime(0.0008, now + 0.68);
      wd.connect(wg);
      wg.connect(this.cueBus);
      wd.start(now + 0.42);
      wd.stop(now + 0.70);
      this._trackNode(wd, [wg]);
    }
  };

  root.CyberPondAudio = CyberPondAudio;
})(typeof window !== 'undefined' ? window : globalThis);

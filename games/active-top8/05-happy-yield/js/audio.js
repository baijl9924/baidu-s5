(function (global) {
  'use strict';

  var NS = global.SereneStep = global.SereneStep || {};

  var MAX_SFX_VOICES = 10;
  var BPM = 108;
  var SIXTEENTH_SEC = 60 / BPM / 4;
  var LOOKAHEAD_MS = 25;
  var SCHEDULE_AHEAD_SEC = 0.11;

  // SFX Group Priorities (Cue bus is strictly outside this pool and immune to preemption)
  var PRIO_OVERFLOW = 1;
  var PRIO_STEP = 2;
  var PRIO_CHAIN = 3;
  var PRIO_ACTION = 4;
  var PRIO_CROSSFIRE = 5;

  // Pentatonic C5..C7 frequencies (Hz)
  var PENTA_HZ = [
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98, 1760.00, 2093.00
  ];

  // 8-bar (128 x 16th) breathable A/B 1990s metro station chime motif (A: C5..C6, B: lifts to D6 & resolves)
  var MELODY_STEPS = {
    // Section A (Bars 1-4)
    0: 659.25,    // E5
    4: 783.99,    // G5
    8: 880.00,    // A5
    14: 783.99,   // G5
    16: 659.25,   // E5
    20: 587.33,   // D5
    24: 523.25,   // C5
    32: 659.25,   // E5
    36: 783.99,   // G5
    40: 880.00,   // A5
    46: 1046.50,  // C6
    48: 880.00,   // A5
    52: 783.99,   // G5
    56: 659.25,   // E5
    // Section B (Bars 5-8: joyful climb to D6 and graceful return)
    64: 880.00,   // A5
    68: 1046.50,  // C6
    72: 1174.66,  // D6
    78: 1046.50,  // C6
    80: 987.77,   // B5
    84: 880.00,   // A5
    88: 783.99,   // G5
    94: 880.00,   // A5
    96: 1046.50,  // C6
    100: 1174.66, // D6
    104: 1174.66, // D6
    108: 1046.50, // C6
    110: 880.00,  // A5
    112: 783.99,  // G5
    116: 659.25,  // E5
    120: 587.33,  // D5
    124: 523.25   // C5
  };

  // True 16th-note celesta/vibraphone arpeggio patterns layered during Serene Mode ("海阔天空")
  var SERENE_ARP_BARS = [
    [1046.50, 1318.51, 1396.91, 1760.00, 1567.98, 1760.00, 2093.00, 1760.00,
     1396.91, 1567.98, 1760.00, 2093.00, 1760.00, 1567.98, 1318.51, 1567.98], // Fmaj7
    [987.77,  1174.66, 1318.51, 1567.98, 1318.51, 1567.98, 1975.53, 1567.98,
     1318.51, 1479.98, 1567.98, 1975.53, 1567.98, 1318.51, 1174.66, 1318.51], // Em7
    [1046.50, 1174.66, 1396.91, 1760.00, 1567.98, 1760.00, 2093.00, 1760.00,
     1396.91, 1567.98, 1760.00, 2349.32, 2093.00, 1760.00, 1567.98, 1396.91], // Dm7 (kisses D7!)
    [1046.50, 1318.51, 1567.98, 1975.53, 1567.98, 1760.00, 2093.00, 1975.53,
     1567.98, 1318.51, 1567.98, 1760.00, 2093.00, 1760.00, 1567.98, 1318.51]  // Cmaj7
  ];

  // Warm midrange Rhodes chords (B3..A4, 246Hz..440Hz for crisp >280Hz phone-speaker translation!)
  var CHORD_BARS = [
    [261.63, 329.63, 349.23, 440.00], // Fmaj7 (C4 E4 F4 A4)
    [246.94, 293.66, 329.63, 392.00], // Em7   (B3 D4 E4 G4)
    [261.63, 293.66, 349.23, 440.00], // Dm7   (C4 D4 F4 A4)
    [246.94, 261.63, 329.63, 392.00]  // Cmaj7 (B3 C4 E4 G4)
  ];

  // Full 4-beat walking warm bass (strictly >= E2 / 82.41Hz, zero Beat-4 drop!)
  var BASS_STEPS = {
    0: 87.31,   // F2  (Bar 1, Beat 1)
    4: 110.00,  // A2  (Beat 2)
    6: 130.81,  // C3  (Beat 2&)
    8: 130.81,  // C3  (Beat 3)
    12: 110.00, // A2  (Beat 4)
    14: 98.00,  // G2  (Beat 4&)

    16: 82.41,  // E2  (Bar 2, Beat 1)
    20: 98.00,  // G2  (Beat 2)
    22: 123.47, // B2  (Beat 2&)
    24: 123.47, // B2  (Beat 3)
    28: 110.00, // A2  (Beat 4)
    30: 98.00,  // G2  (Beat 4&)

    32: 146.83, // D3  (Bar 3, Beat 1)
    36: 130.81, // C3  (Beat 2)
    38: 110.00, // A2  (Beat 2&)
    40: 110.00, // A2  (Beat 3)
    44: 98.00,  // G2  (Beat 4)
    46: 110.00, // A2  (Beat 4&)

    48: 130.81, // C3  (Bar 4, Beat 1)
    52: 123.47, // B2  (Beat 2)
    54: 110.00, // A2  (Beat 2&)
    56: 98.00,  // G2  (Beat 3)
    60: 110.00, // A2  (Beat 4)
    62: 98.00   // G2  (Beat 4&)
  };

  // Extra lively double-time walking bounce notes in Serene Mode (on step % 4 === 2)
  var SERENE_BASS_BOUNCE = [174.61, 164.81, 196.00, 196.00];

  function jitterPitch(hz) {
    // Strictly +/-0.3% (+/-5 cents) so musical pitch never sounds out of tune
    return hz * (1 + (Math.random() * 2 - 1) * 0.003);
  }

  function createAudioEngine() {
    var ctx = null;
    var sfxBus = null;
    var toneShelf = null;
    var toneLPF = null;
    var musicBus = null;
    var rhodesBus = null;
    var rhodesTremGain = null;
    var rhodesLfo = null;
    var rhodesLfoDepth = null;
    var musicLowTrim = null;
    var musicMidEq = null;
    var musicLPF = null;
    var musicDuck = null;
    var ambBus = null;
    var cueBus = null;
    var masterComp = null;
    var postSum = null;
    var dcHPF = null;
    var safetyLimiter = null;
    var masterGain = null;

    var noiseBuf = null;
    var ambSource = null;

    var muted = false;
    var bgmPlaying = false;
    var backgroundPaused = false;
    var dangerActive = false;
    var sereneActive = false;

    var schedulerId = 0;
    var muteSuspendTimer = 0;
    var nextNoteTime = 0;
    var currentStep = 0;
    var pendingVictory = false;

    // Composite voice group pool (each entry = 1 complete SFX event, max 10)
    var sfxVoices = [];
    var voiceSeq = 0;
    var chainQueueTail = 0;
    var lastChimeOverflow = 0;

    function buildPinkNoiseBuffer(ac, seconds) {
      var len = Math.floor(ac.sampleRate * seconds);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var data = buf.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
      var fade = Math.min(400, Math.floor(len / 8));
      for (var j = 0; j < fade; j++) {
        var k = j / fade;
        data[len - fade + j] = data[len - fade + j] * (1 - k) + data[j] * k;
      }
      return buf;
    }

    function ensureContext() {
      if (ctx) return true;
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
      } catch (_) {
        return false;
      }

      // 1. SFX Bus -> HighShelf (-3.5dB @ 6200Hz) -> LPF (9200Hz, Q=0.65) -> masterComp
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.95;

      toneShelf = ctx.createBiquadFilter();
      toneShelf.type = 'highshelf';
      toneShelf.frequency.value = 6200;
      toneShelf.gain.value = -3.5;

      toneLPF = ctx.createBiquadFilter();
      toneLPF.type = 'lowpass';
      toneLPF.frequency.value = 9200;
      toneLPF.Q.value = 0.65;

      // 2. Music Bus -> musicLowTrim (-3.0dB@180Hz) -> musicMidEq (+2.6dB@760Hz, Q=0.8) -> musicLPF (6800->14500Hz) -> musicDuck -> masterComp
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.62;

      // Dedicated Rhodes tremolo sub-bus (0.88 +/- 0.10 @ 4.8Hz, strictly isolated from note envelopes!)
      rhodesBus = ctx.createGain();
      rhodesBus.gain.value = 1.0;

      rhodesTremGain = ctx.createGain();
      rhodesTremGain.gain.value = 0.88;

      rhodesLfo = ctx.createOscillator();
      rhodesLfo.type = 'sine';
      rhodesLfo.frequency.value = 4.8;

      rhodesLfoDepth = ctx.createGain();
      rhodesLfoDepth.gain.value = 0.10;

      rhodesLfo.connect(rhodesLfoDepth);
      rhodesLfoDepth.connect(rhodesTremGain.gain);
      rhodesLfo.start();

      musicLowTrim = ctx.createBiquadFilter();
      musicLowTrim.type = 'peaking';
      musicLowTrim.frequency.value = 180;
      musicLowTrim.Q.value = 0.9;
      musicLowTrim.gain.value = -3.0;

      musicMidEq = ctx.createBiquadFilter();
      musicMidEq.type = 'peaking';
      musicMidEq.frequency.value = 760;
      musicMidEq.Q.value = 0.8;
      musicMidEq.gain.value = 2.6;

      musicLPF = ctx.createBiquadFilter();
      musicLPF.type = 'lowpass';
      musicLPF.frequency.value = sereneActive ? 14500 : 6800;
      musicLPF.Q.value = 0.65;

      musicDuck = ctx.createGain();
      musicDuck.gain.value = 1.0;

      // 3. Ambience Bus -> masterComp (warm retro metro room tone; fades to 0 on pause/mute)
      ambBus = ctx.createGain();
      ambBus.gain.value = (!muted && bgmPlaying) ? 0.072 : 0.0;

      // 4. Master Bus Compressor (-11.5dB, knee 11, ratio 5.0, 3ms/120ms) — natural dynamics & -18 LUFS glue
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -11.5;
      masterComp.knee.value = 11;
      masterComp.ratio.value = 5.0;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      // 5. Cue Bus bypasses masterComp straight to postSum (calibrated to 1.08, immune to pumping)
      cueBus = ctx.createGain();
      cueBus.gain.value = 1.08;

      // 6. postSum -> dcHPF (28Hz) -> safetyLimiter (-1.8dB, ratio 20, knee 0) -> masterGain -> destination
      postSum = ctx.createGain();
      postSum.gain.value = 1.0;

      dcHPF = ctx.createBiquadFilter();
      dcHPF.type = 'highpass';
      dcHPF.frequency.value = 28;
      dcHPF.Q.value = 0.7;

      safetyLimiter = ctx.createDynamicsCompressor();
      safetyLimiter.threshold.value = -1.8;
      safetyLimiter.knee.value = 0;
      safetyLimiter.ratio.value = 20;
      safetyLimiter.attack.value = 0.001;
      safetyLimiter.release.value = 0.05;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0 : 0.88;

      // Wire exact bus topology
      sfxBus.connect(toneShelf);
      toneShelf.connect(toneLPF);
      toneLPF.connect(masterComp);

      rhodesBus.connect(rhodesTremGain);
      rhodesTremGain.connect(musicBus);

      musicBus.connect(musicLowTrim);
      musicLowTrim.connect(musicMidEq);
      musicMidEq.connect(musicLPF);
      musicLPF.connect(musicDuck);
      musicDuck.connect(masterComp);

      ambBus.connect(masterComp);

      masterComp.connect(postSum);
      cueBus.connect(postSum);

      postSum.connect(dcHPF);
      dcHPF.connect(safetyLimiter);
      safetyLimiter.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuf = buildPinkNoiseBuffer(ctx, 3.2);
      startAmbienceLoop();
      return true;
    }

    function startAmbienceLoop() {
      if (!ctx || !noiseBuf || ambSource) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 460;
      bp.Q.value = 0.75;

      var g = ctx.createGain();
      g.gain.value = 0.42;

      src.connect(bp);
      bp.connect(g);
      g.connect(ambBus);
      src.start();
      ambSource = src;
    }

    function duckMusic(depth, holdSec) {
      if (!ctx || !musicDuck) return;
      var now = ctx.currentTime;
      musicDuck.gain.cancelScheduledValues(now);
      musicDuck.gain.setTargetAtTime(depth, now, 0.015);
      musicDuck.gain.setTargetAtTime(1.0, now + holdSec, 0.14);
    }

    // =========================================================================
    // COMPOSITE VOICE GROUP POOL WITH PRIORITY PREEMPTION (MAX_SFX_VOICES = 10)
    // =========================================================================
    function cleanupVoiceGroup(grp) {
      if (grp.cleaned) return;
      grp.cleaned = true;
      var idx = sfxVoices.indexOf(grp);
      if (idx !== -1) sfxVoices.splice(idx, 1);
      for (var i = 0; i < grp.nodes.length; i++) {
        try { grp.nodes[i].disconnect(); } catch (_) {}
      }
      grp.nodes.length = 0;
      grp.sources.length = 0;
    }

    // WebKit-safe voice preemption: NEVER call .stop() a second time on already-scheduled sources!
    function stealVoiceGroup(grp) {
      if (!grp || grp.cleaned) return;
      var idx = sfxVoices.indexOf(grp);
      if (idx !== -1) sfxVoices.splice(idx, 1);
      try {
        var now = ctx.currentTime;
        grp.groupGain.gain.cancelScheduledValues(now);
        grp.groupGain.gain.setValueAtTime(Math.max(0.0001, grp.groupGain.gain.value), now);
        grp.groupGain.gain.linearRampToValueAtTime(0.0001, now + 0.01);
        global.setTimeout(function () {
          cleanupVoiceGroup(grp);
        }, 18);
      } catch (_) {}
    }

    function beginSfxGroup(priority) {
      if (!ctx || muted || backgroundPaused) return null;

      if (sfxVoices.length >= MAX_SFX_VOICES) {
        // Find lowest-priority voice group (oldest on tie)
        var victimIdx = -1;
        var victimPrio = 999;
        var victimSeq = 1e15;
        for (var i = 0; i < sfxVoices.length; i++) {
          var v = sfxVoices[i];
          if (v.priority < victimPrio || (v.priority === victimPrio && v.seq < victimSeq)) {
            victimPrio = v.priority;
            victimSeq = v.seq;
            victimIdx = i;
          }
        }
        if (victimIdx === -1 || victimPrio > priority) {
          // All 10 active slots have strictly higher priority -> drop incoming low-prio SFX
          return null;
        }
        stealVoiceGroup(sfxVoices[victimIdx]);
      }

      var groupGain = ctx.createGain();
      groupGain.gain.value = 1.0;
      groupGain.connect(sfxBus);

      var grp = {
        seq: ++voiceSeq,
        priority: priority,
        groupGain: groupGain,
        nodes: [groupGain],
        sources: [],
        latestSource: null,
        maxEndTime: 0,
        cleaned: false
      };
      sfxVoices.push(grp);

      function trackSource(src, endTime) {
        grp.sources.push(src);
        if (endTime >= grp.maxEndTime) {
          grp.maxEndTime = endTime;
          grp.latestSource = src;
        }
      }

      function addTone(opts) {
        var t = opts.time != null ? opts.time : ctx.currentTime;
        var dur = opts.dur || 0.14;
        var attack = opts.attack != null ? opts.attack : 0.004;
        var freq = opts.noJitter ? opts.freq : jitterPitch(opts.freq);
        var peak = opts.gain != null ? opts.gain : 0.2;

        var osc = ctx.createOscillator();
        osc.type = opts.type || 'sine';
        osc.frequency.setValueAtTime(freq, t);
        if (opts.endFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.endFreq), t + dur);
        }

        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peak, t + attack);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        var chainTail = osc;
        grp.nodes.push(osc, env);
        if (opts.filterFreq) {
          var filt = ctx.createBiquadFilter();
          filt.type = opts.filterType || 'lowpass';
          filt.frequency.setValueAtTime(opts.filterFreq, t);
          if (opts.filterQ) filt.Q.value = opts.filterQ;
          osc.connect(filt);
          chainTail = filt;
          grp.nodes.push(filt);
        }

        chainTail.connect(env);

        // Optional amplitude tremolo via dedicated tremGain (NEVER directly on env.gain!)
        if (opts.tremHz && opts.tremDepth) {
          var tremGain = ctx.createGain();
          var baseTrem = 1.0 - opts.tremDepth;
          tremGain.gain.setValueAtTime(baseTrem, t);

          var lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(opts.tremHz, t);

          var lfoDepth = ctx.createGain();
          lfoDepth.gain.setValueAtTime(opts.tremDepth, t);

          lfo.connect(lfoDepth);
          lfoDepth.connect(tremGain.gain);
          env.connect(tremGain);
          tremGain.connect(groupGain);

          var endT = t + dur + 0.015;
          lfo.start(t);
          lfo.stop(endT);
          osc.start(t);
          osc.stop(endT);
          grp.nodes.push(tremGain, lfo, lfoDepth);
          grp.sources.push(lfo);
          trackSource(osc, endT);
        } else {
          env.connect(groupGain);
          var endT2 = t + dur + 0.015;
          osc.start(t);
          osc.stop(endT2);
          trackSource(osc, endT2);
        }
      }

      function addNoise(opts) {
        if (!noiseBuf) return;
        var t = opts.time != null ? opts.time : ctx.currentTime;
        var dur = opts.dur || 0.06;

        var src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        var offset = Math.random() * 1.8;

        var filt = ctx.createBiquadFilter();
        filt.type = opts.filterType || 'bandpass';
        filt.frequency.setValueAtTime(opts.freq || 1200, t);
        if (opts.endFreq) {
          filt.frequency.exponentialRampToValueAtTime(Math.max(80, opts.endFreq), t + dur);
        }
        filt.Q.value = opts.q || 1.8;

        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(opts.gain || 0.16, t + (opts.attack || 0.004));
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        src.connect(filt);
        filt.connect(env);
        env.connect(groupGain);
        grp.nodes.push(src, filt, env);

        var endT = t + dur + 0.02;
        src.start(t, offset, dur + 0.02);
        trackSource(src, endT);
      }

      function finish() {
        if (grp.latestSource) {
          grp.latestSource.onended = function () {
            cleanupVoiceGroup(grp);
          };
        } else {
          cleanupVoiceGroup(grp);
        }
      }

      return { addTone: addTone, addNoise: addNoise, finish: finish };
    }

    // Direct clean voice for Music & Cue buses (never touches SFX preemption pool!)
    function playBusTone(opts) {
      if (!ctx || muted || backgroundPaused) return;
      var t = opts.time != null ? opts.time : ctx.currentTime;
      var dur = opts.dur || 0.14;
      var attack = opts.attack != null ? opts.attack : 0.005;
      var freq = opts.noJitter ? opts.freq : jitterPitch(opts.freq);
      var peak = opts.gain != null ? opts.gain : 0.2;
      var dest = opts.bus === 'cue' ? cueBus : (opts.bus === 'rhodes' ? rhodesBus : musicBus);

      var osc = ctx.createOscillator();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (opts.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.endFreq), t + dur);
      }

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + attack);

      // Sustained ADSR plateau option (eliminates Beat-4 decay collapse for Rhodes & Walking Bass!)
      if (opts.sustainLevel && dur > attack + 0.12) {
        var susVal = Math.max(0.0005, peak * opts.sustainLevel);
        var decayEnd = Math.min(t + attack + (opts.decayTime || 0.14), t + dur * 0.55);
        var relStart = Math.max(decayEnd + 0.02, t + dur - (opts.releaseTime || 0.16));
        env.gain.exponentialRampToValueAtTime(susVal, decayEnd);
        env.gain.setValueAtTime(susVal, relStart);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      } else {
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }

      var filter = null;
      if (opts.filterFreq) {
        filter = ctx.createBiquadFilter();
        filter.type = opts.filterType || 'lowpass';
        filter.frequency.setValueAtTime(opts.filterFreq, t);
        if (opts.filterQ) filter.Q.value = opts.filterQ;
        osc.connect(filter);
        filter.connect(env);
      } else {
        osc.connect(env);
      }
      env.connect(dest);

      osc.onended = function () {
        try {
          osc.disconnect();
          if (filter) filter.disconnect();
          env.disconnect();
        } catch (_) {}
      };

      osc.start(t);
      osc.stop(t + dur + 0.015);
    }

    function playBusNoise(opts) {
      if (!ctx || !noiseBuf || muted || backgroundPaused) return;
      var t = opts.time != null ? opts.time : ctx.currentTime;
      var dur = opts.dur || 0.04;
      var dest = opts.bus === 'cue' ? cueBus : (opts.bus === 'rhodes' ? rhodesBus : musicBus);

      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var offset = Math.random() * 1.8;

      var filt = ctx.createBiquadFilter();
      filt.type = opts.filterType || 'bandpass';
      filt.frequency.setValueAtTime(opts.freq || 3800, t);
      filt.Q.value = opts.q || 2.0;

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(opts.gain || 0.08, t + (opts.attack || 0.003));
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(filt);
      filt.connect(env);
      env.connect(dest);

      src.onended = function () {
        try {
          src.disconnect();
          filt.disconnect();
          env.disconnect();
        } catch (_) {}
      };
      src.start(t, offset, dur + 0.02);
    }

    // =========================================================================
    // 108 BPM 8-BAR (128-STEP) LOOKAHEAD BGM SCHEDULER + SERENE 16TH BLOOM
    // =========================================================================
    function scheduleMusicStep(step, t) {
      if (!ctx || muted || backgroundPaused) return;
      var barIdx = Math.floor(step / 16) % 4;
      var stepInBar = step % 16;

      // Beat-aligned +1 octave station victory chime on cueBus
      if (pendingVictory && (step % 2 === 0)) {
        pendingVictory = false;
        var winNotes = [1318.51, 1567.98, 1760.00, 2093.00]; // E6-G6-A6-C7
        duckMusic(0.68, 0.52);
        for (var w = 0; w < winNotes.length; w++) {
          var wt = t + w * 0.095;
          playBusTone({
            bus: 'cue', freq: winNotes[w], type: 'sine',
            dur: 0.36, attack: 0.004, gain: 0.20, time: wt, noJitter: true
          });
          playBusTone({
            bus: 'cue', freq: winNotes[w] * 2.0, type: 'triangle',
            dur: 0.16, attack: 0.003, gain: 0.055, time: wt, noJitter: true
          });
        }
      }

      // 1. Breathable 8-Bar A/B Retro Station Chime Lead Melody (C5..D6)
      var melHz = MELODY_STEPS[step];
      if (melHz) {
        var boost = sereneActive ? 1.10 : 1.0;
        playBusTone({
          bus: 'music', freq: melHz, type: 'sine',
          dur: 0.52, attack: 0.005, gain: 0.215 * boost,
          sustainLevel: 0.46, decayTime: 0.14, releaseTime: 0.18,
          time: t, noJitter: true
        });
        playBusTone({
          bus: 'music', freq: melHz * 2.756, type: 'sine',
          dur: 0.14, attack: 0.003, gain: 0.044 * boost, time: t, noJitter: true
        });
      }

      // 2. Lush Full-4-Beat Rhodes Electric Piano Chords routed via dedicated rhodesTremGain (4.8Hz)
      if (stepInBar === 0 || stepInBar === 8) {
        var chord = CHORD_BARS[barIdx];
        var isMain = (stepInBar === 0);
        var chordDur = isMain ? 1.24 : 1.22;
        for (var c = 0; c < chord.length; c++) {
          var ct = t + c * 0.006;
          playBusTone({
            bus: 'rhodes', freq: chord[c], type: 'sine',
            dur: chordDur, attack: 0.012,
            gain: isMain ? 0.125 : 0.110,
            sustainLevel: 0.68, decayTime: 0.16, releaseTime: 0.22,
            time: ct, noJitter: true
          });
          playBusTone({
            bus: 'rhodes', freq: chord[c], type: 'triangle',
            dur: 0.28, attack: 0.008,
            gain: isMain ? 0.040 : 0.032, filterFreq: 1950,
            time: ct, noJitter: true
          });
        }
      } else if (stepInBar === 14) {
        var chord4 = CHORD_BARS[barIdx];
        for (var c2 = 1; c2 < chord4.length; c2++) {
          playBusTone({
            bus: 'rhodes', freq: chord4[c2], type: 'sine',
            dur: 0.34, attack: 0.008, gain: 0.060,
            sustainLevel: 0.55, decayTime: 0.08, releaseTime: 0.10,
            time: t, noJitter: true
          });
        }
      }

      // 3. Full 4-Beat Walking Warm Bass (with subtle Bar-8 turnaround into Section A)
      var bassHz = BASS_STEPS[step % 64];
      if (step === 124) bassHz = 110.00;
      else if (step === 126) bassHz = 123.47;
      if (bassHz) {
        var isPickup = (stepInBar === 6 || stepInBar === 14);
        var bassDur = isPickup ? 0.28 : 0.54;
        var bassGain = isPickup ? 0.160 : 0.200;
        playBusTone({
          bus: 'music', freq: bassHz, type: 'sine',
          dur: bassDur, attack: 0.008, gain: bassGain * 0.60,
          sustainLevel: 0.72, decayTime: 0.10, releaseTime: 0.11,
          time: t, noJitter: true
        });
        playBusTone({
          bus: 'music', freq: bassHz, type: 'triangle',
          dur: bassDur * 0.92, attack: 0.008, gain: bassGain * 0.40,
          sustainLevel: 0.62, decayTime: 0.09, releaseTime: 0.10,
          filterFreq: 580, time: t, noJitter: true
        });
      }

      // 4. Dynamic Serene Mode ("海阔天空"): true 16th-note celesta arp + double-time bass + 16th light shaker
      if (sereneActive) {
        var arpNotes = SERENE_ARP_BARS[barIdx];
        var arpHz = arpNotes[stepInBar % arpNotes.length];
        var isAccent16 = (stepInBar % 2 === 0);
        playBusTone({
          bus: 'music', freq: arpHz, type: 'sine',
          dur: isAccent16 ? 0.21 : 0.15, attack: 0.003,
          gain: isAccent16 ? 0.072 : 0.048, time: t, noJitter: true
        });
        if (isAccent16) {
          playBusTone({
            bus: 'music', freq: arpHz * 2.0, type: 'triangle',
            dur: 0.085, attack: 0.002, gain: 0.020, time: t, noJitter: true
          });
        }
        if (step % 4 === 2 && !bassHz) {
          var bounceHz = SERENE_BASS_BOUNCE[barIdx];
          playBusTone({
            bus: 'music', freq: bounceHz, type: 'sine',
            dur: 0.20, attack: 0.005, gain: 0.088, time: t, noJitter: true
          });
          playBusTone({
            bus: 'music', freq: bounceHz, type: 'triangle',
            dur: 0.18, attack: 0.005, gain: 0.052, filterFreq: 680, time: t, noJitter: true
          });
        }
        if (step % 2 === 1) {
          playBusNoise({
            bus: 'music', freq: 4700, q: 2.3, dur: 0.025,
            gain: 0.052, time: t
          });
        }
      }

      // 5. Brushed shaker groove + beats 2 & 4 gentle brushed rim swing
      if (stepInBar === 4 || stepInBar === 12) {
        playBusNoise({
          bus: 'music', freq: 2150, q: 2.1, dur: 0.038,
          gain: sereneActive ? 0.085 : 0.068, time: t
        });
        playBusTone({
          bus: 'music', freq: 540, endFreq: 320, type: 'triangle',
          dur: 0.024, attack: 0.002, gain: 0.032, filterFreq: 1600, time: t
        });
      } else if (step % 4 === 2) {
        playBusNoise({
          bus: 'music', freq: 4100, q: 1.9, dur: 0.044,
          gain: sereneActive ? 0.105 : 0.078, time: t
        });
      } else if (step % 4 === 0) {
        playBusNoise({
          bus: 'music', freq: 2900, q: 2.2, dur: 0.026,
          gain: sereneActive ? 0.062 : 0.046, time: t
        });
      }

      // 6. Syncopated warm woodblock tick when an arrow is actively charging red-hot
      if (dangerActive && (step % 8 === 3 || step % 8 === 6)) {
        playBusTone({
          bus: 'music', freq: step % 8 === 3 ? 740 : 880, type: 'triangle',
          dur: 0.048, attack: 0.002, gain: 0.105, filterFreq: 1750, time: t
        });
      }
    }

    function schedulerTick() {
      if (!ctx || !bgmPlaying || muted || backgroundPaused || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      if (nextNoteTime < now - 0.15) {
        nextNoteTime = now + 0.005;
      }
      while (nextNoteTime < now + SCHEDULE_AHEAD_SEC) {
        scheduleMusicStep(currentStep, nextNoteTime);
        nextNoteTime += SIXTEENTH_SEC;
        currentStep = (currentStep + 1) % 128;
      }
    }

    function startScheduler() {
      if (schedulerId) return;
      if (!ctx || !bgmPlaying || backgroundPaused || muted) return;
      nextNoteTime = ctx.currentTime + 0.005;
      // Synchronous first tick eliminates opening silence gap!
      schedulerTick();
      schedulerId = global.setInterval(schedulerTick, LOOKAHEAD_MS);
    }

    function stopScheduler() {
      if (schedulerId) {
        global.clearInterval(schedulerId);
        schedulerId = 0;
      }
    }

    function clearMuteSuspendTimer() {
      if (muteSuspendTimer) {
        global.clearTimeout(muteSuspendTimer);
        muteSuspendTimer = 0;
      }
    }

    function setAmbienceLevel(target) {
      if (!ctx || !ambBus) return;
      var now = ctx.currentTime;
      ambBus.gain.cancelScheduledValues(now);
      ambBus.gain.setTargetAtTime(target, now, 0.015);
    }

    // =========================================================================
    // PUBLIC LIFECYCLE & MOOD CONTROLS
    // =========================================================================
    function unlock() {
      if (muted) return;
      clearMuteSuspendTimer();
      if (!ensureContext()) return;
      if (ctx.state === 'suspended' && !backgroundPaused) {
        ctx.resume().then(function () {
          if (bgmPlaying && !muted && !backgroundPaused) {
            setAmbienceLevel(0.072);
            startScheduler();
          }
        }).catch(function () {});
      } else if (bgmPlaying && !muted && !backgroundPaused) {
        setAmbienceLevel(0.072);
        startScheduler();
      }
    }

    function startBgm() {
      bgmPlaying = true;
      currentStep = 0;
      pendingVictory = false;
      if (muted) return;
      clearMuteSuspendTimer();
      if (!ensureContext()) return;
      setAmbienceLevel(0.072);
      if (ctx.state === 'suspended' && !backgroundPaused) {
        ctx.resume().then(function () {
          if (bgmPlaying && !muted && !backgroundPaused) startScheduler();
        }).catch(function () {});
      } else if (!muted && !backgroundPaused) {
        startScheduler();
      }
    }

    function stopBgm() {
      bgmPlaying = false;
      stopScheduler();
      setAmbienceLevel(0.0);
    }

    function setMute(flag) {
      muted = !!flag;
      clearMuteSuspendTimer();
      if (muted) {
        stopScheduler();
        if (ctx && masterGain) {
          var now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(0.0, now, 0.012);
          setAmbienceLevel(0.0);
          muteSuspendTimer = global.setTimeout(function () {
            muteSuspendTimer = 0;
            if (muted && ctx && ctx.state === 'running') {
              ctx.suspend().catch(function () {});
            }
          }, 45);
        }
      } else {
        if (ctx && masterGain) {
          var now2 = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now2);
          masterGain.gain.setTargetAtTime(0.88, now2, 0.015);
          setAmbienceLevel(bgmPlaying ? 0.072 : 0.0);
          if (!backgroundPaused && ctx.state === 'suspended') {
            ctx.resume().then(function () {
              if (bgmPlaying && !muted && !backgroundPaused) startScheduler();
            }).catch(function () {});
          } else if (bgmPlaying && !backgroundPaused) {
            startScheduler();
          }
        } else if (bgmPlaying && !backgroundPaused) {
          unlock();
        }
      }
    }

    function isMuted() {
      return muted;
    }

    function setMood(isDanger, isSerene) {
      dangerActive = !!isDanger;
      var nextSerene = !!isSerene;
      if (nextSerene !== sereneActive) {
        sereneActive = nextSerene;
        if (ctx && musicLPF) {
          var now = ctx.currentTime;
          musicLPF.frequency.cancelScheduledValues(now);
          // Smoothly open musicLPF 6800Hz -> 14500Hz during Serene Mode
          musicLPF.frequency.setTargetAtTime(sereneActive ? 14500 : 6800, now, sereneActive ? 0.16 : 0.24);
        }
      }
    }

    function pauseForBackground() {
      backgroundPaused = true;
      clearMuteSuspendTimer();
      stopScheduler();
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(function () {});
      }
    }

    function resumeFromBackground(shouldPlayBgm) {
      backgroundPaused = false;
      if (!ctx) return;
      if (shouldPlayBgm !== undefined) bgmPlaying = !!shouldPlayBgm;
      if (!muted) {
        ctx.resume().then(function () {
          setAmbienceLevel(bgmPlaying ? 0.072 : 0.0);
          if (bgmPlaying && !muted && !backgroundPaused) startScheduler();
        }).catch(function () {});
      }
    }

    // =========================================================================
    // COMPOSITE GAMEPLAY FOLEY (1 VOICE-GROUP SLOT PER EVENT!)
    // =========================================================================

    // 1. Pentatonic micro-staggered chain chime (48ms -> 35ms, max 350ms clamp)
    function playChainPop(chainIndex) {
      if (muted || backgroundPaused || !ensureContext()) return;
      var now = ctx.currentTime;
      var stepSec = Math.max(0.035, 0.048 - Math.min(chainIndex, 10) * 0.0013);
      var scheduled = Math.max(now, chainQueueTail + stepSec);

      if (scheduled > now + 0.35) {
        if (now - lastChimeOverflow > 0.14) {
          lastChimeOverflow = now;
          var padGrp = beginSfxGroup(PRIO_OVERFLOW);
          if (!padGrp) return;
          var cmaj9 = [523.25, 659.25, 783.99, 987.77, 1174.66];
          for (var i = 0; i < cmaj9.length; i++) {
            padGrp.addTone({
              freq: cmaj9[i], type: 'sine',
              dur: 0.44, attack: 0.01, gain: 0.078, time: now + i * 0.012, noJitter: true
            });
          }
          padGrp.finish();
        }
        return;
      }

      chainQueueTail = scheduled;
      var grp = beginSfxGroup(PRIO_CHAIN);
      if (!grp) return;
      var idx = Math.min(PENTA_HZ.length - 1, Math.max(0, chainIndex));
      var hz = PENTA_HZ[idx];
      grp.addTone({ freq: hz, type: 'sine', dur: 0.25, attack: 0.003, gain: 0.23, time: scheduled });
      grp.addTone({ freq: hz * 2.756, type: 'sine', dur: 0.12, attack: 0.002, gain: 0.055, time: scheduled });
      grp.finish();
    }

    // 2. Golden Window Dual Pre-Cue (cueBus — bypasses masterComp & immune to preemption!)
    function playGoldenPreCue(step) {
      if (muted || backgroundPaused || !ensureContext()) return;
      var hz = step === 1 ? 1760.0 : 1975.53;
      var now = ctx.currentTime;
      playBusTone({ bus: 'cue', freq: hz, type: 'sine', dur: 0.072, attack: 0.002, gain: 0.20, time: now, noJitter: true });
      playBusTone({ bus: 'cue', freq: hz * 2.0, type: 'triangle', dur: 0.034, attack: 0.002, gain: 0.052, time: now, noJitter: true });
    }

    // 3. Tea-Taunt Foley (hasTarget gates +90ms 18Hz tremGain kettle whistle)
    function playTeaTaunt(hasTarget) {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;

      // 0ms: white porcelain lid clink (55ms)
      grp.addTone({ freq: 2480, type: 'sine', dur: 0.055, attack: 0.002, gain: 0.19, time: now });
      grp.addTone({ freq: 3820, type: 'sine', dur: 0.042, attack: 0.002, gain: 0.075, time: now });
      // +35ms: gentle downward blow across hot tea (1050Hz -> 720Hz)
      grp.addNoise({ freq: 1050, endFreq: 720, q: 2.2, dur: 0.16, attack: 0.015, gain: 0.18, time: now + 0.035 });

      // ONLY if an angry arrow is actually aimed at H: +90ms 18Hz tremolo kettle whistle!
      if (hasTarget) {
        grp.addTone({
          freq: 1280, endFreq: 1960, type: 'sine',
          dur: 0.23, attack: 0.018, gain: 0.15,
          tremHz: 18, tremDepth: 0.22, time: now + 0.09
        });
        grp.addTone({
          freq: 1620, endFreq: 2180, type: 'triangle',
          dur: 0.21, attack: 0.02, gain: 0.072, filterFreq: 2650,
          tremHz: 18, tremDepth: 0.18, time: now + 0.092
        });
      }
      grp.finish();
    }

    // 4. Reflector Flip: 290Hz mechanical KA-CHAK!
    function playReflectorFlip() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_STEP);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addTone({ freq: 290, endFreq: 175, type: 'triangle', dur: 0.058, attack: 0.002, gain: 0.26, time: now });
      grp.addNoise({ freq: 2100, q: 2.4, dur: 0.032, gain: 0.18, time: now + 0.018 });
      grp.finish();
    }

    // 5a. Bonded PAIR Split (28ms staggered major-third brass clasp snap + 3400Hz metal latch click)
    function playPairSplit() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addTone({ freq: 1850, type: 'triangle', dur: 0.065, attack: 0.002, gain: 0.16, time: now });
      grp.addTone({ freq: 3120, type: 'sine', dur: 0.052, attack: 0.002, gain: 0.075, time: now });
      grp.addTone({ freq: 2330, type: 'triangle', dur: 0.078, attack: 0.002, gain: 0.17, time: now + 0.028 });
      grp.addTone({ freq: 3920, type: 'sine', dur: 0.062, attack: 0.002, gain: 0.08, time: now + 0.028 });
      grp.addNoise({ freq: 3400, q: 2.6, dur: 0.024, gain: 0.13, time: now + 0.026 });
      grp.finish();
    }

    // 5b. Locked PAIR Direct Tap Blocked (distinct soft muffled brass latch shake)
    function playPairBlocked() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addTone({ freq: 245, endFreq: 185, type: 'triangle', dur: 0.08, attack: 0.003, gain: 0.19, filterFreq: 850, time: now });
      grp.addTone({ freq: 880, endFreq: 760, type: 'sine', dur: 0.038, attack: 0.002, gain: 0.10, filterFreq: 1350, time: now + 0.008 });
      grp.addTone({ freq: 820, endFreq: 710, type: 'sine', dur: 0.042, attack: 0.002, gain: 0.09, filterFreq: 1350, time: now + 0.052 });
      grp.finish();
    }

    // 6. Iron Block Shatter: low punch + ceramic/iron shard tinkle (1 voice slot!)
    function playIronShatter() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      duckMusic(0.72, 0.22);
      grp.addTone({ freq: 118, endFreq: 52, type: 'sine', dur: 0.18, attack: 0.003, gain: 0.34, time: now });
      grp.addNoise({ freq: 1650, endFreq: 680, q: 1.4, dur: 0.11, gain: 0.21, time: now });
      grp.addTone({ freq: 2180, type: 'sine', dur: 0.09, attack: 0.002, gain: 0.11, time: now + 0.025 });
      grp.addTone({ freq: 2740, type: 'sine', dur: 0.085, attack: 0.002, gain: 0.085, time: now + 0.055 });
      grp.finish();
    }

    // 7. Blocked Bump / Low-Momentum Iron Bounce: comedic DUANG
    function playBlockedBump() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addTone({ freq: 175, endFreq: 108, type: 'triangle', dur: 0.19, attack: 0.003, gain: 0.29, filterFreq: 950, time: now });
      grp.addTone({ freq: 350, endFreq: 216, type: 'sine', dur: 0.14, attack: 0.004, gain: 0.12, time: now });
      grp.finish();
    }

    // 8. Crossfire Dual-Blast (TOP SFX priority = 5, occupies ONLY 1 voice-group slot!)
    function playCrossfireBlast() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_CROSSFIRE);
      if (!grp) return;
      var now = ctx.currentTime;
      duckMusic(0.58, 0.45);
      grp.addTone({ freq: 130.81, endFreq: 82.41, type: 'sine', dur: 0.36, attack: 0.003, gain: 0.36, time: now, noJitter: true });
      var chord = [523.25, 659.25, 783.99, 1046.50];
      for (var i = 0; i < chord.length; i++) {
        grp.addTone({ freq: chord[i], type: 'sine', dur: 0.42, attack: 0.005, gain: 0.13, time: now + i * 0.015, noJitter: true });
      }
      grp.addNoise({ freq: 940, endFreq: 360, q: 1.0, dur: 0.18, gain: 0.20, time: now });
      grp.finish();
    }

    // 9. Golden Graze Sparkle (cueBus — immune to preemption!)
    function playGraze() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var now = ctx.currentTime;
      playBusTone({ bus: 'cue', freq: 880.0, endFreq: 1318.51, type: 'sine', dur: 0.15, attack: 0.003, gain: 0.21, time: now, noJitter: true });
      playBusTone({ bus: 'cue', freq: 1760.0, type: 'sine', dur: 0.19, attack: 0.004, gain: 0.11, time: now + 0.03, noJitter: true });
    }

    // 10. Crisp Sidestep Whoosh
    function playSidestep() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_STEP);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addNoise({ freq: 650, endFreq: 1240, q: 1.6, dur: 0.065, attack: 0.006, gain: 0.15, time: now });
      grp.addTone({ freq: 392, endFreq: 523.25, type: 'sine', dur: 0.055, attack: 0.003, gain: 0.095, time: now });
      grp.finish();
    }

    // 10b. Polite Excuse-Me Swap (gentle two-note courteous station step)
    function playPoliteExcuse() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_STEP);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addNoise({ freq: 1450, endFreq: 1950, q: 1.8, dur: 0.048, attack: 0.006, gain: 0.10, time: now });
      grp.addTone({ freq: 783.99, type: 'sine', dur: 0.095, attack: 0.004, gain: 0.13, time: now, noJitter: true });
      grp.addTone({ freq: 987.77, type: 'sine', dur: 0.12, attack: 0.004, gain: 0.14, time: now + 0.052, noJitter: true });
      grp.finish();
    }

    // 11. Happy Protagonist 3-Stage Comedic Hit (0ms bump -> +45ms teacup toss 1580->2040Hz -> +145ms crisp saucer catch 1920+2880Hz)
    function playHeroHit() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      duckMusic(0.65, 0.3);
      // Stage 1 (0ms): soft comedic bump
      grp.addTone({ freq: 240, endFreq: 130, type: 'triangle', dur: 0.12, attack: 0.003, gain: 0.28, time: now });
      grp.addNoise({ freq: 420, endFreq: 180, q: 1.4, dur: 0.05, attack: 0.003, gain: 0.14, time: now });
      // Stage 2 (+45ms): porcelain teacup toss upward slide
      grp.addTone({ freq: 1580, endFreq: 2040, type: 'sine', dur: 0.095, attack: 0.004, gain: 0.15, time: now + 0.045 });
      // Stage 3 (+145ms): steady catch crisp porcelain saucer clink
      grp.addTone({ freq: 1920, type: 'sine', dur: 0.068, attack: 0.002, gain: 0.16, time: now + 0.145, noJitter: true });
      grp.addTone({ freq: 2880, type: 'sine', dur: 0.052, attack: 0.002, gain: 0.095, time: now + 0.145, noJitter: true });
      grp.finish();
    }

    // 12. Serene Mode Activation ("海阔天空 · 清净时刻" on cueBus!)
    function playSereneStart() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var now = ctx.currentTime;
      var notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        playBusTone({
          bus: 'cue', freq: notes[i], type: 'sine',
          dur: 0.36, attack: 0.006, gain: 0.14, time: now + i * 0.045, noJitter: true
        });
      }
    }

    // 12b. Live Mid-Run Record-Break Sparkling Station Chime (cueBus)
    function playRecordBreak() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var now = ctx.currentTime;
      var notes = [1046.50, 1318.51, 1567.98, 2093.00]; // C6-E6-G6-C7 crisp celebratory station bell
      duckMusic(0.76, 0.36);
      for (var i = 0; i < notes.length; i++) {
        var nt = now + i * 0.055;
        playBusTone({
          bus: 'cue', freq: notes[i], type: 'sine',
          dur: 0.30, attack: 0.003, gain: 0.18, time: nt, noJitter: true
        });
        playBusTone({
          bus: 'cue', freq: notes[i] * 2.0, type: 'triangle',
          dur: 0.12, attack: 0.002, gain: 0.048, time: nt, noJitter: true
        });
      }
    }

    // 13. Auto-Sweep Breeze ("余韵清风" + gentle C6->E6 harmonic whisper tail)
    function playSweepBreeze() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_STEP);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addNoise({ freq: 1400, endFreq: 2500, q: 1.5, dur: 0.22, attack: 0.02, gain: 0.13, time: now });
      grp.addTone({ freq: 1046.50, endFreq: 1318.51, type: 'sine', dur: 0.24, attack: 0.012, gain: 0.075, time: now + 0.02, noJitter: true });
      grp.addTone({ freq: 1318.51, type: 'sine', dur: 0.20, attack: 0.015, gain: 0.048, time: now + 0.08, noJitter: true });
      grp.finish();
    }

    // 14. Wave Clear (+1 Octave Station Chime aligned to beat on cueBus)
    function playWaveClear() {
      if (muted || backgroundPaused || !ensureContext()) return;
      if (bgmPlaying && schedulerId && ctx.state === 'running') {
        pendingVictory = true;
      } else {
        var now = ctx.currentTime;
        var winNotes = [1318.51, 1567.98, 1760.00, 2093.00];
        for (var i = 0; i < winNotes.length; i++) {
          playBusTone({
            bus: 'cue', freq: winNotes[i], type: 'sine',
            dur: 0.35, attack: 0.004, gain: 0.19, time: now + i * 0.09, noJitter: true
          });
        }
      }
    }

    // 15. Metro Ticket Punch + Ink Stamp
    function playTicketStamp() {
      if (muted || backgroundPaused || !ensureContext()) return;
      var grp = beginSfxGroup(PRIO_ACTION);
      if (!grp) return;
      var now = ctx.currentTime;
      grp.addNoise({ freq: 2400, q: 2.5, dur: 0.032, gain: 0.22, time: now });
      grp.addTone({ freq: 420, endFreq: 180, type: 'triangle', dur: 0.052, attack: 0.002, gain: 0.22, time: now });
      grp.addTone({ freq: 120, endFreq: 68, type: 'sine', dur: 0.13, attack: 0.004, gain: 0.28, time: now + 0.14 });
      grp.finish();
    }

    // Triple background suspend hooks inside audio module as well
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          pauseForBackground();
        }
      });
    }
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('pagehide', function () {
        pauseForBackground();
      });
      global.addEventListener('blur', function () {
        pauseForBackground();
      });
    }

    return {
      unlock: unlock,
      startBgm: startBgm,
      stopBgm: stopBgm,
      setMute: setMute,
      setMuted: setMute,
      isMuted: isMuted,
      setMood: setMood,
      pauseForBackground: pauseForBackground,
      resumeFromBackground: resumeFromBackground,
      playChainPop: playChainPop,
      playGoldenPreCue: playGoldenPreCue,
      playTeaTaunt: playTeaTaunt,
      playReflectorFlip: playReflectorFlip,
      playBrassClasp: playPairSplit,
      playPairSplit: playPairSplit,
      playPairBlocked: playPairBlocked,
      playIronShatter: playIronShatter,
      playBlockedBump: playBlockedBump,
      playCrossfireBlast: playCrossfireBlast,
      playGraze: playGraze,
      playSidestep: playSidestep,
      playPoliteExcuse: playPoliteExcuse,
      playHeroHit: playHeroHit,
      playHit: playHeroHit,
      playSereneStart: playSereneStart,
      playRecordBreak: playRecordBreak,
      playSweepBreeze: playSweepBreeze,
      playWaveClear: playWaveClear,
      playTicketStamp: playTicketStamp
    };
  }

  NS.createAudioEngine = createAudioEngine;
})(window);

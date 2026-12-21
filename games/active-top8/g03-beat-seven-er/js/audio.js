/* ==========================================================================
   《第七拍急诊》 - Zero-Drift Web Audio Lookahead Scheduler & Procedural DSP
   Strict ES5 compatible | rAF lookahead clock | Pure Web Audio synthesis
   Dedicated musicBus + cueBus | Stereo panner | 0.85s warm reverb | Zero-pop
   ========================================================================== */
(function (global) {
  'use strict';

  var LOOKAHEAD_SEC = 0.12; /* 120ms lookahead schedule window */
  var PRE_ROLL_SEC = 0.28;
  var FILTER_OPEN_HZ = 18000;
  var FILTER_BLACKOUT_HZ = 1150;
  var FILTER_MISS_HZ = 680;

  var audioCtx = null;
  var masterGain = null;
  var outputBus = null; /* compressor if available, else masterGain */
  var compressor = null;
  var sfxGain = null;

  /* Per-song isolated bus hierarchy (cleanly retired with zero DC pop) */
  var songGain = null;
  var musicBus = null;
  var musicFilter = null;
  var musicComp = null;
  var cueBus = null;
  var reverbSend = null;
  var reverbHp = null;
  var songConvolver = null;

  /* Ending theme one-shot bus */
  var endingGain = null;
  var activeEndingNodes = [];

  /* Pre-generated lightweight procedural buffers */
  var noiseBuffer = null;
  var reverbIrBuffer = null;

  var muted = false;
  var hasUnlockedOnce = false;
  var audioOffsetSec = 0;

  var blackoutSoftenActive = false;
  var missDipEndTime = 0;
  var musicBoxPanSign = 1;
  var symphonyPanSign = 1;

  var activeSong = null;
  var isRunning = false;
  var isPaused = false;
  var isResuming = false;
  var runToken = 0;
  var clockMode = 'perf'; /* 'webaudio' or 'perf' */
  var songStartTime = 0;
  var perfStartTime = 0;
  var pausedRawTime = 0;
  var lastKnownSongTime = 0;
  var scheduleCursor = 0;
  var activeSongNodes = [];

  /* Watchdog for headless environments where AudioContext clock does not tick */
  var watchdogPerfStart = 0;
  var watchdogCtxStart = 0;
  var ctxConfirmedTicking = false;

  function swallowPromise(p) {
    if (p && typeof p.then === 'function') {
      p.then(function () {}, function () {});
    }
  }

  function pruneSongNodes() {
    if (!audioCtx) {
      activeSongNodes = [];
      return;
    }
    var now = audioCtx.currentTime;
    var kept = [];
    var i;
    for (i = 0; i < activeSongNodes.length; i++) {
      if (activeSongNodes[i].endTime > now) {
        kept.push(activeSongNodes[i]);
      }
    }
    activeSongNodes = kept;
  }

  function trackSongNode(node, endTime) {
    activeSongNodes.push({ node: node, endTime: endTime });
    if (activeSongNodes.length > 96) {
      pruneSongNodes();
    }
  }

  /* Zero-pop song teardown: 18ms ramp -> stop nodes at +22ms -> disconnect at +40ms */
  function retireSongGain() {
    var oldNodes = activeSongNodes;
    activeSongNodes = [];

    var oldGain = songGain;
    var oldMusicBus = musicBus;
    var oldMusicFilter = musicFilter;
    var oldMusicComp = musicComp;
    var oldCueBus = cueBus;
    var oldReverbSend = reverbSend;
    var oldReverbHp = reverbHp;
    var oldConvolver = songConvolver;

    songGain = null;
    musicBus = null;
    musicFilter = null;
    musicComp = null;
    cueBus = null;
    reverbSend = null;
    reverbHp = null;
    songConvolver = null;
    blackoutSoftenActive = false;
    missDipEndTime = 0;

    if (audioCtx && oldGain) {
      var now = audioCtx.currentTime;
      try {
        var curVal = oldGain.gain.value;
        if (!isFinite(curVal) || curVal < 0.0001) {
          curVal = 0.0001;
        }
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(curVal, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.018);
      } catch (e) {}

      var stopAt = now + 0.022;
      var i;
      for (i = 0; i < oldNodes.length; i++) {
        try {
          oldNodes[i].node.stop(stopAt);
        } catch (e2) {}
      }

      global.setTimeout(function () {
        var j;
        for (j = 0; j < oldNodes.length; j++) {
          try { oldNodes[j].node.disconnect(); } catch (e3) {}
        }
        try { oldGain.disconnect(); } catch (e4) {}
        if (oldMusicBus) { try { oldMusicBus.disconnect(); } catch (e5) {} }
        if (oldMusicFilter) { try { oldMusicFilter.disconnect(); } catch (e6) {} }
        if (oldMusicComp) { try { oldMusicComp.disconnect(); } catch (e6b) {} }
        if (oldCueBus) { try { oldCueBus.disconnect(); } catch (e7) {} }
        if (oldReverbSend) { try { oldReverbSend.disconnect(); } catch (e8) {} }
        if (oldReverbHp) { try { oldReverbHp.disconnect(); } catch (e8b) {} }
        if (oldConvolver) { try { oldConvolver.disconnect(); } catch (e9) {} }
      }, 40);
    } else {
      var k;
      for (k = 0; k < oldNodes.length; k++) {
        try { oldNodes[k].node.stop(0); } catch (e10) {}
        try { oldNodes[k].node.disconnect(); } catch (e11) {}
      }
      if (oldGain) { try { oldGain.disconnect(); } catch (e12) {} }
      if (oldMusicBus) { try { oldMusicBus.disconnect(); } catch (e13) {} }
      if (oldMusicFilter) { try { oldMusicFilter.disconnect(); } catch (e14) {} }
      if (oldMusicComp) { try { oldMusicComp.disconnect(); } catch (e14b) {} }
      if (oldCueBus) { try { oldCueBus.disconnect(); } catch (e15) {} }
      if (oldReverbSend) { try { oldReverbSend.disconnect(); } catch (e16) {} }
      if (oldReverbHp) { try { oldReverbHp.disconnect(); } catch (e16b) {} }
      if (oldConvolver) { try { oldConvolver.disconnect(); } catch (e17) {} }
    }
  }

  function createFreshSongGain(fadeIn) {
    if (!audioCtx || !masterGain) {
      songGain = null;
      musicBus = null;
      musicFilter = null;
      musicComp = null;
      cueBus = null;
      reverbSend = null;
      reverbHp = null;
      songConvolver = null;
      return null;
    }
    var now = audioCtx.currentTime;
    var g = audioCtx.createGain();
    try {
      if (fadeIn) {
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.84, now + 0.03);
      } else {
        g.gain.setValueAtTime(0.84, now);
      }
    } catch (e) {
      g.gain.value = 0.84;
    }
    /* Route songGain straight to masterGain while isolating heavy compression to musicFilter only */
    g.connect(masterGain);

    /* Dedicated musicBus -> musicFilter -> musicComp -> songGain */
    var mBus = audioCtx.createGain();
    mBus.gain.value = 1.0;

    var mFilter = audioCtx.createBiquadFilter();
    mFilter.type = 'lowpass';
    mFilter.Q.value = 0.7;
    try {
      mFilter.frequency.setValueAtTime(FILTER_OPEN_HZ, now);
    } catch (eF) {
      mFilter.frequency.value = FILTER_OPEN_HZ;
    }

    var mComp = null;
    if (typeof audioCtx.createDynamicsCompressor === 'function') {
      try {
        mComp = audioCtx.createDynamicsCompressor();
        mComp.threshold.value = -14;
        mComp.knee.value = 18;
        mComp.ratio.value = 5;
        mComp.attack.value = 0.004;
        mComp.release.value = 0.14;
      } catch (eMc) {
        mComp = null;
      }
    }

    mBus.connect(mFilter);
    if (mComp) {
      mFilter.connect(mComp);
      mComp.connect(g);
    } else {
      mFilter.connect(g);
    }

    /* Dedicated cueBus (0.86, centered pan 0, bypasses musicFilter AND musicComp so Beat-1 peaks never pump cues!) */
    var cBus = audioCtx.createGain();
    cBus.gain.value = 0.86;
    cBus.connect(g);

    /* Shared 0.85s warm reverb IR send (wet: 0.14) with 180Hz HPF before convolver for crystal-clear low-end */
    var rSend = null;
    var rHp = null;
    var rConv = null;
    if (reverbIrBuffer && typeof audioCtx.createConvolver === 'function') {
      try {
        rSend = audioCtx.createGain();
        rSend.gain.value = 0.14;
        rHp = audioCtx.createBiquadFilter();
        rHp.type = 'highpass';
        rHp.frequency.setValueAtTime(180, now);
        rHp.Q.value = 0.7;
        rConv = audioCtx.createConvolver();
        rConv.buffer = reverbIrBuffer;
        rSend.connect(rHp);
        rHp.connect(rConv);
        rConv.connect(mFilter);
      } catch (eRev) {
        rSend = null;
        rHp = null;
        rConv = null;
      }
    }

    songGain = g;
    musicBus = mBus;
    musicFilter = mFilter;
    musicComp = mComp;
    cueBus = cBus;
    reverbSend = rSend;
    reverbHp = rHp;
    songConvolver = rConv;
    blackoutSoftenActive = false;
    missDipEndTime = 0;
    return g;
  }

  function nowMs() {
    if (global.performance && typeof global.performance.now === 'function') {
      return global.performance.now();
    }
    return (+new Date());
  }

  function perfNowSec() {
    return nowMs() / 1000;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function createNoiseBuffer(ctx) {
    var sampleRate = ctx.sampleRate || 44100;
    /* 0.8s buffer so randomized start offsets (up to 0.3s) never underrun */
    var length = Math.floor(sampleRate * 0.8);
    var buffer = ctx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /* Lightweight 0.85s stereo exponentially-decayed low-passed impulse response */
  function createWarmReverbBuffer(ctx) {
    var sampleRate = ctx.sampleRate || 44100;
    var length = Math.floor(sampleRate * 0.85);
    var buffer = ctx.createBuffer(2, length, sampleRate);
    var ch;
    var i;
    for (ch = 0; ch < 2; ch++) {
      var data = buffer.getChannelData(ch);
      var lp = 0;
      var lp2 = 0;
      for (i = 0; i < length; i++) {
        var t = i / length;
        /* Soft pre-fade over first 4ms + warm exponential decay */
        var env = Math.exp(-t * 5.2) * (1 - t);
        if (i < 160) {
          env *= (i / 160);
        }
        var white = (Math.random() * 2 - 1) * env;
        /* Two-stage 1-pole lowpass removes harsh digital hiss */
        lp = lp * 0.72 + white * 0.28;
        lp2 = lp2 * 0.65 + lp * 0.35;
        data[i] = lp2;
      }
    }
    return buffer;
  }

  function ensureContext() {
    if (audioCtx) {
      return audioCtx;
    }
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) {
      return null;
    }
    try {
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = muted ? 0 : 0.85;
      masterGain.connect(audioCtx.destination);

      /* Guard createDynamicsCompressor for older mobile WebViews */
      compressor = null;
      if (typeof audioCtx.createDynamicsCompressor === 'function') {
        try {
          compressor = audioCtx.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.knee.value = 18;
          compressor.ratio.value = 5;
          compressor.attack.value = 0.004;
          compressor.release.value = 0.14;
          compressor.connect(masterGain);
        } catch (eComp) {
          compressor = null;
        }
      }
      outputBus = compressor || masterGain;

      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = 0.95;
      sfxGain.connect(outputBus);

      noiseBuffer = createNoiseBuffer(audioCtx);
      try {
        reverbIrBuffer = createWarmReverbBuffer(audioCtx);
      } catch (eIr) {
        reverbIrBuffer = null;
      }

      createFreshSongGain(false);
    } catch (e) {
      audioCtx = null;
    }
    return audioCtx;
  }

  function unlockAudio() {
    hasUnlockedOnce = true;
    var ctx = ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
        swallowPromise(ctx.resume());
      }
    } catch (e) {}
  }

  function suspendNow() {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === 'running' && typeof audioCtx.suspend === 'function') {
        swallowPromise(audioCtx.suspend());
      }
    } catch (e) {}
  }

  function suspendForBackground() {
    if (typeof document === 'undefined' || !document.hidden) {
      return;
    }
    suspendNow();
  }

  function resumeFromBackground() {
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (!audioCtx || !hasUnlockedOnce || muted) return;
    try {
      if (audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
        swallowPromise(audioCtx.resume());
      }
    } catch (e) {}
  }

  function setMuted(isMuted) {
    muted = !!isMuted;
    if (audioCtx && masterGain) {
      try {
        var now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, now, 0.015);
      } catch (e) {
        masterGain.gain.value = muted ? 0 : 0.85;
      }
    }
  }

  function isMuted() {
    return muted;
  }

  function setOffsetMs(ms) {
    var n = Number(ms);
    if (!isFinite(n)) n = 0;
    audioOffsetSec = n / 1000;
  }

  function getOffsetMs() {
    return Math.round(audioOffsetSec * 1000);
  }

  /* Gently soften musicFilter during Act 3/5 blackout so watch & cues gleam crystal-clear */
  function setBlackoutSoftening(active) {
    var next = !!active;
    if (!audioCtx || !musicFilter) {
      blackoutSoftenActive = false;
      return;
    }
    if (next === blackoutSoftenActive) return;
    blackoutSoftenActive = next;
    var now = audioCtx.currentTime;
    var targetHz = blackoutSoftenActive ? FILTER_BLACKOUT_HZ : FILTER_OPEN_HZ;
    if (now < missDipEndTime) {
      /* Queue smoothly right after miss dip completes so blackout softening never gets stuck skipped */
      try {
        musicFilter.frequency.cancelScheduledValues(missDipEndTime + 0.005);
        musicFilter.frequency.setTargetAtTime(targetHz, missDipEndTime + 0.01, 0.075);
      } catch (eWait) {}
      return;
    }
    try {
      musicFilter.frequency.cancelScheduledValues(now);
      musicFilter.frequency.setTargetAtTime(targetHz, now, 0.075);
    } catch (e) {
      musicFilter.frequency.value = targetHz;
    }
  }

  function getHardwareLatencySec() {
    if (!audioCtx) return 0;
    var rawLat = 0;
    if (typeof audioCtx.outputLatency === 'number' && isFinite(audioCtx.outputLatency) && audioCtx.outputLatency > 0) {
      rawLat = audioCtx.outputLatency;
    } else if (typeof audioCtx.baseLatency === 'number' && isFinite(audioCtx.baseLatency) && audioCtx.baseLatency > 0) {
      rawLat = audioCtx.baseLatency;
    }
    return Math.min(0.12, Math.max(0, rawLat));
  }

  function getRawSongTime() {
    if (!isRunning) {
      return 0;
    }
    if (isPaused) {
      return pausedRawTime;
    }
    if (clockMode === 'webaudio') {
      if (audioCtx && audioCtx.state === 'running') {
        var wRaw = (audioCtx.currentTime - songStartTime) - getHardwareLatencySec();
        lastKnownSongTime = wRaw;
        return wRaw;
      }
      if (!isResuming) {
        var pNow = perfNowSec();
        perfStartTime = pNow - lastKnownSongTime;
        watchdogPerfStart = pNow;
        watchdogCtxStart = audioCtx ? audioCtx.currentTime : 0;
        ctxConfirmedTicking = false;
        clockMode = 'perf';
      }
      return lastKnownSongTime;
    }
    var pRaw = perfNowSec() - perfStartTime;
    lastKnownSongTime = pRaw;
    return pRaw;
  }

  /* Authoritative zero-drift song time used for visuals and hit judgment */
  function getSongTime() {
    if (!isRunning) {
      return 0;
    }
    return getRawSongTime() - audioOffsetSec;
  }

  function getClockMode() {
    return clockMode;
  }

  function isContextRunning() {
    return !!(audioCtx && audioCtx.state === 'running');
  }

  function isAudioEngineRunning() {
    return isRunning && !isPaused;
  }

  /* ==================== SONG LIFECYCLE ==================== */
  function startSong(songData) {
    runToken++;
    var myToken = runToken;
    hasUnlockedOnce = true;
    stopEndingTheme();
    retireSongGain();

    activeSong = songData;
    isRunning = true;
    isPaused = false;
    isResuming = false;
    scheduleCursor = 0;
    pausedRawTime = -PRE_ROLL_SEC;
    lastKnownSongTime = -PRE_ROLL_SEC;

    var ctx = ensureContext();
    var pNow = perfNowSec();
    perfStartTime = pNow + PRE_ROLL_SEC;

    if (ctx) {
      createFreshSongGain(false);
      try {
        if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
          var p = ctx.resume();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              if (myToken !== runToken || !isRunning || isPaused || !audioCtx) return;
              if (audioCtx.state === 'running' && clockMode !== 'webaudio') {
                var rawNow = perfNowSec() - perfStartTime;
                lastKnownSongTime = rawNow;
                songStartTime = audioCtx.currentTime - getHardwareLatencySec() - rawNow;
                watchdogPerfStart = perfNowSec();
                watchdogCtxStart = audioCtx.currentTime;
                ctxConfirmedTicking = false;
                clockMode = 'webaudio';
              }
            }, function () {});
          }
        }
      } catch (e) {}

      if (ctx.state === 'running') {
        clockMode = 'webaudio';
        songStartTime = ctx.currentTime + PRE_ROLL_SEC;
        watchdogPerfStart = pNow;
        watchdogCtxStart = ctx.currentTime;
        ctxConfirmedTicking = false;
      } else {
        clockMode = 'perf';
        watchdogPerfStart = pNow;
        watchdogCtxStart = ctx.currentTime;
        ctxConfirmedTicking = false;
      }
    } else {
      clockMode = 'perf';
    }
  }

  function stopSong() {
    runToken++;
    isRunning = false;
    isPaused = false;
    isResuming = false;
    activeSong = null;
    scheduleCursor = 0;
    lastKnownSongTime = 0;
    retireSongGain();
  }

  function pauseSong() {
    if (!isRunning || (isPaused && !isResuming)) {
      return;
    }
    runToken++;
    if (!isPaused) {
      pausedRawTime = getRawSongTime();
      lastKnownSongTime = pausedRawTime;
    }
    isPaused = true;
    isResuming = false;
    /* Smooth 18ms zero-pop fade & teardown; keep audioCtx running for manual pause UI SFX */
    retireSongGain();

    /* Only suspend hardware AudioContext when page is actually backgrounded */
    if (typeof document !== 'undefined' && document.hidden) {
      suspendForBackground();
    }
  }

  function completeResume(token, targetRawTime) {
    if (token !== runToken || !isRunning || !isPaused) {
      return;
    }
    isResuming = false;
    lastKnownSongTime = targetRawTime;
    var pNow = perfNowSec();
    perfStartTime = pNow - targetRawTime;

    /* Position cursor cleanly at the first event at or after rewound targetRawTime */
    if (activeSong && activeSong.audioEvents) {
      var evs = activeSong.audioEvents;
      scheduleCursor = 0;
      while (scheduleCursor < evs.length && evs[scheduleCursor].time < targetRawTime - 0.005) {
        scheduleCursor++;
      }
    }

    retireSongGain();
    if (audioCtx) {
      createFreshSongGain(true);
      var cNow = audioCtx.currentTime;
      songStartTime = cNow - getHardwareLatencySec() - targetRawTime;
      watchdogPerfStart = pNow;
      watchdogCtxStart = cNow;
      ctxConfirmedTicking = false;
      clockMode = (audioCtx.state === 'running') ? 'webaudio' : 'perf';
    } else {
      clockMode = 'perf';
    }

    isPaused = false;
  }

  function resumeSong() {
    if (!isRunning || !isPaused || isResuming) {
      return;
    }
    /* Preserve pre-roll lead-in when paused before t=0 instead of jumping forward to 0 */
    var targetRawTime = (pausedRawTime < 0)
      ? Math.max(-PRE_ROLL_SEC, pausedRawTime - 0.18)
      : Math.max(0, pausedRawTime - 0.25);
    pausedRawTime = targetRawTime;
    lastKnownSongTime = targetRawTime;

    runToken++;
    var myToken = runToken;

    if (audioCtx && audioCtx.state !== 'running' && typeof audioCtx.resume === 'function') {
      isResuming = true;
      var settled = false;
      var finishOnce = function () {
        if (settled) return;
        settled = true;
        completeResume(myToken, targetRawTime);
      };
      try {
        var p = audioCtx.resume();
        if (p && typeof p.then === 'function') {
          p.then(finishOnce, finishOnce);
        } else {
          finishOnce();
          return;
        }
      } catch (e) {
        finishOnce();
        return;
      }
      /* Headless fallback: never deadlock if AudioContext.resume() does not settle */
      global.setTimeout(function () {
        if (!settled && myToken === runToken) {
          finishOnce();
        }
      }, 180);
    } else {
      completeResume(myToken, targetRawTime);
    }
  }

  /* ==================== LOOKAHEAD SCHEDULER (rAF DRIVEN) ==================== */
  function syncClockHealth() {
    if (!audioCtx) {
      clockMode = 'perf';
      return;
    }
    var pNow = nowMs() / 1000;
    var cNow = audioCtx.currentTime;

    if (clockMode === 'perf') {
      /* Upgrade to Web Audio hardware clock as soon as it is confirmed ticking */
      if (audioCtx.state === 'running' && (cNow - watchdogCtxStart) > 0.02) {
        var currentRaw = pNow - perfStartTime;
        lastKnownSongTime = currentRaw;
        songStartTime = cNow - getHardwareLatencySec() - currentRaw;
        clockMode = 'webaudio';
        ctxConfirmedTicking = true;
      }
    } else if (clockMode === 'webaudio') {
      if (audioCtx.state !== 'running') {
        if (!isResuming) {
          perfStartTime = (nowMs() / 1000) - lastKnownSongTime;
          watchdogPerfStart = pNow;
          watchdogCtxStart = cNow;
          ctxConfirmedTicking = false;
          clockMode = 'perf';
        }
        return;
      }
      lastKnownSongTime = (cNow - songStartTime) - getHardwareLatencySec();
      if (!ctxConfirmedTicking) {
        var ctxDelta = cNow - watchdogCtxStart;
        var perfDelta = pNow - watchdogPerfStart;
        if (ctxDelta > 0.02) {
          ctxConfirmedTicking = true;
        } else if (perfDelta > 0.16 && ctxDelta < 0.005) {
          /* Headless browser where audio hardware clock is frozen -> fall back cleanly */
          perfStartTime = pNow - lastKnownSongTime;
          watchdogPerfStart = pNow;
          watchdogCtxStart = cNow;
          clockMode = 'perf';
        }
      }
    }
  }

  function updateSchedule() {
    if (!isRunning || isPaused || isResuming || !activeSong) {
      return;
    }
    /* Always inspect & heal audio clock BEFORE guarding on webaudio running state */
    syncClockHealth();
    if (clockMode === 'webaudio' && (!audioCtx || audioCtx.state !== 'running')) {
      return;
    }

    var rawTime = getRawSongTime();
    var hwLat = (clockMode === 'webaudio') ? getHardwareLatencySec() : 0;
    var schedTime = rawTime + hwLat;
    var evs = activeSong.audioEvents;
    var horizon = schedTime + LOOKAHEAD_SEC;

    while (scheduleCursor < evs.length && evs[scheduleCursor].time <= horizon) {
      if (clockMode === 'webaudio' && (!audioCtx || audioCtx.state !== 'running')) {
        break;
      }
      var ev = evs[scheduleCursor];
      scheduleCursor++;

      if (muted || !audioCtx || audioCtx.state !== 'running' || !songGain) {
        continue;
      }
      if (ev.time < schedTime - 0.05) {
        continue;
      }
      var when = (clockMode === 'webaudio')
        ? (songStartTime + ev.time)
        : (audioCtx.currentTime + Math.max(0.005, ev.time - rawTime));

      if (when < audioCtx.currentTime) {
        when = audioCtx.currentTime + 0.002;
      }
      dispatchVoice(ev, when);
    }
  }

  /* ==================== BUS ROUTING HELPERS ==================== */
  function routeToMusicBus(node, panVal, sendReverb) {
    var dest = musicBus || songGain;
    if (!dest) return;
    var out = node;
    if (panVal && typeof audioCtx.createStereoPanner === 'function') {
      try {
        var panner = audioCtx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, panVal));
        node.connect(panner);
        out = panner;
      } catch (e) {
        out = node;
      }
    }
    out.connect(dest);
    if (sendReverb && reverbSend) {
      try {
        out.connect(reverbSend);
      } catch (e2) {}
    }
  }

  function routeToCueBus(node) {
    var dest = cueBus || songGain;
    if (!dest) return;
    node.connect(dest);
  }

  /* ==================== PROCEDURAL MULTI-INSTRUMENT DSP ==================== */
  function dispatchVoice(ev, when) {
    if (!audioCtx || !songGain) return;
    var k = ev.kind;
    if (k === 'kick') synthKick(when, ev.vol || 0.5);
    else if (k === 'snare') synthSnare(when, ev.vol || 0.36);
    else if (k === 'hihat') synthHihat(when, !!ev.open, ev.vol || 0.15, !!ev.accent);
    else if (k === 'rim') synthRim(when, ev.vol || 0.28);
    else if (k === 'blinker') synthBlinker(when, ev.tickType === 'on', ev.vol || 0.3);
    else if (k === 'watch') synthWatch(when, ev.tickType === 'tick', ev.vol || 0.44);
    else if (k === 'epiano') synthEpiano(when, ev.freq, ev.dur || 0.6, ev.vol || 0.24);
    else if (k === 'bass') synthBass(when, ev.freq, ev.dur || 0.5, ev.vol || 0.36);
    else if (k === 'funkbass') synthFunkBass(when, ev.freq, ev.dur || 0.4, ev.vol || 0.4);
    else if (k === 'cello') synthCello(when, ev.freq, ev.dur || 0.8, ev.vol || 0.24);
    else if (k === 'musicbox') synthMusicBox(when, ev.freq, ev.dur || 0.65, ev.vol || 0.2);
    else if (k === 'neosynth') synthNeoSynth(when, ev.freq, ev.dur || 0.45, ev.vol || 0.18);
    else if (k === 'symphony') synthSymphony(when, ev.freq, ev.dur || 1.6, ev.vol || 0.22);
    else if (k === 'cue') synthEcgCue(when, ev.freq, !!ev.accent, ev.vol || 0.28);
    else if (k === 'cue_prep') synthEcgPrep(when, ev.freq, ev.vol || 0.28);
    else if (k === 'cue_seven') synthSevenGuide(when, ev.freq, ev.vol || 0.16);
  }

  /* Punchy Kick with 12ms beater click for small phone speakers */
  function synthKick(when, vol) {
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);

    osc.connect(gain);
    routeToMusicBus(gain, 0, false);
    osc.start(when);
    osc.stop(when + 0.2);
    trackSongNode(osc, when + 0.22);

    /* 12ms beater click transient (audible on mobile speakers!) */
    var click = audioCtx.createOscillator();
    var cGain = audioCtx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(1350, when);
    click.frequency.exponentialRampToValueAtTime(280, when + 0.012);
    cGain.gain.setValueAtTime(0.0001, when);
    cGain.gain.linearRampToValueAtTime(vol * 0.34, when + 0.002);
    cGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.014);
    click.connect(cGain);
    routeToMusicBus(cGain, 0, false);
    click.start(when);
    click.stop(when + 0.018);
    trackSongNode(click, when + 0.025);
  }

  function synthSnare(when, vol) {
    if (noiseBuffer) {
      var noise = audioCtx.createBufferSource();
      noise.buffer = noiseBuffer;
      var filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, when);
      filter.Q.value = 0.9;

      var nGain = audioCtx.createGain();
      nGain.gain.setValueAtTime(0.0001, when);
      nGain.gain.linearRampToValueAtTime(vol * 0.72, when + 0.0025);
      nGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);

      noise.connect(filter);
      filter.connect(nGain);
      routeToMusicBus(nGain, 0, false);
      var nOffset = Math.random() * 0.3;
      noise.start(when, nOffset, 0.16);
      trackSongNode(noise, when + 0.18);
    }

    var body = audioCtx.createOscillator();
    var bGain = audioCtx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, when);
    body.frequency.exponentialRampToValueAtTime(105, when + 0.06);
    bGain.gain.setValueAtTime(0.0001, when);
    bGain.gain.linearRampToValueAtTime(vol * 0.55, when + 0.0025);
    bGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);

    body.connect(bGain);
    routeToMusicBus(bGain, 0, false);
    body.start(when);
    body.stop(when + 0.11);
    trackSongNode(body, when + 0.13);
  }

  /* Hihat with 2ms anti-click ramp, randomized noise offset, subtle ±1.8% variation & beat accenting */
  function synthHihat(when, isOpen, vol, accent) {
    if (!noiseBuffer) return;
    var src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    var jitter = 1 + (Math.random() * 2 - 1) * 0.018;
    var accentMul = accent ? 1.08 : 1.0;

    var hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600 * jitter, when);

    var g = audioCtx.createGain();
    var tail = isOpen ? 0.17 : 0.042;
    var peakVol = Math.max(0.001, vol * accentMul * (1 + (Math.random() * 2 - 1) * 0.018));
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peakVol, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + tail);

    src.connect(hp);
    hp.connect(g);
    routeToMusicBus(g, 0, false);
    var offset = Math.random() * 0.3;
    src.start(when, offset, tail + 0.025);
    trackSongNode(src, when + tail + 0.04);
  }

  function synthRim(when, vol) {
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, when);
    osc.frequency.exponentialRampToValueAtTime(420, when + 0.022);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.038);
    osc.connect(g);
    routeToMusicBus(g, 0, false);
    osc.start(when);
    osc.stop(when + 0.045);
    trackSongNode(osc, when + 0.06);
  }

  /* Centered cue-bus taxi blinker with anti-click ramp */
  function synthBlinker(when, isOn, vol) {
    var osc = audioCtx.createOscillator();
    var bp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isOn ? 1180 : 880, when);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isOn ? 1600 : 1200, when);
    bp.Q.value = 3.2;

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol * 0.75, when + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.022);

    osc.connect(bp);
    bp.connect(g);
    routeToCueBus(g);
    osc.start(when);
    osc.stop(when + 0.028);
    trackSongNode(osc, when + 0.04);
  }

  /* Antique Pocket Watch with 3ms HP 4800Hz metallic escapement click on cueBus */
  function synthWatch(when, isTick, vol) {
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isTick ? 2850 : 2280, when);
    osc.frequency.exponentialRampToValueAtTime(isTick ? 1700 : 1350, when + 0.016);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.028);

    osc.connect(g);
    routeToCueBus(g);
    osc.start(when);
    osc.stop(when + 0.035);
    trackSongNode(osc, when + 0.05);

    /* 3ms metallic escapement click (HP 4800Hz) */
    if (noiseBuffer) {
      var esc = audioCtx.createBufferSource();
      esc.buffer = noiseBuffer;
      var hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4800, when);
      var eG = audioCtx.createGain();
      eG.gain.setValueAtTime(0.0001, when);
      eG.gain.linearRampToValueAtTime(vol * 0.42, when + 0.0012);
      eG.gain.exponentialRampToValueAtTime(0.0001, when + 0.0045);

      esc.connect(hp);
      hp.connect(eG);
      routeToCueBus(eG);
      esc.start(when, Math.random() * 0.3, 0.008);
      trackSongNode(esc, when + 0.015);
    }
  }

  /* Warm Rhodes E-Piano: panned -0.24 + warm reverb send */
  function synthEpiano(when, freq, dur, vol) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, when);
    osc2.detune.value = 4;

    var g2 = audioCtx.createGain();
    g2.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, when);
    lp.frequency.exponentialRampToValueAtTime(900, when + Math.min(dur, 1.2));

    var end = when + Math.max(0.14, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.42), when + Math.min(dur * 0.5, 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc1.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    routeToMusicBus(g, -0.24, true);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(end + 0.03);
    osc2.stop(end + 0.03);
    trackSongNode(osc1, end + 0.05);
    trackSongNode(osc2, end + 0.05);
  }

  function synthBass(when, freq, dur, vol) {
    var osc = audioCtx.createOscillator();
    var harm = audioCtx.createOscillator();
    var harmG = audioCtx.createGain();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    /* Subtle 2nd harmonic ensures warm bass pitch translates cleanly on phone speakers */
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2, when);
    harmG.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, when);

    var end = when + Math.max(0.12, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(lp);
    harm.connect(harmG);
    harmG.connect(lp);
    lp.connect(g);
    routeToMusicBus(g, 0, false);
    osc.start(when);
    harm.start(when);
    osc.stop(end + 0.03);
    harm.stop(end + 0.03);
    trackSongNode(osc, end + 0.05);
    trackSongNode(harm, end + 0.05);
  }

  function synthFunkBass(when, freq, dur, vol) {
    var osc = audioCtx.createOscillator();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);

    lp.type = 'lowpass';
    lp.Q.value = 3.2;
    lp.frequency.setValueAtTime(1450, when);
    lp.frequency.exponentialRampToValueAtTime(240, when + 0.09);

    var end = when + Math.max(0.1, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(lp);
    lp.connect(g);
    routeToMusicBus(g, 0, false);
    osc.start(when);
    osc.stop(end + 0.03);
    trackSongNode(osc, end + 0.05);
  }

  /* Expressive Cello: delayed 5.2Hz vibrato LFO + 260Hz wood body peak + 18ms rosin bow noise + pan +0.28 + reverb */
  function synthCello(when, freq, dur, vol) {
    var osc = audioCtx.createOscillator();
    var useSub = (vol >= 0.15);
    var sub = null;
    var subG = null;
    var bodyPeak = audioCtx.createBiquadFilter();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);
    if (useSub) {
      sub = audioCtx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, when);
      subG = audioCtx.createGain();
      subG.gain.value = 0.34;
    }

    var end = when + Math.max(0.16, dur);

    /* Delayed 5.2Hz expressive vibrato LFO */
    var vibOsc = null;
    if (dur >= 0.32) {
      vibOsc = audioCtx.createOscillator();
      var vibGain = audioCtx.createGain();
      vibOsc.type = 'sine';
      vibOsc.frequency.setValueAtTime(5.2, when);
      vibGain.gain.setValueAtTime(0.0001, when);
      vibGain.gain.setValueAtTime(0.0001, when + 0.11);
      vibGain.gain.linearRampToValueAtTime(14, when + Math.min(dur * 0.6, 0.34));
      vibOsc.connect(vibGain);
      vibGain.connect(osc.detune);
      vibOsc.start(when);
      vibOsc.stop(end + 0.04);
      trackSongNode(vibOsc, end + 0.06);
    }

    /* 260Hz warm wooden body resonance */
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.setValueAtTime(260, when);
    bodyPeak.Q.value = 1.6;
    bodyPeak.gain.setValueAtTime(4.5, when);

    lp.type = 'lowpass';
    lp.Q.value = 1.6;
    lp.frequency.setValueAtTime(1080, when);

    var atk = Math.min(0.06, dur * 0.25);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(bodyPeak);
    if (useSub && sub && subG) {
      sub.connect(subG);
      subG.connect(bodyPeak);
    }
    bodyPeak.connect(lp);
    lp.connect(g);
    routeToMusicBus(g, 0.28, true);

    osc.start(when);
    osc.stop(end + 0.03);
    trackSongNode(osc, end + 0.05);
    if (useSub && sub) {
      sub.start(when);
      sub.stop(end + 0.03);
      trackSongNode(sub, end + 0.05);
    }

    /* Gentle 18ms rosin bow noise attack */
    if (noiseBuffer) {
      var rosin = audioCtx.createBufferSource();
      rosin.buffer = noiseBuffer;
      var rBp = audioCtx.createBiquadFilter();
      rBp.type = 'bandpass';
      rBp.frequency.setValueAtTime(2400, when);
      rBp.Q.value = 1.8;
      var rG = audioCtx.createGain();
      rG.gain.setValueAtTime(0.0001, when);
      rG.gain.linearRampToValueAtTime(vol * 0.14, when + 0.006);
      rG.gain.exponentialRampToValueAtTime(0.0001, when + 0.02);

      rosin.connect(rBp);
      rBp.connect(rG);
      routeToMusicBus(rG, 0.28, true);
      rosin.start(when, Math.random() * 0.3, 0.025);
      trackSongNode(rosin, when + 0.035);
    }
  }

  /* Sparkling Music Box: alternating ±0.32 stereo pan + warm reverb */
  function synthMusicBox(when, freq, dur, vol) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    var g2 = audioCtx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.756, when);
    g2.gain.value = 0.14;

    var end = when + Math.max(0.28, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);

    var pan = 0.32 * musicBoxPanSign;
    musicBoxPanSign = -musicBoxPanSign;
    routeToMusicBus(g, pan, true);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(end + 0.03);
    osc2.stop(end + 0.03);
    trackSongNode(osc1, end + 0.05);
    trackSongNode(osc2, end + 0.05);
  }

  /* Punchy Neon Breakbeat Synth: panned +0.18 */
  function synthNeoSynth(when, freq, dur, vol) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(freq, when);
    osc2.detune.value = 8;

    lp.type = 'lowpass';
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(2800, when);
    lp.frequency.exponentialRampToValueAtTime(700, when + Math.max(0.12, dur));

    var end = when + Math.max(0.12, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    routeToMusicBus(g, 0.18, false);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(end + 0.03);
    osc2.stop(end + 0.03);
    trackSongNode(osc1, end + 0.05);
    trackSongNode(osc2, end + 0.05);
  }

  /* Lush Dawn Symphony Strings: 3 detuned voices (-9/0/+11c) + true ADSR sustain + opening LP 850->2200Hz + pan ±0.42 + reverb */
  function synthSymphony(when, freq, dur, vol) {
    var osc1 = audioCtx.createOscillator();
    var osc2 = audioCtx.createOscillator();
    var osc3 = audioCtx.createOscillator();
    var lp = audioCtx.createBiquadFilter();
    var g = audioCtx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, when);
    osc1.detune.value = -9;

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, when);
    osc2.detune.value = 0;

    osc3.type = 'sawtooth';
    osc3.frequency.setValueAtTime(freq, when);
    osc3.detune.value = 11;

    var gMix1 = audioCtx.createGain();
    var gMix2 = audioCtx.createGain();
    var gMix3 = audioCtx.createGain();
    gMix1.gain.value = 0.34;
    gMix2.gain.value = 0.42;
    gMix3.gain.value = 0.34;

    var safeDur = Math.max(0.45, dur);
    var end = when + safeDur;

    /* Opening warm lowpass sweep 850Hz -> 2200Hz */
    lp.type = 'lowpass';
    lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(850, when);
    lp.frequency.exponentialRampToValueAtTime(2200, when + Math.min(safeDur * 0.55, 0.72));

    /* True ADSR envelope with expressive sustain */
    var atkEnd = when + Math.min(0.14, safeDur * 0.28);
    var decEnd = Math.min(end - 0.16, atkEnd + 0.18);
    var relStart = Math.max(decEnd, end - 0.22);
    var sustainLevel = Math.max(0.0002, vol * 0.74);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, atkEnd);
    g.gain.linearRampToValueAtTime(sustainLevel, decEnd);
    g.gain.setValueAtTime(sustainLevel, relStart);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    osc1.connect(gMix1);
    osc2.connect(gMix2);
    osc3.connect(gMix3);
    gMix1.connect(lp);
    gMix2.connect(lp);
    gMix3.connect(lp);
    lp.connect(g);

    var pan = 0.42 * symphonyPanSign;
    symphonyPanSign = -symphonyPanSign;
    routeToMusicBus(g, pan, true);

    osc1.start(when);
    osc2.start(when);
    osc3.start(when);
    osc1.stop(end + 0.04);
    osc2.stop(end + 0.04);
    osc3.stop(end + 0.04);
    trackSongNode(osc1, end + 0.06);
    trackSongNode(osc2, end + 0.06);
    trackSongNode(osc3, end + 0.06);
  }

  /* Signature ECG Monitor Counting Cue (1-2-3-4-5-6) routed strictly to centered cueBus */
  function synthEcgCue(when, freq, accent, vol) {
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2, when);

    var tail = accent ? 0.095 : 0.065;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + tail);

    osc.connect(g);
    routeToCueBus(g);
    osc.start(when);
    osc.stop(when + tail + 0.02);
    trackSongNode(osc, when + tail + 0.04);
  }

  function synthEcgPrep(when, freq, vol) {
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.5, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
    osc.connect(g);
    routeToCueBus(g);
    osc.start(when);
    osc.stop(when + 0.09);
    trackSongNode(osc, when + 0.11);
  }

  /* Beat-7 guide chime lowered one octave (freq * 1.0) so Act 5 isn't shrill */
  function synthSevenGuide(when, freq, vol) {
    var osc = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
    osc.connect(g);
    routeToCueBus(g);
    osc.start(when);
    osc.stop(when + 0.14);
    trackSongNode(osc, when + 0.16);
  }

  /* ==================== IMMEDIATE PLAYER FEEDBACK SFX ==================== */
  var PENTATONIC_MAJOR = [0, 2, 4, 7, 9, 12, 14, 16];
  var PENTATONIC_MINOR = [0, 3, 5, 7, 10, 12, 15, 17];

  function playPerfectSfx(combo, keyRootMidi, isMinor, overdriveTier) {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;
    var scale = isMinor ? PENTATONIC_MINOR : PENTATONIC_MAJOR;
    var rootMidi = (typeof keyRootMidi === 'number' && isFinite(keyRootMidi)) ? keyRootMidi : 60;
    var stepIdx = Math.min(scale.length - 1, Math.floor(Math.max(0, (combo || 1) - 1) / 2));
    var baseMidi = rootMidi + scale[stepIdx];
    var odTier = Number(overdriveTier) || 0;

    /* Crisp electric defibrillator snap with 2.5ms anti-click attack ramp */
    var snap = ctx.createOscillator();
    var sG = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(odTier >= 2 ? 1850 : 1600, now);
    snap.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    sG.gain.setValueAtTime(0.0001, now);
    sG.gain.linearRampToValueAtTime(0.32, now + 0.0025);
    sG.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    snap.connect(sG);
    sG.connect(sfxGain);
    snap.start(now);
    snap.stop(now + 0.05);

    /* Key-aware harmonious root + fifth + octave (+ Overdrive harmonic shimmer bells!) */
    var intervals = odTier >= 2 ? [0, 7, 12, 19, 24] : (odTier >= 1 ? [0, 7, 12, 19] : [0, 7, 12]);
    var voiceGains = odTier >= 2 ? [0.16, 0.13, 0.15, 0.10, 0.08] : (odTier >= 1 ? [0.16, 0.13, 0.15, 0.10] : [0.17, 0.14, 0.16]);
    var i;
    for (i = 0; i < intervals.length; i++) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var t0 = now + i * 0.008;
      o.type = (i === 0) ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(midiToFreq(baseMidi + intervals[i]), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(voiceGains[i], t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (i >= 3 ? 0.42 : 0.34));
      o.connect(g);
      g.connect(sfxGain);
      o.start(t0);
      o.stop(now + 0.45);
    }
  }

  function playOverdriveSurge(tier, keyRootMidi) {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;
    var root = (typeof keyRootMidi === 'number' && isFinite(keyRootMidi)) ? keyRootMidi : 60;
    var notes = tier >= 2 ? [0, 7, 12, 16, 19] : [0, 7, 12, 16];
    var i;
    for (i = 0; i < notes.length; i++) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var t0 = now + i * 0.032;
      o.type = (i % 2 === 0) ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(midiToFreq(root + notes[i]), t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      o.connect(g);
      g.connect(sfxGain);
      o.start(t0);
      o.stop(t0 + 0.32);
    }
  }

  /* Key-aware OK feedback: diatonic 5th (early) or 4th (late) */
  function playOkSfx(isEarly, keyRootMidi) {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;
    var rootMidi = (typeof keyRootMidi === 'number' && isFinite(keyRootMidi)) ? keyRootMidi : 60;
    var noteMidi = rootMidi + (isEarly ? 7 : 5);
    var f = midiToFreq(noteMidi);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, now);
    o.frequency.linearRampToValueAtTime(f * (isEarly ? 1.04 : 0.98), now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    o.connect(g);
    g.connect(sfxGain);
    o.start(now);
    o.stop(now + 0.19);
  }

  /* Arrhythmia warning tone + 220ms 680Hz musicFilter dip ("skipped heartbeat" feel) */
  function playMissSfx() {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;

    /* Dip musicFilter to 680Hz for 220ms while keeping cueBus clear */
    if (musicFilter) {
      var restoreHz = blackoutSoftenActive ? FILTER_BLACKOUT_HZ : FILTER_OPEN_HZ;
      missDipEndTime = now + 0.245;
      try {
        musicFilter.frequency.cancelScheduledValues(now);
        musicFilter.frequency.setValueAtTime(Math.max(200, musicFilter.frequency.value || restoreHz), now);
        musicFilter.frequency.exponentialRampToValueAtTime(FILTER_MISS_HZ, now + 0.025);
        musicFilter.frequency.setValueAtTime(FILTER_MISS_HZ, now + 0.14);
        musicFilter.frequency.exponentialRampToValueAtTime(restoreHz, now + 0.245);
      } catch (eDip) {}
    }

    /* Low heart-monitor arrhythmia warning tone */
    var o = ctx.createOscillator();
    var lp = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(145, now);
    o.frequency.linearRampToValueAtTime(98, now + 0.18);
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    o.connect(lp);
    lp.connect(g);
    g.connect(sfxGain);
    o.start(now);
    o.stop(now + 0.26);
  }

  /* Brief 380ms ECG flatline tone staggered +60ms so fatal miss SFX never collides at t=0 */
  function playFlatlineSfx() {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var startAt = ctx.currentTime + 0.06;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(860, startAt);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(0.16, startAt + 0.012);
    g.gain.setValueAtTime(0.16, startAt + 0.30);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.40);
    o.connect(g);
    g.connect(sfxGain);
    o.start(startAt);
    o.stop(startAt + 0.42);
  }

  function playTapNeutralSfx() {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(340, now);
    o.frequency.exponentialRampToValueAtTime(220, now + 0.032);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.044);
    o.connect(g);
    g.connect(sfxGain);
    o.start(now);
    o.stop(now + 0.052);
  }

  function triggerUiClickTone(ctx) {
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(760, now);
    o.frequency.exponentialRampToValueAtTime(1040, now + 0.025);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    o.connect(g);
    g.connect(sfxGain);
    o.start(now);
    o.stop(now + 0.058);
  }

  function playUiClick() {
    if (muted) return;
    hasUnlockedOnce = true;
    var ctx = ensureContext();
    if (!ctx || !sfxGain) return;
    if (ctx.state !== 'running') {
      if (typeof ctx.resume === 'function') {
        try {
          var p = ctx.resume();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              if (!muted && audioCtx && audioCtx.state === 'running' && sfxGain) {
                triggerUiClickTone(audioCtx);
              }
            }, function () {});
          }
        } catch (e) {}
      }
      return;
    }
    triggerUiClickTone(ctx);
  }

  /* Key-aware tonic arpeggio clear jingle (Act 5 resolves gloriously in A Major!) */
  function playActClearJingle(passed, keyRootMidi, isMinor) {
    if (muted) return;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    var now = ctx.currentTime;
    var rootMidi = (typeof keyRootMidi === 'number' && isFinite(keyRootMidi)) ? keyRootMidi : 60;
    var intervals = passed
      ? (isMinor ? [0, 3, 7, 12] : [0, 4, 7, 12])
      : (isMinor ? [-5, -7, -9] : [-5, -8, -12]);
    var i;
    for (i = 0; i < intervals.length; i++) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var t = now + i * 0.095;
      o.type = passed ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(midiToFreq(rootMidi + intervals[i]), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
      o.connect(g);
      g.connect(sfxGain);
      o.start(t);
      o.stop(t + 0.48);
    }
  }

  /* ==================== DAWN ENDING THEMES & MUSIC BOX MOTIF CHIMES ==================== */
  function stopEndingTheme() {
    var oldG = endingGain;
    var oldNodes = activeEndingNodes;
    endingGain = null;
    activeEndingNodes = [];
    if (audioCtx && oldG) {
      var now = audioCtx.currentTime;
      try {
        var curVal = oldG.gain.value;
        if (!isFinite(curVal) || curVal < 0.0001) curVal = 0.0001;
        oldG.gain.cancelScheduledValues(now);
        oldG.gain.setValueAtTime(curVal, now);
        oldG.gain.linearRampToValueAtTime(0.0001, now + 0.03);
      } catch (e) {}
      var stopAt = now + 0.035;
      var i;
      for (i = 0; i < oldNodes.length; i++) {
        try { oldNodes[i].stop(stopAt); } catch (e2) {}
      }
      global.setTimeout(function () {
        var j;
        for (j = 0; j < oldNodes.length; j++) {
          try { oldNodes[j].disconnect(); } catch (e3) {}
        }
        try { oldG.disconnect(); } catch (e4) {}
      }, 60);
    } else {
      var k;
      for (k = 0; k < oldNodes.length; k++) {
        try { oldNodes[k].stop(0); } catch (e5) {}
        try { oldNodes[k].disconnect(); } catch (e6) {}
      }
      if (oldG) { try { oldG.disconnect(); } catch (e7) {} }
    }
  }

  function spawnEndingSymphonyNote(ctx, dest, when, freq, dur, vol) {
    var osc1 = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var osc3 = ctx.createOscillator();
    var lp = ctx.createBiquadFilter();
    var g = ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, when);
    osc1.detune.value = -9;
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, when);
    osc3.type = 'sawtooth';
    osc3.frequency.setValueAtTime(freq, when);
    osc3.detune.value = 11;
    var m1 = ctx.createGain();
    var m2 = ctx.createGain();
    var m3 = ctx.createGain();
    m1.gain.value = 0.34;
    m2.gain.value = 0.42;
    m3.gain.value = 0.34;
    var end = when + Math.max(0.6, dur);
    lp.type = 'lowpass';
    lp.Q.value = 1.0;
    lp.frequency.setValueAtTime(850, when);
    lp.frequency.exponentialRampToValueAtTime(2200, when + Math.min(dur * 0.55, 0.9));
    var sustainLevel = Math.max(0.0002, vol * 0.78);
    var decEnd = Math.min(end - 0.36, when + 0.42);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.16);
    if (decEnd > when + 0.16) {
      g.gain.linearRampToValueAtTime(sustainLevel, decEnd);
    }
    g.gain.setValueAtTime(sustainLevel, Math.max(decEnd, end - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    osc1.connect(m1); m1.connect(lp);
    osc2.connect(m2); m2.connect(lp);
    osc3.connect(m3); m3.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc1.start(when); osc2.start(when); osc3.start(when);
    osc1.stop(end + 0.04); osc2.stop(end + 0.04); osc3.stop(end + 0.04);
    if (dest === endingGain) {
      activeEndingNodes.push(osc1, osc2, osc3);
    }
  }

  function spawnEndingBoxNote(ctx, dest, when, freq, dur, vol) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g = ctx.createGain();
    var g2 = ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, when);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.756, when);
    g2.gain.value = 0.14;
    var end = when + Math.max(0.35, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(dest);
    o1.start(when); o2.start(when);
    o1.stop(end + 0.03); o2.stop(end + 0.03);
    if (dest === endingGain) {
      activeEndingNodes.push(o1, o2);
    }
  }

  function spawnEndingEpianoNote(ctx, dest, when, freq, dur, vol) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g2 = ctx.createGain();
    var lp = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, when);
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 2, when);
    o2.detune.value = 4;
    g2.gain.value = 0.2;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, when);
    lp.frequency.exponentialRampToValueAtTime(850, when + Math.min(dur, 1.1));
    var end = when + Math.max(0.25, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o1.connect(lp);
    o2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(dest);
    o1.start(when); o2.start(when);
    o1.stop(end + 0.03); o2.stop(end + 0.03);
    if (dest === endingGain) {
      activeEndingNodes.push(o1, o2);
    }
  }

  function spawnEndingCelloNote(ctx, dest, when, freq, dur, vol, withSub) {
    var o = ctx.createOscillator();
    var body = ctx.createBiquadFilter();
    var lp = ctx.createBiquadFilter();
    var g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, when);
    body.type = 'peaking';
    body.frequency.setValueAtTime(260, when);
    body.Q.value = 1.6;
    body.gain.setValueAtTime(4.5, when);
    lp.type = 'lowpass';
    lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(1020, when);
    var end = when + Math.max(0.3, dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(body);
    if (withSub) {
      var sub = ctx.createOscillator();
      var sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, when);
      sg.gain.value = 0.3;
      sub.connect(sg);
      sg.connect(body);
      sub.start(when);
      sub.stop(end + 0.03);
      if (dest === endingGain) {
        activeEndingNodes.push(sub);
      }
    }
    body.connect(lp);
    lp.connect(g);
    g.connect(dest);
    o.start(when);
    o.stop(end + 0.03);
    if (dest === endingGain) {
      activeEndingNodes.push(o);
    }
  }

  function spawnEndingHeartbeat(ctx, dest, when, vol) {
    var thumps = [[0, 96, 44, vol], [0.22, 82, 40, vol * 0.78]];
    var i;
    for (i = 0; i < thumps.length; i++) {
      var t0 = when + thumps[i][0];
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(thumps[i][1], t0);
      o.frequency.exponentialRampToValueAtTime(thumps[i][2], t0 + 0.12);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(thumps[i][3], t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      o.connect(g);
      g.connect(dest);
      o.start(t0);
      o.stop(t0 + 0.2);
      activeEndingNodes.push(o);
    }
  }

  function playEndingTheme(endingId) {
    if (muted) return;
    hasUnlockedOnce = true;
    var ctx = ensureContext();
    if (!ctx || ctx.state !== 'running' || !sfxGain) return;
    stopEndingTheme();

    var now = ctx.currentTime + 0.03;
    var eGain = ctx.createGain();
    eGain.gain.setValueAtTime(0.92, now);
    eGain.connect(sfxGain);
    endingGain = eGain;

    var i;
    if (endingId === 'true') {
      /* Radiant A-major dawn symphony swell + sparkling music box sunrise arpeggio */
      var aPad = [57, 61, 64, 69, 73];
      for (i = 0; i < aPad.length; i++) {
        spawnEndingSymphonyNote(ctx, eGain, now + i * 0.04, midiToFreq(aPad[i]), 2.5, 0.11);
      }
      var arp = [69, 73, 76, 80, 81, 85, 88];
      for (i = 0; i < arp.length; i++) {
        spawnEndingBoxNote(ctx, eGain, now + 0.12 + i * 0.145, midiToFreq(arp[i]), 1.15, 0.15);
      }
    } else if (endingId === 'warm') {
      /* Warm Fmaj7 -> G6 -> Cmaj9 Rhodes E-Piano dawn shift-change cadence */
      var prog = [
        { t: 0.0, midis: [53, 57, 60, 64], dur: 0.72 },
        { t: 0.56, midis: [55, 59, 62, 64], dur: 0.72 },
        { t: 1.14, midis: [48, 55, 59, 62, 64], dur: 1.65 }
      ];
      var pIdx;
      for (pIdx = 0; pIdx < prog.length; pIdx++) {
        var ch = prog[pIdx];
        for (i = 0; i < ch.midis.length; i++) {
          spawnEndingEpianoNote(ctx, eGain, now + ch.t + i * 0.025, midiToFreq(ch.midis[i]), ch.dur, 0.11);
        }
      }
      spawnEndingEpianoNote(ctx, eGain, now + 1.32, midiToFreq(76), 0.75, 0.14);
      spawnEndingEpianoNote(ctx, eGain, now + 1.62, midiToFreq(79), 1.15, 0.14);
    } else {
      /* Resilient steady heartbeat + warm cello solo resolve into open D-major dawn */
      spawnEndingHeartbeat(ctx, eGain, now, 0.28);
      spawnEndingHeartbeat(ctx, eGain, now + 0.88, 0.24);
      var phrase = [
        { t: 0.14, m: 50, d: 0.52 },
        { t: 0.56, m: 53, d: 0.48 },
        { t: 0.96, m: 57, d: 0.52 },
        { t: 1.38, m: 62, d: 1.45 }
      ];
      for (i = 0; i < phrase.length; i++) {
        spawnEndingCelloNote(ctx, eGain, now + phrase[i].t, midiToFreq(phrase[i].m), phrase[i].d, 0.16, true);
      }
      spawnEndingCelloNote(ctx, eGain, now + 1.38, midiToFreq(50), 1.45, 0.10, false);
      spawnEndingCelloNote(ctx, eGain, now + 1.38, midiToFreq(57), 1.45, 0.09, false);
      spawnEndingCelloNote(ctx, eGain, now + 1.38, midiToFreq(66), 1.45, 0.09, false);
    }
  }

  function triggerActPreviewMotif(ctx, actIndex, isMystery) {
    if (!sfxGain) return;
    var now = ctx.currentTime;
    var idx = (typeof actIndex === 'number' && isFinite(actIndex)) ? actIndex : 0;

    if (idx === 0) {
      /* Chen Shu: 2-note warm Rhodes E-Piano (F4 -> A4) */
      spawnEndingEpianoNote(ctx, sfxGain, now, midiToFreq(65), 0.24, 0.15);
      spawnEndingEpianoNote(ctx, sfxGain, now + 0.11, midiToFreq(69), 0.34, 0.16);
    } else if (idx === 1) {
      /* Lin Xiaoman: 2-note expressive Cello (D4 -> A4) */
      spawnEndingCelloNote(ctx, sfxGain, now, midiToFreq(62), 0.24, 0.15, true);
      spawnEndingCelloNote(ctx, sfxGain, now + 0.12, midiToFreq(69), 0.36, 0.16, true);
    } else if (idx === 2) {
      /* Grandpa Gu: 2-note sparkling Music Box (E5 -> G5) */
      spawnEndingBoxNote(ctx, sfxGain, now, midiToFreq(76), 0.3, 0.16);
      spawnEndingBoxNote(ctx, sfxGain, now + 0.12, midiToFreq(79), 0.42, 0.17);
    } else if (idx === 3) {
      /* A-Zhe: 2-note punchy Neon Synth (E4 -> B4) */
      var notes3 = [64, 71];
      var k;
      for (k = 0; k < notes3.length; k++) {
        var t0 = now + k * 0.10;
        var o = ctx.createOscillator();
        var lp = ctx.createBiquadFilter();
        var g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(midiToFreq(notes3[k]), t0);
        lp.type = 'lowpass';
        lp.Q.value = 2.2;
        lp.frequency.setValueAtTime(2400, t0);
        lp.frequency.exponentialRampToValueAtTime(680, t0 + 0.22);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
        o.connect(lp);
        lp.connect(g);
        g.connect(sfxGain);
        o.start(t0);
        o.stop(t0 + 0.26);
      }
    } else if (isMystery) {
      /* Locked Act 5 mystery shimmer: warm open fifth (G4 -> D5) */
      spawnEndingBoxNote(ctx, sfxGain, now, midiToFreq(67), 0.36, 0.13);
      spawnEndingBoxNote(ctx, sfxGain, now + 0.14, midiToFreq(74), 0.48, 0.14);
    } else {
      /* Revealed Act 5 dawn ensemble motif: radiant A4 -> E5 */
      spawnEndingBoxNote(ctx, sfxGain, now, midiToFreq(69), 0.34, 0.15);
      spawnEndingBoxNote(ctx, sfxGain, now + 0.12, midiToFreq(76), 0.48, 0.16);
      spawnEndingEpianoNote(ctx, sfxGain, now + 0.12, midiToFreq(61), 0.44, 0.11);
    }
  }

  function playActPreviewChime(actIndex, isMystery) {
    if (muted) return;
    hasUnlockedOnce = true;
    var ctx = ensureContext();
    if (!ctx || !sfxGain) return;
    if (ctx.state !== 'running') {
      if (typeof ctx.resume === 'function') {
        try {
          var p = ctx.resume();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              if (!muted && audioCtx && audioCtx.state === 'running' && sfxGain) {
                triggerActPreviewMotif(audioCtx, actIndex, !!isMystery);
              }
            }, function () {});
          }
        } catch (e) {}
      }
      return;
    }
    triggerActPreviewMotif(ctx, actIndex, !!isMystery);
  }

  if (typeof global !== 'undefined' && global.addEventListener) {
    global.addEventListener('blur', suspendForBackground);
    global.addEventListener('focus', function () {
      if (!isRunning || isPaused) {
        resumeFromBackground();
      }
    });
  }

  global.BeatSevenAudio = {
    unlockAudio: unlockAudio,
    suspendNow: suspendNow,
    suspendForBackground: suspendForBackground,
    resumeFromBackground: resumeFromBackground,
    startSong: startSong,
    stopSong: stopSong,
    pauseSong: pauseSong,
    resumeSong: resumeSong,
    updateSchedule: updateSchedule,
    getSongTime: getSongTime,
    getClockMode: getClockMode,
    isRunning: isContextRunning,
    isAudioEngineRunning: isAudioEngineRunning,
    setMuted: setMuted,
    isMuted: isMuted,
    setOffsetMs: setOffsetMs,
    getOffsetMs: getOffsetMs,
    setBlackoutSoftening: setBlackoutSoftening,
    playPerfectSfx: playPerfectSfx,
    playOverdriveSurge: playOverdriveSurge,
    playOkSfx: playOkSfx,
    playMissSfx: playMissSfx,
    playFlatlineSfx: playFlatlineSfx,
    playTapNeutralSfx: playTapNeutralSfx,
    playUiClick: playUiClick,
    playActClearJingle: playActClearJingle,
    playEndingTheme: playEndingTheme,
    stopEndingTheme: stopEndingTheme,
    playActPreviewChime: playActPreviewChime
  };
})(window);

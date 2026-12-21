(function (global) {
  'use strict';

  function createRatAudio() {
    var ctx = null;
    var masterComp = null;
    var masterGain = null;
    var sfxBus = null;
    var musicBus = null;
    var noiseBuffer = null;

    var muted = false;
    var musicActive = false;
    var bgSuspended = false;
    var franticMode = false;

    var schedulerId = 0;
    var nextNoteTime = 0;
    var stepIndex = 0;

    var throttleMap = Object.create(null);

    // 慵懒潜行爵士低音线（从从容容）与急促追击低音线（连滚带爬）
    var CALM_BASS = [110, 0, 130.81, 0, 146.83, 0, 130.81, 116.54, 110, 0, 98, 0, 110, 130.81, 146.83, 0];
    var FRANTIC_BASS = [146.83, 146.83, 174.61, 146.83, 196.0, 174.61, 164.81, 146.83, 130.81, 130.81, 164.81, 196.0, 220.0, 196.0, 174.61, 164.81];
    var CALM_PLUCK = [0, 0, 440, 0, 0, 523.25, 0, 0, 0, 0, 392, 0, 0, 493.88, 0, 0];
    var FRANTIC_LEAD = [587.33, 0, 659.25, 587.33, 698.46, 0, 659.25, 523.25, 587.33, 0, 783.99, 698.46, 659.25, 587.33, 523.25, 493.88];

    function ensureContext() {
      if (ctx) return ctx;
      var Ctor = global.AudioContext || global.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();

      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.82;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.92;

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.42;

      sfxBus.connect(masterComp);
      musicBus.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 预烘焙 1.2 秒白噪缓冲（零每帧分配）
      var len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = noiseBuffer.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
      }
      return ctx;
    }

    function allowThrottled(key, minGapMs) {
      var now = performance.now();
      var prev = throttleMap[key] || 0;
      if (now - prev < minGapMs) return false;
      throttleMap[key] = now;
      return true;
    }

    function scheduleTone(bus, type, freqStart, freqEnd, startTime, dur, vol, filterFreq) {
      if (!ctx) return;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + dur);
      }

      gain.gain.setValueAtTime(0.0005, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.012, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);

      if (filterFreq) {
        var flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(filterFreq, startTime);
        osc.connect(flt);
        flt.connect(gain);
        gain.connect(bus);
        osc.onended = function () {
          osc.disconnect();
          flt.disconnect();
          gain.disconnect();
        };
      } else {
        osc.connect(gain);
        gain.connect(bus);
        osc.onended = function () {
          osc.disconnect();
          gain.disconnect();
        };
      }
      osc.start(startTime);
      osc.stop(startTime + dur + 0.015);
    }

    function scheduleNoise(bus, startTime, dur, vol, filterType, freq, q) {
      if (!ctx || !noiseBuffer) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      var flt = ctx.createBiquadFilter();
      flt.type = filterType || 'bandpass';
      flt.frequency.setValueAtTime(freq || 1400, startTime);
      flt.Q.value = q || 2.0;

      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0005, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);

      src.connect(flt);
      flt.connect(gain);
      gain.connect(bus);

      var offset = Math.random() * 0.5;
      src.start(startTime, offset, dur + 0.01);
      src.onended = function () {
        src.disconnect();
        flt.disconnect();
        gain.disconnect();
      };
    }

    function scheduleMusicStep(t, idx) {
      var step = idx % 16;
      if (!franticMode) {
        var bFreq = CALM_BASS[step];
        if (bFreq > 0) {
          scheduleTone(musicBus, 'triangle', bFreq, bFreq * 0.99, t, 0.22, 0.26, 480);
        }
        if (step % 4 === 2) {
          scheduleNoise(musicBus, t, 0.045, 0.07, 'highpass', 5200, 1.0);
        }
        var pFreq = CALM_PLUCK[step];
        if (pFreq > 0) {
          scheduleTone(musicBus, 'sine', pFreq, pFreq * 1.004, t, 0.14, 0.09, 1800);
        }
      } else {
        var fBass = FRANTIC_BASS[step];
        scheduleTone(musicBus, 'sawtooth', fBass, fBass * 0.97, t, 0.11, 0.18, 720);
        if (step % 4 === 0) {
          scheduleTone(musicBus, 'sine', 135, 42, t, 0.11, 0.34, 0);
        }
        if (step % 2 === 1) {
          scheduleNoise(musicBus, t, 0.035, 0.10, 'highpass', 6000, 1.2);
        }
        if (step % 4 === 2) {
          scheduleNoise(musicBus, t, 0.07, 0.14, 'bandpass', 1800, 1.4);
        }
        var lead = FRANTIC_LEAD[step];
        if (lead > 0) {
          scheduleTone(musicBus, 'square', lead, lead, t, 0.085, 0.075, 1600);
        }
      }
    }

    function runScheduler() {
      if (!ctx || muted || !musicActive || bgSuspended || ctx.state !== 'running') return;
      var lookahead = 0.11;
      var stepDur = franticMode ? (60 / 150 / 2) : (60 / 98 / 2);
      if (nextNoteTime < ctx.currentTime - 0.15) {
        nextNoteTime = ctx.currentTime + 0.03;
      }
      while (nextNoteTime < ctx.currentTime + lookahead) {
        scheduleMusicStep(nextNoteTime, stepIndex);
        nextNoteTime += stepDur;
        stepIndex = (stepIndex + 1) % 64;
      }
    }

    function stopScheduler() {
      if (schedulerId) {
        clearInterval(schedulerId);
        schedulerId = 0;
      }
    }

    function startScheduler() {
      if (schedulerId || muted || !musicActive || bgSuspended) return;
      var c = ensureContext();
      if (!c) return;
      nextNoteTime = c.currentTime + 0.04;
      schedulerId = setInterval(runScheduler, 25);
    }

    function unlock() {
      var c = ensureContext();
      if (!c) return;
      if (c.state === 'suspended' && !muted && !bgSuspended) {
        c.resume().catch(function () {});
      }
      if (musicActive && !muted && !bgSuspended) {
        startScheduler();
      }
    }

    function startMusic(frantic) {
      musicActive = true;
      franticMode = !!frantic;
      if (!muted && !bgSuspended) {
        unlock();
        startScheduler();
      }
    }

    function setFrantic(frantic) {
      franticMode = !!frantic;
    }

    function stopMusic() {
      musicActive = false;
      stopScheduler();
    }

    function suspend() {
      bgSuspended = true;
      stopScheduler();
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(function () {});
      }
    }

    function resume() {
      bgSuspended = false;
      if (muted) return;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      if (musicActive) {
        startScheduler();
      }
    }

    function setMuted(nextMuted) {
      muted = !!nextMuted;
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.82, ctx.currentTime, 0.015);
      }
      if (muted) {
        stopScheduler();
        if (ctx && ctx.state === 'running') {
          ctx.suspend().catch(function () {});
        }
      } else if (!bgSuspended) {
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(function () {});
        }
        if (musicActive) startScheduler();
      }
      return muted;
    }

    function readySfx() {
      if (muted || bgSuspended) return null;
      var c = ensureContext();
      if (!c) return null;
      if (c.state === 'suspended') {
        c.resume().catch(function () {});
      }
      return c;
    }

    function playStep(frantic) {
      if (!allowThrottled('step', frantic ? 135 : 270)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var jit = 0.94 + Math.random() * 0.12;
      if (frantic) {
        scheduleNoise(sfxBus, t, 0.032, 0.14, 'bandpass', 1750 * jit, 2.2);
        scheduleTone(sfxBus, 'triangle', 340 * jit, 210 * jit, t, 0.038, 0.09, 0);
      } else {
        scheduleNoise(sfxBus, t, 0.025, 0.07, 'lowpass', 950 * jit, 1.0);
      }
    }

    function playSearchTick(stepNum) {
      if (!allowThrottled('search', 55)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var pitch = 380 * Math.pow(1.12, Math.min(stepNum, 10));
      scheduleTone(sfxBus, 'triangle', pitch, pitch * 1.08, t, 0.055, 0.18, 0);
      scheduleNoise(sfxBus, t, 0.02, 0.08, 'bandpass', 2400, 3.0);
    }

    function playLootReveal(rarity) {
      if (!allowThrottled('reveal', 45)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      if (rarity === 'red') {
        // 大红爆金钟鸣 + 上升金闪琶音
        var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var i = 0; i < notes.length; i++) {
          scheduleTone(sfxBus, 'triangle', notes[i], notes[i] * 1.005, t + i * 0.055, 0.42, 0.24, 3400);
        }
        scheduleTone(sfxBus, 'sawtooth', 261.63, 261.63, t, 0.55, 0.18, 1200);
        scheduleNoise(sfxBus, t, 0.04, 0.16, 'highpass', 3600, 1.5);
      } else if (rarity === 'epic') {
        scheduleTone(sfxBus, 'triangle', 493.88, 493.88, t, 0.18, 0.18, 2200);
        scheduleTone(sfxBus, 'triangle', 739.99, 739.99, t + 0.06, 0.24, 0.20, 2600);
      } else if (rarity === 'rare') {
        scheduleTone(sfxBus, 'sine', 523.25, 659.25, t, 0.14, 0.18, 0);
      } else {
        scheduleNoise(sfxBus, t, 0.06, 0.14, 'bandpass', 1200, 1.8);
      }
    }

    function playPackPlace(synergyDelta) {
      if (!allowThrottled('place', 35)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'triangle', 260, 180, t, 0.06, 0.22, 0);
      if (synergyDelta > 0) {
        scheduleTone(sfxBus, 'sine', 659.25, 880, t + 0.04, 0.16, 0.20, 0);
        scheduleTone(sfxBus, 'sine', 987.77, 1174.66, t + 0.10, 0.20, 0.16, 0);
      } else if (synergyDelta < 0) {
        scheduleTone(sfxBus, 'sawtooth', 220, 155, t + 0.04, 0.18, 0.14, 650);
      }
    }

    function playPackDrop() {
      if (!allowThrottled('drop', 40)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'sine', 340, 150, t, 0.12, 0.16, 0);
    }

    function playBaitThrow() {
      if (!allowThrottled('bait', 120)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'sine', 280, 660, t, 0.12, 0.22, 0);
      scheduleTone(sfxBus, 'triangle', 520, 310, t + 0.12, 0.16, 0.18, 0);
      scheduleNoise(sfxBus, t + 0.11, 0.09, 0.12, 'bandpass', 1600, 2.0);
    }

    function playGuardAlert() {
      if (!allowThrottled('alert', 220)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'sawtooth', 440, 622.25, t, 0.11, 0.22, 1600);
      scheduleTone(sfxBus, 'sawtooth', 622.25, 587.33, t + 0.11, 0.18, 0.20, 1600);
    }

    function playGracefulDodge() {
      if (!allowThrottled('dodge', 260)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var arp = [587.33, 739.99, 880, 1174.66];
      for (var i = 0; i < arp.length; i++) {
        scheduleTone(sfxBus, 'sine', arp[i], arp[i] * 1.01, t + i * 0.038, 0.18, 0.18, 0);
      }
    }

    function playHit() {
      if (!allowThrottled('hit', 180)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'sawtooth', 180, 58, t, 0.24, 0.34, 650);
      scheduleNoise(sfxBus, t, 0.14, 0.24, 'lowpass', 1100, 1.0);
    }

    function playExtractTick(progress) {
      if (!allowThrottled('exTick', 240)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var f = 320 + progress * 440;
      scheduleTone(sfxBus, 'triangle', f, f * 1.04, t, 0.09, 0.18, 0);
    }

    function playExtractSuccess(highRisk) {
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var notes = highRisk ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [440, 554.37, 659.25, 880];
      for (var i = 0; i < notes.length; i++) {
        scheduleTone(sfxBus, 'triangle', notes[i], notes[i], t + i * 0.065, 0.42, 0.24, 3200);
      }
    }

    function playBusted() {
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var notes = [311.13, 293.66, 277.18, 220];
      for (var i = 0; i < notes.length; i++) {
        scheduleTone(sfxBus, 'sawtooth', notes[i], notes[i] * 0.94, t + i * 0.14, 0.22, 0.20, 750);
      }
    }

    function playUiClick() {
      if (!allowThrottled('ui', 30)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      scheduleTone(sfxBus, 'triangle', 520, 420, t, 0.04, 0.14, 0);
    }

    return {
      unlock: unlock,
      startMusic: startMusic,
      setFrantic: setFrantic,
      stopMusic: stopMusic,
      suspend: suspend,
      resume: resume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      playStep: playStep,
      playSearchTick: playSearchTick,
      playLootReveal: playLootReveal,
      playPackPlace: playPackPlace,
      playPackDrop: playPackDrop,
      playBaitThrow: playBaitThrow,
      playGuardAlert: playGuardAlert,
      playGracefulDodge: playGracefulDodge,
      playHit: playHit,
      playExtractTick: playExtractTick,
      playExtractSuccess: playExtractSuccess,
      playBusted: playBusted,
      playUiClick: playUiClick
    };
  }

  global.RatAudio = createRatAudio();
})(window);

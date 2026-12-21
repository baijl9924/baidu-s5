(function (global) {
  'use strict';

  // 物理建模级纯离线 Web Audio 声音引擎（带 0.42s 立体声空间混响、4小节和弦自适应 BGM、母线压缩防削波）
  function createRatAudio() {
    var ctx = null;
    var masterComp = null;
    var masterGain = null;
    var sfxBus = null;
    var musicBus = null;
    var reverbSend = null;
    var reverbNode = null;
    var noiseBuffer = null;

    var muted = false;
    var musicActive = false;
    var bgSuspended = false;
    var franticMode = false;

    var schedulerId = 0;
    var nextNoteTime = 0;
    var stepIndex = 0;
    var throttleMap = Object.create(null);

    // 4 小节行进潜行爵士（Dm9 -> Gm7 -> Bbmaj7 -> A7）
    var CALM_BASS = [
      146.83, 0, 0, 174.61, 220.00, 0, 196.00, 0,
      196.00, 0, 0, 233.08, 293.66, 0, 261.63, 0,
      233.08, 0, 0, 293.66, 349.23, 0, 329.63, 0,
      220.00, 0, 196.00, 0, 164.81, 0, 138.59, 0
    ];
    var CALM_CHORDS = {
      0: [293.66, 349.23, 440.0, 523.25],
      8: [392.00, 466.16, 587.33, 698.46],
      16: [233.08, 293.66, 349.23, 440.0],
      24: [220.00, 277.18, 329.63, 392.0]
    };

    // 连滚带爬急促放克追击（148 BPM）
    var FRANTIC_BASS = [
      146.83, 0, 146.83, 174.61, 220.0, 0, 196.0, 174.61,
      196.0, 0, 196.0, 220.0, 233.08, 0, 220.0, 196.0,
      174.61, 0, 174.61, 196.0, 220.0, 261.63, 293.66, 0,
      220.0, 220.0, 196.0, 174.61, 164.81, 0, 138.59, 146.83
    ];
    var FRANTIC_STAB = {
      0: [587.33, 698.46, 880.0],
      6: [523.25, 659.25, 783.99],
      8: [587.33, 783.99, 932.33],
      14: [587.33, 698.46, 880.0],
      16: [523.25, 698.46, 880.0],
      22: [587.33, 739.99, 880.0],
      24: [554.37, 659.25, 880.0],
      28: [587.33, 783.99, 1046.5]
    };

    function createReverbIR(c) {
      var dur = 0.42;
      var len = Math.floor(c.sampleRate * dur);
      var ir = c.createBuffer(2, len, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch);
        var lp = 0;
        for (var i = 0; i < len; i++) {
          var decay = Math.pow(1 - i / len, 2.6);
          var w = (Math.random() * 2 - 1) * decay;
          lp = lp * 0.72 + w * 0.28;
          d[i] = lp * 0.55;
        }
      }
      return ir;
    }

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
      masterGain.gain.value = muted ? 0 : 0.86;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.94;

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.44;

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createReverbIR(ctx);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.28;

      sfxBus.connect(masterComp);
      musicBus.connect(masterComp);
      reverbSend.connect(reverbNode);
      reverbNode.connect(masterComp);

      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 预烘焙粉噪缓冲（零每帧分配）
      var len = Math.floor(ctx.sampleRate * 1.4);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = noiseBuffer.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.35));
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

    function playVoice(bus, opts) {
      if (!ctx) return;
      var t = opts.t;
      var dur = opts.dur || 0.15;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = opts.type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(28, opts.f0), t);
      if (opts.f1 && opts.f1 !== opts.f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(28, opts.f1), t + (opts.pitchDur || dur));
      }

      var atk = Math.min(opts.atk || 0.008, dur * 0.35);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(opts.vol || 0.2, t + atk);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      var tailNode = gain;
      var flt = null;
      if (opts.fltFreq) {
        flt = ctx.createBiquadFilter();
        flt.type = opts.fltType || 'lowpass';
        flt.Q.value = opts.fltQ || 1.2;
        flt.frequency.setValueAtTime(opts.fltFreq, t);
        if (opts.fltEnd) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.fltEnd), t + dur);
        }
        osc.connect(flt);
        flt.connect(gain);
      } else {
        osc.connect(gain);
      }
      tailNode.connect(bus);
      if (opts.wet && reverbSend) {
        var sendG = ctx.createGain();
        sendG.gain.value = opts.wet;
        tailNode.connect(sendG);
        sendG.connect(reverbSend);
        osc.onended = function () {
          osc.disconnect();
          if (flt) flt.disconnect();
          gain.disconnect();
          sendG.disconnect();
        };
      } else {
        osc.onended = function () {
          osc.disconnect();
          if (flt) flt.disconnect();
          gain.disconnect();
        };
      }
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    function playNoise(bus, opts) {
      if (!ctx || !noiseBuffer) return;
      var t = opts.t;
      var dur = opts.dur || 0.05;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuffer;

      var flt = ctx.createBiquadFilter();
      flt.type = opts.fltType || 'bandpass';
      flt.frequency.setValueAtTime(opts.freq || 1600, t);
      if (opts.freqEnd) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(80, opts.freqEnd), t + dur);
      }
      flt.Q.value = opts.q || 1.8;

      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(opts.vol || 0.14, t + Math.min(0.006, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      src.connect(flt);
      flt.connect(gain);
      gain.connect(bus);

      var sendG = null;
      if (opts.wet && reverbSend) {
        sendG = ctx.createGain();
        sendG.gain.value = opts.wet;
        gain.connect(sendG);
        sendG.connect(reverbSend);
      }
      src.start(t, Math.random() * 0.6, dur + 0.015);
      src.onended = function () {
        src.disconnect();
        flt.disconnect();
        gain.disconnect();
        if (sendG) sendG.disconnect();
      };
    }

    function scheduleMusicStep(t, idx) {
      var step = idx % 32;
      if (!franticMode) {
        // 温暖爵士低音拨弦
        var b = CALM_BASS[step];
        if (b > 0) {
          playVoice(musicBus, { type: 'triangle', f0: b * 1.03, f1: b, pitchDur: 0.025, t: t, dur: 0.34, vol: 0.28, fltFreq: 540, fltEnd: 240, wet: 0.25 });
          playVoice(musicBus, { type: 'sine', f0: b * 0.5, t: t, dur: 0.28, vol: 0.22 });
        }
        // 电钢颤音琴和弦（每小节轻落）
        var chord = CALM_CHORDS[step];
        if (chord) {
          for (var c = 0; c < chord.length; c++) {
            playVoice(musicBus, { type: 'sine', f0: chord[c], t: t + c * 0.015, dur: 0.62, vol: 0.055, wet: 0.7 });
          }
        }
        // 爵士刷子踩镲 + 轻木梆
        if (step % 4 === 2) {
          playNoise(musicBus, { t: t, dur: 0.055, vol: 0.07, fltType: 'highpass', freq: 5800, q: 0.9, wet: 0.3 });
        } else if (step % 4 === 0) {
          playNoise(musicBus, { t: t, dur: 0.025, vol: 0.04, fltType: 'bandpass', freq: 3400, q: 2.2 });
        }
        if (step % 8 === 6) {
          playVoice(musicBus, { type: 'sine', f0: 760, f1: 520, pitchDur: 0.018, t: t, dur: 0.045, vol: 0.06, wet: 0.3 });
        }
      } else {
        // 放克 808 追击底鼓 + 切分军鼓 + 滤波贝斯
        if (step % 4 === 0 || step % 16 === 10) {
          playVoice(musicBus, { type: 'sine', f0: 148, f1: 44, pitchDur: 0.085, t: t, dur: 0.14, vol: 0.38 });
        }
        if (step % 8 === 4) {
          playVoice(musicBus, { type: 'triangle', f0: 215, f1: 120, pitchDur: 0.04, t: t, dur: 0.09, vol: 0.2 });
          playNoise(musicBus, { t: t, dur: 0.09, vol: 0.16, fltType: 'bandpass', freq: 2100, q: 1.3, wet: 0.35 });
        }
        if (step % 2 === 1) {
          playNoise(musicBus, { t: t, dur: 0.032, vol: 0.085, fltType: 'highpass', freq: 6500, q: 1.1 });
        }
        var fb = FRANTIC_BASS[step];
        if (fb > 0) {
          playVoice(musicBus, { type: 'sawtooth', f0: fb, t: t, dur: 0.13, vol: 0.17, fltFreq: 1350, fltEnd: 320, fltQ: 3.2, wet: 0.18 });
        }
        var stab = FRANTIC_STAB[step];
        if (stab) {
          for (var s = 0; s < stab.length; s++) {
            playVoice(musicBus, { type: 'triangle', f0: stab[s], t: t, dur: 0.12, vol: 0.065, fltFreq: 2600, wet: 0.45 });
          }
        }
      }
    }

    function runScheduler() {
      if (!ctx || muted || !musicActive || bgSuspended || ctx.state !== 'running') return;
      var lookahead = 0.115;
      var baseStep = franticMode ? (60 / 148 / 2) : (60 / 102 / 2);
      if (nextNoteTime < ctx.currentTime - 0.16) {
        nextNoteTime = ctx.currentTime + 0.03;
      }
      while (nextNoteTime < ctx.currentTime + lookahead) {
        // 爵士轻摇摆微时序
        var swingOffset = (!franticMode && (stepIndex % 2 === 1)) ? baseStep * 0.14 : 0;
        scheduleMusicStep(nextNoteTime + swingOffset, stepIndex);
        nextNoteTime += baseStep;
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
      if (musicActive) startScheduler();
    }

    function setMuted(nextMuted) {
      muted = !!nextMuted;
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.86, ctx.currentTime, 0.015);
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

    // 物理拟音：木地板静步 / 急促球鞋滑擦
    function playStep(frantic) {
      if (!allowThrottled('step', frantic ? 115 : 230)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var jit = 0.93 + Math.random() * 0.14;
      if (frantic) {
        playVoice(sfxBus, { type: 'sine', f0: 155 * jit, f1: 72 * jit, pitchDur: 0.04, t: t, dur: 0.055, vol: 0.16 });
        playNoise(sfxBus, { t: t, dur: 0.042, vol: 0.15, fltType: 'bandpass', freq: 2150 * jit, freqEnd: 1200, q: 2.5, wet: 0.2 });
      } else {
        playVoice(sfxBus, { type: 'sine', f0: 130 * jit, f1: 68 * jit, pitchDur: 0.03, t: t, dur: 0.04, vol: 0.09 });
        playNoise(sfxBus, { t: t, dur: 0.026, vol: 0.06, fltType: 'bandpass', freq: 1100 * jit, q: 1.5, wet: 0.18 });
      }
    }

    // 曼妙滑步短促风声 + 响指
    function playDash() {
      if (!allowThrottled('dash', 150)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playNoise(sfxBus, { t: t, dur: 0.15, vol: 0.22, fltType: 'bandpass', freq: 650, freqEnd: 2800, q: 1.4, wet: 0.35 });
      playVoice(sfxBus, { type: 'triangle', f0: 260, f1: 520, pitchDur: 0.09, t: t, dur: 0.11, vol: 0.14, wet: 0.25 });
    }

    // 开箱机械棘轮转圈声（即将出大红时带悬念心跳双响！）
    function playSearchTick(stepNum, isRedSuspense) {
      if (!allowThrottled('search', 50)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var pitch = 420 * Math.pow(1.14, Math.min(stepNum, 8));
      playNoise(sfxBus, { t: t, dur: 0.022, vol: 0.14, fltType: 'bandpass', freq: 3200, q: 3.5 });
      playVoice(sfxBus, { type: 'triangle', f0: pitch, f1: pitch * 0.85, pitchDur: 0.035, t: t, dur: 0.055, vol: 0.18, wet: 0.22 });
      if (isRedSuspense) {
        playVoice(sfxBus, { type: 'sine', f0: 110, f1: 52, pitchDur: 0.09, t: t, dur: 0.12, vol: 0.30 });
        playVoice(sfxBus, { type: 'sine', f0: 115, f1: 56, pitchDur: 0.09, t: t + 0.15, dur: 0.13, vol: 0.32 });
      }
    }

    // 战利品显形（大红专属铜管大号 + 金闪琶音！）
    function playLootReveal(rarity) {
      if (!allowThrottled('reveal', 40)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      if (rarity === 'red') {
        // 深沉低音冲击 + 温暖铜管五度和弦 + 高音金钟琶音
        playVoice(sfxBus, { type: 'sine', f0: 130.81, f1: 55, pitchDur: 0.22, t: t, dur: 0.45, vol: 0.36 });
        var brass = [261.63, 392.0, 523.25, 659.25];
        for (var b = 0; b < brass.length; b++) {
          playVoice(sfxBus, { type: 'sawtooth', f0: brass[b], t: t + 0.02, dur: 0.65, atk: 0.035, vol: 0.11, fltFreq: 500, fltEnd: 3400, fltQ: 1.5, wet: 0.65 });
        }
        var bells = [783.99, 1046.5, 1318.5, 1567.98];
        for (var k = 0; k < bells.length; k++) {
          playVoice(sfxBus, { type: 'sine', f0: bells[k], t: t + 0.06 + k * 0.055, dur: 0.48, vol: 0.14, wet: 0.85 });
        }
      } else if (rarity === 'epic') {
        var ep = [440, 554.37, 659.25, 880];
        for (var e = 0; e < ep.length; e++) {
          playVoice(sfxBus, { type: 'triangle', f0: ep[e], t: t + e * 0.042, dur: 0.28, vol: 0.14, fltFreq: 2800, wet: 0.55 });
        }
      } else if (rarity === 'rare') {
        playVoice(sfxBus, { type: 'sine', f0: 523.25, t: t, dur: 0.14, vol: 0.18, wet: 0.35 });
        playVoice(sfxBus, { type: 'sine', f0: 783.99, t: t + 0.055, dur: 0.18, vol: 0.17, wet: 0.4 });
      } else {
        playNoise(sfxBus, { t: t, dur: 0.065, vol: 0.13, fltType: 'bandpass', freq: 1400, q: 1.6, wet: 0.2 });
        playVoice(sfxBus, { type: 'triangle', f0: 320, f1: 240, pitchDur: 0.04, t: t, dur: 0.06, vol: 0.12 });
      }
    }

    function playPackPick() {
      if (!allowThrottled('pick', 30)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playNoise(sfxBus, { t: t, dur: 0.04, vol: 0.13, fltType: 'bandpass', freq: 1800, freqEnd: 3200, q: 2.2 });
      playVoice(sfxBus, { type: 'triangle', f0: 340, f1: 480, pitchDur: 0.045, t: t, dur: 0.055, vol: 0.14 });
    }

    function playPackRotate() {
      if (!allowThrottled('rot', 30)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playNoise(sfxBus, { t: t, dur: 0.018, vol: 0.16, fltType: 'highpass', freq: 3200, q: 2.0 });
      playVoice(sfxBus, { type: 'triangle', f0: 620, f1: 440, pitchDur: 0.025, t: t, dur: 0.04, vol: 0.15 });
    }

    function playPackPlace(synergyDelta) {
      if (!allowThrottled('place', 35)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      // 扎实木盒卡扣声
      playVoice(sfxBus, { type: 'sine', f0: 195, f1: 92, pitchDur: 0.045, t: t, dur: 0.075, vol: 0.26 });
      playNoise(sfxBus, { t: t, dur: 0.025, vol: 0.14, fltType: 'bandpass', freq: 2400, q: 2.4 });
      if (synergyDelta > 0) {
        playVoice(sfxBus, { type: 'sine', f0: 659.25, t: t + 0.03, dur: 0.22, vol: 0.16, wet: 0.65 });
        playVoice(sfxBus, { type: 'sine', f0: 987.77, t: t + 0.08, dur: 0.28, vol: 0.15, wet: 0.75 });
      } else if (synergyDelta < 0) {
        playVoice(sfxBus, { type: 'sawtooth', f0: 210, f1: 135, pitchDur: 0.18, t: t + 0.03, dur: 0.22, vol: 0.14, fltFreq: 580 });
      }
    }

    // 裤兜安全箱锁死重金属保险栓声！
    function playSafeLock() {
      if (!allowThrottled('safelock', 60)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playVoice(sfxBus, { type: 'triangle', f0: 280, f1: 140, pitchDur: 0.04, t: t, dur: 0.07, vol: 0.26 });
      playNoise(sfxBus, { t: t + 0.04, dur: 0.03, vol: 0.18, fltType: 'bandpass', freq: 4200, q: 4.5 });
      playVoice(sfxBus, { type: 'sine', f0: 880, t: t + 0.06, dur: 0.26, vol: 0.16, wet: 0.6 });
      playVoice(sfxBus, { type: 'sine', f0: 1318.5, t: t + 0.11, dur: 0.34, vol: 0.14, wet: 0.75 });
    }

    function playPackDrop() {
      if (!allowThrottled('drop', 40)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playVoice(sfxBus, { type: 'sine', f0: 320, f1: 120, pitchDur: 0.11, t: t, dur: 0.13, vol: 0.18, wet: 0.2 });
    }

    function playBaitThrow() {
      if (!allowThrottled('bait', 120)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playNoise(sfxBus, { t: t, dur: 0.10, vol: 0.16, fltType: 'bandpass', freq: 900, freqEnd: 2400, q: 1.5 });
      playVoice(sfxBus, { type: 'sine', f0: 300, f1: 720, pitchDur: 0.11, t: t, dur: 0.13, vol: 0.22, wet: 0.3 });
      playVoice(sfxBus, { type: 'triangle', f0: 660, f1: 420, pitchDur: 0.09, t: t + 0.12, dur: 0.15, vol: 0.18, wet: 0.45 });
    }

    function playGuardAlert() {
      if (!allowThrottled('alert', 220)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playVoice(sfxBus, { type: 'sawtooth', f0: 370, f1: 554.37, pitchDur: 0.07, t: t, dur: 0.18, vol: 0.20, fltFreq: 1900, wet: 0.4 });
      playVoice(sfxBus, { type: 'triangle', f0: 740, f1: 784, pitchDur: 0.12, t: t + 0.05, dur: 0.18, vol: 0.16, wet: 0.45 });
    }

    function playAlarmSiren() {
      if (!allowThrottled('siren', 380)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      // 双频安防蜂鸣警报（监控扫中 / 金库撬响 / 加码闸启动）
      playVoice(sfxBus, { type: 'sawtooth', f0: 660, f1: 990, pitchDur: 0.14, t: t, dur: 0.16, vol: 0.19, fltFreq: 2200, wet: 0.5 });
      playVoice(sfxBus, { type: 'sawtooth', f0: 660, f1: 990, pitchDur: 0.14, t: t + 0.18, dur: 0.18, vol: 0.19, fltFreq: 2200, wet: 0.55 });
    }

    function playGracefulDodge() {
      if (!allowThrottled('dodge', 220)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var arp = [587.33, 739.99, 880, 1174.66, 1479.98];
      for (var i = 0; i < arp.length; i++) {
        playVoice(sfxBus, { type: 'sine', f0: arp[i], t: t + i * 0.032, dur: 0.24, vol: 0.16, wet: 0.75 });
      }
    }

    function playHit() {
      if (!allowThrottled('hit', 160)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playVoice(sfxBus, { type: 'sine', f0: 150, f1: 42, pitchDur: 0.18, t: t, dur: 0.25, vol: 0.38 });
      playVoice(sfxBus, { type: 'sawtooth', f0: 200, f1: 70, pitchDur: 0.16, t: t, dur: 0.22, vol: 0.22, fltFreq: 750 });
      playNoise(sfxBus, { t: t, dur: 0.14, vol: 0.24, fltType: 'lowpass', freq: 1200, wet: 0.25 });
    }

    function playExtractTick(progress) {
      if (!allowThrottled('exTick', 210)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var f = 340 + progress * 480;
      playVoice(sfxBus, { type: 'triangle', f0: f, f1: f * 1.05, pitchDur: 0.08, t: t, dur: 0.10, vol: 0.17, wet: 0.35 });
    }

    function playExtractSuccess(highRisk) {
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var notes = highRisk ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [440, 554.37, 659.25, 880, 1108.73];
      for (var i = 0; i < notes.length; i++) {
        playVoice(sfxBus, { type: 'triangle', f0: notes[i], t: t + i * 0.06, dur: 0.48, vol: 0.19, fltFreq: 3200, wet: 0.7 });
      }
      // 金币清脆散落叮当声
      for (var m = 0; m < 6; m++) {
        var mt = t + 0.28 + m * 0.055;
        playVoice(sfxBus, { type: 'sine', f0: 2100 + m * 160, t: mt, dur: 0.14, vol: 0.09, wet: 0.55 });
      }
    }

    function playBusted() {
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var notes = [311.13, 293.66, 277.18, 220];
      for (var i = 0; i < notes.length; i++) {
        playVoice(sfxBus, { type: 'sawtooth', f0: notes[i], f1: notes[i] * 0.92, pitchDur: 0.2, t: t + i * 0.15, dur: 0.25, vol: 0.18, fltFreq: 680, wet: 0.45 });
      }
    }

    function playUiClick() {
      if (!allowThrottled('ui', 30)) return;
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      playVoice(sfxBus, { type: 'triangle', f0: 540, f1: 420, pitchDur: 0.025, t: t, dur: 0.04, vol: 0.13 });
      playNoise(sfxBus, { t: t, dur: 0.015, vol: 0.08, fltType: 'highpass', freq: 2800 });
    }

    function playUpgrade() {
      var c = readySfx();
      if (!c) return;
      var t = c.currentTime;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        playVoice(sfxBus, { type: 'triangle', f0: notes[i], t: t + i * 0.05, dur: 0.30, vol: 0.18, fltFreq: 3000, wet: 0.65 });
      }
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
      playDash: playDash,
      playSearchTick: playSearchTick,
      playLootReveal: playLootReveal,
      playPackPick: playPackPick,
      playPackRotate: playPackRotate,
      playPackPlace: playPackPlace,
      playSafeLock: playSafeLock,
      playPackDrop: playPackDrop,
      playBaitThrow: playBaitThrow,
      playGuardAlert: playGuardAlert,
      playAlarmSiren: playAlarmSiren,
      playGracefulDodge: playGracefulDodge,
      playHit: playHit,
      playExtractTick: playExtractTick,
      playExtractSuccess: playExtractSuccess,
      playBusted: playBusted,
      playUiClick: playUiClick,
      playUpgrade: playUpgrade
    };
  }

  global.RatAudio = createRatAudio();
})(window);

/**
 * 纯离线 Web Audio 程序化拟音与五声音阶配乐（v3 旗舰版）
 * 新增：点卯锁敌古筝阶梯拨弦（1~8阶）、七星贯杀剑龙齐鸣、居合弹反铜钟、日夜双调配乐
 * 拓扑：sfxBus / musicBus -> masterComp -> masterGain -> destination（零外部音频、零 AnalyserNode）
 */

const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
const LOCK_HZ = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const GUQIN_DAY = [261.63, 329.63, 392.0, 329.63, 293.66, 392.0, 440.0, 392.0];
const GUQIN_NIGHT = [220.0, 261.63, 329.63, 293.66, 220.0, 329.63, 392.0, 329.63];

export function createSwordAudio() {
  let ctx = null;
  let masterGain = null;
  let masterComp = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuf = null;
  let pinkBuf = null;

  let muted = false;
  let playingMusic = false;
  let nightMode = false;
  let schedulerId = 0;
  let nextNoteTime = 0;
  let stepIdx = 0;
  let lastFireSfx = 0;
  let lastHitSfx = 0;
  let lastSlashSfx = 0;
  let lastLockSfx = 0;

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.8;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.92;

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.32;

      sfxBus.connect(masterComp);
      musicBus.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      const len = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const wn = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) wn[i] = Math.random() * 2 - 1;

      pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const pn = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        pn[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
      }
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended' && !muted) ac.resume().catch(() => {});
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.015);
    }
    if (muted) stopMusicScheduler();
    else if (playingMusic) { unlock(); startMusicScheduler(); }
    return muted;
  }

  function setNightMode(isNight) { nightMode = !!isNight; }

  function scheduleGuqinNote(time, freq) {
    if (!ctx || !musicBus) return;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2.002, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(nightMode ? 1120 : 1450, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + 0.85);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.14, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.92);
    osc.connect(filter);
    harm.connect(filter);
    filter.connect(g);
    g.connect(musicBus);
    osc.start(time);
    harm.start(time);
    osc.stop(time + 0.95);
    harm.stop(time + 0.95);
    osc.onended = () => { osc.disconnect(); harm.disconnect(); filter.disconnect(); g.disconnect(); };
  }

  function startMusicScheduler() {
    if (schedulerId || muted || !playingMusic) return;
    const ac = ensureContext();
    if (!ac) return;
    nextNoteTime = ac.currentTime + 0.08;
    schedulerId = window.setInterval(() => {
      if (!ctx || muted || !playingMusic || document.hidden || ctx.state !== 'running') return;
      // 防止窗口限频恢复后 nextNoteTime 落后过久引发 while 爆发调度数百节点卡死
      if (nextNoteTime < ctx.currentTime - 0.15) {
        nextNoteTime = ctx.currentTime + 0.05;
      }
      const horizon = ctx.currentTime + 0.12;
      let scheduled = 0;
      while (nextNoteTime < horizon && scheduled < 2) {
        const seq = nightMode ? GUQIN_NIGHT : GUQIN_DAY;
        scheduleGuqinNote(nextNoteTime, seq[stepIdx % seq.length]);
        stepIdx += 1;
        nextNoteTime += nightMode ? 0.48 : 0.62;
        scheduled += 1;
      }
    }, 25);
  }

  function stopMusicScheduler() {
    if (schedulerId) {
      window.clearInterval(schedulerId);
      schedulerId = 0;
    }
  }

  function startMusic() { playingMusic = true; unlock(); startMusicScheduler(); }
  function stopMusic() { playingMusic = false; stopMusicScheduler(); }

  function suspendAll() {
    stopMusicScheduler();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  function resumeAll() {
    if (muted) return;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (playingMusic) startMusicScheduler();
  }

  // 点卯锁敌：清越古筝五声阶梯拨弦（1~8阶越锁越激昂）
  function playLockNote(lockCount = 1) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastLockSfx < 35) return;
    lastLockSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const freq = LOCK_HZ[Math.min(Math.max(0, lockCount - 1), LOCK_HZ.length - 1)];

    const osc = ac.createOscillator();
    const over = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2.0, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(g);
    over.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    over.start(t);
    osc.stop(t + 0.3);
    over.stop(t + 0.3);
    osc.onended = () => { osc.disconnect(); over.disconnect(); g.disconnect(); };
  }

  // 七星贯杀爆发：多剑齐鸣出鞘
  function playChainBurst(count = 3) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const n = Math.min(5, Math.max(2, count));
    for (let i = 0; i < n; i++) {
      const f = PENTA_HZ[Math.min(i + 2, PENTA_HZ.length - 1)];
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t + i * 0.025 + 0.16);
      g.gain.setValueAtTime(0.0001, t + i * 0.025);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.025 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.025 + 0.24);
      osc.connect(g);
      g.connect(sfxBus);
      osc.start(t + i * 0.025);
      osc.stop(t + i * 0.025 + 0.26);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    }
  }

  function playSwordFire() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastFireSfx < 35) return;
    lastFireSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(2050 * jitter, t);
      bp.frequency.exponentialRampToValueAtTime(580 * jitter, t + 0.14);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.28, t + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.17);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    const base = 780 * jitter;
    [1.0, 2.32, 3.87].forEach((m, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * m, t);
      osc.frequency.exponentialRampToValueAtTime(base * m * 0.94, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime([0.11, 0.06, 0.03][i], t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19 - i * 0.03);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.2);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playSwordSlash() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastSlashSfx < 85) return;
    lastSlashSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.9;
      bp.frequency.setValueAtTime(2800 * jitter, t);
      bp.frequency.exponentialRampToValueAtTime(420 * jitter, t + 0.22);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.36, t + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.25);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180 * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(460 * jitter, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t); osc.stop(t + 0.21);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  function playPaperSlice(combo = 1) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastHitSfx < 28) return;
    lastHitSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;

    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.5;
      bp.frequency.setValueAtTime(1950, t);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.32, t + 0.007);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.1);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    const thump = ac.createOscillator();
    const tg = ac.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(170, t);
    thump.frequency.exponentialRampToValueAtTime(64, t + 0.085);
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.24, t + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    thump.connect(tg); tg.connect(sfxBus);
    thump.start(t); thump.stop(t + 0.1);
    thump.onended = () => { thump.disconnect(); tg.disconnect(); };

    const note = PENTA_HZ[Math.min(Math.max(0, combo - 1), PENTA_HZ.length - 1)];
    const bell = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(note, t + 0.01);
    bg.gain.setValueAtTime(0.0001, t + 0.01);
    bg.gain.linearRampToValueAtTime(0.17, t + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    bell.connect(bg); bg.connect(sfxBus);
    bell.start(t + 0.01); bell.stop(t + 0.3);
    bell.onended = () => { bell.disconnect(); bg.disconnect(); };
  }

  function playThunderChain() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3600, t);
      lp.frequency.exponentialRampToValueAtTime(160, t + 0.56);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.42, t + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      src.connect(lp); lp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.62);
      src.onended = () => { src.disconnect(); lp.disconnect(); ng.disconnect(); };
    }
    const boom = ac.createOscillator();
    const bg = ac.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(132, t);
    boom.frequency.exponentialRampToValueAtTime(40, t + 0.44);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.32, t + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    boom.connect(bg); bg.connect(sfxBus);
    boom.start(t); boom.stop(t + 0.48);
    boom.onended = () => { boom.disconnect(); bg.disconnect(); };
  }

  function playFrostSlow() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [1318.51, 1046.5, 880.0, 659.25].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.055);
      g.gain.setValueAtTime(0.0001, t + i * 0.055);
      g.gain.linearRampToValueAtTime(0.13, t + i * 0.055 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.055 + 0.42);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.055); osc.stop(t + i * 0.055 + 0.44);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playDeflect() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [520, 1206, 2012, 2816].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + 0.28);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24 / (1 + i * 0.8), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38 - i * 0.05);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.4);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playFoxTaunt() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [680, 860].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.11);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + i * 0.11 + 0.06);
      g.gain.setValueAtTime(0.0001, t + i * 0.11);
      g.gain.linearRampToValueAtTime(0.18, t + i * 0.11 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.075);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.11); osc.stop(t + i * 0.11 + 0.085);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playActBanner() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [196, 293.66, 392, 587.33].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.0001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.16 / (1 + i * 0.25), t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.06); osc.stop(t + 0.84);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playArmorCrack() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t); osc.stop(t + 0.13);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  function playBlessingHit() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [240, 185].forEach((f, idx) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t + idx * 0.07);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      g.gain.setValueAtTime(0.0001, t + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.15, t + idx * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.07 + 0.15);
      osc.connect(lp); lp.connect(g); g.connect(sfxBus);
      osc.start(t + idx * 0.07); osc.stop(t + idx * 0.07 + 0.16);
      osc.onended = () => { osc.disconnect(); lp.disconnect(); g.disconnect(); };
    });
  }

  function playReload() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.045);
      g.gain.setValueAtTime(0.0001, t + i * 0.045);
      g.gain.linearRampToValueAtTime(0.13, t + i * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.045 + 0.18);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.045); osc.stop(t + i * 0.045 + 0.2);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playUltimate() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [196, 392, 587.33, 880, 1174.66].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.035);
      g.gain.setValueAtTime(0.0001, t + i * 0.035);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.3), t + i * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.035); osc.stop(t + 0.9);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playDamage() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t); osc.stop(t + 0.25);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    setNightMode,
    startMusic,
    stopMusic,
    suspendAll,
    resumeAll,
    playLockNote,
    playChainBurst,
    playSwordFire,
    playSwordSlash,
    playPaperSlice,
    playThunderChain,
    playFrostSlow,
    playDeflect,
    playFoxTaunt,
    playActBanner,
    playArmorCrack,
    playBlessingHit,
    playReload,
    playUltimate,
    playDamage,
  };
}

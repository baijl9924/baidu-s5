/**
 * 纯离线 Web Audio 程序化拟音与五声音阶配乐（零外部音频、零 AnalyserNode）
 * 拓扑：sfxBus / ambBus / musicBus -> masterComp -> masterGain -> destination
 */

const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
const GUQIN_SEQ = [261.63, 329.63, 392.0, 329.63, 293.66, 392.0, 440.0, 392.0];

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
  let schedulerId = 0;
  let nextNoteTime = 0;
  let stepIdx = 0;
  let lastFireSfx = 0;
  let lastHitSfx = 0;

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
      masterGain.gain.value = muted ? 0 : 0.78;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.34;

      sfxBus.connect(masterComp);
      musicBus.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 一次性烘焙白噪与粉噪缓冲，运行期零分配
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
    if (ac.state === 'suspended' && !muted) {
      ac.resume().catch(() => {});
    }
  }

  function setMuted(nextMuted) {
    muted = !!nextMuted;
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, now, 0.015);
    }
    if (muted) {
      stopMusicScheduler();
    } else if (playingMusic) {
      unlock();
      startMusicScheduler();
    }
    return muted;
  }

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
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(380, time + 0.85);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.14, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.95);

    osc.connect(filter);
    harm.connect(filter);
    filter.connect(g);
    g.connect(musicBus);

    osc.start(time);
    harm.start(time);
    osc.stop(time + 0.98);
    harm.stop(time + 0.98);
    osc.onended = () => {
      osc.disconnect();
      harm.disconnect();
      filter.disconnect();
      g.disconnect();
    };
  }

  function startMusicScheduler() {
    if (schedulerId || muted || !playingMusic) return;
    const ac = ensureContext();
    if (!ac) return;
    nextNoteTime = ac.currentTime + 0.08;
    schedulerId = window.setInterval(() => {
      if (!ctx || muted || !playingMusic || document.hidden) return;
      if (ctx.state !== 'running') return;
      const horizon = ctx.currentTime + 0.12;
      while (nextNoteTime < horizon) {
        const freq = GUQIN_SEQ[stepIdx % GUQIN_SEQ.length];
        scheduleGuqinNote(nextNoteTime, freq);
        stepIdx += 1;
        nextNoteTime += 0.62;
      }
    }, 25);
  }

  function stopMusicScheduler() {
    if (schedulerId) {
      window.clearInterval(schedulerId);
      schedulerId = 0;
    }
  }

  function startMusic() {
    playingMusic = true;
    unlock();
    startMusicScheduler();
  }

  function stopMusic() {
    playingMusic = false;
    stopMusicScheduler();
  }

  function suspendAll() {
    stopMusicScheduler();
    if (ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  }

  function resumeAll() {
    if (muted) return;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (playingMusic) startMusicScheduler();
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

    // 剑刃破空带通扫频
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(1900 * jitter, t);
      bp.frequency.exponentialRampToValueAtTime(620 * jitter, t + 0.14);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.28, t + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(sfxBus);
      src.start(t);
      src.stop(t + 0.17);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    // 青锋清越金铁模态共鸣
    const base = 760 * jitter;
    const partials = [1.0, 2.32, 3.87];
    const gains = [0.11, 0.06, 0.03];
    for (let i = 0; i < partials.length; i++) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * partials[i], t);
      osc.frequency.exponentialRampToValueAtTime(base * partials[i] * 0.94, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gains[i], t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19 - i * 0.03);
      osc.connect(g);
      g.connect(sfxBus);
      osc.start(t);
      osc.stop(t + 0.2);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    }
  }

  function playPaperSlice(combo = 1) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastHitSfx < 30) return;
    lastHitSfx = nowMs;

    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;

    // 剪纸脆裂声
    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(1850, t);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.32, t + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(sfxBus);
      src.start(t);
      src.stop(t + 0.1);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    // 朱砂木印顿挫 + 五声阶连击铜铃
    const thump = ac.createOscillator();
    const tg = ac.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165, t);
    thump.frequency.exponentialRampToValueAtTime(68, t + 0.08);
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.linearRampToValueAtTime(0.22, t + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    thump.connect(tg);
    tg.connect(sfxBus);
    thump.start(t);
    thump.stop(t + 0.1);
    thump.onended = () => { thump.disconnect(); tg.disconnect(); };

    const note = PENTA_HZ[Math.min(Math.max(0, combo - 1), PENTA_HZ.length - 1)];
    const bell = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(note, t + 0.01);
    bg.gain.setValueAtTime(0.0001, t + 0.01);
    bg.gain.linearRampToValueAtTime(0.16, t + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    bell.connect(bg);
    bg.connect(sfxBus);
    bell.start(t + 0.01);
    bell.stop(t + 0.3);
    bell.onended = () => { bell.disconnect(); bg.disconnect(); };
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
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.13);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  function playBlessingHit() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    const freqs = [240, 185];
    freqs.forEach((f, idx) => {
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
      osc.connect(lp);
      lp.connect(g);
      g.connect(sfxBus);
      osc.start(t + idx * 0.07);
      osc.stop(t + idx * 0.07 + 0.16);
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
      osc.connect(g);
      g.connect(sfxBus);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.2);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playUltimate() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    // 铜钟轰鸣 + 万剑叠鸣
    [196, 392, 587.33, 880, 1174.66].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.035);
      g.gain.setValueAtTime(0.0001, t + i * 0.035);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.3), t + i * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(g);
      g.connect(sfxBus);
      osc.start(t + i * 0.035);
      osc.stop(t + 0.9);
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
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.25);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    startMusic,
    stopMusic,
    suspendAll,
    resumeAll,
    playSwordFire,
    playPaperSlice,
    playArmorCrack,
    playBlessingHit,
    playReload,
    playUltimate,
    playDamage,
  };
}

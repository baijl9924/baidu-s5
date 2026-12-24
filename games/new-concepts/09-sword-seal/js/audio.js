/**
 * 纯离线 Web Audio 仙侠青冥声景引擎（v5）
 * - 洞箫长音 + 五声古琴云海配乐（青冥仙境 / 紫霄天劫双调）
 * - 连续御剑拐弯清越剑吟、青莲破云玉钟炸响、青莲剑盾回响、七星剑阵升阶玉磬
 * - 拓扑：sfxBus / musicBus -> masterComp -> masterGain -> destination（零外部音频、零 AnalyserNode）
 */

const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
const XIAN_DAY = [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 293.66, 329.63];
const XIAN_STORM = [220.0, 261.63, 329.63, 293.66, 246.94, 329.63, 392.0, 293.66];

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
  let stormMode = false;
  let schedulerId = 0;
  let nextNoteTime = 0;
  let stepIdx = 0;
  let lastGlideSfx = 0;
  let lastSliceSfx = 0;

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
      musicBus.gain.value = 0.30;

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

  function setNightMode(isStorm) { stormMode = !!isStorm; }

  function scheduleCelestialNote(time, freq, withXiao) {
    if (!ctx || !musicBus) return;
    // 清越古琴拨弦
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2.002, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(stormMode ? 1200 : 1700, time);
    filter.frequency.exponentialRampToValueAtTime(360, time + 0.9);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.13, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 1.0);
    osc.connect(filter);
    harm.connect(filter);
    filter.connect(g);
    g.connect(musicBus);
    osc.start(time);
    harm.start(time);
    osc.stop(time + 1.05);
    harm.stop(time + 1.05);
    osc.onended = () => { osc.disconnect(); harm.disconnect(); filter.disconnect(); g.disconnect(); };

    // 每 4 拍点缀一声空灵洞箫悠长气声
    if (withXiao) {
      const xiao = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      const xg = ctx.createGain();
      xiao.type = 'sine';
      xiao.frequency.setValueAtTime(freq * 2, time + 0.05);
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.2, time + 0.05);
      vibG.gain.setValueAtTime(4.5, time + 0.05);
      vib.connect(vibG);
      vibG.connect(xiao.frequency);
      xg.gain.setValueAtTime(0.0001, time + 0.05);
      xg.gain.linearRampToValueAtTime(0.085, time + 0.32);
      xg.gain.exponentialRampToValueAtTime(0.0001, time + 1.55);
      xiao.connect(xg);
      xg.connect(musicBus);
      xiao.start(time + 0.05);
      vib.start(time + 0.05);
      xiao.stop(time + 1.6);
      vib.stop(time + 1.6);
      xiao.onended = () => { xiao.disconnect(); vib.disconnect(); vibG.disconnect(); xg.disconnect(); };
    }
  }

  function startMusicScheduler() {
    if (schedulerId || muted || !playingMusic) return;
    const ac = ensureContext();
    if (!ac) return;
    nextNoteTime = ac.currentTime + 0.08;
    schedulerId = window.setInterval(() => {
      if (!ctx || muted || !playingMusic || document.hidden || ctx.state !== 'running') return;
      if (nextNoteTime < ctx.currentTime - 0.15) {
        nextNoteTime = ctx.currentTime + 0.05;
      }
      const horizon = ctx.currentTime + 0.12;
      let scheduled = 0;
      while (nextNoteTime < horizon && scheduled < 2) {
        const seq = stormMode ? XIAN_STORM : XIAN_DAY;
        scheduleCelestialNote(nextNoteTime, seq[stepIdx % seq.length], stepIdx % 4 === 0);
        stepIdx += 1;
        nextNoteTime += stormMode ? 0.50 : 0.64;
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

  // 御剑游龙高速拐弯：清越金属剑吟呼啸
  function playSwordGlide(speedRatio = 0.7) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastGlideSfx < 135) return;
    lastGlideSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const base = 980 + Math.min(1, speedRatio) * 520;
    const osc = ac.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.17);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  // 飞剑穿斩妖邪：清脆灵剑切风 + 五声玉磬递升
  function playSwordSlice(combo = 1) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastSliceSfx < 32) return;
    lastSliceSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;

    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.4;
      bp.frequency.setValueAtTime(2500, t);
      bp.frequency.exponentialRampToValueAtTime(880, t + 0.11);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.24, t + 0.007);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.13);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    const note = PENTA_HZ[Math.min(Math.max(0, combo - 1), PENTA_HZ.length - 1)];
    const bell = ac.createOscillator();
    const over = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(note, t);
    over.type = 'sine';
    over.frequency.setValueAtTime(note * 2.0, t);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.16, t + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    bell.connect(bg); over.connect(bg); bg.connect(sfxBus);
    bell.start(t); over.start(t);
    bell.stop(t + 0.30); over.stop(t + 0.30);
    bell.onended = () => { bell.disconnect(); over.disconnect(); bg.disconnect(); };
  }

  // 青莲破云（聚剑穿云爆发）：玉钟共振 + 高亮剑气轰鸣
  function playLotusBurst() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;

    [392.0, 587.33, 880.0, 1174.66].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + i * 0.02 + 0.28);
      g.gain.setValueAtTime(0.0001, t + i * 0.02);
      g.gain.linearRampToValueAtTime(0.20 / (1 + i * 0.35), t + i * 0.02 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.02); osc.stop(t + 0.46);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });

    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(2800, t);
      bp.frequency.exponentialRampToValueAtTime(340, t + 0.28);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.32, t + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.32);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
  }

  // 青莲剑盾弹反：清越仙钟回响
  function playLotusShield() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    [523.25, 1046.5, 1567.98, 2093.0].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22 / (1 + i * 0.65), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48 - i * 0.06);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.50);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 剑阵升阶（1->3->5->7）：五声飞升玉磬
  function playArrayLevelUp() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.045);
      g.gain.setValueAtTime(0.0001, t + i * 0.045);
      g.gain.linearRampToValueAtTime(0.14, t + i * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.045 + 0.32);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.045); osc.stop(t + i * 0.045 + 0.34);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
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
      lp.frequency.exponentialRampToValueAtTime(150, t + 0.56);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.40, t + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.60);
      src.connect(lp); lp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.62);
      src.onended = () => { src.disconnect(); lp.disconnect(); ng.disconnect(); };
    }
    const boom = ac.createOscillator();
    const bg = ac.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(128, t);
    boom.frequency.exponentialRampToValueAtTime(42, t + 0.44);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.30, t + 0.01);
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
      g.gain.linearRampToValueAtTime(0.14, t + i * 0.055 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.055 + 0.44);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.055); osc.stop(t + i * 0.055 + 0.46);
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
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(145, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.13, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t); osc.stop(t + 0.13);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  function playUltimate() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [196, 392, 587.33, 880, 1174.66, 1567.98].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.035);
      g.gain.setValueAtTime(0.0001, t + i * 0.035);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.28), t + i * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.90);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.035); osc.stop(t + 0.95);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  function playActBanner() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [261.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.0001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.14 / (1 + i * 0.25), t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.06); osc.stop(t + 0.88);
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
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.30, t + 0.01);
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
    playSwordGlide,
    playSwordSlice,
    playLotusBurst,
    playLotusShield,
    playArrayLevelUp,
    playThunderChain,
    playFrostSlow,
    playArmorCrack,
    playUltimate,
    playActBanner,
    playDamage,
  };
}

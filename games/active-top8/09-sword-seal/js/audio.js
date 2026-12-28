/**
 * 纯离线 Web Audio 仙侠青冥声景引擎（v6 Round 1 进化版）
 * - 16 拍 A/B 变奏五声古琴 + 洞箫云海配乐（壹境清越云海 / 贰境赤霞战鼓 / 叁境紫霄古筝疾奏与天劫战鼓）
 * - Sekiro 级双层金铁玉磬完美弹反、带通金属共振破甲玉碎、±6% 拟真音高微抖、七星化龙玉磬飞升
 * - 拓扑：sfxBus / musicBus -> masterComp -> masterGain -> destination（零外部音频、零 AnalyserNode）
 */

const PENTA_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];

// 16 拍 A/B 双乐句五声古琴配乐：Phrase A (0..7) 承启 -> Phrase B (8..15) 扬升回旋
const XIAN_ACT1_16 = [
  329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 293.66, 329.63,
  392.0, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0,
];
const XIAN_ACT2_16 = [
  293.66, 329.63, 440.0, 392.0, 329.63, 293.66, 261.63, 293.66,
  329.63, 440.0, 523.25, 440.0, 392.0, 329.63, 293.66, 220.0,
];
const XIAN_ACT3_16 = [
  220.0, 261.63, 329.63, 293.66, 246.94, 329.63, 392.0, 293.66,
  261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 246.94,
];

function jitter(pct = 0.06) {
  return 1 + (Math.random() * 2 - 1) * pct;
}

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
  let musicAct = 0; // 0 = 壹境青冥, 1 = 贰境鬼鼎赤霞, 2 = 叁境魔尊天劫/无尽
  let schedulerId = 0;
  let nextNoteTime = 0;
  let stepIdx = 0;
  let lastGlideSfx = 0;
  let lastSliceSfx = 0;
  let lastCrackSfx = 0;
  let lastParrySfx = 0;
  let lastVortexSfx = 0;
  let lastRiftSfx = 0;
  let lastLanternSfx = 0;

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

  function setMusicAct(level) {
    musicAct = Math.max(0, Math.min(2, level | 0));
  }

  function setNightMode(isStorm) {
    musicAct = isStorm ? 2 : 0;
  }

  function scheduleTaiko(time, accented = false) {
    if (!ctx || !musicBus) return;
    const drum = ctx.createOscillator();
    const dg = ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(accented ? 108 : 88, time);
    drum.frequency.exponentialRampToValueAtTime(accented ? 42 : 48, time + 0.19);
    dg.gain.setValueAtTime(0.0001, time);
    dg.gain.linearRampToValueAtTime(accented ? 0.28 : 0.18, time + 0.006);
    dg.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    drum.connect(dg);
    dg.connect(musicBus);
    drum.start(time);
    drum.stop(time + 0.26);
    drum.onended = () => { drum.disconnect(); dg.disconnect(); };

    if (pinkBuf) {
      const hit = ctx.createBufferSource();
      hit.buffer = pinkBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = accented ? 1.8 : 2.6;
      bp.frequency.setValueAtTime(accented ? 420 : 760, time);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, time);
      hg.gain.linearRampToValueAtTime(accented ? 0.14 : 0.09, time + 0.004);
      hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
      hit.connect(bp); bp.connect(hg); hg.connect(musicBus);
      hit.start(time); hit.stop(time + 0.075);
      hit.onended = () => { hit.disconnect(); bp.disconnect(); hg.disconnect(); };
    }
  }

  function scheduleGuzhengArp(time, rootFreq) {
    if (!ctx || !musicBus) return;
    const ratios = [1.0, 1.5, 2.0, 2.5];
    for (let i = 0; i < ratios.length; i++) {
      const st = time + i * 0.055;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(rootFreq * ratios[i], st);
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(rootFreq * ratios[i] * 2.1, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.085 / (1 + i * 0.16), st + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.34);
      osc.connect(filter); filter.connect(g); g.connect(musicBus);
      osc.start(st); osc.stop(st + 0.36);
      osc.onended = () => { osc.disconnect(); filter.disconnect(); g.disconnect(); };
    }
  }

  function scheduleCelestialNote(time, freq, beatInBar) {
    if (!ctx || !musicBus) return;
    const isPhraseB = beatInBar >= 8;

    // 1. 清越古琴拨弦主旋律
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * (isPhraseB ? 2.003 : 2.0), time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(musicAct === 2 ? 1550 : (musicAct === 1 ? 1680 : 1820), time);
    filter.frequency.exponentialRampToValueAtTime(360, time + 0.85);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(isPhraseB ? 0.135 : 0.12, time + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.96);
    osc.connect(filter);
    harm.connect(filter);
    filter.connect(g);
    g.connect(musicBus);
    osc.start(time);
    harm.start(time);
    osc.stop(time + 1.0);
    harm.stop(time + 1.0);
    osc.onended = () => { osc.disconnect(); harm.disconnect(); filter.disconnect(); g.disconnect(); };

    // 2. 每 4 拍低音定弦托底（增强仙境厚重空间感）
    if (beatInBar % 4 === 0) {
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(freq * 0.5, time);
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.linearRampToValueAtTime(musicAct === 2 ? 0.14 : 0.10, time + 0.03);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + 1.25);
      bass.connect(bg); bg.connect(musicBus);
      bass.start(time); bass.stop(time + 1.3);
      bass.onended = () => { bass.disconnect(); bg.disconnect(); };
    }

    // 3. 洞箫悠长气声（Phrase A/B 错落呼应）
    const withXiao = beatInBar === 0 || beatInBar === 6 || beatInBar === 8 || beatInBar === 14;
    if (withXiao) {
      const xiao = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      const xg = ctx.createGain();
      xiao.type = 'sine';
      xiao.frequency.setValueAtTime(freq * 2, time + 0.04);
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.1, time + 0.04);
      vibG.gain.setValueAtTime(4.2, time + 0.04);
      vib.connect(vibG);
      vibG.connect(xiao.frequency);
      xg.gain.setValueAtTime(0.0001, time + 0.04);
      xg.gain.linearRampToValueAtTime(musicAct === 2 ? 0.072 : 0.082, time + 0.28);
      xg.gain.exponentialRampToValueAtTime(0.0001, time + 1.48);
      xiao.connect(xg);
      xg.connect(musicBus);
      xiao.start(time + 0.04);
      vib.start(time + 0.04);
      xiao.stop(time + 1.54);
      vib.stop(time + 1.54);
      xiao.onended = () => { xiao.disconnect(); vib.disconnect(); vibG.disconnect(); xg.disconnect(); };
    }

    // 4. 贰境（赤霞鬼鼎）：加入沉稳节奏太鼓脉冲
    if (musicAct === 1) {
      if (beatInBar % 2 === 0) {
        scheduleTaiko(time, beatInBar % 4 === 0);
      } else if (beatInBar === 7 || beatInBar === 15) {
        scheduleTaiko(time + 0.26, false);
      }
    }

    // 5. 叁境 / 无尽（紫霄魔尊天劫）：疾骤战鼓 + 古筝急奏琶音
    if (musicAct === 2) {
      scheduleTaiko(time, beatInBar % 4 === 0);
      if (beatInBar % 2 === 1) {
        scheduleTaiko(time + 0.21, false);
      }
      if (beatInBar === 0 || beatInBar === 4 || beatInBar === 8 || beatInBar === 12 || beatInBar === 14) {
        scheduleGuzhengArp(time + 0.03, freq);
      }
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
        const seq = musicAct === 2 ? XIAN_ACT3_16 : (musicAct === 1 ? XIAN_ACT2_16 : XIAN_ACT1_16);
        const beatInBar = stepIdx % 16;
        scheduleCelestialNote(nextNoteTime, seq[beatInBar], beatInBar);
        stepIdx += 1;
        nextNoteTime += musicAct === 2 ? 0.42 : (musicAct === 1 ? 0.54 : 0.62);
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

  // 御剑游龙高速拐弯：清越金属剑吟呼啸（带 ±6% 音高微抖）
  function playSwordGlide(speedRatio = 0.7) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastGlideSfx < 135) return;
    lastGlideSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const base = (980 + Math.min(1, speedRatio) * 520) * jitter(0.06);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.062, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.17);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
  }

  // 飞剑穿斩妖邪：清脆灵剑切风 + 五声玉磬递升（带 ±6% 音高微抖，暴击更清亮）
  function playSwordSlice(combo = 1, isCrit = false) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastSliceSfx < 34) return;
    lastSliceSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.06);

    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = isCrit ? 3.2 : 2.4;
      bp.frequency.setValueAtTime((isCrit ? 3200 : 2500) * j, t);
      bp.frequency.exponentialRampToValueAtTime(880, t + 0.11);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(isCrit ? 0.28 : 0.22, t + 0.007);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.13);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    const note = PENTA_HZ[Math.min(Math.max(0, combo - 1), PENTA_HZ.length - 1)] * j;
    const bell = ac.createOscillator();
    const over = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(note, t);
    over.type = 'sine';
    over.frequency.setValueAtTime(note * (isCrit ? 3.0 : 2.0), t);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(isCrit ? 0.20 : 0.15, t + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + (isCrit ? 0.34 : 0.26));
    bell.connect(bg); over.connect(bg); bg.connect(sfxBus);
    bell.start(t); over.start(t);
    bell.stop(t + 0.36); over.stop(t + 0.36);
    bell.onended = () => { bell.disconnect(); over.disconnect(); bg.disconnect(); };
  }

  // 青莲破云（聚剑穿云爆发）：玉钟共振 + 高亮剑气轰鸣
  function playLotusBurst() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.04);

    [392.0, 587.33, 880.0, 1174.66].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * j, t + i * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * j * 1.12, t + i * 0.02 + 0.28);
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
      ng.gain.linearRampToValueAtTime(0.30, t + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.32);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
  }

  // 青莲剑盾（化解煞气 / 普通护体）：清越轻灵玉钟回响
  function playLotusShield() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastParrySfx < 35) return;
    lastParrySfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.06);
    [523.25, 1046.5, 1567.98].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * j, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.65), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42 - i * 0.06);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.44);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // Sekiro 级双层「完美弹反」：金铁交鸣非谐模态 + 碧玉清磬二层激荡
  function playPerfectParry() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastParrySfx < 35) return;
    lastParrySfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.055);

    // Layer 1：金铁剑鸣非谐模态正弦簇
    const baseClang = 610 * j;
    [1.0, 2.32, 3.87, 5.41].forEach((m, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseClang * m, t);
      osc.frequency.exponentialRampToValueAtTime(baseClang * m * 0.96, t + 0.24);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22 / (1 + i * 0.55), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28 - i * 0.04);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.30);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });

    // 高通白噪瞬态火石擦击
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, t);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.28, t + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
      src.connect(hp); hp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.055);
      src.onended = () => { src.disconnect(); hp.disconnect(); ng.disconnect(); };
    }

    // Layer 2：延迟 24ms 仙玉清磬高亢谐振
    [1046.5, 1567.98, 2093.0].forEach((f, i) => {
      const st = t + 0.024 + i * 0.014;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * j, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.45), st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.52);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.55);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 护体仙气格挡（新手保护 / 无敌护盾温润回响）
  function playWardBlock() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    [440.0, 659.25, 880.0].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.02);
      g.gain.setValueAtTime(0.0001, t + i * 0.02);
      g.gain.linearRampToValueAtTime(0.14 / (1 + i * 0.35), t + i * 0.02 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.02); osc.stop(t + 0.45);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 剑阵升阶（1->3->5）：五声飞升玉磬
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
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.045 + 0.34);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t + i * 0.045); osc.stop(t + i * 0.045 + 0.36);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 七星凌霄化龙飞升：七音登霄玉磬 + 深沉仙钟龙吟
  function playSevenStarAscend() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    // 深沉仙钟托底
    const gong = ac.createOscillator();
    const gg = ac.createGain();
    gong.type = 'triangle';
    gong.frequency.setValueAtTime(196.0, t);
    gong.frequency.exponentialRampToValueAtTime(130.81, t + 0.85);
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.linearRampToValueAtTime(0.26, t + 0.02);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    gong.connect(gg); gg.connect(sfxBus);
    gong.start(t); gong.stop(t + 1.0);
    gong.onended = () => { gong.disconnect(); gg.disconnect(); };

    // 七星连珠登霄
    [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1567.98].forEach((f, i) => {
      const st = t + i * 0.042;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 6 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(i === 6 ? 0.22 : 0.14, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + (i === 6 ? 0.72 : 0.36));
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.76);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 择取剑宗心法：清雅道音三和弦
  function playBoonSelect() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime;
    [392.0, 523.25, 659.25, 1046.5].forEach((f, i) => {
      const st = t + i * 0.04;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.16 / (1 + i * 0.22), st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.56);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.58);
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
      ng.gain.linearRampToValueAtTime(0.38, t + 0.012);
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
    bg.gain.linearRampToValueAtTime(0.28, t + 0.01);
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

  // 护甲撞击 / 碎甲玉裂（零生硬方波！改用带通金属共振 + 晶玉泛音 + 短促滤波碎裂噪点）
  function playArmorCrack(shattered = false) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastCrackSfx < 38) return;
    lastCrackSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.06);

    // 1. 带通金属钟鼎共振模态
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = shattered ? 2.4 : 4.2;
    bp.frequency.setValueAtTime((shattered ? 2200 : 1650) * j, t);
    bp.frequency.exponentialRampToValueAtTime(760 * j, t + (shattered ? 0.24 : 0.13));

    const metalGain = ac.createGain();
    metalGain.gain.setValueAtTime(0.0001, t);
    metalGain.gain.linearRampToValueAtTime(shattered ? 0.26 : 0.19, t + 0.005);
    metalGain.gain.exponentialRampToValueAtTime(0.0001, t + (shattered ? 0.28 : 0.15));
    bp.connect(metalGain);
    metalGain.connect(sfxBus);

    const baseF = (shattered ? 520 : 410) * j;
    const partials = [1.0, 2.38, 3.92];
    const oscs = [];
    for (let i = 0; i < partials.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(baseF * partials[i], t);
      o.frequency.exponentialRampToValueAtTime(baseF * partials[i] * 0.88, t + (shattered ? 0.25 : 0.13));
      o.connect(bp);
      o.start(t);
      o.stop(t + (shattered ? 0.29 : 0.16));
      oscs.push(o);
    }
    oscs[0].onended = () => {
      for (let i = 0; i < oscs.length; i++) oscs[i].disconnect();
      bp.disconnect();
      metalGain.disconnect();
    };

    // 2. 晶玉清裂泛音
    const jade = ac.createOscillator();
    const jg = ac.createGain();
    jade.type = 'sine';
    jade.frequency.setValueAtTime((shattered ? 1975.5 : 1318.5) * j, t + 0.006);
    jg.gain.setValueAtTime(0.0001, t + 0.006);
    jg.gain.linearRampToValueAtTime(shattered ? 0.16 : 0.10, t + 0.012);
    jg.gain.exponentialRampToValueAtTime(0.0001, t + (shattered ? 0.32 : 0.14));
    jade.connect(jg); jg.connect(sfxBus);
    jade.start(t + 0.006); jade.stop(t + (shattered ? 0.34 : 0.16));
    jade.onended = () => { jade.disconnect(); jg.disconnect(); };

    // 3. 短促滤波碎裂瞬态噪点
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const nbp = ac.createBiquadFilter();
      nbp.type = 'bandpass';
      nbp.Q.value = 1.8;
      nbp.frequency.setValueAtTime(3400 * j, t);
      nbp.frequency.exponentialRampToValueAtTime(1100, t + 0.065);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(shattered ? 0.24 : 0.15, t + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + (shattered ? 0.095 : 0.055));
      src.connect(nbp); nbp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.105);
      src.onended = () => { src.disconnect(); nbp.disconnect(); ng.disconnect(); };
    }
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

  // 周天剑涡（画圈回旋剑气旋涡）：呼啸风压带通 + 五声玉鸣回旋
  function playSwordVortex() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastVortexSfx < 120) return;
    lastVortexSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.05);

    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 3.6;
      bp.frequency.setValueAtTime(620 * j, t);
      bp.frequency.exponentialRampToValueAtTime(2400 * j, t + 0.24);
      bp.frequency.exponentialRampToValueAtTime(760 * j, t + 0.62);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.24, t + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.66);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.68);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    [587.33, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      const st = t + i * 0.048;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * j, st);
      osc.frequency.exponentialRampToValueAtTime(f * j * 1.08, st + 0.22);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.13 / (1 + i * 0.16), st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.34);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.36);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 双修化境觉醒：洪亮仙钟 + 金玉五声辉映和弦
  function playDuoAwaken() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;

    const gong = ac.createOscillator();
    const gg = ac.createGain();
    gong.type = 'triangle';
    gong.frequency.setValueAtTime(220.0, t);
    gong.frequency.exponentialRampToValueAtTime(164.81, t + 0.9);
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.linearRampToValueAtTime(0.24, t + 0.025);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    gong.connect(gg); gg.connect(sfxBus);
    gong.start(t); gong.stop(t + 1.05);
    gong.onended = () => { gong.disconnect(); gg.disconnect(); };

    [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      const st = t + 0.03 + i * 0.048;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 || i === 5 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(i === 5 ? 0.20 : 0.14, st + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, st + (i === 5 ? 0.78 : 0.45));
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.82);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 剑仙破劫（击碎紫霄破劫阵）：破符清脆金鸣 + 惊雷裂空 + 飞升金钟
  function playRitualBreak() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;

    playThunderChain();
    [440.0, 659.25, 880.0, 1318.51, 1760.0].forEach((f, i) => {
      const st = t + 0.02 + i * 0.036;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.18), st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.62);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.66);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 完美弹反冷却瞬充清越回响
  function playParryRefund() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime + 0.06;
    [1174.66, 1760.0].forEach((f, i) => {
      const st = t + i * 0.038;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.11, st + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.20);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 青冥裂空斩（高速折返裂空剑气）：金属撕风带通 + 非谐利剑震颤 + 碧玉裂空余音
  function playRiftSlash() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastRiftSfx < 90) return;
    lastRiftSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.05);

    // Layer 1：高速撕裂风压噪点
    if (noiseBuf) {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.8;
      bp.frequency.setValueAtTime(4200 * j, t);
      bp.frequency.exponentialRampToValueAtTime(760 * j, t + 0.16);
      bp.frequency.exponentialRampToValueAtTime(2400 * j, t + 0.34);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.32, t + 0.008);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.38);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }

    // Layer 2：利剑非谐金铁长啸
    const base = 720 * j;
    [1.0, 2.38, 3.84].forEach((m, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * m, t);
      osc.frequency.exponentialRampToValueAtTime(base * m * 0.78, t + 0.32);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.45), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 - i * 0.04);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.37);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });

    // Layer 3：裂空尾韵碧玉清鸣
    [1318.51, 1975.53].forEach((f, i) => {
      const st = t + 0.025 + i * 0.02;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * j, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.14 / (1 + i * 0.35), st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.44);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.46);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 聚魂鬼灯爆破：青铜幽钟鸣响 + 灵焰震爆低频冲击 + 火星爆裂
  function playLanternBlast() {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - lastLanternSfx < 50) return;
    lastLanternSfx = nowMs;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const j = jitter(0.055);

    // 幽冥青铜钟鸣
    [349.23, 760.0, 1210.0].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * j, t);
      osc.frequency.exponentialRampToValueAtTime(f * j * 0.92, t + 0.38);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.42), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42 - i * 0.05);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t); osc.stop(t + 0.45);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });

    // 低频魂焰轰爆
    const boom = ac.createOscillator();
    const bg = ac.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(164 * j, t);
    boom.frequency.exponentialRampToValueAtTime(42, t + 0.32);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.30, t + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    boom.connect(bg); bg.connect(sfxBus);
    boom.start(t); boom.stop(t + 0.38);
    boom.onended = () => { boom.disconnect(); bg.disconnect(); };

    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(2100 * j, t);
      bp.frequency.exponentialRampToValueAtTime(360, t + 0.28);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.26, t + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.32);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
  }

  // 剑意悬赏达成：明快五声金玉连磬报喜音
  function playBountyComplete() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1567.98].forEach((f, i) => {
      const st = t + i * 0.048;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = i === 0 || i === 4 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(i === 4 ? 0.19 : 0.13, st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, st + (i === 4 ? 0.54 : 0.30));
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.58);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
    });
  }

  // 展开三境化境图鉴：宣纸翻卷轻响 + 玉铃一响
  function playCodexOpen() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    if (pinkBuf) {
      const src = ac.createBufferSource();
      src.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(1400, t);
      bp.frequency.exponentialRampToValueAtTime(2200, t + 0.06);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.10, t + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      src.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      src.start(t); src.stop(t + 0.09);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
    const bell = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(880, t + 0.01);
    bg.gain.setValueAtTime(0.0001, t + 0.01);
    bg.gain.linearRampToValueAtTime(0.11, t + 0.018);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    bell.connect(bg); bg.connect(sfxBus);
    bell.start(t + 0.01); bell.stop(t + 0.26);
    bell.onended = () => { bell.disconnect(); bg.disconnect(); };
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    setMusicAct,
    setNightMode,
    startMusic,
    stopMusic,
    suspendAll,
    resumeAll,
    playSwordGlide,
    playSwordSlice,
    playLotusBurst,
    playLotusShield,
    playPerfectParry,
    playWardBlock,
    playArrayLevelUp,
    playSevenStarAscend,
    playBoonSelect,
    playThunderChain,
    playFrostSlow,
    playArmorCrack,
    playUltimate,
    playActBanner,
    playDamage,
    playSwordVortex,
    playDuoAwaken,
    playRitualBreak,
    playParryRefund,
    playRiftSlash,
    playLanternBlast,
    playBountyComplete,
    playCodexOpen,
  };
}

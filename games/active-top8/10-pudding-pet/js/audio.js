/**
 * 摸摸布丁 · 纯离线 Web Audio 程序化修勾拟声与治愈声景引擎
 * - 拓扑：sfxBus / vocalBus / ambBus -> dcFilter(28Hz) -> masterComp -> masterGain -> destination
 * - 拟声：三共振峰奶狗汪汪、撒娇哼唧、委屈呜咽、鼻尖喷嚏、饼干咔嚓、击掌啪声、鎏金铃铛、甩耳啪嗒、丝绒顺毛、昼夜环境风声
 * - 合规：纯 Web Audio API 零外部素材、高频触发 >=35ms 节流、全生命周期静音挂起
 */

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function createAudioEngine({ initialMuted = false, onMuteChange } = {}) {
  let ctx = null;
  let masterGain = null;
  let masterComp = null;
  let dcFilter = null;
  let sfxBus = null;
  let vocalBus = null;
  let ambBus = null;

  let whiteBuf = null;
  let pinkBuf = null;

  // 持续丝绒撸毛通道
  let rubSrc = null;
  let rubBand = null;
  let rubWarm = null;
  let rubGain = null;

  // 持续满足呼噜通道
  let purrOsc = null;
  let purrLfo = null;
  let purrLfoGain = null;
  let purrGain = null;

  // 持续昼夜微风氛围通道
  let ambSrc = null;
  let ambFilter = null;
  let ambLfo = null;
  let ambLfoGain = null;
  let ambGain = null;

  let muted = !!initialMuted;
  let suspendedByBg = false;
  let breedPitch = 1.0;
  let timeMode = 'day';

  let pantTimer = 0;
  let snoreTimer = 0;
  let cricketTimer = 3.2;

  // 节流时间戳 (ms)，防止叠音爆音与机械复读
  const lastPlayMs = Object.create(null);
  function canTrigger(key, minGapMs = 40) {
    const now = performance.now();
    const prev = lastPlayMs[key] || 0;
    if (now - prev < minGapMs) return false;
    lastPlayMs[key] = now;
    return true;
  }

  function jitter(range = 0.055) {
    return 1 + (Math.random() * 2 - 1) * range;
  }

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();

      dcFilter = ctx.createBiquadFilter();
      dcFilter.type = 'highpass';
      dcFilter.frequency.value = 28;
      dcFilter.Q.value = 0.707;

      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -13;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 7;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0.0001 : 0.92;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.92;

      vocalBus = ctx.createGain();
      vocalBus.gain.value = 1.08;

      ambBus = ctx.createGain();
      ambBus.gain.value = 0.24;

      sfxBus.connect(dcFilter);
      vocalBus.connect(dcFilter);
      ambBus.connect(dcFilter);
      dcFilter.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 一次性烘焙 3 秒无缝白噪与粉红噪声缓冲（零每帧 GC）
      const sr = ctx.sampleRate;
      const len = sr * 3;
      whiteBuf = ctx.createBuffer(1, len, sr);
      const wd = whiteBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        wd[i] = Math.random() * 2 - 1;
      }

      pinkBuf = ctx.createBuffer(1, len, sr);
      const pd = pinkBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        b3 = 0.850 * b3 + w * 0.065;
        pd[i] = clamp((b0 + b1 + b2 + b3 + w * 0.16) * 1.15, -1, 1);
      }
      // 首尾微淡入淡出平滑循环拼接
      const fadeLen = Math.min(2048, len >> 4);
      for (let i = 0; i < fadeLen; i++) {
        const k = i / fadeLen;
        pd[len - fadeLen + i] = pd[len - fadeLen + i] * (1 - k) + pd[i] * k;
      }

      // 持续丝绒撸毛通道
      rubSrc = ctx.createBufferSource();
      rubSrc.buffer = pinkBuf;
      rubSrc.loop = true;
      rubBand = ctx.createBiquadFilter();
      rubBand.type = 'bandpass';
      rubBand.frequency.value = 920;
      rubBand.Q.value = 0.85;
      rubWarm = ctx.createBiquadFilter();
      rubWarm.type = 'lowpass';
      rubWarm.frequency.value = 2200;
      rubGain = ctx.createGain();
      rubGain.gain.value = 0.0001;
      rubSrc.connect(rubBand);
      rubBand.connect(rubWarm);
      rubWarm.connect(rubGain);
      rubGain.connect(sfxBus);
      rubSrc.start();

      // 持续满足贴耳呼噜低鸣通道
      purrOsc = ctx.createOscillator();
      purrOsc.type = 'triangle';
      purrOsc.frequency.value = 54;
      const purrLp = ctx.createBiquadFilter();
      purrLp.type = 'lowpass';
      purrLp.frequency.value = 165;
      purrLfo = ctx.createOscillator();
      purrLfo.type = 'sine';
      purrLfo.frequency.value = 18;
      purrLfoGain = ctx.createGain();
      purrLfoGain.gain.value = 15;
      purrLfo.connect(purrLfoGain);
      purrLfoGain.connect(purrOsc.frequency);
      purrGain = ctx.createGain();
      purrGain.gain.value = 0.0001;
      purrOsc.connect(purrLp);
      purrLp.connect(purrGain);
      purrGain.connect(vocalBus);
      purrOsc.start();
      purrLfo.start();

      // 持续昼夜微风氛围层
      ambSrc = ctx.createBufferSource();
      ambSrc.buffer = pinkBuf;
      ambSrc.loop = true;
      ambFilter = ctx.createBiquadFilter();
      ambFilter.type = 'lowpass';
      ambFilter.frequency.value = 460;
      ambFilter.Q.value = 0.7;
      ambLfo = ctx.createOscillator();
      ambLfo.type = 'sine';
      ambLfo.frequency.value = 0.16;
      ambLfoGain = ctx.createGain();
      ambLfoGain.gain.value = 120;
      ambLfo.connect(ambLfoGain);
      ambLfoGain.connect(ambFilter.frequency);
      ambGain = ctx.createGain();
      ambGain.gain.value = 0.0001;
      ambSrc.connect(ambFilter);
      ambFilter.connect(ambGain);
      ambGain.connect(ambBus);
      ambSrc.start();
      ambLfo.start();

      applyTimeAmbience();
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function applyTimeAmbience() {
    if (!ctx || !ambFilter || !ambGain) return;
    const now = ctx.currentTime;
    if (timeMode === 'night') {
      ambFilter.frequency.setTargetAtTime(280, now, 0.25);
      ambGain.gain.setTargetAtTime(muted ? 0.0001 : 0.14, now, 0.3);
    } else if (timeMode === 'sunset') {
      ambFilter.frequency.setTargetAtTime(390, now, 0.25);
      ambGain.gain.setTargetAtTime(muted ? 0.0001 : 0.17, now, 0.3);
    } else {
      ambFilter.frequency.setTargetAtTime(490, now, 0.25);
      ambGain.gain.setTargetAtTime(muted ? 0.0001 : 0.15, now, 0.3);
    }
  }

  function unlock() {
    const ac = init();
    if (!ac) return;
    if (!muted && !suspendedByBg && ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    if (ambGain && !muted) applyTimeAmbience();
  }

  function setMuted(next) {
    muted = !!next;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.92, ctx.currentTime, 0.018);
    }
    if (!muted && !suspendedByBg) {
      unlock();
    }
    if (onMuteChange) onMuteChange(muted);
  }

  function setBreedPitch(mul) {
    breedPitch = clamp(Number(mul) || 1.0, 0.78, 1.38);
  }

  function setTimeMode(tm) {
    timeMode = tm || 'day';
    applyTimeAmbience();
  }

  function suspend() {
    suspendedByBg = true;
    if (ctx && rubGain && purrGain) {
      const now = ctx.currentTime;
      rubGain.gain.setTargetAtTime(0.0001, now, 0.015);
      purrGain.gain.setTargetAtTime(0.0001, now, 0.015);
    }
    if (ctx && ctx.state !== 'closed') {
      ctx.suspend().catch(() => {});
    }
  }

  function resume() {
    suspendedByBg = false;
    if (!muted && ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playBreath(vol, freq, dur, delay = 0) {
    if (!ctx || muted || !pinkBuf || suspendedByBg) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = pinkBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.85;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f);
    f.connect(g);
    g.connect(vocalBus);
    s.start(t0);
    s.stop(t0 + dur + 0.02);
    s.onended = () => {
      try { s.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {}
    };
  }

  function playNightCricket() {
    if (!ctx || muted || suspendedByBg || ctx.state !== 'running') return;
    const t0 = ctx.currentTime;
    const base = 4250 * jitter(0.03);
    for (let i = 0; i < 3; i++) {
      const d = i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t0 + d);
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.linearRampToValueAtTime(0.032, t0 + d + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.038);
      osc.connect(g);
      g.connect(ambBus);
      osc.start(t0 + d);
      osc.stop(t0 + d + 0.045);
      osc.onended = () => {
        try { osc.disconnect(); g.disconnect(); } catch (_) {}
      };
    }
  }

  function updateContinuous(dt, rubSpeed, againstGrain, joy, sleep) {
    if (!ctx || muted || suspendedByBg || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const targetRub = clamp(rubSpeed * 0.34, 0, 0.34);
    rubGain.gain.setTargetAtTime(targetRub < 0.005 ? 0.0001 : targetRub, now, 0.035);
    rubBand.frequency.setTargetAtTime(840 + rubSpeed * 1250 + againstGrain * 760, now, 0.045);

    const targetPurr = sleep > 0.45
      ? 0.085
      : (joy > 0.32 && rubSpeed > 0.03 ? clamp(joy * 0.11, 0, 0.11) : 0.0001);
    purrGain.gain.setTargetAtTime(targetPurr, now, 0.12);
    purrOsc.frequency.setTargetAtTime(sleep > 0.45 ? 42 : 52 + joy * 12, now, 0.14);
    purrLfo.frequency.setTargetAtTime(sleep > 0.45 ? 4.2 : 17 + joy * 6, now, 0.14);

    if (joy > 0.55 && sleep < 0.2) {
      pantTimer -= dt;
      if (pantTimer <= 0) {
        pantTimer = 0.26 + Math.random() * 0.1;
        playBreath(0.075, 1450 * breedPitch, 0.09);
      }
    } else if (sleep > 0.5) {
      snoreTimer -= dt;
      if (snoreTimer <= 0) {
        snoreTimer = 2.4 + Math.random() * 0.6;
        playBreath(0.07, 360, 0.48);
      }
    }

    if (timeMode === 'night') {
      cricketTimer -= dt;
      if (cricketTimer <= 0) {
        cricketTimer = 4.2 + Math.random() * 5.0;
        playNightCricket();
      }
    }
  }

  /**
   * 鲜活响亮的真实奶狗「汪！汪汪！」
   * 声门锯齿/三角混合 + 三共振峰动态口腔滑音 + 胸腔暖峰 + 呼气瞬态
   */
  function playHappyBark(pitchMul = 1.0, doubleBark = true, crisp = false) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('bark', crisp ? 105 : 130)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const emitBark = (offset, pExtra, durScale = 1.0, volScale = 1.0) => {
      const p = breedPitch * pitchMul * pExtra * jitter(0.045);
      const t0 = ac.currentTime + offset;
      const dur = (crisp ? 0.118 : 0.165) * durScale;

      const osc = ac.createOscillator();
      const sub = ac.createOscillator();
      const chest = ac.createOscillator();
      osc.type = 'sawtooth';
      sub.type = 'triangle';
      chest.type = 'sine';

      const base = 365 * p;
      osc.frequency.setValueAtTime(base * 0.84, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 1.66, t0 + 0.036);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, t0 + dur * 0.56);
      osc.frequency.exponentialRampToValueAtTime(base * 0.88, t0 + dur);

      sub.frequency.setValueAtTime(base * 0.48, t0);
      sub.frequency.exponentialRampToValueAtTime(base * 0.88, t0 + 0.036);
      sub.frequency.exponentialRampToValueAtTime(base * 0.46, t0 + dur);

      chest.frequency.setValueAtTime(base * 0.5, t0);
      chest.frequency.exponentialRampToValueAtTime(base * 0.72, t0 + 0.04);
      chest.frequency.exponentialRampToValueAtTime(base * 0.42, t0 + dur);

      // 口腔三共振峰（开合 "W-a-ng!" 音色）
      const f1 = ac.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.value = 2.4;
      f1.frequency.setValueAtTime(640 * p, t0);
      f1.frequency.exponentialRampToValueAtTime(1220 * p, t0 + 0.042);
      f1.frequency.exponentialRampToValueAtTime(620 * p, t0 + dur);

      const f2 = ac.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.value = 3.2;
      f2.frequency.setValueAtTime(1520 * p, t0);
      f2.frequency.exponentialRampToValueAtTime(2380 * p, t0 + 0.045);
      f2.frequency.exponentialRampToValueAtTime(1320 * p, t0 + dur);

      const f3 = ac.createBiquadFilter();
      f3.type = 'bandpass';
      f3.Q.value = 4.0;
      f3.frequency.setValueAtTime(2800 * p, t0);
      f3.frequency.exponentialRampToValueAtTime(3400 * p, t0 + 0.04);

      const g1 = ac.createGain();
      g1.gain.value = 0.78;
      const g2 = ac.createGain();
      g2.gain.value = 0.56;
      const g3 = ac.createGain();
      g3.gain.value = 0.24;
      const gChest = ac.createGain();
      gChest.gain.value = 0.36;

      const env = ac.createGain();
      const peakVol = 0.62 * volScale;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peakVol, t0 + 0.012);
      env.gain.setValueAtTime(peakVol * 0.92, t0 + 0.048);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.015);

      osc.connect(f1);
      osc.connect(f2);
      osc.connect(f3);
      sub.connect(f1);
      chest.connect(gChest);

      f1.connect(g1); g1.connect(env);
      f2.connect(g2); g2.connect(env);
      f3.connect(g3); g3.connect(env);
      gChest.connect(env);
      env.connect(vocalBus);

      osc.start(t0);
      sub.start(t0);
      chest.start(t0);
      osc.stop(t0 + dur + 0.03);
      sub.stop(t0 + dur + 0.03);
      chest.stop(t0 + dur + 0.03);
      osc.onended = () => {
        try {
          osc.disconnect(); sub.disconnect(); chest.disconnect();
          f1.disconnect(); f2.disconnect(); f3.disconnect();
          g1.disconnect(); g2.disconnect(); g3.disconnect(); gChest.disconnect();
          env.disconnect();
        } catch (_) {}
      };

      // 爆破气声瞬态，赋予真实犬吠口型感
      playBreath(0.18 * volScale, 1580 * p, 0.055, offset);
    };

    emitBark(0, 1.0, crisp ? 0.85 : 0.92, 1.0);
    if (doubleBark) {
      emitBark(crisp ? 0.13 : 0.175, crisp ? 1.18 : 1.13, crisp ? 0.90 : 1.04, 1.05);
    }
  }

  /**
   * 满足撒娇哼唧「呜嗯~」（揉耳/挠下巴/顺毛）
   */
  function playCoo() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('coo', 420)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const p = breedPitch * jitter(0.04);
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const lp = ac.createBiquadFilter();
    const g = ac.createGain();

    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(325 * p, t0);
    osc.frequency.exponentialRampToValueAtTime(470 * p, t0 + 0.11);
    osc.frequency.exponentialRampToValueAtTime(355 * p, t0 + 0.30);

    osc2.frequency.setValueAtTime(650 * p, t0);
    osc2.frequency.exponentialRampToValueAtTime(920 * p, t0 + 0.11);
    osc2.frequency.exponentialRampToValueAtTime(680 * p, t0 + 0.30);

    lp.type = 'lowpass';
    lp.frequency.value = 1180 * p;
    lp.Q.value = 1.6;

    const g2 = ac.createGain();
    g2.gain.value = 0.25;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.28, t0 + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.33);

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(vocalBus);

    osc.start(t0);
    osc2.start(t0);
    osc.stop(t0 + 0.35);
    osc2.stop(t0 + 0.35);
    osc.onended = () => {
      try { osc.disconnect(); osc2.disconnect(); g2.disconnect(); lp.disconnect(); g.disconnect(); } catch (_) {}
    };
  }

  /**
   * 楚楚可怜委屈小奶音「呜呜…嘤~」
   */
  function playWhine() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('whine', 900)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const p = breedPitch * jitter(0.03);
    const emitCry = (offset, fStart, fPeak, fEnd, dur, vol) => {
      const t0 = ac.currentTime + offset;
      const osc = ac.createOscillator();
      const vib = ac.createOscillator();
      const vibG = ac.createGain();
      const bp = ac.createBiquadFilter();
      const g = ac.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(fStart * p, t0);
      osc.frequency.exponentialRampToValueAtTime(fPeak * p, t0 + dur * 0.32);
      osc.frequency.exponentialRampToValueAtTime(fEnd * p, t0 + dur);

      vib.type = 'sine';
      vib.frequency.value = 6.6;
      vibG.gain.value = 22;
      vib.connect(vibG);
      vibG.connect(osc.frequency);

      bp.type = 'lowpass';
      bp.frequency.value = 1650 * p;
      bp.Q.value = 2.0;

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(bp);
      bp.connect(g);
      g.connect(vocalBus);

      osc.start(t0);
      vib.start(t0);
      osc.stop(t0 + dur + 0.03);
      vib.stop(t0 + dur + 0.03);
      osc.onended = () => {
        try { osc.disconnect(); vib.disconnect(); vibG.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {}
      };
    };

    emitCry(0, 690, 950, 560, 0.35, 0.30);
    emitCry(0.37, 650, 820, 490, 0.42, 0.24);
  }

  /**
   * 戳鼻尖「啊-嚏！」呆萌喷嚏
   */
  function playBoop() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('boop', 220)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const p = breedPitch * jitter(0.04);
    const t0 = ac.currentTime;
    // 软萌按鼻波音
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260 * p, t0);
    osc.frequency.exponentialRampToValueAtTime(620 * p, t0 + 0.075);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.32, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    osc.connect(g);
    g.connect(vocalBus);
    osc.start(t0);
    osc.stop(t0 + 0.12);
    osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };

    // 喷嚏呼气瞬态 "嚏！"
    if (whiteBuf) {
      const s = ac.createBufferSource();
      s.buffer = whiteBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900, t0 + 0.11);
      bp.frequency.exponentialRampToValueAtTime(1400, t0 + 0.24);
      bp.Q.value = 1.4;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t0 + 0.11);
      ng.gain.linearRampToValueAtTime(0.42, t0 + 0.125);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      s.connect(bp); bp.connect(ng); ng.connect(vocalBus);
      s.start(t0 + 0.11); s.stop(t0 + 0.27);
      s.onended = () => { try { s.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {} };
    }
  }

  /**
   * 喂饼干「咔嚓咔嚓」酥脆咀嚼声
   */
  function playCrunch() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('crunch', 120)) return;
    const ac = init();
    if (!ac || !whiteBuf) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const bites = [0, 0.145, 0.295];
    bites.forEach((delay, idx) => {
      const bt = t0 + delay;
      const s = ac.createBufferSource();
      s.buffer = whiteBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = (2100 + idx * 340) * jitter(0.08);
      bp.Q.value = 1.3;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, bt);
      g.gain.linearRampToValueAtTime(0.42, bt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.082);
      s.connect(bp); bp.connect(g); g.connect(sfxBus);
      s.start(bt); s.stop(bt + 0.095);
      s.onended = () => { try { s.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };

      // 酥脆低频咬合木质感
      const thump = ac.createOscillator();
      const tg = ac.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(340 * jitter(0.08), bt);
      thump.frequency.exponentialRampToValueAtTime(110, bt + 0.055);
      tg.gain.setValueAtTime(0.0001, bt);
      tg.gain.linearRampToValueAtTime(0.24, bt + 0.005);
      tg.gain.exponentialRampToValueAtTime(0.0001, bt + 0.06);
      thump.connect(tg); tg.connect(sfxBus);
      thump.start(bt); thump.stop(bt + 0.07);
      thump.onended = () => { try { thump.disconnect(); tg.disconnect(); } catch (_) {} };
    });
  }

  /**
   * 抛出小饼干轻盈呼啸声
   */
  function playToss() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('toss', 60)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, t0);
    osc.frequency.exponentialRampToValueAtTime(760, t0 + 0.12);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.18, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
    osc.connect(g); g.connect(sfxBus);
    osc.start(t0); osc.stop(t0 + 0.16);
    osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  /**
   * 五声音阶连击上扬暖音（空接饼干连击 / 三连击掌大满贯）
   */
  const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
  function playPentatonicCombo(step = 1, isGrandSlam = false) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('penta', 50)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const idx = clamp(step - 1, 0, PENTATONIC.length - 1);
    const notes = isGrandSlam
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
      : [PENTATONIC[idx], PENTATONIC[minIdx(idx + 2, PENTATONIC.length - 1)]];

    notes.forEach((f, i) => {
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.value = f;
      osc2.frequency.value = f * 2;
      const g2 = ac.createGain();
      g2.gain.value = 0.18;
      const start = t0 + i * (isGrandSlam ? 0.048 : 0.042);
      const dur = isGrandSlam ? 0.42 : 0.28;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(isGrandSlam ? 0.17 : 0.16, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(sfxBus);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.02);
      osc2.stop(start + dur + 0.02);
      osc.onended = () => { try { osc.disconnect(); osc2.disconnect(); g2.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  function minIdx(a, b) {
    return a < b ? a : b;
  }

  /**
   * 落地嗅嗅小饼干软萌双鼻音
   */
  function playSniff() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('sniff', 180)) return;
    const ac = init();
    if (!ac || !pinkBuf) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    playBreath(0.16, 1780 * breedPitch, 0.075, 0);
    playBreath(0.18, 2050 * breedPitch, 0.082, 0.12);
  }

  /**
   * 完美空接暴击音（清脆咬合 + 五声音阶连击上扬）
   */
  function playAirCatch(combo = 1) {
    if (muted || suspendedByBg) return;
    playCrunch();
    playPentatonicCombo(combo, combo >= 3);
  }

  /**
   * 未解锁穿搭轻晃木质提示音
   */
  function playLockBump() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('lockbump', 120)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t0);
    osc.frequency.exponentialRampToValueAtTime(145, t0 + 0.09);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.20, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t0);
    osc.stop(t0 + 0.12);
    osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
  }

  /**
   * 击掌「啪！」+ 升调五声音阶清脆击掌反馈（1/3左爪 -> 2/3右爪 -> 3/3双爪大满贯！）
   */
  function playHighFive(comboStep = 1) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('highfive', 130)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const step = clamp(comboStep, 1, 3);
    const t0 = ac.currentTime;
    const pitchBoost = 1 + (step - 1) * 0.16;
    if (whiteBuf) {
      const s = ac.createBufferSource();
      s.buffer = whiteBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1120 * pitchBoost;
      bp.Q.value = 1.1;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(step === 3 ? 0.62 : 0.52, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.10);
      s.connect(bp); bp.connect(g); g.connect(sfxBus);
      s.start(t0); s.stop(t0 + 0.115);
      s.onended = () => { try { s.disconnect(); bp.disconnect(); g.disconnect(); } catch (_) {} };
    }
    const pop = ac.createOscillator();
    const pg = ac.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(205 * pitchBoost, t0);
    pop.frequency.exponentialRampToValueAtTime(92 * pitchBoost, t0 + 0.075);
    pg.gain.setValueAtTime(0.0001, t0);
    pg.gain.linearRampToValueAtTime(0.36, t0 + 0.005);
    pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
    pop.connect(pg); pg.connect(sfxBus);
    pop.start(t0); pop.stop(t0 + 0.095);
    pop.onended = () => { try { pop.disconnect(); pg.disconnect(); } catch (_) {} };

    playPentatonicCombo(step * 2 - 1, step >= 3);
  }

  /**
   * 清脆鎏金红绳铃铛（非谐模态正弦 + 高频金属珠瞬态）
   */
  function playBell(intensity = 1.0) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('bell', 95)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const vol = clamp(0.18 * intensity, 0.10, 0.25);
    const root = 1660 * jitter(0.06);
    const ratios = [1.0, 1.49, 2.14, 2.93, 3.88];
    ratios.forEach((r, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(root * r, t0);
      osc.frequency.exponentialRampToValueAtTime(root * r * 0.992, t0 + 0.40 - i * 0.045);
      const amp = vol / Math.pow(1.42, i);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.44 - i * 0.05);
      osc.connect(g); g.connect(sfxBus);
      osc.start(t0); osc.stop(t0 + 0.47 - i * 0.05);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });

    if (whiteBuf) {
      const s = ac.createBufferSource();
      s.buffer = whiteBuf;
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4600;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(0.12 * intensity, t0 + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
      s.connect(hp); hp.connect(ng); ng.connect(sfxBus);
      s.start(t0); s.stop(t0 + 0.055);
      s.onended = () => { try { s.disconnect(); hp.disconnect(); ng.disconnect(); } catch (_) {} };
    }
  }

  /**
   * 甩头抖毛「啪嗒啪嗒」绒耳声
   */
  function playRuffle() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('ruffle', 350)) return;
    const ac = init();
    if (!ac || !pinkBuf) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    for (let i = 0; i < 5; i++) {
      const d = i * 0.088;
      const s = ac.createBufferSource();
      s.buffer = pinkBuf;
      const lp = ac.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 620 + i * 75;
      lp.Q.value = 0.9;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.linearRampToValueAtTime(0.36, t0 + d + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.082);
      s.connect(lp); lp.connect(g); g.connect(sfxBus);
      s.start(t0 + d); s.stop(t0 + d + 0.095);
      s.onended = () => { try { s.disconnect(); lp.disconnect(); g.disconnect(); } catch (_) {} };
    }
  }

  /**
   * 复古拍立得快门「咔嚓」声
   */
  function playShutter() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('shutter', 160)) return;
    const ac = init();
    if (!ac || !whiteBuf) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    [0, 0.058].forEach((d, idx) => {
      const s = ac.createBufferSource();
      s.buffer = whiteBuf;
      const hp = ac.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = idx === 0 ? 2200 : 1450;
      hp.Q.value = 1.0;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.linearRampToValueAtTime(0.30, t0 + d + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.048);
      s.connect(hp); hp.connect(g); g.connect(sfxBus);
      s.start(t0 + d); s.stop(t0 + d + 0.06);
      s.onended = () => { try { s.disconnect(); hp.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  /**
   * 心愿达成 / 升级暖音铃声（大三和弦琶音）
   */
  function playChime(pitchMul = 1.0) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('chime', 80)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * pitchMul;
      const start = t0 + i * 0.055;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      osc.connect(g); g.connect(sfxBus);
      osc.start(start); osc.stop(start + 0.36);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  /**
   * 翻肚皮 Fever 启动欢呼竖琴琶音（五声上扬 + 星光和弦）
   */
  function playFeverStart() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('feverStart', 220)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      const osc = ac.createOscillator();
      const harm = ac.createOscillator();
      const g = ac.createGain();
      const hg = ac.createGain();
      osc.type = 'sine';
      harm.type = 'triangle';
      osc.frequency.value = f;
      harm.frequency.value = f * 2;
      hg.gain.value = 0.2;
      const start = t0 + i * 0.044;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.15, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(g);
      harm.connect(hg);
      hg.connect(g);
      g.connect(sfxBus);
      osc.start(start);
      harm.start(start);
      osc.stop(start + 0.44);
      harm.stop(start + 0.44);
      osc.onended = () => { try { osc.disconnect(); harm.disconnect(); hg.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  /**
   * 翻肚皮狂挠：咯咯蹬腿俏皮奶声 + 升调五声星尘音
   */
  function playBellyGiggle(combo = 1) {
    if (muted || suspendedByBg) return;
    if (!canTrigger('bellyGiggle', 65)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const step = clamp((combo - 1) % PENTATONIC.length, 0, PENTATONIC.length - 1);
    const octave = combo > 7 ? 1.25 : 1.0;

    // 俏皮五声星尘叮咚
    const f = PENTATONIC[step] * octave * jitter(0.025);
    const bell = ac.createOscillator();
    const bg = ac.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(f, t0);
    bell.frequency.exponentialRampToValueAtTime(f * 1.03, t0 + 0.14);
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.linearRampToValueAtTime(0.14, t0 + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    bell.connect(bg);
    bg.connect(sfxBus);
    bell.start(t0);
    bell.stop(t0 + 0.24);
    bell.onended = () => { try { bell.disconnect(); bg.disconnect(); } catch (_) {} };

    // 软萌咯咯哼笑（短促上扬元音滑音）
    if (combo % 2 === 1) {
      const p = breedPitch * jitter(0.04);
      const v = ac.createOscillator();
      const lp = ac.createBiquadFilter();
      const vg = ac.createGain();
      v.type = 'triangle';
      v.frequency.setValueAtTime(410 * p, t0);
      v.frequency.exponentialRampToValueAtTime(660 * p, t0 + 0.055);
      v.frequency.exponentialRampToValueAtTime(480 * p, t0 + 0.11);
      lp.type = 'lowpass';
      lp.frequency.value = 1480 * p;
      vg.gain.setValueAtTime(0.0001, t0);
      vg.gain.linearRampToValueAtTime(0.18, t0 + 0.014);
      vg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      v.connect(lp);
      lp.connect(vg);
      vg.connect(vocalBus);
      v.start(t0);
      v.stop(t0 + 0.13);
      v.onended = () => { try { v.disconnect(); lp.disconnect(); vg.disconnect(); } catch (_) {} };
    }
  }

  /**
   * 拍立得加盖可爱手账印章「咔哒 + 叮」
   */
  function playStamp() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('stamp', 80)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    // 木质印章压纸瞬态
    const th = ac.createOscillator();
    const tg = ac.createGain();
    th.type = 'triangle';
    th.frequency.setValueAtTime(210, t0);
    th.frequency.exponentialRampToValueAtTime(86, t0 + 0.065);
    tg.gain.setValueAtTime(0.0001, t0);
    tg.gain.linearRampToValueAtTime(0.32, t0 + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
    th.connect(tg);
    tg.connect(sfxBus);
    th.start(t0);
    th.stop(t0 + 0.085);
    th.onended = () => { try { th.disconnect(); tg.disconnect(); } catch (_) {} };

    if (pinkBuf) {
      const s = ac.createBufferSource();
      s.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 1.4;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(0.22, t0 + 0.006);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048);
      s.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      s.start(t0); s.stop(t0 + 0.056);
      s.onended = () => { try { s.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {} };
    }

    // 亮晶晶完成音
    const d = ac.createOscillator();
    const dg = ac.createGain();
    d.type = 'sine';
    d.frequency.setValueAtTime(880 * jitter(0.03), t0 + 0.04);
    d.frequency.exponentialRampToValueAtTime(1174.66, t0 + 0.14);
    dg.gain.setValueAtTime(0.0001, t0 + 0.04);
    dg.gain.linearRampToValueAtTime(0.14, t0 + 0.05);
    dg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    d.connect(dg); dg.connect(sfxBus);
    d.start(t0 + 0.04); d.stop(t0 + 0.24);
    d.onended = () => { try { d.disconnect(); dg.disconnect(); } catch (_) {} };
  }

  /**
   * 更换软垫布艺：柔软绒布轻拂声 + 温馨双音
   */
  function playCushionSwap() {
    if (muted || suspendedByBg) return;
    if (!canTrigger('cushionSwap', 120)) return;
    const ac = init();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    if (pinkBuf) {
      const s = ac.createBufferSource();
      s.buffer = pinkBuf;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, t0);
      bp.frequency.exponentialRampToValueAtTime(1350, t0 + 0.11);
      bp.Q.value = 0.9;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(0.20, t0 + 0.03);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      s.connect(bp); bp.connect(ng); ng.connect(sfxBus);
      s.start(t0); s.stop(t0 + 0.16);
      s.onended = () => { try { s.disconnect(); bp.disconnect(); ng.disconnect(); } catch (_) {} };
    }

    [587.33, 880.0].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const st = t0 + i * 0.06;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.13, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.24);
      osc.connect(g); g.connect(sfxBus);
      osc.start(st); osc.stop(st + 0.26);
      osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    });
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    setBreedPitch,
    setTimeMode,
    suspend,
    resume,
    updateContinuous,
    playHappyBark,
    playYip: (p = 1.06, crisp = false) => playHappyBark(p, false, crisp),
    playCoo,
    playWhine,
    playBoop,
    playCrunch,
    playToss,
    playSniff,
    playAirCatch,
    playPentatonicCombo,
    playLockBump,
    playHighFive,
    playBell,
    playRuffle,
    playShutter,
    playChime,
    playFeverStart,
    playBellyGiggle,
    playStamp,
    playCushionSwap,
  };
}

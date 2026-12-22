(function (global) {
  'use strict';

  const Caotai = global.Caotai || (global.Caotai = {});

  const BPM = 112;
  const T_BEAT = 60 / BPM;       // 0.535714s
  const T_16 = T_BEAT / 4;       // 0.133929s
  const T_32 = T_BEAT / 8;       // 0.066964s
  const DELTA_64 = T_BEAT / 16;  // 0.033482s (< 35ms!)
  const LOOKAHEAD_MS = 25;
  const SCHEDULE_AHEAD_SEC = 0.112;

  // Complete 8-Bar A-A' 112 BPM Lounge Bossa Nova:
  // Section A  (Bars 0-3): Cmaj9 -> Am9 -> Dm9 -> G13 (4-beat walking bass)
  // Section A' (Bars 4-7): Cmaj9 -> A9 (sunlit lift) -> Dm9 -> G13b9 (4-beat chromatic walking turnaround)
  const CHORD_BARS = [
    { // Bar 0 (A1): Cmaj9
      bassRoot: 65.41,   // C2
      bassFifth: 98.00,  // G2
      walkMid: 73.42,    // D2
      walkUp: 61.74,     // B1 -> A1
      voicing: [164.81, 196.00, 246.94, 293.66],          // E3 G3 B3 D4
      guzheng: [392.00, 493.88, 587.33, 659.25, 783.99],  // G4 B4 D5 E5 G5
    },
    { // Bar 1 (A2): Am9
      bassRoot: 55.00,   // A1
      bassFifth: 82.41,  // E2
      walkMid: 65.41,    // C2
      walkUp: 69.30,     // C#2 -> D2
      voicing: [196.00, 246.94, 261.63, 329.63],          // G3 B3 C4 E4
      guzheng: [329.63, 392.00, 493.88, 523.25, 659.25],  // E4 G4 B4 C5 E5
    },
    { // Bar 2 (A3): Dm9
      bassRoot: 73.42,   // D2
      bassFifth: 110.00, // A2
      walkMid: 82.41,    // E2
      walkUp: 65.41,     // C2 -> G1
      voicing: [174.61, 220.00, 261.63, 329.63],          // F3 A3 C4 E4
      guzheng: [440.00, 523.25, 587.33, 659.25, 698.46],  // A4 C5 D5 E5 F5
    },
    { // Bar 3 (A4): G13 with 4-beat walking bass transition
      bassRoot: 49.00,   // G1
      bassFifth: 73.42,  // D2
      walkMid: 55.00,    // A1
      walkUp: 61.74,     // B1 -> C2
      isWalkBar: true,
      voicing: [174.61, 220.00, 246.94, 329.63],          // F3 A3 B3 E4
      guzheng: [392.00, 440.00, 493.88, 587.33, 659.25],  // G4 A4 B4 D5 E5
    },
    { // Bar 4 (A'1): Cmaj9 bright inversion
      bassRoot: 65.41,   // C2
      bassFifth: 98.00,  // G2
      walkMid: 73.42,    // D2
      walkUp: 58.27,     // Bb1 -> A1
      voicing: [196.00, 246.94, 293.66, 329.63],          // G3 B3 D4 E4
      guzheng: [523.25, 587.33, 659.25, 783.99, 987.77],  // C5 D5 E5 G5 B5
    },
    { // Bar 5 (A'2): A9 sunlit secondary-dominant lift
      bassRoot: 55.00,   // A1
      bassFifth: 82.41,  // E2
      walkMid: 65.41,    // C2
      walkUp: 69.30,     // C#2 -> D2
      voicing: [196.00, 246.94, 277.18, 329.63],          // G3 B3 C#4 E4 (A9)
      guzheng: [440.00, 493.88, 554.37, 659.25, 783.99],  // A4 B4 C#5 E5 G5
    },
    { // Bar 6 (A'3): Dm9 with Ab1 chromatic slide into G1
      bassRoot: 73.42,   // D2
      bassFifth: 110.00, // A2
      walkMid: 82.41,    // E2
      walkUp: 51.91,     // Ab1 -> G1
      voicing: [174.61, 220.00, 261.63, 349.23],          // F3 A3 C4 F4
      guzheng: [440.00, 523.25, 587.33, 659.25, 880.00],  // A4 C5 D5 E5 A5
    },
    { // Bar 7 (A'4): G13b9 jazz turnaround with 4-beat walking bass
      bassRoot: 49.00,   // G1
      bassFifth: 73.42,  // D2
      walkMid: 58.27,    // Bb1
      walkUp: 61.74,     // B1 -> C2
      isWalkBar: true,
      voicing: [174.61, 207.65, 246.94, 329.63],          // F3 Ab3 B3 E4 (G13b9)
      guzheng: [392.00, 493.88, 587.33, 659.25, 783.99],  // G4 B4 D5 E5 G5
    },
  ];

  // Playful, hum-worthy 8-bar A-A' courtyard lead melody harmonized cleanly with Bar 5 A9 & Bar 7 G13b9
  const LEAD_MELODY_BARS = [
    // Section A: sunny syncopated courtyard motif
    [
      { s: 2, f: 659.25, d: 2.2 },  // E5
      { s: 5, f: 587.33, d: 1.8 },  // D5
      { s: 8, f: 523.25, d: 2.4 },  // C5
      { s: 12, f: 587.33, d: 2.6 }, // D5
    ],
    [
      { s: 2, f: 493.88, d: 2.2 },  // B4
      { s: 6, f: 523.25, d: 2.0 },  // C5
      { s: 10, f: 659.25, d: 3.0 }, // E5
    ],
    [
      { s: 0, f: 659.25, d: 2.0 },  // E5
      { s: 3, f: 587.33, d: 2.2 },  // D5
      { s: 6, f: 523.25, d: 1.8 },  // C5
      { s: 10, f: 440.00, d: 3.0 }, // A4
    ],
    [
      { s: 2, f: 493.88, d: 2.0 },  // B4
      { s: 6, f: 587.33, d: 2.2 },  // D5
      { s: 11, f: 659.25, d: 2.2 }, // E5 pickup
    ],
    // Section A': cheeky lift up to G5, sunlit C#5 on Bar 5 A9, smooth G13b9 cadence home
    [
      { s: 0, f: 783.99, d: 2.6 },  // G5
      { s: 4, f: 659.25, d: 1.8 },  // E5
      { s: 7, f: 587.33, d: 2.2 },  // D5
      { s: 12, f: 659.25, d: 2.4 }, // E5
    ],
    [
      { s: 2, f: 554.37, d: 2.2 },  // C#5 (shimmers on A9!)
      { s: 5, f: 587.33, d: 1.8 },  // D5
      { s: 8, f: 659.25, d: 2.4 },  // E5
      { s: 13, f: 783.99, d: 2.0 }, // G5
    ],
    [
      { s: 0, f: 698.46, d: 2.2 },  // F5
      { s: 3, f: 659.25, d: 2.0 },  // E5
      { s: 6, f: 587.33, d: 2.4 },  // D5
      { s: 10, f: 523.25, d: 2.6 }, // C5
    ],
    [
      { s: 0, f: 587.33, d: 2.2 },  // D5
      { s: 4, f: 493.88, d: 2.0 },  // B4
      { s: 8, f: 659.25, d: 2.2 },  // E5 (13th color over G13b9)
      { s: 12, f: 523.25, d: 2.6 }, // C5 warm home
    ],
  ];

  // 2-Bar (32-step) call-and-response comedic Mini-Suona motif strictly capped in D4-A4 (293.66 - 440.00 Hz)
  const SUONA_PATTERN_2BAR = [
    // Bar 1 (Call): frantic rising eyebrow hook
    { f: 392.00, dur: 1.4, scoop: 1 },  // 0: G4
    null,
    { f: 440.00, dur: 1.0, scoop: 1 },  // 2: A4
    { f: 392.00, dur: 0.9, scoop: -1 }, // 3: G4
    { f: 329.63, dur: 1.5, scoop: 1 },  // 4: E4
    null,
    { f: 293.66, dur: 1.0, scoop: -1 }, // 6: D4
    { f: 329.63, dur: 1.0, scoop: 1 },  // 7: E4
    { f: 392.00, dur: 1.1, scoop: 1 },  // 8: G4
    { f: 440.00, dur: 1.4, scoop: 1 },  // 9: A4
    null,
    { f: 392.00, dur: 1.0, scoop: -1 }, // 11: G4
    { f: 329.63, dur: 1.6, scoop: -1 }, // 12: E4
    null,
    { f: 293.66, dur: 1.1, scoop: 1 },  // 14: D4
    null,
    // Bar 2 (Response): cheeky hiccup answer
    { f: 329.63, dur: 1.2, scoop: 1 },  // 16: E4
    null,
    { f: 392.00, dur: 1.0, scoop: 1 },  // 18: G4
    { f: 440.00, dur: 1.3, scoop: 1 },  // 19: A4
    null,
    { f: 392.00, dur: 0.9, scoop: -1 }, // 21: G4
    { f: 349.23, dur: 1.2, scoop: 1 },  // 22: F4
    null,
    { f: 392.00, dur: 1.0, scoop: 1 },  // 24: G4
    { f: 329.63, dur: 1.1, scoop: -1 }, // 25: E4
    { f: 293.66, dur: 1.4, scoop: -1 }, // 26: D4
    null,
    { f: 329.63, dur: 1.0, scoop: 1 },  // 28: E4
    { f: 392.00, dur: 1.5, scoop: 1 },  // 29: G4
    null,
    null,
  ];

  // Lydian ascending seal scale: C5 D5 E5 F#5 G5 A5 B5 C6
  const LYDIAN_SCALE = [523.25, 587.33, 659.25, 739.99, 783.99, 880.00, 987.77, 1046.50];

  // Cmaj9 harp/guzheng glissando for 90ms teacup catch (pre-warmed at init!)
  const HARP_GLISS = [523.25, 587.33, 659.25, 783.99, 987.77, 1174.66];

  // Consecutive centered-landing harmonic micro-chime (pentatonic climb)
  const CENTER_STREAK_NOTES = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];

  function createAudioEngine() {
    let ctx = null;
    let masterGain = null;
    let dcBlockHPF = null;
    let softClipper = null;
    let masterComp = null;

    let sfxBus = null;
    let ambBus = null;
    let cueBus = null;
    let musicDuck = null;
    let musicCalmBus = null;
    let calmErBus = null;
    let melodyBus = null;
    const beatStateOut = { beatPhase: 0, barPhase: 0, beatPulse: 0, beatIndex: 0 };
    let guzhengBus = null;
    let panicDrumBus = null;
    let suonaDuck = null;
    let suonaBus = null;

    // Static zero-GC stereo placement inputs (created once in ensureContext)
    let claveIn = null;
    let congaIn = null;
    let marimbaIn = null;
    let shakerIn = null;
    let guzhengIn = null;

    // Dual isolated 3-tap stereo Courtyard Early Reflections (19ms / 34ms / 53ms -> 2800Hz LPF -> -14dB)
    let musicErSend = null;
    let cueErSend = null;

    // Ear-safe Dual-Formant Mini-Suona shared chain
    let suonaInput = null;
    let suonaFormantA = null;
    let suonaFormantB = null;
    let suonaFormantBGain = null;
    let suonaLPF1 = null;
    let suonaLPF2 = null;
    let suonaWave = null;
    let activeSuonaRelease = null;

    // Continuous subtle wind breeze bed (strictly tied to scheduler lifecycle, stopped on mute/pause/background!)
    let windSrc = null;
    let windFilter = null;
    let windGain = null;

    // Pre-baked DC-free offline audio buffers
    let pinkNoiseBuf = null;
    let whiteNoiseBuf = null;
    const ksBuffers = Object.create(null);

    // State & musical clock
    let muted = false;
    const masterVol = 0.944; // squared = 0.8911; paired with 0.85 tanh ceiling => peak ~ -2.88 dBFS, RMS ~ -19.1..-18.5 dBFS
    let isPlayingState = false;
    let isBackgrounded = false;
    let schedulerId = 0;
    let nextStepTime = 0;
    let stepIndex = 0; // 0..127 (8 bars of 16th notes)
    let beatEpoch = 0;
    const fallbackStartMs = performance.now();

    let currentPanic = false;
    let currentCoyote = false;
    let currentAltitudeTier = 0;
    let currentAltRatio = 0;

    // Dirty-check cache (eliminates redundant 60fps setTargetAtTime calls!)
    const busCache = {
      guzheng: -1,
      panicDrum: -1,
      suona: -1,
      calm: -1,
      melody: -1,
      windGain: -1,
      windFreq: -1,
    };

    const lastTriggerMs = Object.create(null);

    function canTrigger(tag, minGapMs) {
      const now = performance.now();
      const prev = lastTriggerMs[tag] || -9999;
      if (now - prev < (minGapMs || 30)) return false;
      lastTriggerMs[tag] = now;
      return true;
    }

    function jitterPitch(freq) {
      return freq * (0.95 + Math.random() * 0.10);
    }

    function makeSoftClipCurve() {
      const n = 2048;
      const curve = new Float32Array(n);
      const ceiling = 0.85;
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / (n - 1) - 1;
        curve[i] = Math.tanh(x * 1.38) * ceiling;
      }
      return curve;
    }

    // DC-free white noise + 40ms seamless crossfaded DC-free pink noise
    function buildNoiseBuffers(ac) {
      const sr = ac.sampleRate;
      const wLen = Math.floor(sr * 3.2);
      const pLen = Math.floor(sr * 3.5);
      const wb = ac.createBuffer(1, wLen, sr);
      const pb = ac.createBuffer(1, pLen, sr);
      const wd = wb.getChannelData(0);
      const pd = pb.getChannelData(0);

      let wSum = 0;
      for (let i = 0; i < wLen; i++) {
        const white = Math.random() * 2 - 1;
        wd[i] = white;
        wSum += white;
      }
      const wMean = wSum / wLen;
      for (let i = 0; i < wLen; i++) wd[i] -= wMean;

      let p0 = 0, p1 = 0, p2 = 0, p3 = 0, p4 = 0, p5 = 0, p6 = 0;
      for (let i = 0; i < pLen; i++) {
        const white = Math.random() * 2 - 1;
        p0 = 0.99886 * p0 + white * 0.0555179;
        p1 = 0.99332 * p1 + white * 0.0750759;
        p2 = 0.96900 * p2 + white * 0.1538520;
        p3 = 0.86650 * p3 + white * 0.3104856;
        p4 = 0.55000 * p4 + white * 0.5329522;
        p5 = -0.7616 * p5 - white * 0.0168980;
        pd[i] = (p0 + p1 + p2 + p3 + p4 + p5 + p6 + white * 0.5362) * 0.11;
        p6 = white * 0.115926;
      }
      // 40ms seamless loop crossfade so wind ambience never clicks at 3.5s wrap
      const fadeLen = Math.min(Math.floor(sr * 0.04), Math.floor(pLen * 0.04));
      for (let i = 0; i < fadeLen; i++) {
        const alpha = i / fadeLen;
        pd[pLen - fadeLen + i] = pd[pLen - fadeLen + i] * (1 - alpha) + pd[i] * alpha;
      }
      // Exact mean subtraction guarantees DC = 0.00000
      let pSum = 0;
      for (let i = 0; i < pLen; i++) pSum += pd[i];
      const pMean = pSum / pLen;
      for (let i = 0; i < pLen; i++) pd[i] -= pMean;

      whiteNoiseBuf = wb;
      pinkNoiseBuf = pb;
    }

    // 1-pole Allpass fractional-delay Karplus-Strong plucked Guzheng string (peak-norm 0.88, DC = 0.0)
    function bakeKarplusStrong(ac, freq, durSec) {
      const sr = ac.sampleRate;
      const totalSamples = Math.floor(sr * durSec);
      const buf = ac.createBuffer(1, totalSamples, sr);
      const out = buf.getChannelData(0);

      // Account for 0.5-sample phase delay of the 2-point loop lowpass filter + Thiran pole stability guard
      const delayTotal = Math.max(2.1, sr / freq - 0.5);
      let N = Math.max(2, Math.floor(delayTotal));
      let frac = delayTotal - N;
      if (frac < 0.2 && N > 2) {
        N -= 1;
        frac += 1;
      }
      const allpassC = (1 - frac) / (1 + frac);
      const ring = new Float32Array(N);

      // Silk-string plucked excitation burst (zero-mean shaped)
      let lp = 0;
      let excSum = 0;
      for (let i = 0; i < N; i++) {
        const w = Math.random() * 2 - 1;
        lp = lp * 0.44 + w * 0.56;
        ring[i] = lp * 0.86;
        excSum += ring[i];
      }
      const excMean = excSum / N;
      for (let i = 0; i < N; i++) ring[i] -= excMean;

      const decay = freq > 720 ? 0.9935 : 0.9958;
      let ptr = 0;
      let prevRaw = 0;
      let prevFilt = 0;
      let prevApOut = 0;
      const fadeStart = Math.floor(totalSamples * 0.84);
      let sum = 0;

      for (let s = 0; s < totalSamples; s++) {
        const raw = ring[ptr];
        const filtered = 0.5 * (raw + prevRaw) * decay;
        prevRaw = raw;

        // 1-pole allpass fractional delay: y[n] = c * x[n] + x[n-1] - c * y[n-1]
        const apOut = allpassC * filtered + prevFilt - allpassC * prevApOut;
        prevFilt = filtered;
        prevApOut = apOut;
        ring[ptr] = apOut;

        let sample = apOut;
        if (s > fadeStart) {
          sample *= (totalSamples - s) / (totalSamples - fadeStart);
        }
        out[s] = sample;
        sum += sample;
        ptr = (ptr + 1) % N;
      }

      // Exact DC removal followed by crisp peak normalization to 0.88
      const mean = sum / totalSamples;
      let maxAbs = 0.0001;
      for (let s = 0; s < totalSamples; s++) {
        const v = out[s] - mean;
        out[s] = v;
        const a = Math.abs(v);
        if (a > maxAbs) maxAbs = a;
      }
      const norm = 0.88 / maxAbs;
      for (let s = 0; s < totalSamples; s++) {
        out[s] *= norm;
      }
      return buf;
    }

    function getKSBuffer(freq) {
      const key = Math.round(freq * 10);
      if (!ksBuffers[key] && ctx) {
        ksBuffers[key] = bakeKarplusStrong(ctx, freq, 0.95);
      }
      return ksBuffers[key];
    }

    function buildSuonaWave(ac) {
      const harmonics = 12;
      const real = new Float32Array(harmonics + 1);
      const imag = new Float32Array(harmonics + 1);
      const weights = [0, 1.0, 0.72, 0.88, 0.56, 0.62, 0.42, 0.36, 0.24, 0.18, 0.12, 0.08, 0.05];
      for (let k = 1; k <= harmonics; k++) {
        imag[k] = weights[k];
      }
      suonaWave = ac.createPeriodicWave(real, imag, { disableNormalization: false });
    }

    // Isolated 3-Tap Stereo Courtyard Early Reflections (19ms / 34ms / 53ms -> 2800Hz LPF -> -14dB)
    function createCourtyardER(ac, destNode, wetGainVal, hasStereoPan) {
      const send = ac.createGain();
      send.gain.value = 1.0;

      const dampLPF = ac.createBiquadFilter();
      dampLPF.type = 'lowpass';
      dampLPF.frequency.value = 2800;
      dampLPF.Q.value = 0.707;

      const wetOut = ac.createGain();
      wetOut.gain.value = wetGainVal;

      const taps = [
        { delay: 0.019, gain: 0.54, pan: -0.58 },
        { delay: 0.034, gain: 0.38, pan: 0.58 },
        { delay: 0.053, gain: 0.26, pan: -0.24 },
      ];
      for (let i = 0; i < taps.length; i++) {
        const dNode = ac.createDelay(0.1);
        dNode.delayTime.value = taps[i].delay;
        const gNode = ac.createGain();
        gNode.gain.value = taps[i].gain;
        send.connect(dNode);
        dNode.connect(gNode);
        if (hasStereoPan) {
          const pNode = ac.createStereoPanner();
          pNode.pan.value = taps[i].pan;
          gNode.connect(pNode);
          pNode.connect(dampLPF);
        } else {
          gNode.connect(dampLPF);
        }
      }
      dampLPF.connect(wetOut);
      wetOut.connect(destNode);
      return send;
    }

    function startWindBed() {
      if (!ctx || !pinkNoiseBuf || !windFilter || windSrc || muted || isBackgrounded) return;
      try {
        windSrc = ctx.createBufferSource();
        windSrc.buffer = pinkNoiseBuf;
        windSrc.loop = true;
        windSrc.connect(windFilter);
        windSrc.start(ctx.currentTime + 0.01);
      } catch (_) {
        windSrc = null;
      }
    }

    function stopWindBed() {
      if (windSrc) {
        try {
          windSrc.stop();
          windSrc.disconnect();
        } catch (_) {}
        windSrc = null;
      }
    }

    function resetBusCache() {
      busCache.guzheng = -1;
      busCache.panicDrum = -1;
      busCache.suona = -1;
      busCache.calm = -1;
      busCache.melody = -1;
      busCache.windGain = -1;
      busCache.windFreq = -1;
    }

    function ensureContext() {
      if (ctx) return true;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        ctx = new AC();
      } catch (_) {
        return false;
      }

      buildNoiseBuffers(ctx);
      buildSuonaWave(ctx);
      const hasStereoPan = typeof ctx.createStereoPanner === 'function';

      // STRICT Master Bus Order:
      // masterComp (-12dB, 8:1) -> softClipper (tanh) -> dcBlockHPF (28Hz) -> masterGain -> destination
      // (cueBus bypasses masterComp and feeds softClipper directly!)
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      softClipper = ctx.createWaveShaper();
      softClipper.curve = makeSoftClipCurve();
      softClipper.oversample = '2x';

      dcBlockHPF = ctx.createBiquadFilter();
      dcBlockHPF.type = 'highpass';
      dcBlockHPF.frequency.value = 28;
      dcBlockHPF.Q.value = 0.707;

      masterGain = ctx.createGain();
      const targetVol = muted ? 0 : masterVol * masterVol;
      masterGain.gain.setValueAtTime(targetVol, ctx.currentTime);

      masterComp.connect(softClipper);
      softClipper.connect(dcBlockHPF);
      dcBlockHPF.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Cue bus + isolated Cue ER bank bypass masterComp (zero drum pumping, zero 90ms duck bleed!)
      cueBus = ctx.createGain();
      cueBus.gain.value = 0.94;
      cueBus.connect(softClipper);
      cueErSend = createCourtyardER(ctx, cueBus, 0.20, hasStereoPan);

      // SFX & Ambience buses -> masterComp
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 1.06;
      sfxBus.connect(masterComp);

      ambBus = ctx.createGain();
      ambBus.gain.value = 0.78;
      ambBus.connect(masterComp);

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 1.8;

      windGain = ctx.createGain();
      windGain.gain.value = 0.0001;

      windFilter.connect(windGain);
      windGain.connect(ambBus);

      // Music Calm + Melody + Altitude Guzheng + Isolated Music ER -> musicDuck -> masterComp
      musicDuck = ctx.createGain();
      musicDuck.gain.value = 1.0;
      musicDuck.connect(masterComp);

      musicErSend = createCourtyardER(ctx, musicDuck, 0.20, hasStereoPan);

      musicCalmBus = ctx.createGain();
      musicCalmBus.gain.value = 0.96;
      musicCalmBus.connect(musicDuck);

      // Post-fader Marimba Courtyard ER send (tracks musicCalmBus gain so ER ducks cleanly during panic/pause!)
      calmErBus = ctx.createGain();
      calmErBus.gain.value = 0.96;
      calmErBus.connect(musicErSend);

      // Static zero-GC StereoPannerNode placements (Bass & Kick stay strictly dead-center 0.0!)
      if (hasStereoPan) {
        claveIn = ctx.createStereoPanner();
        claveIn.pan.value = -0.22;
        claveIn.connect(musicCalmBus);

        congaIn = ctx.createStereoPanner();
        congaIn.pan.value = -0.16;
        congaIn.connect(musicCalmBus);

        marimbaIn = ctx.createStereoPanner();
        marimbaIn.pan.value = -0.14;
        marimbaIn.connect(musicCalmBus);
        marimbaIn.connect(calmErBus);

        shakerIn = ctx.createStereoPanner();
        shakerIn.pan.value = 0.24;
        shakerIn.connect(musicCalmBus);
      } else {
        claveIn = musicCalmBus;
        congaIn = musicCalmBus;
        marimbaIn = ctx.createGain();
        marimbaIn.connect(musicCalmBus);
        marimbaIn.connect(calmErBus);
        shakerIn = musicCalmBus;
      }

      // Dedicated Lead Melody Bus (cleanly ducks 0.72 -> 0.0001 during panic, post-fader ER!)
      melodyBus = ctx.createGain();
      melodyBus.gain.value = 0.72;
      melodyBus.connect(musicDuck);
      melodyBus.connect(musicErSend);

      // Post-Fader Altitude Guzheng Bus (single connection to musicErSend -> airy rise at Floor 2+!)
      guzhengBus = ctx.createGain();
      guzhengBus.gain.value = 0.0001;
      guzhengBus.connect(musicDuck);
      guzhengBus.connect(musicErSend);

      if (hasStereoPan) {
        guzhengIn = ctx.createStereoPanner();
        guzhengIn.pan.value = 0.26;
        guzhengIn.connect(guzhengBus);
      } else {
        guzhengIn = guzhengBus;
      }

      // Panic percussion bus -> masterComp
      panicDrumBus = ctx.createGain();
      panicDrumBus.gain.value = 0.0001;
      panicDrumBus.connect(masterComp);

      // Ear-Safe Dual-Formant Mini-Suona chain:
      // suonaInput -> FormantA(850-1050Hz Q=4.2) + FormantB(2100Hz Q=5.5 -12dB) -> 2x LPF(4200Hz) -> suonaDuck -> suonaBus -> masterComp
      suonaInput = ctx.createGain();
      suonaInput.gain.value = 1.0;

      suonaFormantA = ctx.createBiquadFilter();
      suonaFormantA.type = 'bandpass';
      suonaFormantA.frequency.value = 940;
      suonaFormantA.Q.value = 4.2;

      suonaFormantB = ctx.createBiquadFilter();
      suonaFormantB.type = 'bandpass';
      suonaFormantB.frequency.value = 2100;
      suonaFormantB.Q.value = 5.5;

      suonaFormantBGain = ctx.createGain();
      suonaFormantBGain.gain.value = 0.25; // -12 dB

      suonaLPF1 = ctx.createBiquadFilter();
      suonaLPF1.type = 'lowpass';
      suonaLPF1.frequency.value = 4200;
      suonaLPF1.Q.value = 0.707;

      suonaLPF2 = ctx.createBiquadFilter();
      suonaLPF2.type = 'lowpass';
      suonaLPF2.frequency.value = 4200;
      suonaLPF2.Q.value = 0.707;

      suonaDuck = ctx.createGain();
      suonaDuck.gain.value = 0.88;

      suonaBus = ctx.createGain();
      suonaBus.gain.value = 0.0001;

      suonaInput.connect(suonaFormantA);
      suonaInput.connect(suonaFormantB);
      suonaFormantA.connect(suonaLPF1);
      suonaFormantB.connect(suonaFormantBGain);
      suonaFormantBGain.connect(suonaLPF1);
      suonaLPF1.connect(suonaLPF2);
      suonaLPF2.connect(suonaDuck);
      suonaDuck.connect(suonaBus);
      suonaBus.connect(masterComp);

      // Pre-warm all 6 HARP_GLISS Karplus-Strong buffers for instant zero-hitch teacup catch!
      for (let i = 0; i < HARP_GLISS.length; i++) {
        getKSBuffer(HARP_GLISS[i]);
      }

      beatEpoch = ctx.currentTime;
      nextStepTime = ctx.currentTime + 0.04;
      return true;
    }

    // ======================== Track A: 8-Bar A-A' 112 BPM Bossa Nova ========================
    function schedUprightBass(t, freq, dur) {
      // Pure DRY centered upright bass (C2/A1/D2/G1) with warm 2nd harmonic
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const harmGain = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      harm.type = 'sine';
      harm.frequency.setValueAtTime(freq * 2, t);
      harmGain.gain.value = 0.29;

      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(360, t);
      filt.frequency.exponentialRampToValueAtTime(195, t + dur);
      filt.Q.value = 1.2;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.39, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      env.gain.linearRampToValueAtTime(0, t + dur + 0.012);

      osc.connect(filt);
      harm.connect(harmGain);
      harmGain.connect(filt);
      filt.connect(env);
      env.connect(musicCalmBus);

      osc.start(t);
      harm.start(t);
      const endAt = t + dur + 0.018;
      osc.stop(endAt);
      harm.stop(endAt);
      osc.onended = () => {
        osc.disconnect();
        harm.disconnect();
        harmGain.disconnect();
        filt.disconnect();
        env.disconnect();
      };
    }

    function schedBossaKick(t, vel) {
      // Pure DRY centered warm Bossa kick
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(86, t);
      osc.frequency.exponentialRampToValueAtTime(43, t + 0.068);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.30 * vel, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      env.gain.linearRampToValueAtTime(0, t + 0.142);

      osc.connect(env);
      env.connect(musicCalmBus);
      osc.start(t);
      osc.stop(t + 0.15);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    }

    function schedBossaClave(t, vel) {
      const osc = ctx.createOscillator();
      const oscEnv = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480, t);
      osc.frequency.exponentialRampToValueAtTime(920, t + 0.022);

      oscEnv.gain.setValueAtTime(0.0001, t);
      oscEnv.gain.linearRampToValueAtTime(0.115 * vel, t + 0.002);
      oscEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);
      oscEnv.gain.linearRampToValueAtTime(0, t + 0.042);

      osc.connect(oscEnv);
      oscEnv.connect(claveIn);
      osc.start(t);
      osc.stop(t + 0.048);

      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100;
      bp.Q.value = 3.6;
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, t);
      nEnv.gain.linearRampToValueAtTime(0.13 * vel, t + 0.002);
      nEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.028);
      nEnv.gain.linearRampToValueAtTime(0, t + 0.038);

      src.connect(bp);
      bp.connect(nEnv);
      nEnv.connect(claveIn);
      src.start(t, Math.random() * 2.2, 0.045);

      osc.onended = () => {
        osc.disconnect();
        oscEnv.disconnect();
        src.disconnect();
        bp.disconnect();
        nEnv.disconnect();
      };
    }

    function schedBrushedShaker(t, accent) {
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = accent ? 6400 : 5400;
      bp.Q.value = 1.6;
      const env = ctx.createGain();
      const peak = accent ? 0.095 : 0.052;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.038);
      env.gain.linearRampToValueAtTime(0, t + 0.048);

      src.connect(bp);
      bp.connect(env);
      env.connect(shakerIn);
      src.start(t, Math.random() * 2.2, 0.055);
      src.onended = () => {
        src.disconnect();
        bp.disconnect();
        env.disconnect();
      };
    }

    function schedCongaGhost(t, high) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const startFreq = high ? 325 : 235;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.78, t + 0.055);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(high ? 0.095 : 0.075, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.072);
      env.gain.linearRampToValueAtTime(0, t + 0.084);

      osc.connect(env);
      env.connect(congaIn);
      osc.start(t);
      osc.stop(t + 0.09);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    }

    function schedMarimbaChord(t, freqs, vel) {
      for (let i = 0; i < freqs.length; i++) {
        const f = freqs[i];
        const t0 = t + i * 0.007; // 7ms arpeggio spread
        const osc = ctx.createOscillator();
        const ov = ctx.createOscillator();
        const ovGain = ctx.createGain();
        const env = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        ov.type = 'sine';
        ov.frequency.setValueAtTime(f * 3.98, t0); // Rosewood bar 4th harmonic
        ovGain.gain.setValueAtTime(0.16, t0);
        ovGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.038);

        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.088 * vel, t0 + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.30);
        env.gain.linearRampToValueAtTime(0, t0 + 0.315);

        osc.connect(env);
        ov.connect(ovGain);
        ovGain.connect(env);
        env.connect(marimbaIn);

        osc.start(t0);
        ov.start(t0);
        osc.stop(t0 + 0.32);
        ov.stop(t0 + 0.06);
        osc.onended = () => {
          osc.disconnect();
          ov.disconnect();
          ovGain.disconnect();
          env.disconnect();
        };
      }
    }

    function schedLeadMelodyNote(t, freq, durSteps) {
      // Warm nylon-pluck / muted vibraphone lead routed through panic-ducked melodyBus (+ post-fader musicErSend)
      const dur = Math.max(0.16, durSteps * T_16);
      const osc = ctx.createOscillator();
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      const lpf = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      body.type = 'sine';
      body.frequency.setValueAtTime(freq * 2, t);
      bodyGain.gain.setValueAtTime(0.20, t);
      bodyGain.gain.exponentialRampToValueAtTime(0.002, t + 0.09);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(2650, t);
      lpf.frequency.exponentialRampToValueAtTime(1150, t + dur);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.165, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      env.gain.linearRampToValueAtTime(0, t + dur + 0.015);

      osc.connect(lpf);
      body.connect(bodyGain);
      bodyGain.connect(lpf);
      lpf.connect(env);
      env.connect(melodyBus);

      osc.start(t);
      body.start(t);
      osc.stop(t + dur + 0.02);
      body.stop(t + 0.11);
      osc.onended = () => {
        osc.disconnect();
        body.disconnect();
        bodyGain.disconnect();
        lpf.disconnect();
        env.disconnect();
      };
    }

    // ======================== Track B: 1-Pole Allpass Fractional-Delay KS Guzheng ========================
    function schedGuzhengPluck(t, freq, gainPeak, destBus, erDest) {
      const buf = getKSBuffer(freq);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bodyEQ = ctx.createBiquadFilter();
      bodyEQ.type = 'peaking';
      bodyEQ.frequency.value = 1280 + currentAltRatio * 750;
      bodyEQ.Q.value = 1.8;
      bodyEQ.gain.value = 2.8;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gainPeak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.82);
      env.gain.linearRampToValueAtTime(0, t + 0.85);

      src.connect(bodyEQ);
      bodyEQ.connect(env);
      env.connect(destBus || guzhengIn);
      // Note: guzhengBus is connected post-fader to musicErSend; erDest is only used for cueBus glissandos!
      if (erDest) {
        env.connect(erDest);
      }

      src.start(t);
      src.stop(t + 0.88);
      src.onended = () => {
        src.disconnect();
        bodyEQ.disconnect();
        env.disconnect();
      };
    }

    // ======================== Track C: Panic Percussion + Ear-Safe Mini-Suona ========================
    function duckSuonaOnHeavyHit(t) {
      if (!suonaDuck) return;
      suonaDuck.gain.cancelScheduledValues(t);
      suonaDuck.gain.setTargetAtTime(0.42, t, 0.006);
      suonaDuck.gain.setTargetAtTime(0.88, t + 0.028, 0.085);
    }

    function schedPanicPercussion(t, stepInBar) {
      const isBucket = (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14);
      const isAccent = (stepInBar % 4 === 0 || stepInBar % 4 === 2);

      // Layered tin-bucket hit ducks mini-suona cleanly (zero 8th-note hyper-pumping!)
      if (isBucket) {
        duckSuonaOnHeavyHit(t);
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const env = ctx.createGain();

        o1.type = 'triangle';
        o2.type = 'square';
        o1.frequency.setValueAtTime(240, t);
        o1.frequency.exponentialRampToValueAtTime(102, t + 0.068);
        o2.frequency.setValueAtTime(1160, t);
        bp.type = 'bandpass';
        bp.frequency.value = 1380;
        bp.Q.value = 3.2;

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.20, t + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
        env.gain.linearRampToValueAtTime(0, t + 0.088);

        o1.connect(env);
        o2.connect(bp);
        bp.connect(env);
        env.connect(panicDrumBus);
        o1.start(t);
        o2.start(t);
        o1.stop(t + 0.095);
        o2.stop(t + 0.095);
        o1.onended = () => {
          o1.disconnect();
          o2.disconnect();
          bp.disconnect();
          env.disconnect();
        };
      }

      if (stepInBar % 2 === 0 || currentCoyote) {
        const wb = ctx.createOscillator();
        const wbEnv = ctx.createGain();
        const wbFreq = (stepInBar % 4 === 2) ? 1160 : 820;
        wb.type = 'sine';
        wb.frequency.setValueAtTime(wbFreq, t);
        wb.frequency.exponentialRampToValueAtTime(wbFreq * 0.90, t + 0.032);

        wbEnv.gain.setValueAtTime(0.0001, t);
        wbEnv.gain.linearRampToValueAtTime(isAccent ? 0.20 : 0.12, t + 0.002);
        wbEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.044);
        wbEnv.gain.linearRampToValueAtTime(0, t + 0.054);

        wb.connect(wbEnv);
        wbEnv.connect(panicDrumBus);
        wb.start(t);
        wb.stop(t + 0.058);
        wb.onended = () => {
          wb.disconnect();
          wbEnv.disconnect();
        };
      }
    }

    function schedMiniSuonaNote(t, rawFreq, durSteps, scoopDir, isTrill) {
      if (!suonaWave || rawFreq <= 0) return;

      // Exception-free monophonic smooth gain release of any active suona voice
      if (activeSuonaRelease) {
        activeSuonaRelease(t);
        activeSuonaRelease = null;
      }

      // Strictly lock fundamental to ear-safe D4-A4 (293.66 - 440.00 Hz)
      const safeFreq = Math.max(293.66, Math.min(440.00, rawFreq));
      const dur = Math.max(0.075, durSteps * T_16);

      // Dynamic primary nasal formant tracking (850-1050Hz)
      const formantATrack = 850 + ((safeFreq - 293.66) / (440.00 - 293.66)) * 200;
      suonaFormantA.frequency.setTargetAtTime(formantATrack, t, 0.015);

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const vibLfo = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const env = ctx.createGain();

      osc1.setPeriodicWave(suonaWave);
      osc2.setPeriodicWave(suonaWave);

      const scoopRatio = Math.pow(2, (scoopDir * 35) / 1200);
      const startF = safeFreq * scoopRatio;
      osc1.frequency.setValueAtTime(startF, t);
      osc1.frequency.exponentialRampToValueAtTime(safeFreq, t + 0.035);

      const detuneRatio = Math.pow(2, 6 / 1200); // +6 cents reed chorus
      osc2.frequency.setValueAtTime(startF * detuneRatio, t);
      osc2.frequency.exponentialRampToValueAtTime(safeFreq * detuneRatio, t + 0.035);

      // A4-safe Coyote rapid comedic trill (if >= 420Hz trills playfully DOWN to G4 = 392Hz!)
      if (isTrill) {
        const trillAlt = safeFreq >= 420 ? 392.00 : Math.min(440.00, safeFreq * 1.12246);
        osc1.frequency.setValueAtTime(trillAlt, t + 0.045);
        osc1.frequency.setValueAtTime(safeFreq, t + 0.090);
        osc1.frequency.setValueAtTime(trillAlt, t + 0.135);
        osc2.frequency.setValueAtTime(trillAlt * detuneRatio, t + 0.045);
        osc2.frequency.setValueAtTime(safeFreq * detuneRatio, t + 0.090);
        osc2.frequency.setValueAtTime(trillAlt * detuneRatio, t + 0.135);
      }

      // 80ms delayed 5.8Hz vibrato (+/- 12 cents)
      vibLfo.type = 'sine';
      vibLfo.frequency.setValueAtTime(isTrill ? 6.8 : 5.8, t);
      vibGain.gain.setValueAtTime(0, t);
      vibGain.gain.setValueAtTime(0, t + 0.080);
      vibGain.gain.linearRampToValueAtTime(isTrill ? 15.0 : 12.0, t + 0.140);

      vibLfo.connect(vibGain);
      vibGain.connect(osc1.detune);
      vibGain.connect(osc2.detune);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.30, t + 0.016);
      env.gain.setValueAtTime(0.26, t + Math.max(0.025, dur - 0.020));
      env.gain.linearRampToValueAtTime(0, t + dur + 0.012);

      osc1.connect(env);
      osc2.connect(env);
      env.connect(suonaInput);

      osc1.start(t);
      osc2.start(t);
      vibLfo.start(t);
      const stopAt = t + dur + 0.02;
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      vibLfo.stop(stopAt);

      let released = false;
      activeSuonaRelease = (cutTime) => {
        if (released) return;
        released = true;
        try {
          env.gain.cancelScheduledValues(cutTime);
          env.gain.setTargetAtTime(0.0001, cutTime, 0.004);
        } catch (_) {}
      };

      osc1.onended = () => {
        released = true;
        osc1.disconnect();
        osc2.disconnect();
        vibLfo.disconnect();
        vibGain.disconnect();
        env.disconnect();
      };
    }

    // ======================== Lookahead Zero-Drift Scheduler (25ms / 112ms) ========================
    function scheduleStep(step, t) {
      const barIdx = Math.floor(step / 16) % CHORD_BARS.length; // 0..7 (8-bar A-A')
      const s = step % 16;
      const bar = CHORD_BARS[barIdx];

      // 1. Track A: Centered DRY Upright Walking Bass (with Bar 3 & Bar 7 4-beat walking transitions!)
      if (bar.isWalkBar) {
        if (s === 0) schedUprightBass(t, bar.bassRoot, T_16 * 3.8);
        else if (s === 4) schedUprightBass(t, bar.bassFifth, T_16 * 3.6);
        else if (s === 8) schedUprightBass(t, bar.walkMid, T_16 * 3.6);
        else if (s === 12) schedUprightBass(t, bar.walkUp, T_16 * 3.8);
      } else {
        if (s === 0) schedUprightBass(t, bar.bassRoot, T_16 * 5.2);
        else if (s === 6) schedUprightBass(t, bar.bassFifth, T_16 * 2.0);
        else if (s === 8) schedUprightBass(t, bar.bassFifth, T_16 * 5.2);
        else if (s === 14) schedUprightBass(t, bar.walkUp, T_16 * 2.0);
      }

      // 2. Track A: Centered DRY Warm Bossa Kick
      if (s === 0 || s === 6 || s === 8 || s === 14) {
        schedBossaKick(t, (s === 0 || s === 8) ? 1.0 : 0.72);
      }

      // 3. Track A: Authentic 2-Bar 3-2 Rosewood Bossa Clave (panned -0.22)
      const isClaveHit = (barIdx % 2 === 0)
        ? (s === 0 || s === 3 || s === 6 || s === 10 || s === 12)
        : (s === 2 || s === 6 || s === 9 || s === 12 || s === 14);
      if (isClaveHit) {
        schedBossaClave(t, (s === 0 || s === 6) ? 1.0 : 0.76);
      }

      // 4. Track A: Brushed Shaker (+0.24) + Floor 1+ Conga Ghosts (-0.16)
      if (s % 2 === 0) {
        schedBrushedShaker(t, s % 4 === 2);
      }
      if (currentAltitudeTier >= 1 && (s === 4 || s === 7 || s === 11 || s === 15)) {
        schedCongaGhost(t, s === 7 || s === 15);
      }

      // 5. Track A: 7ms Arpeggio Rosewood Marimba (-0.14 + isolated musicErSend)
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 13) {
        schedMarimbaChord(t, bar.voicing, (s === 0 || s === 6) ? 1.0 : 0.78);
      }

      // 6. Track A: Playful 8-Bar A-A' Lead Melody Motif (steps cleanly aside via melodyBus during panic)
      if (!currentPanic) {
        const barMelody = LEAD_MELODY_BARS[barIdx];
        for (let m = 0; m < barMelody.length; m++) {
          if (barMelody[m].s === s) {
            schedLeadMelodyNote(t, barMelody[m].f, barMelody[m].d);
            break;
          }
        }
      }

      // 7. Track B: Allpass KS Guzheng (Floor 2+, panned +0.26, post-fader ER via guzhengBus!)
      if (currentAltitudeTier >= 2) {
        if (s === 2 || s === 5 || s === 9 || s === 12 || s === 15) {
          const gIdx = (s + barIdx) % bar.guzheng.length;
          schedGuzhengPluck(t, bar.guzheng[gIdx], 0.28, guzhengIn, null);
        }
      }

      // 8. Track C: Panic Drums + 2-Bar Ear-Safe Mini-Suona (with A4-safe Coyote trill)
      if (currentPanic) {
        schedPanicPercussion(t, s);
        const s32 = step % 32;
        const sn = SUONA_PATTERN_2BAR[s32];
        if (sn) {
          schedMiniSuonaNote(t, sn.f, sn.dur, sn.scoop, currentCoyote && (s === 0 || s === 8 || s32 === 19));
        } else if (currentCoyote && (s === 5 || s === 13)) {
          schedMiniSuonaNote(t, 392.00, 0.85, 1, true);
        }
      }
    }

    function schedulerTick() {
      if (muted) return;
      if (!ctx || ctx.state !== 'running' || !isPlayingState || isBackgrounded) return;
      const now = ctx.currentTime;
      // Stall catch-up guard + synchronized beatEpoch re-anchor so visual beat sync never drifts!
      if (nextStepTime < now - 0.15) {
        nextStepTime = now + 0.02;
        beatEpoch = nextStepTime - stepIndex * T_16;
      }
      while (nextStepTime < now + SCHEDULE_AHEAD_SEC) {
        scheduleStep(stepIndex, nextStepTime);
        nextStepTime += T_16;
        stepIndex = (stepIndex + 1) % 128;
      }
    }

    function startScheduler() {
      if (schedulerId || !ctx || isBackgrounded || !isPlayingState || muted) return;
      nextStepTime = ctx.currentTime + 0.03;
      beatEpoch = nextStepTime - stepIndex * T_16;
      startWindBed();
      schedulerId = global.setInterval(schedulerTick, LOOKAHEAD_MS);
    }

    function stopScheduler() {
      if (schedulerId) {
        global.clearInterval(schedulerId);
        schedulerId = 0;
      }
      stopWindBed();
    }

    // ======================== Physical ASMR Foley Helpers ========================
    function playNoiseBurst(t, dur, filterType, freqStart, freqEnd, qVal, gainPeak, dest, useWhite) {
      const buf = useWhite ? whiteNoiseBuf : pinkNoiseBuf;
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(freqStart, t);
      if (freqEnd && freqEnd !== freqStart) {
        filt.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      }
      filt.Q.value = qVal || 1.0;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gainPeak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      env.gain.linearRampToValueAtTime(0, t + dur + 0.012);

      src.connect(filt);
      filt.connect(env);
      env.connect(dest || sfxBus);

      src.start(t, Math.random() * 1.8, dur + 0.02);
      src.onended = () => {
        src.disconnect();
        filt.disconnect();
        env.disconnect();
      };
    }

    function playCenteredChime(streak) {
      if (!ctx || muted || streak < 2) return;
      const t = ctx.currentTime + 0.012;
      const note = CENTER_STREAK_NOTES[Math.min(CENTER_STREAK_NOTES.length - 1, streak - 2)];
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0008, t + 0.24);
      env.gain.linearRampToValueAtTime(0, t + 0.255);
      osc.connect(env);
      env.connect(cueBus);
      env.connect(cueErSend);
      osc.start(t);
      osc.stop(t + 0.26);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    }

    // ======================== Public Controls & Foley API ========================
    const api = {
      unlock() {
        if (!ensureContext()) return;
        if (ctx.state === 'suspended' && !isBackgrounded) {
          ctx.resume().catch(() => {});
        }
        if (isPlayingState && !muted && !isBackgrounded) {
          startScheduler();
        }
      },

      setMuted(m) {
        muted = !!m;
        if (!ctx || !masterGain) return;
        const now = ctx.currentTime;
        const target = muted ? 0 : masterVol * masterVol;
        // Smooth 15ms ramp prevents clicks
        masterGain.gain.setTargetAtTime(target, now, 0.015);
        if (muted) {
          // Immediately halt scheduler & wind buffer source to eliminate idle power draw!
          stopScheduler();
          if (windGain) windGain.gain.setTargetAtTime(0.0001, now, 0.015);
        } else if (isPlayingState && !isBackgrounded) {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          resetBusCache();
          startScheduler();
        }
      },

      setPlaying(playing) {
        isPlayingState = !!playing;
        if (!ctx) {
          if (isPlayingState && !muted) {
            this.unlock();
            startScheduler();
          }
          return;
        }
        const now = ctx.currentTime;
        if (isPlayingState && !isBackgrounded && !muted) {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const cVal = currentPanic ? 0.54 : 0.96;
          musicCalmBus.gain.setTargetAtTime(cVal, now, 0.04);
          if (calmErBus) calmErBus.gain.setTargetAtTime(cVal, now, 0.04);
          melodyBus.gain.setTargetAtTime(currentPanic ? 0.0001 : 0.72, now, 0.04);
          resetBusCache();
          startScheduler();
        } else {
          musicCalmBus.gain.setTargetAtTime(0.0001, now, 0.04);
          if (calmErBus) calmErBus.gain.setTargetAtTime(0.0001, now, 0.04);
          melodyBus.gain.setTargetAtTime(0.0001, now, 0.04);
          guzhengBus.gain.setTargetAtTime(0.0001, now, 0.04);
          panicDrumBus.gain.setTargetAtTime(0.0001, now, 0.04);
          suonaBus.gain.setTargetAtTime(0.0001, now, 0.04);
          if (windGain) windGain.gain.setTargetAtTime(0.0001, now, 0.04);
          resetBusCache();
          stopScheduler();
        }
      },

      // Dirty-checked adaptive bus automation (NEVER spams setTargetAtTime at 60fps!)
      updateMusicMood(isPanic, sealedTiersCount, altRatio, isCoyote, windNorm) {
        currentPanic = !!isPanic;
        currentCoyote = !!isCoyote;
        currentAltitudeTier = sealedTiersCount || 0;
        currentAltRatio = Math.max(0, Math.min(1, altRatio || 0));
        if (!ctx || !isPlayingState || muted) return;

        const now = ctx.currentTime;
        const gTarget = currentAltitudeTier >= 2
          ? Math.min(0.72, 0.38 + (currentAltitudeTier - 2) * 0.10)
          : 0.0001;
        const pDrumTarget = currentPanic ? 0.90 : 0.0001;
        const pSuonaTarget = currentPanic ? (currentCoyote ? 0.98 : 0.90) : 0.0001;
        const calmTarget = currentPanic ? 0.54 : 0.96;
        const melodyTarget = currentPanic ? 0.0001 : 0.72;

        if (Math.abs(gTarget - busCache.guzheng) > 0.005) {
          busCache.guzheng = gTarget;
          guzhengBus.gain.setTargetAtTime(gTarget, now, 0.16);
        }
        if (Math.abs(pDrumTarget - busCache.panicDrum) > 0.005) {
          busCache.panicDrum = pDrumTarget;
          panicDrumBus.gain.setTargetAtTime(pDrumTarget, now, 0.045);
        }
        if (Math.abs(pSuonaTarget - busCache.suona) > 0.005) {
          busCache.suona = pSuonaTarget;
          suonaBus.gain.setTargetAtTime(pSuonaTarget, now, 0.045);
        }
        if (Math.abs(calmTarget - busCache.calm) > 0.005) {
          busCache.calm = calmTarget;
          musicCalmBus.gain.setTargetAtTime(calmTarget, now, 0.055);
          if (calmErBus) calmErBus.gain.setTargetAtTime(calmTarget, now, 0.055);
        }
        if (Math.abs(melodyTarget - busCache.melody) > 0.005) {
          busCache.melody = melodyTarget;
          melodyBus.gain.setTargetAtTime(melodyTarget, now, 0.035);
        }

        // Gentle wind breeze bed (fades in smoothly from Floor 2+ proportional to windAccel)
        if (windGain && windFilter) {
          const wNorm = currentAltitudeTier >= 2 ? Math.max(0, Math.min(1, windNorm || 0)) : 0;
          const wGain = wNorm > 0.06 ? (0.015 + wNorm * 0.090) : 0.0001;
          const wFreq = 460 + wNorm * 440;
          if (Math.abs(wGain - busCache.windGain) > 0.004) {
            busCache.windGain = wGain;
            windGain.gain.setTargetAtTime(wGain, now, 0.18);
          }
          if (Math.abs(wFreq - busCache.windFreq) > 18) {
            busCache.windFreq = wFreq;
            windFilter.frequency.setTargetAtTime(wFreq, now, 0.22);
          }
        }
      },

      getBeatState() {
        let elapsed;
        if (ctx && ctx.state === 'running' && isPlayingState && !muted) {
          elapsed = Math.max(0, ctx.currentTime - beatEpoch);
        } else {
          elapsed = (performance.now() - fallbackStartMs) / 1000;
        }
        const beatFloat = elapsed / T_BEAT;
        const beatPhase = beatFloat - Math.floor(beatFloat);
        const barPhase = (beatFloat / 4) - Math.floor(beatFloat / 4);
        const beatPulse = Math.exp(-beatPhase * 5.2);
        beatStateOut.beatPhase = beatPhase;
        beatStateOut.barPhase = barPhase;
        beatStateOut.beatPulse = beatPulse;
        beatStateOut.beatIndex = Math.floor(beatFloat);
        return beatStateOut;
      },

      suspendForBackground() {
        isBackgrounded = true;
        stopScheduler();
        if (ctx && ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        }
      },

      resumeFromBackground() {
        if (document.hidden) return;
        isBackgrounded = false;
        if (!ctx) return;
        if (!muted && isPlayingState) {
          ctx.resume().catch(() => {});
          resetBusCache();
          startScheduler();
        }
      },

      // --- Wired drop_launch (brass crane hook click via DC-free white noise) ---
      playDropLaunch() {
        if (!ensureContext() || muted || !canTrigger('drop_launch', 30)) return;
        const t = ctx.currentTime + 0.002;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(jitterPitch(640), t);
        osc.frequency.exponentialRampToValueAtTime(280, t + 0.028);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.16, t + 0.002);
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);
        env.gain.linearRampToValueAtTime(0, t + 0.040);
        osc.connect(env);
        env.connect(sfxBus);
        osc.start(t);
        osc.stop(t + 0.045);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
        playNoiseBurst(t, 0.022, 'bandpass', 2800, 1900, 3.2, 0.10, sfxBus, true);
      },

      // --- Single Hydraulic Slam (fires ONCE on heavy slam launch) ---
      playHydraulicSlam() {
        if (!ensureContext() || muted || !canTrigger('slam_air', 45)) return;
        const t = ctx.currentTime + 0.002;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(98, t);
        osc.frequency.exponentialRampToValueAtTime(34, t + 0.09);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.44, t + 0.004);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
        env.gain.linearRampToValueAtTime(0, t + 0.128);
        osc.connect(env);
        env.connect(sfxBus);
        osc.start(t);
        osc.stop(t + 0.135);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };

        // 3.2kHz pneumatic valve hiss (DC-free white noise)
        playNoiseBurst(t, 0.065, 'highpass', 3200, 2500, 1.0, 0.22, sfxBus, true);
      },

      // --- Material-Differentiated Impact Foley + Gentle Spring Boing + Centered Chime ---
      playMaterialLand(type, mode, streakCount) {
        if (!ensureContext() || muted || !canTrigger('land_' + type, 30)) return;
        const t = ctx.currentTime + 0.002;
        const isSlam = mode === 'slam';
        const amp = isSlam ? 1.0 : 0.78;

        if (type === 'STOOL') {
          const o1 = ctx.createOscillator();
          const o2 = ctx.createOscillator();
          const env = ctx.createGain();
          o1.type = 'sine';
          o1.frequency.setValueAtTime(jitterPitch(310), t);
          o1.frequency.exponentialRampToValueAtTime(jitterPitch(145), t + 0.065);
          o2.type = 'triangle';
          o2.frequency.setValueAtTime(jitterPitch(520), t);
          o2.frequency.exponentialRampToValueAtTime(290, t + 0.045);

          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.42 * amp, t + 0.003);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
          env.gain.linearRampToValueAtTime(0, t + 0.108);

          o1.connect(env);
          o2.connect(env);
          env.connect(sfxBus);
          o1.start(t);
          o2.start(t);
          o1.stop(t + 0.115);
          o2.stop(t + 0.115);
          o1.onended = () => { o1.disconnect(); o2.disconnect(); env.disconnect(); };

          playNoiseBurst(t, 0.042, 'bandpass', jitterPitch(1600), 1350, 4.0, 0.28 * amp, sfxBus, false);
        } else if (type === 'BRICK') {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(jitterPitch(120), t);
          osc.frequency.exponentialRampToValueAtTime(52, t + 0.08);
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.52 * amp, t + 0.003);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.125);
          env.gain.linearRampToValueAtTime(0, t + 0.138);
          osc.connect(env);
          env.connect(sfxBus);
          osc.start(t);
          osc.stop(t + 0.145);
          osc.onended = () => { osc.disconnect(); env.disconnect(); };

          playNoiseBurst(t, 0.058, 'bandpass', jitterPitch(900), 680, 2.2, 0.34 * amp, sfxBus, false);
        } else if (type === 'TAPE') {
          if (!isSlam) {
            const osc = ctx.createOscillator();
            const env = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(jitterPitch(220), t);
            osc.frequency.exponentialRampToValueAtTime(110, t + 0.055);
            env.gain.setValueAtTime(0.0001, t);
            env.gain.linearRampToValueAtTime(0.24, t + 0.004);
            env.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
            env.gain.linearRampToValueAtTime(0, t + 0.08);
            osc.connect(env);
            env.connect(sfxBus);
            osc.start(t);
            osc.stop(t + 0.085);
            osc.onended = () => { osc.disconnect(); env.disconnect(); };
            playNoiseBurst(t, 0.06, 'bandpass', 1500, 2300, 2.4, 0.18, sfxBus, false);
          }
        } else if (type === 'SPRING') {
          if (!isSlam) {
            api.playSpringBoing(false);
          }
        }

        if (!isSlam && streakCount >= 2) {
          playCenteredChime(streakCount);
        }
      },

      playTapeWeld() {
        if (!ensureContext() || muted || !canTrigger('tapeWeld', 60)) return;
        const t = ctx.currentTime + 0.002;
        if (pinkNoiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = pinkNoiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(jitterPitch(1200), t);
          bp.frequency.exponentialRampToValueAtTime(jitterPitch(3800), t + 0.17);
          bp.Q.value = 2.6;

          const amGain = ctx.createGain();
          amGain.gain.setValueAtTime(0.55, t);
          const amOsc = ctx.createOscillator();
          const amDepth = ctx.createGain();
          amOsc.type = 'sine';
          amOsc.frequency.value = 48;
          amDepth.gain.value = 0.40;
          amOsc.connect(amDepth);
          amDepth.connect(amGain.gain);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.38, t + 0.012);
          env.gain.setValueAtTime(0.35, t + 0.155);
          env.gain.linearRampToValueAtTime(0, t + 0.185);

          src.connect(bp);
          bp.connect(amGain);
          amGain.connect(env);
          env.connect(sfxBus);

          src.start(t, Math.random() * 1.5, 0.21);
          amOsc.start(t);
          amOsc.stop(t + 0.195);
          src.onended = () => {
            src.disconnect(); bp.disconnect(); amGain.disconnect();
            amOsc.disconnect(); amDepth.disconnect(); env.disconnect();
          };
        }
        playNoiseBurst(t + 0.165, 0.032, 'bandpass', 2600, 1800, 3.2, 0.34, sfxBus, false);
      },

      // Supports both heavy straighten boing (isHeavy=true) and gentle metallic micro-boing (isHeavy=false)
      playSpringBoing(isHeavy) {
        if (!ensureContext() || muted || !canTrigger('springBoing', 45)) return;
        const t = ctx.currentTime + 0.002;
        const heavy = isHeavy !== false;
        const dur = heavy ? 0.33 : 0.19;
        const car = ctx.createOscillator();
        const mod = ctx.createOscillator();
        const modGain = ctx.createGain();
        const wire = ctx.createOscillator();
        const wireGain = ctx.createGain();
        const env = ctx.createGain();

        car.type = 'sine';
        car.frequency.setValueAtTime(jitterPitch(180), t);
        car.frequency.exponentialRampToValueAtTime(jitterPitch(heavy ? 255 : 212), t + dur * 0.45);
        car.frequency.exponentialRampToValueAtTime(168, t + dur);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(26, t);
        modGain.gain.setValueAtTime(heavy ? 84 : 40, t);
        modGain.gain.exponentialRampToValueAtTime(4, t + dur);
        mod.connect(modGain);
        modGain.connect(car.frequency);

        wire.type = 'sine';
        wire.frequency.setValueAtTime(jitterPitch(1420), t);
        wireGain.gain.setValueAtTime(heavy ? 0.13 : 0.07, t);
        wireGain.gain.exponentialRampToValueAtTime(0.0008, t + dur * 0.72);
        wireGain.gain.linearRampToValueAtTime(0, t + dur * 0.76);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(heavy ? 0.36 : 0.23, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.001, t + dur);
        env.gain.linearRampToValueAtTime(0, t + dur + 0.015);

        car.connect(env);
        wire.connect(wireGain);
        wireGain.connect(env);
        env.connect(sfxBus);

        car.start(t);
        mod.start(t);
        wire.start(t);
        const endAt = t + dur + 0.02;
        car.stop(endAt);
        mod.stop(endAt);
        wire.stop(endAt);
        car.onended = () => {
          car.disconnect(); mod.disconnect(); modGain.disconnect();
          wire.disconnect(); wireGain.disconnect(); env.disconnect();
        };
      },

      playEmptySteam() {
        if (!ensureContext() || muted || !canTrigger('empty_steam', 80)) return;
        playNoiseBurst(ctx.currentTime + 0.002, 0.085, 'bandpass', 2400, 1400, 2.6, 0.20, sfxBus, true);
      },

      playSealReject() {
        if (!ensureContext() || muted || !canTrigger('reject', 80)) return;
        const t = ctx.currentTime + 0.002;
        const pitches = [920, 720];
        for (let i = 0; i < 2; i++) {
          const bt = t + i * 0.068;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(pitches[i], bt);
          env.gain.setValueAtTime(0.0001, bt);
          env.gain.linearRampToValueAtTime(0.26, bt + 0.003);
          env.gain.exponentialRampToValueAtTime(0.001, bt + 0.05);
          env.gain.linearRampToValueAtTime(0, bt + 0.06);
          osc.connect(env);
          env.connect(cueBus);
          osc.start(bt);
          osc.stop(bt + 0.065);
          osc.onended = () => { osc.disconnect(); env.disconnect(); };
        }
      },

      playTeaSpill() {
        if (!ensureContext() || muted || !canTrigger('spill', 60)) return;
        const t = ctx.currentTime + 0.002;
        const freqs = [340, 480, 620, 790];
        for (let i = 0; i < freqs.length; i++) {
          const bt = t + i * 0.036;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(jitterPitch(freqs[i]), bt);
          osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.55, bt + 0.042);
          env.gain.setValueAtTime(0.0001, bt);
          env.gain.linearRampToValueAtTime(0.22, bt + 0.004);
          env.gain.exponentialRampToValueAtTime(0.001, bt + 0.055);
          env.gain.linearRampToValueAtTime(0, bt + 0.066);
          osc.connect(env);
          env.connect(sfxBus);
          osc.start(bt);
          osc.stop(bt + 0.070);
          osc.onended = () => { osc.disconnect(); env.disconnect(); };
        }
        playNoiseBurst(t + 0.015, 0.11, 'bandpass', 1800, 950, 2.0, 0.18, sfxBus, false);
      },

      // --- Delicate Throttled Airborne Porcelain Micro-Rattle during Panic (140ms, -24dB) ---
      playTeacupRattle() {
        if (!ensureContext() || muted || !canTrigger('cup_rattle', 140)) return;
        const t = ctx.currentTime + 0.002;
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const env = ctx.createGain();
        o1.type = 'sine';
        o2.type = 'sine';
        o1.frequency.setValueAtTime(jitterPitch(2880), t);
        o2.frequency.setValueAtTime(jitterPitch(4360), t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.058, t + 0.002); // ~ -24 dB delicate chime
        env.gain.exponentialRampToValueAtTime(0.0008, t + 0.034);
        env.gain.linearRampToValueAtTime(0, t + 0.042);
        o1.connect(env);
        o2.connect(env);
        env.connect(cueBus);
        o1.start(t);
        o2.start(t);
        o1.stop(t + 0.048);
        o2.stop(t + 0.048);
        o1.onended = () => { o1.disconnect(); o2.disconnect(); env.disconnect(); };
      },

      // --- Two-Beat 90ms Dramatic Audio-Freeze Teacup Catch (Isolated Music vs Cue ER!) ---
      playRescueCatch() {
        if (!ensureContext() || muted) return;
        const t = ctx.currentTime + 0.002;

        // Beat 1 (t=0): musicDuck drops to 0.04 (silencing BOTH dry BGM & musicErSend!) + cut C-track
        musicDuck.gain.cancelScheduledValues(t);
        musicDuck.gain.setTargetAtTime(0.04, t, 0.004);
        musicDuck.gain.setTargetAtTime(1.0, t + 0.095, 0.06);

        suonaBus.gain.cancelScheduledValues(t);
        suonaBus.gain.setTargetAtTime(0.0001, t, 0.005);
        panicDrumBus.gain.cancelScheduledValues(t);
        panicDrumBus.gain.setTargetAtTime(0.0001, t, 0.005);
        busCache.suona = 0.0001;
        busCache.panicDrum = 0.0001;

        // Subtle crisp saucer catch snap at t=0
        const snap = ctx.createOscillator();
        const sg = ctx.createGain();
        snap.type = 'sine';
        snap.frequency.setValueAtTime(420, t);
        snap.frequency.exponentialRampToValueAtTime(980, t + 0.025);
        sg.gain.setValueAtTime(0.0001, t);
        sg.gain.linearRampToValueAtTime(0.18, t + 0.003);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.032);
        sg.gain.linearRampToValueAtTime(0, t + 0.040);
        snap.connect(sg);
        sg.connect(cueBus);
        snap.start(t);
        snap.stop(t + 0.045);
        snap.onended = () => { snap.disconnect(); sg.disconnect(); };

        // Beat 2 (t+88ms): crystalline bimodal porcelain DING! (3120 + 4680 Hz) into cueBus + cueErSend!
        const dingT = t + 0.088;
        const modes = [
          { f: 3120, g: 0.32, d: 0.44 },
          { f: 4680, g: 0.19, d: 0.32 },
        ];
        for (let i = 0; i < modes.length; i++) {
          const md = modes[i];
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(md.f, dingT);
          env.gain.setValueAtTime(0.0001, dingT);
          env.gain.linearRampToValueAtTime(md.g, dingT + 0.002);
          env.gain.exponentialRampToValueAtTime(0.0008, dingT + md.d);
          env.gain.linearRampToValueAtTime(0, dingT + md.d + 0.015);
          osc.connect(env);
          env.connect(cueBus);
          env.connect(cueErSend);
          osc.start(dingT);
          osc.stop(dingT + md.d + 0.02);
          osc.onended = () => { osc.disconnect(); env.disconnect(); };
        }

        // Pre-warmed Allpass KS Cmaj9 glissando on cueBus + cueErSend
        for (let h = 0; h < HARP_GLISS.length; h++) {
          schedGuzhengPluck(dingT + 0.024 + h * 0.034, HARP_GLISS[h], 0.22, cueBus, cueErSend);
        }
      },

      // --- T_64 Beat-Quantized Lydian Seal Cascade + 4-Partial Mini-Gong + Champagne POP! + White-Noise Fizz ---
      playSealCascade(layerCount) {
        if (!ensureContext() || muted) return;
        const now = ctx.currentTime;
        const elapsed = now - beatEpoch;
        const phase = ((elapsed % DELTA_64) + DELTA_64) % DELTA_64;
        const dist = (DELTA_64 - phase) % DELTA_64;
        const startAt = now + Math.max(0.002, dist);
        const count = Math.min(LYDIAN_SCALE.length, Math.max(4, layerCount + 1));

        for (let i = 0; i < count; i++) {
          const st = startAt + i * T_32;
          const freq = LYDIAN_SCALE[i];
          const osc = ctx.createOscillator();
          const bell = ctx.createOscillator();
          const bg = ctx.createGain();
          const env = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, st);
          bell.type = 'triangle';
          bell.frequency.setValueAtTime(freq * 2, st);
          bg.gain.value = 0.22;

          env.gain.setValueAtTime(0.0001, st);
          env.gain.linearRampToValueAtTime(0.22, st + 0.004);
          env.gain.exponentialRampToValueAtTime(0.0008, st + 0.34);
          env.gain.linearRampToValueAtTime(0, st + 0.36);

          osc.connect(env);
          bell.connect(bg);
          bg.connect(env);
          env.connect(cueBus);
          env.connect(cueErSend);

          osc.start(st);
          bell.start(st);
          osc.stop(st + 0.37);
          bell.stop(st + 0.37);
          osc.onended = () => {
            osc.disconnect(); bell.disconnect(); bg.disconnect(); env.disconnect();
          };
        }

        // 4-partial miniature ribbon-cutting gong
        const finT = startAt + count * T_32;
        const gongPartials = [523.25, 764.0, 1213.0, 1690.0];
        for (let g = 0; g < gongPartials.length; g++) {
          const go = ctx.createOscillator();
          const ge = ctx.createGain();
          go.type = 'sine';
          go.frequency.setValueAtTime(gongPartials[g], finT);
          ge.gain.setValueAtTime(0.0001, finT);
          ge.gain.linearRampToValueAtTime(0.15 / (g + 1), finT + 0.004);
          ge.gain.exponentialRampToValueAtTime(0.0006, finT + 0.54);
          ge.gain.linearRampToValueAtTime(0, finT + 0.56);
          go.connect(ge);
          ge.connect(cueBus);
          ge.connect(cueErSend);
          go.start(finT);
          go.stop(finT + 0.58);
          go.onended = () => { go.disconnect(); ge.disconnect(); };
        }

        // Champagne cork POP! + sparkling white-noise fizz
        const popT = finT + 0.015;
        const pop = ctx.createOscillator();
        const pg = ctx.createGain();
        pop.type = 'sine';
        pop.frequency.setValueAtTime(185, popT);
        pop.frequency.exponentialRampToValueAtTime(650, popT + 0.028);
        pg.gain.setValueAtTime(0.0001, popT);
        pg.gain.linearRampToValueAtTime(0.34, popT + 0.003);
        pg.gain.exponentialRampToValueAtTime(0.001, popT + 0.048);
        pg.gain.linearRampToValueAtTime(0, popT + 0.058);
        pop.connect(pg);
        pg.connect(cueBus);
        pop.start(popT);
        pop.stop(popT + 0.062);
        pop.onended = () => { pop.disconnect(); pg.disconnect(); };
        playNoiseBurst(popT + 0.016, 0.24, 'highpass', 3800, 6200, 0.9, 0.15, cueBus, true);
      },

      // --- Dedicated 440ms Comedic Collapse Whistle (separate from short air-drop whistle!) ---
      playCollapseWhistle() {
        if (!ensureContext() || muted) return;
        const t = ctx.currentTime + 0.004;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, t);
        osc.frequency.exponentialRampToValueAtTime(235, t + 0.44);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.25, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        env.gain.linearRampToValueAtTime(0, t + 0.47);
        osc.connect(env);
        env.connect(cueBus);
        osc.start(t);
        osc.stop(t + 0.48);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
      },

      // --- Crisp AM-Fluttered Marble Wallpaper Rip during Collapse ---
      playWallpaperTear() {
        if (!ensureContext() || muted || !canTrigger('wallpaper', 120)) return;
        const t = ctx.currentTime + 0.006;
        if (pinkNoiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = pinkNoiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1450, t);
          bp.frequency.exponentialRampToValueAtTime(3600, t + 0.22);
          bp.Q.value = 1.9;

          const amGain = ctx.createGain();
          amGain.gain.value = 0.58;
          const amLfo = ctx.createOscillator();
          const amDepth = ctx.createGain();
          amLfo.type = 'sine';
          amLfo.frequency.value = 18;
          amDepth.gain.value = 0.38;
          amLfo.connect(amDepth);
          amDepth.connect(amGain.gain);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.28, t + 0.016);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
          env.gain.linearRampToValueAtTime(0, t + 0.26);

          src.connect(bp);
          bp.connect(amGain);
          amGain.connect(env);
          env.connect(sfxBus);
          src.start(t, Math.random() * 1.6, 0.28);
          amLfo.start(t);
          amLfo.stop(t + 0.27);
          src.onended = () => {
            src.disconnect(); bp.disconnect(); amLfo.disconnect();
            amDepth.disconnect(); amGain.disconnect(); env.disconnect();
          };
        }
        playNoiseBurst(t + 0.12, 0.14, 'bandpass', 2800, 1300, 2.4, 0.22, sfxBus, false);
      },

      playAirDropWhistle() {
        if (!ensureContext() || muted || !canTrigger('whistle', 100)) return;
        const t = ctx.currentTime + 0.002;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, t);
        osc.frequency.exponentialRampToValueAtTime(250, t + 0.24);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.20, t + 0.014);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        env.gain.linearRampToValueAtTime(0, t + 0.265);
        osc.connect(env);
        env.connect(sfxBus);
        osc.start(t);
        osc.stop(t + 0.275);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
      },

      playDebrisBounce(type, speed) {
        if (!ensureContext() || muted) return;
        const vel = Math.max(0.24, Math.min(1.0, (speed || 260) / 520));
        const t = ctx.currentTime + 0.002;

        // Tumbling flying porcelain TEACUP bimodal chime (2650 + 4120 Hz)
        if (type === 'TEACUP') {
          if (!canTrigger('cup_bounce', 45)) return;
          const o1 = ctx.createOscillator();
          const o2 = ctx.createOscillator();
          const env = ctx.createGain();
          o1.type = 'sine';
          o2.type = 'sine';
          o1.frequency.setValueAtTime(jitterPitch(2650), t);
          o2.frequency.setValueAtTime(jitterPitch(4120), t);
          env.gain.setValueAtTime(0.0001, t);
          env.gain.linearRampToValueAtTime(0.20 * vel, t + 0.002);
          env.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
          env.gain.linearRampToValueAtTime(0, t + 0.155);
          o1.connect(env);
          o2.connect(env);
          env.connect(cueBus);
          env.connect(cueErSend);
          o1.start(t);
          o2.start(t);
          o1.stop(t + 0.16);
          o2.stop(t + 0.16);
          o1.onended = () => { o1.disconnect(); o2.disconnect(); env.disconnect(); };
          return;
        }

        if (!canTrigger('bounce', 36)) return;

        if (type === 'SPRING') {
          api.playSpringBoing(false);
          return;
        }

        const startFreq = type === 'BRICK' ? 118 : (type === 'TAPE' ? 210 : 305);
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(jitterPitch(startFreq), t);
        osc.frequency.exponentialRampToValueAtTime(startFreq * 0.48, t + 0.055);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.28 * vel, t + 0.004);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
        env.gain.linearRampToValueAtTime(0, t + 0.078);
        osc.connect(env);
        env.connect(sfxBus);
        osc.start(t);
        osc.stop(t + 0.085);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
        if (type === 'BRICK') {
          playNoiseBurst(t, 0.04, 'bandpass', 880, 620, 2.0, 0.16 * vel, sfxBus, false);
        }
      },

      // --- Dedicated Cold-Tea Porcelain Set-Down Sigh Chime (isolated cueErSend!) ---
      playColdTeaChime() {
        if (!ensureContext() || muted) return;
        const t = ctx.currentTime + 0.004;
        const clink = ctx.createOscillator();
        const cg = ctx.createGain();
        clink.type = 'sine';
        clink.frequency.setValueAtTime(2740, t);
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.linearRampToValueAtTime(0.18, t + 0.002);
        cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
        cg.gain.linearRampToValueAtTime(0, t + 0.175);
        clink.connect(cg);
        cg.connect(cueBus);
        cg.connect(cueErSend);
        clink.start(t);
        clink.stop(t + 0.18);
        clink.onended = () => { clink.disconnect(); cg.disconnect(); };

        const sigh = [{ f: 329.63, off: 0.07, d: 0.24 }, { f: 261.63, off: 0.22, d: 0.42 }];
        for (let i = 0; i < sigh.length; i++) {
          const st = t + sigh[i].off;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(sigh[i].f, st);
          osc.frequency.exponentialRampToValueAtTime(sigh[i].f * 0.96, st + sigh[i].d);
          env.gain.setValueAtTime(0.0001, st);
          env.gain.linearRampToValueAtTime(0.16, st + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0008, st + sigh[i].d);
          env.gain.linearRampToValueAtTime(0, st + sigh[i].d + 0.02);
          osc.connect(env);
          env.connect(cueBus);
          env.connect(cueErSend);
          osc.start(st);
          osc.stop(st + sigh[i].d + 0.03);
          osc.onended = () => { osc.disconnect(); env.disconnect(); };
        }
      },

      // --- Altitude Milestone Celebratory Triad (E5 -> G5 -> C6 on cueBus + cueErSend) ---
      playMilestoneChime() {
        if (!ensureContext() || muted || !canTrigger('milestone', 180)) return;
        const notes = [659.25, 783.99, 1046.50];
        const t = ctx.currentTime + 0.004;
        for (let i = 0; i < notes.length; i++) {
          const st = t + i * 0.068;
          const osc = ctx.createOscillator();
          const ov = ctx.createOscillator();
          const ovG = ctx.createGain();
          const env = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(notes[i], st);
          ov.type = 'sine';
          ov.frequency.setValueAtTime(notes[i] * 2, st);
          ovG.gain.setValueAtTime(0.22, st);
          ovG.gain.exponentialRampToValueAtTime(0.002, st + 0.14);
          env.gain.setValueAtTime(0.0001, st);
          env.gain.linearRampToValueAtTime(0.20, st + 0.008);
          env.gain.exponentialRampToValueAtTime(0.0008, st + 0.34);
          env.gain.linearRampToValueAtTime(0, st + 0.36);
          osc.connect(env);
          ov.connect(ovG);
          ovG.connect(env);
          env.connect(cueBus);
          env.connect(cueErSend);
          osc.start(st);
          ov.start(st);
          osc.stop(st + 0.37);
          ov.stop(st + 0.16);
          osc.onended = () => {
            osc.disconnect();
            ov.disconnect();
            ovG.disconnect();
            env.disconnect();
          };
        }
      },

      // --- Wet Vermilion Rubber Stamp Press ---
      playStampThud() {
        if (!ensureContext() || muted) return;
        const t = ctx.currentTime + 0.002;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(142, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.095);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.46, t + 0.004);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        env.gain.linearRampToValueAtTime(0, t + 0.145);
        osc.connect(env);
        env.connect(sfxBus);
        osc.start(t);
        osc.stop(t + 0.155);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
        playNoiseBurst(t, 0.055, 'bandpass', 620, 380, 1.8, 0.24, sfxBus, false);
      },
    };

    // Triple background silence bindings (visibilitychange + pagehide + blur) with !document.hidden guards
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) api.suspendForBackground();
      else api.resumeFromBackground();
    });
    global.addEventListener('pagehide', () => api.suspendForBackground());
    global.addEventListener('blur', () => api.suspendForBackground());
    global.addEventListener('pageshow', () => {
      if (!document.hidden) api.resumeFromBackground();
    });
    global.addEventListener('focus', () => {
      if (!document.hidden) api.resumeFromBackground();
    });

    return api;
  }

  Caotai.createAudioEngine = createAudioEngine;
})(window);

(function (global) {
  'use strict';

  var SW = (global.SW = global.SW || {});

  var DEG2RAD = Math.PI / 180;
  var WAVE_N = 16;

  // 四阶巨物 + 飞升加时配置（原点位于容器液腔底中心，向上为 -y）
  var TIERS = [
    {
      index: 0,
      badge: '一阶',
      name: '1.5L 宿舍大水',
      shortName: '1.5L 宿舍水',
      liters: 1.5,
      targetSips: 7,
      camScale: 1.00,
      mouthX: 188,
      mouthY: 378,
      rHeat: 3.2,
      inertia: 1.00,
      torqueUp: 640,
      springK: 245,
      damp: 10.2,
      sloshGain: 48,
      comGain: 28,
      maxPourRate: 96,
      glugRate: 0.28,
      iceCount: 0,
      hotSwitch: false,
      isDispenser: false,
      clearBonus: 600,
      scoreMult: 1.0,
      bodyW: 62,
      bodyH: 138,
      neckW: 20,
      neckH: 20,
      cabH: 0
    },
    {
      index: 1,
      badge: '二阶',
      name: '4.5L 提手家庭桶',
      shortName: '4.5L 家庭桶',
      liters: 4.5,
      targetSips: 9,
      camScale: 0.92,
      mouthX: 184,
      mouthY: 392,
      rHeat: 5.6,
      inertia: 1.42,
      torqueUp: 670,
      springK: 280,
      damp: 9.2,
      sloshGain: 60,
      comGain: 44,
      maxPourRate: 118,
      glugRate: 0.48,
      iceCount: 0,
      hotSwitch: false,
      isDispenser: false,
      clearBonus: 1200,
      scoreMult: 1.35,
      bodyW: 96,
      bodyH: 156,
      neckW: 26,
      neckH: 22,
      cabH: 0
    },
    {
      index: 2,
      badge: '三阶',
      name: '18.9L 饮水机蓝桶',
      shortName: '18.9L 蓝桶',
      liters: 18.9,
      targetSips: 12,
      camScale: 0.78,
      mouthX: 168,
      mouthY: 410,
      rHeat: 8.8,
      inertia: 1.96,
      torqueUp: 810,
      springK: 345,
      damp: 8.6,
      sloshGain: 70,
      comGain: 58,
      maxPourRate: 134,
      glugRate: 0.66,
      iceCount: 2,
      hotSwitch: false,
      isDispenser: false,
      clearBonus: 2200,
      scoreMult: 1.85,
      bodyW: 132,
      bodyH: 186,
      neckW: 32,
      neckH: 24,
      cabH: 0
    },
    {
      index: 3,
      badge: '四阶',
      name: '38.8L 立式饮水机',
      shortName: '38.8L 饮水机',
      liters: 38.8,
      targetSips: 14,
      camScale: 0.66,
      mouthX: 160,
      mouthY: 424,
      rHeat: 11.0,
      inertia: 2.48,
      torqueUp: 950,
      springK: 400,
      damp: 8.1,
      sloshGain: 80,
      comGain: 68,
      maxPourRate: 148,
      glugRate: 0.76,
      iceCount: 2,
      hotSwitch: true,
      isDispenser: true,
      clearBonus: 3600,
      scoreMult: 2.5,
      // 顶置透明大蓝桶高 154+22=176px vs 底座机柜 92px，大蓝桶占比 65.7% >= 58%
      bodyW: 148,
      bodyH: 154,
      neckW: 32,
      neckH: 22,
      cabH: 92
    },
    {
      index: 4,
      badge: '飞升',
      name: '超压大水胆饮水机',
      shortName: '飞升超压机',
      liters: 50.0,
      targetSips: 15,
      camScale: 0.66,
      mouthX: 160,
      mouthY: 424,
      rHeat: 12.0,
      inertia: 2.52,
      torqueUp: 980,
      springK: 410,
      damp: 8.1,
      sloshGain: 82,
      comGain: 70,
      maxPourRate: 156,
      glugRate: 0.80,
      iceCount: 2,
      hotSwitch: true,
      isDispenser: true,
      clearBonus: 4800,
      // stageMult = tier.scoreMult * (isOvertime ? 1.5 : 1.0) = 2.5 * 1.5 = 3.75
      scoreMult: 2.5,
      bodyW: 148,
      bodyH: 154,
      neckW: 32,
      neckH: 22,
      cabH: 92
    }
  ];

  // 与 renderer._traceBottleInnerPath 严格一致的收肩瓶形多边形
  function buildBottlePoly(t) {
    var hw = t.bodyW * 0.5 - 2;
    var bh = t.bodyH;
    var nw = t.neckW * 0.5 - 1;
    var nh = t.neckH;
    return [
      [-hw + 4, -1],
      [hw - 4, -1],
      [hw, -7],
      [hw, -bh * 0.82],
      [hw * 0.72, -bh * 0.94],
      [nw, -bh],
      [nw, -(bh + nh)],
      [-nw, -(bh + nh)],
      [-nw, -bh],
      [-hw * 0.72, -bh * 0.94],
      [-hw, -bh * 0.82],
      [-hw, -7]
    ];
  }

  var LUT_ANGLES = 19; // 0..90 deg step 5
  var LUT_FILLS = 101; // 0..100% step 1%

  function polyArea(poly) {
    var a = 0;
    var n = poly.length;
    for (var i = 0; i < n; i++) {
      var p = poly[i];
      var q = poly[(i + 1) % n];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return Math.abs(a) * 0.5;
  }

  // 裁剪多边形保留 y >= yCut（世界重力向下 +y）
  function clipPolyBelowY(poly, yCut) {
    var out = [];
    var n = poly.length;
    var xMin = 1e9;
    var xMax = -1e9;
    for (var i = 0; i < n; i++) {
      var a = poly[i];
      var b = poly[(i + 1) % n];
      var aIn = a[1] >= yCut;
      var bIn = b[1] >= yCut;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        var t = (yCut - a[1]) / (b[1] - a[1]);
        var ix = a[0] + (b[0] - a[0]) * t;
        out.push([ix, yCut]);
        if (ix < xMin) xMin = ix;
        if (ix > xMax) xMax = ix;
      }
    }
    if (out.length < 3) return { area: 0, xL: 0, xR: 0 };
    if (xMin > xMax) {
      for (var k = 0; k < out.length; k++) {
        if (out[k][0] < xMin) xMin = out[k][0];
        if (out[k][0] > xMax) xMax = out[k][0];
      }
    }
    return { area: polyArea(out), xL: xMin, xR: xMax };
  }

  function buildVolLUTForTier(t) {
    var poly = buildBottlePoly(t);
    var totalArea = polyArea(poly);
    var yArr = new Float32Array(LUT_ANGLES * LUT_FILLS);
    var xlArr = new Float32Array(LUT_ANGLES * LUT_FILLS);
    var xrArr = new Float32Array(LUT_ANGLES * LUT_FILLS);

    for (var ai = 0; ai < LUT_ANGLES; ai++) {
      // 瓶身绕底心逆时针旋转 -thetaRad 向左侧主角嘴部倾倒
      var rad = (ai * 5) * DEG2RAD;
      var cs = Math.cos(rad);
      var sn = Math.sin(rad);
      var rot = new Array(poly.length);
      var minY = 1e9;
      var maxY = -1e9;
      for (var c = 0; c < poly.length; c++) {
        var lx = poly[c][0];
        var ly = poly[c][1];
        // rotate(-rad): x' = lx*cos + ly*sin, y' = -lx*sin + ly*cos
        var rx = lx * cs + ly * sn;
        var ry = -lx * sn + ly * cs;
        rot[c] = [rx, ry];
        if (ry < minY) minY = ry;
        if (ry > maxY) maxY = ry;
      }

      for (var fi = 0; fi < LUT_FILLS; fi++) {
        var idx = ai * LUT_FILLS + fi;
        var frac = fi / 100;
        if (frac <= 0.001) {
          yArr[idx] = maxY + 2;
          xlArr[idx] = rot[0][0];
          xrArr[idx] = rot[0][0];
        } else if (frac >= 0.999) {
          yArr[idx] = minY - 2;
          xlArr[idx] = -t.bodyH;
          xrArr[idx] = t.bodyH;
        } else {
          var targetArea = totalArea * frac;
          var lo = minY;
          var hi = maxY;
          var res = { area: 0, xL: 0, xR: 0 };
          for (var iter = 0; iter < 14; iter++) {
            var mid = (lo + hi) * 0.5;
            res = clipPolyBelowY(rot, mid);
            if (res.area > targetArea) {
              lo = mid;
            } else {
              hi = mid;
            }
          }
          yArr[idx] = (lo + hi) * 0.5;
          xlArr[idx] = res.xL;
          xrArr[idx] = res.xR;
        }
      }
    }
    return { yArr: yArr, xlArr: xlArr, xrArr: xrArr };
  }

  var VOL_LUTS = [];
  for (var ti = 0; ti < TIERS.length; ti++) {
    VOL_LUTS.push(buildVolLUTForTier(TIERS[ti]));
  }

  function sampleVolLUT(tierIdx, absThetaDeg, fillFrac, outObj) {
    var lut = VOL_LUTS[Math.min(VOL_LUTS.length - 1, tierIdx)];
    var aClamped = Math.max(0, Math.min(90, absThetaDeg));
    var fClamped = Math.max(0, Math.min(1, fillFrac));
    var aPos = aClamped / 5;
    var fPos = fClamped * 100;
    var a0 = Math.min(LUT_ANGLES - 2, Math.floor(aPos));
    var f0 = Math.min(LUT_FILLS - 2, Math.floor(fPos));
    var at = aPos - a0;
    var ft = fPos - f0;

    var i00 = a0 * LUT_FILLS + f0;
    var i01 = i00 + 1;
    var i10 = (a0 + 1) * LUT_FILLS + f0;
    var i11 = i10 + 1;

    var y0 = lut.yArr[i00] + (lut.yArr[i01] - lut.yArr[i00]) * ft;
    var y1 = lut.yArr[i10] + (lut.yArr[i11] - lut.yArr[i10]) * ft;
    var xl0 = lut.xlArr[i00] + (lut.xlArr[i01] - lut.xlArr[i00]) * ft;
    var xl1 = lut.xlArr[i10] + (lut.xlArr[i11] - lut.xlArr[i10]) * ft;
    var xr0 = lut.xrArr[i00] + (lut.xrArr[i01] - lut.xrArr[i00]) * ft;
    var xr1 = lut.xrArr[i10] + (lut.xrArr[i11] - lut.xrArr[i10]) * ft;

    if (outObj) {
      outObj.surfaceY = y0 + (y1 - y0) * at;
      outObj.xL = xl0 + (xl1 - xl0) * at;
      outObj.xR = xr0 + (xr1 - xr0) * at;
      return outObj;
    }
    return y0 + (y1 - y0) * at;
  }

  function createPool(size, factory) {
    var arr = new Array(size);
    for (var i = 0; i < size; i++) {
      arr[i] = factory();
      arr[i].active = false;
    }
    return arr;
  }

  function acquireFromPool(pool) {
    for (var i = 0; i < pool.length; i++) {
      if (!pool[i].active) {
        pool[i].active = true;
        return pool[i];
      }
    }
    return null;
  }

  function getTier(s) {
    return TIERS[Math.min(TIERS.length - 1, s.tierIndex)];
  }

  function getStageMult(s) {
    var t = getTier(s);
    return t.scoreMult * (s.isOvertime ? 1.5 : 1.0);
  }

  function getMouthPct(val) {
    return Math.max(0, Math.min(100, Math.floor((val || 0) + 1e-6)));
  }

  function getGoldMin(s) {
    if (!s || s.tierIndex === 0) return 75;
    if (s.tierIndex === 1) return 78;
    return 80;
  }

  function drinkPan(x) {
    return Math.max(-0.50, Math.min(0.50, ((x - 187.5) / 160) * 0.50));
  }

  // 预分配零 GC 复用结构体
  var _pivotOut = { x: 0, y: 0, baseY: 0, swingProg: 0, rotRad: 0 };
  var _anchorOut = { x: 0, y: 0 };
  var _audioParams = {
    pouring: false,
    pourIntensity: 0,
    mouthPct: 0,
    fillFrac: 1,
    tier: 0,
    tiltDeg: 0,
    heat: 0,
    fever: 0,
    overtime: false
  };

  // 与 renderer 共享的容器枢轴与饮水机插头线挂点计算（零每帧对象分配，确保 Verlet 绳 100% 精准贴合机身）
  function getContainerPivot(s) {
    var t = getTier(s);
    var swingProg = s.swingTimer > 0 ? Math.sin((s.swingTimer / 0.25) * Math.PI) : 0;
    var swingOffX = swingProg * s.swingDir * 48;
    var swingOffY = -swingProg * 10;
    _pivotOut.x = s.mouthX + 106 + (t.index >= 2 ? 20 : (t.index === 1 ? 12 : 0)) + swingOffX;
    _pivotOut.y = s.mouthY - 12 - (t.index >= 2 ? 12 : 0) + swingOffY;
    _pivotOut.baseY = t.isDispenser ? -6 : 54;
    _pivotOut.swingProg = swingProg;
    _pivotOut.rotRad = -(s.theta * DEG2RAD) + swingProg * s.swingDir * 0.24;
    return _pivotOut;
  }

  function getDispenserCordAnchor(s) {
    var t = getTier(s);
    var pv = getContainerPivot(s);
    var cw = t.bodyW + 14;
    var localX = cw * 0.5 - 2;
    var localY = pv.baseY + t.cabH - 18;
    var cs = Math.cos(pv.rotRad);
    var sn = Math.sin(pv.rotRad);
    _anchorOut.x = pv.x + localX * cs - localY * sn;
    _anchorOut.y = pv.y + localX * sn + localY * cs;
    return _anchorOut;
  }

  function initCord(s) {
    var anchor = getDispenserCordAnchor(s);
    for (var i = 0; i < 5; i++) {
      s.cordX[i] = anchor.x + i * 7;
      s.cordY[i] = anchor.y + i * 17;
      s.cordPX[i] = s.cordX[i];
      s.cordPY[i] = s.cordY[i];
    }
    for (var k = 0; k < 4; k++) {
      s.cordAngles[k] = 0.08;
      s.cordVels[k] = 0;
    }
  }

  function createGameState() {
    var s = {
      mode: 'TITLE', // 'TITLE' | 'PLAYING' | 'PAUSED' | 'RESULT'
      timeLeft: 90.0,
      elapsed: 0,
      score: 0,
      totalLiters: 0,
      savedMoney: 0,
      savedLog: [],
      battedByKind: { boba: 0, coffee: 0, cheese: 0 },
      tierIndex: 0,
      maxTierReached: 0,
      tiersCleared: 0,
      isOvertime: false,
      overtimeTime: 0,

      // Core hydration & dignity
      heat: 8,
      mouth: 0,
      stamps: 3,
      fever: 0,
      gulpStreak: 0,
      maxGulpStreak: 0,
      batStreak: 0,
      maxBatStreak: 0,
      goldenCount: 0,
      godlikeCount: 0,
      weakSipCount: 0,
      beatHitCount: 0,
      chokeCount: 0,
      smashCount: 0,
      drinkHitCount: 0,
      hotScaldCount: 0,
      drinksBatted: 0,
      endReason: 'time',      // 'time' | 'heat' | 'stamps'
      lastFailCause: 'time',  // 'time' | 'heat' | 'choke' | 'smash' | 'drink' | 'hot'

      // Container fluid & rigid body
      containerFill: 1.0,
      theta: 6,
      omega: 0,
      alpha: 0,
      valveOpen: false,
      pouring: false,
      pourRate: 0,
      lastActivePourRate: 0,
      streamVisual: 0,
      tailTimer: 0,
      lutSample: { surfaceY: -80, xL: -30, xR: 30 },

      // 16-node two-way coupled shallow-water wave (waveH > 0 = water surface lifted UPWARD!)
      waveH: new Float32Array(WAVE_N),
      waveV: new Float32Array(WAVE_N),
      waveCOM: 0,

      // 弹簧形变与街机打击感 Juice
      containerSquash: 0,
      containerSquashV: 0,
      cheekSquash: 0,
      hairBlow: 0,
      glassesTilt: 0,

      // Input & arcade safety locks
      pourHeld: false,
      requireRepress: false,
      gulpCooldown: 0,
      gulpBufferTimer: 0,
      coughTimer: 0,
      swingTimer: 0,
      swingDir: 0,
      swingCooldown: 0,
      postSwingPourLock: 0,
      swingBeatSynced: false,
      swingHitIds: [],
      swingHitCount: 0,
      lastWhiffPopupTime: -10,
      stunTimer: 0,
      hurtGraceTimer: 0,
      resumeGraceTimer: 0,
      hitstopTimer: 0,
      crushTimer: 0,
      crushPending: false,
      screenShake: 0,
      lastCountdownSec: 6,

      // Camera smooth interpolation
      camScale: 1.0,
      mouthX: 188,
      mouthY: 378,

      // Character micro-expression & meme animation timers
      charState: 'IDLE', // IDLE | POURING | GOLDEN | GODLIKE | WEAK_SIP | HOT_STRESS | CHOKE | SMASHED | SWING_FIERCE
      charTimer: 0,
      glintTimer: 0,
      chokeTimer: 0,
      pinkyTimer: 0,
      smashTimer: 0,
      throatAnim: 0,
      auraTimer: 0,
      auraRadius: 0,
      auraGodlike: false,
      haBurst: {
        active: false,
        timer: 0,
        maxTimer: 0.52,
        isGodlike: false,
        text: '哈——!'
      },

      // 首屏第 0 帧即满构图活体小剧场（初始相位 cycle=1.95，右上纯白天空 x=322, y=224 完整挑衅，0.35s 后眼镜爆光吓退）
      titleTease: {
        active: true,
        x: 322,
        y: 224,
        scale: 1,
        alpha: 1,
        scared: false,
        glint: 0,
        cycleTime: 1.95
      },

      // Negative-pressure glug
      negPressure: 0,
      glugTimer: 0,
      glugSurge: false,
      glugBubbleY: 0,

      // Ice cube 3-stage state machine (Tier 2+)
      iceCubes: [
        { active: false, state: 'FLOAT', x: -18, y: 0, timer: 0, progress: 0, rot: 0.2 },
        { active: false, state: 'FLOAT', x: 18, y: 0, timer: 0, progress: 0, rot: -0.4 }
      ],

      // Tier 3/4 red hot-water switch & Verlet 5-node 3-prong cord
      hotState: 'BLUE', // 'BLUE' | 'WARN' | 'SCALD'
      hotTimer: 0,
      hotTiltAccum: 0,
      cordCount: 5,
      cordX: new Float32Array(5),
      cordY: new Float32Array(5),
      cordPX: new Float32Array(5),
      cordPY: new Float32Array(5),
      cordAngles: new Float32Array(4),
      cordVels: new Float32Array(4),

      // HazardMutex: 纳管负压 + 冰块 + 4 阶红灯烫水 + 饮料抵嘴窗
      hazardMutex: {
        active: null,
        lastEndTime: -10,
        lastGlugEnd: -10,
        lastIceEnd: -10,
        lastHotEnd: -10
      },

      // Temptation drinks (max 2 concurrent)
      drinks: [],
      drinkIdSeq: 1,
      firstDrinkSpawned: false,
      nextDrinkTimer: 6.0,
      pendingPairTimer: 0,
      pendingPairSide: 1,
      pendingPairId: 0,
      pairIdSeq: 1,
      pairFirstSwattedId: 0,
      pendingPairActive: false,
      nextDrinkIsRefill: false,

      // Crying waiter easter egg (3 / 6 / 9 bat streak，弹性跳入)
      waiter: {
        active: false,
        timer: 0,
        pop: 0,
        popVel: 0,
        text: '',
        sub: '',
        signAngle: 0,
        signVel: 0,
        milestone: 0
      },

      // Zero-popup intuitive onboarding
      onboard: {
        elapsed: 0,
        didPour: false,
        didGulp: false,
        gulpCount: 0,
        didSwing: false,
        sawDrink: false
      },

      // Peak-frame snapshot & 0.15s four-corner shutter flash
      snapRequest: null,
      bestSnapPriority: 0,
      bestSnapCaption: '强者实拍',
      bestSnapCause: '',
      snapFlashTimer: 0,
      snapFlashCaption: '',

      // Pre-allocated zero-GC visual pools（含抛物线飞片奶盖 flyingCaps）
      flyingCaps: createPool(6, function () {
        return { active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0, squash: 1, life: 0, maxLife: 1.05 };
      }),
      particles: createPool(160, function () {
        return { active: false, kind: 'drop', x: 0, y: 0, vx: 0, vy: 0, size: 4, life: 0, maxLife: 0.5, rot: 0, vrot: 0, color: '#5CAEE8' };
      }),
      popups: createPool(28, function () {
        return { active: false, x: 0, y: 0, vy: -42, text: '', color: '#1652B8', scale: 1, life: 0, maxLife: 0.95 };
      }),
      rings: createPool(14, function () {
        return { active: false, x: 0, y: 0, r: 10, maxR: 220, color: '#1652B8', life: 0, maxLife: 0.45, thick: 4 };
      })
    };

    resetTierEntities(s, 0);
    return s;
  }

  function resetTierEntities(s, idx) {
    s.tierIndex = Math.min(TIERS.length - 1, idx);
    var t = getTier(s);
    s.containerFill = 1.0;
    s.theta = idx === 0 ? 7 : 6;
    s.omega = 0;
    s.alpha = 0;
    s.valveOpen = false;
    s.pouring = false;
    s.pourRate = 0;
    s.lastActivePourRate = 0;
    s.tailTimer = 0;
    s.negPressure = 0;
    s.glugTimer = 0;
    s.glugSurge = false;
    s.hotState = 'BLUE';
    s.hotTimer = 0;
    s.hotTiltAccum = 0;
    s.crushPending = false;
    s.waveCOM = 0;

    // 升阶严格重置 HazardMutex 与电线状态，杜绝锁死！
    s.hazardMutex.active = null;
    s.hazardMutex.lastEndTime = s.elapsed;

    for (var i = 0; i < WAVE_N; i++) {
      s.waveH[i] = 0;
      s.waveV[i] = 0;
    }
    for (var c = 0; c < 2; c++) {
      s.iceCubes[c].active = c < t.iceCount;
      s.iceCubes[c].state = 'FLOAT';
      s.iceCubes[c].x = c === 0 ? -24 : 22;
      s.iceCubes[c].y = 0;
      s.iceCubes[c].timer = 0;
      s.iceCubes[c].progress = 0;
    }
    initCord(s);
    sampleVolLUT(s.tierIndex, Math.abs(s.theta), s.containerFill, s.lutSample);
  }

  function resetForNewRun(s) {
    s.mode = 'PLAYING';
    s.timeLeft = 90.0;
    s.elapsed = 0;
    s.score = 0;
    s.totalLiters = 0;
    s.savedMoney = 0;
    s.savedLog = [];
    s.battedByKind.boba = 0;
    s.battedByKind.coffee = 0;
    s.battedByKind.cheese = 0;
    s.tierIndex = 0;
    s.maxTierReached = 0;
    s.tiersCleared = 0;
    s.isOvertime = false;
    s.overtimeTime = 0;

    s.heat = 8;
    s.mouth = 0;
    s.stamps = 3;
    s.fever = 0;
    s.gulpStreak = 0;
    s.maxGulpStreak = 0;
    s.batStreak = 0;
    s.maxBatStreak = 0;
    s.goldenCount = 0;
    s.godlikeCount = 0;
    s.weakSipCount = 0;
    s.beatHitCount = 0;
    s.chokeCount = 0;
    s.smashCount = 0;
    s.drinkHitCount = 0;
    s.hotScaldCount = 0;
    s.drinksBatted = 0;
    s.endReason = 'time';
    s.lastFailCause = 'time';

    s.valveOpen = false;
    s.pouring = false;
    s.pourRate = 0;
    s.lastActivePourRate = 0;
    s.streamVisual = 0;
    s.tailTimer = 0;
    s.pourHeld = false;
    s.requireRepress = false;
    s.gulpCooldown = 0;
    s.gulpBufferTimer = 0;
    s.coughTimer = 0;
    s.containerSquash = 0;
    s.containerSquashV = 0;
    s.cheekSquash = 0;
    s.hairBlow = 0;
    s.glassesTilt = 0;

    s.swingTimer = 0;
    s.swingDir = 0;
    s.swingCooldown = 0;
    s.postSwingPourLock = 0;
    s.swingBeatSynced = false;
    s.swingHitIds.length = 0;
    s.swingHitCount = 0;
    s.lastWhiffPopupTime = -10;
    s.stunTimer = 0;
    s.hurtGraceTimer = 0;
    s.resumeGraceTimer = 0;
    s.hitstopTimer = 0;
    s.crushTimer = 0;
    s.screenShake = 0;
    s.lastCountdownSec = 6;

    s.camScale = TIERS[0].camScale;
    s.mouthX = TIERS[0].mouthX;
    s.mouthY = TIERS[0].mouthY;

    s.charState = 'IDLE';
    s.charTimer = 0;
    s.glintTimer = 0;
    s.chokeTimer = 0;
    s.pinkyTimer = 0;
    s.smashTimer = 0;
    s.throatAnim = 0;
    s.auraTimer = 0;
    s.auraRadius = 0;
    s.auraGodlike = false;
    s.haBurst.active = false;
    s.haBurst.timer = 0;

    s.hazardMutex.active = null;
    s.hazardMutex.lastEndTime = -10;
    s.hazardMutex.lastGlugEnd = -10;
    s.hazardMutex.lastIceEnd = -10;
    s.hazardMutex.lastHotEnd = -10;

    s.drinks.length = 0;
    s.firstDrinkSpawned = false;
    s.nextDrinkTimer = 6.0;
    s.pendingPairTimer = 0;
    s.pendingPairActive = false;
    s.pairFirstSwattedId = 0;
    s.nextDrinkIsRefill = false;

    s.waiter.active = false;
    s.waiter.timer = 0;
    s.waiter.pop = 0;
    s.waiter.popVel = 0;
    s.waiter.signAngle = 0;
    s.waiter.signVel = 0;
    s.waiter.milestone = 0;

    s.onboard.elapsed = 0;
    s.onboard.didPour = false;
    s.onboard.didGulp = false;
    s.onboard.gulpCount = 0;
    s.onboard.didSwing = false;
    s.onboard.sawDrink = false;

    s.snapRequest = null;
    s.bestSnapPriority = 0;
    s.bestSnapCaption = '强者实拍';
    s.bestSnapCause = '';
    s.snapFlashTimer = 0;
    s.snapFlashCaption = '';

    for (var f = 0; f < s.flyingCaps.length; f++) s.flyingCaps[f].active = false;
    for (var i = 0; i < s.particles.length; i++) s.particles[i].active = false;
    for (var j = 0; j < s.popups.length; j++) s.popups[j].active = false;
    for (var k = 0; k < s.rings.length; k++) s.rings[k].active = false;

    resetTierEntities(s, 0);
  }

  function spawnParticle(s, kind, x, y, vx, vy, size, life, color) {
    var p = acquireFromPool(s.particles);
    if (!p) return;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.rot = Math.random() * Math.PI * 2;
    p.vrot = (Math.random() - 0.5) * 14;
    p.color = color;
  }

  // 3 槽垂直错位（间隔 22px）防双飘字叠字！
  function spawnPopup(s, x, y, text, color, scale) {
    var p = acquireFromPool(s.popups);
    if (!p) return;
    var cx = Math.max(66, Math.min(309, x));
    var baseY = Math.max(82, Math.min(462, y));
    var chosenY = baseY;

    for (var slot = 0; slot < 3; slot++) {
      var candY = Math.max(76, baseY - slot * 22);
      var collided = false;
      for (var i = 0; i < s.popups.length; i++) {
        var other = s.popups[i];
        if (!other.active || other === p) continue;
        if (Math.abs(other.x - cx) < 108 && Math.abs(other.y - candY) < 21) {
          collided = true;
          break;
        }
      }
      if (!collided) {
        chosenY = candY;
        break;
      }
      chosenY = candY;
    }

    p.x = cx;
    p.y = chosenY;
    p.vy = -38;
    p.text = text;
    p.color = color || '#1652B8';
    p.scale = scale || 1.0;
    p.life = 0.96;
    p.maxLife = 0.96;
  }

  function spawnRing(s, x, y, maxR, color, thick) {
    var r = acquireFromPool(s.rings);
    if (!r) return;
    r.x = x;
    r.y = y;
    r.r = 14;
    r.maxR = maxR;
    r.color = color;
    r.thick = thick || 4;
    r.life = 0.42;
    r.maxLife = 0.42;
  }

  function spawnFlyingCap(s, x, y, dir, power) {
    var cap = acquireFromPool(s.flyingCaps);
    if (!cap) return;
    var flyDir = dir < 0 ? -1 : 1;
    var pwr = power || 1;
    cap.x = x;
    cap.y = y;
    cap.vx = flyDir * (310 + 95 * pwr);
    cap.vy = -275 - 55 * pwr;
    cap.rot = 0;
    cap.vrot = flyDir * 13.5;
    cap.squash = 1.34;
    cap.life = 1.05;
    cap.maxLife = 1.05;
  }

  function requestSnapshot(s, priority, caption, causeKey, force) {
    if (force || priority >= s.bestSnapPriority) {
      s.snapRequest = {
        priority: force ? Math.max(priority, s.bestSnapPriority + 1) : priority,
        caption: caption,
        causeKey: causeKey || '',
        force: !!force
      };
    }
  }

  function addWaveImpulse(s, strength, dir) {
    for (var i = 0; i < WAVE_N; i++) {
      var u = i / (WAVE_N - 1);
      // waveH > 0 = 水面物理抬升；dir > 0 推向右侧或左侧激发自然晃荡
      s.waveV[i] += (0.5 - u) * strength * dir;
    }
  }

  function isDrinkNearStrikeWindow(s, windowSec) {
    for (var i = 0; i < s.drinks.length; i++) {
      var d = s.drinks[i];
      if (!d.alive || d.batted || d.kind === 'refill') continue;
      if (d.phase === 'TELEGRAPH' && d.telegraphTimer <= windowSec) return true;
      if (d.phase === 'SLIDE' || d.phase === 'WINDUP' || d.phase === 'LUNGE') return true;
    }
    return false;
  }

  // 全机关纳管 HazardMutex：负压咕嘟 + 冰块三段 + 4 阶红灯烫水 + 饮料抵嘴窗 (>=0.85s 互斥, >=0.50s 错峰饮料)
  function canStartBottleHazard(s, kind) {
    var hm = s.hazardMutex;
    if (hm.active !== null) return false;
    if (s.elapsed - hm.lastEndTime < 0.85) return false;
    if (isDrinkNearStrikeWindow(s, 0.50)) return false;
    if (kind === 'glug' && (s.elapsed - hm.lastIceEnd < 0.85 || s.elapsed - hm.lastHotEnd < 0.85 || s.elapsed - hm.lastGlugEnd < 1.10)) return false;
    if (kind === 'ice' && (s.elapsed - hm.lastGlugEnd < 0.85 || s.elapsed - hm.lastHotEnd < 0.85 || s.elapsed - hm.lastIceEnd < 1.40)) return false;
    if (kind === 'hot' && (s.elapsed - hm.lastGlugEnd < 0.85 || s.elapsed - hm.lastIceEnd < 0.85 || s.elapsed - hm.lastHotEnd < 2.20)) return false;
    return true;
  }

  function endBottleHazard(s, kind) {
    var hm = s.hazardMutex;
    if (hm.active === kind) hm.active = null;
    hm.lastEndTime = s.elapsed;
    if (kind === 'glug') hm.lastGlugEnd = s.elapsed;
    if (kind === 'ice') hm.lastIceEnd = s.elapsed;
    if (kind === 'hot') hm.lastHotEnd = s.elapsed;
  }

  function spawnDrink(s, forceKind, forceSide, isSecondOfPair, pairId, isTutorial) {
    var activeCount = 0;
    for (var i = 0; i < s.drinks.length; i++) {
      if (s.drinks[i].alive && !s.drinks[i].batted) activeCount++;
    }
    if (activeCount >= 2) return false;

    var side = forceSide || (Math.random() < 0.5 ? -1 : 1);
    var kind = forceKind;

    if (!kind) {
      if (s.nextDrinkIsRefill) {
        kind = 'refill';
        s.nextDrinkIsRefill = false;
      } else {
        var r = Math.random();
        if (s.tierIndex >= 2 && r < 0.35) {
          kind = 'cheese';
        } else if (s.tierIndex >= 1 && r < 0.68 && activeCount === 0) {
          kind = 'coffee_pair';
        } else {
          kind = 'boba';
        }
      }
    }

    var actualPairId = pairId || 0;
    if (kind === 'coffee_pair' && !isSecondOfPair) {
      actualPairId = s.pairIdSeq++;
    }

    var drinkKind = kind === 'coffee_pair' ? 'coffee' : kind;
    var teleDur = isTutorial ? 1.65 : 1.25;
    var drink = {
      id: s.drinkIdSeq++,
      kind: drinkKind,
      isTutorial: !!isTutorial,
      pairId: actualPairId,
      isPairLead: kind === 'coffee_pair' && !isSecondOfPair,
      isPairSecond: !!isSecondOfPair,
      side: side,
      phase: 'TELEGRAPH', // TELEGRAPH -> SLIDE -> WINDUP -> LUNGE
      telegraphTimer: teleDur,
      telegraphMax: teleDur,
      windupTimer: isTutorial ? 0.42 : 0.28,
      alive: true,
      batted: false,
      hp: drinkKind === 'cheese' ? 2 : 1,
      maxHp: drinkKind === 'cheese' ? 2 : 1,
      price: drinkKind === 'cheese' ? 40 : (drinkKind === 'coffee' ? 27 : (drinkKind === 'refill' ? 0 : 32)),
      shortTag: drinkKind === 'cheese' ? '厚奶盖 ¥40' : (drinkKind === 'coffee' ? '冰美式 ¥27' : (drinkKind === 'refill' ? '店员投降·补水包' : '芋泥波波 ¥32')),
      x: side < 0 ? -36 : 411,
      y: isSecondOfPair ? 178 : (drinkKind === 'coffee' ? 354 : (isTutorial ? 286 : 292 + (Math.random() - 0.5) * 32)),
      startY: isSecondOfPair ? 178 : 300,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      highArc: !!isSecondOfPair,
      hitFlash: 0
    };

    s.drinks.push(drink);
    s.onboard.sawDrink = true;

    if (kind === 'coffee_pair' && !isSecondOfPair) {
      s.pendingPairActive = true;
      s.pendingPairTimer = 0.80; // >= 0.78s 错峰对侧高抛
      s.pendingPairSide = -side;
      s.pendingPairId = actualPairId;
    }
    return true;
  }

  function triggerWaiterMilestone(s) {
    var streak = s.batStreak;
    if (streak === 3 || streak === 6 || (streak >= 9 && streak % 3 === 0)) {
      s.waiter.active = true;
      s.waiter.timer = 4.2;
      s.waiter.milestone = streak;
      s.waiter.pop = 0.05;
      s.waiter.popVel = 8.8;
      s.waiter.signAngle = -0.20;
      s.waiter.signVel = 3.0;
      if (streak === 3) {
        s.waiter.text = '求求了';
        s.waiter.sub = '第二杯半价';
      } else if (streak === 6) {
        s.waiter.text = '店员投降';
        s.waiter.sub = '改送补水包!';
        s.nextDrinkIsRefill = true;
        spawnPopup(s, 118, 412, '店员投降·补水包已发出！', '#1652B8', 1.06);
      } else {
        s.waiter.text = '店长也改';
        s.waiter.sub = '喝大水了！';
      }
      if (SW.audio) SW.audio.playWaiterCry();
    }
  }

  function shakeWaiter(s, dir) {
    if (!s.waiter.active) return;
    s.waiter.signVel += (dir || 1) * 16;
    for (var i = 0; i < 7; i++) {
      spawnParticle(
        s,
        'pearl',
        72 + (Math.random() - 0.5) * 34,
        462 + (Math.random() - 0.5) * 18,
        (dir || 1) * (50 + Math.random() * 90),
        -75 - Math.random() * 65,
        3.5 + Math.random() * 2,
        0.75,
        '#1E2329'
      );
    }
  }

  function recordDrinkSaved(s, drink, bonusLabel, onBeat) {
    s.onboard.didSwing = true;
    s.drinksBatted += 1;
    s.batStreak += 1;
    if (s.batStreak > s.maxBatStreak) s.maxBatStreak = s.batStreak;
    if (drink.kind === 'boba') s.battedByKind.boba += 1;
    else if (drink.kind === 'coffee') s.battedByKind.coffee += 1;
    else if (drink.kind === 'cheese') s.battedByKind.cheese += 1;

    if (drink.price > 0) {
      s.savedMoney += drink.price;
      s.savedLog.unshift({ name: drink.shortTag, price: drink.price });
      if (s.savedLog.length > 7) s.savedLog.pop();
    }
    var beatSuffix = onBeat ? ' ★卡点+12%' : '';
    if (bonusLabel) {
      spawnPopup(s, drink.x, drink.y - 26, bonusLabel + beatSuffix, '#D83A2A', 1.12);
    } else if (drink.price > 0) {
      spawnPopup(s, drink.x, drink.y - 22, '立省 ¥' + drink.price + beatSuffix, '#D83A2A', 1.05);
    }
    triggerWaiterMilestone(s);
  }

  function spawnBeatStars(s, x, y) {
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      spawnParticle(s, 'star', x, y, Math.cos(a) * 145, Math.sin(a) * 145 - 35, 5.5, 0.52, i % 2 === 0 ? '#E5A414' : '#5CAEE8');
    }
  }

  function knockOutDrink(s, drink, dir, powerMult, reasonTag, onBeat) {
    if (drink.kind === 'refill') {
      drink.alive = false;
      drink.batted = true;
      s.heat = Math.max(0, s.heat - 18);
      s.score += Math.round(300 * getStageMult(s));
      spawnPopup(s, drink.x, drink.y - 20, '店员投降·补水包 -18%红温！', '#1652B8', 1.14);
      spawnRing(s, drink.x, drink.y, 92, '#5CAEE8', 3);
      for (var rp = 0; rp < 14; rp++) {
        var ang = (rp / 14) * Math.PI * 2;
        spawnParticle(s, 'drop', drink.x, drink.y, Math.cos(ang) * 140, Math.sin(ang) * 140 - 40, 4.5, 0.55, '#5CAEE8');
      }
      if (SW.audio) SW.audio.playBatDrink('refill', s.tierIndex, s.containerFill, false, drinkPan(drink.x));
      return;
    }

    drink.batted = true;
    drink.vx = (dir || drink.side) * (420 + 110 * powerMult);
    drink.vy = -245 - Math.random() * 90;
    drink.vrot = (dir || 1) * 16;

    var basePts = drink.kind === 'cheese' ? 320 : (drink.kind === 'coffee' ? 180 : 160);
    if (reasonTag === 'oneshot') basePts = 420;
    var labelOverride = reasonTag === 'oneshot' ? '一击破盾！立省 ¥40' : (reasonTag && reasonTag.indexOf('神级') === 0 ? reasonTag : null);

    if (drink.kind === 'coffee' && drink.pairId > 0) {
      if (s.pairFirstSwattedId === drink.pairId) {
        basePts += 240;
        labelOverride = '双倍清醒 · 拒绝凑单！';
        s.pairFirstSwattedId = 0;
      } else {
        s.pairFirstSwattedId = drink.pairId;
      }
    }

    var beatMult = onBeat ? 1.12 : 1.0;
    if (onBeat) {
      s.beatHitCount += 1;
      spawnBeatStars(s, drink.x, drink.y);
    }
    s.score += Math.round(basePts * getStageMult(s) * beatMult);
    recordDrinkSaved(s, drink, labelOverride, onBeat);

    for (var i = 0; i < 14; i++) {
      spawnParticle(
        s,
        i % 3 === 0 ? 'pearl' : 'drop',
        drink.x,
        drink.y,
        drink.vx * 0.42 + (Math.random() - 0.5) * 180,
        drink.vy * 0.4 + (Math.random() - 0.5) * 160,
        i % 3 === 0 ? 4.2 : 5.0,
        0.65,
        i % 3 === 0 ? '#1E2329' : (drink.kind === 'coffee' ? '#6D4A2E' : '#D83A2A')
      );
    }
    spawnRing(s, drink.x, drink.y, 74, '#D83A2A', 3);
    if (SW.audio) SW.audio.playBatDrink(reasonTag === 'oneshot' ? 'oneshot' : 'normal', s.tierIndex, s.containerFill, onBeat, drinkPan(drink.x));
  }

  function applyAuraToDrinks(s, isGodlike) {
    for (var i = 0; i < s.drinks.length; i++) {
      var d = s.drinks[i];
      if (!d.alive || d.batted) continue;
      if (!isGodlike && d.phase === 'TELEGRAPH') continue;
      var dir = d.x < s.mouthX ? -1 : 1;
      if (d.kind === 'cheese' && d.hp > 1) {
        // 黄金/神级「哈——！」波一击破盾秒杀厚奶盖 + 抛物线飞片！
        d.hp = 0;
        spawnFlyingCap(s, d.x, d.y - 24, dir, 1.35);
        for (var cp = 0; cp < 12; cp++) {
          spawnParticle(s, 'cheese', d.x, d.y - 22, dir * (160 + Math.random() * 140), -110 - Math.random() * 90, 7 + Math.random() * 4, 0.65, '#FFF5D6');
        }
        knockOutDrink(s, d, dir, isGodlike ? 1.6 : 1.35, 'oneshot', false);
        spawnPopup(s, d.x, d.y - 46, '哈气震碎厚奶盖！', '#1652B8', 1.14);
      } else {
        knockOutDrink(s, d, dir, isGodlike ? 1.6 : 1.25, isGodlike ? '神级通透清屏！' : null, false);
      }
    }
    if (isGodlike) {
      // 神级贴边一并震碎卡口浮冰与红灯烫水
      for (var ic = 0; ic < 2; ic++) {
        var cube = s.iceCubes[ic];
        if (cube.active && (cube.state === 'TELEGRAPH' || cube.state === 'CLOG')) {
          cube.state = 'FLOAT';
          cube.timer = 0;
          cube.progress = 0;
          endBottleHazard(s, 'ice');
          if (SW.audio) SW.audio.playIce('shatter');
        }
      }
      if (s.hotState === 'WARN') {
        s.hotState = 'BLUE';
        s.hotTimer = 0;
        s.hotTiltAccum = 0;
        endBottleHazard(s, 'hot');
        if (SW.audio) SW.audio.playHotSwitch('reset');
      }
    }
  }

  function loseStamp(s, causeKey, reasonLabel, snapshotPrio, snapshotCap) {
    s.stamps = Math.max(0, s.stamps - 1);
    s.lastFailCause = causeKey;
    s.fever = 0;
    s.gulpStreak = 0;
    s.cheekSquash = -0.35;
    s.screenShake = Math.max(s.screenShake, 11.5);
    spawnPopup(s, s.mouthX, Math.max(88, s.mouthY - 114), reasonLabel + ' 体面-1', '#D83A2A', 1.20);
    // 致死瞬间（stamps === 0）强制锁定图文一致的致死帧，杜绝死因与照片叙事打架！
    var isLethal = s.stamps <= 0;
    requestSnapshot(s, isLethal ? 120 : snapshotPrio, snapshotCap, causeKey, isLethal);
    if (SW.audio) SW.audio.playChokeTrombone();
    if (isLethal) {
      finishRun(s, 'stamps');
    }
  }

  function finishRun(s, reason) {
    if (s.mode === 'RESULT') return;
    s.mode = 'RESULT';
    s.endReason = reason;
    if (reason === 'heat') s.lastFailCause = 'heat';
    else if (reason === 'time') s.lastFailCause = 'time';
    s.pourHeld = false;
    s.pouring = false;
    s.valveOpen = false;
    s.tailTimer = 0;
    if (SW.audio) {
      SW.audio.setMusicActive(false);
      if (reason === 'time') SW.audio.playWhistle(true);
    }
    if (s.bestSnapPriority < 10 && !s.snapRequest) {
      requestSnapshot(s, 10, '豪饮留影', 'highlight', false);
    }
  }

  function advanceTierOrCrush(s) {
    var t = getTier(s);
    s.crushPending = false;
    s.crushTimer = 0.68;
    s.tiersCleared += 1;
    var bonusPts = Math.round(t.clearBonus * (s.isOvertime ? 1.5 : 1.0));
    s.score += bonusPts;
    s.containerSquash = 0.42;
    s.containerSquashV = -3.8;
    var skyY = Math.max(88, s.mouthY - 116);
    if (s.stamps < 3) {
      s.stamps += 1;
      spawnPopup(s, s.mouthX, skyY, '捏爆空桶！体面+1', '#E5A414', 1.24);
    } else {
      spawnPopup(s, s.mouthX, skyY, '喝穿' + t.shortName + '！+' + bonusPts, '#1652B8', 1.24);
    }
    s.heat = Math.max(8, s.heat - 34);
    s.screenShake = Math.max(s.screenShake, 10.5);
    spawnRing(s, s.mouthX, s.mouthY - 36, 185, '#1652B8', 5);
    requestSnapshot(s, 75, '捏爆空桶', 'highlight', false);
    if (SW.audio) SW.audio.playCrushBucket(s.tierIndex);

    for (var i = 0; i < 24; i++) {
      var a = (i / 24) * Math.PI * 2;
      var spd = 95 + Math.random() * 170;
      spawnParticle(s, 'shard', s.mouthX + 26, s.mouthY - 52, Math.cos(a) * spd, Math.sin(a) * spd - 65, 6 + Math.random() * 4, 0.75, i % 2 === 0 ? '#5CAEE8' : '#1652B8');
    }

    if (s.tierIndex < 3) {
      resetTierEntities(s, s.tierIndex + 1);
      if (s.tierIndex > s.maxTierReached) s.maxTierReached = s.tierIndex;
    } else {
      s.isOvertime = true;
      resetTierEntities(s, 4);
      s.maxTierReached = 4;
      spawnPopup(s, 188, 128, '飞升加时冲榜！1.5倍功力！', '#E5A414', 1.28);
    }
  }

  // 挥桶单次命中集合 + 宽容可读判定（单杯诱惑全屏任意横向拍飞，双杯优先同侧；防双帧秒杀 2-HP 厚奶盖！）
  function sweepSwingHits(s, onBeat) {
    var isHeavyDispenser = s.tierIndex >= 3;
    var d = s.swingDir || 1;
    var strikeableCount = 0;
    for (var sc = 0; sc < s.drinks.length; sc++) {
      var cd = s.drinks[sc];
      if (cd.alive && !cd.batted && !(cd.phase === 'TELEGRAPH' && cd.telegraphTimer > 0.45)) {
        strikeableCount++;
      }
    }

    for (var di = 0; di < s.drinks.length; di++) {
      var drink = s.drinks[di];
      if (!drink.alive || drink.batted) continue;
      if (drink.phase === 'TELEGRAPH' && drink.telegraphTimer > 0.45) continue;
      if (s.swingHitIds.indexOf(drink.id) !== -1) continue;

      var dx = drink.x - s.mouthX;
      var dy = drink.y - s.mouthY;
      var dist = Math.hypot(dx, dy);
      var sameSide = (dx * d) >= -60;
      var hitOk = (sameSide && dist <= 275) || (strikeableCount <= 1 && dist <= 265) || dist <= 165;
      if (!hitOk) continue;

      // 无论玩家按 A 还是 D，单杯诱惑一律向杯体来侧外沿轰飞（视觉自然，绝不倒拍进脸里！）
      var knockOutDir = (strikeableCount <= 1 && (dx * d) < -20) ? (drink.side < 0 ? -1 : 1) : d;
      s.swingHitIds.push(drink.id);
      s.swingHitCount += 1;

      if (drink.kind === 'cheese' && drink.hp > 1) {
        if (isHeavyDispenser) {
          // 第 4 阶立式饮水机重抡一击破盾秒杀！42ms 顿帧 + 抛物线飞片奶盖
          drink.hp = 0;
          spawnFlyingCap(s, drink.x, drink.y - 24, knockOutDir, 1.45);
          s.hitstopTimer = Math.max(s.hitstopTimer, 0.042);
          s.screenShake = Math.max(s.screenShake, 11.5);
          s.containerSquash = 0.34;
          s.containerSquashV = -3.0;
          for (var c1 = 0; c1 < 16; c1++) {
            spawnParticle(s, 'cheese', drink.x, drink.y - 22, knockOutDir * (200 + Math.random() * 160), -125 - Math.random() * 100, 7 + Math.random() * 4, 0.70, '#FFF5D6');
          }
          knockOutDrink(s, drink, knockOutDir, 1.60, 'oneshot', onBeat);
          requestSnapshot(s, 92, '饮水机轰碎奶盖', 'highlight', false);
        } else {
          // 第 1 甩削飞 Q 弹厚奶盖：严格按来向推离 drink.side * 52（绝不倒推向脸部！）+ 24ms 顿帧 + 抛物线飞片！
          drink.hp = 1;
          drink.hitFlash = 0.28;
          drink.phase = 'WINDUP';
          drink.windupTimer = 0.36;
          var knockDir = drink.side < 0 ? -1 : 1;
          drink.x = Math.max(32, Math.min(343, drink.x + knockDir * 52));
          drink.y = Math.max(150, drink.y - 12);
          spawnFlyingCap(s, drink.x, drink.y - 24, knockOutDir, 1.10);
          s.hitstopTimer = Math.max(s.hitstopTimer, 0.024);
          s.screenShake = Math.max(s.screenShake, 6.8);
          s.containerSquash = -0.22;
          s.containerSquashV = 2.4;
          spawnPopup(s, drink.x, drink.y - 34, '削飞厚奶盖！再来一甩！', '#E5A414', 1.08);
          for (var cp = 0; cp < 12; cp++) {
            spawnParticle(s, 'cheese', drink.x, drink.y - 20, knockOutDir * (180 + Math.random() * 145), -105 - Math.random() * 85, 6 + Math.random() * 4, 0.64, '#FFF5D6');
          }
          if (SW.audio) SW.audio.playBatDrink('shield_peel', s.tierIndex, s.containerFill, onBeat, drinkPan(drink.x));
        }
      } else {
        s.screenShake = Math.max(s.screenShake, isHeavyDispenser ? 9.5 : 6.2);
        s.containerSquash = -0.20;
        s.containerSquashV = 2.2;
        knockOutDrink(s, drink, knockOutDir, isHeavyDispenser ? 1.45 : 1.08, null, onBeat);
      }
    }
  }

  function triggerSwing(s, dir) {
    if (s.mode !== 'PLAYING' || s.crushTimer > 0 || s.stunTimer > 0) return false;
    if (s.swingTimer > 0 || s.swingCooldown > 0) return false;

    var d = dir === -1 ? -1 : 1;
    var beatInfo = SW.audio ? SW.audio.getBeatState() : null;
    var onBeat = !!(beatInfo && beatInfo.inWindow);

    s.swingTimer = 0.25;
    s.swingDir = d;
    s.swingCooldown = 0.16;     // 严格在 swingTimer <= 0 后才开始递减！
    s.postSwingPourLock = 0.08; // 严格在 swingTimer <= 0 后才开始递减！
    s.swingBeatSynced = onBeat; // 全挥桶有效帧完整保留 ±110ms 卡点加成！
    s.swingHitIds.length = 0;
    s.swingHitCount = 0;

    // 挥桶首帧强联锁：立即闭阀断流并清空尾流，在途水柱甩成横向雾珠（绝不同时倒水！）
    if (s.pouring || s.streamVisual > 0.08) {
      for (var i = 0; i < 12; i++) {
        spawnParticle(
          s,
          'drop',
          s.mouthX + 12 + (Math.random() - 0.5) * 18,
          s.mouthY - 18 - Math.random() * 38,
          d * (195 + Math.random() * 140),
          -35 + (Math.random() - 0.5) * 85,
          4 + Math.random() * 3,
          0.42,
          '#5CAEE8'
        );
      }
    }
    s.valveOpen = false;
    s.pouring = false;
    s.pourRate = 0;
    s.tailTimer = 0;
    s.streamVisual = 0;

    if (s.theta > 36) s.theta = 36;
    s.omega = Math.min(s.omega, -40);

    // 释放 45% 负压并注入浅水波冲击
    s.negPressure = Math.max(0, s.negPressure - 0.45);
    if (s.glugTimer > 0) {
      s.glugTimer = 0;
      s.glugSurge = false;
      s.swingHitCount += 1;
      endBottleHazard(s, 'glug');
      spawnPopup(s, s.mouthX + 26, Math.max(92, s.mouthY - 102), '震散气压！', '#5CAEE8', 0.96);
    }
    addWaveImpulse(s, 145, -d);

    // 震碎预告/堵口冰块
    var shatteredIce = false;
    for (var ic = 0; ic < 2; ic++) {
      var cube = s.iceCubes[ic];
      if (cube.active && (cube.state === 'TELEGRAPH' || cube.state === 'CLOG')) {
        cube.state = 'FLOAT';
        cube.timer = 0;
        cube.progress = 0;
        shatteredIce = true;
        s.swingHitCount += 1;
        s.score += Math.round(140 * getStageMult(s));
        endBottleHazard(s, 'ice');
        for (var sp = 0; sp < 12; sp++) {
          spawnParticle(s, 'shard', s.mouthX + 26, s.mouthY - 56, d * (120 + Math.random() * 140), -80 + Math.random() * 110, 4.5, 0.55, '#D4E1EC');
        }
      }
    }
    if (shatteredIce) {
      spawnPopup(s, s.mouthX + 18, Math.max(90, s.mouthY - 110), '震碎堵口冰！+140', '#5CAEE8', 1.08);
      if (SW.audio) SW.audio.playIce('shatter');
    }

    // 第 4 阶红灯烫水震回冷水蓝键
    if (s.hotState === 'WARN') {
      s.hotState = 'BLUE';
      s.hotTimer = 0;
      s.hotTiltAccum = 0;
      s.swingHitCount += 1;
      s.score += Math.round(180 * getStageMult(s));
      endBottleHazard(s, 'hot');
      spawnPopup(s, s.mouthX + 22, Math.max(90, s.mouthY - 116), '急甩震回冷水蓝键！+180', '#1652B8', 1.12);
      if (SW.audio) SW.audio.playHotSwitch('reset');
    }

    // 先施挥桶初始弹性拉伸与吹发，再判命中，防止首帧重击压扁被覆盖
    s.containerSquash = -0.26;
    s.containerSquashV = 2.6;
    s.hairBlow = Math.max(s.hairBlow, 0.42);

    // 挥桶命中饮品判定（带 ±110ms 卡点与立体声声像）
    sweepSwingHits(s, s.swingBeatSynced);

    // 预判空挥零体面惩罚：给无害轻反馈（短冷却 + 微风粒子），绝不扣体面印章！
    if (s.swingHitCount === 0) {
      var hasTelegraphOnly = false;
      for (var ti = 0; ti < s.drinks.length; ti++) {
        if (s.drinks[ti].alive && !s.drinks[ti].batted && s.drinks[ti].phase === 'TELEGRAPH') {
          hasTelegraphOnly = true;
          break;
        }
      }
      if (s.elapsed - s.lastWhiffPopupTime >= 0.75) {
        s.lastWhiffPopupTime = s.elapsed;
        spawnPopup(
          s,
          s.mouthX + d * 24,
          Math.max(94, s.mouthY - 104),
          hasTelegraphOnly ? '稍等现身再拍！' : '空挥 · 无诱惑',
          '#5A626D',
          0.86
        );
      }
      for (var wp = 0; wp < 4; wp++) {
        spawnParticle(s, 'steam', s.mouthX + d * 36, s.mouthY - 26 + (Math.random() - 0.5) * 26, d * (110 + Math.random() * 60), -18 + (Math.random() - 0.5) * 30, 4.5, 0.28, '#D4E1EC');
      }
    }

    // 吹歪哭丧脸店员纸牌并震掉珍珠
    shakeWaiter(s, d);

    // 鞭甩第 4 阶饮水机三脚插头线
    for (var ci = 1; ci < s.cordCount; ci++) {
      s.cordPX[ci] -= d * (4.5 + ci * 2.2);
    }

    s.charState = 'SWING_FIERCE';
    s.charTimer = 0.26;
    s.screenShake = Math.max(s.screenShake, s.swingHitCount > 0 ? (4.2 + s.tierIndex * 1.1) : 2.2);
    if (SW.audio) SW.audio.playSwing(s.tierIndex, s.containerFill, d * 0.50);
    return true;
  }

  function releasePourGulp(s) {
    if (s.mode !== 'PLAYING') return false;
    s.pourHeld = false;
    s.valveOpen = false;
    s.pouring = false;
    s.pourRate = 0;
    s.tailTimer = 0;
    s.streamVisual = 0;
    var m = getMouthPct(s.mouth);
    if (m >= 5) {
      if (s.swingTimer > 0 || s.gulpCooldown > 0 || s.crushTimer > 0 || s.stunTimer > 0) {
        s.gulpBufferTimer = 0.24;
      } else {
        executeGulp(s);
      }
      return true;
    }
    s.mouth = 0;
    return false;
  }

  function requestGulp(s) {
    if (s.mode !== 'PLAYING' || s.crushTimer > 0 || s.stunTimer > 0) return;
    if (s.swingTimer > 0 || s.gulpCooldown > 0) {
      s.gulpBufferTimer = 0.10;
      return;
    }
    executeGulp(s);
  }

  function executeGulp(s) {
    s.gulpBufferTimer = 0;
    // 统一整数展示口径，驱动全部阈值、降温公式与弹窗数字（彻底消除 96.01-96.99 提前神级及 79.6 显 80% 悖论！）
    var m = getMouthPct(s.mouth);

    // Gulp Preempt：立刻闭阀断流、清空 0.14s 尾流，并要求重新按压
    s.valveOpen = false;
    s.pouring = false;
    s.pourRate = 0;
    s.tailTimer = 0;
    s.streamVisual = 0;
    if (s.pourHeld) {
      s.requireRepress = true;
      s.pourHeld = false;
    }

    var skyY = Math.max(88, s.mouthY - 114); // 头顶纯纸白空域（headTop - 28px）

    // m < 5% 空嘴保护：轻量提示，不罚弱者抿水，不断连
    if (m < 5) {
      if (s.crushPending || s.containerFill <= 0.008) {
        advanceTierOrCrush(s);
        return;
      }
      s.mouth = 0;
      s.gulpCooldown = 0.16;
      s.coughTimer = 0.20;
      s.cheekSquash = -0.10;
      s.screenShake = Math.max(s.screenShake, 1.8);
      spawnPopup(s, s.mouthX, skyY, '按住灌水 · 亮金区松手咽下', '#4E5660', 0.92);
      if (SW.audio) SW.audio.playGulp(s.tierIndex, s.containerFill, 'empty', s.fever, false);
      return;
    }

    s.onboard.didGulp = true;
    s.onboard.gulpCount += 1;
    s.throatAnim = 1.0;

    var goldMin = getGoldMin(s);
    var beatInfo = SW.audio ? SW.audio.getBeatState() : null;
    var onBeat = !!(beatInfo && beatInfo.inWindow);
    var stageMult = getStageMult(s);
    var feverMult = 1 + s.fever * 0.18;
    var deltaH = 0;
    var gainedScore = 0;

    if (m < 35) {
      // <35% 弱者抿水
      deltaH = 3 + 4 * Math.pow(m / 35, 2);
      s.gulpCooldown = 0.34;
      gainedScore = 15;
      s.fever = 0;
      s.gulpStreak = 0;
      s.weakSipCount += 1;
      s.pinkyTimer = 0.72;
      s.cheekSquash = -0.24;
      s.containerSquash = 0.16;
      s.containerSquashV = -1.6;
      s.charState = 'WEAK_SIP';
      s.charTimer = 0.72;
      spawnPopup(s, s.mouthX, skyY, '弱者抿水 ' + m + '% +' + gainedScore, '#4E5660', 0.96);
      requestSnapshot(s, 50, '兰花指轻抿', 'highlight', false);
      if (SW.audio) SW.audio.playGulp(s.tierIndex, s.containerFill, 'weak', 0, false);
    } else if (m < goldMin) {
      // 35%-(goldMin-1)% 稳健中口：基础分随 m 线性递增！
      var midSpan = Math.max(1, goldMin - 35);
      deltaH = 7.5 + 5.5 * Math.pow((m - 35) / midSpan, 1.4);
      s.gulpCooldown = 0.28;
      var baseMid = 50 + 50 * ((m - 35) / midSpan);
      var midBeat = onBeat ? 1.12 : 1.0;
      gainedScore = Math.round(baseMid * stageMult * midBeat);
      s.gulpStreak += 1;
      s.cheekSquash = -0.30;
      s.containerSquash = 0.20;
      s.containerSquashV = -1.9;
      s.charState = 'IDLE';
      s.charTimer = 0.25;
      if (onBeat) {
        s.beatHitCount += 1;
        spawnBeatStars(s, s.mouthX, s.mouthY - 26);
      }
      spawnPopup(s, s.mouthX, skyY, '稳健中口 ' + m + '% +' + gainedScore + (onBeat ? ' ★+12%' : ''), '#1652B8', 1.0);
      if (SW.audio) SW.audio.playGulp(s.tierIndex, s.containerFill, 'mid', s.fever, onBeat);
    } else if (m < 97) {
      // goldMin%-96% 黄金大口（一阶宽容 75%-96%！）
      var goldSpan = Math.max(1, 96 - goldMin);
      deltaH = 24 + 7 * ((m - goldMin) / goldSpan);
      s.gulpCooldown = 0.22;
      s.fever = Math.min(5, s.fever + 1);
      s.gulpStreak += 1;
      s.goldenCount += 1;
      var goldBase = 210 + 55 * ((m - goldMin) / goldSpan);
      var goldBeat = onBeat ? 1.12 : 1.0;
      gainedScore = Math.round(goldBase * stageMult * feverMult * goldBeat);
      s.cheekSquash = -0.34;
      s.hairBlow = 1.0;
      s.containerSquash = 0.24;
      s.containerSquashV = -2.2;
      s.charState = 'GOLDEN';
      s.charTimer = 0.54;
      s.auraTimer = 0.45;
      s.auraRadius = 18;
      s.auraGodlike = false;
      s.haBurst.active = true;
      s.haBurst.timer = 0.52;
      s.haBurst.maxTimer = 0.52;
      s.haBurst.isGodlike = false;
      s.haBurst.text = '哈——!';
      s.screenShake = Math.max(s.screenShake, 6.2);
      if (onBeat) {
        s.beatHitCount += 1;
        spawnBeatStars(s, s.mouthX, s.mouthY - 26);
      }
      spawnPopup(s, s.mouthX, skyY, '黄金大口 ' + m + '% +' + gainedScore + (onBeat ? ' ★+12%' : ''), '#1652B8', 1.18);
      spawnRing(s, s.mouthX, s.mouthY, 215, '#1652B8', 5);
      applyAuraToDrinks(s, false);
      shakeWaiter(s, -1);
      requestSnapshot(s, 68, '黄金大口哈气', 'highlight', false);
      if (SW.audio) SW.audio.playGulp(s.tierIndex, s.containerFill, 'golden', s.fever, onBeat);
    } else {
      // 97%-100% 神级贴边！（50ms 爽感顿帧 + 全屏通透！）
      deltaH = 36 + 4 * ((m - 97) / 3);
      s.gulpCooldown = 0.20;
      s.fever = Math.min(5, s.fever + 2);
      s.gulpStreak += 1;
      s.godlikeCount += 1;
      var godBeat = onBeat ? 1.12 : 1.0;
      gainedScore = Math.round((375 + (m - 97) * 18) * stageMult * feverMult * godBeat);
      s.hitstopTimer = Math.max(s.hitstopTimer, 0.050);
      s.glintTimer = 0.60;
      s.cheekSquash = -0.36;
      s.hairBlow = 1.35;
      s.containerSquash = 0.28;
      s.containerSquashV = -2.5;
      s.charState = 'GODLIKE';
      s.charTimer = 0.66;
      s.auraTimer = 0.56;
      s.auraRadius = 22;
      s.auraGodlike = true;
      s.haBurst.active = true;
      s.haBurst.timer = 0.64;
      s.haBurst.maxTimer = 0.64;
      s.haBurst.isGodlike = true;
      s.haBurst.text = '哈——!!';
      s.screenShake = Math.max(s.screenShake, 10.5);
      if (onBeat) {
        s.beatHitCount += 1;
        spawnBeatStars(s, s.mouthX, s.mouthY - 26);
      }
      spawnPopup(s, s.mouthX, skyY, '神级贴边 ' + m + '% +' + gainedScore + (onBeat ? ' ★+12%' : ''), '#E5A414', 1.28);
      spawnRing(s, s.mouthX, s.mouthY, 345, '#E5A414', 7);
      spawnRing(s, s.mouthX, s.mouthY, 275, '#5CAEE8', 4);
      applyAuraToDrinks(s, true);
      shakeWaiter(s, 1);
      requestSnapshot(s, 96, '97%贴边爆镜光', 'highlight', false);
      if (SW.audio) SW.audio.playGulp(s.tierIndex, s.containerFill, 'godlike', s.fever, onBeat);
    }

    if (s.gulpStreak > s.maxGulpStreak) s.maxGulpStreak = s.gulpStreak;
    s.score += gainedScore;
    s.heat = Math.max(0, s.heat - deltaH);
    s.mouth = 0;
    s.omega = Math.min(s.omega, -55);

    if (s.crushPending || s.containerFill <= 0.005) {
      advanceTierOrCrush(s);
    }
  }

  // 120Hz 真双向浅水波（达朗贝尔惯性符号：刹车 alpha < 0 时水浪惯性前涌冲向瓶口 i=0；先钳位再减均值严守零均值体积守恒！）
  function stepWaves(s, dt, alphaRad, omegaRad) {
    var t = getTier(s);
    var tension = 205;
    var spring = 34;
    var damp = 4.6;
    var slosh = t.sloshGain;

    for (var i = 0; i < WAVE_N; i++) {
      var h = s.waveH[i];
      var left = i > 0 ? s.waveH[i - 1] : h;
      var right = i < WAVE_N - 1 ? s.waveH[i + 1] : h;
      var u = i / (WAVE_N - 1); // 0=左侧瓶口端, 1=右侧桶底端
      var forcing = (-alphaRad * slosh + (omegaRad || 0) * 14) * (0.5 - u);
      var acc = tension * (left + right - 2 * h) - spring * h - damp * s.waveV[i] + forcing;
      s.waveV[i] += acc * dt;
    }

    var sum = 0;
    for (var j = 0; j < WAVE_N; j++) {
      s.waveH[j] += s.waveV[j] * dt;
      if (s.waveH[j] > 22) { s.waveH[j] = 22; s.waveV[j] *= -0.3; }
      if (s.waveH[j] < -22) { s.waveH[j] = -22; s.waveV[j] *= -0.3; }
      sum += s.waveH[j];
    }

    // 先钳位再减均值，严格零均值体积守恒，并同步计算 waveCOM（同向驱动重力失衡力矩！）
    var mean = sum / WAVE_N;
    var comAcc = 0;
    for (var k = 0; k < WAVE_N; k++) {
      s.waveH[k] -= mean;
      comAcc += (0.5 - k / (WAVE_N - 1)) * s.waveH[k];
    }
    s.waveCOM = comAcc / WAVE_N;
  }

  // 第 4 阶 Verlet 5 节点三脚电源插头线
  function stepVerletCord(s, dt) {
    var anchor = getDispenserCordAnchor(s);
    var segLen = 18;
    var gAcc = 980 * dt * dt;
    var n = s.cordCount;

    s.cordX[0] = anchor.x;
    s.cordY[0] = anchor.y;
    s.cordPX[0] = anchor.x;
    s.cordPY[0] = anchor.y;

    for (var i = 1; i < n; i++) {
      var vx = (s.cordX[i] - s.cordPX[i]) * 0.94;
      var vy = (s.cordY[i] - s.cordPY[i]) * 0.94;
      s.cordPX[i] = s.cordX[i];
      s.cordPY[i] = s.cordY[i];
      s.cordX[i] += vx;
      s.cordY[i] += vy + gAcc;
    }

    // 4 次距离约束松弛
    for (var iter = 0; iter < 4; iter++) {
      s.cordX[0] = anchor.x;
      s.cordY[0] = anchor.y;
      for (var k = 1; k < n; k++) {
        var dx = s.cordX[k] - s.cordX[k - 1];
        var dy = s.cordY[k] - s.cordY[k - 1];
        var d = Math.hypot(dx, dy) || 0.001;
        var diff = (d - segLen) / d;
        if (k === 1) {
          s.cordX[k] -= dx * diff;
          s.cordY[k] -= dy * diff;
        } else {
          s.cordX[k - 1] += dx * diff * 0.45;
          s.cordY[k - 1] += dy * diff * 0.45;
          s.cordX[k] -= dx * diff * 0.55;
          s.cordY[k] -= dy * diff * 0.55;
        }
      }
    }
  }

  // 首屏第 0 帧满构图活体小剧场（初始相位 cycle=1.95，右上纯白天空 x=322, y=224 挑衅，0.35s 后眼镜爆白十字光吓退喊「溜了溜了!!」）
  function stepTitleIdle(s, dt) {
    s.elapsed += dt;
    s.theta = 9 + Math.sin(s.elapsed * 1.8) * 5.5;
    s.omega = Math.cos(s.elapsed * 1.8) * 9.9;
    s.alpha = -Math.sin(s.elapsed * 1.8) * 17.8;
    s.containerFill = 0.78;
    stepWaves(s, dt, s.alpha * DEG2RAD, s.omega * DEG2RAD);
    sampleVolLUT(0, Math.abs(s.theta), s.containerFill, s.lutSample);

    var cycle = (s.elapsed + 1.95) % 3.2;
    var tt = s.titleTease;
    tt.cycleTime = cycle;
    if (cycle < 0.25) {
      // 从右上天空柔入至 x=322, y=224（绝不从 375 边线半截露出裁切！）
      var p1 = cycle / 0.25;
      var ease1 = 1 - Math.pow(1 - p1, 3);
      tt.active = true;
      tt.x = 344 + (322 - 344) * ease1;
      tt.y = 228 + (224 - 228) * ease1;
      tt.scale = 0.88 + 0.12 * ease1;
      tt.alpha = Math.min(1, p1 * 1.4);
      tt.scared = false;
      tt.glint = 0;
    } else if (cycle < 2.30) {
      // 完整露脸挑衅「来一口? ¥32」+ 主角斜睨（开屏第 0 帧 cycle=1.95 即落于此，0.35s 后触发眼镜爆光！）
      tt.active = true;
      tt.x = 322;
      tt.y = 224 + Math.sin((cycle - 1.95) * 6.5) * 3;
      tt.scale = 1;
      tt.alpha = 1;
      tt.scared = false;
      tt.glint = 0;
    } else if (cycle < 2.85) {
      // 0.35s 后主角眼镜爆白十字光！波波浑身发抖喊「溜了溜了!!」
      var p2 = (cycle - 2.30) / 0.55;
      tt.active = true;
      tt.x = 322 + Math.sin(p2 * 48) * 3.2;
      tt.y = 224 - Math.sin(p2 * Math.PI) * 8;
      tt.scale = 1 + Math.sin(p2 * Math.PI) * 0.06;
      tt.alpha = 1;
      tt.scared = true;
      tt.glint = Math.sin(Math.min(1, p2 * 1.15) * Math.PI);
    } else {
      // 吓得急退并柔淡消失（严格在 x<=352 淡出，零硬裁切框、零 768x1024 接缝、零压右翼！）
      var p3 = (cycle - 2.85) / 0.35;
      var ease3 = p3 * p3;
      tt.active = true;
      tt.x = 322 + ease3 * 30;
      tt.y = 224 + ease3 * 10;
      tt.scale = 1 - ease3 * 0.24;
      tt.alpha = Math.max(0, 1 - p3 * 1.15);
      tt.scared = true;
      tt.glint = 0;
    }
  }

  function physicsSubStep(s, dt) {
    var t = getTier(s);
    var flowBlocked = s.gulpCooldown > 0 || s.swingTimer > 0 || s.postSwingPourLock > 0 || s.crushTimer > 0 || s.stunTimer > 0;
    var canPourInput = s.pourHeld && !s.requireRepress && !flowBlocked;

    // 1. 刚体角动量 + 双向流体质心失衡力矩
    var torque = 0;
    if (s.swingTimer > 0) {
      torque = -(s.theta - 18) * t.springK * 1.15 - s.omega * t.damp * t.inertia;
    } else if (s.crushPending) {
      // 桶内余水已彻底见底，柔和回稳在 ~42° 等待最后一口吞咽捏爆，杜绝空桶惯性误砸鼻梁
      torque += -(s.theta - 42) * t.springK * 0.45;
    } else if (canPourInput) {
      var holdFactor = Math.max(0.36, 1.08 - (s.theta / 92) * 0.68);
      if (s.containerFill < 0.12 && s.theta > 44) {
        var lfT = (0.12 - s.containerFill) / 0.12;
        var lowEaseT = lfT * lfT * (3 - 2 * lfT);
        var over44 = Math.min(1, (s.theta - 44) / 28);
        holdFactor *= (1 - lowEaseT * over44 * 0.22);
      }
      torque += t.torqueUp * holdFactor;
    } else {
      torque += -(s.theta - 6) * t.springK;
    }

    var effInertia = t.inertia * (0.56 + 0.44 * s.containerFill);
    if (s.theta > 16 && s.swingTimer <= 0) {
      var thetaRad = s.theta * DEG2RAD;
      // waveCOM > 0 表示水浪抬升涌向瓶口，正向加大前倾重力矩！
      torque += t.comGain * (s.containerFill * Math.sin(thetaRad) * 1.05 + s.waveCOM * 2.2);
    }
    if (s.swingTimer <= 0) {
      torque -= s.omega * t.damp * effInertia;
    }

    s.alpha = torque / effInertia;
    s.omega += s.alpha * dt;
    s.theta += s.omega * dt;

    if (s.swingTimer > 0 && s.theta > 36) {
      s.theta = 36;
      if (s.omega > 0) s.omega = 0;
    }
    if (s.theta < 0) {
      s.theta = 0;
      if (s.omega < 0) s.omega *= -0.22;
    }

    if (s.tierIndex === 0 && s.theta > 68) {
      // 一阶 1.5L 轻瓶柔和限位，新手长按只学习黄金口/满溢机制，不叠加巨桶砸鼻双重惩罚
      s.theta = 68;
      if (s.omega > 0) s.omega = 0;
    }

    // >78° 桶砸鼻梁！（二阶及以上巨物带微硬直 stunTimer + 镜框歪斜 + 飞溅水花）
    if (s.theta > 78 && s.crushTimer <= 0 && s.stunTimer <= 0) {
      s.theta = 22;
      s.omega = -95;
      s.pourHeld = false;
      s.requireRepress = true;
      s.valveOpen = false;
      s.tailTimer = 0;
      s.pouring = false;
      s.pourRate = 0;
      s.streamVisual = 0;
      s.stunTimer = 0.42;
      s.hurtGraceTimer = Math.max(s.hurtGraceTimer, 0.95);
      s.glassesTilt = -0.24;
      s.containerSquash = 0.30;
      s.smashCount += 1;
      s.smashTimer = 0.88;
      s.charState = 'SMASHED';
      s.charTimer = 0.88;
      for (var sm = 0; sm < 16; sm++) {
        spawnParticle(s, 'drop', s.mouthX, s.mouthY - 20, (Math.random() - 0.5) * 230, -135 - Math.random() * 135, 4 + Math.random() * 3, 0.55, '#5CAEE8');
      }
      loseStamp(s, 'smash', '桶砸鼻梁！', 85, '巨桶砸脸瞬间');
      return;
    }

    // 2. 120Hz 真双向浅水波更新（达朗贝尔惯性含 alphaRad + omegaRad）
    stepWaves(s, dt, s.alpha * DEG2RAD, s.omega * DEG2RAD);
    sampleVolLUT(s.tierIndex, Math.abs(s.theta), s.containerFill, s.lutSample);

    // 3. 出水判定（低起流角立即出水绝不卡0%，近黄金区柔和鼓腮阻尼，松手即停无暗中尾流溢呛）
    var pourThreshold = (s.tierIndex === 0 ? 10 : 15) + (1 - s.containerFill) * 11;
    // waveH[0] > 0（瓶口处水面物理抬升）正向放大流速与起流倾角！
    var waveBoost = Math.max(-4, Math.min(9, s.waveH[0] * 0.36));
    if (s.containerFill < 0.14) {
      var lf = (0.14 - s.containerFill) / 0.14;
      var lowEase = lf * lf * (3 - 2 * lf);
      pourThreshold -= lowEase * 10.5;
      if (waveBoost < 0) {
        waveBoost *= (1 - lowEase * 0.85);
      }
    }
    var effectiveTilt = s.theta + waveBoost;

    var rate = 0;
    if (flowBlocked || s.containerFill <= 0.001) {
      s.valveOpen = false;
      s.tailTimer = 0;
      rate = 0;
    } else if (canPourInput && effectiveTilt > pourThreshold) {
      s.valveOpen = true;
      s.tailTimer = 0.05;
      var tiltExcess = Math.max(0.08, (effectiveTilt - pourThreshold) / 28);
      var waveMod = 1 + Math.max(-0.15, Math.min(0.20, s.waveH[0] * 0.012));
      rate = t.maxPourRate * Math.min(1.42, 0.56 + tiltExcess * 0.72) * waveMod;
      // 鼓腮液压阻尼：进入亮金区前平缓减速，让一阶 75%-96% 黄金窗达到 ~400ms 爽滑可控！
      if (s.mouth >= 68) {
        var goldBrake = s.tierIndex === 0 ? 0.44 : (s.tierIndex === 1 ? 0.60 : 0.74);
        var brakeBlend = Math.min(1, (s.mouth - 68) / 8);
        rate *= (1 - brakeBlend * (1 - goldBrake));
      }
      s.lastActivePourRate = rate;
    } else {
      s.valveOpen = false;
      if (s.tailTimer > 0 && s.containerFill > 0.001 && s.pourHeld) {
        s.tailTimer = Math.max(0, s.tailTimer - dt);
        var tailFrac = s.tailTimer / 0.05;
        rate = Math.max(18, s.lastActivePourRate) * 0.35 * tailFrac * tailFrac;
      } else {
        s.tailTimer = 0;
        rate = 0;
      }
    }

    // 冰块卡口节流
    if (rate > 0) {
      var iceClogged = false;
      for (var ic2 = 0; ic2 < 2; ic2++) {
        if (s.iceCubes[ic2].active && s.iceCubes[ic2].state === 'CLOG') iceClogged = true;
      }
      if (iceClogged) rate *= 0.18;
    }

    // 负压咕嘟状态机（全机关纳管 HazardMutex）
    if (s.glugTimer > 0) {
      s.glugTimer -= dt;
      s.glugBubbleY += 220 * dt;
      if (rate > 0) {
        if (s.glugTimer > 0.38) {
          rate *= 0.15;
          s.glugSurge = false;
        } else {
          rate *= 1.62;
          s.glugSurge = true;
        }
      }
      if (s.glugTimer <= 0) {
        s.glugTimer = 0;
        s.glugSurge = false;
        endBottleHazard(s, 'glug');
      }
    } else if (s.valveOpen && s.theta > pourThreshold + 12 && s.containerFill > 0.14 && s.containerFill < 0.90) {
      s.negPressure += dt * t.glugRate;
      if (s.negPressure >= 0.85 && canStartBottleHazard(s, 'glug')) {
        s.negPressure = 0;
        s.glugTimer = 0.60;
        s.glugBubbleY = 0;
        s.hazardMutex.active = 'glug';
        addWaveImpulse(s, 90, 1);
        spawnPopup(s, s.mouthX + 34, Math.max(88, s.mouthY - 108), '咕嘟！负压喷涌！', '#5CAEE8', 0.96);
        if (SW.audio) SW.audio.playGlugBubble(s.tierIndex, s.containerFill);
      }
    } else {
      s.negPressure = Math.max(0, s.negPressure - dt * 0.40);
    }

    var isPouringNow = rate > 1.5 && !flowBlocked;
    s.pouring = isPouringNow;
    s.pourRate = isPouringNow ? rate : 0;

    if (isPouringNow) {
      var dm = rate * dt;
      s.mouth += dm;
      if (s.mouth >= 26) s.onboard.didPour = true;

      // 实时扣除桶内余水（绝不等吞咽才扣！）
      var fillConsumed = dm / (t.targetSips * 86);
      s.containerFill = Math.max(0, s.containerFill - fillConsumed);
      s.totalLiters += fillConsumed * t.liters;

      if (Math.random() < Math.min(0.65, dt * 42)) {
        spawnParticle(s, 'drop', s.mouthX + 4 + (Math.random() - 0.5) * 8, s.mouthY - 2, (Math.random() - 0.5) * 65, -35 - Math.random() * 45, 3 + Math.random() * 2, 0.34, '#5CAEE8');
      }

      if (s.containerFill <= 0.002) {
        s.containerFill = 0;
        s.crushPending = true;
        if (s.mouth < 8) {
          advanceTierOrCrush(s);
          return;
        }
        spawnPopup(s, s.mouthX, Math.max(88, s.mouthY - 114), '桶已见底！松手咽下换桶', '#1652B8', 1.06);
      }
    } else if (!s.pourHeld && s.mouth > 0 && s.swingTimer <= 0 && s.gulpBufferTimer <= 0) {
      // 未按住灌水时残留水位自然回落清零，彻底杜绝跨次按压残留导致瞬呛
      s.mouth = Math.max(0, s.mouth - 55 * dt);
    }

    // >100% 满溢呛水双孔花洒！（首呛扣1体面+清晰指引+短暂受击保护，绝不瞬间猝死）
    if (s.mouth > 100.5) {
      s.mouth = 0;
      s.pourHeld = false;
      s.requireRepress = true;
      s.valveOpen = false;
      s.tailTimer = 0;
      s.pouring = false;
      s.pourRate = 0;
      s.streamVisual = 0;
      s.stunTimer = 0.36;
      s.hurtGraceTimer = Math.max(s.hurtGraceTimer, 1.0);
      s.glassesTilt = 0.20;
      var isFirstChoke = s.chokeCount === 0;
      s.chokeCount += 1;
      s.heat = Math.min(99, s.heat + (isFirstChoke ? 3 : 7));
      s.chokeTimer = 0.85;
      s.charState = 'CHOKE';
      s.charTimer = 0.85;
      for (var fn = 0; fn < 26; fn++) {
        var sideN = fn % 2 === 0 ? -1 : 1;
        spawnParticle(
          s,
          'drop',
          s.mouthX + sideN * 7,
          s.mouthY - 14,
          sideN * (120 + Math.random() * 140),
          -140 - Math.random() * 110,
          4.5 + Math.random() * 2.5,
          0.65,
          '#5CAEE8'
        );
      }
      loseStamp(s, 'choke', isFirstChoke ? '满溢呛水！亮金区松手咽下' : '呛水喷泉！', 100, '双孔高压花洒');
    }
  }

  function step(s, dt) {
    if (s.mode === 'TITLE') {
      stepTitleIdle(s, dt);
      return;
    }
    if (s.mode !== 'PLAYING') return;

    if (s.snapFlashTimer > 0) s.snapFlashTimer = Math.max(0, s.snapFlashTimer - dt);

    // 三档街机微顿帧（24ms 削盖 / 42ms 饮水机轰碎 / 50ms 神级贴边）
    if (s.hitstopTimer > 0) {
      s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
      if (s.screenShake > 0) s.screenShake = Math.max(0, s.screenShake - 20 * dt);
      return;
    }

    s.elapsed += dt;
    s.onboard.elapsed += dt;

    var t = getTier(s);
    var camLerp = 1 - Math.exp(-7 * dt);
    s.camScale += (t.camScale - s.camScale) * camLerp;
    s.mouthX += (t.mouthX - s.mouthX) * camLerp;
    s.mouthY += (t.mouthY - s.mouthY) * camLerp;

    if (s.resumeGraceTimer > 0) s.resumeGraceTimer = Math.max(0, s.resumeGraceTimer - dt);
    if (s.hurtGraceTimer > 0) s.hurtGraceTimer = Math.max(0, s.hurtGraceTimer - dt);

    // 90.0s 下课电铃倒计时（恢复缓冲期短暂停表）
    if (s.resumeGraceTimer <= 0) {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
    }
    if (s.timeLeft <= 5.0 && s.timeLeft > 0) {
      var sec = Math.ceil(s.timeLeft);
      if (sec < s.lastCountdownSec) {
        s.lastCountdownSec = sec;
        if (SW.audio) SW.audio.playWhistle(false);
      }
    }
    if (s.timeLeft <= 0) {
      finishRun(s, 'time');
      return;
    }

    // 计时器与冷却（swingCooldown 与 postSwingPourLock 严格在 swingTimer <= 0 后递减！）
    if (s.gulpCooldown > 0) s.gulpCooldown = Math.max(0, s.gulpCooldown - dt);
    if (s.coughTimer > 0) s.coughTimer = Math.max(0, s.coughTimer - dt);
    if (s.stunTimer > 0) s.stunTimer = Math.max(0, s.stunTimer - dt);
    if (s.swingTimer > 0) {
      s.swingTimer = Math.max(0, s.swingTimer - dt);
      // 挥桶弧有效帧完整保留 ±110ms 卡点加成，且由 swingHitIds 保证单甩不双帧秒杀奶盖！
      if (s.swingTimer > 0.08) {
        sweepSwingHits(s, s.swingBeatSynced);
      }
    } else {
      if (s.swingCooldown > 0) s.swingCooldown = Math.max(0, s.swingCooldown - dt);
      if (s.postSwingPourLock > 0) s.postSwingPourLock = Math.max(0, s.postSwingPourLock - dt);
    }

    if (s.crushTimer > 0) s.crushTimer = Math.max(0, s.crushTimer - dt);
    if (s.glintTimer > 0) s.glintTimer = Math.max(0, s.glintTimer - dt);
    if (s.chokeTimer > 0) s.chokeTimer = Math.max(0, s.chokeTimer - dt);
    if (s.pinkyTimer > 0) s.pinkyTimer = Math.max(0, s.pinkyTimer - dt);
    if (s.smashTimer > 0) s.smashTimer = Math.max(0, s.smashTimer - dt);
    if (s.charTimer > 0) s.charTimer = Math.max(0, s.charTimer - dt);
    if (s.throatAnim > 0) s.throatAnim = Math.max(0, s.throatAnim - dt / 0.36);
    if (s.screenShake > 0) s.screenShake = Math.max(0, s.screenShake - 28 * dt);

    // 弹簧容器形变、鼓腮回弹、吹发与镜框歪斜平滑复位
    var sqAcc = -180 * s.containerSquash - 16 * s.containerSquashV;
    s.containerSquashV += sqAcc * dt;
    s.containerSquash = Math.max(-0.35, Math.min(0.45, s.containerSquash + s.containerSquashV * dt));
    s.cheekSquash *= Math.exp(-12 * dt);
    s.hairBlow *= Math.exp(-5.5 * dt);
    if (s.chokeTimer <= 0 && s.smashTimer <= 0) {
      s.glassesTilt *= Math.exp(-10 * dt);
    }

    if (s.haBurst.active) {
      s.haBurst.timer -= dt;
      if (s.haBurst.timer <= 0) {
        s.haBurst.active = false;
        s.haBurst.timer = 0;
      }
    }

    if (s.auraTimer > 0) {
      s.auraTimer = Math.max(0, s.auraTimer - dt);
      s.auraRadius += (s.auraGodlike ? 640 : 440) * dt;
    }

    // 0.10s 吞咽输入缓冲
    if (s.gulpBufferTimer > 0) {
      s.gulpBufferTimer = Math.max(0, s.gulpBufferTimer - dt);
      if (s.swingTimer <= 0 && s.gulpCooldown <= 0 && s.crushTimer <= 0 && s.stunTimer <= 0) {
        executeGulp(s);
      }
    }

    // 红温上涨（首口教学完成前/18秒内冻结红温给足呼吸空间，飞升加时封顶 13.5%/s）
    var rHeat = t.rHeat;
    if (s.isOvertime) {
      s.overtimeTime += dt;
      rHeat = Math.min(13.5, 12.0 + s.overtimeTime * 0.05);
    }
    var heatFrozen = (!s.onboard.didGulp && s.elapsed < 18.0) || s.resumeGraceTimer > 0 || s.crushTimer > 0;
    if (!heatFrozen) {
      var rampMult = (s.tierIndex === 0 && s.elapsed < 24.0) ? 0.55 : 1.0;
      s.heat = Math.min(100, s.heat + rHeat * rampMult * dt);
    }
    if (s.heat >= 100) {
      requestSnapshot(s, 120, '彻底红温冒烟', 'heat', true);
      finishRun(s, 'heat');
      return;
    }

    // 120Hz 固定物理子步
    var subSteps = Math.max(1, Math.min(4, Math.ceil(dt * 120)));
    var subDt = dt / subSteps;
    for (var sb = 0; sb < subSteps; sb++) {
      physicsSubStep(s, subDt);
      if (s.mode === 'RESULT') return;
    }

    s.streamVisual += ((s.pouring ? Math.min(1, s.pourRate / 95) : 0) - s.streamVisual) * Math.min(1, 20 * dt);

    if (t.isDispenser) {
      stepVerletCord(s, dt);
    }

    // 冰块三段状态机（FLOAT -> 0.45s TELEGRAPH -> CLOG）
    for (var ii = 0; ii < 2; ii++) {
      var ice = s.iceCubes[ii];
      if (!ice.active) continue;
      if (ice.state === 'FLOAT') {
        if (s.pouring && s.containerFill > 0.16 && Math.random() < dt * 0.44 && canStartBottleHazard(s, 'ice')) {
          ice.state = 'TELEGRAPH';
          ice.timer = 0.45;
          ice.progress = 0;
          s.hazardMutex.active = 'ice';
          spawnPopup(s, s.mouthX + 34, Math.max(88, s.mouthY - 122), '冰块逼近！横甩震碎！', '#1652B8', 0.96);
          if (SW.audio) SW.audio.playIce('telegraph');
        }
      } else if (ice.state === 'TELEGRAPH') {
        ice.timer -= dt;
        ice.progress = 1 - Math.max(0, ice.timer / 0.45);
        if (ice.timer <= 0) {
          ice.state = 'CLOG';
          ice.timer = 1.15;
          ice.progress = 1;
          spawnPopup(s, s.mouthX + 26, Math.max(88, s.mouthY - 94), '冰块堵口！横甩震碎！', '#D83A2A', 1.04);
          if (SW.audio) SW.audio.playIce('clog');
        }
      } else if (ice.state === 'CLOG') {
        ice.timer -= dt;
        if (ice.timer <= 0 || s.theta < 14) {
          ice.state = 'FLOAT';
          ice.timer = 0;
          ice.progress = 0;
          endBottleHazard(s, 'ice');
        }
      }
    }

    // 第 4 阶红灯烫水机关（HazardMutex 统一纳管）
    if (t.hotSwitch) {
      if (s.hotState === 'BLUE') {
        if (s.theta > 48 && s.pouring) {
          s.hotTiltAccum += dt;
        } else {
          s.hotTiltAccum = Math.max(0, s.hotTiltAccum - dt * 0.7);
        }
        if (s.hotTiltAccum >= 1.35 && canStartBottleHazard(s, 'hot')) {
          s.hotState = 'WARN';
          s.hotTimer = 0.55;
          s.hotTiltAccum = 0;
          s.hazardMutex.active = 'hot';
          spawnPopup(s, s.mouthX + 36, Math.max(88, s.mouthY - 130), '红灯烫水！快横甩震回蓝键！', '#D83A2A', 1.10);
          if (SW.audio) SW.audio.playHotSwitch('warn');
        }
      } else if (s.hotState === 'WARN') {
        s.hotTimer -= dt;
        if (Math.random() < 0.6) {
          spawnParticle(s, 'steam', s.mouthX + 66, s.mouthY - 46, (Math.random() - 0.5) * 32, -75 - Math.random() * 50, 7 + Math.random() * 4, 0.5, '#F4EFE4');
        }
        if (s.hotTimer <= 0) {
          s.hotState = 'SCALD';
          s.hotTimer = 0.45;
          s.hotScaldCount += 1;
          s.heat = Math.min(99, s.heat + 15);
          s.screenShake = Math.max(s.screenShake, 8);
          if (SW.audio) SW.audio.playHotSwitch('scald');
          loseStamp(s, 'hot', '红键烫嘴！红温+15%', 84, '饮水机烫嘴实拍');
          if (s.mode === 'RESULT') return;
        }
      } else if (s.hotState === 'SCALD') {
        s.hotTimer -= dt;
        if (s.hotTimer <= 0) {
          s.hotState = 'BLUE';
          endBottleHazard(s, 'hot');
        }
      }
    }

    // 诱惑饮品刷出与轨迹更新：首杯延后至完成 2 口常规咽水后（或 16s 兜底），教学期先学会喝水再防诱惑！
    if (!s.firstDrinkSpawned) {
      if (((s.onboard.gulpCount >= 2 && s.elapsed >= 5.5) || s.elapsed >= 16.0) && s.crushTimer <= 0 && s.resumeGraceTimer <= 0) {
        if (spawnDrink(s, 'boba', 1, false, 0, true)) {
          s.firstDrinkSpawned = true;
          s.nextDrinkTimer = 6.2;
        }
      }
    } else if (s.pendingPairActive) {
      if (s.resumeGraceTimer <= 0) {
        s.pendingPairTimer -= dt;
      }
      if (s.pendingPairTimer <= 0) {
        s.pendingPairActive = false;
        spawnDrink(s, 'coffee', s.pendingPairSide, true, s.pendingPairId, false);
      }
    } else {
      if (s.resumeGraceTimer <= 0) {
        s.nextDrinkTimer -= dt;
      }
      if (s.nextDrinkTimer <= 0 && s.crushTimer <= 0 && s.resumeGraceTimer <= 0) {
        var spawned = spawnDrink(s, null, null, false, 0, false);
        var baseGap = Math.max(2.6, 5.2 - s.tierIndex * 0.65 - (s.isOvertime ? 0.35 : 0));
        s.nextDrinkTimer = spawned ? (baseGap + Math.random() * 1.2) : 0.85;
      }
    }

    for (var di = s.drinks.length - 1; di >= 0; di--) {
      var d = s.drinks[di];
      if (!d.alive) {
        s.drinks.splice(di, 1);
        continue;
      }
      if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);

      if (d.batted) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 760 * dt;
        d.rot += d.vrot * dt;
        if (d.x < -120 || d.x > 500 || d.y > 780) {
          d.alive = false;
        }
        continue;
      }

      if (s.resumeGraceTimer > 0 && d.kind !== 'refill') {
        continue;
      }

      if (d.phase === 'TELEGRAPH') {
        // 双向错峰 HazardMutex：瓶内机关（负压/浮冰/红灯烫水）活跃期间挂起待袭甜饮 >= 0.24s，杜绝无解双杀！
        if (d.kind !== 'refill' && s.hazardMutex.active !== null) {
          d.telegraphTimer = Math.max(0.24, d.telegraphTimer - dt);
        } else {
          d.telegraphTimer -= dt;
        }
        if (d.telegraphTimer <= 0) {
          d.phase = 'SLIDE';
          d.x = d.side < 0 ? -24 : 399;
        }
      } else if (d.phase === 'SLIDE') {
        var stopX = d.side < 0 ? 78 : 297;
        var speed = d.isTutorial ? 135 : (d.highArc ? 225 : 190);
        d.x += (d.side < 0 ? 1 : -1) * speed * dt;
        if ((d.side < 0 && d.x >= stopX) || (d.side > 0 && d.x <= stopX)) {
          d.x = stopX;
          d.phase = 'WINDUP';
          d.windupTimer = d.isTutorial ? 0.42 : 0.28;
        }
      } else if (d.phase === 'WINDUP') {
        d.windupTimer -= dt;
        d.rot = Math.sin(d.windupTimer * 48) * 0.16;
        if (d.windupTimer <= 0) {
          d.phase = 'LUNGE';
          d.rot = 0;
          var dx = s.mouthX - d.x;
          var dy = s.mouthY - d.y;
          var dist = Math.hypot(dx, dy) || 1;
          var lungeSpd = d.isTutorial ? 185 : (d.highArc ? 315 : (d.kind === 'cheese' ? 245 : 272));
          d.vx = (dx / dist) * lungeSpd;
          d.vy = (dy / dist) * lungeSpd;
        }
      } else if (d.phase === 'LUNGE') {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.highArc) d.vy += 115 * dt;
        var hitDist = Math.hypot(d.x - s.mouthX, d.y - s.mouthY);
        if (hitDist < 34) {
          if (d.kind !== 'refill' && s.hurtGraceTimer > 0) {
            // 刚呛水/受击短暂无敌缓冲，温和弹回蓄力位杜绝连环瞬死
            d.phase = 'WINDUP';
            d.windupTimer = 0.36;
            d.x = d.side < 0 ? 78 : 297;
            d.y = d.startY;
            continue;
          }
          d.alive = false;
          if (d.kind === 'refill') {
            s.heat = Math.max(0, s.heat - 18);
            s.score += Math.round(300 * getStageMult(s));
            spawnPopup(s, s.mouthX, Math.max(88, s.mouthY - 110), '店员投降·补水包 -18%红温！', '#1652B8', 1.12);
            if (SW.audio) SW.audio.playBatDrink('refill', s.tierIndex, s.containerFill, false, drinkPan(d.x));
          } else {
            s.batStreak = 0;
            s.drinkHitCount += 1;
            s.heat = Math.min(99, s.heat + 8);
            s.glassesTilt = d.side * 0.22;
            s.charState = 'SMASHED';
            s.charTimer = 0.56;
            s.smashTimer = 0.56;
            s.stunTimer = Math.max(s.stunTimer, 0.34);
            s.hurtGraceTimer = Math.max(s.hurtGraceTimer, 0.95);
            s.containerSquash = 0.22;
            s.containerSquashV = -2.4;
            loseStamp(s, 'drink', '吸管戳嘴破防！', 82, '被甜饮偷袭');
            if (s.mode === 'RESULT') return;
          }
        }
      }
    }

    // 推进零 GC 抛物线飞片奶盖池（沿途甩落奶沫！）
    for (var fc = 0; fc < s.flyingCaps.length; fc++) {
      var cap = s.flyingCaps[fc];
      if (!cap.active) continue;
      cap.life -= dt;
      if (cap.life <= 0 || cap.x < -110 || cap.x > 485 || cap.y > 760) {
        cap.active = false;
        continue;
      }
      cap.x += cap.vx * dt;
      cap.y += cap.vy * dt;
      cap.vy += 740 * dt;
      cap.rot += cap.vrot * dt;
      cap.squash += (1.0 - cap.squash) * Math.min(1, 9 * dt);
      if (Math.random() < dt * 26) {
        spawnParticle(s, 'cheese', cap.x, cap.y, cap.vx * 0.15 + (Math.random() - 0.5) * 40, -20 + Math.random() * 40, 3.5 + Math.random() * 2.5, 0.36, '#FFF5D6');
      }
    }

    // 哭丧脸店员弹性跳入（popVel 弹簧过冲）与纸牌弹簧摇晃
    if (s.waiter.active) {
      s.waiter.timer -= dt;
      var targetPop = s.waiter.timer > 0.35 ? 1 : 0;
      var popAcc = 120 * (targetPop - s.waiter.pop) - 11.5 * s.waiter.popVel;
      s.waiter.popVel += popAcc * dt;
      s.waiter.pop = Math.max(0, Math.min(1.26, s.waiter.pop + s.waiter.popVel * dt));

      var signAcc = -38 * s.waiter.signAngle - 5.2 * s.waiter.signVel;
      s.waiter.signVel += signAcc * dt;
      s.waiter.signAngle = Math.max(-0.78, Math.min(0.78, s.waiter.signAngle + s.waiter.signVel * dt));
      if (s.waiter.timer <= 0) {
        s.waiter.active = false;
        s.waiter.pop = 0;
        s.waiter.popVel = 0;
      }
    }

    // 7+ 态表情优先级
    if (s.chokeTimer > 0) {
      s.charState = 'CHOKE';
    } else if (s.smashTimer > 0) {
      s.charState = 'SMASHED';
    } else if (s.charTimer > 0 && (s.charState === 'GODLIKE' || s.charState === 'GOLDEN' || s.charState === 'WEAK_SIP' || s.charState === 'SWING_FIERCE')) {
      // keep active comedy expression
    } else if (s.pouring || s.mouth > 8) {
      s.charState = 'POURING';
    } else if (s.heat > 65) {
      s.charState = 'HOT_STRESS';
    } else {
      s.charState = 'IDLE';
    }

    // 零 GC 对象池更新
    for (var pi = 0; pi < s.particles.length; pi++) {
      var pt = s.particles[pi];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += (pt.kind === 'steam' ? -45 : (pt.kind === 'star' ? 90 : 460)) * dt;
      pt.rot += pt.vrot * dt;
    }
    for (var ui = 0; ui < s.popups.length; ui++) {
      var pop = s.popups[ui];
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.active = false;
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.pow(0.24, dt);
    }
    for (var ri = 0; ri < s.rings.length; ri++) {
      var rg = s.rings[ri];
      if (!rg.active) continue;
      rg.life -= dt;
      if (rg.life <= 0) {
        rg.active = false;
        continue;
      }
      var prog = 1 - rg.life / rg.maxLife;
      rg.r = 14 + (rg.maxR - 14) * (1 - Math.pow(1 - prog, 2.4));
    }

    if (SW.audio) {
      _audioParams.pouring = s.pouring;
      _audioParams.pourIntensity = Math.min(1, s.pourRate / 100);
      _audioParams.mouthPct = s.mouth;
      _audioParams.fillFrac = s.containerFill;
      _audioParams.tier = s.tierIndex;
      _audioParams.tiltDeg = s.theta;
      _audioParams.heat = s.heat;
      _audioParams.fever = s.fever;
      _audioParams.overtime = s.isOvertime;
      SW.audio.updateContinuous(_audioParams);
    }
  }

  // 精准多流派毒舌《强者体检单》评估（绝不把奶茶/砸脸/烫嘴死错判成呛水！）
  function evaluateMedicalReport(s) {
    var grade = 'B';
    if (s.endReason === 'time' && (s.isOvertime || s.tiersCleared >= 4)) {
      grade = 'SSS';
    } else if (s.endReason === 'time' && s.score >= 7000) {
      grade = 'S+';
    } else if (s.endReason === 'time' || s.score >= 4600) {
      grade = 'S';
    } else if (s.score >= 2200) {
      grade = 'A';
    } else if (s.score < 700) {
      grade = 'C';
    }

    var reasonText = '下课电铃响 · 圆满完赛';
    if (s.endReason === 'heat') {
      reasonText = '红温过热 · 校医劝退';
    } else if (s.endReason === 'stamps') {
      if (s.lastFailCause === 'drink') reasonText = '吸管偷袭 · 体面归零';
      else if (s.lastFailCause === 'smash') reasonText = '巨桶砸鼻 · 体面归零';
      else if (s.lastFailCause === 'hot') reasonText = '红键烫嘴 · 体面归零';
      else reasonText = '呛水喷泉 · 体面归零';
    } else if (s.isOvertime) {
      reasonText = '喝穿四阶 · 飞升封神';
    }

    var archetype = '含糖 0% 物理强者';
    var diag = '血液含糖 0.00%：蚊子叮一口都嫌寡淡。';

    if (grade === 'SSS') {
      archetype = '人形立式饮水机';
      diag = '血液含糖 0.00%：校医建议你明天直接去走廊通电替饮水机上班。';
    } else if (s.endReason === 'stamps' && s.lastFailCause === 'drink') {
      archetype = '被全糖波波背刺';
      diag = '防糖警报拉响：明明靠大水省钱，偏偏被吸管偷袭破防，下局横甩别手软！';
    } else if (s.endReason === 'stamps' && s.lastFailCause === 'smash') {
      archetype = '鼻梁抗压测试员';
      diag = '鼻梁承重超标：倾角超过 78° 直接砸脸，建议明天戴安全帽扛桶。';
    } else if (s.endReason === 'stamps' && s.lastFailCause === 'hot') {
      archetype = '开水烫嘴试毒官';
      diag = '饮水机红键警告：烫水亮灯时赶紧横甩震回冷水蓝键，别硬喝 98°C！';
    } else if (s.endReason === 'stamps' && s.lastFailCause === 'choke') {
      archetype = '双孔高压花洒怪';
      diag = '肺活量尚可但鼻腔漏水：超 100% 满溢变喷泉，校医室已开两包抽纸处方。';
    } else if (s.endReason === 'heat') {
      archetype = '晚自习移动暖气片';
      diag = '体温表当场爆管：别小口慢抿，蓄满 80% 黄金线一口吨穿才能急速降温！';
    } else if (s.godlikeCount >= 3) {
      archetype = '97% 贴边卡点狂魔';
      diag = '镜片反光严重超标：单靠 97% 神级贴边哈气波把整排晚自习吹醒。';
    } else if (s.savedMoney >= 140 || s.drinksBatted >= 5) {
      archetype = '奶茶店头号黑名单';
      diag = '血液含糖 0.00%：抽飞甜饮立省 ¥' + s.savedMoney + '，周边奶茶店长连夜哭着转行。';
    } else if (s.weakSipCount >= 4) {
      archetype = '优雅兰花指品茗师';
      diag = '兰花指翘角 100 分但气势偏弱：大水要满八成再拍「吨！」才叫强者。';
    } else if (s.maxTierReached >= 3) {
      archetype = '走廊公物搬运王者';
      diag = '双臂肱二头肌异常发达：已能顶着「公物禁搬」红戳单手抡飞厚奶盖。';
    } else if (s.goldenCount >= 4) {
      archetype = '黄金大口声波炮';
      diag = '声门呼气达标：一口黄金大水哈出三米清风，含糖饮料不敢近身。';
    }

    // 手机端紧凑「清醒战利品行」
    var spoilsParts = [];
    if (s.battedByKind.boba > 0) spoilsParts.push('波波×' + s.battedByKind.boba);
    if (s.battedByKind.coffee > 0) spoilsParts.push('冰美式×' + s.battedByKind.coffee);
    if (s.battedByKind.cheese > 0) spoilsParts.push('厚奶盖×' + s.battedByKind.cheese);
    var spoilsLine = spoilsParts.length > 0
      ? ('拒绝：' + spoilsParts.join(' · ') + ' → 立省¥' + s.savedMoney)
      : ('清醒战利品：零糖开局 · 豪饮 ' + s.totalLiters.toFixed(1) + 'L 白开水！');

    return {
      grade: grade,
      archetype: archetype,
      reason: reasonText,
      diagnosis: diag,
      spoilsLine: spoilsLine,
      tierName: TIERS[Math.min(TIERS.length - 1, s.maxTierReached)].name
    };
  }

  SW.TIERS = TIERS;
  SW.physics = {
    createGameState: createGameState,
    resetForNewRun: resetForNewRun,
    getTier: getTier,
    getStageMult: getStageMult,
    getMouthPct: getMouthPct,
    getGoldMin: getGoldMin,
    getContainerPivot: getContainerPivot,
    getDispenserCordAnchor: getDispenserCordAnchor,
    sampleVolLUT: sampleVolLUT,
    triggerSwing: triggerSwing,
    requestGulp: requestGulp,
    releasePourGulp: releasePourGulp,
    step: step,
    evaluateMedicalReport: evaluateMedicalReport
  };
})(window);

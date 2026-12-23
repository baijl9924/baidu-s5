/* Pure headless state machine & physics for all 8 micro-acts of 《活人感大作战》 (04-human-vibe).
 * Zero DOM dependencies, zero-GC hot path, swept anti-tunneling physics, skill bonuses,
 * Endless tier>=1 variants across all 8 acts, balanced 4-quadrant endings. ES5/ES2017 compatible.
 */
(function (root) {
  'use strict';

  var Data = null;
  if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
    Data = require('./data.js');
  } else if (root && root.VibeData) {
    Data = root.VibeData;
  }

  var LOGICAL_W = 420;
  var LOGICAL_H = 746;
  var EMPTY_EVENTS = [];
  var ACT7_CRACK_COLS = [128, 210, 292];
  var NO_FINISH = { done: false, success: false, decencyDelta: 0, vibeDelta: 0, scoreBonus: 0, skillTag: '', secretFlag: null, remark: '', highlights: null };

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function pushEvent(act, kind, data) {
    if (!act.events) act.events = [];
    if (act.events.length < 64) {
      act.events.push({ kind: kind, data: data || {} });
    }
  }

  function drainEvents(act) {
    if (!act || !act.events || act.events.length === 0) return EMPTY_EVENTS;
    var out = act.events;
    var next = act.eventsOut || [];
    next.length = 0;
    act.events = next;
    act.eventsOut = out;
    return out;
  }

  function addSkill(act, pts, tag) {
    var rounded = Math.round(pts || 0);
    act.scoreBonus += rounded;
    if (tag) act.skillTag = tag;
    if (rounded > 0) {
      pushEvent(act, 'score_bonus', { rawPts: rounded, tag: tag || '' });
    }
  }

  function unlockOpeningFreeze(act) {
    if (!act) return;
    act.hasPlayerActed = true;
    if (act.openingFreezeTimer > 0) {
      act.openingFreezeTimer = 0;
    }
  }

  function emitFeverPulse(act, amount) {
    if (!act || !amount) return;
    pushEvent(act, 'fever_pulse', { amount: amount });
  }

  function emitStunt(act, id, label, feverGain, bonus, x, y) {
    if (!act) return;
    act.stuntsThisAct = (act.stuntsThisAct || 0) + 1;
    if (!act.stuntIds) act.stuntIds = [];
    if (act.stuntIds.indexOf(id) === -1) act.stuntIds.push(id);
    addSkill(act, bonus || 50, label);
    pushEvent(act, 'stunt', {
      id: id,
      label: label,
      feverGain: feverGain || 30,
      bonus: bonus || 50,
      x: x == null ? 210 : x,
      y: y == null ? 320 : y
    });
    pushEvent(act, 'sfx', { name: 'stunt', combo: Math.min(act.stuntsThisAct * 2, 10) });
    pushEvent(act, 'hitstop', { ms: 38 });
    pushEvent(act, 'ring', { x: x == null ? 210 : x, y: y == null ? 320 : y, color: '#FFD93D', startRadius: 12, endRadius: 84 });
    pushEvent(act, 'burst', { x: x == null ? 210 : x, y: y == null ? 320 : y, count: 16, kind: 'star', colors: ['#FFD93D', '#FF5A5F', '#2ED8A3', '#FFFFFF'], speedMax: 280 });
  }

  function consumeShieldSave(act, x, y, text) {
    if (!act || !act.shieldAvailable) return false;
    act.shieldAvailable = false;
    act.shieldSaves = (act.shieldSaves || 0) + 1;
    pushEvent(act, 'shield_break', { x: x == null ? 210 : x, y: y == null ? 360 : y, text: text || '🛡 体面盾挽尊！' });
    pushEvent(act, 'sfx', { name: 'shield_save', volume: 0.9 });
    pushEvent(act, 'hitstop', { ms: 56 });
    pushEvent(act, 'flash', { color: '#2ED8A3', alpha: 0.26, ms: 140 });
    pushEvent(act, 'shake', { amount: 0.34 });
    pushEvent(act, 'ring', { x: x == null ? 210 : x, y: y == null ? 360 : y, color: '#2ED8A3', startRadius: 14, endRadius: 102 });
    pushEvent(act, 'burst', { x: x == null ? 210 : x, y: y == null ? 360 : y, count: 22, kind: 'star', colors: ['#2ED8A3', '#FFD93D', '#FFFFFF'], speedMax: 290 });
    pushEvent(act, 'popup', { x: x == null ? 210 : x, y: (y == null ? 360 : y) - 24, text: text || '🛡 体面盾挽尊！', style: 'burst', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 17, life: 0.92 });
    return true;
  }

  function finishAct(act, success, decencyDelta, vibeDelta, remark, secretFlag, highlights) {
    if (act.done) return act.result;
    act.done = true;
    act.success = !!success;
    act.dragging = false;
    act.holding = false;
    act.dragTarget = null;
    act.result = {
      done: true,
      success: !!success,
      decencyDelta: Math.round(decencyDelta),
      vibeDelta: Math.round(vibeDelta),
      scoreBonus: Math.round(act.scoreBonus || 0),
      skillTag: act.skillTag || '',
      stuntsThisAct: act.stuntsThisAct || 0,
      stuntIds: act.stuntIds ? act.stuntIds.slice() : [],
      shieldSaves: act.shieldSaves || 0,
      secretFlag: secretFlag || null,
      remark: remark || '',
      highlights: highlights || {}
    };
    pushEvent(act, success ? 'win' : 'fail', { remark: act.result.remark, secretFlag: act.result.secretFlag });
    return act.result;
  }

  function makeActBase(actIndex, speedMult, tier, opts) {
    var idx = clamp(Math.floor(Number(actIndex) || 0), 0, 7);
    var spd = clamp(Number(speedMult) || 1.0, 0.75, 2.5);
    var t = Math.max(0, Math.floor(Number(tier) || 0));
    var o = opts || {};
    var mut = o.mutator || null;
    var durMult = (mut && typeof mut.durMult === 'number') ? clamp(mut.durMult, 0.78, 1.25) : 1.0;
    var stuntWinMult = (mut && typeof mut.stuntWindowMult === 'number') ? clamp(mut.stuntWindowMult, 0.85, 1.45) : 1.0;
    var meta = Data ? Data.ACTS[idx] : { duration: 10, winRemark: '过关！', failRemark: '翻车！' };
    var dur = Math.max(4.6, (meta.duration / (1 + (spd - 1) * 0.65)) * durMult);
    return {
      actIndex: idx,
      id: meta.id,
      speedMult: spd,
      tier: t,
      meta: meta,
      elapsed: 0,
      visualTime: 0,
      inputLockTimer: 0.60,
      openingFreezeTimer: 1.45,
      hasPlayerActed: false,
      ghostHintTimer: 2.6,
      rawBonusApplied: 0,
      actScoreEarned: 0,
      duration: dur,
      stuntWindowMult: stuntWinMult,
      shieldAvailable: !!o.hasShield,
      shieldSaves: 0,
      stuntsThisAct: 0,
      stuntIds: [],
      done: false,
      success: false,
      dragging: false,
      holding: false,
      dragTarget: null,
      pointerX: 210,
      pointerY: 420,
      pointerDownX: 210,
      pointerDownY: 420,
      events: [],
      eventsOut: [],
      result: null,
      scoreBonus: 0,
      skillTag: '',
      secretFlag: null,
      outroTimer: 0,
      pendingFinish: null
    };
  }

  function computeOutwardArrow(ox, oy) {
    if (ox === 0 && oy === 0) return '✦';
    if (ox < 0 && oy < 0) return '↖';
    if (ox >= 0 && oy < 0) return '↗';
    if (ox < 0 && oy >= 0) return '↙';
    return '↘';
  }

  function createActState(actIndex, speedMult, tier, opts) {
    var a = makeActBase(actIndex, speedMult, tier, opts);
    var o = opts || {};
    var i;

    if (a.actIndex === 0) {
      /* Act 1: Early-8 alternating foot sprint + swept puddle jump + 160ms jump/step buffers + Clutch Water-Glide */
      a.dist = 0;
      a.goalDist = 100;
      a.speed = 0;
      a.lastFoot = '';
      a.steps = 0;
      a.tumbles = 0;
      a.tumbleTimer = 0;
      a.tumbleAngle = 0;
      a.jumpY = 0;
      a.jumpVy = 0;
      a.lastJumpDist = -50;
      a.jumpBufferTimer = 0;
      a.stepBufferFoot = '';
      a.stepBufferTimer = 0;
      a.clearedPuddles = 0;
      a.gateProgress = 0;
      a.scrollX = 0;
      a.puddles = a.tier >= 1 ? [15, 38, 62, 82] : [18, 46, 74];
      a.hitPuddles = {};
      a.leftPad = { x: 108, y: 568, w: 152, h: 88, pulse: 0 };
      a.rightPad = { x: 312, y: 568, w: 152, h: 88, pulse: 0 };
      a.streak = 0;
      a.mascotY = 442;
      a.lastStepGain = 0;
      a.stepGainFlash = 0;
    } else if (a.actIndex === 1) {
      /* Act 2: Class red-light-green-light hold-to-scroll (always starts facing away + green->yellow->red telegraph) */
      a.vibeMeter = 0;
      a.goalMeter = 100;
      a.teacherState = 'writing';
      a.writeDur = Math.max(1.85, 2.35 / (1 + (a.speedMult - 1) * 0.35));
      a.stateTimer = a.writeDur;
      a.warnWindow = Math.max(0.56, 0.78 / (1 + (a.speedMult - 1) * 0.28));
      a.lookDur = Math.max(0.88, 1.08 / (1 + (a.speedMult - 1) * 0.25));
      a.suspicion = 0;
      a.caughtCount = 0;
      a.maxCaught = 1;
      a.dodges = 0;
      a.chalkPhase = 0;
      a.phoneRaise = 0;
      a.blushTimer = 0;
      a.lastDodgeMsg = '';
      a.lastDodgeTimer = 0;
      a.feedScroll = 0;
      a.wasHoldingInWarn = false;
      a.wasHoldingBeforeWarn = false;
      a.dodgedThisWarn = false;
      a.lookGrace = 0;
      a.fakeWarnPending = false;
    } else if (a.actIndex === 2) {
      /* Act 3: Elastic slingshot with Pull-Back + Upward Flick dual support & Charged Pierce Double-Kill */
      a.anchorX = 210;
      a.anchorY = 532;
      a.pullX = 210;
      a.pullY = 532;
      a.maxPull = 86;
      a.dragMode = 'none';
      a.dragStartX = 210;
      a.dragStartY = 532;
      a.dragStartTime = 0;
      a.flickDx = 0;
      a.flickDy = 0;
      a.lastCreakTier = 0;
      a.ammoIndex = 0;
      a.aimAngle = -Math.PI / 2;
      a.aimLeft = false;
      a.aimRight = false;
      a.fireBufferTimer = 0;
      a.bufferedShot = null;
      a.kbCharging = false;
      a.kbChargeTime = 0;
      a.projectile = null;
      a.projectilesFired = 0;
      a.hits = 0;
      a.doubleKills = 0;
      a.goalHits = a.tier >= 1 ? 5 : 4;
      a.bubbles = [];
      a.shards = [];
      a.combo = 0;
      a.directHitStreak = 0;
      var qList = Data ? Data.QUESTIONS : [];
      /* Widened horizontal spacing to guarantee zero bubble corner collision at any phase */
      var coords = [
        { x: 76, y: 214 },
        { x: 210, y: 198 },
        { x: 344, y: 216 },
        { x: 132, y: 300 },
        { x: 294, y: 302 }
      ];
      for (i = 0; i < 5; i++) {
        var q = qList[i] || { text: '写完没？', color: '#FF5A5F' };
        a.bubbles.push({
          id: i,
          text: q.text,
          color: q.color,
          baseX: coords[i].x,
          baseY: coords[i].y,
          x: coords[i].x,
          y: coords[i].y,
          r: 42,
          phase: i * 1.35,
          amp: 7,
          alive: true,
          popAnim: 0
        });
      }
    } else if (a.actIndex === 3) {
      /* Act 4: Shaky canteen auntie ladle with early Rage Frenzy + pity spawn guarantee */
      a.trayX = 210;
      a.trayTargetX = 210;
      a.trayY = 556;
      a.trayW = 110;
      a.trayVx = 0;
      a.trayTilt = 0;
      a.trayDip = 0;
      a.trayScaleX = 1;
      a.trayScaleY = 1;
      a.ladleX = 210;
      a.ladleDir = 1;
      a.ladleJitter = 0;
      a.spawnTimer = 0.22;
      a.items = [];
      a.stackedMeats = [];
      a.caughtMeat = 0;
      a.goalMeat = 8;
      a.caughtBomb = 0;
      a.maxBomb = 2;
      a.meatStreak = 0;
      a.rageTimer = 0;
      a.rageUsed = false;
      a.knuckleSpawned = false;
      a.bombRun = 0;
      a.meatSpawned = 0;
      a.totalSpawned = 0;
      a.tossCount = 0;
      a.doubleTossAnnounced = false;
      a.keyLeft = false;
      a.keyRight = false;
    } else if (a.actIndex === 4) {
      /* Act 5: Meeting-table blame ping-pong with sub-step collision, Magnus curve spin & Endless coffee bumper! */
      a.paddleX = 210;
      a.paddleTargetX = 210;
      a.paddleY = 576;
      a.paddleW = 106;
      a.paddleVx = 0;
      a.paddleSwipeVel = 0;
      a.paddleDip = 0;
      a.paddleScaleX = 1;
      a.paddleScaleY = 1;
      a.coffeeBumper = a.tier >= 1 ? { x: 210, y: 380, r: 20, phase: 0, hitFlash: 0 } : null;
      a.lastBumperHit = false;
      a.ballX = 210;
      a.ballY = 390;
      a.ballVx = (175 + a.tier * 22) * a.speedMult;
      a.ballVy = -(275 + a.tier * 24) * a.speedMult;
      a.ballSpin = 0;
      a.ballRot = 0;
      a.ballR = 21;
      a.ballTask = '做PPT';
      a.trail = [];
      for (i = 0; i < 10; i++) a.trail.push({ x: 210, y: 390, spin: false, active: false });
      a.trailHead = 0;
      a.hits = 0;
      a.spinHits = 0;
      a.goalHits = 4;
      a.misses = 0;
      a.maxMisses = 3;
      a.rallyCount = 0;
      a.teammates = [];
      a.keyLeft = false;
      a.keyRight = false;
      var tList = Data ? Data.TEAMMATES : [];
      for (i = 0; i < 3; i++) {
        var tm = tList[i] || { id: 'tm' + i, name: '队友', task: '做PPT', color: '#FF9F1C', x: 86 + i * 124, y: 200 };
        a.teammates.push({
          id: tm.id,
          name: tm.name,
          task: tm.task,
          color: tm.color,
          baseX: tm.x,
          x: tm.x,
          y: tm.y,
          r: 34,
          dizzyTimer: 0,
          phase: i * 2.1,
          hits: 0
        });
      }
    } else if (a.actIndex === 5) {
      /* Act 6: True-direction outward peeling + Endless tier>=1 layout mirror & 2-layer stickers */
      a.stickers = [];
      a.peeledCount = 0;
      a.activeSticker = null;
      a.flyingStickers = [];
      a.likesCount = 999;
      a.lastRipAudio = 0;
      a.lastPeelAt = -10;
      a.lastKeyTugAt = -1;
      a.keyTugBufferTimer = 0;
      a.cardCenterX = 210;
      a.cardCenterY = 374;
      var sList = Data ? Data.STICKERS : [];
      var extraLayers = a.tier >= 2 ? 2 : (a.tier === 1 ? 1 : 0);
      a.goalPeel = 5 + extraLayers;
      var mirrorX = (a.tier % 2 === 1) ? -1 : 1;
      var mirrorY = (a.tier >= 2 && a.tier % 4 >= 2) ? -1 : 1;
      for (i = 0; i < 5; i++) {
        var st = sList[i] || { id: 's' + i, label: '美颜', truth: '泡面', color: '#FF5CA8', x: 210, y: 374, rot: 0 };
        var hx = a.cardCenterX + (st.x - a.cardCenterX) * mirrorX;
        var hy = a.cardCenterY + (st.y - a.cardCenterY) * mirrorY;
        var ox = hx - a.cardCenterX;
        var oy = hy - a.cardCenterY;
        var olen = Math.hypot(ox, oy);
        var uox = olen > 12 ? ox / olen : 0;
        var uoy = olen > 12 ? oy / olen : 0;
        var layers = (i < extraLayers) ? 2 : 1;
        a.stickers.push({
          id: st.id,
          label: layers > 1 ? '高P双层滤镜' : st.label,
          innerLabel: st.label,
          truth: st.truth,
          color: st.color,
          homeX: hx,
          homeY: hy,
          outX: uox,
          outY: uoy,
          arrow: computeOutwardArrow(uox, uoy),
          cornerX: uox < 0 ? -1 : 1,
          cornerY: uoy < 0 ? -1 : 1,
          w: 112,
          h: 62,
          rot: st.rot * mirrorX,
          dx: 0,
          dy: 0,
          lastDx: 0,
          lastDy: 0,
          wrongDir: false,
          layers: layers,
          peelRatio: 0,
          peeled: false
        });
      }
    } else if (a.actIndex === 6) {
      /* Act 7: Spoiler-free 99.9% DDL bar + 0.85s break-out climax + Endless tier>=1 Hotfix Lock */
      a.barLeft = 58;
      a.barRight = 332;
      a.barY = 398;
      a.barH = 44;
      a.barCenterX = (a.barLeft + a.barRight) * 0.5;
      a.barCenterY = a.barY;
      a.handleX = a.barRight - 6;
      a.handleY = a.barY;
      a.handleDragX = a.handleX;
      a.handleTapCandidate = false;
      a.progressPct = 99.9;
      a.clockX = 210;
      a.clockY = 202;
      a.clockDragY = a.clockY;
      a.clockSeconds = Math.ceil(a.duration);
      a.clockRivetsBroken = false;
      a.rivetPinged = false;
      a.submitBtn = { x: 210, y: 524, w: 156, h: 48, shake: 0 };
      a.mockText = '';
      a.mockTimer = 0;
      a.mockIdx = 0;
      a.smashCount = 0;
      a.smashGoal = 8;
      a.cracks = [];
      a.glassShards = [];
      a.poppedRivets = [];
      a.liquidDrops = [];
      a.frameSplinters = [];
      a.glassShake = 0;
      a.solution = null;
      a.barStretch = 0;
      a.hintPulse = 0;
      a.idleNudgeShown = false;
      a.lastRatchetStep = 0;
      a.keyHandleProgress = 0;
      a.keyClockLift = 0;
      /* Endless tier>=1 locks 1 path (preferring previous solution) so players rotate all 3! */
      a.lockedSolution = null;
      if (a.tier >= 1) {
        var sols = ['bar_breaker', 'clock_hacker', 'glass_smasher'];
        if (o.lastAct7Solution && sols.indexOf(o.lastAct7Solution) !== -1) {
          a.lockedSolution = o.lastAct7Solution;
        } else {
          a.lockedSolution = sols[a.tier % sols.length];
        }
      }
    } else if (a.actIndex === 7) {
      /* Act 8: Inflate-and-burst golden「爱你老己！」bubble against real air-leaking demons */
      a.bubbleX = 210;
      a.bubbleY = 420;
      a.inflation = 6;
      a.goalInflation = 100;
      a.inflatePerTap = 9.6 / (1 + (a.speedMult - 1) * 0.22);
      a.taps = 0;
      a.everBitten = false;
      a.lastLeakSfx = -1;
      a.bubblePulse = 0;
      a.burstDone = false;
      a.celebrateTimer = 0;
      a.squeeze = 0;
      a.biteFlash = 0;
      a.activeTargetIdx = a.tier >= 1 ? 0 : -1;
      a.targetSwitchTimer = 1.8;
      a.slappedDemons = 0;
      a.demons = [];
      var dList = Data ? Data.ANXIETY_DEMONS : [];
      var cornerCoords = a.tier >= 1
        ? [{ x: 54, y: 316, l: '精神内耗', c: '#2D2A4A' }, { x: 366, y: 316, l: '明早早八', c: '#4A2545' }, { x: 64, y: 492, l: '比较焦虑', c: '#243447' }, { x: 356, y: 492, l: 'DDL催命', c: '#3D1E42' }]
        : null;
      var dCount = cornerCoords ? 4 : 3;
      for (i = 0; i < dCount; i++) {
        var dm = cornerCoords
          ? { id: 'd' + i, label: cornerCoords[i].l, color: cornerCoords[i].c, startX: cornerCoords[i].x, startY: cornerCoords[i].y }
          : (dList[i] || { id: 'd' + i, label: '焦虑', color: '#2D2A4A', startX: 54, startY: 370 });
        a.demons.push({
          id: dm.id,
          label: dm.label,
          color: dm.color,
          startX: dm.startX,
          startY: dm.startY,
          x: dm.startX,
          y: dm.startY,
          vx: 0,
          vy: 0,
          rot: 0,
          push: 0,
          biting: false,
          blasted: false
        });
      }
    }

    return a;
  }

  /* ---------- Act-specific Helpers ---------- */

  function triggerAct1Step(act, foot) {
    if (act.done) return;
    if (act.tumbleTimer > 0 || act.jumpY > 4) {
      /* Preserve valid alternating foot across airborne jumps so rhythmic L-R-L taps never trigger a false landing stumble */
      if (!act.lastFoot || foot !== act.lastFoot) {
        act.stepBufferFoot = foot;
        act.stepBufferTimer = 0.16;
      } else if (act.stepBufferFoot && act.stepBufferFoot !== act.lastFoot) {
        act.stepBufferTimer = 0.16;
      } else {
        act.stepBufferFoot = foot;
        act.stepBufferTimer = 0.14;
      }
      return;
    }
    act.steps++;
    if (foot === 'left') act.leftPad.pulse = 1;
    if (foot === 'right') act.rightPad.pulse = 1;

    if (act.lastFoot && act.lastFoot === foot) {
      if (consumeShieldSave(act, 165, act.mascotY - 40, '🛡 假装系鞋带！强行挽尊！')) {
        act.lastFoot = '';
        act.speed = Math.max(24, act.speed * 0.85);
        return;
      }
      act.tumbles++;
      act.tumbleTimer = 0.54;
      act.speed = Math.max(8, act.speed * 0.24);
      act.streak = 0;
      pushEvent(act, 'hitstop', { ms: 35 });
      pushEvent(act, 'popup', { x: 165, y: act.mascotY - 62, text: '连滚带爬！', style: 'burst', badgeColor: '#FF5A5F', color: '#FFFFFF', fontSize: 19 });
      pushEvent(act, 'shake', { amount: 0.4 });
      pushEvent(act, 'sfx', { name: 'tripod', pitch: 0.78 });
      pushEvent(act, 'ring', { x: 126, y: act.mascotY + 18, color: '#FF5A5F', startRadius: 8, endRadius: 52 });
      pushEvent(act, 'burst', { x: 140, y: act.mascotY + 18, count: 10, kind: 'dot', colors: ['#FFD93D', '#FFF8E7', '#FF5A5F'] });
      act.lastFoot = '';
      return;
    }

    act.lastFoot = foot;
    act.streak++;
    var impulse = 25 + Math.min(act.streak, 10) * 2.1;
    act.speed = clamp(Math.max(act.speed + 18, impulse), 0, 78);
    /* Immediate tactile step progress gain so every alternating step visibly advances progress readout */
    act.dist = Math.min(act.goalDist, act.dist + 1.6);
    act.lastStepGain = 1.6;
    act.stepGainFlash = 1.0;
    if (act.streak % 5 === 0) {
      emitFeverPulse(act, 7);
    }
    pushEvent(act, 'spring', { sx: 1.14, sy: 0.88 });
    pushEvent(act, 'sfx', { name: 'step', combo: Math.min(act.streak, 12) });
    pushEvent(act, 'burst', { x: 108, y: act.mascotY + 42, count: 5, kind: 'dot', colors: ['#E5D2B5', '#FFD93D'], speedMax: 130 });
  }

  function triggerAct1Jump(act) {
    if (act.done) return;
    if (act.tumbleTimer > 0 || act.jumpY > 3) {
      act.jumpBufferTimer = 0.14;
      return;
    }
    act.jumpVy = -415;
    act.lastJumpDist = act.dist;
    act.jumpBufferTimer = 0;
    pushEvent(act, 'spring', { sx: 0.84, sy: 1.22 });
    pushEvent(act, 'sfx', { name: 'jump', pitch: 1.1 });
    pushEvent(act, 'ring', { x: 112, y: act.mascotY + 38, color: '#2ED8A3', startRadius: 8, endRadius: 46 });
    /* Positioned upper-right of jumping hero so it NEVER covers hair or glasses! */
    pushEvent(act, 'popup', { x: 186, y: act.mascotY - 122, text: '起跳！', style: 'pill', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 16 });
  }

  function computeAct3Aim(act) {
    if (!act || act.actIndex !== 2) return null;
    var isDraggingSling = act.dragging && act.dragTarget === 'slingshot';
    var isKbAiming = !!act.kbCharging;
    var vx = 0;
    var vy = 0;
    var isCharged = false;
    var active = false;
    var powerRatio = 0;

    if (isDraggingSling) {
      if (act.dragMode === 'flick') {
        var flen = Math.hypot(act.flickDx, act.flickDy);
        if (flen >= 12 && act.flickDy < -8) {
          var fdur = Math.max(0.03, act.elapsed - act.dragStartTime);
          var fBoost = fdur <= 0.28 ? 140 : 0;
          var fSpd = clamp(flen * 9.8 + fBoost, 520, 880);
          isCharged = flen >= act.maxPull * 0.78 || (fdur <= 0.22 && flen >= 46);
          vx = (act.flickDx / flen) * fSpd;
          vy = Math.min(-400, (act.flickDy / flen) * fSpd);
          powerRatio = clamp(flen / act.maxPull, 0, 1);
          active = true;
        }
      } else {
        var dx = act.anchorX - act.pullX;
        var dy = act.anchorY - act.pullY;
        var len = Math.hypot(dx, dy);
        if (len >= 12) {
          var spd = clamp(len * 9.8, 460, 880);
          isCharged = len >= act.maxPull * 0.84;
          vx = (dx / len) * spd;
          vy = Math.min(-380, (dy / len) * spd);
          powerRatio = clamp(len / act.maxPull, 0, 1);
          active = true;
        }
      }
    } else if (isKbAiming) {
      isCharged = act.kbChargeTime >= 0.36;
      var kbSpd = isCharged ? 880 : clamp(660 + act.kbChargeTime * 600, 660, 840);
      vx = Math.cos(act.aimAngle) * kbSpd;
      vy = Math.sin(act.aimAngle) * kbSpd;
      powerRatio = clamp(act.kbChargeTime / 0.38, 0.2, 1);
      active = true;
    } else {
      vx = Math.cos(act.aimAngle) * 760;
      vy = Math.sin(act.aimAngle) * 760;
      powerRatio = 0.6;
      active = false;
    }
    return {
      vx: vx,
      vy: vy,
      isCharged: isCharged,
      active: active,
      powerRatio: powerRatio,
      mode: isDraggingSling ? act.dragMode : (isKbAiming ? 'kb' : 'idle')
    };
  }

  function fireAct3Slingshot(act, vx, vy, isCharged) {
    if (act.done) return;
    if (act.projectile) {
      act.bufferedShot = { vx: vx, vy: vy, isCharged: !!isCharged };
      act.fireBufferTimer = 0.22;
      return;
    }
    var ammoList = Data ? Data.MEME_AMMO : ['我身材很曼妙'];
    var label = ammoList[act.ammoIndex % ammoList.length];
    act.ammoIndex++;
    act.projectilesFired++;
    act.lastCreakTier = 0;
    act.bufferedShot = null;
    act.fireBufferTimer = 0;
    act.projectile = {
      x: act.anchorX,
      y: act.anchorY,
      vx: vx,
      vy: vy,
      label: label,
      shortLabel: label,
      charged: !!isCharged,
      pierceLeft: isCharged ? 1 : 0,
      hitsThisShot: 0,
      r: isCharged ? 25 : 23,
      life: 0,
      rot: 0
    };
    act.pullX = act.anchorX;
    act.pullY = act.anchorY;
    pushEvent(act, 'sfx', { name: 'twang', pitch: isCharged ? 1.32 : 1.12 });
    pushEvent(act, 'shake', { amount: isCharged ? 0.26 : 0.18 });
    pushEvent(act, 'burst', { x: act.anchorX, y: act.anchorY, count: isCharged ? 12 : 6, kind: isCharged ? 'star' : 'spark', colors: ['#FFD93D', '#FF5A5F', '#3A86FF'] });
  }

  function spawnAct4Item(act) {
    act.totalSpawned++;
    var isRage = act.rageTimer > 0;
    var bombChance = isRage ? 0.14 : (0.3 + act.tier * 0.04);

    var forceMeat = false;
    var baseVyEst = 208 * (1 + (act.speedMult - 1) * 0.42);
    var fallSec = (act.trayY - 224) / Math.max(120, baseVyEst);
    var catchableWindow = Math.max(1.5, act.duration - fallSec);
    if (act.bombRun >= 2) forceMeat = true;
    if (act.totalSpawned <= 2 && act.meatSpawned === 0) forceMeat = true;
    var expectedMeatByNow = Math.ceil((act.elapsed / catchableWindow) * (act.goalMeat + 2));
    if (act.meatSpawned < expectedMeatByNow) {
      forceMeat = true;
    }
    if (act.elapsed >= catchableWindow * 0.52 && act.meatSpawned < act.goalMeat + 3) {
      bombChance = Math.min(bombChance, 0.12);
    }

    var isBomb = !forceMeat && Math.random() < bombChance;
    var kind;
    var meatValue = 1;
    if (isBomb) {
      act.bombRun++;
      kind = Math.random() < 0.5 ? 'pepper' : 'cilantro';
    } else {
      act.bombRun = 0;
      act.meatSpawned++;
      if (isRage && !act.knuckleSpawned && act.rageTimer < 2.6) {
        kind = 'knuckle';
        meatValue = 2;
        act.knuckleSpawned = true;
      } else {
        kind = Math.random() < 0.52 ? 'pork' : 'drumstick';
      }
    }

    var x = clamp(act.ladleX + (Math.random() - 0.5) * 40, 52, 368);
    var baseVy = (182 + Math.random() * 52) * (1 + (act.speedMult - 1) * 0.42);
    act.items.push({
      kind: kind,
      isBomb: isBomb,
      meatValue: meatValue,
      x: x,
      y: 224,
      vx: (Math.random() - 0.5) * (36 + act.tier * 12),
      vy: baseVy,
      r: kind === 'knuckle' ? 26 : (isBomb ? 20 : 22),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 4.5,
      caught: false
    });

    /* Endless tier >= 1 variant: Double-Ladle Toss every 3rd spawn (1 meat + 1 bomb >=112px apart, or 2 meats in Rage!) */
    if (act.tier >= 1) {
      act.tossCount++;
      if (act.tossCount % 3 === 0) {
        var secondIsBomb = isRage ? false : !isBomb;
        var secondKind = secondIsBomb
          ? (Math.random() < 0.5 ? 'pepper' : 'cilantro')
          : (Math.random() < 0.5 ? 'pork' : 'drumstick');
        var altX = x > 210 ? clamp(x - 122, 52, 368) : clamp(x + 122, 52, 368);
        if (!secondIsBomb) act.meatSpawned++;
        act.items.push({
          kind: secondKind,
          isBomb: secondIsBomb,
          meatValue: 1,
          x: altX,
          y: 220,
          vx: (altX < x ? -1 : 1) * 18,
          vy: baseVy * 0.96,
          r: secondIsBomb ? 20 : 22,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 4.5,
          caught: false
        });
        if (!act.doubleTossAnnounced) {
          act.doubleTossAnnounced = true;
          pushEvent(act, 'popup', { x: 210, y: 298, text: '双勺齐抖!', style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 16 });
        }
      }
    }
    pushEvent(act, 'sfx', { name: 'bubble', pitch: isBomb ? 0.72 : (kind === 'knuckle' ? 1.35 : 1.05), volume: 0.45 });
  }

  function completeAct6Sticker(act, st, dirX, dirY) {
    if (!st || st.peeled) return;
    act.peeledCount++;
    act.flyingStickers.push({
      label: st.label,
      color: st.color,
      x: st.homeX + st.dx,
      y: st.homeY + st.dy,
      w: st.w,
      h: st.h,
      vx: dirX * 390,
      vy: dirY * 270 - 125,
      rot: st.rot,
      vrot: (dirX >= 0 ? 1 : -1) * 9.5,
      life: 0
    });

    if (st.layers > 1) {
      /* Peel outer layer of Endless tier>=1 double-layer filter sticker + sync likes feedback! */
      st.layers--;
      st.label = st.innerLabel;
      st.dx = 0;
      st.dy = 0;
      st.peelRatio = 0;
      st.wrongDir = false;
      var outerPct = Math.max(0, 1 - act.peeledCount / Math.max(1, act.goalPeel));
      act.likesCount = Math.max(12, Math.round(999 * outerPct));
      pushEvent(act, 'hitstop', { ms: 28 });
      pushEvent(act, 'sfx', { name: 'rip', combo: act.peeledCount * 2 });
      pushEvent(act, 'shake', { amount: 0.22 });
      pushEvent(act, 'popup', { x: st.homeX, y: st.homeY - 14, text: '还有一层滤镜!', style: 'pill', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 15 });
      if (act.activeSticker === st) act.activeSticker = null;
      return;
    }

    st.peeled = true;
    st.peelRatio = 1;
    var pctLeft = Math.max(0, 1 - act.peeledCount / Math.max(1, act.goalPeel));
    act.likesCount = act.peeledCount >= act.goalPeel ? 3 : Math.max(12, Math.round(999 * pctLeft));
    if (act.elapsed - act.lastPeelAt <= 1.15 * act.stuntWindowMult) {
      emitStunt(act, 'chain_peel', '刺啦连撕', 30, 45, st.homeX, st.homeY - 28);
      pushEvent(act, 'popup', { x: st.homeX, y: st.homeY - 40, text: '★ 刺啦连撕! +45', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 16 });
    } else {
      emitFeverPulse(act, 14);
    }
    act.lastPeelAt = act.elapsed;
    pushEvent(act, 'hitstop', { ms: 32 });
    pushEvent(act, 'sfx', { name: 'rip', combo: act.peeledCount * 2 });
    pushEvent(act, 'shake', { amount: 0.28 });
    pushEvent(act, 'ring', { x: st.homeX, y: st.homeY, color: st.color, startRadius: 10, endRadius: 56 });
    pushEvent(act, 'popup', { x: st.homeX, y: st.homeY - 14, text: st.truth + '!', style: 'pill', badgeColor: '#FFFFFF', color: '#FF3D5A', fontSize: 16 });
    pushEvent(act, 'burst', { x: st.homeX, y: st.homeY, count: 14, kind: 'rect', colors: [st.color, '#FFF8E7', '#1D1D2C'] });
    if (act.activeSticker === st) act.activeSticker = null;
  }

  function triggerAct7Breakthrough(act, solution, decencyDelta, vibeDelta, remark, secretFlag) {
    if (act.done || act.solution) return;
    act.solution = solution;
    act.secretFlag = secretFlag;
    act.dragging = false;
    act.dragTarget = null;
    act.outroTimer = 0.85;
    if (act.elapsed <= 5.5 * act.stuntWindowMult) {
      emitStunt(act, 'flash_hack', '闪电破墙', 55, 90, 210, 320);
    } else {
      emitFeverPulse(act, 30);
    }
    if (act.lockedSolution && act.lockedSolution !== solution) {
      addSkill(act, 120, '见招拆招!');
    }
    act.pendingFinish = {
      success: true,
      decencyDelta: decencyDelta,
      vibeDelta: vibeDelta,
      remark: remark,
      secretFlag: secretFlag,
      highlights: { act7Solution: solution }
    };
    pushEvent(act, 'hitstop', { ms: 65 });
    pushEvent(act, 'shake', { amount: 0.72 });
    pushEvent(act, 'stinger', { kind: 'secret' });
  }

  function spawnAct7BarSplinters(act) {
    for (var k = 0; k < 10; k++) {
      act.frameSplinters.push({
        x: 386,
        y: act.barY + (Math.random() - 0.5) * 44,
        vx: 110 + Math.random() * 200,
        vy: (Math.random() - 0.5) * 240 - 70,
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 14,
        w: 10 + Math.random() * 10,
        h: 5 + Math.random() * 5,
        color: k % 2 === 0 ? '#FFFFFF' : '#3A86FF'
      });
    }
  }

  function spawnAct7ClockRivets(act) {
    act.poppedRivets.push(
      { x: act.clockX - 58, y: act.clockY - 24, vx: -140, vy: -220, rot: 0, vrot: -11 },
      { x: act.clockX + 58, y: act.clockY - 24, vx: 145, vy: -230, rot: 0, vrot: 11 }
    );
  }

  function tapAct7Glass(act) {
    if (act.done || act.solution) return;
    if (act.lockedSolution === 'glass_smasher') {
      act.glassShake = 0.6;
      pushEvent(act, 'sfx', { name: 'metal', pitch: 1.4, volume: 0.55 });
      pushEvent(act, 'popup', { x: 210, y: act.barY + 56, text: '防爆膜砸不动！换招！', style: 'pill', badgeColor: '#3A86FF', color: '#FFFFFF', fontSize: 15 });
      return;
    }
    act.smashCount++;
    act.glassShake = 1;
    var ang = Math.random() * Math.PI * 2;
    act.cracks.push({
      x: act.barLeft + 36 + Math.random() * (act.barRight - act.barLeft - 72),
      y: act.barY + (Math.random() - 0.5) * 18,
      ang: ang,
      len: 18 + act.smashCount * 4
    });
    pushEvent(act, 'sfx', { name: 'crack', combo: act.smashCount });
    pushEvent(act, 'shake', { amount: 0.28 + act.smashCount * 0.04 });
    pushEvent(act, 'burst', { x: act.barCenterX, y: act.barY, count: 8, kind: 'spark', colors: ['#FFFFFF', '#3A86FF', '#FFD93D'] });
    /* High-contrast white-backed burst badge cleanly BELOW bar & gently drifting DOWN (zero overlap with cracks/knob!) */
    pushEvent(act, 'popup', {
      x: ACT7_CRACK_COLS[(act.smashCount - 1) % 3],
      y: act.barY + 52,
      vy: 14,
      life: 0.48,
      staggerDir: 0,
      text: '咔嚓! ' + act.smashCount + '/' + act.smashGoal,
      style: 'burst',
      badgeColor: '#FFFFFF',
      color: '#FF3D5A',
      fontSize: 16
    });
    if (act.smashCount >= act.smashGoal) {
      act.progressPct = 112.0;
      act.barStretch = 48;
      var s;
      for (s = 0; s < 16; s++) {
        var sa = (s / 16) * Math.PI * 2;
        act.glassShards.push({
          x: act.barLeft + 20 + Math.random() * (act.barRight - act.barLeft - 40),
          y: act.barY + (Math.random() - 0.5) * 24,
          vx: Math.cos(sa) * (160 + Math.random() * 180),
          vy: Math.sin(sa) * 180 - 120,
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 14,
          size: 8 + Math.random() * 8
        });
      }
      /* Bursting emerald green progress liquid drops! */
      for (s = 0; s < 14; s++) {
        act.liquidDrops.push({
          x: act.barRight - 10 + Math.random() * 26,
          y: act.barY + (Math.random() - 0.5) * 22,
          vx: 100 + Math.random() * 220,
          vy: (Math.random() - 0.5) * 240 - 90,
          r: 4 + Math.random() * 5
        });
      }
      pushEvent(act, 'sfx', { name: 'shatter' });
      pushEvent(act, 'flash', { color: '#FFFFFF', alpha: 0.3, ms: 150 });
      pushEvent(act, 'ring', { x: act.barCenterX, y: act.barY, color: '#2ED8A3', startRadius: 14, endRadius: 118 });
      pushEvent(act, 'popup', { x: 210, y: act.barY - 56, text: '玻璃干碎！绿液冲线！', style: 'burst', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 19, life: 0.95 });
      triggerAct7Breakthrough(act, 'glass_smasher', -10, 16, act.meta.winSmashRemark || '八拳干碎进度玻璃管！', 'glass_smasher');
    }
  }

  function slapAct8TargetDemon(act, dm) {
    if (!dm || act.done || act.burstDone) return;
    dm.push = 1.15;
    dm.biting = false;
    act.slappedDemons++;
    act.activeTargetIdx = (act.activeTargetIdx + 1) % act.demons.length;
    act.targetSwitchTimer = 1.8;
    emitStunt(act, 'slap_demon', '拍飞焦虑', 30, 45, dm.x, dm.y - 20);
    pushEvent(act, 'sfx', { name: 'hit', pitch: 1.3 });
    pushEvent(act, 'popup', { x: dm.x, y: dm.y - 26, text: '★ 拍飞焦虑! +45', style: 'pill', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 15 });
    pumpAct8Bubble(act, 1.35);
  }

  function pumpAct8Bubble(act, mult) {
    if (act.done || act.burstDone) return;
    act.taps++;
    act.inflation = Math.min(act.goalInflation, act.inflation + act.inflatePerTap * (mult || 1));
    act.bubblePulse = 1;
    var i;
    for (i = 0; i < act.demons.length; i++) {
      act.demons[i].push = Math.min(1, act.demons[i].push + 0.19);
    }
    pushEvent(act, 'sfx', { name: 'inflate', combo: Math.floor(act.inflation / 8) });
    pushEvent(act, 'shake', { amount: 0.13 + (act.inflation / 100) * 0.16 });
    pushEvent(act, 'burst', { x: act.bubbleX, y: act.bubbleY, count: 6, kind: 'star', colors: ['#FFD93D', '#FF9F1C', '#FFFFFF'] });

    if (act.inflation >= act.goalInflation) {
      act.burstDone = true;
      act.celebrateTimer = 0.8;
      if (!act.everBitten) {
        emitStunt(act, 'zero_bite_boom', '零内耗秒爆', 55, 80, act.bubbleX, act.bubbleY - 40);
      } else {
        emitFeverPulse(act, 26);
      }
      pushEvent(act, 'bgm_climax', {});
      pushEvent(act, 'hitstop', { ms: 70 });
      pushEvent(act, 'shake', { amount: 0.85 });
      pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.32, ms: 160 });
      pushEvent(act, 'sfx', { name: 'mega_boom' });
      pushEvent(act, 'ring', { x: act.bubbleX, y: act.bubbleY, color: '#FFD93D', startRadius: 20, endRadius: 195, life: 0.48 });
      pushEvent(act, 'ring', { x: act.bubbleX, y: act.bubbleY, color: '#FF5A5F', startRadius: 10, endRadius: 145, life: 0.38 });
      pushEvent(act, 'burst', { x: act.bubbleX, y: act.bubbleY, count: 40, kind: 'star', colors: ['#FFD93D', '#FF5A5F', '#2ED8A3', '#FFFFFF'], speedMax: 360 });
      /* High-contrast crimson starburst badge lasting full celebration — 100% crisp, zero grey fade! */
      pushEvent(act, 'popup', {
        x: 210,
        y: 276,
        text: '爱你老己！内耗退散！',
        style: 'burst',
        badgeColor: '#FF3D5A',
        color: '#FFFFFF',
        fontSize: 20,
        life: 1.05,
        vy: -6
      });
      for (i = 0; i < act.demons.length; i++) {
        var dm = act.demons[i];
        dm.blasted = true;
        var dx = dm.x - act.bubbleX;
        var dy = dm.y - act.bubbleY;
        var len = Math.hypot(dx, dy) || 1;
        dm.vx = (dx / len) * 640;
        dm.vy = (dy / len) * 640 - 120;
      }
    }
  }

  /* ---------- Input Handlers ---------- */

  function onActPointerDown(act, x, y) {
    if (!act || act.done || act.outroTimer > 0 || act.inputLockTimer > 0) return;
    unlockOpeningFreeze(act);
    act.pointerX = x;
    act.pointerY = y;
    act.pointerDownX = x;
    act.pointerDownY = y;
    act.holding = true;

    if (act.actIndex === 0) {
      if (y < 512) {
        triggerAct1Jump(act);
      } else if (x < LOGICAL_W * 0.5) {
        triggerAct1Step(act, 'left');
      } else {
        triggerAct1Step(act, 'right');
      }
    } else if (act.actIndex === 1) {
      act.dragging = true;
      act.phoneRaise = Math.max(act.phoneRaise, 0.35);
      act.wasHoldingInWarn = act.teacherState === 'warn';
      pushEvent(act, 'sfx', { name: 'phone', pitch: 1.05, volume: 0.55 });
    } else if (act.actIndex === 2) {
      /* Allow both pull-back slingshot AND upward flick anywhere in the play area (even while previous shot flies!) */
      if (y >= 160) {
        act.dragging = true;
        act.dragTarget = 'slingshot';
        act.dragMode = 'none';
        act.dragStartX = x;
        act.dragStartY = y;
        act.dragStartTime = act.elapsed;
        act.flickDx = 0;
        act.flickDy = 0;
        act.lastCreakTier = 0;
        act.pullX = act.anchorX;
        act.pullY = act.anchorY;
        pushEvent(act, 'sfx', { name: 'stretch', pitch: 0.85, volume: 0.45 });
      }
    } else if (act.actIndex === 3) {
      act.dragging = true;
      act.dragTarget = 'tray';
      act.trayTargetX = clamp(x, 60, 360);
    } else if (act.actIndex === 4) {
      act.dragging = true;
      act.dragTarget = 'paddle';
      act.paddleTargetX = clamp(x, 60, 360);
    } else if (act.actIndex === 5) {
      var i, st;
      for (i = act.stickers.length - 1; i >= 0; i--) {
        st = act.stickers[i];
        if (st.peeled) continue;
        if (Math.abs(x - st.homeX) <= st.w * 0.58 && Math.abs(y - st.homeY) <= st.h * 0.65) {
          act.activeSticker = st;
          st.lastDx = 0;
          st.lastDy = 0;
          st.wrongDir = false;
          act.dragging = true;
          act.dragTarget = 'sticker';
          break;
        }
      }
    } else if (act.actIndex === 6) {
      if (Math.hypot(x - act.handleX, y - act.handleY) <= 34) {
        if (act.lockedSolution === 'bar_breaker') {
          pushEvent(act, 'sfx', { name: 'metal', pitch: 0.85, volume: 0.55 });
          pushEvent(act, 'shake', { amount: 0.16 });
          pushEvent(act, 'popup', { x: 295, y: act.barY + 56, text: '滑块已焊死！换招！', style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 15 });
          return;
        }
        act.dragging = true;
        act.dragTarget = 'handle';
        act.handleTapCandidate = true;
        pushEvent(act, 'sfx', { name: 'ratchet', pitch: 0.9, volume: 0.55 });
      } else if (Math.abs(x - act.clockX) <= 72 && Math.abs(y - act.clockY) <= 44) {
        if (act.lockedSolution === 'clock_hacker') {
          pushEvent(act, 'sfx', { name: 'metal', pitch: 0.9, volume: 0.55 });
          pushEvent(act, 'shake', { amount: 0.16 });
          pushEvent(act, 'popup', { x: 210, y: act.clockY + 56, text: '表盘已加固！换招！', style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 15 });
          return;
        }
        act.dragging = true;
        act.dragTarget = 'clock';
        pushEvent(act, 'sfx', { name: 'ratchet', pitch: 1.15, volume: 0.6 });
      } else if (
        Math.abs(x - act.submitBtn.x) <= act.submitBtn.w * 0.5 &&
        Math.abs(y - act.submitBtn.y) <= act.submitBtn.h * 0.5
      ) {
        act.submitBtn.shake = 1;
        var lines = Data ? Data.MOCK_BUTTON_LINES : ['急也没用'];
        act.mockText = lines[act.mockIdx % lines.length];
        act.mockIdx++;
        act.mockTimer = 1.9;
        pushEvent(act, 'sfx', { name: 'warn', pitch: 0.92, volume: 0.48 });
        pushEvent(act, 'shake', { amount: 0.22 });
      } else if (x >= act.barLeft - 14 && x <= act.barRight + 16 && Math.abs(y - act.barY) <= 38) {
        tapAct7Glass(act);
      }
    } else if (act.actIndex === 7) {
      if (act.tier >= 1 && act.activeTargetIdx >= 0 && act.activeTargetIdx < act.demons.length) {
        var tdm = act.demons[act.activeTargetIdx];
        if (!tdm.blasted && Math.hypot(x - tdm.x, y - tdm.y) <= 58) {
          slapAct8TargetDemon(act, tdm);
          return;
        }
      }
      pumpAct8Bubble(act, 1);
    }
  }

  function onActPointerMove(act, x, y) {
    if (!act || act.done || act.outroTimer > 0 || act.inputLockTimer > 0) return;
    act.pointerX = x;
    act.pointerY = y;

    if (act.actIndex === 2 && act.dragging && act.dragTarget === 'slingshot') {
      var rawDx = x - act.dragStartX;
      var rawDy = y - act.dragStartY;
      var rawLen = Math.hypot(rawDx, rawDy);
      var ratio = 0;
      if (rawDy < -12 && rawLen >= 12) {
        /* Upward flick / push-throw toward question bubbles */
        act.dragMode = 'flick';
        act.flickDx = rawDx;
        act.flickDy = rawDy;
        var fl = Math.min(act.maxPull, rawLen);
        var invX = -rawDx / (rawLen || 1);
        var invY = -rawDy / (rawLen || 1);
        act.pullX = act.anchorX + invX * fl * 0.72;
        act.pullY = act.anchorY + Math.max(6, invY * fl * 0.72);
        act.aimAngle = clamp(Math.atan2(Math.min(-rawLen * 0.35, rawDy), rawDx), -Math.PI * 0.88, -Math.PI * 0.12);
        ratio = fl / act.maxPull;
      } else if (rawLen >= 8) {
        /* Classic pull-back slingshot (relative to grab start so off-center drags aim smoothly) */
        act.dragMode = 'pullback';
        act.flickDx = 0;
        act.flickDy = 0;
        var pl = Math.min(act.maxPull, rawLen);
        var ux = rawDx / (rawLen || 1);
        var uy = rawDy / (rawLen || 1);
        act.pullX = act.anchorX + ux * pl;
        act.pullY = Math.max(act.anchorY + 4, act.anchorY + uy * pl);
        act.aimAngle = clamp(Math.atan2(act.anchorY - act.pullY, act.anchorX - act.pullX), -Math.PI * 0.88, -Math.PI * 0.12);
        ratio = pl / act.maxPull;
      }
      var tier = ratio >= 0.84 ? 3 : (ratio >= 0.62 ? 2 : (ratio >= 0.38 ? 1 : 0));
      if (tier > act.lastCreakTier) {
        act.lastCreakTier = tier;
        pushEvent(act, 'sfx', { name: 'creak', pitch: 0.9 + tier * 0.16, volume: 0.55 });
      }
    } else if (act.actIndex === 3 && act.dragging) {
      act.trayTargetX = clamp(x, 60, 360);
    } else if (act.actIndex === 4 && act.dragging) {
      act.paddleTargetX = clamp(x, 60, 360);
    } else if (act.actIndex === 5 && act.dragging && act.activeSticker) {
      var st = act.activeSticker;
      var rawDx = x - act.pointerDownX;
      var rawDy = y - act.pointerDownY;
      var dist = Math.hypot(rawDx, rawDy);
      var isCenter = (st.outX === 0 && st.outY === 0);
      var outwardProj = isCenter ? dist : (rawDx * st.outX + rawDy * st.outY);

      /* Tactile rubber resistance if pulling inward (wrong direction) so fingers immediately feel it */
      if (!isCenter && outwardProj < 0) {
        st.wrongDir = outwardProj < -10;
        var inX = st.outX * outwardProj;
        var inY = st.outY * outwardProj;
        st.dx = (rawDx - inX) + inX * 0.28;
        st.dy = (rawDy - inY) + inY * 0.28;
      } else {
        st.wrongDir = false;
        st.dx = rawDx;
        st.dy = rawDy;
      }
      st.lastDx = rawDx;
      st.lastDy = rawDy;

      var effDist = isCenter ? dist : Math.max(0, outwardProj);
      st.peelRatio = clamp(effDist / 46, 0, 1);
      if (act.elapsed - act.lastRipAudio > 0.13 && effDist > 12) {
        act.lastRipAudio = act.elapsed;
        pushEvent(act, 'sfx', { name: 'scrape', pitch: 1.0 + st.peelRatio * 0.65, volume: 0.42 });
      }
      var passedOutward = isCenter ? (dist >= 48) : (outwardProj >= 26 && dist >= 46);
      if (passedOutward) {
        completeAct6Sticker(act, st, rawDx / (dist || 1), rawDy / (dist || 1));
        act.dragging = false;
        act.dragTarget = null;
      }
    } else if (act.actIndex === 6 && act.dragging) {
      if (act.dragTarget === 'handle') {
        var rawPull = Math.max(0, x - act.pointerDownX);
        if (rawPull >= 8) act.handleTapCandidate = false;
        act.barStretch = rawPull > 0 ? Math.pow(rawPull, 0.94) : 0;
        act.handleDragX = act.handleX + act.barStretch;
        act.progressPct = 99.9 + Math.min(9.5, act.barStretch * 0.15);
        var rStep = Math.floor(act.barStretch / 12);
        if (rStep > act.lastRatchetStep) {
          act.lastRatchetStep = rStep;
          pushEvent(act, 'sfx', { name: 'ratchet', combo: rStep * 2 });
          pushEvent(act, 'shake', { amount: 0.14 });
          if (act.barStretch >= 26) {
            pushEvent(act, 'burst', { x: 386, y: act.barY, count: 6, kind: 'spark', colors: ['#FFD93D', '#FFFFFF'] });
          }
        }
        if (act.barStretch >= 42) {
          act.progressPct = 104.0;
          act.barStretch = 74;
          spawnAct7BarSplinters(act);
          pushEvent(act, 'flash', { color: '#2ED8A3', alpha: 0.28, ms: 150 });
          pushEvent(act, 'ring', { x: act.barRight + 16, y: act.barY, color: '#2ED8A3', startRadius: 12, endRadius: 96 });
          pushEvent(act, 'burst', { x: 386, y: act.barY, count: 28, kind: 'star', colors: ['#2ED8A3', '#FFD93D', '#FFFFFF'] });
          pushEvent(act, 'popup', { x: 210, y: act.barY - 56, text: '104%! 强行拽穿弹窗！', style: 'burst', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 19, life: 0.95 });
          triggerAct7Breakthrough(act, 'bar_breaker', 12, -2, act.meta.winDragRemark || '硬拽破 100%！', 'bar_breaker');
        }
      } else if (act.dragTarget === 'clock') {
        var lift = Math.max(0, act.pointerDownY - y);
        act.clockDragY = act.clockY - Math.min(64, lift);
        if (lift >= 22 && !act.rivetPinged) {
          act.rivetPinged = true;
          pushEvent(act, 'sfx', { name: 'rivet_pop' });
        }
        act.clockSeconds = Math.max(1, Math.ceil(act.duration - act.elapsed) + Math.floor(lift * 1.4));
        if (lift >= 48) {
          act.clockRivetsBroken = true;
          act.clockSeconds = 99;
          act.progressPct = 100.0;
          spawnAct7ClockRivets(act);
          pushEvent(act, 'sfx', { name: 'rewind' });
          pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.3, ms: 160 });
          pushEvent(act, 'ring', { x: act.clockX, y: act.clockY, color: '#FFD93D', startRadius: 14, endRadius: 120 });
          pushEvent(act, 'burst', { x: act.clockX, y: act.clockY, count: 28, kind: 'star', colors: ['#FFD93D', '#FF5CA8', '#3A86FF'] });
          pushEvent(act, 'popup', { x: 210, y: act.clockY + 62, text: '谁改了截止时间?! 99:59!', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 18, life: 0.95 });
          triggerAct7Breakthrough(act, 'clock_hacker', 4, 14, act.meta.winClockRemark || '篡改倒计时彩蛋达成！', 'clock_hacker');
        }
      }
    }
  }

  function onActPointerUp(act) {
    if (!act) return;
    if (
      act.actIndex === 1 &&
      act.holding &&
      act.teacherState === 'warn' &&
      act.wasHoldingBeforeWarn &&
      !act.dodgedThisWarn &&
      !act.done
    ) {
      act.dodgedThisWarn = true;
      act.wasHoldingBeforeWarn = false;
      act.dodges++;
      var isClutchScroll = act.stateTimer <= 0.22 * act.stuntWindowMult;
      if (isClutchScroll) {
        act.lastDodgeMsg = '★ 极限摸鱼！';
        act.lastDodgeTimer = 0.95;
        act.vibeMeter = Math.min(act.goalMeter, act.vibeMeter + 13);
        emitStunt(act, 'clutch_scroll', '极限摸鱼', 44, 85, 210, 392);
        pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.22, ms: 120 });
        pushEvent(act, 'popup', { x: 210, y: 386, text: '★ 极限摸鱼! 影帝级 +85', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 18, life: 0.9 });
      } else {
        act.lastDodgeMsg = '丝血躲过！';
        act.lastDodgeTimer = 0.85;
        act.vibeMeter = Math.min(act.goalMeter, act.vibeMeter + 7);
        addSkill(act, 30, '丝血躲过!');
        emitFeverPulse(act, 22);
        pushEvent(act, 'sfx', { name: 'shine', pitch: 1.2, volume: 0.7 });
        pushEvent(act, 'ring', { x: 210, y: 444, color: '#2ED8A3', startRadius: 12, endRadius: 68 });
        pushEvent(act, 'popup', { x: 210, y: 392, text: '丝血躲过！', style: 'pill', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 18 });
      }
    } else if (act.actIndex === 2 && act.dragging && act.dragTarget === 'slingshot' && !act.done) {
      var aim = computeAct3Aim(act);
      if (aim && aim.active) {
        fireAct3Slingshot(act, aim.vx, aim.vy, aim.isCharged);
      }
      act.pullX = act.anchorX;
      act.pullY = act.anchorY;
      act.dragMode = 'none';
      act.flickDx = 0;
      act.flickDy = 0;
      act.lastCreakTier = 0;
    } else if (act.actIndex === 5 && act.activeSticker && !act.activeSticker.peeled) {
      var st = act.activeSticker;
      /* Smooth inertial flick release if user already pulled >=72% outward! */
      if (st.peelRatio >= 0.72) {
        var flen = Math.hypot(st.lastDx, st.lastDy) || 1;
        completeAct6Sticker(act, st, st.lastDx / flen, st.lastDy / flen);
      } else {
        st.wrongDir = false;
        act.activeSticker = null;
      }
    } else if (act.actIndex === 6 && act.dragTarget === 'handle' && !act.done && !act.solution) {
      if (act.handleTapCandidate) {
        tapAct7Glass(act);
      }
      act.handleDragX = act.handleX;
      act.barStretch = 0;
      act.lastRatchetStep = 0;
      act.handleTapCandidate = false;
      if (!act.solution) act.progressPct = 99.9;
    } else if (act.actIndex === 6 && act.dragTarget === 'clock' && !act.done && !act.solution) {
      act.clockDragY = act.clockY;
    }

    if (act.actIndex === 1) {
      /* Drop/hide phone IMMEDIATELY upon pointer/key release (zero sluggish lag!) */
      act.phoneRaise = 0;
    }

    act.dragging = false;
    act.holding = false;
    act.dragTarget = null;
  }

  function onActPointerCancel(act) {
    if (!act) return;
    if (act.actIndex === 1) {
      act.phoneRaise = 0;
    } else if (act.actIndex === 2) {
      act.pullX = act.anchorX;
      act.pullY = act.anchorY;
      act.dragMode = 'none';
      act.flickDx = 0;
      act.flickDy = 0;
      act.aimLeft = false;
      act.aimRight = false;
      act.lastCreakTier = 0;
      act.bufferedShot = null;
      act.fireBufferTimer = 0;
      act.kbCharging = false;
      act.kbChargeTime = 0;
    } else if (act.actIndex === 3 || act.actIndex === 4) {
      act.keyLeft = false;
      act.keyRight = false;
    } else if (act.actIndex === 5) {
      if (act.activeSticker) act.activeSticker.wrongDir = false;
      act.activeSticker = null;
    } else if (act.actIndex === 6 && !act.solution) {
      act.handleDragX = act.handleX;
      act.clockDragY = act.clockY;
      act.barStretch = 0;
      act.keyHandleProgress = 0;
      act.keyClockLift = 0;
      act.handleTapCandidate = false;
      if (!act.done) act.progressPct = 99.9;
    }
    act.dragging = false;
    act.holding = false;
    act.dragTarget = null;
  }

  function performAct6KeyTug(act) {
    act.lastKeyTugAt = act.elapsed;
    for (var i = 0; i < act.stickers.length; i++) {
      var st = act.stickers[i];
      if (!st.peeled) {
        var dirX = st.outX || (i % 2 === 0 ? -0.9 : 0.9);
        var dirY = st.outY || -0.45;
        st.peelRatio = Math.min(1, st.peelRatio + 0.36);
        st.dx = dirX * st.peelRatio * 48;
        st.dy = dirY * st.peelRatio * 48;
        if (st.peelRatio >= 1) {
          completeAct6Sticker(act, st, dirX, dirY);
        } else {
          pushEvent(act, 'sfx', { name: 'scrape', pitch: 1.0 + st.peelRatio * 0.6, volume: 0.45 });
          pushEvent(act, 'shake', { amount: 0.08 });
        }
        break;
      }
    }
  }

  function onActKey(act, key, isDown) {
    if (!act || act.done || act.outroTimer > 0) return;
    if (isDown && act.inputLockTimer > 0) return;
    var k = String(key || '').toLowerCase();

    if (act.actIndex === 0 && isDown) {
      if (k === 'a' || k === 'arrowleft') { unlockOpeningFreeze(act); triggerAct1Step(act, 'left'); }
      else if (k === 'd' || k === 'arrowright') { unlockOpeningFreeze(act); triggerAct1Step(act, 'right'); }
      else if (k === ' ' || k === 'space' || k === 'w' || k === 'arrowup') { unlockOpeningFreeze(act); triggerAct1Jump(act); }
    } else if (act.actIndex === 1) {
      if (k === ' ' || k === 'space' || k === 'enter') {
        if (isDown) {
          unlockOpeningFreeze(act);
          act.holding = true;
          act.phoneRaise = Math.max(act.phoneRaise, 0.35);
          act.wasHoldingInWarn = act.teacherState === 'warn';
          pushEvent(act, 'sfx', { name: 'phone', pitch: 1.05, volume: 0.5 });
        } else {
          onActPointerUp(act);
        }
      }
    } else if (act.actIndex === 2) {
      if (k === 'a' || k === 'arrowleft') { if (isDown) unlockOpeningFreeze(act); act.aimLeft = !!isDown; }
      else if (k === 'd' || k === 'arrowright') { if (isDown) unlockOpeningFreeze(act); act.aimRight = !!isDown; }
      else if (k === ' ' || k === 'space') {
        if (isDown) {
          unlockOpeningFreeze(act);
          act.kbCharging = true;
          act.kbChargeTime = 0;
          act.lastCreakTier = 0;
          pushEvent(act, 'sfx', { name: 'stretch', pitch: 0.9, volume: 0.45 });
        } else if (act.kbCharging) {
          var charged = act.kbChargeTime >= 0.36;
          var spd = charged ? 880 : clamp(660 + act.kbChargeTime * 600, 660, 840);
          act.kbCharging = false;
          act.kbChargeTime = 0;
          fireAct3Slingshot(act, Math.cos(act.aimAngle) * spd, Math.sin(act.aimAngle) * spd, charged);
        }
      }
    } else if (act.actIndex === 3 || act.actIndex === 4) {
      if (k === 'a' || k === 'arrowleft') { if (isDown) unlockOpeningFreeze(act); act.keyLeft = !!isDown; }
      if (k === 'd' || k === 'arrowright') { if (isDown) unlockOpeningFreeze(act); act.keyRight = !!isDown; }
    } else if (act.actIndex === 5 && isDown) {
      if (k === ' ' || k === 'space' || k === 'enter') {
        unlockOpeningFreeze(act);
        if (act.elapsed - act.lastKeyTugAt < 0.11) {
          act.keyTugBufferTimer = 0.12;
          return;
        }
        performAct6KeyTug(act);
      }
    } else if (act.actIndex === 6 && isDown) {
      if (k === ' ' || k === 'space' || k === 'enter') {
        unlockOpeningFreeze(act);
        tapAct7Glass(act);
      } else if (k === 'd' || k === 'arrowright') {
        unlockOpeningFreeze(act);
        if (act.lockedSolution === 'bar_breaker') {
          pushEvent(act, 'sfx', { name: 'metal', pitch: 0.85, volume: 0.55 });
          pushEvent(act, 'popup', { x: 295, y: act.barY + 56, text: '滑块已焊死！换招！', style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 15 });
          return;
        }
        act.keyHandleProgress += 15;
        act.barStretch = act.keyHandleProgress;
        act.handleDragX = act.handleX + act.barStretch;
        act.progressPct = 99.9 + Math.min(9.5, act.barStretch * 0.15);
        pushEvent(act, 'sfx', { name: 'ratchet', combo: Math.floor(act.barStretch / 12) });
        if (act.barStretch >= 42) {
          act.progressPct = 104.0;
          act.barStretch = 74;
          spawnAct7BarSplinters(act);
          pushEvent(act, 'flash', { color: '#2ED8A3', alpha: 0.28, ms: 150 });
          pushEvent(act, 'burst', { x: 386, y: act.barY, count: 28, kind: 'star', colors: ['#2ED8A3', '#FFD93D', '#FFFFFF'] });
          pushEvent(act, 'popup', { x: 210, y: act.barY - 56, text: '104%! 强行拽穿弹窗！', style: 'burst', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 19, life: 0.95 });
          triggerAct7Breakthrough(act, 'bar_breaker', 12, -2, act.meta.winDragRemark || '硬拽破 100%！', 'bar_breaker');
        }
      } else if (k === 'w' || k === 'arrowup') {
        unlockOpeningFreeze(act);
        if (act.lockedSolution === 'clock_hacker') {
          pushEvent(act, 'sfx', { name: 'metal', pitch: 0.9, volume: 0.55 });
          pushEvent(act, 'popup', { x: 210, y: act.clockY + 56, text: '表盘已加固！换招！', style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 15 });
          return;
        }
        act.keyClockLift += 15;
        if (act.keyClockLift >= 24 && !act.rivetPinged) {
          act.rivetPinged = true;
          pushEvent(act, 'sfx', { name: 'rivet_pop' });
        }
        act.clockDragY = act.clockY - act.keyClockLift;
        act.clockSeconds = Math.max(1, Math.ceil(act.duration - act.elapsed) + Math.floor(act.keyClockLift * 1.4));
        pushEvent(act, 'sfx', { name: 'ratchet', pitch: 1.2 + act.keyClockLift * 0.01 });
        if (act.keyClockLift >= 52) {
          act.clockRivetsBroken = true;
          act.clockSeconds = 99;
          act.progressPct = 100.0;
          spawnAct7ClockRivets(act);
          pushEvent(act, 'sfx', { name: 'rewind' });
          pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.3, ms: 160 });
          pushEvent(act, 'burst', { x: act.clockX, y: act.clockY, count: 28, kind: 'star', colors: ['#FFD93D', '#FF5CA8', '#3A86FF'] });
          pushEvent(act, 'popup', { x: 210, y: act.clockY + 62, text: '谁改了截止时间?! 99:59!', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 18, life: 0.95 });
          triggerAct7Breakthrough(act, 'clock_hacker', 4, 14, act.meta.winClockRemark || '篡改倒计时彩蛋达成！', 'clock_hacker');
        }
      }
    } else if (act.actIndex === 7 && isDown) {
      if (k === ' ' || k === 'space' || k === 'enter') { unlockOpeningFreeze(act); pumpAct8Bubble(act, 1); }
      else if (
        act.tier >= 1 &&
        act.activeTargetIdx >= 0 &&
        act.activeTargetIdx < act.demons.length &&
        (k === 'a' || k === 'd' || k === 'w' || k === 'arrowleft' || k === 'arrowright' || k === 'arrowup')
      ) {
        unlockOpeningFreeze(act);
        slapAct8TargetDemon(act, act.demons[act.activeTargetIdx]);
      }
    }
  }

  /* ---------- Per-Frame Stepper ---------- */

  function stepAct(act, rawDt) {
    if (!act) {
      return { done: true, success: false, decencyDelta: 0, vibeDelta: 0, scoreBonus: 0, skillTag: '', secretFlag: null, remark: '', highlights: {} };
    }
    if (act.done) return act.result;

    var dt = clamp(Number(rawDt) || 0, 0, 0.05);
    var i;
    act.visualTime = (act.visualTime || 0) + dt;

    /* Climax / caught outro playback (Act 7 break-out & Act 2 clean caught auto-advance!) */
    if (act.outroTimer > 0 && act.pendingFinish) {
      act.outroTimer -= dt;
      if (act.actIndex === 1) {
        act.phoneRaise = 0;
        act.blushTimer = Math.max(0.1, act.blushTimer);
      } else if (act.actIndex === 6) {
        act.glassShake = Math.max(0, act.glassShake - dt * 4);
        for (i = 0; i < act.glassShards.length; i++) {
          var gs = act.glassShards[i];
          gs.x += gs.vx * dt;
          gs.y += gs.vy * dt;
          gs.vy += 620 * dt;
          gs.rot += gs.vrot * dt;
        }
        for (i = 0; i < act.poppedRivets.length; i++) {
          var rv = act.poppedRivets[i];
          rv.x += rv.vx * dt;
          rv.y += rv.vy * dt;
          rv.vy += 680 * dt;
          rv.rot += rv.vrot * dt;
        }
        for (i = 0; i < act.liquidDrops.length; i++) {
          var ld = act.liquidDrops[i];
          ld.x += ld.vx * dt;
          ld.y += ld.vy * dt;
          ld.vy += 580 * dt;
        }
        for (i = 0; i < act.frameSplinters.length; i++) {
          var sp = act.frameSplinters[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 640 * dt;
          sp.rot += sp.vrot * dt;
        }
      }
      if (act.outroTimer <= 0) {
        var pf = act.pendingFinish;
        act.pendingFinish = null;
        return finishAct(act, pf.success, pf.decencyDelta, pf.vibeDelta, pf.remark, pf.secretFlag, pf.highlights);
      }
      return NO_FINISH;
    }

    /* 600ms inter-act input isolation lock + 1.0s-1.45s opening timer freeze (clock & hazards stay frozen!) */
    if (act.inputLockTimer > 0) {
      act.inputLockTimer = Math.max(0, act.inputLockTimer - dt);
    }
    if (act.openingFreezeTimer > 0) {
      act.openingFreezeTimer = Math.max(0, act.openingFreezeTimer - dt);
      if (act.actIndex === 1) {
        act.chalkPhase += dt * 7;
        act.phoneRaise = 0;
      }
      return NO_FINISH;
    }
    if (act.ghostHintTimer > 0) {
      act.ghostHintTimer = Math.max(0, act.ghostHintTimer - dt * (act.hasPlayerActed ? 1.85 : 0.85));
    }

    act.elapsed += dt;

    if (act.actIndex === 0) {
      /* Act 1 */
      act.leftPad.pulse = Math.max(0, act.leftPad.pulse - dt * 5);
      act.rightPad.pulse = Math.max(0, act.rightPad.pulse - dt * 5);
      act.stepGainFlash = Math.max(0, (act.stepGainFlash || 0) - dt * 4);
      if (act.jumpBufferTimer > 0) act.jumpBufferTimer = Math.max(0, act.jumpBufferTimer - dt);
      if (act.stepBufferTimer > 0) {
        act.stepBufferTimer = Math.max(0, act.stepBufferTimer - dt);
        if (act.stepBufferTimer <= 0) act.stepBufferFoot = '';
      }
      if (act.tumbleTimer > 0) {
        act.tumbleTimer = Math.max(0, act.tumbleTimer - dt);
        act.tumbleAngle += dt * 11.5;
      } else {
        act.tumbleAngle *= Math.max(0, 1 - dt * 12);
      }
      if (act.jumpY > 0 || act.jumpVy !== 0) {
        act.jumpVy += 1120 * dt;
        act.jumpY -= act.jumpVy * dt;
        if (act.jumpY <= 0) {
          act.jumpY = 0;
          act.jumpVy = 0;
          pushEvent(act, 'spring', { sx: 1.18, sy: 0.84 });
          pushEvent(act, 'sfx', { name: 'land', volume: 0.65 });
        }
      }
      if (act.jumpBufferTimer > 0 && act.jumpY <= 2 && act.tumbleTimer <= 0) {
        triggerAct1Jump(act);
      } else if (act.stepBufferTimer > 0 && act.stepBufferFoot && act.jumpY <= 2 && act.tumbleTimer <= 0) {
        var bf = act.stepBufferFoot;
        act.stepBufferFoot = '';
        act.stepBufferTimer = 0;
        triggerAct1Step(act, bf);
      }

      var prevDist = act.dist;
      act.speed *= Math.max(0, 1 - dt * 1.42);
      act.dist = Math.min(act.goalDist, act.dist + act.speed * dt * 0.48);
      act.scrollX = act.dist * 10;
      act.gateProgress = clamp(act.elapsed / act.duration, 0, 1);

      for (i = 0; i < act.puddles.length; i++) {
        var pz = act.puddles[i];
        if (!act.hitPuddles[i] && prevDist <= pz + 2.4 && act.dist >= pz - 2.4) {
          act.hitPuddles[i] = true;
          if (act.jumpY < 20) {
            if (consumeShieldSave(act, 148, act.mascotY - 30, '🛡 凌空借力！体面保住！')) {
              act.clearedPuddles++;
              act.jumpVy = -260;
              act.speed = clamp(act.speed + 10, 26, 82);
              continue;
            }
            act.speed *= 0.45;
            act.tumbles++;
            act.tumbleTimer = 0.28;
            act.lastFoot = '';
            pushEvent(act, 'hitstop', { ms: 35 });
            pushEvent(act, 'popup', { x: 160, y: act.mascotY - 56, text: '溅一脸泥水！', style: 'burst', badgeColor: '#3A86FF', color: '#FFFFFF', fontSize: 17 });
            pushEvent(act, 'sfx', { name: 'splash', pitch: 0.9 });
            pushEvent(act, 'ring', { x: 112, y: act.mascotY + 38, color: '#3A86FF', startRadius: 8, endRadius: 50 });
            pushEvent(act, 'burst', { x: 112, y: act.mascotY + 34, count: 10, kind: 'dot', colors: ['#3A86FF', '#90E0EF', '#FFFFFF'] });
            pushEvent(act, 'shake', { amount: 0.3 });
          } else {
            act.clearedPuddles++;
            var jumpGap = pz - act.lastJumpDist;
            if (jumpGap >= -2 && jumpGap <= 7.2 * act.stuntWindowMult) {
              act.speed = clamp(act.speed + 20, 0, 88);
              emitStunt(act, 'water_glide', '凌波微步', 38, 75, 166, act.mascotY - 82);
              pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.2, ms: 110 });
              pushEvent(act, 'popup', { x: 174, y: act.mascotY - 86, text: '★ 凌波微步! +75', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 17, life: 0.85 });
            } else {
              act.speed = clamp(act.speed + 14, 0, 84);
              addSkill(act, 35, '跨坑加速!');
              emitFeverPulse(act, 18);
              pushEvent(act, 'sfx', { name: 'shine', pitch: 1.25, volume: 0.52 });
              pushEvent(act, 'popup', { x: 164, y: act.mascotY - 82, text: '完美跨坑! +35', style: 'pill', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 16 });
            }
          }
        }
      }

      if (act.dist >= act.goalDist) {
        var cleanRun = act.tumbles === 0;
        var allHurdles = cleanRun && act.clearedPuddles >= act.puddles.length;
        if (allHurdles) addSkill(act, 100, '跨栏战神!');
        return finishAct(
          act,
          true,
          cleanRun ? 12 : -4,
          cleanRun ? -4 : 12,
          cleanRun ? act.meta.winRemark : act.meta.tumbleWinRemark,
          null,
          { act1Tumbles: act.tumbles, act1Clean: cleanRun, act1AllHurdles: allHurdles }
        );
      }
      if (act.elapsed >= act.duration) {
        return finishAct(act, false, -10, -4, act.meta.failRemark, null, { act1Tumbles: act.tumbles });
      }
    } else if (act.actIndex === 1) {
      /* Act 2: Instant phone hide on release, green->yellow->red suspicion telegraph, clean auto-advance when caught */
      act.chalkPhase += dt * 10;
      act.blushTimer = Math.max(0, act.blushTimer - dt);
      act.lastDodgeTimer = Math.max(0, act.lastDodgeTimer - dt);
      act.lookGrace = Math.max(0, act.lookGrace - dt);
      if (act.holding) {
        act.phoneRaise = Math.min(1, act.phoneRaise + dt * 24);
      } else {
        act.phoneRaise = 0;
      }

      act.stateTimer -= dt;
      if (act.teacherState === 'writing') {
        var writeProg = clamp(1 - act.stateTimer / Math.max(0.1, act.writeDur || 2.0), 0, 1);
        act.suspicion = writeProg * 0.55;
        if (act.holding) {
          act.vibeMeter = Math.min(act.goalMeter, act.vibeMeter + dt * 30 * (1 + (act.speedMult - 1) * 0.25));
          act.feedScroll += dt * 150;
        }
        if (act.stateTimer <= 0) {
          act.teacherState = 'warn';
          act.stateTimer = act.warnWindow;
          act.suspicion = 0.55;
          act.dodgedThisWarn = false;
          act.wasHoldingBeforeWarn = !!act.holding;
          act.fakeWarnPending = act.tier >= 1 && Math.random() < 0.24;
          pushEvent(act, 'sfx', { name: 'warn', pitch: 1.25, volume: 0.7 });
          pushEvent(act, 'shake', { amount: 0.16 });
        }
      } else if (act.teacherState === 'warn') {
        var warnProg = clamp(1 - act.stateTimer / Math.max(0.1, act.warnWindow || 0.72), 0, 1);
        act.suspicion = 0.55 + warnProg * 0.45;
        if (act.holding) {
          act.vibeMeter = Math.min(act.goalMeter, act.vibeMeter + dt * 15);
          act.feedScroll += dt * 180;
        }
        if (act.stateTimer <= 0) {
          if (act.fakeWarnPending) {
            act.fakeWarnPending = false;
            act.teacherState = 'writing';
            act.writeDur = 0.85 / (1 + (act.speedMult - 1) * 0.25);
            act.stateTimer = act.writeDur;
            act.suspicion = 0;
            pushEvent(act, 'popup', { x: 292, y: 196, text: '虚晃一枪!', style: 'speech', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 15 });
          } else {
            act.teacherState = 'look';
            act.stateTimer = act.lookDur || (1.05 / (1 + (act.speedMult - 1) * 0.25));
            act.suspicion = 1.0;
            act.lookGrace = 0.10;
            pushEvent(act, 'sfx', { name: 'turn_glare', volume: 0.65 });
          }
        }
      } else {
        act.suspicion = 1.0;
        if (act.holding && act.lookGrace <= 0 && act.blushTimer <= 0) {
          if (consumeShieldSave(act, 210, 390, '🛡 举手问个题！丝血圆场！')) {
            act.blushTimer = 0.55;
            act.holding = false;
            act.dragging = false;
            act.phoneRaise = 0;
            act.vibeMeter = Math.min(act.goalMeter, act.vibeMeter + 6);
          } else {
            act.caughtCount++;
            act.blushTimer = 0.75;
            act.holding = false;
            act.dragging = false;
            act.phoneRaise = 0;
            pushEvent(act, 'hitstop', { ms: 50 });
            pushEvent(act, 'flash', { color: '#FF3D5A', alpha: 0.26, ms: 130 });
            pushEvent(act, 'sfx', { name: 'fail', pitch: 1.0 });
            pushEvent(act, 'shake', { amount: 0.55 });
            pushEvent(act, 'popup', { x: 210, y: 382, text: '被抓包！社死！', style: 'burst', badgeColor: '#FF3D5A', color: '#FFFFFF', fontSize: 20 });
            /* Cleanly play brief caught punch then auto-advance straight to Verdict (zero dead time / hang!) */
            act.outroTimer = 0.55;
            act.pendingFinish = {
              success: false,
              decencyDelta: -12,
              vibeDelta: 4,
              remark: act.meta.failRemark,
              secretFlag: null,
              highlights: { act2Caught: act.caughtCount, act2Dodges: act.dodges }
            };
            return NO_FINISH;
          }
        }
        if (act.stateTimer <= 0) {
          act.teacherState = 'writing';
          act.writeDur = (1.6 + Math.random() * 0.95) / (1 + (act.speedMult - 1) * 0.35);
          act.stateTimer = act.writeDur;
          act.suspicion = 0;
        }
      }

      if (act.vibeMeter >= act.goalMeter) {
        return finishAct(
          act,
          true,
          act.caughtCount === 0 ? 6 : -6,
          14,
          act.meta.winRemark,
          null,
          { act2Caught: act.caughtCount, act2Dodges: act.dodges, act2Full: true }
        );
      }

      if (act.elapsed >= act.duration) {
        if (act.vibeMeter >= 60 && act.caughtCount < act.maxCaught) {
          var stealthStyle = act.caughtCount === 0 && act.vibeMeter < 78;
          return finishAct(
            act,
            true,
            stealthStyle ? 12 : (act.caughtCount === 0 ? 6 : -4),
            stealthStyle ? -2 : 12,
            act.meta.winRemark,
            null,
            { act2Caught: act.caughtCount, act2Dodges: act.dodges }
          );
        }
        if (act.caughtCount === 0) {
          return finishAct(
            act,
            false,
            10,
            -14,
            act.meta.timidFailRemark || '装得太乖了！一节课愣是没刷够热梗！',
            null,
            { act2Timid: true }
          );
        }
        return finishAct(act, false, -10, -4, act.meta.failRemark, null, { act2Caught: act.caughtCount });
      }
    } else if (act.actIndex === 2) {
      /* Act 3: Charged Pierce Double-Kill + Payload Fire Buffer + True Keyboard Hold-Charge */
      if (act.aimLeft) act.aimAngle = clamp(act.aimAngle - 1.95 * dt, -Math.PI * 0.85, -Math.PI * 0.15);
      if (act.aimRight) act.aimAngle = clamp(act.aimAngle + 1.95 * dt, -Math.PI * 0.85, -Math.PI * 0.15);
      if (act.kbCharging) {
        act.kbChargeTime = Math.min(0.55, act.kbChargeTime + dt);
        var kbRatio = clamp(act.kbChargeTime / 0.42, 0.2, 1.0);
        act.pullX = act.anchorX - Math.cos(act.aimAngle) * act.maxPull * kbRatio;
        act.pullY = Math.max(act.anchorY - 10, act.anchorY - Math.sin(act.aimAngle) * act.maxPull * kbRatio);
        var kTier = kbRatio >= 0.85 ? 3 : (kbRatio >= 0.65 ? 2 : (kbRatio >= 0.4 ? 1 : 0));
        if (kTier > act.lastCreakTier) {
          act.lastCreakTier = kTier;
          pushEvent(act, 'sfx', { name: 'creak', pitch: 0.9 + kTier * 0.16, volume: 0.5 });
        }
      }
      if (act.fireBufferTimer > 0) {
        act.fireBufferTimer = Math.max(0, act.fireBufferTimer - dt);
        if (!act.projectile && act.bufferedShot) {
          var bs = act.bufferedShot;
          act.bufferedShot = null;
          act.fireBufferTimer = 0;
          fireAct3Slingshot(act, bs.vx, bs.vy, bs.isCharged);
        } else if (act.fireBufferTimer <= 0) {
          act.bufferedShot = null;
        }
      }

      for (i = 0; i < act.bubbles.length; i++) {
        var b = act.bubbles[i];
        if (!b.alive) {
          b.popAnim = Math.min(1, b.popAnim + dt * 4);
          continue;
        }
        b.phase += dt * (1.7 + (i % 2) * 0.45) * act.speedMult;
        b.x = clamp(b.baseX + Math.sin(b.phase) * b.amp, 58, 362);
        b.y = b.baseY + Math.cos(b.phase * 1.3) * 8;
      }

      for (i = act.shards.length - 1; i >= 0; i--) {
        var sh = act.shards[i];
        sh.life += dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 420 * dt;
        if (sh.life > 0.55) act.shards.splice(i, 1);
      }

      if (act.projectile) {
        var pr = act.projectile;
        pr.life += dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.vy += 380 * dt;
        pr.rot += dt * 7;

        var shouldStop = false;
        var hitWords = Data && Data.MEME_HIT_WORDS ? Data.MEME_HIT_WORDS : ['怼翻!'];
        for (i = 0; i < act.bubbles.length; i++) {
          var bb = act.bubbles[i];
          if (!bb.alive) continue;
          if (Math.hypot(pr.x - bb.x, pr.y - bb.y) <= bb.r + pr.r) {
            bb.alive = false;
            act.hits++;
            act.combo++;
            pr.hitsThisShot++;

            if (pr.hitsThisShot >= 2) {
              act.doubleKills++;
              act.directHitStreak++;
              emitStunt(act, 'double_kill', '一箭双杀', 55, 120, bb.x, bb.y - 20);
              pushEvent(act, 'hitstop', { ms: 65 });
              pushEvent(act, 'flash', { color: '#FFD93D', alpha: 0.28, ms: 140 });
              pushEvent(act, 'shake', { amount: 0.6 });
              pushEvent(act, 'popup', { x: bb.x, y: bb.y - 20, text: '★ 一箭双杀! +120', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 19, life: 0.9 });
            } else {
              act.directHitStreak++;
              if (act.directHitStreak >= 2 && act.directHitStreak % 2 === 0) {
                emitStunt(act, 'rapid_roast', '连珠嘴炮', 28, 45, bb.x, bb.y - 24);
                pushEvent(act, 'popup', { x: bb.x, y: bb.y - 18, text: '★ 连珠嘴炮! +45', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 18 });
              } else {
                emitFeverPulse(act, 14);
                pushEvent(act, 'hitstop', { ms: 42 });
                pushEvent(act, 'shake', { amount: 0.42 });
                pushEvent(act, 'sfx', { name: 'crack', combo: act.combo * 2 });
                pushEvent(act, 'popup', { x: bb.x, y: bb.y - 16, text: hitWords[(act.hits - 1) % hitWords.length], style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 19 });
              }
            }
            pushEvent(act, 'ring', { x: bb.x, y: bb.y, color: bb.color, startRadius: 12, endRadius: 72 });
            pushEvent(act, 'burst', { x: bb.x, y: bb.y, count: 16, kind: 'star', colors: [bb.color, '#FFD93D', '#FFFFFF'] });
            for (var s = 0; s < 6; s++) {
              var a0 = (s / 6) * Math.PI * 2;
              act.shards.push({
                x: bb.x,
                y: bb.y,
                vx: Math.cos(a0) * 180,
                vy: Math.sin(a0) * 180 - 60,
                color: bb.color,
                life: 0
              });
            }

            if (pr.pierceLeft > 0) {
              pr.pierceLeft--;
              pr.vx *= 0.84;
              pr.vy *= 0.84;
            } else {
              shouldStop = true;
              break;
            }
          }
        }
        if (shouldStop || pr.y < -40 || pr.y > LOGICAL_H + 40 || pr.x < -40 || pr.x > LOGICAL_W + 40 || pr.life > 1.8) {
          if (pr.hitsThisShot === 0) act.directHitStreak = 0;
          act.projectile = null;
        }
      }

      if (act.hits >= act.goalHits) {
        var wildWin = act.doubleKills > 0 || act.hits >= 5;
        return finishAct(
          act,
          true,
          wildWin ? -6 : 4,
          wildWin ? 16 : 6,
          act.meta.winRemark,
          null,
          { act3Hits: act.hits, act3DoubleKills: act.doubleKills }
        );
      }
      if (act.elapsed >= act.duration) {
        return finishAct(act, false, 4, -10, act.meta.failRemark, null, { act3Hits: act.hits });
      }
    } else if (act.actIndex === 3) {
      /* Act 4: 2-substep spring tray + Rage Frenzy */
      if (act.keyLeft) act.trayTargetX -= 360 * dt;
      if (act.keyRight) act.trayTargetX += 360 * dt;
      act.trayTargetX = clamp(act.trayTargetX, 60, 360);

      var prevTx = act.trayX;
      var tSub = dt > 0.025 ? 2 : 1;
      var tH = dt / tSub;
      for (var ts = 0; ts < tSub; ts++) {
        var ax = (act.trayTargetX - act.trayX) * 520 - act.trayVx * 32;
        act.trayVx += ax * tH;
        act.trayX = clamp(act.trayX + act.trayVx * tH, 58, 362);
      }
      act.trayTilt = clamp((act.trayX - prevTx) * 0.032, -0.24, 0.24);
      act.trayDip *= Math.max(0, 1 - dt * 12);
      act.trayScaleX += (1 - act.trayScaleX) * Math.min(1, dt * 14);
      act.trayScaleY += (1 - act.trayScaleY) * Math.min(1, dt * 14);

      act.rageTimer = Math.max(0, act.rageTimer - dt);
      var ladleSpd = (145 + act.tier * 20) * act.speedMult * (act.rageTimer > 0 ? 1.38 : 1.0);
      act.ladleJitter = Math.sin(act.elapsed * 38) * (act.rageTimer > 0 ? 14 : 9);
      act.ladleX += act.ladleDir * ladleSpd * dt;
      if (act.ladleX > 348) { act.ladleX = 348; act.ladleDir = -1; }
      if (act.ladleX < 72) { act.ladleX = 72; act.ladleDir = 1; }

      act.spawnTimer -= dt;
      if (act.spawnTimer <= 0) {
        spawnAct4Item(act);
        var paceNormal = Math.min(0.56, Math.max(0.24, (act.duration - 1.25) / 14.5));
        act.spawnTimer = act.rageTimer > 0 ? Math.max(0.2, paceNormal * 0.58) : paceNormal;
      }

      for (i = act.items.length - 1; i >= 0; i--) {
        var it = act.items[i];
        it.x += it.vx * dt;
        if (it.x < 38) { it.x = 38; it.vx = Math.abs(it.vx); }
        else if (it.x > 382) { it.x = 382; it.vx = -Math.abs(it.vx); }
        it.y += it.vy * dt;
        it.rot += it.vrot * dt;

        var hitHalfW = it.isBomb ? act.trayW * 0.44 : act.trayW * 0.58;
        var hitDy = it.isBomb ? 19 : 24;
        if (Math.abs(it.y - (act.trayY - 10)) <= hitDy && Math.abs(it.x - act.trayX) <= hitHalfW) {
          act.items.splice(i, 1);
          act.trayDip = 10;
          act.trayScaleX = 1.18;
          act.trayScaleY = 0.84;
          if (it.isBomb) {
            if (consumeShieldSave(act, act.trayX, act.trayY - 24, '🛡 甩给邻桌！青椒退散！')) {
              continue;
            }
            act.caughtBomb++;
            act.meatStreak = 0;
            pushEvent(act, 'hitstop', { ms: 40 });
            pushEvent(act, 'sfx', { name: 'fail', pitch: 1.15, volume: 0.65 });
            pushEvent(act, 'shake', { amount: 0.48 });
            pushEvent(act, 'ring', { x: act.trayX, y: act.trayY - 14, color: '#2ED8A3', startRadius: 8, endRadius: 56 });
            pushEvent(act, 'popup', { x: act.trayX, y: act.trayY - 42, text: it.kind === 'pepper' ? '青椒暴击!' : '香菜突袭!', style: 'burst', badgeColor: '#2ED8A3', color: '#1D1D2C', fontSize: 17 });
            if (act.caughtBomb >= act.maxBomb) {
              return finishAct(act, false, -10, -4, act.meta.failRemark, null, { act4Meat: act.caughtMeat, act4Bombs: act.caughtBomb });
            }
          } else {
            act.caughtMeat += (it.meatValue || 1);
            act.meatStreak++;
            if (it.kind === 'knuckle') {
              emitStunt(act, 'golden_knuckle', '大肘子暴击', 45, 70, act.trayX, act.trayY - 36);
            } else if (act.meatStreak === 4 || act.meatStreak === 7) {
              emitStunt(act, 'meat_streak', '满汉连击', 32, 50, act.trayX, act.trayY - 36);
            } else {
              emitFeverPulse(act, 10);
            }
            if (act.stackedMeats.length < 8) {
              act.stackedMeats.push({ kind: it.kind, ox: (Math.random() - 0.5) * 62, oy: -12 - Math.min(act.stackedMeats.length, 4) * 3 });
            }
            pushEvent(act, 'sfx', { name: 'metal', combo: act.caughtMeat });
            pushEvent(act, 'sfx', { name: 'sizzle', pitch: 1.0 + act.caughtMeat * 0.06, volume: 0.45 });
            pushEvent(act, 'burst', { x: act.trayX, y: act.trayY - 14, count: it.kind === 'knuckle' ? 18 : 10, kind: it.kind === 'knuckle' ? 'star' : 'spark', colors: ['#FFD93D', '#FF7B54', '#FFFFFF'] });
            var meatTxt = it.kind === 'knuckle' ? '+豪华大肘子 x2!' : (it.kind === 'pork' ? '+红烧肉!' : '+大鸡腿!');
            pushEvent(act, 'popup', {
              x: act.trayX,
              y: act.trayY - 42,
              text: meatTxt,
              style: it.kind === 'knuckle' ? 'burst' : 'pill',
              badgeColor: '#FFD93D',
              color: '#1D1D2C',
              fontSize: it.kind === 'knuckle' ? 18 : 16
            });

            if (!act.rageUsed && (act.meatStreak >= 3 || act.caughtMeat >= 4)) {
              act.rageUsed = true;
              act.rageTimer = 3.4;
              pushEvent(act, 'hitstop', { ms: 42 });
              pushEvent(act, 'shake', { amount: 0.36 });
              pushEvent(act, 'popup', { x: 210, y: 282, text: '阿姨破防狂加勺！', style: 'burst', badgeColor: '#FF5A5F', color: '#FFFFFF', fontSize: 20 });
              pushEvent(act, 'sfx', { name: 'rage_clang' });
            }
          }
          continue;
        }
        if (it.y > LOGICAL_H + 40) act.items.splice(i, 1);
      }

      if (act.caughtMeat >= act.goalMeat) {
        var flawless = act.caughtBomb === 0;
        if (flawless) addSkill(act, 60, '零香菜满肉!');
        return finishAct(
          act,
          true,
          flawless ? 12 : -2,
          flawless ? 2 : 10,
          act.meta.winRemark,
          null,
          { act4Meat: act.caughtMeat, act4NoBomb: flawless, act4Bombs: act.caughtBomb }
        );
      }
      if (act.elapsed >= act.duration) {
        return finishAct(act, false, -8, -4, act.meta.failRemark, null, { act4Meat: act.caughtMeat, act4Bombs: act.caughtBomb });
      }
    } else if (act.actIndex === 4) {
      /* Act 5: Sub-stepping + Real paddleVx Magnus Curve Spin + Paddle Squash */
      if (act.keyLeft) act.paddleTargetX -= 370 * dt;
      if (act.keyRight) act.paddleTargetX += 370 * dt;
      act.paddleTargetX = clamp(act.paddleTargetX, 62, 358);
      var prevPx = act.paddleX;
      act.paddleX += (act.paddleTargetX - act.paddleX) * Math.min(1, dt * 24);
      act.paddleVx = (act.paddleX - prevPx) / Math.max(0.001, dt);
      if (Math.abs(act.paddleVx) >= Math.abs(act.paddleSwipeVel)) {
        act.paddleSwipeVel = act.paddleVx;
      } else {
        act.paddleSwipeVel *= Math.max(0, 1 - dt * 12.5);
      }
      act.paddleDip *= Math.max(0, 1 - dt * 13);
      act.paddleScaleX += (1 - act.paddleScaleX) * Math.min(1, dt * 15);
      act.paddleScaleY += (1 - act.paddleScaleY) * Math.min(1, dt * 15);
      if (act.coffeeBumper) {
        act.coffeeBumper.phase += dt * (1.6 + act.tier * 0.25);
        act.coffeeBumper.x = 210 + Math.sin(act.coffeeBumper.phase) * 68;
        act.coffeeBumper.hitFlash = Math.max(0, act.coffeeBumper.hitFlash - dt * 5);
      }

      for (i = 0; i < act.teammates.length; i++) {
        var tm = act.teammates[i];
        tm.phase += dt * (1.4 + act.tier * 0.35);
        /* Safe non-overlapping horizontal lane amplitude (14px) */
        tm.x = clamp(tm.baseX + Math.sin(tm.phase) * 14, 62, 358);
        tm.dizzyTimer = Math.max(0, tm.dizzyTimer - dt);
      }

      var stepSpeed = Math.hypot(act.ballVx, act.ballVy);
      var subSteps = Math.max(1, Math.min(6, Math.ceil((stepSpeed * dt) / 11)));
      var subDt = dt / subSteps;

      for (var ss = 0; ss < subSteps; ss++) {
        var prevBallY = act.ballY;
        if (act.ballSpin !== 0 && act.ballVy < 0) {
          act.ballVx = clamp(act.ballVx + act.ballSpin * 420 * subDt, -380, 380);
        }
        act.ballX += act.ballVx * subDt;
        act.ballY += act.ballVy * subDt;
        act.ballRot += (act.ballSpin !== 0 ? act.ballSpin * 18 : 4) * subDt;

        if (act.ballX < 44) { act.ballX = 44; act.ballVx = Math.abs(act.ballVx); act.ballSpin *= -0.5; pushEvent(act, 'sfx', { name: 'hit', pitch: 1.1, volume: 0.4 }); }
        if (act.ballX > 376) { act.ballX = 376; act.ballVx = -Math.abs(act.ballVx); act.ballSpin *= -0.5; pushEvent(act, 'sfx', { name: 'hit', pitch: 1.1, volume: 0.4 }); }
        if (act.ballY < 162) { act.ballY = 162; act.ballVy = Math.abs(act.ballVy); act.ballSpin = 0; pushEvent(act, 'sfx', { name: 'hit', pitch: 1.25, volume: 0.35 }); }

        var paddleTop = act.paddleY - 16;
        if (
          act.ballVy > 0 &&
          prevBallY <= paddleTop + 14 &&
          act.ballY >= paddleTop - 10 &&
          act.ballY <= act.paddleY + 20 &&
          Math.abs(act.ballX - act.paddleX) <= act.paddleW * 0.58 + act.ballR * 0.4
        ) {
          var off = clamp((act.ballX - act.paddleX) / (act.paddleW * 0.5), -1, 1);
          var spd = clamp(Math.hypot(act.ballVx, act.ballVy) * 1.07, 300, 540 * act.speedMult);
          act.ballVx = clamp(off * 310, -320, 320);
          act.ballVy = -Math.max(195, Math.sqrt(Math.max(38000, spd * spd - act.ballVx * act.ballVx)));
          act.ballY = paddleTop - 10;
          act.paddleDip = 9;
          act.paddleScaleX = 1.16;
          act.paddleScaleY = 0.84;
          act.rallyCount++;
          act.lastBumperHit = false;

          if (Math.abs(act.paddleSwipeVel) >= 180) {
            act.ballSpin = clamp(act.paddleSwipeVel / 460, -1, 1);
            addSkill(act, 40, '旋球甩锅!');
            pushEvent(act, 'popup', { x: act.ballX, y: paddleTop - 28, text: '旋球甩锅! +40', style: 'pill', badgeColor: '#9B5DE5', color: '#FFFFFF', fontSize: 15 });
          } else {
            act.ballSpin = 0;
          }

          pushEvent(act, 'sfx', { name: 'pong', combo: act.rallyCount });
          pushEvent(act, 'ring', { x: act.ballX, y: paddleTop, color: act.ballSpin ? '#9B5DE5' : '#2ED8A3', startRadius: 8, endRadius: 44 });
          pushEvent(act, 'burst', { x: act.ballX, y: paddleTop, count: 9, kind: 'spark', colors: act.ballSpin ? ['#9B5DE5', '#FFD93D'] : ['#FF5CA8', '#FFD93D'] });
        }

        /* Endless tier>=1 Iced Americano coffee bumper deflection */
        if (act.coffeeBumper) {
          var cb = act.coffeeBumper;
          var cbdx = act.ballX - cb.x;
          var cbdy = act.ballY - cb.y;
          var cbd = Math.hypot(cbdx, cbdy);
          var minDist = cb.r + act.ballR;
          if (cbd < minDist && cbd > 0.01) {
            var nx = cbdx / cbd;
            var ny = cbdy / cbd;
            act.ballX = cb.x + nx * (minDist + 2);
            act.ballY = cb.y + ny * (minDist + 2);
            var dot = act.ballVx * nx + act.ballVy * ny;
            if (dot < 0) {
              act.ballVx = clamp((act.ballVx - 2 * dot * nx) * 1.06, -340, 340);
              var rVy = (act.ballVy - 2 * dot * ny) * 1.06;
              act.ballVy = (rVy >= 0 ? 1 : -1) * Math.max(195, Math.abs(rVy));
            }
            act.ballSpin = clamp(nx * 0.65, -0.8, 0.8);
            act.lastBumperHit = true;
            cb.hitFlash = 1;
            pushEvent(act, 'sfx', { name: 'splash', pitch: 1.3, volume: 0.48 });
            pushEvent(act, 'ring', { x: cb.x, y: cb.y, color: '#8D5B4C', startRadius: 10, endRadius: 48 });
            pushEvent(act, 'burst', { x: cb.x, y: cb.y, count: 8, kind: 'dot', colors: ['#6F4E37', '#D7B98E', '#FFFFFF'] });
          }
        }

        for (i = 0; i < act.teammates.length; i++) {
          var t = act.teammates[i];
          if (Math.hypot(act.ballX - t.x, act.ballY - t.y) <= t.r + act.ballR && t.dizzyTimer <= 0.12) {
            t.dizzyTimer = 0.65;
            t.hits++;
            act.hits++;
            act.ballTask = t.task;
            var wasSpin = Math.abs(act.ballSpin) >= 0.35;
            var wasCoffee = !!act.lastBumperHit;
            act.ballSpin = 0;
            act.lastBumperHit = false;
            var curSpd = clamp(Math.hypot(act.ballVx, act.ballVy), 300, 540 * act.speedMult);
            act.ballVx = clamp(act.ballVx + (act.ballX - t.x) * 2.2, -310, 310);
            act.ballVy = Math.max(195, Math.sqrt(Math.max(38000, curSpd * curSpd - act.ballVx * act.ballVx)));
            pushEvent(act, 'hitstop', { ms: (wasSpin || wasCoffee) ? 52 : 38 });
            pushEvent(act, 'shake', { amount: (wasSpin || wasCoffee) ? 0.48 : 0.36 });
            pushEvent(act, 'sfx', { name: 'wok_bonk', combo: act.hits * 2 });
            pushEvent(act, 'ring', { x: t.x, y: t.y, color: t.color, startRadius: 12, endRadius: 64 });
            if (wasCoffee) {
              emitStunt(act, 'coffee_bank', '咖啡折射球', 42, 70, t.x, t.y + 40);
              pushEvent(act, 'popup', { x: t.x, y: t.y + 52, text: '★ 咖啡折射球! +70', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 16 });
            } else if (wasSpin) {
              act.spinHits++;
              emitStunt(act, 'banana_blame', '香蕉球绝杀', 42, 80, t.x, t.y + 40);
              pushEvent(act, 'popup', { x: t.x, y: t.y + 52, text: '★ 香蕉球绝杀! +80', style: 'burst', badgeColor: '#FFD93D', color: '#1D1D2C', fontSize: 16 });
            } else {
              emitFeverPulse(act, 16);
              pushEvent(act, 'popup', { x: t.x, y: t.y + 52, text: '哎哟！锅给你！', style: 'speech', badgeColor: '#FFFFFF', color: '#1D1D2C', fontSize: 15 });
            }
            pushEvent(act, 'burst', { x: t.x, y: t.y, count: 14, kind: wasSpin ? 'star' : 'rect', colors: [t.color, '#FFD93D', '#FFFFFF'] });
            break;
          }
        }
      }

      act.trail[act.trailHead].x = act.ballX;
      act.trail[act.trailHead].y = act.ballY;
      act.trail[act.trailHead].spin = Math.abs(act.ballSpin) >= 0.35;
      act.trail[act.trailHead].active = true;
      act.trailHead = (act.trailHead + 1) % act.trail.length;

      if (act.ballY > 622) {
        if (consumeShieldSave(act, act.ballX, 556, '🛡 群里发表情包！强行续锅！')) {
          act.ballSpin = 0;
          act.ballY = 540;
          act.ballVx = (act.ballX < 210 ? 1 : -1) * 180 * act.speedMult;
          act.ballVy = -310 * act.speedMult;
        } else {
          act.misses++;
          act.ballSpin = 0;
          act.ballX = 210;
          act.ballY = 360;
          act.ballVx = (Math.random() < 0.5 ? -1 : 1) * 175 * act.speedMult;
          act.ballVy = -275 * act.speedMult;
          pushEvent(act, 'sfx', { name: 'fail', pitch: 0.9, volume: 0.55 });
          pushEvent(act, 'shake', { amount: 0.32 });
          pushEvent(act, 'popup', { x: 210, y: 518, text: '漏接背锅！', style: 'burst', badgeColor: '#FF3D5A', color: '#FFFFFF', fontSize: 18 });
          if (act.misses >= act.maxMisses) {
            return finishAct(act, false, -10, -4, act.meta.failRemark, null, { act5Hits: act.hits, act5Rally: act.rallyCount });
          }
        }
      }

      if (act.hits >= act.goalHits) {
        var allThree = act.teammates[0].hits > 0 && act.teammates[1].hits > 0 && act.teammates[2].hits > 0;
        if (allThree) addSkill(act, 60, '雨露均沾!');
        var spinStyle = act.spinHits > 0;
        return finishAct(
          act,
          true,
          spinStyle ? 2 : 10,
          spinStyle ? 12 : 2,
          act.meta.winRemark,
          null,
          { act5Hits: act.hits, act5Rally: act.rallyCount, act5SpinHits: act.spinHits }
        );
      }
      if (act.elapsed >= act.duration) {
        return finishAct(act, false, -8, -4, act.meta.failRemark, null, { act5Hits: act.hits, act5Rally: act.rallyCount });
      }
    } else if (act.actIndex === 5) {
      /* Act 6: Smooth spring-back + throttled 1-slot keyboard tug buffer */
      if (act.keyTugBufferTimer > 0) {
        act.keyTugBufferTimer = Math.max(0, act.keyTugBufferTimer - dt);
        if (act.elapsed - act.lastKeyTugAt >= 0.11) {
          act.keyTugBufferTimer = 0;
          performAct6KeyTug(act);
        }
      }
      for (i = 0; i < act.stickers.length; i++) {
        var st = act.stickers[i];
        if (!st.peeled && st !== act.activeSticker && (Math.abs(st.dx) > 0.2 || Math.abs(st.dy) > 0.2)) {
          var decay = Math.max(0, 1 - dt * 10);
          if (act.elapsed - act.lastKeyTugAt > 0.85) {
            st.dx *= decay;
            st.dy *= decay;
            st.peelRatio *= decay;
          }
        }
      }
      for (i = act.flyingStickers.length - 1; i >= 0; i--) {
        var fs = act.flyingStickers[i];
        fs.life += dt;
        fs.x += fs.vx * dt;
        fs.y += fs.vy * dt;
        fs.vy += 680 * dt;
        fs.rot += fs.vrot * dt;
        if (fs.life > 1.2) act.flyingStickers.splice(i, 1);
      }

      if (act.peeledCount >= act.goalPeel) {
        return finishAct(act, true, -10, 14, act.meta.winRemark, null, { act6Peeled: act.peeledCount });
      }
      if (act.elapsed >= act.duration) {
        return finishAct(act, false, 14, -14, act.meta.failRemark, null, { act6Peeled: act.peeledCount });
      }
    } else if (act.actIndex === 6) {
      /* Act 7 */
      act.hintPulse += dt * 4.4;
      act.submitBtn.shake = Math.max(0, act.submitBtn.shake - dt * 4);
      act.glassShake = Math.max(0, act.glassShake - dt * 5);
      act.mockTimer = Math.max(0, act.mockTimer - dt);
      if (act.dragTarget !== 'clock' && act.keyClockLift === 0) {
        act.clockSeconds = Math.max(0, Math.ceil(act.duration - act.elapsed));
      }
      if (!act.idleNudgeShown && act.elapsed >= 5.8 && act.smashCount === 0 && act.barStretch === 0 && act.mockTimer <= 0) {
        act.idleNudgeShown = true;
        act.mockText = '咦？提交键以外的东西好像都能动…';
        act.mockTimer = 2.4;
      }
      if (act.elapsed >= act.duration) {
        act.solution = 'timeout';
        return finishAct(act, false, -6, -8, act.meta.failRemark, null, { act7Solution: 'timeout' });
      }
    } else if (act.actIndex === 7) {
      /* Act 8 */
      act.bubblePulse = Math.max(0, act.bubblePulse - dt * 6);
      act.biteFlash = Math.max(0, act.biteFlash - dt * 4);
      if (act.burstDone) {
        act.celebrateTimer -= dt;
        for (i = 0; i < act.demons.length; i++) {
          var dm = act.demons[i];
          dm.x += dm.vx * dt;
          dm.y += dm.vy * dt;
          dm.rot += dt * 9;
        }
        if (act.celebrateTimer <= 0) {
          return finishAct(act, true, 8, 10, act.meta.winRemark, null, { act8Taps: act.taps, act8NoBite: !act.everBitten });
        }
      } else {
        var progress = clamp(act.elapsed / act.duration, 0, 1);
        act.squeeze = progress;
        if (act.tier >= 1 && act.demons.length > 0) {
          act.targetSwitchTimer -= dt;
          if (act.targetSwitchTimer <= 0) {
            act.targetSwitchTimer = 1.9;
            act.activeTargetIdx = (act.activeTargetIdx + 1) % act.demons.length;
          }
        }
        var bitingCount = 0;
        for (i = 0; i < act.demons.length; i++) {
          var d = act.demons[i];
          d.push = Math.max(0, d.push - dt * (i === act.activeTargetIdx ? 0.62 : 0.45));
          var lungeBoost = (act.tier >= 1 && i === act.activeTargetIdx) ? 0.08 : 0;
          var approach = clamp(progress * 0.94 + lungeBoost - d.push * 0.34, 0, 0.94);
          d.x = d.startX + (act.bubbleX - d.startX) * approach;
          d.y = d.startY + (act.bubbleY - d.startY) * approach;
          d.biting = approach >= 0.8;
          if (d.biting) {
            bitingCount++;
            act.everBitten = true;
          }
        }
        var leakRate = (5.2 + progress * 7.5 + Math.min(act.tier, 3) * 1.6) * (1 + (act.speedMult - 1) * 0.25);
        if (bitingCount > 0) {
          leakRate += Math.min(15.0, bitingCount * 5.0);
          act.biteFlash = 0.65;
          if (act.elapsed - act.lastLeakSfx >= 0.26) {
            act.lastLeakSfx = act.elapsed;
            pushEvent(act, 'sfx', { name: 'air_leak', volume: 0.55 });
          }
        }
        act.inflation = Math.max(2, act.inflation - leakRate * dt);
        if (act.elapsed >= act.duration) {
          return finishAct(act, false, -8, -8, act.meta.failRemark, null, { act8Taps: act.taps });
        }
      }
    }

    return NO_FINISH;
  }

  function resolveEnding(decency, vibe) {
    var endings = Data ? Data.ENDINGS : [];
    var find = function (id) {
      for (var i = 0; i < endings.length; i++) {
        if (endings[i].id === id) return endings[i];
      }
      return { id: id, title: id, shortTitle: id, desc: '', stamp: '', stampLines: [id.slice(0, 2), id.slice(2, 4)], badge: '', accent: '#FFD93D', bg: '#FFF8DC' };
    };
    var d = Number(decency) || 0;
    var v = Number(vibe) || 0;
    if (d >= 60 && v >= 60) return find('relaxed_god');
    if (d < 60 && v >= 60) return find('meme_master');
    if (d >= 60 && v < 60) return find('npc_oscar');
    return find('hotpot_escape');
  }

  var api = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    createActState: createActState,
    stepAct: stepAct,
    onActPointerDown: onActPointerDown,
    onActPointerMove: onActPointerMove,
    onActPointerUp: onActPointerUp,
    onActPointerCancel: onActPointerCancel,
    onActKey: onActKey,
    computeAct3Aim: computeAct3Aim,
    drainEvents: drainEvents,
    resolveEnding: resolveEnding
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.VibeActs = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

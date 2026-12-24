(function (global) {
  'use strict';

  var NS = global.SereneStep = global.SereneStep || {};
  var DR = NS.DR;
  var DC = NS.DC;

  var MAX_PARTICLES = 80;
  var MAX_CALLOUTS = 14;
  var MAX_SPINOFFS = 16;
  var MAX_SPEED_PADS = 4;
  var MULT_TIERS = [1, 2, 4, 6, 8];

  var GOLDEN_WINDOW = 1.25; // Guaranteed >= 1.2s high-contrast golden dodge window
  var ORANGE_WINDOW = 0.55; // Orange pre-warning phase before gold
  var EARLY_GRAZE_GRACE = 0.08; // 80ms early forgiveness
  var LATE_COYOTE_WINDOW = 0.10; // 100ms late coyote dodge window
  var GRACE_DURATION = 1.20; // 1.2s wave-start & resume grace period
  var HIT_INVULN_DURATION = 1.35; // Brief hit invulnerability frames
  var TEA_BAIT_VISUAL_DUR = 2.20; // Visible tea-bait effect radius ring duration
  var REFLECTOR_FLIP_COOLDOWN = 0.14; // Prevents rapid-click accidental double-flip
  var INPUT_BUFFER_SEC = 0.12; // 120ms input buffer
  var DOMINO_STAGGER = 0.038; // 38ms domino handoff
  var IRON_CRACK_TELEGRAPH = 0.045; // 45ms terrified crack before shatter
  var SERENE_DURATION = 5.0;
  var SPEED_PAD_LIFE = 4.5;
  var FIRST_RUN_BENCHMARK = 1200;

  function computeChargePhase(ent) {
    if (!ent || !ent.alive || ent.chargeState !== 'CHARGING') return 'NONE';
    if (ent.chargeTime <= GOLDEN_WINDOW) return 'GOLD';
    if (ent.chargeTime <= GOLDEN_WINDOW + ORANGE_WINDOW) return 'ORANGE';
    return 'RED';
  }

  function getInkStampForChain(chain) {
    if (chain >= 12) return '功德圆满';
    if (chain >= 9) return '清净了！';
    if (chain >= 6) return '退一步海阔天空';
    if (chain >= 4) return '情绪稳定';
    return '心平气和';
  }

  // Composite ticket rating combining Score + MaxChain + Wave reached
  function getCompositeInkStamp(score, maxChain, wave) {
    var merit = Math.floor((score || 0) / 450) + Math.floor((maxChain || 0) * 0.9) + Math.max(0, (wave || 1) - 1) * 2;
    if (merit >= 26 || (score >= 4800 && maxChain >= 10) || wave >= 10) {
      return { title: '功德圆满', sub: '站台静谧宗师', tier: 4 };
    }
    if (merit >= 18 || score >= 2600 || maxChain >= 9 || wave >= 7) {
      return { title: '清净了！', sub: '一退解千愁', tier: 3 };
    }
    if (merit >= 11 || score >= 1300 || maxChain >= 6 || wave >= 5) {
      return { title: '退一步海阔天空', sub: '从容避锋', tier: 2 };
    }
    if (merit >= 5 || score >= 450 || maxChain >= 4 || wave >= 3) {
      return { title: '情绪稳定', sub: '礼让达人', tier: 1 };
    }
    return { title: '心平气和', sub: '初入清净线', tier: 0 };
  }

  function createSimulation(audio, storage) {
    var nextEntityId = 1;
    var nextTauntGroup = 1;
    var nextCrossfireGroup = 1;

    var particles = [];
    for (var i = 0; i < MAX_PARTICLES; i++) {
      particles.push({
        active: false,
        kind: 'spark',
        x: 0, y: 0, vx: 0, vy: 0,
        rot: 0, vrot: 0, size: 4,
        life: 0, maxLife: 0.4,
        color: '#f5b731', color2: '#fff6d8'
      });
    }

    var callouts = [];
    for (var j = 0; j < MAX_CALLOUTS; j++) {
      callouts.push({
        active: false,
        text: '',
        x: 0, y: 0, vy: -0.65,
        life: 0, maxLife: 1.0,
        style: 'ink'
      });
    }

    var spinoffs = [];
    for (var s = 0; s < MAX_SPINOFFS; s++) {
      spinoffs.push({
        active: false,
        x: 0, y: 0, vx: 0, vy: 0,
        rot: 0, vrot: 0,
        life: 0, maxLife: 0.65,
        entityType: 'ARROW',
        dir: 1,
        isBlazing: false
      });
    }

    var bestScore = parseInt(storage.get('s5_serenestep_best', '0'), 10) || 0;
    var runCount = parseInt(storage.get('s5_serenestep_runs', '0'), 10) || 0;
    var drillDone = storage.get('s5_serenestep_drill_done', '0') === '1';

    var state = {
      mode: 'TITLE_LIVE', // TITLE_LIVE | PLAYING | PAUSED | GAMEOVER
      wave: 1,
      size: 5,
      archetype: 'intro_swipe',
      tip: '向上或向下滑一步，看暴躁箭顺手清全场',
      runSeed: 202605,
      runNumber: 0,
      ticketSerialNum: 1001,

      score: 0,
      bestScore: bestScore,
      prevBestScore: bestScore,
      recordBrokenThisRun: false,
      hearts: 3,
      maxHearts: 3,

      // Single-source-of-truth remaining clearable targets (ARROW + PAIR + IRON)
      remainingTargets: 0,
      remainingArrows: 0,
      remainingIrons: 0,
      remainingPairs: 0,
      waveInitialTargets: 0,

      // 5-Step Operable Interactive Walkthrough (Drill)
      drill: {
        active: false,
        step: 0,
        total: 5,
        stepId: '',
        stepSuccess: false,
        advanceTimer: 0,
        teaUsed: false,
        flipped: false,
        completed: drillDone
      },

      streakTier: 0, // index into MULT_TIERS
      sereneMeter: 0, // 0..100
      sereneTimer: 0, // >0 during 5.0s Serene Mode

      stepCleared: 0,
      maxSingleChain: 0,
      totalCleared: 0,
      totalSpawned: 0,
      grazeCount: 0,
      crossfireCount: 0,
      waveHadIronOrAngry: false,
      wavePlayerActed: false,
      waveClearedCount: 0,
      waveGrazeRewards: 0,
      waveCrossfireRewards: 0,
      waveRestoreCount: 0,
      stalemateTimer: 0,
      graceTimer: 0,
      resumeFreezeTimer: 0,
      waveClearDelay: 0,
      sweepDelay: 0,
      sweepQueue: [],
      sweepTick: 0,

      // Unified charge-window constants exposed for single-source-of-truth renderer
      GOLDEN_WINDOW: GOLDEN_WINDOW,
      ORANGE_WINDOW: ORANGE_WINDOW,

      // Onboarding affordance flags (per wave, zero popups)
      hintWave1Done: false,
      wave1HeroStamped: false,
      hintWave2Tapped: false,
      hintWave4Taunted: false,
      w3TutorialGrazeDone: false,
      w3FirstTeachConsumed: false,
      reflectorFlashTimer: 0,

      // Single-source-of-truth coach banner & visual highlight state
      coach: {
        badge: '',
        text: '',
        tone: 'green',
        phase: 'NONE',
        highlightCell: null,
        baitCell: null,
        showSwipeArc: false,
        showTeaReady: false,
        showLaneChevrons: false,
        highlightHappy: false
      },

      // Visible tea-bait effect radius & lured-target tracking
      teaBait: {
        active: false,
        r: 2,
        c: 2,
        timer: 0,
        maxTimer: TEA_BAIT_VISUAL_DUR,
        targetCount: 0,
        targetIds: []
      },
      teaReadyCount: 0,

      // Grid & entities
      grid: [],
      entities: [],
      flying: [],
      dominoQueue: [],
      speedPads: [],

      // Protagonist H
      happy: {
        r: 2, c: 2,
        vx: 2, vy: 2,
        fromX: 2, fromY: 2,
        slideT: 1,
        slideDir: 0,
        landSquash: 0,
        teaTimer: 0,
        teaCooldown: 0,
        teaTriggerTimer: 0,
        teaAnchor: null,
        hitAnimTimer: 0,
        invulnTimer: 0,
        blinkTimer: 2.2,
        blinkDur: 0,
        breathPhase: 0
      },

      // Feel / Juice
      clock: 0,
      hitstopTimer: 0,
      camZoom: 1.0,
      camZoomTarget: 1.0,
      punchX: 0,
      punchY: 0,
      shakeTimer: 0,
      shakeMag: 0,
      stageIdx: 0,
      prevStageIdx: 0,
      stageFade: 1.0,

      // Input Buffer
      bufferedSwipeDir: -1,
      bufferedSwipeTimer: 0,

      // Natural red-hot timer
      calmIdleTimer: 0,

      // Computed live refracted trajectory previews & crossfires
      previews: [],
      crossfires: [],
      safeNeighbors: [],
      dangerNeighbors: [],

      // Pools (zero per-frame GC!)
      particles: particles,
      callouts: callouts,
      spinoffs: spinoffs,

      // UI dirty signal
      uiDirty: true
    };

    function spawnParticle(kind, gx, gy, vx, vy, size, maxLife, color, color2) {
      for (var i = 0; i < MAX_PARTICLES; i++) {
        var p = particles[i];
        if (!p.active) {
          p.active = true;
          p.kind = kind;
          p.x = gx;
          p.y = gy;
          p.vx = vx;
          p.vy = vy;
          p.rot = Math.random() * Math.PI * 2;
          p.vrot = (Math.random() - 0.5) * 9;
          p.size = size;
          p.life = maxLife;
          p.maxLife = maxLife;
          p.color = color;
          p.color2 = color2 || color;
          return;
        }
      }
    }

    function spawnSpinoff(gx, gy, vx, vy, entityType, dir, isBlazing) {
      var slot = null;
      for (var i = 0; i < MAX_SPINOFFS; i++) {
        if (!spinoffs[i].active) {
          slot = spinoffs[i];
          break;
        }
      }
      if (!slot) slot = spinoffs[0];
      slot.active = true;
      slot.x = gx;
      slot.y = gy;
      slot.vx = vx;
      slot.vy = vy;
      slot.rot = 0;
      slot.vrot = (vx >= 0 ? 1 : -1) * (9.5 + Math.random() * 5.0);
      slot.life = 0.68;
      slot.maxLife = 0.68;
      slot.entityType = entityType || 'ARROW';
      slot.dir = dir !== undefined ? dir : 1;
      slot.isBlazing = !!isBlazing;
    }

    function spawnCallout(text, gx, gy, style, duration) {
      for (var i = 0; i < MAX_CALLOUTS; i++) {
        var c = callouts[i];
        if (!c.active) {
          c.active = true;
          c.text = text;
          c.x = gx;
          c.y = gy;
          c.vy = style === 'hero' ? -0.35 : -0.62;
          c.life = duration || 1.05;
          c.maxLife = duration || 1.05;
          c.style = style || 'ink';
          return;
        }
      }
      var c0 = callouts[0];
      c0.active = true;
      c0.text = text;
      c0.x = gx;
      c0.y = gy;
      c0.vy = style === 'hero' ? -0.35 : -0.62;
      c0.life = duration || 1.05;
      c0.maxLife = duration || 1.05;
      c0.style = style || 'ink';
    }

    function burstTeaLeaves(gx, gy, count) {
      var n = count || 10;
      for (var i = 0; i < n; i++) {
        var ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.3;
        var spd = 1.6 + Math.random() * 2.3;
        spawnParticle(
          'teaLeaf',
          gx, gy,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd - 0.55,
          0.17 + Math.random() * 0.08,
          0.66 + Math.random() * 0.25,
          '#e8b638', '#3c7a57'
        );
      }
      spawnParticle('ring', gx, gy, 0, 0, 1.4, 0.38, '#f2c144', '#fff5d4');
    }

    function burstShards(gx, gy, color, count) {
      var n = count || 8;
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = 2.0 + Math.random() * 3.4;
        spawnParticle(
          'shard',
          gx, gy,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd - 0.6,
          0.13 + Math.random() * 0.1,
          0.42 + Math.random() * 0.2,
          color, '#faf6ec'
        );
      }
    }

    function getLightingStageForWave(w) {
      if (w <= 2) return 0; // 07:30 Morning Warm Gold
      if (w <= 4) return 1; // 13:30 Clear Afternoon
      if (w <= 6) return 2; // 17:45 Amber Sunset
      return 3;             // 19:30 Evening Soft Cyan + Warm Lamps
    }

    function findEntityById(id) {
      for (var i = 0; i < state.entities.length; i++) {
        if (state.entities[i].id === id) return state.entities[i];
      }
      return null;
    }

    function gridAt(r, c) {
      if (r < 0 || r >= state.size || c < 0 || c >= state.size) return null;
      return state.grid[r][c];
    }

    function getTargetRecord() {
      return state.prevBestScore > 0 ? state.prevBestScore : FIRST_RUN_BENCHMARK;
    }

    function addCamPunch(dx, dy) {
      state.punchX = Math.max(-10, Math.min(10, state.punchX + dx));
      state.punchY = Math.max(-10, Math.min(10, state.punchY + dy));
    }

    function isSingleGrazeIronContext() {
      return state.wave === 3 || state.archetype === 'intro_golden' || state.archetype === 'pierce_iron';
    }

    function clearWarnCallouts() {
      for (var i = 0; i < MAX_CALLOUTS; i++) {
        if (callouts[i].active && callouts[i].style === 'warn') {
          callouts[i].active = false;
        }
      }
    }

    function hasLivingType(pieceType) {
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (e.alive && e.type === pieceType) return true;
      }
      return false;
    }

    function computeRemainingTargets() {
      var arrows = 0;
      var pairs = 0;
      var irons = 0;
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        if (e.type === 'ARROW') {
          arrows++;
        } else if (e.type === 'PAIR') {
          arrows++;
          pairs++;
        } else if (e.type === 'IRON') {
          irons++;
        }
      }
      var total = arrows + irons;
      var changed = (total !== state.remainingTargets || irons !== state.remainingIrons || arrows !== state.remainingArrows);
      state.remainingArrows = arrows;
      state.remainingPairs = pairs;
      state.remainingIrons = irons;
      state.remainingTargets = total;
      if (changed) state.uiDirty = true;
      return {
        total: total,
        arrows: arrows,
        pairs: pairs,
        irons: irons,
        flying: state.flying.length,
        waveTotal: state.waveInitialTargets
      };
    }

    function beginPlay(forceDirect) {
      if (state.mode !== 'TITLE_LIVE') return;
      if (!forceDirect && !state.drill.completed) {
        startDrill();
        return;
      }
      runCount++;
      storage.set('s5_serenestep_runs', String(runCount));
      state.runNumber = runCount;
      state.ticketSerialNum = 1000 + ((runCount * 17 + 95) % 8999);
      state.drill.active = false;
      state.drill.step = 0;
      state.mode = 'PLAYING';
      state.graceTimer = GRACE_DURATION;
      state.happy.invulnTimer = Math.max(state.happy.invulnTimer, GRACE_DURATION);
      audio.unlock();
      audio.setMood(false, false);
      audio.startBgm();
      computeRemainingTargets();
      computePreviews();
      state.uiDirty = true;
    }

    function loadDrillStep(stepNum) {
      var defs = [
        // Step 1: 箭头路线 (Arrow Trajectory / Lane Preview)
        {
          id: 'route',
          size: 5,
          happy: { r: 2, c: 2 },
          pieces: [
            { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true, chargeMax: 2.5, chargeTime: 1.95 },
            { type: 'ARROW', r: 2, c: 4, dir: 2 },
            { type: 'ARROW', r: 4, c: 4, dir: 3 }
          ]
        },
        // Step 2: 金光时退让 (Yield/Dodge on Golden Flash)
        {
          id: 'golden',
          size: 5,
          happy: { r: 2, c: 1 },
          pieces: [
            { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true, chargeMax: 1.75, chargeTime: 1.65 },
            { type: 'IRON', r: 2, c: 3 },
            { type: 'ARROW', r: 1, c: 3, dir: 0 },
            { type: 'ARROW', r: 3, c: 3, dir: 2 }
          ]
        },
        // Step 3: 互撞清场 (Mutual Collision Chain Clear)
        {
          id: 'crossfire',
          size: 5,
          happy: { r: 2, c: 2 },
          pieces: [
            { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true, chargeMax: 2.0, chargeTime: 1.08 },
            { type: 'ARROW', r: 0, c: 2, dir: 2, primed: true, chargeMax: 2.0, chargeTime: 1.08 },
            { type: 'IRON', r: 1, c: 1 },
            { type: 'IRON', r: 1, c: 3 },
            { type: 'ARROW', r: 3, c: 1, dir: 2 },
            { type: 'ARROW', r: 3, c: 3, dir: 1 }
          ]
        },
        // Step 4: 蓝牌改道 (Blue Tile Sign Redirect)
        {
          id: 'reflector',
          size: 5,
          happy: { r: 2, c: 1 },
          pieces: [
            { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true, chargeMax: 2.5, chargeTime: 1.90 },
            { type: 'REFLECTOR', r: 2, c: 4, slash: '/' },
            { type: 'ARROW', r: 4, c: 4, dir: 3 },
            { type: 'ARROW', r: 4, c: 0, dir: 0 }
          ]
        },
        // Step 5: 喝茶引箭 (Tea Sip Lures Arrows)
        {
          id: 'tea',
          size: 5,
          happy: { r: 2, c: 2 },
          pieces: [
            { type: 'ARROW', r: 2, c: 0, dir: 1 },
            { type: 'ARROW', r: 0, c: 2, dir: 2 },
            { type: 'IRON', r: 1, c: 1 },
            { type: 'ARROW', r: 1, c: 3, dir: 1 },
            { type: 'ARROW', r: 3, c: 1, dir: 2 }
          ]
        }
      ];

      var idx = Math.max(1, Math.min(defs.length, stepNum)) - 1;
      var def = defs[idx];

      state.drill.active = true;
      state.drill.step = idx + 1;
      state.drill.total = defs.length;
      state.drill.stepId = def.id;
      state.drill.stepSuccess = false;
      state.drill.advanceTimer = 0;
      state.drill.teaUsed = false;
      state.drill.flipped = false;

      state.size = def.size;
      state.archetype = 'drill_' + def.id;
      state.stageIdx = 0;
      state.prevStageIdx = 0;
      state.stageFade = 1.0;
      state.stepCleared = 0;
      state.waveClearDelay = 0;
      state.sweepDelay = 0;
      state.sweepQueue.length = 0;
      state.sweepTick = 0;
      state.wavePlayerActed = true;
      state.waveClearedCount = 0;
      state.waveGrazeRewards = 0;
      state.waveCrossfireRewards = 0;
      state.waveRestoreCount = 0;
      state.stalemateTimer = 0;
      state.waveHadIronOrAngry = true;
      state.calmIdleTimer = 0;
      state.graceTimer = 0;
      state.resumeFreezeTimer = 0;
      state.dominoQueue.length = 0;
      state.flying.length = 0;
      state.speedPads.length = 0;
      state.entities.length = 0;
      state.punchX = 0;
      state.punchY = 0;
      state.teaBait.active = false;
      state.teaBait.timer = 0;
      state.teaBait.targetIds.length = 0;
      state.teaBait.targetCount = 0;
      state.teaReadyCount = 0;

      for (var cl = 0; cl < MAX_CALLOUTS; cl++) callouts[cl].active = false;
      for (var pt = 0; pt < MAX_PARTICLES; pt++) particles[pt].active = false;
      for (var so = 0; so < MAX_SPINOFFS; so++) spinoffs[so].active = false;

      state.grid = [];
      for (var r = 0; r < state.size; r++) {
        var row = [];
        for (var c = 0; c < state.size; c++) row.push(null);
        state.grid.push(row);
      }

      state.happy.r = def.happy.r;
      state.happy.c = def.happy.c;
      state.happy.vx = def.happy.c;
      state.happy.vy = def.happy.r;
      state.happy.fromX = def.happy.c;
      state.happy.fromY = def.happy.r;
      state.happy.slideT = 1;
      state.happy.landSquash = 0;
      state.happy.teaTimer = 0;
      state.happy.teaCooldown = 0;
      state.happy.teaTriggerTimer = 0;
      state.happy.teaAnchor = null;
      state.happy.hitAnimTimer = 0;
      state.happy.invulnTimer = 0;

      var initTargets = 0;
      for (var i = 0; i < def.pieces.length; i++) {
        var p = def.pieces[i];
        var ent = {
          id: nextEntityId++,
          type: p.type,
          r: p.r,
          c: p.c,
          alive: true,
          isRespawned: false,
          respawnCount: 0,
          dir: p.dir !== undefined ? p.dir : 0,
          slash: p.slash || '/',
          prevSlash: p.slash || '/',
          flipAnim: 1,
          flipLockTimer: 0,
          bouncePop: 0,
          pairKey: null,
          partnerId: 0,
          chargeState: p.primed ? 'CHARGING' : 'CALM',
          chargePhase: 'NONE',
          chargeTime: p.primed ? (p.chargeTime || 1.9) : 0,
          chargeMax: p.primed ? (p.chargeMax || 2.5) : 2.5,
          goldenCue1: false,
          goldenCue2: false,
          tauntGroup: 0,
          wiggleTimer: 0,
          bounceVisTimer: 0,
          bounceFromR: p.r,
          bounceFromC: p.c,
          ironState: 'SOLID',
          crackTimer: 0,
          steamPhase: Math.random() * 6.28
        };
        ent.chargePhase = computeChargePhase(ent);
        if (p.type === 'ARROW' || p.type === 'PAIR' || p.type === 'IRON') {
          initTargets++;
        }
        state.entities.push(ent);
        state.grid[ent.r][ent.c] = ent;
      }
      state.waveInitialTargets = initTargets;
      computeRemainingTargets();
      computePreviews();
      state.uiDirty = true;
    }

    function startDrill() {
      state.score = 0;
      state.hearts = state.maxHearts;
      state.streakTier = 0;
      state.sereneMeter = 0;
      state.sereneTimer = 0;
      state.hitstopTimer = 0;
      state.camZoom = 1.0;
      state.bufferedSwipeDir = -1;
      state.bufferedSwipeTimer = 0;
      state.mode = 'PLAYING';
      audio.unlock();
      audio.setMood(false, false);
      audio.startBgm();
      loadDrillStep(1);
      state.uiDirty = true;
    }

    function skipDrill() {
      state.drill.active = false;
      state.drill.step = 0;
      state.drill.completed = true;
      storage.set('s5_serenestep_drill_done', '1');
      startNewRun(true);
    }

    function addScore(basePoints) {
      if (state.drill.active) return;
      var mult = MULT_TIERS[state.streakTier] || 1;
      var sereneBonus = state.sereneTimer > 0 ? 1.5 : 1.0;
      var gained = Math.round(basePoints * mult * sereneBonus);
      state.score += gained;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        storage.set('s5_serenestep_best', String(state.bestScore));
      }
      var targetRecord = getTargetRecord();
      if (!state.recordBrokenThisRun && state.score > targetRecord) {
        state.recordBrokenThisRun = true;
        if (audio.playRecordBreak) audio.playRecordBreak();
        burstTeaLeaves((state.size - 1) * 0.5, (state.size - 1) * 0.34, 12);
        spawnCallout('刷破站台纪录！', (state.size - 1) * 0.5, (state.size - 1) * 0.25, 'record', 1.45);
      }
      state.uiDirty = true;
    }

    function addSereneMeter(amount) {
      if (state.drill.active) return;
      if (state.sereneTimer > 0) return;
      state.sereneMeter = Math.min(100, state.sereneMeter + amount);
      if (state.sereneMeter >= 100) {
        state.sereneTimer = SERENE_DURATION;
        state.sereneMeter = 100;
        audio.playSereneStart();
        audio.setMood(false, true);
        burstTeaLeaves(state.happy.c, state.happy.r, 14);
        spawnCallout('海阔天空 · 清净时刻', state.happy.c, state.happy.r - 0.5, 'hero', 1.35);
      }
      state.uiDirty = true;
    }

    function bumpStreak() {
      if (state.streakTier < MULT_TIERS.length - 1) {
        state.streakTier++;
      }
      state.uiDirty = true;
    }

    function dropSpeedPad(r, c) {
      for (var i = state.speedPads.length - 1; i >= 0; i--) {
        if (state.speedPads[i].r === r && state.speedPads[i].c === c) {
          state.speedPads.splice(i, 1);
        }
      }
      if (state.speedPads.length >= MAX_SPEED_PADS) {
        state.speedPads.shift();
      }
      state.speedPads.push({ r: r, c: c, life: SPEED_PAD_LIFE, maxLife: SPEED_PAD_LIFE });
    }

    // Pure ray helper: does ent's refracted ray (<= 4 bounces) reach (targetR, targetC)?
    function traceRayToCell(ent, targetR, targetC, allowFlipReflector, excludeId) {
      var N = state.size;
      var r = ent.r;
      var c = ent.c;
      var dir = ent.dir;
      var bounces = 0;
      var visited = {};
      for (var st = 0; st < 22; st++) {
        r += DR[dir];
        c += DC[dir];
        if (r < 0 || r >= N || c < 0 || c >= N) return { hit: false, dist: -1 };
        if (r === targetR && c === targetC) return { hit: true, dist: st + 1 };
        var cell = state.grid[r][c];
        if (!cell || !cell.alive || cell.id === excludeId) continue;
        if (cell.type === 'REFLECTOR' && bounces < 4) {
          var slash = allowFlipReflector ? (cell.slash === '/' ? '\\' : '/') : cell.slash;
          dir = NS.reflectDir(dir, slash);
          bounces++;
          var tk = r * 64 + c * 8 + dir;
          if (visited[tk]) return { hit: false, dist: -1 };
          visited[tk] = true;
          continue;
        }
        return { hit: false, dist: -1 };
      }
      return { hit: false, dist: -1 };
    }

    // Check whether EVERY living IRON block still has at least one viable break path
    // if excludeEntityId were removed (prevents Wave 4 / Wave 6+ solo-tap or hit softlock!)
    function hasLivingIron() {
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (e.alive && e.type === 'IRON' && e.ironState !== 'CRACKING') return true;
      }
      return false;
    }

    function hasRemainingIronBreakPath(excludeEntityId, extraShooter) {
      var N = state.size;
      var irons = [];
      var shooters = [];
      var reflectors = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || e.id === excludeEntityId) continue;
        if (e.type === 'IRON' && e.ironState !== 'CRACKING') irons.push(e);
        else if (e.type === 'ARROW' || e.type === 'PAIR') shooters.push(e);
        else if (e.type === 'REFLECTOR') reflectors.push(e);
      }
      if (extraShooter) {
        shooters.push(extraShooter);
      }
      if (irons.length === 0) return true;
      if (shooters.length === 0) return false;

      var configs = Math.min(8, 1 << Math.min(3, reflectors.length));
      var directHitIron = {};
      var cellReachCount = {};

      for (var mask = 0; mask < configs; mask++) {
        var slashMap = {};
        for (var ri = 0; ri < reflectors.length; ri++) {
          var rf = reflectors[ri];
          var flipThis = ((mask >> ri) & 1) === 1;
          slashMap[rf.id] = flipThis ? (rf.slash === '/' ? '\\' : '/') : rf.slash;
        }

        var cfgCellReach = {};
        for (var s = 0; s < shooters.length; s++) {
          var sh = shooters[s];
          // Trace primary ray + up to 4-hop domino chain from shooter under this reflector config
          var seenSh = {};
          var queue = [{ r: sh.r, c: sh.c, dir: sh.dir, id: sh.id || -999, depth: 0 }];
          var visitedEnts = {};
          if (sh.id) visitedEnts[sh.id] = true;
          var head = 0;
          while (head < queue.length && head < 12) {
            var cur = queue[head++];
            var r = cur.r;
            var c = cur.c;
            var dir = cur.dir;
            var b = 0;
            var vis = {};
            for (var step = 0; step < 22; step++) {
              r += DR[dir];
              c += DC[dir];
              if (r < 0 || r >= N || c < 0 || c >= N) break;
              if (cur.depth === 0) {
                var key = r + ',' + c;
                if (!seenSh[key]) {
                  seenSh[key] = true;
                  cfgCellReach[key] = (cfgCellReach[key] || 0) + 1;
                  if ((cfgCellReach[key] || 0) > (cellReachCount[key] || 0)) {
                    cellReachCount[key] = cfgCellReach[key];
                  }
                }
              }
              var cell = state.grid[r][c];
              if (!cell || !cell.alive || cell.id === excludeEntityId) continue;
              if (cell.type === 'REFLECTOR' && b < 4) {
                dir = NS.reflectDir(dir, slashMap[cell.id] || cell.slash);
                b++;
                var vk = r * 64 + c * 8 + dir;
                if (vis[vk]) break;
                vis[vk] = true;
                continue;
              }
              if (cell.type === 'IRON') {
                directHitIron[cell.id] = true;
                break;
              }
              if ((cell.type === 'ARROW' || cell.type === 'PAIR') && !visitedEnts[cell.id] && cur.depth < 4) {
                visitedEnts[cell.id] = true;
                queue.push({ r: cell.r, c: cell.c, dir: cell.dir, id: cell.id, depth: cur.depth + 1 });
                if (cell.type === 'PAIR' && cell.partnerId && !visitedEnts[cell.partnerId]) {
                  var pt = findEntityById(cell.partnerId);
                  if (pt && pt.alive && pt.id !== excludeEntityId) {
                    visitedEnts[pt.id] = true;
                    queue.push({ r: pt.r, c: pt.c, dir: pt.dir, id: pt.id, depth: cur.depth + 1 });
                  }
                }
              }
              break;
            }
          }
        }
      }

      // Check every living Iron: either hit directly/via domino chain OR within 3x3 / 2-cell-cross of a 2+ shooter intersection!
      for (var k = 0; k < irons.length; k++) {
        var ir = irons[k];
        if (directHitIron[ir.id]) continue;
        var hasCrossfireNear = false;
        for (var dr = -1; dr <= 1 && !hasCrossfireNear; dr++) {
          for (var dc = -1; dc <= 1; dc++) {
            var ck = (ir.r + dr) + ',' + (ir.c + dc);
            if ((cellReachCount[ck] || 0) >= 2) {
              hasCrossfireNear = true;
              break;
            }
          }
        }
        if (!hasCrossfireNear) {
          var ext = [
            (ir.r - 2) + ',' + ir.c,
            (ir.r + 2) + ',' + ir.c,
            ir.r + ',' + (ir.c - 2),
            ir.r + ',' + (ir.c + 2)
          ];
          for (var ex = 0; ex < 4; ex++) {
            if ((cellReachCount[ext[ex]] || 0) >= 2) {
              hasCrossfireNear = true;
              break;
            }
          }
        }
        if (!hasCrossfireNear) return false;
      }
      return true;
    }

    function canRestoredArrowHelpBreakIron(p) {
      if (!p || !hasLivingIron()) return false;
      // Only restore if the board currently lacks an iron break path AND restoring p at origin ACTUALLY creates one!
      if (hasRemainingIronBreakPath(-1)) return false;
      var retR = p.originR;
      var retC = p.originC;
      var retDir = p.originDir;
      if (state.grid[retR] && state.grid[retR][retC]) {
        retR = p.r;
        retC = p.c;
        retDir = p.dir;
      }
      if (retR < 0 || retR >= state.size || retC < 0 || retC >= state.size) return false;
      return hasRemainingIronBreakPath(-1, { id: -777, type: 'ARROW', r: retR, c: retC, dir: retDir, alive: true });
    }

    function restoreArrowToOrigin(p, calloutText, chargeDuration) {
      var retR = p.originR;
      var retC = p.originC;
      var returnedToOrigin = true;
      if (state.grid[retR][retC] || (retR === state.happy.r && retC === state.happy.c)) {
        returnedToOrigin = false;
        retR = p.r;
        retC = p.c;
      }
      if (retR < 0 || retR >= state.size || retC < 0 || retC >= state.size ||
          state.grid[retR][retC] || (retR === state.happy.r && retC === state.happy.c)) {
        return false;
      }
      var dur = chargeDuration > 0 ? Math.max(chargeDuration, GOLDEN_WINDOW + ORANGE_WINDOW + 0.55) : 0;
      var restored = {
        id: nextEntityId++,
        type: 'ARROW',
        r: retR,
        c: retC,
        alive: true,
        isRespawned: true,
        respawnCount: (p.respawnCount || 0) + 1,
        // Strictly restore originDir when bouncing back to origin cell
        dir: returnedToOrigin ? p.originDir : p.dir,
        slash: '/',
        prevSlash: '/',
        flipAnim: 1,
        flipLockTimer: 0,
        bouncePop: 0,
        pairKey: null,
        partnerId: 0,
        chargeState: dur > 0 ? 'CHARGING' : 'CALM',
        chargePhase: dur > 0 ? 'RED' : 'NONE',
        chargeTime: dur,
        chargeMax: dur > 0 ? dur : (GOLDEN_WINDOW + ORANGE_WINDOW + 0.55),
        goldenCue1: false,
        goldenCue2: false,
        tauntGroup: 0,
        wiggleTimer: 0.26,
        bounceVisTimer: 0.22,
        bounceFromR: p.r,
        bounceFromC: p.c,
        ironState: 'SOLID',
        crackTimer: 0,
        steamPhase: 0
      };
      restored.chargePhase = computeChargePhase(restored);
      state.waveRestoreCount++;
      state.entities.push(restored);
      state.grid[retR][retC] = restored;
      if (p.rewardGranted) {
        state.totalCleared = Math.max(0, state.totalCleared - 1);
        state.stepCleared = Math.max(0, state.stepCleared - 1);
      }
      if (calloutText) {
        spawnCallout(calloutText, retC, retR - 0.5, 'warn', 1.05);
      }
      computePreviews();
      return true;
    }

    function loadWave(waveNum) {
      var def = NS.getWaveDef(waveNum, state.runSeed);
      var newStage = getLightingStageForWave(waveNum);
      if (newStage !== state.stageIdx) {
        state.prevStageIdx = state.stageIdx;
        state.stageIdx = newStage;
        state.stageFade = 0;
      }

      state.wave = waveNum;
      state.size = def.size;
      state.archetype = def.archetype;
      state.tip = def.tip;
      state.stepCleared = 0;
      state.waveClearDelay = 0;
      state.sweepDelay = 0;
      state.sweepQueue.length = 0;
      state.sweepTick = 0;
      state.wavePlayerActed = false;
      state.waveClearedCount = 0;
      state.waveGrazeRewards = 0;
      state.waveCrossfireRewards = 0;
      state.waveRestoreCount = 0;
      state.stalemateTimer = 0;
      state.waveHadIronOrAngry = false;
      state.calmIdleTimer = 0;
      state.dominoQueue.length = 0;
      state.flying.length = 0;
      state.speedPads.length = 0;
      state.entities.length = 0;
      state.punchX = 0;
      state.punchY = 0;
      state.teaBait.active = false;
      state.teaBait.timer = 0;
      state.teaBait.targetIds.length = 0;
      state.teaBait.targetCount = 0;
      state.teaReadyCount = 0;

      // 1.2s wave-start grace period during active play so transitions NEVER instant-kill!
      if (state.mode === 'PLAYING') {
        state.graceTimer = GRACE_DURATION;
        state.happy.invulnTimer = Math.max(state.happy.invulnTimer, GRACE_DURATION);
      } else {
        state.graceTimer = 0;
      }
      state.resumeFreezeTimer = 0;

      // Clear residual wave stamps cleanly so Wave 1 climax never bleeds into Wave 2+
      for (var cl = 0; cl < MAX_CALLOUTS; cl++) {
        if (callouts[cl].active) {
          if (callouts[cl].style === 'record') {
            callouts[cl].life = Math.min(callouts[cl].life, 0.65);
          } else {
            callouts[cl].active = false;
          }
        }
      }

      if (waveNum === 1) {
        state.hintWave1Done = false;
        state.wave1HeroStamped = false;
      }
      if (waveNum === 2) state.hintWave2Tapped = false;
      if (waveNum === 3) {
        state.w3TutorialGrazeDone = false;
        state.w3FirstTeachConsumed = false;
      }
      if (waveNum === 4) state.hintWave4Taunted = false;

      state.grid = [];
      for (var r = 0; r < state.size; r++) {
        var row = [];
        for (var c = 0; c < state.size; c++) row.push(null);
        state.grid.push(row);
      }

      state.happy.r = def.happy.r;
      state.happy.c = def.happy.c;
      state.happy.vx = def.happy.c;
      state.happy.vy = def.happy.r;
      state.happy.fromX = def.happy.c;
      state.happy.fromY = def.happy.r;
      state.happy.slideT = 1;
      state.happy.landSquash = 0;
      state.happy.teaTimer = 0;
      state.happy.teaTriggerTimer = 0;
      state.happy.teaAnchor = null;
      state.happy.hitAnimTimer = 0;

      var pairLookup = {};
      var waveTargetCount = 0;
      for (var i = 0; i < def.pieces.length; i++) {
        var p = def.pieces[i];
        var ent = {
          id: nextEntityId++,
          type: p.type,
          r: p.r,
          c: p.c,
          alive: true,
          isRespawned: false,
          respawnCount: 0,
          dir: p.dir !== undefined ? p.dir : 0,
          slash: p.slash || '/',
          prevSlash: p.slash || '/',
          flipAnim: 1,
          flipLockTimer: 0,
          bouncePop: 0,
          pairKey: p.pairKey || null,
          partnerId: 0,
          chargeState: 'CALM',
          chargePhase: 'NONE',
          chargeTime: 0,
          chargeMax: 2.65,
          goldenCue1: false,
          goldenCue2: false,
          tauntGroup: 0,
          wiggleTimer: 0,
          bounceVisTimer: 0,
          bounceFromR: p.r,
          bounceFromC: p.c,
          ironState: 'SOLID',
          crackTimer: 0,
          steamPhase: Math.random() * 6.28
        };

        if (p.primed) {
          ent.chargeState = 'CHARGING';
          ent.chargeMax = waveNum === 1 ? 2.75 : (waveNum === 2 ? 3.10 : (waveNum === 3 ? 2.65 : 2.85));
          ent.chargeTime = ent.chargeMax;
          ent.chargePhase = computeChargePhase(ent);
          state.waveHadIronOrAngry = true;
        }
        if (p.type === 'IRON') {
          state.waveHadIronOrAngry = true;
        }
        if (p.type === 'ARROW' || p.type === 'PAIR' || p.type === 'IRON') {
          state.totalSpawned++;
          waveTargetCount++;
        }

        if (p.pairKey) {
          if (pairLookup[p.pairKey]) {
            var partner = pairLookup[p.pairKey];
            partner.partnerId = ent.id;
            ent.partnerId = partner.id;
          } else {
            pairLookup[p.pairKey] = ent;
          }
        }

        state.entities.push(ent);
        state.grid[ent.r][ent.c] = ent;
      }

      state.waveInitialTargets = waveTargetCount;
      computeRemainingTargets();
      computePreviews();
      state.uiDirty = true;
    }

    function startNewRun(enterPlaying) {
      if (enterPlaying) {
        runCount++;
        storage.set('s5_serenestep_runs', String(runCount));
        state.runNumber = runCount;
      }
      state.prevBestScore = state.bestScore;
      state.recordBrokenThisRun = false;
      state.ticketSerialNum = 1000 + ((runCount * 17 + 95) % 8999);
      state.score = 0;
      state.hearts = state.maxHearts;
      state.streakTier = 0;
      state.sereneMeter = 0;
      state.sereneTimer = 0;
      state.maxSingleChain = 0;
      state.totalCleared = 0;
      state.totalSpawned = 0;
      state.grazeCount = 0;
      state.crossfireCount = 0;
      state.hitstopTimer = 0;
      state.camZoom = 1.0;
      state.camZoomTarget = 1.0;
      state.punchX = 0;
      state.punchY = 0;
      state.shakeTimer = 0;
      state.bufferedSwipeDir = -1;
      state.bufferedSwipeTimer = 0;
      state.stageIdx = 0;
      state.prevStageIdx = 0;
      state.stageFade = 1.0;
      state.runSeed = (Date.now() ^ 0x5A3C91) >>> 0;

      for (var i = 0; i < MAX_PARTICLES; i++) particles[i].active = false;
      for (var j = 0; j < MAX_CALLOUTS; j++) callouts[j].active = false;
      for (var k = 0; k < MAX_SPINOFFS; k++) spinoffs[k].active = false;

      state.drill.active = false;
      state.drill.step = 0;
      state.drill.stepSuccess = false;
      state.drill.advanceTimer = 0;
      state.mode = enterPlaying ? 'PLAYING' : 'TITLE_LIVE';
      loadWave(1);
      if (enterPlaying) {
        audio.unlock();
        audio.setMood(false, false);
        audio.startBgm();
      }
      state.uiDirty = true;
    }

    // =========================================================================
    // LIVE REFRACTED TRAJECTORY & CROSSFIRE PREVIEW ENGINE
    // =========================================================================
    function traceRayFromArrow(ent, allowHypothetical) {
      var N = state.size;
      var r = ent.r;
      var c = ent.c;
      var dir = ent.dir;
      var bounces = 0;
      var visited = {};

      var cells = [];
      var hitsHappy = false;
      var happyDist = -1;
      var hitEntity = null;
      var dist = 0;

      for (var step = 0; step < 24; step++) {
        r += DR[dir];
        c += DC[dir];
        dist++;
        if (r < 0 || r >= N || c < 0 || c >= N) break;

        var isH = (r === state.happy.r && c === state.happy.c);
        if (isH && !hitsHappy) {
          hitsHappy = true;
          happyDist = dist;
        }

        cells.push({
          r: r,
          c: c,
          dir: dir,
          dist: dist,
          afterHappy: hitsHappy && !isH,
          isHappyCell: isH,
          bounces: bounces
        });

        if (isH) continue;

        var cell = state.grid[r][c];
        if (!cell || !cell.alive) continue;

        if (cell.type === 'REFLECTOR') {
          if (bounces >= 4) break;
          dir = NS.reflectDir(dir, cell.slash);
          bounces++;
          var vKey = r * 64 + c * 8 + dir;
          if (visited[vKey]) break;
          visited[vKey] = true;
          continue;
        }

        if (cell.type === 'IRON' || cell.type === 'ARROW' || cell.type === 'PAIR') {
          hitEntity = cell;
          break;
        }
      }

      // Up to 5-hop domino cascade continuation preview so W2 5-chain & W5 cascades read clearly
      var dominoSegments = [];
      var curHit = hitEntity;
      var seenIds = {};
      if (ent) seenIds[ent.id] = true;

      for (var hop = 0; hop < 5 && curHit && (curHit.type === 'ARROW' || curHit.type === 'PAIR'); hop++) {
        if (seenIds[curHit.id]) break;
        seenIds[curHit.id] = true;
        var hr = curHit.r;
        var hc = curHit.c;
        var hdir = curHit.dir;
        var hb = 0;
        var hvis = {};
        var pts = [{ r: hr, c: hc }];
        var nextHit = null;

        for (var hs = 0; hs < 14; hs++) {
          hr += DR[hdir];
          hc += DC[hdir];
          if (hr < 0 || hr >= N || hc < 0 || hc >= N) break;
          pts.push({ r: hr, c: hc });
          var hcEnt = state.grid[hr][hc];
          if (!hcEnt || !hcEnt.alive) continue;
          if (hcEnt.type === 'REFLECTOR' && hb < 2) {
            hdir = NS.reflectDir(hdir, hcEnt.slash);
            hb++;
            var hk = hr * 64 + hc * 8 + hdir;
            if (hvis[hk]) break;
            hvis[hk] = true;
            continue;
          }
          if (hcEnt.type === 'ARROW' || hcEnt.type === 'PAIR') {
            nextHit = hcEnt;
          }
          break;
        }
        if (pts.length >= 2) {
          dominoSegments.push({ hop: hop, pts: pts });
        }
        curHit = nextHit;
      }

      var cPhase = computeChargePhase(ent);
      return {
        ent: ent,
        hypothetical: !!allowHypothetical,
        chargePhase: cPhase,
        isGolden: cPhase === 'GOLD',
        isOrange: cPhase === 'ORANGE',
        isCharging: ent.chargeState === 'CHARGING',
        cells: cells,
        hitsHappy: hitsHappy,
        happyDist: happyDist,
        hitEntity: hitEntity,
        dominoSegments: dominoSegments,
        truncateAtIndex: -1
      };
    }

    function computeCoachState() {
      var c = state.coach;
      c.badge = '';
      c.text = '';
      c.tone = 'green';
      c.phase = 'NONE';
      c.highlightCell = null;
      c.baitCell = null;
      c.showSwipeArc = false;
      c.showTeaReady = false;
      c.showLaneChevrons = false;
      c.highlightHappy = false;

      if (state.mode === 'GAMEOVER') return;

      var rem = computeRemainingTargets();
      var livingPairs = rem.pairs;
      var livingIrons = 0;
      var livingArrows = rem.arrows;
      var chargers = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        if ((e.type === 'PAIR' || e.type === 'ARROW') && e.chargeState === 'CHARGING') {
          chargers.push(e);
        } else if (e.type === 'IRON' && e.ironState !== 'CRACKING') {
          livingIrons++;
        }
      }

      // Compute primary charger aimed at Happy (or active on iron wave)
      var primaryCharger = null;
      var chargerHitsHappy = false;
      for (var ci = 0; ci < chargers.length; ci++) {
        var ch = chargers[ci];
        var rayH = traceRayToCell(ch, state.happy.r, state.happy.c, false, -1);
        if (rayH.hit) {
          primaryCharger = ch;
          chargerHitsHappy = true;
          break;
        }
      }
      if (!primaryCharger && chargers.length > 0) {
        primaryCharger = chargers[0];
      }

      // =====================================================================
      // 5-STEP INTERACTIVE WALKTHROUGH (DRILL) COACH
      // =====================================================================
      if (state.drill.active) {
        var ds = state.drill.step;
        if (state.drill.stepSuccess) {
          c.badge = '演练 ' + ds + '/5 完成';
          c.text = ds < 5 ? '操作漂亮！即将进入下一步演练…' : '五项核心规则全部掌握，正在进入第 1 波！';
          c.tone = 'green';
        } else if (ds === 1) {
          c.badge = '1/5 箭头路线';
          c.text = '虚线就是红箭冲锋路线！上下滑步或按方向键让开，看它沿线清场';
          c.tone = 'green';
          c.showSwipeArc = true;
          c.showLaneChevrons = true;
        } else if (ds === 2) {
          var d2Arrow = primaryCharger || gridAt(2, 0);
          if (d2Arrow && !chargerHitsHappy) {
            c.baitCell = { r: 2, c: 1 };
            c.badge = '2/5 金光退让';
            c.text = '先走回虚线诱饵格，等左箭与脚下亮起金光再滑步！';
            c.tone = 'ink';
          } else if (d2Arrow && computeChargePhase(d2Arrow) === 'GOLD') {
            c.badge = '2/5 金光亮起';
            c.text = '就是现在！向上或向下滑步退让，金光暴走撞碎铁块！';
            c.tone = 'gold';
            c.phase = 'GOLD';
          } else {
            c.badge = '2/5 金光退让';
            c.text = '先稳住别动！等红箭亮起耀眼金光再上下滑步';
            c.tone = 'orange';
            c.phase = 'ORANGE';
          }
        } else if (ds === 3) {
          c.badge = '3/5 互撞清场';
          c.text = '两支红箭在脚下交汇！向右或向下滑步让开，看它们互撞炸清全场！';
          c.tone = 'gold';
          c.phase = 'GOLD';
        } else if (ds === 4) {
          var d4Ref = gridAt(2, 4);
          if (d4Ref && d4Ref.alive && d4Ref.slash === '/') {
            c.badge = '4/5 蓝牌改道';
            c.text = '轻点亮圈蓝牌翻面（不移主角），把路线拐向下方目标';
            c.tone = 'teal';
            c.highlightCell = { r: 2, c: 4 };
          } else {
            c.badge = '4/5 滑步清场';
            c.text = '路线已成功拐弯！现在上下滑步让开，顺势清掉全排！';
            c.tone = 'green';
            c.showSwipeArc = true;
          }
        } else if (ds === 5) {
          if (!state.drill.teaUsed) {
            c.badge = '5/5 喝茶引箭';
            c.text = '点主角或按空格喝口热茶，把横竖两支暴躁箭引过来！';
            c.tone = 'green';
            c.showTeaReady = true;
            c.highlightHappy = true;
          } else {
            c.badge = '5/5 退让收官';
            c.text = '两支箭已被茶香引来锁定！向右或向下滑步引爆互撞，完成演练！';
            c.tone = 'gold';
            c.phase = 'GOLD';
          }
        }
        if (c.text && c.text !== state.tip) {
          state.tip = c.text;
          state.uiDirty = true;
        }
        return;
      }

      // Wave 1: 1-swipe intro
      if (state.wave === 1) {
        if (!state.hintWave1Done && state.flying.length === 0 && livingArrows > 0) {
          c.badge = '第 1 波';
          c.text = '向上或向下滑步，看暴躁箭连锁清场';
          c.tone = 'green';
          c.showSwipeArc = true;
        } else if (livingArrows > 0) {
          c.badge = '剩余 ' + rem.total;
          c.text = '躲开红箭路线，清空全部暴躁箭即过关（剩 ' + rem.total + '）';
          c.tone = 'green';
        }
      } else if (state.wave === 2) {
        // Wave 2: Honest state-driven reflector check (actual slash === '\'!)
        var ref2 = gridAt(2, 4);
        var needFlip2 = !!(ref2 && ref2.alive && ref2.type === 'REFLECTOR' && ref2.slash === '/' && livingArrows >= 3);
        if (needFlip2 && state.flying.length === 0) {
          c.badge = '1/2 翻蓝牌';
          c.text = '先轻点湖蓝折返牌翻面（不会移动主角）';
          c.tone = 'teal';
          c.highlightCell = { r: 2, c: 4 };
        } else if (livingArrows > 0 && state.flying.length === 0) {
          c.badge = '2/2 滑步清场';
          c.text = '五连路线已连通！向上或向下滑步引爆清场（剩 ' + rem.total + '）';
          c.tone = 'green';
        }
      } else if (state.wave === 3) {
        // Wave 3: Single-source-of-truth Red -> Orange -> Gold dodge state machine!
        if (livingIrons > 0) {
          var w3Arrow = primaryCharger;
          if (!w3Arrow) {
            var a20 = gridAt(2, 0);
            if (a20 && a20.alive && a20.type === 'ARROW') w3Arrow = a20;
          }
          if (w3Arrow && !chargerHitsHappy) {
            var bRay = traceRayFromArrow(w3Arrow, true);
            for (var bi = 0; bi < bRay.cells.length; bi++) {
              var bc = bRay.cells[bi];
              if (!state.grid[bc.r][bc.c]) {
                c.baitCell = { r: bc.r, c: bc.c };
                break;
              }
            }
            c.badge = '先站诱饵格';
            c.text = '站进虚线诱饵格引箭，等金环亮起再滑步！';
            c.tone = 'ink';
          } else if (w3Arrow && w3Arrow.chargeState === 'CHARGING') {
            var ph3 = computeChargePhase(w3Arrow);
            c.phase = ph3;
            if (ph3 === 'GOLD') {
              c.badge = '金色闪避窗';
              c.text = '就是现在！立刻上下滑步，暴走撞碎铁块！';
              c.tone = 'gold';
            } else if (ph3 === 'ORANGE') {
              c.badge = '橙预警';
              c.text = '即将亮金！盯紧光环，准备向绿框滑步…';
              c.tone = 'orange';
            } else {
              c.badge = '红蓄力';
              c.text = '站稳别动… 红蓄力 → 橙预警 → 金光再滑';
              c.tone = 'red';
            }
          } else {
            c.badge = '准备引箭';
            c.text = '站进红箭前方，等待金光窗口滑步碎铁块';
            c.tone = 'ink';
          }
        } else if (livingArrows > 0) {
          c.badge = '剩余 ' + rem.total;
          c.text = '铁块已碎！清空残余红箭即过关 · 剩余 ' + rem.total;
          c.tone = 'green';
        }
      } else if (state.wave === 4) {
        if (livingIrons > 0) {
          var aimingNow = 0;
          for (var w4i = 0; w4i < chargers.length; w4i++) {
            if (traceRayToCell(chargers[w4i], state.happy.r, state.happy.c, false, -1).hit) aimingNow++;
          }
          if (state.happy.teaTriggerTimer > 0 || aimingNow >= 2) {
            c.badge = '双箭锁定';
            c.text = '红线已交汇！立刻向右或向下滑步引爆互撞！';
            c.tone = 'gold';
            c.phase = 'GOLD';
          } else {
            c.badge = '喝茶引流';
            c.text = '按空格或点主角喝茶，引双箭锁定后立刻滑步！';
            c.tone = 'green';
            c.showTeaReady = true;
          }
        } else if (livingArrows > 0) {
          c.badge = '剩余 ' + rem.total;
          c.text = '铁块已破！清空残余红箭即过关 · 剩余 ' + rem.total;
          c.tone = 'green';
        }
      } else if (state.wave === 5) {
        // Wave 5: Accurate dynamic coach + explicit remaining targets & clear condition!
        var ref5a = gridAt(2, 4);
        var ref5b = gridAt(4, 2);
        var launcher5 = gridAt(2, 0);
        var launcher5Alive = !!(launcher5 && launcher5.alive && launcher5.type === 'ARROW');
        var remTotal5 = rem.total;
        if (livingPairs > 0) {
          if (launcher5Alive) {
            if (ref5a && ref5a.alive && ref5a.type === 'REFLECTOR' && ref5a.slash === '/') {
              c.badge = '剩 ' + remTotal5 + ' · 翻蓝牌';
              c.text = '清掉全部目标即通关！先点右上蓝牌翻面连紫双箭';
              c.tone = 'purple';
              c.highlightCell = { r: 2, c: 4 };
            } else {
              c.badge = '剩 ' + remTotal5 + ' · 双路清场';
              c.text = '紫绛双箭已连通！上下滑步一退清全场（剩余 ' + remTotal5 + ' 目标）';
              c.tone = 'green';
            }
          } else if (livingIrons > 0 && ref5b && ref5b.alive && ref5b.type === 'REFLECTOR' && ref5b.slash === '/') {
            c.badge = '剩 ' + remTotal5 + ' · 翻蓝牌';
            c.text = '清掉全部暴躁箭与铁块即通关！点左下蓝牌把紫箭拐向铁块';
            c.tone = 'teal';
            c.highlightCell = { r: 4, c: 2 };
          } else {
            c.badge = '剩余 ' + remTotal5 + ' 目标';
            c.text = '清掉全部暴躁箭与铁块即通关 · 剩余 ' + remTotal5 + '（站紫箭前喝茶/金光破铁）';
            c.tone = 'orange';
          }
        } else if (livingIrons > 0) {
          if (primaryCharger && chargerHitsHappy && computeChargePhase(primaryCharger) === 'GOLD') {
            c.badge = '金光 · 剩 ' + remTotal5;
            c.text = '金光亮起！立刻滑步暴走碎铁通关（剩余 ' + remTotal5 + ' 目标）！';
            c.tone = 'gold';
            c.phase = 'GOLD';
          } else if (ref5b && ref5b.alive && ref5b.type === 'REFLECTOR' && ref5b.slash === '/' && gridAt(4, 4) && gridAt(4, 4).alive) {
            c.badge = '剩 ' + remTotal5 + ' · 翻蓝牌';
            c.text = '点左下蓝牌把红箭拐向铁块，再等金光退让碎铁通关';
            c.tone = 'teal';
            c.highlightCell = { r: 4, c: 2 };
          } else {
            c.badge = '剩余 ' + remTotal5 + '（含铁块）';
            c.text = '清掉全部目标即通关 · 剩余 ' + remTotal5 + '（等金光退让或互撞碎铁）';
            c.tone = 'orange';
          }
        } else if (livingArrows > 0) {
          c.badge = '剩余 ' + livingArrows + ' 箭';
          c.text = '清掉全部暴躁箭即通关 · 剩余 ' + livingArrows + '（蓝牌不用清）';
          c.tone = 'green';
        }
      } else {
        // Wave 6+: Live contextual status + remaining target clarity
        if (primaryCharger && chargerHitsHappy) {
          var phN = computeChargePhase(primaryCharger);
          if (phN === 'GOLD') {
            c.badge = '金光 · 剩 ' + rem.total;
            c.text = '金光亮起！此刻滑步可触发暴走贯通！';
            c.tone = 'gold';
            c.phase = 'GOLD';
          } else if (phN === 'ORANGE') {
            c.badge = '预警 · 剩 ' + rem.total;
            c.text = '红箭即将出击，准备滑向绿色安全格';
            c.tone = 'orange';
            c.phase = 'ORANGE';
          }
        }
        if (!c.text) {
          if (livingIrons > 0 && state.teaReadyCount >= 2) {
            c.badge = '喝茶 · 剩 ' + rem.total;
            c.text = '双箭交汇脚下！按空格或点主角喝茶引爆互撞';
            c.tone = 'green';
            c.showTeaReady = true;
          } else if (livingIrons === 0 && livingArrows > 0 && livingArrows <= 3) {
            c.badge = '剩余 ' + livingArrows + ' 箭';
            c.text = '清掉全部暴躁箭即过关 · 剩余 ' + livingArrows + '（蓝牌不用清）';
            c.tone = 'green';
          } else if (livingPairs === 0 && state.tip && state.tip.indexOf('紫') !== -1) {
            c.badge = '剩余 ' + rem.total;
            c.text = livingIrons > 0 ? '利用金光擦肩或双箭互撞震碎剩余铁块' : '顺势滑步清空残余红箭';
            c.tone = 'green';
          } else {
            c.badge = '第 ' + state.wave + ' 波 · 剩 ' + rem.total;
            c.text = state.tip;
            c.tone = 'green';
          }
        }
      }

      if (c.text && c.text !== state.tip) {
        state.tip = c.text;
        state.uiDirty = true;
      }
    }

    function computePreviews() {
      var previews = [];
      var crossfires = [];

      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        e.chargePhase = computeChargePhase(e);
        if ((e.type === 'ARROW' || e.type === 'PAIR') && e.chargeState === 'CHARGING') {
          previews.push(traceRayFromArrow(e, false));
        }
      }

      // Count how many living arrows currently aim through Happy's tile (for tea-bait readiness indicator!)
      var readyForTea = 0;
      var calmAimers = [];
      for (var j = 0; j < state.entities.length; j++) {
        var ce = state.entities[j];
        if (!ce.alive || (ce.type !== 'ARROW' && ce.type !== 'PAIR')) continue;
        if (ce.chargeState === 'QUEUED_DOMINO') continue;
        var ray = traceRayFromArrow(ce, true);
        if (ray.hitsHappy) {
          readyForTea++;
          if (ce.chargeState === 'CALM') calmAimers.push(ray);
        }
      }
      state.teaReadyCount = readyForTea;

      if (previews.length === 0) {
        if (calmAimers.length >= 2 || state.wave === 4 || (state.drill.active && state.drill.step === 5)) {
          for (var k = 0; k < calmAimers.length; k++) {
            previews.push(calmAimers[k]);
          }
        }
      }

      var cellMap = {};
      for (var pIdx = 0; pIdx < previews.length; pIdx++) {
        var pr = previews[pIdx];
        for (var ci = 0; ci < pr.cells.length; ci++) {
          var cell = pr.cells[ci];
          var key = cell.r + ',' + cell.c;
          if (!cellMap[key]) cellMap[key] = [];
          cellMap[key].push({ pIdx: pIdx, cellIdx: ci, r: cell.r, c: cell.c, isHappy: cell.isHappyCell });
        }
      }

      var chosenKeys = {};
      var hKey = state.happy.r + ',' + state.happy.c;
      if (cellMap[hKey] && cellMap[hKey].length >= 2) {
        chosenKeys[hKey] = cellMap[hKey];
      } else {
        for (var k2 in cellMap) {
          if (Object.prototype.hasOwnProperty.call(cellMap, k2) && cellMap[k2].length >= 2) {
            chosenKeys[k2] = cellMap[k2];
            break;
          }
        }
      }

      for (var ck in chosenKeys) {
        if (!Object.prototype.hasOwnProperty.call(chosenKeys, ck)) continue;
        var hits = chosenKeys[ck];
        var activeCount = 0;
        for (var hi = 0; hi < hits.length; hi++) {
          var pObj = previews[hits[hi].pIdx];
          if (pObj.isCharging) activeCount++;
          if (pObj.truncateAtIndex === -1 || hits[hi].cellIdx < pObj.truncateAtIndex) {
            pObj.truncateAtIndex = hits[hi].cellIdx;
          }
        }
        crossfires.push({
          r: hits[0].r,
          c: hits[0].c,
          active: activeCount >= 2,
          count: hits.length
        });
      }

      // Honest dangerLookup: includes BOTH primary charging rays AND predicted domino continuation cells!
      var dangerLookup = {};
      var hInDanger = false;
      for (var dIdx = 0; dIdx < previews.length; dIdx++) {
        var dp = previews[dIdx];
        if (!dp.isCharging) continue;
        var maxI = dp.truncateAtIndex >= 0 ? dp.truncateAtIndex : dp.cells.length - 1;
        for (var s = 0; s <= maxI; s++) {
          var sc = dp.cells[s];
          dangerLookup[sc.r + ',' + sc.c] = true;
          if (sc.r === state.happy.r && sc.c === state.happy.c) hInDanger = true;
        }
        if (dp.truncateAtIndex < 0 && dp.dominoSegments) {
          for (var ds = 0; ds < dp.dominoSegments.length; ds++) {
            var segPts = dp.dominoSegments[ds].pts;
            for (var sp = 1; sp < segPts.length; sp++) {
              dangerLookup[segPts[sp].r + ',' + segPts[sp].c] = true;
            }
          }
        }
      }

      var safeNeighbors = [];
      var dangerNeighbors = [];
      if (hInDanger) {
        for (var dir = 0; dir < 4; dir++) {
          var nr = state.happy.r + DR[dir];
          var nc = state.happy.c + DC[dir];
          if (nr < 0 || nr >= state.size || nc < 0 || nc >= state.size) continue;
          if (state.grid[nr][nc]) continue;
          if (!dangerLookup[nr + ',' + nc]) {
            safeNeighbors.push({ r: nr, c: nc, dir: dir });
          } else {
            dangerNeighbors.push({ r: nr, c: nc, dir: dir });
          }
        }
      }

      state.previews = previews;
      state.crossfires = crossfires;
      state.safeNeighbors = safeNeighbors;
      state.dangerNeighbors = dangerNeighbors;
      computeCoachState();
    }

    // =========================================================================
    // LAUNCH, DOMINO, IRON SHATTER & CROSSFIRE DETONATION
    // =========================================================================
    function grantProjectileLaunchCredit(p, gx, gy) {
      if (!p || p.rewardGranted) return;
      p.rewardGranted = true;

      // Zero AFK score inflation: passive auto-fired chains without player action grant 0 points/serene/chain!
      if (!state.wavePlayerActed || !p.playerInitiated) {
        return;
      }

      state.stepCleared++;
      state.waveClearedCount++;
      state.totalCleared++;
      if (state.stepCleared > state.maxSingleChain) {
        state.maxSingleChain = state.stepCleared;
      }

      audio.playChainPop(state.stepCleared - 1);
      addScore(35 + state.stepCleared * 12);
      addSereneMeter(6);

      var cx = gx != null ? gx : p.c;
      var cy = gy != null ? gy : p.r;
      if (state.stepCleared === 4 || state.stepCleared === 6 || state.stepCleared === 9 || state.stepCleared === 12) {
        var stamp = getInkStampForChain(state.stepCleared);
        spawnCallout(stamp, cx, cy - 0.35, state.stepCleared >= 9 ? 'hero' : 'ink', 1.15);
      }

      // Instant 3-second Wave-1 climax stamp the moment the final 3rd arrow triggers!
      if (state.wave === 1 && !state.wave1HeroStamped && state.stepCleared >= 3) {
        var anyLeftOnW1 = false;
        for (var w1i = 0; w1i < state.entities.length; w1i++) {
          var w1e = state.entities[w1i];
          if (w1e.alive && (w1e.type === 'ARROW' || w1e.type === 'PAIR' || w1e.type === 'IRON')) {
            anyLeftOnW1 = true;
            break;
          }
        }
        if (!anyLeftOnW1) {
          state.wave1HeroStamped = true;
          state.camZoom = 1.038;
          spawnCallout('一退清全场！', (state.size - 1) * 0.5, (state.size - 1) * 0.44, 'hero', 1.45);
          burstTeaLeaves((state.size - 1) * 0.5, (state.size - 1) * 0.5, 16);
        }
      }
    }

    function launchEntity(ent, opts) {
      if (!ent || !ent.alive) return null;
      opts = opts || {};
      ent.alive = false;
      if (state.grid[ent.r][ent.c] === ent) {
        state.grid[ent.r][ent.c] = null;
      }

      var chainDepth = opts.chainDepth || 0;
      var isPlayerInit = opts.playerInitiated !== undefined
        ? !!opts.playerInitiated
        : !!(opts.playerDodged || opts.playerGrazed || opts.fromTap);
      var proj = {
        id: nextEntityId++,
        entityType: ent.type,
        r: ent.r,
        c: ent.c,
        originR: ent.r,
        originC: ent.c,
        originDir: ent.dir,
        dir: ent.dir,
        progress: 0,
        speed: opts.speed || (opts.isBlazing ? 15.6 : 12.6),
        isBlazing: !!opts.isBlazing,
        pierceLeft: opts.pierceLeft != null ? opts.pierceLeft : (opts.isBlazing ? 2 : 0),
        momentum: opts.momentum || 0,
        chainDepth: chainDepth,
        chainIgnited: !!opts.chainIgnited,
        isRespawned: !!ent.isRespawned,
        respawnCount: ent.respawnCount || 0,
        autoFired: !!opts.autoFired,
        playerDodged: !!opts.playerDodged,
        playerGrazed: !!opts.playerGrazed,
        playerInitiated: isPlayerInit,
        grazeCredited: !!opts.grazeCredited,
        fromDomino: !!opts.fromDomino,
        fromTap: !!opts.fromTap,
        rewardGranted: false,
        bounces: 0,
        crossfireGroup: opts.crossfireGroup || 0,
        crossfireTargetR: opts.crossfireTargetR != null ? opts.crossfireTargetR : -1,
        crossfireTargetC: opts.crossfireTargetC != null ? opts.crossfireTargetC : -1,
        crossfireWait: 0,
        coyoteTimer: 0,
        coyoteR: -1,
        coyoteC: -1,
        done: false,
        trailX: [ent.c, 0, 0, 0, 0, 0],
        trailY: [ent.r, 0, 0, 0, 0, 0],
        trailCount: 1
      };

      // Defer launch score & serene gauge whenever the arrow auto-fired, was respawned
      // by anti-deadlock, or iron shields remain (prevents harmless bounce/exit farming!)
      var deferReward = !!(proj.autoFired || proj.isRespawned || !proj.playerInitiated || hasLivingIron());
      if (!deferReward) {
        grantProjectileLaunchCredit(proj, ent.c, ent.r);
      }

      state.flying.push(proj);
      spawnParticle('spark', ent.c, ent.r, -DC[ent.dir] * 1.4, -DR[ent.dir] * 1.4, 0.14, 0.24, proj.isBlazing ? '#f5b731' : '#e06b4f');
      computePreviews();
      return proj;
    }

    function queueDomino(ent, delaySec, opts) {
      if (!ent || !ent.alive) return;
      if (ent.chargeState === 'QUEUED_DOMINO') return;
      ent.chargeState = 'QUEUED_DOMINO';
      state.dominoQueue.push({
        ent: ent,
        timer: Math.max(0, delaySec),
        opts: opts || {}
      });

      // Instant Wave-1 climax seal the moment the final 3rd arrow gets tagged in the 1-swipe chain!
      if (state.wave === 1 && !state.wave1HeroStamped && state.stepCleared >= 2) {
        var anyCalmLeft = false;
        for (var q1 = 0; q1 < state.entities.length; q1++) {
          var qe = state.entities[q1];
          if (qe.alive && qe.chargeState !== 'QUEUED_DOMINO' && (qe.type === 'ARROW' || qe.type === 'PAIR' || qe.type === 'IRON')) {
            anyCalmLeft = true;
            break;
          }
        }
        if (!anyCalmLeft) {
          state.wave1HeroStamped = true;
          state.camZoom = 1.038;
          spawnCallout('一退清全场！', (state.size - 1) * 0.5, (state.size - 1) * 0.44, 'hero', 1.45);
          burstTeaLeaves((state.size - 1) * 0.5, (state.size - 1) * 0.5, 16);
        }
      }
    }

    function triggerPairPartnerSplit(ent, opts, excludeIds) {
      if (!ent || ent.type !== 'PAIR' || !ent.partnerId) return;
      if (excludeIds && excludeIds[ent.partnerId]) return;
      var partner = findEntityById(ent.partnerId);
      if (!partner || !partner.alive || partner.chargeState === 'QUEUED_DOMINO') return;
      if (audio.playPairSplit) audio.playPairSplit();
      else if (audio.playBrassClasp) audio.playBrassClasp();
      var o = opts || {};
      queueDomino(partner, 0.028, {
        momentum: o.momentum || 0,
        chainDepth: o.chainDepth || 0,
        chainIgnited: true,
        fromDomino: !o.autoFired,
        autoFired: !!o.autoFired,
        playerDodged: !!o.playerDodged,
        playerGrazed: !!o.playerGrazed,
        playerInitiated: o.playerInitiated !== undefined ? !!o.playerInitiated : !o.autoFired,
        isBlazing: !!o.isBlazing,
        pierceLeft: o.isBlazing ? Math.max(1, o.pierceLeft || 1) : 0,
        speed: o.speed || (o.isBlazing ? 15.6 : 12.6)
      });
    }

    function triggerIronCrack(ironEnt, momentum, chainDepth, impactDir, playerInitiated, stalemateFinish) {
      if (!ironEnt || !ironEnt.alive || ironEnt.ironState === 'CRACKING') return;
      ironEnt.ironState = 'CRACKING';
      ironEnt.crackTimer = IRON_CRACK_TELEGRAPH;
      ironEnt.crackMomentum = (momentum || 1) + 1;
      ironEnt.crackDepth = (chainDepth || 0) + 1;
      ironEnt.crackPlayerInitiated = playerInitiated !== undefined ? !!playerInitiated : state.wavePlayerActed;
      ironEnt.stalemateFinish = !!stalemateFinish;
      ironEnt.crackPunchX = impactDir != null ? DC[impactDir] * 4.2 : 0;
      ironEnt.crackPunchY = impactDir != null ? DR[impactDir] * 4.2 : 3.8;
      spawnParticle('spark', ironEnt.c, ironEnt.r, 0, -1.2, 0.18, 0.2, '#fff5d4');
    }

    function finishIronShatter(ironEnt) {
      if (!ironEnt || !ironEnt.alive) return;
      ironEnt.alive = false;
      if (state.grid[ironEnt.r][ironEnt.c] === ironEnt) {
        state.grid[ironEnt.r][ironEnt.c] = null;
      }

      if (state.wave === 3) {
        state.w3TutorialGrazeDone = true;
      }

      var pInit = !!ironEnt.crackPlayerInitiated && state.wavePlayerActed;
      if (ironEnt.stalemateFinish) {
        if (state.wavePlayerActed) {
          state.waveClearedCount++;
          state.totalCleared++;
          addScore(30);
        }
      } else if (pInit) {
        state.stepCleared++;
        state.waveClearedCount++;
        state.totalCleared++;
        if (state.stepCleared > state.maxSingleChain) {
          state.maxSingleChain = state.stepCleared;
        }
        addScore(90 + state.stepCleared * 15);
        addSereneMeter(12);
      }

      audio.playIronShatter();
      burstShards(ironEnt.c, ironEnt.r, '#535a64', 10);
      spawnParticle('ring', ironEnt.c, ironEnt.r, 0, 0, 1.35, 0.3, '#f0b63a', '#fff6dc');
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.032);
      state.camZoom = Math.max(state.camZoom, 1.018);
      addCamPunch(ironEnt.crackPunchX || 0, ironEnt.crackPunchY || 3.8);
      state.shakeTimer = Math.max(state.shakeTimer, 0.14);
      state.shakeMag = Math.max(state.shakeMag, 4.5);

      // 4-neighbor orthogonal shockwave (immune to H!)
      for (var d = 0; d < 4; d++) {
        var nr = ironEnt.r + DR[d];
        var nc = ironEnt.c + DC[d];
        var nb = gridAt(nr, nc);
        if (!nb || !nb.alive) continue;
        if (nb.type === 'ARROW' || nb.type === 'PAIR') {
          queueDomino(nb, DOMINO_STAGGER, {
            momentum: ironEnt.crackMomentum || 2,
            chainDepth: ironEnt.crackDepth || 1,
            chainIgnited: true,
            fromDomino: true,
            playerInitiated: pInit,
            isBlazing: false
          });
          if (nb.type === 'PAIR' && nb.partnerId) {
            var partner = findEntityById(nb.partnerId);
            if (partner && partner.alive) {
              if (audio.playPairSplit) audio.playPairSplit();
              queueDomino(partner, DOMINO_STAGGER * 1.4, {
                momentum: ironEnt.crackMomentum || 2,
                chainDepth: ironEnt.crackDepth || 1,
                chainIgnited: true,
                fromDomino: true,
                playerInitiated: pInit
              });
            }
          }
        } else if (nb.type === 'IRON') {
          triggerIronCrack(nb, ironEnt.crackMomentum || 2, ironEnt.crackDepth || 1, null, pInit, ironEnt.stalemateFinish);
        }
      }
      computePreviews();
    }

    function detonateCrossfire(cr, cc, involvedProjs) {
      // Safety guard: NEVER detonate Crossfire on top of H's current square!
      if (cr === state.happy.r && cc === state.happy.c) return;

      var sumDC = 0;
      var sumDR = 0;
      var anyPlayerInit = false;
      for (var i = 0; i < involvedProjs.length; i++) {
        var ip = involvedProjs[i];
        if (ip.playerInitiated) anyPlayerInit = true;
        grantProjectileLaunchCredit(ip, cc, cr);
        sumDC += DC[ip.dir];
        sumDR += DR[ip.dir];
        if (!ip.done) {
          ip.done = true;
          var ang = (Math.PI * 2 * i) / Math.max(2, involvedProjs.length) + 0.55;
          spawnSpinoff(cc, cr, Math.cos(ang) * 4.4, Math.sin(ang) * 3.2 - 3.6, ip.entityType, ip.dir, true);
        }
      }

      var cfAllowed = anyPlayerInit && state.wavePlayerActed;
      if (cfAllowed) {
        var cfIdx = state.waveCrossfireRewards;
        state.waveCrossfireRewards++;
        if (cfIdx === 0) {
          state.crossfireCount++;
          bumpStreak();
          addScore(180 + state.stepCleared * 25);
          addSereneMeter(28);
        } else if (cfIdx === 1) {
          state.crossfireCount++;
          addScore(Math.round((180 + state.stepCleared * 25) * 0.45));
          addSereneMeter(12);
        }
      }
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.07);
      state.camZoom = 1.044;
      addCamPunch(sumDC * 3.8, sumDR !== 0 ? sumDR * 3.8 : 4.8);
      state.shakeTimer = 0.24;
      state.shakeMag = 7.0;

      audio.playCrossfireBlast();
      burstTeaLeaves(cc, cr, 12);
      burstShards(cc, cr, '#e6a825', 10);
      spawnParticle('ring', cc, cr, 0, 0, 2.35, 0.44, '#d1422c', '#f5c249');
      spawnCallout('火气互抵！', cc, cr - 0.5, 'hero', 1.25);

      // Blast footprint: 3x3 box around (cr, cc) + 4-way 2-cell cross (immune to H!)
      var blastCells = [];
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          blastCells.push({ r: cr + dr, c: cc + dc, dist: Math.abs(dr) + Math.abs(dc) });
        }
      }
      var crossExt = [
        { r: cr - 2, c: cc, dist: 2 },
        { r: cr + 2, c: cc, dist: 2 },
        { r: cr, c: cc - 2, dist: 2 },
        { r: cr, c: cc + 2, dist: 2 }
      ];
      for (var ce = 0; ce < crossExt.length; ce++) blastCells.push(crossExt[ce]);

      for (var b = 0; b < blastCells.length; b++) {
        var bc = blastCells[b];
        var ent = gridAt(bc.r, bc.c);
        if (!ent || !ent.alive) continue;
        if (ent.type === 'IRON') {
          triggerIronCrack(ent, 3, 2, null, cfAllowed, false);
        } else if (ent.type === 'ARROW' || ent.type === 'PAIR') {
          queueDomino(ent, 0.03 + bc.dist * DOMINO_STAGGER, {
            momentum: 2,
            chainDepth: 2,
            chainIgnited: true,
            fromDomino: true,
            playerInitiated: cfAllowed,
            isBlazing: true,
            pierceLeft: 1,
            speed: 14.8
          });
          if (ent.type === 'PAIR' && ent.partnerId) {
            var partner = findEntityById(ent.partnerId);
            if (partner && partner.alive) {
              if (audio.playPairSplit) audio.playPairSplit();
              queueDomino(partner, 0.05 + bc.dist * DOMINO_STAGGER, {
                momentum: 2,
                chainDepth: 2,
                chainIgnited: true,
                fromDomino: true,
                playerInitiated: cfAllowed,
                isBlazing: true,
                pierceLeft: 1,
                speed: 14.8
              });
            }
          }
        }
      }
      computePreviews();
    }

    // =========================================================================
    // PLAYER ACTIONS: 0ms BLIND SWIPE, TEA-TAUNT, TAP REFLECTOR/ARROW/PAIR
    // =========================================================================
    function applyGoldenGrazeFeedback(gx, gy, isRespawned) {
      if (state.wave === 3) {
        state.w3TutorialGrazeDone = true;
      }
      clearWarnCallouts();

      // Strong per-wave diminishing returns & respawned-arrow anti-farming cap
      var rewardIdx = state.waveGrazeRewards;
      state.waveGrazeRewards++;

      if (isRespawned) {
        // Respawned anti-softlock arrows still blaze to break iron, but CANNOT farm infinite score/streak/serene!
        if (rewardIdx === 0) {
          state.grazeCount++;
          addScore(25);
          addSereneMeter(8);
        }
      } else if (rewardIdx === 0) {
        state.grazeCount++;
        bumpStreak();
        addScore(80);
        addSereneMeter(24);
      } else if (rewardIdx === 1) {
        state.grazeCount++;
        addScore(40);
        addSereneMeter(10);
      } else if (rewardIdx === 2) {
        addScore(20);
        addSereneMeter(4);
      }
      // rewardIdx >= 3: 0 score, 0 streak, 0 serene, 0 grazeCount (prevents W3/W4 oscillation farming!)

      state.hitstopTimer = Math.max(state.hitstopTimer, 0.058);
      state.camZoom = 1.032;
      audio.playGraze();
      burstTeaLeaves(gx, gy, 10);
      spawnCallout(rewardIdx >= 3 ? '暴走触发！' : '擦肩退让！', gx, gy - 0.42, 'gold', 0.95);
    }

    function applyTeaTauntPulse(anchorR, anchorC) {
      var ar = anchorR != null ? anchorR : state.happy.r;
      var ac = anchorC != null ? anchorC : state.happy.c;
      var group = nextTauntGroup++;
      var provoked = 0;
      var provokedIds = [];
      var teaChargeDur = GOLDEN_WINDOW + 0.45; // 0.45s orange lock-on -> 1.25s gold window!
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState === 'QUEUED_DOMINO') continue;
        var res = traceRayToCell(e, ar, ac, false, -1);
        if (res.hit) {
          provokedIds.push(e.id);
          if (e.chargeState === 'CHARGING' && e.chargeTime <= GOLDEN_WINDOW) {
            e.tauntGroup = group;
            provoked++;
            continue;
          }
          e.chargeState = 'CHARGING';
          e.chargeMax = teaChargeDur;
          e.chargeTime = teaChargeDur;
          e.chargePhase = computeChargePhase(e);
          e.goldenCue1 = false;
          e.goldenCue2 = false;
          e.tauntGroup = group;
          state.waveHadIronOrAngry = true;
          provoked++;
          spawnParticle('steam', e.c, e.r - 0.35, 0, -1.2, 0.14, 0.4, '#faf6ec');
        }
      }
      state.teaBait.active = true;
      state.teaBait.r = ar;
      state.teaBait.c = ac;
      state.teaBait.timer = TEA_BAIT_VISUAL_DUR;
      state.teaBait.maxTimer = TEA_BAIT_VISUAL_DUR;
      state.teaBait.targetCount = provoked;
      state.teaBait.targetIds = provokedIds;
      if (provoked > 0) {
        computePreviews();
      }
      return provoked;
    }

    function executeSidestep(dir) {
      if (state.mode === 'TITLE_LIVE') {
        // Direct swipe on live Title board enters Wave 1 immediately without yanking board away
        beginPlay(true);
      }
      if (state.mode !== 'PLAYING') return false;

      if (state.hitstopTimer > 0) {
        state.bufferedSwipeDir = dir;
        state.bufferedSwipeTimer = INPUT_BUFFER_SEC;
        return true;
      }

      var oldR = state.happy.r;
      var oldC = state.happy.c;
      var nr = oldR + DR[dir];
      var nc = oldC + DC[dir];

      if (nr < 0 || nr >= state.size || nc < 0 || nc >= state.size) {
        return false;
      }

      // Interactive Drill guardrails: guide mistakes with instant friendly feedback, NEVER softlock!
      if (state.drill.active) {
        if (state.drill.stepSuccess) return false;
        if (state.drill.step === 1 && nr === 2) {
          spawnCallout('还在虚线路线上！向上或向下让开', oldC, oldR - 0.5, 'warn', 0.95);
          audio.playBlockedBump();
          return false;
        }
        if (state.drill.step === 4) {
          var d4Ref = gridAt(2, 4);
          if (d4Ref && d4Ref.alive && d4Ref.slash === '/') {
            d4Ref.wiggleTimer = 0.25;
            d4Ref.bouncePop = 1.0;
            spawnCallout('先点亮圈蓝牌翻面改道！', d4Ref.c, d4Ref.r - 0.5, 'tea', 1.05);
            audio.playBlockedBump();
            return false;
          }
        }
        if (state.drill.step === 5 && !state.drill.teaUsed) {
          spawnCallout('先点主角或按空格喝茶引箭！', oldC, oldR - 0.5, 'tea', 1.05);
          audio.playBlockedBump();
          return false;
        }
        if ((state.drill.step === 3 || (state.drill.step === 5 && state.drill.teaUsed)) &&
            ((nr === 2 && nc === 1) || (nr === 1 && nc === 2))) {
          spawnCallout('往绿色安全格（右/下）滑步让开！', oldC, oldR - 0.5, 'gold', 1.0);
          audio.playBlockedBump();
          return false;
        }
      }

      var targetEnt = state.grid[nr][nc];
      var politeSwap = false;
      if (targetEnt && targetEnt.alive) {
        var hasEmpty = false;
        for (var ed = 0; ed < 4; ed++) {
          var er = oldR + DR[ed];
          var ec = oldC + DC[ed];
          if (er >= 0 && er < state.size && ec >= 0 && ec < state.size && !state.grid[er][ec]) {
            hasEmpty = true;
            break;
          }
        }
        if (!hasEmpty && (targetEnt.type === 'ARROW' || targetEnt.type === 'PAIR') && targetEnt.chargeState === 'CALM') {
          politeSwap = true;
        } else {
          return false;
        }
      }

      // If fast player cancels Tea-Taunt within <90ms, settle the taunt
      // synchronously against the locked original anchor BEFORE sidestepping!
      if (state.happy.teaTriggerTimer > 0) {
        var anc = state.happy.teaAnchor || { r: oldR, c: oldC };
        state.happy.teaTriggerTimer = 0;
        state.happy.teaAnchor = null;
        applyTeaTauntPulse(anc.r, anc.c);
      }

      state.happy.teaTimer = 0;
      state.wavePlayerActed = true;
      state.graceTimer = 0;
      state.resumeFreezeTimer = 0;
      if (state.wave === 1) state.hintWave1Done = true;

      if (state.flying.length === 0 && state.dominoQueue.length === 0) {
        state.stepCleared = 0;
      }

      // Instant 0ms logical coordinate update + 110ms springy visual glide with directional stretch
      state.happy.fromX = state.happy.vx;
      state.happy.fromY = state.happy.vy;
      state.happy.r = nr;
      state.happy.c = nc;
      state.happy.slideT = 0;
      state.happy.slideDir = dir;
      state.happy.landSquash = 0;
      addCamPunch(DC[dir] * 3.4, DR[dir] * 3.4);

      if (politeSwap && targetEnt) {
        state.grid[nr][nc] = null;
        targetEnt.r = oldR;
        targetEnt.c = oldC;
        state.grid[oldR][oldC] = targetEnt;
        spawnCallout('礼貌借过', nc, nr - 0.4, 'ink', 0.85);
        if (audio.playPoliteExcuse) audio.playPoliteExcuse();
        else audio.playSidestep();
      } else {
        audio.playSidestep();
      }

      if (state.sereneTimer > 0 && !politeSwap) {
        dropSpeedPad(oldR, oldC);
      }

      // 1. Resolve Late Coyote Graze (and Coyote Crossfire!) on vacated (oldR, oldC)
      var coyoteProjs = [];
      var coyoteAnyRespawned = false;
      var coyoteNeedsGrazeCredit = false;
      for (var fi = 0; fi < state.flying.length; fi++) {
        var fp = state.flying[fi];
        if (!fp.done && fp.coyoteTimer > 0 && fp.coyoteR === oldR && fp.coyoteC === oldC) {
          fp.coyoteTimer = 0;
          fp.playerDodged = true;
          fp.playerGrazed = true;
          fp.playerInitiated = true;
          fp.isBlazing = true;
          fp.pierceLeft = Math.max(fp.pierceLeft, 2);
          fp.speed = Math.max(fp.speed, 16.0);
          fp.r = oldR;
          fp.c = oldC;
          fp.progress = 0.08;
          if (!fp.grazeCredited) {
            fp.grazeCredited = true;
            coyoteNeedsGrazeCredit = true;
          }
          if (fp.isRespawned) coyoteAnyRespawned = true;
          coyoteProjs.push(fp);
        }
      }
      var triggeredGraze = false;
      if (coyoteProjs.length > 0) {
        triggeredGraze = true;
        if (coyoteNeedsGrazeCredit) {
          applyGoldenGrazeFeedback(oldC, oldR, coyoteAnyRespawned);
        }
        if (coyoteProjs.length >= 2) {
          // Player actively dodged out of dual arrows during the coyote window -> Crossfire at vacated cell!
          detonateCrossfire(oldR, oldC, coyoteProjs);
        } else {
          // If single coyote arrow has a crossfireGroup sibling still flying to (oldR, oldC), pause briefly to collide!
          var sole = coyoteProjs[0];
          if (sole.crossfireGroup > 0 && sole.crossfireTargetR === oldR && sole.crossfireTargetC === oldC) {
            var hasSib = false;
            for (var sj = 0; sj < state.flying.length; sj++) {
              var sib = state.flying[sj];
              if (sib !== sole && !sib.done && sib.crossfireGroup === sole.crossfireGroup) {
                hasSib = true;
                break;
              }
            }
            if (hasSib) {
              sole.progress = 0;
              sole.crossfireWait = 0.095;
            }
          }
        }
      }

      // 2. Check all CHARGING arrows whose refracted trajectory passed through vacated (oldR, oldC)
      var aimedAtOldH = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState !== 'CHARGING') continue;
        var res = traceRayToCell(e, oldR, oldC, false, -1);
        if (res.hit) {
          aimedAtOldH.push({ ent: e, dist: res.dist });
        }
      }

      if (aimedAtOldH.length >= 2) {
        var maxDist = 0;
        var anyGolden = false;
        var allRespawned = true;
        for (var a = 0; a < aimedAtOldH.length; a++) {
          if (aimedAtOldH[a].dist > maxDist) maxDist = aimedAtOldH[a].dist;
          if (aimedAtOldH[a].ent.chargeTime <= GOLDEN_WINDOW + EARLY_GRAZE_GRACE) anyGolden = true;
          if (!aimedAtOldH[a].ent.isRespawned) allRespawned = false;
        }
        var meetTime = Math.max(0.14, maxDist / 13.5);
        var cfGroup = nextCrossfireGroup++;

        if (anyGolden && !triggeredGraze) {
          applyGoldenGrazeFeedback(oldC, oldR, allRespawned);
        } else if (!triggeredGraze && state.waveGrazeRewards < 2 && !allRespawned) {
          state.waveGrazeRewards++;
          state.grazeCount++;
          addSereneMeter(16);
        }

        var launchedIds = {};
        for (var b0 = 0; b0 < aimedAtOldH.length; b0++) {
          launchedIds[aimedAtOldH[b0].ent.id] = true;
        }
        for (var b = 0; b < aimedAtOldH.length; b++) {
          var item = aimedAtOldH[b];
          var matchedSpeed = Math.max(4.5, item.dist / meetTime);
          var launchOpts = {
            speed: matchedSpeed,
            isBlazing: anyGolden,
            pierceLeft: anyGolden ? 2 : 0,
            chainIgnited: true,
            playerDodged: true,
            playerGrazed: anyGolden,
            playerInitiated: true,
            grazeCredited: anyGolden,
            crossfireGroup: cfGroup,
            crossfireTargetR: oldR,
            crossfireTargetC: oldC
          };
          launchEntity(item.ent, launchOpts);
          triggerPairPartnerSplit(item.ent, launchOpts, launchedIds);
        }
      } else if (aimedAtOldH.length === 1) {
        var single = aimedAtOldH[0].ent;
        var inGolden = single.chargeTime <= (GOLDEN_WINDOW + EARLY_GRAZE_GRACE);
        if (inGolden && !triggeredGraze) {
          applyGoldenGrazeFeedback(oldC, oldR, !!single.isRespawned);
        }
        var singleOpts = {
          speed: inGolden ? 15.8 : 12.6,
          isBlazing: inGolden,
          pierceLeft: inGolden ? 2 : 0,
          chainIgnited: true,
          playerDodged: true,
          playerGrazed: inGolden,
          playerInitiated: true,
          grazeCredited: inGolden
        };
        launchEntity(single, singleOpts);
        triggerPairPartnerSplit(single, singleOpts, null);
      }

      // Drill Step 2 & Wave 3 tutorial safety: stepping back onto bait cell re-arms orange -> gold cleanly!
      if ((state.drill.active && state.drill.step === 2) || (state.wave === 3 && !state.w3TutorialGrazeDone)) {
        for (var w3i = 0; w3i < state.entities.length; w3i++) {
          var w3e = state.entities[w3i];
          if (!w3e.alive || w3e.type !== 'ARROW') continue;
          if (traceRayToCell(w3e, state.happy.r, state.happy.c, false, -1).hit) {
            if (w3e.chargeState !== 'CHARGING') {
              w3e.chargeState = 'CHARGING';
              w3e.chargeMax = state.drill.active ? 1.75 : 2.40;
              w3e.chargeTime = state.drill.active ? 1.65 : 2.40;
              w3e.goldenCue1 = false;
              w3e.goldenCue2 = false;
            } else if (w3e.chargeTime < GOLDEN_WINDOW + 0.40) {
              w3e.chargeTime = Math.max(w3e.chargeTime, state.drill.active ? 1.65 : (GOLDEN_WINDOW + 0.50));
              w3e.chargeMax = Math.max(w3e.chargeMax, w3e.chargeTime);
              w3e.goldenCue2 = false;
            }
            w3e.chargePhase = computeChargePhase(w3e);
          }
        }
      }

      computePreviews();
      state.uiDirty = true;
      return true;
    }

    function tryTeaTaunt() {
      if (state.mode === 'TITLE_LIVE') {
        beginPlay(true);
      }
      if (state.mode !== 'PLAYING') return false;
      // Keyboard convenience in Drill Step 4a: Space flips the highlighted blue tile if not yet flipped!
      if (state.drill.active && state.drill.step === 4) {
        var d4Ref = gridAt(2, 4);
        if (d4Ref && d4Ref.alive && d4Ref.slash === '/') {
          return tapCell(2, 4);
        }
      }
      if (state.happy.teaCooldown > 0) return false;

      state.wavePlayerActed = true;
      state.graceTimer = 0;
      state.resumeFreezeTimer = 0;
      if (state.wave === 4) state.hintWave4Taunted = true;
      if (state.drill.active && state.drill.step === 5) {
        state.drill.teaUsed = true;
      }

      // Lock Tea-Taunt anchor immediately on tap
      var anchorR = state.happy.r;
      var anchorC = state.happy.c;
      state.happy.teaAnchor = { r: anchorR, c: anchorC };
      state.happy.teaTimer = 0.45;
      state.happy.teaCooldown = 0.35;
      state.happy.teaTriggerTimer = 0.09;

      // Count how many arrows currently aim at the locked anchor for gated whistle & visible lure ring!
      var targetCount = 0;
      var previewIds = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState === 'QUEUED_DOMINO') continue;
        if (traceRayToCell(e, anchorR, anchorC, false, -1).hit) {
          targetCount++;
          previewIds.push(e.id);
        }
      }

      state.teaBait.active = true;
      state.teaBait.r = anchorR;
      state.teaBait.c = anchorC;
      state.teaBait.timer = TEA_BAIT_VISUAL_DUR;
      state.teaBait.maxTimer = TEA_BAIT_VISUAL_DUR;
      state.teaBait.targetCount = targetCount;
      state.teaBait.targetIds = previewIds;

      // Condition-gated kettle whistle (only hisses if targetCount > 0)
      audio.playTeaTaunt(targetCount > 0);
      spawnParticle('ring', anchorC, anchorR, 0, 0, targetCount >= 2 ? 1.65 : 1.35, 0.42, targetCount >= 2 ? '#e6a825' : '#4f9468', '#faf6ec');

      // Clear, honest Tea-Bait callouts
      if (state.drill.active && state.drill.step === 5 && targetCount >= 2) {
        spawnCallout('喝茶引箭成功！双箭已锁定！', anchorC, anchorR - 0.55, 'gold', 1.25);
        burstTeaLeaves(anchorC, anchorR, 10);
      } else if (targetCount === 0) {
        spawnCallout('茶香已放 · 此格无箭瞄准', anchorC, anchorR - 0.5, 'tea', 0.95);
      } else if (targetCount === 1) {
        spawnCallout('茶香引流 1 箭！', anchorC, anchorR - 0.5, 'tea', 0.95);
      } else if (targetCount === 2) {
        spawnCallout('茶香双锁定 · 快滑步！', anchorC, anchorR - 0.55, 'gold', 1.15);
        burstTeaLeaves(anchorC, anchorR, 6);
      } else {
        spawnCallout('三路齐聚 · 快滑步引爆！', anchorC, anchorR - 0.55, 'hero', 1.2);
        burstTeaLeaves(anchorC, anchorR, 10);
      }
      computePreviews();
      state.uiDirty = true;
      return true;
    }

    function tapCell(r, c) {
      if (r < 0 || r >= state.size || c < 0 || c >= state.size) return false;

      if (state.mode === 'TITLE_LIVE') {
        beginPlay(true);
      }
      if (state.mode !== 'PLAYING') return false;

      // 1. Tap Happy protagonist -> Tea-Taunt!
      if (r === state.happy.r && c === state.happy.c) {
        return tryTeaTaunt();
      }

      var ent = state.grid[r][c];
      if (!ent || !ent.alive) return false;
      state.wavePlayerActed = true;
      state.resumeFreezeTimer = 0;

      // 2. Tap Reflector -> 1-tap '/' <-> '\' flip with rapid-click debounce & NEVER moves player!
      if (ent.type === 'REFLECTOR') {
        if (ent.flipLockTimer > 0) {
          return true;
        }
        ent.prevSlash = ent.slash;
        ent.slash = ent.slash === '/' ? '\\' : '/';
        ent.flipAnim = 0;
        ent.flipLockTimer = REFLECTOR_FLIP_COOLDOWN;
        ent.bouncePop = 1.0;
        if (state.wave === 2) state.hintWave2Tapped = true;
        if (state.drill.active && state.drill.step === 4) {
          state.drill.flipped = (ent.slash === '\\');
          if (state.drill.flipped) {
            spawnCallout('改道成功！路线已拐向目标！', c, r - 0.55, 'gold', 1.15);
            burstTeaLeaves(c, r, 6);
          }
        }
        state.reflectorFlashTimer = 1.6;
        // On teaching reflector waves (W2/W5), give comfortable breathing room after flipping so player isn't shot mid-tap!
        if (state.wave === 2 || state.wave === 5) {
          for (var rf = 0; rf < state.entities.length; rf++) {
            var rfe = state.entities[rf];
            if (rfe.alive && rfe.chargeState === 'CHARGING' && rfe.chargeTime < 2.20) {
              rfe.chargeTime = 2.20;
              rfe.chargeMax = Math.max(rfe.chargeMax, 2.20);
              rfe.chargePhase = computeChargePhase(rfe);
            }
          }
        }
        audio.playReflectorFlip();
        spawnParticle('spark', c, r, 0, -1.0, 0.14, 0.24, '#faf6ec');
        computePreviews();
        return true;
      }

      // 3. ALL Bonded PAIR tiles are locked against direct manual tap
      if (ent.type === 'PAIR') {
        ent.wiggleTimer = 0.26;
        var partner = ent.partnerId ? findEntityById(ent.partnerId) : null;
        if (partner && partner.alive) partner.wiggleTimer = 0.26;
        if (audio.playPairBlocked) audio.playPairBlocked();
        else audio.playBlockedBump();
        var mx = partner && partner.alive ? (c + partner.c) * 0.5 : c;
        var my = partner && partner.alive ? (r + partner.r) * 0.5 : r;
        spawnParticle('spark', mx, my, 0, -0.9, 0.13, 0.22, '#e5bc63');
        spawnCallout('抱团锁死·用连锁撞开', mx, my - 0.45, 'tea', 1.0);
        return true;
      }

      // 4. Tap Normal Arrow
      if (ent.type === 'ARROW') {
        if (ent.chargeState === 'QUEUED_DOMINO') return false;
        var nr = ent.r + DR[ent.dir];
        var nc = ent.c + DC[ent.dir];
        var front = gridAt(nr, nc);
        var blockedByStatic = front && front.alive && front.type !== 'REFLECTOR';
        if (blockedByStatic) {
          state.streakTier = 0;
          state.stepCleared = 0;
          ent.wiggleTimer = 0.28;
          audio.playBlockedBump();
          spawnCallout('硬刚反弹', c, r - 0.45, 'warn', 0.85);
          state.shakeTimer = 0.12;
          state.shakeMag = 3.5;

          var nearest = null;
          var bestD = 999;
          for (var i = 0; i < state.entities.length; i++) {
            var ce = state.entities[i];
            if (!ce.alive || ce.id === ent.id || ce.type !== 'ARROW') continue;
            var dist = Math.abs(ce.r - state.happy.r) + Math.abs(ce.c - state.happy.c);
            if (dist < bestD) {
              bestD = dist;
              nearest = ce;
            }
          }
          if (nearest) {
            if (nearest.chargeState === 'CALM') {
              nearest.chargeState = 'CHARGING';
              nearest.chargeMax = 2.45;
              nearest.chargeTime = 1.95;
            } else if (nearest.chargeState === 'CHARGING') {
              nearest.chargeTime = Math.max(GOLDEN_WINDOW + 0.25, nearest.chargeTime - nearest.chargeMax * 0.25);
            }
            nearest.chargePhase = computeChargePhase(nearest);
            state.waveHadIronOrAngry = true;
          }
          computePreviews();
          state.uiDirty = true;
          return true;
        }

        // Context-aware anti-iron-softlock guidance on single tap (only block if removing ent ACTUALLY breaks a currently valid iron path!)
        if (hasLivingIron() && hasRemainingIronBreakPath(-1) && !hasRemainingIronBreakPath(ent.id)) {
          ent.wiggleTimer = 0.28;
          audio.playBlockedBump();
          if (isSingleGrazeIronContext()) {
            spawnParticle('ring', c, r, 0, 0, 1.2, 0.35, '#e6a825', '#fff6dc');
            spawnCallout('留着这支箭，等金光滑步碎铁！', c, r - 0.5, 'gold', 1.1);
          } else {
            spawnParticle('ring', state.happy.c, state.happy.r, 0, 0, 1.2, 0.35, '#1e6e54', '#faf6ec');
            spawnCallout('点主角喝茶后滑步让开', c, r - 0.5, 'tea', 1.1);
          }
          return true;
        }

        if (state.flying.length === 0 && state.dominoQueue.length === 0) {
          state.stepCleared = 0;
        }
        state.graceTimer = 0;
        launchEntity(ent, { chainIgnited: false, momentum: 0, fromTap: true, playerInitiated: true });
        return true;
      }

      return false;
    }

    // =========================================================================
    // NATURAL RED-HOT SCHEDULER WITH +0.50s ANTI-DEADLOCK STAGGER
    // =========================================================================
    function wouldSealAllEscapes(candidateEnt) {
      var covered = {};
      for (var i = 0; i < state.previews.length; i++) {
        var pr = state.previews[i];
        if (!pr.isCharging) continue;
        for (var j = 0; j < pr.cells.length; j++) {
          covered[pr.cells[j].r + ',' + pr.cells[j].c] = true;
        }
      }
      var candRay = traceRayFromArrow(candidateEnt, true);
      for (var k = 0; k < candRay.cells.length; k++) {
        covered[candRay.cells[k].r + ',' + candRay.cells[k].c] = true;
      }

      var openEscapes = 0;
      for (var d = 0; d < 4; d++) {
        var er = state.happy.r + DR[d];
        var ec = state.happy.c + DC[d];
        if (er < 0 || er >= state.size || ec < 0 || ec >= state.size) continue;
        if (state.grid[er][ec]) continue;
        if (!covered[er + ',' + ec]) openEscapes++;
      }
      return openEscapes === 0;
    }

    function tickNaturalAnger(dt) {
      if (state.graceTimer > 0 || state.resumeFreezeTimer > 0) return;
      if (state.wave === 4 && !state.wavePlayerActed) return;
      if (state.flying.length > 0 || state.dominoQueue.length > 0) {
        state.calmIdleTimer = 0;
        return;
      }

      var chargingCount = 0;
      var calmArrows = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState === 'CHARGING') chargingCount++;
        else if (e.chargeState === 'CALM') calmArrows.push(e);
      }

      if (calmArrows.length === 0) return;

      var desiredActive = state.wave >= 6 ? 2 : 1;
      if (chargingCount >= desiredActive) {
        state.calmIdleTimer = 0;
        return;
      }

      state.calmIdleTimer += dt;
      var waitNeeded = chargingCount === 0 ? 0.72 : 1.55;
      if (state.calmIdleTimer < waitNeeded) return;
      state.calmIdleTimer = 0;

      var best = null;
      var bestScore = -999;
      var calmAimedAtH = [];
      for (var j = 0; j < calmArrows.length; j++) {
        var ca = calmArrows[j];
        var ray = traceRayFromArrow(ca, true);
        if (ray.hitsHappy) calmAimedAtH.push(ca);
        var dist = Math.abs(ca.r - state.happy.r) + Math.abs(ca.c - state.happy.c);
        var sc = (ray.hitsHappy ? 100 : 0) - dist;
        if (sc > bestScore) {
          bestScore = sc;
          best = ca;
        }
      }

      if (best) {
        var dur = Math.max(GOLDEN_WINDOW + ORANGE_WINDOW + 0.35, 2.55 - Math.min(state.wave - 1, 8) * 0.05);
        // If best is a critical Crossfire arrow on an Iron board and another calm arrow also aims at H,
        // charge BOTH synchronized so natural anger sets up a clean Crossfire instead of softlocking!
        if (chargingCount === 0 && calmAimedAtH.length >= 2 && hasLivingIron() && !hasRemainingIronBreakPath(best.id)) {
          for (var c2 = 0; c2 < 2; c2++) {
            var ce2 = calmAimedAtH[c2];
            ce2.chargeState = 'CHARGING';
            ce2.chargeMax = dur;
            ce2.chargeTime = dur;
            ce2.chargePhase = computeChargePhase(ce2);
            ce2.goldenCue1 = false;
            ce2.goldenCue2 = false;
          }
          state.waveHadIronOrAngry = true;
          computePreviews();
          return;
        }

        if (chargingCount >= 1 && wouldSealAllEscapes(best)) {
          dur += 0.50;
        }
        best.chargeState = 'CHARGING';
        best.chargeMax = dur;
        best.chargeTime = dur;
        best.chargePhase = computeChargePhase(best);
        best.goldenCue1 = false;
        best.goldenCue2 = false;
        state.waveHadIronOrAngry = true;
        computePreviews();
      }
    }

    // =========================================================================
    // MAIN FIXED-CLAMPED SIMULATION STEP
    // =========================================================================
    function updateParticles(dt) {
      for (var i = 0; i < MAX_PARTICLES; i++) {
        var p = particles[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.kind === 'shard') {
          p.vy += 6.5 * dt;
        } else if (p.kind === 'teaLeaf') {
          p.vx *= (1 - 1.6 * dt);
          p.vy = p.vy * (1 - 1.4 * dt) + 0.45 * dt;
        }
      }
      for (var j = 0; j < MAX_CALLOUTS; j++) {
        var c = callouts[j];
        if (!c.active) continue;
        c.life -= dt;
        if (c.life <= 0) {
          c.active = false;
          continue;
        }
        c.y += c.vy * dt;
        c.vy *= (1 - 2.2 * dt);
      }
      for (var k = 0; k < MAX_SPINOFFS; k++) {
        var sp = spinoffs[k];
        if (!sp.active) continue;
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.active = false;
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 11.2 * dt;
        sp.rot += sp.vrot * dt;
      }
    }

    function stepFlying(dt) {
      if (state.flying.length === 0) return;

      for (var i = 0; i < state.flying.length; i++) {
        var p = state.flying[i];
        if (p.done) continue;

        // 1. Coyote late-dodge window before damaging H (standing still NEVER gets Crossfire!)
        if (p.coyoteTimer > 0) {
          p.coyoteTimer -= dt;
          if (state.happy.r !== p.coyoteR || state.happy.c !== p.coyoteC) {
            // H moved out in time! Check if another coyote projectile also converged on the vacated cell
            var vacatedR = p.coyoteR;
            var vacatedC = p.coyoteC;
            var escapedGroup = [];
            var escAnyRespawned = false;
            var escNeedsGraze = false;
            for (var ei = 0; ei < state.flying.length; ei++) {
              var ep = state.flying[ei];
              if (!ep.done && ep.coyoteTimer > 0 && ep.coyoteR === vacatedR && ep.coyoteC === vacatedC) {
                ep.coyoteTimer = 0;
                ep.playerDodged = true;
                ep.playerGrazed = true;
                ep.playerInitiated = true;
                ep.isBlazing = true;
                ep.pierceLeft = Math.max(ep.pierceLeft, 2);
                ep.speed = Math.max(ep.speed, 16.0);
                ep.r = vacatedR;
                ep.c = vacatedC;
                ep.progress = 0.08;
                if (!ep.grazeCredited) {
                  ep.grazeCredited = true;
                  escNeedsGraze = true;
                }
                if (ep.isRespawned) escAnyRespawned = true;
                escapedGroup.push(ep);
              }
            }
            if (escNeedsGraze) {
              applyGoldenGrazeFeedback(vacatedC, vacatedR, escAnyRespawned);
            }
            if (escapedGroup.length >= 2) {
              detonateCrossfire(vacatedR, vacatedC, escapedGroup);
            }
            continue;
          }
          if (p.coyoteTimer <= 0) {
            // H stood still and took the hit!
            p.done = true;
            // Cancel any free crossfire for sibling projectiles aimed at H's occupied square!
            for (var ci = 0; ci < state.flying.length; ci++) {
              var cp = state.flying[ci];
              if (cp !== p && !cp.done && cp.coyoteTimer > 0 && cp.coyoteR === p.coyoteR && cp.coyoteC === p.coyoteC) {
                cp.coyoteTimer = 0;
                cp.crossfireGroup = 0;
                cp.done = true;
                if (canRestoredArrowHelpBreakIron(cp)) {
                  restoreArrowToOrigin(cp, '', 0);
                }
              }
            }
            // Interactive Drill is always non-lethal and resets cleanly so player never gets stuck!
            if (state.drill.active) {
              if (audio.playPoliteExcuse) audio.playPoliteExcuse();
              else audio.playBlockedBump();
              burstTeaLeaves(state.happy.c, state.happy.r, 6);
              restoreArrowToOrigin(p, '演练免伤 · 再试一次！', 1.85);
              continue;
            }
            // Wave 3 very first teaching charge is non-lethal so players learn gold timing instead of dying blind!
            if (state.wave === 3 && !state.w3FirstTeachConsumed && state.happy.invulnTimer <= 0) {
              state.w3FirstTeachConsumed = true;
              state.happy.invulnTimer = GRACE_DURATION;
              state.shakeTimer = 0.14;
              state.shakeMag = 3.5;
              if (audio.playPoliteExcuse) audio.playPoliteExcuse();
              else audio.playBlockedBump();
              burstTeaLeaves(state.happy.c, state.happy.r, 8);
              spawnCallout('首波教学免伤 · 亮金再滑！', state.happy.c, state.happy.r - 0.5, 'gold', 1.25);
              if (canRestoredArrowHelpBreakIron(p)) {
                restoreArrowToOrigin(p, '', 2.55);
              }
              state.uiDirty = true;
              continue;
            }
            if (state.happy.invulnTimer <= 0) {
              state.hearts = Math.max(0, state.hearts - 1);
              state.streakTier = 0;
              state.stepCleared = 0;
              if (state.wave === 4 && hasLivingIron()) {
                state.hintWave4Taunted = false;
              }
              state.happy.hitAnimTimer = 0.55;
              state.happy.invulnTimer = HIT_INVULN_DURATION;
              state.shakeTimer = 0.22;
              state.shakeMag = 6.5;
              addCamPunch(DC[p.dir] * 7.0, DR[p.dir] * 7.0);
              if (audio.playHeroHit) audio.playHeroHit();
              else audio.playHit();
              burstShards(state.happy.c, state.happy.r, '#faf6ec', 6);
              spawnCallout('手滑接住 -1心', state.happy.c, state.happy.r - 0.5, 'warn', 0.95);
              state.uiDirty = true;
              if (state.hearts <= 0) {
                state.mode = 'GAMEOVER';
                audio.stopBgm();
                audio.playTicketStamp();
                state.uiDirty = true;
                return;
              }
            }
            // Anti-softlock: ONLY restore if restoring this arrow actually contributes to breaking a living Iron!
            if (canRestoredArrowHelpBreakIron(p)) {
              restoreArrowToOrigin(p, '', 0);
            }
          }
          continue;
        }

        // 2. Synced Crossfire brief wait (<= 95ms) at VACATED target cell for sibling arrival
        if (p.crossfireWait > 0) {
          // Guard: if H somehow stepped back onto target cell, never detonate Crossfire on H!
          if (p.crossfireTargetR === state.happy.r && p.crossfireTargetC === state.happy.c) {
            p.crossfireWait = 0;
            p.crossfireGroup = 0;
            if (state.happy.invulnTimer <= 0) {
              p.coyoteTimer = LATE_COYOTE_WINDOW;
              p.coyoteR = p.crossfireTargetR;
              p.coyoteC = p.crossfireTargetC;
              p.progress = 0.72;
            }
            continue;
          }
          p.crossfireWait -= dt;
          var siblings = [p];
          for (var si = 0; si < state.flying.length; si++) {
            var sp = state.flying[si];
            if (sp !== p && !sp.done && sp.crossfireGroup === p.crossfireGroup &&
                sp.r === p.crossfireTargetR && sp.c === p.crossfireTargetC) {
              siblings.push(sp);
            }
          }
          if (siblings.length >= 2) {
            detonateCrossfire(p.crossfireTargetR, p.crossfireTargetC, siblings);
            continue;
          }
          if (p.crossfireWait <= 0) {
            p.crossfireGroup = 0;
          } else {
            continue;
          }
        }

        // 3. Advance projectile along grid ray
        p.progress += p.speed * dt;
        var guard = 0;
        while (p.progress >= 1.0 && !p.done && guard < 4) {
          guard++;
          p.progress -= 1.0;
          var nr = p.r + DR[p.dir];
          var nc = p.c + DC[p.dir];

          if (p.trailCount < 6) {
            p.trailX[p.trailCount] = nc;
            p.trailY[p.trailCount] = nr;
            p.trailCount++;
          } else {
            for (var tr = 0; tr < 5; tr++) {
              p.trailX[tr] = p.trailX[tr + 1];
              p.trailY[tr] = p.trailY[tr + 1];
            }
            p.trailX[5] = nc;
            p.trailY[5] = nr;
          }

          // Out of bounds -> comedic dizzy spin-off exit (or anti-softlock restore ONLY if arrow can genuinely help break Iron!)
          if (nr < 0 || nr >= state.size || nc < 0 || nc >= state.size) {
            p.done = true;
            if (canRestoredArrowHelpBreakIron(p)) {
              restoreArrowToOrigin(p, isSingleGrazeIronContext() ? '重蓄中 · 等金光再滑' : '重蓄中 · 喝茶引双箭', 2.40);
            } else {
              if (!p.rewardGranted && !p.isRespawned && p.playerInitiated && (p.playerDodged || p.playerGrazed || p.fromTap || p.fromDomino)) {
                grantProjectileLaunchCredit(p, p.c, p.r);
              }
              spawnSpinoff(
                p.c + DC[p.dir] * 0.45,
                p.r + DR[p.dir] * 0.45,
                DC[p.dir] * 4.5 + (Math.random() - 0.5) * 1.4,
                DR[p.dir] * 3.0 - 3.2,
                p.entityType, p.dir, p.isBlazing
              );
            }
            break;
          }

          // Check Golden Speed Pad boost
          for (var pi = 0; pi < state.speedPads.length; pi++) {
            var pad = state.speedPads[pi];
            if (pad.r === nr && pad.c === nc && !p.isBlazing) {
              p.isBlazing = true;
              p.pierceLeft = Math.max(p.pierceLeft, 2);
              p.speed = Math.max(p.speed, 16.0);
              burstTeaLeaves(nc, nr, 6);
              audio.playGraze();
            }
          }

          // CRITICAL ORDER: Check Protagonist H collision FIRST before any Crossfire!
          // Standing still on (happy.r, happy.c) MUST enter 80ms coyote window, NEVER free Crossfire!
          if (nr === state.happy.r && nc === state.happy.c) {
            if (state.happy.invulnTimer <= 0) {
              p.coyoteTimer = LATE_COYOTE_WINDOW;
              p.coyoteR = nr;
              p.coyoteC = nc;
              p.progress = 0.72;
              break;
            } else {
              p.r = nr;
              p.c = nc;
              p.crossfireGroup = 0;
              continue;
            }
          }

          // Check synced Crossfire arrival on VACATED cell (guaranteed != H's cell!)
          if (p.crossfireGroup > 0 && nr === p.crossfireTargetR && nc === p.crossfireTargetC) {
            p.r = nr;
            p.c = nc;
            p.progress = 0;
            var partners = [p];
            var anyApproaching = false;
            for (var cj = 0; cj < state.flying.length; cj++) {
              var other = state.flying[cj];
              if (other === p || other.done || other.crossfireGroup !== p.crossfireGroup) continue;
              if (other.r === nr && other.c === nc) {
                partners.push(other);
              } else {
                anyApproaching = true;
              }
            }
            if (partners.length >= 2) {
              detonateCrossfire(nr, nc, partners);
              break;
            } else if (anyApproaching) {
              p.crossfireWait = 0.095;
              break;
            }
          }

          // Check mid-flight accidental Crossfire with another flying projectile (guaranteed != H's cell!)
          var midCollision = null;
          for (var mj = 0; mj < state.flying.length; mj++) {
            var mp = state.flying[mj];
            if (mp === p || mp.done || mp.coyoteTimer > 0) continue;
            if (mp.r === nr && mp.c === nc && mp.dir !== p.dir) {
              midCollision = mp;
              break;
            }
          }
          if (midCollision) {
            detonateCrossfire(nr, nc, [p, midCollision]);
            break;
          }

          var cell = state.grid[nr][nc];
          if (!cell || !cell.alive) {
            p.r = nr;
            p.c = nc;
            continue;
          }

          // Reflector bounce (double-sided 45 deg, max 6 bounces loop-safe!)
          if (cell.type === 'REFLECTOR') {
            p.r = nr;
            p.c = nc;
            p.bounces++;
            if (p.bounces > 6) {
              if (!p.rewardGranted && !p.isRespawned && p.playerInitiated && (p.playerDodged || p.playerGrazed || p.fromTap || p.fromDomino) &&
                  !(hasLivingIron() && !hasRemainingIronBreakPath(-1))) {
                grantProjectileLaunchCredit(p, nc, nr);
              }
              burstTeaLeaves(nc, nr, 5);
              spawnSpinoff(nc, nr, (Math.random() - 0.5) * 4, -4.5, p.entityType, p.dir, p.isBlazing);
              p.done = true;
              break;
            }
            p.dir = NS.reflectDir(p.dir, cell.slash);
            p.momentum++;
            cell.wiggleTimer = 0.14;
            cell.bouncePop = 1.0;
            audio.playReflectorFlip();
            spawnParticle('spark', nc, nr, 0, -0.8, 0.14, 0.22, '#faf6ec');
            continue;
          }

          // Iron block impact
          if (cell.type === 'IRON') {
            if (p.isBlazing || p.momentum >= 2) {
              grantProjectileLaunchCredit(p, nc, nr);
              triggerIronCrack(cell, p.momentum, p.chainDepth, p.dir, p.playerInitiated, false);
              if (p.isBlazing && p.pierceLeft > 0) {
                p.pierceLeft--;
                p.r = nr;
                p.c = nc;
                continue;
              } else {
                spawnSpinoff(nc, nr, -DC[p.dir] * 3.0 + (Math.random() - 0.5) * 2.4, -4.0, p.entityType, p.dir, p.isBlazing);
                p.done = true;
                break;
              }
            } else {
              // Low momentum bounces cleanly back to origin cell restoring originDir (0 score / 0 serene)
              p.done = true;
              cell.wiggleTimer = 0.28;
              audio.playBlockedBump();
              burstShards(nc, nr, '#e06b4f', 5);
              if (canRestoredArrowHelpBreakIron(p)) {
                restoreArrowToOrigin(p, '太早了 · 等金光再滑', 2.45);
              } else {
                spawnSpinoff(nc, nr, -DC[p.dir] * 2.6, -3.5, p.entityType, p.dir, false);
              }
              break;
            }
          }

          // Stationary ARROW or PAIR -> Unified Domino Handoff!
          if (cell.type === 'ARROW' || cell.type === 'PAIR') {
            grantProjectileLaunchCredit(p, nc, nr);
            var nextMom = p.momentum + 1;
            var nextDepth = p.chainDepth + 1;
            queueDomino(cell, DOMINO_STAGGER, {
              momentum: nextMom,
              chainDepth: nextDepth,
              chainIgnited: true,
              fromDomino: true,
              autoFired: !!p.autoFired,
              playerInitiated: !!p.playerInitiated,
              isBlazing: p.isBlazing && p.pierceLeft > 0,
              pierceLeft: p.isBlazing ? Math.max(0, p.pierceLeft - 1) : 0,
              speed: Math.min(16.2, 12.8 + nextMom * 0.6)
            });

            if (cell.type === 'PAIR' && cell.partnerId) {
              var partner = findEntityById(cell.partnerId);
              if (partner && partner.alive) {
                if (audio.playPairSplit) audio.playPairSplit();
                else audio.playBrassClasp();
                queueDomino(partner, DOMINO_STAGGER * 1.45, {
                  momentum: nextMom,
                  chainDepth: nextDepth,
                  chainIgnited: true,
                  fromDomino: true,
                  autoFired: !!p.autoFired,
                  playerInitiated: !!p.playerInitiated,
                  isBlazing: p.isBlazing,
                  pierceLeft: p.isBlazing ? 1 : 0,
                  speed: Math.min(16.2, 12.8 + nextMom * 0.6)
                });
              }
            }

            burstShards(nc, nr, p.isBlazing ? '#f5b731' : '#e06b4f', 4);
            if (p.isBlazing && p.pierceLeft > 0) {
              p.pierceLeft--;
              p.r = nr;
              p.c = nc;
              continue;
            } else {
              // Pop colliding arrow out as a comedic spiral-eyed spin-off!
              var side = (p.id & 1) === 0 ? 1 : -1;
              spawnSpinoff(nc, nr, -DC[p.dir] * 2.2 + side * 2.4, -3.8, p.entityType, p.dir, p.isBlazing);
              p.done = true;
              break;
            }
          }
        }
      }

      var writeIdx = 0;
      for (var k = 0; k < state.flying.length; k++) {
        if (!state.flying[k].done) {
          state.flying[writeIdx++] = state.flying[k];
        }
      }
      state.flying.length = writeIdx;
    }

    function checkAutoSweepAndWaveClear(dt) {
      if (state.flying.length > 0 || state.dominoQueue.length > 0) {
        state.sweepDelay = 0;
        state.stalemateTimer = 0;
        return;
      }

      var remainingArrows = [];
      var remainingIrons = [];
      var remainingCharging = 0;
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        if (e.type === 'IRON') {
          if (e.ironState !== 'CRACKING') remainingIrons.push(e);
        } else if (e.type === 'ARROW' || e.type === 'PAIR') {
          remainingArrows.push(e);
          if (e.chargeState === 'CHARGING') remainingCharging++;
        }
      }
      var remainingIron = remainingIrons.length;

      // 0. Wave-Stalemate Detector & Clean Auto-Resolver (fixes Wave 5 & any unbreakable Iron softlock!)
      if (remainingIron > 0) {
        var noBreakPath = (remainingArrows.length === 0) || !hasRemainingIronBreakPath(-1);
        var stuckRestoreLoop = (state.wave >= 4 && state.waveRestoreCount >= 6 && remainingArrows.length <= 3);
        if (noBreakPath || stuckRestoreLoop) {
          state.stalemateTimer += dt;
          if (state.stalemateTimer >= 0.45) {
            state.stalemateTimer = 0;
            for (var ir = 0; ir < remainingIrons.length; ir++) {
              triggerIronCrack(remainingIrons[ir], 2, 1, null, state.wavePlayerActed, true);
            }
            if (remainingArrows.length > 0) {
              state.sweepQueue = remainingArrows.slice();
              state.sweepTick = 0.08;
            }
            audio.playSweepBreeze();
            spawnCallout('余韵破局！', (state.size - 1) * 0.5, (state.size - 1) * 0.44, 'tea', 1.15);
            computePreviews();
          }
          return;
        }
        state.stalemateTimer = 0;
      } else {
        state.stalemateTimer = 0;
      }

      // 1. Wave Completely Cleared! (Check that no iron is currently mid-crack either)
      var anyCrackingIron = false;
      for (var ci = 0; ci < state.entities.length; ci++) {
        if (state.entities[ci].alive && state.entities[ci].type === 'IRON') {
          anyCrackingIron = true;
          break;
        }
      }
      if (remainingArrows.length === 0 && !anyCrackingIron) {
        if (state.waveClearDelay <= 0) {
          state.waveClearDelay = state.wave === 1 ? 0.82 : 0.72;
          // Zero AFK bonus: wave-clear score & celebration only if player actively played this wave!
          if (state.wavePlayerActed) {
            addScore(150 + state.wave * 30);
            audio.playWaveClear();
            var isW1Clear = state.wave === 1;
            if (!isW1Clear || !state.wave1HeroStamped) {
              var stamp = isW1Clear ? '一退清全场！' : getInkStampForChain(Math.max(state.stepCleared, 3));
              var style = (isW1Clear || state.stepCleared >= 6) ? 'hero' : 'gold';
              if (isW1Clear) {
                state.wave1HeroStamped = true;
                state.camZoom = 1.038;
              }
              spawnCallout(stamp, (state.size - 1) * 0.5, (state.size - 1) * 0.44, style, 1.25);
              burstTeaLeaves((state.size - 1) * 0.5, (state.size - 1) * 0.5, isW1Clear ? 16 : 12);
            }
          }
        } else {
          state.waveClearDelay -= dt;
          if (state.waveClearDelay <= 0) {
            loadWave(state.wave + 1);
          }
        }
        return;
      }

      // 2. Active Auto-Sweep Queue (45ms stagger)
      if (state.sweepQueue.length > 0) {
        state.sweepTick -= dt;
        if (state.sweepTick <= 0) {
          var nextSweep = state.sweepQueue.shift();
          state.sweepTick = 0.045;
          if (nextSweep && nextSweep.alive) {
            nextSweep.alive = false;
            if (state.grid[nextSweep.r][nextSweep.c] === nextSweep) {
              state.grid[nextSweep.r][nextSweep.c] = null;
            }
            if (state.wavePlayerActed) {
              state.stepCleared++;
              state.waveClearedCount++;
              state.totalCleared++;
              if (state.stepCleared > state.maxSingleChain) {
                state.maxSingleChain = state.stepCleared;
              }
              audio.playChainPop(state.stepCleared - 1);
              addScore(40);
            }
            burstTeaLeaves(nextSweep.c, nextSweep.r, 6);
            spawnSpinoff(nextSweep.c, nextSweep.r, (Math.random() - 0.5) * 4.5, -4.4, nextSweep.type, nextSweep.dir, false);
            computePreviews();
          }
        }
        return;
      }

      // 3. Trigger "余韵清风" Auto-Sweep (220ms wait -> 45ms sweep)
      var canSweep = (remainingIron === 0 && !anyCrackingIron && remainingArrows.length > 0 && remainingArrows.length <= 2) &&
        state.wavePlayerActed &&
        (state.stepCleared >= 6 ||
         (state.waveHadIronOrAngry && remainingCharging === 0 && state.stepCleared >= 2) ||
         (remainingArrows.length === 1 && remainingCharging === 0 && state.waveClearedCount >= 2));

      if (canSweep) {
        state.sweepDelay += dt;
        if (state.sweepDelay >= 0.22) {
          state.sweepDelay = 0;
          state.sweepQueue = remainingArrows.slice();
          state.sweepTick = 0;
          audio.playSweepBreeze();
          spawnCallout('余韵清风！', (state.size - 1) * 0.5, (state.size - 1) * 0.45, 'tea', 1.0);
        }
      } else {
        state.sweepDelay = 0;
      }
    }

    function checkDrillAdvance(dt) {
      if (!state.drill.active) return;
      if (state.flying.length > 0 || state.dominoQueue.length > 0) return;

      var rem = computeRemainingTargets();
      if (rem.total === 0) {
        if (!state.drill.stepSuccess) {
          state.drill.stepSuccess = true;
          audio.playWaveClear();
          var msgs = [
            '',
            '路线看清！清场成功！',
            '退让成功！金光暴走碎铁！',
            '互撞清场成功！',
            '蓝牌改道成功！',
            '演练通关！正式开局！'
          ];
          var msg = msgs[state.drill.step] || '演练完成！';
          state.camZoom = 1.036;
          spawnCallout(msg, 2, 1.8, 'hero', 1.25);
          burstTeaLeaves(2, 2, 14);
          state.drill.advanceTimer = state.drill.step === 5 ? 1.15 : 0.92;
          state.uiDirty = true;
        } else {
          state.drill.advanceTimer -= dt;
          if (state.drill.advanceTimer <= 0) {
            if (state.drill.step < state.drill.total) {
              loadDrillStep(state.drill.step + 1);
            } else {
              state.drill.active = false;
              state.drill.step = 0;
              state.drill.completed = true;
              storage.set('s5_serenestep_drill_done', '1');
              startNewRun(true);
            }
          }
        }
        return;
      }

      // Safety net inside drill: if an arrow ever escaped without clearing Step 4/1/2/3/5, never softlock!
      if (state.drill.step === 4) {
        var s4Launcher = gridAt(2, 0);
        if (!s4Launcher || !s4Launcher.alive) {
          loadDrillStep(4);
          spawnCallout('先点蓝牌翻面再滑步！', 2, 1.8, 'tea', 1.15);
        }
      }
    }

    function update(dt) {
      state.clock += dt;

      if (state.stageFade < 1.0) {
        state.stageFade = Math.min(1.0, state.stageFade + dt / 1.5);
      }

      var h = state.happy;
      h.breathPhase += dt * 3.1;
      if (h.blinkDur > 0) {
        h.blinkDur -= dt;
      } else {
        h.blinkTimer -= dt;
        if (h.blinkTimer <= 0) {
          h.blinkDur = 0.13;
          h.blinkTimer = 2.4 + Math.random() * 2.2;
        }
      }

      state.camZoom += (1.0 - state.camZoom) * Math.min(1, dt * 13);
      var punchDamp = Math.exp(-dt * 20);
      state.punchX *= punchDamp;
      state.punchY *= punchDamp;
      if (Math.abs(state.punchX) < 0.04) state.punchX = 0;
      if (Math.abs(state.punchY) < 0.04) state.punchY = 0;
      if (state.shakeTimer > 0) {
        state.shakeTimer = Math.max(0, state.shakeTimer - dt);
      }

      updateParticles(dt);

      if (state.mode !== 'PLAYING') {
        return;
      }

      if (state.bufferedSwipeTimer > 0) {
        state.bufferedSwipeTimer -= dt;
        if (state.bufferedSwipeTimer <= 0) state.bufferedSwipeDir = -1;
      }
      if (state.hitstopTimer > 0) {
        state.hitstopTimer -= dt;
        if (state.hitstopTimer <= 0 && state.bufferedSwipeDir >= 0) {
          var bDir = state.bufferedSwipeDir;
          state.bufferedSwipeDir = -1;
          state.bufferedSwipeTimer = 0;
          executeSidestep(bDir);
        }
        return;
      }
      if (state.bufferedSwipeDir >= 0) {
        var bDir2 = state.bufferedSwipeDir;
        state.bufferedSwipeDir = -1;
        state.bufferedSwipeTimer = 0;
        executeSidestep(bDir2);
      }

      // Visual spring slide for H (110ms) with damped landing squash
      if (h.slideT < 1) {
        h.slideT = Math.min(1, h.slideT + dt / 0.11);
        var u = h.slideT - 1;
        var ease = 1 + 2.4 * u * u * u + 1.4 * u * u;
        h.vx = h.fromX + (h.c - h.fromX) * ease;
        h.vy = h.fromY + (h.r - h.fromY) * ease;
        if (h.slideT >= 1) {
          h.landSquash = 1.0;
        }
      } else {
        h.vx = h.c;
        h.vy = h.r;
      }
      if (h.landSquash > 0) {
        h.landSquash = Math.max(0, h.landSquash - dt / 0.14);
      }

      if (h.teaTimer > 0) h.teaTimer = Math.max(0, h.teaTimer - dt);
      if (h.teaCooldown > 0) h.teaCooldown = Math.max(0, h.teaCooldown - dt);
      if (h.hitAnimTimer > 0) h.hitAnimTimer = Math.max(0, h.hitAnimTimer - dt);
      if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
      if (state.reflectorFlashTimer > 0) state.reflectorFlashTimer = Math.max(0, state.reflectorFlashTimer - dt);
      if (state.graceTimer > 0) state.graceTimer = Math.max(0, state.graceTimer - dt);
      if (state.resumeFreezeTimer > 0) state.resumeFreezeTimer = Math.max(0, state.resumeFreezeTimer - dt);

      if (state.teaBait.active) {
        state.teaBait.timer -= dt;
        if (state.teaBait.timer <= 0) {
          state.teaBait.active = false;
          state.teaBait.timer = 0;
          state.teaBait.targetIds.length = 0;
        }
      }

      // Tea-Taunt pulse uses the locked teaAnchor coordinates
      if (h.teaTriggerTimer > 0) {
        h.teaTriggerTimer -= dt;
        if (h.teaTriggerTimer <= 0) {
          var anc = h.teaAnchor || { r: h.r, c: h.c };
          h.teaAnchor = null;
          applyTeaTauntPulse(anc.r, anc.c);
        }
      }

      // 5.0s Serene Mode countdown
      if (state.sereneTimer > 0) {
        state.sereneTimer = Math.max(0, state.sereneTimer - dt);
        state.sereneMeter = (state.sereneTimer / SERENE_DURATION) * 100;
        state.uiDirty = true;
      }

      for (var sp = state.speedPads.length - 1; sp >= 0; sp--) {
        state.speedPads[sp].life -= dt;
        if (state.speedPads[sp].life <= 0) state.speedPads.splice(sp, 1);
      }

      // During resumeFreezeTimer, pause projectile flight, dominoes, and enemy charge timers so resume NEVER instant-kills!
      if (state.resumeFreezeTimer > 0) {
        for (var ef = 0; ef < state.entities.length; ef++) {
          var fe = state.entities[ef];
          if (!fe.alive) continue;
          if (fe.flipLockTimer > 0) fe.flipLockTimer = Math.max(0, fe.flipLockTimer - dt);
          if (fe.flipAnim < 1) fe.flipAnim = Math.min(1, fe.flipAnim + dt / 0.18);
          if (fe.bouncePop > 0) fe.bouncePop = Math.max(0, fe.bouncePop - dt / 0.16);
        }
        computeCoachState();
        return;
      }

      for (var dq = state.dominoQueue.length - 1; dq >= 0; dq--) {
        var item = state.dominoQueue[dq];
        item.timer -= dt;
        if (item.timer <= 0) {
          state.dominoQueue.splice(dq, 1);
          if (item.ent && item.ent.alive) {
            launchEntity(item.ent, item.opts);
          }
        }
      }

      var anyCharging = false;
      var readyToFire = [];
      var phaseChanged = false;
      for (var ei = 0; ei < state.entities.length; ei++) {
        var ent = state.entities[ei];
        if (!ent.alive) continue;

        if (ent.wiggleTimer > 0) ent.wiggleTimer = Math.max(0, ent.wiggleTimer - dt);
        if (ent.bounceVisTimer > 0) ent.bounceVisTimer = Math.max(0, ent.bounceVisTimer - dt);
        if (ent.bouncePop > 0) ent.bouncePop = Math.max(0, ent.bouncePop - dt / 0.16);
        if (ent.flipLockTimer > 0) ent.flipLockTimer = Math.max(0, ent.flipLockTimer - dt);
        if (ent.flipAnim < 1) ent.flipAnim = Math.min(1, ent.flipAnim + dt / 0.18);
        ent.steamPhase += dt * 7.5;

        if (ent.type === 'IRON' && ent.ironState === 'CRACKING') {
          ent.crackTimer -= dt;
          if (ent.crackTimer <= 0) {
            finishIronShatter(ent);
          }
          continue;
        }

        if ((ent.type === 'ARROW' || ent.type === 'PAIR') && ent.chargeState === 'CHARGING') {
          anyCharging = true;
          var prevPhase = ent.chargePhase || computeChargePhase(ent);

          // Pause enemy charge countdown during wave-start grace so wave transitions never surprise-kill!
          if (state.drill.active) {
            var ds = state.drill.step;
            var dHitsH = traceRayToCell(ent, state.happy.r, state.happy.c, false, -1).hit;
            if (ds === 1 || ds === 4) {
              // Hold clearly visible red aiming line without premature auto-fire
              ent.chargeTime = 1.90;
              ent.chargeMax = 2.50;
            } else if (ds === 2) {
              if (!dHitsH) {
                ent.chargeTime = 1.65;
                ent.chargeMax = 1.75;
                ent.goldenCue1 = false;
                ent.goldenCue2 = false;
              } else {
                var d2Rate = ent.chargeTime <= GOLDEN_WINDOW ? 0.52 : 1.0;
                ent.chargeTime -= dt * d2Rate;
                if (ent.chargeTime <= 0.25) {
                  ent.chargeTime = GOLDEN_WINDOW;
                }
              }
            } else if (ds === 3 || ds === 5) {
              // Hold both synced arrows inside bright golden crossfire-ready window!
              ent.chargeTime = 1.08;
              ent.chargeMax = 2.00;
            }
          } else if (state.graceTimer <= 0) {
            var hitsHNow = traceRayToCell(ent, state.happy.r, state.happy.c, false, -1).hit;
            // Wave 3 tutorial hold: if player stepped out early, wait cleanly on RED for them to enter the bait cell
            // instead of spamming endless bounces against the iron block!
            if (state.wave === 3 && !state.w3TutorialGrazeDone && state.wavePlayerActed && hasLivingIron() && !hitsHNow) {
              ent.chargeTime = Math.max(ent.chargeTime, GOLDEN_WINDOW + ORANGE_WINDOW + 0.45);
              ent.chargeMax = Math.max(ent.chargeMax, ent.chargeTime);
              ent.goldenCue1 = false;
              ent.goldenCue2 = false;
            } else {
              // Wave 3 very first golden window runs in gentle 0.55x slow-mo so players reliably feel the dodge timing!
              var rate = (state.wave === 3 && !state.w3TutorialGrazeDone && hitsHNow && ent.chargeTime <= GOLDEN_WINDOW) ? 0.55 : 1.0;
              ent.chargeTime -= dt * rate;
            }
          }

          var curPhase = computeChargePhase(ent);
          ent.chargePhase = curPhase;
          if (curPhase !== prevPhase) {
            phaseChanged = true;
          }

          if (!ent.goldenCue1 && ent.chargeTime <= GOLDEN_WINDOW + ORANGE_WINDOW) {
            ent.goldenCue1 = true;
            audio.playGoldenPreCue(1);
          }
          if (!ent.goldenCue2 && ent.chargeTime <= GOLDEN_WINDOW) {
            ent.goldenCue2 = true;
            clearWarnCallouts(); // Eliminate contradictory dual prompts the moment Gold opens!
            audio.playGoldenPreCue(2);
          }

          if (ent.chargeTime <= 0) {
            readyToFire.push(ent);
          }
        } else {
          ent.chargePhase = 'NONE';
        }
      }

      // Only bind crossfireTarget = (happy.r, happy.c) to arrows whose rays actually converge on H
      if (readyToFire.length > 0) {
        var readyIds = {};
        for (var rf0 = 0; rf0 < readyToFire.length; rf0++) readyIds[readyToFire[rf0].id] = true;
        var aimedOnH = [];
        var nonAimed = [];
        for (var rf = 0; rf < readyToFire.length; rf++) {
          var rEnt = readyToFire[rf];
          var checkH = traceRayToCell(rEnt, state.happy.r, state.happy.c, false, -1);
          if (checkH.hit) {
            aimedOnH.push({ ent: rEnt, dist: checkH.dist });
          } else {
            nonAimed.push(rEnt);
          }
        }

        if (aimedOnH.length >= 2) {
          var cfG = nextCrossfireGroup++;
          var mDist = 1;
          for (var a1 = 0; a1 < aimedOnH.length; a1++) {
            if (aimedOnH[a1].dist > mDist) mDist = aimedOnH[a1].dist;
          }
          var mT = Math.max(0.16, mDist / 13.0);
          for (var a2 = 0; a2 < aimedOnH.length; a2++) {
            var aOpts = {
              speed: Math.max(4.5, aimedOnH[a2].dist / mT),
              chainIgnited: true,
              autoFired: true,
              playerInitiated: false,
              crossfireGroup: cfG,
              crossfireTargetR: state.happy.r,
              crossfireTargetC: state.happy.c
            };
            launchEntity(aimedOnH[a2].ent, aOpts);
            triggerPairPartnerSplit(aimedOnH[a2].ent, aOpts, readyIds);
          }
        } else {
          for (var a3 = 0; a3 < aimedOnH.length; a3++) {
            launchEntity(aimedOnH[a3].ent, { chainIgnited: true, autoFired: true, playerInitiated: false });
            triggerPairPartnerSplit(aimedOnH[a3].ent, { chainIgnited: true, autoFired: true, playerInitiated: false }, readyIds);
          }
        }

        for (var na = 0; na < nonAimed.length; na++) {
          launchEntity(nonAimed[na], { chainIgnited: true, autoFired: true, playerInitiated: false });
          triggerPairPartnerSplit(nonAimed[na], { chainIgnited: true, autoFired: true, playerInitiated: false }, readyIds);
        }
      }

      audio.setMood(anyCharging, state.sereneTimer > 0);

      stepFlying(dt);

      if (state.mode === 'PLAYING') {
        if (state.drill.active) {
          checkDrillAdvance(dt);
        } else {
          tickNaturalAnger(dt);
          checkAutoSweepAndWaveClear(dt);
        }
      }

      for (var pv = 0; pv < state.previews.length; pv++) {
        var pe = state.previews[pv].ent;
        if (pe && pe.alive) {
          var pPh = computeChargePhase(pe);
          pe.chargePhase = pPh;
          state.previews[pv].chargePhase = pPh;
          state.previews[pv].isGolden = (pPh === 'GOLD');
          state.previews[pv].isOrange = (pPh === 'ORANGE');
        }
      }
      if (state.mode === 'PLAYING') {
        computeCoachState();
      }
    }

    function pauseGame() {
      if (state.mode !== 'PLAYING') return;
      state.mode = 'PAUSED';
      audio.stopBgm();
      state.uiDirty = true;
    }

    function resumeGame() {
      if (state.mode !== 'PAUSED') return;
      state.mode = 'PLAYING';
      // 1.2s resume grace & brief freeze so resuming from Pause NEVER instant-kills!
      state.graceTimer = GRACE_DURATION;
      state.resumeFreezeTimer = GRACE_DURATION;
      state.happy.invulnTimer = Math.max(state.happy.invulnTimer, GRACE_DURATION);
      audio.unlock();
      audio.startBgm();
      computeCoachState();
      state.uiDirty = true;
    }

    function getQuietContributionPct() {
      if (state.totalSpawned <= 0) return 0;
      var raw = Math.round((state.totalCleared / Math.max(1, state.totalSpawned)) * 100);
      return Math.max(0, Math.min(100, raw));
    }

    function isNewRecord() {
      return state.score > getTargetRecord();
    }

    function getRecordTagText() {
      if (state.prevBestScore === 0 && !isNewRecord()) {
        return '站台纪录 ' + FIRST_RUN_BENCHMARK;
      }
      return '最高纪录 ' + Math.max(state.bestScore, state.score);
    }

    function getRecordHookText() {
      var target = getTargetRecord();
      if (state.score > target) {
        return '新纪录出站！今日站台降噪标兵';
      }
      if (state.score === target) {
        return '追平站台纪录！再多一连即刻破纪录！';
      }
      var gap = target - state.score;
      return '差 ' + gap + ' 分刷破站台纪录，再退一步就清净了！';
    }

    function getTicketSerial() {
      var n = String(state.ticketSerialNum);
      while (n.length < 4) n = '0' + n;
      return '清净单程票 · 检票号 ' + n;
    }

    function getRunShiftText() {
      var num = Math.max(1, state.runNumber || runCount || 1);
      return '今日第 ' + num + ' 班';
    }

    // Initialize live Wave 1 board immediately on load!
    startNewRun(false);

    return {
      state: state,
      beginPlay: beginPlay,
      startDrill: startDrill,
      skipDrill: skipDrill,
      getRemainingTargetSummary: computeRemainingTargets,
      startNewRun: startNewRun,
      executeSidestep: executeSidestep,
      tryTeaTaunt: tryTeaTaunt,
      tapCell: tapCell,
      update: update,
      pauseGame: pauseGame,
      resumeGame: resumeGame,
      getInkStampForChain: getInkStampForChain,
      getCompositeInkStamp: getCompositeInkStamp,
      getQuietContributionPct: getQuietContributionPct,
      getTargetRecord: getTargetRecord,
      getRecordTagText: getRecordTagText,
      isNewRecord: isNewRecord,
      getRecordHookText: getRecordHookText,
      getTicketSerial: getTicketSerial,
      getRunShiftText: getRunShiftText,
      FIRST_RUN_BENCHMARK: FIRST_RUN_BENCHMARK,
      MULT_TIERS: MULT_TIERS
    };
  }

  NS.createSimulation = createSimulation;
})(window);

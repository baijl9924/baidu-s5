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

  var GOLDEN_WINDOW = 0.60;
  var EARLY_GRAZE_GRACE = 0.06; // 60ms early forgiveness -> <= 0.66s
  var LATE_COYOTE_WINDOW = 0.08; // 80ms late coyote dodge window
  var INPUT_BUFFER_SEC = 0.12; // 120ms input buffer
  var DOMINO_STAGGER = 0.038; // 38ms domino handoff
  var IRON_CRACK_TELEGRAPH = 0.045; // 45ms terrified crack before shatter
  var SERENE_DURATION = 5.0;
  var SPEED_PAD_LIFE = 4.5;
  var FIRST_RUN_BENCHMARK = 1200;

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
      waveClearDelay: 0,
      sweepDelay: 0,
      sweepQueue: [],
      sweepTick: 0,

      // Onboarding affordance flags (per wave, zero popups)
      hintWave1Done: false,
      wave1HeroStamped: false,
      hintWave2Tapped: false,
      hintWave4Taunted: false,
      reflectorFlashTimer: 0,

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

    function beginPlay() {
      if (state.mode !== 'TITLE_LIVE') return;
      runCount++;
      storage.set('s5_serenestep_runs', String(runCount));
      state.runNumber = runCount;
      state.ticketSerialNum = 1000 + ((runCount * 17 + 95) % 8999);
      state.mode = 'PLAYING';
      audio.unlock();
      audio.setMood(false, false);
      audio.startBgm();
      state.uiDirty = true;
    }

    function addScore(basePoints) {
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

    function hasRemainingIronBreakPath(excludeEntityId) {
      var irons = [];
      var shooters = [];
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || e.id === excludeEntityId) continue;
        if (e.type === 'IRON' && e.ironState !== 'CRACKING') irons.push(e);
        else if (e.type === 'ARROW' || e.type === 'PAIR') shooters.push(e);
      }
      if (irons.length === 0) return true;
      if (shooters.length === 0) return false;

      // Precompute all cells reached by each shooter (current & flipped reflectors)
      var cellReachCount = {};
      var directHitIron = {};
      for (var s = 0; s < shooters.length; s++) {
        var sh = shooters[s];
        var seenForShooter = {};
        for (var flipMode = 0; flipMode < 2; flipMode++) {
          var r = sh.r;
          var c = sh.c;
          var dir = sh.dir;
          var b = 0;
          var vis = {};
          for (var step = 0; step < 22; step++) {
            r += DR[dir];
            c += DC[dir];
            if (r < 0 || r >= state.size || c < 0 || c >= state.size) break;
            var key = r + ',' + c;
            if (!seenForShooter[key]) {
              seenForShooter[key] = true;
              cellReachCount[key] = (cellReachCount[key] || 0) + 1;
            }
            var cell = state.grid[r][c];
            if (!cell || !cell.alive || cell.id === excludeEntityId) continue;
            if (cell.type === 'REFLECTOR' && b < 4) {
              var sl = flipMode === 1 ? (cell.slash === '/' ? '\\' : '/') : cell.slash;
              dir = NS.reflectDir(dir, sl);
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
            // Stationary arrow/pair can chain-domino; stop ray here
            break;
          }
        }
      }

      // Check every living Iron: either directly hit by a shooter ray OR within 3x3 / 2-cell-cross of a 2+ shooter intersection!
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
      var restored = {
        id: nextEntityId++,
        type: 'ARROW',
        r: retR,
        c: retC,
        alive: true,
        isRespawned: true,
        // Strictly restore originDir when bouncing back to origin cell
        dir: returnedToOrigin ? p.originDir : p.dir,
        slash: '/',
        prevSlash: '/',
        flipAnim: 1,
        bouncePop: 0,
        pairKey: null,
        partnerId: 0,
        chargeState: chargeDuration > 0 ? 'CHARGING' : 'CALM',
        chargeTime: chargeDuration > 0 ? chargeDuration : 0,
        chargeMax: chargeDuration > 0 ? chargeDuration : 1.55,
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
      state.entities.push(restored);
      state.grid[retR][retC] = restored;
      if (p.rewardGranted) {
        state.totalCleared = Math.max(0, state.totalCleared - 1);
        state.stepCleared = Math.max(0, state.stepCleared - 1);
      }
      if (calloutText) {
        spawnCallout(calloutText, retC, retR - 0.5, 'warn', 1.15);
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
      state.waveHadIronOrAngry = false;
      state.calmIdleTimer = 0;
      state.dominoQueue.length = 0;
      state.flying.length = 0;
      state.speedPads.length = 0;
      state.entities.length = 0;
      state.punchX = 0;
      state.punchY = 0;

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
      for (var i = 0; i < def.pieces.length; i++) {
        var p = def.pieces[i];
        var ent = {
          id: nextEntityId++,
          type: p.type,
          r: p.r,
          c: p.c,
          alive: true,
          isRespawned: false,
          dir: p.dir !== undefined ? p.dir : 0,
          slash: p.slash || '/',
          prevSlash: p.slash || '/',
          flipAnim: 1,
          bouncePop: 0,
          pairKey: p.pairKey || null,
          partnerId: 0,
          chargeState: 'CALM',
          chargeTime: 0,
          chargeMax: 1.85,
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
          ent.chargeMax = waveNum === 1 ? 1.85 : (waveNum === 3 ? 1.75 : 1.85);
          ent.chargeTime = ent.chargeMax;
          state.waveHadIronOrAngry = true;
        }
        if (p.type === 'IRON') {
          state.waveHadIronOrAngry = true;
        }
        if (p.type === 'ARROW' || p.type === 'PAIR' || p.type === 'IRON') {
          state.totalSpawned++;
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

      // Up to 3-hop domino cascade continuation preview
      var dominoSegments = [];
      var curHit = hitEntity;
      var seenIds = {};
      if (ent) seenIds[ent.id] = true;

      for (var hop = 0; hop < 3 && curHit && (curHit.type === 'ARROW' || curHit.type === 'PAIR'); hop++) {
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

      return {
        ent: ent,
        hypothetical: !!allowHypothetical,
        isGolden: ent.chargeState === 'CHARGING' && ent.chargeTime <= GOLDEN_WINDOW,
        isCharging: ent.chargeState === 'CHARGING',
        cells: cells,
        hitsHappy: hitsHappy,
        happyDist: happyDist,
        hitEntity: hitEntity,
        dominoSegments: dominoSegments,
        truncateAtIndex: -1
      };
    }

    function computePreviews() {
      var previews = [];
      var crossfires = [];

      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        if ((e.type === 'ARROW' || e.type === 'PAIR') && e.chargeState === 'CHARGING') {
          previews.push(traceRayFromArrow(e, false));
        }
      }

      if (previews.length === 0) {
        var calmAimers = [];
        for (var j = 0; j < state.entities.length; j++) {
          var ce = state.entities[j];
          if (!ce.alive || (ce.type !== 'ARROW' && ce.type !== 'PAIR')) continue;
          var ray = traceRayFromArrow(ce, true);
          if (ray.hitsHappy) calmAimers.push(ray);
        }
        if (calmAimers.length >= 2 || state.wave === 4) {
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
      }

      var safeNeighbors = [];
      if (hInDanger) {
        for (var dir = 0; dir < 4; dir++) {
          var nr = state.happy.r + DR[dir];
          var nc = state.happy.c + DC[dir];
          if (nr < 0 || nr >= state.size || nc < 0 || nc >= state.size) continue;
          if (state.grid[nr][nc]) continue;
          if (!dangerLookup[nr + ',' + nc]) {
            safeNeighbors.push({ r: nr, c: nc, dir: dir });
          }
        }
      }

      state.previews = previews;
      state.crossfires = crossfires;
      state.safeNeighbors = safeNeighbors;
    }

    // =========================================================================
    // LAUNCH, DOMINO, IRON SHATTER & CROSSFIRE DETONATION
    // =========================================================================
    function grantProjectileLaunchCredit(p, gx, gy) {
      if (!p || p.rewardGranted) return;
      p.rewardGranted = true;

      state.stepCleared++;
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
        autoFired: !!opts.autoFired,
        playerDodged: !!opts.playerDodged,
        playerGrazed: !!opts.playerGrazed,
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
      var deferReward = !!(proj.autoFired || proj.isRespawned || hasLivingIron());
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
        isBlazing: !!o.isBlazing,
        pierceLeft: o.isBlazing ? Math.max(1, o.pierceLeft || 1) : 0,
        speed: o.speed || (o.isBlazing ? 15.6 : 12.6)
      });
    }

    function triggerIronCrack(ironEnt, momentum, chainDepth, impactDir) {
      if (!ironEnt || !ironEnt.alive || ironEnt.ironState === 'CRACKING') return;
      ironEnt.ironState = 'CRACKING';
      ironEnt.crackTimer = IRON_CRACK_TELEGRAPH;
      ironEnt.crackMomentum = (momentum || 1) + 1;
      ironEnt.crackDepth = (chainDepth || 0) + 1;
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

      state.stepCleared++;
      state.totalCleared++;
      if (state.stepCleared > state.maxSingleChain) {
        state.maxSingleChain = state.stepCleared;
      }
      addScore(90 + state.stepCleared * 15);
      addSereneMeter(12);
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
                fromDomino: true
              });
            }
          }
        } else if (nb.type === 'IRON') {
          triggerIronCrack(nb, ironEnt.crackMomentum || 2, ironEnt.crackDepth || 1);
        }
      }
      computePreviews();
    }

    function detonateCrossfire(cr, cc, involvedProjs) {
      // Safety guard: NEVER detonate Crossfire on top of H's current square!
      if (cr === state.happy.r && cc === state.happy.c) return;

      var sumDC = 0;
      var sumDR = 0;
      for (var i = 0; i < involvedProjs.length; i++) {
        var ip = involvedProjs[i];
        grantProjectileLaunchCredit(ip, cc, cr);
        sumDC += DC[ip.dir];
        sumDR += DR[ip.dir];
        if (!ip.done) {
          ip.done = true;
          var ang = (Math.PI * 2 * i) / Math.max(2, involvedProjs.length) + 0.55;
          spawnSpinoff(cc, cr, Math.cos(ang) * 4.4, Math.sin(ang) * 3.2 - 3.6, ip.entityType, ip.dir, true);
        }
      }

      state.crossfireCount++;
      bumpStreak();
      addScore(180 + state.stepCleared * 25);
      addSereneMeter(28);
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
          triggerIronCrack(ent, 3, 2);
        } else if (ent.type === 'ARROW' || ent.type === 'PAIR') {
          queueDomino(ent, 0.03 + bc.dist * DOMINO_STAGGER, {
            momentum: 2,
            chainDepth: 2,
            chainIgnited: true,
            fromDomino: true,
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
    function applyGoldenGrazeFeedback(gx, gy) {
      state.grazeCount++;
      bumpStreak();
      addScore(80);
      addSereneMeter(24);
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.058);
      state.camZoom = 1.032;
      audio.playGraze();
      burstTeaLeaves(gx, gy, 10);
      spawnCallout('擦肩退让！', gx, gy - 0.42, 'gold', 0.95);
    }

    function applyTeaTauntPulse(anchorR, anchorC) {
      var ar = anchorR != null ? anchorR : state.happy.r;
      var ac = anchorC != null ? anchorC : state.happy.c;
      var group = nextTauntGroup++;
      var provoked = 0;
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState === 'QUEUED_DOMINO') continue;
        var res = traceRayToCell(e, ar, ac, false, -1);
        if (res.hit) {
          if (e.chargeState === 'CHARGING' && e.chargeTime < 0.65) {
            e.tauntGroup = group;
            provoked++;
            continue;
          }
          e.chargeState = 'CHARGING';
          e.chargeMax = 0.85;
          e.chargeTime = 0.85;
          e.goldenCue1 = false;
          e.goldenCue2 = false;
          e.tauntGroup = group;
          state.waveHadIronOrAngry = true;
          provoked++;
          spawnParticle('steam', e.c, e.r - 0.35, 0, -1.2, 0.14, 0.4, '#faf6ec');
        }
      }
      if (provoked > 0) {
        computePreviews();
      }
      return provoked;
    }

    function executeSidestep(dir) {
      if (state.mode === 'TITLE_LIVE') {
        beginPlay();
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

      // 1. Resolve 80ms Late Coyote Graze (and Coyote Crossfire!) on vacated (oldR, oldC)
      var coyoteProjs = [];
      for (var fi = 0; fi < state.flying.length; fi++) {
        var fp = state.flying[fi];
        if (!fp.done && fp.coyoteTimer > 0 && fp.coyoteR === oldR && fp.coyoteC === oldC) {
          fp.coyoteTimer = 0;
          fp.playerDodged = true;
          fp.playerGrazed = true;
          fp.isBlazing = true;
          fp.pierceLeft = Math.max(fp.pierceLeft, 2);
          fp.speed = Math.max(fp.speed, 16.0);
          fp.r = oldR;
          fp.c = oldC;
          fp.progress = 0.08;
          coyoteProjs.push(fp);
        }
      }
      var triggeredGraze = false;
      if (coyoteProjs.length > 0) {
        triggeredGraze = true;
        applyGoldenGrazeFeedback(oldC, oldR);
        if (coyoteProjs.length >= 2) {
          // Player actively dodged out of dual arrows during the 80ms coyote window -> Crossfire at vacated cell!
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
        for (var a = 0; a < aimedAtOldH.length; a++) {
          if (aimedAtOldH[a].dist > maxDist) maxDist = aimedAtOldH[a].dist;
          if (aimedAtOldH[a].ent.chargeTime <= GOLDEN_WINDOW + EARLY_GRAZE_GRACE) anyGolden = true;
        }
        var meetTime = Math.max(0.14, maxDist / 13.5);
        var cfGroup = nextCrossfireGroup++;

        if (anyGolden && !triggeredGraze) {
          applyGoldenGrazeFeedback(oldC, oldR);
        } else if (!triggeredGraze) {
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
          applyGoldenGrazeFeedback(oldC, oldR);
        }
        var singleOpts = {
          speed: inGolden ? 15.8 : 12.6,
          isBlazing: inGolden,
          pierceLeft: inGolden ? 2 : 0,
          chainIgnited: true,
          playerDodged: true,
          playerGrazed: inGolden
        };
        launchEntity(single, singleOpts);
        triggerPairPartnerSplit(single, singleOpts, null);
      }

      computePreviews();
      state.uiDirty = true;
      return true;
    }

    function tryTeaTaunt() {
      if (state.mode === 'TITLE_LIVE') {
        beginPlay();
      }
      if (state.mode !== 'PLAYING') return false;
      if (state.happy.teaCooldown > 0) return false;

      state.wavePlayerActed = true;
      if (state.wave === 4) state.hintWave4Taunted = true;

      // Lock Tea-Taunt anchor immediately on tap
      var anchorR = state.happy.r;
      var anchorC = state.happy.c;
      state.happy.teaAnchor = { r: anchorR, c: anchorC };
      state.happy.teaTimer = 0.45;
      state.happy.teaCooldown = 0.35;
      state.happy.teaTriggerTimer = 0.09;

      // Count how many arrows currently aim at the locked anchor for gated whistle & tiered comedy callout!
      var targetCount = 0;
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive || (e.type !== 'ARROW' && e.type !== 'PAIR')) continue;
        if (e.chargeState === 'QUEUED_DOMINO') continue;
        if (traceRayToCell(e, anchorR, anchorC, false, -1).hit) {
          targetCount++;
        }
      }

      // Condition-gated kettle whistle (only hisses if targetCount > 0)
      audio.playTeaTaunt(targetCount > 0);
      spawnParticle('ring', anchorC, anchorR, 0, 0, targetCount >= 2 ? 1.45 : 1.15, 0.36, targetCount >= 2 ? '#e6a825' : '#4f9468', '#faf6ec');

      // Tiered Tea-Taunt comedy callouts
      if (targetCount === 0) {
        spawnCallout('浅呷一口', anchorC, anchorR - 0.5, 'tea', 0.85);
      } else if (targetCount === 1) {
        spawnCallout('淡定喝茶', anchorC, anchorR - 0.5, 'tea', 0.9);
      } else if (targetCount === 2) {
        spawnCallout('双路红温·稳了！', anchorC, anchorR - 0.55, 'gold', 1.1);
        burstTeaLeaves(anchorC, anchorR, 6);
      } else {
        spawnCallout('三路齐聚·坐收渔利！', anchorC, anchorR - 0.55, 'hero', 1.2);
        burstTeaLeaves(anchorC, anchorR, 10);
      }
      return true;
    }

    function tapCell(r, c) {
      if (r < 0 || r >= state.size || c < 0 || c >= state.size) return false;

      if (state.mode === 'TITLE_LIVE') {
        beginPlay();
      }
      if (state.mode !== 'PLAYING') return false;

      // 1. Tap Happy protagonist -> Tea-Taunt!
      if (r === state.happy.r && c === state.happy.c) {
        return tryTeaTaunt();
      }

      var ent = state.grid[r][c];
      if (!ent || !ent.alive) return false;
      state.wavePlayerActed = true;

      // 2. Tap Reflector -> 1-tap '/' <-> '\' flip with elastic bouncePop!
      if (ent.type === 'REFLECTOR') {
        ent.prevSlash = ent.slash;
        ent.slash = ent.slash === '/' ? '\\' : '/';
        ent.flipAnim = 0;
        ent.bouncePop = 1.0;
        if (state.wave === 2) state.hintWave2Tapped = true;
        state.reflectorFlashTimer = 1.6;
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
              nearest.chargeMax = 1.85;
              nearest.chargeTime = 1.85 * 0.65;
            } else if (nearest.chargeState === 'CHARGING') {
              nearest.chargeTime = Math.max(0.25, nearest.chargeTime - nearest.chargeMax * 0.35);
            }
            state.waveHadIronOrAngry = true;
          }
          computePreviews();
          state.uiDirty = true;
          return true;
        }

        // Context-aware anti-iron-softlock guidance on single tap
        if (hasLivingIron() && !hasRemainingIronBreakPath(ent.id)) {
          ent.wiggleTimer = 0.28;
          audio.playBlockedBump();
          if (isSingleGrazeIronContext()) {
            spawnParticle('ring', c, r, 0, 0, 1.2, 0.35, '#e6a825', '#fff6dc');
            spawnCallout('等金光亮起再滑步', c, r - 0.5, 'gold', 1.15);
          } else {
            spawnParticle('ring', state.happy.c, state.happy.r, 0, 0, 1.2, 0.35, '#1e6e54', '#faf6ec');
            spawnCallout('点主角喝茶后滑步让开', c, r - 0.5, 'tea', 1.15);
          }
          return true;
        }

        if (state.flying.length === 0 && state.dominoQueue.length === 0) {
          state.stepCleared = 0;
        }
        launchEntity(ent, { chainIgnited: false, momentum: 0, fromTap: true });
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
        var dur = Math.max(1.35, 1.85 - Math.min(state.wave - 1, 8) * 0.05);
        // If best is a critical Crossfire arrow on an Iron board and another calm arrow also aims at H,
        // charge BOTH synchronized so natural anger sets up a clean Crossfire instead of softlocking!
        if (chargingCount === 0 && calmAimedAtH.length >= 2 && hasLivingIron() && !hasRemainingIronBreakPath(best.id)) {
          for (var c2 = 0; c2 < 2; c2++) {
            var ce2 = calmAimedAtH[c2];
            ce2.chargeState = 'CHARGING';
            ce2.chargeMax = dur;
            ce2.chargeTime = dur;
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

        // 1. Coyote 80ms late-dodge window before damaging H (standing still NEVER gets Crossfire!)
        if (p.coyoteTimer > 0) {
          p.coyoteTimer -= dt;
          if (state.happy.r !== p.coyoteR || state.happy.c !== p.coyoteC) {
            // H moved out in time! Check if another coyote projectile also converged on the vacated cell
            var vacatedR = p.coyoteR;
            var vacatedC = p.coyoteC;
            var escapedGroup = [];
            for (var ei = 0; ei < state.flying.length; ei++) {
              var ep = state.flying[ei];
              if (!ep.done && ep.coyoteTimer > 0 && ep.coyoteR === vacatedR && ep.coyoteC === vacatedC) {
                ep.coyoteTimer = 0;
                ep.playerDodged = true;
                ep.playerGrazed = true;
                ep.isBlazing = true;
                ep.pierceLeft = Math.max(ep.pierceLeft, 2);
                ep.speed = Math.max(ep.speed, 16.0);
                ep.r = vacatedR;
                ep.c = vacatedC;
                ep.progress = 0.08;
                escapedGroup.push(ep);
              }
            }
            applyGoldenGrazeFeedback(vacatedC, vacatedR);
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
                if (hasLivingIron() && !hasRemainingIronBreakPath(-1)) {
                  restoreArrowToOrigin(cp, '', 0);
                }
              }
            }
            if (state.happy.invulnTimer <= 0) {
              state.hearts = Math.max(0, state.hearts - 1);
              state.streakTier = 0;
              state.stepCleared = 0;
              if (state.wave === 4 && hasLivingIron()) {
                state.hintWave4Taunted = false;
              }
              state.happy.hitAnimTimer = 0.55;
              state.happy.invulnTimer = 1.25;
              state.shakeTimer = 0.22;
              state.shakeMag = 6.5;
              addCamPunch(DC[p.dir] * 7.0, DR[p.dir] * 7.0);
              if (audio.playHeroHit) audio.playHeroHit();
              else audio.playHit();
              burstShards(state.happy.c, state.happy.r, '#faf6ec', 6);
              spawnCallout('手滑接住！', state.happy.c, state.happy.r - 0.5, 'warn', 0.9);
              state.uiDirty = true;
              if (state.hearts <= 0) {
                state.mode = 'GAMEOVER';
                audio.stopBgm();
                audio.playTicketStamp();
                state.uiDirty = true;
                return;
              }
            }
            // Anti-softlock: if losing this vital arrow leaves an Iron unbreakable, bounce it back to origin!
            if (hasLivingIron() && !hasRemainingIronBreakPath(-1)) {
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

          // Out of bounds -> comedic dizzy spin-off exit (or anti-softlock restore if critical iron arrow!)
          if (nr < 0 || nr >= state.size || nc < 0 || nc >= state.size) {
            p.done = true;
            if (hasLivingIron() && !hasRemainingIronBreakPath(-1)) {
              restoreArrowToOrigin(p, isSingleGrazeIronContext() ? '退回重蓄·等金光再让' : '退回重蓄·喝茶双爆', 1.55);
            } else {
              if (!p.rewardGranted && (p.playerDodged || p.playerGrazed || p.fromTap || p.fromDomino)) {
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
              if (!p.rewardGranted && (p.playerDodged || p.playerGrazed || p.fromTap || p.fromDomino) &&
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
              triggerIronCrack(cell, p.momentum, p.chainDepth, p.dir);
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
              restoreArrowToOrigin(p, '等金光再让', 1.55);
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
        return;
      }

      var remainingArrows = [];
      var remainingIron = 0;
      var remainingCharging = 0;
      for (var i = 0; i < state.entities.length; i++) {
        var e = state.entities[i];
        if (!e.alive) continue;
        if (e.type === 'IRON') {
          remainingIron++;
        } else if (e.type === 'ARROW' || e.type === 'PAIR') {
          remainingArrows.push(e);
          if (e.chargeState === 'CHARGING') remainingCharging++;
        }
      }

      // 1. Wave Completely Cleared!
      if (remainingArrows.length === 0 && remainingIron === 0) {
        if (state.waveClearDelay <= 0) {
          state.waveClearDelay = state.wave === 1 ? 0.82 : 0.72;
          addScore(150 + state.wave * 30);
          audio.playWaveClear();
          // Signature vermilion stamp on Wave 1 1-swipe 3-clear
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
            state.stepCleared++;
            state.totalCleared++;
            if (state.stepCleared > state.maxSingleChain) {
              state.maxSingleChain = state.stepCleared;
            }
            audio.playChainPop(state.stepCleared - 1);
            addScore(40);
            burstTeaLeaves(nextSweep.c, nextSweep.r, 6);
            spawnSpinoff(nextSweep.c, nextSweep.r, (Math.random() - 0.5) * 4.5, -4.4, nextSweep.type, nextSweep.dir, false);
            computePreviews();
          }
        }
        return;
      }

      // 3. Trigger "余韵清风" Auto-Sweep (220ms wait -> 45ms sweep)
      var canSweep = (remainingIron === 0 && remainingArrows.length > 0 && remainingArrows.length <= 2) &&
        (state.stepCleared >= 6 || (state.waveHadIronOrAngry && remainingCharging === 0 && state.stepCleared >= 2));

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
      for (var ei = 0; ei < state.entities.length; ei++) {
        var ent = state.entities[ei];
        if (!ent.alive) continue;

        if (ent.wiggleTimer > 0) ent.wiggleTimer = Math.max(0, ent.wiggleTimer - dt);
        if (ent.bounceVisTimer > 0) ent.bounceVisTimer = Math.max(0, ent.bounceVisTimer - dt);
        if (ent.bouncePop > 0) ent.bouncePop = Math.max(0, ent.bouncePop - dt / 0.16);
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
          ent.chargeTime -= dt;

          if (!ent.goldenCue1 && ent.chargeTime <= 0.60) {
            ent.goldenCue1 = true;
            audio.playGoldenPreCue(1);
          }
          if (!ent.goldenCue2 && ent.chargeTime <= 0.30) {
            ent.goldenCue2 = true;
            audio.playGoldenPreCue(2);
          }

          if (ent.chargeTime <= 0) {
            readyToFire.push(ent);
          }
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
              crossfireGroup: cfG,
              crossfireTargetR: state.happy.r,
              crossfireTargetC: state.happy.c
            };
            launchEntity(aimedOnH[a2].ent, aOpts);
            triggerPairPartnerSplit(aimedOnH[a2].ent, aOpts, readyIds);
          }
        } else {
          for (var a3 = 0; a3 < aimedOnH.length; a3++) {
            launchEntity(aimedOnH[a3].ent, { chainIgnited: true, autoFired: true });
            triggerPairPartnerSplit(aimedOnH[a3].ent, { chainIgnited: true, autoFired: true }, readyIds);
          }
        }

        for (var na = 0; na < nonAimed.length; na++) {
          launchEntity(nonAimed[na], { chainIgnited: true, autoFired: true });
          triggerPairPartnerSplit(nonAimed[na], { chainIgnited: true, autoFired: true }, readyIds);
        }
      }

      audio.setMood(anyCharging, state.sereneTimer > 0);

      stepFlying(dt);

      if (state.mode === 'PLAYING') {
        tickNaturalAnger(dt);
        checkAutoSweepAndWaveClear(dt);
      }

      for (var pv = 0; pv < state.previews.length; pv++) {
        var pe = state.previews[pv].ent;
        if (pe && pe.alive) {
          state.previews[pv].isGolden = (pe.chargeState === 'CHARGING' && pe.chargeTime <= GOLDEN_WINDOW);
        }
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
      audio.unlock();
      audio.startBgm();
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

(function (global) {
  'use strict';

  var W = 450;
  var H = 800;
  var FIXED_DT = 1 / 60;
  var LAUNCH_X = 225;
  var LAUNCH_Y = 122;
  var PLAY_BOTTOM = 598; // 为下方单行遗物条与底栏留足呼吸空间，归星舟零裁切！
  var STORAGE_KEY = 'starlight_pinball_save_v2';

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var ui = {
    hudBar: document.getElementById('hud-bar'),
    hudStage: document.getElementById('hud-stage'),
    hudGold: document.getElementById('hud-gold'),
    hudBalls: document.getElementById('hud-balls'),
    hudScore: document.getElementById('hud-score'),
    relicStrip: document.getElementById('relic-strip'),
    bottomHud: document.getElementById('bottom-hud'),
    multPill: document.getElementById('mult-pill'),
    btnPulse: document.getElementById('btn-pulse'),
    pulseFill: document.getElementById('pulse-fill'),
    pulseText: document.getElementById('pulse-text'),
    toast: document.getElementById('stage-toast'),
    toastTitle: document.getElementById('toast-title'),
    toastSub: document.getElementById('toast-sub'),
    screenTitle: document.getElementById('screen-title'),
    screenRelic: document.getElementById('screen-relic'),
    screenJournal: document.getElementById('screen-journal'),
    screenPause: document.getElementById('screen-pause'),
    btnRetryStage: document.getElementById('btn-retry-stage'),
    screenResult: document.getElementById('screen-result'),
    titleLanterns: document.getElementById('title-lanterns'),
    titleBest: document.getElementById('title-best'),
    relicKicker: document.getElementById('relic-kicker'),
    relicStory: document.getElementById('relic-story'),
    relicChoices: document.getElementById('relic-choices'),
    journalList: document.getElementById('journal-list'),
    btnMute: document.getElementById('btn-mute'),
    btnTitleMute: document.getElementById('btn-title-mute'),
    optSound: document.getElementById('opt-sound'),
    optReduceShake: document.getElementById('opt-reduce-shake'),
    resBadge: document.getElementById('result-badge'),
    resHeading: document.getElementById('result-heading'),
    resStory: document.getElementById('result-story'),
    resScore: document.getElementById('res-score'),
    resCombo: document.getElementById('res-combo'),
    resStages: document.getElementById('res-stages')
  };

  var saveData = {
    bestScore: 0,
    bestEndless: 0,
    litStages: 0,
    reduceShake: false
  };

  try {
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      saveData.reduceShake = true;
    }
  } catch (e) {}

  function loadSave() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (typeof p.bestScore === 'number') saveData.bestScore = p.bestScore;
          if (typeof p.bestEndless === 'number') saveData.bestEndless = p.bestEndless;
          if (typeof p.litStages === 'number') saveData.litStages = Math.max(0, Math.min(6, p.litStages));
          if (typeof p.reduceShake === 'boolean') saveData.reduceShake = p.reduceShake;
        }
      }
    } catch (e) {}
    ui.optReduceShake.checked = saveData.reduceShake;
    refreshTitleMeta();
  }

  function persistSave() {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData)); } catch (e) {}
  }

  function refreshTitleMeta() {
    ui.titleBest.textContent = '最高星辉：' + saveData.bestScore + ' · 已点亮 ' + saveData.litStages + '/6 炉' +
      (saveData.bestEndless > 0 ? ' · 无尽最高 ' + saveData.bestEndless : '');
    var html = '';
    var stages = global.StarlightData.STAGES;
    for (var i = 0; i < stages.length; i++) {
      html += '<span class="lantern-pip' + (i < saveData.litStages ? ' lit' : '') + '">' + stages[i].short + '</span>';
    }
    ui.titleLanterns.innerHTML = html;
  }

  var ENDLESS_NAMES = ['天狼星阵', '猎户星廊', '仙后星桥', '北斗璇玑', '南十字星环', '天龙星漩'];

  var state = {
    mode: 'title', // title | aim | firing | relic | pause | result
    runType: 'story', // story | endless
    stageIndex: 0,
    endlessFloor: 1,
    ballsLeft: 8,
    score: 0,
    stageStartScore: 0,
    shotScore: 0,
    shotHits: 0,
    shotMult: 1,
    baseShotMult: 1,
    wallBonusMult: 0,
    nextShotBonusMult: 1,
    maxShotCombo: 0,
    constellationCount: 0,
    clearedStages: 0,
    relics: [],
    aimAngle: Math.PI * 0.5,
    pointerAiming: false,
    aimStartX: 0,
    aimStartY: 0,
    aimStartMs: 0,
    aimCancelZone: false,
    pulseCharge: 4,
    pulseMax: 4,
    shotClearedGolds: [],
    starBeams: [],
    pulseBeams: [], // 定向星引脉冲牵引光束 { x1,y1,x2,y2, life,maxLife }
    skiffX: 225,
    skiffW: 90,
    skiffDir: 1,
    realTime: 0,
    simTime: 0,
    hitstopUntil: 0,
    trauma: 0,
    shakeTime: 0,
    feverSlow: 1.0,
    camZoom: 1.0,
    camFocusX: W * 0.5,
    camFocusY: H * 0.5,
    toastTimer: 0,
    winDelayTimer: 0,
    feverBonusQueue: 0,
    feverBonusTick: 0,
    pegs: [],
    portals: [],
    bumpers: [],
    balls: [],
    particles: [],
    rings: [],
    floaters: [],
    stars: [],
    keys: {}
  };

  function hasRelic(id) {
    for (var i = 0; i < state.relics.length; i++) {
      if (state.relics[i].id === id) return true;
    }
    return false;
  }

  function recomputeShotMult() {
    state.shotMult = state.baseShotMult + state.wallBonusMult + Math.floor(state.shotHits / 4);
  }

  function initStars() {
    state.stars = [];
    for (var i = 0; i < 64; i++) {
      state.stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.7 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        speed: 1.1 + Math.random() * 2.2
      });
    }
  }

  function addTrauma(amt) {
    var m = saveData.reduceShake ? 0.3 : 1.0;
    state.trauma = Math.min(1.0, state.trauma + amt * m);
  }

  function triggerHitstop(sec) {
    var target = performance.now() + Math.min(0.11, sec) * 1000;
    if (target > state.hitstopUntil) state.hitstopUntil = target;
  }

  function spawnParticles(x, y, count, color, spMin, spMax, szMin, szMax) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = spMin + Math.random() * (spMax - spMin);
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: szMin + Math.random() * (szMax - szMin),
        color: color,
        life: 0.32 + Math.random() * 0.38,
        maxLife: 0.7
      });
    }
  }

  function spawnRing(x, y, maxR, color) {
    state.rings.push({ x: x, y: y, r: 8, maxR: maxR, color: color, life: 0.34, maxLife: 0.34 });
  }

  // 智能防重叠飘字排布（彻底根治「星轨光弦!80+640」糊字现象！）
  function spawnFloater(x, y, text, color, scale) {
    var nx = clamp(x, 68, W - 68);
    var ny = clamp(y, 114, PLAY_BOTTOM - 26);
    for (var attempt = 0; attempt < 4; attempt++) {
      var clash = false;
      for (var i = 0; i < state.floaters.length; i++) {
        var f = state.floaters[i];
        if (Math.abs(f.x - nx) < 76 && Math.abs(f.y - ny) < 23) {
          clash = true;
          ny = Math.max(108, ny - 24);
          break;
        }
      }
      if (!clash) break;
    }
    state.floaters.push({
      x: nx,
      y: ny,
      vy: -56,
      text: text,
      color: color || '#ffe299',
      scale: scale || 1,
      life: 0.82,
      maxLife: 0.82
    });
  }

  function formatCompactScore(v) {
    if (v >= 100000) return (v / 10000).toFixed(1) + 'w';
    return String(v);
  }

  function countGoldRemaining() {
    var total = 0;
    var left = 0;
    for (var i = 0; i < state.pegs.length; i++) {
      if (state.pegs[i].kind === 'gold') {
        total++;
        if (!state.pegs[i].hit) left++;
      }
    }
    return { left: left, total: total };
  }

  function syncHud() {
    var g = countGoldRemaining();
    ui.hudStage.textContent = state.runType === 'endless'
      ? ('无尽' + state.endlessFloor)
      : ((state.stageIndex + 1) + '/6');
    ui.hudGold.textContent = (g.total - g.left) + '/' + g.total;
    ui.hudBalls.textContent = String(state.ballsLeft);
    ui.hudScore.textContent = formatCompactScore(state.score);
    ui.multPill.textContent = '倍率 ×' + state.shotMult;

    var pct = Math.min(100, Math.round((state.pulseCharge / state.pulseMax) * 100));
    ui.pulseFill.style.width = pct + '%';

    // 瞄准态与飞行态职责彻底分离，杜绝“星引脉冲·已蓄满”误导发球！
    if (state.mode === 'aim') {
      ui.btnPulse.classList.remove('ready');
      ui.btnPulse.classList.add('aim-fire');
      ui.pulseText.textContent = '点击发射星珠（拖动星图微调瞄准）';
    } else {
      ui.btnPulse.classList.remove('aim-fire');
      var ready = state.pulseCharge >= state.pulseMax && state.mode === 'firing';
      ui.btnPulse.classList.toggle('ready', ready);
      ui.pulseText.textContent = state.pulseCharge >= state.pulseMax
        ? '星引脉冲 · 就绪！（点屏变轨 / 空格）'
        : ('脉冲充能 ' + state.pulseCharge + '/' + state.pulseMax);
    }

    var rHtml = '';
    for (var i = 0; i < state.relics.length; i++) {
      rHtml += '<span class="relic-pill">' + state.relics[i].icon + ' ' + state.relics[i].short + '</span>';
    }
    ui.relicStrip.innerHTML = rHtml;
    ui.relicStrip.classList.toggle('hidden', state.relics.length === 0 || state.mode === 'title');
  }

  function showStageToast(title, sub) {
    ui.toastTitle.textContent = title;
    ui.toastSub.textContent = sub;
    ui.toast.classList.remove('hidden', 'fading');
    state.toastTimer = 1.9;
  }

  function dismissToastEarly() {
    if (state.toastTimer > 0.22) {
      state.toastTimer = 0.22;
      ui.toast.classList.add('fading');
    }
  }

  function loadStage(stageIdx, isRetry) {
    state.stageIndex = stageIdx;
    if (isRetry) {
      state.score = state.stageStartScore;
    } else {
      state.stageStartScore = state.score;
    }

    var builtIdx = state.runType === 'endless' ? stageIdx : Math.min(5, stageIdx);
    var stDef = global.StarlightData.STAGES[Math.min(5, builtIdx % 6)];
    var built = global.StarlightData.buildStage(builtIdx);

    state.pegs = built.pegs;
    state.portals = built.portals;
    state.bumpers = built.bumpers;
    state.balls = [];
    state.particles = [];
    state.rings = [];
    state.starBeams = [];
    state.pulseBeams = [];
    state.floaters = [];
    state.shotClearedGolds = [];
    state.ballsLeft = (state.runType === 'endless' ? Math.max(8, 10 - Math.floor(state.endlessFloor / 5)) : stDef.balls) + (hasRelic('gold_resonance') ? 1 : 0);
    state.pulseMax = hasRelic('fast_pulse') ? 2 : 4;
    state.pulseCharge = state.pulseMax;
    state.skiffW = hasRelic('wide_skiff') ? 130 : 90;
    state.shotHits = 0;
    state.shotScore = 0;
    state.baseShotMult = 1;
    state.wallBonusMult = 0;
    state.shotMult = 1;
    state.nextShotBonusMult = 1;
    state.aimAngle = Math.PI * 0.5;
    state.aimCancelZone = false;
    state.winDelayTimer = 0;
    state.feverBonusQueue = 0;
    state.feverSlow = 1.0;
    state.camZoom = 1.0;
    state.camFocusX = W * 0.5;
    state.camFocusY = H * 0.5;
    state.mode = 'aim';

    ui.hudBar.classList.remove('hidden');
    ui.bottomHud.classList.remove('hidden');
    var eName = ENDLESS_NAMES[(state.endlessFloor - 1) % ENDLESS_NAMES.length];
    showStageToast(
      state.runType === 'endless' ? ('无尽第 ' + state.endlessFloor + ' 重 · ' + eName) : stDef.title,
      stDef.hint
    );
    syncHud();
  }

  function startNewRun(modeType) {
    state.runType = modeType || 'story';
    state.endlessFloor = 1;
    state.score = 0;
    state.stageStartScore = 0;
    state.maxShotCombo = 0;
    state.constellationCount = 0;
    state.clearedStages = 0;
    state.relics = [];
    ui.screenTitle.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    ui.screenRelic.classList.add('hidden');
    loadStage(0, false);
  }

  function fireOrb() {
    if (state.mode !== 'aim' || state.ballsLeft <= 0) return;
    global.PinballAudio.ensure();
    dismissToastEarly();
    state.ballsLeft -= 1;
    state.shotHits = 0;
    state.shotScore = 0;
    state.baseShotMult = state.nextShotBonusMult || 1;
    state.wallBonusMult = 0;
    state.nextShotBonusMult = 1;
    recomputeShotMult();
    state.shotClearedGolds = [];
    state.pulseCharge = state.pulseMax;
    state.mode = 'firing';

    var speed = hasRelic('comet_tail') ? 600 : 525;
    state.balls.push({
      x: LAUNCH_X + Math.cos(state.aimAngle) * 26,
      y: LAUNCH_Y + Math.sin(state.aimAngle) * 26,
      vx: Math.cos(state.aimAngle) * speed,
      vy: Math.sin(state.aimAngle) * speed,
      r: 9,
      trail: [],
      pierceLeft: hasRelic('pierce_iron') ? 3 : 0,
      hasSplit: false,
      portalCd: 0,
      stuckTimer: 0,
      isMini: false,
      scaleX: 1.28,
      scaleY: 0.78
    });

    global.PinballAudio.playLaunch();
    addTrauma(0.15);
    spawnParticles(LAUNCH_X + Math.cos(state.aimAngle) * 26, LAUNCH_Y + Math.sin(state.aimAngle) * 26, 12, '#ffe299', 45, 165, 2, 5);
    syncHud();
  }

  // 定向「星引脉冲」：快照 initialLen 防新生小流星套娃 + 青金引力牵引弧束反馈！
  function triggerStarPulse(targetPt) {
    if (state.mode !== 'firing' || state.balls.length === 0) return;
    if (state.pulseCharge < state.pulseMax) {
      global.PinballAudio.playNotReady();
      return;
    }
    state.pulseCharge = 0;
    global.PinballAudio.playPulse();
    addTrauma(0.3);

    var hasMag = hasRelic('magnet_pulse');
    var shockR = hasMag ? 54 : 36;
    var initialLen = state.balls.length;

    for (var b = 0; b < initialLen; b++) {
      var ball = state.balls[b];
      spawnRing(ball.x, ball.y, shockR + 18, '#53d8cc');
      spawnParticles(ball.x, ball.y, 12, '#53d8cc', 60, 200, 2, 4.5);

      var tx = null;
      var ty = null;
      if (targetPt) {
        tx = targetPt.x;
        ty = targetPt.y;
        spawnRing(tx, ty, 24, '#79f7eb');
      } else {
        var nearestGold = null;
        var bestD = Infinity;
        for (var p = 0; p < state.pegs.length; p++) {
          var pg = state.pegs[p];
          if (!pg.hit && pg.kind === 'gold') {
            var d = Math.hypot(pg.x - ball.x, pg.y - ball.y);
            if (d < bestD) { bestD = d; nearestGold = pg; }
          }
        }
        if (nearestGold) { tx = nearestGold.x; ty = nearestGold.y; }
      }

      if (tx !== null) {
        var ang = Math.atan2(ty - ball.y, tx - ball.x);
        var boost = hasMag ? 490 : 410;
        ball.vx = ball.vx * 0.25 + Math.cos(ang) * boost;
        ball.vy = ball.vy * 0.25 + Math.sin(ang) * boost - 48;
        state.pulseBeams.push({ x1: ball.x, y1: ball.y, x2: tx, y2: ty, life: 0.3, maxLife: 0.3 });
      } else {
        ball.vy = Math.min(-260, ball.vy - 240);
      }

      for (var k = 0; k < state.pegs.length; k++) {
        var peg = state.pegs[k];
        if (!peg.hit && Math.hypot(peg.x - ball.x, peg.y - ball.y) <= shockR) {
          hitPeg(peg, ball, true, true);
        }
      }
    }
    spawnFloater(state.balls[0].x, state.balls[0].y - 24, targetPt ? '定向星引！' : '星引变轨！', '#79f7eb', 1.1);
    syncHud();
  }

  // ==================== 星座星轨光弦（带合分零叠字！） ====================
  function fireConstellationBeam(g1, g2, ball) {
    state.constellationCount += 1;
    state.starBeams.push({ x1: g1.x, y1: g1.y, x2: g2.x, y2: g2.y, life: 0.58, maxLife: 0.58 });
    global.PinballAudio.playConstellationChord();
    addTrauma(0.38);

    var beamHalfW = hasRelic('star_chord') ? 28 : 15;
    var bonusMult = hasRelic('star_chord') ? 1.8 : 1.0;
    var zapped = 0;
    var subPts = 0;
    for (var i = 0; i < state.pegs.length; i++) {
      var pg = state.pegs[i];
      if (pg.hit) continue;
      if (pointToSegmentDist(pg.x, pg.y, g1.x, g1.y, g2.x, g2.y) <= pg.r + beamHalfW) {
        subPts += hitPeg(pg, ball, true, true);
        zapped++;
      }
    }
    var chordBonus = Math.round((220 + zapped * 70) * state.shotMult * bonusMult);
    state.score += chordBonus;
    var mx = (g1.x + g2.x) * 0.5;
    var my = (g1.y + g2.y) * 0.5;
    spawnFloater(mx, my - 18, '星轨光弦！+' + (chordBonus + subPts), '#ffe299', 1.28);
  }

  function hitPeg(peg, ball, fromChain, suppressFloater) {
    if (peg.hit) return 0;

    var dmg = (peg.kind === 'armor' && hasRelic('comet_tail')) ? 2 : 1;
    peg.hp -= dmg;
    peg.scale = 1.5;
    peg.hitAnim = 0.24;

    if (peg.hp > 0) {
      global.PinballAudio.playPegHit(state.shotHits, 'armor');
      addTrauma(0.18);
      spawnParticles(peg.x, peg.y, 10, '#c084fc', 50, 170, 2, 4);
      if (!suppressFloater) spawnFloater(peg.x, peg.y - 16, '破甲', '#d8b4fe', 0.9);
      return 0;
    }

    peg.hit = true;
    state.shotHits += 1;
    if (state.shotHits > state.maxShotCombo) state.maxShotCombo = state.shotHits;
    if (state.pulseCharge < state.pulseMax && !fromChain) {
      state.pulseCharge = Math.min(state.pulseMax, state.pulseCharge + 1);
    }

    recomputeShotMult();

    var basePts = peg.kind === 'gold' ? 150 : (peg.kind === 'bomb' ? 120 : (peg.kind === 'armor' ? 100 : 40));
    if (peg.kind === 'gold' && hasRelic('gold_resonance')) basePts = Math.round(basePts * 1.6);
    var gained = basePts * state.shotMult;
    state.score += gained;
    state.shotScore += gained;

    global.PinballAudio.playPegHit(state.shotHits, peg.kind);

    var pColor = peg.kind === 'gold' ? '#ffd369' : (peg.kind === 'bomb' ? '#ff7b3b' : '#53d8cc');
    spawnParticles(peg.x, peg.y, peg.kind === 'gold' ? 16 : 10, pColor, 60, 220, 2, 5);
    spawnRing(peg.x, peg.y, peg.kind === 'bomb' ? 84 : 36, pColor);
    if (!suppressFloater && peg.kind !== 'bomb' && (peg.kind !== 'blue' || state.shotHits <= 3)) {
      spawnFloater(peg.x, peg.y - 14, '+' + gained, pColor, peg.kind === 'gold' ? 1.12 : 0.9);
    }

    if (peg.kind === 'gold') {
      triggerHitstop(0.04);
      addTrauma(0.26);
      state.shotClearedGolds.push(peg);
      if (state.shotClearedGolds.length >= 2) {
        var prevG = state.shotClearedGolds[state.shotClearedGolds.length - 2];
        fireConstellationBeam(prevG, peg, ball);
      }
      // 星链折射：兼容第五炉零蓝钉（优先非金星，兜底任意最近未碎钉）
      if (hasRelic('astral_chain')) {
        var targetChain = null;
        var bestCD = 82;
        for (var ac = 0; ac < state.pegs.length; ac++) {
          var np = state.pegs[ac];
          if (np.hit) continue;
          var cd = Math.hypot(np.x - peg.x, np.y - peg.y);
          if (cd < bestCD && (np.kind !== 'gold' || !targetChain)) {
            bestCD = cd; targetChain = np;
          }
        }
        if (targetChain) {
          state.starBeams.push({ x1: peg.x, y1: peg.y, x2: targetChain.x, y2: targetChain.y, life: 0.28, maxLife: 0.28 });
          hitPeg(targetChain, ball, true, true);
        }
      }
    } else if (peg.kind === 'bomb') {
      triggerHitstop(0.06);
      addTrauma(0.5);
      // 精准校准 82px 爆炸半径：第一炉外弧金星距 82.7px 仍保多回合博弈，同时拯救第2/3炉与无尽核芯火钉！
      var blastSum = gained;
      for (var n = 0; n < state.pegs.length; n++) {
        var other = state.pegs[n];
        if (!other.hit && Math.hypot(other.x - peg.x, other.y - peg.y) <= 82) {
          blastSum += hitPeg(other, ball, true, true);
        }
      }
      if (!suppressFloater) spawnFloater(peg.x, peg.y - 22, '星火爆破 +' + blastSum, '#ff9c54', 1.15);

      if (hasRelic('spark_shard')) {
        for (var ms = 0; ms < 2; ms++) {
          var ma = -Math.PI * 0.75 + ms * Math.PI * 0.5 + (Math.random() - 0.5) * 0.3;
          state.balls.push({
            x: peg.x, y: peg.y,
            vx: Math.cos(ma) * 430, vy: Math.sin(ma) * 430,
            r: 6, trail: [], pierceLeft: 0, hasSplit: true, portalCd: 0, stuckTimer: 0, isMini: true, scaleX: 1, scaleY: 1
          });
        }
      }
    } else {
      addTrauma(0.09);
    }

    // 双子星镜分裂：保底水平分叉速度 >= 155 px/s 彻底避免垂直重叠！
    if (ball && !ball.hasSplit && !ball.isMini && hasRelic('twin_prism') && (peg.kind === 'gold' || peg.kind === 'bomb')) {
      ball.hasSplit = true;
      var splitVx = Math.abs(ball.vx) < 155 ? (ball.vx >= 0 ? -175 : 175) : -ball.vx * 0.95;
      if (Math.abs(ball.vx) < 155) ball.vx = -splitVx * 0.9;
      state.balls.push({
        x: ball.x, y: ball.y,
        vx: splitVx, vy: Math.min(ball.vy, -175),
        r: 9, trail: [], pierceLeft: 0, hasSplit: true, portalCd: 0.2, stuckTimer: 0, isMini: false, scaleX: 1.2, scaleY: 0.8
      });
      spawnFloater(ball.x, ball.y - 28, '双子折射！', '#79f7eb', 1.08);
    }

    if (hasRelic('supernova_5') && state.shotHits > 0 && state.shotHits % 5 === 0 && !fromChain) {
      spawnRing(peg.x, peg.y, 112, '#ff8e3c');
      addTrauma(0.42);
      var snPts = 0;
      for (var sn = 0; sn < state.pegs.length; sn++) {
        var sp = state.pegs[sn];
        if (!sp.hit && Math.hypot(sp.x - peg.x, sp.y - peg.y) <= 96) {
          snPts += hitPeg(sp, ball, true, true);
        }
      }
      spawnFloater(peg.x, peg.y - 32, '焚星连爆 +' + snPts, '#ff9c54', 1.22);
    }

    if (countGoldRemaining().left === 0 && state.winDelayTimer === 0) {
      state.feverBonusQueue = state.ballsLeft;
      state.feverBonusTick = 0.14;
      state.winDelayTimer = Math.max(1.35, 0.95 + state.ballsLeft * 0.13);
      state.feverSlow = 0.3;
      triggerHitstop(0.1);
      addTrauma(0.85);
      global.PinballAudio.playFeverWin();
      spawnParticles(peg.x, peg.y, 44, '#ffd369', 80, 340, 3, 7);
      spawnParticles(peg.x, peg.y, 26, '#53d8cc', 80, 300, 2.5, 6);
      spawnFloater(W * 0.5, H * 0.34, '星炉点亮 · 极光共振！', '#ffe299', 1.42);
    }

    syncHud();
    return gained;
  }

  function openRelicDraft() {
    if (state.runType === 'story') {
      state.clearedStages = Math.max(state.clearedStages, state.stageIndex + 1);
      if (state.clearedStages > saveData.litStages) saveData.litStages = state.clearedStages;
    } else {
      state.clearedStages += 1;
    }

    if (state.runType === 'story' && state.score > saveData.bestScore) saveData.bestScore = state.score;
    if (state.runType === 'endless' && state.score > saveData.bestEndless) saveData.bestEndless = state.score;
    persistSave();
    refreshTitleMeta();

    if (state.runType === 'story' && state.stageIndex + 1 >= global.StarlightData.STAGES.length) {
      finishRun(true);
      return;
    }

    state.mode = 'relic';
    var st = global.StarlightData.STAGES[state.stageIndex % 6];
    ui.relicKicker.textContent = state.runType === 'endless'
      ? ('无尽第 ' + state.endlessFloor + ' 重星图 · 点亮成功')
      : (st.title + ' · 点亮成功');
    ui.relicStory.textContent = st.diary;

    var ownedTags = {};
    for (var ot = 0; ot < state.relics.length; ot++) ownedTags[state.relics[ot].tag] = true;

    var pool = [];
    for (var i = 0; i < global.StarlightData.RELICS.length; i++) {
      var r = global.StarlightData.RELICS[i];
      if (!hasRelic(r.id)) pool.push(r);
    }
    if (pool.length === 0) {
      state.score += 1000;
      advanceNextStage();
      return;
    }

    for (var k = pool.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var tmp = pool[k]; pool[k] = pool[j]; pool[j] = tmp;
    }
    var picks = pool.slice(0, 3);
    var html = '';
    for (var p = 0; p < picks.length; p++) {
      var synBadge = ownedTags[picks[p].tag] ? '<span class="relic-synergy">✦ 流派共振</span>' : '';
      html += '<button type="button" class="relic-card" data-relic="' + picks[p].id + '">' +
        '<div class="relic-icon">' + picks[p].icon + '</div>' +
        '<div><div class="relic-head"><span class="relic-name">' + picks[p].name + '</span>' +
        '<span class="relic-tag">' + picks[p].tag + '</span>' + synBadge + '</div>' +
        '<div class="relic-desc">' + picks[p].desc + '</div></div></button>';
    }
    ui.relicChoices.innerHTML = html;
    ui.screenRelic.classList.remove('hidden');
  }

  function advanceNextStage() {
    if (state.runType === 'endless') state.endlessFloor += 1;
    loadStage(state.stageIndex + 1, false);
  }

  function buildStargazerReport(victory) {
    var tagCounts = {};
    var topTag = '星轨均衡派';
    var topN = 0;
    for (var i = 0; i < state.relics.length; i++) {
      var tg = state.relics[i].tag;
      tagCounts[tg] = (tagCounts[tg] || 0) + 1;
      if (tagCounts[tg] > topN) { topN = tagCounts[tg]; topTag = tg; }
    }
    var summary = '【观星师构筑评析】主修「' + topTag + '」· 共激发星轨光弦 ' + state.constellationCount + ' 次、最高单发连击 ' + state.maxShotCombo + ' 次。';
    if (victory) return global.StarlightData.STAGES[5].diary + ' ' + summary;
    return summary + ' 善用撞钉反弹预演与定向星引脉冲，可轻松串联双金星光弦！';
  }

  function finishRun(victory) {
    state.mode = 'result';
    ui.hudBar.classList.add('hidden');
    ui.bottomHud.classList.add('hidden');
    ui.relicStrip.classList.add('hidden');
    ui.toast.classList.add('hidden');

    if (state.runType === 'story' && state.score > saveData.bestScore) saveData.bestScore = state.score;
    if (state.runType === 'endless' && state.score > saveData.bestEndless) saveData.bestEndless = state.score;
    persistSave();
    refreshTitleMeta();

    ui.resBadge.textContent = victory ? '★' : '☾';
    if (state.runType === 'endless') {
      global.PinballAudio.playFail();
      ui.resHeading.textContent = '无尽星海 · 止步第 ' + state.endlessFloor + ' 重';
      ui.resStory.textContent = buildStargazerReport(false);
    } else if (victory) {
      ui.resHeading.textContent = '星穹重明 · 六炉长燃';
      ui.resStory.textContent = buildStargazerReport(true);
    } else {
      global.PinballAudio.playFail();
      var st = global.StarlightData.STAGES[state.stageIndex];
      ui.resHeading.textContent = '星珠耗尽 · ' + st.short + '炉未燃';
      ui.resStory.textContent = buildStargazerReport(false);
    }
    ui.resScore.textContent = String(state.score);
    ui.resCombo.textContent = String(state.maxShotCombo);
    ui.resStages.textContent = state.runType === 'endless' ? (state.clearedStages + ' 重') : (state.clearedStages + '/6');
    ui.screenResult.classList.remove('hidden');
  }

  // ==================== 物理步进 ====================
  function step(dt) {
    state.realTime += dt;
    if (state.trauma > 0) {
      state.trauma = Math.max(0, state.trauma - 1.6 * dt);
      state.shakeTime += dt * 32;
    }
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0.22) ui.toast.classList.add('fading');
      if (state.toastTimer <= 0) ui.toast.classList.add('hidden');
    }

    if (state.mode === 'title' || state.mode === 'relic' || state.mode === 'pause' || state.mode === 'result') {
      updateEffects(dt);
      return;
    }

    if (state.mode === 'aim') {
      if (state.keys.ArrowLeft || state.keys.KeyA) {
        state.aimAngle = clamp(state.aimAngle + 1.45 * dt, 0.24, Math.PI - 0.24);
        global.PinballAudio.playRatchet();
      }
      if (state.keys.ArrowRight || state.keys.KeyD) {
        state.aimAngle = clamp(state.aimAngle - 1.45 * dt, 0.24, Math.PI - 0.24);
        global.PinballAudio.playRatchet();
      }
    }

    var gRem = countGoldRemaining().left;
    var targetSlow = 1.0;
    var targetZoom = 1.0;
    var focusX = W * 0.5;
    var focusY = H * 0.5;

    if (state.winDelayTimer > 0) {
      targetSlow = 0.35;
      targetZoom = 1.05;
    } else if (state.mode === 'firing' && gRem === 1 && state.balls.length > 0) {
      var lastGold = null;
      for (var lg = 0; lg < state.pegs.length; lg++) {
        if (!state.pegs[lg].hit && state.pegs[lg].kind === 'gold') { lastGold = state.pegs[lg]; break; }
      }
      if (lastGold) {
        for (var lb = 0; lb < state.balls.length; lb++) {
          if (Math.hypot(state.balls[lb].x - lastGold.x, state.balls[lb].y - lastGold.y) < 86) {
            targetSlow = 0.26;
            targetZoom = 1.12;
            focusX = lastGold.x;
            focusY = lastGold.y;
            break;
          }
        }
      }
    }

    state.feverSlow += (targetSlow - state.feverSlow) * (1 - Math.exp(-10 * dt));
    state.camZoom += (targetZoom - state.camZoom) * (1 - Math.exp(-8 * dt));
    var minFX = W / (2 * state.camZoom);
    var maxFX = W - minFX;
    var minFY = H / (2 * state.camZoom);
    var maxFY = H - minFY;
    state.camFocusX += (clamp(focusX, minFX, maxFX) - state.camFocusX) * (1 - Math.exp(-8 * dt));
    state.camFocusY += (clamp(focusY, minFY, maxFY) - state.camFocusY) * (1 - Math.exp(-8 * dt));

    var nowMs = performance.now();
    var speedMult = nowMs < state.hitstopUntil ? 0.05 : state.feverSlow;
    var sdt = dt * speedMult;
    state.simTime += sdt;

    var skiffSpeed = 128 + (state.stageIndex % 6) * 10;
    state.skiffX += state.skiffDir * skiffSpeed * sdt;
    var halfS = state.skiffW * 0.5;
    if (state.skiffX < 28 + halfS) { state.skiffX = 28 + halfS; state.skiffDir = 1; }
    if (state.skiffX > W - 28 - halfS) { state.skiffX = W - 28 - halfS; state.skiffDir = -1; }

    for (var p = 0; p < state.pegs.length; p++) {
      var pg = state.pegs[p];
      if (pg.orbit) {
        pg.orbit.angle += pg.orbit.speed * sdt;
        pg.x = pg.orbit.cx + Math.cos(pg.orbit.angle) * pg.orbit.radius;
        pg.y = pg.orbit.cy + Math.sin(pg.orbit.angle) * pg.orbit.radius;
      }
      if (pg.scale !== 1) pg.scale += (1 - pg.scale) * (1 - Math.exp(-14 * dt));
      if (pg.hitAnim > 0) pg.hitAnim = Math.max(0, pg.hitAnim - dt);
    }
    for (var bm = 0; bm < state.bumpers.length; bm++) {
      var bmr = state.bumpers[bm];
      bmr.x += bmr.vx * sdt;
      if (bmr.x < bmr.minX) { bmr.x = bmr.minX; bmr.vx = Math.abs(bmr.vx); }
      if (bmr.x > bmr.maxX) { bmr.x = bmr.maxX; bmr.vx = -Math.abs(bmr.vx); }
    }

    var subSteps = 2;
    var subDt = sdt / subSteps;
    for (var stepI = 0; stepI < subSteps; stepI++) updateBalls(subDt);

    updateEffects(dt);

    if (state.winDelayTimer > 0) {
      if (state.feverBonusQueue > 0) {
        state.feverBonusTick -= dt;
        if (state.feverBonusTick <= 0) {
          state.feverBonusTick = 0.13;
          state.feverBonusQueue -= 1;
          state.ballsLeft = Math.max(0, state.ballsLeft - 1);
          state.score += 450;
          var fx = 90 + Math.random() * 270;
          var fy = 220 + Math.random() * 220;
          spawnParticles(fx, fy, 14, '#ffd369', 50, 190, 2, 5);
          spawnFloater(fx, fy, '余珠礼赞 +450', '#ffe299', 1.05);
          global.PinballAudio.playPegHit(8 + (5 - state.feverBonusQueue), 'gold');
          syncHud();
        }
      }
      state.winDelayTimer -= dt;
      if (state.winDelayTimer <= 0) {
        openRelicDraft();
        return;
      }
    }

    if (state.mode === 'firing' && state.balls.length === 0 && state.winDelayTimer === 0) {
      if (countGoldRemaining().left === 0) {
        openRelicDraft();
      } else if (state.ballsLeft <= 0) {
        finishRun(false);
      } else {
        state.mode = 'aim';
        state.shotHits = 0;
        state.baseShotMult = state.nextShotBonusMult || 1;
        state.wallBonusMult = 0;
        recomputeShotMult();
        state.pulseCharge = state.pulseMax;
        syncHud();
      }
    }
  }

  function updateBalls(dt) {
    var gravity = 540;
    var hasGravLens = hasRelic('gravity_lens');
    for (var i = state.balls.length - 1; i >= 0; i--) {
      var b = state.balls[i];
      if (b.portalCd > 0) b.portalCd = Math.max(0, b.portalCd - dt);
      b.scaleX += (1 - b.scaleX) * (1 - Math.exp(-16 * dt));
      b.scaleY += (1 - b.scaleY) * (1 - Math.exp(-16 * dt));

      b.vy += gravity * dt;

      if (hasGravLens) {
        for (var gl = 0; gl < state.pegs.length; gl++) {
          var gp = state.pegs[gl];
          if (gp.hit || gp.kind !== 'gold') continue;
          var gdx = gp.x - b.x;
          var gdy = gp.y - b.y;
          var gd = Math.hypot(gdx, gdy);
          if (gd > 12 && gd < 78) {
            b.vx += (gdx / gd) * 320 * dt;
            b.vy += (gdy / gd) * 320 * dt;
          }
        }
      }

      var sp = Math.hypot(b.vx, b.vy);
      if (sp > 760) { b.vx = (b.vx / sp) * 760; b.vy = (b.vy / sp) * 760; }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      b.trail.unshift({ x: b.x, y: b.y });
      if (b.trail.length > 14) b.trail.pop();

      if (b.x - b.r < 18) {
        b.x = 18 + b.r;
        b.vx = Math.abs(b.vx) * 0.88;
        onWallBounce(b);
      } else if (b.x + b.r > W - 18) {
        b.x = W - 18 - b.r;
        b.vx = -Math.abs(b.vx) * 0.88;
        onWallBounce(b);
      }
      if (b.y - b.r < 90) {
        b.y = 90 + b.r;
        b.vy = Math.abs(b.vy) * 0.85;
        onWallBounce(b);
      }

      if (sp < 42) {
        b.stuckTimer += dt;
        if (b.stuckTimer > 0.65) {
          b.vx += (Math.random() > 0.5 ? 1 : -1) * 140;
          b.vy -= 180;
          b.stuckTimer = 0;
        }
      } else {
        b.stuckTimer = 0;
      }

      for (var pt = 0; pt < state.portals.length; pt++) {
        var por = state.portals[pt];
        if (b.portalCd <= 0 && Math.hypot(b.x - por.x, b.y - por.y) < por.r + b.r) {
          spawnRing(por.x, por.y, 44, por.color);
          b.x = por.toX;
          b.y = por.toY;
          b.vy = Math.max(120, Math.abs(b.vy) * 0.9);
          b.portalCd = 0.55;
          spawnRing(b.x, b.y, 50, por.color);
          global.PinballAudio.playPegHit(state.shotHits + 2, 'portal');
          spawnFloater(b.x, b.y - 16, '星门跃迁！', por.color, 1.0);
        }
      }

      // 移动黄铜梭碰撞（带最短逃逸轴推出与 dot < 0 校验！）
      for (var bm = 0; bm < state.bumpers.length; bm++) {
        var bmr = state.bumpers[bm];
        var halfW = bmr.w * 0.5;
        var halfH = bmr.h * 0.5;
        var cx = clamp(b.x, bmr.x - halfW, bmr.x + halfW);
        var cy = clamp(b.y, bmr.y - halfH, bmr.y + halfH);
        var dxB = b.x - cx;
        var dyB = b.y - cy;
        var distB = Math.hypot(dxB, dyB);
        if (distB < b.r) {
          var nxB = 0, nyB = -1;
          if (distB > 0.001) {
            nxB = dxB / distB;
            nyB = dyB / distB;
          } else {
            nyB = b.y < bmr.y ? -1 : 1;
          }
          b.x = cx + nxB * (b.r + 1.2);
          b.y = cy + nyB * (b.r + 1.2);
          var dotB = b.vx * nxB + b.vy * nyB;
          if (dotB < 0) {
            b.vx = (b.vx - 2 * dotB * nxB) * 0.92 + bmr.vx * 0.35;
            b.vy = (b.vy - 2 * dotB * nyB) * 0.92;
          }
          global.PinballAudio.playWall();
          addTrauma(0.1);
        }
      }

      // 星钉碰撞（补齐 dot < 0 校验 + 旋转星盘切向速度传递！）
      for (var p = 0; p < state.pegs.length; p++) {
        var pg = state.pegs[p];
        if (pg.hit) continue;
        var dx = b.x - pg.x;
        var dy = b.y - pg.y;
        var minD = b.r + pg.r;
        var dist = Math.hypot(dx, dy);
        if (dist < minD && dist > 0.0001) {
          var nx = dx / dist;
          var ny = dy / dist;
          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
            hitPeg(pg, b, false, false);
          } else {
            b.x = pg.x + nx * (minD + 0.6);
            b.y = pg.y + ny * (minD + 0.6);
            var dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx = (b.vx - 2 * dot * nx) * 0.86;
              b.vy = (b.vy - 2 * dot * ny) * 0.86;
            }
            if (pg.orbit) {
              var orbVx = -Math.sin(pg.orbit.angle) * pg.orbit.speed * pg.orbit.radius;
              var orbVy = Math.cos(pg.orbit.angle) * pg.orbit.speed * pg.orbit.radius;
              b.vx += orbVx * 0.42;
              b.vy += orbVy * 0.42;
            }
            var newSp = Math.hypot(b.vx, b.vy);
            if (newSp < 210) {
              b.vx = nx * 220;
              b.vy = ny * 220 - 40;
            }
            b.scaleX = 1.3;
            b.scaleY = 0.76;
            hitPeg(pg, b, false, false);
          }
        }
      }

      // 归星舟接球（含终局余球烟花队列同步！）
      if (b.y + b.r >= PLAY_BOTTOM - 16 && b.y - b.r <= PLAY_BOTTOM + 8) {
        if (Math.abs(b.x - state.skiffX) <= state.skiffW * 0.5 + b.r) {
          state.balls.splice(i, 1);
          if (!b.isMini) {
            state.ballsLeft += 1;
            if (state.winDelayTimer > 0) {
              state.feverBonusQueue += 1;
              state.winDelayTimer += 0.14;
            }
            if (hasRelic('wide_skiff')) state.score += 350;
            if (hasRelic('echo_skiff')) state.nextShotBonusMult = 2;
            global.PinballAudio.playCatch();
            spawnParticles(b.x, PLAY_BOTTOM - 12, 22, '#ffd369', 60, 220, 2, 5.5);
            spawnRing(b.x, PLAY_BOTTOM - 12, 58, '#ffd369');
            spawnFloater(b.x, PLAY_BOTTOM - 32, '归星舟接珠！星珠 +1', '#ffe299', 1.15);
            syncHud();
          }
          continue;
        }
      }

      if (b.y > PLAY_BOTTOM + 26) {
        state.balls.splice(i, 1);
      }
    }
  }

  function onWallBounce(ball) {
    ball.scaleX = 0.78;
    ball.scaleY = 1.28;
    global.PinballAudio.playWall();
    if (hasRelic('wall_mult') && !ball.isMini) {
      state.wallBonusMult += 1;
      recomputeShotMult();
      spawnFloater(ball.x, ball.y, '折光 ×' + state.shotMult, '#79f7eb', 0.95);
      syncHud();
    }
  }

  function updateEffects(dt) {
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.vy += 260 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (var r = state.rings.length - 1; r >= 0; r--) {
      var rg = state.rings[r];
      rg.life -= dt;
      rg.r += ((rg.maxR - rg.r) * Math.min(1, dt * 12));
      if (rg.life <= 0) state.rings.splice(r, 1);
    }
    for (var sb = state.starBeams.length - 1; sb >= 0; sb--) {
      state.starBeams[sb].life -= dt;
      if (state.starBeams[sb].life <= 0) state.starBeams.splice(sb, 1);
    }
    for (var pb = state.pulseBeams.length - 1; pb >= 0; pb--) {
      state.pulseBeams[pb].life -= dt;
      if (state.pulseBeams[pb].life <= 0) state.pulseBeams.splice(pb, 1);
    }
    for (var f = state.floaters.length - 1; f >= 0; f--) {
      var fl = state.floaters[f];
      fl.y += fl.vy * dt;
      fl.vy *= Math.exp(-3.2 * dt);
      fl.life -= dt;
      if (fl.life <= 0) state.floaters.splice(f, 1);
    }
  }

  // ==================== 渲染黄铜星象工坊（严格等比缩放 + 自然背景外延） ====================
  var viewMetrics = { left: 0, top: 0, cssW: W, cssH: H, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };

  function syncCanvasMetrics() {
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var tw = Math.max(1, Math.round(cssW * dpr));
    var th = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    var uniformScale = Math.min(cssW / W, cssH / H);
    viewMetrics.left = rect.left;
    viewMetrics.top = rect.top;
    viewMetrics.cssW = cssW;
    viewMetrics.cssH = cssH;
    viewMetrics.dpr = dpr;
    viewMetrics.scale = uniformScale;
    viewMetrics.offsetX = (cssW - W * uniformScale) * 0.5;
    viewMetrics.offsetY = (cssH - H * uniformScale) * 0.5;
  }

  function render() {
    var dpr = viewMetrics.dpr;
    var cssW = viewMetrics.cssW;
    var cssH = viewMetrics.cssH;

    // 1. 全画布星空底外延（窄屏/宽屏零黑边）
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var outerBg = ctx.createLinearGradient(0, 0, 0, cssH);
    outerBg.addColorStop(0, '#0a1426');
    outerBg.addColorStop(0.55, '#122440');
    outerBg.addColorStop(1, '#0b1526');
    ctx.fillStyle = outerBg;
    ctx.fillRect(0, 0, cssW, cssH);

    // 2. 严格等比映射逻辑舞台（sx === sy，彻底消除 21.7% 手机非等比拉伸）
    var uni = viewMetrics.scale * dpr;
    ctx.setTransform(uni, 0, 0, uni, viewMetrics.offsetX * dpr, viewMetrics.offsetY * dpr);

    ctx.save();
    var shake = state.trauma * state.trauma;
    var sx = (0.6 * Math.sin(state.shakeTime * 1.9) + 0.4 * Math.sin(state.shakeTime * 3.3)) * 11 * shake;
    var sy = (0.6 * Math.sin(state.shakeTime * 2.5 + 0.8) + 0.4 * Math.sin(state.shakeTime * 4.1)) * 9 * shake;

    ctx.translate(W * 0.5 + sx, H * 0.5 + sy);
    ctx.scale(state.camZoom, state.camZoom);
    ctx.translate(-state.camFocusX, -state.camFocusY);

    drawObservatoryBg();

    if (state.mode !== 'title') {
      drawConstellationLines();
      drawPortals();
      drawBumpers();
      drawPegs();
      // 瞄准预演层放在星钉与挡板之上，反弹青点与目标高亮环永不被压暗！
      drawAimPreview();
      drawLauncher();
      drawStarBeams();
      drawPulseBeams();
      drawSkiff();
      drawBalls();
      drawRingsAndParticles();
      drawFloaters();
    } else {
      drawTitleOrrery();
    }

    ctx.restore();
  }

  function drawObservatoryBg() {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1426');
    bg.addColorStop(0.55, '#122440');
    bg.addColorStop(1, '#0b1526');
    ctx.fillStyle = bg;
    ctx.fillRect(-40, -40, W + 80, H + 80);

    var neb = ctx.createRadialGradient(225, 360, 20, 225, 360, 260);
    neb.addColorStop(0, 'rgba(83, 216, 204, 0.13)');
    neb.addColorStop(0.5, 'rgba(226, 169, 59, 0.06)');
    neb.addColorStop(1, 'rgba(10, 20, 38, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    for (var i = 0; i < state.stars.length; i++) {
      var st = state.stars[i];
      var a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(state.realTime * st.speed + st.phase));
      ctx.fillStyle = 'rgba(255, 244, 214, ' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(225, 365);
    ctx.rotate(state.realTime * 0.06);
    ctx.strokeStyle = 'rgba(226, 169, 59, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 165, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 112, 0, Math.PI * 2); ctx.stroke();
    for (var d = 0; d < 12; d++) {
      var a = (d / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 155, Math.sin(a) * 155);
      ctx.lineTo(Math.cos(a) * 172, Math.sin(a) * 172);
      ctx.stroke();
    }
    ctx.restore();

    if (state.mode !== 'title') {
      ctx.strokeStyle = 'rgba(226, 169, 59, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 90);
      ctx.lineTo(16, PLAY_BOTTOM);
      ctx.moveTo(W - 16, 90);
      ctx.lineTo(W - 16, PLAY_BOTTOM);
      ctx.stroke();
    }
  }

  function drawConstellationLines() {
    var golds = [];
    for (var i = 0; i < state.pegs.length; i++) {
      if (state.pegs[i].kind === 'gold') golds.push(state.pegs[i]);
    }
    if (golds.length < 2) return;

    ctx.save();
    for (var k = 0; k < golds.length - 1; k++) {
      var a = golds[k];
      var b = golds[k + 1];
      var lit = a.hit && b.hit;
      ctx.strokeStyle = lit ? 'rgba(255, 211, 105, 0.45)' : 'rgba(130, 198, 224, 0.16)';
      ctx.lineWidth = lit ? 2.2 : 1.1;
      ctx.setLineDash(lit ? [] : [4, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawStarBeams() {
    for (var i = 0; i < state.starBeams.length; i++) {
      var bm = state.starBeams[i];
      var r = clamp(bm.life / bm.maxLife, 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 211, 105, ' + (r * 0.65).toFixed(2) + ')';
      ctx.lineWidth = (hasRelic('star_chord') ? 20 : 12) * r;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 245, ' + r.toFixed(2) + ')';
      ctx.lineWidth = 4 * r;
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPulseBeams() {
    for (var i = 0; i < state.pulseBeams.length; i++) {
      var pb = state.pulseBeams[i];
      var r = clamp(pb.life / pb.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(121, 247, 235, ' + (r * 0.85).toFixed(2) + ')';
      ctx.lineWidth = 4 * r;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pb.x1, pb.y1);
      ctx.lineTo(pb.x2, pb.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawTitleOrrery() {
    var cx = 225;
    var cy = 346;
    ctx.save();
    ctx.translate(cx, cy);
    for (var r = 0; r < 3; r++) {
      ctx.save();
      ctx.rotate(state.realTime * (r % 2 === 0 ? 0.35 : -0.5) + r);
      ctx.strokeStyle = r === 0 ? 'rgba(226, 169, 59, 0.78)' : 'rgba(83, 216, 204, 0.54)';
      ctx.lineWidth = 3 - r * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 88 - r * 18, 56 - r * 11, r * 0.6, 0, Math.PI * 2);
      ctx.stroke();
      var oa = state.realTime * (1.2 + r * 0.5);
      var ox = Math.cos(oa) * (88 - r * 18);
      var oy = Math.sin(oa) * (56 - r * 11);
      ctx.fillStyle = r === 1 ? '#ffd369' : '#79f7eb';
      ctx.beginPath();
      ctx.arc(ox, oy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    var core = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
    core.addColorStop(0, '#e8fffb');
    core.addColorStop(0.5, '#53d8cc');
    core.addColorStop(1, '#19546b');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 全遗物物理同步瞄准预演（接入引力透镜偏折 + 贯日陨铁 3 连穿透高亮！）
  function drawAimPreview() {
    if (state.mode !== 'aim') return;
    if (state.aimCancelZone) {
      ctx.save();
      ctx.font = '700 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff9c54';
      ctx.fillText('松手取消发射', LAUNCH_X, LAUNCH_Y + 46);
      ctx.restore();
      return;
    }

    var speed = hasRelic('comet_tail') ? 600 : 525;
    var hasGravLens = hasRelic('gravity_lens');
    var pierceSim = hasRelic('pierce_iron') ? 3 : 0;
    var sx = LAUNCH_X + Math.cos(state.aimAngle) * 26;
    var sy = LAUNCH_Y + Math.sin(state.aimAngle) * 26;
    var vx = Math.cos(state.aimAngle) * speed;
    var vy = Math.sin(state.aimAngle) * speed;
    var stepDt = 0.011;
    var ballR = 9;
    var bouncedPeg = false;
    var postBounceDots = 0;
    var piercedSet = [];

    ctx.save();
    for (var i = 0; i < 66; i++) {
      vy += 540 * stepDt;
      if (hasGravLens) {
        for (var gl = 0; gl < state.pegs.length; gl++) {
          var gp = state.pegs[gl];
          if (gp.hit || gp.kind !== 'gold') continue;
          var gdx = gp.x - sx;
          var gdy = gp.y - sy;
          var gd = Math.hypot(gdx, gdy);
          if (gd > 12 && gd < 78) {
            vx += (gdx / gd) * 320 * stepDt;
            vy += (gdy / gd) * 320 * stepDt;
          }
        }
      }
      sx += vx * stepDt;
      sy += vy * stepDt;

      if (sx < 27) { sx = 27; vx = Math.abs(vx) * 0.88; }
      if (sx > W - 27) { sx = W - 27; vx = -Math.abs(vx) * 0.88; }
      if (sy > PLAY_BOTTOM) break;

      if (!bouncedPeg) {
        for (var bm = 0; bm < state.bumpers.length; bm++) {
          var bmr = state.bumpers[bm];
          var cx = clamp(sx, bmr.x - bmr.w * 0.5, bmr.x + bmr.w * 0.5);
          var cy = clamp(sy, bmr.y - bmr.h * 0.5, bmr.y + bmr.h * 0.5);
          var dB = Math.hypot(sx - cx, sy - cy);
          if (dB < ballR) {
            var nxB = dB > 0 ? (sx - cx) / dB : 0;
            var nyB = dB > 0 ? (sy - cy) / dB : -1;
            var dotB = vx * nxB + vy * nyB;
            if (dotB < 0) {
              vx = (vx - 2 * dotB * nxB) * 0.92;
              vy = (vy - 2 * dotB * nyB) * 0.92;
            }
            bouncedPeg = true;
            ctx.strokeStyle = '#79f7eb';
            ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.stroke();
            break;
          }
        }
      }

      if (!bouncedPeg) {
        for (var p = 0; p < state.pegs.length; p++) {
          var pg = state.pegs[p];
          if (pg.hit || piercedSet.indexOf(p) !== -1) continue;
          var dx = sx - pg.x;
          var dy = sy - pg.y;
          var d = Math.hypot(dx, dy);
          if (d < ballR + pg.r && d > 0.001) {
            ctx.strokeStyle = pg.kind === 'gold' ? '#ffd369' : '#79f7eb';
            ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.arc(pg.x, pg.y, pg.r + 5.5, 0, Math.PI * 2); ctx.stroke();
            if (pierceSim > 0) {
              pierceSim--;
              piercedSet.push(p);
            } else {
              var nx = dx / d;
              var ny = dy / d;
              sx = pg.x + nx * (ballR + pg.r + 0.5);
              sy = pg.y + ny * (ballR + pg.r + 0.5);
              var dot = vx * nx + vy * ny;
              if (dot < 0) {
                vx = (vx - 2 * dot * nx) * 0.86;
                vy = (vy - 2 * dot * ny) * 0.86;
              }
              bouncedPeg = true;
              break;
            }
          }
        }
      }

      if (i % 2 === 0) {
        if (bouncedPeg) {
          postBounceDots++;
          if (postBounceDots > 6) break;
          var pa = (1 - postBounceDots / 7) * 0.86;
          ctx.fillStyle = 'rgba(121, 247, 235, ' + pa.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var alpha = (1 - i / 66) * 0.9;
          ctx.fillStyle = 'rgba(255, 226, 153, ' + alpha.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.3 - i * 0.024, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawLauncher() {
    ctx.save();
    ctx.translate(LAUNCH_X, LAUNCH_Y);

    ctx.save();
    ctx.rotate(state.aimAngle * 0.8);
    ctx.strokeStyle = 'rgba(226, 169, 59, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = '#1b3152';
    ctx.strokeStyle = state.aimCancelZone ? '#ff8e3c' : '#e2a93b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.rotate(state.aimAngle);
    ctx.fillStyle = '#e2a93b';
    ctx.fillRect(0, -6, 30, 12);
    ctx.fillStyle = '#fff3cf';
    ctx.fillRect(6, -2.5, 20, 5);
    ctx.restore();
  }

  function drawPortals() {
    for (var i = 0; i < state.portals.length; i++) {
      var por = state.portals[i];
      ctx.save();
      ctx.translate(por.x, por.y);
      ctx.rotate(state.realTime * 2.4);
      ctx.strokeStyle = por.color;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, por.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      var g = ctx.createRadialGradient(0, 0, 2, 0, 0, por.r);
      g.addColorStop(0, por.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, por.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = por.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(por.toX, por.toY, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBumpers() {
    for (var i = 0; i < state.bumpers.length; i++) {
      var b = state.bumpers[i];
      ctx.save();
      var grad = ctx.createLinearGradient(b.x - b.w * 0.5, b.y - 6, b.x - b.w * 0.5, b.y + 6);
      grad.addColorStop(0, '#f3c660');
      grad.addColorStop(1, '#9f6c19');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      roundRectPath(ctx, b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPegs() {
    for (var i = 0; i < state.pegs.length; i++) {
      var pg = state.pegs[i];
      if (pg.hit && pg.hitAnim <= 0) continue;

      ctx.save();
      ctx.translate(pg.x, pg.y);
      if (pg.hit) {
        var fade = clamp(pg.hitAnim / 0.24, 0, 1);
        ctx.globalAlpha = fade;
        var popScale = 1 + (1 - fade) * 0.75;
        ctx.scale(popScale, popScale);
        ctx.strokeStyle = pg.kind === 'gold' ? '#ffe299' : '#79f7eb';
        ctx.lineWidth = 2.5 * fade;
        ctx.beginPath();
        ctx.arc(0, 0, pg.r * 1.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.scale(pg.scale, pg.scale);

      var fill = '#4fd1c5';
      var glow = 'rgba(79, 209, 197, 0.35)';
      if (pg.kind === 'gold') { fill = '#ffd369'; glow = 'rgba(255, 211, 105, 0.58)'; }
      else if (pg.kind === 'bomb') { fill = '#ff7b3b'; glow = 'rgba(255, 123, 59, 0.58)'; }
      else if (pg.kind === 'armor') { fill = pg.hp === 2 ? '#b784f5' : '#e0b3ff'; glow = 'rgba(183, 132, 245, 0.45)'; }

      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, pg.r + 5, 0, Math.PI * 2);
      ctx.fill();

      var gem = ctx.createRadialGradient(-pg.r * 0.3, -pg.r * 0.3, 1, 0, 0, pg.r);
      gem.addColorStop(0, '#ffffff');
      gem.addColorStop(0.35, fill);
      gem.addColorStop(1, '#1c2c44');
      ctx.fillStyle = gem;
      ctx.beginPath();
      ctx.arc(0, 0, pg.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.5;
      if (pg.kind === 'gold') {
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(0, 6);
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
        ctx.stroke();
      } else if (pg.kind === 'bomb') {
        ctx.beginPath();
        ctx.arc(0, 0, pg.r * 0.48, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pg.kind === 'armor' && pg.hp === 2) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, pg.r - 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 精致鎏金星纹新月「归星舟」（以琉璃星徽取代拥挤溢出文字，彻底清爽零裁切！）
  function drawSkiff() {
    var x = state.skiffX;
    var y = PLAY_BOTTOM - 8;
    var hw = state.skiffW * 0.5;

    ctx.strokeStyle = 'rgba(226, 169, 59, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, y + 6);
    ctx.lineTo(W - 22, y + 6);
    ctx.stroke();

    var glow = ctx.createRadialGradient(x, y + 12, 2, x, y + 12, hw * 0.78);
    glow.addColorStop(0, 'rgba(83, 216, 204, 0.48)');
    glow.addColorStop(1, 'rgba(83, 216, 204, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(x, y + 12, hw * 0.78, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    var hull = ctx.createLinearGradient(x - hw, y - 6, x + hw, y + 14);
    hull.addColorStop(0, '#f3c660');
    hull.addColorStop(0.5, '#ffe49c');
    hull.addColorStop(1, '#c88b26');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#fff5d6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - hw, y - 5);
    ctx.quadraticCurveTo(x, y + 9, x + hw, y - 5);
    ctx.lineTo(x + hw - 10, y + 9);
    ctx.quadraticCurveTo(x, y + 20, x - hw + 10, y + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 船腹中央琉璃四角星徽
    ctx.fillStyle = '#19546b';
    ctx.beginPath();
    ctx.moveTo(x, y + 3);
    ctx.lineTo(x + 8, y + 9);
    ctx.lineTo(x, y + 15);
    ctx.lineTo(x - 8, y + 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#79f7eb';
    ctx.beginPath();
    ctx.arc(x, y + 9, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBalls() {
    for (var i = 0; i < state.balls.length; i++) {
      var b = state.balls[i];
      for (var t = b.trail.length - 1; t >= 1; t--) {
        var frac = 1 - t / b.trail.length;
        ctx.fillStyle = b.isMini
          ? 'rgba(255, 142, 60, ' + (frac * 0.45).toFixed(2) + ')'
          : 'rgba(83, 216, 204, ' + (frac * 0.42).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(b.trail[t].x, b.trail[t].y, b.r * frac * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.scaleX, b.scaleY);
      var grad = ctx.createRadialGradient(-3, -3, 1, 0, 0, b.r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, b.isMini ? '#ffbe76' : '#79f7eb');
      grad.addColorStop(1, b.isMini ? '#e65c00' : '#1b7a8a');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawRingsAndParticles() {
    for (var r = 0; r < state.rings.length; r++) {
      var rg = state.rings[r];
      ctx.save();
      ctx.globalAlpha = clamp(rg.life / rg.maxLife, 0, 1);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (var i = 0; i < state.particles.length; i++) {
      var pt = state.particles[i];
      var a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFloaters() {
    for (var i = 0; i < state.floaters.length; i++) {
      var fl = state.floaters[i];
      ctx.save();
      ctx.globalAlpha = clamp(fl.life / fl.maxLife, 0, 1);
      ctx.font = '900 ' + Math.round(14.5 * fl.scale) + 'px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(10, 20, 38, 0.92)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    }
  }

  // ==================== 输入绑定 ====================
  function toLogical(clientX, clientY) {
    return {
      x: (clientX - viewMetrics.left - viewMetrics.offsetX) / viewMetrics.scale,
      y: (clientY - viewMetrics.top - viewMetrics.offsetY) / viewMetrics.scale
    };
  }

  function updateAimFromPoint(pt) {
    if (state.pointerAiming && pt.y < LAUNCH_Y - 14) {
      state.aimCancelZone = true;
      return;
    }
    state.aimCancelZone = false;
    var ang = Math.atan2(pt.y - LAUNCH_Y, pt.x - LAUNCH_X);
    if (ang < 0) ang = pt.x < LAUNCH_X ? Math.PI - 0.24 : 0.24;
    var clamped = clamp(ang, 0.24, Math.PI - 0.24);
    if (Math.abs(clamped - state.aimAngle) > 0.045) global.PinballAudio.playRatchet();
    state.aimAngle = clamped;
  }

  canvas.addEventListener('pointerdown', function (e) {
    global.PinballAudio.ensure();
    var pt = toLogical(e.clientX, e.clientY);
    if (state.mode === 'firing') {
      triggerStarPulse(pt);
      return;
    }
    if (state.mode !== 'aim') return;
    dismissToastEarly();
    state.pointerAiming = true;
    state.aimStartX = pt.x;
    state.aimStartY = pt.y;
    state.aimStartMs = performance.now();
    state.aimCancelZone = false;
    updateAimFromPoint(pt);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    if (state.mode !== 'aim') return;
    if (state.pointerAiming || e.pointerType === 'mouse') {
      updateAimFromPoint(toLogical(e.clientX, e.clientY));
    }
  });

  canvas.addEventListener('pointerup', function (e) {
    if (!state.pointerAiming) return;
    state.pointerAiming = false;
    var cancelled = state.aimCancelZone;
    state.aimCancelZone = false;
    if (state.mode === 'aim' && !cancelled) {
      var pt = toLogical(e.clientX, e.clientY);
      updateAimFromPoint(pt);
      // 触控轻点极短防误触（若在顶部区域微碰 < 8px 且 < 90ms 仅微调炮口不误射）
      if (e.pointerType === 'touch' && pt.y < LAUNCH_Y + 35 && Math.hypot(pt.x - state.aimStartX, pt.y - state.aimStartY) < 8 && (performance.now() - state.aimStartMs) < 90) {
        return;
      }
      fireOrb();
    }
  });

  canvas.addEventListener('pointercancel', function () {
    state.pointerAiming = false;
    state.aimCancelZone = false;
  });

  ui.btnPulse.addEventListener('click', function () {
    global.PinballAudio.ensure();
    if (state.mode === 'firing') triggerStarPulse(null);
    else if (state.mode === 'aim') fireOrb();
  });

  global.addEventListener('keydown', function (e) {
    state.keys[e.code] = true;

    if (e.code === 'Escape') {
      if (!ui.screenJournal.classList.contains('hidden')) ui.screenJournal.classList.add('hidden');
      else if (state.mode === 'pause') closePause();
      else if (state.mode === 'aim' || state.mode === 'firing') openPause();
      return;
    }

    if (state.mode !== 'aim' && state.mode !== 'firing') return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.code) !== -1) {
      e.preventDefault();
    }
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) return;

    if (e.code === 'Space' || e.code === 'Enter') {
      if (state.mode === 'aim') fireOrb();
      else if (state.mode === 'firing') triggerStarPulse(null);
    }
  });

  global.addEventListener('keyup', function (e) { state.keys[e.code] = false; });

  function updateMuteUI() {
    var muted = global.PinballAudio.muted;
    ui.btnMute.textContent = muted ? '静' : '音';
    ui.btnMute.classList.toggle('muted', muted);
    ui.btnTitleMute.textContent = muted ? '音效：关' : '音效：开';
    ui.optSound.checked = !muted;
  }

  function toggleMute() {
    global.PinballAudio.setMuted(!global.PinballAudio.muted);
    if (!global.PinballAudio.muted) global.PinballAudio.ensure();
    updateMuteUI();
  }

  var modeBeforePause = 'aim';
  function openPause() {
    if (state.mode !== 'aim' && state.mode !== 'firing') return;
    modeBeforePause = state.mode;
    state.mode = 'pause';
    // 无尽试炼禁用“重铸本炉”防刷分！
    ui.btnRetryStage.classList.toggle('hidden', state.runType === 'endless');
    ui.screenPause.classList.remove('hidden');
  }

  function closePause() {
    ui.screenPause.classList.add('hidden');
    state.mode = modeBeforePause;
  }

  document.getElementById('btn-start').addEventListener('click', function () { startNewRun('story'); });
  document.getElementById('btn-start-endless').addEventListener('click', function () { startNewRun('endless'); });
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnTitleMute.addEventListener('click', toggleMute);
  document.getElementById('btn-pause').addEventListener('click', openPause);
  document.getElementById('btn-resume').addEventListener('click', closePause);
  ui.btnRetryStage.addEventListener('click', function () {
    ui.screenPause.classList.add('hidden');
    loadStage(state.stageIndex, true);
  });

  function backToTitle() {
    state.mode = 'title';
    ui.screenPause.classList.add('hidden');
    ui.screenResult.classList.add('hidden');
    ui.screenRelic.classList.add('hidden');
    ui.hudBar.classList.add('hidden');
    ui.bottomHud.classList.add('hidden');
    ui.relicStrip.classList.add('hidden');
    ui.toast.classList.add('hidden');
    ui.screenTitle.classList.remove('hidden');
  }

  document.getElementById('btn-back-title').addEventListener('click', backToTitle);
  document.getElementById('btn-res-title').addEventListener('click', backToTitle);
  document.getElementById('btn-play-again').addEventListener('click', function () { startNewRun(state.runType); });
  document.getElementById('btn-res-endless').addEventListener('click', function () { startNewRun('endless'); });

  ui.relicChoices.addEventListener('click', function (e) {
    var card = e.target.closest('.relic-card');
    if (!card) return;
    var rid = card.getAttribute('data-relic');
    for (var i = 0; i < global.StarlightData.RELICS.length; i++) {
      if (global.StarlightData.RELICS[i].id === rid) {
        state.relics.push(global.StarlightData.RELICS[i]);
        break;
      }
    }
    global.PinballAudio.playCatch();
    ui.screenRelic.classList.add('hidden');
    advanceNextStage();
  });

  document.getElementById('btn-title-journal').addEventListener('click', function () {
    var stages = global.StarlightData.STAGES;
    var html = '';
    for (var i = 0; i < stages.length; i++) {
      var lit = i < saveData.litStages;
      html += '<div class="journal-item' + (lit ? ' lit' : '') + '"><h3>' + stages[i].title + (lit ? ' · 已点亮' : ' · 未点亮') + '</h3>' +
        '<p>' + (lit ? stages[i].diary : '待星珠点亮此座星炉后显现观星手记。') + '</p></div>';
    }
    ui.journalList.innerHTML = html;
    ui.screenJournal.classList.remove('hidden');
  });

  document.getElementById('btn-close-journal').addEventListener('click', function () {
    ui.screenJournal.classList.add('hidden');
  });

  ui.optSound.addEventListener('change', function () {
    global.PinballAudio.setMuted(!ui.optSound.checked);
    updateMuteUI();
  });
  ui.optReduceShake.addEventListener('change', function () {
    saveData.reduceShake = ui.optReduceShake.checked;
    persistSave();
  });

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
  }

  var lastTime = performance.now();
  var accum = 0;
  var rafId = 0;
  var bgSuspended = false;

  function stopLoop() {
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startLoop() {
    if (!rafId && !bgSuspended && !document.hidden) {
      lastTime = performance.now();
      accum = 0;
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function loop(now) {
    rafId = 0;
    if (bgSuspended || document.hidden) return;
    var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accum += dt;
    while (accum >= FIXED_DT) {
      step(FIXED_DT);
      accum -= FIXED_DT;
    }
    render();
    if (!bgSuspended && !document.hidden) {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function onBgPause() {
    bgSuspended = true;
    stopLoop();
  }
  function onFgResume() {
    if (document.hidden) return;
    bgSuspended = false;
    syncCanvasMetrics();
    startLoop();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onBgPause();
    else onFgResume();
  });
  global.addEventListener('pagehide', onBgPause);
  global.addEventListener('blur', onBgPause);
  global.addEventListener('pageshow', onFgResume);
  global.addEventListener('focus', onFgResume);
  global.addEventListener('resize', syncCanvasMetrics);
  global.addEventListener('orientationchange', syncCanvasMetrics);
  if (typeof global.ResizeObserver === 'function') {
    new global.ResizeObserver(syncCanvasMetrics).observe(canvas);
  }

  initStars();
  loadSave();
  updateMuteUI();
  syncCanvasMetrics();
  startLoop();
})(window);

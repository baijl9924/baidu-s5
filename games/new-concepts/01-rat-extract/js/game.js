(function () {
  'use strict';

  var Data = window.RatData;
  var Icons = window.RatIcons;
  var Maps = window.RatMaps;
  var Audio = window.RatAudio;
  var Backpack = window.RatBackpack;

  var MAX_DPR = 2;
  var STORAGE_KEY = 's5_rat_extract_save_v1';

  // 安全存储封装：localStorage 全拒绝时无缝降级至内存，核心游玩零报错
  function getSafeStorage() {
    var mem = Object.create(null);
    var nativeStore = null;
    try {
      var probe = '__rat_extract_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      nativeStore = window.localStorage;
    } catch (_) {
      nativeStore = null;
    }
    return {
      get: function (k, fallback) {
        try {
          var v = nativeStore ? nativeStore.getItem(k) : mem[k];
          return v === undefined || v === null ? fallback : v;
        } catch (_) {
          return k in mem ? mem[k] : fallback;
        }
      },
      set: function (k, v) {
        mem[k] = String(v);
        if (!nativeStore) return false;
        try {
          nativeStore.setItem(k, String(v));
          return true;
        } catch (_) {
          return false;
        }
      }
    };
  }

  var storage = getSafeStorage();

  function loadProfile() {
    var def = {
      cash: 0,
      bestRun: 0,
      raidsWon: 0,
      selectedMap: 0,
      upgrades: { bag: 0, bait: 0, glove: 0, shoes: 0 },
      codex: {}
    };
    try {
      var raw = storage.get(STORAGE_KEY, '');
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        def.cash = Math.max(0, Number(parsed.cash) || 0);
        def.bestRun = Math.max(0, Number(parsed.bestRun) || 0);
        def.raidsWon = Math.max(0, Number(parsed.raidsWon) || 0);
        def.selectedMap = Math.max(0, Math.min(Maps.MAPS.length - 1, Number(parsed.selectedMap) || 0));
        if (parsed.upgrades) {
          def.upgrades.bag = Math.max(0, Math.min(2, Number(parsed.upgrades.bag) || 0));
          def.upgrades.bait = Math.max(0, Math.min(2, Number(parsed.upgrades.bait) || 0));
          def.upgrades.glove = Math.max(0, Math.min(2, Number(parsed.upgrades.glove) || 0));
          def.upgrades.shoes = Math.max(0, Math.min(2, Number(parsed.upgrades.shoes) || 0));
        }
        if (parsed.codex && typeof parsed.codex === 'object') {
          def.codex = parsed.codex;
        }
      }
    } catch (_) {}
    return def;
  }

  function saveProfile() {
    try {
      storage.set(STORAGE_KEY, JSON.stringify(profile));
    } catch (_) {}
  }

  var profile = loadProfile();

  // DOM 句柄
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var hudTop = document.getElementById('hud-top');
  var hudBottom = document.getElementById('hud-bottom');
  var elTime = document.getElementById('hud-time');
  var elHp = document.getElementById('hud-hp');
  var elVal = document.getElementById('hud-val');
  var elPosture = document.getElementById('hud-posture');
  var elStamina = document.getElementById('hud-stamina');
  var elToast = document.getElementById('toast-banner');

  var btnMute = document.getElementById('btn-mute');
  var btnTitleMute = document.getElementById('btn-title-mute');
  var btnPause = document.getElementById('btn-pause');
  var btnBait = document.getElementById('btn-bait');
  var btnSprint = document.getElementById('btn-sprint');
  var btnBag = document.getElementById('btn-bag');
  var btnInteract = document.getElementById('btn-interact');

  var overlayTitle = document.getElementById('overlay-title');
  var overlayHideout = document.getElementById('overlay-hideout');
  var overlayPause = document.getElementById('overlay-pause');
  var overlayResult = document.getElementById('overlay-result');

  var elTitleWallet = document.getElementById('title-wallet');
  var elMapPicker = document.getElementById('map-picker');
  var elHideoutTitle = document.getElementById('hideout-title');
  var elHideoutWallet = document.getElementById('hideout-wallet');
  var elHideoutBody = document.getElementById('hideout-body');
  var tabUpgrades = document.getElementById('tab-upgrades');
  var tabCodex = document.getElementById('tab-codex');

  var elResultStamp = document.getElementById('result-stamp');
  var elResultTitle = document.getElementById('result-title');
  var elResultSub = document.getElementById('result-sub');
  var elResultReceipt = document.getElementById('result-receipt');

  var view = { left: 0, top: 0, cssW: 390, cssH: 844, dpr: 1, camScale: 1 };
  var paperPattern = null;

  var toastTimer = 0;
  function showToast(msg, dur) {
    elToast.textContent = msg;
    elToast.classList.remove('is-hidden');
    toastTimer = dur || 2.1;
  }

  // 零 GC 对象池
  var particles = [];
  var ripples = [];
  var callouts = [];
  var ghosts = [];
  for (var pi = 0; pi < 56; pi++) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: '#d92626' });
  }
  for (var ri = 0; ri < 16; ri++) {
    ripples.push({ active: false, x: 0, y: 0, r: 8, maxR: 120, life: 0, maxLife: 0.7, color: '#d92626' });
  }
  for (var ci = 0; ci < 16; ci++) {
    callouts.push({ active: false, x: 0, y: 0, vy: -34, life: 0, maxLife: 1.3, text: '', color: '#1b2432', bg: '#fef08a' });
  }
  for (var gi = 0; gi < 12; gi++) {
    ghosts.push({ active: false, x: 0, y: 0, angle: 0, life: 0, maxLife: 0.45 });
  }

  function spawnParticle(x, y, vx, vy, size, color, maxLife) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.color = color;
        p.life = maxLife;
        p.maxLife = maxLife;
        return;
      }
    }
  }

  function spawnRipple(x, y, maxR, color, maxLife) {
    for (var i = 0; i < ripples.length; i++) {
      var rp = ripples[i];
      if (!rp.active) {
        rp.active = true;
        rp.x = x;
        rp.y = y;
        rp.r = 14;
        rp.maxR = maxR;
        rp.color = color;
        rp.life = maxLife;
        rp.maxLife = maxLife;
        return;
      }
    }
  }

  function spawnCallout(x, y, text, color, bg, maxLife) {
    for (var i = 0; i < callouts.length; i++) {
      var c = callouts[i];
      if (!c.active) {
        c.active = true;
        c.x = x;
        c.y = y;
        c.vy = -38;
        c.text = text;
        c.color = color || '#1b2432';
        c.bg = bg || '#fef08a';
        c.life = maxLife || 1.35;
        c.maxLife = maxLife || 1.35;
        return;
      }
    }
  }

  function spawnGhost(x, y, angle) {
    for (var i = 0; i < ghosts.length; i++) {
      var g = ghosts[i];
      if (!g.active) {
        g.active = true;
        g.x = x;
        g.y = y;
        g.angle = angle;
        g.life = 0.42;
        g.maxLife = 0.42;
        return;
      }
    }
  }

  // 主状态
  var state = {
    mode: 'title', // title | playing | looting | paused | result
    bgPaused: false,
    rafId: 0,
    lastTs: 0,
    demoTime: 0,
    hideoutTab: 'upgrades',

    map: Maps.MAPS[0],
    elapsed: 0,
    timeLeft: 95,
    shake: 0,
    redFlash: 0,

    camX: 490,
    camY: 590,

    player: {
      x: 150,
      y: 1050,
      r: 16,
      angle: -Math.PI * 0.5,
      vx: 0,
      vy: 0,
      hp: 3,
      invuln: 0,
      stamina: 100,
      staminaMax: 100,
      frantic: false,
      dodgeBoost: 0,
      dodgeCooldown: 0,
      dodgeCount: 0,
      dodgeBonusCash: 0,
      wobble: 0,
      noiseR: 34,
      stepDist: 0,
      baitsLeft: 2,
      baitRadius: 205
    },

    bag: null,
    bagEval: null,
    crates: [],
    guards: [],
    baits: [], // { x, y, life, maxLife, radius, pulse }
    activeExit: null,
    extractProgress: 0,
    nearCrate: null
  };

  // 输入管理（键鼠 + pointerId 多指触控摇杆 + 冲刺按住）
  var keys = Object.create(null);
  var joy = { active: false, pointerId: -1, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };
  var sprintHold = false;
  var sprintPointerId = -1;

  function clearInputs() {
    for (var k in keys) keys[k] = false;
    joy.active = false;
    joy.pointerId = -1;
    joy.dx = 0;
    joy.dy = 0;
    sprintHold = false;
    sprintPointerId = -1;
    btnSprint.classList.remove('is-active');
  }

  // 背包 UI 实例
  var bagUI = Backpack.createBackpackUI({
    audio: Audio,
    onToast: function (m) { showToast(m, 1.9); },
    onChanged: function () {
      refreshBagEval();
      updatePlayingHud();
    },
    onClose: function () {
      if (state.mode === 'looting') {
        state.mode = 'playing';
      }
    }
  });

  function refreshBagEval() {
    if (!state.bag) return;
    state.bagEval = Backpack.evaluateBag(state.bag);
  }

  // 离屏烘焙：蓝图方格草图纸（一次性绘制，零每帧重算）
  function bakeBlueprintPaper() {
    var tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    var tctx = tile.getContext('2d');
    tctx.fillStyle = '#f5efe0';
    tctx.fillRect(0, 0, 128, 128);

    // 蓝图细格线
    tctx.strokeStyle = 'rgba(33, 75, 128, 0.09)';
    tctx.lineWidth = 1;
    for (var p = 0; p < 128; p += 32) {
      tctx.beginPath();
      tctx.moveTo(p + 0.5, 0);
      tctx.lineTo(p + 0.5, 128);
      tctx.moveTo(0, p + 0.5);
      tctx.lineTo(128, p + 0.5);
      tctx.stroke();
    }
    tctx.strokeStyle = 'rgba(33, 75, 128, 0.16)';
    tctx.strokeRect(0.5, 0.5, 127, 127);

    // 纸张纤维杂点
    var seed = 4242;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    tctx.strokeStyle = 'rgba(120, 96, 68, 0.065)';
    for (var n = 0; n < 42; n++) {
      var x = rnd() * 128;
      var y = rnd() * 128;
      var len = 3 + rnd() * 7;
      var a = rnd() * Math.PI;
      tctx.beginPath();
      tctx.moveTo(x, y);
      tctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      tctx.stroke();
    }
    paperPattern = ctx.createPattern(tile, 'repeat');
  }

  // 几何与射线工具
  function resolveCircleWalls(ent, walls) {
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      var nearX = Math.max(w.x, Math.min(ent.x, w.x + w.w));
      var nearY = Math.max(w.y, Math.min(ent.y, w.y + w.h));
      var dx = ent.x - nearX;
      var dy = ent.y - nearY;
      var d2 = dx * dx + dy * dy;
      if (d2 < ent.r * ent.r) {
        var d = Math.sqrt(d2);
        if (d > 0.0001) {
          var push = ent.r - d;
          ent.x += (dx / d) * push;
          ent.y += (dy / d) * push;
        } else {
          // 中心落入矩形内时向最近边推出
          var dl = ent.x - w.x;
          var dr = w.x + w.w - ent.x;
          var dt = ent.y - w.y;
          var db = w.y + w.h - ent.y;
          var m = Math.min(dl, dr, dt, db);
          if (m === dl) ent.x = w.x - ent.r;
          else if (m === dr) ent.x = w.x + w.w + ent.r;
          else if (m === dt) ent.y = w.y - ent.r;
          else ent.y = w.y + w.h + ent.r;
        }
      }
    }
  }

  function rayRectIntersect(ox, oy, dx, dy, maxDist, rect) {
    var invX = dx !== 0 ? 1 / dx : 1e9;
    var invY = dy !== 0 ? 1 / dy : 1e9;
    var t1 = (rect.x - ox) * invX;
    var t2 = (rect.x + rect.w - ox) * invX;
    var t3 = (rect.y - oy) * invY;
    var t4 = (rect.y + rect.h - oy) * invY;
    var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax || tmin > maxDist) return maxDist;
    return tmin >= 0 ? tmin : maxDist;
  }

  function castRayWalls(ox, oy, angle, maxDist, walls) {
    var dx = Math.cos(angle);
    var dy = Math.sin(angle);
    var best = maxDist;
    for (var i = 0; i < walls.length; i++) {
      var hit = rayRectIntersect(ox, oy, dx, dy, best, walls[i]);
      if (hit < best) best = hit;
    }
    return best;
  }

  function hasLineOfSight(x1, y1, x2, y2, walls) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var dist = Math.hypot(dx, dy);
    if (dist < 1) return true;
    var hit = castRayWalls(x1, y1, Math.atan2(dy, dx), dist, walls);
    return hit >= dist - 3;
  }

  function angleDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // 初始化单局摸金行动
  function initRaid(mapIdx) {
    var m = Maps.MAPS[mapIdx] || Maps.MAPS[0];
    state.map = m;
    state.elapsed = 0;
    state.timeLeft = m.timeLimit;
    state.shake = 0;
    state.redFlash = 0;
    state.activeExit = null;
    state.extractProgress = 0;
    state.nearCrate = null;
    state.baits = [];

    // 读藏身处升级
    var bagLv = Data.UPGRADES[0].levels[profile.upgrades.bag];
    var baitLv = Data.UPGRADES[1].levels[profile.upgrades.bait];
    var shoeLv = Data.UPGRADES[3].levels[profile.upgrades.shoes];

    state.bag = Backpack.createBag(bagLv.cols, bagLv.rows);
    refreshBagEval();

    var p = state.player;
    p.x = m.spawn.x;
    p.y = m.spawn.y;
    p.angle = -Math.PI * 0.5;
    p.vx = 0;
    p.vy = 0;
    p.hp = 3;
    p.invuln = 0;
    p.staminaMax = shoeLv.staminaMax;
    p.stamina = shoeLv.staminaMax;
    p.frantic = false;
    p.dodgeBoost = 0;
    p.dodgeCooldown = 0;
    p.dodgeCount = 0;
    p.dodgeBonusCash = 0;
    p.wobble = 0;
    p.noiseR = 34;
    p.stepDist = 0;
    p.baitsLeft = baitLv.count;
    p.baitRadius = baitLv.radius;

    var initCam = clampCameraToMap(p.x, p.y);
    state.camX = initCam.x;
    state.camY = initCam.y;

    // 克隆箱子并生成离线随机战利品
    state.crates = [];
    for (var i = 0; i < m.crates.length; i++) {
      var mc = m.crates[i];
      state.crates.push({
        id: mc.id,
        x: mc.x,
        y: mc.y,
        tier: mc.tier,
        label: mc.label,
        loot: Data.rollLootForCrate(mc.tier, m.redBoost),
        scanTimer: 0,
        revealedCount: 0,
        autoOpened: false
      });
    }

    // 克隆巡逻怪
    state.guards = [];
    for (var g = 0; g < m.guards.length; g++) {
      var mg = m.guards[g];
      var wp0 = mg.waypoints[0];
      var wp1 = mg.waypoints[1] || wp0;
      state.guards.push({
        id: mg.id,
        name: mg.name,
        role: mg.role,
        x: wp0.x,
        y: wp0.y,
        r: mg.role === 'heavy' ? 19 : 16,
        angle: Math.atan2(wp1.y - wp0.y, wp1.x - wp0.x),
        speed: mg.speed,
        chaseSpeed: mg.chaseSpeed,
        visionRange: mg.visionRange,
        visionHalfAngle: mg.visionHalfAngle,
        hearRadius: mg.hearRadius,
        waypoints: mg.waypoints,
        wpIdx: 1 % mg.waypoints.length,
        aiState: 'patrol', // patrol | bait | investigate | chase
        alert: 0,
        sawPlayerNearEdge: false,
        targetX: wp1.x,
        targetY: wp1.y,
        stateTimer: 0,
        pauseTimer: 0,
        bob: Math.random() * 6.28
      });
    }

    // 清空粒子池
    for (var a = 0; a < particles.length; a++) particles[a].active = false;
    for (var b = 0; b < ripples.length; b++) ripples[b].active = false;
    for (var c = 0; c < callouts.length; c++) callouts[c].active = false;
    for (var d = 0; d < ghosts.length; d++) ghosts[d].active = false;

    clearInputs();
    updatePlayingHud();
  }

  function updatePlayingHud() {
    var sec = Math.max(0, Math.ceil(state.timeLeft));
    elTime.textContent = sec + 's';
    elTime.className = 'hud-stat pill-time' + (sec <= 15 ? ' is-urgent' : '');
    elHp.textContent = '♥' + state.player.hp;
    var val = state.bagEval ? state.bagEval.totalValue : 0;
    var used = state.bagEval ? state.bagEval.usedCells : 0;
    var tot = state.bagEval ? state.bagEval.totalCells : 12;
    elVal.textContent = '¥' + val;
    btnBag.textContent = '背包 ' + used + '/' + tot;
    btnBait.textContent = '打窝 ×' + state.player.baitsLeft;
    btnBait.disabled = state.player.baitsLeft <= 0;

    if (state.player.frantic) {
      elPosture.textContent = '连滚带爬!';
      elPosture.className = 'posture-badge is-frantic';
    } else if (state.player.dodgeBoost > 0) {
      elPosture.textContent = '身材很曼妙!';
      elPosture.className = 'posture-badge';
    } else {
      elPosture.textContent = '从从容容';
      elPosture.className = 'posture-badge';
    }
    elStamina.style.width = Math.round((state.player.stamina / state.player.staminaMax) * 100) + '%';

    if (state.nearCrate && state.nearCrate.loot.length > 0 && state.nearCrate.revealedCount > 0) {
      btnInteract.classList.remove('is-hidden');
      btnInteract.textContent = '拿走 ' + state.nearCrate.label + ' (' + state.nearCrate.loot.length + ')';
    } else {
      btnInteract.classList.add('is-hidden');
    }
  }

  function throwBait() {
    if (state.mode !== 'playing') return;
    var p = state.player;
    if (p.baitsLeft <= 0) {
      showToast('打窝外卖已用完！去藏身处可升级携带量', 1.6);
      return;
    }
    Audio.unlock();
    p.baitsLeft--;
    var tx = p.x + Math.cos(p.angle) * 76;
    var ty = p.y + Math.sin(p.angle) * 76;
    // 防止打窝穿入墙体
    var dist = castRayWalls(p.x, p.y, p.angle, 76, state.map.walls);
    tx = p.x + Math.cos(p.angle) * Math.max(18, dist - 14);
    ty = p.y + Math.sin(p.angle) * Math.max(18, dist - 14);

    state.baits.push({
      x: tx,
      y: ty,
      life: 6.0,
      maxLife: 6.0,
      radius: p.baitRadius,
      pulse: 0
    });
    spawnRipple(tx, ty, p.baitRadius, '#d97706', 0.85);
    spawnCallout(tx, ty - 18, '打窝！9.9外卖管饱', '#1b2432', '#fde047', 1.5);
    Audio.playBaitThrow();

    // 吸引范围内非追击巡逻怪
    var lured = 0;
    for (var i = 0; i < state.guards.length; i++) {
      var g = state.guards[i];
      var d = Math.hypot(g.x - tx, g.y - ty);
      if (d <= p.baitRadius && g.aiState !== 'chase') {
        g.aiState = 'bait';
        g.targetX = tx + (Math.random() - 0.5) * 24;
        g.targetY = ty + (Math.random() - 0.5) * 24;
        g.stateTimer = 5.6;
        g.alert = Math.max(0, g.alert - 0.5);
        lured++;
        spawnCallout(g.x, g.y - 26, '团建抢食!', '#ffffff', '#d97706', 1.3);
      }
    }
    if (lured > 0) {
      showToast('打窝成功！钓走了 ' + lured + ' 名巡逻怪！', 1.8);
    } else {
      showToast('已打窝！巡逻靠近香味范围就会上钩', 1.6);
    }
    updatePlayingHud();
  }

  function triggerGracefulDodge(guard) {
    var p = state.player;
    if (p.dodgeCooldown > 0) return;
    p.dodgeCooldown = 3.2;
    p.dodgeBoost = 1.35;
    p.dodgeCount++;
    p.dodgeBonusCash += 350;
    p.stamina = Math.min(p.staminaMax, p.stamina + 25);
    Audio.playGracefulDodge();
    spawnGhost(p.x, p.y, p.angle);
    spawnCallout(p.x, p.y - 28, '我的身材很曼妙 +¥350', '#ffffff', '#7c3aed', 1.6);
    if (guard) {
      spawnCallout(guard.x, guard.y - 28, '人呢?!', '#1b2432', '#fef08a', 1.1);
    }
    for (var k = 0; k < 10; k++) {
      var a = (Math.PI * 2 * k) / 10;
      spawnParticle(p.x, p.y, Math.cos(a) * 95, Math.sin(a) * 95, 4, '#a855f7', 0.45);
    }
  }

  function openBagOverlay(crate) {
    if (state.mode !== 'playing') return;
    clearInputs();
    state.mode = 'looting';
    bagUI.open(state.bag, crate || null);
  }

  function finishRaid(success, exitUsed) {
    clearInputs();
    if (bagUI.isOpen()) bagUI.close();
    Audio.stopMusic();
    state.mode = 'result';

    refreshBagEval();
    var ev = state.bagEval;
    var mult = success && exitUsed ? exitUsed.mult : 1.0;
    var bagEarned = success ? Math.round(ev.bagValue * mult) : 0;
    var safeEarned = ev.safeValue;
    var dodgeCash = success ? state.player.dodgeBonusCash : 0;
    var insurance = (!success && bagEarned === 0 && safeEarned === 0) ? Math.max(200, Math.round(ev.bagValue * 0.15)) : 0;
    var grandTotal = bagEarned + safeEarned + dodgeCash + insurance;

    // 写入藏身处资产与图鉴
    profile.cash += grandTotal;
    if (grandTotal > profile.bestRun) profile.bestRun = grandTotal;
    if (success) {
      profile.raidsWon++;
      for (var i = 0; i < state.bag.items.length; i++) {
        profile.codex[state.bag.items[i].itemId] = true;
      }
    }
    if (state.bag.safeItem) {
      profile.codex[state.bag.safeItem.itemId] = true;
    }
    saveProfile();

    var hadRed = false;
    if (success && ev.hasRed) hadRed = true;
    if (!success && state.bag.safeItem) {
      var sd = Data.LOOT_BY_ID[state.bag.safeItem.itemId];
      if (sd && sd.rarity === 'red') hadRed = true;
    }

    var verdict = Data.getRunVerdict(success, grandTotal, hadRed, state.player.dodgeCount, !!(exitUsed && exitUsed.highRisk));
    if (success) {
      Audio.playExtractSuccess(!!(exitUsed && exitUsed.highRisk));
    } else {
      Audio.playBusted();
    }

    elResultStamp.textContent = success ? ('撤离成功 · ' + exitUsed.name) : '行动翻车 · 蒜鸟蒜鸟';
    elResultStamp.className = 'result-stamp' + (success ? '' : ' is-fail');
    elResultTitle.textContent = verdict.title;
    elResultSub.textContent = verdict.sub;

    var lines = [];
    if (success) {
      lines.push('<div class="receipt-line"><span>背包货值（含羁绊 ' + (ev.synergyValueDelta >= 0 ? '+¥' + ev.synergyValueDelta : '-¥' + Math.abs(ev.synergyValueDelta)) + '）</span><strong>¥' + ev.bagValue + '</strong></div>');
      lines.push('<div class="receipt-line"><span>撤离闸口倍率（' + exitUsed.tag + '）</span><strong>×' + mult.toFixed(2).replace(/\.00$/, '.0') + ' → ¥' + bagEarned + '</strong></div>');
    } else {
      lines.push('<div class="receipt-line"><span>遗失背包物资</span><strong>¥' + ev.bagValue + '（已掉落）</strong></div>');
    }
    lines.push('<div class="receipt-line"><span>裤兜安全箱保底</span><strong>¥' + safeEarned + '</strong></div>');
    if (dodgeCash > 0) {
      lines.push('<div class="receipt-line"><span>曼妙擦边闪避补贴（' + state.player.dodgeCount + '次）</span><strong>+¥' + dodgeCash + '</strong></div>');
    }
    if (insurance > 0) {
      lines.push('<div class="receipt-line"><span>鼠鼠摸金安慰险（15%）</span><strong>+¥' + insurance + '</strong></div>');
    }
    lines.push('<div class="receipt-line is-total"><span>本局净入账</span><strong>+¥' + grandTotal + '</strong></div>');
    lines.push('<div class="receipt-line"><span>藏身处总资产</span><strong>¥' + profile.cash + '</strong></div>');
    elResultReceipt.innerHTML = lines.join('');

    hudTop.classList.add('is-hidden');
    hudBottom.classList.add('is-hidden');
    overlayResult.classList.remove('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'false');
    renderTitleUi();
  }

  // 主模拟推进（支持摸箱慢镜 0.22×）
  function stepSimulation(rawDt) {
    if (toastTimer > 0) {
      toastTimer -= rawDt;
      if (toastTimer <= 0) {
        elToast.classList.add('is-hidden');
      }
    }

    if (state.mode === 'title') {
      state.demoTime += rawDt;
      // 标题背景实时巡逻演播（让手电筒扫过蓝图，首屏充满生命力）
      for (var dg = 0; dg < state.guards.length; dg++) {
        var gg = state.guards[dg];
        gg.bob += rawDt * 5;
        var wp = gg.waypoints[gg.wpIdx];
        var dwp = Math.hypot(wp.x - gg.x, wp.y - gg.y);
        if (dwp < 16) {
          gg.wpIdx = (gg.wpIdx + 1) % gg.waypoints.length;
        } else {
          var want = Math.atan2(wp.y - gg.y, wp.x - gg.x);
          gg.angle += angleDiff(gg.angle, want) * Math.min(1, rawDt * 4.5);
          gg.x += Math.cos(gg.angle) * gg.speed * 0.72 * rawDt;
          gg.y += Math.sin(gg.angle) * gg.speed * 0.72 * rawDt;
        }
      }
      return;
    }

    if (state.mode !== 'playing' && state.mode !== 'looting') return;

    var timeScale = state.mode === 'looting' ? 0.22 : 1.0;
    var dt = rawDt * timeScale;

    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt * 24);
    if (state.redFlash > 0) state.redFlash = Math.max(0, state.redFlash - rawDt * 1.8);

    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finishRaid(false, null);
      return;
    }

    var p = state.player;
    var shoeLv = Data.UPGRADES[3].levels[profile.upgrades.shoes];
    var gloveLv = Data.UPGRADES[2].levels[profile.upgrades.glove];

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.dodgeBoost > 0) p.dodgeBoost = Math.max(0, p.dodgeBoost - dt);
    if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);

    // 1. 玩家移动与双态物理（从从容容 vs 连滚带爬）
    var ix = 0;
    var iy = 0;
    if (state.mode === 'playing') {
      if (keys.KeyW || keys.ArrowUp) iy -= 1;
      if (keys.KeyS || keys.ArrowDown) iy += 1;
      if (keys.KeyA || keys.ArrowLeft) ix -= 1;
      if (keys.KeyD || keys.ArrowRight) ix += 1;
      if (joy.active) {
        ix += joy.dx;
        iy += joy.dy;
      }
    }
    var mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
      mag = 1;
    }

    var wantSprint = state.mode === 'playing' && (sprintHold || keys.ShiftLeft || keys.ShiftRight) && mag > 0.1;
    var weightPenalty = state.bagEval ? Math.min(34, state.bagEval.totalWeight * 5.2) : 0;

    if (wantSprint && p.stamina > 2) {
      p.frantic = true;
      p.stamina = Math.max(0, p.stamina - dt * 28);
    } else {
      p.frantic = false;
      p.stamina = Math.min(p.staminaMax, p.stamina + dt * (mag > 0.1 ? 14 : 26));
    }

    var baseSpeed = p.frantic ? (212 + shoeLv.speedBonus - weightPenalty * 0.65) : (124 - weightPenalty * 0.32);
    if (p.dodgeBoost > 0) baseSpeed += 58;
    var targetVx = ix * Math.max(76, baseSpeed);
    var targetVy = iy * Math.max(76, baseSpeed);

    // 连滚带爬带滑稽物理漂移惯性
    var smooth = p.frantic ? Math.min(1, dt * 7.5) : Math.min(1, dt * 16);
    p.vx += (targetVx - p.vx) * smooth;
    p.vy += (targetVy - p.vy) * smooth;

    var prevX = p.x;
    var prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    resolveCircleWalls(p, state.map.walls);

    var moved = Math.hypot(p.x - prevX, p.y - prevY);
    if (moved > 0.4) {
      p.angle = Math.atan2(p.vy, p.vx);
      p.wobble += dt * (p.frantic ? 24 : 9);
      p.stepDist += moved;
      if (p.stepDist >= (p.frantic ? 26 : 34)) {
        p.stepDist = 0;
        Audio.playStep(p.frantic);
        if (p.frantic) {
          spawnRipple(p.x, p.y, 138, 'rgba(217, 38, 38, 0.55)', 0.45);
          spawnParticle(p.x, p.y, -p.vx * 0.25 + (Math.random() - 0.5) * 30, -p.vy * 0.25 + (Math.random() - 0.5) * 30, 3.5, '#60a5fa', 0.35);
        }
      }
      if (p.dodgeBoost > 0 && Math.random() < dt * 14) {
        spawnGhost(p.x, p.y, p.angle);
      }
    }

    // 噪音圈大小
    var targetNoise = mag > 0.1 ? (p.frantic ? 148 : 38) : 22;
    p.noiseR += (targetNoise - p.noiseR) * Math.min(1, rawDt * 10);

    // 2. 更新打窝诱饵
    for (var bi = state.baits.length - 1; bi >= 0; bi--) {
      var bt = state.baits[bi];
      bt.life -= dt;
      bt.pulse += dt * 3.5;
      if (bt.pulse >= 1) {
        bt.pulse = 0;
        spawnRipple(bt.x, bt.y, bt.radius * 0.72, 'rgba(217, 119, 6, 0.45)', 0.7);
      }
      if (bt.life <= 0) {
        state.baits.splice(bi, 1);
      }
    }

    // 3. 更新箱子靠近自动扫货
    var closestCrate = null;
    var bestCrateDist = 60;
    for (var ci2 = 0; ci2 < state.crates.length; ci2++) {
      var cr = state.crates[ci2];
      var cd = Math.hypot(p.x - cr.x, p.y - cr.y);
      if (cd < bestCrateDist) {
        bestCrateDist = cd;
        closestCrate = cr;
      }
    }
    state.nearCrate = closestCrate;

    if (closestCrate && closestCrate.revealedCount < closestCrate.loot.length && state.mode === 'playing') {
      var perItem = 0.46 / gloveLv.speedMult;
      closestCrate.scanTimer += dt;
      if (closestCrate.scanTimer >= perItem) {
        closestCrate.scanTimer = 0;
        var entry = closestCrate.loot[closestCrate.revealedCount];
        entry.revealed = true;
        closestCrate.revealedCount++;
        var lDef = Data.LOOT_BY_ID[entry.itemId];
        Audio.playSearchTick(closestCrate.revealedCount);
        Audio.playLootReveal(lDef.rarity);

        if (lDef.rarity === 'red') {
          state.redFlash = 1.0;
          state.shake = 10;
          spawnCallout(closestCrate.x, closestCrate.y - 30, '出大红啦!! ' + lDef.shortName, '#ffffff', '#d92626', 1.9);
          showToast('卧槽出大红了！' + lDef.name + ' (¥' + lDef.value + ')', 2.2);
          for (var rp = 0; rp < 18; rp++) {
            var ra = (Math.PI * 2 * rp) / 18;
            spawnParticle(closestCrate.x, closestCrate.y, Math.cos(ra) * (90 + Math.random() * 80), Math.sin(ra) * (90 + Math.random() * 80), 5, rp % 2 === 0 ? '#ffd43b' : '#d92626', 0.65);
          }
        } else {
          spawnCallout(closestCrate.x, closestCrate.y - 24, lDef.shortName + ' ¥' + lDef.value, '#1b2432', Data.RARITY_META[lDef.rarity].bg, 1.2);
        }

        // 整箱扫完首次自动弹出慢镜理包抽屉
        if (closestCrate.revealedCount >= closestCrate.loot.length && !closestCrate.autoOpened) {
          closestCrate.autoOpened = true;
          openBagOverlay(closestCrate);
        }
      }
    }

    // 4. 更新巡逻 AI 与视野/听觉检测
    var anyChasing = false;
    var maxDanger = 0;
    for (var gi2 = 0; gi2 < state.guards.length; gi2++) {
      var g = state.guards[gi2];
      g.bob += dt * (g.aiState === 'chase' ? 14 : 6);

      var distToP = Math.hypot(p.x - g.x, p.y - g.y);
      var angToP = Math.atan2(p.y - g.y, p.x - g.x);
      var aDiff = Math.abs(angleDiff(g.angle, angToP));

      var inVision = distToP <= g.visionRange && aDiff <= g.visionHalfAngle && hasLineOfSight(g.x, g.y, p.x, p.y, state.map.walls);
      var nearEdge = distToP <= g.visionRange + 24 && aDiff <= g.visionHalfAngle + 0.16 && hasLineOfSight(g.x, g.y, p.x, p.y, state.map.walls);
      var heardNoise = p.frantic && distToP <= g.hearRadius && p.noiseR > 80;

      if (inVision) {
        var fillRate = distToP < 95 ? 2.6 : 1.45;
        g.alert = Math.min(1, g.alert + dt * fillRate);
        g.targetX = p.x;
        g.targetY = p.y;
        g.sawPlayerNearEdge = true;
        if (g.alert >= 1) {
          if (g.aiState !== 'chase') {
            Audio.playGuardAlert();
            spawnCallout(g.x, g.y - 30, '抓到鼠鼠了!', '#ffffff', '#d92626', 1.3);
          }
          g.aiState = 'chase';
          g.stateTimer = 3.2;
        } else if (g.aiState === 'patrol' || g.aiState === 'bait') {
          g.aiState = 'investigate';
          g.stateTimer = 2.6;
        }
      } else {
        // 如果刚才在视野边缘惊险擦身脱出，触发「我的身材很曼妙」！
        if (g.sawPlayerNearEdge && !nearEdge && g.alert >= 0.25 && g.alert < 0.96 && distToP < g.visionRange + 45) {
          g.sawPlayerNearEdge = false;
          triggerGracefulDodge(g);
        }
        g.alert = Math.max(0, g.alert - dt * 0.42);
        if (heardNoise && g.aiState !== 'chase') {
          g.aiState = 'investigate';
          g.targetX = p.x;
          g.targetY = p.y;
          g.stateTimer = 2.8;
          g.alert = Math.min(0.85, g.alert + dt * 0.9);
        }
      }

      // 没在追击时检测是否有香喷喷打窝诱饵
      if (g.aiState !== 'chase' && g.aiState !== 'bait') {
        for (var b2 = 0; b2 < state.baits.length; b2++) {
          var bt2 = state.baits[b2];
          if (Math.hypot(g.x - bt2.x, g.y - bt2.y) <= bt2.radius) {
            g.aiState = 'bait';
            g.targetX = bt2.x;
            g.targetY = bt2.y;
            g.stateTimer = Math.min(5.0, bt2.life);
            spawnCallout(g.x, g.y - 26, '真香!团建去', '#ffffff', '#d97706', 1.1);
            break;
          }
        }
      }

      // 移动状态机
      var moveSpeed = g.speed;
      if (g.aiState === 'chase') {
        anyChasing = true;
        moveSpeed = g.chaseSpeed;
        g.stateTimer -= dt;
        if (inVision) g.stateTimer = 3.2;
        if (g.stateTimer <= 0) {
          g.aiState = 'investigate';
          g.stateTimer = 1.8;
        }
      } else if (g.aiState === 'bait') {
        moveSpeed = g.speed * 1.15;
        g.stateTimer -= dt;
        if (g.stateTimer <= 0) {
          g.aiState = 'patrol';
        }
      } else if (g.aiState === 'investigate') {
        moveSpeed = g.speed * 1.08;
        g.stateTimer -= dt;
        if (g.stateTimer <= 0) {
          g.aiState = 'patrol';
        }
      } else {
        var wp = g.waypoints[g.wpIdx];
        g.targetX = wp.x;
        g.targetY = wp.y;
        if (Math.hypot(wp.x - g.x, wp.y - g.y) < 16) {
          g.pauseTimer += dt;
          if (g.pauseTimer >= 0.65) {
            g.pauseTimer = 0;
            g.wpIdx = (g.wpIdx + 1) % g.waypoints.length;
          }
          moveSpeed = 0;
        }
      }

      var td = Math.hypot(g.targetX - g.x, g.targetY - g.y);
      if (td > 10 && moveSpeed > 0) {
        var wantAng = Math.atan2(g.targetY - g.y, g.targetX - g.x);
        var turnRate = g.aiState === 'chase' ? 8.5 : 4.5;
        g.angle += angleDiff(g.angle, wantAng) * Math.min(1, dt * turnRate);
        g.x += Math.cos(g.angle) * moveSpeed * dt;
        g.y += Math.sin(g.angle) * moveSpeed * dt;
        resolveCircleWalls(g, state.map.walls);
      } else if (g.aiState === 'bait') {
        // 围着外卖摇头晃脑
        g.angle += dt * 1.4;
      }

      // 危险度计算（给理包抽屉危险条用）
      var dScore = Math.max(0, (1 - distToP / 290) * 100);
      if (g.aiState === 'chase') dScore = Math.max(dScore, 88);
      else if (g.alert > 0.2) dScore = Math.max(dScore, g.alert * 85);
      if (dScore > maxDanger) maxDanger = dScore;

      // 抓捕碰撞判定（扣体面值 + 短无敌击退，非恶心的秒杀！）
      if (distToP < p.r + g.r + 3 && p.invuln <= 0) {
        p.hp--;
        p.invuln = 1.6;
        p.dodgeBoost = 0.85;
        state.shake = 12;
        Audio.playHit();
        var pushAng = Math.atan2(p.y - g.y, p.x - g.x);
        p.vx = Math.cos(pushAng) * 260;
        p.vy = Math.sin(pushAng) * 260;
        if (bagUI.isOpen()) bagUI.close();

        if (p.hp <= 0) {
          finishRaid(false, null);
          return;
        } else {
          spawnCallout(p.x, p.y - 26, '体面 -1! 快润!', '#ffffff', '#d92626', 1.5);
          showToast('被拽了一下！剩余体面 ' + p.hp + '/3，快连滚带爬逃跑！', 2.0);
        }
      }
    }

    // 更新慢镜理包危险条
    if (state.mode === 'looting') {
      var dTxt = maxDanger > 65 ? '警告！巡逻就在身边，快关包！' : (maxDanger > 30 ? '慢镜理包中 · 附近有脚步声' : '慢镜理包中 · 周边安全');
      bagUI.updateDangerMeter(maxDanger, dTxt);
    }

    // 动态 BGM 切档（连滚带爬 / 追击 / 最后 15 秒自动切 150 BPM！）
    Audio.setFrantic(anyChasing || p.frantic || state.timeLeft <= 15);

    // 5. 撤离点拉闸检测
    var inExit = null;
    for (var ei = 0; ei < state.map.exits.length; ei++) {
      var ex = state.map.exits[ei];
      if (state.elapsed < ex.unlockAt) continue;
      if (Math.hypot(p.x - ex.x, p.y - ex.y) <= ex.r) {
        inExit = ex;
        break;
      }
    }
    if (inExit && state.mode === 'playing') {
      if (state.activeExit !== inExit) {
        state.activeExit = inExit;
        state.extractProgress = 0;
        spawnCallout(inExit.x, inExit.y - 38, '正在拉闸撤离...', '#ffffff', '#12836f', 1.2);
      }
      state.extractProgress += dt / inExit.holdSec;
      Audio.playExtractTick(state.extractProgress);
      if (Math.random() < dt * 16) {
        spawnParticle(inExit.x + (Math.random() - 0.5) * 40, inExit.y + (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 30, -60 - Math.random() * 50, 4.5, inExit.highRisk ? '#f59e0b' : '#14b8a6', 0.55);
      }
      if (state.extractProgress >= 1) {
        finishRaid(true, inExit);
        return;
      }
    } else {
      state.activeExit = null;
      state.extractProgress = Math.max(0, state.extractProgress - dt * 1.4);
    }

    // 6. 摄像机平滑跟随 + 蓝图边界柔夹（杜绝出生角落半屏空白）
    var lookX = p.x + p.vx * 0.14;
    var lookY = p.y + p.vy * 0.14;
    var clampedCam = clampCameraToMap(lookX, lookY);
    state.camX += (clampedCam.x - state.camX) * Math.min(1, rawDt * 7.5);
    state.camY += (clampedCam.y - state.camY) * Math.min(1, rawDt * 7.5);

    // 7. 更新零 GC 粒子/波纹/飘字/残影池
    for (var p1 = 0; p1 < particles.length; p1++) {
      var pt = particles[p1];
      if (!pt.active) continue;
      pt.x += pt.vx * rawDt;
      pt.y += pt.vy * rawDt;
      pt.life -= rawDt;
      if (pt.life <= 0) pt.active = false;
    }
    for (var r1 = 0; r1 < ripples.length; r1++) {
      var rp1 = ripples[r1];
      if (!rp1.active) continue;
      rp1.life -= rawDt;
      var prog = 1 - rp1.life / rp1.maxLife;
      rp1.r = 14 + (rp1.maxR - 14) * prog;
      if (rp1.life <= 0) rp1.active = false;
    }
    for (var c1 = 0; c1 < callouts.length; c1++) {
      var cl = callouts[c1];
      if (!cl.active) continue;
      cl.y += cl.vy * rawDt;
      cl.vy *= Math.pow(0.25, rawDt);
      cl.life -= rawDt;
      if (cl.life <= 0) cl.active = false;
    }
    for (var g1 = 0; g1 < ghosts.length; g1++) {
      var gh = ghosts[g1];
      if (!gh.active) continue;
      gh.life -= rawDt;
      if (gh.life <= 0) gh.active = false;
    }

    updatePlayingHud();
  }

  // ==================== 复古战术蓝图 × 荧光马克笔渲染器 ====================
  function drawRatCharacter(x, y, angle, wobble, frantic, dodgeBoost, weightRatio, invuln) {
    if (invuln > 0 && Math.floor(invuln * 14) % 2 === 0) return;
    ctx.save();
    ctx.translate(x, y);
    var tilt = Math.sin(wobble) * (frantic ? 0.34 : 0.08);
    ctx.rotate(angle + Math.PI * 0.5 + tilt);

    // 脚底硬阴影
    ctx.fillStyle = 'rgba(27, 36, 50, 0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 鼠尾巴
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(Math.sin(wobble * 1.4) * 10, 22, Math.sin(wobble) * 7, 26);
    ctx.stroke();

    // 战术背包（装得越重鼓得越夸张！）
    var bagW = 20 + weightRatio * 10;
    var bagH = 11 + weightRatio * 7;
    ctx.fillStyle = frantic ? '#d92626' : '#214b80';
    Icons.roundRectPath(ctx, -bagW * 0.5, 4, bagW, bagH, 4);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 圆滚滚鼠身
    ctx.fillStyle = dodgeBoost > 0 ? '#ede9fe' : '#f8f4ea';
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 两个圆鼠耳
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.arc(-11, -7, 6, 0, Math.PI * 2);
    ctx.arc(11, -7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 酷炫战术墨镜（从容态戴墨镜，连滚带爬态睁大慌张豆豆眼！）
    if (frantic) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, -5, 4, 0, Math.PI * 2);
      ctx.arc(5, -5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.arc(-5, -6, 1.8, 0, Math.PI * 2);
      ctx.arc(5, -6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1b2432';
      Icons.roundRectPath(ctx, -10, -9, 8, 5, 2);
      ctx.fill();
      Icons.roundRectPath(ctx, 2, -9, 8, 5, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, -7);
      ctx.lineTo(2, -7);
      ctx.stroke();
    }

    // 小红鼻子
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -13, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGuard(g, walls) {
    // 1. 墙壁射线裁切真实手电光锥
    var rays = 20;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    for (var i = 0; i <= rays; i++) {
      var a = g.angle - g.visionHalfAngle + (g.visionHalfAngle * 2 * i) / rays;
      var d = castRayWalls(g.x, g.y, a, g.visionRange, walls);
      ctx.lineTo(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d);
    }
    ctx.closePath();

    if (g.aiState === 'chase') {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.28)';
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
    } else if (g.alert > 0.15) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.65)';
    } else if (g.aiState === 'bait') {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
    } else {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.strokeStyle = 'rgba(202, 138, 4, 0.42)';
    }
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // 2. 巡逻怪身体（六套头盔/手电宿管）
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle + Math.PI * 0.5 + Math.sin(g.bob) * 0.09);

    ctx.fillStyle = 'rgba(27, 36, 50, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 5, g.r + 2, g.r - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 宽厚肩甲
    ctx.fillStyle = g.role === 'heavy' ? '#334155' : (g.role === 'fast' ? '#0f766e' : '#1d4ed8');
    Icons.roundRectPath(ctx, -g.r - 2, -g.r * 0.55, (g.r + 2) * 2, g.r * 1.15, 6);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 战术头盔/保安帽
    ctx.fillStyle = g.aiState === 'chase' ? '#dc2626' : '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -1, g.r * 0.76, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 护目镜发光条
    ctx.fillStyle = g.aiState === 'chase' ? '#fef08a' : '#38bdf8';
    ctx.fillRect(-g.r * 0.46, -g.r * 0.62, g.r * 0.92, 4.5);
    ctx.restore();

    // 名字与警戒标（?/!）
    ctx.save();
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#1b2432';
    ctx.fillText(g.name, g.x, g.y - g.r - 7);

    if (g.alert > 0.05 || g.aiState === 'chase' || g.aiState === 'bait') {
      var badgeY = g.y - g.r - 24;
      var txt = g.aiState === 'chase' ? '!' : (g.aiState === 'bait' ? '吃' : '?');
      ctx.fillStyle = g.aiState === 'chase' ? '#d92626' : (g.aiState === 'bait' ? '#d97706' : '#f59e0b');
      ctx.beginPath();
      ctx.arc(g.x, badgeY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, g.x, badgeY + 0.5);
    }
    ctx.restore();
  }

  function drawCrate(cr, isNear) {
    var empty = cr.loot.length === 0;
    var isSafe = cr.tier === 'safe';
    var sz = isSafe ? 26 : 21;

    ctx.save();
    ctx.translate(cr.x, cr.y);

    // 阴影
    ctx.fillStyle = 'rgba(27, 36, 50, 0.2)';
    ctx.fillRect(-sz + 4, -sz + 5, sz * 2, sz * 2);

    // 箱体
    if (empty) {
      ctx.fillStyle = '#d6d3d1';
    } else if (isSafe) {
      ctx.fillStyle = '#dc2626';
    } else if (cr.tier === 'locker') {
      ctx.fillStyle = '#2563eb';
    } else {
      ctx.fillStyle = '#b45309';
    }
    Icons.roundRectPath(ctx, -sz, -sz, sz * 2, sz * 2, 5);
    ctx.fill();
    ctx.strokeStyle = isNear && !empty ? '#facc15' : '#1b2432';
    ctx.lineWidth = isNear && !empty ? 3.2 : 2.2;
    ctx.stroke();

    // 保险柜转盘/箱锁细节
    if (isSafe && !empty) {
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 6);
      ctx.stroke();
    } else {
      ctx.fillStyle = empty ? '#a8a29e' : '#fef08a';
      ctx.fillRect(-sz + 5, -3, sz * 2 - 10, 6);
    }

    // 扫货转圈读条
    if (!empty && cr.revealedCount < cr.loot.length && (isNear || cr.scanTimer > 0)) {
      var gloveLv = Data.UPGRADES[2].levels[profile.upgrades.glove];
      var frac = Math.min(1, cr.scanTimer / (0.46 / gloveLv.speedMult));
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, sz + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isSafe ? '#ffd43b' : '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, sz + 11, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
    }

    // 箱名与余货点数
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = empty ? '#78716c' : (isSafe ? '#b91c1c' : '#1b2432');
    ctx.fillText(empty ? '已掏空' : cr.label, 0, sz + 5);

    ctx.restore();
  }

  function drawExitZone(ex, unlocked, progress) {
    ctx.save();
    ctx.translate(ex.x, ex.y);
    var col = ex.highRisk ? '#d92626' : '#12836f';
    ctx.fillStyle = unlocked ? (ex.highRisk ? 'rgba(217, 38, 38, 0.16)' : 'rgba(18, 131, 111, 0.16)') : 'rgba(100, 116, 139, 0.12)';
    ctx.beginPath();
    ctx.arc(0, 0, ex.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = unlocked ? col : '#64748b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);

    if (progress > 0) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, ex.r - 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, progress));
      ctx.stroke();
    }

    ctx.fillStyle = unlocked ? col : '#475569';
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ex.name, 0, -8);

    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    if (unlocked) {
      ctx.fillText(progress > 0 ? ('拉闸 ' + Math.round(progress * 100) + '%') : ex.tag, 0, 10);
    } else {
      ctx.fillText(Math.ceil(ex.unlockAt - state.elapsed) + 's 后解锁', 0, 10);
    }
    ctx.restore();
  }

  function clampCameraToMap(tx, ty) {
    var m = state.map;
    var halfW = (view.cssW * 0.5) / view.camScale;
    var halfH = (view.cssH * 0.5) / view.camScale;
    var margin = 44;
    var minX = halfW - margin;
    var maxX = m.width - halfW + margin;
    var minY = halfH - margin;
    var maxY = m.height - halfH + margin;
    var cx = minX >= maxX ? m.width * 0.5 : Math.max(minX, Math.min(maxX, tx));
    var cy = minY >= maxY ? m.height * 0.5 : Math.max(minY, Math.min(maxY, ty));
    return { x: cx, y: cy };
  }

  function drawEdgeIndicator(targetX, targetY, label, color) {
    var s = view.camScale;
    var sx = (targetX - state.camX) * s + view.cssW * 0.5;
    var sy = (targetY - state.camY) * s + view.cssH * 0.5;
    var leftBound = 32;
    var rightBound = view.cssW - 32;
    var topBound = 66;
    var bottomBound = view.cssH - 142;
    if (sx >= leftBound && sx <= rightBound && sy >= topBound && sy <= bottomBound) return;

    // 从安全框中心向目标射线求交点，确保精准贴在安全视口边缘绝不漂在画面正中
    var midX = (leftBound + rightBound) * 0.5;
    var midY = (topBound + bottomBound) * 0.5;
    var vx = sx - midX;
    var vy = sy - midY;
    var tx = vx > 0.001 ? (rightBound - midX) / vx : (vx < -0.001 ? (leftBound - midX) / vx : 1e9);
    var ty = vy > 0.001 ? (bottomBound - midY) / vy : (vy < -0.001 ? (topBound - midY) / vy : 1e9);
    var t = Math.min(tx, ty);
    var ix = midX + vx * t;
    var iy = midY + vy * t;
    // 避让右上 116x56 百度胶囊区域
    if (iy < 74 && ix > view.cssW - 134) {
      iy = 74;
    }
    var ang = Math.atan2(vy, vx);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4.5);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    var tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = 'rgba(245, 239, 224, 0.94)';
    Icons.roundRectPath(ctx, -tw * 0.5, 14, tw, 15, 3);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b2432';
    ctx.fillText(label, 0, 21.5);
    ctx.restore();
  }

  function renderWorld() {
    var dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. 全屏自然延展蓝图纸底（绝无黑边）
    ctx.fillStyle = paperPattern || '#f5efe0';
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    // 标题态自动展示动态巡逻蓝图背景
    var cx = state.camX;
    var cy = state.camY;
    if (state.mode === 'title') {
      cx = state.map.width * 0.5 + Math.sin(state.demoTime * 0.45) * 140;
      cy = state.map.height * 0.48 + Math.cos(state.demoTime * 0.35) * 160;
    }

    var shX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

    // 2. 严格等比世界变换（sx === sy === camScale * dpr，形变比 1.000）
    var s = view.camScale * dpr;
    var ox = (view.cssW * 0.5 - cx * view.camScale + shX) * dpr;
    var oy = (view.cssH * 0.5 - cy * view.camScale + shY) * dpr;
    ctx.setTransform(s, 0, 0, s, ox, oy);

    var m = state.map;

    // 蓝图建筑底框
    ctx.strokeStyle = '#214b80';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, m.width - 40, m.height - 40);

    // 房间蓝图水印文字
    ctx.fillStyle = 'rgba(33, 75, 128, 0.22)';
    ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var rl = 0; rl < m.roomLabels.length; rl++) {
      ctx.fillText(m.roomLabels[rl].text, m.roomLabels[rl].x, m.roomLabels[rl].y);
    }

    // 撤离区
    for (var ei = 0; ei < m.exits.length; ei++) {
      var ex = m.exits[ei];
      var unlocked = state.elapsed >= ex.unlockAt;
      var prog = state.activeExit === ex ? state.extractProgress : 0;
      drawExitZone(ex, unlocked, prog);
    }

    // 玩家噪音圈（直观看见「从从容容」vs「连滚带爬」听觉范围）
    if (state.mode !== 'title') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(state.player.x, state.player.y, state.player.noiseR, 0, Math.PI * 2);
      ctx.strokeStyle = state.player.frantic ? 'rgba(217, 38, 38, 0.45)' : 'rgba(18, 131, 111, 0.25)';
      ctx.lineWidth = state.player.frantic ? 2.5 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.restore();
    }

    // 声波/打窝波纹
    for (var r2 = 0; r2 < ripples.length; r2++) {
      var rp = ripples[r2];
      if (!rp.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.life / rp.maxLife);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 墙体与家具（带复古蓝图斜线排线阴影）
    for (var wi = 0; wi < m.walls.length; wi++) {
      var w = m.walls[wi];
      ctx.fillStyle = 'rgba(27, 36, 50, 0.16)';
      ctx.fillRect(w.x + 5, w.y + 6, w.w, w.h);
      ctx.fillStyle = w.label ? '#dbe4f0' : '#214b80';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
      if (w.label) {
        ctx.fillStyle = '#1b3556';
        ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(w.label, w.x + w.w * 0.5, w.y + w.h * 0.5);
      }
    }

    // 战利品箱子
    for (var ci3 = 0; ci3 < state.crates.length; ci3++) {
      drawCrate(state.crates[ci3], state.crates[ci3] === state.nearCrate);
    }

    // 地上打窝诱饵
    for (var bi2 = 0; bi2 < state.baits.length; bi2++) {
      var bt = state.baits[bi2];
      ctx.save();
      ctx.translate(bt.x, bt.y);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('窝', 0, 0.5);
      ctx.restore();
    }

    // 巡逻怪（带手电光锥）
    for (var gi3 = 0; gi3 < state.guards.length; gi3++) {
      drawGuard(state.guards[gi3], m.walls);
    }

    // 曼妙残影
    for (var gh1 = 0; gh1 < ghosts.length; gh1++) {
      var gh = ghosts[gh1];
      if (!gh.active) continue;
      ctx.save();
      ctx.globalAlpha = (gh.life / gh.maxLife) * 0.45;
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(gh.x, gh.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 玩家鼠鼠
    if (state.mode !== 'title') {
      var wRatio = state.bagEval ? Math.min(1, state.bagEval.totalWeight / 6.0) : 0;
      drawRatCharacter(state.player.x, state.player.y, state.player.angle, state.player.wobble, state.player.frantic, state.player.dodgeBoost, wRatio, state.player.invuln);
    }

    // 粒子
    for (var p2 = 0; p2 < particles.length; p2++) {
      var pt2 = particles[p2];
      if (!pt2.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt2.life / pt2.maxLife);
      ctx.fillStyle = pt2.color;
      ctx.fillRect(pt2.x - pt2.size * 0.5, pt2.y - pt2.size * 0.5, pt2.size, pt2.size);
      ctx.restore();
    }

    // 漫画气泡飘字
    for (var c2 = 0; c2 < callouts.length; c2++) {
      var cl2 = callouts[c2];
      if (!cl2.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (cl2.life / cl2.maxLife) * 1.6);
      ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(cl2.text).width + 14;
      ctx.fillStyle = cl2.bg;
      Icons.roundRectPath(ctx, cl2.x - tw * 0.5, cl2.y - 12, tw, 22, 5);
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = cl2.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cl2.text, cl2.x, cl2.y - 1);
      ctx.restore();
    }

    // 3. 屏幕空间指引层（方向箭头 + 虚拟摇杆 + 大红金光边框）
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (state.mode === 'playing') {
      for (var ei2 = 0; ei2 < m.exits.length; ei2++) {
        var ex2 = m.exits[ei2];
        if (state.elapsed >= ex2.unlockAt) {
          drawEdgeIndicator(ex2.x, ex2.y, ex2.highRisk ? '加码×' + ex2.mult : '保底门', ex2.highRisk ? '#d92626' : '#12836f');
        }
      }
      // 指引最近未搜空大红保险柜
      for (var s1 = 0; s1 < state.crates.length; s1++) {
        var sc = state.crates[s1];
        if (sc.tier === 'safe' && sc.loot.length > 0) {
          drawEdgeIndicator(sc.x, sc.y, '大红柜', '#d97706');
        }
      }
    }

    // 浮动虚拟摇杆反馈
    if (joy.active && state.mode === 'playing') {
      ctx.save();
      ctx.strokeStyle = 'rgba(27, 36, 50, 0.35)';
      ctx.fillStyle = 'rgba(245, 239, 224, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(joy.ox, joy.oy, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = state.player.frantic ? '#d92626' : '#214b80';
      ctx.beginPath();
      ctx.arc(joy.cx, joy.cy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.stroke();
      ctx.restore();
    }

    // 摸出大红全屏金红喜庆边框闪烁
    if (state.redFlash > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(217, 38, 38, ' + (state.redFlash * 0.72).toFixed(3) + ')';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, view.cssW - 14, view.cssH - 14);
      ctx.restore();
    }
  }

  // ==================== 标题、藏身处与图鉴 UI ====================
  function renderTitleUi() {
    elTitleWallet.textContent = '资产 ¥' + profile.cash;
    elHideoutWallet.textContent = '资产 ¥' + profile.cash;

    elMapPicker.innerHTML = '';
    for (var i = 0; i < Maps.MAPS.length; i++) {
      (function (idx, m) {
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'map-card' + (profile.selectedMap === idx ? ' is-active' : '');
        card.innerHTML = '<strong>' + m.name + '</strong><span>' + m.tag + '</span>';
        card.addEventListener('click', function () {
          Audio.unlock();
          Audio.playUiClick();
          profile.selectedMap = idx;
          saveProfile();
          initRaid(idx);
          renderTitleUi();
        });
        elMapPicker.appendChild(card);
      })(i, Maps.MAPS[i]);
    }
  }

  function renderHideoutBody() {
    elHideoutWallet.textContent = '资产 ¥' + profile.cash;
    elHideoutBody.innerHTML = '';
    tabUpgrades.className = 'tab-btn' + (state.hideoutTab === 'upgrades' ? ' is-active' : '');
    tabCodex.className = 'tab-btn' + (state.hideoutTab === 'codex' ? ' is-active' : '');
    elHideoutTitle.textContent = state.hideoutTab === 'upgrades' ? '藏身处基建升级' : '大红与热梗藏品图鉴';

    if (state.hideoutTab === 'upgrades') {
      for (var i = 0; i < Data.UPGRADES.length; i++) {
        (function (up) {
          var lv = profile.upgrades[up.id] || 0;
          var cur = up.levels[lv];
          var next = up.levels[lv + 1];
          var row = document.createElement('div');
          row.className = 'upgrade-row';
          var meta = document.createElement('div');
          meta.className = 'upgrade-meta';
          meta.innerHTML = '<strong>' + up.name + ' · ' + cur.label + '</strong><span>' + up.desc + '</span>';
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'upgrade-buy';
          if (!next) {
            btn.textContent = '已满级';
            btn.disabled = true;
          } else {
            btn.textContent = '升 ¥' + next.cost;
            btn.disabled = profile.cash < next.cost;
            btn.addEventListener('click', function () {
              if (profile.cash < next.cost) return;
              Audio.unlock();
              Audio.playLootReveal('epic');
              profile.cash -= next.cost;
              profile.upgrades[up.id] = lv + 1;
              saveProfile();
              renderHideoutBody();
              renderTitleUi();
              showToast(up.name + ' 升级为 ' + next.label + '！', 1.8);
            });
          }
          row.appendChild(meta);
          row.appendChild(btn);
          elHideoutBody.appendChild(row);
        })(Data.UPGRADES[i]);
      }
    } else {
      var grid = document.createElement('div');
      grid.className = 'codex-grid';
      var unlockedCnt = 0;
      for (var k = 0; k < Data.LOOT_ITEMS.length; k++) {
        var it = Data.LOOT_ITEMS[k];
        var owned = !!profile.codex[it.id];
        if (owned) unlockedCnt++;
        var rm = Data.RARITY_META[it.rarity];
        var card = document.createElement('div');
        card.className = 'codex-card' + (owned ? '' : ' is-locked');
        card.style.borderColor = rm.border;
        card.style.background = owned ? rm.bg : '#ece7da';
        card.appendChild(Backpack.makeIconCanvas(it.id, 34));
        var cm = document.createElement('div');
        cm.className = 'codex-meta';
        cm.innerHTML = '<strong>' + it.shortName + (owned ? ' [已落袋]' : '') + '</strong><span>' + rm.label + ' · ¥' + it.value + '</span>';
        card.appendChild(cm);
        grid.appendChild(card);
      }
      var stat = document.createElement('div');
      stat.className = 'section-mini-title';
      stat.textContent = '已带出收藏：' + unlockedCnt + ' / ' + Data.LOOT_ITEMS.length + '（带回即盖章）';
      elHideoutBody.appendChild(stat);
      elHideoutBody.appendChild(grid);
    }
  }

  function openHideout(tab) {
    state.hideoutTab = tab || 'upgrades';
    overlayResult.classList.add('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'true');
    overlayTitle.classList.add('is-hidden');
    overlayTitle.setAttribute('aria-hidden', 'true');
    overlayHideout.classList.remove('is-hidden');
    overlayHideout.setAttribute('aria-hidden', 'false');
    renderHideoutBody();
  }

  function backToTitle() {
    clearInputs();
    if (bagUI.isOpen()) bagUI.close();
    Audio.stopMusic();
    state.mode = 'title';
    initRaid(profile.selectedMap);
    hudTop.classList.add('is-hidden');
    hudBottom.classList.add('is-hidden');
    overlayPause.classList.add('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'true');
    overlayResult.classList.add('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'true');
    overlayHideout.classList.add('is-hidden');
    overlayHideout.setAttribute('aria-hidden', 'true');
    overlayTitle.classList.remove('is-hidden');
    overlayTitle.setAttribute('aria-hidden', 'false');
    renderTitleUi();
    startLoop();
  }

  function startRaid() {
    Audio.unlock();
    Audio.playUiClick();
    initRaid(profile.selectedMap);
    state.mode = 'playing';
    overlayTitle.classList.add('is-hidden');
    overlayTitle.setAttribute('aria-hidden', 'true');
    overlayPause.classList.add('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'true');
    overlayResult.classList.add('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'true');
    overlayHideout.classList.add('is-hidden');
    overlayHideout.setAttribute('aria-hidden', 'true');
    hudTop.classList.remove('is-hidden');
    hudBottom.classList.remove('is-hidden');
    Audio.startMusic(false);
    showToast(state.map.name + '：' + state.map.subtitle, 2.3);
    startLoop();
  }

  function pauseGame() {
    if (state.mode !== 'playing' && state.mode !== 'looting') return;
    if (bagUI.isOpen()) bagUI.close();
    clearInputs();
    state.mode = 'paused';
    Audio.stopMusic();
    overlayPause.classList.remove('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'false');
    renderWorld();
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    Audio.unlock();
    state.mode = 'playing';
    overlayPause.classList.add('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'true');
    Audio.startMusic(false);
    startLoop();
  }

  // ==================== 生命周期与零拉伸 Resize ====================
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    var bufW = Math.round(cssW * dpr);
    var bufH = Math.round(cssH * dpr);
    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    // 严格等比缩放因子（确保三视口视野舒适且无拉伸）
    view.camScale = Math.max(0.74, Math.min(1.12, Math.min(cssW / 440, cssH / 640)));
    if (state.mode !== 'title') {
      var cc = clampCameraToMap(state.player.x, state.player.y);
      state.camX = cc.x;
      state.camY = cc.y;
    }
    renderWorld();
    if (bagUI.isOpen()) bagUI.renderAll();
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastTs = 0;
  }

  function startLoop() {
    if (state.rafId || state.bgPaused) return;
    state.lastTs = 0;
    state.rafId = requestAnimationFrame(tick);
  }

  function tick(ts) {
    state.rafId = 0;
    if (state.bgPaused) return;
    var dt = state.lastTs ? Math.min((ts - state.lastTs) / 1000, 0.05) : 0.016;
    state.lastTs = ts;
    stepSimulation(dt);
    renderWorld();
    state.rafId = requestAnimationFrame(tick);
  }

  function onBackgroundPause() {
    if (state.bgPaused) return;
    state.bgPaused = true;
    clearInputs();
    stopLoop();
    Audio.suspend();
    if (state.mode === 'playing' || state.mode === 'looting') {
      pauseGame();
    }
  }

  function onForegroundResume() {
    if (!state.bgPaused || document.hidden) return;
    state.bgPaused = false;
    Audio.resume();
    startLoop();
  }

  // ==================== 输入绑定（多指 pointerId + 完整键鼠） ====================
  canvas.addEventListener('pointerdown', function (e) {
    if (state.mode !== 'playing') return;
    if (joy.active) return;
    Audio.unlock();
    joy.active = true;
    joy.pointerId = e.pointerId;
    joy.ox = e.clientX - view.left;
    joy.oy = e.clientY - view.top;
    joy.cx = joy.ox;
    joy.cy = joy.oy;
    joy.dx = 0;
    joy.dy = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!joy.active || e.pointerId !== joy.pointerId) return;
    var px = e.clientX - view.left;
    var py = e.clientY - view.top;
    var dx = px - joy.ox;
    var dy = py - joy.oy;
    var d = Math.hypot(dx, dy);
    var maxR = 46;
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    joy.cx = joy.ox + dx;
    joy.cy = joy.oy + dy;
    joy.dx = d > 6 ? dx / maxR : 0;
    joy.dy = d > 6 ? dy / maxR : 0;
  });

  function endJoy(e) {
    if (!joy.active || e.pointerId !== joy.pointerId) return;
    joy.active = false;
    joy.pointerId = -1;
    joy.dx = 0;
    joy.dy = 0;
  }
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);

  // 冲刺按住（支持与左手摇杆并发触控）
  btnSprint.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    Audio.unlock();
    sprintHold = true;
    sprintPointerId = e.pointerId;
    btnSprint.classList.add('is-active');
    try { btnSprint.setPointerCapture(e.pointerId); } catch (_) {}
  });
  function releaseSprint(e) {
    if (sprintPointerId !== -1 && e.pointerId !== sprintPointerId) return;
    sprintHold = false;
    sprintPointerId = -1;
    btnSprint.classList.remove('is-active');
  }
  btnSprint.addEventListener('pointerup', releaseSprint);
  btnSprint.addEventListener('pointercancel', releaseSprint);

  btnBait.addEventListener('click', throwBait);
  btnBag.addEventListener('click', function () {
    Audio.unlock();
    Audio.playUiClick();
    openBagOverlay(state.nearCrate && state.nearCrate.revealedCount > 0 ? state.nearCrate : null);
  });
  btnInteract.addEventListener('click', function () {
    if (state.nearCrate && state.nearCrate.revealedCount > 0) {
      Audio.unlock();
      Audio.playUiClick();
      openBagOverlay(state.nearCrate);
    }
  });

  function toggleMute() {
    var m = Audio.setMuted(!Audio.isMuted());
    btnMute.textContent = m ? '静' : '声';
    btnTitleMute.textContent = m ? '声:关' : '声:开';
  }
  btnMute.addEventListener('click', toggleMute);
  btnTitleMute.addEventListener('click', toggleMute);

  btnPause.addEventListener('click', function () {
    if (state.mode === 'playing' || state.mode === 'looting') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  });

  document.getElementById('btn-start').addEventListener('click', startRaid);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-restart').addEventListener('click', startRaid);
  document.getElementById('btn-back-title').addEventListener('click', backToTitle);
  document.getElementById('btn-again').addEventListener('click', startRaid);
  document.getElementById('btn-result-title').addEventListener('click', backToTitle);
  document.getElementById('btn-result-hideout').addEventListener('click', function () {
    Audio.playUiClick();
    openHideout('upgrades');
  });
  document.getElementById('btn-open-hideout').addEventListener('click', function () {
    Audio.unlock();
    Audio.playUiClick();
    openHideout('upgrades');
  });
  document.getElementById('btn-open-codex').addEventListener('click', function () {
    Audio.unlock();
    Audio.playUiClick();
    openHideout('codex');
  });
  document.getElementById('btn-close-hideout').addEventListener('click', function () {
    Audio.playUiClick();
    backToTitle();
  });
  tabUpgrades.addEventListener('click', function () {
    Audio.playUiClick();
    state.hideoutTab = 'upgrades';
    renderHideoutBody();
  });
  tabCodex.addEventListener('click', function () {
    Audio.playUiClick();
    state.hideoutTab = 'codex';
    renderHideoutBody();
  });

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
      e.preventDefault();
    }
    keys[e.code] = true;

    if (e.code === 'KeyQ' || e.code === 'KeyF') {
      if (state.mode === 'playing') throwBait();
    } else if (e.code === 'KeyB' || e.code === 'Tab') {
      if (state.mode === 'playing') {
        e.preventDefault();
        openBagOverlay(state.nearCrate && state.nearCrate.revealedCount > 0 ? state.nearCrate : null);
      } else if (state.mode === 'looting') {
        e.preventDefault();
        bagUI.close();
      }
    } else if (e.code === 'KeyE' || e.code === 'Space') {
      if (state.mode === 'title') {
        startRaid();
      } else if (state.mode === 'playing' && state.nearCrate && state.nearCrate.revealedCount > 0) {
        openBagOverlay(state.nearCrate);
      } else if (state.mode === 'looting') {
        bagUI.close();
      }
    } else if (e.code === 'KeyR') {
      if (state.mode === 'looting') {
        bagUI.rotateSelected();
      }
    } else if (e.code === 'Escape') {
      if (state.mode === 'looting') bagUI.close();
      else if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    }
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  // 后台全停转三重监听
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onBackgroundPause();
    else onForegroundResume();
  });
  window.addEventListener('pagehide', onBackgroundPause);
  window.addEventListener('blur', onBackgroundPause);
  window.addEventListener('pageshow', onForegroundResume);
  window.addEventListener('focus', onForegroundResume);

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
  }

  // 启动
  bakeBlueprintPaper();
  initRaid(profile.selectedMap);
  renderTitleUi();
  resize();
  startLoop();
})();

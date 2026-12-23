(function () {
  'use strict';

  var Data = window.RatData;
  var Icons = window.RatIcons;
  var Maps = window.RatMaps;
  var Audio = window.RatAudio;
  var Backpack = window.RatBackpack;

  var MAX_DPR = 1.5;
  var STORAGE_KEY = 's5_rat_extract_save_v2';
  var MAP = Maps.CAMPUS_MAP;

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
      diffIdx: 0,
      upgrades: { bag: 0, safe: 0, shoes: 0, glove: 0, bait: 0 },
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
        def.diffIdx = Math.max(0, Math.min(Data.DIFFICULTIES.length - 1, Number(parsed.diffIdx) || 0));
        if (parsed.upgrades) {
          def.upgrades.bag = Math.max(0, Math.min(3, Number(parsed.upgrades.bag) || 0));
          def.upgrades.safe = Math.max(0, Math.min(2, Number(parsed.upgrades.safe) || 0));
          def.upgrades.shoes = Math.max(0, Math.min(2, Number(parsed.upgrades.shoes) || 0));
          def.upgrades.glove = Math.max(0, Math.min(2, Number(parsed.upgrades.glove) || 0));
          def.upgrades.bait = Math.max(0, Math.min(2, Number(parsed.upgrades.bait) || 0));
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

  // DOM 句柄（双层画布：floorCanvas 绘地板与遮挡光锥，canvas 绘墙体家具/角色/UI）
  var floorCanvas = document.getElementById('floor-canvas');
  var floorCtx = floorCanvas.getContext('2d', { alpha: false });
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: true });
  var hudTop = document.getElementById('hud-top');
  var hudGuide = document.getElementById('hud-guide');
  var elGuideStep1 = document.getElementById('guide-step-1');
  var elGuideStep2 = document.getElementById('guide-step-2');
  var elGuideStep3 = document.getElementById('guide-step-3');
  var hudBottom = document.getElementById('hud-bottom');
  var elTime = document.getElementById('hud-time');
  var elHp = document.getElementById('hud-hp');
  var elHpNum = document.getElementById('hud-hp-num');
  var elPosture = document.getElementById('hud-posture');
  var elStamina = document.getElementById('hud-stamina');
  var elToast = document.getElementById('toast-banner');

  var btnTitleMute = document.getElementById('btn-title-mute');
  var btnPauseMute = document.getElementById('btn-pause-mute');
  var btnPause = document.getElementById('btn-pause');
  var btnBait = document.getElementById('btn-bait');
  var btnBag = document.getElementById('btn-bag');

  var overlayTitle = document.getElementById('overlay-title');
  var overlayHideout = document.getElementById('overlay-hideout');
  var overlayPause = document.getElementById('overlay-pause');
  var overlayResult = document.getElementById('overlay-result');

  var elTitleWallet = document.getElementById('title-wallet');
  var elDiffPicker = document.getElementById('diff-picker');
  var elEquipSummary = document.getElementById('title-equip-summary');
  var elBadgeUpgrade = document.getElementById('badge-can-upgrade');
  var elCodexCnt = document.getElementById('title-codex-cnt');
  var elHideoutTitle = document.getElementById('hideout-title');
  var elHideoutWallet = document.getElementById('hideout-wallet');
  var elHideoutBody = document.getElementById('hideout-body');
  var elHideoutScrollCue = document.getElementById('hideout-scroll-cue');
  var tabUpgrades = document.getElementById('tab-upgrades');
  var tabCodex = document.getElementById('tab-codex');

  var elResultStamp = document.getElementById('result-stamp');
  var elResultTitle = document.getElementById('result-title');
  var elResultSub = document.getElementById('result-sub');
  var elResultReceipt = document.getElementById('result-receipt');

  var view = { left: 0, top: 0, cssW: 390, cssH: 844, dpr: 1, camScale: 1 };
  var paperPattern = null;
  var bakedFloorCanvas = null;
  var bakedWallCanvas = null;

  var DODGE_CASH_TIERS = [350, 250, 150];
  var MAX_DODGE_CASH_PER_RAID = 750;
  var GUARD_DODGE_REWARD_CD = 12.0;

  // 零 GC 光锥可见多边形缓冲
  var coneOffsets = [];
  var conePtsX = new Float64Array(192);
  var conePtsY = new Float64Array(192);

  var toastTimer = 0;
  function showToast(msg, dur) {
    elToast.textContent = msg;
    elToast.classList.remove('is-hidden');
    toastTimer = dur || 2.0;
  }

  // 零 GC 粒子、波纹、飘字、残影、足迹与出货弹出图标池
  var particles = [];
  var ripples = [];
  var callouts = [];
  var ghosts = [];
  var footprints = [];
  var lootPops = [];
  for (var pi = 0; pi < 64; pi++) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: '#d92626' });
  }
  for (var ri = 0; ri < 18; ri++) {
    ripples.push({ active: false, x: 0, y: 0, r: 8, maxR: 120, life: 0, maxLife: 0.7, color: '#d92626' });
  }
  for (var ci = 0; ci < 16; ci++) {
    callouts.push({ active: false, x: 0, y: 0, vy: -34, life: 0, maxLife: 1.3, text: '', color: '#1b2432', bg: '#fef08a' });
  }
  for (var gi = 0; gi < 16; gi++) {
    ghosts.push({ active: false, x: 0, y: 0, angle: 0, life: 0, maxLife: 0.36 });
  }
  for (var fi = 0; fi < 28; fi++) {
    footprints.push({ active: false, x: 0, y: 0, angle: 0, life: 0, maxLife: 1.2, side: 1 });
  }
  for (var li = 0; li < 10; li++) {
    lootPops.push({ active: false, x: 0, y: 0, vy: -55, life: 0, maxLife: 1.1, itemId: 'heart_gpa', rarity: 'common' });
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
        rp.r = 12;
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
        c.vy = -42;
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
        g.life = 0.34;
        g.maxLife = 0.34;
        return;
      }
    }
  }

  function spawnFootprint(x, y, angle, side) {
    for (var i = 0; i < footprints.length; i++) {
      var f = footprints[i];
      if (!f.active) {
        f.active = true;
        f.x = x;
        f.y = y;
        f.angle = angle;
        f.side = side;
        f.life = 1.1;
        f.maxLife = 1.1;
        return;
      }
    }
  }

  function spawnLootPop(x, y, itemId, rarity) {
    for (var i = 0; i < lootPops.length; i++) {
      var lp = lootPops[i];
      if (!lp.active) {
        lp.active = true;
        lp.x = x;
        lp.y = y;
        lp.vy = rarity === 'red' ? -76 : -54;
        lp.itemId = itemId;
        lp.rarity = rarity;
        lp.life = rarity === 'red' ? 1.4 : 0.95;
        lp.maxLife = lp.life;
        return;
      }
    }
  }

  var state = {
    mode: 'title', // title | playing | looting | paused | result
    bgPaused: false,
    rafId: 0,
    lastTs: 0,
    demoTime: 0,
    hideoutTab: 'upgrades',

    diff: Data.DIFFICULTIES[0],
    elapsed: 0,
    timeLeft: 90,
    spawnGrace: 15,
    uiCloseLock: 0,
    anyChasing: false,
    maxGuardAlert: 0,
    hasLootedAny: false,
    lootedPosX: 0,
    lootedPosY: 0,
    guideStep: 1,
    hitstop: 0,
    shake: 0,
    redFlash: 0,
    hurtFlash: 0,

    camX: 540,
    camY: 630,
    intro: {
      active: false,
      timer: 0,
      duration: 0.4,
      startX: MAP.spawn.x,
      startY: MAP.spawn.y,
      startZoomMult: 1.0,
      curZoomMult: 1.0
    },

    player: {
      x: MAP.spawn.x,
      y: MAP.spawn.y,
      r: 15,
      angle: -Math.PI * 0.5,
      vx: 0,
      vy: 0,
      hp: 3,
      invuln: 0,
      knockbackTimer: 0,
      knockbackVx: 0,
      knockbackVy: 0,
      stamina: 100,
      staminaMax: 100,
      frantic: false,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirY: -1,
      dodgeBoost: 0,
      dodgeCooldown: 0,
      dodgeCount: 0,
      dodgeCashCount: 0,
      dodgeBonusCash: 0,
      wobble: 0,
      squash: 0,
      noiseR: 34,
      stepDist: 0,
      stepFlip: 1,
      baitsLeft: 2,
      baitRadius: 220,
      baitStunSec: 5.5
    },

    bag: null,
    bagEval: null,
    crates: [],
    guards: [],
    cameras: [],
    baits: [],
    activeExit: null,
    extractProgress: 0,
    exitProgress: Object.create(null),
    exitPeak: Object.create(null),
    exitFloor: Object.create(null),
    exitRetainTimer: Object.create(null),
    nearCrate: null,
    lastClosedCrate: null,
    crateReopenCooldown: 0,
    isTouchDevice: ('ontouchstart' in window) || (navigator.maxTouchPoints > 0)
  };

  var JOY_MAX_R = 64;
  var JOY_SPRINT_ON = 0.78;
  var JOY_SPRINT_OFF = 0.70;
  var TAP_MAX_MS = 260;
  var TAP_MAX_DIST = 16;

  var keys = Object.create(null);
  var joy = {
    active: false,
    pointerId: -1,
    ox: 0,
    oy: 0,
    cx: 0,
    cy: 0,
    dx: 0,
    dy: 0,
    ratio: 0,
    sprint: false,
    downMs: 0,
    maxTravel: 0
  };
  var auxTap = {
    active: false,
    pointerId: -1,
    ox: 0,
    oy: 0,
    downMs: 0,
    maxTravel: 0
  };

  function clearInputs() {
    for (var k in keys) keys[k] = false;
    joy.active = false;
    joy.pointerId = -1;
    joy.dx = 0;
    joy.dy = 0;
    joy.ratio = 0;
    joy.sprint = false;
    joy.maxTravel = 0;
    auxTap.active = false;
    auxTap.pointerId = -1;
    auxTap.maxTravel = 0;
  }

  var bagUI = Backpack.createBackpackUI({
    audio: Audio,
    onToast: function (m) { showToast(m, 1.8); },
    onChanged: function () {
      refreshBagEval();
      updatePlayingHud();
    },
    onClose: function (closedCrate) {
      state.uiCloseLock = 0.35;
      if (closedCrate) {
        closedCrate.reopenCooldown = 2.2;
        closedCrate.awaitLeave = true;
        state.lastClosedCrate = closedCrate;
      }
      if (state.mode === 'looting') {
        state.mode = 'playing';
        state.crateReopenCooldown = 2.2;
      }
    }
  });

  function refreshBagEval() {
    if (!state.bag) return;
    state.bagEval = Backpack.evaluateBag(state.bag);
  }

  // ==================== 离屏烘焙高精单场景「深夜教务大楼」 ====================
  function bakePaperAndScene() {
    // 1. 外延蓝图草图纸底纹
    var tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    var tctx = tile.getContext('2d');
    tctx.fillStyle = '#efe8d5';
    tctx.fillRect(0, 0, 128, 128);
    tctx.strokeStyle = 'rgba(33, 75, 128, 0.08)';
    tctx.lineWidth = 1;
    for (var g = 0; g < 128; g += 32) {
      tctx.beginPath();
      tctx.moveTo(g + 0.5, 0);
      tctx.lineTo(g + 0.5, 128);
      tctx.moveTo(0, g + 0.5);
      tctx.lineTo(128, g + 0.5);
      tctx.stroke();
    }
    paperPattern = floorCtx.createPattern(tile, 'repeat');

    // 2. 拆分为「地板层」与「墙体/家具层」两张 1080x1260 离屏烘焙图（光锥绘在地板层，墙体家具绘在上层画布，物理杜绝穿家具！）
    var fl = document.createElement('canvas');
    fl.width = MAP.width;
    fl.height = MAP.height;
    var sctx = fl.getContext('2d');

    sctx.fillStyle = '#f5efe0';
    sctx.fillRect(0, 0, MAP.width, MAP.height);

    // 绘制 6 个差异化房间地板材质
    for (var zi = 0; zi < MAP.zones.length; zi++) {
      var z = MAP.zones[zi];
      sctx.save();
      sctx.beginPath();
      sctx.rect(z.x, z.y, z.w, z.h);
      sctx.clip();

      if (z.style === 'wood') {
        // 阶梯自习教室：暖松木地板条纹
        sctx.fillStyle = '#efe1c4';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.strokeStyle = 'rgba(139, 94, 52, 0.16)';
        sctx.lineWidth = 1;
        for (var wy = z.y; wy < z.y + z.h; wy += 18) {
          sctx.beginPath();
          sctx.moveTo(z.x, wy);
          sctx.lineTo(z.x + z.w, wy);
          sctx.stroke();
        }
        for (var wx = z.x; wx < z.x + z.w; wx += 90) {
          sctx.beginPath();
          sctx.moveTo(wx, z.y);
          sctx.lineTo(wx, z.y + z.h);
          sctx.stroke();
        }
      } else if (z.style === 'tile') {
        // 一楼值班大厅：淡蓝白棋盘格砖
        sctx.fillStyle = '#f3eee0';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.fillStyle = 'rgba(33, 75, 128, 0.06)';
        for (var ty = z.y; ty < z.y + z.h; ty += 36) {
          for (var tx = z.x; tx < z.x + z.w; tx += 36) {
            if (((Math.floor(tx / 36) + Math.floor(ty / 36)) % 2) === 0) {
              sctx.fillRect(tx, ty, 36, 36);
            }
          }
        }
      } else if (z.style === 'carpet_blue') {
        // 社团与值班室：复古海军蓝边地毯
        sctx.fillStyle = '#e7edf5';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.strokeStyle = 'rgba(33, 75, 128, 0.18)';
        sctx.lineWidth = 3;
        sctx.strokeRect(z.x + 14, z.y + 14, z.w - 28, z.h - 28);
      } else if (z.style === 'marble') {
        // 中庭天井回廊：青灰大理石大砖
        sctx.fillStyle = '#f2ede2';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
        sctx.lineWidth = 1.5;
        for (var my = z.y; my < z.y + z.h; my += 48) {
          sctx.beginPath();
          sctx.moveTo(z.x, my);
          sctx.lineTo(z.x + z.w, my);
          sctx.stroke();
        }
        for (var mx = z.x; mx < z.x + z.w; mx += 48) {
          sctx.beginPath();
          sctx.moveTo(mx, z.y);
          sctx.lineTo(mx, z.y + z.h);
          sctx.stroke();
        }
      } else if (z.style === 'stair') {
        // 安全楼梯与试卷库：青绿防滑微格
        sctx.fillStyle = '#e7f2ef';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.strokeStyle = 'rgba(18, 131, 111, 0.13)';
        sctx.lineWidth = 1;
        for (var sy = z.y; sy < z.y + z.h; sy += 28) {
          sctx.beginPath();
          sctx.moveTo(z.x, sy);
          sctx.lineTo(z.x + z.w, sy);
          sctx.stroke();
        }
      } else if (z.style === 'vault_red') {
        // 教务核心金库区：尊贵暗红丝绒地毯 + 金边纹！
        sctx.fillStyle = '#f7e4e2';
        sctx.fillRect(z.x, z.y, z.w, z.h);
        sctx.fillStyle = 'rgba(185, 28, 28, 0.09)';
        sctx.fillRect(z.x + 22, z.y + 22, z.w - 44, z.h - 44);
        sctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
        sctx.lineWidth = 3;
        sctx.strokeRect(z.x + 22, z.y + 22, z.w - 44, z.h - 44);
      }

      // 房间大字蓝图印记
      sctx.fillStyle = z.style === 'vault_red' ? 'rgba(185, 28, 28, 0.22)' : 'rgba(33, 75, 128, 0.18)';
      sctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText(z.title, z.x + z.w * 0.5, z.titleY || (z.y + z.h * 0.5));
      sctx.restore();
    }

    // 绘制环境小道具（黑板、地垫、绿植、警戒条纹、暖光台灯光池）
    for (var pi2 = 0; pi2 < MAP.props.length; pi2++) {
      var pr = MAP.props[pi2];
      if (pr.type === 'lamp') {
        var gr = sctx.createRadialGradient(pr.x, pr.y, 6, pr.x, pr.y, pr.r);
        gr.addColorStop(0, pr.color);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        sctx.fillStyle = gr;
        sctx.beginPath();
        sctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
        sctx.fill();
      } else if (pr.type === 'caution_strip') {
        sctx.save();
        sctx.beginPath();
        sctx.rect(pr.x, pr.y, pr.w, pr.h);
        sctx.clip();
        sctx.fillStyle = '#facc15';
        sctx.fillRect(pr.x, pr.y, pr.w, pr.h);
        sctx.fillStyle = '#1b2432';
        for (var cx = pr.x - 20; cx < pr.x + pr.w + 20; cx += 24) {
          sctx.beginPath();
          sctx.moveTo(cx, pr.y);
          sctx.lineTo(cx + 12, pr.y);
          sctx.lineTo(cx + 4, pr.y + pr.h);
          sctx.lineTo(cx - 8, pr.y + pr.h);
          sctx.closePath();
          sctx.fill();
        }
        sctx.restore();
        sctx.strokeStyle = '#1b2432';
        sctx.lineWidth = 1.5;
        sctx.strokeRect(pr.x, pr.y, pr.w, pr.h);
      } else if (pr.type === 'mat') {
        sctx.fillStyle = '#c89b6e';
        Icons.roundRectPath(sctx, pr.x, pr.y, pr.w, pr.h, 6);
        sctx.fill();
        sctx.strokeStyle = '#6b4423';
        sctx.lineWidth = 2;
        sctx.stroke();
        sctx.fillStyle = '#4a2e16';
        sctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText(pr.label, pr.x + pr.w * 0.5, pr.y + pr.h * 0.5);
      } else if (pr.type === 'chalkboard') {
        sctx.fillStyle = '#1f4d3a';
        sctx.fillRect(pr.x, pr.y, pr.w, pr.h);
        sctx.strokeStyle = '#8b5e34';
        sctx.lineWidth = 2.5;
        sctx.strokeRect(pr.x, pr.y, pr.w, pr.h);
        sctx.fillStyle = 'rgba(255,255,255,0.85)';
        sctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText(pr.label, pr.x + pr.w * 0.5, pr.y + pr.h * 0.5);
      } else if (pr.type === 'plant') {
        sctx.fillStyle = 'rgba(27,36,50,0.18)';
        sctx.beginPath();
        sctx.arc(pr.x + 3, pr.y + 4, pr.r, 0, Math.PI * 2);
        sctx.fill();
        sctx.fillStyle = '#9a5833';
        sctx.beginPath();
        sctx.arc(pr.x, pr.y, pr.r * 0.72, 0, Math.PI * 2);
        sctx.fill();
        sctx.fillStyle = '#2f855a';
        for (var lf = 0; lf < 5; lf++) {
          var la = lf * Math.PI * 0.4;
          sctx.beginPath();
          sctx.ellipse(pr.x + Math.cos(la) * 8, pr.y + Math.sin(la) * 8, 9, 5, la, 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.strokeStyle = '#1b2432';
        sctx.lineWidth = 1.6;
        sctx.beginPath();
        sctx.arc(pr.x, pr.y, pr.r * 0.9, 0, Math.PI * 2);
        sctx.stroke();
      }
    }

    // 在地板层绘制家具与墙体的地面投射软影（严格位于光锥之下）
    for (var ws = 0; ws < MAP.walls.length; ws++) {
      var wSh = MAP.walls[ws];
      sctx.fillStyle = 'rgba(27, 36, 50, 0.22)';
      sctx.fillRect(wSh.x + 6, wSh.y + 7, wSh.w, wSh.h);
    }
    bakedFloorCanvas = fl;

    // 3. 独立烘焙上层墙体与实体家具画布（透明底，绘于所有手电/红外光锥之上！）
    var wl = document.createElement('canvas');
    wl.width = MAP.width;
    wl.height = MAP.height;
    var wctx = wl.getContext('2d');

    for (var wi = 0; wi < MAP.walls.length; wi++) {
      var w = MAP.walls[wi];
      if (w.kind === 'desk') {
        wctx.fillStyle = '#d4a977';
        wctx.fillRect(w.x, w.y, w.w, w.h);
        wctx.fillStyle = 'rgba(255,255,255,0.22)';
        wctx.fillRect(w.x + 3, w.y + 3, w.w - 6, 8);
        // 桌上小书本装饰
        wctx.fillStyle = '#f8fafc';
        wctx.fillRect(w.x + 18, w.y + 11, 22, 16);
        wctx.fillStyle = '#3b82f6';
        wctx.fillRect(w.x + w.w - 42, w.y + 14, 18, 14);
      } else if (w.kind === 'cabinet') {
        wctx.fillStyle = '#b6c5d8';
        wctx.fillRect(w.x, w.y, w.w, w.h);
        wctx.fillStyle = 'rgba(255,255,255,0.35)';
        wctx.fillRect(w.x + 3, w.y + 3, w.w - 6, 7);
        wctx.strokeStyle = 'rgba(33, 75, 128, 0.35)';
        wctx.lineWidth = 1.5;
        for (var cx2 = w.x + 44; cx2 < w.x + w.w - 20; cx2 += 44) {
          wctx.beginPath();
          wctx.moveTo(cx2, w.y + 3);
          wctx.lineTo(cx2, w.y + w.h - 3);
          wctx.stroke();
        }
      } else if (w.kind === 'pillar') {
        wctx.fillStyle = '#cbd5e1';
        wctx.fillRect(w.x, w.y, w.w, w.h);
        wctx.strokeStyle = 'rgba(33, 75, 128, 0.35)';
        wctx.lineWidth = 2;
        wctx.strokeRect(w.x + 10, w.y + 10, w.w - 20, w.h - 20);
      } else {
        wctx.fillStyle = '#214b80';
        wctx.fillRect(w.x, w.y, w.w, w.h);
        wctx.fillStyle = 'rgba(255,255,255,0.16)';
        wctx.fillRect(w.x + 2, w.y + 2, w.w - 4, 5);
      }

      wctx.strokeStyle = '#1b2432';
      wctx.lineWidth = 2.6;
      wctx.strokeRect(w.x, w.y, w.w, w.h);

      if (w.label) {
        wctx.fillStyle = w.kind === 'wall' ? '#e2e8f0' : '#1b2432';
        wctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
        wctx.textAlign = 'center';
        wctx.textBaseline = 'middle';
        wctx.fillText(w.label, w.x + w.w * 0.5, w.y + w.h * 0.5);
      }
    }

    bakedWallCanvas = wl;
  }

  // 容器首次开箱锁定战利品表（绝不重开重roll）
  function ensureCrateLoot(cr) {
    if (!cr) return;
    if (!cr.lootLocked) {
      cr.loot = Data.rollLootForCrate(cr.tier, state.diff.redBoost);
      cr.lootLocked = true;
      cr.revealedCount = 0;
    }
  }

  function isCrateEmpty(cr) {
    return !!(cr && cr.lootLocked && cr.loot && cr.loot.length === 0);
  }

  function countRevealed(cr) {
    if (!cr || !cr.loot) return 0;
    var n = 0;
    for (var i = 0; i < cr.loot.length; i++) {
      if (cr.loot[i].revealed) n++;
    }
    return n;
  }

  function getFirstUnrevealed(cr) {
    if (!cr || !cr.loot) return null;
    for (var i = 0; i < cr.loot.length; i++) {
      if (!cr.loot[i].revealed) return cr.loot[i];
    }
    return null;
  }

  function clampEntityOuterBounds(ent) {
    var wallThick = 36;
    var minX = wallThick + ent.r;
    var maxX = MAP.width - wallThick - ent.r;
    var minY = wallThick + ent.r;
    var maxY = MAP.height - wallThick - ent.r;
    if (ent.x < minX) {
      ent.x = minX;
      if (typeof ent.vx === 'number' && ent.vx < 0) ent.vx = 0;
    } else if (ent.x > maxX) {
      ent.x = maxX;
      if (typeof ent.vx === 'number' && ent.vx > 0) ent.vx = 0;
    }
    if (ent.y < minY) {
      ent.y = minY;
      if (typeof ent.vy === 'number' && ent.vy < 0) ent.vy = 0;
    } else if (ent.y > maxY) {
      ent.y = maxY;
      if (typeof ent.vy === 'number' && ent.vy > 0) ent.vy = 0;
    }
  }

  // 几何与射线工具（双迭代 + 外墙硬边界钳制，彻底杜绝穿西墙/任何外墙出界！）
  function resolveCircleWalls(ent, walls) {
    clampEntityOuterBounds(ent);
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 4; i < walls.length; i++) {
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
      clampEntityOuterBounds(ent);
    }
  }

  function rayRectIntersect(ox, oy, dx, dy, maxDist, rect) {
    var invX = Math.abs(dx) > 1e-9 ? (1 / dx) : (dx >= 0 ? 1e9 : -1e9);
    var invY = Math.abs(dy) > 1e-9 ? (1 / dy) : (dy >= 0 ? 1e9 : -1e9);
    var t1 = (rect.x - ox) * invX;
    var t2 = (rect.x + rect.w - ox) * invX;
    var t3 = (rect.y - oy) * invY;
    var t4 = (rect.y + rect.h - oy) * invY;
    var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax || tmin > maxDist) return maxDist;
    if (tmin < 0) return 0;
    return tmin;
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
    return castRayWalls(x1, y1, Math.atan2(dy, dx), dist, walls) >= dist - 1.5;
  }

  function angleDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // 障碍物角点精确可见光锥多边形（零穿桌/零切角漏光，与 hasLineOfSight 共享同一套射线求交！）
  function buildConePolygon(ox, oy, centerAng, halfAng, range, arcSteps) {
    coneOffsets.length = 0;
    for (var i = 0; i <= arcSteps; i++) {
      coneOffsets.push(-halfAng + (halfAng * 2 * i) / arcSteps);
    }

    var rPad2 = (range + 6) * (range + 6);
    var walls = MAP.walls;
    for (var wi = 0; wi < walls.length; wi++) {
      var w = walls[wi];
      var nx = Math.max(w.x, Math.min(ox, w.x + w.w));
      var ny = Math.max(w.y, Math.min(oy, w.y + w.h));
      var d2 = (ox - nx) * (ox - nx) + (oy - ny) * (oy - ny);
      if (d2 > rPad2) continue;

      var x0 = w.x;
      var x1 = w.x + w.w;
      var y0 = w.y;
      var y1 = w.y + w.h;
      for (var c = 0; c < 4; c++) {
        var cx = (c === 0 || c === 3) ? x0 : x1;
        var cy = (c === 0 || c === 1) ? y0 : y1;
        var da = angleDiff(centerAng, Math.atan2(cy - oy, cx - ox));
        if (Math.abs(da) <= halfAng + 0.002) {
          var aL = da - 0.0008;
          var aC = da;
          var aR = da + 0.0008;
          if (aL < -halfAng) aL = -halfAng;
          if (aL > halfAng) aL = halfAng;
          if (aC < -halfAng) aC = -halfAng;
          if (aC > halfAng) aC = halfAng;
          if (aR < -halfAng) aR = -halfAng;
          if (aR > halfAng) aR = halfAng;
          coneOffsets.push(aL, aC, aR);
        }
      }
    }

    // 小数组插入排序（零分配）
    for (var s = 1; s < coneOffsets.length; s++) {
      var val = coneOffsets[s];
      var j = s - 1;
      while (j >= 0 && coneOffsets[j] > val) {
        coneOffsets[j + 1] = coneOffsets[j];
        j--;
      }
      coneOffsets[j + 1] = val;
    }

    var count = 0;
    var prev = -999;
    var maxPts = conePtsX.length;
    for (var k = 0; k < coneOffsets.length && count < maxPts; k++) {
      var off = coneOffsets[k];
      if (off - prev < 0.00015) continue;
      prev = off;
      var a = centerAng + off;
      var dist = castRayWalls(ox, oy, a, range, walls);
      conePtsX[count] = ox + Math.cos(a) * dist;
      conePtsY[count] = oy + Math.sin(a) * dist;
      count++;
    }
    return count;
  }

  function computeIntroStartZoom() {
    var fitScale = Math.min(view.cssW / (MAP.width + 64), view.cssH / (MAP.height + 90));
    return Math.max(0.38, Math.min(0.68, (fitScale / view.camScale) * 1.12));
  }

  function clampCameraToMap(tx, ty) {
    var halfW = (view.cssW * 0.5) / view.camScale;
    var halfH = (view.cssH * 0.5) / view.camScale;
    // 允许柔和蓝图边距，使出生点在窄屏与宽屏下都能稳居中景、绝不压底或出屏！
    var padX = view.cssW > 900 ? 150 : 70;
    var padTop = 58;
    var padBottom = view.cssW <= 640 ? 180 : 120;
    var minX = halfW - padX;
    var maxX = MAP.width - halfW + padX;
    var minY = halfH - padTop;
    var maxY = MAP.height - halfH + padBottom;
    return {
      x: minX >= maxX ? MAP.width * 0.5 : Math.max(minX, Math.min(maxX, tx)),
      y: minY >= maxY ? MAP.height * 0.5 : Math.max(minY, Math.min(maxY, ty))
    };
  }

  function initRaid(diffIdx) {
    var d = Data.DIFFICULTIES[diffIdx] || Data.DIFFICULTIES[0];
    state.diff = d;
    state.elapsed = 0;
    state.timeLeft = d.timeLimit;
    state.spawnGrace = typeof d.spawnGrace === 'number' ? d.spawnGrace : 15;
    state.uiCloseLock = 0;
    state.anyChasing = false;
    state.maxGuardAlert = 0;
    state.hasLootedAny = false;
    state.lootedPosX = MAP.spawn.x;
    state.lootedPosY = MAP.spawn.y;
    state.guideStep = 1;
    state.hitstop = 0;
    state.shake = 0;
    state.redFlash = 0;
    state.hurtFlash = 0;
    state.activeExit = null;
    state.extractProgress = 0;
    state.exitProgress = Object.create(null);
    state.exitPeak = Object.create(null);
    state.exitFloor = Object.create(null);
    state.exitRetainTimer = Object.create(null);
    state.nearCrate = null;
    state.lastClosedCrate = null;
    state.crateReopenCooldown = 0;
    state.baits = [];

    var bagLv = Data.UPGRADES[0].levels[profile.upgrades.bag];
    var safeLv = Data.UPGRADES[1].levels[profile.upgrades.safe];
    var shoeLv = Data.UPGRADES[2].levels[profile.upgrades.shoes];
    var baitLv = Data.UPGRADES[4].levels[profile.upgrades.bait];

    state.bag = Backpack.createBag(bagLv.cols, bagLv.rows, safeLv.capacity);
    refreshBagEval();

    var p = state.player;
    p.x = MAP.spawn.x;
    p.y = MAP.spawn.y;
    p.angle = -Math.PI * 0.5;
    p.vx = 0;
    p.vy = 0;
    p.hp = d.hp || 3;
    p.invuln = 0;
    p.knockbackTimer = 0;
    p.knockbackVx = 0;
    p.knockbackVy = 0;
    p.staminaMax = shoeLv.staminaMax;
    p.stamina = shoeLv.staminaMax;
    p.frantic = false;
    p.dashTimer = 0;
    p.dashCooldown = 0;
    p.dodgeBoost = 0;
    p.dodgeCooldown = 0;
    p.dodgeCount = 0;
    p.dodgeCashCount = 0;
    p.dodgeBonusCash = 0;
    p.wobble = 0;
    p.squash = 0;
    p.noiseR = 34;
    p.stepDist = 0;
    p.baitsLeft = baitLv.count;
    p.baitRadius = baitLv.radius;
    p.baitStunSec = baitLv.stunSec;

    var initCam = clampCameraToMap(p.x, p.y);
    state.camX = initCam.x;
    state.camY = initCam.y;

    // 随难度升级更多箱子为大红金库；每个容器首次搜刮/打开时生成并永久锁定 loot，绝不重roll
    state.crates = [];
    for (var i = 0; i < MAP.crates.length; i++) {
      var mc = MAP.crates[i];
      var tier = mc.tier;
      var label = mc.label;
      if (mc.safeAtDiff !== undefined && diffIdx >= mc.safeAtDiff) {
        tier = 'safe';
        label = mc.label.replace(/箱|柜/, '大红柜');
      }
      state.crates.push({
        id: mc.id,
        x: mc.x,
        y: mc.y,
        tier: tier,
        label: label,
        loot: [],
        lootLocked: false,
        scanTimer: 0,
        revealedCount: 0,
        suspenseBeeped: false,
        rattle: 0,
        autoOpened: false,
        reopenCooldown: 0,
        awaitLeave: false
      });
    }

    // 按难度激活巡逻数量与强度
    state.guards = [];
    for (var g = 0; g < Math.min(d.guardCount, MAP.guards.length); g++) {
      var mg = MAP.guards[g];
      var wp0 = mg.waypoints[0];
      var wp1 = mg.waypoints[1] || wp0;
      state.guards.push({
        id: mg.id,
        name: mg.name,
        role: mg.role,
        x: wp0.x,
        y: wp0.y,
        r: (mg.role === 'heavy' || mg.role === 'boss') ? 19 : 16,
        angle: Math.atan2(wp1.y - wp0.y, wp1.x - wp0.x),
        speed: mg.speed * d.guardSpeedMult,
        chaseSpeed: mg.chaseSpeed * d.guardSpeedMult,
        visionRange: mg.visionRange * d.visionMult,
        visionHalfAngle: mg.visionHalfAngle,
        hearRadius: mg.hearRadius,
        waypoints: mg.waypoints,
        wpIdx: 1 % mg.waypoints.length,
        aiState: 'patrol',
        alert: 0,
        hitStun: 0,
        sawPlayerNearEdge: false,
        targetX: wp1.x,
        targetY: wp1.y,
        stateTimer: 0,
        pauseTimer: 0,
        baitImmunity: 0,
        dodgeRewardCd: 0,
        stuckTimer: 0,
        lastCheckX: wp0.x,
        lastCheckY: wp0.y,
        avoidTimer: 0,
        avoidSign: (g % 2 === 0) ? 1 : -1,
        bob: Math.random() * 6.28
      });
    }

    // 按难度激活红外监控探头（1 / 2 / 3 台）
    state.cameras = [];
    var camSrc = MAP.cameras || [];
    for (var cm = 0; cm < Math.min(d.cameraCount || 1, camSrc.length); cm++) {
      var mc2 = camSrc[cm];
      state.cameras.push({
        id: mc2.id,
        x: mc2.x,
        y: mc2.y,
        baseAngle: mc2.baseAngle,
        angle: mc2.baseAngle,
        sweep: mc2.sweep,
        range: mc2.range * d.visionMult,
        halfAngle: mc2.halfAngle,
        speed: mc2.speed * d.guardSpeedMult,
        phase: cm * 1.9,
        lock: 0,
        cooldown: 0,
        label: mc2.label
      });
    }

    for (var a = 0; a < particles.length; a++) particles[a].active = false;
    for (var b = 0; b < ripples.length; b++) ripples[b].active = false;
    for (var c = 0; c < callouts.length; c++) callouts[c].active = false;
    for (var gh = 0; gh < ghosts.length; gh++) ghosts[gh].active = false;
    for (var fp = 0; fp < footprints.length; fp++) footprints[fp].active = false;
    for (var lp = 0; lp < lootPops.length; lp++) lootPops[lp].active = false;

    clearInputs();
    updatePlayingHud();
  }

  var hudCache = {
    sec: -1,
    urgent: null,
    hp: -1,
    bagTxt: '',
    baitLeft: -1,
    postureKey: '',
    staminaPct: -1,
    guideStep: -1
  };

  function updateGuideUi(step) {
    if (!hudGuide || step === hudCache.guideStep) return;
    hudCache.guideStep = step;
    if (elGuideStep1) {
      elGuideStep1.className = 'guide-step' + (step === 1 ? ' is-active' : ' is-done');
    }
    if (elGuideStep2) {
      elGuideStep2.className = 'guide-step' + (step === 2 ? ' is-active' : (step > 2 ? ' is-done' : ''));
    }
    if (elGuideStep3) {
      elGuideStep3.className = 'guide-step is-extract' + (step >= 3 ? ' is-active' : '');
    }
  }

  function updatePlayingHud() {
    var sec = Math.max(0, Math.ceil(state.timeLeft));
    if (sec !== hudCache.sec) {
      hudCache.sec = sec;
      elTime.textContent = sec + 's';
    }
    var urgent = sec <= 15;
    if (urgent !== hudCache.urgent) {
      hudCache.urgent = urgent;
      elTime.className = 'hud-seg pill-time' + (urgent ? ' is-urgent' : '');
    }
    if (state.player.hp !== hudCache.hp) {
      hudCache.hp = state.player.hp;
      if (elHpNum) elHpNum.textContent = String(state.player.hp);
    }
    var val = state.bagEval ? state.bagEval.totalValue : 0;
    var used = state.bagEval ? state.bagEval.usedCells : 0;
    var tot = state.bagEval ? state.bagEval.totalCells : 12;
    var bagTxt = '包 ' + used + '/' + tot + ' · ¥' + val;
    if (bagTxt !== hudCache.bagTxt) {
      hudCache.bagTxt = bagTxt;
      btnBag.textContent = bagTxt;
    }
    if (state.player.baitsLeft !== hudCache.baitLeft) {
      hudCache.baitLeft = state.player.baitsLeft;
      btnBait.textContent = '打窝 ×' + state.player.baitsLeft;
      btnBait.disabled = state.player.baitsLeft <= 0;
    }

    var postureKey = (state.player.dashTimer > 0 || state.player.dodgeBoost > 0)
      ? 'dash'
      : (state.anyChasing
        ? 'chased'
        : (state.player.frantic
          ? 'frantic'
          : (state.maxGuardAlert >= 0.35 ? 'warn' : 'calm')));
    if (postureKey !== hudCache.postureKey) {
      hudCache.postureKey = postureKey;
      if (postureKey === 'dash') {
        elPosture.textContent = '身材很曼妙!';
        elPosture.className = 'posture-badge is-dash';
      } else if (postureKey === 'chased') {
        elPosture.textContent = '被盯上了!';
        elPosture.className = 'posture-badge is-frantic';
      } else if (postureKey === 'frantic') {
        elPosture.textContent = '连滚带爬!';
        elPosture.className = 'posture-badge is-frantic';
      } else if (postureKey === 'warn') {
        elPosture.textContent = '巡逻警戒中';
        elPosture.className = 'posture-badge is-warn';
      } else {
        elPosture.textContent = '从从容容';
        elPosture.className = 'posture-badge';
      }
    }
    var staminaPct = Math.round((state.player.stamina / state.player.staminaMax) * 100);
    if (staminaPct !== hudCache.staminaPct) {
      hudCache.staminaPct = staminaPct;
      elStamina.style.width = staminaPct + '%';
    }
    updateGuideUi(state.guideStep);
  }

  // 全楼声波警报（监控扫中 / 大红金库撬响 / 加码撤离闸启动 / 同伴吹哨）
  function triggerGlobalAlert(ax, ay, radius, msg, maxCall) {
    spawnRipple(ax, ay, radius, '#dc2626', 0.75);
    var called = 0;
    var list = [];
    for (var i = 0; i < state.guards.length; i++) {
      var g = state.guards[i];
      var d = Math.hypot(g.x - ax, g.y - ay);
      if (d <= radius && g.aiState !== 'chase') {
        list.push({ g: g, d: d });
      }
    }
    list.sort(function (a, b) { return a.d - b.d; });
    var limit = maxCall || 2;
    for (var k = 0; k < Math.min(limit, list.length); k++) {
      var gg = list[k].g;
      gg.aiState = 'investigate';
      gg.targetX = ax;
      gg.targetY = ay;
      gg.stateTimer = 4.2;
      gg.alert = Math.max(gg.alert, 0.72);
      spawnCallout(gg.x, gg.y - 26, '有动静!', '#ffffff', '#dc2626', 1.1);
      called++;
    }
    if (msg && called > 0) {
      showToast(msg, 2.0);
    }
    return called;
  }

  // 巡逻员带体宽胡须的多射线智能绕障转向（巡逻/追击/调查全状态生效，彻底杜绝卡桌！）
  function probeClearanceWithBody(gx, gy, gr, ang, probeDist) {
    var px = -Math.sin(ang) * (gr * 0.72);
    var py = Math.cos(ang) * (gr * 0.72);
    var dC = castRayWalls(gx, gy, ang, probeDist, MAP.walls);
    var dL = castRayWalls(gx + px, gy + py, ang, probeDist, MAP.walls);
    var dR = castRayWalls(gx - px, gy - py, ang, probeDist, MAP.walls);
    return Math.min(dC, dL, dR);
  }

  function steerAroundWalls(g, wantAng) {
    if (g.avoidTimer > 0) {
      var sidestep = wantAng + g.avoidSign * 1.12;
      if (probeClearanceWithBody(g.x, g.y, g.r, sidestep, g.r + 24) > g.r + 10) {
        return sidestep;
      }
    }
    var probeDist = g.r + 28;
    var fwd = probeClearanceWithBody(g.x, g.y, g.r, wantAng, probeDist);
    if (fwd >= probeDist - 2) return wantAng;

    var cand = [0.46, -0.46, 0.90, -0.90, 1.35, -1.35];
    var bestAng = wantAng + g.avoidSign * 1.15;
    var bestScore = -1;
    for (var i = 0; i < cand.length; i++) {
      var a = wantAng + cand[i];
      var clr = probeClearanceWithBody(g.x, g.y, g.r, a, probeDist + 16);
      var score = clr - Math.abs(cand[i]) * 8;
      if (score > bestScore) {
        bestScore = score;
        bestAng = a;
      }
    }
    return bestAng;
  }

  // 主动滑铲（轻点屏幕或空格触发：0.22s 瞬间爆发，支持朝向/移动方向或点按偏心方向滑铲！）
  function triggerActiveDash(tapWorldX, tapWorldY) {
    if (state.mode !== 'playing') return;
    if (state.intro.active) {
      if (state.intro.timer < state.intro.duration * 0.8) return;
      finishIntroCamera();
    }
    var p = state.player;
    var shoeLv = Data.UPGRADES[2].levels[profile.upgrades.shoes];
    if (p.dashCooldown > 0 || p.stamina < 16) return;
    Audio.unlock();
    p.stamina = Math.max(0, p.stamina - 16);
    p.dashTimer = 0.22;
    p.dashCooldown = shoeLv.dashCd;
    p.squash = 1.0;

    var dx = 0;
    var dy = 0;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;
    if (joy.active) { dx += joy.dx; dy += joy.dy; }
    var m = Math.hypot(dx, dy);
    if (m > 0.1) {
      p.dashDirX = dx / m;
      p.dashDirY = dy / m;
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
    } else if (typeof tapWorldX === 'number' && typeof tapWorldY === 'number' && Math.hypot(tapWorldX - p.x, tapWorldY - p.y) > 36) {
      var td = Math.hypot(tapWorldX - p.x, tapWorldY - p.y);
      p.dashDirX = (tapWorldX - p.x) / td;
      p.dashDirY = (tapWorldY - p.y) / td;
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
    } else if (Math.hypot(p.vx, p.vy) > 40) {
      var vm = Math.hypot(p.vx, p.vy);
      p.dashDirX = p.vx / vm;
      p.dashDirY = p.vy / vm;
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
    } else {
      p.dashDirX = Math.cos(p.angle);
      p.dashDirY = Math.sin(p.angle);
    }

    Audio.playDash();
    spawnGhost(p.x, p.y, p.angle);
    for (var k = 0; k < 8; k++) {
      var pa = p.angle + Math.PI + (Math.random() - 0.5) * 1.1;
      spawnParticle(p.x, p.y, Math.cos(pa) * (70 + Math.random() * 60), Math.sin(pa) * (70 + Math.random() * 60), 4, '#a855f7', 0.32);
    }
  }

  function throwBait() {
    if (state.mode !== 'playing') return;
    if (state.intro.active) {
      if (state.intro.timer < state.intro.duration * 0.8) return;
      finishIntroCamera();
    }
    var p = state.player;
    if (p.baitsLeft <= 0) {
      showToast('打窝外卖已扔完！去整备升级增加份数', 1.6);
      return;
    }
    Audio.unlock();
    p.baitsLeft--;
    var dist = castRayWalls(p.x, p.y, p.angle, 82, MAP.walls);
    var tx = p.x + Math.cos(p.angle) * Math.max(18, dist - 14);
    var ty = p.y + Math.sin(p.angle) * Math.max(18, dist - 14);

    state.baits.push({
      x: tx,
      y: ty,
      life: p.baitStunSec + 0.8,
      maxLife: p.baitStunSec + 0.8,
      radius: p.baitRadius,
      pulse: 0
    });
    spawnRipple(tx, ty, p.baitRadius, '#d97706', 0.85);
    spawnCallout(tx, ty - 20, '打窝！9.9外卖管饱', '#1b2432', '#fde047', 1.45);
    Audio.playBaitThrow();

    var lured = 0;
    for (var i = 0; i < state.guards.length; i++) {
      var g = state.guards[i];
      var distG = Math.hypot(g.x - tx, g.y - ty);
      if (g.baitImmunity <= 0 && ((g.aiState !== 'chase' && distG <= p.baitRadius) || (g.aiState === 'chase' && distG <= 115))) {
        var isChaseBreak = g.aiState === 'chase';
        g.aiState = 'bait';
        g.targetX = tx + (Math.random() - 0.5) * 20;
        g.targetY = ty + (Math.random() - 0.5) * 20;
        g.stateTimer = isChaseBreak ? Math.max(2.1, p.baitStunSec * 0.42) : p.baitStunSec;
        g.baitImmunity = isChaseBreak ? 6.0 : 0;
        g.alert = Math.max(0, g.alert - 0.6);
        lured++;
        spawnCallout(g.x, g.y - 26, isChaseBreak ? '先炫口外卖!' : '真香团建!', '#ffffff', '#d97706', 1.25);
      }
    }
    showToast(lured > 0 ? ('打窝成功！钓走了 ' + lured + ' 名巡逻！') : '已打窝！巡逻靠近香味就会上钩', 1.7);
    updatePlayingHud();
  }

  function triggerGracefulDodge(guard) {
    var p = state.player;
    if (p.dodgeCooldown > 0) return false;
    if (guard && guard.dodgeRewardCd > 0) return false;
    p.dodgeCooldown = 4.0;
    if (guard) {
      guard.dodgeRewardCd = GUARD_DODGE_REWARD_CD;
      guard.sawPlayerNearEdge = false;
    }
    p.dodgeBoost = 1.25;
    p.dodgeCount++;
    // 耐力返还严格低于滑铲消耗(16)，且单局现金补贴设递减与上限(最多3次/封顶¥750)，杜绝无限刷钱！
    p.stamina = Math.min(p.staminaMax, p.stamina + 12);
    var bonus = 0;
    if (p.dodgeCashCount < DODGE_CASH_TIERS.length && p.dodgeBonusCash < MAX_DODGE_CASH_PER_RAID) {
      bonus = Math.min(DODGE_CASH_TIERS[p.dodgeCashCount], MAX_DODGE_CASH_PER_RAID - p.dodgeBonusCash);
      p.dodgeCashCount++;
      p.dodgeBonusCash += bonus;
    }
    state.hitstop = 0.045;
    state.shake = 5;
    Audio.playGracefulDodge();
    spawnGhost(p.x, p.y, p.angle);
    spawnRipple(p.x, p.y, 75, '#7c3aed', 0.45);
    var tagTxt = bonus > 0 ? ('我的身材很曼妙 +¥' + bonus) : '身法拉满！(本局补贴已封顶)';
    spawnCallout(p.x, p.y - 30, tagTxt, '#ffffff', '#7c3aed', 1.6);
    if (guard) {
      spawnCallout(guard.x, guard.y - 28, '人呢?!', '#1b2432', '#fef08a', 1.0);
    }
    for (var k = 0; k < 12; k++) {
      var a = (Math.PI * 2 * k) / 12;
      spawnParticle(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, 4.5, '#a855f7', 0.42);
    }
    return true;
  }

  function finishIntroCamera() {
    if (!state.intro.active) return;
    state.intro.active = false;
    state.intro.curZoomMult = 1.0;
    var cc = clampCameraToMap(state.player.x, state.player.y);
    state.camX = cc.x;
    state.camY = cc.y;
    showToast('拖动走位（推满狂奔）· 轻点滑铲 · 点打窝引怪', 1.9);
  }

  function stepPatrolAmbient(dt, speedRatio) {
    for (var dcm = 0; dcm < state.cameras.length; dcm++) {
      var cam0 = state.cameras[dcm];
      cam0.angle = cam0.baseAngle + Math.sin((state.demoTime + state.intro.timer) * cam0.speed + cam0.phase) * cam0.sweep;
    }
    for (var dg = 0; dg < state.guards.length; dg++) {
      var gg = state.guards[dg];
      gg.bob += dt * 5.6;
      if (gg.avoidTimer > 0) gg.avoidTimer = Math.max(0, gg.avoidTimer - dt);
      var wp = gg.waypoints[gg.wpIdx];
      if (Math.hypot(wp.x - gg.x, wp.y - gg.y) < 16) {
        gg.wpIdx = (gg.wpIdx + 1) % gg.waypoints.length;
      } else {
        var want = Math.atan2(wp.y - gg.y, wp.x - gg.x);
        var steered = steerAroundWalls(gg, want);
        gg.angle += angleDiff(gg.angle, steered) * Math.min(1, dt * 5.5);
        gg.x += Math.cos(gg.angle) * gg.speed * speedRatio * dt;
        gg.y += Math.sin(gg.angle) * gg.speed * speedRatio * dt;
        resolveCircleWalls(gg, MAP.walls);
      }
    }
  }

  function openBagOverlay(crate) {
    if (state.mode !== 'playing') return;
    if (state.intro.active) finishIntroCamera();
    if (crate) ensureCrateLoot(crate);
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
    var exitMult = success && exitUsed ? exitUsed.mult : 1.0;
    var diffMult = state.diff.valueMult;
    var totalMult = exitMult * diffMult;
    var bagEarned = success ? Math.round(ev.bagValue * totalMult) : 0;
    // 安全箱：成功撤离拿 100% × 难度倍率，阵亡按 60% 折旧回收（杜绝“捡1×1送死白嫖100%”漏洞）
    var safeEarned = success
      ? Math.round(ev.safeValue * diffMult)
      : Math.round(ev.safeValue * 0.60);
    // 成功带货撤离额外奖励（空包不发）
    var extractBonus = (success && ev.totalValue > 0)
      ? Math.max(200, Math.round((bagEarned + safeEarned) * 0.15))
      : 0;
    var dodgeCash = success ? state.player.dodgeBonusCash : 0;
    // 保险严格按遗失的未上锁背包货值 20% 赔付；空包阵亡严格 ¥0（彻底堵死裸奔送死刷 ¥350 漏洞！）
    var insurance = (!success && ev.bagValue > 0) ? Math.round(ev.bagValue * 0.20) : 0;
    var grandTotal = bagEarned + safeEarned + extractBonus + dodgeCash + insurance;

    profile.cash += grandTotal;
    if (grandTotal > profile.bestRun) profile.bestRun = grandTotal;
    if (success) {
      profile.raidsWon++;
      for (var i = 0; i < state.bag.items.length; i++) {
        profile.codex[state.bag.items[i].itemId] = true;
      }
      for (var s = 0; s < state.bag.safeItems.length; s++) {
        profile.codex[state.bag.safeItems[s].itemId] = true;
      }
    }
    saveProfile();

    var hadRed = false;
    if (success && ev.hasRed) hadRed = true;
    for (var s2 = 0; s2 < state.bag.safeItems.length; s2++) {
      var sd = Data.LOOT_BY_ID[state.bag.safeItems[s2].itemId];
      if (sd && sd.rarity === 'red') hadRed = true;
    }

    var verdict = Data.getRunVerdict(success, grandTotal, hadRed, state.player.dodgeCount, !!(exitUsed && exitUsed.highRisk), safeEarned, ev.bagValue);
    if (success) Audio.playExtractSuccess(!!(exitUsed && exitUsed.highRisk));
    else Audio.playBusted();

    elResultStamp.textContent = success ? ('撤离成功 · ' + state.diff.name + ' · ' + exitUsed.name) : ('行动翻车 · ' + state.diff.name);
    elResultStamp.className = 'result-stamp' + (success ? '' : ' is-fail');
    elResultTitle.textContent = verdict.title;
    elResultSub.textContent = verdict.sub;

    var lines = [];
    if (success) {
      lines.push('<div class="receipt-line"><span>背包货值（含羁绊 ' + (ev.synergyValueDelta >= 0 ? '+¥' + ev.synergyValueDelta : '-¥' + Math.abs(ev.synergyValueDelta)) + '）</span><strong>¥' + ev.bagValue + '</strong></div>');
      lines.push('<div class="receipt-line"><span>难度×闸口倍率（×' + diffMult + ' × ' + exitMult + '）</span><strong>¥' + bagEarned + '</strong></div>');
      lines.push('<div class="receipt-line"><span>裤兜安全箱全额带出</span><strong>¥' + safeEarned + '</strong></div>');
      if (extractBonus > 0) {
        lines.push('<div class="receipt-line"><span>从容撤离奖金</span><strong>+¥' + extractBonus + '</strong></div>');
      }
    } else {
      lines.push('<div class="receipt-line"><span>遗失背包物资</span><strong>¥' + ev.bagValue + '（已掉落）</strong></div>');
      lines.push('<div class="receipt-line"><span>裤兜安全箱回收（60%）</span><strong>¥' + safeEarned + '</strong></div>');
      if (insurance > 0) {
        lines.push('<div class="receipt-line"><span>遗失背包安慰险（20%）</span><strong>+¥' + insurance + '</strong></div>');
      } else {
        lines.push('<div class="receipt-line"><span>摸金安慰险（空包无理赔）</span><strong>¥0</strong></div>');
      }
    }
    if (dodgeCash > 0) {
      lines.push('<div class="receipt-line"><span>曼妙闪避补贴（' + state.player.dodgeCount + '次）</span><strong>+¥' + dodgeCash + '</strong></div>');
    }
    lines.push('<div class="receipt-line is-total"><span>本局净入账</span><strong>+¥' + grandTotal + '</strong></div>');
    lines.push('<div class="receipt-line"><span>当前总资产</span><strong>¥' + profile.cash + '</strong></div>');
    elResultReceipt.innerHTML = lines.join('');

    hudTop.classList.add('is-hidden');
    if (hudGuide) hudGuide.classList.add('is-hidden');
    hudBottom.classList.add('is-hidden');
    overlayResult.classList.remove('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'false');
    renderTitleUi();
  }

  function stepSimulation(rawDt) {
    if (toastTimer > 0) {
      toastTimer -= rawDt;
      if (toastTimer <= 0) elToast.classList.add('is-hidden');
    }

    if (state.mode === 'title') {
      state.demoTime += rawDt;
      stepPatrolAmbient(rawDt, 0.72);
      return;
    }

    if (state.mode !== 'playing' && state.mode !== 'looting') return;

    // 2.0s 电影感拉镜开场：先俯瞰整栋大楼与红毯金库，再平滑推入出生点（期间玩家无敌且倒计时暂停）
    if (state.mode === 'playing' && state.intro.active) {
      state.intro.timer += rawDt;
      var it = Math.min(1, state.intro.timer / state.intro.duration);
      var tZoom = Math.max(0, Math.min(1, (it - 0.10) / 0.90));
      var easeZoom = 1 - Math.pow(1 - tZoom, 3);
      var tPan = Math.max(0, Math.min(1, (it - 0.08) / 0.92));
      var easePan = tPan < 0.5 ? (4 * tPan * tPan * tPan) : (1 - Math.pow(-2 * tPan + 2, 3) / 2);

      var endCam = clampCameraToMap(state.player.x, state.player.y);
      state.intro.curZoomMult = state.intro.startZoomMult + (1 - state.intro.startZoomMult) * easeZoom;
      state.camX = state.intro.startX + (endCam.x - state.intro.startX) * easePan;
      state.camY = state.intro.startY + (endCam.y - state.intro.startY) * easePan;

      stepPatrolAmbient(rawDt, 0.85);

      var earlyMove = it >= 0.80 && (
        (joy.active && joy.maxTravel > 10) ||
        keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD ||
        keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight
      );
      if (it >= 1 || earlyMove) {
        finishIntroCamera();
      }
      updatePlayingHud();
      return;
    }

    // 爽感微顿帧（摸大红 / 曼妙闪避 / 受击）
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - rawDt);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt * 24);
      return;
    }

    var timeScale = state.mode === 'looting' ? (state.diff.bagTimeScale || 0.35) : 1.0;
    var dt = rawDt * timeScale;

    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.spawnGrace > 0 && state.mode === 'playing') {
      state.spawnGrace = Math.max(0, state.spawnGrace - dt);
    }
    if (state.uiCloseLock > 0) state.uiCloseLock = Math.max(0, state.uiCloseLock - rawDt);
    if (state.crateReopenCooldown > 0) state.crateReopenCooldown = Math.max(0, state.crateReopenCooldown - rawDt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt * 26);
    if (state.redFlash > 0) state.redFlash = Math.max(0, state.redFlash - rawDt * 1.6);
    if (state.hurtFlash > 0) state.hurtFlash = Math.max(0, state.hurtFlash - rawDt * 2.4);

    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finishRaid(false, null);
      return;
    }

    var p = state.player;
    var shoeLv = Data.UPGRADES[2].levels[profile.upgrades.shoes];
    var gloveLv = Data.UPGRADES[3].levels[profile.upgrades.glove];

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.dodgeBoost > 0) p.dodgeBoost = Math.max(0, p.dodgeBoost - dt);
    if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
    if (p.squash > 0) p.squash = Math.max(0, p.squash - rawDt * 5.2);

    // 1. 双环模拟摇杆 + 桌面键鼠移动 + 受击击退分离 + 曼妙主动滑步
    var ix = 0;
    var iy = 0;
    if (state.mode === 'playing') {
      if (keys.KeyW || keys.ArrowUp) iy -= 1;
      if (keys.KeyS || keys.ArrowDown) iy += 1;
      if (keys.KeyA || keys.ArrowLeft) ix -= 1;
      if (keys.KeyD || keys.ArrowRight) ix += 1;
      if (joy.active) { ix += joy.dx; iy += joy.dy; }
    }
    var mag = Math.hypot(ix, iy);
    if (mag > 1) { ix /= mag; iy /= mag; mag = 1; }

    var weightPenalty = state.bagEval ? Math.min(48, state.bagEval.totalWeight * 6.5) : 0;

    if (p.knockbackTimer > 0) {
      p.knockbackTimer = Math.max(0, p.knockbackTimer - dt);
      p.frantic = false;
      p.vx = p.knockbackVx;
      p.vy = p.knockbackVy;
      var kbDecay = Math.pow(0.06, dt);
      p.knockbackVx *= kbDecay;
      p.knockbackVy *= kbDecay;
    } else if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.frantic = false;
      var dashSpd = 395 + shoeLv.sprintBonus;
      p.vx = p.dashDirX * dashSpd;
      p.vy = p.dashDirY * dashSpd;
      if (Math.random() < dt * 28) spawnGhost(p.x, p.y, p.angle);
    } else {
      var wantSprint = state.mode === 'playing' && (joy.sprint || keys.ShiftLeft || keys.ShiftRight) && mag > 0.1;
      if (wantSprint && p.stamina > 2) {
        p.frantic = true;
        p.stamina = Math.max(0, p.stamina - dt * 32);
      } else {
        p.frantic = false;
        p.stamina = Math.min(p.staminaMax, p.stamina + dt * (mag > 0.1 ? 16 : 28));
      }

      var baseSpd = p.frantic
        ? (236 + shoeLv.sprintBonus - weightPenalty * 0.65)
        : (152 + shoeLv.walkBonus - weightPenalty * 0.34);
      if (p.dodgeBoost > 0) baseSpd += 52;

      // 内圈模拟调速（25%~100% 丝滑静步微操，推过 78% 外圈进入狂奔）
      var effIx = ix;
      var effIy = iy;
      if (joy.active && !p.frantic && mag > 0.08 && mag < 0.99) {
        var walkNorm = Math.min(1, 0.25 + (mag / JOY_SPRINT_ON) * 0.75);
        effIx = (ix / mag) * walkNorm;
        effIy = (iy / mag) * walkNorm;
      }

      var targetVx = effIx * Math.max(88, baseSpd);
      var targetVy = effIy * Math.max(88, baseSpd);
      var accel = mag > 0.05 ? (p.frantic ? 16 : 26) : 20;
      p.vx += (targetVx - p.vx) * Math.min(1, dt * accel);
      p.vy += (targetVy - p.vy) * Math.min(1, dt * accel);
    }

    var prevX = p.x;
    var prevY = p.y;
    var stepX = p.vx * dt;
    var stepY = p.vy * dt;
    var subSteps = Math.max(1, Math.ceil(Math.hypot(stepX, stepY) / (p.r * 0.55)));
    for (var ss = 0; ss < subSteps; ss++) {
      p.x += stepX / subSteps;
      p.y += stepY / subSteps;
      resolveCircleWalls(p, MAP.walls);
    }

    var moved = Math.hypot(p.x - prevX, p.y - prevY);
    if (moved > 0.4) {
      if (p.knockbackTimer <= 0) {
        p.angle = Math.atan2(p.vy, p.vx);
      }
      p.wobble += dt * (p.frantic ? 26 : 11);
      p.stepDist += moved;
      if (p.stepDist >= (p.frantic ? 28 : 36)) {
        p.stepDist = 0;
        p.stepFlip = -p.stepFlip;
        Audio.playStep(p.frantic);
        spawnFootprint(p.x, p.y, p.angle, p.stepFlip);
        if (p.frantic) {
          spawnRipple(p.x, p.y, 146, 'rgba(217, 38, 38, 0.50)', 0.44);
          spawnParticle(p.x, p.y, -p.vx * 0.22 + (Math.random() - 0.5) * 36, -p.vy * 0.22 + (Math.random() - 0.5) * 36, 3.8, '#60a5fa', 0.34);
        }
      }
      if (p.dodgeBoost > 0 && Math.random() < dt * 16) {
        spawnGhost(p.x, p.y, p.angle);
      }
    }

    var targetNoise = p.dashTimer > 0 ? 52 : (mag > 0.1 ? (p.frantic ? 152 : 36) : 20);
    p.noiseR += (targetNoise - p.noiseR) * Math.min(1, rawDt * 12);

    // 2. 打窝诱饵
    for (var bi = state.baits.length - 1; bi >= 0; bi--) {
      var bt = state.baits[bi];
      bt.life -= dt;
      bt.pulse += dt * 3.4;
      if (bt.pulse >= 1) {
        bt.pulse = 0;
        spawnRipple(bt.x, bt.y, bt.radius * 0.72, 'rgba(217, 119, 6, 0.45)', 0.68);
      }
      if (bt.life <= 0) state.baits.splice(bi, 1);
    }

    // 3. 靠近箱子自动高速扫货（单箱冷却 + 离开重置，关包后绝不原地反复弹窗！）
    var closestCrate = null;
    var baseReach = 74 + gloveLv.reachBonus;
    var bestCrateDist = baseReach;
    for (var ci2 = 0; ci2 < state.crates.length; ci2++) {
      var cr = state.crates[ci2];
      if (cr.rattle > 0) cr.rattle = Math.max(0, cr.rattle - rawDt * 6);
      if (cr.reopenCooldown > 0 && state.mode === 'playing') {
        cr.reopenCooldown = Math.max(0, cr.reopenCooldown - rawDt);
      }
      var cd = Math.hypot(p.x - cr.x, p.y - cr.y);
      if (cr.awaitLeave && cd > baseReach + 24) {
        cr.awaitLeave = false;
      }
      if (cd < bestCrateDist) {
        bestCrateDist = cd;
        closestCrate = cr;
      }
    }
    state.nearCrate = closestCrate;

    if (closestCrate && state.mode === 'playing') {
      ensureCrateLoot(closestCrate);
      var nextEntry = getFirstUnrevealed(closestCrate);
      if (nextEntry) {
        var nextDef = Data.LOOT_BY_ID[nextEntry.itemId];
        var isNextRed = nextDef && nextDef.rarity === 'red';
        var perItem = (isNextRed ? 0.62 : 0.34) / gloveLv.speedMult;

        closestCrate.rattle = 1;
        if (isNextRed && !closestCrate.suspenseBeeped && closestCrate.scanTimer > perItem * 0.18) {
          closestCrate.suspenseBeeped = true;
          Audio.playSearchTick(countRevealed(closestCrate) + 2, true);
          spawnRipple(closestCrate.x, closestCrate.y, 72, '#d92626', 0.45);
        }

        closestCrate.scanTimer += dt;
        if (closestCrate.scanTimer >= perItem) {
          closestCrate.scanTimer = 0;
          closestCrate.suspenseBeeped = false;
          nextEntry.revealed = true;
          closestCrate.revealedCount = countRevealed(closestCrate);
          Audio.playSearchTick(closestCrate.revealedCount, false);
          Audio.playLootReveal(nextDef.rarity);
          spawnLootPop(closestCrate.x, closestCrate.y - 14, nextDef.id, nextDef.rarity);

          if (isNextRed) {
            state.hitstop = 0.068;
            state.redFlash = 1.0;
            state.shake = 12;
            spawnRipple(closestCrate.x, closestCrate.y, 130, '#ffd43b', 0.6);
            spawnCallout(closestCrate.x, closestCrate.y - 36, '出大红啦!! ' + nextDef.shortName, '#ffffff', '#d92626', 2.0);
            showToast('出大红了！' + nextDef.name + ' (¥' + nextDef.value + ')', 2.2);
            if (closestCrate.tier === 'safe') {
              Audio.playAlarmSiren();
              triggerGlobalAlert(closestCrate.x, closestCrate.y, 380, '大红金库警报响起！快锁安全箱跑路！', 2);
            }
            for (var rp = 0; rp < 22; rp++) {
              var ra = (Math.PI * 2 * rp) / 22;
              spawnParticle(closestCrate.x, closestCrate.y, Math.cos(ra) * (95 + Math.random() * 90), Math.sin(ra) * (95 + Math.random() * 90), 5.5, rp % 2 === 0 ? '#ffd43b' : '#d92626', 0.65);
            }
          } else {
            spawnCallout(closestCrate.x, closestCrate.y - 26, nextDef.shortName + ' ¥' + nextDef.value, '#1b2432', Data.RARITY_META[nextDef.rarity].bg, 1.15);
          }

          if (!getFirstUnrevealed(closestCrate) && !closestCrate.autoOpened) {
            closestCrate.autoOpened = true;
            openBagOverlay(closestCrate);
          }
        }
      } else if (
        closestCrate.loot.length > 0 &&
        countRevealed(closestCrate) > 0 &&
        closestCrate.reopenCooldown <= 0 &&
        !closestCrate.awaitLeave &&
        !joy.active &&
        mag < 0.05 &&
        !state.anyChasing &&
        state.uiCloseLock <= 0
      ) {
        // 仅在离开后重新走回、冷却结束且未拖动/未被追击时自动打开
        openBagOverlay(closestCrate);
      }
    }

    // 初始起步安全区保护（前 15s 在南侧一楼大厅，以及开局前 3s 全图免惊动）
    var inSafeLobby = p.x <= 435 && p.y >= 895;
    var spawnProtected = state.spawnGrace > 0 && (inSafeLobby || state.elapsed < 3.0);

    // 3.5 动态红外监控探头（扫中瞬间报警并召来最近巡逻包抄！）
    var camTriggered = false;
    for (var cm2 = 0; cm2 < state.cameras.length; cm2++) {
      var cam = state.cameras[cm2];
      if (cam.cooldown > 0) cam.cooldown = Math.max(0, cam.cooldown - dt);
      cam.angle = cam.baseAngle + Math.sin(state.elapsed * cam.speed + cam.phase) * cam.sweep;
      var cDist = Math.hypot(p.x - cam.x, p.y - cam.y);
      var cAng = Math.atan2(p.y - cam.y, p.x - cam.x);
      var cInCone = !spawnProtected && cDist <= cam.range && Math.abs(angleDiff(cam.angle, cAng)) <= cam.halfAngle && hasLineOfSight(cam.x, cam.y, p.x, p.y, MAP.walls);
      if (cInCone && p.dashTimer <= 0) {
        cam.lock = Math.min(1, cam.lock + dt * 1.65);
        if (cam.lock >= 1 && cam.cooldown <= 0) {
          cam.cooldown = 4.8;
          cam.lock = 0;
          camTriggered = true;
          state.shake = Math.max(state.shake, 7);
          Audio.playAlarmSiren();
          spawnCallout(cam.x, cam.y - 22, '监控锁定!!', '#ffffff', '#dc2626', 1.4);
          triggerGlobalAlert(p.x, p.y, 460, '被红外监控拍到！巡逻正在包抄！', 2);
        }
      } else {
        cam.lock = Math.max(0, cam.lock - dt * 1.6);
      }
    }

    // 4. 巡逻 AI：可读黄→红 0.6s+ 侦测蓄力条 + 吹哨协防 + 受击硬直 + 智能绕障
    var anyChasing = camTriggered;
    var maxGuardAlert = 0;
    var maxDanger = 0;
    for (var gi2 = 0; gi2 < state.guards.length; gi2++) {
      var g = state.guards[gi2];
      if (g.baitImmunity > 0) g.baitImmunity = Math.max(0, g.baitImmunity - dt);
      if (g.dodgeRewardCd > 0) g.dodgeRewardCd = Math.max(0, g.dodgeRewardCd - dt);
      if (g.avoidTimer > 0) g.avoidTimer = Math.max(0, g.avoidTimer - dt);
      if (g.hitStun > 0) g.hitStun = Math.max(0, g.hitStun - dt);
      g.bob += dt * (g.aiState === 'chase' ? 16 : 7.0);

      var distToP = Math.hypot(p.x - g.x, p.y - g.y);
      var angToP = Math.atan2(p.y - g.y, p.x - g.x);
      var aDiff = Math.abs(angleDiff(g.angle, angToP));

      var hasLos = !spawnProtected && distToP <= g.visionRange + 55 && hasLineOfSight(g.x, g.y, p.x, p.y, MAP.walls);
      var inVision = !spawnProtected && distToP <= g.visionRange && aDiff <= g.visionHalfAngle && hasLos;
      var nearEdge = !spawnProtected && distToP <= g.visionRange + 24 && aDiff <= g.visionHalfAngle + 0.16 && hasLos;
      var heardNoise = !spawnProtected && p.frantic && distToP <= g.hearRadius && p.noiseR > 80;

      // 主动滑铲仅在真正躲避巡逻视线/追击威胁时触发「我的身材很曼妙」
      var activeThreat = g.aiState !== 'bait' && (
        inVision ||
        (g.aiState === 'chase' && distToP < 112 && hasLos) ||
        (g.alert >= 0.25 && distToP < 105 && hasLos)
      );
      if (p.dashTimer > 0 && activeThreat && p.dodgeCooldown <= 0 && g.dodgeRewardCd <= 0) {
        triggerGracefulDodge(g);
      }

      if (inVision && p.dashTimer <= 0 && g.hitStun <= 0) {
        // 可读侦测蓄力：~0.60s~0.95s 由黄转橙转红填满后再锁定追击！
        var fillRate = (distToP < 95 ? 1.55 : 1.15) * (state.diff.alertRateMult || 1.0);
        g.alert = Math.min(1, g.alert + dt * fillRate);
        g.targetX = p.x;
        g.targetY = p.y;
        g.sawPlayerNearEdge = true;
        if (g.alert >= 1) {
          if (g.aiState !== 'chase') {
            Audio.playGuardAlert();
            spawnCallout(g.x, g.y - 36, '别跑！站住!', '#ffffff', '#d92626', 1.2);
            triggerGlobalAlert(p.x, p.y, 280, '', 1);
          }
          g.aiState = 'chase';
          g.stateTimer = 4.0;
        } else if (g.aiState === 'patrol' || g.aiState === 'bait') {
          g.aiState = 'investigate';
          g.stateTimer = 2.6;
        }
      } else {
        if (g.sawPlayerNearEdge && !nearEdge && g.aiState !== 'bait' && g.alert >= 0.35 && g.alert < 0.96 && distToP < g.visionRange + 48) {
          g.sawPlayerNearEdge = false;
          if (p.dodgeCooldown <= 0 && g.dodgeRewardCd <= 0) {
            triggerGracefulDodge(g);
          }
        }
        g.alert = Math.max(0, g.alert - dt * 0.42);
        if (heardNoise && g.aiState !== 'chase') {
          g.aiState = 'investigate';
          g.targetX = p.x;
          g.targetY = p.y;
          g.stateTimer = 3.0;
          g.alert = Math.min(0.88, g.alert + dt * 0.92);
        }
      }

      // 起步保护期间不进入南侧安全大厅
      if (state.spawnGrace > 0 && g.targetX < 435 && g.targetY > 895) {
        g.aiState = 'patrol';
        g.alert = Math.min(g.alert, 0.2);
      }

      if (g.aiState !== 'bait' && g.baitImmunity <= 0) {
        for (var b2 = 0; b2 < state.baits.length; b2++) {
          var bt2 = state.baits[b2];
          var bd = Math.hypot(g.x - bt2.x, g.y - bt2.y);
          var lureRange = g.aiState === 'chase' ? 118 : bt2.radius;
          if (bd <= lureRange) {
            var brokeChase = g.aiState === 'chase';
            g.aiState = 'bait';
            g.targetX = bt2.x;
            g.targetY = bt2.y;
            g.stateTimer = brokeChase ? Math.max(2.2, p.baitStunSec * 0.44) : Math.min(p.baitStunSec, bt2.life);
            g.baitImmunity = brokeChase ? 5.5 : 0;
            g.alert = Math.max(0, g.alert - 0.55);
            spawnCallout(g.x, g.y - 32, brokeChase ? '先炫口外卖!' : '真香团建!', '#ffffff', '#d97706', 1.15);
            break;
          }
        }
      }

      if (g.alert > maxGuardAlert) maxGuardAlert = g.alert;

      var moveSpeed = g.speed;
      if (g.hitStun > 0) {
        moveSpeed = 0;
      } else if (g.aiState === 'chase') {
        anyChasing = true;
        moveSpeed = g.chaseSpeed;
        g.stateTimer -= dt;
        if (inVision) g.stateTimer = 4.0;
        if (g.stateTimer <= 0) {
          g.aiState = 'investigate';
          g.stateTimer = 2.2;
        }
      } else if (g.aiState === 'bait') {
        moveSpeed = g.speed * 1.18;
        g.stateTimer -= dt;
        if (g.stateTimer <= 0) g.aiState = 'patrol';
      } else if (g.aiState === 'investigate') {
        moveSpeed = g.speed * 1.18;
        g.stateTimer -= dt;
        if (g.stateTimer <= 0) g.aiState = 'patrol';
      } else {
        var wp2 = g.waypoints[g.wpIdx];
        g.targetX = wp2.x;
        g.targetY = wp2.y;
        if (Math.hypot(wp2.x - g.x, wp2.y - g.y) < 16) {
          g.pauseTimer += dt;
          if (g.pauseTimer >= 0.42) {
            g.pauseTimer = 0;
            g.wpIdx = (g.wpIdx + 1) % g.waypoints.length;
          }
          moveSpeed = 0;
        }
      }

      var td = Math.hypot(g.targetX - g.x, g.targetY - g.y);
      if (td > 10 && moveSpeed > 0) {
        var rawWant = Math.atan2(g.targetY - g.y, g.targetX - g.x);
        var steered = steerAroundWalls(g, rawWant);
        g.angle += angleDiff(g.angle, steered) * Math.min(1, dt * (g.aiState === 'chase' ? 10.0 : 6.8));
        g.x += Math.cos(g.angle) * moveSpeed * dt;
        g.y += Math.sin(g.angle) * moveSpeed * dt;
        resolveCircleWalls(g, MAP.walls);

        if (Math.hypot(g.x - g.lastCheckX, g.y - g.lastCheckY) > 10) {
          g.stuckTimer = 0;
          g.lastCheckX = g.x;
          g.lastCheckY = g.y;
        } else {
          g.stuckTimer += dt;
          if (g.stuckTimer > 0.45) {
            g.avoidSign = -g.avoidSign;
            g.avoidTimer = 0.60;
            if (g.stuckTimer > 1.35 && g.aiState === 'patrol') {
              g.wpIdx = (g.wpIdx + 1) % g.waypoints.length;
              g.stuckTimer = 0;
              g.lastCheckX = g.x;
              g.lastCheckY = g.y;
            }
          }
        }
      } else if (g.hitStun <= 0 && (g.aiState === 'bait' || g.aiState === 'investigate')) {
        g.angle += dt * (g.aiState === 'investigate' ? 2.4 : 1.6);
        g.stuckTimer = 0;
      } else {
        g.stuckTimer = 0;
      }

      var dScore = Math.max(0, (1 - distToP / 310) * 100);
      if (g.aiState === 'chase') dScore = Math.max(dScore, 92);
      else if (g.alert > 0.2) dScore = Math.max(dScore, g.alert * 88);
      if (dScore > maxDanger) maxDanger = dScore;

      // 理包时巡逻贴近自动合包并给 0.55s 逃生窗口
      if (state.mode === 'looting' && !spawnProtected && g.aiState === 'chase' && distToP < 72 && bagUI.isOpen()) {
        bagUI.close();
        p.invuln = Math.max(p.invuln, 0.55);
        showToast('巡逻贴脸！已自动合包，快闪避！', 1.6);
      }

      if (distToP < p.r + g.r + 2 && p.invuln <= 0 && p.dashTimer <= 0 && !spawnProtected && g.hitStun <= 0) {
        p.hp--;
        p.invuln = state.diff.hitInvuln || 1.25;
        p.dodgeBoost = 0.85;
        state.hitstop = 0.055;
        state.shake = 13;
        state.hurtFlash = 1.0;
        Audio.playHit();
        var pushAng = Math.atan2(p.y - g.y, p.x - g.x);
        if (distToP < 0.1) pushAng = p.angle + Math.PI;
        p.knockbackTimer = 0.24;
        p.knockbackVx = Math.cos(pushAng) * 320;
        p.knockbackVy = Math.sin(pushAng) * 320;
        p.vx = p.knockbackVx;
        p.vy = p.knockbackVy;
        // 守卫短暂硬直并略退，彻底避免 1~2 帧内连撞秒杀！
        g.hitStun = 0.90;
        g.x -= Math.cos(pushAng) * 14;
        g.y -= Math.sin(pushAng) * 14;
        resolveCircleWalls(g, MAP.walls);
        if (bagUI.isOpen()) bagUI.close();

        if (p.hp <= 0) {
          finishRaid(false, null);
          return;
        } else {
          spawnCallout(p.x, p.y - 28, '体面 -1! 剩' + p.hp + '血', '#ffffff', '#d92626', 1.5);
          showToast(
            p.hp === 1
              ? '被抓伤了！只剩最后 1 点体面，快沿绿色箭头撤离！'
              : ('被抓伤了！剩余 ' + p.hp + ' 点体面，趁无敌快拉开距离！'),
            2.0
          );
        }
      }
    }

    state.anyChasing = anyChasing;
    state.maxGuardAlert = maxGuardAlert;

    // 3 步实时目标进度更新
    var heldItems = state.bag ? (state.bag.items.length + state.bag.safeItems.length) : 0;
    if (heldItems > 0 && !state.hasLootedAny) {
      state.hasLootedAny = true;
      state.lootedPosX = p.x;
      state.lootedPosY = p.y;
      showToast('摸到战利品啦！避开巡逻视线，沿绿色箭头撤离！', 2.4);
    }
    if (!state.hasLootedAny) {
      state.guideStep = 1;
    } else {
      var safeGate = MAP.exits[0];
      var movedSinceLoot = Math.hypot(p.x - state.lootedPosX, p.y - state.lootedPosY);
      var distSafeGate = Math.hypot(p.x - safeGate.x, p.y - safeGate.y);
      var nextGuide = (state.elapsed >= safeGate.unlockAt && (movedSinceLoot > 110 || distSafeGate < 620 || p.y < 880)) ? 3 : 2;
      state.guideStep = Math.max(state.guideStep, nextGuide);
    }

    if (state.mode === 'looting') {
      var dTxt = maxDanger > 65 ? '警告！巡逻逼近，快关包！' : (maxDanger > 30 ? '慢镜理包中 · 附近有脚步' : '慢镜理包中 · 周边安全');
      bagUI.updateDangerMeter(maxDanger, dTxt);
    }

    Audio.setFrantic(anyChasing || p.frantic || state.timeLeft <= 15);

    // 5. 撤离点拉闸（短暂离开/被打断保留 50% 峰值进度，12s 内重进无缝续拉！）
    var inExit = null;
    for (var ei = 0; ei < MAP.exits.length; ei++) {
      var ex = MAP.exits[ei];
      if (state.elapsed < ex.unlockAt) continue;
      if (Math.hypot(p.x - ex.x, p.y - ex.y) <= ex.r) {
        inExit = ex;
        break;
      }
    }
    for (var eiAll = 0; eiAll < MAP.exits.length; eiAll++) {
      var exItem = MAP.exits[eiAll];
      var exId = exItem.id;
      var curP = state.exitProgress[exId] || 0;
      if (inExit === exItem && state.mode === 'playing') {
        if (state.activeExit !== exItem) {
          state.activeExit = exItem;
          var resumePct = Math.round(curP * 100);
          var enterTxt = resumePct >= 5
            ? ('续拉撤离 ' + resumePct + '%!')
            : (exItem.highRisk ? '加码闸拉响警报!' : '正在拉闸撤离...');
          spawnCallout(exItem.x, exItem.y - 44, enterTxt, '#ffffff', exItem.highRisk ? '#d92626' : '#12836f', 1.3);
          if (exItem.highRisk) {
            Audio.playAlarmSiren();
            triggerGlobalAlert(exItem.x, exItem.y, 420, '加码闸响铃！顶住 ' + exItem.holdSec + ' 秒别被抓！', 2);
          } else if (resumePct < 5) {
            triggerGlobalAlert(exItem.x, exItem.y, 240, '', 1);
          }
        }
        curP = Math.min(1, curP + dt / exItem.holdSec);
        state.exitProgress[exId] = curP;
        state.exitPeak[exId] = Math.max(state.exitPeak[exId] || 0, curP);
        state.exitFloor[exId] = Math.max(state.exitFloor[exId] || 0, state.exitPeak[exId] * 0.5);
        state.exitRetainTimer[exId] = 12.0;
        state.extractProgress = curP;
        Audio.playExtractTick(curP);
        if (Math.random() < dt * 18) {
          spawnParticle(exItem.x + (Math.random() - 0.5) * 44, exItem.y + (Math.random() - 0.5) * 44, (Math.random() - 0.5) * 32, -65 - Math.random() * 55, 4.5, exItem.highRisk ? '#f59e0b' : '#14b8a6', 0.55);
        }
        if (curP >= 1) {
          finishRaid(true, exItem);
          return;
        }
      } else {
        if (state.activeExit === exItem) {
          state.activeExit = null;
          var retained = Math.max(state.exitFloor[exId] || 0, curP * 0.5);
          state.exitFloor[exId] = retained;
          state.exitRetainTimer[exId] = 12.0;
          if (curP > 0.12) {
            showToast('拉闸中断，已保留 ' + Math.round(retained * 100) + '% 进度！', 1.6);
          }
        }
        if (curP > 0) {
          var retainLeft = state.exitRetainTimer[exId] || 0;
          var floorVal = state.exitFloor[exId] || 0;
          if (retainLeft > 0) {
            state.exitRetainTimer[exId] = Math.max(0, retainLeft - dt);
            curP = Math.max(floorVal, curP - dt * 0.35);
          } else {
            state.exitFloor[exId] = 0;
            state.exitPeak[exId] = 0;
            curP = Math.max(0, curP - dt * 0.45);
          }
          state.exitProgress[exId] = curP;
        }
      }
    }
    if (!inExit) {
      state.activeExit = null;
      state.extractProgress = 0;
    }

    // 6. 顺滑相机跟随
    var lookX = p.x + p.vx * 0.16;
    var lookY = p.y + p.vy * 0.16;
    var clampedCam = clampCameraToMap(lookX, lookY);
    state.camX += (clampedCam.x - state.camX) * Math.min(1, rawDt * 8.5);
    state.camY += (clampedCam.y - state.camY) * Math.min(1, rawDt * 8.5);

    // 7. 粒子/波纹/飘字/残影/足迹/弹出图标池更新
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
      rp1.r = 12 + (rp1.maxR - 12) * (1 - rp1.life / rp1.maxLife);
      if (rp1.life <= 0) rp1.active = false;
    }
    for (var c1 = 0; c1 < callouts.length; c1++) {
      var cl = callouts[c1];
      if (!cl.active) continue;
      cl.y += cl.vy * rawDt;
      cl.vy *= Math.pow(0.22, rawDt);
      cl.life -= rawDt;
      if (cl.life <= 0) cl.active = false;
    }
    for (var g1 = 0; g1 < ghosts.length; g1++) {
      var gh1 = ghosts[g1];
      if (!gh1.active) continue;
      gh1.life -= rawDt;
      if (gh1.life <= 0) gh1.active = false;
    }
    for (var f1 = 0; f1 < footprints.length; f1++) {
      var fp1 = footprints[f1];
      if (!fp1.active) continue;
      fp1.life -= rawDt;
      if (fp1.life <= 0) fp1.active = false;
    }
    for (var l1 = 0; l1 < lootPops.length; l1++) {
      var lp1 = lootPops[l1];
      if (!lp1.active) continue;
      lp1.y += lp1.vy * rawDt;
      lp1.vy += 120 * rawDt;
      lp1.life -= rawDt;
      if (lp1.life <= 0) lp1.active = false;
    }

    updatePlayingHud();
  }

  // ==================== 角色、巡逻、箱子与蓝图小地图渲染 ====================
  function drawRatCharacter(p, weightRatio) {
    ctx.save();
    if (p.invuln > 0) {
      // 受击无敌闪烁保留轮廓（不完全隐身）+ 清晰青色无敌护盾环
      var pulseAlpha = (Math.floor(p.invuln * 14) % 2 === 0) ? 0.52 : 0.96;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 7 + Math.sin(state.elapsed * 22) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = pulseAlpha;
    }
    ctx.translate(p.x, p.y);
    var tilt = Math.sin(p.wobble) * (p.frantic ? 0.34 : 0.08);
    ctx.rotate(p.angle + Math.PI * 0.5 + tilt);

    // 弹性挤压拉伸形变（滑步与冲刺超有肉感！）
    var sx = 1 - p.squash * 0.18 + (p.frantic ? Math.sin(p.wobble * 2) * 0.07 : 0);
    var sy = 1 + p.squash * 0.24 - (p.frantic ? Math.sin(p.wobble * 2) * 0.07 : 0);
    ctx.scale(sx, sy);

    ctx.fillStyle = 'rgba(27, 36, 50, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 摇摆鼠尾
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(Math.sin(p.wobble * 1.4) * 11, 22, Math.sin(p.wobble) * 8, 27);
    ctx.stroke();

    // 战术背包（随升级等级与装货重量实时变大变帅！）
    var bagLv = profile.upgrades.bag;
    var bagW = 20 + bagLv * 2.5 + weightRatio * 10;
    var bagH = 11 + bagLv * 1.5 + weightRatio * 7;
    ctx.fillStyle = p.frantic ? '#d92626' : (bagLv >= 2 ? '#b45309' : '#214b80');
    Icons.roundRectPath(ctx, -bagW * 0.5, 4, bagW, bagH, 4);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 鼠身
    ctx.fillStyle = (p.dashTimer > 0 || p.dodgeBoost > 0) ? '#ede9fe' : '#faf6ec';
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 双耳
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.arc(-11, -7, 6, 0, Math.PI * 2);
    ctx.arc(11, -7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 表情切换（从容戴墨镜 / 连滚带爬豆豆惊恐眼 / 曼妙滑步自信闪星）
    if (p.frantic) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, -5, 4.2, 0, Math.PI * 2);
      ctx.arc(5, -5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1b2432';
      ctx.beginPath();
      ctx.arc(-5, -6, 1.8, 0, Math.PI * 2);
      ctx.arc(5, -6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.dashTimer > 0 ? '#7c3aed' : '#1b2432';
      Icons.roundRectPath(ctx, -10, -9, 8, 5, 2);
      ctx.fill();
      Icons.roundRectPath(ctx, 2, -9, 8, 5, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-2, -7);
      ctx.lineTo(2, -7);
      ctx.stroke();
    }

    // 鼻尖
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -13, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 拉闸撤离时在玩家脚下也绘制高亮环形读条 + 百分比
    if (state.activeExit && state.extractProgress > 0 && state.mode === 'playing') {
      var ringCol = state.activeExit.highRisk ? '#d92626' : '#12836f';
      var remSec = Math.max(0, (1 - state.extractProgress) * state.activeExit.holdSec);
      ctx.save();
      ctx.strokeStyle = 'rgba(27, 36, 50, 0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 29, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 29, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, state.extractProgress));
      ctx.stroke();
      var pTxt = '撤离 ' + Math.round(state.extractProgress * 100) + '% · ' + remSec.toFixed(1) + 's';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      var pw = ctx.measureText(pTxt).width + 12;
      Icons.roundRectPath(ctx, p.x - pw * 0.5, p.y - 49, pw, 19, 4);
      ctx.fillStyle = ringCol;
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pTxt, p.x, p.y - 39.5);
      ctx.restore();
    }

    // 玩家环绕实时绿色撤离方向箭头（摸到货后常驻，指向保底撤离门！）
    if (state.mode === 'playing' && !state.activeExit) {
      var targetEx = MAP.exits[0];
      var distEx = Math.hypot(targetEx.x - p.x, targetEx.y - p.y);
      if (state.hasLootedAny && distEx > targetEx.r + 34) {
        var angEx = Math.atan2(targetEx.y - p.y, targetEx.x - p.x);
        var orbitR = 34 + Math.sin(state.elapsed * 6.5) * 3;
        var ax = p.x + Math.cos(angEx) * orbitR;
        var ay = p.y + Math.sin(angEx) * orbitR;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angEx);
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#1b2432';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -6.5);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 地板层：精确遮挡手电光锥（随警戒值黄→橙→红平滑变色，严格处于上层家具之下！）
  function drawGuardCone(targetCtx, g) {
    var ptCount = buildConePolygon(g.x, g.y, g.angle, g.visionHalfAngle, g.visionRange, 18);
    if (ptCount < 2) return;
    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.moveTo(g.x, g.y);
    for (var i = 0; i < ptCount; i++) {
      targetCtx.lineTo(conePtsX[i], conePtsY[i]);
    }
    targetCtx.closePath();

    if (g.aiState === 'chase' || g.alert >= 0.85) {
      targetCtx.fillStyle = 'rgba(220, 38, 38, 0.30)';
      targetCtx.strokeStyle = 'rgba(220, 38, 38, 0.72)';
    } else if (g.alert > 0.35) {
      targetCtx.fillStyle = 'rgba(249, 115, 22, 0.28)';
      targetCtx.strokeStyle = 'rgba(234, 88, 12, 0.68)';
    } else if (g.alert > 0.05) {
      targetCtx.fillStyle = 'rgba(250, 204, 21, 0.30)';
      targetCtx.strokeStyle = 'rgba(217, 119, 6, 0.62)';
    } else if (g.aiState === 'bait') {
      targetCtx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      targetCtx.strokeStyle = 'rgba(217, 119, 6, 0.44)';
    } else {
      targetCtx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      targetCtx.strokeStyle = 'rgba(202, 138, 4, 0.46)';
    }
    targetCtx.fill();
    targetCtx.lineWidth = 1.5;
    targetCtx.stroke();
    targetCtx.restore();
  }

  // 上层画布：巡逻员实体、可读黄→红侦测蓄力条与名牌徽章
  function drawGuardBody(g) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle + Math.PI * 0.5 + Math.sin(g.bob) * 0.1);

    ctx.fillStyle = 'rgba(27, 36, 50, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 5, g.r + 2, g.r - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = g.role === 'boss' ? '#991b1b' : (g.role === 'heavy' ? '#334155' : (g.role === 'fast' ? '#0f766e' : '#1d4ed8'));
    Icons.roundRectPath(ctx, -g.r - 2, -g.r * 0.55, (g.r + 2) * 2, g.r * 1.15, 6);
    ctx.fill();
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = (g.aiState === 'chase' || g.role === 'boss') ? '#dc2626' : '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -1, g.r * 0.76, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = g.aiState === 'chase' ? '#fef08a' : '#38bdf8';
    ctx.fillRect(-g.r * 0.46, -g.r * 0.62, g.r * 0.92, 4.5);
    ctx.restore();

    ctx.save();
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#1b2432';
    ctx.fillText(g.name, g.x, g.y - g.r - 7);

    // 可读侦测蓄力条（0→1 由黄→橙→红填充，清晰预警！）
    var showBar = g.alert > 0.02 || g.aiState === 'chase';
    if (showBar) {
      var frac = g.aiState === 'chase' ? 1 : Math.max(0, Math.min(1, g.alert));
      var barW = 46;
      var barH = 7;
      var bx = g.x - barW * 0.5;
      var by = g.y - g.r - 28;
      ctx.fillStyle = 'rgba(27, 36, 50, 0.82)';
      Icons.roundRectPath(ctx, bx, by, barW, barH, 3);
      ctx.fill();
      var fillCol = frac >= 0.78 ? '#dc2626' : (frac >= 0.42 ? '#f97316' : '#facc15');
      if (frac > 0.01) {
        ctx.fillStyle = fillCol;
        Icons.roundRectPath(ctx, bx + 1, by + 1, Math.max(3, (barW - 2) * frac), barH - 2, 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 1.4;
      Icons.roundRectPath(ctx, bx, by, barW, barH, 3);
      ctx.stroke();
    }

    if (g.hitStun > 0 || g.alert > 0.08 || g.aiState === 'chase' || g.aiState === 'bait') {
      var badgeY = g.y - g.r - (showBar ? 41 : 25);
      var txt = g.hitStun > 0 ? '晕' : (g.aiState === 'chase' ? '!' : (g.aiState === 'bait' ? '吃' : '?'));
      ctx.fillStyle = g.hitStun > 0 ? '#64748b' : (g.aiState === 'chase' ? '#d92626' : (g.aiState === 'bait' ? '#d97706' : (g.alert >= 0.5 ? '#f97316' : '#facc15')));
      ctx.beginPath();
      ctx.arc(g.x, badgeY, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = (txt === '?' && g.alert < 0.5) ? '#1b2432' : '#ffffff';
      ctx.font = '900 11px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, g.x, badgeY + 0.5);
    }
    ctx.restore();
  }

  // 地板层：精确遮挡红外监控扇面
  function drawCameraCone(targetCtx, cam) {
    var ptCount = buildConePolygon(cam.x, cam.y, cam.angle, cam.halfAngle, cam.range, 16);
    if (ptCount < 2) return;
    targetCtx.save();
    targetCtx.beginPath();
    targetCtx.moveTo(cam.x, cam.y);
    for (var i = 0; i < ptCount; i++) {
      targetCtx.lineTo(conePtsX[i], conePtsY[i]);
    }
    targetCtx.closePath();
    if (cam.cooldown > 2.5 || cam.lock > 0.15) {
      targetCtx.fillStyle = 'rgba(220, 38, 38, 0.34)';
      targetCtx.strokeStyle = 'rgba(220, 38, 38, 0.85)';
    } else {
      targetCtx.fillStyle = 'rgba(225, 29, 72, 0.17)';
      targetCtx.strokeStyle = 'rgba(225, 29, 72, 0.48)';
    }
    targetCtx.fill();
    targetCtx.lineWidth = 1.5;
    targetCtx.stroke();
    targetCtx.restore();
  }

  // 上层画布：红外监控探头机身（位于墙体上层）
  function drawCameraBody(cam) {
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.rotate(cam.angle);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    Icons.roundRectPath(ctx, -8, -6, 17, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = (Math.floor((state.elapsed + state.demoTime + state.intro.timer) * 6) % 2 === 0 || cam.lock > 0.1) ? '#ef4444' : '#7f1d1d';
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (cam.lock > 0.02) {
      ctx.save();
      var bw = 34;
      var bx = cam.x - bw * 0.5;
      var by = cam.y - 22;
      ctx.fillStyle = 'rgba(27, 36, 50, 0.8)';
      ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = cam.lock > 0.65 ? '#dc2626' : '#f59e0b';
      ctx.fillRect(bx + 1, by + 1, Math.max(2, (bw - 2) * cam.lock), 3);
      ctx.restore();
    }
  }

  function drawCrate(cr, isNear, isStarterGuide) {
    var empty = isCrateEmpty(cr);
    var isSafe = cr.tier === 'safe';
    var sz = isSafe ? 26 : 21;
    var rx = cr.rattle > 0 ? Math.sin(state.elapsed * 58) * 3.2 * cr.rattle : 0;

    ctx.save();
    ctx.translate(cr.x + rx, cr.y);

    // 靠近未掏空箱子时绘制搜索半径虚线圈
    if (isNear && !empty) {
      var gLv = Data.UPGRADES[3].levels[profile.upgrades.glove];
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(18, 131, 111, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 74 + gLv.reachBonus, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 新手开局第一步：在最近未搜刮箱子上绘制脉冲指引环与悬浮箭头！
    if (isStarterGuide && !empty) {
      var gp = 0.5 + 0.5 * Math.sin(state.elapsed * 5.2);
      ctx.save();
      ctx.strokeStyle = 'rgba(18, 131, 111, ' + (0.45 + gp * 0.45).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, sz + 10 + gp * 9, 0, Math.PI * 2);
      ctx.stroke();

      var bobY = -sz - 22 - gp * 5;
      var tipTxt = '搜刮这里';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(tipTxt).width + 12;
      Icons.roundRectPath(ctx, -tw * 0.5, bobY - 11, tw, 18, 4);
      ctx.fillStyle = '#12836f';
      ctx.fill();
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tipTxt, 0, bobY - 2);
      // 向下小三角
      ctx.fillStyle = '#12836f';
      ctx.beginPath();
      ctx.moveTo(0, bobY + 12);
      ctx.lineTo(-5, bobY + 6);
      ctx.lineTo(5, bobY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 大红金库脉冲光环（肉眼一眼锁定高价值目标！）
    if (isSafe && !empty) {
      var pulseR = sz + 7 + Math.sin(state.elapsed * 4.5) * 4;
      ctx.strokeStyle = 'rgba(217, 38, 38, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(27, 36, 50, 0.22)';
    ctx.fillRect(-sz + 4, -sz + 5, sz * 2, sz * 2);

    ctx.fillStyle = empty ? '#d6d3d1' : (isSafe ? '#dc2626' : (cr.tier === 'locker' ? '#2563eb' : '#b45309'));
    Icons.roundRectPath(ctx, -sz, -sz, sz * 2, sz * 2, 5);
    ctx.fill();
    ctx.strokeStyle = isNear && !empty ? '#facc15' : '#1b2432';
    ctx.lineWidth = isNear && !empty ? 3.4 : 2.2;
    ctx.stroke();

    if (isSafe && !empty) {
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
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

    // 扫货转圈读条（大红悬念态发金红光！）
    var nextUnrev = cr.lootLocked ? getFirstUnrevealed(cr) : null;
    if (!empty && nextUnrev && (isNear || cr.scanTimer > 0)) {
      var gloveLv = Data.UPGRADES[3].levels[profile.upgrades.glove];
      var isRed = Data.LOOT_BY_ID[nextUnrev.itemId] && Data.LOOT_BY_ID[nextUnrev.itemId].rarity === 'red';
      var frac = Math.min(1, cr.scanTimer / ((isRed ? 0.62 : 0.34) / gloveLv.speedMult));
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(0, 0, sz + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isRed ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(0, 0, sz + 11, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.stroke();
    } else if (isNear && !empty && cr.lootLocked && !nextUnrev && cr.loot.length > 0) {
      var openHint = state.isTouchDevice ? '点箱打开' : '按 E 打开';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      var hw = ctx.measureText(openHint).width + 10;
      Icons.roundRectPath(ctx, -hw * 0.5, -sz - 22, hw, 16, 4);
      ctx.fillStyle = 'rgba(27, 36, 50, 0.88)';
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(openHint, 0, -sz - 14);
    }

    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = empty ? '#78716c' : (isSafe ? '#b91c1c' : '#1b2432');
    ctx.fillText(empty ? '已掏空' : cr.label, 0, sz + 5);
    ctx.restore();
  }

  function drawExitZone(targetCtx, ex, unlocked) {
    targetCtx.save();
    targetCtx.translate(ex.x, ex.y);
    var col = ex.highRisk ? '#d92626' : '#12836f';
    targetCtx.fillStyle = unlocked ? (ex.highRisk ? 'rgba(217, 38, 38, 0.18)' : 'rgba(18, 131, 111, 0.20)') : 'rgba(100, 116, 139, 0.12)';
    targetCtx.beginPath();
    targetCtx.arc(0, 0, ex.r, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.setLineDash([8, 6]);
    targetCtx.strokeStyle = unlocked ? col : '#64748b';
    targetCtx.lineWidth = 3;
    targetCtx.stroke();
    targetCtx.setLineDash([]);
    targetCtx.restore();
  }

  // 上层画布撤离圈读条与浮标（绝不被手电光锥遮盖！）
  function drawExitOverlay(ex, unlocked, progress, retainedFloor) {
    ctx.save();
    ctx.translate(ex.x, ex.y);
    var col = ex.highRisk ? '#d92626' : '#12836f';

    // 保留的 50% 保底进度虚弧提示
    if (retainedFloor > 0.02 && progress > 0) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ex.r - 12, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, retainedFloor));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 主环形撤离进度条
    if (progress > 0.005) {
      ctx.strokeStyle = 'rgba(27, 36, 50, 0.28)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, ex.r - 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = col;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, ex.r - 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, progress));
      ctx.stroke();
    }

    // 摸到货且已解锁时，在安全撤离门上方显示绿色脉冲定位浮标（宽屏也能一眼锁定！）
    if (state.mode === 'playing' && state.hasLootedAny && unlocked && !ex.highRisk) {
      var bp = 0.5 + 0.5 * Math.sin(state.elapsed * 5.5);
      var by = -ex.r - 18 - bp * 6;
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#1b2432';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, by + 11);
      ctx.lineTo(-9, by - 4);
      ctx.lineTo(9, by - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = unlocked ? col : '#475569';
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ex.name, 0, -8);

    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    var subTxt;
    if (state.mode === 'title') {
      subTxt = ex.tag;
    } else if (!unlocked) {
      subTxt = Math.max(1, Math.ceil(ex.unlockAt - state.elapsed)) + 's 后解锁';
    } else if (progress > 0.01) {
      subTxt = (state.activeExit === ex ? '拉闸 ' : '已保 ') + Math.round(progress * 100) + '%';
    } else {
      subTxt = ex.tag + ' · 站入撤离';
    }
    ctx.fillText(subTxt, 0, 10);
    ctx.restore();
  }

  function drawEdgeIndicator(targetX, targetY, label, color, pulse) {
    var s = view.camScale;
    var sx = (targetX - state.camX) * s + view.cssW * 0.5;
    var sy = (targetY - state.camY) * s + view.cssH * 0.5;
    var leftBound = 34;
    var rightBound = view.cssW - 34;
    var topBound = 104;
    var bottomBound = view.cssH - 148;
    if (sx >= leftBound && sx <= rightBound && sy >= topBound && sy <= bottomBound) return;

    var midX = (leftBound + rightBound) * 0.5;
    var midY = (topBound + bottomBound) * 0.5;
    var vx = sx - midX;
    var vy = sy - midY;
    var tx = vx > 0.001 ? (rightBound - midX) / vx : (vx < -0.001 ? (leftBound - midX) / vx : 1e9);
    var ty = vy > 0.001 ? (bottomBound - midY) / vy : (vy < -0.001 ? (topBound - midY) / vy : 1e9);
    var t = Math.min(tx, ty);
    var ix = midX + vx * t;
    var iy = midY + vy * t;
    // 严格避让右上 116x56 胶囊 + 小地图雷达区
    if (iy < 182 && ix > view.cssW - 122) {
      iy = 182;
    }
    var ang = Math.atan2(vy, vx);
    var radius = pulse ? (12.5 + Math.sin(state.elapsed * 6.5) * 2) : 11.5;

    ctx.save();
    ctx.translate(ix, iy);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.2, -4.5);
    ctx.lineTo(-4.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    var tw = ctx.measureText(label).width + 8;
    ctx.fillStyle = 'rgba(245, 239, 224, 0.96)';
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

  // 右上胶囊正下方的紧凑战术蓝图小地图（零迷路！）
  function drawMinimap() {
    if (view.cssH < 520) return;
    var mw = 82;
    var mh = Math.round(mw * (MAP.height / MAP.width));
    var mx = view.cssW - mw - 12;
    var my = 62; // 严格位于 56px 胶囊下方！
    var sx = mw / MAP.width;
    var sy = mh / MAP.height;

    ctx.save();
    ctx.translate(mx, my);
    ctx.fillStyle = 'rgba(245, 239, 224, 0.88)';
    ctx.fillRect(0, 0, mw, mh);
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, mw, mh);

    // 墙体缩影
    ctx.fillStyle = 'rgba(33, 75, 128, 0.48)';
    for (var w = 4; w < MAP.walls.length; w++) {
      var wl = MAP.walls[w];
      ctx.fillRect(wl.x * sx, wl.y * sy, Math.max(2, wl.w * sx), Math.max(2, wl.h * sy));
    }

    // 撤离点
    for (var e = 0; e < MAP.exits.length; e++) {
      var ex = MAP.exits[e];
      var open = state.elapsed >= ex.unlockAt;
      ctx.fillStyle = open ? (ex.highRisk ? '#d92626' : '#12836f') : '#94a3b8';
      ctx.beginPath();
      ctx.arc(ex.x * sx, ex.y * sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 未搜空大红保险柜（闪耀金红点）
    for (var c = 0; c < state.crates.length; c++) {
      var cr = state.crates[c];
      if (isCrateEmpty(cr)) continue;
      ctx.fillStyle = cr.tier === 'safe' ? '#f59e0b' : '#3b82f6';
      ctx.fillRect(cr.x * sx - 1.8, cr.y * sy - 1.8, cr.tier === 'safe' ? 4.2 : 3, cr.tier === 'safe' ? 4.2 : 3);
    }

    // 红外监控点（紫红小菱形）
    ctx.fillStyle = '#e11d48';
    for (var mc = 0; mc < state.cameras.length; mc++) {
      var cm3 = state.cameras[mc];
      ctx.fillRect(cm3.x * sx - 2, cm3.y * sy - 2, 4, 4);
    }

    // 巡逻点
    ctx.fillStyle = '#dc2626';
    for (var g = 0; g < state.guards.length; g++) {
      var gd = state.guards[g];
      ctx.beginPath();
      ctx.arc(gd.x * sx, gd.y * sy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 玩家鼠鼠蓝白点
    ctx.fillStyle = '#1b2432';
    ctx.beginPath();
    ctx.arc(state.player.x * sx, state.player.y * sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(state.player.x * sx, state.player.y * sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIntroOverlay() {
    var it = Math.min(1, state.intro.timer / state.intro.duration);
    var fadeIn = Math.min(1, it / 0.14);
    var fadeOut = it > 0.74 ? Math.max(0, 1 - (it - 0.74) / 0.26) : 1;
    var alpha = fadeIn * fadeOut;
    if (alpha <= 0.01) return;

    // 电影感顶部/底部墨色暗边（轻盈透景，不遮挡 HUD，零渐变分配）
    var barH = Math.round(22 * fadeOut);
    ctx.save();
    if (barH > 0) {
      ctx.fillStyle = 'rgba(27, 36, 50, ' + (0.28 * fadeOut).toFixed(3) + ')';
      ctx.fillRect(0, 0, view.cssW, barH);
      ctx.fillRect(0, view.cssH - barH, view.cssW, barH);
    }

    // 蓝图行动印章标题卡
    ctx.globalAlpha = alpha;
    var cardW = Math.min(270, view.cssW - 36);
    var cardH = 58;
    var cardX = (view.cssW - cardW) * 0.5;
    var cardY = Math.max(70, Math.min(view.cssH * 0.24, view.cssH - 230));
    ctx.fillStyle = 'rgba(245, 239, 224, 0.94)';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = '#1b2432';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    // 左侧朱红印条
    ctx.fillStyle = '#d92626';
    ctx.fillRect(cardX, cardY, 7, cardH);

    ctx.fillStyle = '#1b2432';
    ctx.font = '900 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('深夜教务大楼 · ' + state.diff.name, cardX + cardW * 0.5 + 3, cardY + 21);

    ctx.fillStyle = '#214b80';
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('锁定右上红毯大红金库 · 拖动走位推满狂奔', cardX + cardW * 0.5 + 3, cardY + 42);
    ctx.restore();
  }

  function renderWorld() {
    var dpr = view.dpr;
    var activeScale = view.camScale * (state.intro.active ? state.intro.curZoomMult : 1.0);

    var cx = state.camX;
    var cy = state.camY;
    if (state.mode === 'title') {
      var demoCam = clampCameraToMap(
        MAP.width * 0.54 + Math.sin(state.demoTime * 0.42) * 145,
        MAP.height * 0.46 + Math.cos(state.demoTime * 0.34) * 165
      );
      cx = demoCam.x;
      cy = demoCam.y;
    }

    var shX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

    // 严格等比世界变换（双层画布完全一致，形变比 1.000）
    var s = activeScale * dpr;
    var ox = (view.cssW * 0.5 - cx * activeScale + shX) * dpr;
    var oy = (view.cssH * 0.5 - cy * activeScale + shY) * dpr;

    // 计算视口可见世界矩形，裁剪离屏烘焙绘制区域（大幅降低移动端每帧填充像素量）
    var halfVisW = (view.cssW * 0.5) / activeScale + 24;
    var halfVisH = (view.cssH * 0.5) / activeScale + 24;
    var visX0 = cx - halfVisW;
    var visY0 = cy - halfVisH;
    var visX1 = cx + halfVisW;
    var visY1 = cy + halfVisH;

    // ==================== LAYER 1: #floor-canvas（地板 + 地面标线 + 物理裁切光锥） ====================
    floorCtx.setTransform(s, 0, 0, s, ox, oy);
    // 仅在建筑边界外的可见留白区域铺外延蓝图草纸底（零双倍重绘！）
    if (visX0 < 0 || visY0 < 0 || visX1 > MAP.width || visY1 > MAP.height) {
      floorCtx.fillStyle = paperPattern || '#efe8d5';
      if (visY0 < 0) floorCtx.fillRect(visX0, visY0, visX1 - visX0, -visY0 + 2);
      if (visY1 > MAP.height) floorCtx.fillRect(visX0, MAP.height - 2, visX1 - visX0, visY1 - MAP.height + 2);
      if (visX0 < 0) floorCtx.fillRect(visX0, Math.max(0, visY0), -visX0 + 2, Math.min(MAP.height, visY1) - Math.max(0, visY0));
      if (visX1 > MAP.width) floorCtx.fillRect(MAP.width - 2, Math.max(0, visY0), visX1 - MAP.width + 2, Math.min(MAP.height, visY1) - Math.max(0, visY0));
    }

    if (bakedFloorCanvas) {
      var fsx = Math.max(0, Math.floor(visX0));
      var fsy = Math.max(0, Math.floor(visY0));
      var fsx1 = Math.min(MAP.width, Math.ceil(visX1));
      var fsy1 = Math.min(MAP.height, Math.ceil(visY1));
      if (fsx1 > fsx && fsy1 > fsy) {
        floorCtx.drawImage(bakedFloorCanvas, fsx, fsy, fsx1 - fsx, fsy1 - fsy, fsx, fsy, fsx1 - fsx, fsy1 - fsy);
      }
    }

    // 撤离区（地面涂装）
    for (var ei = 0; ei < MAP.exits.length; ei++) {
      var ex = MAP.exits[ei];
      drawExitZone(floorCtx, ex, state.mode === 'title' ? true : (state.elapsed >= ex.unlockAt));
    }

    // 开局安全起步区柔和提示边界（前 15s 保护新手熟悉操作与搜刮第一只箱子）
    if (state.mode === 'playing' && state.spawnGrace > 0) {
      floorCtx.save();
      floorCtx.strokeStyle = 'rgba(18, 131, 111, 0.42)';
      floorCtx.lineWidth = 2.5;
      floorCtx.setLineDash([10, 6]);
      floorCtx.strokeRect(42, 898, 386, 420);
      floorCtx.setLineDash([]);
      floorCtx.fillStyle = 'rgba(18, 131, 111, 0.78)';
      floorCtx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      floorCtx.textAlign = 'center';
      floorCtx.textBaseline = 'middle';
      floorCtx.fillText('安全起步区 · 巡逻免惊动 ' + Math.ceil(state.spawnGrace) + 's', 235, 1288);
      floorCtx.restore();
    }

    // 足迹小脚印
    for (var f2 = 0; f2 < footprints.length; f2++) {
      var fp = footprints[f2];
      if (!fp.active) continue;
      floorCtx.save();
      floorCtx.globalAlpha = (fp.life / fp.maxLife) * 0.32;
      floorCtx.translate(fp.x, fp.y);
      floorCtx.rotate(fp.angle);
      floorCtx.fillStyle = '#475569';
      floorCtx.beginPath();
      floorCtx.ellipse(0, fp.side * 5, 4, 2.3, 0, 0, Math.PI * 2);
      floorCtx.fill();
      floorCtx.restore();
    }

    // 玩家噪音圈
    if (state.mode !== 'title') {
      floorCtx.save();
      floorCtx.beginPath();
      floorCtx.arc(state.player.x, state.player.y, state.player.noiseR, 0, Math.PI * 2);
      floorCtx.strokeStyle = state.player.frantic ? 'rgba(217, 38, 38, 0.45)' : 'rgba(18, 131, 111, 0.24)';
      floorCtx.lineWidth = state.player.frantic ? 2.5 : 1.5;
      floorCtx.setLineDash([6, 5]);
      floorCtx.stroke();
      floorCtx.restore();
    }

    // 声波/提示波纹
    for (var r2 = 0; r2 < ripples.length; r2++) {
      var rp = ripples[r2];
      if (!rp.active) continue;
      floorCtx.save();
      floorCtx.globalAlpha = Math.max(0, rp.life / rp.maxLife);
      floorCtx.strokeStyle = rp.color;
      floorCtx.lineWidth = 3;
      floorCtx.beginPath();
      floorCtx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      floorCtx.stroke();
      floorCtx.restore();
    }

    // 红外监控光锥 + 巡逻手电光锥（全部画在地板层，严格处于墙体家具之下！）
    for (var cm4 = 0; cm4 < state.cameras.length; cm4++) {
      drawCameraCone(floorCtx, state.cameras[cm4]);
    }
    for (var gi3 = 0; gi3 < state.guards.length; gi3++) {
      drawGuardCone(floorCtx, state.guards[gi3]);
    }

    // ==================== LAYER 2: #game-canvas（墙体家具上层 + 实体角色 + 屏幕空间 UI） ====================
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.setTransform(s, 0, 0, s, ox, oy);

    // 独立上层墙体与实体家具画布（仅裁切绘制可见家具/墙体区域，零全屏空透明像素扫描，且完整压住地板光锥！）
    if (bakedWallCanvas) {
      for (var wv = 0; wv < MAP.walls.length; wv++) {
        var ww = MAP.walls[wv];
        if (ww.x + ww.w < visX0 || ww.x > visX1 || ww.y + ww.h < visY0 || ww.y > visY1) continue;
        var wx0 = Math.max(0, Math.floor(ww.x - 2));
        var wy0 = Math.max(0, Math.floor(ww.y - 2));
        var wx1 = Math.min(MAP.width, Math.ceil(ww.x + ww.w + 2));
        var wy1 = Math.min(MAP.height, Math.ceil(ww.y + ww.h + 2));
        ctx.drawImage(bakedWallCanvas, wx0, wy0, wx1 - wx0, wy1 - wy0, wx0, wy0, wx1 - wx0, wy1 - wy0);
      }
    }

    // 开场拉镜期间在红毯金库周围画脉冲战术瞄准框
    if (state.intro.active) {
      var pulse = 0.5 + 0.5 * Math.sin(state.intro.timer * 7);
      for (var ic = 0; ic < state.crates.length; ic++) {
        var icr = state.crates[ic];
        if (icr.tier !== 'safe') continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(217, 38, 38, ' + (0.45 + pulse * 0.45).toFixed(3) + ')';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(icr.x, icr.y, 40 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 撤离圈上层进度环与标签（清晰可见，不被光锥覆盖）
    for (var eiTop = 0; eiTop < MAP.exits.length; eiTop++) {
      var exTop = MAP.exits[eiTop];
      var exUnlocked = state.mode === 'title' ? true : (state.elapsed >= exTop.unlockAt);
      drawExitOverlay(exTop, exUnlocked, state.exitProgress[exTop.id] || 0, state.exitFloor[exTop.id] || 0);
    }

    // 新手第一步目标箱：寻找离玩家最近的未掏空箱子（优先早八课桌 c1）
    var starterGuideCrate = null;
    if (state.mode === 'playing' && !state.hasLootedAny) {
      var bestGuideDist = 1e9;
      for (var gc = 0; gc < state.crates.length; gc++) {
        var gcr = state.crates[gc];
        if (isCrateEmpty(gcr)) continue;
        var gd = Math.hypot(gcr.x - state.player.x, gcr.y - state.player.y);
        if (gd < bestGuideDist) {
          bestGuideDist = gd;
          starterGuideCrate = gcr;
        }
      }
    }

    // 战利品箱子
    for (var ci3 = 0; ci3 < state.crates.length; ci3++) {
      drawCrate(state.crates[ci3], state.crates[ci3] === state.nearCrate, state.crates[ci3] === starterGuideCrate);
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

    // 红外监控探头机身（压在墙体边缘上方）
    for (var cm5 = 0; cm5 < state.cameras.length; cm5++) {
      drawCameraBody(state.cameras[cm5]);
    }

    // 巡逻怪实体与警觉头标
    for (var gi4 = 0; gi4 < state.guards.length; gi4++) {
      drawGuardBody(state.guards[gi4]);
    }

    // 曼妙滑步残影
    for (var gh1 = 0; gh1 < ghosts.length; gh1++) {
      var gh = ghosts[gh1];
      if (!gh.active) continue;
      ctx.save();
      ctx.globalAlpha = (gh.life / gh.maxLife) * 0.45;
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(gh.x, gh.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 玩家鼠鼠
    if (state.mode !== 'title') {
      var wRatio = state.bagEval ? Math.min(1, state.bagEval.totalWeight / 5.5) : 0;
      drawRatCharacter(state.player, wRatio);
    }

    // 弹出箱子的实体物品图标！
    for (var lp2 = 0; lp2 < lootPops.length; lp2++) {
      var pop = lootPops[lp2];
      if (!pop.active) continue;
      var defPop = Data.LOOT_BY_ID[pop.itemId];
      if (!defPop) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.8);
      var ps = pop.rarity === 'red' ? 38 : 28;
      ctx.fillStyle = Data.RARITY_META[pop.rarity].bg;
      ctx.strokeStyle = Data.RARITY_META[pop.rarity].border;
      ctx.lineWidth = 2.5;
      Icons.roundRectPath(ctx, pop.x - ps * 0.55, pop.y - ps * 0.55, ps * 1.1, ps * 1.1, 6);
      ctx.fill();
      ctx.stroke();
      Icons.drawItemIcon(ctx, defPop.icon, pop.x, pop.y, ps * 0.9);
      ctx.restore();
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

    // 3. 屏幕空间指引、小地图、2s 开场印章与浮动推满狂奔摇杆
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (state.mode === 'playing' && !state.intro.active) {
      drawMinimap();
      for (var ei2 = 0; ei2 < MAP.exits.length; ei2++) {
        var ex2 = MAP.exits[ei2];
        var unlocked2 = state.elapsed >= ex2.unlockAt;
        if (!ex2.highRisk) {
          var safeLbl = unlocked2
            ? (state.hasLootedAny ? '保底撤离' : '保底门')
            : ('保底门 ' + Math.max(1, Math.ceil(ex2.unlockAt - state.elapsed)) + 's');
          drawEdgeIndicator(ex2.x, ex2.y, safeLbl, unlocked2 ? '#12836f' : '#64748b', unlocked2 && state.hasLootedAny);
        } else if (unlocked2) {
          drawEdgeIndicator(ex2.x, ex2.y, '加码×' + ex2.mult, '#d92626', false);
        }
      }
      for (var s1 = 0; s1 < state.crates.length; s1++) {
        var sc2 = state.crates[s1];
        if (sc2.tier === 'safe' && !isCrateEmpty(sc2)) {
          drawEdgeIndicator(sc2.x, sc2.y, '大红柜', '#d97706', false);
        }
      }
    }

    if (state.mode === 'playing' && state.intro.active) {
      drawIntroOverlay();
    }

    // 清晰可见双环虚拟摇杆（触摸/窄屏常驻静置双环底座 + 拖动实时高亮内圈静步/外圈狂奔）
    if (state.mode === 'playing' && !state.intro.active) {
      var showActiveJoy = joy.active && (joy.maxTravel > 4 || (performance.now() - joy.downMs) > 90);
      if (showActiveJoy) {
        var isSprinting = joy.sprint && state.player.stamina > 2;
        var outerR = isSprinting ? (JOY_MAX_R + 5) : JOY_MAX_R;
        var innerR = JOY_MAX_R * JOY_SPRINT_ON;
        ctx.save();
        // 外环：狂奔区
        ctx.fillStyle = isSprinting ? 'rgba(254, 226, 226, 0.56)' : 'rgba(245, 239, 224, 0.50)';
        ctx.strokeStyle = isSprinting ? '#d92626' : 'rgba(217, 119, 6, 0.72)';
        ctx.lineWidth = isSprinting ? 3.5 : 2.2;
        ctx.beginPath();
        ctx.arc(joy.ox, joy.oy, outerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 内环：静步微操区（双环视觉清晰区分）
        ctx.fillStyle = isSprinting ? 'rgba(254, 243, 199, 0.30)' : 'rgba(204, 251, 241, 0.42)';
        ctx.strokeStyle = isSprinting ? 'rgba(217, 119, 6, 0.72)' : '#12836f';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(joy.ox, joy.oy, innerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        // 推满狂奔高亮外弧
        if (isSprinting) {
          var stickAng = Math.atan2(joy.cy - joy.oy, joy.cx - joy.ox);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(joy.ox, joy.oy, outerR + 3, stickAng - 0.85, stickAng + 0.85);
          ctx.stroke();
        }

        // 方向连接杆
        ctx.strokeStyle = isSprinting ? 'rgba(217, 38, 38, 0.55)' : 'rgba(18, 131, 111, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(joy.ox, joy.oy);
        ctx.lineTo(joy.cx, joy.cy);
        ctx.stroke();

        // 摇杆圆钮
        ctx.fillStyle = isSprinting ? '#d92626' : '#12836f';
        ctx.beginPath();
        ctx.arc(joy.cx, joy.cy, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1b2432';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 姿态指示标签
        var tagLabel = isSprinting ? '外圈狂奔!' : (joy.sprint ? '耐力不足' : '内圈静步');
        var tagBg = isSprinting ? '#d92626' : (joy.sprint ? '#d97706' : '#12836f');
        ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        var tagW = ctx.measureText(tagLabel).width + 12;
        Icons.roundRectPath(ctx, joy.ox - tagW * 0.5, joy.oy - outerR - 24, tagW, 18, 4);
        ctx.fillStyle = tagBg;
        ctx.fill();
        ctx.strokeStyle = '#1b2432';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagLabel, joy.ox, joy.oy - outerR - 15);
        ctx.restore();
      } else if (state.isTouchDevice || view.cssW <= 640) {
        // 移动端常驻半透明双环摇杆提示位（拖动屏幕任意处即刻吸附响应）
        var rx0 = 76;
        var ry0 = view.cssH - 216;
        var rOut = 44;
        var rIn = Math.round(rOut * JOY_SPRINT_ON);
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = 'rgba(245, 239, 224, 0.45)';
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx0, ry0, rOut, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#12836f';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(rx0, ry0, rIn, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(18, 131, 111, 0.78)';
        ctx.strokeStyle = '#1b2432';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx0, ry0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1b2432';
        ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('静步/狂奔', rx0, ry0 + rOut + 12);
        ctx.restore();
      }
    }

    if (state.redFlash > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(217, 38, 38, ' + (state.redFlash * 0.72).toFixed(3) + ')';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, view.cssW - 14, view.cssH - 14);
      ctx.restore();
    }
    if (state.hurtFlash > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, ' + (state.hurtFlash * 0.24).toFixed(3) + ')';
      ctx.fillRect(0, 0, view.cssW, view.cssH);
      ctx.restore();
    }
  }

  // ==================== 极简大厅、难度选择与整备升级 UI ====================
  function hasAffordableUpgrade() {
    for (var i = 0; i < Data.UPGRADES.length; i++) {
      var up = Data.UPGRADES[i];
      var next = up.levels[(profile.upgrades[up.id] || 0) + 1];
      if (next && profile.cash >= next.cost) return true;
    }
    return false;
  }

  function renderTitleUi() {
    elTitleWallet.textContent = '资产 ¥' + profile.cash;
    elHideoutWallet.textContent = '资产 ¥' + profile.cash;

    var unlocked = 0;
    for (var c = 0; c < Data.LOOT_ITEMS.length; c++) {
      if (profile.codex[Data.LOOT_ITEMS[c].id]) unlocked++;
    }
    elCodexCnt.textContent = unlocked + '/' + Data.LOOT_ITEMS.length;

    if (hasAffordableUpgrade()) elBadgeUpgrade.classList.remove('is-hidden');
    else elBadgeUpgrade.classList.add('is-hidden');

    var bagL = Data.UPGRADES[0].levels[profile.upgrades.bag].label.split(' ')[0];
    var safeL = Data.UPGRADES[1].levels[profile.upgrades.safe].label.split(' ')[0];
    var shoeL = Data.UPGRADES[2].levels[profile.upgrades.shoes].label;
    elEquipSummary.textContent = '整备：' + bagL + '包 · ' + safeL + '安全箱 · ' + shoeL;

    elDiffPicker.innerHTML = '';
    for (var i = 0; i < Data.DIFFICULTIES.length; i++) {
      (function (idx, d) {
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'diff-card' + (profile.diffIdx === idx ? ' is-active' : '');
        card.innerHTML = '<strong>' + d.name + '</strong><span>' + d.tag + '</span>';
        card.addEventListener('click', function () {
          Audio.unlock();
          Audio.playUiClick();
          profile.diffIdx = idx;
          saveProfile();
          initRaid(idx);
          renderTitleUi();
        });
        elDiffPicker.appendChild(card);
      })(i, Data.DIFFICULTIES[i]);
    }
  }

  function updateHideoutScrollCue() {
    if (!elHideoutScrollCue || !elHideoutBody) return;
    if (overlayHideout.classList.contains('is-hidden')) {
      elHideoutScrollCue.classList.add('is-hidden');
      return;
    }
    var remaining = elHideoutBody.scrollHeight - elHideoutBody.clientHeight - elHideoutBody.scrollTop;
    if (remaining > 6) {
      elHideoutScrollCue.classList.remove('is-hidden');
    } else {
      elHideoutScrollCue.classList.add('is-hidden');
    }
  }

  function getUpgradeSvg(id) {
    if (id === 'bag') {
      return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="3" y="5" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 5V3.5A1.5 1.5 0 0 1 8.5 2h3A1.5 1.5 0 0 1 13 3.5V5M3 10h14M10 5v12" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    }
    if (id === 'safe') {
      return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="10" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 7V5.5M10 14.5V13M7 10H5.5M14.5 10H13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
    }
    if (id === 'shoes') {
      return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 14h14v2H3zM4 14l2-7 3 2 2-1 4 3 1 3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
    }
    if (id === 'glove') {
      return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M6 16v-5L4.5 9a1.2 1.2 0 0 1 2-1.2L7 9V5.5a1 1 0 0 1 2 0V8h.5V4.5a1 1 0 0 1 2 0V8h.5V5.5a1 1 0 0 1 2 0V11c0 2.8-1.8 5-4.5 5H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    }
    return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 11h12a5 5 0 0 1-10 0h-2zM7 8c0-1.5 1-2 1-3.5M11 8c0-1.5 1-2 1-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function renderHideoutBody() {
    elHideoutWallet.textContent = '资产 ¥' + profile.cash;
    elHideoutBody.innerHTML = '';
    tabUpgrades.className = 'tab-btn' + (state.hideoutTab === 'upgrades' ? ' is-active' : '');
    tabCodex.className = 'tab-btn' + (state.hideoutTab === 'codex' ? ' is-active' : '');
    elHideoutTitle.textContent = state.hideoutTab === 'upgrades' ? '装备整备升级' : '大红与热梗图鉴';

    if (state.hideoutTab === 'upgrades') {
      for (var i = 0; i < Data.UPGRADES.length; i++) {
        (function (up) {
          var lv = profile.upgrades[up.id] || 0;
          var maxLv = up.levels.length - 1;
          var cur = up.levels[lv];
          var next = up.levels[lv + 1];
          var row = document.createElement('div');
          row.className = 'upgrade-row';

          var lvTag = '<span class="lv-tag' + (!next ? ' is-max' : '') + '">Lv.' + lv + '/' + maxLv + '</span>';
          var bar = '<div class="lv-bar" aria-hidden="true">';
          for (var p = 0; p < maxLv; p++) {
            bar += '<i class="lv-seg' + (p < lv ? ' is-on' : '') + '"></i>';
          }
          bar += '</div>';

          var left = document.createElement('div');
          left.className = 'upgrade-left';
          var ico = document.createElement('div');
          ico.className = 'upgrade-ico';
          ico.innerHTML = getUpgradeSvg(up.id);
          left.appendChild(ico);

          var meta = document.createElement('div');
          meta.className = 'upgrade-meta';
          meta.innerHTML = '<strong>' + up.name + lvTag + '</strong><span>当前：' + cur.label + (next ? (' → ' + next.label) : '（已满级）') + '</span>' + bar;
          left.appendChild(meta);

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
              Audio.playUpgrade();
              profile.cash -= next.cost;
              profile.upgrades[up.id] = lv + 1;
              saveProfile();
              renderHideoutBody();
              renderTitleUi();
              showToast(up.name + ' 升级为 ' + next.label + '！', 1.8);
            });
          }
          row.appendChild(left);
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
        cm.innerHTML = '<strong>' + it.shortName + (owned ? '<span class="codex-owned-tag">已藏</span>' : '') + '</strong><span>' + rm.label + ' · ¥' + it.value + '</span>';
        card.appendChild(cm);
        grid.appendChild(card);
      }
      var stat = document.createElement('div');
      stat.className = 'section-mini-title';
      stat.textContent = '已成功带出：' + unlockedCnt + ' / ' + Data.LOOT_ITEMS.length;
      elHideoutBody.appendChild(stat);
      elHideoutBody.appendChild(grid);
    }
    updateHideoutScrollCue();
  }

  function openHideout(tab) {
    state.hideoutTab = tab || 'upgrades';
    overlayResult.classList.add('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'true');
    overlayTitle.classList.add('is-hidden');
    overlayTitle.setAttribute('aria-hidden', 'true');
    overlayHideout.classList.remove('is-hidden');
    overlayHideout.setAttribute('aria-hidden', 'false');
    elHideoutBody.scrollTop = 0;
    renderHideoutBody();
  }

  function backToTitle() {
    clearInputs();
    if (bagUI.isOpen()) bagUI.close();
    Audio.stopMusic();
    state.mode = 'title';
    state.intro.active = false;
    state.intro.curZoomMult = 1.0;
    initRaid(profile.diffIdx);
    hudTop.classList.add('is-hidden');
    if (hudGuide) hudGuide.classList.add('is-hidden');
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
    initRaid(profile.diffIdx);
    state.mode = 'playing';
    // 开局镜头立刻居中锁定玩家出生点（零 2 秒北端失联等待，玩家帧1即可看清自己与前方箱子！）
    state.intro.active = false;
    state.intro.timer = 0;
    state.intro.curZoomMult = 1.0;
    var spawnCam = clampCameraToMap(state.player.x, state.player.y);
    state.camX = spawnCam.x;
    state.camY = spawnCam.y;
    overlayTitle.classList.add('is-hidden');
    overlayTitle.setAttribute('aria-hidden', 'true');
    overlayPause.classList.add('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'true');
    overlayResult.classList.add('is-hidden');
    overlayResult.setAttribute('aria-hidden', 'true');
    overlayHideout.classList.add('is-hidden');
    overlayHideout.setAttribute('aria-hidden', 'true');
    hudTop.classList.remove('is-hidden');
    if (hudGuide) hudGuide.classList.remove('is-hidden');
    hudBottom.classList.remove('is-hidden');
    hudCache.guideStep = -1;
    updatePlayingHud();
    Audio.startMusic(false);
    showToast('先搜刮前方早八课桌，再沿绿色箭头撤离！', 2.4);
    renderWorld();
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
    state.uiCloseLock = 0.28;
    overlayPause.classList.add('is-hidden');
    overlayPause.setAttribute('aria-hidden', 'true');
    Audio.startMusic(false);
    startLoop();
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    var bufW = Math.round(cssW * dpr);
    var bufH = Math.round(cssH * dpr);
    if (floorCanvas.width !== bufW || floorCanvas.height !== bufH) {
      floorCanvas.width = bufW;
      floorCanvas.height = bufH;
    }
    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.camScale = Math.max(0.78, Math.min(1.18, Math.min(cssW / 440, cssH / 620)));
    if (state.intro.active) {
      state.intro.startZoomMult = computeIntroStartZoom();
    } else if (state.mode !== 'title') {
      var cc = clampCameraToMap(state.player.x, state.player.y);
      state.camX = cc.x;
      state.camY = cc.y;
    }
    renderWorld();
    if (bagUI.isOpen()) bagUI.renderAll();
    updateHideoutScrollCue();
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
    if (state.mode === 'playing' || state.mode === 'looting') pauseGame();
  }

  function onForegroundResume() {
    if (!state.bgPaused || document.hidden) return;
    state.bgPaused = false;
    Audio.resume();
    startLoop();
  }

  // 交互开箱通用入口（按 E / 点箱子 / 点 HUD 包均可即时开箱，不重roll）
  function interactNearCrate() {
    if (state.mode !== 'playing' || !state.nearCrate) return false;
    var cr = state.nearCrate;
    ensureCrateLoot(cr);
    if (cr.loot.length === 0) {
      showToast('这个箱子已经掏空啦！', 1.3);
      return false;
    }
    if (countRevealed(cr) === 0 && cr.loot.length > 0) {
      cr.loot[0].revealed = true;
      cr.revealedCount = countRevealed(cr);
      var firstDef = Data.LOOT_BY_ID[cr.loot[0].itemId];
      if (firstDef) Audio.playLootReveal(firstDef.rarity);
    }
    openBagOverlay(cr);
    return true;
  }

  // 输入：双环摇杆拖动移动（内圈静步/外圈狂奔）+ 轻点滑铲/点箱交互 + 完整桌面键鼠 + 350ms 关窗防穿透锁
  canvas.addEventListener('pointerdown', function (e) {
    if (state.mode !== 'playing' || state.uiCloseLock > 0) return;
    if (e.pointerType === 'touch') state.isTouchDevice = true;
    Audio.unlock();
    var lx = e.clientX - view.left;
    var ly = e.clientY - view.top;
    if (!joy.active) {
      joy.active = true;
      joy.pointerId = e.pointerId;
      joy.ox = lx;
      joy.oy = ly;
      joy.cx = lx;
      joy.cy = ly;
      joy.dx = 0;
      joy.dy = 0;
      joy.ratio = 0;
      joy.sprint = false;
      joy.downMs = performance.now();
      joy.maxTravel = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    } else if (!auxTap.active && e.pointerId !== joy.pointerId) {
      auxTap.active = true;
      auxTap.pointerId = e.pointerId;
      auxTap.ox = lx;
      auxTap.oy = ly;
      auxTap.downMs = performance.now();
      auxTap.maxTravel = 0;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (state.uiCloseLock > 0) return;
    if (joy.active && e.pointerId === joy.pointerId) {
      var rawDx = (e.clientX - view.left) - joy.ox;
      var rawDy = (e.clientY - view.top) - joy.oy;
      var d = Math.hypot(rawDx, rawDy);
      if (d > joy.maxTravel) joy.maxTravel = d;
      var clampedD = Math.min(d, JOY_MAX_R);
      var cxOff = d > 0.001 ? (rawDx / d) * clampedD : 0;
      var cyOff = d > 0.001 ? (rawDy / d) * clampedD : 0;
      joy.cx = joy.ox + cxOff;
      joy.cy = joy.oy + cyOff;
      joy.ratio = Math.min(1, d / JOY_MAX_R);

      if (!joy.sprint && joy.ratio >= JOY_SPRINT_ON) {
        joy.sprint = true;
      } else if (joy.sprint && joy.ratio < JOY_SPRINT_OFF) {
        joy.sprint = false;
      }

      if (d > 5) {
        joy.dx = (rawDx / d) * joy.ratio;
        joy.dy = (rawDy / d) * joy.ratio;
      } else {
        joy.dx = 0;
        joy.dy = 0;
      }
    } else if (auxTap.active && e.pointerId === auxTap.pointerId) {
      var ad = Math.hypot((e.clientX - view.left) - auxTap.ox, (e.clientY - view.top) - auxTap.oy);
      if (ad > auxTap.maxTravel) auxTap.maxTravel = ad;
    }
  });

  function endJoy(e, isCancel) {
    if (joy.active && e.pointerId === joy.pointerId) {
      var heldMs = performance.now() - joy.downMs;
      var wasQuickTap = !isCancel && heldMs < TAP_MAX_MS && joy.maxTravel < TAP_MAX_DIST;
      var tapLx = joy.ox;
      var tapLy = joy.oy;

      joy.active = false;
      joy.pointerId = -1;
      joy.dx = 0;
      joy.dy = 0;
      joy.ratio = 0;
      joy.sprint = false;
      joy.maxTravel = 0;

      if (wasQuickTap && state.mode === 'playing' && state.uiCloseLock <= 0) {
        var activeScale = view.camScale * (state.intro.active ? state.intro.curZoomMult : 1.0);
        var tapWx = state.camX + (tapLx - view.cssW * 0.5) / activeScale;
        var tapWy = state.camY + (tapLy - view.cssH * 0.5) / activeScale;
        // 直接点到身旁的箱子 = 打开箱子，而非滑铲撞墙
        if (state.nearCrate && !isCrateEmpty(state.nearCrate) && Math.hypot(tapWx - state.nearCrate.x, tapWy - state.nearCrate.y) <= 44) {
          interactNearCrate();
          return;
        }
        triggerActiveDash(tapWx, tapWy);
      }
      return;
    }
    if (auxTap.active && e.pointerId === auxTap.pointerId) {
      var auxHeld = performance.now() - auxTap.downMs;
      var wasAuxTap = !isCancel && auxHeld < TAP_MAX_MS && auxTap.maxTravel < TAP_MAX_DIST;
      auxTap.active = false;
      auxTap.pointerId = -1;
      auxTap.maxTravel = 0;
      if (wasAuxTap && state.mode === 'playing' && state.uiCloseLock <= 0) {
        triggerActiveDash();
      }
    }
  }
  canvas.addEventListener('pointerup', function (e) { endJoy(e, false); });
  canvas.addEventListener('pointercancel', function (e) { endJoy(e, true); });

  btnBait.addEventListener('click', function (ev) {
    ev.stopPropagation();
    throwBait();
  });
  btnBag.addEventListener('click', function (ev) {
    ev.stopPropagation();
    Audio.unlock();
    Audio.playUiClick();
    if (state.nearCrate && !isCrateEmpty(state.nearCrate)) {
      interactNearCrate();
    } else {
      openBagOverlay(null);
    }
  });

  function toggleMute() {
    var m = Audio.setMuted(!Audio.isMuted());
    btnTitleMute.textContent = m ? '静' : '声';
    btnPauseMute.textContent = m ? '音效：关' : '音效：开';
  }
  btnTitleMute.addEventListener('click', toggleMute);
  btnPauseMute.addEventListener('click', toggleMute);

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
  document.getElementById('btn-close-hideout').addEventListener('click', function () {
    Audio.playUiClick();
    backToTitle();
  });
  tabUpgrades.addEventListener('click', function () {
    Audio.playUiClick();
    state.hideoutTab = 'upgrades';
    elHideoutBody.scrollTop = 0;
    renderHideoutBody();
  });
  tabCodex.addEventListener('click', function () {
    Audio.playUiClick();
    state.hideoutTab = 'codex';
    elHideoutBody.scrollTop = 0;
    renderHideoutBody();
  });
  elHideoutBody.addEventListener('scroll', updateHideoutScrollCue, { passive: true });

  function normalizeKeyCode(e) {
    if (e.code) return e.code;
    var k = e.key || '';
    if (k === 'w' || k === 'W') return 'KeyW';
    if (k === 's' || k === 'S') return 'KeyS';
    if (k === 'a' || k === 'A') return 'KeyA';
    if (k === 'd' || k === 'D') return 'KeyD';
    if (k === 'e' || k === 'E') return 'KeyE';
    if (k === 'q' || k === 'Q') return 'KeyQ';
    if (k === 'f' || k === 'F') return 'KeyF';
    if (k === 'r' || k === 'R') return 'KeyR';
    if (k === 'b' || k === 'B') return 'KeyB';
    if (k === ' ') return 'Space';
    if (k === 'Shift') return 'ShiftLeft';
    return k;
  }

  window.addEventListener('keydown', function (e) {
    var code = normalizeKeyCode(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(code) >= 0) {
      e.preventDefault();
    }
    var wasDown = !!keys[code];
    keys[code] = true;

    if (code === 'Space' && !wasDown) {
      if (state.mode === 'title') {
        startRaid();
      } else if (state.mode === 'playing' && state.uiCloseLock <= 0) {
        var nearReady = state.nearCrate && !isCrateEmpty(state.nearCrate) && !state.anyChasing && Math.hypot(state.player.vx, state.player.vy) < 48;
        if (nearReady) interactNearCrate();
        else triggerActiveDash();
      } else if (state.mode === 'looting') {
        bagUI.close();
      }
    } else if ((code === 'KeyQ' || code === 'KeyF') && !wasDown) {
      if (state.mode === 'playing') throwBait();
      else if (state.mode === 'looting') bagUI.lockSelectedToSafe();
    } else if ((code === 'KeyB' || code === 'Tab') && !wasDown) {
      if (state.mode === 'playing') {
        e.preventDefault();
        if (state.nearCrate && !isCrateEmpty(state.nearCrate)) interactNearCrate();
        else openBagOverlay(null);
      } else if (state.mode === 'looting') {
        e.preventDefault();
        bagUI.close();
      }
    } else if (code === 'KeyE' && !wasDown) {
      if (state.mode === 'playing' && state.uiCloseLock <= 0) {
        if (!interactNearCrate()) openBagOverlay(null);
      } else if (state.mode === 'looting') {
        bagUI.close();
      }
    } else if (code === 'KeyR' && !wasDown) {
      if (state.mode === 'looting') bagUI.rotateSelected();
    } else if (code === 'Escape' && !wasDown) {
      if (state.mode === 'looting') bagUI.close();
      else if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    }
  });

  window.addEventListener('keyup', function (e) {
    var code = normalizeKeyCode(e);
    keys[code] = false;
    if (e.key === 'Shift') {
      keys.ShiftLeft = false;
      keys.ShiftRight = false;
    }
  });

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

  bakePaperAndScene();
  initRaid(profile.diffIdx);
  renderTitleUi();
  resize();
  startLoop();
})();

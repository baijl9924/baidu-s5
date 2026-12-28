(function () {
  'use strict';

  var Storage = window.KukuStorage;

  // --- Core Kinematic Constants (Locked to Master Spec + R2 Mandates) ---
  var SHAFT_W = 420;
  var H_REF = 740;
  var WALL_PAD = 14;
  var G = 1520;
  var PONY_R = 22;

  var CANCEL_DEADZONE_PX = 14;
  var PULL_OVERLOAD_START_PX = 102; // Exact top 15% of 120px full pull -> 102..120px red overload zone
  var PULL_OVERLOAD_NEEDLE_PX = 86; // With "金针引线" patch, overload red zone opens earlier at 86px!
  var PULL_MAX_PX = 120;
  var OVERLOAD_TIMEOUT_S = 3.20;
  var PANT_LOCK_S = 0.30;

  var HOVER_BRAKE_S = 0.075;
  var HITSTOP_S = 0.050;
  var HITSTOP_GRAZE_S = 0.028;
  var AIM_SQUASH_BASE_S = 0.360;
  var AIM_SQUASH_GRAZE_S = 0.250;
  var AIM_SQUASH_NEEDLE_S = 0.420;
  var AIM_SQUASH_GUIDE_S = 0.480; // First-bullseye gentle 0.48s slow-mo steering micro-guide!
  var AIM_SLOW_SCALE = 0.18;
  var ONBOARD_SLOW_SCALE = 0.42;
  var AIM_MAX_ANGLE = 34 * Math.PI / 180;
  var BULL_MAGNET_PX = 14;
  var RESUME_GRACE_S = 0.80;
  var MODAL_CLICK_LOCK_MS = 350;
  var PATCH_AUTO_LOCK_MS = 180;
  var PATCH_MANUAL_LOCK_MS = 120;
  var PATCH_POST_MODAL_LOCK_MS = 90;
  var CANVAS_POST_MODAL_LOCK_MS = 280;
  var TIDE_AIM_SLOW_FACTOR = 0.20;
  var HOT_NEEDLE_WINDOW_S = 3.0;
  var ORDER_REVEAL_S = 1.8;
  var CARNIVAL_BANNER_S = 2.2;
  var OVERLOAD_GUIDE_S = 2.0;

  var V_DOWN = 1280;
  var V_SLAM = 1040;
  var V_GRAZE_SLAM = 880;
  var V_EARLY_MISS_SLAM = 640;
  var V_GROUND_VY_CAP = 835;
  var V_AIM = 1140;
  var V_AIM_GRAZE = 960;
  var V_BOX = 980;
  var V_STEAM = 1185;
  var V_CAP = 1185;

  var MULTIPLIERS = [1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12];
  var TWO_PI = Math.PI * 2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // --- DOM References (Exact Standardized Hooks) ---
  var stageEl = document.getElementById('stage');
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false });

  var hudFloorEl = document.getElementById('hud-floor');
  var hudScoreEl = document.getElementById('hud-score');
  var hudComboEl = document.getElementById('hud-combo');
  var hudCushionsEl = document.getElementById('hud-cushions');
  var hudTideEl = document.getElementById('hud-tide');
  var btnPatchReady = document.getElementById('btn-patch-ready');
  var hudOrderEl = document.getElementById('hud-order');
  var hudOrderSealEl = document.getElementById('hud-order-seal');
  var hudOrderTextEl = document.getElementById('hud-order-text');
  var hudOrderProgEl = document.getElementById('hud-order-prog');
  var hudOrderRewardEl = document.getElementById('hud-order-reward');
  var btnMute = document.getElementById('btn-mute');
  var btnPause = document.getElementById('btn-pause');

  var overlayTitle = document.getElementById('overlay-title');
  var btnStart = document.getElementById('btn-start');
  var btnModeNormal = document.getElementById('btn-mode-normal');
  var btnModeDaily = document.getElementById('btn-mode-daily');
  var titleDailyMetaEl = document.getElementById('title-daily-meta');
  var titleSkinNameEl = document.getElementById('title-skin-name');
  var titleSkinSwatchesEl = document.getElementById('title-skin-swatches');
  var titleProgTextEl = document.getElementById('title-prog-text');
  var titleProgFillEl = document.getElementById('title-prog-fill');

  var overlayPause = document.getElementById('overlay-pause');
  var pauseCurFloorEl = document.getElementById('pause-cur-floor');
  var pausePeakFloorEl = document.getElementById('pause-peak-floor');
  var pauseScoreEl = document.getElementById('pause-score');
  var pauseCushionsEl = document.getElementById('pause-cushions');
  var btnResume = document.getElementById('btn-resume');
  var btnRestartPause = document.getElementById('btn-restart-pause');
  var btnMutePause = document.getElementById('btn-mute-pause');

  var overlayPatch = document.getElementById('overlay-patch');
  var patchMilestoneText = document.getElementById('patch-milestone-text');
  var patchLockHint = document.getElementById('patch-lock-hint');
  var patchCards = overlayPatch.querySelectorAll('.patch-card');

  var overlayResult = document.getElementById('overlay-result');
  var resultCodeEl = document.getElementById('result-code');
  var resultHeadingEl = document.getElementById('result-heading');
  var resultStampLabelEl = document.getElementById('result-stamp-label');
  var resultStampSubEl = document.getElementById('result-stamp-sub');
  var resFloorEl = document.getElementById('res-floor');
  var resScoreEl = document.getElementById('res-score');
  var resBestLabelEl = document.getElementById('res-best-label');
  var resBestEl = document.getElementById('res-best');
  var resChainEl = document.getElementById('res-chain');
  var resultMedalsEl = document.getElementById('result-medals');
  var resultRecapEl = document.getElementById('result-recap');
  var resultHookEl = document.getElementById('result-hook');
  var resultSkinNameEl = document.getElementById('result-skin-name');
  var resultSkinSwatchesEl = document.getElementById('result-skin-swatches');
  var btnRestart = document.getElementById('btn-restart');
  var btnSwitchMode = document.getElementById('btn-switch-mode');

  var hoopCanvas = document.getElementById('hoop-canvas');
  var hoopCtx = hoopCanvas.getContext('2d');

  // --- Profile & Subsystems ---
  var profile = Storage.loadProfile();
  var audio = new window.KukuAudio({ muted: profile.muted });
  var textures = new window.KukuTextures();
  var pony = new window.KukuPony();
  var hoopPony = new window.KukuPony();
  var level = new window.KukuLevel();

  function applyActiveSkin(skinId) {
    var skin = Storage.getSkinById(skinId);
    profile.activeSkin = skin.id;
    pony.setSkin(skin);
    hoopPony.setSkin(skin);
    textures.refreshRightShelf(Storage.FELT_SKINS, profile.unlockedSkins, profile.activeSkin);
    if (titleSkinNameEl) titleSkinNameEl.textContent = skin.name;
    if (resultSkinNameEl) resultSkinNameEl.textContent = '毛毡：' + skin.name;
  }

  // --- Cached Viewport Metrics (Zero per-frame layout reflow!) ---
  var view = {
    cssW: 390,
    cssH: 844,
    dpr: 1,
    scale: 1,
    shaftOffsetX: 0,
    viewLogH: 740,
    rectLeft: 0,
    rectTop: 0,
    scoreHudX: 112,
    scoreHudY: 26
  };

  function resizeStage() {
    var rect = stageEl.getBoundingClientRect();
    var cssW = Math.max(1, rect.width || window.innerWidth || 390);
    var cssH = Math.max(1, rect.height || window.innerHeight || 740);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));

    var scale = Math.min(cssW / SHAFT_W, cssH / H_REF);
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.scale = scale;
    view.shaftOffsetX = (cssW - SHAFT_W * scale) * 0.5;
    view.viewLogH = cssH / scale;
    view.rectLeft = rect.left || 0;
    view.rectTop = rect.top || 0;

    // Cache #hud-score center for gold-coin banking arcs (ZERO per-frame reflow!)
    if (hudScoreEl) {
      var sRect = hudScoreEl.getBoundingClientRect();
      if (sRect.width > 0) {
        view.scoreHudX = (sRect.left - view.rectLeft) + sRect.width * 0.5;
        view.scoreHudY = (sRect.top - view.rectTop) + sRect.height * 0.5;
      }
    }

    var hoopCss = Math.round(hoopCanvas.clientWidth || 106);
    if (hoopCss > 0) {
      hoopCanvas.width = Math.round(hoopCss * dpr);
      hoopCanvas.height = Math.round(hoopCss * dpr);
    }
  }

  // --- Zero-GC Object Pools ---
  var PARTICLE_MAX = 160;
  var particles = new Array(PARTICLE_MAX);
  for (var pi = 0; pi < PARTICLE_MAX; pi++) {
    particles[pi] = {
      active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0,
      size: 4, rot: 0, vrot: 0, life: 0, maxLife: 1, color: '#FAF0DC'
    };
  }

  var POPUP_MAX = 24;
  var popups = new Array(POPUP_MAX);
  for (var ui = 0; ui < POPUP_MAX; ui++) {
    popups[ui] = {
      active: false, x: 0, y: 0, vy: -48, text: '', color: '#FAF0DC',
      life: 0, maxLife: 0.9, scale: 1
    };
  }

  var RING_MAX = 16;
  var rings = new Array(RING_MAX);
  for (var ri = 0; ri < RING_MAX; ri++) {
    rings[ri] = {
      active: false, x: 0, y: 0, r: 8, maxR: 80, life: 0, maxLife: 0.35, color: '#FFD166', lineW: 3
    };
  }

  // Mute-friendly comic speech mini-bubbles (呜啵~, 啾!, 咔嚓!, 叮!)
  var BUBBLE_MAX = 8;
  var bubbles = new Array(BUBBLE_MAX);
  for (var bi = 0; bi < BUBBLE_MAX; bi++) {
    bubbles[bi] = {
      active: false, x: 0, y: 0, vx: 0, vy: -26, text: '', bg: '#FFF9EE', fg: '#241612',
      life: 0, maxLife: 0.72
    };
  }

  // Screen-space gold coin sparks flying from pony to #hud-score on soft-land bank!
  var COIN_MAX = 18;
  var bankCoins = new Array(COIN_MAX);
  for (var ci = 0; ci < COIN_MAX; ci++) {
    bankCoins[ci] = {
      active: false, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0,
      t: 0, dur: 0.45, delay: 0, size: 5.5
    };
  }

  // Altitude atelier floating sunlit/gilded dust motes (Zero-GC fixed pool)
  var DUST_MAX = 12;
  var dustMotes = new Array(DUST_MAX);
  for (var di = 0; di < DUST_MAX; di++) {
    dustMotes[di] = {
      x: WALL_PAD + 14 + ((di * 73) % (SHAFT_W - WALL_PAD * 2 - 28)),
      yFrac: (di / DUST_MAX),
      r: 1.4 + (di % 3) * 0.7,
      vx: ((di % 2 === 0) ? 1 : -1) * (5 + (di % 4) * 2.4),
      vy: -(6 + (di % 5) * 2.1),
      phase: di * 0.9
    };
  }

  // 3-Smile Frenzy "Golden Backstitch" red-heart anchor trail (Zero-GC ring buffer)
  var FRENZY_ANCHOR_MAX = 6;
  var frenzyAnchors = new Array(FRENZY_ANCHOR_MAX);
  for (var fi = 0; fi < FRENZY_ANCHOR_MAX; fi++) {
    frenzyAnchors[fi] = { x: 0, y: 0, floor: 0 };
  }
  var frenzyAnchorCount = 0;
  var frenzyTrailFade = 0;
  var frenzyThreadPhase = 0;

  function pushFrenzyAnchor(x, y, floor) {
    if (frenzyAnchorCount < FRENZY_ANCHOR_MAX) {
      frenzyAnchors[frenzyAnchorCount].x = x;
      frenzyAnchors[frenzyAnchorCount].y = y;
      frenzyAnchors[frenzyAnchorCount].floor = floor;
      frenzyAnchorCount += 1;
    } else {
      for (var i = 0; i < FRENZY_ANCHOR_MAX - 1; i++) {
        frenzyAnchors[i].x = frenzyAnchors[i + 1].x;
        frenzyAnchors[i].y = frenzyAnchors[i + 1].y;
        frenzyAnchors[i].floor = frenzyAnchors[i + 1].floor;
      }
      frenzyAnchors[FRENZY_ANCHOR_MAX - 1].x = x;
      frenzyAnchors[FRENZY_ANCHOR_MAX - 1].y = y;
      frenzyAnchors[FRENZY_ANCHOR_MAX - 1].floor = floor;
    }
    frenzyTrailFade = 0;
  }

  function clearFrenzyAnchors(softFade) {
    if (softFade && frenzyAnchorCount >= 2) {
      frenzyTrailFade = 0.45;
    } else {
      frenzyAnchorCount = 0;
      frenzyTrailFade = 0;
    }
  }

  function clearPools() {
    for (var i = 0; i < PARTICLE_MAX; i++) particles[i].active = false;
    for (var j = 0; j < POPUP_MAX; j++) popups[j].active = false;
    for (var k = 0; k < RING_MAX; k++) rings[k].active = false;
    for (var b = 0; b < BUBBLE_MAX; b++) bubbles[b].active = false;
    for (var c = 0; c < COIN_MAX; c++) bankCoins[c].active = false;
    clearFrenzyAnchors(false);
  }

  // Zero-GC scratch slots for unified post-clamp popup + comic bubble anti-overlap pass
  var LABEL_MAX = POPUP_MAX + BUBBLE_MAX;
  var labelSlots = new Array(LABEL_MAX);
  for (var li = 0; li < LABEL_MAX; li++) {
    labelSlots[li] = {
      isBubble: false, item: null, x: 0, drawY: 0, alpha: 1, halfW: 40
    };
  }

  // Place comic micro-bubbles strictly upper-right (away from lower-left hip multiplier tag & face!)
  function lateralBubbleX(cx) {
    if (cx > SHAFT_W - 102) {
      return clamp(cx - 58, 52, SHAFT_W - 52);
    }
    return clamp(cx + 58, 52, SHAFT_W - 52);
  }

  function spawnParticle(kind, x, y, vx, vy, size, life, color) {
    for (var i = 0; i < PARTICLE_MAX; i++) {
      var p = particles[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind; // 0: circle/cotton, 1: shard/cardboard, 2: ribbon/confetti, 3: teardrop, 4: vector ♪ note spark
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.rot = kind === 4 ? (Math.random() - 0.5) * 0.42 : Math.random() * TWO_PI;
        p.vrot = kind === 4 ? (Math.random() - 0.5) * 1.4 : (Math.random() - 0.5) * 11;
        p.life = life;
        p.maxLife = life;
        p.color = color;
        return;
      }
    }
  }

  function spawnBurst(kind, x, y, count, speedMin, speedMax, sizeMin, sizeMax, life, colors) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * TWO_PI;
      var spd = speedMin + Math.random() * (speedMax - speedMin);
      var sz = sizeMin + Math.random() * (sizeMax - sizeMin);
      var col = colors[i % colors.length];
      spawnParticle(kind, x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 60, sz, life * (0.75 + Math.random() * 0.45), col);
    }
  }

  // Vector pentatonic ♪ note sparks (visual musicality for both hearing & muted players!)
  function spawnNoteSparks(x, y, count, colors) {
    var palette = colors || ['#FFD166', '#FFF6E0', '#FF8D76'];
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      var spread = n > 1 ? ((i / (n - 1)) - 0.5) * 118 : 0;
      var vx = spread + (Math.random() - 0.5) * 30;
      var vy = -96 - Math.random() * 60;
      spawnParticle(
        4,
        x + (Math.random() - 0.5) * 16,
        y - 8,
        vx,
        vy,
        5.2 + Math.random() * 1.8,
        0.72 + Math.random() * 0.24,
        palette[i % palette.length]
      );
    }
  }

  function isAirborneGuideVisible() {
    return appState === 'PLAYING' && movePhase === 'AIRBORNE' && (tel.bullseyes === 0 || (onboardStage === 1 && onboardSlowTimer > 0)) && peakFloor <= 6;
  }

  function getPopupSafeBounds() {
    var isCompact = view.cssW < 640;
    var isShortCompact = isCompact && view.cssH <= 700;
    var orderOpen = orderRevealTimer > 0 || orderCompleteTimer > 0;
    var baseTopPx = isShortCompact ? (orderOpen ? 114 : 88) : (isCompact ? 120 : 86);
    var topScreenPx = isAirborneGuideVisible() ? (isShortCompact ? 128 : (isCompact ? 150 : 120)) : baseTopPx;
    var topPad = topScreenPx / Math.max(0.45, view.scale);
    var botPad = Math.max(132, 124 / Math.max(0.45, view.scale));
    var lo = camY + topPad;
    var hi = Math.max(lo + 40, camY + view.viewLogH - botPad);
    return { lo: lo, hi: hi, fadeStart: hi };
  }

  // Centered callout popups: strictly above pony head & hip tag, throttled to max 3 concurrent!
  function spawnPopup(x, y, text, color, scale) {
    var bounds = getPopupSafeBounds();
    var nx = clamp(x, 78, SHAFT_W - 78);
    var ny = y;

    // Enforce pony face + lower-left hip multiplier tag exclusion zone (always sit cleanly above crown!)
    if (Math.abs(nx - pony.x) < 76 && ny > pony.y - 58 && ny < pony.y + 52) {
      ny = pony.y - 62;
    }
    ny = clamp(ny, bounds.lo, bounds.hi);

    // Vertically stagger >= 28px UPWARD first so labels never get pushed down onto pony face!
    for (var pass = 0; pass < 5; pass++) {
      var collided = false;
      for (var k = 0; k < POPUP_MAX; k++) {
        var other = popups[k];
        if (!other.active) continue;
        if (Math.abs(other.x - nx) < 126 && Math.abs(other.y - ny) < 28) {
          collided = true;
          ny = Math.max(bounds.lo, ny - 28);
          break;
        }
      }
      if (!collided) break;
    }
    ny = clamp(ny, bounds.lo, bounds.hi);

    // Throttled cap: keep at most 3 concurrent popups (evict oldest if saturated)
    var activeCount = 0;
    var oldestIdx = -1;
    var oldestLife = Infinity;
    var freeIdx = -1;
    for (var i = 0; i < POPUP_MAX; i++) {
      if (popups[i].active) {
        activeCount += 1;
        if (popups[i].life < oldestLife) {
          oldestLife = popups[i].life;
          oldestIdx = i;
        }
      } else if (freeIdx === -1) {
        freeIdx = i;
      }
    }
    var targetIdx = (activeCount >= 3 && oldestIdx !== -1) ? oldestIdx : (freeIdx !== -1 ? freeIdx : oldestIdx);
    if (targetIdx === -1) return;

    var u = popups[targetIdx];
    u.active = true;
    u.x = nx;
    u.y = ny;
    u.vy = -34;
    u.text = text;
    u.color = color || '#FFF6E0';
    u.life = 0.86;
    u.maxLife = 0.86;
    u.scale = scale || 1;
  }

  // Lateral comic speech mini-bubbles: strictly upper-shoulder above ears (max 1 concurrent, zero overlap!)
  function spawnBubble(x, y, text, bg, fg) {
    var bounds = getPopupSafeBounds();
    var bx = clamp(x, 52, SHAFT_W - 52);
    var by = Math.min(y, pony.y - 54);
    by = clamp(by, bounds.lo + 4, bounds.hi - 16);

    // Keep at most 1 comic speech mini-bubble active at once so HUD/playfield stays razor clean!
    for (var j = 1; j < BUBBLE_MAX; j++) {
      bubbles[j].active = false;
    }
    var b = bubbles[0];
    b.active = true;
    b.x = bx;
    b.y = by;
    b.vx = (bx >= pony.x ? 12 : -12);
    b.vy = -34;
    b.text = text;
    b.bg = bg || '#FFF9EE';
    b.fg = fg || '#241612';
    b.life = 0.70;
    b.maxLife = 0.70;
  }

  // Gold-dust backstitch burst during 3+ Smile Frenzy slams!
  function spawnGoldStitchBurst(x, y) {
    spawnRing(x, y, 108, '#FFD166', 4.0, 0.36);
    spawnRing(x, y, 64, '#FFF9E0', 2.4, 0.24);
    spawnBurst(2, x, y - 4, 14, 95, 290, 4.5, 8.5, 0.58, ['#FFD166', '#FFF6D6', '#F4A236', '#FFE38A']);
    spawnBurst(0, x, y - 2, 10, 50, 180, 2.5, 5.0, 0.48, ['#FFFDF2', '#FFD166']);
  }

  function spawnRing(x, y, maxR, color, lineW, life) {
    for (var i = 0; i < RING_MAX; i++) {
      var r = rings[i];
      if (!r.active) {
        r.active = true;
        r.x = x;
        r.y = y;
        r.r = 10;
        r.maxR = maxR || 72;
        r.life = life || 0.34;
        r.maxLife = r.life;
        r.color = color || '#FFD166';
        r.lineW = lineW || 3;
        return;
      }
    }
  }

  function spawnBankCoins(worldX, worldY, count) {
    var sx = view.shaftOffsetX + worldX * view.scale;
    var sy = (worldY - camY) * view.scale;
    var tx = view.scoreHudX;
    var ty = view.scoreHudY;
    var n = clamp(count || 7, 4, 12);
    var spawned = 0;
    for (var i = 0; i < COIN_MAX && spawned < n; i++) {
      var c = bankCoins[i];
      if (!c.active) {
        c.active = true;
        c.x0 = sx + (Math.random() - 0.5) * 26;
        c.y0 = sy + (Math.random() - 0.5) * 18;
        c.x1 = tx;
        c.y1 = ty;
        c.cx = (c.x0 + tx) * 0.5 + (Math.random() - 0.5) * 110;
        c.cy = Math.min(c.y0, ty) - 40 - Math.random() * 65;
        c.t = 0;
        c.dur = 0.42 + Math.random() * 0.14;
        c.delay = spawned * 0.035;
        c.size = 4.6 + Math.random() * 2.2;
        spawned += 1;
      }
    }
  }

  var bankFlashTimerId = 0;
  function triggerScoreBankFlash() {
    if (!hudScoreEl) return;
    hudScoreEl.classList.remove('is-bank-flash');
    // Force class re-trigger smoothly on next timeout without sync layout reflow
    if (bankFlashTimerId) clearTimeout(bankFlashTimerId);
    hudScoreEl.classList.add('is-bank-flash');
    bankFlashTimerId = setTimeout(function () {
      bankFlashTimerId = 0;
      hudScoreEl.classList.remove('is-bank-flash');
    }, 280);
  }

  // --- Game State ---
  var appState = 'TITLE'; // TITLE | PLAYING | PAUSED | PATCH_SELECT | RESULT
  var movePhase = 'GROUNDED'; // GROUNDED | AIRBORNE | HOVER_BRAKE | SLAM_DIVE | HITSTOP | AIM_SQUASH
  var gameMode = 'normal'; // 'normal' | 'daily'
  var currentDateKey = Storage.getLocalDateKey();
  var runRng = Math.random;

  var groundedPlat = null;
  var aimSquashPlat = null;

  var score = 0;
  var pendingBaseScore = 0;
  var comboIdx = 0;
  var smileChain = 0;
  var maxSmileChain = 0;
  var currentFloor = 0;
  var peakFloor = 0;
  var highestSlammedFloor = 0;

  var cushions = 1;
  var maxCushions = 2;
  var ownedPatches = {};
  var nextMilestoneFloor = 12;
  var pendingMilestoneQueue = [];
  var activePatchChoices = [];
  var patchLockUntil = 0;
  var patchLockTimerId = 0;
  var resultLockUntil = 0;
  var resultLockTimerId = 0;
  var canvasInputLockUntil = 0;
  var pauseSuspendTimerId = 0;

  // Dedicated 50ms / 28ms HITSTOP -> Pending Launch buffer (preserves squash before upward stretch!)
  var pendingLaunch = {
    active: false,
    vx: 0,
    vy: 0,
    canAimSquash: false,
    isBullseye: false,
    aimDur: AIM_SQUASH_BASE_S,
    aimSpeed: V_AIM,
    plat: null,
    surfaceY: 0,
    launchGrace: 0.08
  };

  // Run telemetry for comedy factory QC receipt
  var tel = {};
  function createFreshTelemetry() {
    return {
      totalSlams: 0,
      smileFlips: 0,
      bullseyes: 0,
      grazeSlams: 0,
      goldenNeedleHits: 0,
      hotNeedleHits: 0,
      bumperHits: 0,
      goldRingsPassed: 0,
      ordersCompleted: 0,
      ribbonOrdersMatched: 0,
      ribbonOrdersMissed: 0,
      bestComboMult: 1,
      bankedCount: 0,
      bankedTotal: 0,
      pincushionBanks: 0,
      wipeouts: 0,
      seesawWipeouts: 0,
      silkSkids: 0,
      silkLocks: 0,
      cardboardSmashes: 0,
      steamBlasts: 0,
      overloads: 0,
      frenzyCount: 0,
      cushionSaves: 0,
      wallBoosts: 0,
      threadsCollected: 0,
      aimSquashLaunches: 0,
      lostUnbanked: 0,
      deathCause: 'tide'
    };
  }

  // 3-Stage Diegetic Onboarding + First-Bullseye 0.48s Slow-Mo Aim-Squash Micro-Guide
  var onboardStage = profile.tutorialDone ? 3 : 0;
  var onboardSlowTimer = 0;
  var onboardSlowTriggered = false;
  var onboardSlowFloor = 2;
  var onboardAnimPhase = 0;

  var aimGuideRunCount = 0;
  var aimSquashIsGuided = false;
  var aimSquashAutoGuide = false;
  var aimGuideFadeTimer = 0;
  var aimGuideLastX = 210;
  var aimGuideLastY = -60;

  // Mid-air Red-Heart Align Brass Thimble Lock-On State
  var wasAlignedOverHeart = false;
  var alignLockPlatFloor = -1;
  var alignPulseTimer = 0;

  // Overload "金针穿心!" High-Risk Piercing Shot + First-30s Guide + Hot Needle 3s Combo Window + Stamp Spotlight State
  var overloadPiercingShot = false;
  var needleTailEmitTimer = 0;
  var overloadGuideShown = false;
  var overloadGuideTimer = 0;
  var hotNeedleTimer = 0;
  var chalkAimBoostReady = false;
  var stampSpotlight = { timer: 0, maxTimer: 0.78, title: '', sub: '' };
  var stage2GuideRect = { active: false, x: 0, y: 0, halfW: 96, halfH: 15 };

  // 12F / 24F / 36F Golden Button Carnival 3-Floor Wave State
  var carnivalEndFloor = 0;
  var carnivalBannerFloor = 12;
  var carnivalBannerTimer = 0;
  var carnivalBannerMax = CARNIVAL_BANNER_S;
  var carnivalBannerText = '';
  var carnivalBannerMatched = true;

  // In-Run Workshop Urgent QC Order Micro-Missions (Zero-GC, frame-driven completion stamp + short-screen auto-collapse!)
  var URGENT_ORDERS = [
    { id: 'bullseye_chain_2',   label: '连砸2次红心',     target: 2, reward: 280 },
    { id: 'contraption_bounce', label: '借1次工坊机关跳', target: 1, reward: 280 },
    { id: 'warm_bank',          label: '稳妥落袋存1次分', target: 1, reward: 280 },
    { id: 'overload_pierce',    label: '打成1次过载穿心', target: 1, reward: 320 },
    { id: 'aim_squash_1',       label: '慢镜选向拐1弯',   target: 1, reward: 280 },
    { id: 'collect_spools_2',   label: '空中收2枚金线轴', target: 2, reward: 280 }
  ];
  var activeOrderDeck = URGENT_ORDERS.slice();
  var activeOrder = activeOrderDeck[0];
  var orderProg = 0;
  var orderCompleteTimer = 0;
  var orderRevealTimer = 0;
  var _lastOrderExpanded = false;
  var orderDeckCursor = 0;
  var lastCompletedOrderReward = 280;

  // Desktop Left-Shelf Interactive Toy Tray ("笑!" Stamp & "划粉" Chalk Easter Eggs, Zero-GC!)
  var desktopLeftShelf = { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 };
  var leftToyAnim = {
    stampTimer: 0,
    stampWord: '笑!',
    stampRot: -0.14,
    stampCount: 0,
    chalkTimer: 0,
    toastText: '',
    toastTimer: 0
  };
  var LEFT_TOY_PT_MAX = 18;
  var leftToyParticles = new Array(LEFT_TOY_PT_MAX);
  for (var ltpi = 0; ltpi < LEFT_TOY_PT_MAX; ltpi++) {
    leftToyParticles[ltpi] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.5, color: '#FAF0DC' };
  }

  // Timers & Dual-Clock
  var hitstopTimer = 0;
  var hoverTimer = 0;
  var aimSquashTimer = 0;
  var aimSquashMax = AIM_SQUASH_BASE_S;
  var aimSquashSpeed = V_AIM;
  var aimSquashAngle = 0;
  var launchGraceTimer = 0;
  var pantLockTimer = 0;
  var floatProtectTimer = 0;
  var resumeGraceTimer = 0;
  var airTime = 0;
  var slamWasEarly = false;
  var wallBoostUsed = false;
  var slamInitiated = false;
  var holdSlamActive = false;
  var lastPointerUpMs = 0;
  var lastBlurGuardMs = 0;

  // Gentle Red-Heart Magnetism state during 75ms HOVER_BRAKE
  var slamMagnetPlat = null;
  var slamMagnetShift = 0;
  var slamMagnetActive = false;

  // Altitude time-of-day smooth floor tracker
  var ambientFloorSmooth = 0;

  // Desktop interactive right-shelf swatch rack state
  var desktopRightShelf = { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 };
  var shelfLockedWobble = { idx: -1, timer: 0, text: '', tipTimer: 0 };
  var shelfToast = { text: '', timer: 0 };
  var lastCanvasCursor = '';

  // Desktop A/D aim arrow highlight glow timer
  var kbAimGlowTimer = 0;

  var silkSlideVx = 0;
  var lastCauseHint = 'tide';
  var lastCauseTimer = 0;

  // Scissors Red Tide (Real-Time Clock!)
  var tideActive = false;
  var tideY = 380;
  var scissorsAnim = 0;

  // Asymmetric Look-Ahead Camera
  var camY = -500;
  var baseCamY = -500;
  var camAnchorFrac = 0.66;
  var shakeMag = 0;
  var shakeX = 0;
  var shakeY = 0;

  // Pointer & Keyboard Input State
  var activePointerId = null;
  var dragActive = false;
  var dragStartX = 0;
  var dragStartY = 0;
  var dragCurrX = 0;
  var dragCurrY = 0;
  var lastStretchDist = 0;
  var stretchSpeedSmoothed = 0;
  var overloadTimer = 0;

  var aimDragOriginX = 0;
  var aimDragBaseAngle = 0;
  var lastPointerX = 0;
  var lastAimTickBucket = 0;

  var keys = { left: false, right: false, charge: false, slam: false };
  var kbAimAngle = 0;
  var kbChargeActive = false;
  var kbChargeDist = 0;
  var hasUsedKeyboard = false;

  // rAF Lifecycle
  var rafId = 0;
  var lastFrameMs = 0;
  var isBackgrounded = false;

  // Interactive Hoop Mini-State
  var hoopParticles = [];
  var newlyUnlockedIds = [];

  function hasPatch(id) {
    return !!ownedPatches[id];
  }

  function getOverloadStartPx() {
    return hasPatch('golden_needle') ? PULL_OVERLOAD_NEEDLE_PX : PULL_OVERLOAD_START_PX;
  }

  function getClearanceAboveFloor() {
    var footY = pony.y + PONY_R;
    var bestGap = Infinity;
    for (var i = 0; i < level.platforms.length; i++) {
      var p = level.platforms[i];
      if (p.broken || p.collapsed) continue;
      if (Math.abs(pony.x - p.x) > p.w * 0.5 + 14) continue;
      var sy = level.getSurfaceYAt(p, pony.x);
      var gap = sy - footY;
      if (gap >= -8 && gap < bestGap) {
        bestGap = gap;
      }
    }
    return bestGap;
  }

  // Prevents accidental double-meaning Space/Up slam right after liftoff or < 24px above platform below!
  function isLowAltitudeSpaceGuard() {
    if (airTime < 0.16 && pony.vy < -280) return true;
    return getClearanceAboveFloor() < 24;
  }

  function syncPauseStats() {
    if (pauseCurFloorEl) pauseCurFloorEl.textContent = currentFloor + '层';
    if (pausePeakFloorEl) pausePeakFloorEl.textContent = peakFloor + '层';
    if (pauseScoreEl) pauseScoreEl.textContent = score + '分';
    if (pauseCushionsEl) pauseCushionsEl.textContent = '×' + cushions;
  }

  // --- In-Run Workshop Urgent QC Order Micro-Mission Loop (with short-screen auto-collapse!) ---
  function syncOrderExpandState() {
    if (!hudOrderEl) return;
    var shouldExpand = orderRevealTimer > 0 || orderCompleteTimer > 0;
    if (shouldExpand !== _lastOrderExpanded) {
      _lastOrderExpanded = shouldExpand;
      if (shouldExpand) hudOrderEl.classList.add('is-expanded');
      else hudOrderEl.classList.remove('is-expanded');
    }
  }

  function syncOrderHud() {
    if (!hudOrderEl || !activeOrder) return;
    if (orderCompleteTimer > 0) {
      hudOrderEl.classList.add('is-complete');
      if (hudOrderSealEl) hudOrderSealEl.textContent = '达标';
      if (hudOrderTextEl) hudOrderTextEl.textContent = '急件达标 +' + lastCompletedOrderReward + '!';
      if (hudOrderRewardEl) hudOrderRewardEl.textContent = '已盖章';
    } else {
      hudOrderEl.classList.remove('is-complete');
      if (hudOrderSealEl) hudOrderSealEl.textContent = gameMode === 'daily' ? '日急' : '急件';
      if (hudOrderTextEl) hudOrderTextEl.textContent = activeOrder.label;
      if (hudOrderProgEl) hudOrderProgEl.textContent = Math.min(orderProg, activeOrder.target) + '/' + activeOrder.target;
      if (hudOrderRewardEl) hudOrderRewardEl.textContent = '+' + activeOrder.reward;
    }
    syncOrderExpandState();
  }

  function resetUrgentOrders() {
    activeOrderDeck = URGENT_ORDERS.slice();
    if (gameMode === 'daily') {
      // Deterministic Fisher-Yates shuffle seeded by today's local YYYY-MM-DD seed!
      for (var i = activeOrderDeck.length - 1; i > 0; i--) {
        var j = Math.floor(runRng() * (i + 1));
        var tmp = activeOrderDeck[i];
        activeOrderDeck[i] = activeOrderDeck[j];
        activeOrderDeck[j] = tmp;
      }
    }
    orderDeckCursor = 0;
    activeOrder = activeOrderDeck[0];
    orderProg = 0;
    orderCompleteTimer = 0;
    orderRevealTimer = ORDER_REVEAL_S;
    _lastOrderExpanded = false;
    lastCompletedOrderReward = activeOrder.reward;
    syncOrderHud();
  }

  function pickNextUrgentOrder() {
    orderDeckCursor = (orderDeckCursor + 1) % activeOrderDeck.length;
    activeOrder = activeOrderDeck[orderDeckCursor];
    orderProg = 0;
    orderCompleteTimer = 0;
    orderRevealTimer = ORDER_REVEAL_S;
    syncOrderHud();
  }

  function progressUrgentOrder(orderId, delta, absoluteVal) {
    if (appState !== 'PLAYING' || !activeOrder || orderCompleteTimer > 0) return;
    if (activeOrder.id !== orderId) return;
    var nextVal = absoluteVal !== undefined ? Math.max(orderProg, absoluteVal) : (orderProg + (delta || 1));
    if (nextVal === orderProg) return;
    orderProg = nextVal;
    orderRevealTimer = ORDER_REVEAL_S;
    if (orderProg >= activeOrder.target) {
      var reward = activeOrder.reward;
      lastCompletedOrderReward = reward;
      orderCompleteTimer = 1.05;
      orderRevealTimer = ORDER_REVEAL_S;
      score += reward;
      tel.ordersCompleted += 1;
      audio.playOrderComplete();
      triggerScoreBankFlash();
      spawnBankCoins(pony.x, pony.y - 20, 7);
      spawnBurst(2, pony.x, pony.y - 12, 18, 80, 260, 4.5, 8.5, 0.72, ['#FFD166', '#D83A2E', '#FFF6E0', '#F4A236']);
      spawnRing(pony.x, pony.y, 92, '#FFD166', 3.4, 0.36);
      spawnPopup(pony.x, pony.y - 86, '急件达标 +' + reward + '!', '#FFD166', 1.16);
      syncHud();
    }
    syncOrderHud();
  }

  // Sync Title-Screen Mode Tabs, Daily Best Banner & 1-Line Unlock Progress Hook
  function syncTitleUi() {
    var isDaily = gameMode === 'daily';
    currentDateKey = Storage.getLocalDateKey();
    var dailyRec = Storage.ensureTodayDailyRecord(profile);

    if (btnModeNormal) {
      btnModeNormal.classList.toggle('is-active', !isDaily);
      btnModeNormal.setAttribute('aria-pressed', !isDaily ? 'true' : 'false');
    }
    if (btnModeDaily) {
      btnModeDaily.classList.toggle('is-active', isDaily);
      btnModeDaily.setAttribute('aria-pressed', isDaily ? 'true' : 'false');
    }
    if (titleDailyMetaEl) {
      if (isDaily) {
        titleDailyMetaEl.classList.remove('is-hidden');
        var shortDate = currentDateKey.slice(5);
        titleDailyMetaEl.textContent = '今日 ' + shortDate + ' 同款工坊 · 今日最佳 ' + dailyRec.bestScore + '分（' + dailyRec.bestFloor + '层）';
      } else {
        titleDailyMetaEl.classList.add('is-hidden');
      }
    }
    if (btnStart) {
      btnStart.textContent = isDaily ? '挑战今日加急' : '开工弹马';
    }
    if (titleProgTextEl && titleProgFillEl) {
      var hook = Storage.getTitleProgressHook(profile);
      titleProgTextEl.textContent = hook.text;
      var pct = hook.ratio > 0 ? Math.round(clamp(hook.ratio, 0.08, 1) * 100) : 0;
      titleProgFillEl.style.width = pct + '%';
    }
  }

  function checkOverloadGuideTrigger(isOverloadNow) {
    if (isOverloadNow && !overloadGuideShown && appState === 'PLAYING' && movePhase === 'GROUNDED') {
      overloadGuideShown = true;
      overloadGuideTimer = OVERLOAD_GUIDE_S;
      audio.playAlignTick();
    }
  }

  function getOpeningBullBoostLimit() {
    // Floors 1-3 always get 1.5x widened red heart; stays active up to 6F until player lands their first bullseye smile
    return (tel && tel.bullseyes > 0) ? 3 : 6;
  }

  function getEffectiveBullseyeWidth(plat) {
    if (!plat) return 40;
    var openBoost = plat.floor >= 1 && plat.floor <= getOpeningBullBoostLimit();
    return level.getBullseyeWidth(plat, hasPatch('wide_bull'), openBoost);
  }

  function isPlayerAimingLaunch() {
    return appState === 'PLAYING' && ((movePhase === 'GROUNDED' && (dragActive || kbChargeActive)) || movePhase === 'AIM_SQUASH');
  }

  function isPointerOrKeyHolding() {
    return activePointerId !== null || dragActive || holdSlamActive || kbChargeActive || keys.charge || keys.slam;
  }

  function getTideDistanceCun() {
    return Math.max(0, Math.round((tideY - (pony.y + PONY_R)) / 24));
  }

  function computeCurrentFloor() {
    if (movePhase === 'GROUNDED' && groundedPlat) return groundedPlat.floor;
    if (movePhase === 'AIM_SQUASH' && aimSquashPlat) return aimSquashPlat.floor;
    if (movePhase === 'HITSTOP' && pendingLaunch.plat) return pendingLaunch.plat.floor;
    var footY = pony.y + PONY_R;
    var highest = 0;
    for (var i = 0; i < level.platforms.length; i++) {
      var p = level.platforms[i];
      if (p.floor > highest && footY <= p.y + 8) {
        highest = p.floor;
      }
    }
    return highest;
  }

  function syncFloorProgress(minFloorOverride) {
    var cf = computeCurrentFloor();
    currentFloor = Math.max(0, cf);
    var candPeak = Math.max(peakFloor, currentFloor, minFloorOverride || 0);
    if (candPeak > peakFloor) {
      score += (candPeak - peakFloor) * 15;
      peakFloor = candPeak;
    }
    audio.setAltitudeFloor(peakFloor);
    var inCarnival = carnivalEndFloor > 0 && currentFloor >= (carnivalEndFloor - 3) && currentFloor <= carnivalEndFloor;
    audio.setCarnivalMode(inCarnival);
    if (peakFloor >= 4 && !tideActive) {
      tideActive = true;
      tideY = Math.max(camY + view.viewLogH + 120, pony.y + 420);
    }
  }

  function findPlatformDirectlyBelow(px, py) {
    var bestPlat = null;
    var bestY = Infinity;
    for (var i = 0; i < level.platforms.length; i++) {
      var p = level.platforms[i];
      if (p.broken || p.collapsed) continue;
      var sy = level.getSurfaceYAt(p, px);
      if (sy > py + 6 && Math.abs(px - p.x) <= p.w * 0.5 + 10) {
        if (sy < bestY) {
          bestY = sy;
          bestPlat = p;
        }
      }
    }
    if (!bestPlat) return null;
    var effBullW = getEffectiveBullseyeWidth(bestPlat);
    var isFreshFloor = bestPlat.floor > highestSlammedFloor;
    var onBullseye = Math.abs(px - bestPlat.x) <= effBullW * 0.5 + (bestPlat.type === 'seesaw' ? 10 : 6);
    return {
      plat: bestPlat,
      surfaceY: bestY,
      isFreshFloor: isFreshFloor,
      effBullW: effBullW,
      onBullseye: onBullseye
    };
  }

  function findNearestTargetBelow(px, py) {
    var bestPlat = null;
    var bestScore = Infinity;
    for (var i = 0; i < level.platforms.length; i++) {
      var p = level.platforms[i];
      if (p.broken || p.collapsed || p.floor <= highestSlammedFloor) continue;
      var dy = p.y - py;
      if (dy > 8 && dy < 290) {
        var sc = dy + Math.abs(px - p.x) * 0.65;
        if (sc < bestScore) {
          bestScore = sc;
          bestPlat = p;
        }
      }
    }
    return bestPlat;
  }

  function currentMult() {
    return MULTIPLIERS[clamp(comboIdx, 0, MULTIPLIERS.length - 1)];
  }

  // Strictly prevents orphan pendingBaseScore at x1 (settles any residual straight to safe score!)
  function enforceComboPendingInvariant() {
    if (comboIdx <= 0 && pendingBaseScore > 0) {
      score += Math.round(pendingBaseScore);
      pendingBaseScore = 0;
    }
  }

  // Single source of truth for live at-risk pending score (supports +15% yellow pincushion warm-cotton bonus!)
  function currentPendingTotal(isPincushionBonus) {
    if (pendingBaseScore <= 0) return 0;
    var bankFactor = (hasPatch('thick_cushion') ? 1.30 : 1.0) * (isPincushionBonus ? 1.15 : 1.0);
    return Math.round(pendingBaseScore * currentMult() * bankFactor);
  }

  function isTouchPrimary() {
    if (hasUsedKeyboard) return false;
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    } catch (_) {
      // Fallback
    }
    return view.cssW < 640 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  function formatMult(m) {
    return m % 1 === 0 ? ('×' + m) : ('×' + m.toFixed(1));
  }

  function updateMuteLabels() {
    var m = audio.isMuted();
    btnMute.textContent = m ? '声关' : '声开';
    btnMutePause.textContent = m ? '音效：关' : '音效：开';
  }
  updateMuteLabels();

  // --- Felt Swatch Bar Rendering (Both Title & Result Receipt!) ---
  function renderSwatchContainer(containerEl, labelEl, prefixLabel) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    var skins = Storage.FELT_SKINS;
    for (var i = 0; i < skins.length; i++) {
      (function (sk) {
        var unlocked = profile.unlockedSkins.indexOf(sk.id) !== -1;
        var active = profile.activeSkin === sk.id;
        var isNew = newlyUnlockedIds.indexOf(sk.id) !== -1;

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch-dot' + (active ? ' is-active' : '') + (unlocked ? '' : ' is-locked') + (isNew ? ' is-new' : '');
        btn.title = unlocked ? sk.name : (sk.name + '：' + sk.unlockDesc);
        btn.setAttribute('aria-label', unlocked ? ('切换毛毡花色：' + sk.name) : (sk.name + '未解锁，' + sk.unlockDesc));

        var chip = document.createElement('span');
        chip.className = 'swatch-chip';
        chip.style.backgroundColor = sk.swatch;
        chip.textContent = unlocked ? (active ? '✓' : '') : '锁';
        btn.appendChild(chip);

        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          audio.unlock(true);
          if (unlocked) {
            applyActiveSkin(sk.id);
            Storage.saveProfile(profile);
            audio.playSkinSwitch();
            pony.injectImpact(0.75, 0, -1);
            hoopPony.pokeAt(0, 0, 1.0);
            refreshAllSwatchBars();
          } else {
            audio.playLockedWobble();
            if (labelEl) {
              labelEl.textContent = sk.name + ' · ' + sk.unlockDesc;
              labelEl.classList.add('is-locked-hint');
            }
          }
        });
        containerEl.appendChild(btn);
      })(skins[i]);
    }
    var curSkin = Storage.getSkinById(profile.activeSkin);
    if (labelEl) {
      labelEl.classList.remove('is-locked-hint');
      labelEl.textContent = (prefixLabel || '') + curSkin.name;
    }
  }

  function refreshAllSwatchBars() {
    renderSwatchContainer(titleSkinSwatchesEl, titleSkinNameEl, '');
    renderSwatchContainer(resultSkinSwatchesEl, resultSkinNameEl, '毛毡：');
  }

  // --- HUD Sync (Strictly separates Banked Safe Score vs Live At-Risk Pending Score!) ---
  var _lastHudFloor = '';
  var _lastHudScore = '';
  var _lastHudCombo = '';
  var _lastHudCushions = '';
  var _lastHudComboClass = '';
  var _lastHudTide = '';
  var _lastHudTideClass = '';
  var _lastHudPatch = '';
  var _lastHudPatchHidden = true;

  function syncHud() {
    enforceComboPendingInvariant();
    var fTxt = (currentFloor < peakFloor)
      ? (currentFloor + '层/顶' + peakFloor)
      : (peakFloor + '层');
    if (fTxt !== _lastHudFloor) {
      _lastHudFloor = fTxt;
      hudFloorEl.textContent = fTxt;
    }

    // #hud-score displays ONLY permanently banked safe score (never drops on wipeout!)
    var sTxt = score + '分';
    if (sTxt !== _lastHudScore) {
      _lastHudScore = sTxt;
      hudScoreEl.textContent = sTxt;
    }

    var mult = currentMult();
    var multLabel = formatMult(mult);
    var faceGlyph = pony.mouthTarget > 0 ? '开心脸◡' : '委屈脸︵';
    var mood = pony.frenzy ? ('暴走' + (pony.mouthTarget > 0 ? '◡' : '︵')) : faceGlyph;
    var pendingLive = currentPendingTotal();
    var cTxt = multLabel + ' ' + mood + (pendingLive > 0 ? (' +' + pendingLive) : '');
    if (cTxt !== _lastHudCombo) {
      _lastHudCombo = cTxt;
      hudComboEl.textContent = cTxt;
    }

    var cls = 'stitch-tag tag-combo' + (pony.frenzy ? ' is-frenzy' : (pony.mouthTarget > 0 ? ' is-smiling' : ''));
    if (cls !== _lastHudComboClass) {
      _lastHudComboClass = cls;
      hudComboEl.className = cls;
    }

    var cuTxt = '枕×' + cushions;
    if (cuTxt !== _lastHudCushions) {
      _lastHudCushions = cuTxt;
      hudCushionsEl.textContent = cuTxt;
    }

    if (hudTideEl) {
      if (!tideActive || appState === 'TITLE') {
        var hidCls = 'stitch-tag tag-tide is-hidden';
        if (hidCls !== _lastHudTideClass) {
          _lastHudTideClass = hidCls;
          hudTideEl.className = hidCls;
        }
      } else {
        var distCun = getTideDistanceCun();
        var aimSlow = isPlayerAimingLaunch();
        var tTxt = '剪刀 ' + distCun + '寸' + (aimSlow ? '·慢' : '');
        if (tTxt !== _lastHudTide) {
          _lastHudTide = tTxt;
          hudTideEl.textContent = tTxt;
        }
        var tCls = 'stitch-tag tag-tide' + (aimSlow ? ' is-slowed' : (distCun <= 6 ? ' is-danger' : ''));
        if (tCls !== _lastHudTideClass) {
          _lastHudTideClass = tCls;
          hudTideEl.className = tCls;
        }
      }
    }

    if (btnPatchReady) {
      var patchCount = pendingMilestoneQueue.length;
      var hidePatch = appState !== 'PLAYING' || patchCount <= 0;
      if (hidePatch !== _lastHudPatchHidden) {
        _lastHudPatchHidden = hidePatch;
        btnPatchReady.classList.toggle('is-hidden', hidePatch);
      }
      if (!hidePatch) {
        var pTxt = '✦ 改件×' + patchCount;
        if (pTxt !== _lastHudPatch) {
          _lastHudPatch = pTxt;
          btnPatchReady.textContent = pTxt;
        }
      }
    }
  }

  // --- Camera Target Calculation (Asymmetric 66% -> 84%, tau_up=0.09s, tau_down=0.26s) ---
  function getPlayBand() {
    var topSafeLog = 64 / Math.max(0.4, view.scale);
    var botSafeLog = 92 / Math.max(0.4, view.scale);
    var playTop = topSafeLog;
    var playBot = Math.max(playTop + 260, view.viewLogH - botSafeLog);
    return { top: playTop, bot: playBot, h: playBot - playTop };
  }

  function resetCameraToGround() {
    var band = getPlayBand();
    camAnchorFrac = 0.66;
    baseCamY = -22 - (band.top + 0.74 * band.h);
    camY = baseCamY;
  }

  function updateCamera(realDt) {
    var band = getPlayBand();
    var wantFrac = pony.vy < -320 ? 0.84 : 0.66;
    var tauAnchor = wantFrac > camAnchorFrac ? 0.09 : 0.26;
    var alphaAnchor = 1 - Math.exp(-realDt / tauAnchor);
    camAnchorFrac += (wantFrac - camAnchorFrac) * alphaAnchor;

    var desiredCamY = pony.y - (band.top + camAnchorFrac * band.h);
    baseCamY = -22 - (band.top + 0.74 * band.h);
    if (desiredCamY > baseCamY) desiredCamY = baseCamY;

    var tauCam = desiredCamY < camY ? 0.09 : 0.26;
    var alphaCam = 1 - Math.exp(-realDt / tauCam);
    camY += (desiredCamY - camY) * alphaCam;

    if (shakeMag > 0.15) {
      shakeX = (Math.random() * 2 - 1) * shakeMag;
      shakeY = (Math.random() * 2 - 1) * shakeMag;
      shakeMag *= Math.exp(-realDt * 18);
    } else {
      shakeMag = 0;
      shakeX = 0;
      shakeY = 0;
    }
  }

  // --- Clean Full Game Reset ---
  function resetGameState(enterPlay) {
    if (patchLockTimerId) {
      clearTimeout(patchLockTimerId);
      patchLockTimerId = 0;
    }
    if (resultLockTimerId) {
      clearTimeout(resultLockTimerId);
      resultLockTimerId = 0;
    }
    if (pauseSuspendTimerId) {
      clearTimeout(pauseSuspendTimerId);
      pauseSuspendTimerId = 0;
    }
    if (btnRestart) btnRestart.classList.remove('is-locked');
    if (btnSwitchMode) btnSwitchMode.classList.remove('is-locked');
    if (bankFlashTimerId) {
      clearTimeout(bankFlashTimerId);
      bankFlashTimerId = 0;
      if (hudScoreEl) hudScoreEl.classList.remove('is-bank-flash');
    }
    stretchSpeedSmoothed = 0;
    lastAimTickBucket = 0;
    audio.stopStretch(true);

    // Offline deterministic local-date seed for Daily Challenge vs fresh seed for Normal mode
    currentDateKey = Storage.getLocalDateKey();
    if (gameMode === 'daily') {
      var dailySeed = Storage.hashDateSeed(currentDateKey);
      runRng = Storage.createSeededRng((dailySeed ^ 0x9e3779b9) >>> 0);
      level.reset(dailySeed);
    } else {
      var randSeed = ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 1337;
      runRng = Storage.createSeededRng(randSeed);
      level.reset(randSeed);
    }
    clearPools();

    groundedPlat = level.platforms[0];
    aimSquashPlat = null;
    pony.reset(groundedPlat.x, groundedPlat.y - PONY_R);
    applyActiveSkin(profile.activeSkin);

    score = 0;
    pendingBaseScore = 0;
    comboIdx = 0;
    smileChain = 0;
    maxSmileChain = 0;
    currentFloor = 0;
    peakFloor = 0;
    highestSlammedFloor = 0;

    cushions = 1;
    maxCushions = 2;
    ownedPatches = {};
    textures.refreshLeftShelf(ownedPatches);
    nextMilestoneFloor = 12;
    pendingMilestoneQueue = [];
    activePatchChoices = [];
    patchLockUntil = 0;
    resultLockUntil = 0;
    newlyUnlockedIds = [];

    pendingLaunch.active = false;
    pendingLaunch.plat = null;
    pendingLaunch.isBullseye = false;
    pendingLaunch.aimDur = AIM_SQUASH_BASE_S;
    pendingLaunch.aimSpeed = V_AIM;

    tel = createFreshTelemetry();
    onboardStage = profile.tutorialDone ? 3 : 0;
    onboardSlowTimer = 0;
    onboardSlowTriggered = false;
    onboardSlowFloor = 2;
    onboardAnimPhase = 0;

    aimGuideRunCount = 0;
    aimSquashIsGuided = false;
    aimSquashAutoGuide = false;
    aimGuideFadeTimer = 0;
    wasAlignedOverHeart = false;
    alignLockPlatFloor = -1;
    alignPulseTimer = 0;
    overloadPiercingShot = false;
    needleTailEmitTimer = 0;
    overloadGuideShown = false;
    overloadGuideTimer = 0;
    hotNeedleTimer = 0;
    chalkAimBoostReady = false;
    stampSpotlight.timer = 0;
    stage2GuideRect.active = false;
    carnivalEndFloor = 0;
    carnivalBannerFloor = 12;
    carnivalBannerTimer = 0;
    carnivalBannerMax = CARNIVAL_BANNER_S;
    carnivalBannerText = '';
    carnivalBannerMatched = true;
    resetUrgentOrders();

    // Auto-clear desktop locked swatch hint toast when entering fresh run
    if (enterPlay) {
      shelfLockedWobble.tipTimer = 0;
      shelfLockedWobble.timer = 0;
      shelfToast.timer = 0;
    }

    hitstopTimer = 0;
    hoverTimer = 0;
    aimSquashTimer = 0;
    aimSquashMax = AIM_SQUASH_BASE_S;
    aimSquashSpeed = V_AIM;
    aimSquashAngle = 0;
    launchGraceTimer = 0;
    pantLockTimer = 0;
    floatProtectTimer = 0;
    resumeGraceTimer = 0;
    airTime = 0;
    slamWasEarly = false;
    wallBoostUsed = false;
    slamInitiated = false;
    holdSlamActive = false;
    slamMagnetPlat = null;
    slamMagnetShift = 0;
    slamMagnetActive = false;
    ambientFloorSmooth = 0;
    kbAimGlowTimer = 0;
    silkSlideVx = 0;
    lastCauseHint = 'tide';
    lastCauseTimer = 0;

    tideActive = false;
    tideY = 340;
    scissorsAnim = 0;

    movePhase = 'GROUNDED';
    dragActive = false;
    activePointerId = null;
    lastStretchDist = 0;
    overloadTimer = 0;
    kbChargeActive = false;
    kbChargeDist = 0;
    keys.left = false;
    keys.right = false;
    keys.charge = false;
    keys.slam = false;
    kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, groundedPlat.floor, 28);

    shakeMag = 0;
    shakeX = 0;
    shakeY = 0;
    lastFrameMs = 0;

    _lastHudFloor = '';
    _lastHudScore = '';
    _lastHudCombo = '';
    _lastHudCushions = '';
    _lastHudComboClass = '';
    _lastHudTide = '';
    _lastHudTideClass = '';
    _lastHudPatch = '';
    _lastHudPatchHidden = true;
    if (btnPatchReady) btnPatchReady.classList.add('is-hidden');

    resetCameraToGround();
    audio.stopStretch();
    audio.resetBgmLayers();
    audio.setBgmIntensity(1, false);

    overlayPause.classList.add('is-hidden');
    overlayPatch.classList.add('is-hidden');
    overlayResult.classList.add('is-hidden');

    if (enterPlay) {
      overlayTitle.classList.add('is-hidden');
      appState = 'PLAYING';
      stageEl.classList.remove('is-title');
      orderRevealTimer = ORDER_REVEAL_S;
      syncOrderHud();
      audio.startBgm();
    } else {
      overlayTitle.classList.remove('is-hidden');
      appState = 'TITLE';
      stageEl.classList.add('is-title');
      audio.stopBgm();
      refreshAllSwatchBars();
      syncTitleUi();
    }

    syncHud();
  }

  // Seamless TITLE -> PLAYING transition: preserves exact visible level layout (ZERO Floor-1 teleport!)
  function enterPlayFromTitle() {
    if (appState !== 'TITLE') return;
    overlayTitle.classList.add('is-hidden');
    appState = 'PLAYING';
    stageEl.classList.remove('is-title');
    shelfLockedWobble.tipTimer = 0;
    shelfLockedWobble.timer = 0;
    shelfToast.timer = 0;
    lastFrameMs = 0;
    onboardAnimPhase = 0;
    orderRevealTimer = ORDER_REVEAL_S;
    audio.startBgm();
    syncOrderHud();
    syncHud();
  }

  // --- Launch Velocity Curve (Top-15% Overload Red Zone: 102..120px, or 86..120px with "金针引线"!) ---
  function computePullVelocity(distPx) {
    if (distPx <= CANCEL_DEADZONE_PX) return { speed: 0, norm: 0, overload: false };
    var ovStart = getOverloadStartPx();
    if (distPx <= ovStart) {
      var p = (distPx - CANCEL_DEADZONE_PX) / (ovStart - CANCEL_DEADZONE_PX);
      var v = 260 + 620 * Math.pow(p, 0.85);
      return { speed: v, norm: p * 0.85, overload: false };
    }
    var overFrac = clamp((distPx - ovStart) / (PULL_MAX_PX - ovStart), 0, 1);
    return { speed: 880 + 130 * overFrac, norm: 0.85 + overFrac * 0.15, overload: true };
  }

  function computeLaunchAngleFromDrag(dx, dy) {
    var upY = Math.max(18, -dy);
    return clamp(Math.atan2(dx, upY), -1.18, 1.18);
  }

  // Unified ground launch velocity (caps blind straight-up max-pull vertical speed while keeping angled shots full-power!)
  function computeGroundLaunchVelocity(angle, distPx) {
    var info = computePullVelocity(distPx);
    if (info.speed <= 0) {
      return { vx: 0, vy: 0, speed: 0, norm: 0, overload: false };
    }
    var v = Math.min(info.speed, V_CAP);
    var vx = Math.sin(angle) * v;
    var vy = -Math.cos(angle) * v;
    if (-vy > V_GROUND_VY_CAP) {
      vy = -V_GROUND_VY_CAP;
    }
    return { vx: vx, vy: vy, speed: Math.hypot(vx, vy), norm: info.norm, overload: info.overload };
  }

  function executeGroundLaunch(angle, distPx) {
    var launch = computeGroundLaunchVelocity(angle, distPx);
    if (launch.speed <= 0) return;
    pony.vx = launch.vx;
    pony.vy = launch.vy;
    pony.triggerStretchLaunch(pony.vx, pony.vy);
    pony.squashGroundY = null;

    overloadPiercingShot = !!launch.overload;
    pony.isGoldenNeedleFlight = overloadPiercingShot;
    chalkAimBoostReady = false;
    if (overloadGuideTimer > 0.22) overloadGuideTimer = 0.22;
    needleTailEmitTimer = 0;
    wasAlignedOverHeart = false;
    alignLockPlatFloor = -1;

    groundedPlat = null;
    silkSlideVx = 0;
    movePhase = 'AIRBORNE';
    launchGraceTimer = 0.055;
    airTime = 0;
    slamWasEarly = false;
    wallBoostUsed = false;
    slamInitiated = false;
    holdSlamActive = false;
    overloadTimer = 0;
    lastStretchDist = 0;

    if (onboardStage === 0) {
      onboardStage = 1;
    }

    audio.stopStretch();
    audio.playLaunch(launch.norm, !!launch.overload);
    if (overloadPiercingShot) {
      spawnRing(pony.x, pony.y + 8, 66, '#FFD166', 3.0, 0.28);
      spawnBurst(2, pony.x, pony.y + 12, 12, 65, 200, 3.5, 6.5, 0.48, ['#FFD166', '#FFF9E0', '#FF6B57']);
      spawnPopup(pony.x, pony.y - 54, '过载金针弹! 砸红心穿心!', '#FFD166', 1.0);
    } else {
      spawnBurst(0, pony.x, pony.y + 18, 8, 40, 150, 3, 6, 0.42, ['#FAF0DC', '#FFD166']);
    }
  }

  function triggerOverloadDeflate() {
    dragActive = false;
    activePointerId = null;
    kbChargeActive = false;
    kbChargeDist = 0;
    overloadTimer = 0;
    lastStretchDist = 0;
    pantLockTimer = PANT_LOCK_S;
    tel.overloads += 1;

    pony.pullX = 0;
    pony.pullY = 0;
    pony.pullNorm = 0;
    pony.isOverload = false;
    pony.injectImpact(0.75, 0, 1);

    audio.stopStretch();
    audio.playOverloadDeflate();
    spawnBurst(0, pony.x, pony.y, 10, 50, 160, 3.5, 6.5, 0.50, ['#FAF0DC', '#D83A2E']);
    spawnPopup(pony.x, pony.y - 50, '拉脱线啦! 缓一下~', '#FFE38A', 0.95);
    spawnBubble(lateralBubbleX(pony.x), pony.y - 24, '噗~', '#FFF3D1', '#A6241B');
  }

  // --- Smart Magnetic Angle Helper (Ballistic Floor+1 precision for grounded auto-aim; gentle upper-platform steer for recoil) ---
  function findSmartRecoilAngle(fromX, fromY, fromFloor, maxDeg) {
    var maxRad = (maxDeg || 12) * Math.PI / 180;
    var bestPlat = null;
    var i, p, dy;

    if ((maxDeg || 12) >= 20) {
      // Deterministic grounded auto-aim: prioritize immediate next intact floor (guarantees Floor 0 -> Floor 1 on every seed!)
      for (i = 0; i < level.platforms.length; i++) {
        p = level.platforms[i];
        if (!p.broken && !p.collapsed && p.floor === fromFloor + 1) {
          bestPlat = p;
          break;
        }
      }
      if (!bestPlat) {
        var bestFloorScore = Infinity;
        for (i = 0; i < level.platforms.length; i++) {
          p = level.platforms[i];
          if (p.broken || p.collapsed || p.floor <= fromFloor) continue;
          dy = fromY - p.y;
          if (dy < 50 || dy > 320) continue;
          var fs = (p.floor - fromFloor) * 140 + Math.abs(p.x - fromX);
          if (fs < bestFloorScore) {
            bestFloorScore = fs;
            bestPlat = p;
          }
        }
      }
      if (!bestPlat) return 0;
      var dxG = bestPlat.x - fromX;
      var targetRise = clamp(fromY - (bestPlat.y - PONY_R), 70, 210);
      var vRef = 720;
      var vyEst = 685;
      var disc = Math.max(2500, vyEst * vyEst - 2 * G * targetRise);
      var tFlight = (vyEst + Math.sqrt(disc)) / G;
      var sinA = clamp(dxG / Math.max(120, vRef * tFlight), -Math.sin(maxRad), Math.sin(maxRad));
      return Math.asin(sinA);
    }

    var bestScore = Infinity;
    for (i = 0; i < level.platforms.length; i++) {
      p = level.platforms[i];
      if (p.broken || p.collapsed || p.floor <= fromFloor) continue;
      dy = fromY - p.y;
      if (dy < 50 || dy > 380) continue;
      var distScore = Math.abs(p.x - fromX) + dy * 0.85;
      if (distScore < bestScore) {
        bestScore = distScore;
        bestPlat = p;
      }
    }
    if (!bestPlat) return 0;
    var dx = bestPlat.x - fromX;
    var dyClimb = Math.max(85, (fromY + PONY_R) - bestPlat.y);
    var discA = Math.max(0, V_SLAM * V_SLAM - 2 * G * dyClimb);
    var tFlightA = (V_SLAM + Math.sqrt(discA)) / G;
    var sinReqA = clamp(dx / Math.max(240, V_SLAM * tFlightA), -0.68, 0.68);
    return clamp(Math.asin(sinReqA), -maxRad, maxRad);
  }

  function beginSlamFromAir(pointerX) {
    if (movePhase !== 'AIRBORNE' || launchGraceTimer > 0) return;
    slamWasEarly = airTime < 0.22 && pony.vy < -460;
    movePhase = 'HOVER_BRAKE';
    hoverTimer = HOVER_BRAKE_S;
    onboardSlowTimer = 0;
    slamInitiated = true;
    holdSlamActive = true;
    lastPointerX = pointerX !== undefined ? pointerX : (view.cssW * 0.5);
    aimDragOriginX = lastPointerX;

    // Gentle Red-Heart Magnetism (~10-14px inward nudge over 75ms hover-brake when near red-heart edge!)
    slamMagnetPlat = null;
    slamMagnetShift = 0;
    slamMagnetActive = false;
    var below = findPlatformDirectlyBelow(pony.x, pony.y);
    if (below && below.isFreshFloor) {
      var halfBull = below.effBullW * 0.5 + (below.plat.type === 'seesaw' ? 10 : 6);
      var off = pony.x - below.plat.x;
      var absOff = Math.abs(off);
      if (absOff > halfBull * 0.35 && absOff <= halfBull + BULL_MAGNET_PX) {
        var desiredOff = Math.max(0, halfBull - 4);
        var shiftMag = Math.min(BULL_MAGNET_PX, Math.max(0, absOff - desiredOff));
        if (shiftMag > 0.5) {
          slamMagnetPlat = below.plat;
          slamMagnetShift = (off > 0 ? -1 : 1) * shiftMag;
          slamMagnetActive = true;
        }
      } else if (below.plat.type === 'mover' && absOff <= halfBull + 4) {
        slamMagnetPlat = below.plat;
      }
    }

    pony.vx *= 0.08;
    pony.vy = 0;
    pony.scaleX = 1.16;
    pony.scaleY = 0.88;
    audio.playHoverPing();
    spawnRing(pony.x, pony.y, slamMagnetActive ? 58 : 50, '#FFD166', 2.5, 0.24);
    spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '叮!', '#FFF6D6', '#A6241B');
  }

  function fireAimSquashLaunch() {
    if (movePhase !== 'AIM_SQUASH') return;
    var wasGuided = aimSquashIsGuided;
    var wasAuto = aimSquashAutoGuide;
    if (wasGuided) {
      aimGuideFadeTimer = 0.20;
      aimGuideLastX = pony.x;
      aimGuideLastY = pony.y;
    }
    aimSquashIsGuided = false;
    aimSquashAutoGuide = false;

    var ang = clamp(aimSquashAngle, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
    var v = Math.min(aimSquashSpeed || V_AIM, V_CAP);
    pony.vx = Math.sin(ang) * v;
    pony.vy = -Math.cos(ang) * v;
    pony.squashGroundY = null;
    pony.triggerStretchLaunch(pony.vx, pony.vy);

    aimSquashPlat = null;
    movePhase = 'AIRBORNE';
    launchGraceTimer = 0.065;
    airTime = 0;
    slamWasEarly = false;
    wallBoostUsed = false;
    slamInitiated = false;
    holdSlamActive = false;
    wasAlignedOverHeart = false;
    alignLockPlatFloor = -1;

    if (!wasAuto) {
      tel.aimSquashLaunches += 1;
      progressUrgentOrder('aim_squash_1', 1);
      if (tel.aimSquashLaunches >= 2 && !profile.aimGuideLearned) {
        profile.aimGuideLearned = true;
        Storage.saveProfile(profile);
      }
    }

    audio.playLaunch(1.0, false);
    spawnRing(pony.x, pony.y + 12, 68, '#FFD166', 3.2, 0.30);
    spawnBurst(0, pony.x, pony.y + 14, 12, 70, 220, 3.5, 6.5, 0.45, ['#FFD166', '#FAF0DC']);
  }

  // --- Greedy Wipeout (Splayed hooves, @_@, frown snap, cotton puff, banked #hud-score stays 100% safe!) ---
  function triggerWipeout(plat, hitX, reasonText, causeTag) {
    var wasSmiling = pony.mouthTarget > 0;
    var lostPts = currentPendingTotal();
    tel.wipeouts += 1;
    tel.lostUnbanked += lostPts;
    if (causeTag === 'fall_seesaw') tel.seesawWipeouts += 1;
    if (causeTag) {
      lastCauseHint = causeTag;
      lastCauseTimer = 3.2;
    }

    pony.setSmile(false, 1.3);
    pony.dizzyTimer = 0.85;
    pony.frenzy = false;
    pony.hitstopHold = false;
    pony.squashGroundY = null;
    pony.isGoldenNeedleFlight = false;
    overloadPiercingShot = false;
    pony.injectImpact(1.25, 0, -1);

    pendingBaseScore = 0;
    comboIdx = 0;
    smileChain = 0;
    hotNeedleTimer = 0;
    clearFrenzyAnchors(false);
    audio.setBgmIntensity(1, false);
    audio.playWhimper();

    var awayDir = hitX >= plat.x ? 1 : -1;
    pony.vx = awayDir * 135;
    pony.vy = -560;
    groundedPlat = null;
    aimSquashPlat = null;
    pendingLaunch.active = false;
    movePhase = 'AIRBORNE';
    slamInitiated = false;
    holdSlamActive = false;
    launchGraceTimer = 0.14;

    shakeMag = 6.5;
    spawnBurst(0, pony.x, pony.y, 16, 70, 220, 4.5, 8.5, 0.65, ['#FFFFFF', '#FAF0DC', '#F4E9D2']);
    spawnPopup(pony.x, pony.y - 64, reasonText || (wasSmiling ? '劈叉摔回委屈脸︵!' : '呜啵~ 打滑啦!'), '#FF9F8F', 1.05);
    spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '呜啵~', '#FFF5EE', '#B82118');
    syncHud();
  }

  // --- Magnetic Golden Thread Spool Collection ---
  function magnetizeThreads(radius) {
    var r2 = radius * radius;
    for (var i = 0; i < level.threads.length; i++) {
      var th = level.threads[i];
      if (th.collected) continue;
      var dx = pony.x - th.x;
      var dy = pony.y - th.y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        collectThread(th);
      }
    }
  }

  function collectThread(th) {
    th.collected = true;
    tel.threadsCollected += 1;
    var pts = 45;
    if (comboIdx > 0) {
      pendingBaseScore += pts;
    } else {
      score += pts;
    }
    audio.playThreadCollect();
    spawnBurst(2, th.x, th.y, 8, 50, 160, 3, 5, 0.42, ['#FFD166', '#FFF6E0']);
    spawnPopup(th.x, Math.min(th.y - 24, pony.y - 62), '+' + pts + ' 金线', '#FFE066', 0.85);
    progressUrgentOrder('collect_spools_2', 1);
    syncHud();
  }

  // --- Graded Slam Touchdown Resolution (50ms Bullseye + 28ms Edge-Graze Chain Preservation + Frenzy Backstitch!) ---
  function handleSlamLanding(plat, hitX, surfaceY) {
    pony.x = hitX;
    pony.y = surfaceY - PONY_R;

    // 1. Anti-cheese guard: repeating same/lower floor -> gentle ±10° steer toward next floor (never dead vx = 0!)
    if (plat.floor <= highestSlammedFloor) {
      overloadPiercingShot = false;
      pony.isGoldenNeedleFlight = false;
      audio.playDullBounce();
      pony.injectImpact(0.75, 0, -1);
      var steerAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 10);
      if (Math.abs(steerAng) < 0.05) {
        steerAng = (pony.x < SHAFT_W * 0.5 ? 1 : -1) * (8 * Math.PI / 180);
      }
      var weakSpd = Math.round(V_SLAM * 0.62);
      pony.vx = Math.sin(steerAng) * weakSpd;
      pony.vy = -Math.cos(steerAng) * weakSpd;
      pony.squashGroundY = null;
      movePhase = 'AIRBORNE';
      slamInitiated = false;
      holdSlamActive = false;
      launchGraceTimer = 0.08;
      spawnPopup(pony.x, pony.y - 62, '向上砸新层!', '#EED7A8', 0.9);
      return;
    }

    var bullW = getEffectiveBullseyeWidth(plat);
    var offCenter = hitX - plat.x;
    var absOff = Math.abs(offCenter);
    var isBullseye = absOff <= bullW * 0.5 + 6;

    // 2. Seesaw off-center slam check (center = bullseye, mid-band = tense edge-graze, outer tip = comedy wipeout!)
    if (plat.type === 'seesaw') {
      if (absOff > bullW * 0.5 + 10) {
        var torqueMult = hasPatch('anti_slip') ? 2.2 : 4.8;
        plat.angVel += Math.sign(offCenter) * torqueMult;
        audio.playSeesawCreak(plat.angVel);
        if ((!hasPatch('anti_slip') && absOff > bullW * 0.5 + 22) || absOff > plat.w * 0.38) {
          triggerWipeout(plat, hitX, '砸偏裁缝尺! 劈叉翻车~', 'fall_seesaw');
          return;
        }
        isBullseye = false;
      } else {
        plat.angle = 0;
        plat.angVel = 0;
        isBullseye = true;
      }
    }

    // Valid new higher floor slam!
    highestSlammedFloor = plat.floor;
    currentFloor = plat.floor;
    syncFloorProgress(plat.floor);
    tel.totalSlams += 1;

    var silkLockedNow = false;
    if (plat.type === 'silk') {
      plat.silkLocked = true;
      plat.silkLockX = clamp(offCenter, -plat.w * 0.4, plat.w * 0.4);
      tel.silkLocks += 1;
      silkLockedNow = true;
      audio.playSilkStitchLock();
    }

    // --- Tier 2: Edge-Graze Slam (板面擦边砸中 · 擦边保连带!) ---
    // Preserves active smileChain / comboIdx / pendingBaseScore, gives crisp 28ms hitstop + shortened 250ms Aim-Squash!
    // With "云棉保底" (fluff_bounce), graze also gives full V_SLAM / V_AIM lift AND immediately banks +60 safe score!
    if (!isBullseye) {
      overloadPiercingShot = false;
      pony.isGoldenNeedleFlight = false;
      tel.grazeSlams += 1;
      var hasChain = comboIdx > 0;
      var hasFluffBounce = hasPatch('fluff_bounce');
      if (hasChain) {
        pendingBaseScore += 55;
      } else {
        // Never leave orphan pendingBaseScore at x1: bank straight to safe score!
        score += 40;
        pendingBaseScore = 0;
      }
      if (hasFluffBounce) {
        score += 60;
        triggerScoreBankFlash();
        spawnBankCoins(pony.x, pony.y - 12, 4);
      }

      if (plat.type === 'pincushion') {
        level.triggerPincushionFluff(plat);
      }
      if (plat.type === 'cardboard' || plat.type === 'seesaw' || plat.type === 'silk' || plat.type === 'mover' || plat.type === 'steam') {
        progressUrgentOrder('contraption_bounce', 1);
      }

      // Pin pony into snappy 28ms graze squash hitstop
      hitstopTimer = HITSTOP_GRAZE_S;
      shakeMag = 4.6;
      pony.x = hitX;
      pony.y = surfaceY - PONY_R * 0.78;
      pony.vx = 0;
      pony.vy = 0;
      pony.enterHitstopSquash(surfaceY, false);
      aimSquashAngle = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 16);
      aimDragBaseAngle = aimSquashAngle;

      var grazeAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 10);
      var grazeSpd = hasFluffBounce ? V_SLAM : (slamWasEarly ? V_EARLY_MISS_SLAM : V_GRAZE_SLAM);
      var grazeAimSpd = hasFluffBounce ? V_AIM : V_AIM_GRAZE;

      if (plat.type === 'cardboard') {
        level.breakCardboard(plat, false);
        tel.cardboardSmashes += 1;
        audio.playCardboardBurst();
        spawnBurst(1, plat.x, plat.y + 8, 16, 80, 250, 4.5, 10, 0.58, ['#D9A76A', '#B57F45', '#FAF0DC']);
        spawnRing(pony.x, surfaceY, 70, '#FFE38A', 2.8, 0.28);
        spawnPopup(pony.x, pony.y - 62, hasChain ? '擦边保连 · 纸板砸爆!' : '擦边砸爆纸板!', '#FFE38A', 1.04);
        spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '咔嚓!', '#F6DF96', '#7D4D32');

        pendingLaunch.active = true;
        pendingLaunch.vx = Math.sin(grazeAng) * Math.round(V_BOX * (hasFluffBounce ? 1.02 : 0.94));
        pendingLaunch.vy = -Math.cos(grazeAng) * Math.round(V_BOX * (hasFluffBounce ? 1.02 : 0.94));
        pendingLaunch.canAimSquash = false;
        pendingLaunch.isBullseye = false;
        pendingLaunch.aimDur = AIM_SQUASH_GRAZE_S;
        pendingLaunch.aimSpeed = grazeAimSpd;
        pendingLaunch.plat = plat;
        pendingLaunch.surfaceY = surfaceY;
        pendingLaunch.launchGrace = 0.08;
        movePhase = 'HITSTOP';
        syncHud();
        return;
      }

      if (plat.type === 'steam' && plat.steamActive) {
        tel.steamBlasts += 1;
        audio.playSteamBlast();
        spawnBurst(0, plat.x, surfaceY, 18, 75, 255, 5, 12, 0.58, ['#FFFFFF', '#E6F4F9', '#FFD166']);
        spawnRing(pony.x, surfaceY, 84, '#FFFFFF', 3.4, 0.30);
        spawnPopup(pony.x, pony.y - 62, hasChain ? '擦边保连 · 蒸汽助推!' : '蒸汽助推!', '#FFF6E0', 1.08);

        pendingLaunch.active = true;
        pendingLaunch.vx = Math.sin(grazeAng) * Math.round(V_STEAM * 0.95);
        pendingLaunch.vy = -Math.cos(grazeAng) * Math.round(V_STEAM * 0.95);
        pendingLaunch.canAimSquash = false;
        pendingLaunch.isBullseye = false;
        pendingLaunch.aimDur = AIM_SQUASH_GRAZE_S;
        pendingLaunch.aimSpeed = grazeAimSpd;
        pendingLaunch.plat = plat;
        pendingLaunch.surfaceY = surfaceY;
        pendingLaunch.launchGrace = 0.08;
        movePhase = 'HITSTOP';
        syncHud();
        return;
      }

      audio.playGrazeSlam(comboIdx, hasChain);
      spawnRing(pony.x, surfaceY, 64, '#FFE38A', 2.8, 0.26);
      spawnBurst(0, pony.x, surfaceY, hasFluffBounce ? 15 : 9, 55, 175, 3, 6.2, 0.44, ['#FFE38A', '#FAF0DC', '#FFD0A8']);
      if (hasChain) {
        spawnNoteSparks(pony.x, surfaceY - 12, 2, ['#FFE38A', '#FFF6E0']);
      }

      var grazeMsg = hasFluffBounce
        ? (hasChain ? '云棉保底高弹! +60分' : '云棉保底 +60! 瞄红心翻笑')
        : (hasChain
          ? (silkLockedNow ? '擦边保连 · 金针咬停!' : '擦边保连!')
          : (silkLockedNow ? '擦边起跳 · 金针咬停!' : '擦边弹起! 瞄红心翻笑'));
      spawnPopup(pony.x, pony.y - 62, grazeMsg, '#FFE38A', 1.04);

      pendingLaunch.active = true;
      pendingLaunch.vx = Math.sin(grazeAng) * grazeSpd;
      pendingLaunch.vy = -Math.cos(grazeAng) * grazeSpd;
      pendingLaunch.canAimSquash = hasFluffBounce || !slamWasEarly;
      pendingLaunch.isBullseye = false;
      pendingLaunch.aimDur = AIM_SQUASH_GRAZE_S;
      pendingLaunch.aimSpeed = grazeAimSpd;
      pendingLaunch.plat = plat;
      pendingLaunch.surfaceY = surfaceY;
      pendingLaunch.launchGrace = 0.09;
      movePhase = 'HITSTOP';
      syncHud();
      return;
    }

    // --- Tier 1: Genuine Red-Heart Bullseye (正中红心 · 大笑暴击 / 过载金针穿心!) ---
    var isGoldenNeedleHit = overloadPiercingShot;
    overloadPiercingShot = false;
    pony.isGoldenNeedleFlight = false;

    // Advance 3-stage onboarding cleanly once player lands their first red-heart smile
    if (onboardStage <= 1) {
      onboardStage = 2;
      onboardSlowTimer = 0;
    }

    // 3. Parity toggle (︵ <-> ◡) on every genuine Red-Heart Bullseye!
    // Keeps combo & 3-hit frenzy sizzling in BOTH expressions so players control face parity for 12F customer orders without sacrificing slam flow!
    var wasSmiling = pony.mouthTarget > 0;
    var nextSmile = !wasSmiling;
    pony.setSmile(nextSmile, 1.25);
    tel.smileFlips += 1;
    if (nextSmile) {
      audio.playSmileChirp();
      spawnParticle(3, pony.x - 12, pony.y - 4, -95, -210, 5.5, 0.55, '#5BC0EB');
      spawnNoteSparks(pony.x, pony.y - 16, 3, ['#FFD166', '#FFF6E0', '#FF8D76']);
      spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '翻笑◡!', '#FFF6D6', '#D83A2E');
    } else {
      audio.playWhimper();
      spawnParticle(3, pony.x - 12, pony.y - 4, -85, -195, 6.2, 0.62, '#5BC0EB');
      spawnParticle(3, pony.x + 12, pony.y - 4, 85, -180, 5.4, 0.58, '#8CE0FF');
      spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '翻哭︵!', '#E8F7FF', '#12537A');
    }

    // 4. Combo, Hot Needle 3s Combo Window (+20%), Telemetry & Score Escalation (strictly earned via genuine red-heart hits!)
    var isHotNeedleHit = hotNeedleTimer > 0 && smileChain >= 1;
    var stepGain = plat.type === 'cardboard' ? 2 : 1;
    comboIdx = Math.min(MULTIPLIERS.length - 1, comboIdx + stepGain);
    smileChain += 1;
    if (smileChain > maxSmileChain) maxSmileChain = smileChain;
    hotNeedleTimer = HOT_NEEDLE_WINDOW_S;

    tel.bullseyes += 1;
    var curM = currentMult();
    if (curM > tel.bestComboMult) tel.bestComboMult = curM;

    var enteredFrenzy = false;
    if (smileChain >= 3 && !pony.frenzy) {
      pony.frenzy = true;
      enteredFrenzy = true;
      tel.frenzyCount += 1;
    }

    // Record red-heart anchor for 3-Smile Frenzy "Golden Backstitch" luminous thread spectacle!
    pushFrenzyAnchor(hitX, surfaceY, plat.floor);

    var basePts = 120 + plat.floor * 5;
    if (plat.type === 'cardboard') basePts += 60;
    if (plat.type === 'steam' && plat.steamActive) basePts += 90;

    if (isHotNeedleHit) {
      basePts = Math.round(basePts * 1.20);
      tel.hotNeedleHits += 1;
      audio.playHotNeedleChime(smileChain);
      spawnRing(hitX, surfaceY, 104, '#FF9F1C', 3.4, 0.34);
      spawnBurst(2, hitX, surfaceY - 4, 10, 75, 225, 3.5, 6.5, 0.48, ['#FFE566', '#FF9F1C', '#FFF8D6']);
    }

    // Overload "金针穿心!" Piercing Shot Payoff: +50% Crit (or x2 with golden_needle patch!) + Silk/Cardboard Immunity + Stamp Close-up!
    if (isGoldenNeedleHit) {
      var needleMult = hasPatch('golden_needle') ? 2.0 : 1.5;
      basePts = Math.round(basePts * needleMult);
      tel.goldenNeedleHits += 1;
      plat.goldenReinforced = true;
      if (plat.type === 'silk') {
        plat.silkLocked = true;
        silkLockedNow = true;
      }
      if (plat.type === 'cardboard') {
        plat.collapseTimer = -1;
      }
      audio.playGoldenNeedleCrash();
      spawnRing(hitX, surfaceY, 132, '#FFD166', 4.6, 0.42);
      spawnRing(hitX, surfaceY, 92, '#FF6B57', 3.2, 0.32);
      spawnBurst(2, hitX, surfaceY - 6, 20, 110, 320, 5, 9.5, 0.68, ['#FFD166', '#FFF9E0', '#D83A2E', '#FF8D5C']);
      stampSpotlight.timer = stampSpotlight.maxTimer;
      stampSpotlight.title = '金针穿心!';
      stampSpotlight.sub = hasPatch('golden_needle') ? '穿心翻倍 ×2 · 免疫折滑' : '暴击 +50% · 免疫折滑';
    }

    pendingBaseScore += basePts;

    // Progress Urgent QC Orders (consecutive bullseyes / contraption / overload pierce!)
    progressUrgentOrder('bullseye_chain_2', 0, smileChain);
    if (plat.type === 'cardboard' || plat.type === 'seesaw' || plat.type === 'silk' || plat.type === 'mover' || plat.type === 'steam') {
      progressUrgentOrder('contraption_bounce', 1);
    }
    if (isGoldenNeedleHit) {
      progressUrgentOrder('overload_pierce', 1);
    }

    audio.setBgmIntensity(curM, pony.frenzy);
    if (enteredFrenzy) {
      audio.playFrenzyFanfare();
      spawnNoteSparks(pony.x, pony.y - 18, 5, ['#FFD166', '#FFF6E0', '#FF6B57']);
    }
    if (pony.frenzy) {
      spawnGoldStitchBurst(hitX, surfaceY);
      if (hasPatch('double_stitch')) {
        level.spawnBonusSpools(hitX, surfaceY - 12, plat.floor);
      }
      if (!enteredFrenzy) {
        audio.playFrenzySlamFlourish(smileChain);
      }
    }

    if (plat.type === 'pincushion') {
      level.triggerPincushionFluff(plat);
    }

    // 5. Pin pony into full 50ms HITSTOP deep pancake squash with > < squeeze-joy eyes!
    hitstopTimer = HITSTOP_S;
    shakeMag = isGoldenNeedleHit ? 10.2 : 8.0;
    pony.x = hitX;
    pony.y = surfaceY - PONY_R * 0.72;
    pony.vx = 0;
    pony.vy = 0;
    pony.enterHitstopSquash(surfaceY, true);
    aimSquashAngle = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 18);
    aimDragBaseAngle = aimSquashAngle;

    if (hasPatch('wide_bull')) {
      spawnRing(pony.x, surfaceY, 140, '#FFD166', 3.5, 0.38);
      magnetizeThreads(140);
    } else if (pony.frenzy) {
      magnetizeThreads(115);
    }

    var bullAimDur = (hasPatch('magic_needle') && smileChain >= 3) ? AIM_SQUASH_NEEDLE_S : AIM_SQUASH_BASE_S;

    // Corrugated cardboard center burst: Overload Golden Needle IMMUNIZES fracture (reinforces intact + allows Aim-Squash!)
    if (plat.type === 'cardboard' && !isGoldenNeedleHit) {
      level.breakCardboard(plat, false);
      tel.cardboardSmashes += 1;
      audio.playCardboardBurst();
      spawnBurst(1, plat.x, plat.y + 8, 18, 90, 310, 5, 11, 0.65, ['#D9A76A', '#B57F45', '#FAF0DC']);
      spawnRing(pony.x, surfaceY, 82, '#FFD166', 3.2, 0.30);
      spawnPopup(pony.x, pony.y - 62, '纸板砸爆! ' + (nextSmile ? '笑◡' : '哭︵') + '×' + smileChain, '#FFD166', 1.15);
      spawnBubble(lateralBubbleX(pony.x), pony.y - 56, '咔嚓!', '#F6DF96', '#7D4D32');

      var boxAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 10);
      pendingLaunch.active = true;
      pendingLaunch.vx = Math.sin(boxAng) * V_BOX;
      pendingLaunch.vy = -Math.cos(boxAng) * V_BOX;
      pendingLaunch.canAimSquash = false;
      pendingLaunch.isBullseye = true;
      pendingLaunch.aimDur = bullAimDur;
      pendingLaunch.aimSpeed = V_AIM;
      pendingLaunch.plat = plat;
      pendingLaunch.surfaceY = surfaceY;
      pendingLaunch.launchGrace = 0.08;
      movePhase = 'HITSTOP';
      syncHud();
      return;
    }

    level.stampPlatform(plat, hitX, comboIdx, isGoldenNeedleHit ? '穿心!' : '');

    // Steam iron active blast -> 50ms squash then V_STEAM rocket
    if (plat.type === 'steam' && plat.steamActive) {
      tel.steamBlasts += 1;
      audio.playSteamBlast();
      spawnBurst(0, plat.x, surfaceY, 20, 80, 290, 6, 14, 0.62, ['#FFFFFF', '#E6F4F9', '#FFD166']);
      spawnRing(pony.x, surfaceY, 96, '#FFFFFF', 4, 0.34);
      spawnPopup(pony.x, pony.y - 62, isGoldenNeedleHit ? ('金针蒸汽冲天! ×' + smileChain) : ('蒸汽冲天! ' + (nextSmile ? '笑◡' : '哭︵') + '×' + smileChain), '#FFF6E0', 1.2);

      var stAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 8);
      pendingLaunch.active = true;
      pendingLaunch.vx = Math.sin(stAng) * V_STEAM;
      pendingLaunch.vy = -Math.cos(stAng) * V_STEAM;
      pendingLaunch.canAimSquash = false;
      pendingLaunch.isBullseye = true;
      pendingLaunch.aimDur = bullAimDur;
      pendingLaunch.aimSpeed = V_AIM;
      pendingLaunch.plat = plat;
      pendingLaunch.surfaceY = surfaceY;
      pendingLaunch.launchGrace = 0.08;
      movePhase = 'HITSTOP';
      syncHud();
      return;
    }

    // Genuine Bullseye Red-Heart Slam!
    audio.playSlam(comboIdx, true);
    spawnRing(pony.x, surfaceY, 84, '#FFD166', 3.5, 0.30);
    spawnBurst(0, pony.x, surfaceY, 14, 60, 210, 3, 6.5, 0.45, ['#FFD166', '#D83A2E', '#FAF0DC']);
    spawnNoteSparks(pony.x, surfaceY - 12, 3, ['#FFD166', '#FFE38A', '#FF785A']);

    var faceTag = nextSmile ? '翻笑◡' : '翻哭︵';
    var callout = isGoldenNeedleHit
      ? (isHotNeedleHit
        ? ('金针×热针+20%! ' + faceTag + '×' + smileChain)
        : (plat.type === 'cardboard' ? ('金针穿心 · 纸板不折! ×' + smileChain) : ('金针穿心! ' + faceTag + '×' + smileChain)))
      : (enteredFrenzy
        ? (isHotNeedleHit ? ('热针暴走+20%! ' + faceTag + '×' + smileChain) : ('缝线暴走狂潮! ' + faceTag + '×' + smileChain))
        : (isHotNeedleHit
          ? ('热针+20%! ' + faceTag + '×' + smileChain)
          : (silkLockedNow ? ('正中红心 · 金针咬停! ' + faceTag) : ('红心' + faceTag + '! 连砸×' + smileChain))));
    spawnPopup(pony.x, pony.y - 62, callout, nextSmile ? (isHotNeedleHit ? '#FFE566' : '#FFD166') : '#9BE7FF', (isGoldenNeedleHit || isHotNeedleHit) ? 1.16 : 1.12);

    var recoilAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 12);
    var vLaunch = Math.min(isGoldenNeedleHit ? Math.max(V_SLAM, 1080) : V_SLAM, V_CAP);
    pendingLaunch.active = true;
    pendingLaunch.vx = Math.sin(recoilAng) * vLaunch;
    pendingLaunch.vy = -Math.cos(recoilAng) * vLaunch;
    pendingLaunch.canAimSquash = true;
    pendingLaunch.isBullseye = true;
    pendingLaunch.aimDur = bullAimDur;
    pendingLaunch.aimSpeed = V_AIM;
    pendingLaunch.plat = plat;
    pendingLaunch.surfaceY = surfaceY;
    pendingLaunch.launchGrace = 0.08;
    movePhase = 'HITSTOP';

    syncHud();
  }

  function resolvePendingHitstopLaunch() {
    if (!pendingLaunch.active) return;
    pendingLaunch.active = false;

    var maxGuides = profile.aimGuideLearned ? 1 : 2;
    var wantGuide = !!(
      pendingLaunch.isBullseye &&
      pendingLaunch.canAimSquash &&
      aimGuideRunCount < maxGuides &&
      pendingLaunch.plat &&
      !pendingLaunch.plat.broken &&
      !pendingLaunch.plat.collapsed
    );

    if (pendingLaunch.canAimSquash && (holdSlamActive || wantGuide) && pendingLaunch.plat && !pendingLaunch.plat.broken && !pendingLaunch.plat.collapsed) {
      movePhase = 'AIM_SQUASH';
      aimSquashPlat = pendingLaunch.plat;
      if (wantGuide) {
        aimGuideRunCount += 1;
        aimSquashIsGuided = true;
        aimSquashAutoGuide = !holdSlamActive;
        aimSquashMax = Math.max(pendingLaunch.aimDur || AIM_SQUASH_BASE_S, AIM_SQUASH_GUIDE_S);
      } else {
        aimSquashIsGuided = false;
        aimSquashAutoGuide = false;
        aimSquashMax = pendingLaunch.aimDur || AIM_SQUASH_BASE_S;
      }
      aimSquashSpeed = pendingLaunch.aimSpeed || V_AIM;
      aimSquashTimer = aimSquashMax;
      aimDragOriginX = lastPointerX;
      aimDragBaseAngle = aimSquashAngle;
      lastAimTickBucket = Math.round(aimSquashAngle / 0.17);
      pony.hitstopHold = false;
      pony.vx = 0;
      pony.vy = 0;
      pony.squashGroundY = pendingLaunch.surfaceY;
      audio.playAimTick();
      return;
    }

    pony.y = pendingLaunch.surfaceY - PONY_R;
    pony.squashGroundY = null;
    pony.vx = pendingLaunch.vx;
    pony.vy = pendingLaunch.vy;
    pony.triggerStretchLaunch(pony.vx, pony.vy);
    movePhase = 'AIRBORNE';
    airTime = 0;
    slamWasEarly = false;
    slamInitiated = false;
    holdSlamActive = false;
    wasAlignedOverHeart = false;
    alignLockPlatFloor = -1;
    launchGraceTimer = pendingLaunch.launchGrace;
  }

  // --- Soft Landing Resolution (Defensive Banking + 4F Yellow Pincushion +15% Warm-Cotton Bonus + Gold-Coin Transfer!) ---
  function handleSoftLanding(plat, hitX, surfaceY) {
    pony.x = hitX;
    pony.y = surfaceY - PONY_R;
    pony.vx = 0;
    pony.vy = 0;
    pony.hitstopHold = false;
    pony.squashGroundY = null;
    pony.isGoldenNeedleFlight = false;
    overloadPiercingShot = false;
    hotNeedleTimer = 0;
    wasAlignedOverHeart = false;
    alignLockPlatFloor = -1;

    var isPincushion = plat.type === 'pincushion';
    if (isPincushion) {
      pony.injectImpact(0.82, 0, -1);
      level.triggerPincushionFluff(plat);
      spawnBurst(0, hitX, surfaceY - 2, 12, 40, 145, 4.5, 8.5, 0.58, ['#FFFDF5', '#FFE699', '#F2C55C']);
    } else {
      pony.injectImpact(0.55, 0, -1);
    }

    groundedPlat = plat;
    movePhase = 'GROUNDED';
    airTime = 0;
    slamWasEarly = false;
    slamInitiated = false;
    holdSlamActive = false;
    kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 28);

    currentFloor = plat.floor;
    syncFloorProgress(plat.floor);

    // Defensive banking of live at-risk combo score -> permanently safe #hud-score
    var mult = currentMult();
    var wasFrenzy = pony.frenzy;
    if (pendingBaseScore > 0) {
      var gained = currentPendingTotal(isPincushion);
      score += gained;
      tel.bankedCount += 1;
      tel.bankedTotal += gained;
      if (isPincushion) tel.pincushionBanks += 1;
      pony.shyHugTimer = 0.70;

      var earnedCushion = false;
      if (mult >= 3 && cushions < maxCushions) {
        cushions += 1;
        earnedCushion = true;
        spawnPopup(pony.x, pony.y - 92, '+1 软棉托底枕!', '#FFD166', 1.08);
      }

      if (isPincushion) {
        audio.playPincushionPlop(gained, earnedCushion);
      } else {
        audio.playSoftPlop(gained, earnedCushion);
      }
      spawnBurst(0, pony.x, pony.y, earnedCushion ? 16 : 10, 50, 160, 3.5, 6.5, 0.55, ['#FFD166', '#FAF0DC']);
      spawnNoteSparks(pony.x, pony.y - 14, earnedCushion ? 4 : 3, ['#FFD166', '#FFE699', '#FFF9EE']);
      var bankLabel = isPincushion
        ? ('软枕落袋 +' + gained + ' (+15%)')
        : ('落袋 +' + gained + '分!');
      spawnPopup(pony.x, pony.y - 62, bankLabel, isPincushion ? '#FFF0A8' : '#FFE699', 1.08);
      spawnBankCoins(pony.x, pony.y - 10, Math.min(11, 5 + Math.floor(gained / 140)));
      triggerScoreBankFlash();
      progressUrgentOrder('warm_bank', 1);

      pendingBaseScore = 0;
      comboIdx = 0;
      smileChain = 0;
      pony.frenzy = false;
      clearFrenzyAnchors(wasFrenzy);
      audio.setBgmIntensity(1, false);

      // Complete 3-stage onboarding cleanly once player banks!
      if (onboardStage < 3) {
        onboardStage = 3;
        profile.tutorialDone = true;
        Storage.saveProfile(profile);
      }
    } else {
      // Guarantee zero residual combo/frenzy desync on plain soft landing (preserve current cry/smile face for ribbon orders!)
      if (comboIdx > 0 || smileChain > 0 || pony.frenzy) {
        comboIdx = 0;
        smileChain = 0;
        pony.frenzy = false;
        clearFrenzyAnchors(wasFrenzy);
        audio.setBgmIntensity(1, false);
      }
      if (isPincushion) {
        audio.playPincushionPlop(0, false);
        spawnPopup(pony.x, pony.y - 62, '暖棉软枕 · 落袋+15%', '#FFE699', 0.92);
      } else {
        audio.playSoftPlop(0, false);
      }
    }

    if (peakFloor >= 6 && tel.bullseyes >= 1 && onboardStage < 3) {
      onboardStage = 3;
      profile.tutorialDone = true;
      Storage.saveProfile(profile);
    }

    // Platform-specific soft-land effects (re-stitched cardboard gives a slightly kinder 0.95s launch window)
    if (plat.type === 'cardboard' && plat.collapseTimer < 0) {
      plat.collapseTimer = plat.mendedCount > 0 ? 0.95 : 0.65;
    }

    if (plat.type === 'silk' && !plat.silkLocked && !hasPatch('anti_slip')) {
      silkSlideVx = (hitX >= plat.x ? 1 : -1) * 115;
      tel.silkSkids += 1;
      lastCauseHint = 'fall_silk';
      lastCauseTimer = 3.2;
      audio.playSilkSlide();
    } else {
      silkSlideVx = 0;
    }

    if (plat.type === 'seesaw') {
      var off = hitX - plat.x;
      if (Math.abs(off) > 12) {
        plat.angVel += Math.sign(off) * (hasPatch('anti_slip') ? 0.55 : 1.45);
        audio.playSeesawCreak(plat.angVel);
      }
    }

    syncHud();

    // Plan K2: Only auto-open queued 12F/24F patch on safe warm-yellow pincushion banking (never ambush on regular/hazard decks!)
    if (appState === 'PLAYING' && isPincushion && pendingMilestoneQueue.length > 0) {
      silkSlideVx = 0;
      openPatchSelection(pendingMilestoneQueue.shift(), false);
    }
  }

  // --- 12F Red Ribbon Customer Order Check & Plan K2 (exact cry/smile match triggers huge order jackpot; mismatch stays forgiving!) ---
  function checkMilestoneRibbon() {
    for (var i = 0; i < level.ribbons.length; i++) {
      var rb = level.ribbons[i];
      if (!rb.torn && pony.y <= rb.y && rb.floor >= nextMilestoneFloor) {
        rb.torn = true;
        nextMilestoneFloor = rb.floor + 12;
        carnivalEndFloor = rb.floor + 3;
        carnivalBannerFloor = rb.floor;
        carnivalBannerMax = CARNIVAL_BANNER_S;
        carnivalBannerTimer = CARNIVAL_BANNER_S;
        syncFloorProgress(rb.floor);
        audio.setCarnivalMode(true);
        pendingMilestoneQueue.push(rb.floor);
        audio.playRibbonTear();

        var isSmilingNow = pony.mouthTarget > 0;
        var wantSmile = !!rb.wantSmile;
        var matched = (isSmilingNow === wantSmile);
        carnivalBannerMatched = matched;

        if (matched) {
          var orderBonus = 400 + Math.floor(rb.floor / 12) * 100;
          score += orderBonus;
          tel.ribbonOrdersMatched = (tel.ribbonOrdersMatched || 0) + 1;
          tel.ordersCompleted += 1;
          if (cushions < maxCushions) cushions += 1;
          audio.playOrderComplete();
          triggerScoreBankFlash();
          spawnBankCoins(pony.x, rb.y, 10);
          spawnBurst(2, SHAFT_W * 0.5, rb.y, 34, 100, 320, 5, 10, 0.95, wantSmile ? ['#D83A2E', '#FFD166', '#FAF0DC', '#FFE38A'] : ['#5BC0EB', '#FFD166', '#FAF0DC', '#D83A2E']);
          stampSpotlight.timer = stampSpotlight.maxTimer;
          stampSpotlight.title = wantSmile ? '爆单! 笑脸出货!' : '爆单! 就要哭脸!';
          stampSpotlight.sub = wantSmile
            ? ('客商大赞：嘴角缝得真甜! +' + orderBonus)
            : ('老板娘：照这委屈脸加印! +' + orderBonus);
          carnivalBannerText = '🎉 ' + rb.floor + 'F 爆单出货! ' + (wantSmile ? '笑脸◡' : '哭脸︵') + '正中客单 +' + orderBonus + '!';
          spawnBubble(lateralBubbleX(pony.x), rb.y - 16, '爆单!', '#FFF6D6', wantSmile ? '#D83A2E' : '#12537A');
          spawnPopup(SHAFT_W * 0.5, rb.y - 34, (wantSmile ? '笑脸客单命中 +' : '就要委屈哭脸! 爆单 +') + orderBonus, '#FFE566', 1.15);
        } else {
          tel.ribbonOrdersMissed = (tel.ribbonOrdersMissed || 0) + 1;
          spawnBurst(2, SHAFT_W * 0.5, rb.y, 22, 85, 260, 4.5, 8.5, 0.80, ['#D83A2E', '#FFD166', '#FAF0DC']);
          carnivalBannerText = wantSmile
            ? ('😅 ' + rb.floor + 'F 客商催返工：这张还委屈着呢!')
            : ('😅 ' + rb.floor + 'F 客商退单：太开心啦不够委屈!');
          spawnBubble(lateralBubbleX(pony.x), rb.y - 16, '退单?!', '#FFE8DC', '#9E1B14');
          spawnPopup(SHAFT_W * 0.5, rb.y - 34, rb.floor + 'F 剪彩狂欢! 下次按客单控哭笑赢爆单!', '#FFE699', 1.04);
        }
        syncHud();
        return;
      }
    }
  }

  function openPatchSelection(floorNum, openedManually) {
    syncFloorProgress(floorNum);

    appState = 'PATCH_SELECT';
    dragActive = false;
    activePointerId = null;
    kbChargeActive = false;
    kbChargeDist = 0;
    audio.stopStretch();
    syncHud();

    var all = window.KUKU_PATCHES;
    var unowned = [];
    for (var i = 0; i < all.length; i++) {
      if (!ownedPatches[all[i].id]) unowned.push(all[i]);
    }

    // Unified +800 bonus card & genuine post-60F fallbacks (deterministic runRng + zero-widow copy!)
    var pair = [];
    if (unowned.length >= 2) {
      var a = Math.floor(runRng() * unowned.length);
      var b = (a + 1 + Math.floor(runRng() * (unowned.length - 1))) % unowned.length;
      pair.push(unowned[a], unowned[b]);
    } else if (unowned.length === 1) {
      pair.push(unowned[0], {
        id: 'bonus_score',
        icon: '金',
        name: '金线大赏',
        desc: '立即入账 +800 分，再补 +1 层托底软枕'
      });
    } else {
      pair.push(
        { id: 'bonus_score', icon: '金', name: '金线大赏', desc: '立即入账 +800 分，再补 +1 层托底软枕' },
        { id: 'bonus_cushion', icon: '枕', name: '锦缎加枕', desc: '立刻补满托底软枕，大幅推退剪刀红潮' }
      );
    }

    activePatchChoices = pair;
    patchMilestoneText.textContent = '已剪破 ' + floorNum + ' 层红绸（最高 ' + peakFloor + ' 层）！挑一件工坊暗线强化';

    var lockMs = openedManually ? PATCH_MANUAL_LOCK_MS : PATCH_AUTO_LOCK_MS;
    patchLockUntil = performance.now() + lockMs;
    patchLockHint.textContent = '红绸飘落中…请看清再点';

    for (var c = 0; c < 2; c++) {
      var card = patchCards[c];
      var item = pair[c];
      card.classList.add('is-locked');
      card.querySelector('.patch-icon').textContent = item.icon;
      card.querySelector('.patch-name').textContent = item.name;
      card.querySelector('.patch-desc').textContent = item.desc;
    }

    overlayPatch.classList.remove('is-hidden');

    if (patchLockTimerId) clearTimeout(patchLockTimerId);
    patchLockTimerId = setTimeout(function () {
      patchLockTimerId = 0;
      for (var k = 0; k < 2; k++) {
        patchCards[k].classList.remove('is-locked');
      }
      patchLockHint.textContent = '轻点一张改件卡立刻生效';
    }, lockMs + 5);
  }

  function applyPatchChoice(index) {
    if (appState !== 'PATCH_SELECT') return;
    if (performance.now() < patchLockUntil) return;
    var chosen = activePatchChoices[index];
    if (!chosen) return;

    // Mandate C2: proactively unlock & resume audio in case tab backgrounded during patch selection!
    audio.unlock(true);
    audio.resume(true);

    if (chosen.id === 'bonus_score') {
      score += 800;
      cushions = Math.min(maxCushions, cushions + 1);
      triggerScoreBankFlash();
    } else if (chosen.id === 'bonus_cushion') {
      cushions = maxCushions;
      tideY += 180;
    } else {
      ownedPatches[chosen.id] = true;
      if (chosen.id === 'thick_cushion') {
        maxCushions = 3;
        cushions = Math.min(maxCushions, cushions + 1);
      }
      textures.refreshLeftShelf(ownedPatches);
    }

    overlayPatch.classList.add('is-hidden');
    appState = 'PLAYING';
    lastFrameMs = 0;
    canvasInputLockUntil = performance.now() + PATCH_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    resumeGraceTimer = RESUME_GRACE_S;

    // Keep grounded landing completely stable after picking upgrade
    silkSlideVx = 0;
    if (movePhase === 'GROUNDED' && groundedPlat) {
      if (groundedPlat.type === 'cardboard') groundedPlat.collapseTimer = groundedPlat.mendedCount > 0 ? 0.95 : 0.65;
      if (groundedPlat.type === 'seesaw') {
        groundedPlat.angle *= 0.25;
        groundedPlat.angVel = 0;
      }
    }

    floatProtectTimer = 0.55;
    if (movePhase !== 'GROUNDED') {
      if (movePhase === 'SLAM_DIVE' || movePhase === 'HOVER_BRAKE' || movePhase === 'HITSTOP' || movePhase === 'AIM_SQUASH') {
        pendingLaunch.active = false;
        aimSquashPlat = null;
        hitstopTimer = 0;
        pony.hitstopHold = false;
        pony.squashGroundY = null;
        movePhase = 'AIRBORNE';
        slamInitiated = false;
        holdSlamActive = false;
      }
      pony.vy = Math.min(pony.vy, -260);
    }

    audio.playPatchPick();
    spawnRing(pony.x, pony.y, 88, '#FFD166', 3.5, 0.40);
    spawnPopup(pony.x, pony.y - 50, '已缝装：' + chosen.name, '#FFD166', 1.12);
    syncHud();
  }

  // --- Scissors Red Tide Rescue / Settlement ---
  function handleTideContact() {
    if (cushions > 0) {
      cushions -= 1;
      tel.cushionSaves += 1;
      audio.playCushionSave();

      pony.y = tideY - PONY_R - 8;
      pony.vy = -1040;
      pony.vx = clamp((SHAFT_W * 0.5 - pony.x) * 1.4, -220, 220);
      pony.hitstopHold = false;
      pony.squashGroundY = null;
      overloadPiercingShot = false;
      pony.isGoldenNeedleFlight = false;
      hotNeedleTimer = 0;
      pony.triggerStretchLaunch(pony.vx, pony.vy);
      groundedPlat = null;
      aimSquashPlat = null;
      pendingLaunch.active = false;
      hitstopTimer = 0;
      movePhase = 'AIRBORNE';
      airTime = 0;
      slamWasEarly = false;
      slamInitiated = false;
      holdSlamActive = false;
      launchGraceTimer = 0.14;
      tideY += 155;

      if (hasPatch('magic_needle') && comboIdx > 0) {
        comboIdx = Math.max(1, Math.floor(comboIdx * 0.6));
        if (comboIdx < 3) {
          pony.frenzy = false;
          smileChain = Math.min(smileChain, 2);
          clearFrenzyAnchors(false);
        }
        audio.setBgmIntensity(currentMult(), pony.frenzy);
        spawnPopup(pony.x, pony.y - 62, '神针软枕救场! 保留倍率', '#FFD166', 1.12);
      } else {
        tel.lostUnbanked += currentPendingTotal();
        pendingBaseScore = 0;
        comboIdx = 0;
        smileChain = 0;
        pony.frenzy = false;
        pony.setSmile(false, 0.9);
        clearFrenzyAnchors(false);
        audio.setBgmIntensity(1, false);
        spawnPopup(pony.x, pony.y - 62, '软棉枕托底救场!', '#FFD166', 1.12);
      }

      spawnBurst(0, pony.x, tideY - 120, 22, 90, 270, 5, 10, 0.72, ['#FFF9EE', '#F2C55C', '#D83A2E']);
      shakeMag = 7.0;
      syncHud();
      return;
    }

    if (lastCauseTimer > 0) {
      tel.deathCause = lastCauseHint;
    } else {
      tel.deathCause = 'tide';
    }
    overloadPiercingShot = false;
    pony.isGoldenNeedleFlight = false;
    hotNeedleTimer = 0;
    tel.lostUnbanked += currentPendingTotal();
    pendingBaseScore = 0;
    comboIdx = 0;
    smileChain = 0;
    clearFrenzyAnchors(false);
    enterResultState();
  }

  function enterResultState() {
    appState = 'RESULT';
    dragActive = false;
    activePointerId = null;
    kbChargeActive = false;
    pendingLaunch.active = false;
    audio.stopStretch();
    audio.stopBgm(); // Mandate C2: cleanly stop BGM on Result receipt!
    audio.setBgmIntensity(1, false);
    audio.playWhimper();

    // Update persistent profile safely via getSafeStorage()
    var isDaily = gameMode === 'daily';
    var prevBestFloor = profile.bestFloor;
    var prevBestScore = profile.bestScore;
    profile.totalGames += 1;
    profile.totalSmiles += tel.smileFlips;
    profile.totalOrdersCompleted = (profile.totalOrdersCompleted || 0) + tel.ordersCompleted;
    if (tel.bestComboMult > profile.bestComboMult) {
      profile.bestComboMult = tel.bestComboMult;
    }
    var beatFloor = peakFloor > prevBestFloor && peakFloor > 0;
    var beatScore = score > prevBestScore && score > 0;
    if (beatFloor) profile.bestFloor = peakFloor;
    if (beatScore) profile.bestScore = score;

    var dailyRes = isDaily ? Storage.recordDailyRun(profile, peakFloor, score) : null;

    var newlyUnlocked = Storage.evaluateUnlocks(profile);
    newlyUnlockedIds = [];
    for (var nu = 0; nu < newlyUnlocked.length; nu++) {
      newlyUnlockedIds.push(newlyUnlocked[nu].id);
    }
    Storage.saveProfile(profile);
    textures.refreshRightShelf(Storage.FELT_SKINS, profile.unlockedSkins, profile.activeSkin);

    // 8-Tier Factory Quality-Inspection Red Stamp (unified on peakFloor!)
    var stampObj = Storage.getStampForFloor(peakFloor);
    var receiptNum = String(profile.totalGames).padStart ? String(profile.totalGames).padStart(3, '0') : ('00' + profile.totalGames).slice(-3);
    if (isDaily && dailyRes) {
      resultCodeEl.textContent = '今日加急 · ' + currentDateKey + ' · 第' + dailyRes.record.runs + '冲';
    } else {
      resultCodeEl.textContent = 'NO.' + receiptNum + ' · 工坊质检回执单';
    }
    resultStampLabelEl.textContent = stampObj.label;
    resultStampSubEl.textContent = stampObj.sub;

    var heading = '反嘴小马掉进剪刀堆啦';
    if (peakFloor >= 56) heading = '绝版国宝福马诞生！';
    else if ((tel.ribbonOrdersMatched || 0) >= 1) heading = '错版爆单，全网求返单！';
    else if (peakFloor >= 30) heading = '全网疯抢的错版萌马！';
    else if (peakFloor >= 12) heading = '红绸已破，手感渐入佳境！';
    else if (tel.smileFlips >= 1) heading = '哭笑翻得越来越顺手啦！';

    resultHeadingEl.textContent = heading;
    resFloorEl.textContent = peakFloor + '层';
    resScoreEl.textContent = String(score);
    if (isDaily && dailyRes) {
      if (resBestLabelEl) resBestLabelEl.textContent = '今日最佳';
      resBestEl.textContent = String(dailyRes.record.bestScore);
    } else {
      if (resBestLabelEl) resBestLabelEl.textContent = '历史最高';
      resBestEl.textContent = String(profile.bestScore);
    }
    resChainEl.textContent = maxSmileChain + '连';

    // Dynamic 1-3 Red-Gold Wax-Seal Highlight Medals
    if (resultMedalsEl) {
      resultMedalsEl.innerHTML = '';
      var medals = Storage.buildHighlightMedals(tel, peakFloor, score, maxSmileChain, isDaily);
      for (var mi = 0; mi < medals.length; mi++) {
        var md = medals[mi];
        var pill = document.createElement('span');
        pill.className = 'wax-medal tier-' + (md.tier || 'crimson');
        var dot = document.createElement('span');
        dot.className = 'wax-seal-dot';
        dot.textContent = md.icon;
        var txt = document.createElement('span');
        txt.textContent = md.label;
        pill.appendChild(dot);
        pill.appendChild(txt);
        resultMedalsEl.appendChild(pill);
      }
    }

    // Telemetry-driven comedy receipt recap & prioritized next-milestone gap hook
    resultRecapEl.textContent = Storage.buildTelemetryRecap(tel, peakFloor, score);
    if (isDaily && dailyRes && dailyRes.beatDailyScore && score > 0) {
      resultHookEl.textContent = '刷新今日加急榜 ' + score + ' 分！一键重刷同款还能再冲高！';
    } else {
      resultHookEl.textContent = Storage.buildNextGoalHook(profile, peakFloor, score, newlyUnlocked, beatFloor, beatScore);
    }

    if (btnRestart) {
      btnRestart.textContent = isDaily ? '重刷今日同款' : '再弹一局';
    }
    if (btnSwitchMode) {
      btnSwitchMode.textContent = isDaily ? '回常规' : '今日加急';
    }

    // Prepare interactive embroidery hoop mini pony with active felt colorway (smiles whenever flipped >= 1 time!)
    hoopPony.reset(0, 0);
    hoopPony.setSkin(Storage.getSkinById(profile.activeSkin));
    hoopPony.setSmile(tel.smileFlips >= 1 || maxSmileChain >= 1, 1.0);
    hoopPony.frenzy = maxSmileChain >= 3;
    hoopParticles.length = 0;

    // 350ms click-through lock on result modal so mid-action taps never accidentally restart!
    resultLockUntil = performance.now() + MODAL_CLICK_LOCK_MS;
    if (btnRestart) btnRestart.classList.add('is-locked');
    if (btnSwitchMode) btnSwitchMode.classList.add('is-locked');
    if (resultLockTimerId) clearTimeout(resultLockTimerId);
    resultLockTimerId = setTimeout(function () {
      resultLockTimerId = 0;
      if (btnRestart) btnRestart.classList.remove('is-locked');
      if (btnSwitchMode) btnSwitchMode.classList.remove('is-locked');
    }, MODAL_CLICK_LOCK_MS + 5);

    refreshAllSwatchBars();
    syncTitleUi();
    overlayResult.classList.remove('is-hidden');
    resizeStage();
    syncHud();
  }

  // --- Swept CCD Physics Sub-Step ---
  function stepSimulation(simDt, realDt) {
    onboardAnimPhase += realDt * 3.2;

    if (lastCauseTimer > 0) {
      lastCauseTimer = Math.max(0, lastCauseTimer - realDt);
    }

    // 1. Real-time timers (always advance on realDt)
    if (launchGraceTimer > 0) launchGraceTimer = Math.max(0, launchGraceTimer - realDt);
    if (pantLockTimer > 0) pantLockTimer = Math.max(0, pantLockTimer - realDt);
    if (floatProtectTimer > 0) floatProtectTimer = Math.max(0, floatProtectTimer - realDt);
    if (resumeGraceTimer > 0) resumeGraceTimer = Math.max(0, resumeGraceTimer - realDt);
    if (alignPulseTimer > 0) alignPulseTimer = Math.max(0, alignPulseTimer - realDt);
    if (aimGuideFadeTimer > 0) aimGuideFadeTimer = Math.max(0, aimGuideFadeTimer - realDt);
    if (overloadGuideTimer > 0) overloadGuideTimer = Math.max(0, overloadGuideTimer - realDt);
    if (stampSpotlight.timer > 0) stampSpotlight.timer = Math.max(0, stampSpotlight.timer - realDt);
    if (carnivalBannerTimer > 0) carnivalBannerTimer = Math.max(0, carnivalBannerTimer - realDt);
    if (orderRevealTimer > 0) {
      orderRevealTimer = Math.max(0, orderRevealTimer - realDt);
      if (orderRevealTimer <= 0) {
        syncOrderExpandState();
      }
    }
    if (orderCompleteTimer > 0) {
      orderCompleteTimer = Math.max(0, orderCompleteTimer - realDt);
      if (orderCompleteTimer <= 0) {
        pickNextUrgentOrder();
      }
    }
    if (movePhase === 'AIRBORNE') airTime += realDt;

    // 2. Scissors Red Tide strictly advances on realDt (0% during resume grace, 20% while pulling/aiming!)
    scissorsAnim += realDt * 4.5;
    if (tideActive && appState === 'PLAYING') {
      var vTide = Math.min(84, 24 + peakFloor * 0.80);
      var tideMult = 1.0;
      if (resumeGraceTimer > 0) {
        tideMult = 0.0;
      } else if (isPlayerAimingLaunch()) {
        tideMult = TIDE_AIM_SLOW_FACTOR;
      }
      tideY -= vTide * tideMult * realDt;
      // Smooth wide rubber-band only when > 460px below viewport bottom (keeps distance readout genuinely dynamic!)
      var maxLagY = camY + view.viewLogH + 460;
      if (tideY > maxLagY) {
        tideY -= Math.min(tideY - maxLagY, 240 * realDt);
      }
    }

    // 3. Non-blocking 50ms HITSTOP freeze (sets simDt = 0; keeps keyboard steering & deck springs alive!)
    var inHitstop = false;
    if (hitstopTimer > 0) {
      inHitstop = true;
      hitstopTimer = Math.max(0, hitstopTimer - realDt);
      if (hitstopTimer <= 0 && movePhase === 'HITSTOP') {
        resolvePendingHitstopLaunch();
        inHitstop = false;
      }
    }

    // 4. Keyboard Continuous Controls (supports A/D steering even during 50ms HITSTOP!)
    updateKeyboardControls(realDt);

    // 5. Stage 1 Diegetic Onboarding: soft 0.42x slow-mo when first passing over Floors 1-3 widened red heart
    if (onboardStage === 1 && movePhase === 'AIRBORNE' && !onboardSlowTriggered && tel.bullseyes === 0) {
      var candFloors = [1, 2, 3];
      for (var cf = 0; cf < candFloors.length; cf++) {
        var fp = findPlatformByFloor(candFloors[cf]);
        if (fp && !fp.broken && !fp.collapsed && fp.floor > highestSlammedFloor) {
          var obBullW = getEffectiveBullseyeWidth(fp);
          if (pony.y < fp.y - 20 && pony.y > fp.y - 200 && Math.abs(pony.x - fp.x) <= obBullW * 0.5 + 24 && pony.vy > -380) {
            onboardSlowTriggered = true;
            onboardSlowFloor = fp.floor;
            onboardSlowTimer = 1.65;
            break;
          }
        }
      }
    }
    if (onboardSlowTimer > 0) {
      onboardSlowTimer = Math.max(0, onboardSlowTimer - realDt);
      if (movePhase !== 'AIRBORNE' || onboardStage >= 2) {
        onboardSlowTimer = 0;
      }
    }

    // 7. Phase-specific Effective Sim Clock (0 during HITSTOP, 0.18x in AIM_SQUASH, 0.42x in Stage 1 onboarding)
    var effectiveSimDt = inHitstop ? 0 : simDt;
    if (!inHitstop) {
      if (movePhase === 'AIM_SQUASH') {
        effectiveSimDt = simDt * AIM_SLOW_SCALE;
      } else if (onboardSlowTimer > 0 && movePhase === 'AIRBORNE') {
        effectiveSimDt = simDt * ONBOARD_SLOW_SCALE;
      }
    }

    // Update level platforms (realDt springs keep rebounding smoothly even during 50ms HITSTOP!)
    if (hotNeedleTimer > 0 && effectiveSimDt > 0) {
      hotNeedleTimer = Math.max(0, hotNeedleTimer - effectiveSimDt);
    }
    level.update(effectiveSimDt, realDt, Math.max(camY + view.viewLogH, tideY), function (collapsedPlat) {
      audio.playCardboardBurst();
      spawnBurst(1, collapsedPlat.x, collapsedPlat.y + 8, 14, 70, 220, 4.5, 9.5, 0.58, ['#D9A76A', '#B57F45', '#FAF0DC']);
      spawnBubble(lateralBubbleX(collapsedPlat.x), collapsedPlat.y - 14, '咔嚓!', '#F6DF96', '#7D4D32');
    }, function (repairedPlat) {
      var inView = repairedPlat.y >= camY - 120 && repairedPlat.y <= camY + view.viewLogH + 120;
      if (inView) {
        audio.playSilkStitchLock();
        spawnRing(repairedPlat.x, repairedPlat.y + 8, 52, '#FFE38A', 2.2, 0.26);
        spawnBurst(2, repairedPlat.x, repairedPlat.y + 6, 8, 45, 145, 3.0, 5.5, 0.42, ['#FFD166', '#FFF6D6', '#D9A76A']);
        spawnBubble(lateralBubbleX(repairedPlat.x), repairedPlat.y - 14, '缝好!', '#FFF6D6', '#8F5608');
      }
      if (movePhase === 'GROUNDED' && groundedPlat) {
        kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, groundedPlat.floor, 28);
      }
    });

    if (inHitstop) {
      // Keep squashed pony pinned seamlessly onto recoiling platform deck during 50ms HITSTOP!
      if (pendingLaunch.active && pendingLaunch.plat && !pendingLaunch.plat.broken && !pendingLaunch.plat.collapsed) {
        var hsY = level.getSurfaceYAt(pendingLaunch.plat, pony.x);
        pendingLaunch.surfaceY = hsY;
        pony.y = hsY - PONY_R * 0.72;
        pony.squashGroundY = hsY;
      }
      pony.update(0, realDt);
      updateCamera(realDt);
      return;
    }

    if (movePhase === 'GROUNDED' && groundedPlat) {
      if (groundedPlat.collapsed || groundedPlat.broken) {
        groundedPlat = null;
        movePhase = 'AIRBORNE';
      } else {
        pony.x += groundedPlat.vx * effectiveSimDt;

        if (groundedPlat.type === 'silk' && !groundedPlat.silkLocked && !hasPatch('anti_slip')) {
          if (Math.abs(silkSlideVx) > 2) {
            pony.x += silkSlideVx * effectiveSimDt;
            silkSlideVx *= Math.exp(-effectiveSimDt * 1.15);
          }
        }

        if (groundedPlat.type === 'seesaw') {
          var off = pony.x - groundedPlat.x;
          var resist = hasPatch('anti_slip') ? 0.40 : 1.0;
          groundedPlat.angVel += (off * 0.032 * resist) * effectiveSimDt;
          pony.x += Math.sin(groundedPlat.angle) * 280 * effectiveSimDt;
          if (Math.abs(groundedPlat.angle) > 0.46) {
            triggerWipeout(groundedPlat, pony.x, '裁缝尺翘翻啦! 呜啵~', 'fall_seesaw');
          }
        }

        if (movePhase === 'GROUNDED' && groundedPlat) {
          if (groundedPlat.type === 'steam' && groundedPlat.steamActive) {
            tel.steamBlasts += 1;
            progressUrgentOrder('contraption_bounce', 1);
            audio.playSteamBlast();
            pony.vx = 0;
            pony.vy = -V_STEAM;
            pony.triggerStretchLaunch(0, -V_STEAM);
            groundedPlat = null;
            movePhase = 'AIRBORNE';
            launchGraceTimer = 0.08;
            spawnBurst(0, pony.x, pony.y + 18, 16, 70, 240, 5, 11, 0.55, ['#FFFFFF', '#E6F4F9']);
          } else {
            pony.x = clamp(pony.x, WALL_PAD + PONY_R, SHAFT_W - WALL_PAD - PONY_R);
            var halfEdge = groundedPlat.w * 0.5 + 10;
            if (Math.abs(pony.x - groundedPlat.x) > halfEdge) {
              groundedPlat = null;
              movePhase = 'AIRBORNE';
              pony.vx = silkSlideVx;
              pony.vy = 20;
            } else {
              pony.y = level.getSurfaceYAt(groundedPlat, pony.x) - PONY_R;
            }
          }
        }
      }

      // Overload red-zone timeout check (> overloadStartPx for > 3.20s -> safe in-place deflate!)
      if (movePhase === 'GROUNDED' && (dragActive || kbChargeActive)) {
        var curDist = dragActive ? Math.hypot(dragStartX - dragCurrX, dragStartY - dragCurrY) : kbChargeDist;
        if (curDist > getOverloadStartPx()) {
          overloadTimer += realDt;
          if (overloadTimer > OVERLOAD_TIMEOUT_S) {
            triggerOverloadDeflate();
          }
        } else {
          overloadTimer = Math.max(0, overloadTimer - realDt * 2.5);
        }
      }
    } else if (movePhase === 'HOVER_BRAKE') {
      hoverTimer -= realDt;
      var magnetStepX = 0;
      if (slamMagnetActive && Math.abs(slamMagnetShift) > 0.05) {
        magnetStepX = slamMagnetShift * clamp(realDt / HOVER_BRAKE_S, 0, 1);
      }
      if (slamMagnetPlat && slamMagnetPlat.type === 'mover' && !slamMagnetPlat.broken) {
        magnetStepX += slamMagnetPlat.vx * effectiveSimDt * 0.85;
      }
      pony.x = clamp(pony.x + pony.vx * effectiveSimDt + magnetStepX, WALL_PAD + PONY_R, SHAFT_W - WALL_PAD - PONY_R);
      if (hoverTimer <= 0) {
        movePhase = 'SLAM_DIVE';
        pony.vx = 0;
        pony.vy = V_DOWN;
        pony.scaleX = 0.72;
        pony.scaleY = 1.36;
        slamMagnetActive = false;
        slamMagnetShift = 0;
      }
    } else if (movePhase === 'AIM_SQUASH') {
      aimSquashTimer -= realDt;
      if (aimSquashPlat && !aimSquashPlat.broken && !aimSquashPlat.collapsed) {
        pony.x = clamp(pony.x + aimSquashPlat.vx * effectiveSimDt, WALL_PAD + PONY_R, SHAFT_W - WALL_PAD - PONY_R);
        var sy = level.getSurfaceYAt(aimSquashPlat, pony.x);
        pony.y = sy - PONY_R * 0.72;
        pony.squashGroundY = sy;
      }
      if (aimSquashTimer <= 0 || (!holdSlamActive && !aimSquashAutoGuide)) {
        fireAimSquashLaunch();
      }
    } else if (movePhase === 'AIRBORNE' || movePhase === 'SLAM_DIVE') {
      var prevX = pony.x;
      var prevBottom = pony.y + PONY_R;

      if (movePhase === 'AIRBORNE') {
        var grav = (floatProtectTimer > 0 || resumeGraceTimer > 0) ? G * 0.30 : G;
        pony.vy += grav * effectiveSimDt;
        if (pony.vy < -V_CAP) pony.vy = -V_CAP;
        if (pony.vy > 1350) pony.vy = 1350;
      }

      pony.x += pony.vx * effectiveSimDt;
      pony.y += pony.vy * effectiveSimDt;

      // Overload Golden Needle streaming sparkle tail embers while airborne / diving!
      if (overloadPiercingShot) {
        needleTailEmitTimer -= realDt;
        if (needleTailEmitTimer <= 0) {
          needleTailEmitTimer = 0.028;
          spawnParticle(2, pony.x + (Math.random() - 0.5) * 10, pony.y + 8, -pony.vx * 0.15 + (Math.random() - 0.5) * 55, -pony.vy * 0.12 + 30, 3.6 + Math.random() * 2.2, 0.30, Math.random() > 0.4 ? '#FFD166' : '#FFF9E0');
        }
      }

      // Mid-air Red-Heart Alignment Brass Thimble Lock-On Tick (180ms cooldown + bright gold pulse ring!)
      if (movePhase === 'AIRBORNE' && launchGraceTimer <= 0 && pony.vy > -340) {
        var alignDrop = findPlatformDirectlyBelow(pony.x, pony.y);
        var alignedNow = !!(alignDrop && alignDrop.isFreshFloor && alignDrop.onBullseye);
        if (alignedNow && (!wasAlignedOverHeart || alignLockPlatFloor !== alignDrop.plat.floor)) {
          audio.playAlignTick();
          alignPulseTimer = 0.30;
          alignLockPlatFloor = alignDrop.plat.floor;
          spawnRing(alignDrop.plat.x, alignDrop.surfaceY + 2, alignDrop.effBullW * 0.55 + 16, '#FFE38A', 2.4, 0.24);
        }
        wasAlignedOverHeart = alignedNow;
        if (!alignedNow) alignLockPlatFloor = -1;
      }

      var minWallX = WALL_PAD + PONY_R;
      var maxWallX = SHAFT_W - WALL_PAD - PONY_R;
      if (pony.x < minWallX) {
        pony.x = minWallX;
        applyWallBounce(1);
      } else if (pony.x > maxWallX) {
        pony.x = maxWallX;
        applyWallBounce(-1);
      }

      // 18F+ Embossed Brass Giant Button Bumpers: buoyant "叮咚!" pinball bounce + 2 golden spools + micro-shake!
      for (var bi = 0; bi < level.bumpers.length; bi++) {
        var bm = level.bumpers[bi];
        if (bm.hitCooldown > 0) continue;
        var bdx = pony.x - bm.x;
        var bdy = pony.y - bm.y;
        var bDist = Math.hypot(bdx, bdy);
        var hitRad = PONY_R + bm.r;
        if (bDist <= hitRad) {
          var nx = bDist > 0.01 ? (bdx / bDist) : (pony.x < SHAFT_W * 0.5 ? 1 : -1);
          var ny = bDist > 0.01 ? (bdy / bDist) : -1;
          pony.x = clamp(bm.x + nx * (hitRad + 2), minWallX, maxWallX);
          pony.y = bm.y + ny * (hitRad + 2);

          var isNeedleBump = overloadPiercingShot;
          var boostVy = isNeedleBump ? -1020 : -890;
          var horizKick = clamp(nx * 290 + (bm.x < SHAFT_W * 0.5 ? 68 : -68), -340, 340);
          pony.vx = horizKick;
          pony.vy = Math.max(-V_CAP, Math.min(pony.vy, boostVy));
          pony.injectImpact(1.05, nx, ny);
          if (movePhase === 'SLAM_DIVE') {
            movePhase = 'AIRBORNE';
            slamInitiated = false;
            holdSlamActive = false;
          }
          launchGraceTimer = Math.max(launchGraceTimer, 0.05);

          bm.hitCooldown = 0.28;
          bm.hitCount += 1;
          bm.pulse = 1.0;
          tel.bumperHits += 1;

          var bPts = isNeedleBump ? 140 : 90;
          if (comboIdx > 0) pendingBaseScore += bPts;
          else score += bPts;

          var droppedSpools = false;
          if (!bm.spoolsDropped) {
            bm.spoolsDropped = true;
            droppedSpools = true;
            level.spawnBumperSpools(bm.x, bm.y, bm.floor);
          }

          progressUrgentOrder('contraption_bounce', 1);
          audio.playBrassButtonDing(bm.hitCount, isNeedleBump);
          shakeMag = Math.max(shakeMag, isNeedleBump ? 6.2 : 4.8);
          spawnRing(bm.x, bm.y, 76, '#FFD166', 3.2, 0.30);
          spawnBurst(2, bm.x, bm.y, 12, 70, 220, 3.5, 6.8, 0.50, ['#FFD166', '#FFF6D6', '#E2B44E', '#D83A2E']);
          spawnNoteSparks(bm.x, bm.y - 10, 2, ['#FFD166', '#FFF6E0']);
          spawnPopup(
            bm.x,
            bm.y - 46,
            isNeedleBump ? ('金针撞铜扣! +' + bPts) : (droppedSpools ? '铜纽扣叮咚! 炸2金线' : ('铜扣二连弹! +' + bPts)),
            '#FFE566',
            1.08
          );
          spawnBubble(lateralBubbleX(pony.x), pony.y - 54, '叮咚!', '#FFF6D6', '#8F5608');
          syncHud();
          break;
        }
      }

      // 20F / 40F Boss Inspection Rotating Golden Embroidery Rings ("金环加冕 · 在途分 ×1.5!")
      for (var gi = 0; gi < level.goldRings.length; gi++) {
        var gr = level.goldRings[gi];
        if (gr.passed) continue;
        var gdx = (pony.x - gr.x) / 1.15;
        var gdy = pony.y - gr.y;
        if (Math.hypot(gdx, gdy) <= gr.rx + 12) {
          gr.passed = true;
          gr.burstAnim = 1.0;
          tel.goldRingsPassed += 1;

          var crownMsg = '金环加冕 · 在途分 ×1.5!';
          if (pendingBaseScore > 0) {
            pendingBaseScore = Math.round(pendingBaseScore * 1.5);
            score += 180;
            triggerScoreBankFlash();
          } else {
            score += 360;
            comboIdx = Math.max(comboIdx, 1);
            pendingBaseScore = 160;
            pony.setSmile(true, 1.15);
            audio.setBgmIntensity(currentMult(), pony.frenzy);
            triggerScoreBankFlash();
            crownMsg = '金环加冕 · +360 并启×1.5!';
          }
          hotNeedleTimer = Math.max(hotNeedleTimer, HOT_NEEDLE_WINDOW_S);

          audio.playGoldRingCrown();
          shakeMag = Math.max(shakeMag, 6.5);
          spawnRing(gr.x, gr.y, 138, '#FFD166', 4.4, 0.44);
          spawnRing(gr.x, gr.y, 92, '#FFF9E0', 2.8, 0.32);
          spawnBurst(2, gr.x, gr.y, 28, 100, 320, 4.5, 9.5, 0.85, ['#FFD166', '#FFF6D6', '#D83A2E', '#FF9F1C']);
          spawnBurst(0, gr.x, gr.y, 12, 60, 200, 3.0, 6.0, 0.56, ['#FFFDF0', '#FFD166']);
          spawnNoteSparks(gr.x, gr.y - 12, 5, ['#FFD166', '#FFF6E0', '#FF6B57']);
          spawnBankCoins(gr.x, gr.y, 8);
          stampSpotlight.timer = stampSpotlight.maxTimer;
          stampSpotlight.title = '金环加冕!';
          stampSpotlight.sub = gr.floor + 'F 老板抽检 · 在途分 ×1.5!';
          spawnPopup(gr.x, gr.y - 54, crownMsg, '#FFE566', 1.16);
          spawnBubble(lateralBubbleX(pony.x), pony.y - 54, '加冕!', '#FFE388', '#9E1B14');
          syncHud();
        }
      }

      if (pony.vy > 0) {
        var currBottom = pony.y + PONY_R;
        var hitPlat = null;
        var hitT = 2;
        var hitX = pony.x;
        var hitSurfY = 0;

        for (var i = 0; i < level.platforms.length; i++) {
          var p = level.platforms[i];
          if (p.broken || p.collapsed) continue;
          var approxY = p.y + p.bounceOffset;
          var padY = p.type === 'seesaw' ? Math.abs(p.angle) * p.w * 0.5 + 18 : 18;
          if (approxY < prevBottom - padY || approxY > currBottom + padY) continue;

          var surf0 = level.getSurfaceYAt(p, prevX);
          var surf1 = level.getSurfaceYAt(p, pony.x);
          if (prevBottom <= surf0 + 8 && currBottom >= surf1 - 2) {
            var rel0 = prevBottom - surf0;
            var rel1 = currBottom - surf1;
            var denom = Math.max(0.0001, rel1 - rel0);
            var exactT = clamp(-rel0 / denom, 0, 1);
            var cx = prevX + (pony.x - prevX) * exactT;
            var surfY = level.getSurfaceYAt(p, cx);
            if (Math.abs(cx - p.x) <= p.w * 0.5 + 10) {
              if (exactT < hitT) {
                hitT = exactT;
                hitPlat = p;
                hitX = cx;
                hitSurfY = surfY;
              }
            }
          }
        }

        if (hitPlat) {
          if (movePhase === 'SLAM_DIVE') {
            handleSlamLanding(hitPlat, hitX, hitSurfY);
          } else {
            handleSoftLanding(hitPlat, hitX, hitSurfY);
          }
        }
      }
    }

    // 8. Collect Golden Embroidery Spools along flight path
    var pickRad = pony.frenzy ? 46 : 30;
    var pickR2 = pickRad * pickRad;
    for (var ti = 0; ti < level.threads.length; ti++) {
      var th = level.threads[ti];
      if (th.collected) continue;
      var tdx = pony.x - th.x;
      var tdy = pony.y - th.y;
      if (tdx * tdx + tdy * tdy <= pickR2) {
        collectThread(th);
      }
    }

    // 9. Keep currentFloor & peakFloor continuously synced + generate platforms ahead of camera
    syncFloorProgress();
    var estFloor = Math.max(peakFloor, Math.ceil(-camY / 110));
    level.ensureUpToFloor(estFloor + 24);

    // 10. Check 12F Red Ribbon Milestone (Plan K2: auto-open ONLY on safe warm-yellow pincushion; otherwise HUD badge lets player pick anytime!)
    if (appState === 'PLAYING') {
      checkMilestoneRibbon();
      if (movePhase === 'GROUNDED' && groundedPlat && groundedPlat.type === 'pincushion' && !dragActive && !kbChargeActive && pendingMilestoneQueue.length > 0) {
        silkSlideVx = 0;
        openPatchSelection(pendingMilestoneQueue.shift(), false);
      }
    }

    syncHud();

    // 11. Bottom Brass Shears Red Tide OR 0-3F Newbie Abyss Safety Reset (re-syncs kbAimAngle & accounts lostUnbanked!)
    if (appState === 'PLAYING') {
      if (tideActive && pony.y + PONY_R >= tideY) {
        handleTideContact();
      } else if (!tideActive && pony.y > 260) {
        tel.lostUnbanked += currentPendingTotal();
        cancelSlingshot();
        kbChargeActive = false;
        kbChargeDist = 0;
        level.repairAllCardboards();
        groundedPlat = level.platforms[0];
        pony.x = groundedPlat ? groundedPlat.x : SHAFT_W * 0.5;
        pony.y = (groundedPlat ? groundedPlat.y : 0) - PONY_R;
        pony.vx = 0;
        pony.vy = 0;
        pony.hitstopHold = false;
        pony.squashGroundY = null;
        overloadPiercingShot = false;
        pony.isGoldenNeedleFlight = false;
        hotNeedleTimer = 0;
        movePhase = 'GROUNDED';
        silkSlideVx = 0;
        slamInitiated = false;
        holdSlamActive = false;
        pendingLaunch.active = false;
        hitstopTimer = 0;
        pendingBaseScore = 0;
        comboIdx = 0;
        smileChain = 0;
        pony.frenzy = false;
        pony.setSmile(false, 0.8);
        clearFrenzyAnchors(false);
        kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, groundedPlat ? groundedPlat.floor : 0, 28);
        audio.setBgmIntensity(1, false);
        audio.playCushionSave();
        spawnPopup(pony.x, pony.y - 62, '软垫兜回 0 层!', '#FFE38A', 0.95);
        syncHud();
      }
    }

    // 12. Softbody Pony Physics & Camera
    pony.update(effectiveSimDt, realDt);
    updateCamera(realDt);
  }

  function findPlatformByFloor(floorNum) {
    for (var i = 0; i < level.platforms.length; i++) {
      if (level.platforms[i].floor === floorNum) return level.platforms[i];
    }
    return null;
  }

  function applyWallBounce(normalX) {
    var goldBoost = hasPatch('gold_edge') && !wallBoostUsed && movePhase === 'AIRBORNE';
    if (goldBoost) {
      wallBoostUsed = true;
      tel.wallBoosts += 1;
      pony.vx = Math.abs(pony.vx) * normalX;
      pony.vy = Math.max(-V_CAP, pony.vy - 240);
      audio.playWallBounce(true);
      spawnBurst(2, pony.x - normalX * 14, pony.y, 12, 60, 210, 3.5, 6.5, 0.45, ['#FFD166', '#FFF6E0']);
      spawnPopup(pony.x + normalX * 36, pony.y - 20, '金丝弹边!', '#FFD166', 0.95);
    } else {
      pony.vx = Math.abs(pony.vx) * 0.82 * normalX;
      audio.playWallBounce(false);
    }
    pony.injectImpact(0.75, normalX, 0);
  }

  // --- Update Object-Pooled VFX ---
  function updateVfx(realDt) {
    for (var i = 0; i < PARTICLE_MAX; i++) {
      var p = particles[i];
      if (!p.active) continue;
      p.life -= realDt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 4) {
        // Gentle buoyant drift for pentatonic vector ♪ note sparks
        p.vy += 85 * realDt;
        p.vx *= Math.exp(-realDt * 1.8);
      } else {
        p.vy += (p.kind === 2 ? 260 : 540) * realDt;
      }
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      p.rot += p.vrot * realDt;
    }

    var floatDamp = Math.exp(-realDt * 2.8);
    for (var j = 0; j < POPUP_MAX; j++) {
      var u = popups[j];
      if (!u.active) continue;
      u.life -= realDt;
      if (u.life <= 0) {
        u.active = false;
        continue;
      }
      u.y += u.vy * realDt;
      u.vy *= floatDamp;
    }

    for (var b = 0; b < BUBBLE_MAX; b++) {
      var bu = bubbles[b];
      if (!bu.active) continue;
      bu.life -= realDt;
      if (bu.life <= 0) {
        bu.active = false;
        continue;
      }
      bu.x += bu.vx * realDt;
      bu.y += bu.vy * realDt;
      bu.vx *= Math.exp(-realDt * 3.5);
      bu.vy *= floatDamp;
    }

    for (var k = 0; k < RING_MAX; k++) {
      var r = rings[k];
      if (!r.active) continue;
      r.life -= realDt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      var prog = 1 - r.life / r.maxLife;
      r.r = 10 + (r.maxR - 10) * (1 - Math.pow(1 - prog, 2.4));
    }

    for (var c = 0; c < COIN_MAX; c++) {
      var coin = bankCoins[c];
      if (!coin.active) continue;
      if (coin.delay > 0) {
        coin.delay -= realDt;
        continue;
      }
      coin.t += realDt / coin.dur;
      if (coin.t >= 1) {
        coin.active = false;
        triggerScoreBankFlash();
      }
    }
  }

  // Smooth atmosphere, golden thread shimmer, floating dust motes & desktop shelf timers (zero GC!)
  function updateAmbientTimers(realDt) {
    var alphaAtmo = 1 - Math.exp(-realDt * 2.2);
    ambientFloorSmooth += (peakFloor - ambientFloorSmooth) * alphaAtmo;
    frenzyThreadPhase += realDt * 4.8;

    if (frenzyTrailFade > 0) {
      frenzyTrailFade = Math.max(0, frenzyTrailFade - realDt);
      if (frenzyTrailFade <= 0 && !pony.frenzy) {
        frenzyAnchorCount = 0;
      }
    }
    if (kbAimGlowTimer > 0) {
      kbAimGlowTimer = Math.max(0, kbAimGlowTimer - realDt);
    }
    if (shelfLockedWobble.timer > 0) {
      shelfLockedWobble.timer = Math.max(0, shelfLockedWobble.timer - realDt);
    }
    if (shelfLockedWobble.tipTimer > 0) {
      shelfLockedWobble.tipTimer = Math.max(0, shelfLockedWobble.tipTimer - realDt);
    }
    if (shelfToast.timer > 0) {
      shelfToast.timer = Math.max(0, shelfToast.timer - realDt);
    }
    if (leftToyAnim.stampTimer > 0) {
      leftToyAnim.stampTimer = Math.max(0, leftToyAnim.stampTimer - realDt);
    }
    if (leftToyAnim.chalkTimer > 0) {
      leftToyAnim.chalkTimer = Math.max(0, leftToyAnim.chalkTimer - realDt);
    }
    if (leftToyAnim.toastTimer > 0) {
      leftToyAnim.toastTimer = Math.max(0, leftToyAnim.toastTimer - realDt);
    }
    for (var ltp = 0; ltp < LEFT_TOY_PT_MAX; ltp++) {
      var lp = leftToyParticles[ltp];
      if (!lp.active) continue;
      lp.life -= realDt;
      if (lp.life <= 0) {
        lp.active = false;
        continue;
      }
      lp.x += lp.vx * realDt;
      lp.y += lp.vy * realDt;
      lp.vy += 120 * realDt;
    }

    var minDustX = WALL_PAD + 10;
    var maxDustX = SHAFT_W - WALL_PAD - 10;
    for (var i = 0; i < DUST_MAX; i++) {
      var m = dustMotes[i];
      m.phase += realDt * 1.4;
      m.x += (m.vx + Math.sin(m.phase) * 4.5) * realDt;
      m.yFrac += (m.vy / 740) * realDt;
      if (m.x < minDustX) m.x = maxDustX;
      if (m.x > maxDustX) m.x = minDustX;
      if (m.yFrac < 0) m.yFrac += 1;
      if (m.yFrac > 1) m.yFrac -= 1;
    }
  }

  // --- Keyboard Dual-Input Parity (Space starts at 48px, crisp 104 px/s charge, HITSTOP A/D steering!) ---
  function updateKeyboardControls(realDt) {
    if (appState !== 'PLAYING') return;
    var steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    if (movePhase === 'GROUNDED' && pantLockTimer <= 0 && !dragActive) {
      if (steer !== 0) {
        hasUsedKeyboard = true;
        kbAimAngle = clamp(kbAimAngle + steer * 1.75 * realDt, -1.04, 1.04);
        kbAimGlowTimer = 1.5;
      }
      if (keys.charge) {
        hasUsedKeyboard = true;
        if (!kbChargeActive) {
          kbChargeActive = true;
          // Immediately start at 48px (clears 14px cancel deadzone & shows crisp chalk arc on frame 1!)
          kbChargeDist = 48;
        } else {
          kbChargeDist = Math.min(PULL_MAX_PX, kbChargeDist + 104 * realDt);
        }
        var velInfo = computePullVelocity(kbChargeDist);
        pony.pullX = -Math.sin(kbAimAngle);
        pony.pullY = Math.cos(kbAimAngle);
        pony.pullNorm = velInfo.norm;
        pony.isOverload = velInfo.overload;
        checkOverloadGuideTrigger(velInfo.overload);
      } else if (kbChargeActive) {
        var chargeDistSnap = kbChargeDist;
        var info = computePullVelocity(chargeDistSnap);
        kbChargeActive = false;
        kbChargeDist = 0;
        if (info.speed > 0) {
          executeGroundLaunch(kbAimAngle, chargeDistSnap);
        } else {
          pony.pullNorm = 0;
          pony.isOverload = false;
          audio.stopStretch();
        }
      }
    } else if (movePhase === 'AIM_SQUASH' || movePhase === 'HITSTOP') {
      if (steer !== 0) {
        hasUsedKeyboard = true;
        aimSquashAngle = clamp(aimSquashAngle + steer * 2.4 * realDt, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
        if (movePhase === 'AIM_SQUASH') {
          var bucket = Math.round(aimSquashAngle / 0.17);
          if (bucket !== lastAimTickBucket) {
            lastAimTickBucket = bucket;
            audio.playAimTick();
          }
        }
      }
    }
  }

  // Per-frame smoothed stretch friction audio (immune to 2x physics sub-stepping!)
  function updateStretchAudio(frameDt) {
    if (appState === 'PLAYING' && movePhase === 'GROUNDED' && (dragActive || kbChargeActive) && hitstopTimer <= 0) {
      var curStretchDist = dragActive ? Math.hypot(dragStartX - dragCurrX, dragStartY - dragCurrY) : kbChargeDist;
      var instSpd = Math.abs(curStretchDist - lastStretchDist) / Math.max(0.004, frameDt);
      lastStretchDist = curStretchDist;
      if (instSpd > 2) {
        stretchSpeedSmoothed = stretchSpeedSmoothed * 0.38 + instSpd * 0.62;
      } else {
        stretchSpeedSmoothed *= Math.exp(-frameDt * 38);
      }
      var stretchInfo = computePullVelocity(curStretchDist);
      if (curStretchDist > CANCEL_DEADZONE_PX) {
        audio.updateStretch(stretchInfo.norm, stretchSpeedSmoothed);
      } else {
        stretchSpeedSmoothed = 0;
        audio.updateStretch(0, 0);
      }
    } else {
      lastStretchDist = 0;
      stretchSpeedSmoothed = 0;
      audio.updateStretch(0, 0);
    }
  }

  // --- Render Full-Bleed Vintage Tailor Workshop + Logical Playfield ---
  function renderMainCanvas() {
    var dpr = view.dpr;
    var cssW = view.cssW;
    var cssH = view.cssH;
    var scale = view.scale;
    var offsetX = view.shaftOffsetX;
    var beatPhase = (appState === 'PLAYING' && audio.isBeatRunning()) ? audio.getBeatPhase() : -1;

    textures.ensurePatterns(ctx);

    // 1. FULL-BLEED PHYSICAL BACKGROUND (1:1 pre-baked wing caches for silky 60fps on 1280x720 desktop!)
    var scrollY = -camY * scale;
    var wingCache = null;
    if (offsetX > 1) {
      wingCache = textures.getDesktopWingCaches(cssW, cssH, offsetX, dpr);
      desktopLeftShelf = wingCache.leftShelf;
      desktopRightShelf = wingCache.rightShelf;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(wingCache.leftCanvas, 0, 0);
      ctx.drawImage(wingCache.rightCanvas, wingCache.rightStartPhys, 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (wingCache.showDesktopShelves) {
        drawDesktopLeftShelfOverlays(wingCache.leftShelf);
        drawDesktopShelfDynamicOverlays(wingCache.rightShelf);
      } else {
        drawWorkshopSideWings(offsetX, cssW, cssH, scrollY * 0.45);
      }
    } else {
      desktopLeftShelf.visible = false;
      desktopRightShelf.visible = false;
    }

    // 2. PRE-SCALED 1:1 PHYSICAL-PIXEL SHAFT STRIP BLIT (Zero per-frame bilinear rescale!)
    var scaledStrip = textures.getScaledShaftStrip(scale, dpr, hasPatch('gold_edge'));
    var sH = scaledStrip.height;
    var physOffsetX = Math.round((offsetX + shakeX * scale) * dpr);
    var physShiftY = Math.round((-camY + shakeY) * scale * dpr);
    var modY = ((physShiftY % sH) + sH) % sH;
    var physCanvasH = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (offsetX <= 1 && Math.abs(shakeX) > 0.05) {
      ctx.fillStyle = '#331D12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    for (var py = modY - sH; py < physCanvasH; py += sH) {
      ctx.drawImage(scaledStrip, physOffsetX, py);
    }

    // 3. LOGICAL WORLD COORDINATE SPACE (Uniform scaleX === scaleY, distortion <= 1.005!)
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, (offsetX + shakeX * scale) * dpr, shakeY * scale * dpr);
    ctx.translate(0, -camY);

    // 3a. Altitude Atelier Time-of-Day Lighting Progression (0-11F Warm Wood -> 12-23F Sunset Amber -> 24-35F Night Lamp -> 36F+ Gilded Runway)
    stage2GuideRect.active = false;
    drawAltitudeAtmosphere();

    // Subtle cutting-mat gold chalk date stamp during offline Daily Challenge mode
    if (gameMode === 'daily') {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = '#FFE38A';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦ 今日加急 · ' + currentDateKey + ' ✦', SHAFT_W * 0.5, 42);
      ctx.restore();
    }

    // Platforms, Ribbons, Brass Bumpers, Gold Rings, Golden Thread Spools (passes Floors 1-3 / first-smile 1.5x bullseye boost!)
    level.draw(ctx, textures, camY, view.viewLogH, hasPatch('wide_bull'), highestSlammedFloor, beatPhase, scale, getOpeningBullBoostLimit());

    // 3b. 3-Smile Frenzy "Golden Backstitch" luminous dashed thread linking consecutive bullseyes!
    if ((pony.frenzy || frenzyTrailFade > 0) && frenzyAnchorCount >= 2) {
      drawFrenzyGoldThread();
    }

    // Diegetic 3-Stage Onboarding Guides (Zero popups, zero sightline obstruction!)
    if (appState === 'PLAYING' && (onboardStage < 3 || tel.bullseyes === 0)) {
      drawDiegeticOnboarding();
    }

    // Predictive Aim Trajectories / Airborne Drop-Line & Glowing Red-Heart Ring / Desktop Aim Chevron
    drawAimGuides();

    // Protective 0.55s float bubble after picking a 12F patch OR 0.8s resume grace halo
    var graceVisual = Math.max(floatProtectTimer, resumeGraceTimer);
    if (graceVisual > 0 && appState === 'PLAYING') {
      ctx.save();
      ctx.globalAlpha = clamp(graceVisual * 1.4, 0, 0.85);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(pony.x, pony.y, 33, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // The 20-Node Softbody Felt Kuku Pony (with 3-second Hot Needle molten-gold countdown ring on hip tag!)
    pony.draw(ctx, textures, {
      multiplier: currentMult(),
      pendingScore: pendingBaseScore,
      showTag: appState === 'PLAYING' || appState === 'PAUSED' || appState === 'PATCH_SELECT',
      beatPhase: beatPhase,
      hotNeedleFrac: clamp(hotNeedleTimer / HOT_NEEDLE_WINDOW_S, 0, 1)
    });

    // Expanding Acoustic / Impact Rings
    for (var ri = 0; ri < RING_MAX; ri++) {
      var ring = rings[ri];
      if (!ring.active) continue;
      ctx.save();
      ctx.globalAlpha = clamp(ring.life / ring.maxLife, 0, 1);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineW;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // Object-Pooled Particles (cotton, cardboard shards, confetti, teardrops, vector ♪ note sparks)
    drawParticles();

    // Bottom Brass Shears Red Tide + Visible Safety Cushions
    if (tideActive) {
      drawScissorsTide();
    }

    // Unified Post-Clamp Anti-Overlap Tailor Callout Popups + Lateral Comic Mini-Bubbles (fades off bottom cleanly!)
    drawPopupsAndBubbles();

    // 4. SCREEN-SPACE OVERLAY PASS (Silky Top HUD Vignette + Golden Needle Stamp Close-up + Drag Cue + Gold Bank Coins)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Cached Top HUD Anti-Glare Vignette (84px on short mobile <=700px to free ~30px sightline!)
    if (textures.topVignette) {
      var vigH = cssW < 640 ? (cssH <= 700 ? 84 : 114) : 76;
      ctx.drawImage(textures.topVignette, 0, 0, cssW, vigH);
    }

    // 12F / 24F / 36F Golden-Crimson Silk Carnival Banner (2.2s unfurl cleanly below top safe HUD band!)
    if (carnivalBannerTimer > 0 && appState === 'PLAYING') {
      drawCarnivalBanner();
    } else if (appState === 'PLAYING' && stampSpotlight.timer <= 0) {
      drawRibbonOrderCue();
    }

    if (stampSpotlight.timer > 0) {
      drawStampSpotlight();
    }

    if (dragActive && movePhase === 'GROUNDED') {
      drawDragAnchorCue();
    }

    drawBankCoins();
  }

  // 12F / 24F / 36F Red-Ribbon Carnival Golden-Crimson Swallowtail Silk Banner (2.2s unfurl!)
  function drawCarnivalBanner() {
    var dur = carnivalBannerMax || CARNIVAL_BANNER_S;
    var elapsed = dur - carnivalBannerTimer;
    var enterT = clamp(elapsed / 0.28, 0, 1);
    var exitT = clamp(carnivalBannerTimer / 0.34, 0, 1);
    var alpha = Math.min(enterT * 1.4, exitT);
    if (alpha <= 0.01) return;

    var c1 = 1.70158;
    var c3 = c1 + 1;
    var unfurl = 1 + c3 * Math.pow(enterT - 1, 3) + c1 * Math.pow(enterT - 1, 2);
    var scaleX = clamp(0.15 + 0.85 * unfurl, 0.15, 1.08);
    var slideY = (1 - exitT) * -14;

    var isCompact = view.cssW < 640;
    var isShort = isCompact && view.cssH <= 700;
    var bannerY = (isCompact ? (isShort ? 96 : 118) : 88) + slideY;
    var cx = view.cssW * 0.5;
    var bw = Math.min(view.cssW - 24, isCompact ? 306 : 332);
    var bh = isCompact ? 34 : 38;
    var hw = bw * 0.5;
    var hh = bh * 0.5;
    var notch = 12;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(cx, bannerY);
    ctx.scale(scaleX, 1);

    // Subtle dark drop shadow
    ctx.fillStyle = 'rgba(20, 12, 8, 0.38)';
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh + 3);
    ctx.lineTo(hw + 3, -hh + 3);
    ctx.lineTo(hw - notch + 3, 3);
    ctx.lineTo(hw + 3, hh + 3);
    ctx.lineTo(-hw + 3, hh + 3);
    ctx.lineTo(-hw + notch + 3, 3);
    ctx.closePath();
    ctx.fill();

    // Rich crimson-vermilion swallowtail silk ribbon body
    var ribGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
    ribGrad.addColorStop(0, '#A62018');
    ribGrad.addColorStop(0.5, '#DC3C2E');
    ribGrad.addColorStop(1, '#A62018');
    ctx.fillStyle = ribGrad;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, -hh);
    ctx.lineTo(hw - notch, 0);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.lineTo(-hw + notch, 0);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    // Upper & lower gleaming gold-foil trim threads
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw + 8, -hh + 4);
    ctx.lineTo(hw - 8, -hh + 4);
    ctx.moveTo(-hw + 8, hh - 4);
    ctx.lineTo(hw - 8, hh - 4);
    ctx.stroke();

    // Subtle moving golden sheen glint across ribbon
    var shimmerX = -hw + ((elapsed * 220) % (bw + 80)) - 40;
    ctx.fillStyle = 'rgba(255, 245, 198, 0.18)';
    ctx.beginPath();
    ctx.moveTo(shimmerX, -hh + 2);
    ctx.lineTo(shimmerX + 26, -hh + 2);
    ctx.lineTo(shimmerX + 12, hh - 2);
    ctx.lineTo(shimmerX - 14, hh - 2);
    ctx.closePath();
    ctx.fill();

    // Crisp gold-ivory ceremonial callout
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + (isCompact ? '12px' : '13px') + ' "PingFang SC", "Microsoft YaHei", sans-serif';
    var msg = carnivalBannerText || ('🎉 ' + carnivalBannerFloor + 'F 剪彩狂欢梯 · 满屏金线轴!');
    ctx.lineWidth = 3.0;
    ctx.strokeStyle = '#59100B';
    ctx.strokeText(msg, 0, 0.5);
    ctx.fillStyle = '#FFF6D6';
    ctx.fillText(msg, 0, 0.5);

    ctx.restore();
  }

  // Upcoming 12F Customer Expression Order Slip (appears 4 floors before each red ribbon so players plan parity cleanly!)
  function drawRibbonOrderCue() {
    var nextRb = null;
    for (var i = 0; i < level.ribbons.length; i++) {
      var rb = level.ribbons[i];
      if (!rb.torn && rb.floor >= nextMilestoneFloor) {
        nextRb = rb;
        break;
      }
    }
    if (!nextRb) return;
    var distFloors = nextRb.floor - Math.max(currentFloor, peakFloor - 1);
    if (distFloors > 4 || distFloors < 0) return;

    var isSmilingNow = pony.mouthTarget > 0;
    var wantSmile = !!nextRb.wantSmile;
    var matched = (isSmilingNow === wantSmile);
    var isCompact = view.cssW < 640;
    var isShort = isCompact && view.cssH <= 700;
    var cueY = isCompact ? (isShort ? 96 : 122) : 88;
    var cx = view.cssW * 0.5;
    var msg = nextRb.floor + 'F急单·要' + (wantSmile ? '笑脸◡' : '哭脸︵')
      + (matched ? ' · 已对上! 保脸直冲!' : ' · 砸1次红心翻脸!');
    var pw = Math.min(view.cssW - 24, isCompact ? 292 : 318);
    var ph = 28;
    var pulse = matched ? 0 : (0.5 + 0.5 * Math.sin(clockTime * 8.5));

    ctx.save();
    ctx.translate(cx, cueY);
    ctx.fillStyle = matched
      ? 'rgba(26, 98, 62, 0.92)'
      : (wantSmile ? 'rgba(182, 42, 30, 0.92)' : 'rgba(20, 86, 128, 0.94)');
    ctx.strokeStyle = matched ? '#FFE38A' : (pulse > 0.5 ? '#FFD166' : '#FFF6E0');
    ctx.lineWidth = matched ? 2.0 : 2.3;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 14);
    else ctx.rect(-pw * 0.5, -ph * 0.5, pw, ph);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFF9EE';
    ctx.font = '900 ' + (isCompact ? '11.5px' : '12.5px') + ' "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, 0, 0.5);
    ctx.restore();
  }

  // Exclusive Overload "金针穿心!" / 20F "金环加冕!" Red-and-Gold Stamp Close-Up Spotlight
  function drawStampSpotlight() {
    var prog = 1 - clamp(stampSpotlight.timer / stampSpotlight.maxTimer, 0, 1);
    var alpha = prog < 0.72 ? 1.0 : clamp((1 - prog) / 0.28, 0, 1);
    if (alpha <= 0.01) return;
    // Crisp easeOutBack stamp slam from 1.65x -> 1.0x
    var slamT = clamp(prog / 0.18, 0, 1);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var easeOutBack = 1 + c3 * Math.pow(slamT - 1, 3) + c1 * Math.pow(slamT - 1, 2);
    var sc = 1.65 - 0.65 * easeOutBack;

    var sx = view.cssW * 0.5;
    var minY = carnivalBannerTimer > 0 ? (view.cssW < 640 ? 176 : 156) : (view.cssW < 640 ? 148 : 118);
    var sy = Math.max(minY, view.cssH * 0.24);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.rotate(-0.085);
    ctx.scale(sc, sc);

    var w = 178;
    var h = 62;
    // Outer gold-edged vermilion stamp frame
    ctx.fillStyle = 'rgba(250, 240, 220, 0.96)';
    ctx.strokeStyle = '#D83A2E';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 8);
    else ctx.rect(-w * 0.5, -h * 0.5, w, h);
    ctx.fill();
    ctx.stroke();

    // Inner gold foil hairline
    ctx.strokeStyle = '#E2B44E';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-w * 0.5 + 5, -h * 0.5 + 5, w - 10, h - 10);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#B82118';
    ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(stampSpotlight.title || '金针穿心!', 0, -7);

    ctx.fillStyle = '#7A4A0B';
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(stampSpotlight.sub || '暴击 +50% · 免疫折滑', 0, 16);
    ctx.restore();
  }

  // Altitude Atelier Time-of-Day Lighting Progression (0-11F Warm Wood -> 12-23F Sunset Amber -> 24-35F Night Lamp -> 36F+ Gilded Runway)
  var ATMO_STOPS = [
    { r: 255, g: 224, b: 152, a: 0.0,   beam: 0.055, nightLamp: 0.0,  beamCol: 'rgba(255, 240, 198, ', dust: '#FFF4D2' },
    { r: 244, g: 128, b: 56,  a: 0.135, beam: 0.085, nightLamp: 0.12, beamCol: 'rgba(255, 196, 128, ', dust: '#FFD59E' },
    { r: 22,  g: 34,  b: 82,  a: 0.220, beam: 0.050, nightLamp: 0.90, beamCol: 'rgba(255, 224, 148, ', dust: '#FFE8A0' },
    { r: 255, g: 202, b: 84,  a: 0.125, beam: 0.095, nightLamp: 0.25, beamCol: 'rgba(255, 232, 142, ', dust: '#FFED9E' }
  ];

  function drawAltitudeAtmosphere() {
    var phase = clamp(ambientFloorSmooth / 12, 0, 3);
    var i0 = Math.min(2, Math.floor(phase));
    var i1 = Math.min(3, i0 + 1);
    var frac = clamp(phase - i0, 0, 1);
    var s0 = ATMO_STOPS[i0];
    var s1 = ATMO_STOPS[i1];

    var a = s0.a + (s1.a - s0.a) * frac;
    var beamA = s0.beam + (s1.beam - s0.beam) * frac;
    var lampA = s0.nightLamp + (s1.nightLamp - s0.nightLamp) * frac;

    var innerX = WALL_PAD;
    var innerW = SHAFT_W - WALL_PAD * 2;
    var topY = camY;
    var spanH = view.viewLogH;

    // 1. Smoothly interpolated atelier color wash (zero overdraw at 0F warm wood; blooms seamlessly toward 12F/24F/36F!)
    if (a > 0.008) {
      var r = Math.round(s0.r + (s1.r - s0.r) * frac);
      var g = Math.round(s0.g + (s1.g - s0.g) * frac);
      var b = Math.round(s0.b + (s1.b - s0.b) * frac);
      ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
      ctx.fillRect(innerX, topY, innerW, spanH);
    }

    // 2. Crisp zero-clipping diagonal atelier window light shafts (single fast vector fill, zero texture upscale!)
    if (beamA > 0.01) {
      var beamPrefix = frac > 0.5 ? s1.beamCol : s0.beamCol;
      var drift = ((camY * 0.18) % 240 + 240) % 240;
      var by0 = topY + 30 - drift * 0.45;
      var rightEdge = SHAFT_W - WALL_PAD;
      ctx.fillStyle = beamPrefix + beamA.toFixed(3) + ')';
      ctx.beginPath();
      // Primary upper sunlit window beam
      ctx.moveTo(innerX, by0 + 20);
      ctx.lineTo(innerX, by0 + 125);
      ctx.lineTo(rightEdge, by0 + 310);
      ctx.lineTo(rightEdge, by0 + 205);
      ctx.closePath();
      // Secondary softer parallel pane beam
      ctx.moveTo(innerX, by0 + 175);
      ctx.lineTo(innerX, by0 + 240);
      ctx.lineTo(rightEdge, by0 + 425);
      ctx.lineTo(rightEdge, by0 + 360);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Night-lamp warm tungsten spotlight pool during 24-35F Night Tailor Desk!
    if (textures.deskLampGlow && lampA > 0.04) {
      ctx.save();
      ctx.globalAlpha = lampA * 0.92;
      var spotSize = 320;
      ctx.drawImage(textures.deskLampGlow, pony.x - spotSize * 0.5, pony.y - spotSize * 0.45, spotSize, spotSize);
      ctx.restore();
    }

    // 4. Batched floating atelier dust motes (2 fast draw calls total instead of 18!)
    var dustCol = frac > 0.5 ? s1.dust : s0.dust;
    ctx.save();
    ctx.fillStyle = dustCol;
    for (var layer = 0; layer < 2; layer++) {
      ctx.globalAlpha = layer === 0 ? 0.24 : 0.48;
      ctx.beginPath();
      for (var i = layer; i < DUST_MAX; i += 2) {
        var m = dustMotes[i];
        var my = topY + m.yFrac * spanH;
        ctx.moveTo(m.x + m.r, my);
        ctx.arc(m.x, my, m.r, 0, TWO_PI);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // 3-Smile Frenzy "Golden Backstitch" Luminous Trail between consecutive slammed red hearts!
  function drawFrenzyGoldThread() {
    var baseAlpha = pony.frenzy ? 0.92 : clamp(frenzyTrailFade / 0.45, 0, 1);
    if (baseAlpha <= 0.02 || frenzyAnchorCount < 2) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    function drawStitchedSegment(x0, y0, x1, y1, segAlpha) {
      var dx = x1 - x0;
      var dy = y1 - y0;
      var len = Math.hypot(dx, dy);
      if (len < 4) return;
      var ux = dx / len;
      var uy = dy / len;

      // Soft golden backstitch glow ribbon
      ctx.globalAlpha = segAlpha * 0.34;
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Shimmering dashed golden backstitch thread (pure math, zero setLineDash!)
      ctx.globalAlpha = segAlpha * 0.96;
      ctx.strokeStyle = '#FFF7D6';
      ctx.lineWidth = 2.4;
      var dashStep = 14;
      var dashLen = 8.5;
      var phaseOff = (frenzyThreadPhase * 16) % dashStep;
      ctx.beginPath();
      for (var d = phaseOff - dashStep; d < len; d += dashStep) {
        var d0 = Math.max(0, d);
        var d1 = Math.min(len, d + dashLen);
        if (d1 > d0 + 0.5) {
          ctx.moveTo(x0 + ux * d0, y0 + uy * d0);
          ctx.lineTo(x0 + ux * d1, y0 + uy * d1);
        }
      }
      ctx.stroke();
    }

    for (var i = 0; i < frenzyAnchorCount - 1; i++) {
      var a = frenzyAnchors[i];
      var b = frenzyAnchors[i + 1];
      var segFade = ((i + 1) / frenzyAnchorCount) * 0.65 + 0.35;
      drawStitchedSegment(a.x, a.y, b.x, b.y, baseAlpha * segFade);
    }

    // Live shimmering golden thread pulling upward from latest red-heart anchor to airborne Frenzy pony!
    if (pony.frenzy && frenzyAnchorCount > 0) {
      var latest = frenzyAnchors[frenzyAnchorCount - 1];
      drawStitchedSegment(latest.x, latest.y, pony.x, pony.y + 8, baseAlpha * 0.92);
    }

    // Sparkling golden X-stitch embroidery knots at each slammed bullseye anchor
    for (var k = 0; k < frenzyAnchorCount; k++) {
      var pt = frenzyAnchors[k];
      if (pt.y < camY - 40 || pt.y > camY + view.viewLogH + 40) continue;
      ctx.globalAlpha = baseAlpha * 0.95;
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pt.x - 5.5, pt.y - 4.5);
      ctx.lineTo(pt.x + 5.5, pt.y + 4.5);
      ctx.moveTo(pt.x + 5.5, pt.y - 4.5);
      ctx.lineTo(pt.x - 5.5, pt.y + 4.5);
      ctx.stroke();

      ctx.fillStyle = '#FFFDF2';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.6, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  // Lightweight live dynamic overlays on top of 1-blit cached 1280x720 desktop side shelves!
  function drawDesktopShelfDynamicOverlays(rs) {
    if (!rs || !rs.visible) return;
    var fitScale = rs.scale;

    // 1. Live altitude pointer riding along right-shelf tailor tape measure
    var tapeFrac = clamp(peakFloor / 75, 0, 1);
    var markerX = rs.x + 184 * fitScale;
    var markerY = rs.y + (362 - tapeFrac * 126) * fitScale;
    ctx.save();
    ctx.fillStyle = '#D83A2E';
    ctx.strokeStyle = '#FFF6E0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(markerX, markerY);
    ctx.lineTo(markerX - 10 * fitScale, markerY - 5 * fitScale);
    ctx.lineTo(markerX - 10 * fitScale, markerY + 5 * fitScale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE38A';
    ctx.font = '900 ' + Math.max(9, Math.round(10 * fitScale)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(peakFloor + 'F', rs.x + 236 * fitScale, markerY);

    // 2. Playful wobble animation when clicking a locked felt swatch on the right walnut board!
    var grid = window.KukuTextures.RIGHT_SWATCH_GRID;
    if (shelfLockedWobble.timer > 0 && shelfLockedWobble.idx >= 0 && shelfLockedWobble.idx < Storage.FELT_SKINS.length) {
      var idx = shelfLockedWobble.idx;
      var sk = Storage.FELT_SKINS[idx];
      var col = idx % 3;
      var row = Math.floor(idx / 3);
      var sx = grid.x0 + col * grid.dx;
      var sy = grid.y0 + row * grid.dy;
      var prog = shelfLockedWobble.timer / 0.45;
      var wigAng = Math.sin(prog * Math.PI * 6) * 0.11 * prog;
      var wigX = Math.sin(prog * Math.PI * 6) * 4.5 * prog;

      ctx.save();
      ctx.translate(rs.x, rs.y);
      ctx.scale(fitScale, fitScale);
      // Mask underlying static slot cleanly with walnut tone before drawing wiggling card
      ctx.fillStyle = '#3B2216';
      ctx.fillRect(sx - 3, sy - 3, grid.w + 6, grid.h + 6);
      ctx.translate(sx + grid.w * 0.5 + wigX, sy + grid.h * 0.5);
      ctx.rotate(wigAng);
      window.KukuTextures.drawRightSwatchCard(ctx, sk, -grid.w * 0.5, -grid.h * 0.5, false, false);
      ctx.restore();
    }

    // 3. Crisp unlock-hint or skin-switch toast ribbon positioned cleanly right below the 6-swatch plaque!
    var ribbonMsg = shelfLockedWobble.tipTimer > 0
      ? shelfLockedWobble.text
      : (shelfToast.timer > 0 ? shelfToast.text : '');
    if (ribbonMsg) {
      var isLock = shelfLockedWobble.tipTimer > 0;
      var rAlpha = clamp((isLock ? shelfLockedWobble.tipTimer : shelfToast.timer) * 2.5, 0, 1);
      var rx = rs.x + rs.w * 0.5;
      var ry = rs.y + 181 * fitScale;
      var rw = Math.min(rs.w - 14, Math.max(170, ribbonMsg.length * 10.5 + 22));
      var rh = 24;
      ctx.save();
      ctx.globalAlpha = rAlpha;
      ctx.fillStyle = isLock ? '#FAF0DC' : '#FFE38A';
      ctx.strokeStyle = isLock ? '#D83A2E' : '#241612';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rx - rw * 0.5, ry - rh * 0.5, rw, rh, 5);
      else ctx.rect(rx - rw * 0.5, ry - rh * 0.5, rw, rh);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isLock ? '#A6241B' : '#241612';
      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ribbonMsg, rx, ry + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  // Desktop Left-Shelf Interactive Easter Egg Overlays ("笑!" Stamp Imprint + "划粉" Chalk Puff + Toast!)
  function spawnLeftToyParticles(sx, sy, count, colors) {
    var spawned = 0;
    for (var i = 0; i < LEFT_TOY_PT_MAX && spawned < count; i++) {
      var p = leftToyParticles[i];
      if (!p.active) {
        var ang = Math.random() * TWO_PI;
        var spd = 35 + Math.random() * 85;
        p.active = true;
        p.x = sx + (Math.random() - 0.5) * 10;
        p.y = sy + (Math.random() - 0.5) * 8;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 45;
        p.size = 2.4 + Math.random() * 2.4;
        p.life = 0.45 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.color = colors[spawned % colors.length];
        spawned += 1;
      }
    }
  }

  function drawDesktopLeftShelfOverlays(ls) {
    if (!ls || !ls.visible) return;
    var fitScale = ls.scale;
    var zones = window.KukuTextures.LEFT_TRAY_ZONES;

    // 1. Animated red ink stamp press & fresh rotating crimson imprint on bottom-left tray!
    if (leftToyAnim.stampTimer > 0 && zones && zones.stamp) {
      var sp = clamp(leftToyAnim.stampTimer / 0.85, 0, 1);
      var bounce = sp > 0.72 ? (1 + Math.sin(((sp - 0.72) / 0.28) * Math.PI) * 0.24) : 1.0;
      var scx = ls.x + zones.stamp.cx * fitScale;
      var scy = ls.y + zones.stamp.cy * fitScale;

      ctx.save();
      ctx.globalAlpha = clamp(sp * 2.2, 0, 1);
      ctx.translate(scx, scy - 26 * fitScale);
      ctx.rotate(leftToyAnim.stampRot);
      ctx.scale(bounce, bounce);
      var rw = 52 * fitScale;
      var rh = 28 * fitScale;
      ctx.fillStyle = 'rgba(250, 240, 220, 0.94)';
      ctx.strokeStyle = '#D83A2E';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-rw * 0.5, -rh * 0.5, rw, rh, 5);
      else ctx.rect(-rw * 0.5, -rh * 0.5, rw, rh);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B82118';
      ctx.font = '900 ' + Math.max(11, Math.round(14 * fitScale)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(leftToyAnim.stampWord, 0, 0.5);
      ctx.restore();
    }

    // 2. Animated dry chalk sketch puff + persistent pale-gold "+25%预瞄" armed badge over tailor chalk!
    if (zones && zones.chalk && chalkAimBoostReady) {
      var bxC = ls.x + zones.chalk.cx * fitScale;
      var byC = ls.y + (zones.chalk.cy - 34) * fitScale;
      var bwC = 58 * fitScale;
      var bhC = 17 * fitScale;
      ctx.save();
      ctx.fillStyle = '#FFF1A8';
      ctx.strokeStyle = '#9E6214';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bxC - bwC * 0.5, byC - bhC * 0.5, bwC, bhC, 8);
      else ctx.rect(bxC - bwC * 0.5, byC - bhC * 0.5, bwC, bhC);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5C3812';
      ctx.font = '900 ' + Math.max(8, Math.round(9 * fitScale)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('预瞄+25%', bxC, byC + 0.5);
      ctx.restore();
    }
    if (leftToyAnim.chalkTimer > 0 && zones && zones.chalk) {
      var cp = clamp(leftToyAnim.chalkTimer / 0.75, 0, 1);
      var ccx = ls.x + zones.chalk.cx * fitScale;
      var ccy = ls.y + (zones.chalk.cy - 24) * fitScale;
      ctx.save();
      ctx.globalAlpha = clamp(cp * 2.0, 0, 0.92);
      ctx.strokeStyle = '#FFF9EE';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      // Crisp hand-sketched chalk sparkle star + tailor seam tick
      var sr = (9 + (1 - cp) * 7) * fitScale;
      ctx.beginPath();
      ctx.moveTo(ccx - sr, ccy);
      ctx.lineTo(ccx + sr, ccy);
      ctx.moveTo(ccx, ccy - sr);
      ctx.lineTo(ccx, ccy + sr);
      ctx.moveTo(ccx - sr * 0.65, ccy - sr * 0.65);
      ctx.lineTo(ccx + sr * 0.65, ccy + sr * 0.65);
      ctx.moveTo(ccx + sr * 0.65, ccy - sr * 0.65);
      ctx.lineTo(ccx - sr * 0.65, ccy + sr * 0.65);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Left tray screen-space confetti / chalk-dust sparks
    for (var i = 0; i < LEFT_TOY_PT_MAX; i++) {
      var pt = leftToyParticles[i];
      if (!pt.active) continue;
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 4. Cheerful craft toast ribbon right above bottom tray header when clicked
    if (leftToyAnim.toastTimer > 0 && leftToyAnim.toastText) {
      var ta = clamp(leftToyAnim.toastTimer * 2.4, 0, 1);
      var tx = ls.x + ls.w * 0.5;
      var ty = ls.y + 404 * fitScale;
      var tw = Math.min(ls.w - 14, Math.max(150, leftToyAnim.toastText.length * 10.5 + 22));
      var th = 22;
      ctx.save();
      ctx.globalAlpha = ta;
      ctx.fillStyle = '#FFE38A';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(tx - tw * 0.5, ty - th * 0.5, tw, th, 5);
      else ctx.rect(tx - tw * 0.5, ty - th * 0.5, tw, th);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#241612';
      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(leftToyAnim.toastText, tx, ty + 0.5);
      ctx.restore();
    }
  }

  function hitTestLeftShelfToy(px, py) {
    var ls = desktopLeftShelf;
    if (!ls || !ls.visible || ls.scale <= 0) return null;
    var lx = (px - ls.x) / ls.scale;
    var ly = (py - ls.y) / ls.scale;
    var zones = window.KukuTextures.LEFT_TRAY_ZONES;
    if (!zones) return null;
    var keysZ = ['stamp', 'chalk', 'inkpad'];
    for (var i = 0; i < keysZ.length; i++) {
      var k = keysZ[i];
      var z = zones[k];
      if (lx >= z.x && lx <= z.x + z.w && ly >= z.y && ly <= z.y + z.h) {
        return k;
      }
    }
    return null;
  }

  function handleLeftShelfToyClick(toyKind) {
    var ls = desktopLeftShelf;
    var zones = window.KukuTextures.LEFT_TRAY_ZONES;
    if (!ls || !ls.visible || !zones || !zones[toyKind]) return;
    var z = zones[toyKind];
    var sx = ls.x + z.cx * ls.scale;
    var sy = ls.y + z.cy * ls.scale;

    if (toyKind === 'stamp' || toyKind === 'inkpad') {
      var words = ['笑!', '大吉!', '绝版!', '旺!'];
      leftToyAnim.stampWord = words[leftToyAnim.stampCount % words.length];
      leftToyAnim.stampCount += 1;
      leftToyAnim.stampRot = ((leftToyAnim.stampCount % 2 === 0) ? 1 : -1) * 0.14;
      leftToyAnim.stampTimer = 0.85;
      leftToyAnim.toastText = '红印盖章 · ' + leftToyAnim.stampWord + ' 手气加满';
      leftToyAnim.toastTimer = 1.6;
      audio.playStampEasterEgg();
      spawnLeftToyParticles(sx, sy - 10, 10, ['#D83A2E', '#FFD166', '#FFF6E0']);
      if (appState === 'TITLE' || movePhase === 'GROUNDED') {
        pony.injectImpact(0.55, 0, -1);
      }
    } else if (toyKind === 'chalk') {
      chalkAimBoostReady = true;
      leftToyAnim.chalkTimer = 0.75;
      leftToyAnim.toastText = '划粉补线 · 下发预瞄+25%!';
      leftToyAnim.toastTimer = 2.0;
      audio.playChalkEasterEgg();
      spawnLeftToyParticles(sx, sy - 8, 12, ['#FAF0DC', '#FFFFFF', '#FFE38A']);
    }
  }

  function hitTestRightShelfSwatch(px, py) {
    var rs = desktopRightShelf;
    if (!rs || !rs.visible || rs.scale <= 0) return -1;
    var lx = (px - rs.x) / rs.scale;
    var ly = (py - rs.y) / rs.scale;
    var grid = window.KukuTextures.RIGHT_SWATCH_GRID;
    var skins = Storage.FELT_SKINS;
    for (var i = 0; i < Math.min(6, skins.length); i++) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      var sx = grid.x0 + col * grid.dx;
      var sy = grid.y0 + row * grid.dy;
      if (lx >= sx && lx <= sx + grid.w && ly >= sy && ly <= sy + grid.h) {
        return i;
      }
    }
    return -1;
  }

  function handleRightShelfSwatchClick(idx) {
    var sk = Storage.FELT_SKINS[idx];
    if (!sk) return;
    var unlocked = profile.unlockedSkins.indexOf(sk.id) !== -1;
    if (unlocked) {
      applyActiveSkin(sk.id);
      Storage.saveProfile(profile);
      audio.playSkinSwitch();
      pony.injectImpact(0.75, 0, -1);
      refreshAllSwatchBars();
      shelfLockedWobble.tipTimer = 0;
      shelfToast.text = '已换装：' + sk.name;
      shelfToast.timer = 1.6;
    } else {
      audio.playLockedWobble();
      shelfToast.timer = 0;
      shelfLockedWobble.idx = idx;
      shelfLockedWobble.timer = 0.45;
      shelfLockedWobble.text = sk.name + ' · ' + sk.unlockDesc;
      shelfLockedWobble.tipTimer = 2.4;
    }
  }

  // Medium tablet wing fallback (768x1024): lightweight scrolling spool shelves over cached wing background!
  function drawWorkshopSideWings(offsetX, cssW, cssH, parallaxY) {
    var leftW = offsetX;
    var rightX = cssW - offsetX;
    if (leftW < 48) return;

    // Medium tablet wing fallback (e.g., 768x1024): handcrafted walnut shelves + wound birch thread spools (right >= 92px)!
    var shelfStep = 200;
    var startIdx = Math.floor(-parallaxY / shelfStep) - 1;
    var colors = ['#D83A2E', '#F2C55C', '#C4CCF8', '#378E6C', '#E3662A'];

    function drawTabletSpoolShelf(px, py, sw, col) {
      ctx.fillStyle = 'rgba(8, 15, 12, 0.42)';
      ctx.fillRect(px + 2, py + 4, sw, 10);
      ctx.fillStyle = '#533320';
      ctx.strokeStyle = '#1E110B';
      ctx.lineWidth = 1.6;
      ctx.fillRect(px, py, sw, 9);
      ctx.strokeRect(px, py, sw, 9);
      ctx.fillStyle = '#E2B44E';
      ctx.fillRect(px + 5, py + 3, 3, 3);
      ctx.fillRect(px + sw - 8, py + 3, 3, 3);

      var sx = px + Math.round(sw * 0.5) - 11;
      var sy = py - 26;
      ctx.fillStyle = '#B88351';
      ctx.fillRect(sx - 2, sy, 26, 4.5);
      ctx.strokeRect(sx - 2, sy, 26, 4.5);
      ctx.fillRect(sx - 2, sy + 21.5, 26, 4.5);
      ctx.strokeRect(sx - 2, sy + 21.5, 26, 4.5);

      ctx.fillStyle = col;
      ctx.fillRect(sx + 1, sy + 4.5, 20, 17);
      ctx.strokeRect(sx + 1, sy + 4.5, 20, 17);

      ctx.strokeStyle = 'rgba(255, 248, 224, 0.48)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx + 3, sy + 9);
      ctx.lineTo(sx + 19, sy + 8);
      ctx.moveTo(sx + 3, sy + 14);
      ctx.lineTo(sx + 19, sy + 13);
      ctx.moveTo(sx + 3, sy + 18.5);
      ctx.lineTo(sx + 19, sy + 17.5);
      ctx.stroke();
    }

    for (var s = startIdx; s < startIdx + Math.ceil(cssH / shelfStep) + 3; s++) {
      var sy = s * shelfStep + parallaxY + 120;
      if (sy < 96 || sy > cssH + 40) continue;
      var colIdx = ((s % colors.length) + colors.length) % colors.length;
      var sw = Math.min(104, leftW - 20);
      if (sw < 36) continue;

      drawTabletSpoolShelf(leftW - sw - 10, sy, sw, colors[colIdx]);
      drawTabletSpoolShelf(rightX + 10, sy + 28, sw, colors[(colIdx + 2) % colors.length]);
    }
  }

  // --- Silky 3-Stage Diegetic Onboarding Visuals (Zero Popups!) ---
  function drawDiegeticOnboarding() {
    ctx.save();
    if (onboardStage === 0 && movePhase === 'GROUNDED' && groundedPlat && groundedPlat.floor === 0 && !dragActive && !kbChargeActive) {
      // Stage 0: Delicate ghost upward parabola aimed at Floor 1 + animated downward pull arc below Floor 0
      var cycle = (onboardAnimPhase * 0.45) % 1;
      var pullY = cycle * 64;
      var alpha = Math.sin(cycle * Math.PI) * 0.85;
      var ax = pony.x;
      var ay = pony.y + 30;
      var ghostAng = kbAimAngle;

      ctx.globalAlpha = 0.56;
      drawChalkParabola(pony.x, pony.y, Math.sin(ghostAng) * 720, -Math.cos(ghostAng) * 720, '#FFF6D6', 9);

      ctx.globalAlpha = clamp(alpha, 0.15, 0.85);
      ctx.strokeStyle = '#FFF6D6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.sin(ghostAng) * pullY, ay + Math.cos(ghostAng) * pullY);
      ctx.stroke();

      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ax - Math.sin(ghostAng) * pullY, ay + Math.cos(ghostAng) * pullY, 7, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();

      ctx.globalAlpha = 0.92;
      ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#241612';
      var hint0 = isTouchPrimary() ? '按住向下拉，松手弹飞!' : '反拉鼠标 或 按住空格弹飞!';
      ctx.strokeText(hint0, SHAFT_W * 0.5, pony.y + 106);
      ctx.fillStyle = '#FFE38A';
      ctx.fillText(hint0, SHAFT_W * 0.5, pony.y + 106);
    } else if (movePhase === 'AIRBORNE' && (tel.bullseyes === 0 || (onboardStage === 1 && onboardSlowTimer > 0)) && peakFloor <= 6) {
      // Opening Guidance: crisp airborne cue until first red-heart smile (touchscreen strictly strips '/按空格'!)
      var dropCheck = findPlatformDirectlyBelow(pony.x, pony.y);
      var alignedHeart = !!(dropCheck && dropCheck.isFreshFloor && dropCheck.onBullseye);
      var touchOnly = isTouchPrimary();
      var cueText = touchOnly
        ? (alignedHeart ? '正对红心! 轻点砸红心翻脸!' : '空中轻点屏幕 砸红心翻哭笑!')
        : (alignedHeart ? '正对红心! 点屏/按空格翻脸!' : '空中点屏/按空格 砸红心翻哭笑!');
      var topSafeScreenPx = view.cssW < 640 ? 124 : 88;
      var topSafeLog = topSafeScreenPx / Math.max(0.45, view.scale);
      var ty = camY + topSafeLog;
      var tx = SHAFT_W * 0.5;
      var pillW = touchOnly ? (alignedHeart ? 192 : 212) : (alignedHeart ? 214 : 232);
      var pillH = 30;

      ctx.fillStyle = alignedHeart ? 'rgba(216, 58, 46, 0.95)' : 'rgba(36, 22, 18, 0.88)';
      ctx.strokeStyle = alignedHeart ? '#FFD166' : '#FFE38A';
      ctx.lineWidth = alignedHeart ? 2.4 : 1.8;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(tx - pillW * 0.5, ty - pillH * 0.5, pillW, pillH, 15);
      else ctx.rect(tx - pillW * 0.5, ty - pillH * 0.5, pillW, pillH);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF9EE';
      ctx.font = '900 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cueText, tx, ty + 0.5);
    } else if (onboardStage === 2 && movePhase !== 'AIM_SQUASH' && aimGuideFadeTimer <= 0 && stampSpotlight.timer <= 0 && !(movePhase === 'GROUNDED' && groundedPlat && groundedPlat.floor === 4)) {
      // Stage 2: 4F warm-yellow pincushion soft-land banking prompt anchored cleanly BELOW 4F deck + registered for popup repulsion!
      var f4 = findPlatformByFloor(4);
      if (f4 && !f4.broken && !f4.collapsed && f4.y > camY + 60 && f4.y < camY + view.viewLogH - 135) {
        var bob = Math.sin(onboardAnimPhase * 2.5) * 3.0;
        var stage2TopLog = (view.cssW < 640 ? (view.cssH <= 700 ? 96 : 124) : 92) / Math.max(0.45, view.scale);
        var labelY = clamp(f4.y + 40 + bob, camY + stage2TopLog, camY + view.viewLogH - 132);
        var labelX = clamp(f4.x, 102, SHAFT_W - 102);
        if (Math.abs(labelX - pony.x) < 96 && Math.abs(labelY - pony.y) < 48) {
          labelY = clamp(f4.y - 44 + bob, camY + stage2TopLog, camY + view.viewLogH - 132);
        }

        stage2GuideRect.active = true;
        stage2GuideRect.x = labelX;
        stage2GuideRect.y = labelY;
        stage2GuideRect.halfW = 98;
        stage2GuideRect.halfH = 16;

        ctx.fillStyle = 'rgba(36, 22, 18, 0.88)';
        ctx.strokeStyle = '#F2C55C';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(labelX - 96, labelY - 13, 192, 26, 13);
        else ctx.rect(labelX - 96, labelY - 13, 192, 26);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFE699';
        ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('软枕轻落 · 落袋+15%还补枕!', labelX, labelY + 0.5);
      }
    }
    ctx.restore();
  }

  function drawAimGuides() {
    // Bold bright dashed chalk pre-aim arrow on desktop (brightens & thickens dramatically on A/D steering!)
    if (appState === 'PLAYING' && movePhase === 'GROUNDED' && !dragActive && !kbChargeActive && (view.cssW >= 640 || hasUsedKeyboard)) {
      var steerBoost = (keys.left || keys.right) ? 1.0 : clamp(kbAimGlowTimer / 1.5, 0, 1);
      var tipY = -(56 + steerBoost * 28);
      var dashStep = 10;
      var dashLen = 6;
      ctx.save();
      ctx.translate(pony.x, pony.y);
      ctx.rotate(kbAimAngle);
      ctx.globalAlpha = 0.62 + steerBoost * 0.36;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Dark ink outer stroke for razor contrast against cutting mat
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 4.6 + steerBoost * 2.4;
      ctx.beginPath();
      for (var dy0 = -30; dy0 > tipY + 8; dy0 -= dashStep) {
        ctx.moveTo(0, dy0);
        ctx.lineTo(0, Math.max(tipY + 8, dy0 - dashLen));
      }
      ctx.moveTo(-(7 + steerBoost * 3), tipY + 12);
      ctx.lineTo(0, tipY);
      ctx.lineTo(7 + steerBoost * 3, tipY + 12);
      ctx.stroke();

      // Bright glowing tailor-chalk inner dashed shaft + arrowhead
      ctx.strokeStyle = steerBoost > 0.15 ? '#FFE38A' : '#FFF8E2';
      ctx.lineWidth = 2.4 + steerBoost * 1.6;
      ctx.beginPath();
      for (var dy1 = -30; dy1 > tipY + 8; dy1 -= dashStep) {
        ctx.moveTo(0, dy1);
        ctx.lineTo(0, Math.max(tipY + 8, dy1 - dashLen));
      }
      ctx.moveTo(-(7 + steerBoost * 3), tipY + 12);
      ctx.lineTo(0, tipY);
      ctx.lineTo(7 + steerBoost * 3, tipY + 12);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Grounded slingshot chalk trajectory preview (with real +25% extended Desktop Chalk buff + First-30s Overload Direct Guide!)
    if (movePhase === 'GROUNDED' && (dragActive || kbChargeActive || keys.left || keys.right || kbAimGlowTimer > 0)) {
      var dist = dragActive ? Math.hypot(dragStartX - dragCurrX, dragStartY - dragCurrY) : (kbChargeActive ? kbChargeDist : 76);
      var angle = dragActive ? computeLaunchAngleFromDrag(dragStartX - dragCurrX, dragStartY - dragCurrY) : kbAimAngle;
      var launchInfo = computeGroundLaunchVelocity(angle, dist);

      if (launchInfo.speed > 0) {
        var previewDots = chalkAimBoostReady ? 18 : 14;
        var previewColor = launchInfo.overload ? '#FF6B57' : (chalkAimBoostReady ? '#FFF0A6' : '#FFF6E0');
        drawChalkParabola(pony.x, pony.y, launchInfo.vx, launchInfo.vy, previewColor, previewDots);

        if (launchInfo.overload && overloadTimer > 0) {
          var rem = clamp(1 - overloadTimer / OVERLOAD_TIMEOUT_S, 0, 1);
          ctx.strokeStyle = '#FF5247';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(pony.x, pony.y, 32, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * rem);
          ctx.stroke();
        }
      }
    }

    // Pale-gold Desktop Chalk "+25% 划粉预瞄" indicator badge beside grounded pony when armed (opposite side of overload guide!)
    if (appState === 'PLAYING' && movePhase === 'GROUNDED' && chalkAimBoostReady) {
      var ogOnRight = pony.x <= SHAFT_W * 0.62;
      var chalkSide = (overloadGuideTimer > 0) ? (ogOnRight ? -1 : 1) : (pony.x > SHAFT_W * 0.65 ? -1 : 1);
      var cbx = clamp(pony.x + chalkSide * 62, WALL_PAD + 44, SHAFT_W - WALL_PAD - 44);
      var cby = pony.y - 26;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 241, 168, 0.94)';
      ctx.strokeStyle = '#8F5608';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cbx - 36, cby - 10, 72, 20, 10);
      else ctx.rect(cbx - 36, cby - 10, 72, 20);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5C3408';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦ 划粉 +25%', cbx, cby + 0.5);
      ctx.restore();
    }

    // First-30s Overload Direct Guide Pill ("松手＝金针穿心！") beside/above pony on first overload entry!
    if (appState === 'PLAYING' && overloadGuideTimer > 0) {
      var ogAlpha = clamp(Math.min((OVERLOAD_GUIDE_S - overloadGuideTimer) * 7, overloadGuideTimer * 3.5), 0, 1);
      if (ogAlpha > 0.02) {
        var ogX = clamp(pony.x + (pony.x > SHAFT_W * 0.62 ? -76 : 76), WALL_PAD + 76, SHAFT_W - WALL_PAD - 76);
        var ogY = pony.y - 46 + Math.sin(onboardAnimPhase * 7.5) * 2.2;
        var ogW = 140;
        var ogH = 26;
        ctx.save();
        ctx.globalAlpha = ogAlpha;
        ctx.fillStyle = 'rgba(196, 36, 26, 0.96)';
        ctx.strokeStyle = '#FFD166';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(ogX - ogW * 0.5, ogY - ogH * 0.5, ogW, ogH, 13);
        else ctx.rect(ogX - ogW * 0.5, ogY - ogH * 0.5, ogW, ogH);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFF8DC';
        ctx.font = '900 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦ 松手＝金针穿心！', ogX, ogY + 0.5);
        ctx.restore();
      }
    }

    // 2. Crisp Airborne Vertical Drop-Line + Glowing Red-Heart Target Ring (ALWAYS visible mid-air over targets!)
    if (appState === 'PLAYING' && (movePhase === 'AIRBORNE' || movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE')) {
      var dropInfo = findPlatformDirectlyBelow(pony.x, pony.y);
      var ringPlat = (dropInfo && dropInfo.isFreshFloor) ? dropInfo.plat : findNearestTargetBelow(pony.x, pony.y);
      var pulse = 0.5 + 0.5 * Math.sin(onboardAnimPhase * 4.2);

      // 2a. Glowing Red-Heart Target Ring on the target platform below
      if (ringPlat) {
        var rBullW = getEffectiveBullseyeWidth(ringPlat);
        var rSurfY = ringPlat.y + ringPlat.bounceOffset + (ringPlat.type === 'pincushion' ? 1 : 3);
        var lockedOn = !!(dropInfo && dropInfo.plat === ringPlat && dropInfo.onBullseye);

        ctx.save();
        // Soft warm radial glow behind red heart (pre-baked sprite, zero shadowBlur!)
        if (textures && (lockedOn ? textures.goldGlow : textures.crimsonGlow)) {
          var glowW = rBullW + (lockedOn ? 46 : 30) + pulse * 10;
          var glowH = (lockedOn ? 34 : 24) + pulse * 6;
          ctx.globalAlpha = lockedOn ? 0.92 : 0.58;
          ctx.drawImage(
            lockedOn ? textures.goldGlow : textures.crimsonGlow,
            ringPlat.x - glowW * 0.5,
            rSurfY - glowH * 0.5,
            glowW,
            glowH
          );
        }

        // Crisp glowing elliptical ring wrapping the red heart
        ctx.globalAlpha = lockedOn ? 0.96 : (0.55 + pulse * 0.30);
        ctx.strokeStyle = lockedOn ? '#FFD166' : '#FF6B57';
        ctx.lineWidth = lockedOn ? 3.2 : 2.2;
        ctx.beginPath();
        ctx.ellipse(ringPlat.x, rSurfY, rBullW * 0.5 + 5 + pulse * 4.5, 8 + pulse * 2.5, 0, 0, TWO_PI);
        ctx.stroke();

        if (lockedOn) {
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = '#FFF9EE';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(ringPlat.x, rSurfY, rBullW * 0.5 + 1.5, 5.5, 0, 0, TWO_PI);
          ctx.stroke();

          // Radiant bright-gold brass-thimble lock-on pulse ring synced with playAlignTick!
          if (alignPulseTimer > 0) {
            var ap = 1 - clamp(alignPulseTimer / 0.30, 0, 1);
            ctx.globalAlpha = (1 - ap) * 0.95;
            ctx.strokeStyle = '#FFF4B8';
            ctx.lineWidth = 3.2 - ap * 1.6;
            ctx.beginPath();
            ctx.ellipse(ringPlat.x, rSurfY, rBullW * 0.5 + 6 + ap * 24, 9 + ap * 12, 0, 0, TWO_PI);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2b. Vertical Drop-Line whenever pony is airborne over a cushion/platform OR diving
      if (dropInfo || movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE') {
        var targetY = dropInfo ? dropInfo.surfaceY : (camY + view.viewLogH);
        var isFresh = dropInfo ? dropInfo.isFreshFloor : false;
        var onBullseye = !!(dropInfo && dropInfo.isFreshFloor && dropInfo.onBullseye);
        var isDiving = movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE';

        ctx.save();
        if (onBullseye) {
          // Bold golden-vermilion lock-on plumb-line
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(pony.x, pony.y + 24);
          ctx.lineTo(pony.x, Math.max(pony.y + 24, targetY - 2));
          ctx.stroke();

          ctx.strokeStyle = '#FFF9EE';
          ctx.lineWidth = 2.6;
        } else if (isDiving) {
          ctx.strokeStyle = '#FF6B57';
          ctx.lineWidth = 2.5;
        } else if (isFresh) {
          ctx.strokeStyle = 'rgba(255, 240, 214, 0.78)';
          ctx.lineWidth = 2.1;
        } else {
          ctx.strokeStyle = 'rgba(238, 215, 168, 0.36)';
          ctx.lineWidth = 1.6;
        }

        for (var py = pony.y + 24; py < targetY - 5; py += 12) {
          ctx.beginPath();
          ctx.moveTo(pony.x, py);
          ctx.lineTo(pony.x, Math.min(targetY - 2, py + 6.5));
          ctx.stroke();
        }

        // Crisp landing reticle at exact drop point on platform surface
        if (dropInfo && targetY < camY + view.viewLogH - 4) {
          ctx.fillStyle = onBullseye ? '#FFD166' : (isFresh ? '#FF7B63' : 'rgba(238, 215, 168, 0.5)');
          ctx.strokeStyle = '#241612';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(pony.x, targetY, onBullseye ? 13 : 8.5, onBullseye ? 4.2 : 3.2, 0, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 3. 250ms / 360ms / 420ms / 480ms Slow-Mo Aim-Squash bright golden trajectory + radial timer ring + First-Bullseye Micro-Guide!
    if (movePhase === 'AIM_SQUASH') {
      var ang = clamp(aimSquashAngle, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
      var vA = Math.min(aimSquashSpeed || V_AIM, V_CAP);
      var vxA = Math.sin(ang) * vA;
      var vyA = -Math.cos(ang) * vA;
      drawChalkParabola(pony.x, pony.y, vxA, vyA, '#FFD166', 16);

      var frac = clamp(aimSquashTimer / aimSquashMax, 0, 1);
      ctx.strokeStyle = 'rgba(36, 22, 18, 0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(pony.x, pony.y, 35, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(pony.x, pony.y, 35, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * frac);
      ctx.stroke();

      // First-Bullseye 0.48s Practical Slow-Mo Micro-Guide: gentle curved chalk steering arc + "按住不放 · 拖动拐向" bubble!
      if (aimSquashIsGuided) {
        drawAimSquashMicroGuide(pony.x, pony.y, 1.0);
      }
    } else if (aimGuideFadeTimer > 0) {
      drawAimSquashMicroGuide(aimGuideLastX, aimGuideLastY, clamp(aimGuideFadeTimer / 0.20, 0, 1));
    }
  }

  function drawAimSquashMicroGuide(gx, gy, alpha) {
    if (alpha <= 0.02) return;
    var arcR = 54;
    var aStart = -Math.PI * 0.5 - AIM_MAX_ANGLE;
    var aEnd = -Math.PI * 0.5 + AIM_MAX_ANGLE;
    var sway = Math.sin(onboardAnimPhase * 6.5) * 0.08;

    ctx.save();
    ctx.globalAlpha = alpha * 0.94;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Gentle glowing curved chalk arc spanning left/right steering cone
    ctx.strokeStyle = 'rgba(36, 22, 18, 0.65)';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.arc(gx, gy, arcR, aStart, aEnd);
    ctx.stroke();

    ctx.strokeStyle = '#FFF6D6';
    ctx.lineWidth = 2.6;
    for (var s = 0; s < 7; s++) {
      var seg0 = aStart + (s / 7) * (aEnd - aStart);
      var seg1 = seg0 + ((aEnd - aStart) / 7) * 0.62;
      ctx.beginPath();
      ctx.arc(gx, gy, arcR, seg0, seg1);
      ctx.stroke();
    }

    // Pulsing left & right curved chalk arrowheads indicating drag-to-steer direction
    var ends = [
      { ang: aStart - sway * 0.5, dir: -1 },
      { ang: aEnd + sway * 0.5, dir: 1 }
    ];
    for (var e = 0; e < 2; e++) {
      var ea = ends[e].ang;
      var ex = gx + Math.cos(ea) * arcR;
      var ey = gy + Math.sin(ea) * arcR;
      var tanAng = ea + ends[e].dir * Math.PI * 0.5;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(tanAng);
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Concise non-intrusive bubble "按住不放 · 拖动拐向" anchored cleanly BELOW the platform deck (zero clash with upward parabola or popups!)
    var bx = clamp(gx, 96, SHAFT_W - 96);
    var bounds = getPopupSafeBounds();
    var by = clamp(gy + 52, bounds.lo + 12, bounds.hi - 6);
    var bw = 166;
    var bh = 28;
    ctx.fillStyle = 'rgba(36, 22, 18, 0.94)';
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, 14);
    else ctx.rect(bx - bw * 0.5, by - bh * 0.5, bw, bh);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFF9EE';
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('按住不放 · 拖动拐向', bx, by + 0.5);
    ctx.restore();
  }

  function drawChalkParabola(x0, y0, vx0, vy0, color, dotCount) {
    var x = x0;
    var y = y0;
    var vx = vx0;
    var vy = vy0;
    var step = 0.036;
    var minX = WALL_PAD + PONY_R;
    var maxX = SHAFT_W - WALL_PAD - PONY_R;

    ctx.save();
    for (var i = 1; i <= dotCount; i++) {
      vy += G * step;
      x += vx * step;
      y += vy * step;
      if (x < minX) {
        x = minX + (minX - x);
        vx = -vx * (hasPatch('gold_edge') ? 1.0 : 0.82);
      } else if (x > maxX) {
        x = maxX - (x - maxX);
        vx = -vx * (hasPatch('gold_edge') ? 1.0 : 0.82);
      }

      var alpha = clamp(1 - (i / (dotCount + 2)), 0.18, 0.95);
      var rad = 4.2 - (i / dotCount) * 1.9;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < PARTICLE_MAX; i++) {
      var p = particles[i];
      if (!p.active) continue;
      var alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.kind === 0) {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, TWO_PI);
        ctx.fill();
      } else if (p.kind === 1) {
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1;
        ctx.strokeRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
      } else if (p.kind === 2) {
        ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      } else if (p.kind === 3) {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.quadraticCurveTo(p.size * 0.9, 0, 0, p.size);
        ctx.quadraticCurveTo(-p.size * 0.9, 0, 0, -p.size);
        ctx.closePath();
        ctx.fill();
      } else {
        // Kind 4: Crisp vector pentatonic eighth-note ♪ spark (zero font rasterization cost!)
        var ns = p.size * 0.72;
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ns * 0.4, ns * 0.4);
        ctx.lineTo(ns * 0.4, -ns * 1.5);
        ctx.quadraticCurveTo(ns * 1.5, -ns * 1.2, ns * 1.25, -ns * 0.4);
        ctx.stroke();

        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(-ns * 0.1, ns * 0.45, ns * 0.62, ns * 0.46, -0.35, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawScissorsTide() {
    var topY = tideY;
    var bottomY = Math.max(camY + view.viewLogH + 140, tideY + 260);

    if (cushions > 0) {
      for (var c = 0; c < cushions; c++) {
        var cy = topY - 12 - c * 11;
        ctx.fillStyle = '#F2C55C';
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(WALL_PAD + 6, cy, SHAFT_W - WALL_PAD * 2 - 12, 12, 6) : ctx.rect(WALL_PAD + 6, cy, SHAFT_W - WALL_PAD * 2 - 12, 12);
        ctx.fill();
        ctx.stroke();
      }
    }

    var grad = ctx.createLinearGradient(0, topY, 0, topY + 130);
    grad.addColorStop(0, 'rgba(216, 58, 46, 0.94)');
    grad.addColorStop(0.5, 'rgba(150, 26, 20, 0.96)');
    grad.addColorStop(1, 'rgba(78, 14, 12, 0.98)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(WALL_PAD, topY);
    for (var x = WALL_PAD; x <= SHAFT_W - WALL_PAD; x += 24) {
      var wave = Math.sin(x * 0.055 + scissorsAnim) * 4.5;
      ctx.lineTo(x, topY + wave);
    }
    ctx.lineTo(SHAFT_W - WALL_PAD, bottomY);
    ctx.lineTo(WALL_PAD, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#FFF3D1';
    ctx.lineWidth = 2.2;
    for (var cx = WALL_PAD + 6; cx < SHAFT_W - WALL_PAD - 10; cx += 22) {
      ctx.beginPath();
      ctx.moveTo(cx, topY + 4);
      ctx.lineTo(cx + 12, topY + 4);
      ctx.stroke();
    }

    var sx = SHAFT_W * 0.5 + Math.sin(scissorsAnim * 0.55) * 125;
    var snip = Math.abs(Math.sin(scissorsAnim * 2.2)) * 0.32;
    ctx.save();
    ctx.translate(sx, topY - 2);
    ctx.fillStyle = '#E6ECEF';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.6;
    ctx.save();
    ctx.rotate(-snip);
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(26, -4);
    ctx.lineTo(22, 3);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(snip);
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(26, 4);
    ctx.lineTo(22, -3);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#E2B44E';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(-13, -7, 6.5, 0, TWO_PI);
    ctx.arc(-13, 7, 6.5, 0, TWO_PI);
    ctx.stroke();
    ctx.fillStyle = '#E2B44E';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // Unified Post-Clamp Anti-Overlap Pass for Popups + Lateral Comic Bubbles (ZERO bottom pinning, >= 28px separation!)
  function drawPopupsAndBubbles() {
    var bounds = getPopupSafeBounds();
    var fadeStart = bounds.fadeStart;
    var count = 0;
    var i, j, slot;

    for (i = 0; i < POPUP_MAX; i++) {
      var u = popups[i];
      if (!u.active) continue;
      if (u.y > fadeStart + 34) continue;
      var botFade = u.y > fadeStart ? clamp(1 - (u.y - fadeStart) / 34, 0, 1) : 1;
      var alpha = clamp(u.life / (u.maxLife * 0.45), 0, 1) * botFade;
      if (alpha <= 0.01) continue;
      slot = labelSlots[count++];
      slot.isBubble = false;
      slot.item = u;
      slot.x = u.x;
      slot.drawY = Math.max(bounds.lo, u.y);
      slot.alpha = alpha;
      slot.halfW = u.text.length * 7.2 * u.scale + 10;
    }

    for (i = 0; i < BUBBLE_MAX; i++) {
      var b = bubbles[i];
      if (!b.active) continue;
      if (b.y > fadeStart + 34) continue;
      var bBotFade = b.y > fadeStart ? clamp(1 - (b.y - fadeStart) / 34, 0, 1) : 1;
      var bAlpha = clamp(b.life / (b.maxLife * 0.42), 0, 1) * bBotFade;
      if (bAlpha <= 0.01) continue;
      slot = labelSlots[count++];
      slot.isBubble = true;
      slot.item = b;
      slot.x = b.x;
      slot.drawY = Math.max(bounds.lo + 6, b.y);
      slot.alpha = bAlpha;
      slot.halfW = b.text.length * 6 + 10;
    }

    if (count === 0) return;

    // Enforce strict pony face + lower-left hip multiplier tag + Aim-Squash arc + 4F Stage 2 pill clearance!
    var ponyClearY = (movePhase === 'AIM_SQUASH' && aimSquashIsGuided) ? (pony.y - 84) : (pony.y - 54);
    for (i = 0; i < count; i++) {
      slot = labelSlots[i];
      if (Math.abs(slot.x - pony.x) < (slot.halfW + 44) && slot.drawY > ponyClearY && slot.drawY < pony.y + 46) {
        slot.drawY = Math.max(bounds.lo, ponyClearY);
      }
      if (stage2GuideRect.active &&
          Math.abs(slot.x - stage2GuideRect.x) < (slot.halfW + stage2GuideRect.halfW + 8) &&
          Math.abs(slot.drawY - stage2GuideRect.y) < (stage2GuideRect.halfH + 18)) {
        var pushedUp = stage2GuideRect.y - stage2GuideRect.halfH - 22;
        if (pushedUp >= bounds.lo) {
          slot.drawY = pushedUp;
        } else {
          slot.drawY = Math.min(bounds.hi, stage2GuideRect.y + stage2GuideRect.halfH + 22);
        }
      }
    }

    // In-place insertion sort by drawY descending (bottom-most first -> push older labels UPWARD, never onto pony!)
    for (i = 1; i < count; i++) {
      var cur = labelSlots[i];
      var curY = cur.drawY;
      j = i - 1;
      while (j >= 0 && labelSlots[j].drawY < curY) {
        labelSlots[j + 1] = labelSlots[j];
        j -= 1;
      }
      labelSlots[j + 1] = cur;
    }

    // Unified post-clamp UPWARD stagger guaranteeing >= 28px vertical clearance & ZERO face/tag overlap!
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < count; i++) {
        var low = labelSlots[i];
        for (j = i + 1; j < count; j++) {
          var high = labelSlots[j];
          if (Math.abs(low.x - high.x) < (low.halfW + high.halfW + 10)) {
            if (low.drawY - high.drawY < 28) {
              high.drawY = low.drawY - 28;
            }
          }
        }
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < count; i++) {
      slot = labelSlots[i];
      var drawAlpha = slot.alpha;
      if (slot.drawY < bounds.lo - 12) {
        drawAlpha *= clamp(1 - (bounds.lo - 12 - slot.drawY) / 22, 0, 1);
      }
      if (slot.drawY > fadeStart) {
        drawAlpha *= clamp(1 - (slot.drawY - fadeStart) / 34, 0, 1);
      }
      if (drawAlpha <= 0.01) continue;

      if (!slot.isBubble) {
        var pu = slot.item;
        ctx.save();
        ctx.globalAlpha = drawAlpha;
        ctx.translate(slot.x, slot.drawY);
        ctx.scale(pu.scale, pu.scale);
        ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = drawAlpha < 0.35 ? 'rgba(36, 22, 18, ' + (drawAlpha / 0.35).toFixed(2) + ')' : '#241612';
        ctx.strokeText(pu.text, 0, 0);
        ctx.fillStyle = pu.color;
        ctx.fillText(pu.text, 0, 0);
        ctx.restore();
      } else {
        var cb = slot.item;
        var bw = cb.text.length * 12 + 16;
        ctx.save();
        ctx.globalAlpha = drawAlpha;
        ctx.translate(slot.x, slot.drawY);
        ctx.fillStyle = cb.bg;
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-bw * 0.5, -11, bw, 22, 11);
        else ctx.rect(-bw * 0.5, -11, bw, 22);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = cb.fg;
        ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(cb.text, 0, 0.5);
        ctx.restore();
      }
    }
  }

  // Mandate B2: Soft Translucent (alpha <= 0.40) Stitched Elastic Cotton Yarn + Wooden Button Cue!
  function drawDragAnchorCue() {
    var dx = dragStartX - dragCurrX;
    var dy = dragStartY - dragCurrY;
    var dist = Math.hypot(dx, dy);
    var inCancel = dist <= CANCEL_DEADZONE_PX;
    var isOver = dist > getOverloadStartPx();

    ctx.save();
    // 1. Subtle dashed cancel deadzone stitch circle (alpha 0.28 <= 0.40)
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#FAF0DC';
    ctx.lineWidth = 1.6;
    for (var s = 0; s < 10; s++) {
      var a0 = (s / 10) * TWO_PI;
      ctx.beginPath();
      ctx.arc(dragStartX, dragStartY, CANCEL_DEADZONE_PX, a0, a0 + 0.34);
      ctx.stroke();
    }

    // 2. Translucent stitched elastic cotton cord (alpha 0.36 <= 0.40)
    if (!inCancel && dist > 1) {
      ctx.globalAlpha = 0.36;
      var steps = Math.max(3, Math.floor(dist / 9));
      var ux = (dragCurrX - dragStartX) / dist;
      var uy = (dragCurrY - dragStartY) / dist;
      ctx.lineWidth = isOver ? 3.0 : 2.4;
      ctx.lineCap = 'round';
      for (var i = 0; i < steps; i++) {
        var d0 = i * 9;
        var d1 = Math.min(dist, d0 + 5.5);
        ctx.strokeStyle = (i & 1) ? (isOver ? '#FF6B57' : '#FAF0DC') : (isOver ? '#FFE08A' : '#D83A2E');
        ctx.beginPath();
        ctx.moveTo(dragStartX + ux * d0, dragStartY + uy * d0);
        ctx.lineTo(dragStartX + ux * d1, dragStartY + uy * d1);
        ctx.stroke();
      }

      // Small linen thimble knot at drag point
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = isOver ? '#FF6B57' : '#FAF0DC';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(dragCurrX, dragCurrY, 5.5, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Cute translucent 4-hole walnut sewing button at anchor (alpha 0.38 <= 0.40)
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = '#C68B53';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(dragStartX, dragStartY, 8.5, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3E2417';
    var hOff = 2.4;
    ctx.beginPath();
    ctx.arc(dragStartX - hOff, dragStartY - hOff, 1.1, 0, TWO_PI);
    ctx.arc(dragStartX + hOff, dragStartY - hOff, 1.1, 0, TWO_PI);
    ctx.arc(dragStartX - hOff, dragStartY + hOff, 1.1, 0, TWO_PI);
    ctx.arc(dragStartX + hOff, dragStartY + hOff, 1.1, 0, TWO_PI);
    ctx.fill();

    if (inCancel) {
      ctx.globalAlpha = 0.84;
      ctx.fillStyle = '#FAF0DC';
      ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('松手取消', dragStartX, dragStartY - 22);
    }
    ctx.restore();
  }

  function drawBankCoins() {
    for (var i = 0; i < COIN_MAX; i++) {
      var c = bankCoins[i];
      if (!c.active || c.delay > 0) continue;
      var t = clamp(c.t, 0, 1);
      var u = 1 - t;
      var x = u * u * c.x0 + 2 * u * t * c.cx + t * t * c.x1;
      var y = u * u * c.y0 + 2 * u * t * c.cy + t * t * c.y1;
      ctx.save();
      ctx.globalAlpha = clamp(1 - t * 0.25, 0, 1);
      ctx.fillStyle = '#FFD166';
      ctx.strokeStyle = '#8C5410';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, c.size * (1 - t * 0.25), 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF9E0';
      ctx.beginPath();
      ctx.arc(x - 1.5, y - 1.5, 1.6, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- Interactive Settlement Embroidery Hoop Canvas (#hoop-canvas) ---
  function updateAndRenderHoop(realDt) {
    if (appState !== 'RESULT') return;
    var w = hoopCanvas.width;
    var h = hoopCanvas.height;
    if (w < 10 || h < 10) return;

    hoopPony.update(realDt, realDt);

    for (var i = hoopParticles.length - 1; i >= 0; i--) {
      var hp = hoopParticles[i];
      hp.life -= realDt;
      if (hp.life <= 0) {
        hoopParticles.splice(i, 1);
      } else {
        hp.x += hp.vx * realDt;
        hp.y += hp.vy * realDt;
        hp.vy += 120 * realDt;
      }
    }

    var cx = w * 0.5;
    var cy = h * 0.5 + w * 0.03;
    var r = w * 0.43;

    hoopCtx.setTransform(1, 0, 0, 1, 0, 0);
    hoopCtx.clearRect(0, 0, w, h);

    hoopCtx.fillStyle = '#E2B44E';
    hoopCtx.strokeStyle = '#241612';
    hoopCtx.lineWidth = Math.max(1.5, w * 0.015);
    hoopCtx.fillRect(cx - r * 0.16, cy - r - r * 0.16, r * 0.32, r * 0.18);
    hoopCtx.strokeRect(cx - r * 0.16, cy - r - r * 0.16, r * 0.32, r * 0.18);
    hoopCtx.fillRect(cx - r * 0.28, cy - r - r * 0.11, r * 0.56, r * 0.07);
    hoopCtx.strokeRect(cx - r * 0.28, cy - r - r * 0.11, r * 0.56, r * 0.07);

    hoopCtx.beginPath();
    hoopCtx.arc(cx, cy, r + w * 0.035, 0, TWO_PI);
    hoopCtx.fillStyle = '#C98F50';
    hoopCtx.fill();
    hoopCtx.strokeStyle = '#241612';
    hoopCtx.lineWidth = Math.max(2, w * 0.018);
    hoopCtx.stroke();

    hoopCtx.save();
    hoopCtx.beginPath();
    hoopCtx.arc(cx, cy, r - w * 0.01, 0, TWO_PI);
    hoopCtx.clip();

    hoopCtx.fillStyle = '#F5EBD6';
    hoopCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    hoopCtx.drawImage(textures.linen, cx - r, cy - r, r * 2, r * 2);

    hoopCtx.strokeStyle = 'rgba(216, 58, 46, 0.35)';
    hoopCtx.lineWidth = Math.max(1.5, w * 0.012);
    for (var s = 0; s < 24; s++) {
      var a0 = (s / 24) * TWO_PI;
      var a1 = a0 + 0.13;
      hoopCtx.beginPath();
      hoopCtx.arc(cx, cy, r * 0.85, a0, a1);
      hoopCtx.stroke();
    }

    var ponyScale = (r / 42);
    hoopCtx.save();
    hoopCtx.translate(cx, cy + r * 0.05);
    hoopCtx.scale(ponyScale, ponyScale);
    hoopPony.draw(hoopCtx, textures, { showTag: false });

    for (var k = 0; k < hoopParticles.length; k++) {
      var pt = hoopParticles[k];
      hoopCtx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      hoopCtx.fillStyle = pt.color;
      hoopCtx.beginPath();
      hoopCtx.arc(pt.x, pt.y, pt.size, 0, TWO_PI);
      hoopCtx.fill();
    }
    hoopCtx.restore();
    hoopCtx.restore();

    hoopCtx.beginPath();
    hoopCtx.arc(cx, cy, r - w * 0.01, 0, TWO_PI);
    hoopCtx.strokeStyle = '#5C3824';
    hoopCtx.lineWidth = Math.max(1.5, w * 0.012);
    hoopCtx.stroke();
  }

  // --- Main Fixed-Clamped Loop (dt <= 0.05, Swept CCD sub-step <= 0.025s) ---
  function tick(nowMs) {
    rafId = 0;
    if (isBackgrounded) return;

    if (!lastFrameMs) lastFrameMs = nowMs;
    var rawDt = Math.min(Math.max(0, (nowMs - lastFrameMs) / 1000), 0.05);
    lastFrameMs = nowMs;

    if (appState === 'TITLE') {
      pony.update(rawDt, rawDt);
      level.update(rawDt, rawDt);
      updateAmbientTimers(rawDt);
      updateCamera(rawDt);
      renderMainCanvas();
    } else if (appState === 'PLAYING') {
      var steps = rawDt > 0.025 ? 2 : 1;
      var stepDt = rawDt / steps;
      for (var s = 0; s < steps; s++) {
        if (appState !== 'PLAYING') break;
        stepSimulation(stepDt, stepDt);
      }
      updateAmbientTimers(rawDt);
      updateStretchAudio(rawDt);
      updateVfx(rawDt);
      renderMainCanvas();
    } else if (appState === 'PATCH_SELECT' || appState === 'PAUSED') {
      renderMainCanvas();
    } else if (appState === 'RESULT') {
      updateAmbientTimers(rawDt);
      updateVfx(rawDt);
      renderMainCanvas();
      updateAndRenderHoop(rawDt);
    }

    if (!isBackgrounded) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startLoop() {
    if (rafId || isBackgrounded) return;
    lastFrameMs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameMs = 0;
  }

  // --- Unified Pointer Events (pointerId isolated, pointercancel safe, click-through guarded) ---
  function onStagePointerDown(e) {
    if (e.target && e.target !== canvas && e.target !== stageEl) return;

    if (e.button === 2) {
      if (dragActive) cancelSlingshot();
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    audio.unlock(true);

    var px = e.clientX - view.rectLeft;
    var py = e.clientY - view.rectTop;

    // Desktop interactive shelves: right 6-felt swatch board & bottom-left "笑!" stamp / "划粉" chalk easter eggs!
    if (appState === 'TITLE' || appState === 'PLAYING') {
      var leftToyHit = hitTestLeftShelfToy(px, py);
      if (leftToyHit) {
        handleLeftShelfToyClick(leftToyHit);
        return;
      }
      var shelfHit = hitTestRightShelfSwatch(px, py);
      if (shelfHit >= 0) {
        handleRightShelfSwatchClick(shelfHit);
        return;
      }
    }

    // Prevent double-tap bleed-through onto playfield shaft right after closing upgrade/pause/result modal
    if (performance.now() < canvasInputLockUntil) return;

    // Seamless drag-from-TITLE start: NEVER call level.reset() so visible Floor 1 never teleports!
    if (appState === 'TITLE') {
      enterPlayFromTitle();
    }
    if (appState !== 'PLAYING') return;

    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore synthetic PointerEvent without active capture
    }

    lastPointerX = px;

    if (movePhase === 'GROUNDED') {
      if (pantLockTimer > 0) {
        activePointerId = null;
        return;
      }
      dragActive = true;
      dragStartX = px;
      dragStartY = py;
      dragCurrX = px;
      dragCurrY = py;
      lastStretchDist = 0;
      overloadTimer = 0;
    } else if (movePhase === 'AIRBORNE') {
      beginSlamFromAir(px);
    } else if (movePhase === 'AIM_SQUASH' || movePhase === 'HITSTOP') {
      holdSlamActive = true;
      aimSquashAutoGuide = false;
      aimDragOriginX = px;
      aimDragBaseAngle = aimSquashAngle;
      lastAimTickBucket = Math.round(aimSquashAngle / 0.17);
    }
  }

  function onStagePointerMove(e) {
    var px = e.clientX - view.rectLeft;
    var py = e.clientY - view.rectTop;

    // Desktop hover cursor feedback over right-shelf 6-swatch rack & left-tray easter-egg stamp/chalk!
    if (activePointerId === null && e.pointerType === 'mouse') {
      var hoverInteractive = (appState === 'TITLE' || appState === 'PLAYING') &&
        (hitTestRightShelfSwatch(px, py) >= 0 || !!hitTestLeftShelfToy(px, py));
      var hoverCur = hoverInteractive ? 'pointer' : '';
      if (hoverCur !== lastCanvasCursor) {
        lastCanvasCursor = hoverCur;
        canvas.style.cursor = hoverCur;
      }
      return;
    }

    if (e.pointerId !== activePointerId) return;
    if (appState !== 'PLAYING') return;

    lastPointerX = px;

    if (dragActive && movePhase === 'GROUNDED') {
      dragCurrX = px;
      dragCurrY = py;
      var dx = dragStartX - dragCurrX;
      var dy = dragStartY - dragCurrY;
      var dist = Math.hypot(dx, dy);

      var info = computePullVelocity(dist);
      if (dist > CANCEL_DEADZONE_PX) {
        var ang = computeLaunchAngleFromDrag(dx, dy);
        pony.pullX = -Math.sin(ang);
        pony.pullY = Math.cos(ang);
        pony.pullNorm = info.norm;
        pony.isOverload = info.overload;
        checkOverloadGuideTrigger(info.overload);
      } else {
        pony.pullNorm = 0;
        pony.isOverload = false;
      }
    } else if (movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE') {
      aimDragOriginX = px;
    } else if ((movePhase === 'AIM_SQUASH' || movePhase === 'HITSTOP') && holdSlamActive) {
      var deltaX = px - aimDragOriginX;
      aimSquashAngle = clamp(aimDragBaseAngle + deltaX * 0.0085, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
      if (movePhase === 'AIM_SQUASH') {
        var bucket = Math.round(aimSquashAngle / 0.17);
        if (bucket !== lastAimTickBucket) {
          lastAimTickBucket = bucket;
          audio.playAimTick();
        }
      }
    }
  }

  function cancelSlingshot() {
    dragActive = false;
    activePointerId = null;
    lastStretchDist = 0;
    stretchSpeedSmoothed = 0;
    overloadTimer = 0;
    pony.pullX = 0;
    pony.pullY = 0;
    pony.pullNorm = 0;
    pony.isOverload = false;
    audio.stopStretch(false);
  }

  function onStagePointerUp(e) {
    // Mobile touch gesture activation occurs on pointerup/touchend: unlock audio cleanly here with 0 warnings!
    audio.unlock(true);
    if (e.pointerId !== activePointerId) return;
    var wasDragging = dragActive;
    activePointerId = null;
    dragActive = false;
    lastPointerUpMs = performance.now();

    try {
      if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch (_) {
      // Safe release
    }

    if (appState !== 'PLAYING') {
      cancelSlingshot();
      return;
    }

    if (wasDragging && movePhase === 'GROUNDED') {
      var dx = dragStartX - dragCurrX;
      var dy = dragStartY - dragCurrY;
      var dist = Math.hypot(dx, dy);
      var info = computePullVelocity(dist);
      if (info.speed > 0) {
        var ang = computeLaunchAngleFromDrag(dx, dy);
        executeGroundLaunch(ang, dist);
      } else {
        cancelSlingshot();
      }
    } else if (movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE' || movePhase === 'HITSTOP') {
      holdSlamActive = false;
    } else if (movePhase === 'AIM_SQUASH') {
      holdSlamActive = false;
      fireAimSquashLaunch();
    }
  }

  function onStagePointerCancel(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    lastPointerUpMs = performance.now();
    if (dragActive) {
      cancelSlingshot();
    }
    if (movePhase === 'AIM_SQUASH') {
      holdSlamActive = false;
      fireAimSquashLaunch();
    } else {
      holdSlamActive = false;
    }
  }

  canvas.addEventListener('pointerdown', onStagePointerDown);
  canvas.addEventListener('pointermove', onStagePointerMove);
  canvas.addEventListener('pointerup', onStagePointerUp);
  canvas.addEventListener('pointercancel', onStagePointerCancel);
  // Long-press on mobile/touchpad triggers contextmenu: prevent default WITHOUT cancelling active aim drag!
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });
  stageEl.addEventListener('selectstart', function (e) {
    e.preventDefault();
  });
  stageEl.addEventListener('dragstart', function (e) {
    e.preventDefault();
  });

  // --- Interactive Embroidery Hoop Touch/Click ---
  function onHoopPoke(e) {
    if (appState !== 'RESULT') return;
    audio.unlock(true);
    var rect = hoopCanvas.getBoundingClientRect();
    var rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    var ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    var localX = (rx - 0.5) * 60;
    var localY = (ry - 0.5) * 60;

    hoopPony.pokeAt(localX, localY, 1.35);
    var nextSmile = hoopPony.mouthTarget < 0;
    hoopPony.setSmile(nextSmile, 1.25);

    if (nextSmile) {
      audio.playSmileChirp();
    } else {
      audio.playWhimper();
    }

    for (var i = 0; i < 8; i++) {
      var a = Math.random() * TWO_PI;
      var sp = 35 + Math.random() * 75;
      hoopParticles.push({
        x: localX * 0.4,
        y: localY * 0.4,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        size: 2.2 + Math.random() * 2.2,
        life: 0.45,
        maxLife: 0.45,
        color: nextSmile ? '#FFD166' : '#5BC0EB'
      });
    }
  }

  hoopCanvas.addEventListener('pointerdown', onHoopPoke);

  // --- Desktop Keyboard Events (Full Parity + Prevent Scroll) ---
  window.addEventListener('keydown', function (e) {
    var code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault();
    }

    audio.unlock(true);

    if (code === 'Escape') {
      if (dragActive || kbChargeActive) {
        cancelSlingshot();
        kbChargeActive = false;
        kbChargeDist = 0;
      } else if (appState === 'PLAYING') {
        openPause(true);
      } else if (appState === 'PAUSED') {
        closePause();
        audio.playButtonClick();
      }
      return;
    }

    if (appState === 'TITLE' && (code === 'Space' || code === 'Enter')) {
      hasUsedKeyboard = true;
      enterPlayFromTitle();
      audio.playButtonClick();
      return;
    }

    if (appState === 'RESULT' && (code === 'Space' || code === 'Enter')) {
      if (performance.now() < resultLockUntil) return;
      hasUsedKeyboard = true;
      canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
      audio.resume(false);
      resetGameState(true);
      audio.playButtonClick();
      return;
    }

    if (appState === 'PATCH_SELECT') {
      if (code === 'Digit1' || code === 'ArrowLeft' || code === 'KeyA') applyPatchChoice(0);
      if (code === 'Digit2' || code === 'ArrowRight' || code === 'KeyD') applyPatchChoice(1);
      return;
    }

    if (appState !== 'PLAYING') return;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      keys.left = true;
      hasUsedKeyboard = true;
      kbAimGlowTimer = 1.5;
    }
    if (code === 'ArrowRight' || code === 'KeyD') {
      keys.right = true;
      hasUsedKeyboard = true;
      kbAimGlowTimer = 1.5;
    }

    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyS' || code === 'ArrowDown') {
      hasUsedKeyboard = true;
      if (movePhase === 'GROUNDED' && (code === 'Space' || code === 'KeyW' || code === 'ArrowUp')) {
        keys.charge = true;
      } else if (movePhase === 'AIRBORNE' && !e.repeat) {
        // Prevent desktop Space/Up double-meaning accidental slam during early ascent or < 24px above platform!
        if ((code === 'Space' || code === 'KeyW' || code === 'ArrowUp') && isLowAltitudeSpaceGuard()) {
          return;
        }
        keys.slam = true;
        beginSlamFromAir();
      } else if ((movePhase === 'HITSTOP' || movePhase === 'AIM_SQUASH') && !e.repeat) {
        keys.slam = true;
        holdSlamActive = true;
        aimSquashAutoGuide = false;
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    var code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
    if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;

    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyS' || code === 'ArrowDown') {
      keys.charge = false;
      keys.slam = false;
      if (movePhase === 'HOVER_BRAKE' || movePhase === 'SLAM_DIVE' || movePhase === 'HITSTOP') {
        holdSlamActive = false;
      } else if (movePhase === 'AIM_SQUASH') {
        holdSlamActive = false;
        fireAimSquashLaunch();
      }
    }
  });

  // --- UI Button Wiring ---
  function toggleMute() {
    audio.unlock(true);
    var next = !audio.isMuted();
    audio.setMuted(next);
    profile.muted = next;
    Storage.saveProfile(profile);
    updateMuteLabels();
    if (!next) {
      if (appState === 'PLAYING') {
        audio.startBgm();
      }
      audio.playButtonClick();
    }
  }

  function openPause(fromUserClick) {
    if (appState !== 'PLAYING') return;
    appState = 'PAUSED';
    cancelSlingshot();
    kbChargeActive = false;
    kbChargeDist = 0;
    audio.stopBgm();
    audio.stopStretch(true);
    if (pauseSuspendTimerId) {
      clearTimeout(pauseSuspendTimerId);
      pauseSuspendTimerId = 0;
    }
    if (fromUserClick && !audio.isMuted()) {
      audio.playButtonClick();
      pauseSuspendTimerId = setTimeout(function () {
        pauseSuspendTimerId = 0;
        if (appState === 'PAUSED') {
          audio.suspend();
        }
      }, 80);
    } else {
      audio.suspend();
    }
    syncPauseStats();
    overlayPause.classList.remove('is-hidden');
  }

  function closePause() {
    if (appState !== 'PAUSED') return;
    if (pauseSuspendTimerId) {
      clearTimeout(pauseSuspendTimerId);
      pauseSuspendTimerId = 0;
    }
    overlayPause.classList.add('is-hidden');
    appState = 'PLAYING';
    lastFrameMs = 0;
    resumeGraceTimer = RESUME_GRACE_S;
    canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    audio.resume(true);
  }

  function blurActiveButton(el) {
    if (el && typeof el.blur === 'function') {
      try { el.blur(); } catch (_) {}
    }
  }

  btnStart.addEventListener('click', function () {
    blurActiveButton(btnStart);
    audio.unlock(true);
    canvasInputLockUntil = performance.now() + 180;
    lastBlurGuardMs = performance.now();
    enterPlayFromTitle();
    audio.playButtonClick();
  });

  function switchGameMode(nextMode, autoStart) {
    if (nextMode !== 'normal' && nextMode !== 'daily') return;
    gameMode = nextMode;
    syncTitleUi();
    resetGameState(!!autoStart);
    audio.playButtonClick();
  }

  if (btnModeNormal) {
    btnModeNormal.addEventListener('click', function (ev) {
      ev.stopPropagation();
      blurActiveButton(btnModeNormal);
      audio.unlock(true);
      if (gameMode !== 'normal') {
        switchGameMode('normal', false);
      }
    });
  }

  if (btnModeDaily) {
    btnModeDaily.addEventListener('click', function (ev) {
      ev.stopPropagation();
      blurActiveButton(btnModeDaily);
      audio.unlock(true);
      if (gameMode !== 'daily') {
        switchGameMode('daily', false);
      }
    });
  }

  if (btnSwitchMode) {
    btnSwitchMode.addEventListener('click', function () {
      blurActiveButton(btnSwitchMode);
      if (performance.now() < resultLockUntil) return;
      audio.unlock(true);
      audio.resume(false);
      canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
      lastBlurGuardMs = performance.now();
      var nextMode = gameMode === 'daily' ? 'normal' : 'daily';
      switchGameMode(nextMode, true);
    });
  }

  btnMute.addEventListener('click', function () {
    blurActiveButton(btnMute);
    lastBlurGuardMs = performance.now();
    toggleMute();
  });
  btnMutePause.addEventListener('click', function () {
    blurActiveButton(btnMutePause);
    toggleMute();
  });

  if (btnPatchReady) {
    btnPatchReady.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
    });
    btnPatchReady.addEventListener('click', function (e) {
      e.stopPropagation();
      blurActiveButton(btnPatchReady);
      audio.unlock(true);
      if (appState === 'PLAYING' && pendingMilestoneQueue.length > 0) {
        audio.playButtonClick();
        openPatchSelection(pendingMilestoneQueue.shift(), true);
      }
    });
  }

  btnPause.addEventListener('click', function () {
    blurActiveButton(btnPause);
    if (appState === 'PLAYING') {
      openPause(true);
    } else if (appState === 'PAUSED') {
      closePause();
      audio.playButtonClick();
    }
  });

  btnResume.addEventListener('click', function () {
    blurActiveButton(btnResume);
    closePause();
    audio.playButtonClick();
  });

  btnRestartPause.addEventListener('click', function () {
    blurActiveButton(btnRestartPause);
    audio.unlock(true);
    audio.resume(false);
    canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    resetGameState(true);
    audio.playButtonClick();
  });

  btnRestart.addEventListener('click', function () {
    blurActiveButton(btnRestart);
    if (performance.now() < resultLockUntil) return;
    audio.unlock(true);
    audio.resume(false);
    canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    resetGameState(true);
    audio.playButtonClick();
  });

  // Guard modal backdrops so tapping outside cards never leaks to canvas & gives helpful feedback
  overlayPatch.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
    if (e.target === overlayPatch && patchLockHint) {
      patchLockHint.textContent = '请先点选上方一件改件卡继续！';
    }
  });
  overlayPause.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
  });
  overlayResult.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
  });

  for (var pc = 0; pc < patchCards.length; pc++) {
    (function (idx) {
      patchCards[idx].addEventListener('click', function () {
        blurActiveButton(patchCards[idx]);
        applyPatchChoice(idx);
      });
    })(pc);
  }

  // --- Triple Background Pause Lifecycle (visibilitychange, pagehide, window.blur) ---
  function handleBackgroundPause() {
    if (isBackgrounded) return;
    isBackgrounded = true;
    stopLoop();
    if (patchLockTimerId) {
      clearTimeout(patchLockTimerId);
      patchLockTimerId = 0;
    }
    if (resultLockTimerId) {
      clearTimeout(resultLockTimerId);
      resultLockTimerId = 0;
    }
    if (pauseSuspendTimerId) {
      clearTimeout(pauseSuspendTimerId);
      pauseSuspendTimerId = 0;
    }
    if (bankFlashTimerId) {
      clearTimeout(bankFlashTimerId);
      bankFlashTimerId = 0;
    }
    cancelSlingshot();
    kbChargeActive = false;
    keys.left = false;
    keys.right = false;
    keys.charge = false;
    keys.slam = false;
    audio.suspend();

    if (appState === 'PLAYING') {
      appState = 'PAUSED';
      syncPauseStats();
      overlayPause.classList.remove('is-hidden');
    }
  }

  function handleWindowBlur() {
    // Holding/dragging to aim (or immediate post-release focus flicker) while visible must NEVER trigger accidental pause!
    var nowMs = performance.now();
    if (!document.hidden && (isPointerOrKeyHolding() || (nowMs - lastPointerUpMs) < 300 || (nowMs - lastBlurGuardMs) < 300)) {
      return;
    }
    handleBackgroundPause();
  }

  function handleForegroundResume() {
    if (!isBackgrounded) return;
    if (document.hidden) return;
    isBackgrounded = false;

    if (appState === 'PATCH_SELECT') {
      for (var k = 0; k < patchCards.length; k++) {
        patchCards[k].classList.remove('is-locked');
      }
      patchLockUntil = 0;
      if (patchLockHint) {
        patchLockHint.textContent = '轻点一张改件卡立刻生效';
      }
    }
    if (appState === 'RESULT') {
      resultLockUntil = 0;
      if (btnRestart) btnRestart.classList.remove('is-locked');
      if (btnSwitchMode) btnSwitchMode.classList.remove('is-locked');
    }

    if (appState === 'PLAYING') {
      resumeGraceTimer = Math.max(resumeGraceTimer, RESUME_GRACE_S);
      audio.resume(true);
    }
    startLoop();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) handleBackgroundPause();
    else handleForegroundResume();
  });
  window.addEventListener('pagehide', handleBackgroundPause);
  window.addEventListener('blur', handleWindowBlur);
  window.addEventListener('pageshow', handleForegroundResume);
  window.addEventListener('focus', handleForegroundResume);

  // --- Resize / Orientation / ResizeObserver (Zero per-frame reflow!) ---
  window.addEventListener('resize', resizeStage);
  window.addEventListener('orientationchange', resizeStage);
  if (typeof ResizeObserver !== 'undefined') {
    var ro = new ResizeObserver(resizeStage);
    ro.observe(stageEl);
  }

  // --- Boot ---
  resizeStage();
  resetGameState(false);
  renderMainCanvas();
  startLoop();
})();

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
  var PULL_MAX_PX = 120;
  var OVERLOAD_TIMEOUT_S = 3.20;
  var PANT_LOCK_S = 0.30;

  var HOVER_BRAKE_S = 0.075;
  var HITSTOP_S = 0.050;
  var AIM_SQUASH_BASE_S = 0.360;
  var AIM_SQUASH_NEEDLE_S = 0.420;
  var AIM_SLOW_SCALE = 0.18;
  var ONBOARD_SLOW_SCALE = 0.42;
  var AIM_MAX_ANGLE = 34 * Math.PI / 180;
  var RESUME_GRACE_S = 0.80;
  var MODAL_CLICK_LOCK_MS = 350;
  var CANVAS_POST_MODAL_LOCK_MS = 280;
  var TIDE_AIM_SLOW_FACTOR = 0.20;

  var V_DOWN = 1280;
  var V_SLAM = 1040;
  var V_OFFCENTER_SLAM = 650;
  var V_EARLY_MISS_SLAM = 560;
  var V_GROUND_VY_CAP = 835;
  var V_AIM = 1140;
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
  var btnMute = document.getElementById('btn-mute');
  var btnPause = document.getElementById('btn-pause');

  var overlayTitle = document.getElementById('overlay-title');
  var btnStart = document.getElementById('btn-start');
  var titleSkinNameEl = document.getElementById('title-skin-name');
  var titleSkinSwatchesEl = document.getElementById('title-skin-swatches');

  var overlayPause = document.getElementById('overlay-pause');
  var pauseStatsEl = document.getElementById('pause-stats');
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
  var resBestEl = document.getElementById('res-best');
  var resChainEl = document.getElementById('res-chain');
  var resultRecapEl = document.getElementById('result-recap');
  var resultHookEl = document.getElementById('result-hook');
  var resultSkinNameEl = document.getElementById('result-skin-name');
  var resultSkinSwatchesEl = document.getElementById('result-skin-swatches');
  var btnRestart = document.getElementById('btn-restart');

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

  function clearPools() {
    for (var i = 0; i < PARTICLE_MAX; i++) particles[i].active = false;
    for (var j = 0; j < POPUP_MAX; j++) popups[j].active = false;
    for (var k = 0; k < RING_MAX; k++) rings[k].active = false;
    for (var b = 0; b < BUBBLE_MAX; b++) bubbles[b].active = false;
    for (var c = 0; c < COIN_MAX; c++) bankCoins[c].active = false;
  }

  // Zero-GC scratch slots for unified post-clamp popup + comic bubble anti-overlap pass
  var LABEL_MAX = POPUP_MAX + BUBBLE_MAX;
  var labelSlots = new Array(LABEL_MAX);
  for (var li = 0; li < LABEL_MAX; li++) {
    labelSlots[li] = {
      isBubble: false, item: null, x: 0, drawY: 0, alpha: 1, halfW: 40
    };
  }

  function lateralBubbleX(cx) {
    return clamp(cx > SHAFT_W * 0.5 ? (cx - 64) : (cx + 64), 48, SHAFT_W - 48);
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

  function getPopupSafeBounds() {
    var topPad = Math.max(86, 84 / Math.max(0.45, view.scale));
    var botPad = tideActive
      ? Math.max(150, 142 / Math.max(0.45, view.scale))
      : Math.max(132, 124 / Math.max(0.45, view.scale));
    var lo = camY + topPad;
    var hi = Math.max(lo + 40, camY + view.viewLogH - botPad);
    return { lo: lo, hi: hi, fadeStart: hi };
  }

  // Centered callout popups (unified vy = -38, initial stagger >= 28px, zero bottom-pinning!)
  function spawnPopup(x, y, text, color, scale) {
    var bounds = getPopupSafeBounds();
    var nx = clamp(x, 72, SHAFT_W - 72);
    var ny = y;

    // Never sit directly over the pony's face/cheeks
    if (Math.abs(nx - pony.x) < 48 && Math.abs(ny - pony.y) < 42) {
      ny = pony.y - 50;
    }
    ny = clamp(ny, bounds.lo, bounds.hi);

    // Vertically stagger >= 28px against any nearby active popup or bubble
    for (var pass = 0; pass < 6; pass++) {
      var collided = false;
      for (var k = 0; k < POPUP_MAX; k++) {
        var other = popups[k];
        if (!other.active) continue;
        if (Math.abs(other.x - nx) < 120 && Math.abs(other.y - ny) < 28) {
          collided = true;
          ny = (ny - 28 >= bounds.lo) ? (ny - 28) : Math.min(bounds.hi, ny + 28);
          break;
        }
      }
      if (!collided) {
        for (var bIdx = 0; bIdx < BUBBLE_MAX; bIdx++) {
          var bb = bubbles[bIdx];
          if (!bb.active) continue;
          if (Math.abs(bb.x - nx) < 96 && Math.abs(bb.y - ny) < 28) {
            collided = true;
            ny = (ny - 28 >= bounds.lo) ? (ny - 28) : Math.min(bounds.hi, ny + 28);
            break;
          }
        }
      }
      if (!collided) break;
    }
    ny = clamp(ny, bounds.lo, bounds.hi);

    for (var i = 0; i < POPUP_MAX; i++) {
      var u = popups[i];
      if (!u.active) {
        u.active = true;
        u.x = nx;
        u.y = ny;
        u.vy = -38;
        u.text = text;
        u.color = color || '#FFF6E0';
        u.life = 0.90;
        u.maxLife = 0.90;
        u.scale = scale || 1;
        return;
      }
    }
  }

  // Lateral comic speech mini-bubbles (strictly pony.x ± 56, equalized vy = -38!)
  function spawnBubble(x, y, text, bg, fg) {
    var bounds = getPopupSafeBounds();
    var bx = clamp(x, 48, SHAFT_W - 48);
    var by = clamp(y, bounds.lo + 10, bounds.hi - 10);

    for (var pass = 0; pass < 6; pass++) {
      var hit = false;
      for (var p = 0; p < POPUP_MAX; p++) {
        var pu = popups[p];
        if (!pu.active) continue;
        if (Math.abs(pu.x - bx) < 96 && Math.abs(pu.y - by) < 28) {
          hit = true;
          by = (by - 28 >= bounds.lo + 10) ? (by - 28) : Math.min(bounds.hi - 10, by + 28);
          break;
        }
      }
      if (!hit) {
        for (var k = 0; k < BUBBLE_MAX; k++) {
          var ob = bubbles[k];
          if (!ob.active) continue;
          if (Math.abs(ob.x - bx) < 64 && Math.abs(ob.y - by) < 28) {
            hit = true;
            by = (by - 28 >= bounds.lo + 10) ? (by - 28) : Math.min(bounds.hi - 10, by + 28);
            break;
          }
        }
      }
      if (!hit) break;
    }
    by = clamp(by, bounds.lo + 10, bounds.hi - 10);

    for (var i = 0; i < BUBBLE_MAX; i++) {
      var b = bubbles[i];
      if (!b.active) {
        b.active = true;
        b.x = bx;
        b.y = by;
        b.vx = (bx >= pony.x ? 10 : -10);
        b.vy = -38;
        b.text = text;
        b.bg = bg || '#FFF9EE';
        b.fg = fg || '#241612';
        b.life = 0.76;
        b.maxLife = 0.76;
        return;
      }
    }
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

  // Dedicated 50ms HITSTOP -> Pending Launch buffer (preserves full 50ms squash before upward stretch!)
  var pendingLaunch = {
    active: false,
    vx: 0,
    vy: 0,
    canAimSquash: false,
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
      bestComboMult: 1,
      bankedCount: 0,
      bankedTotal: 0,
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

  // 3-Stage Diegetic Onboarding (0 = Floor-0 pull arc, 1 = 2-3F 0.42x slam slow-mo, 2 = 4F pincushion bank, 3 = done)
  var onboardStage = profile.tutorialDone ? 3 : 0;
  var onboardSlowTimer = 0;
  var onboardSlowTriggered = false;
  var onboardSlowFloor = 2;
  var onboardAnimPhase = 0;

  // Timers & Dual-Clock
  var hitstopTimer = 0;
  var hoverTimer = 0;
  var aimSquashTimer = 0;
  var aimSquashMax = AIM_SQUASH_BASE_S;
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

  // Single source of truth for live at-risk pending score (100% parity across HUD, soft-land banking & lostUnbanked!)
  function currentPendingTotal() {
    if (pendingBaseScore <= 0) return 0;
    var bankFactor = hasPatch('thick_cushion') ? 1.30 : 1.0;
    return Math.round(pendingBaseScore * currentMult() * bankFactor);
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
          audio.unlock();
          if (unlocked) {
            applyActiveSkin(sk.id);
            Storage.saveProfile(profile);
            audio.playSkinSwitch();
            pony.injectImpact(0.75, 0, -1);
            hoopPony.pokeAt(0, 0, 1.0);
            refreshAllSwatchBars();
          } else {
            audio.playButtonClick();
            if (labelEl) {
              labelEl.textContent = sk.name + ' · ' + sk.unlockDesc;
            }
          }
        });
        containerEl.appendChild(btn);
      })(skins[i]);
    }
    var curSkin = Storage.getSkinById(profile.activeSkin);
    if (labelEl) {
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

  function syncHud() {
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
    var mood = pony.frenzy ? '金线福马' : (pony.mouthTarget > 0 ? '笑笑马' : '哭哭马');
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
    if (bankFlashTimerId) {
      clearTimeout(bankFlashTimerId);
      bankFlashTimerId = 0;
      if (hudScoreEl) hudScoreEl.classList.remove('is-bank-flash');
    }
    stretchSpeedSmoothed = 0;
    lastAimTickBucket = 0;
    audio.stopStretch(true);

    level.reset();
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

    tel = createFreshTelemetry();
    onboardStage = profile.tutorialDone ? 3 : 0;
    onboardSlowTimer = 0;
    onboardSlowTriggered = false;
    onboardSlowFloor = 2;
    onboardAnimPhase = 0;

    hitstopTimer = 0;
    hoverTimer = 0;
    aimSquashTimer = 0;
    aimSquashMax = AIM_SQUASH_BASE_S;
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
      audio.startBgm();
    } else {
      overlayTitle.classList.remove('is-hidden');
      appState = 'TITLE';
      stageEl.classList.add('is-title');
      audio.stopBgm();
      refreshAllSwatchBars();
    }

    syncHud();
  }

  // --- Launch Velocity Curve (Exact Top-15% Overload Red Zone: 102..120px -> 1010 px/s!) ---
  function computePullVelocity(distPx) {
    if (distPx <= CANCEL_DEADZONE_PX) return { speed: 0, norm: 0, overload: false };
    if (distPx <= PULL_OVERLOAD_START_PX) {
      var p = (distPx - CANCEL_DEADZONE_PX) / (PULL_OVERLOAD_START_PX - CANCEL_DEADZONE_PX);
      var v = 260 + 620 * Math.pow(p, 0.85);
      return { speed: v, norm: p * 0.85, overload: false };
    }
    var overFrac = clamp((distPx - PULL_OVERLOAD_START_PX) / (PULL_MAX_PX - PULL_OVERLOAD_START_PX), 0, 1);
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
    spawnBurst(0, pony.x, pony.y + 18, 8, 40, 150, 3, 6, 0.42, ['#FAF0DC', '#FFD166']);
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

    pony.vx *= 0.10;
    pony.vy = 0;
    pony.scaleX = 1.16;
    pony.scaleY = 0.88;
    audio.playHoverPing();
    spawnRing(pony.x, pony.y, 52, '#FFD166', 2.5, 0.24);
    spawnBubble(lateralBubbleX(pony.x), pony.y - 34, '叮!', '#FFF6D6', '#A6241B');
  }

  function fireAimSquashLaunch() {
    if (movePhase !== 'AIM_SQUASH') return;
    var ang = clamp(aimSquashAngle, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
    var v = Math.min(V_AIM, V_CAP);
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
    tel.aimSquashLaunches += 1;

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
    pony.injectImpact(1.25, 0, -1);

    pendingBaseScore = 0;
    comboIdx = 0;
    smileChain = 0;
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
    spawnPopup(pony.x, pony.y - 50, reasonText || (wasSmiling ? '劈叉打回哭哭马!' : '呜啵~ 打滑啦!'), '#FF9F8F', 1.05);
    spawnBubble(lateralBubbleX(pony.x), pony.y - 24, '呜啵~', '#FFF5EE', '#B82118');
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
    if (comboIdx > 0 || pendingBaseScore > 0) {
      pendingBaseScore += pts;
    } else {
      score += pts;
    }
    audio.playThreadCollect();
    spawnBurst(2, th.x, th.y, 8, 50, 160, 3, 5, 0.42, ['#FFD166', '#FFF6E0']);
    spawnPopup(th.x, th.y - 20, '+' + pts + ' 金线', '#FFE066', 0.85);
    syncHud();
  }

  // --- Slam Touchdown Resolution (True 50ms Squash-Hold HITSTOP before Launch!) ---
  function handleSlamLanding(plat, hitX, surfaceY) {
    pony.x = hitX;
    pony.y = surfaceY - PONY_R;

    // 1. Anti-cheese guard: repeating same/lower floor -> gentle ±10° steer toward next floor (never dead vx = 0!)
    if (plat.floor <= highestSlammedFloor) {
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
      spawnPopup(pony.x, pony.y - 50, '向上砸新层!', '#EED7A8', 0.9);
      return;
    }

    var bullW = getEffectiveBullseyeWidth(plat);
    var offCenter = hitX - plat.x;
    var absOff = Math.abs(offCenter);
    var isBullseye = absOff <= bullW * 0.5 + 6;

    // 2. Seesaw off-center slam wipeout check
    if (plat.type === 'seesaw') {
      if (absOff > bullW * 0.5 + 10) {
        var torqueMult = hasPatch('anti_slip') ? 2.4 : 5.2;
        plat.angVel += Math.sign(offCenter) * torqueMult;
        audio.playSeesawCreak(plat.angVel);
        if (!hasPatch('anti_slip') || absOff > plat.w * 0.36) {
          triggerWipeout(plat, hitX, '砸偏裁缝尺! 劈叉翻车~', 'fall_seesaw');
          return;
        }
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

    // --- Graded Hit Check: Off-Center Slam (missed red heart) ---
    // Cannot build or sustain smile combo (连笑), and caps launch height to close instant-slam exploit!
    if (!isBullseye) {
      if (smileChain > 0 || comboIdx > 0) {
        smileChain = 0;
        comboIdx = 0;
        pony.frenzy = false;
        pony.setSmile(false, 0.85);
        audio.setBgmIntensity(1, false);
      }
      score += 25;

      if (plat.type === 'silk') {
        plat.silkLocked = true;
        plat.silkLockX = clamp(offCenter, -plat.w * 0.4, plat.w * 0.4);
        tel.silkLocks += 1;
        audio.playSilkStitchLock();
        spawnPopup(pony.x, pony.y - 82, '金针咬停!', '#E0E5FF', 0.90);
      }

      var missBounceSpd = slamWasEarly ? V_EARLY_MISS_SLAM : V_OFFCENTER_SLAM;
      if (plat.type === 'cardboard') {
        plat.broken = true;
        tel.cardboardSmashes += 1;
        audio.playCardboardBurst();
        spawnBurst(1, plat.x, plat.y + 8, 14, 70, 220, 4.5, 9.5, 0.55, ['#D9A76A', '#B57F45', '#FAF0DC']);
        missBounceSpd = Math.max(missBounceSpd, 680);
      } else if (plat.type === 'steam' && plat.steamActive) {
        tel.steamBlasts += 1;
        audio.playSteamBlast();
        spawnBurst(0, plat.x, surfaceY, 16, 70, 240, 5, 11, 0.55, ['#FFFFFF', '#E6F4F9', '#FFD166']);
        missBounceSpd = 920;
      } else {
        audio.playDullBounce();
      }

      pony.injectImpact(0.85, 0, -1);
      shakeMag = 3.2;
      spawnRing(pony.x, surfaceY, 46, '#EED7A8', 2.2, 0.24);
      spawnBurst(0, pony.x, surfaceY, 6, 45, 130, 2.5, 5, 0.36, ['#FAF0DC', '#EED7A8']);
      spawnPopup(pony.x, pony.y - 50, '砸偏了一点', '#FFD0A8', 0.96);
      if (tel.bullseyes === 0) {
        spawnPopup(pony.x, pony.y - 78, '对准红心再砸连笑!', '#FFE38A', 0.86);
      }

      var missAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 6);
      pony.x = hitX;
      pony.y = surfaceY - PONY_R;
      pony.vx = Math.sin(missAng) * missBounceSpd;
      pony.vy = -Math.cos(missAng) * missBounceSpd;
      pony.hitstopHold = false;
      pony.squashGroundY = null;
      pony.triggerStretchLaunch(pony.vx, pony.vy);
      movePhase = 'AIRBORNE';
      airTime = 0;
      slamWasEarly = false;
      slamInitiated = false;
      holdSlamActive = false;
      launchGraceTimer = 0.12;
      syncHud();
      return;
    }

    // --- Genuine Red-Heart Hit: Builds & Sustains Smile Combo (连笑)! ---
    // Advance 3-stage onboarding cleanly once player lands their first red-heart smile
    if (onboardStage <= 1) {
      onboardStage = 2;
      onboardSlowTimer = 0;
    }

    // 3. Edge-triggered frown-to-smile flip (︵ -> ◡): increment tel.smileFlips strictly on true !wasSmiling transitions!
    var wasSmiling = pony.mouthTarget > 0;
    pony.setSmile(true, 1.25);
    if (!wasSmiling) {
      tel.smileFlips += 1;
      audio.playSmileChirp();
      spawnParticle(3, pony.x - 12, pony.y - 4, -95, -210, 5.5, 0.55, '#5BC0EB');
      spawnNoteSparks(pony.x, pony.y - 16, 3, ['#FFD166', '#FFF6E0', '#FF8D76']);
      spawnBubble(lateralBubbleX(pony.x), pony.y - 24, '啾!', '#FFF6D6', '#D83A2E');
    }

    // 4. Combo, Telemetry & Score Escalation (strictly earned via genuine red-heart hits!)
    var stepGain = plat.type === 'cardboard' ? 2 : 1;
    comboIdx = Math.min(MULTIPLIERS.length - 1, comboIdx + stepGain);
    smileChain += 1;
    if (smileChain > maxSmileChain) maxSmileChain = smileChain;

    tel.bullseyes += 1;
    var curM = currentMult();
    if (curM > tel.bestComboMult) tel.bestComboMult = curM;

    var enteredFrenzy = false;
    if (smileChain >= 3 && !pony.frenzy) {
      pony.frenzy = true;
      enteredFrenzy = true;
      tel.frenzyCount += 1;
    }

    var basePts = 120 + plat.floor * 5;
    if (plat.type === 'cardboard') basePts += 60;
    if (plat.type === 'steam' && plat.steamActive) basePts += 90;
    pendingBaseScore += basePts;

    audio.setBgmIntensity(curM, pony.frenzy);
    if (enteredFrenzy) {
      audio.playFrenzyFanfare();
      spawnNoteSparks(pony.x, pony.y - 18, 5, ['#FFD166', '#FFF6E0', '#FF6B57']);
    }

    // 5. Pin pony into full 50ms HITSTOP deep pancake squash with > < squeeze-joy eyes!
    hitstopTimer = HITSTOP_S;
    shakeMag = 8.0;
    pony.x = hitX;
    pony.y = surfaceY - PONY_R * 0.72;
    pony.vx = 0;
    pony.vy = 0;
    pony.enterHitstopSquash(surfaceY, true);
    aimSquashAngle = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 18);
    aimDragBaseAngle = aimSquashAngle;

    if (plat.type === 'silk') {
      plat.silkLocked = true;
      plat.silkLockX = clamp(offCenter, -plat.w * 0.4, plat.w * 0.4);
      tel.silkLocks += 1;
      audio.playSilkStitchLock();
      spawnPopup(pony.x, pony.y - 82, '金针咬停!', '#E0E5FF', 0.92);
    }

    if (hasPatch('wide_bull')) {
      spawnRing(pony.x, surfaceY, 140, '#FFD166', 3.5, 0.38);
      magnetizeThreads(140);
    } else if (pony.frenzy) {
      magnetizeThreads(115);
    }

    // Corrugated cardboard center burst -> 50ms squash then guaranteed V_BOX upward rocket
    if (plat.type === 'cardboard') {
      plat.broken = true;
      tel.cardboardSmashes += 1;
      audio.playCardboardBurst();
      spawnBurst(1, plat.x, plat.y + 8, 18, 90, 310, 5, 11, 0.65, ['#D9A76A', '#B57F45', '#FAF0DC']);
      spawnRing(pony.x, surfaceY, 82, '#FFD166', 3.2, 0.30);
      spawnPopup(pony.x, pony.y - 50, '纸板砸爆! 连笑×' + smileChain, '#FFD166', 1.15);
      spawnBubble(lateralBubbleX(pony.x), pony.y - 24, '咔嚓!', '#F6DF96', '#7D4D32');

      var boxAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 10);
      pendingLaunch.active = true;
      pendingLaunch.vx = Math.sin(boxAng) * V_BOX;
      pendingLaunch.vy = -Math.cos(boxAng) * V_BOX;
      pendingLaunch.canAimSquash = false;
      pendingLaunch.plat = plat;
      pendingLaunch.surfaceY = surfaceY;
      pendingLaunch.launchGrace = 0.08;
      movePhase = 'HITSTOP';
      syncHud();
      return;
    }

    level.stampPlatform(plat, hitX, comboIdx);

    // Steam iron active blast -> 50ms squash then V_STEAM rocket
    if (plat.type === 'steam' && plat.steamActive) {
      tel.steamBlasts += 1;
      audio.playSteamBlast();
      spawnBurst(0, plat.x, surfaceY, 20, 80, 290, 6, 14, 0.62, ['#FFFFFF', '#E6F4F9', '#FFD166']);
      spawnRing(pony.x, surfaceY, 96, '#FFFFFF', 4, 0.34);
      spawnPopup(pony.x, pony.y - 50, '蒸汽冲天! 连笑×' + smileChain, '#FFF6E0', 1.2);

      var stAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 8);
      pendingLaunch.active = true;
      pendingLaunch.vx = Math.sin(stAng) * V_STEAM;
      pendingLaunch.vy = -Math.cos(stAng) * V_STEAM;
      pendingLaunch.canAimSquash = false;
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

    var callout = enteredFrenzy
      ? ('金线福马狂潮! 连笑×' + smileChain)
      : ('正中红心! 连笑×' + smileChain);
    spawnPopup(pony.x, pony.y - 50, callout, '#FFD166', 1.12);

    var recoilAng = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 12);
    var vLaunch = Math.min(V_SLAM, V_CAP);
    pendingLaunch.active = true;
    pendingLaunch.vx = Math.sin(recoilAng) * vLaunch;
    pendingLaunch.vy = -Math.cos(recoilAng) * vLaunch;
    pendingLaunch.canAimSquash = true;
    pendingLaunch.plat = plat;
    pendingLaunch.surfaceY = surfaceY;
    pendingLaunch.launchGrace = 0.08;
    movePhase = 'HITSTOP';

    syncHud();
  }

  function resolvePendingHitstopLaunch() {
    if (!pendingLaunch.active) return;
    pendingLaunch.active = false;

    if (pendingLaunch.canAimSquash && holdSlamActive && pendingLaunch.plat && !pendingLaunch.plat.broken && !pendingLaunch.plat.collapsed) {
      movePhase = 'AIM_SQUASH';
      aimSquashPlat = pendingLaunch.plat;
      aimSquashMax = (hasPatch('magic_needle') && smileChain >= 3) ? AIM_SQUASH_NEEDLE_S : AIM_SQUASH_BASE_S;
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
    launchGraceTimer = pendingLaunch.launchGrace;
  }

  // --- Soft Landing Resolution (Defensive Banking + Gold-Coin Transfer + Cushion Sew-Back!) ---
  function handleSoftLanding(plat, hitX, surfaceY) {
    pony.x = hitX;
    pony.y = surfaceY - PONY_R;
    pony.vx = 0;
    pony.vy = 0;
    pony.hitstopHold = false;
    pony.squashGroundY = null;
    pony.injectImpact(0.55, 0, -1);

    groundedPlat = plat;
    movePhase = 'GROUNDED';
    airTime = 0;
    slamWasEarly = false;
    slamInitiated = false;
    holdSlamActive = false;
    kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, plat.floor, 28);

    currentFloor = plat.floor;
    syncFloorProgress(plat.floor);

    // Defensive banking of live at-risk combo score -> permanently safe #hud-score (100% parity via currentPendingTotal!)
    var mult = currentMult();
    if (pendingBaseScore > 0) {
      var gained = currentPendingTotal();
      score += gained;
      tel.bankedCount += 1;
      tel.bankedTotal += gained;
      pony.shyHugTimer = 0.70;

      var earnedCushion = false;
      if (mult >= 3 && cushions < maxCushions) {
        cushions += 1;
        earnedCushion = true;
        spawnPopup(pony.x, pony.y - 82, '+1 软棉托底枕!', '#FFD166', 1.12);
      }

      audio.playSoftPlop(gained, earnedCushion);
      spawnBurst(0, pony.x, pony.y, earnedCushion ? 16 : 10, 50, 160, 3.5, 6.5, 0.55, ['#FFD166', '#FAF0DC']);
      spawnNoteSparks(pony.x, pony.y - 14, earnedCushion ? 4 : 3, ['#FFD166', '#FFE699', '#FFF9EE']);
      spawnPopup(pony.x, pony.y - 50, '落袋 +' + gained + '分!', '#FFE699', 1.08);
      spawnBankCoins(pony.x, pony.y - 10, Math.min(11, 5 + Math.floor(gained / 140)));
      triggerScoreBankFlash();

      pendingBaseScore = 0;
      comboIdx = 0;
      smileChain = 0;
      pony.frenzy = false;
      pony.setSmile(false, 0.6);
      audio.setBgmIntensity(1, false);

      // Complete 3-stage onboarding cleanly once player banks!
      if (onboardStage < 3) {
        onboardStage = 3;
        profile.tutorialDone = true;
        Storage.saveProfile(profile);
      }
    } else {
      audio.playSoftPlop(0, false);
    }

    if (peakFloor >= 6 && tel.bullseyes >= 1 && onboardStage < 3) {
      onboardStage = 3;
      profile.tutorialDone = true;
      Storage.saveProfile(profile);
    }

    // Platform-specific soft-land effects
    if (plat.type === 'cardboard' && plat.collapseTimer < 0) {
      plat.collapseTimer = 0.65;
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

    // Deferred 12F / 24F milestone modal: open cleanly ONLY on stable grounded landing!
    if (appState === 'PLAYING' && pendingMilestoneQueue.length > 0) {
      silkSlideVx = 0;
      if (plat.type === 'cardboard') plat.collapseTimer = -1;
      openPatchSelection(pendingMilestoneQueue.shift());
    }
  }

  // --- 12F Red Ribbon Milestone & Deferred Tailor Patch 2-Choice (never interrupts mid-air!) ---
  function checkMilestoneRibbon() {
    for (var i = 0; i < level.ribbons.length; i++) {
      var rb = level.ribbons[i];
      if (!rb.torn && pony.y <= rb.y && rb.floor >= nextMilestoneFloor) {
        rb.torn = true;
        nextMilestoneFloor = rb.floor + 12;
        syncFloorProgress(rb.floor);
        pendingMilestoneQueue.push(rb.floor);
        audio.playRibbonTear();
        spawnBurst(2, SHAFT_W * 0.5, rb.y, 24, 90, 280, 5, 9, 0.85, ['#D83A2E', '#FFD166', '#FAF0DC']);
        spawnBubble(lateralBubbleX(pony.x), rb.y - 16, '咔嚓!', '#FFF6D6', '#D83A2E');
        spawnPopup(SHAFT_W * 0.5, rb.y - 28, rb.floor + '层红绸已剪! 落台选改件', '#FFD166', 1.05);
        syncHud();
        return;
      }
    }
  }

  function openPatchSelection(floorNum) {
    syncFloorProgress(floorNum);
    syncHud();

    appState = 'PATCH_SELECT';
    dragActive = false;
    activePointerId = null;
    kbChargeActive = false;
    kbChargeDist = 0;
    audio.stopStretch();

    var all = window.KUKU_PATCHES;
    var unowned = [];
    for (var i = 0; i < all.length; i++) {
      if (!ownedPatches[all[i].id]) unowned.push(all[i]);
    }

    // Unified +800 bonus card & genuine post-60F fallbacks (100% exact copy-to-effect match!)
    var pair = [];
    if (unowned.length >= 2) {
      var a = Math.floor(Math.random() * unowned.length);
      var b = (a + 1 + Math.floor(Math.random() * (unowned.length - 1))) % unowned.length;
      pair.push(unowned[a], unowned[b]);
    } else if (unowned.length === 1) {
      pair.push(unowned[0], {
        id: 'bonus_score',
        icon: '金',
        name: '金线大赏',
        desc: '立即入账 +800 分，并缝补 +1 层软棉托底枕！'
      });
    } else {
      pair.push(
        { id: 'bonus_score', icon: '金', name: '金线大赏', desc: '立即入账 +800 分，并缝补 +1 层软棉托底枕！' },
        { id: 'bonus_cushion', icon: '枕', name: '锦缎加枕', desc: '立刻补满软棉托底枕，并大幅推退剪刀红潮！' }
      );
    }

    activePatchChoices = pair;
    patchMilestoneText.textContent = '已剪破 ' + floorNum + ' 层红绸（最高 ' + peakFloor + ' 层）！挑一件工坊暗线强化';

    patchLockUntil = performance.now() + MODAL_CLICK_LOCK_MS;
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
    }, MODAL_CLICK_LOCK_MS + 5);
  }

  function applyPatchChoice(index) {
    if (appState !== 'PATCH_SELECT') return;
    if (performance.now() < patchLockUntil) return;
    var chosen = activePatchChoices[index];
    if (!chosen) return;

    // Mandate C2: proactively unlock & resume audio in case tab backgrounded during patch selection!
    audio.unlock();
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
    canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    resumeGraceTimer = RESUME_GRACE_S;

    // Keep grounded landing completely stable after picking upgrade
    silkSlideVx = 0;
    if (movePhase === 'GROUNDED' && groundedPlat) {
      if (groundedPlat.type === 'cardboard') groundedPlat.collapseTimer = 0.65;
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
        }
        audio.setBgmIntensity(currentMult(), pony.frenzy);
        spawnPopup(pony.x, pony.y - 50, '神针软枕救场! 保留倍率', '#FFD166', 1.12);
      } else {
        tel.lostUnbanked += currentPendingTotal();
        pendingBaseScore = 0;
        comboIdx = 0;
        smileChain = 0;
        pony.frenzy = false;
        pony.setSmile(false, 0.9);
        audio.setBgmIntensity(1, false);
        spawnPopup(pony.x, pony.y - 50, '软棉枕托底救场!', '#FFD166', 1.12);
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
    tel.lostUnbanked += currentPendingTotal();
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
    var prevBestFloor = profile.bestFloor;
    var prevBestScore = profile.bestScore;
    profile.totalGames += 1;
    profile.totalSmiles += tel.smileFlips;
    if (tel.bestComboMult > profile.bestComboMult) {
      profile.bestComboMult = tel.bestComboMult;
    }
    var beatFloor = peakFloor > prevBestFloor && peakFloor > 0;
    var beatScore = score > prevBestScore && score > 0;
    if (beatFloor) profile.bestFloor = peakFloor;
    if (beatScore) profile.bestScore = score;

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
    resultCodeEl.textContent = 'NO.' + receiptNum + ' · 工坊质检回执单';
    resultStampLabelEl.textContent = stampObj.label;
    resultStampSubEl.textContent = stampObj.sub;

    var heading = '哭哭马掉进剪刀堆啦';
    if (peakFloor >= 56) heading = '绝版国宝福马诞生！';
    else if (peakFloor >= 30) heading = '全网求返单的笑笑马！';
    else if (peakFloor >= 12) heading = '红绸已破，手感渐入佳境！';
    else if (tel.smileFlips >= 1) heading = '刚刚把嘴角弹笑啦！';

    resultHeadingEl.textContent = heading;
    resFloorEl.textContent = peakFloor + '层';
    resScoreEl.textContent = String(score);
    resBestEl.textContent = String(profile.bestScore);
    resChainEl.textContent = maxSmileChain + '连';

    // Telemetry-driven comedy receipt recap & prioritized next-milestone gap hook
    resultRecapEl.textContent = Storage.buildTelemetryRecap(tel, peakFloor, score);
    resultHookEl.textContent = Storage.buildNextGoalHook(profile, peakFloor, score, newlyUnlocked, beatFloor, beatScore);

    // Prepare interactive embroidery hoop mini pony with active felt colorway
    hoopPony.reset(0, 0);
    hoopPony.setSkin(Storage.getSkinById(profile.activeSkin));
    hoopPony.setSmile(maxSmileChain >= 2, 1.0);
    hoopPony.frenzy = maxSmileChain >= 3;
    hoopParticles.length = 0;

    // 350ms click-through lock on result modal so mid-action taps never accidentally restart!
    resultLockUntil = performance.now() + MODAL_CLICK_LOCK_MS;
    if (btnRestart) btnRestart.classList.add('is-locked');
    if (resultLockTimerId) clearTimeout(resultLockTimerId);
    resultLockTimerId = setTimeout(function () {
      resultLockTimerId = 0;
      if (btnRestart) btnRestart.classList.remove('is-locked');
    }, MODAL_CLICK_LOCK_MS + 5);

    refreshAllSwatchBars();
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
    level.update(effectiveSimDt, realDt, Math.max(camY + view.viewLogH, tideY), function (collapsedPlat) {
      audio.playCardboardBurst();
      spawnBurst(1, collapsedPlat.x, collapsedPlat.y + 8, 14, 70, 220, 4.5, 9.5, 0.58, ['#D9A76A', '#B57F45', '#FAF0DC']);
      spawnBubble(lateralBubbleX(collapsedPlat.x), collapsedPlat.y - 14, '咔嚓!', '#F6DF96', '#7D4D32');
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

      // Overload red-zone timeout check (> 102px for > 1.45s -> safe in-place deflate!)
      if (movePhase === 'GROUNDED' && (dragActive || kbChargeActive)) {
        var curDist = dragActive ? Math.hypot(dragStartX - dragCurrX, dragStartY - dragCurrY) : kbChargeDist;
        if (curDist > PULL_OVERLOAD_START_PX) {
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
      pony.x += pony.vx * effectiveSimDt;
      if (hoverTimer <= 0) {
        movePhase = 'SLAM_DIVE';
        pony.vx = 0;
        pony.vy = V_DOWN;
        pony.scaleX = 0.72;
        pony.scaleY = 1.36;
      }
    } else if (movePhase === 'AIM_SQUASH') {
      aimSquashTimer -= realDt;
      if (aimSquashPlat && !aimSquashPlat.broken && !aimSquashPlat.collapsed) {
        pony.x = clamp(pony.x + aimSquashPlat.vx * effectiveSimDt, WALL_PAD + PONY_R, SHAFT_W - WALL_PAD - PONY_R);
        var sy = level.getSurfaceYAt(aimSquashPlat, pony.x);
        pony.y = sy - PONY_R * 0.72;
        pony.squashGroundY = sy;
      }
      if (aimSquashTimer <= 0 || !holdSlamActive) {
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

      var minWallX = WALL_PAD + PONY_R;
      var maxWallX = SHAFT_W - WALL_PAD - PONY_R;
      if (pony.x < minWallX) {
        pony.x = minWallX;
        applyWallBounce(1);
      } else if (pony.x > maxWallX) {
        pony.x = maxWallX;
        applyWallBounce(-1);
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

    // 10. Check 12F Red Ribbon Milestone (deferred until stable grounded landing!)
    if (appState === 'PLAYING') {
      checkMilestoneRibbon();
      if (movePhase === 'GROUNDED' && groundedPlat && !dragActive && !kbChargeActive && pendingMilestoneQueue.length > 0) {
        silkSlideVx = 0;
        if (groundedPlat.type === 'cardboard') groundedPlat.collapseTimer = -1;
        openPatchSelection(pendingMilestoneQueue.shift());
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
        groundedPlat = level.platforms[0];
        pony.x = groundedPlat ? groundedPlat.x : SHAFT_W * 0.5;
        pony.y = (groundedPlat ? groundedPlat.y : 0) - PONY_R;
        pony.vx = 0;
        pony.vy = 0;
        pony.hitstopHold = false;
        pony.squashGroundY = null;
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
        kbAimAngle = findSmartRecoilAngle(pony.x, pony.y, groundedPlat ? groundedPlat.floor : 0, 28);
        audio.setBgmIntensity(1, false);
        audio.playCushionSave();
        spawnPopup(pony.x, pony.y - 50, '软垫兜回 0 层!', '#FFE38A', 0.95);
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

  // --- Keyboard Dual-Input Parity (Space starts at 48px, crisp 104 px/s charge, HITSTOP A/D steering!) ---
  function updateKeyboardControls(realDt) {
    if (appState !== 'PLAYING') return;
    var steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    if (movePhase === 'GROUNDED' && pantLockTimer <= 0 && !dragActive) {
      if (steer !== 0) {
        hasUsedKeyboard = true;
        kbAimAngle = clamp(kbAimAngle + steer * 1.75 * realDt, -1.04, 1.04);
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

    // 1. FULL-BLEED PHYSICAL BACKGROUND (Zero black bars, zero hard seams!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var scrollY = -camY * scale;
    if (offsetX > 1) {
      var wingImg = textures.workshopWing;
      var ww = wingImg.width;
      var wh = wingImg.height;
      var parY = (scrollY * 0.45) % wh;
      var startY = parY > 0 ? parY - wh : parY;
      var leftEnd = Math.ceil(offsetX) + 2;
      var rightStart = Math.max(0, Math.floor(cssW - offsetX) - 2);
      for (var wy = startY; wy < cssH; wy += wh) {
        for (var lx = 0; lx < leftEnd; lx += ww) {
          ctx.drawImage(wingImg, lx, wy);
        }
        for (var rx = rightStart; rx < cssW; rx += ww) {
          ctx.drawImage(wingImg, rx, wy);
        }
      }

      // Warm pre-baked atelier desk-lamp cone + recessed outer shadow framing the walnut shaft
      if (textures.deskLampGlow) {
        var lampW = Math.max(leftEnd * 1.15, 280);
        var lampH = Math.max(cssH * 0.72, 360);
        ctx.drawImage(textures.deskLampGlow, leftEnd * 0.5 - lampW * 0.5, -20, lampW, lampH);
        ctx.drawImage(textures.deskLampGlow, rightStart + leftEnd * 0.5 - lampW * 0.5, -20, lampW, lampH);
      }
      ctx.fillStyle = 'rgba(8, 15, 12, 0.44)';
      ctx.fillRect(Math.max(0, leftEnd - 5), 0, 5, cssH);
      ctx.fillRect(rightStart, 0, 5, cssH);

      drawWorkshopSideWings(offsetX, cssW, cssH, scrollY * 0.45);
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

    // Platforms, Ribbons, Golden Thread Spools (passes Floors 1-3 / first-smile 1.5x bullseye boost!)
    level.draw(ctx, textures, camY, view.viewLogH, hasPatch('wide_bull'), highestSlammedFloor, beatPhase, scale, getOpeningBullBoostLimit());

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

    // The 20-Node Softbody Felt Kuku Pony!
    pony.draw(ctx, textures, {
      multiplier: currentMult(),
      pendingScore: pendingBaseScore,
      showTag: appState === 'PLAYING' || appState === 'PAUSED' || appState === 'PATCH_SELECT',
      beatPhase: beatPhase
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

    // 4. SCREEN-SPACE OVERLAY PASS (Top 86px HUD Vignette + Stitched Yarn Drag Cue + Gold Bank Coins)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Cached 86px Top HUD Anti-Glare Vignette (0.62 -> 0.28 -> 0 gradient, razor-sharp 375x667 readability)
    if (textures.topVignette) {
      ctx.drawImage(textures.topVignette, 0, 0, cssW, 86);
    }

    if (dragActive && movePhase === 'GROUNDED') {
      drawDragAnchorCue();
    }

    drawBankCoins();

    // Show dynamic red-tide distance badge whenever tide is active and below pony!
    if (tideActive && appState === 'PLAYING' && tideY > pony.y + PONY_R + 20) {
      drawTideDistanceBadge();
    }
  }

  // Mandate B3: Cached Rich 1280x720 Dual Workshop Side Shelves (Right side STRICTLY y >= 82px!)
  function drawWorkshopSideWings(offsetX, cssW, cssH, parallaxY) {
    var leftW = offsetX;
    var rightX = cssW - offsetX;
    if (leftW < 48) return;

    // Rich offscreen-cached plaques on wide desktop screens (e.g., 1280x720 where offsetX ~ 420px)
    if (leftW >= 180 && cssH >= 460) {
      var boardW = textures.leftShelfBoard.width;
      var boardH = textures.leftShelfBoard.height;
      var availW = leftW - 24;
      var availH = cssH - 102; // Keeps top >= 82px AND bottom clear!
      var fitScale = Math.min(1, availW / boardW, availH / boardH);
      var drawW = Math.round(boardW * fitScale);
      var drawH = Math.round(boardH * fitScale);

      var leftBoardX = Math.round((leftW - drawW) * 0.5);
      var leftBoardY = Math.round(Math.max(82, 82 + (availH - drawH) * 0.5));
      ctx.drawImage(textures.leftShelfBoard, leftBoardX, leftBoardY, drawW, drawH);

      var rightBoardX = Math.round(rightX + (leftW - drawW) * 0.5);
      var rightBoardY = Math.round(Math.max(82, 82 + (availH - drawH) * 0.5)); // STRICTLY y >= 82px!
      ctx.drawImage(textures.rightShelfBoard, rightBoardX, rightBoardY, drawW, drawH);

      // Lightweight live altitude pointer riding along the right-shelf tailor tape measure (unified on peakFloor)!
      var tapeFrac = clamp(peakFloor / 75, 0, 1);
      var markerX = rightBoardX + 184 * fitScale;
      var markerY = rightBoardY + (362 - tapeFrac * 126) * fitScale;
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

      // Tiny floor badge next to tape pointer
      ctx.fillStyle = '#FFE38A';
      ctx.font = '900 ' + Math.max(9, Math.round(10 * fitScale)) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(peakFloor + 'F', rightBoardX + 236 * fitScale, markerY);
      ctx.restore();
      return;
    }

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
      var hint0 = (view.cssW >= 640 || hasUsedKeyboard) ? '反拉鼠标 或 按住空格弹飞!' : '按住向下拉，松手弹飞!';
      ctx.strokeText(hint0, SHAFT_W * 0.5, pony.y + 106);
      ctx.fillStyle = '#FFE38A';
      ctx.fillText(hint0, SHAFT_W * 0.5, pony.y + 106);
    } else if (movePhase === 'AIRBORNE' && (tel.bullseyes === 0 || (onboardStage === 1 && onboardSlowTimer > 0)) && peakFloor <= 6) {
      // Opening Guidance: crisp airborne cue until first red-heart smile (never blocks pony or top HUD!)
      var dropCheck = findPlatformDirectlyBelow(pony.x, pony.y);
      var alignedHeart = !!(dropCheck && dropCheck.isFreshFloor && dropCheck.onBullseye);
      var cueText = alignedHeart ? '正对红心! 轻点/按空格 砸笑!' : '空中轻点/按空格 砸中红心连笑!';
      var topSafeLog = Math.max(96, 92 / Math.max(0.45, view.scale));
      var ty = camY + topSafeLog;
      var tx = SHAFT_W * 0.5;
      var pillW = alignedHeart ? 214 : 232;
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
    } else if (onboardStage === 2) {
      // Stage 2: 4F warm-yellow pincushion soft-land banking prompt
      var f4 = findPlatformByFloor(4);
      if (f4 && !f4.broken && !f4.collapsed && f4.y > camY + 60 && f4.y < camY + view.viewLogH - 80) {
        var bob = Math.sin(onboardAnimPhase * 2.5) * 3.5;
        var labelY = clamp(f4.y - 34 + bob, camY + 94, camY + view.viewLogH - 144);
        var labelX = clamp(f4.x, 96, SHAFT_W - 96);

        ctx.fillStyle = 'rgba(36, 22, 18, 0.84)';
        ctx.strokeStyle = '#F2C55C';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(labelX - 88, labelY - 13, 176, 26, 13);
        else ctx.rect(labelX - 88, labelY - 13, 176, 26);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFE699';
        ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('松手轻落 · 存分补软枕!', labelX, labelY + 0.5);
      }
    }
    ctx.restore();
  }

  function drawAimGuides() {
    // Subtle desktop directional arrow hint when grounded & idle
    if (appState === 'PLAYING' && movePhase === 'GROUNDED' && !dragActive && !kbChargeActive && (view.cssW >= 640 || hasUsedKeyboard)) {
      ctx.save();
      ctx.translate(pony.x, pony.y);
      ctx.rotate(kbAimAngle);
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = '#FFF6D6';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(0, -46);
      ctx.moveTo(-5, -40);
      ctx.lineTo(0, -46);
      ctx.lineTo(5, -40);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Grounded slingshot chalk trajectory preview (100% matched to computeGroundLaunchVelocity!)
    if (movePhase === 'GROUNDED' && (dragActive || kbChargeActive || keys.left || keys.right)) {
      var dist = dragActive ? Math.hypot(dragStartX - dragCurrX, dragStartY - dragCurrY) : (kbChargeActive ? kbChargeDist : 68);
      var angle = dragActive ? computeLaunchAngleFromDrag(dragStartX - dragCurrX, dragStartY - dragCurrY) : kbAimAngle;
      var launchInfo = computeGroundLaunchVelocity(angle, dist);

      if (launchInfo.speed > 0) {
        drawChalkParabola(pony.x, pony.y, launchInfo.vx, launchInfo.vy, launchInfo.overload ? '#FF6B57' : '#FFF6E0', 14);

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

    // 3. 360ms / 420ms Slow-Mo Aim-Squash bright golden trajectory + radial timer ring
    if (movePhase === 'AIM_SQUASH') {
      var ang = clamp(aimSquashAngle, -AIM_MAX_ANGLE, AIM_MAX_ANGLE);
      var vxA = Math.sin(ang) * V_AIM;
      var vyA = -Math.cos(ang) * V_AIM;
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
    }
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

    // In-place insertion sort by drawY ascending (zero GC!)
    for (i = 1; i < count; i++) {
      var cur = labelSlots[i];
      var curY = cur.drawY;
      j = i - 1;
      while (j >= 0 && labelSlots[j].drawY > curY) {
        labelSlots[j + 1] = labelSlots[j];
        j -= 1;
      }
      labelSlots[j + 1] = cur;
    }

    // Unified post-clamp stagger guaranteeing vertical separation >= 28px across BOTH pools!
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < count; i++) {
        var a = labelSlots[i];
        for (j = i + 1; j < count; j++) {
          var bb = labelSlots[j];
          if (Math.abs(a.x - bb.x) < (a.halfW + bb.halfW + 10)) {
            if (bb.drawY - a.drawY < 28) {
              bb.drawY = a.drawY + 28;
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
    var isOver = dist > PULL_OVERLOAD_START_PX;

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

  function drawTideDistanceBadge() {
    var distCun = getTideDistanceCun();
    var aimSlow = isPlayerAimingLaunch();
    var isDanger = distCun <= 6 && !aimSlow;
    var bx = view.cssW * 0.5;
    var by = view.cssH - 102;
    var label = aimSlow
      ? ('瞄准缓潮 · 剪刀距 ' + distCun + ' 寸')
      : (isDanger ? ('剪刀逼近! 距 ' + distCun + ' 寸') : ('剪刀红潮距 ' + distCun + ' 寸'));
    var bw = aimSlow ? 164 : 138;
    ctx.save();
    ctx.fillStyle = aimSlow
      ? 'rgba(92, 68, 56, 0.90)'
      : (isDanger ? 'rgba(216, 42, 30, 0.96)' : 'rgba(184, 33, 24, 0.88)');
    ctx.strokeStyle = isDanger ? '#FFD166' : '#FAF0DC';
    ctx.lineWidth = isDanger ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx - bw * 0.5, by - 12, bw, 24, 12) : ctx.rect(bx - bw * 0.5, by - 12, bw, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF9EE';
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx, by + 0.5);
    ctx.restore();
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
      updateCamera(rawDt);
      renderMainCanvas();
    } else if (appState === 'PLAYING') {
      var steps = rawDt > 0.025 ? 2 : 1;
      var stepDt = rawDt / steps;
      for (var s = 0; s < steps; s++) {
        if (appState !== 'PLAYING') break;
        stepSimulation(stepDt, stepDt);
      }
      updateStretchAudio(rawDt);
      updateVfx(rawDt);
      renderMainCanvas();
    } else if (appState === 'PATCH_SELECT' || appState === 'PAUSED') {
      renderMainCanvas();
    } else if (appState === 'RESULT') {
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

    audio.unlock();

    // Prevent double-tap bleed-through onto canvas right after closing upgrade/pause/result modal
    if (performance.now() < canvasInputLockUntil) return;

    if (appState === 'TITLE') {
      resetGameState(true);
    }
    if (appState !== 'PLAYING') return;

    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore synthetic PointerEvent without active capture
    }

    var px = e.clientX - view.rectLeft;
    var py = e.clientY - view.rectTop;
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
      aimDragOriginX = px;
      aimDragBaseAngle = aimSquashAngle;
      lastAimTickBucket = Math.round(aimSquashAngle / 0.17);
    }
  }

  function onStagePointerMove(e) {
    if (e.pointerId !== activePointerId) return;
    if (appState !== 'PLAYING') return;

    var px = e.clientX - view.rectLeft;
    var py = e.clientY - view.rectTop;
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
    audio.unlock();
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

    audio.unlock();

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
      resetGameState(true);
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
    }
    if (code === 'ArrowRight' || code === 'KeyD') {
      keys.right = true;
      hasUsedKeyboard = true;
    }

    if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp' || code === 'KeyS' || code === 'ArrowDown') {
      hasUsedKeyboard = true;
      if (movePhase === 'GROUNDED' && (code === 'Space' || code === 'KeyW' || code === 'ArrowUp')) {
        keys.charge = true;
      } else if (movePhase === 'AIRBORNE' && !e.repeat) {
        keys.slam = true;
        beginSlamFromAir();
      } else if ((movePhase === 'HITSTOP' || movePhase === 'AIM_SQUASH') && !e.repeat) {
        keys.slam = true;
        holdSlamActive = true;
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
    audio.unlock();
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
    if (pauseStatsEl) {
      pauseStatsEl.textContent = '当前 ' + currentFloor + ' 层 · 最高 ' + peakFloor + ' 层 · 已落袋 ' + score + ' 分 · 软枕×' + cushions;
    }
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
    audio.unlock();
    canvasInputLockUntil = performance.now() + 180;
    lastBlurGuardMs = performance.now();
    resetGameState(true);
    audio.playButtonClick();
  });

  btnMute.addEventListener('click', function () {
    blurActiveButton(btnMute);
    lastBlurGuardMs = performance.now();
    toggleMute();
  });
  btnMutePause.addEventListener('click', function () {
    blurActiveButton(btnMutePause);
    toggleMute();
  });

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
    audio.unlock();
    audio.resume(false);
    canvasInputLockUntil = performance.now() + CANVAS_POST_MODAL_LOCK_MS;
    lastBlurGuardMs = performance.now();
    resetGameState(true);
    audio.playButtonClick();
  });

  btnRestart.addEventListener('click', function () {
    blurActiveButton(btnRestart);
    if (performance.now() < resultLockUntil) return;
    audio.unlock();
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
      if (pauseStatsEl) {
        pauseStatsEl.textContent = '当前 ' + currentFloor + ' 层 · 最高 ' + peakFloor + ' 层 · 已落袋 ' + score + ' 分 · 软枕×' + cushions;
      }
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

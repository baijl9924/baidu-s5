(function () {
  'use strict';

  var Data = window.S5Data;
  var AI = window.S5AI;
  var Audio = window.S5Audio;
  var Juice = window.S5Juice;

  var BOARD_SIZE = Data.BOARD_SIZE;
  var START = Data.START;
  var BLITZ_SECONDS = Data.BLITZ_SECONDS;
  var SQRT3 = Math.sqrt(3);
  var HALF_SQRT3 = SQRT3 * 0.5;

  // =========================================================================
  // SafeStore (appInfo.rights: [4] strict compliance, zero clear(), memory fallback)
  // =========================================================================
  var SafeStore = (function () {
    var mem = {};
    var PREFIX = 's5_trap_penguin_v1_';

    function hasStorageRight() {
      if (typeof window === 'undefined') return false;
      try {
        if (typeof window.appInfo !== 'undefined' && window.appInfo !== null) {
          return Array.isArray(window.appInfo.rights) && window.appInfo.rights.indexOf(4) !== -1;
        }
      } catch (e) {
        return false;
      }
      return true;
    }

    function getBackend() {
      if (!hasStorageRight()) return null;
      try {
        var st = window.localStorage;
        if (st && typeof st.getItem === 'function' && typeof st.setItem === 'function') {
          return st;
        }
      } catch (e) {
        return null;
      }
      return null;
    }

    function getItem(key, fallback) {
      var k = PREFIX + key;
      var st = getBackend();
      if (st) {
        try {
          var v = st.getItem(k);
          if (v !== null && v !== undefined) return v;
        } catch (e) {}
      }
      return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : fallback;
    }

    function setItem(key, val) {
      var k = PREFIX + key;
      var str = String(val);
      mem[k] = str;
      var st = getBackend();
      if (st) {
        try {
          st.setItem(k, str);
        } catch (e) {}
      }
    }

    return {
      getItem: getItem,
      setItem: setItem,
      hasStorageRight: hasStorageRight
    };
  })();

  function loadNum(key, defVal) {
    var raw = SafeStore.getItem(key, null);
    if (raw === null) return defVal;
    var n = parseInt(raw, 10);
    return isNaN(n) ? defVal : n;
  }

  function loadBool(key, defVal) {
    var raw = SafeStore.getItem(key, null);
    if (raw === null) return defVal;
    return raw === '1' || raw === 'true';
  }

  function loadDailyRecord() {
    var def = { lastClearDate: '', streak: 0, totalClears: 0, todayDate: '', todayBest: 0, todayStars: 0 };
    var raw = SafeStore.getItem('dailyRecord', null);
    if (!raw) return def;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          lastClearDate: typeof parsed.lastClearDate === 'string' ? parsed.lastClearDate : '',
          streak: typeof parsed.streak === 'number' && !isNaN(parsed.streak) ? parsed.streak : 0,
          totalClears: typeof parsed.totalClears === 'number' && !isNaN(parsed.totalClears) ? parsed.totalClears : 0,
          todayDate: typeof parsed.todayDate === 'string' ? parsed.todayDate : '',
          todayBest: typeof parsed.todayBest === 'number' && !isNaN(parsed.todayBest) ? parsed.todayBest : 0,
          todayStars: typeof parsed.todayStars === 'number' && !isNaN(parsed.todayStars) ? parsed.todayStars : 0
        };
      }
    } catch (e) {}
    return def;
  }

  function saveDailyRecord(rec) {
    try {
      SafeStore.setItem('dailyRecord', JSON.stringify(rec));
    } catch (e) {}
  }

  function loadAchievements() {
    var def = { unlocked: {}, skinsWon: {} };
    var raw = SafeStore.getItem('achievements', null);
    if (!raw) return def;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          unlocked: (parsed.unlocked && typeof parsed.unlocked === 'object') ? parsed.unlocked : {},
          skinsWon: (parsed.skinsWon && typeof parsed.skinsWon === 'object') ? parsed.skinsWon : {}
        };
      }
    } catch (e) {}
    return def;
  }

  function saveAchievements(rec) {
    try {
      SafeStore.setItem('achievements', JSON.stringify(rec));
    } catch (e) {}
  }

  // DST-safe calendar date difference between two YYYY-MM-DD keys
  function calendarDayDiff(dateKeyA, dateKeyB) {
    if (!dateKeyA || !dateKeyB) return 999;
    var a = dateKeyA.split('-');
    var b = dateKeyB.split('-');
    if (a.length !== 3 || b.length !== 3) return 999;
    var tA = Date.UTC(parseInt(a[0], 10), parseInt(a[1], 10) - 1, parseInt(a[2], 10));
    var tB = Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1, parseInt(b[2], 10));
    return Math.round((tB - tA) / 86400000);
  }

  // =========================================================================
  // DOM References
  // =========================================================================
  var appShell = document.getElementById('app-shell');
  var bgLayer = document.getElementById('bg-layer');
  var boardWrap = document.getElementById('board-wrap');
  var canvasStage = document.getElementById('canvas-stage') || boardWrap;
  var boardToast = document.getElementById('board-toast');
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var btnMute = document.getElementById('btn-mute');
  var btnSettings = document.getElementById('btn-settings');
  var btnStarProgress = document.getElementById('btn-star-progress');
  var topStarsVal = document.getElementById('top-stars-val');

  var hudModeChip = document.getElementById('hud-mode-chip');
  var hudModeLabel = document.getElementById('hud-mode-label');
  var hudLevelVal = document.getElementById('hud-level-val');
  var hudStepsVal = document.getElementById('hud-steps-val');
  var hudExtraChip = document.getElementById('hud-extra-chip');
  var hudExtraLabel = document.getElementById('hud-extra-label');
  var hudExtraVal = document.getElementById('hud-extra-val');

  var aiBanner = document.getElementById('ai-banner');
  var aiMoodTag = document.getElementById('ai-mood-tag');
  var aiQuipText = document.getElementById('ai-quip-text');
  var aiBannerText = document.getElementById('ai-banner-text');
  var moodAvatarCanvas = document.getElementById('mood-avatar-canvas');
  var moodAvatarCtx = moodAvatarCanvas ? moodAvatarCanvas.getContext('2d') : null;

  var desktopHeroCanvas = document.getElementById('desktop-hero-canvas');
  var desktopHeroCtx = desktopHeroCanvas ? desktopHeroCanvas.getContext('2d') : null;
  var desktopParText = document.getElementById('desktop-par-text');

  var hudExitsBadge = document.getElementById('hud-exits-badge');
  var hudDistBadge = document.getElementById('hud-dist-badge');
  var btnDecoy = document.getElementById('btn-decoy');
  var decoyLabel = document.getElementById('decoy-label');
  var btnDoubleSeal = document.getElementById('btn-double-seal');
  var doubleSealLabel = document.getElementById('double-seal-label');
  var doubleSealPips = document.getElementById('double-seal-pips');
  var btnAutoSweep = document.getElementById('btn-auto-sweep');

  var overlayStart = document.getElementById('overlay-start');
  var overlayResult = document.getElementById('overlay-result');
  var btnStartCampaign = document.getElementById('btn-start-campaign');
  var btnStartBlitz = document.getElementById('btn-start-blitz');
  var btnStartDaily = document.getElementById('btn-start-daily');
  var startDailyLabel = document.getElementById('start-daily-label');
  var dailyCalIcon = document.getElementById('daily-cal-icon');
  var dailyDoneIcon = document.getElementById('daily-done-icon');

  var resultCard = document.getElementById('result-card');
  var resMastheadText = document.getElementById('res-masthead-text');
  var resPortraitCanvas = document.getElementById('res-portrait-canvas');
  var resPortraitCtx = resPortraitCanvas ? resPortraitCanvas.getContext('2d') : null;
  var resMinimapCanvas = document.getElementById('res-minimap-canvas');
  var resMinimapCtx = resMinimapCanvas ? resMinimapCanvas.getContext('2d') : null;
  var resStamp = document.getElementById('res-stamp');
  var resTitle = document.getElementById('res-title');
  var resBadges = document.getElementById('res-badges');
  var resQuote = document.getElementById('res-quote');
  var resRankLine = document.getElementById('res-rank-line');
  var resStars = document.getElementById('res-stars');
  var resSteps = document.getElementById('res-steps');
  var resStat2K = document.getElementById('res-stat2-k');
  var resStat2V = document.getElementById('res-stat2-v');
  var btnResultPrimary = document.getElementById('btn-result-primary');
  var btnResultRetry = document.getElementById('btn-result-retry');
  var btnSavePoster = document.getElementById('btn-save-poster');

  var btnModeCampaign = document.getElementById('btn-mode-campaign');
  var btnModeDaily = document.getElementById('btn-mode-daily');
  var btnModeBlitz = document.getElementById('btn-mode-blitz');
  var btnUndo = document.getElementById('btn-undo');
  var btnUndoLabel = document.getElementById('btn-undo-label');
  var btnRestart = document.getElementById('btn-restart');

  var modalSettings = document.getElementById('modal-settings');
  var btnCloseSettings = document.getElementById('btn-close-settings');
  var modalScrollWrap = document.getElementById('modal-scroll-wrap');
  var modalBody = document.getElementById('modal-body');
  var optMute = document.getElementById('opt-mute');
  var optBgm = document.getElementById('opt-bgm');
  var optShake = document.getElementById('opt-shake');
  var optFlash = document.getElementById('opt-flash');
  var levelPicker = document.getElementById('level-picker');
  var modalStarsText = document.getElementById('modal-stars-text');
  var modalAchCount = document.getElementById('modal-ach-count');
  var achievementGrid = document.getElementById('achievement-grid');

  var modalPoster = document.getElementById('modal-poster');
  var btnClosePoster = document.getElementById('btn-close-poster');
  var posterPreviewImg = document.getElementById('poster-preview-img');
  var posterSaveTip = document.getElementById('poster-save-tip');
  var btnPosterDone = document.getElementById('btn-poster-done');

  var skinButtons = document.querySelectorAll('.skin-btn, .skin-pick');

  // =========================================================================
  // Load Offline Backdrop Image (./assets/bg.jpg) with Mint-Cream Fallback
  // =========================================================================
  (function loadBackdrop() {
    var bgUrl = './assets/bg.jpg';
    var img = new Image();
    img.onload = function () {
      if (bgLayer) {
        bgLayer.style.backgroundImage = 'url("' + bgUrl + '")';
        bgLayer.classList.add('has-bg-img');
      }
    };
    img.onerror = function () {};
    img.src = bgUrl;
  })();

  // =========================================================================
  // Juice Systems & Haptic Guard
  // =========================================================================
  var camera = new Juice.TraumaCamera({ decay: 2.3, maxX: 9, maxY: 7, maxRot: 0.022 });
  var hitStop = new Juice.HitStopController();
  var flasher = new Juice.FlashLimiter();
  var particles = new Juice.ParticlePool(160);
  var floaters = new Juice.FloatTextPool(32);
  var ripples = new Juice.RipplePool(16);

  var hasUserGesture = false;
  var lastHapticMs = 0;

  function triggerHaptic(pattern, force) {
    if (!hasUserGesture || state.reduceShake) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    var now = Date.now();
    if (!force && now - lastHapticMs < 35) return;
    lastHapticMs = now;
    try {
      navigator.vibrate(pattern);
    } catch (e) {}
  }

  // =========================================================================
  // Game State
  // =========================================================================
  function makeFreshBlitzSeed(prevSeed) {
    var s = ((Date.now() ^ 0x5A3C9) >>> 0) || 77801;
    if (prevSeed && s === prevSeed) {
      s = ((s * 1664525 + 1013904223) >>> 0) || 77801;
    }
    return s;
  }

  function makeFreshRoundStats() {
    return {
      usedUndo: false,
      usedDoubleSeal: false,
      usedDecoy: false,
      decoyBaited: 0,
      portalSealed: false,
      trapBaited: 0,
      usedAutoSweep: false,
      chokeCuts: 0
    };
  }

  function cloneRoundStats(rs) {
    return {
      usedUndo: !!rs.usedUndo,
      usedDoubleSeal: !!rs.usedDoubleSeal,
      usedDecoy: !!rs.usedDecoy,
      decoyBaited: rs.decoyBaited || 0,
      portalSealed: !!rs.portalSealed,
      trapBaited: rs.trapBaited || 0,
      usedAutoSweep: !!rs.usedAutoSweep,
      chokeCuts: rs.chokeCuts || 0
    };
  }

  var prefersReducedMotion = (typeof window !== 'undefined' && window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? true : false;

  var state = {
    screen: 'start',          // 'start' | 'playing' | 'won' | 'lost'
    mode: 'campaign',         // 'campaign' | 'daily' | 'blitz'
    roundId: 0,
    levelIndex: 0,
    clearedLevels: {},
    dailyInfo: AI.getDailySeedInfo(),
    dailyPar: 14,
    dailySolverSteps: 12,
    dailyRecord: loadDailyRecord(),
    achData: loadAchievements(),
    lastResultMeta: null,
    lastFocusBeforeModal: null,

    blitzSeed: makeFreshBlitzSeed(0),
    blitzStreak: 0,
    blitzBestStreak: loadNum('blitzBestStreak', 0),
    blitzBestSteps: loadNum('blitzBestSteps', 0),
    blitzTimeLeft: BLITZ_SECONDS,
    blitzBonusGrantedTotal: 0,
    lastTickSec: 6,
    baitFlashUntil: 0,

    skin: SafeStore.getItem('skin', 'penguin'),
    muted: loadBool('muted', false),
    bgmMuted: loadBool('bgmMuted', false),
    reduceShake: loadBool('reduceShake', prefersReducedMotion),
    reduceFlash: loadBool('reduceFlash', prefersReducedMotion),

    grid: [],
    wallOwners: [],           // 0=empty, 1=preset fixed rock, 2=player-placed solid ice wall
    stickers: [],
    stampTimes: [],
    specials: [],
    pos: { r: START.r, c: START.c },
    frozenTurns: 0,
    steps: 0,
    mood: 'CHILL',
    sealed: false,
    wasSealed: false,
    distToEdge: 6,
    exitCount: 6,
    reachableExits: 7,
    reachableBorders: 38,
    intentCell: null,
    coachCell: null,
    sealedIsland: [],
    sealedCageWalls: [],
    boardInputLockUntil: 0,
    toastTimer: null,
    toastLastAt: 0,
    toastText: '',
    lastPointerX: -1,
    lastPointerY: -1,

    // Original Tactical Skills: Fake Campus Gate Decoy (纸板假校门) + Dorm Double-Seal (宿管双封)
    decoyLeft: 1,
    decoyArmed: false,
    stunKind: 'freeze',       // 'freeze' | 'decoy'
    tacticalEnergy: 0,        // 0..2
    doubleSealArmed: false,
    doubleSealPending: 0,     // 1 while waiting for the 2nd free wall
    interceptStreak: 0,
    borderRescueWarnedAt: 0,
    roundStats: makeFreshRoundStats(),

    undoLeft: 1,
    undoStack: [],

    bubbleText: '',
    bubbleUntil: 0,
    quipCounter: 0,
    turnRng: AI.createRng(12345),

    hoverCell: null,
    cursorCell: { r: 4, c: 5 },
    cursorAnchorX: null,
    cursorVisible: false,
    touchAim: { active: false, pointerId: -1, cell: null, moved: false },

    anim: {
      active: false,
      kind: 'hop', // 'hop' | 'slip' | 'portal' | 'escape'
      fromR: START.r, fromC: START.c,
      toR: START.r, toC: START.c,
      escapeDir: null,
      t: 1,
      dur: 0.18,
      onDone: null
    },
    autoSweep: {
      active: false,
      pending: false,
      timer: 0,
      stepNum: 0
    },
    resultShownAt: 0,
    queuedCell: null,
    squashX: 1,
    squashY: 1,
    clock: 0
  };

  if (state.skin !== 'penguin' && state.skin !== 'suanniao' && state.skin !== 'hajimi') {
    state.skin = 'penguin';
  }
  for (var cl = 0; cl < Data.CAMPAIGN_LEVELS.length; cl++) {
    if (loadNum('campaignBest_' + cl, 0) > 0) {
      state.clearedLevels[cl] = true;
    }
  }

  // Apply persisted preferences
  Audio.setSkin(state.skin);
  Audio.setMuted(state.muted);
  Audio.setBgmMuted(state.bgmMuted);
  camera.setReduced(state.reduceShake);
  hitStop.setReduced(state.reduceShake);
  flasher.setReduced(state.reduceFlash);
  if (appShell) {
    appShell.classList.toggle('reduce-flash', state.reduceFlash);
    appShell.classList.toggle('reduce-shake', state.reduceShake);
  }

  function getActiveSkinMeta() {
    for (var i = 0; i < Data.SKINS.length; i++) {
      if (Data.SKINS[i].id === state.skin) return Data.SKINS[i];
    }
    return Data.SKINS[0];
  }

  function getActiveSkinName() {
    return getActiveSkinMeta().name;
  }

  function getCampaignBest(idx) {
    return loadNum('campaignBest_' + idx, 0);
  }

  function saveCampaignBest(idx, steps) {
    var prev = getCampaignBest(idx);
    if (prev === 0 || steps < prev) {
      SafeStore.setItem('campaignBest_' + idx, steps);
      return steps;
    }
    return prev;
  }

  function calcCampaignStars(idx, steps) {
    if (!steps || steps <= 0) return 0;
    var lvl = Data.CAMPAIGN_LEVELS[idx];
    if (!lvl) return 1;
    if (steps <= lvl.parSteps) return 3;
    if (steps <= lvl.parSteps + 4) return 2;
    return 1;
  }

  function getTotalCampaignStars() {
    var total = 0;
    for (var i = 0; i < Data.CAMPAIGN_LEVELS.length; i++) {
      total += calcCampaignStars(i, getCampaignBest(i));
    }
    return total;
  }

  var STAR_SVG_XXS = '<svg class="svg-icon svg-star-xxs" viewBox="0 0 28 28" aria-hidden="true">' +
    '<path d="M14 2.5l3.5 7.2 7.9 1.1-5.7 5.5 1.4 7.8L14 20.4l-7.1 3.7 1.4-7.8-5.7-5.5 7.9-1.1z" ' +
    'fill="#ffd60a" stroke="#1b1b2f" stroke-width="2.5" stroke-linejoin="round"/></svg>';

  function renderStarSvgs(count, cls) {
    var cName = cls || 'res-star-svg';
    var html = '';
    for (var i = 0; i < 3; i++) {
      var filled = i < count;
      html += '<svg class="' + cName + '" viewBox="0 0 28 28" aria-hidden="true">' +
        '<path d="M14 2.5l3.5 7.2 7.9 1.1-5.7 5.5 1.4 7.8L14 20.4l-7.1 3.7 1.4-7.8-5.7-5.5 7.9-1.1z" ' +
        'fill="' + (filled ? '#ffd60a' : '#e2e8f0') + '" stroke="#1b1b2f" stroke-width="2.2" stroke-linejoin="round"/></svg>';
    }
    return html;
  }

  function countUnlockedAchievements() {
    var c = 0;
    for (var i = 0; i < Data.ACHIEVEMENTS.length; i++) {
      if (state.achData.unlocked[Data.ACHIEVEMENTS[i].id]) c++;
    }
    return c;
  }

  function isBorderRescuePause() {
    return state.screen === 'playing' &&
      !state.anim.active &&
      !state.autoSweep.active &&
      AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE) &&
      state.frozenTurns === 0 &&
      state.undoLeft > 0 &&
      state.undoStack.length > 0;
  }

  // =========================================================================
  // Precomputed Geometry, Static Board Cache & 2x Supersampled Barrier Atlas
  // =========================================================================
  var HEX_COS = new Float32Array(6);
  var HEX_SIN = new Float32Array(6);
  for (var hi = 0; hi < 6; hi++) {
    var hang = (Math.PI / 3) * hi - Math.PI / 6;
    HEX_COS[hi] = Math.cos(hang);
    HEX_SIN[hi] = Math.sin(hang);
  }
  var SPEEDLINE_COUNT = 18;
  var SPEEDLINE_ANG = new Float32Array(SPEEDLINE_COUNT);
  for (var sli = 0; sli < SPEEDLINE_COUNT; sli++) {
    SPEEDLINE_ANG[sli] = (Math.PI * 2 * sli) / SPEEDLINE_COUNT;
  }

  var TOTAL_CELLS = BOARD_SIZE * BOARD_SIZE;
  var cellX = new Float32Array(TOTAL_CELLS);
  var cellY = new Float32Array(TOTAL_CELLS);
  var dangerBorderMask = new Uint8Array(TOTAL_CELLS);
  var sealedIslandMask = new Uint8Array(TOTAL_CELLS);
  var sealedWallMask = new Uint8Array(TOTAL_CELLS);
  var sealedWallAngle = new Float32Array(TOTAL_CELLS);
  var activeSpecialIdx = new Int16Array(TOTAL_CELLS);

  var bgOffscreen = document.createElement('canvas');
  var bgOffCtx = bgOffscreen.getContext('2d');

  // Preallocated 4-Slot 2x Supersampled Offscreen Barrier Atlas (ZERO per-frame stroke/text overhead!)
  var barrierAtlas = document.createElement('canvas');
  var barrierAtlasCtx = barrierAtlas.getContext('2d');
  var atlasMeta = { drawHalf: 24, slotLogical: 48, slotPx: 96, scale: 2 };

  var metrics = {
    w: 400,
    h: 440,
    dpr: 1,
    hexR: 17,
    hexW: 17 * SQRT3,
    rowStep: 17 * 1.5,
    originX: 30,
    originY: 85
  };

  function traceHexOn(targetCtx, cx, cy, r) {
    targetCtx.beginPath();
    targetCtx.moveTo(cx + HEX_COS[0] * r, cy + HEX_SIN[0] * r);
    for (var i = 1; i < 6; i++) {
      targetCtx.lineTo(cx + HEX_COS[i] * r, cy + HEX_SIN[i] * r);
    }
    targetCtx.closePath();
  }

  function rebuildStaticBoardCache() {
    var w = metrics.w;
    var h = metrics.h;
    var bufW = metrics.bufW || Math.max(1, Math.round(w * metrics.dpr));
    var bufH = metrics.bufH || Math.max(1, Math.round(h * metrics.dpr));
    bgOffscreen.width = bufW;
    bgOffscreen.height = bufH;
    var bctx = bgOffCtx;
    bctx.save();
    bctx.scale(bufW / w, bufH / h);

    bctx.fillStyle = '#fffef7';
    bctx.fillRect(0, 0, w, h);

    var radG = bctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    radG.addColorStop(0, 'rgba(255, 254, 247, 0)');
    radG.addColorStop(1, 'rgba(255, 236, 153, 0.24)');
    bctx.fillStyle = radG;
    bctx.fillRect(0, 0, w, h);

    bctx.fillStyle = 'rgba(27, 27, 47, 0.048)';
    bctx.beginPath();
    for (var gx = 12; gx < w; gx += 22) {
      for (var gy = 12; gy < h; gy += 22) {
        bctx.moveTo(gx + 1.5, gy);
        bctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      }
    }
    bctx.fill();

    var r = metrics.hexR;
    var baseLineW = Math.max(1.5, r * 0.1);
    for (var row = 0; row < BOARD_SIZE; row++) {
      for (var col = 0; col < BOARD_SIZE; col++) {
        var idx = row * BOARD_SIZE + col;
        var px = cellX[idx];
        var py = cellY[idx];
        var isBorder = AI.isBorderCell(row, col, BOARD_SIZE);
        var fill = isBorder ? '#fff1a6' : (((row + col) % 2 === 0) ? '#d8ffb8' : '#c6f89f');

        traceHexOn(bctx, px, py, r * 0.92);
        bctx.fillStyle = fill;
        bctx.fill();
        bctx.strokeStyle = '#1b1b2f';
        bctx.lineWidth = baseLineW;
        bctx.stroke();

        traceHexOn(bctx, px, py - r * 0.06, r * 0.70);
        bctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        bctx.fill();

        if (isBorder) {
          bctx.fillStyle = 'rgba(27, 27, 47, 0.22)';
          bctx.beginPath();
          bctx.arc(px, py, Math.max(2, r * 0.15), 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }
    bctx.restore();
  }

  function drawBarrierMiniArt(actx, id, r) {
    actx.save();
    actx.translate(0, -r * 0.25);
    var lw = Math.max(1.2, r * 0.085);
    actx.lineJoin = 'round';
    actx.lineCap = 'round';

    if (id === 'math') {
      // Tilted cobalt Calculus textbook + white pages + red bookmark + gold integral symbol
      actx.rotate(-0.14);
      var bw = r * 0.70;
      var bh = r * 0.56;
      // White page bottom thickness
      actx.fillStyle = '#fffef7';
      actx.strokeStyle = '#0f0f1a';
      actx.lineWidth = lw;
      actx.fillRect(-bw * 0.5 + 1, -bh * 0.5 + 2.2, bw, bh);
      actx.strokeRect(-bw * 0.5 + 1, -bh * 0.5 + 2.2, bw, bh);
      // Cobalt book cover
      actx.fillStyle = '#2563eb';
      actx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh - 1.5);
      actx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh - 1.5);
      // Spine stripe
      actx.fillStyle = '#1d4ed8';
      actx.fillRect(-bw * 0.5, -bh * 0.5, bw * 0.20, bh - 1.5);
      // Red bookmark ribbon
      actx.fillStyle = '#ef4444';
      actx.fillRect(bw * 0.22, -bh * 0.5 - 1, bw * 0.13, bh * 0.36);
      // Crisp gold integral ∫
      actx.strokeStyle = '#fde047';
      actx.lineWidth = Math.max(1.4, r * 0.10);
      actx.beginPath();
      actx.moveTo(bw * 0.14, -bh * 0.30);
      actx.bezierCurveTo(-bw * 0.04, -bh * 0.34, bw * 0.04, bh * 0.28, -bw * 0.12, bh * 0.24);
      actx.stroke();
    } else if (id === 'dorm') {
      // Dorm Warden Flashlight (red handle + gold head + yellow beam cone + white 4-pt star!)
      actx.rotate(-0.18);
      // Bright yellow beam cone
      actx.fillStyle = 'rgba(254, 240, 138, 0.90)';
      actx.beginPath();
      actx.moveTo(r * 0.04, -r * 0.10);
      actx.lineTo(r * 0.48, -r * 0.30);
      actx.lineTo(r * 0.48, r * 0.24);
      actx.lineTo(r * 0.04, r * 0.08);
      actx.closePath();
      actx.fill();
      // Red flashlight handle
      actx.fillStyle = '#ef4444';
      actx.strokeStyle = '#0f0f1a';
      actx.lineWidth = lw;
      actx.fillRect(-r * 0.42, -r * 0.13, r * 0.36, r * 0.24);
      actx.strokeRect(-r * 0.42, -r * 0.13, r * 0.36, r * 0.24);
      // Gold flared head
      actx.fillStyle = '#fbbf24';
      actx.beginPath();
      actx.moveTo(-r * 0.06, -r * 0.13);
      actx.lineTo(r * 0.10, -r * 0.21);
      actx.lineTo(r * 0.10, r * 0.19);
      actx.lineTo(-r * 0.06, r * 0.11);
      actx.closePath();
      actx.fill();
      actx.stroke();
      // Crisp white 4-point star inside beam
      actx.fillStyle = '#ffffff';
      var sx = r * 0.31;
      var sy = -r * 0.03;
      var sr = r * 0.14;
      actx.beginPath();
      actx.moveTo(sx, sy - sr);
      actx.lineTo(sx + sr * 0.35, sy - sr * 0.35);
      actx.lineTo(sx + sr, sy);
      actx.lineTo(sx + sr * 0.35, sy + sr * 0.35);
      actx.lineTo(sx, sy + sr);
      actx.lineTo(sx - sr * 0.35, sy + sr * 0.35);
      actx.lineTo(sx - sr, sy);
      actx.lineTo(sx - sr * 0.35, sy - sr * 0.35);
      actx.closePath();
      actx.fill();
    } else if (id === 'dot') {
      // Campus Access Control Keycard Shield (crisp solid ice-barrier emblem, zero trap confusion!)
      actx.fillStyle = '#0284c7';
      actx.strokeStyle = '#0f172a';
      actx.lineWidth = lw;
      actx.beginPath();
      actx.moveTo(0, -r * 0.34);
      actx.lineTo(r * 0.30, -r * 0.22);
      actx.lineTo(r * 0.26, r * 0.12);
      actx.lineTo(0, r * 0.32);
      actx.lineTo(-r * 0.26, r * 0.12);
      actx.lineTo(-r * 0.30, -r * 0.22);
      actx.closePath();
      actx.fill();
      actx.stroke();
      // Golden lock keyhole inside shield
      actx.fillStyle = '#fde047';
      actx.beginPath();
      actx.arc(0, -r * 0.06, r * 0.095, 0, Math.PI * 2);
      actx.fill();
      actx.fillRect(-r * 0.045, -r * 0.02, r * 0.09, r * 0.16);
    } else {
      // 8:00 AM Alarm Clock (twin yellow bells + cyan ring arcs + white clock face pointing 8:00!)
      actx.strokeStyle = '#38bdf8';
      actx.lineWidth = Math.max(1.2, r * 0.08);
      actx.beginPath();
      actx.arc(0, r * 0.02, r * 0.44, Math.PI * 1.12, Math.PI * 1.38);
      actx.stroke();
      actx.beginPath();
      actx.arc(0, r * 0.02, r * 0.44, Math.PI * 1.62, Math.PI * 1.88);
      actx.stroke();
      // Twin yellow bells
      actx.fillStyle = '#facc15';
      actx.strokeStyle = '#0f0f1a';
      actx.lineWidth = lw;
      actx.beginPath();
      actx.arc(-r * 0.23, -r * 0.22, r * 0.12, 0, Math.PI * 2);
      actx.fill();
      actx.stroke();
      actx.beginPath();
      actx.arc(r * 0.23, -r * 0.22, r * 0.12, 0, Math.PI * 2);
      actx.fill();
      actx.stroke();
      // Clock body + white dial
      actx.fillStyle = '#facc15';
      actx.beginPath();
      actx.arc(0, r * 0.03, r * 0.30, 0, Math.PI * 2);
      actx.fill();
      actx.stroke();
      actx.fillStyle = '#ffffff';
      actx.beginPath();
      actx.arc(0, r * 0.03, r * 0.22, 0, Math.PI * 2);
      actx.fill();
      // Hands pointing strictly to 8:00! (12 o'clock + 8 o'clock)
      actx.strokeStyle = '#dc2626';
      actx.lineWidth = Math.max(1.3, r * 0.085);
      actx.beginPath();
      actx.moveTo(0, r * 0.03);
      actx.lineTo(0, -r * 0.13);
      actx.moveTo(0, r * 0.03);
      actx.lineTo(-r * 0.12, r * 0.11);
      actx.stroke();
    }

    actx.restore();
  }

  function drawPresetRockArt(actx, variant, r) {
    actx.save();
    var rot = (variant === 1) ? 0.10 : ((variant === 2) ? -0.10 : 0);
    actx.rotate(rot);

    // 1. Heavy drop shadow -> clearly permanent raised boulder
    traceHexOn(actx, 1.8, 2.8, r * 0.96);
    actx.fillStyle = '#090910';
    actx.fill();

    // 2. Dark granite / glacier basalt base hex
    traceHexOn(actx, 0, 0, r * 0.95);
    var rockGrad = actx.createLinearGradient(-r * 0.6, -r, r * 0.6, r);
    rockGrad.addColorStop(0, '#475569');
    rockGrad.addColorStop(0.52, '#334155');
    rockGrad.addColorStop(1, '#1e293b');
    actx.fillStyle = rockGrad;
    actx.fill();
    actx.strokeStyle = '#0f172a';
    actx.lineWidth = Math.max(2.2, r * 0.14);
    actx.stroke();

    // 3. Chiseled stone facets (upper-left lit face + lower-right deep shadow face)
    actx.fillStyle = '#64748b';
    actx.beginPath();
    actx.moveTo(-r * 0.62, -r * 0.26);
    actx.lineTo(-r * 0.04, -r * 0.72);
    actx.lineTo(r * 0.44, -r * 0.36);
    actx.lineTo(r * 0.06, -r * 0.02);
    actx.lineTo(-r * 0.46, r * 0.08);
    actx.closePath();
    actx.fill();

    actx.fillStyle = '#1e293b';
    actx.beginPath();
    actx.moveTo(r * 0.06, -r * 0.02);
    actx.lineTo(r * 0.64, -r * 0.22);
    actx.lineTo(r * 0.60, r * 0.36);
    actx.lineTo(-r * 0.06, r * 0.72);
    actx.lineTo(-r * 0.50, r * 0.38);
    actx.closePath();
    actx.fill();

    // Subtle glacier snow-dusting ridge along top crown
    actx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    actx.beginPath();
    actx.moveTo(-r * 0.42, -r * 0.40);
    actx.lineTo(-r * 0.04, -r * 0.70);
    actx.lineTo(r * 0.34, -r * 0.44);
    actx.lineTo(r * 0.08, -r * 0.34);
    actx.lineTo(-r * 0.18, -r * 0.46);
    actx.closePath();
    actx.fill();

    // Crisp angular rock fracture cracks (dark ink)
    actx.strokeStyle = '#0f172a';
    actx.lineWidth = Math.max(1.3, r * 0.085);
    actx.lineCap = 'round';
    actx.lineJoin = 'round';
    actx.beginPath();
    actx.moveTo(-r * 0.46, r * 0.08);
    actx.lineTo(r * 0.06, -r * 0.02);
    actx.lineTo(r * 0.44, -r * 0.36);
    actx.moveTo(r * 0.06, -r * 0.02);
    actx.lineTo(r * 0.16, r * 0.48);
    if (variant !== 1) {
      actx.moveTo(-r * 0.18, -r * 0.30);
      actx.lineTo(-r * 0.06, -r * 0.60);
    }
    actx.stroke();

    // Small mineral speckles
    actx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    actx.beginPath();
    actx.arc(-r * 0.28, r * 0.32, Math.max(1.1, r * 0.065), 0, Math.PI * 2);
    actx.arc(r * 0.36, r * 0.18, Math.max(1.0, r * 0.055), 0, Math.PI * 2);
    actx.fill();

    actx.restore();
  }

  function rebuildBarrierAtlas() {
    var r = metrics.hexR;
    var drawHalf = Math.ceil(r * 1.18);
    var slotLogical = drawHalf * 2;
    var scale = Math.max(metrics.dpr, 2);
    var slotPx = Math.round(slotLogical * scale);

    atlasMeta.drawHalf = drawHalf;
    atlasMeta.slotLogical = slotLogical;
    atlasMeta.slotPx = slotPx;
    atlasMeta.scale = scale;

    // 7 slots: 0..3 = Player-Placed Solid Opaque Ice Blocks; 4..6 = Preset Fixed Dark Glacier Rocks!
    barrierAtlas.width = slotPx * 7;
    barrierAtlas.height = slotPx;

    var actx = barrierAtlasCtx;
    actx.save();
    actx.clearRect(0, 0, barrierAtlas.width, barrierAtlas.height);
    actx.scale(scale, scale);

    var fontSize = Math.max(8.5, Math.round(r * 0.44));

    for (var s = 0; s < Data.BARRIER_STICKERS.length; s++) {
      var st = Data.BARRIER_STICKERS[s];
      var cx = s * slotLogical + drawHalf;
      var cy = drawHalf;

      actx.save();
      actx.translate(cx, cy);

      // 1. Heavy comic drop shadow -> unmistakable raised SOLID ice block
      traceHexOn(actx, 1.6, 2.6, r * 0.96);
      actx.fillStyle = '#0f172a';
      actx.fill();

      // 2. Solid opaque bright glacier-ice outer slab
      traceHexOn(actx, 0, 0, r * 0.95);
      var grad = actx.createLinearGradient(-r * 0.5, -r, r * 0.5, r);
      grad.addColorStop(0, '#f0f9ff');
      grad.addColorStop(0.45, '#bae6fd');
      grad.addColorStop(1, '#38bdf8');
      actx.fillStyle = grad;
      actx.fill();
      actx.strokeStyle = '#0f172a';
      actx.lineWidth = Math.max(2.2, r * 0.14);
      actx.stroke();

      // 3. Crisp specular ice bevel & diagonal shine
      actx.save();
      traceHexOn(actx, 0, 0, r * 0.84);
      actx.clip();
      actx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      actx.beginPath();
      actx.moveTo(-r * 0.9, -r * 0.45);
      actx.lineTo(r * 0.25, -r * 1.0);
      actx.lineTo(r * 0.55, -r * 0.72);
      actx.lineTo(-r * 0.55, r * 0.18);
      actx.closePath();
      actx.fill();
      actx.fillStyle = 'rgba(2, 132, 199, 0.24)';
      actx.beginPath();
      actx.moveTo(-r * 0.8, r * 0.52);
      actx.lineTo(r * 0.9, r * 0.12);
      actx.lineTo(r * 0.9, r * 1.0);
      actx.lineTo(-r * 0.8, r * 1.0);
      actx.closePath();
      actx.fill();
      actx.restore();

      // 4. Crisp solid gold-amber player-wall inner border (distinguishes player block from terrain at 1 glance!)
      traceHexOn(actx, 0, -r * 0.01, r * 0.80);
      actx.strokeStyle = '#f59e0b';
      actx.lineWidth = Math.max(1.8, r * 0.11);
      actx.stroke();

      // 5. Bespoke campus mini-illustration in upper half
      drawBarrierMiniArt(actx, st.id, r);

      // 6. Crisp high-contrast dark-navy 2-char label with white ice halo
      actx.font = '900 ' + fontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      actx.textAlign = 'center';
      actx.textBaseline = 'middle';
      actx.lineJoin = 'round';
      actx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      actx.lineWidth = 3.0;
      actx.strokeText(st.label, 0, r * 0.36);
      actx.fillStyle = st.ink;
      actx.fillText(st.label, 0, r * 0.36);

      actx.restore();
    }

    // Slots 4..6: 3 organic dark stone / glacier rock variants for permanent preset obstacles
    for (var rv = 0; rv < 3; rv++) {
      var rcx = (4 + rv) * slotLogical + drawHalf;
      var rcy = drawHalf;
      actx.save();
      actx.translate(rcx, rcy);
      drawPresetRockArt(actx, rv, r);
      actx.restore();
    }

    actx.restore();
  }

  function resizeCanvas() {
    var rect = canvasStage.getBoundingClientRect();
    var w = Math.max(220, rect.width);
    var h = Math.max(180, rect.height);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var bufW = Math.max(1, Math.round(w * dpr));
    var bufH = Math.max(1, Math.round(h * dpr));

    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    metrics.w = w;
    metrics.h = h;
    metrics.bufW = bufW;
    metrics.bufH = bufH;
    metrics.dpr = dpr;

    var padTop = (state.screen === 'start') ? 26 : 30;
    var padX = 9;
    var padBottom = 10;
    var maxRByW = (w - padX * 2) / (11.5 * SQRT3);
    var maxRByH = (h - padTop - padBottom) / 17.2;
    var hexR = Math.max(9.5, Math.min(maxRByW, maxRByH));

    metrics.hexR = hexR;
    metrics.hexW = SQRT3 * hexR;
    metrics.rowStep = 1.5 * hexR;

    var boardW = 11.5 * metrics.hexW;
    var boardH = 10 * metrics.rowStep + 2 * hexR;
    metrics.originX = (w - boardW) * 0.5 + metrics.hexW * 0.5;
    metrics.originY = padTop + Math.max(0, (h - padTop - padBottom - boardH) * 0.5) + hexR;

    for (var r = 0; r < BOARD_SIZE; r++) {
      var rowOff = ((r & 1) === 1 ? metrics.hexW * 0.5 : 0);
      var ry = metrics.originY + r * metrics.rowStep;
      for (var c = 0; c < BOARD_SIZE; c++) {
        var idx = r * BOARD_SIZE + c;
        cellX[idx] = metrics.originX + c * metrics.hexW + rowOff;
        cellY[idx] = ry;
      }
    }

    if (moodAvatarCanvas) {
      var aRect = moodAvatarCanvas.getBoundingClientRect();
      var aw = Math.max(32, Math.round(aRect.width || 38));
      var ah = Math.max(32, Math.round(aRect.height || 38));
      var adpr = Math.min(2, window.devicePixelRatio || 1);
      if (moodAvatarCanvas.width !== Math.round(aw * adpr) || moodAvatarCanvas.height !== Math.round(ah * adpr)) {
        moodAvatarCanvas.width = Math.round(aw * adpr);
        moodAvatarCanvas.height = Math.round(ah * adpr);
      }
    }

    rebuildStaticBoardCache();
    rebuildBarrierAtlas();
  }

  function syncScreenLayout() {
    if (appShell) {
      appShell.classList.toggle('is-start-screen', state.screen === 'start');
    }
    resizeCanvas();
  }

  function cellToPixel(r, c) {
    var idx = r * BOARD_SIZE + c;
    if (idx >= 0 && idx < TOTAL_CELLS) {
      return { x: cellX[idx], y: cellY[idx] };
    }
    return {
      x: metrics.originX + c * metrics.hexW + ((r & 1) === 1 ? metrics.hexW * 0.5 : 0),
      y: metrics.originY + r * metrics.rowStep
    };
  }

  // Exact O(1) Pointy-Top Hex Half-Space Hit Test (0 seam errors, forgiving 1.15x edge snap!)
  function pixelToCell(px, py) {
    var approxR = Math.round((py - metrics.originY) / metrics.rowStep);
    var rMin = Math.max(0, approxR - 1);
    var rMax = Math.min(BOARD_SIZE - 1, approxR + 1);
    var apothem = HALF_SQRT3 * metrics.hexR;
    var bestR = -1;
    var bestC = -1;
    var bestNorm = 1.15;

    for (var r = rMin; r <= rMax; r++) {
      var rowOff = (r & 1) === 1 ? (metrics.hexW * 0.5) : 0;
      var approxC = Math.round((px - metrics.originX - rowOff) / metrics.hexW);
      var cMin = Math.max(0, approxC - 1);
      var cMax = Math.min(BOARD_SIZE - 1, approxC + 1);
      for (var c = cMin; c <= cMax; c++) {
        var idx = r * BOARD_SIZE + c;
        var adx = Math.abs(px - cellX[idx]);
        var ady = Math.abs(py - cellY[idx]);
        var hexNorm = Math.max(adx, 0.5 * adx + HALF_SQRT3 * ady) / apothem;
        if (hexNorm < bestNorm) {
          bestNorm = hexNorm;
          bestR = r;
          bestC = c;
        }
      }
    }
    if (bestR === -1) return null;
    return { r: bestR, c: bestC };
  }

  // =========================================================================
  // Quips & Skin-Orthogonal Comedy Helpers
  // =========================================================================
  function pickMoodQuip(mood) {
    var skinPack = Data.MOOD_QUIPS[state.skin] || Data.MOOD_QUIPS.penguin;
    var arr = skinPack[mood] || skinPack.CHILL;
    var idx = state.quipCounter % arr.length;
    state.quipCounter++;
    return arr[idx];
  }

  function pickSkinEventQuip(eventKey) {
    var pack = Data.SKIN_EVENT_QUIPS[state.skin] || Data.SKIN_EVENT_QUIPS.penguin;
    var arr = pack[eventKey];
    if (Array.isArray(arr) && arr.length > 0) {
      var q = arr[state.steps % arr.length];
      return q;
    }
    return pickMoodQuip(state.mood);
  }

  function getSkinResultTitles() {
    return Data.SKIN_RESULT_TITLES[state.skin] || Data.SKIN_RESULT_TITLES.penguin;
  }

  function setBubble(text, durationSec) {
    state.bubbleText = text;
    if (aiQuipText) {
      aiQuipText.textContent = text ? ('“' + text + '”') : '';
    }
    if (durationSec === 0) {
      state.bubbleUntil = 0;
      return;
    }
    var dur = durationSec || 1.8;
    if (state.mode === 'blitz' && state.screen === 'playing') {
      dur = Math.min(dur, 1.2);
    }
    state.bubbleUntil = state.clock + dur;
  }

  function lockBoardInput(ms) {
    var dur = (typeof ms === 'number' && ms > 0) ? ms : 350;
    var until = Date.now() + dur;
    if (until > state.boardInputLockUntil) {
      state.boardInputLockUntil = until;
    }
  }

  function isBoardInputLocked() {
    return Date.now() < state.boardInputLockUntil;
  }

  function clearBoardToast() {
    if (state.toastTimer !== null) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    state.toastText = '';
    state.toastLastAt = 0;
    if (boardToast) {
      boardToast.classList.add('hidden');
      boardToast.textContent = '';
    }
  }

  // Zero-Occlusion Board Toast strictly docked above row 0 of hex board (NEVER covers penguin!)
  function showBoardToast(text, color, bg, durationMs) {
    if (!boardToast || !text) return;
    if (state.screen === 'start') return;
    if (overlayResult && !overlayResult.classList.contains('hidden')) return;

    var now = Date.now();
    var displayTxt = text;
    if (state.toastText && (now - state.toastLastAt) < 220 && state.toastText.indexOf(text) === -1) {
      var merged = state.toastText + ' · ' + text;
      displayTxt = merged.length <= 28 ? merged : text;
    }
    state.toastText = displayTxt;
    state.toastLastAt = now;

    boardToast.textContent = displayTxt;
    boardToast.style.color = color || '#1b1b2f';
    boardToast.style.background = bg || '#fef08a';
    boardToast.classList.remove('hidden');

    if (state.toastTimer !== null) {
      clearTimeout(state.toastTimer);
    }
    var dur = (typeof durationMs === 'number' && durationMs > 0) ? durationMs : (state.mode === 'blitz' ? 1350 : 1850);
    state.toastTimer = setTimeout(function () {
      state.toastTimer = null;
      state.toastText = '';
      if (boardToast) boardToast.classList.add('hidden');
    }, dur);
  }

  // =========================================================================
  // Deterministic Undo Snapshot ("撤回 / 后悔药", 1 charge per board)
  // =========================================================================
  function createBoardSnapshot() {
    return {
      grid: state.grid.map(function (row) { return row.slice(); }),
      wallOwners: state.wallOwners.map(function (row) { return row.slice(); }),
      stickers: state.stickers.map(function (row) { return row.slice(); }),
      stampTimes: state.stampTimes.map(function (row) { return row.slice(); }),
      specials: state.specials.map(function (sp) {
        return {
          type: sp.type,
          r: sp.r,
          c: sp.c,
          pairId: sp.pairId,
          target: sp.target ? { r: sp.target.r, c: sp.target.c } : undefined,
          used: !!sp.used
        };
      }),
      pos: { r: state.pos.r, c: state.pos.c },
      frozenTurns: state.frozenTurns,
      steps: state.steps,
      wasSealed: state.wasSealed,
      blitzTimeLeft: state.blitzTimeLeft,
      blitzBonusGrantedTotal: state.blitzBonusGrantedTotal,
      tacticalEnergy: state.tacticalEnergy,
      doubleSealArmed: state.doubleSealArmed,
      doubleSealPending: state.doubleSealPending,
      decoyLeft: state.decoyLeft,
      decoyArmed: state.decoyArmed,
      stunKind: state.stunKind,
      interceptStreak: state.interceptStreak,
      roundStats: cloneRoundStats(state.roundStats),
      turnRngState: (state.turnRng && typeof state.turnRng.getState === 'function') ? state.turnRng.getState() : null,
      quipCounter: state.quipCounter
    };
  }

  function restoreBoardSnapshot(snap) {
    state.grid = snap.grid.map(function (row) { return row.slice(); });
    state.wallOwners = snap.wallOwners
      ? snap.wallOwners.map(function (row) { return row.slice(); })
      : state.grid.map(function (row) { return row.map(function (v) { return v === Data.CELL_WALL ? 1 : 0; }); });
    state.stickers = snap.stickers.map(function (row) { return row.slice(); });
    state.stampTimes = snap.stampTimes.map(function (row) { return row.slice(); });
    state.specials = snap.specials.map(function (sp) {
      return {
        type: sp.type,
        r: sp.r,
        c: sp.c,
        pairId: sp.pairId,
        target: sp.target ? { r: sp.target.r, c: sp.target.c } : undefined,
        used: !!sp.used
      };
    });
    state.pos = { r: snap.pos.r, c: snap.pos.c };
    state.frozenTurns = snap.frozenTurns;
    state.steps = snap.steps;
    state.wasSealed = snap.wasSealed;
    state.tacticalEnergy = snap.tacticalEnergy || 0;
    state.doubleSealArmed = false;
    state.doubleSealPending = snap.doubleSealPending || 0;
    state.decoyLeft = (typeof snap.decoyLeft === 'number') ? snap.decoyLeft : 1;
    state.decoyArmed = false;
    state.stunKind = snap.stunKind || 'freeze';
    state.interceptStreak = snap.interceptStreak || 0;
    state.borderRescueWarnedAt = 0;
    if (snap.roundStats) {
      state.roundStats = cloneRoundStats(snap.roundStats);
    }
    state.roundStats.usedUndo = true;
    if (snap.turnRngState !== null && state.turnRng && typeof state.turnRng.setState === 'function') {
      state.turnRng.setState(snap.turnRngState);
    }
    if (typeof snap.quipCounter === 'number') {
      state.quipCounter = snap.quipCounter;
    }
    // Exact Blitz Rollback: deduct any +3s bait bonus granted on the undone turn AND never refund elapsed clock time!
    if (state.mode === 'blitz' && typeof snap.blitzTimeLeft === 'number') {
      var rolledBackSec = Math.max(0, state.blitzBonusGrantedTotal - (snap.blitzBonusGrantedTotal || 0));
      state.blitzBonusGrantedTotal = snap.blitzBonusGrantedTotal || 0;
      state.blitzTimeLeft = Math.max(0, Math.min(state.blitzTimeLeft - rolledBackSec, snap.blitzTimeLeft));
    }
  }

  function performUndo() {
    if (state.screen !== 'playing') return false;
    if (state.autoSweep.active) return false;
    if (state.anim.active && state.anim.kind === 'escape') return false;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return false;
    if (state.undoLeft <= 0 || state.undoStack.length === 0) {
      Audio.init();
      Audio.playReject();
      return false;
    }

    Audio.init();
    Audio.playUndo();
    triggerHaptic(12, false);

    state.anim.active = false;
    state.anim.onDone = null;
    state.autoSweep.pending = false;
    state.queuedCell = null;
    state.baitFlashUntil = 0;
    if (hudExtraChip) hudExtraChip.classList.remove('bonus-flash');

    var snap = state.undoStack.pop();
    state.undoLeft--;
    restoreBoardSnapshot(snap);

    // If rolling back a bait bonus in Blitz left <= 0s on clock, resolve timeout loss honestly!
    if (state.mode === 'blitz' && state.blitzTimeLeft <= 0) {
      refreshBoardAnalysis(true);
      updateHUD();
      handleLoss('timeout');
      return true;
    }

    state.squashX = 1.18;
    state.squashY = 0.84;
    refreshBoardAnalysis(true);
    showBoardToast('撤回 1 步', '#854d0e', '#fef08a');
    setBubble(pickSkinEventQuip('undoQuip'), 1.8);
    updateHUD();
    return true;
  }

  function toggleDoubleSeal() {
    if (state.screen !== 'playing') return false;
    if (state.autoSweep.active || state.autoSweep.pending) return false;
    if (state.sealed) return false;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return false;
    if (state.doubleSealPending > 0) return false;

    Audio.init();
    if (state.tacticalEnergy < 2) {
      Audio.playReject();
      showBoardToast('需充能 2 格（截断要道/诱捕充能）', '#7c2d12', '#ffedd5');
      return false;
    }
    if (AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE) && state.frozenTurns === 0) {
      Audio.playReject();
      return false;
    }
    if (state.anim.active && (state.anim.kind === 'escape' || AI.isBorderCell(state.anim.toR, state.anim.toC, BOARD_SIZE))) {
      Audio.playReject();
      return false;
    }

    state.doubleSealArmed = !state.doubleSealArmed;
    if (state.doubleSealArmed) state.decoyArmed = false;
    Audio.playUI();
    triggerHaptic(10, false);
    if (state.doubleSealArmed) {
      showBoardToast('宿管双封已备！单回合连拍 2 格', '#7c2d12', '#fde047');
    }
    updateHUD();
    return true;
  }

  function toggleDecoy() {
    if (state.screen !== 'playing') return false;
    if (state.autoSweep.active || state.autoSweep.pending) return false;
    if (state.sealed) return false;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return false;
    if (state.doubleSealPending > 0) return false;

    Audio.init();
    if (state.decoyLeft <= 0) {
      Audio.playReject();
      showBoardToast('本局纸板假校门已用完', '#78350f', '#fef9c3');
      return false;
    }
    if (AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE) && state.frozenTurns === 0) {
      Audio.playReject();
      return false;
    }
    if (state.anim.active && (state.anim.kind === 'escape' || AI.isBorderCell(state.anim.toR, state.anim.toC, BOARD_SIZE))) {
      Audio.playReject();
      return false;
    }

    state.decoyArmed = !state.decoyArmed;
    if (state.decoyArmed) state.doubleSealArmed = false;
    Audio.playUI();
    triggerHaptic(10, false);
    if (state.decoyArmed) {
      showBoardToast('假校门已备！2格引诱圈内立牌可磁吸弹退', '#0c4a6e', '#bae6fd');
    }
    updateHUD();
    return true;
  }

  // =========================================================================
  // Board Setup & Instant Reset (<0.1s)
  // =========================================================================
  function initBoard(options) {
    var opts = options || {};
    state.roundId++;
    Audio.stopEndStingers();
    camera.reset();
    hitStop.reset();
    flasher.reset();
    particles.clear();
    floaters.clear();
    ripples.clear();
    clearBoardToast();

    state.queuedCell = null;
    state.anim.active = false;
    state.anim.t = 1;
    state.anim.onDone = null;
    state.autoSweep.active = false;
    state.autoSweep.pending = false;
    state.autoSweep.timer = 0;
    state.autoSweep.stepNum = 0;
    state.resultShownAt = 0;
    state.squashX = 1;
    state.squashY = 1;
    state.undoLeft = 1;
    state.undoStack = [];
    state.baitFlashUntil = 0;
    state.blitzBonusGrantedTotal = 0;
    state.tacticalEnergy = 0;
    state.doubleSealArmed = false;
    state.doubleSealPending = 0;
    state.decoyLeft = 1;
    state.decoyArmed = false;
    state.stunKind = 'freeze';
    state.interceptStreak = 0;
    state.borderRescueWarnedAt = 0;
    state.touchAim.active = false;
    state.touchAim.pointerId = -1;
    state.touchAim.cell = null;
    state.touchAim.moved = false;
    state.lastResultMeta = null;
    state.roundStats = makeFreshRoundStats();
    if (hudExtraChip) hudExtraChip.classList.remove('bonus-flash');

    var generated;
    if (state.mode === 'campaign') {
      var lvl = Data.CAMPAIGN_LEVELS[state.levelIndex];
      generated = AI.generateCampaignBoard(lvl);
      state.turnRng = AI.createRng(AI.deriveTurnSeed(lvl.seed));
    } else if (state.mode === 'daily') {
      state.dailyInfo = AI.getDailySeedInfo();
      generated = AI.generateDailyBoard(state.dailyInfo);
      state.dailyPar = generated.parSteps || 14;
      state.dailySolverSteps = generated.solverSteps || state.dailyPar;
      state.turnRng = AI.createRng(generated.turnSeed || state.dailyInfo.turnSeed);
    } else {
      generated = AI.generateChallengeBoard(state.blitzSeed);
      state.turnRng = AI.createRng(AI.deriveTurnSeed(generated.seed));
      state.blitzTimeLeft = BLITZ_SECONDS;
      state.lastTickSec = 6;
    }

    state.grid = generated.grid;
    state.wallOwners = [];
    for (var wr = 0; wr < BOARD_SIZE; wr++) {
      var wRow = [];
      for (var wc = 0; wc < BOARD_SIZE; wc++) {
        wRow.push(state.grid[wr][wc] === Data.CELL_WALL ? 1 : 0);
      }
      state.wallOwners.push(wRow);
    }
    state.stickers = generated.stickers;
    state.stampTimes = [];
    for (var r = 0; r < BOARD_SIZE; r++) {
      var row = [];
      for (var c = 0; c < BOARD_SIZE; c++) row.push(0);
      state.stampTimes.push(row);
    }
    state.specials = generated.specials;
    state.pos = { r: START.r, c: START.c };
    state.frozenTurns = 0;
    state.steps = 0;
    state.wasSealed = false;
    state.coachCell = null;

    if (!opts.keepStartScreen) {
      state.screen = 'playing';
      overlayStart.classList.add('hidden');
      overlayResult.classList.add('hidden');
      // 350ms click-through lock prevents double-click Restart / modal buttons from placing a stray tile on step 0!
      lockBoardInput(350);
    } else {
      state.screen = 'start';
    }

    syncScreenLayout();
    refreshBoardAnalysis(true);

    // Position keyboard cursor cleanly on Level 1 Ring-2 coach choke (or nearest open cell)
    if (state.coachCell && state.grid[state.coachCell.r][state.coachCell.c] === 0) {
      state.cursorCell = { r: state.coachCell.r, c: state.coachCell.c };
    } else {
      state.cursorCell = { r: Math.max(0, START.r - 1), c: START.c };
      if (state.grid[state.cursorCell.r][state.cursorCell.c] !== 0) {
        var nb = AI.getHexNeighbors(START.r, START.c, BOARD_SIZE);
        for (var i = 0; i < nb.length; i++) {
          if (state.grid[nb[i].r][nb[i].c] === 0) {
            state.cursorCell = { r: nb[i].r, c: nb[i].c };
            break;
          }
        }
      }
    }
    state.cursorAnchorX = null;

    if (!opts.keepStartScreen) {
      state.quipCounter = 0;
      setBubble(pickMoodQuip(state.mood), 1.8);
    }
    updateHUD();
  }

  function rebuildDynamicMasks() {
    dangerBorderMask.fill(0);
    sealedIslandMask.fill(0);
    sealedWallMask.fill(0);
    sealedWallAngle.fill(0);
    activeSpecialIdx.fill(-1);

    for (var si = 0; si < state.specials.length; si++) {
      var sp = state.specials[si];
      if (!sp.used) {
        activeSpecialIdx[sp.r * BOARD_SIZE + sp.c] = si;
      }
    }

    var dangerActive = (state.screen === 'playing' && !state.sealed && state.distToEdge <= 2);
    if (dangerActive) {
      if (AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE)) {
        dangerBorderMask[state.pos.r * BOARD_SIZE + state.pos.c] = 1;
      } else {
        var curNbs = AI.getHexNeighbors(state.pos.r, state.pos.c, BOARD_SIZE);
        for (var di = 0; di < curNbs.length; di++) {
          var dnb = curNbs[di];
          if (state.grid[dnb.r][dnb.c] !== Data.CELL_EMPTY) continue;
          var dIdx = dnb.r * BOARD_SIZE + dnb.c;
          if (AI.isBorderCell(dnb.r, dnb.c, BOARD_SIZE)) {
            dangerBorderMask[dIdx] = 1;
          }
          var spIdx = activeSpecialIdx[dIdx];
          if (spIdx >= 0) {
            var adjSp = state.specials[spIdx];
            if (adjSp && adjSp.type === 'portal' && adjSp.target) {
              var pDest = adjSp.target;
              if (state.grid[pDest.r][pDest.c] === Data.CELL_EMPTY && AI.isBorderCell(pDest.r, pDest.c, BOARD_SIZE)) {
                dangerBorderMask[pDest.r * BOARD_SIZE + pDest.c] = 1;
              }
            }
          }
        }
      }
    }

    if (state.sealed && (state.screen === 'playing' || state.screen === 'won')) {
      var sumX = 0;
      var sumY = 0;
      var cntI = state.sealedIsland.length;
      for (var ii = 0; ii < cntI; ii++) {
        var iIdx = state.sealedIsland[ii].r * BOARD_SIZE + state.sealedIsland[ii].c;
        sealedIslandMask[iIdx] = 1;
        sumX += cellX[iIdx];
        sumY += cellY[iIdx];
      }
      var cx0 = cntI > 0 ? (sumX / cntI) : cellX[state.pos.r * BOARD_SIZE + state.pos.c];
      var cy0 = cntI > 0 ? (sumY / cntI) : cellY[state.pos.r * BOARD_SIZE + state.pos.c];
      for (var wi = 0; wi < state.sealedCageWalls.length; wi++) {
        var wIdx = state.sealedCageWalls[wi].r * BOARD_SIZE + state.sealedCageWalls[wi].c;
        sealedWallMask[wIdx] = 1;
        sealedWallAngle[wIdx] = Math.atan2(cellY[wIdx] - cy0, cellX[wIdx] - cx0);
      }
    }
  }

  function refreshBoardAnalysis(silent, opts) {
    var skipIntent = !!(opts && opts.skipIntent);
    var analysis = AI.analyzeState({
      grid: state.grid,
      pos: state.pos,
      specials: state.specials,
      frozenTurns: state.frozenTurns,
      size: BOARD_SIZE
    });

    var prevMood = state.mood;
    state.distToEdge = analysis.distToEdge;
    state.exitCount = analysis.exitCount;
    state.reachableExits = analysis.reachableExits;
    state.reachableBorders = analysis.reachableBorders;
    state.sealedIsland = analysis.sealedIsland;
    state.sealedCageWalls = analysis.sealedCageWalls;
    state.sealed = analysis.sealed;
    state.mood = analysis.mood;

    // Level 1 Opening Ring-2 Choke Coach (replaces bad adjacent chase highlight!)
    if (state.screen === 'playing' && state.mode === 'campaign' && state.levelIndex === 0 &&
        state.steps === 0 && !state.clearedLevels[0] && !state.sealed) {
      state.coachCell = AI.pickOpeningCoachCell({
        grid: state.grid,
        pos: state.pos,
        specials: state.specials,
        size: BOARD_SIZE
      });
    } else {
      state.coachCell = null;
    }

    // 100% Honest AI Intent Arrow (skip redundant 2-ply solve when chooseAIMove runs immediately after!)
    state.intentCell = null;
    if (!skipIntent && state.screen === 'playing' && !state.sealed && !analysis.onBorder && state.frozenTurns === 0) {
      var realMove = AI.chooseAIMove({
        grid: state.grid,
        pos: state.pos,
        specials: state.specials,
        frozenTurns: 0,
        size: BOARD_SIZE
      }, getActiveAIDepth());
      if (realMove && realMove.action === 'move' && realMove.target) {
        state.intentCell = { r: realMove.target.r, c: realMove.target.c };
      }
    }

    if (state.sealed) {
      state.doubleSealArmed = false;
      state.decoyArmed = false;
    }

    rebuildDynamicMasks();
    Audio.setBgmMood(state.mood, state.sealed, state.mode === 'blitz' && state.blitzTimeLeft <= 8);

    if (!silent && state.sealed && !state.wasSealed && state.screen === 'playing') {
      state.wasSealed = true;
    } else if (!silent && prevMood !== state.mood && state.screen === 'playing' && state.clock >= state.bubbleUntil - 0.15) {
      setBubble(pickMoodQuip(state.mood), 2.0);
    }

    return analysis;
  }

  function getActiveAIDepth() {
    if (state.mode === 'blitz' || state.mode === 'daily') return 2;
    return Data.CAMPAIGN_LEVELS[state.levelIndex].aiDepth;
  }

  function rejectPlacement(r, c, msg) {
    Audio.init();
    Audio.playReject();
    camera.add(0.08);
    showBoardToast(msg || '这里不能拍障！', '#991b1b', '#fee2e2', 1300);
  }

  function grantTrapBaitBonus(pt) {
    state.roundStats.trapBaited++;
    Audio.playBaitBonus();
    triggerHaptic(14, false);
    particles.burst(pt.x, pt.y - 6, 12, ['#fde047', '#f59e0b', '#ffffff'], {
      minSpeed: 50, maxSpeed: 165, size: 5, maxLife: 0.55, gravity: 150, shape: 'star'
    });

    // Real mechanical reward in ALL modes: +1 Dorm Double-Seal tactical energy!
    var prevEnergy = state.tacticalEnergy;
    if (!state.sealed) {
      state.tacticalEnergy = Math.min(2, state.tacticalEnergy + 1);
    }
    var gainedEnergy = state.tacticalEnergy > prevEnergy;

    if (state.mode === 'blitz') {
      var beforeT = state.blitzTimeLeft;
      state.blitzTimeLeft = Math.min(BLITZ_SECONDS + 15, state.blitzTimeLeft + 3.0);
      var actualGain = Math.max(0, state.blitzTimeLeft - beforeT);
      state.blitzBonusGrantedTotal += actualGain;
      state.lastTickSec = Math.max(state.lastTickSec, Math.ceil(state.blitzTimeLeft));
      if (!state.reduceFlash) {
        state.baitFlashUntil = state.clock + 0.9;
        if (hudExtraChip) hudExtraChip.classList.add('bonus-flash');
      }
      var blitzMsg = gainedEnergy ? '战术诱导！+3.0s 双封+1' : '战术诱导！+3.0s';
      showBoardToast(blitzMsg, '#78350f', '#fde047');
    } else if (gainedEnergy && state.tacticalEnergy === 2) {
      showBoardToast('诱捕成功！双封就绪！', '#78350f', '#fde047');
    } else if (gainedEnergy) {
      showBoardToast('诱捕成功！双封充能 +1', '#78350f', '#fde047');
    } else {
      showBoardToast('战术诱导！漂亮！', '#78350f', '#fde047');
    }
  }

  function pickAutoSweepWall() {
    var n = BOARD_SIZE;
    var pos = state.pos;
    var openNbs = AI.getHexNeighbors(pos.r, pos.c, n).filter(function (nb) {
      return state.grid[nb.r][nb.c] === Data.CELL_EMPTY;
    });
    if (openNbs.length === 0) return null;
    if (openNbs.length === 1) return openNbs[0];

    var adjSet = {};
    for (var ai = 0; ai < openNbs.length; ai++) {
      adjSet[openNbs[ai].r + ',' + openNbs[ai].c] = true;
    }

    var cage = AI.computeSealedCage(state.grid, pos.r, pos.c, state.specials);
    var candidates = [];
    for (var i = 0; i < cage.islandCells.length; i++) {
      var c = cage.islandCells[i];
      if (c.r === pos.r && c.c === pos.c) continue;
      if (state.grid[c.r][c.c] === Data.CELL_EMPTY) {
        candidates.push(c);
      }
    }
    if (candidates.length === 0) return openNbs[0];

    var activePortals = [];
    var activePortalMap = {};
    for (var si = 0; si < state.specials.length; si++) {
      var sp = state.specials[si];
      if (sp && !sp.used && sp.type === 'portal') {
        activePortals.push(sp);
        activePortalMap[sp.r + ',' + sp.c] = sp;
      }
    }

    var aiPrefKey = null;
    if (state.frozenTurns === 0) {
      var aiPeek = AI.chooseAIMove({
        grid: state.grid,
        pos: pos,
        specials: state.specials,
        frozenTurns: 0,
        size: n
      }, getActiveAIDepth());
      if (aiPeek && aiPeek.action === 'move' && aiPeek.target) {
        aiPrefKey = aiPeek.target.r + ',' + aiPeek.target.c;
      }
    }

    var bestCell = null;
    var bestRank = Infinity;

    for (var ci = 0; ci < candidates.length; ci++) {
      var cand = candidates[ci];
      var cKey = cand.r + ',' + cand.c;
      var isAdj = !!adjSet[cKey];

      var candNbs = AI.getHexNeighbors(cand.r, cand.c, n);
      var candDeg = 0;
      var candDeg2 = 0;
      for (var k = 0; k < candNbs.length; k++) {
        if (state.grid[candNbs[k].r][candNbs[k].c] === Data.CELL_EMPTY) {
          candDeg++;
          var cn2 = AI.getHexNeighbors(candNbs[k].r, candNbs[k].c, n);
          for (var k2 = 0; k2 < cn2.length; k2++) {
            if (state.grid[cn2[k2].r][cn2[k2].c] === Data.CELL_EMPTY) candDeg2++;
          }
        }
      }

      state.grid[cand.r][cand.c] = Data.CELL_WALL;
      var simPortals = activePortals;
      var spAtCand = activePortalMap[cKey];
      if (spAtCand) {
        simPortals = [];
        for (var pi = 0; pi < activePortals.length; pi++) {
          if (activePortals[pi].pairId !== spAtCand.pairId) {
            simPortals.push(activePortals[pi]);
          }
        }
      }
      var afterInfo = AI.computeReachableInfo(state.grid, pos.r, pos.c, simPortals);
      var afterPosOpen = openNbs.length - (isAdj ? 1 : 0);
      state.grid[cand.r][cand.c] = Data.CELL_EMPTY;

      var rank = afterInfo.area * 10000
        + afterPosOpen * 600
        - (cKey === aiPrefKey ? 280 : 0)
        - candDeg * 45
        - candDeg2 * 2
        - (spAtCand ? 120 : 0)
        + ci * 0.001;

      if (rank < bestRank) {
        bestRank = rank;
        bestCell = cand;
      }
    }

    return bestCell || openNbs[0];
  }

  function startAutoSweep() {
    if (state.screen !== 'playing' || !state.sealed || state.autoSweep.active || state.autoSweep.pending) return false;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return false;

    if (state.anim.active) {
      if (state.anim.kind === 'escape') return false;
      state.autoSweep.pending = true;
      state.queuedCell = null;
      updateHUD();
      return true;
    }

    Audio.init();
    Audio.playSealAlert();

    state.autoSweep.pending = false;
    state.queuedCell = null;
    state.doubleSealArmed = false;
    state.decoyArmed = false;
    state.roundStats.usedAutoSweep = true;

    var openNbs = AI.getHexNeighbors(state.pos.r, state.pos.c, BOARD_SIZE).filter(function (nb) {
      return state.grid[nb.r][nb.c] === Data.CELL_EMPTY;
    });
    if (openNbs.length === 0) {
      handleWin();
      return true;
    }

    state.autoSweep.active = true;
    state.autoSweep.timer = 0;
    state.autoSweep.stepNum = 0;
    setBubble(pickSkinEventQuip('autoSweepQuip'), 1.4);
    updateHUD();
    return true;
  }

  function stepAutoSweep(nowMs) {
    if (state.screen !== 'playing' || !state.autoSweep.active) {
      state.autoSweep.active = false;
      return;
    }
    if (!state.sealed) {
      state.autoSweep.active = false;
      updateHUD();
      return;
    }

    var cell = pickAutoSweepWall();
    if (!cell || state.grid[cell.r][cell.c] !== Data.CELL_EMPTY || (cell.r === state.pos.r && cell.c === state.pos.c)) {
      refreshBoardAnalysis(true);
      updateHUD();
      if (!AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE)) {
        var chkNbs = AI.getHexNeighbors(state.pos.r, state.pos.c, BOARD_SIZE);
        var anyLeft = false;
        for (var ci = 0; ci < chkNbs.length; ci++) {
          if (state.grid[chkNbs[ci].r][chkNbs[ci].c] === Data.CELL_EMPTY) {
            anyLeft = true;
            break;
          }
        }
        if (!anyLeft) {
          state.autoSweep.active = false;
          handleWin();
          return;
        }
      }
      state.autoSweep.active = false;
      return;
    }

    state.grid[cell.r][cell.c] = Data.CELL_WALL;
    state.wallOwners[cell.r][cell.c] = 2;
    var stickerIdx = (state.steps + cell.r * 3 + cell.c) % Data.BARRIER_STICKERS.length;
    state.stickers[cell.r][cell.c] = stickerIdx;
    state.stampTimes[cell.r][cell.c] = nowMs;
    state.steps++;
    state.autoSweep.stepNum++;
    var sealedSp = AI.sealSpecialAt(state.specials, cell.r, cell.c);
    if (sealedSp === 'portal') state.roundStats.portalSealed = true;

    var pt = cellToPixel(cell.r, cell.c);
    // Ascending 14-note C-major joyous sweep!
    Audio.playStamp(state.autoSweep.stepNum, true);
    camera.add(0.08);
    ripples.spawn(pt.x, pt.y, metrics.hexR * 0.65, metrics.hexR * 2.1, '#10b981', 0.28);
    particles.burst(pt.x, pt.y, 6, ['#10b981', '#4ade80', '#fde047'], {
      minSpeed: 40, maxSpeed: 120, size: 4.2, maxLife: 0.36, gravity: 160
    });
    if (sealedSp === 'portal') {
      showBoardToast('传送门已焊死！', '#581c87', '#f3e8ff');
    }

    // Honor earned Double-Seal 2/2 free wall inside auto-sweep without forfeiting 1 free AI skip!
    if (state.doubleSealPending > 0) {
      state.doubleSealPending--;
      var dsAfter = refreshBoardAnalysis(true, { skipIntent: true });
      updateHUD();
      if (!dsAfter.onBorder && dsAfter.openMoves.length === 0) {
        state.autoSweep.active = false;
        handleWin();
      }
      return;
    }

    var aiDecision = AI.chooseAIMove({
      grid: state.grid,
      pos: state.pos,
      specials: state.specials,
      frozenTurns: state.frozenTurns,
      size: BOARD_SIZE
    }, getActiveAIDepth());

    if (aiDecision.action === 'trapped') {
      refreshBoardAnalysis(true);
      updateHUD();
      state.autoSweep.active = false;
      handleWin();
      return;
    }

    if (aiDecision.action === 'frozen') {
      state.frozenTurns = Math.max(0, state.frozenTurns - 1);
      Audio.playFreeze();
      showBoardToast('断网卡顿！', '#0369a1', '#bae6fd');
      state.squashX = 1.16;
      state.squashY = 0.86;
      refreshBoardAnalysis(true);
      updateHUD();
      return;
    }

    if (aiDecision.action === 'escape') {
      state.autoSweep.active = false;
      Audio.playStep('COCKY', state.skin);
      startCharAnim('escape', state.pos.r, state.pos.c, aiDecision.target.r, aiDecision.target.c, 0.28, aiDecision.escapeDir, function () {
        if (state.screen !== 'playing') return;
        handleLoss('escape');
      });
      updateHUD();
      return;
    }

    var prevPos = { r: state.pos.r, c: state.pos.c };
    var dest = aiDecision.target;
    var resolved = AI.resolveTileLanding({
      grid: state.grid,
      specials: state.specials,
      size: BOARD_SIZE
    }, dest.r, dest.c, state.turnRng);

    state.pos = { r: resolved.pos.r, c: resolved.pos.c };
    state.frozenTurns = resolved.frozenTurns;
    state.squashX = 1.18;
    state.squashY = 0.84;

    var curInterval = Math.max(0.044, 0.095 - state.autoSweep.stepNum * 0.006);
    var animKind = 'hop';
    if (resolved.events.length > 0) {
      var lastEv = resolved.events[resolved.events.length - 1];
      if (lastEv.type === 'portal') {
        animKind = 'portal';
        Audio.playPortal();
        var pEnd = cellToPixel(state.pos.r, state.pos.c);
        ripples.spawn(pEnd.x, pEnd.y, metrics.hexR * 0.45, metrics.hexR * 2.2, '#a855f7', 0.30);
      } else if (lastEv.type === 'slip') {
        animKind = 'slip';
        Audio.playSlip();
      } else if (lastEv.type === 'freeze') {
        state.stunKind = 'freeze';
        Audio.playFreeze();
      } else if (lastEv.type === 'decoy') {
        animKind = 'decoy';
        state.stunKind = 'decoy';
        state.roundStats.decoyBaited++;
        Audio.playDecoyBonk();
      }
    } else if (curInterval >= 0.06 || state.autoSweep.stepNum % 2 === 0) {
      // Avoid audio voice clutter during ultra-fast final domino acceleration
      Audio.playStep('PANIC', state.skin);
    }
    startCharAnim(animKind, prevPos.r, prevPos.c, state.pos.r, state.pos.c, Math.min(0.062, curInterval * 0.85), null, null);

    refreshBoardAnalysis(true);

    if (!AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE)) {
      var afterNbs = AI.getHexNeighbors(state.pos.r, state.pos.c, BOARD_SIZE);
      var anyOpenAfter = false;
      for (var ni = 0; ni < afterNbs.length; ni++) {
        if (state.grid[afterNbs[ni].r][afterNbs[ni].c] === Data.CELL_EMPTY) {
          anyOpenAfter = true;
          break;
        }
      }
      if (!anyOpenAfter) {
        updateHUD();
        state.autoSweep.active = false;
        handleWin();
        return;
      }
    }

    if (!state.sealed) {
      state.autoSweep.active = false;
    }
    updateHUD();
  }

  // =========================================================================
  // Core Turn Execution (Fake Gate Decoy -> Border Guard -> Stamp -> AI)
  // =========================================================================
  function tryPlaceDecoy(r, c) {
    if (AI.isBorderCell(r, c, BOARD_SIZE)) {
      rejectPlacement(r, c, '假校门要立在内圈引诱！');
      return false;
    }
    if (activeSpecialIdx[r * BOARD_SIZE + c] >= 0) {
      rejectPlacement(r, c, '这格已有校园地形！');
      return false;
    }

    Audio.init();
    state.undoStack.push(createBoardSnapshot());
    if (state.undoStack.length > 4) {
      state.undoStack.shift();
    }

    state.decoyArmed = false;
    state.decoyLeft = Math.max(0, state.decoyLeft - 1);
    state.steps++;
    state.roundStats.usedDecoy = true;
    state.specials.push({ type: 'decoy', r: r, c: c, used: false });

    var pt = cellToPixel(r, c);
    Audio.playDecoyPlace();
    camera.add(0.14);
    triggerHaptic(12, false);
    ripples.spawn(pt.x, pt.y, metrics.hexR * 0.6, metrics.hexR * 2.4, '#f59e0b', 0.34);
    particles.burst(pt.x, pt.y, 9, ['#fde047', '#f59e0b', '#38bdf8', '#ffffff'], {
      minSpeed: 42, maxSpeed: 145, size: 4.5, maxLife: 0.44, gravity: 150, shape: 'star'
    });
    var dToChar = AI.hexRingDist(state.pos.r, state.pos.c, r, c);
    showBoardToast(dToChar <= 2 ? '立起假校门！2格诱饵生效!' : '假校门已立（2格内吸引主角）', '#78350f', '#fef08a');

    refreshBoardAnalysis(false, { skipIntent: true });
    updateHUD();

    var aiDecision = AI.chooseAIMove({
      grid: state.grid,
      pos: state.pos,
      specials: state.specials,
      frozenTurns: state.frozenTurns,
      size: BOARD_SIZE
    }, getActiveAIDepth());

    if (aiDecision.action === 'trapped') {
      handleWin();
      return true;
    }
    if (aiDecision.action === 'frozen') {
      var wasDecoyStun = state.stunKind === 'decoy';
      state.frozenTurns = Math.max(0, state.frozenTurns - 1);
      if (state.frozenTurns === 0) state.stunKind = 'freeze';
      Audio.playFreeze();
      showBoardToast(wasDecoyStun ? '撞晕冒星星！跳过回合' : '断网卡顿！跳过回合', '#0369a1', '#bae6fd');
      refreshBoardAnalysis(true);
      updateHUD();
      return true;
    }
    if (aiDecision.action === 'escape') {
      Audio.playStep('COCKY', state.skin);
      startCharAnim('escape', state.pos.r, state.pos.c, aiDecision.target.r, aiDecision.target.c, 0.28, aiDecision.escapeDir, function () {
        if (state.screen !== 'playing') return;
        handleLoss('escape');
      });
      updateHUD();
      return true;
    }

    var dest = aiDecision.target;
    Audio.playStep(state.mood, state.skin);
    startCharAnim('hop', state.pos.r, state.pos.c, dest.r, dest.c, 0.175, null, function () {
      if (state.screen !== 'playing') return;
      state.pos = { r: dest.r, c: dest.c };
      state.squashX = 1.24;
      state.squashY = 0.78;

      var resolved = AI.resolveTileLanding({
        grid: state.grid,
        specials: state.specials,
        size: BOARD_SIZE
      }, dest.r, dest.c, state.turnRng);

      if (resolved.events.length > 0) {
        processSpecialEvents(resolved);
      } else {
        finishAITurn();
      }
    });

    return true;
  }

  function tryPlaceWall(r, c) {
    if (state.screen !== 'playing') return false;
    if (state.autoSweep.active || state.autoSweep.pending) return false;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return false;
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;

    if (state.anim.active) {
      if (state.anim.kind === 'escape' || AI.isBorderCell(state.anim.toR, state.anim.toC, BOARD_SIZE)) return false;
      if (state.grid[r][c] !== Data.CELL_EMPTY) {
        rejectPlacement(r, c, state.wallOwners[r][c] === 1 ? '固定巨石，无法拆除！' : '这里已有你的冰障！');
        return false;
      }
      if (r === state.anim.toR && c === state.anim.toC) {
        rejectPlacement(r, c, '主角正落脚这格！');
        return false;
      }
      Audio.init();
      Audio.playUI();
      state.queuedCell = { r: r, c: c };
      return true;
    }

    if (r === state.pos.r && c === state.pos.c) {
      rejectPlacement(r, c, '主角占着这格！');
      return false;
    }
    if (state.grid[r][c] !== Data.CELL_EMPTY) {
      rejectPlacement(r, c, state.wallOwners[r][c] === 1 ? '固定巨石，无法拆除！' : '这里已有你的冰障！');
      return false;
    }

    // Two-Stage Border Rescue Guard: 1st tap protects; deliberate 2nd tap (>=350ms) escapes cleanly with ZERO fake wall/step!
    if (isBorderRescuePause()) {
      var nowWall = Date.now();
      if (state.borderRescueWarnedAt === 0) {
        state.borderRescueWarnedAt = nowWall;
        Audio.init();
        Audio.playReject();
        camera.add(0.10);
        triggerHaptic([12, 20, 12], false);
        showBoardToast('已踏校门线！快点撤回（再点放弃）', '#991b1b', '#fde047');
        updateHUD();
        return false;
      }
      if (nowWall - state.borderRescueWarnedAt < 350) {
        return false;
      }
      state.borderRescueWarnedAt = 0;
      var escConfirm = AI.chooseAIMove({
        grid: state.grid,
        pos: state.pos,
        specials: state.specials,
        frozenTurns: 0,
        size: BOARD_SIZE
      }, getActiveAIDepth());
      Audio.init();
      Audio.playStep('COCKY', state.skin);
      startCharAnim('escape', state.pos.r, state.pos.c, escConfirm.target.r, escConfirm.target.c, 0.28, escConfirm.escapeDir, function () {
        if (state.screen !== 'playing') return;
        handleLoss('escape');
      });
      updateHUD();
      return true;
    }

    if (state.decoyArmed && state.decoyLeft > 0 && !state.sealed && state.doubleSealPending === 0) {
      return tryPlaceDecoy(r, c);
    }

    Audio.init();

    // Record 100% deterministic Undo snapshot BEFORE mutating board/energy/RNG
    state.undoStack.push(createBoardSnapshot());
    if (state.undoStack.length > 4) {
      state.undoStack.shift();
    }

    var beforeAnalysis = {
      sealed: state.sealed,
      distToEdge: state.distToEdge,
      reachableExits: state.reachableExits,
      reachableBorders: state.reachableBorders
    };
    var prevSealed = state.sealed;
    var wasL1CoachTurn = (state.mode === 'campaign' && state.levelIndex === 0 && state.steps === 0 && !!state.coachCell);
    var hitL1Coach = wasL1CoachTurn && state.coachCell.r === r && state.coachCell.c === c;

    // Determine Double-Seal phase
    var startingDoubleSeal = state.doubleSealArmed && state.tacticalEnergy >= 2 && !prevSealed;
    var finishingDoubleSeal = !startingDoubleSeal && state.doubleSealPending > 0;

    if (startingDoubleSeal) {
      state.doubleSealArmed = false;
      state.tacticalEnergy = 0;
      state.doubleSealPending = 1;
      state.roundStats.usedDoubleSeal = true;
    } else if (finishingDoubleSeal) {
      state.doubleSealPending = 0;
    }

    // 1. Place player solid ice-block barrier
    state.grid[r][c] = Data.CELL_WALL;
    state.wallOwners[r][c] = 2;
    var stickerIdx = (state.steps + r * 3 + c) % Data.BARRIER_STICKERS.length;
    state.stickers[r][c] = stickerIdx;
    state.stampTimes[r][c] = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    state.steps++;

    var sealedSpecial = AI.sealSpecialAt(state.specials, r, c);
    if (sealedSpecial === 'portal') state.roundStats.portalSealed = true;
    var pt = cellToPixel(r, c);
    var stMeta = Data.BARRIER_STICKERS[stickerIdx];

    // 2. Analyze board BEFORE playing stamp (skip duplicate 2-ply intent unless Double-Seal 1/2 skips AI!)
    var afterAnalysis = refreshBoardAnalysis(false, { skipIntent: !startingDoubleSeal });

    if (!state.sealed) {
      Audio.playStamp(state.steps, false);
    } else if (!prevSealed && state.sealed) {
      Audio.playStamp(1, true);
    } else {
      Audio.playStamp(state.steps, true);
    }

    camera.add(startingDoubleSeal || finishingDoubleSeal ? 0.20 : 0.14);
    triggerHaptic(startingDoubleSeal ? [14, 18, 22] : 10, false);
    ripples.spawn(pt.x, pt.y, metrics.hexR * 0.75, metrics.hexR * 2.55, startingDoubleSeal ? '#f59e0b' : stMeta.rim, 0.34);
    particles.burst(pt.x, pt.y, startingDoubleSeal ? 12 : 7, [stMeta.rim, stMeta.tag, '#ffffff'], {
      minSpeed: 45, maxSpeed: 145, size: 4.6, maxLife: 0.44, gravity: 180,
      shape: startingDoubleSeal ? 'star' : 'circle'
    });

    if (sealedSpecial === 'portal') {
      showBoardToast('传送门已焊死！', '#581c87', '#f3e8ff');
      if (!startingDoubleSeal) setBubble(pickSkinEventQuip('portalSealed'), 1.8);
      camera.add(0.16);
    } else if (sealedSpecial === 'freeze') {
      showBoardToast('已覆盖断网格', '#0c4a6e', '#e0f2fe', 1400);
    } else if (sealedSpecial === 'slip') {
      showBoardToast('已覆盖手抖格', '#9a3412', '#ffedd5', 1400);
    } else if (sealedSpecial === 'decoy') {
      showBoardToast('已覆盖假校门', '#78350f', '#fef08a', 1400);
    } else if (hitL1Coach && !afterAnalysis.sealed) {
      var cutN = Math.max(0, beforeAnalysis.reachableExits - afterAnalysis.reachableExits);
      showBoardToast(cutN > 0 ? ('好棋！外围卡口，可达出口 -' + cutN) : '好棋！外围合围起手！', '#14532d', '#bbf7d0');
    }

    // 3. Evaluate Honest Choke-Cut Tactician Reward (disabled on Double-Seal's own walls to prevent self-recharge!)
    if (!startingDoubleSeal && !finishingDoubleSeal) {
      var tactic = AI.evaluatePlayerMoveTactics(beforeAnalysis, afterAnalysis, { r: r, c: c }, state.pos, sealedSpecial);
      if (tactic) {
        state.roundStats.chokeCuts++;
        state.interceptStreak++;
        var prevE = state.tacticalEnergy;
        state.tacticalEnergy = Math.min(2, state.tacticalEnergy + tactic.energy);
        var gainedE = state.tacticalEnergy > prevE;
        Audio.playTacticalCrit(1);
        hitStop.trigger(26, 0.12);
        camera.add(0.16);
        triggerHaptic(16, false);
        particles.burst(pt.x, pt.y - 6, 10, ['#ffd60a', '#fb923c', '#ffffff'], {
          minSpeed: 55, maxSpeed: 160, size: 5.0, maxLife: 0.50, gravity: 160, shape: 'star'
        });
        var cutLabel = tactic.tag + (gainedE ? (state.tacticalEnergy === 2 ? ' 双封就绪!' : ' 双封+1') : '');
        showBoardToast(cutLabel, '#7c2d12', '#fde047');
        if (prevE < 2 && state.tacticalEnergy === 2 && !state.sealed) {
          setBubble(pickSkinEventQuip('chokeCut'), 1.8);
        }
      } else {
        state.interceptStreak = 0;
      }
    }

    updateHUD();

    // INSTANT AUTO-CAPTURE: when BFS reachableExits === 0 (or 0 open moves), lock board & settle at 0 extra steps!
    if (!afterAnalysis.onBorder && (afterAnalysis.openMoves.length === 0 || afterAnalysis.reachableExits === 0 || afterAnalysis.sealed)) {
      state.doubleSealPending = 0;
      state.doubleSealArmed = false;
      state.decoyArmed = false;
      handleWin();
      return true;
    }

    // 4. If 1st wall of Dorm Double-Seal: skip AI move cleanly without burning frozenTurns!
    if (startingDoubleSeal) {
      Audio.playTacticalCrit(2);
      hitStop.trigger(38, 0.10);
      showBoardToast('宿管双封 1/2！再拍 1 块！', '#7c2d12', '#fde047');
      setBubble(pickSkinEventQuip('doubleSeal'), 1.8);
      updateHUD();
      return true;
    }

    if (finishingDoubleSeal) {
      showBoardToast('双封合龙！', '#14532d', '#bbf7d0');
    }

    // 5. Ask Offline 2-Ply Non-Adjacent Choke AI for its move!
    var aiDecision = AI.chooseAIMove({
      grid: state.grid,
      pos: state.pos,
      specials: state.specials,
      frozenTurns: state.frozenTurns,
      size: BOARD_SIZE
    }, getActiveAIDepth());

    if (aiDecision.action === 'trapped') {
      handleWin();
      return true;
    }

    if (aiDecision.action === 'frozen') {
      var isDecoyStun = state.stunKind === 'decoy';
      state.frozenTurns = Math.max(0, state.frozenTurns - 1);
      if (state.frozenTurns === 0) state.stunKind = 'freeze';
      Audio.playFreeze();
      showBoardToast(isDecoyStun ? '撞晕冒星星！跳过回合' : '断网卡顿！跳过回合', isDecoyStun ? '#78350f' : '#0369a1', isDecoyStun ? '#fef08a' : '#bae6fd');
      setBubble(pickSkinEventQuip(isDecoyStun ? 'decoy' : 'freeze'), 1.8);
      refreshBoardAnalysis(true);
      updateHUD();
      return true;
    }

    if (aiDecision.action === 'escape') {
      Audio.playStep('COCKY', state.skin);
      startCharAnim('escape', state.pos.r, state.pos.c, aiDecision.target.r, aiDecision.target.c, 0.28, aiDecision.escapeDir, function () {
        if (state.screen !== 'playing') return;
        handleLoss('escape');
      });
      updateHUD();
      return true;
    }

    var dest = aiDecision.target;
    Audio.playStep(state.mood, state.skin);
    startCharAnim('hop', state.pos.r, state.pos.c, dest.r, dest.c, 0.175, null, function () {
      if (state.screen !== 'playing') return;
      state.pos = { r: dest.r, c: dest.c };
      state.squashX = 1.24;
      state.squashY = 0.78;

      var resolved = AI.resolveTileLanding({
        grid: state.grid,
        specials: state.specials,
        size: BOARD_SIZE
      }, dest.r, dest.c, state.turnRng);

      if (resolved.events.length > 0) {
        processSpecialEvents(resolved);
      } else {
        finishAITurn();
      }
    });

    return true;
  }

  function triggerDecoyImpact(decoyEv, finalPos, frozenTurns, floaterText) {
    state.frozenTurns = frozenTurns;
    state.stunKind = 'decoy';
    state.roundStats.decoyBaited++;
    rebuildDynamicMasks();
    var dFromPt = cellToPixel(decoyEv.from.r, decoyEv.from.c);
    Audio.playDecoyBonk();
    hitStop.trigger(46, 0.1);
    camera.add(0.26);
    flasher.trigger('#fde047', 0.22);
    triggerHaptic([16, 18, 24], false);
    ripples.spawn(dFromPt.x, dFromPt.y, metrics.hexR * 0.55, metrics.hexR * 3.1, '#f59e0b', 0.45);
    particles.burst(dFromPt.x, dFromPt.y, 16, ['#fde047', '#f97316', '#ef4444', '#ffffff'], {
      minSpeed: 65, maxSpeed: 195, size: 5.2, maxLife: 0.56, gravity: 170, shape: 'star'
    });
    showBoardToast(floaterText || '撞上假校门！弹退+晕1回合!', '#78350f', '#fde047');
    if (!AI.isBorderCell(finalPos.r, finalPos.c, BOARD_SIZE)) {
      grantTrapBaitBonus(dFromPt);
    }
    setBubble(pickSkinEventQuip('decoy'), 2.2);
    updateHUD();
    startCharAnim('decoy', decoyEv.from.r, decoyEv.from.c, finalPos.r, finalPos.c, 0.21, null, function () {
      if (state.screen !== 'playing') return;
      state.pos = { r: finalPos.r, c: finalPos.c };
      state.squashX = 1.32;
      state.squashY = 0.72;
      finishAITurn();
    });
  }

  function processSpecialEvents(resolved) {
    if (state.screen !== 'playing') return;
    var ev0 = resolved.events[0];
    var finalPos = resolved.pos;

    if (ev0.type === 'decoy') {
      triggerDecoyImpact(ev0, finalPos, resolved.frozenTurns, '撞上假校门！弹退+晕1回合!');
      return;
    }

    if (ev0.type === 'freeze') {
      state.frozenTurns = resolved.frozenTurns;
      state.stunKind = 'freeze';
      var fp = cellToPixel(finalPos.r, finalPos.c);
      Audio.playFreeze();
      camera.add(0.18);
      particles.burst(fp.x, fp.y, 12, ['#38bdf8', '#bae6fd', '#ffffff'], {
        minSpeed: 50, maxSpeed: 150, size: 4.5, maxLife: 0.5, gravity: 100
      });
      showBoardToast('断网！冻1回合', '#0c4a6e', '#bae6fd');
      if (!AI.isBorderCell(finalPos.r, finalPos.c, BOARD_SIZE)) {
        grantTrapBaitBonus(fp);
      }
      setBubble(pickSkinEventQuip('freeze'), 2.0);
      finishAITurn();
      return;
    }

    if (ev0.type === 'portal') {
      Audio.playPortal();
      hitStop.trigger(42, 0.1);
      camera.add(0.26);
      flasher.trigger('#c084fc', 0.22);
      var pFrom = cellToPixel(ev0.from.r, ev0.from.c);
      var pTo = cellToPixel(finalPos.r, finalPos.c);
      particles.burst(pFrom.x, pFrom.y, 12, ['#a855f7', '#e9d5ff', '#ffd60a'], {
        minSpeed: 40, maxSpeed: 140, size: 5, shape: 'star'
      });
      ripples.spawn(pTo.x, pTo.y, metrics.hexR * 0.5, metrics.hexR * 2.8, '#a855f7', 0.42);
      startCharAnim('portal', ev0.from.r, ev0.from.c, finalPos.r, finalPos.c, 0.20, null, function () {
        if (state.screen !== 'playing') return;
        state.pos = { r: finalPos.r, c: finalPos.c };
        state.squashX = 1.3;
        state.squashY = 0.72;
        particles.burst(pTo.x, pTo.y, 14, ['#a855f7', '#38bdf8', '#ffffff'], {
          minSpeed: 50, maxSpeed: 170, size: 5, shape: 'star'
        });
        showBoardToast('如何呢传送门！闪现！', '#581c87', '#f3e8ff');
        setBubble(pickSkinEventQuip('portal'), 1.8);
        finishAITurn();
      });
      return;
    }

    if (ev0.type === 'slip') {
      Audio.playSlip();
      camera.add(0.20);
      var slipMid = ev0.to;
      var sPt = cellToPixel(ev0.from.r, ev0.from.c);
      var chainedEv = resolved.events.length > 1 ? resolved.events[1] : null;
      var chainsToDecoy = !!(chainedEv && chainedEv.type === 'decoy');
      particles.burst(sPt.x, sPt.y, 10, ['#ff8c42', '#fed7aa', '#ffd60a'], {
        minSpeed: 50, maxSpeed: 150, size: 4.5
      });
      showBoardToast('阿姨手抖！脚滑', '#9a3412', '#ffedd5');
      if (!chainsToDecoy && !AI.isBorderCell(finalPos.r, finalPos.c, BOARD_SIZE)) {
        grantTrapBaitBonus(sPt);
      }
      setBubble(pickSkinEventQuip('slip'), 2.0);

      startCharAnim('slip', ev0.from.r, ev0.from.c, slipMid.r, slipMid.c, 0.16, null, function () {
        if (state.screen !== 'playing') return;
        state.pos = { r: slipMid.r, c: slipMid.c };
        state.squashX = 1.26;
        state.squashY = 0.76;

        if (chainedEv) {
          if (chainedEv.type === 'decoy') {
            triggerDecoyImpact(chainedEv, finalPos, resolved.frozenTurns, '滑撞假校门！弹退+晕1回合!');
            return;
          }
          if (chainedEv.type === 'portal') {
            Audio.playPortal();
            hitStop.trigger(38, 0.1);
            camera.add(0.24);
            flasher.trigger('#c084fc', 0.20);
            var pMid = cellToPixel(chainedEv.from.r, chainedEv.from.c);
            var pDest = cellToPixel(finalPos.r, finalPos.c);
            particles.burst(pMid.x, pMid.y, 12, ['#a855f7', '#e9d5ff', '#ffd60a'], {
              minSpeed: 40, maxSpeed: 140, size: 5, shape: 'star'
            });
            ripples.spawn(pDest.x, pDest.y, metrics.hexR * 0.5, metrics.hexR * 2.8, '#a855f7', 0.42);
            startCharAnim('portal', chainedEv.from.r, chainedEv.from.c, finalPos.r, finalPos.c, 0.20, null, function () {
              if (state.screen !== 'playing') return;
              state.pos = { r: finalPos.r, c: finalPos.c };
              state.frozenTurns = resolved.frozenTurns;
              state.squashX = 1.3;
              state.squashY = 0.72;
              particles.burst(pDest.x, pDest.y, 14, ['#a855f7', '#38bdf8', '#ffffff'], {
                minSpeed: 50, maxSpeed: 170, size: 5, shape: 'star'
              });
              showBoardToast('滑进传送门！闪现！', '#581c87', '#f3e8ff');
              setBubble(pickSkinEventQuip('portal'), 1.8);
              finishAITurn();
            });
            return;
          }
          if (chainedEv.type === 'freeze') {
            state.pos = { r: finalPos.r, c: finalPos.c };
            state.frozenTurns = resolved.frozenTurns;
            state.stunKind = 'freeze';
            var p2 = cellToPixel(finalPos.r, finalPos.c);
            Audio.playFreeze();
            particles.burst(p2.x, p2.y, 12, ['#38bdf8', '#bae6fd', '#ffffff'], {
              minSpeed: 50, maxSpeed: 140, size: 4.5, maxLife: 0.45, gravity: 100
            });
            showBoardToast('滑进断网格！冻1回合', '#0c4a6e', '#bae6fd');
            finishAITurn();
            return;
          }
        }

        state.pos = { r: finalPos.r, c: finalPos.c };
        state.frozenTurns = resolved.frozenTurns;
        finishAITurn();
      });
      return;
    }

    finishAITurn();
  }

  function finishAITurn() {
    if (state.screen !== 'playing') return;
    var afterAi = refreshBoardAnalysis(false);

    if (!afterAi.onBorder) {
      if (afterAi.openMoves.length === 0 || afterAi.reachableExits === 0 || afterAi.sealed) {
        handleWin();
        return;
      }
    } else if (state.screen === 'playing') {
      state.queuedCell = null;
      state.autoSweep.pending = false;
      state.doubleSealArmed = false;
      state.decoyArmed = false;
      state.borderRescueWarnedAt = 0;
      if (state.frozenTurns === 0 && (state.undoLeft <= 0 || state.undoStack.length === 0)) {
        var escDec = AI.chooseAIMove({
          grid: state.grid,
          pos: state.pos,
          specials: state.specials,
          frozenTurns: 0,
          size: BOARD_SIZE
        }, getActiveAIDepth());
        showBoardToast('踩线溜走啦！', '#991b1b', '#fecdd3');
        Audio.playStep('COCKY', state.skin);
        startCharAnim('escape', state.pos.r, state.pos.c, escDec.target.r, escDec.target.c, 0.28, escDec.escapeDir, function () {
          if (state.screen !== 'playing') return;
          handleLoss('escape');
        });
        updateHUD();
        return;
      }
      showBoardToast(state.frozenTurns > 0 ? '冻结在校门线上！趁机反封！' : '踩上校门线！快点撤回！', '#991b1b', '#fecdd3');
    }

    updateHUD();

    if (state.autoSweep.pending && state.screen === 'playing') {
      state.autoSweep.pending = false;
      if (state.sealed) {
        startAutoSweep();
        return;
      }
      updateHUD();
    }

    if (state.queuedCell && state.screen === 'playing') {
      var q = state.queuedCell;
      state.queuedCell = null;
      if (state.grid[q.r][q.c] === 0 && !(q.r === state.pos.r && q.c === state.pos.c)) {
        tryPlaceWall(q.r, q.c);
      } else {
        rejectPlacement(q.r, q.c, '主角落脚这格了！');
      }
    }
  }

  function startCharAnim(kind, fromR, fromC, toR, toC, dur, escapeDir, onDone) {
    state.anim.active = true;
    state.anim.kind = kind;
    state.anim.fromR = fromR;
    state.anim.fromC = fromC;
    state.anim.toR = toR;
    state.anim.toC = toC;
    state.anim.escapeDir = escapeDir || null;
    state.anim.t = 0;
    state.anim.dur = dur || 0.18;
    state.anim.onDone = onDone || null;
  }

  // =========================================================================
  // Result Certificate Visuals (Mugshot Portrait + 11x11 Enclosure Minimap)
  // =========================================================================
  function renderResultPortrait(isWin) {
    if (!resPortraitCanvas || !resPortraitCtx) return;
    var pctx = resPortraitCtx;
    var w = resPortraitCanvas.width;
    var h = resPortraitCanvas.height;
    pctx.save();
    pctx.clearRect(0, 0, w, h);
    var r = Math.min(w, h) * 0.36;
    var yOff = state.skin === 'hajimi' ? h * 0.68 : h * 0.58;
    var staticBeat = { beatIdx: 0, beatPhase: 0.25, kickPulse: 0.2, offbeatPulse: 0.2, barPhase: isWin ? 0.15 : 0.4 };
    drawCharacter(w * 0.5, yOff, r, state.clock, staticBeat, pctx);
    pctx.restore();
  }

  function renderResultMinimap() {
    if (!resMinimapCanvas || !resMinimapCtx) return;
    var mctx = resMinimapCtx;
    var w = resMinimapCanvas.width;
    var h = resMinimapCanvas.height;
    mctx.save();
    mctx.clearRect(0, 0, w, h);

    var r = Math.min((w - 14) / (11.5 * SQRT3), (h - 10) / 17.2);
    var hexW = SQRT3 * r;
    var rowStep = 1.5 * r;
    var boardW = 11.5 * hexW;
    var boardH = 10 * rowStep + 2 * r;
    var ox = (w - boardW) * 0.5 + hexW * 0.5;
    var oy = (h - boardH) * 0.5 + r;

    for (var row = 0; row < BOARD_SIZE; row++) {
      var off = (row & 1) === 1 ? hexW * 0.5 : 0;
      var cy = oy + row * rowStep;
      for (var col = 0; col < BOARD_SIZE; col++) {
        var cx = ox + col * hexW + off;
        var idx = row * BOARD_SIZE + col;
        var isWall = state.grid[row][col] === Data.CELL_WALL;
        var isBorder = AI.isBorderCell(row, col, BOARD_SIZE);
        traceHexOn(mctx, cx, cy, r * 0.88);
        if (isWall) {
          if (state.screen === 'won' && sealedWallMask[idx]) {
            mctx.fillStyle = '#10b981';
          } else {
            mctx.fillStyle = (state.wallOwners && state.wallOwners[row] && state.wallOwners[row][col] === 2) ? '#0ea5e9' : '#334155';
          }
        } else if (state.screen === 'won' && sealedIslandMask[idx]) {
          mctx.fillStyle = '#a7f3d0';
        } else {
          mctx.fillStyle = isBorder ? '#fde68a' : '#d8ffb8';
        }
        mctx.fill();
        mctx.strokeStyle = 'rgba(27, 27, 47, 0.22)';
        mctx.lineWidth = 0.7;
        mctx.stroke();
      }
    }

    // Highlight final character position dot
    var pr = state.pos.r;
    var pc = state.pos.c;
    var px = ox + pc * hexW + ((pr & 1) === 1 ? hexW * 0.5 : 0);
    var py = oy + pr * rowStep;
    mctx.fillStyle = state.screen === 'won' ? '#ff2e93' : '#dc2626';
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 2.2;
    mctx.beginPath();
    mctx.arc(px, py, Math.max(4.5, r * 1.15), 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();

    mctx.restore();
  }

  function evaluateAchievements(stars) {
    var rec = state.achData;
    var newly = [];
    rec.skinsWon[state.skin] = true;

    function unlock(id) {
      if (!rec.unlocked[id]) {
        rec.unlocked[id] = true;
        for (var i = 0; i < Data.ACHIEVEMENTS.length; i++) {
          if (Data.ACHIEVEMENTS[i].id === id) {
            newly.push(Data.ACHIEVEMENTS[i]);
            break;
          }
        }
      }
    }

    unlock('first_catch');
    if (stars === 3 && !state.roundStats.usedUndo) unlock('perfect_3star');
    if (state.roundStats.usedDoubleSeal) unlock('double_seal_win');
    if (state.roundStats.portalSealed) unlock('portal_welder');
    if (state.roundStats.trapBaited >= 2) unlock('trap_master');
    if (rec.skinsWon.penguin && rec.skinsWon.suanniao && rec.skinsWon.hajimi) unlock('three_skins');
    if (state.mode === 'blitz' && state.blitzStreak >= 3) unlock('blitz_3');
    if (getTotalCampaignStars() >= 15) unlock('all_15_stars');

    saveAchievements(rec);
    return newly;
  }

  function populateHonorBadges(isWin, stars, newlyUnlocked) {
    if (!resBadges) return;
    var pills = [];
    if (isWin) {
      if (newlyUnlocked && newlyUnlocked.length > 0) {
        pills.push({ text: '新勋章·' + newlyUnlocked[0].title, cls: 'is-new' });
      }
      if (stars === 3) pills.push({ text: '满星门神', cls: '' });
      if (!state.roundStats.usedUndo) pills.push({ text: '零撤回完美', cls: 'is-cool' });
      if (state.roundStats.usedDoubleSeal) pills.push({ text: '宿管双封', cls: 'is-epic' });
      if (state.roundStats.decoyBaited > 0) pills.push({ text: '纸板影帝', cls: 'is-epic' });
      if (state.roundStats.portalSealed) pills.push({ text: '焊死传送门', cls: 'is-epic' });
      if (state.roundStats.trapBaited > 0) pills.push({ text: '诱捕×' + state.roundStats.trapBaited, cls: 'is-cool' });
      if (state.roundStats.chokeCuts >= 2) pills.push({ text: '要道截断×' + state.roundStats.chokeCuts, cls: '' });
    } else {
      if (state.reachableBorders <= 12 || state.roundStats.chokeCuts >= 2) {
        pills.push({ text: '惜败·差点合龙', cls: 'is-warn' });
      }
      if (state.roundStats.chokeCuts > 0) pills.push({ text: '已截断要道×' + state.roundStats.chokeCuts, cls: '' });
      if (state.tacticalEnergy >= 2) {
        pills.push({ text: '双封已满未开', cls: 'is-warn' });
      } else {
        pills.push({ text: '建议攒满双封合龙', cls: 'is-cool' });
      }
    }

    var html = '';
    var maxShow = Math.min(3, pills.length);
    var shownTexts = [];
    for (var i = 0; i < maxShow; i++) {
      html += '<span class="honor-pill ' + pills[i].cls + '">' + pills[i].text + '</span>';
      shownTexts.push(pills[i].text);
    }
    resBadges.innerHTML = html;
    return shownTexts;
  }

  function refreshResultCardForSkin() {
    var meta = state.lastResultMeta;
    if (!meta || (state.screen !== 'won' && state.screen !== 'lost')) return;
    var skinTitles = getSkinResultTitles();
    var isWin = meta.isWin;
    var newQuote = isWin ? pickMoodQuip('TRAPPED') : (meta.reason === 'timeout' ? Data.EVENT_QUIPS.timeoutLoss : pickMoodQuip('ESCAPED'));
    meta.quote = newQuote;
    if (isWin) {
      if (state.mode === 'campaign') {
        meta.title = meta.isCampaignClear ? skinTitles.campaignClear :
          (meta.stars === 3 ? skinTitles.win3 : (meta.stars === 2 ? skinTitles.win2 : skinTitles.win1));
      } else if (state.mode === 'daily') {
        meta.title = meta.stars === 3 ? ('今日满星 · ' + skinTitles.win3) : (meta.stars === 2 ? skinTitles.win2 : skinTitles.win1);
      }
    } else {
      meta.title = meta.reason === 'timeout' ? skinTitles.loseTimeout : skinTitles.loseEscape;
    }
    resTitle.textContent = meta.title;
    resQuote.textContent = '“' + newQuote + '”';
    renderResultPortrait(isWin);
  }

  // =========================================================================
  // Win & Loss Resolution (Pop-Comic「早八老实证 / 早八在逃通缉令」)
  // =========================================================================
  function handleWin() {
    if (state.screen !== 'playing') return;
    state.screen = 'won';
    state.mood = 'TRAPPED';
    state.sealed = true;
    state.reachableExits = 0;
    state.anim.active = false;
    state.anim.onDone = null;
    state.queuedCell = null;
    state.autoSweep.active = false;
    state.autoSweep.pending = false;
    state.doubleSealArmed = false;
    state.doubleSealPending = 0;
    state.decoyArmed = false;
    state.baitFlashUntil = 0;
    state.touchAim.active = false;
    var winRoundId = state.roundId;

    floaters.clear();
    clearBoardToast();
    Audio.playWin();
    hitStop.trigger(72, 0.08);
    camera.add(0.55);
    flasher.trigger('#ffd60a', 0.28);
    triggerHaptic([18, 28, 36], true);

    var pt = cellToPixel(state.pos.r, state.pos.c);
    particles.burst(pt.x, pt.y - 8, 36, ['#ff595e', '#ffd60a', '#00c2ff', '#a855f7', '#4ade80', '#ff2e93'], {
      minSpeed: 80, maxSpeed: 260, size: 6.5, maxLife: 1.05, gravity: 320, biasY: -120, shape: 'rect'
    });
    ripples.spawn(pt.x, pt.y, metrics.hexR * 0.6, metrics.hexR * 4.2, '#ffd60a', 0.55);
    showBoardToast('出口归零！自动围捕成功！', '#14532d', '#bbf7d0', 900);

    var winQuote = pickMoodQuip('TRAPPED');
    var skinTitles = getSkinResultTitles();
    var stars = 3;
    var bestValText = '-- 步';
    var primaryLabel = '下一关';
    var secondaryLabel = '重玩本关刷星';
    var mastheadText = '早八老实证 · CASE #01';
    var rankLineHtml = '';
    var rankLinePlain = '';
    var caseTag = 'case01';
    var isCampaignClear = false;
    var titleText = skinTitles.win3;

    if (state.mode === 'campaign') {
      var lvl = Data.CAMPAIGN_LEVELS[state.levelIndex];
      var best = saveCampaignBest(state.levelIndex, state.steps);
      state.clearedLevels[state.levelIndex] = true;
      stars = calcCampaignStars(state.levelIndex, state.steps);
      bestValText = best + ' 步';
      resStat2K.textContent = '本关最少';
      mastheadText = '早八老实证 · CASE #0' + lvl.id;
      caseTag = 'lvl' + lvl.id;

      if (state.levelIndex >= Data.CAMPAIGN_LEVELS.length - 1) {
        isCampaignClear = true;
        titleText = skinTitles.campaignClear;
        primaryLabel = '挑战每日同题';
        secondaryLabel = '重玩第5关';
        var ts = getTotalCampaignStars();
        rankLinePlain = '5关总星数已达 ' + ts + ' / 15';
        rankLineHtml = '5关总星数已达 ' + ts + ' / 15 ' + STAR_SVG_XXS;
      } else {
        titleText = stars === 3 ? skinTitles.win3 : (stars === 2 ? skinTitles.win2 : skinTitles.win1);
        primaryLabel = '下一关（第' + (state.levelIndex + 2) + '关）';
        secondaryLabel = '重玩本关刷星';
      }
    } else if (state.mode === 'daily') {
      var dInfo = state.dailyInfo || AI.getDailySeedInfo();
      var rec = state.dailyRecord;
      stars = state.steps <= state.dailyPar ? 3 : (state.steps <= state.dailyPar + 4 ? 2 : 1);

      if (rec.todayDate !== dInfo.dateKey) {
        var diff = calendarDayDiff(rec.lastClearDate, dInfo.dateKey);
        rec.streak = (diff === 1) ? (rec.streak + 1) : 1;
        rec.lastClearDate = dInfo.dateKey;
        rec.totalClears = (rec.totalClears || 0) + 1;
        rec.todayDate = dInfo.dateKey;
        rec.todayBest = state.steps;
        rec.todayStars = stars;
      } else {
        if (rec.todayBest === 0 || state.steps < rec.todayBest) rec.todayBest = state.steps;
        if (stars > rec.todayStars) rec.todayStars = stars;
      }
      saveDailyRecord(rec);

      mastheadText = '每日老实证 · ' + dInfo.code;
      caseTag = dInfo.code.toLowerCase();
      titleText = stars === 3 ? ('今日满星 · ' + skinTitles.win3) : (stars === 2 ? skinTitles.win2 : skinTitles.win1);
      resStat2K.textContent = '今日最少';
      bestValText = rec.todayBest + ' 步';
      primaryLabel = '再刷今日更少步';
      secondaryLabel = '去冲30秒极速';

      // 100% Honest Solver-Verified Daily Benchmark Comparison (ZERO fake percentiles!)
      var deltaPar = state.steps - state.dailyPar;
      var parCmp = deltaPar < 0 ? ('快于标杆 ' + (-deltaPar) + ' 步') :
                   (deltaPar === 0 ? ('平今日标杆 ' + state.dailyPar + ' 步') : ('距满星差 ' + deltaPar + ' 步'));
      rankLinePlain = parCmp + ' · 求解基准 ' + state.dailySolverSteps + ' 步 · 连签 ' + rec.streak + ' 天';
      rankLineHtml = rankLinePlain;
    } else {
      state.blitzStreak++;
      if (state.blitzStreak > state.blitzBestStreak) {
        state.blitzBestStreak = state.blitzStreak;
        SafeStore.setItem('blitzBestStreak', state.blitzBestStreak);
      }
      if (state.blitzBestSteps === 0 || state.steps < state.blitzBestSteps) {
        state.blitzBestSteps = state.steps;
        SafeStore.setItem('blitzBestSteps', state.blitzBestSteps);
      }
      stars = state.steps <= 13 ? 3 : (state.steps <= 17 ? 2 : 1);
      mastheadText = '极速围捕证 · STREAK ×' + state.blitzStreak;
      caseTag = 'blitz' + state.blitzStreak;
      titleText = '极速连胜 ×' + state.blitzStreak + '！';
      resStat2K.textContent = '历史最少';
      bestValText = state.blitzBestSteps + ' 步';
      primaryLabel = '30秒下一盘';
      secondaryLabel = '重置连胜重来';
      rankLinePlain = '剩余 ' + state.blitzTimeLeft.toFixed(1) + 's · 最高连胜 ' + state.blitzBestStreak + ' 盘';
      rankLineHtml = rankLinePlain;
    }

    var newlyUnlocked = evaluateAchievements(stars);
    if (newlyUnlocked.length > 0) {
      Audio.playBaitBonus();
    }

    if (resultCard) resultCard.classList.remove('is-lose');
    if (resMastheadText) resMastheadText.textContent = mastheadText;
    resStamp.textContent = '已老实!';
    resStamp.classList.remove('is-lose');
    resTitle.textContent = titleText;
    resQuote.textContent = '“' + winQuote + '”';
    resStars.innerHTML = renderStarSvgs(stars);
    resSteps.textContent = state.steps + ' 步';
    resStat2V.textContent = bestValText;
    btnResultPrimary.textContent = primaryLabel;
    btnResultRetry.textContent = secondaryLabel;
    if (resRankLine) {
      resRankLine.innerHTML = rankLineHtml;
      resRankLine.classList.toggle('hidden', !rankLineHtml);
    }

    var badgeTexts = populateHonorBadges(true, stars, newlyUnlocked) || [];
    state.lastResultMeta = {
      isWin: true,
      reason: 'win',
      stars: stars,
      masthead: mastheadText,
      stamp: '已老实!',
      title: titleText,
      quote: winQuote,
      steps: state.steps,
      stat2K: resStat2K.textContent,
      stat2V: bestValText,
      rankLine: rankLinePlain,
      badges: badgeTexts,
      caseTag: caseTag,
      isCampaignClear: isCampaignClear
    };

    rebuildDynamicMasks();
    renderResultPortrait(true);
    renderResultMinimap();

    setBubble(Data.BROADCAST_QUIPS.win.quip, 0);
    updateHUD();
    renderLevelPicker();
    renderAchievements();

    setTimeout(function () {
      if (state.screen === 'won' && state.roundId === winRoundId) {
        floaters.clear();
        clearBoardToast();
        overlayResult.classList.remove('hidden');
        state.resultShownAt = Date.now();
        setTimeout(function () {
          if (state.screen === 'won' && state.roundId === winRoundId && !overlayResult.classList.contains('hidden')) {
            Audio.playCertStamp(true);
            triggerHaptic(14, false);
          }
        }, 90);
      }
    }, 380);
  }

  function handleLoss(reason) {
    if (state.screen !== 'playing') return;
    state.screen = 'lost';
    state.mood = 'ESCAPED';
    state.anim.active = false;
    state.anim.onDone = null;
    state.queuedCell = null;
    state.autoSweep.active = false;
    state.autoSweep.pending = false;
    state.doubleSealArmed = false;
    state.doubleSealPending = 0;
    state.baitFlashUntil = 0;
    state.touchAim.active = false;
    var loseRoundId = state.roundId;

    floaters.clear();
    clearBoardToast();

    Audio.playLose();
    hitStop.trigger(48, 0.12);
    camera.add(0.45);
    flasher.trigger('#ff2e63', 0.24);
    triggerHaptic([35, 30, 35], true);

    // Comic escape smoke puff + crimson shockwave during 300ms dramatic freeze-frame!
    var lp = cellToPixel(state.pos.r, state.pos.c);
    particles.burst(lp.x, lp.y, 14, ['#ffffff', '#e2e8f0', '#cbd5e1', '#fb7185'], {
      minSpeed: 55, maxSpeed: 175, size: 6.2, maxLife: 0.65, gravity: 80, biasY: -40
    });
    ripples.spawn(lp.x, lp.y, metrics.hexR * 0.5, metrics.hexR * 3.4, '#fb7185', 0.45);

    var loseQuote = reason === 'timeout' ? Data.EVENT_QUIPS.timeoutLoss : pickMoodQuip('ESCAPED');
    var skinTitles = getSkinResultTitles();

    var stat2Label = '历史最佳';
    var stat2Value = '--';
    var secondaryLabel = '切30秒极速';
    var mastheadText = '早八在逃通缉令 · WANTED';
    var caseTag = 'wanted';
    if (state.mode === 'blitz') {
      var prevStreak = state.blitzStreak;
      state.blitzStreak = 0;
      stat2Label = '本轮连胜';
      stat2Value = prevStreak + ' 连胜';
      secondaryLabel = '切5关围剿';
      mastheadText = reason === 'timeout' ? '30秒超时警报 · WANTED' : '极速在逃通缉令 · WANTED';
      caseTag = 'blitz-wanted';
    } else if (state.mode === 'daily') {
      var dInfo = state.dailyInfo || AI.getDailySeedInfo();
      var todayB = (state.dailyRecord.todayDate === dInfo.dateKey && state.dailyRecord.todayBest > 0)
        ? (state.dailyRecord.todayBest + ' 步') : '未破关';
      stat2Label = '今日最少';
      stat2Value = todayB;
      secondaryLabel = '切5关围剿';
      mastheadText = '每日通缉令 · ' + dInfo.code;
      caseTag = dInfo.code.toLowerCase() + '-wanted';
    } else {
      var best = getCampaignBest(state.levelIndex);
      stat2Label = '本关最少';
      stat2Value = best > 0 ? (best + ' 步') : '未通关';
      secondaryLabel = '切每日同题';
      mastheadText = '在逃通缉令 · CASE #0' + (state.levelIndex + 1);
      caseTag = 'lvl' + (state.levelIndex + 1) + '-wanted';
    }

    var stampTxt = reason === 'timeout' ? '30秒超时!' : '在逃通缉!';
    var titleTxt = reason === 'timeout' ? skinTitles.loseTimeout : skinTitles.loseEscape;

    if (resultCard) resultCard.classList.add('is-lose');
    if (resMastheadText) resMastheadText.textContent = mastheadText;
    resStamp.textContent = stampTxt;
    resStamp.classList.add('is-lose');
    resTitle.textContent = titleTxt;
    resQuote.textContent = '“' + loseQuote + '”';
    resStars.innerHTML = renderStarSvgs(0);
    resSteps.textContent = state.steps + ' 步';
    resStat2K.textContent = stat2Label;
    resStat2V.textContent = stat2Value;
    btnResultPrimary.textContent = '0.1秒马上反杀！';
    btnResultRetry.textContent = secondaryLabel;
    if (resRankLine) {
      resRankLine.innerHTML = '';
      resRankLine.classList.add('hidden');
    }

    var loseBadges = populateHonorBadges(false, 0, []) || [];
    state.lastResultMeta = {
      isWin: false,
      reason: reason,
      stars: 0,
      masthead: mastheadText,
      stamp: stampTxt,
      title: titleTxt,
      quote: loseQuote,
      steps: state.steps,
      stat2K: stat2Label,
      stat2V: stat2Value,
      rankLine: '',
      badges: loseBadges,
      caseTag: caseTag,
      isCampaignClear: false
    };

    renderResultPortrait(false);
    renderResultMinimap();

    setBubble(Data.BROADCAST_QUIPS.lose.quip, 0);
    updateHUD();

    setTimeout(function () {
      if (state.screen === 'lost' && state.roundId === loseRoundId) {
        floaters.clear();
        clearBoardToast();
        overlayResult.classList.remove('hidden');
        state.resultShownAt = Date.now();
        setTimeout(function () {
          if (state.screen === 'lost' && state.roundId === loseRoundId && !overlayResult.classList.contains('hidden')) {
            Audio.playCertStamp(false);
            triggerHaptic(14, false);
          }
        }, 90);
      }
    }, 300);
  }

  // =========================================================================
  // HUD & Settings UI Sync
  // =========================================================================
  function updateHUD() {
    var totalStars = getTotalCampaignStars();
    if (topStarsVal) topStarsVal.textContent = totalStars + '/15';
    if (modalStarsText) modalStarsText.textContent = totalStars + ' / 15';
    if (modalAchCount) modalAchCount.textContent = '已解锁 ' + countUnlockedAchievements() + ' / ' + Data.ACHIEVEMENTS.length;

    if (startDailyLabel) {
      var di = state.dailyInfo || AI.getDailySeedInfo();
      var doneToday = (state.dailyRecord.todayDate === di.dateKey && state.dailyRecord.todayBest > 0);
      startDailyLabel.textContent = doneToday ? ('今日已破 ' + di.shortLabel) : ('每日 ' + di.shortLabel);
      if (dailyCalIcon) dailyCalIcon.classList.toggle('hidden', doneToday);
      if (dailyDoneIcon) dailyDoneIcon.classList.toggle('hidden', !doneToday);
    }

    if (state.mode === 'campaign') {
      var lvl = Data.CAMPAIGN_LEVELS[state.levelIndex];
      hudModeLabel.innerHTML = '5关围剿 · ' + STAR_SVG_XXS + totalStars + '/15';
      hudLevelVal.textContent = '第' + lvl.id + '关 / 5';
      hudExtraChip.classList.remove('urgent', 'bonus-flash', 'par-3star', 'par-2star', 'par-1star');
      var b = getCampaignBest(state.levelIndex);
      hudExtraLabel.textContent = b > 0 ? ('最佳 ' + b + '步 · 目标') : '实时星级线';
      if (state.steps <= lvl.parSteps) {
        hudExtraVal.textContent = '★★★ ≤' + lvl.parSteps;
        hudExtraChip.classList.add('par-3star');
      } else if (state.steps <= lvl.parSteps + 4) {
        hudExtraVal.textContent = '★★ ≤' + (lvl.parSteps + 4);
        hudExtraChip.classList.add('par-2star');
      } else {
        hudExtraVal.textContent = '★ 稳健拿下';
        hudExtraChip.classList.add('par-1star');
      }
      if (desktopParText) {
        desktopParText.innerHTML =
          STAR_SVG_XXS + STAR_SVG_XXS + STAR_SVG_XXS + ' ≤' + lvl.parSteps + '步 · ' +
          STAR_SVG_XXS + STAR_SVG_XXS + ' ≤' + (lvl.parSteps + 4) + '步 · 假校门(F) 诱撞弹退 · 双封(Q) 连拍';
      }
    } else if (state.mode === 'daily') {
      var dInfo = state.dailyInfo || AI.getDailySeedInfo();
      var rec = state.dailyRecord;
      hudModeLabel.textContent = '每日同题 · 连签' + (rec.streak || 0) + '天';
      hudLevelVal.textContent = dInfo.code;
      hudExtraChip.classList.remove('urgent', 'bonus-flash', 'par-3star', 'par-2star', 'par-1star');
      var tb = (rec.todayDate === dInfo.dateKey && rec.todayBest > 0) ? rec.todayBest : 0;
      hudExtraLabel.textContent = tb > 0 ? ('今日最佳 ' + tb + '步') : '今日星级线';
      if (state.steps <= state.dailyPar) {
        hudExtraVal.textContent = '★★★ ≤' + state.dailyPar;
        hudExtraChip.classList.add('par-3star');
      } else if (state.steps <= state.dailyPar + 4) {
        hudExtraVal.textContent = '★★ ≤' + (state.dailyPar + 4);
        hudExtraChip.classList.add('par-2star');
      } else {
        hudExtraVal.textContent = '★ 稳健拿下';
        hudExtraChip.classList.add('par-1star');
      }
      if (desktopParText) {
        desktopParText.innerHTML = '今日同题 ' + dInfo.dateKey + ' · ' + STAR_SVG_XXS + STAR_SVG_XXS + STAR_SVG_XXS + ' ≤' + state.dailyPar + '步 · 假校门(F) 诱撞弹退';
      }
    } else {
      hudModeLabel.textContent = '30秒极速连胜';
      hudLevelVal.textContent = '连胜 ' + state.blitzStreak + ' 盘';
      hudExtraChip.classList.remove('par-3star', 'par-2star', 'par-1star');
      hudExtraLabel.textContent = '本盘倒计时';
      var tVal = Math.max(0, state.blitzTimeLeft).toFixed(1);
      hudExtraVal.textContent = tVal + 's';
      if (state.blitzTimeLeft <= 8 && state.screen === 'playing') {
        hudExtraChip.classList.add('urgent');
      } else {
        hudExtraChip.classList.remove('urgent');
      }
      if (hudExtraChip && (state.baitFlashUntil === 0 || state.clock >= state.baitFlashUntil)) {
        state.baitFlashUntil = 0;
        hudExtraChip.classList.remove('bonus-flash');
      }
      if (desktopParText) {
        desktopParText.textContent = '极速最高 ' + state.blitzBestStreak + ' 连胜 · 假校门(F)/陷阱诱捕 +3.0s & 双封 +1！';
      }
    }

    hudStepsVal.textContent = state.steps + ' 步';

    // Exact Honest Steps-to-Gate Display (border cell = 0 steps away, 1 step before border = "1步"!)
    if (hudDistBadge) {
      if (state.sealed || state.screen === 'won') {
        hudDistBadge.textContent = '校门已封死';
        hudDistBadge.className = 'dist-badge is-sealed';
      } else if (AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE)) {
        hudDistBadge.textContent = '已踏校门线!';
        hudDistBadge.className = 'dist-badge is-danger';
      } else {
        var stepsToGate = isFinite(state.distToEdge) ? Math.max(1, Math.round(state.distToEdge - 1)) : -1;
        hudDistBadge.textContent = '距校门: ' + (stepsToGate > 0 ? (stepsToGate + '步') : '--');
        hudDistBadge.className = state.distToEdge <= 2 ? 'dist-badge is-danger' : 'dist-badge';
      }
    }
    if (hudExitsBadge) {
      if (state.sealed || state.screen === 'won') {
        hudExitsBadge.textContent = '可达出口: 0';
        hudExitsBadge.className = 'exits-badge is-sealed';
      } else {
        hudExitsBadge.textContent = '可达出口: ' + state.reachableExits;
        hudExitsBadge.className = (state.distToEdge <= 2 || state.reachableExits <= 2)
          ? 'exits-badge is-danger'
          : 'exits-badge';
      }
    }

    // Auto-capture triggers instantaneously at reachableExits === 0 (0 extra steps), so hide manual sweep button!
    if (btnAutoSweep) {
      btnAutoSweep.classList.add('hidden');
    }
    if (btnDecoy) {
      var decoyAvail = state.decoyLeft > 0 && !state.sealed && state.screen === 'playing' && state.doubleSealPending === 0;
      var decoyArmNow = state.decoyArmed && decoyAvail;
      btnDecoy.classList.toggle('is-armed', decoyArmNow);
      btnDecoy.classList.toggle('is-used', state.decoyLeft <= 0);
      btnDecoy.disabled = !(decoyAvail || decoyArmNow);
      if (decoyLabel) {
        if (decoyArmNow) decoyLabel.textContent = '立牌中';
        else if (state.decoyLeft > 0) decoyLabel.textContent = '假校门×' + state.decoyLeft;
        else decoyLabel.textContent = '已立牌';
      }
    }
    if (btnDoubleSeal) {
      var dsReady = state.tacticalEnergy >= 2 && !state.sealed && state.screen === 'playing' && state.doubleSealPending === 0;
      var dsArmed = state.doubleSealArmed && dsReady;
      var dsHalf = state.doubleSealPending > 0 && state.screen === 'playing';
      btnDoubleSeal.classList.toggle('is-ready', dsReady && !dsArmed);
      btnDoubleSeal.classList.toggle('is-armed', dsArmed);
      btnDoubleSeal.classList.toggle('is-half', dsHalf);
      btnDoubleSeal.classList.toggle('energy-0', state.tacticalEnergy === 0 && !dsHalf);
      btnDoubleSeal.classList.toggle('energy-1', state.tacticalEnergy === 1 && !dsHalf);
      btnDoubleSeal.disabled = !(dsReady || dsArmed);
      if (doubleSealLabel) {
        if (dsHalf) doubleSealLabel.textContent = '再拍1块';
        else if (dsArmed) doubleSealLabel.textContent = '双封中';
        else if (dsReady) doubleSealLabel.textContent = '双封就绪';
        else doubleSealLabel.textContent = '双封';
      }
      if (doubleSealPips) {
        var pips = doubleSealPips.querySelectorAll('.pip');
        for (var pi = 0; pi < pips.length; pi++) {
          var fillPip = dsHalf ? (pi === 0) : (pi < state.tacticalEnergy);
          pips[pi].classList.toggle('filled', fillPip);
        }
      }
    }
    if (boardWrap) {
      boardWrap.classList.toggle('is-double-seal', state.screen === 'playing' && (state.doubleSealArmed || state.doubleSealPending > 0));
      boardWrap.classList.toggle('is-decoy-armed', state.screen === 'playing' && state.decoyArmed && state.decoyLeft > 0);
    }

    // Undo button state + Urgent Border Rescue Pulse
    if (btnUndo) {
      var escapeInProgress = (state.anim.active && state.anim.kind === 'escape');
      var canUndo = (state.screen === 'playing' && !state.autoSweep.active && !escapeInProgress && state.undoLeft > 0 && state.undoStack.length > 0);
      var rescueNow = isBorderRescuePause();
      if (btnUndoLabel) {
        if (rescueNow) btnUndoLabel.textContent = '快撤回!';
        else btnUndoLabel.textContent = state.undoLeft > 0 ? ('撤回×' + state.undoLeft) : '已用完';
      }
      btnUndo.disabled = !canUndo;
      btnUndo.classList.toggle('disabled', !canUndo);
      btnUndo.classList.toggle('is-rescue-urgent', rescueNow);
    }

    // Mood & tactical banner (distinct broadcast on win/loss -> ZERO duplication with Result Card!)
    var mMeta = Data.MOOD_META[state.mood] || Data.MOOD_META.CHILL;
    aiBanner.className = 'ai-banner mood-' + state.mood;

    if (state.screen === 'won') {
      aiMoodTag.textContent = Data.BROADCAST_QUIPS.win.tag;
      aiBanner.classList.add('sealed-alert');
      aiBannerText.textContent = Data.BROADCAST_QUIPS.win.tip;
    } else if (state.screen === 'lost') {
      aiMoodTag.textContent = Data.BROADCAST_QUIPS.lose.tag;
      aiBanner.classList.add('danger-alert');
      aiBannerText.textContent = Data.BROADCAST_QUIPS.lose.tip;
    } else {
      aiMoodTag.textContent = mMeta.label;
      if (state.doubleSealPending > 0 && state.sealed) {
        aiBanner.classList.add('sealed-alert');
        aiBannerText.textContent = '双封1/2已封死！再拍1块或点【一键收网】拿下！';
      } else if (state.doubleSealPending > 0) {
        aiBanner.classList.add('sealed-alert');
        aiBannerText.textContent = Data.EVENT_QUIPS.doubleSealHalf;
      } else if (state.doubleSealArmed) {
        aiBanner.classList.add('sealed-alert');
        aiBannerText.textContent = '宿管双封已备！点任意空位连拍2块路障！';
      } else if (state.decoyArmed) {
        aiBanner.classList.add('sealed-alert');
        aiBannerText.textContent = Data.EVENT_QUIPS.decoyArmed;
      } else if (state.sealed) {
        aiBanner.classList.add('sealed-alert');
        aiBannerText.textContent = Data.EVENT_QUIPS.sealedAlert;
      } else if (AI.isBorderCell(state.pos.r, state.pos.c, BOARD_SIZE)) {
        aiBanner.classList.add('danger-alert');
        if (isBorderRescuePause()) {
          aiBannerText.textContent = '已踏校门线！防误触暂停，点【快撤回!】救场！';
        } else if (state.frozenTurns > 0) {
          aiBannerText.textContent = '主角冻结在校门线上！趁现在抢先封堵！';
        } else {
          aiBannerText.textContent = Data.EVENT_QUIPS.edgeDangerNoUndo;
        }
      } else if (state.distToEdge <= 2) {
        aiBanner.classList.add('danger-alert');
        aiBannerText.textContent = '危险！只差 1 步踏上边界，快封箭头出口！';
      } else if (state.tacticalEnergy >= 2) {
        aiBannerText.textContent = Data.EVENT_QUIPS.doubleSealReady;
      } else if (state.mode === 'campaign' && state.levelIndex === 0 && state.steps === 0 && !state.clearedLevels[0]) {
        aiBannerText.textContent = '第1步：先卡外围出口，别贴脸追！点金框外围卡口';
      } else if (state.mode === 'campaign') {
        aiBannerText.textContent = Data.CAMPAIGN_LEVELS[state.levelIndex].tip;
      } else if (state.mode === 'daily') {
        aiBannerText.textContent = '今日全员同图标杆 ≤' + state.dailyPar + '步，截断/诱捕充能双封！';
      } else {
        aiBannerText.textContent = '极速最高' + state.blitzBestStreak + '连胜，诱踩陷阱 +3s 且双封+1！';
      }
    }

    // Active mode & skin buttons
    if (btnModeCampaign) btnModeCampaign.classList.toggle('active', state.mode === 'campaign');
    if (btnModeDaily) btnModeDaily.classList.toggle('active', state.mode === 'daily');
    if (btnModeBlitz) btnModeBlitz.classList.toggle('active', state.mode === 'blitz');

    for (var i = 0; i < skinButtons.length; i++) {
      var sb = skinButtons[i];
      sb.classList.toggle('active', sb.getAttribute('data-skin') === state.skin);
    }

    btnMute.classList.toggle('muted', state.muted);
    optMute.textContent = state.muted ? '静音' : '开启';
    optMute.classList.toggle('on', !state.muted);
    if (optBgm) {
      optBgm.textContent = state.bgmMuted ? '关闭' : '开启';
      optBgm.classList.toggle('on', !state.bgmMuted);
    }
    optShake.textContent = state.reduceShake ? '已开启' : '关闭';
    optShake.classList.toggle('on', state.reduceShake);
    optFlash.textContent = state.reduceFlash ? '已开启' : '关闭';
    optFlash.classList.toggle('on', state.reduceFlash);
    if (appShell) {
      appShell.classList.toggle('reduce-flash', state.reduceFlash);
      appShell.classList.toggle('reduce-shake', state.reduceShake);
    }
  }

  function renderLevelPicker() {
    if (!levelPicker) return;
    levelPicker.innerHTML = '';
    for (var i = 0; i < Data.CAMPAIGN_LEVELS.length; i++) {
      (function (idx) {
        var lvl = Data.CAMPAIGN_LEVELS[idx];
        var best = getCampaignBest(idx);
        var stars = calcCampaignStars(idx, best);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lvl-pick-btn';
        if (state.mode === 'campaign' && state.levelIndex === idx) btn.classList.add('active');
        if (best > 0) btn.classList.add('cleared');

        btn.innerHTML =
          '<span>第' + (idx + 1) + '关</span>' +
          '<span class="lvl-stars-row">' + renderStarSvgs(stars, 'lvl-star-svg') + '</span>' +
          '<span class="lvl-steps-sub">' + (best > 0 ? (best + '步') : ('≤' + lvl.parSteps)) + '</span>';

        btn.addEventListener('click', function () {
          hasUserGesture = true;
          Audio.init();
          Audio.playUI();
          state.mode = 'campaign';
          state.levelIndex = idx;
          closeSettingsModal();
          initBoard();
        });
        levelPicker.appendChild(btn);
      })(i);
    }
  }

  function renderAchievements() {
    if (!achievementGrid) return;
    achievementGrid.innerHTML = '';
    for (var i = 0; i < Data.ACHIEVEMENTS.length; i++) {
      var a = Data.ACHIEVEMENTS[i];
      var ok = !!state.achData.unlocked[a.id];
      var card = document.createElement('div');
      card.className = 'ach-card' + (ok ? (' unlocked tone-' + a.tone) : '');
      var iconSvg = ok
        ? '<svg class="svg-icon svg-xs" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2.5l3.5 7.2 7.9 1.1-5.7 5.5 1.4 7.8L14 20.4l-7.1 3.7 1.4-7.8-5.7-5.5 7.9-1.1z" fill="#ffd60a" stroke="#1b1b2f" stroke-width="2.4" stroke-linejoin="round"/></svg>'
        : '<svg class="svg-icon svg-xs" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="#cbd5e1" stroke="#475569" stroke-width="2"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" fill="none" stroke="#475569" stroke-width="2" stroke-linecap="round"/></svg>';
      card.innerHTML = iconSvg + '<span class="ach-title">' + a.title + '</span><span class="ach-desc">' + a.desc + '</span>';
      achievementGrid.appendChild(card);
    }
    if (modalAchCount) {
      modalAchCount.textContent = '已解锁 ' + countUnlockedAchievements() + ' / ' + Data.ACHIEVEMENTS.length;
    }
  }

  function updateModalScrollFade() {
    if (!modalScrollWrap || !modalBody) return;
    var atEnd = (modalBody.scrollTop + modalBody.clientHeight >= modalBody.scrollHeight - 8);
    modalScrollWrap.classList.toggle('is-scroll-end', atEnd);
  }

  // =========================================================================
  // Pure-Offline High-Res Pop-Comic Poster PNG Preview Export
  // =========================================================================
  function renderPosterCanvas() {
    var meta = state.lastResultMeta;
    if (!meta) return null;
    var pw = 750;
    var ph = 1000;
    var pCanvas = document.createElement('canvas');
    pCanvas.width = pw;
    pCanvas.height = ph;
    var pctx = pCanvas.getContext('2d');
    var isWin = meta.isWin;

    // 1. Cream comic paper + Ben-Day halftone dots
    pctx.fillStyle = '#fffef7';
    pctx.fillRect(0, 0, pw, ph);
    pctx.fillStyle = 'rgba(27, 27, 47, 0.055)';
    pctx.beginPath();
    for (var gx = 16; gx < pw; gx += 26) {
      for (var gy = 16; gy < ph; gy += 26) {
        pctx.moveTo(gx + 2, gy);
        pctx.arc(gx, gy, 2, 0, Math.PI * 2);
      }
    }
    pctx.fill();

    // 2. Top & bottom diagonal hazard tape
    function drawTape(y0) {
      pctx.save();
      pctx.beginPath();
      pctx.rect(0, y0, pw, 24);
      pctx.clip();
      pctx.fillStyle = '#1b1b2f';
      pctx.fillRect(0, y0, pw, 24);
      pctx.fillStyle = isWin ? '#4ade80' : '#fb7185';
      for (var tx = -40; tx < pw + 40; tx += 42) {
        pctx.beginPath();
        pctx.moveTo(tx, y0 + 24);
        pctx.lineTo(tx + 20, y0 + 24);
        pctx.lineTo(tx + 38, y0);
        pctx.lineTo(tx + 18, y0);
        pctx.closePath();
        pctx.fill();
      }
      pctx.restore();
      pctx.fillStyle = '#1b1b2f';
      pctx.fillRect(0, y0 === 0 ? 24 : y0 - 4, pw, 4);
    }
    drawTape(0);
    drawTape(ph - 24);

    // 3. Outer bold comic frame
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 6;
    pctx.strokeRect(22, 42, pw - 44, ph - 84);

    // 4. Masthead badge
    pctx.fillStyle = isWin ? '#dcfce7' : '#ffe4e6';
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 4;
    pctx.beginPath();
    pctx.roundRect ? pctx.roundRect(120, 66, 510, 48, 24) : pctx.rect(120, 66, 510, 48);
    pctx.fill();
    pctx.stroke();
    pctx.fillStyle = isWin ? '#14532d' : '#881337';
    pctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('《围住高雅企鹅》· ' + meta.masthead, pw * 0.5, 91);

    // 5. Left Sunburst Mugshot Box + Right High-Res 11x11 Enclosure Fingerprint
    var bx1 = 52, by1 = 142, bw1 = 278, bh1 = 292;
    pctx.fillStyle = '#1b1b2f';
    pctx.fillRect(bx1 + 8, by1 + 8, bw1, bh1);
    pctx.fillStyle = isWin ? '#fef9c3' : '#ffe4e6';
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 5;
    pctx.fillRect(bx1, by1, bw1, bh1);
    pctx.strokeRect(bx1, by1, bw1, bh1);
    // Height lines
    pctx.strokeStyle = 'rgba(27, 27, 47, 0.12)';
    pctx.lineWidth = 2;
    for (var hy = by1 + 32; hy < by1 + bh1; hy += 32) {
      pctx.beginPath();
      pctx.moveTo(bx1 + 6, hy);
      pctx.lineTo(bx1 + bw1 - 6, hy);
      pctx.stroke();
    }
    var pBeat = { beatIdx: 0, beatPhase: 0.25, kickPulse: 0.2, offbeatPulse: 0.2, barPhase: isWin ? 0.15 : 0.4, isBar4Fill: false, fillProgress: 0, bar1Crash: 0 };
    drawCharacter(bx1 + bw1 * 0.5, by1 + (state.skin === 'hajimi' ? 196 : 166), 88, state.clock, pBeat, pctx);

    // Angled Rubber Stamp at bottom-center of mugshot
    pctx.save();
    pctx.translate(bx1 + bw1 * 0.5, by1 + bh1 - 12);
    pctx.rotate(-0.08);
    pctx.fillStyle = '#1b1b2f';
    pctx.fillRect(-84, -22, 174, 48);
    pctx.fillStyle = isWin ? '#86efac' : '#fda4af';
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 4;
    pctx.fillRect(-88, -26, 174, 48);
    pctx.strokeRect(-88, -26, 174, 48);
    pctx.fillStyle = isWin ? '#14532d' : '#881337';
    pctx.font = '900 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText(meta.stamp, -1, 0);
    pctx.restore();

    // Right 11x11 Enclosure Fingerprint Box
    var bx2 = 354, by2 = 142, bw2 = 344, bh2 = 292;
    pctx.fillStyle = '#1b1b2f';
    pctx.fillRect(bx2 + 8, by2 + 8, bw2, bh2);
    pctx.fillStyle = '#fffdf2';
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 5;
    pctx.fillRect(bx2, by2, bw2, bh2);
    pctx.strokeRect(bx2, by2, bw2, bh2);

    var mr = Math.min((bw2 - 36) / (11.5 * SQRT3), (bh2 - 58) / 17.2);
    var mHexW = SQRT3 * mr;
    var mRowS = 1.5 * mr;
    var mox = bx2 + (bw2 - 11.5 * mHexW) * 0.5 + mHexW * 0.5;
    var moy = by2 + 18 + ((bh2 - 48) - (10 * mRowS + 2 * mr)) * 0.5 + mr;
    for (var rr = 0; rr < BOARD_SIZE; rr++) {
      var roff = (rr & 1) === 1 ? mHexW * 0.5 : 0;
      var rcy = moy + rr * mRowS;
      for (var cc = 0; cc < BOARD_SIZE; cc++) {
        var rcx = mox + cc * mHexW + roff;
        var rIdx = rr * BOARD_SIZE + cc;
        var rWall = state.grid[rr][cc] === Data.CELL_WALL;
        traceHexOn(pctx, rcx, rcy, mr * 0.89);
        if (rWall) {
          if (isWin && sealedWallMask[rIdx]) pctx.fillStyle = '#10b981';
          else pctx.fillStyle = (state.wallOwners && state.wallOwners[rr] && state.wallOwners[rr][cc] === 2) ? '#0ea5e9' : '#334155';
        }
        else if (isWin && sealedIslandMask[rIdx]) pctx.fillStyle = '#a7f3d0';
        else pctx.fillStyle = AI.isBorderCell(rr, cc, BOARD_SIZE) ? '#fde68a' : '#d8ffb8';
        pctx.fill();
        pctx.strokeStyle = 'rgba(27, 27, 47, 0.25)';
        pctx.lineWidth = 1.2;
        pctx.stroke();
      }
    }
    var mpx = mox + state.pos.c * mHexW + ((state.pos.r & 1) === 1 ? mHexW * 0.5 : 0);
    var mpy = moy + state.pos.r * mRowS;
    pctx.fillStyle = isWin ? '#ff2e93' : '#dc2626';
    pctx.strokeStyle = '#ffffff';
    pctx.lineWidth = 4;
    pctx.beginPath();
    pctx.arc(mpx, mpy, Math.max(9, mr * 1.05), 0, Math.PI * 2);
    pctx.fill();
    pctx.stroke();
    pctx.fillStyle = '#475569';
    pctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('11×11 终局包围指纹', bx2 + bw2 * 0.5, by2 + bh2 - 18);

    // 6. Title & 3 Vector Stars
    pctx.fillStyle = '#1b1b2f';
    pctx.font = '900 40px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText(meta.title, pw * 0.5, 488);

    for (var si = 0; si < 3; si++) {
      var stX = pw * 0.5 + (si - 1) * 66;
      var stY = 550;
      pctx.save();
      pctx.translate(stX, stY);
      pctx.beginPath();
      for (var sk = 0; sk < 10; sk++) {
        var sr = (sk % 2 === 0) ? 24 : 11;
        var sa = (sk * Math.PI) / 5 - Math.PI * 0.5;
        if (sk === 0) pctx.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
        else pctx.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
      }
      pctx.closePath();
      pctx.fillStyle = si < meta.stars ? '#ffd60a' : '#e2e8f0';
      pctx.strokeStyle = '#1b1b2f';
      pctx.lineWidth = 4;
      pctx.fill();
      pctx.stroke();
      pctx.restore();
    }

    // 7. Honor badges row
    if (meta.badges && meta.badges.length > 0) {
      var bText = meta.badges.join('  ·  ');
      pctx.fillStyle = '#fef08a';
      pctx.strokeStyle = '#1b1b2f';
      pctx.lineWidth = 3;
      pctx.fillRect(90, 594, pw - 180, 44);
      pctx.strokeRect(90, 594, pw - 180, 44);
      pctx.fillStyle = '#1b1b2f';
      pctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(bText, pw * 0.5, 617);
    }

    // 8. Dashed Quote Box
    pctx.save();
    pctx.fillStyle = '#fff9db';
    pctx.strokeStyle = '#1b1b2f';
    pctx.lineWidth = 4;
    pctx.setLineDash([10, 7]);
    pctx.fillRect(52, 658, pw - 104, 78);
    pctx.strokeRect(52, 658, pw - 104, 78);
    pctx.restore();
    pctx.fillStyle = '#1b1b2f';
    pctx.font = '900 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('“' + meta.quote + '”', pw * 0.5, 698);

    // 9. 3-Column Stats Strip
    var sBoxes = [
      { k: '本局步数', v: meta.steps + ' 步' },
      { k: meta.stat2K, v: meta.stat2V },
      { k: '抓捕勋章', v: countUnlockedAchievements() + ' / ' + Data.ACHIEVEMENTS.length }
    ];
    for (var sbi = 0; sbi < 3; sbi++) {
      var sx = 52 + sbi * 222;
      pctx.fillStyle = '#f1f5f9';
      pctx.strokeStyle = '#1b1b2f';
      pctx.lineWidth = 4;
      pctx.fillRect(sx, 758, 202, 100);
      pctx.strokeRect(sx, 758, 202, 100);
      pctx.fillStyle = '#475569';
      pctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(sBoxes[sbi].k, sx + 101, 788);
      pctx.fillStyle = '#1b1b2f';
      pctx.font = '900 32px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(sBoxes[sbi].v, sx + 101, 830);
    }

    // 10. Footer
    if (meta.rankLine) {
      pctx.fillStyle = '#0f766e';
      pctx.font = '900 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(meta.rankLine, pw * 0.5, 892);
    }
    pctx.fillStyle = '#64748b';
    pctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('早八特刊 VOL.08 · 纯离线校园蜂窝策略围堵喜剧', pw * 0.5, 932);

    return pCanvas;
  }

  function openPosterModal() {
    var pCanvas = renderPosterCanvas();
    if (!pCanvas) return;
    var dataUrl = pCanvas.toDataURL('image/png');

    if (posterPreviewImg) posterPreviewImg.src = dataUrl;
    if (posterSaveTip) posterSaveTip.textContent = '长按上方图片保存至相册（电脑端右键另存为）';
    if (modalPoster) {
      state.lastFocusBeforeModal = document.activeElement;
      modalPoster.classList.remove('hidden');
      if (btnClosePoster) {
        try { btnClosePoster.focus({ preventScroll: true }); } catch (e) {}
      }
    }
  }

  function closePosterModal() {
    if (!modalPoster || modalPoster.classList.contains('hidden')) return;
    modalPoster.classList.add('hidden');
    lockBoardInput(350);
    syncLifecycle();
    if (state.lastFocusBeforeModal && typeof state.lastFocusBeforeModal.focus === 'function') {
      try { state.lastFocusBeforeModal.focus({ preventScroll: true }); } catch (e) {}
    }
    state.lastFocusBeforeModal = null;
  }

  // =========================================================================
  // Canvas Drawing — Sharpened Specials, Atlas Walls & Icon-Grade Sprites
  // =========================================================================
  function traceHex(cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx + HEX_COS[0] * r, cy + HEX_SIN[0] * r);
    for (var i = 1; i < 6; i++) {
      ctx.lineTo(cx + HEX_COS[i] * r, cy + HEX_SIN[i] * r);
    }
    ctx.closePath();
  }

  function drawSpecialIcon(sp, cx, cy, r, nowSec) {
    // 1. Walkable dashed trigger ring
    ctx.save();
    traceHex(cx, cy, r * 0.78);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = Math.max(1.7, r * 0.11);
    ctx.setLineDash([3.5, 2.5]);
    ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 14;
    ctx.stroke();
    ctx.restore();

    // 2. High-Contrast Sharpened Vector Icon
    var ir = r * 0.68;
    ctx.save();
    ctx.translate(cx, cy - r * 0.21);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (sp.type === 'freeze') {
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = Math.max(1.9, ir * 0.17);
      for (var a = 0; a < 2; a++) {
        ctx.beginPath();
        ctx.arc(0, ir * 0.24, ir * (0.27 + a * 0.25), Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
      }
      ctx.fillStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.arc(0, ir * 0.24, ir * 0.11, 0, Math.PI * 2);
      ctx.fill();
      // White-halo red X badge
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(3.4, ir * 0.30);
      ctx.beginPath();
      ctx.moveTo(-ir * 0.34, -ir * 0.32);
      ctx.lineTo(ir * 0.34, ir * 0.28);
      ctx.moveTo(ir * 0.34, -ir * 0.32);
      ctx.lineTo(-ir * 0.34, ir * 0.28);
      ctx.stroke();
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = Math.max(2.0, ir * 0.18);
      ctx.stroke();
    } else if (sp.type === 'slip') {
      // Deep cafeteria soup ladle with orange broth + motion shake lines!
      var wob = state.reduceFlash ? 0 : Math.sin(nowSec * 6.5 + sp.r) * 0.22;
      ctx.rotate(wob);
      // Motion wobble arcs (( ))
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = Math.max(1.3, ir * 0.11);
      ctx.beginPath();
      ctx.arc(-ir * 0.38, -ir * 0.04, ir * 0.22, Math.PI * 0.72, Math.PI * 1.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ir * 0.42, ir * 0.06, ir * 0.22, -Math.PI * 0.28, Math.PI * 0.28);
      ctx.stroke();
      // Ladle handle
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = Math.max(2.1, ir * 0.18);
      ctx.beginPath();
      ctx.moveTo(-ir * 0.34, -ir * 0.34);
      ctx.lineTo(ir * 0.10, ir * 0.10);
      ctx.stroke();
      // Deep scoop bowl + orange soup fill
      ctx.fillStyle = '#fffef7';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = Math.max(1.6, ir * 0.13);
      ctx.beginPath();
      ctx.arc(ir * 0.17, ir * 0.16, ir * 0.29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(ir * 0.17, ir * 0.19, ir * 0.19, 0, Math.PI * 2);
      ctx.fill();
      // Flying soup drop
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(-ir * 0.24, ir * 0.22, ir * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (sp.type === 'portal') {
      // Deep violet core + dual crescents + crisp white 4-point star
      ctx.fillStyle = '#4c1d95';
      ctx.beginPath();
      ctx.arc(0, 0, ir * 0.44, 0, Math.PI * 2);
      ctx.fill();

      var spin = state.reduceFlash ? 0 : nowSec * 3.4;
      ctx.rotate(spin);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = Math.max(1.9, ir * 0.16);
      ctx.beginPath();
      ctx.arc(0, 0, ir * 0.54, 0, Math.PI * 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, ir * 0.34, Math.PI * 0.8, Math.PI * 1.95);
      ctx.stroke();

      // White 4-point warp star
      var stR = ir * 0.24;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -stR);
      ctx.lineTo(stR * 0.32, -stR * 0.32);
      ctx.lineTo(stR, 0);
      ctx.lineTo(stR * 0.32, stR * 0.32);
      ctx.lineTo(0, stR);
      ctx.lineTo(-stR * 0.32, stR * 0.32);
      ctx.lineTo(-stR, 0);
      ctx.lineTo(-stR * 0.32, -stR * 0.32);
      ctx.closePath();
      ctx.fill();
    } else if (sp.type === 'decoy') {
      // Pop-Comic Yellow Cardboard Fake Campus Gate Signpost (EXIT ->)
      var swayD = state.reduceFlash ? 0 : Math.sin(nowSec * 5.2 + sp.c) * 0.08;
      ctx.rotate(swayD);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(2.2, ir * 0.20);
      ctx.beginPath();
      ctx.moveTo(0, ir * 0.05);
      ctx.lineTo(0, ir * 0.50);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = Math.max(1.8, ir * 0.14);
      ctx.beginPath();
      ctx.moveTo(-ir * 0.52, -ir * 0.36);
      ctx.lineTo(ir * 0.24, -ir * 0.36);
      ctx.lineTo(ir * 0.56, -ir * 0.06);
      ctx.lineTo(ir * 0.24, ir * 0.24);
      ctx.lineTo(-ir * 0.52, ir * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.8, ir * 0.15);
      ctx.beginPath();
      ctx.moveTo(-ir * 0.28, -ir * 0.06);
      ctx.lineTo(ir * 0.24, -ir * 0.06);
      ctx.moveTo(ir * 0.04, -ir * 0.22);
      ctx.lineTo(ir * 0.26, -ir * 0.06);
      ctx.lineTo(ir * 0.04, ir * 0.10);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Crisp 2-char label raised slightly inside lower rim (cy + r * 0.34)
    var meta = Data.SPECIAL_META[sp.type];
    if (meta && meta.shortLabel) {
      ctx.save();
      var lSize = Math.max(8, Math.round(r * 0.42));
      ctx.font = '900 ' + lSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(meta.shortLabel, cx, cy + r * 0.34);
      ctx.fillStyle = '#1b1b2f';
      ctx.fillText(meta.shortLabel, cx, cy + r * 0.34);
      ctx.restore();
    }

    // 4. Unmistakable passable/lure micro-cue badge ('可穿' on traps, '诱' on decoy)
    ctx.save();
    var isDecoy = sp.type === 'decoy';
    var cueText = isDecoy ? '诱' : '可穿';
    var cueFont = Math.max(6.8, Math.round(r * (isDecoy ? 0.38 : 0.30)));
    ctx.font = '900 ' + cueFont + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    var cueW = Math.max(isDecoy ? r * 0.56 : r * 0.92, ctx.measureText(cueText).width + 5);
    var cueH = cueFont + 4;
    var badgeX = cx + r * (isDecoy ? 0.46 : 0.40);
    var badgeY = cy - r * (isDecoy ? 0.66 : 0.62);
    ctx.fillStyle = isDecoy ? '#f59e0b' : '#ffffff';
    ctx.strokeStyle = isDecoy ? '#78350f' : (meta ? meta.border : '#1b1b2f');
    ctx.lineWidth = 1.4;
    roundRectPath(badgeX - cueW * 0.5, badgeY - cueH * 0.5, cueW, cueH, cueH * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isDecoy ? '#ffffff' : (meta ? meta.border : '#1b1b2f');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cueText, badgeX, badgeY + 0.5);
    ctx.restore();
  }

  function drawOutwardChevron(cx, cy, r, row, col, pulse) {
    var dx = 0;
    var dy = 0;
    if (row === 0) dy -= 1;
    if (row === BOARD_SIZE - 1) dy += 1;
    if (col === 0) dx -= 1;
    if (col === BOARD_SIZE - 1) dx += 1;
    var ang = Math.atan2(dy, dx);
    var shift = (pulse - 0.5) * r * 0.24;

    ctx.save();
    ctx.translate(cx + Math.cos(ang) * shift, cy + Math.sin(ang) * shift);
    ctx.rotate(ang);
    var sz = r * 0.36;
    ctx.beginPath();
    ctx.moveTo(-sz * 0.65, -sz * 0.85);
    ctx.lineTo(sz * 0.85, 0);
    ctx.lineTo(-sz * 0.65, sz * 0.85);
    ctx.lineTo(-sz * 0.2, 0);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#1b1b2f';
    ctx.lineWidth = Math.max(1.4, r * 0.09);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Ultra-fast 1-blit Barrier Atlas renderer (slots 0..3 = player solid ice blocks; slots 4..6 = preset dark rocks)
  function drawBarrierHex(cx, cy, r, stickerIdx, wallOwner, cellHash, placedAtMs, nowMs) {
    var slot = (wallOwner === 1)
      ? (4 + (Math.abs(cellHash || 0) % 3))
      : (stickerIdx % Data.BARRIER_STICKERS.length);
    var spx = atlasMeta.slotPx;
    var sl = atlasMeta.slotLogical;
    var dh = atlasMeta.drawHalf;

    // Hot path: settled barriers = 1 bare GPU drawImage (ZERO save/restore/text/path!)
    if (wallOwner === 1 || placedAtMs <= 0 || (nowMs - placedAtMs) >= 200) {
      ctx.drawImage(barrierAtlas, slot * spx, 0, spx, spx, cx - dh, cy - dh, sl, sl);
      return;
    }

    var elapsed = (nowMs - placedAtMs) / 200;
    var scaleX = 1;
    var scaleY = 1;
    var dropY = 0;

    if (state.reduceShake) {
      var ep = 1 - Math.pow(1 - elapsed, 3);
      scaleX = 1.12 - 0.12 * ep;
      scaleY = 1.12 - 0.12 * ep;
    } else if (elapsed < 0.38) {
      var p1 = elapsed / 0.38;
      var e1 = p1 * p1;
      scaleX = 1.38 - 0.34 * e1;
      scaleY = 1.42 - 0.52 * e1;
      dropY = -r * 0.42 * (1 - e1);
    } else {
      var p2 = (elapsed - 0.38) / 0.62;
      var eb = Juice.easeOutBack(p2);
      scaleX = 1.04 + (1 - 1.04) * eb;
      scaleY = 0.90 + (1 - 0.90) * eb;
    }

    ctx.save();
    ctx.translate(cx, cy + dropY);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(barrierAtlas, slot * spx, 0, spx, spx, -dh, -dh, sl, sl);
    ctx.restore();
  }

  // Full-Silhouette Die-Cut White Pop-Sticker Contour (wraps ears, sprouts, flippers, feet & tail!)
  function drawCharacterDieCutOutline(r, skin, mood, isSurrender, nowSec, beat) {
    var b = beat || { beatIdx: 0, beatPhase: 0, kickPulse: 0, offbeatPulse: 0 };
    var beatSign = (b.beatIdx % 2 === 0) ? 1 : -1;
    var mScale = state.reduceShake ? 0.35 : 1.0;

    function strokeParts(strokeStyle, lineW, tailExtraW) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineW;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (skin === 'penguin') {
        var footStep = beatSign * b.offbeatPulse * r * 0.13 * mScale;
        var armLift = (mood === 'PANIC') ? (-0.92 + b.kickPulse * 0.24 * mScale) : (isSurrender ? 0.5 : beatSign * (0.28 + b.offbeatPulse * 0.26) * mScale);
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, r * 0.49 + footStep, r * 0.25, r * 0.13, -0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.32, r * 0.49 - footStep, r * 0.25, r * 0.13, 0.15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.translate(-r * 0.58, -r * 0.04);
        ctx.rotate(-0.45 + armLift);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(r * 0.58, -r * 0.04);
        ctx.rotate(0.45 - armLift);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, -0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.ellipse(0, -r * 0.10, r * 0.70, r * 0.84, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (skin === 'suanniao') {
        var sFoot = beatSign * b.offbeatPulse * r * 0.10 * mScale;
        var flap = (b.offbeatPulse - 0.4) * (mood === 'PANIC' ? 0.95 : 0.65) * mScale;
        var sproutSway = Math.sin(nowSec * 8) * 0.18 * mScale;
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, r * 0.53 + sFoot, r * 0.19, r * 0.10, -0.1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.26, r * 0.53 - sFoot, r * 0.19, r * 0.10, 0.1, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.translate(-r * 0.66, 0);
        ctx.rotate(-0.3 + flap);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(r * 0.66, 0);
        ctx.rotate(0.3 - flap);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(0, -r * 0.82);
        ctx.rotate(sproutSway);
        ctx.beginPath();
        ctx.ellipse(-r * 0.21, -r * 0.18, r * 0.23, r * 0.12, -0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(r * 0.21, -r * 0.20, r * 0.23, r * 0.12, 0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.85, -r * 0.55, r * 0.88, r * 0.58, 0, r * 0.56);
        ctx.bezierCurveTo(-r * 0.88, r * 0.58, -r * 0.85, -r * 0.55, 0, -r * 0.88);
        ctx.closePath();
        ctx.stroke();
      } else {
        var neckSwing = beatSign * Math.sin(b.beatPhase * Math.PI) * r * (mood === 'PANIC' ? 0.24 : 0.20) * mScale;
        var tailWave = Math.sin(b.beatPhase * Math.PI * 2) * r * 0.22 * mScale;

        // Swishing tail contour
        ctx.save();
        ctx.lineWidth = tailExtraW;
        ctx.beginPath();
        ctx.moveTo(r * 0.36, r * 0.32);
        ctx.quadraticCurveTo(r * 0.90, r * 0.10 + tailWave, r * 0.72, -r * 0.25);
        ctx.stroke();
        ctx.restore();

        // Body
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, r * 0.52);
        ctx.quadraticCurveTo(-r * 0.42 + neckSwing * 0.5, -r * 0.05, -r * 0.38 + neckSwing, -r * 0.55);
        ctx.lineTo(r * 0.38 + neckSwing, -r * 0.55);
        ctx.quadraticCurveTo(r * 0.42 + neckSwing * 0.5, -r * 0.05, r * 0.44, r * 0.52);
        ctx.closePath();
        ctx.stroke();

        // Head + BOTH pointy ears!
        ctx.save();
        ctx.translate(neckSwing, -r * 0.62);
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.15);
        ctx.lineTo(-r * 0.48, -r * 0.58);
        ctx.lineTo(-r * 0.12, -r * 0.32);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.42, -r * 0.15);
        ctx.lineTo(r * 0.48, -r * 0.58);
        ctx.lineTo(r * 0.12, -r * 0.32);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.04, r * 0.53, r * 0.40, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function fillClosedInterior() {
      ctx.fillStyle = '#ffffff';
      if (skin === 'penguin') {
        var footStep = beatSign * b.offbeatPulse * r * 0.13 * mScale;
        var armLift = (mood === 'PANIC') ? (-0.92 + b.kickPulse * 0.24 * mScale) : (isSurrender ? 0.5 : beatSign * (0.28 + b.offbeatPulse * 0.26) * mScale);
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, r * 0.49 + footStep, r * 0.25, r * 0.13, -0.15, 0, Math.PI * 2);
        ctx.ellipse(r * 0.32, r * 0.49 - footStep, r * 0.25, r * 0.13, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(-r * 0.58, -r * 0.04);
        ctx.rotate(-0.45 + armLift);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.translate(r * 0.58, -r * 0.04);
        ctx.rotate(0.45 - armLift);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.10, r * 0.70, r * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (skin === 'suanniao') {
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.85, -r * 0.55, r * 0.88, r * 0.58, 0, r * 0.56);
        ctx.bezierCurveTo(-r * 0.88, r * 0.58, -r * 0.85, -r * 0.55, 0, -r * 0.88);
        ctx.closePath();
        ctx.fill();
      } else {
        var neckSwing = beatSign * Math.sin(b.beatPhase * Math.PI) * r * (mood === 'PANIC' ? 0.24 : 0.20) * mScale;
        ctx.beginPath();
        ctx.moveTo(-r * 0.44, r * 0.52);
        ctx.quadraticCurveTo(-r * 0.42 + neckSwing * 0.5, -r * 0.05, -r * 0.38 + neckSwing, -r * 0.55);
        ctx.lineTo(r * 0.38 + neckSwing, -r * 0.55);
        ctx.quadraticCurveTo(r * 0.42 + neckSwing * 0.5, -r * 0.05, r * 0.44, r * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.translate(neckSwing, -r * 0.62);
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.15);
        ctx.lineTo(-r * 0.48, -r * 0.58);
        ctx.lineTo(-r * 0.12, -r * 0.32);
        ctx.closePath();
        ctx.moveTo(r * 0.42, -r * 0.15);
        ctx.lineTo(r * 0.48, -r * 0.58);
        ctx.lineTo(r * 0.12, -r * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.04, r * 0.53, r * 0.40, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    strokeParts('rgba(27, 27, 47, 0.58)', Math.max(5.0, r * 0.32), Math.max(10.6, r * 0.58));
    strokeParts('#ffffff', Math.max(3.4, r * 0.21), Math.max(8.8, r * 0.47));
    fillClosedInterior();
    ctx.restore();
  }

  // Draw the 3 Upgraded Switchable Vector Animated Skins synced to Hardware Beat Clock!
  function drawCharacter(x, y, r, nowSec, beat, targetCtx) {
    var prevCtx = ctx;
    if (targetCtx) ctx = targetCtx;
    var skin = state.skin;
    var mood = state.mood;
    var isSurrender = (state.screen === 'won');
    var isEscaped = (state.screen === 'lost');
    var isFrozen = (state.frozenTurns > 0 && state.screen === 'playing');
    var b = beat || Audio.getBeatState();
    var beatSign = (b.beatIdx % 2 === 0) ? 1 : -1;
    var beatWave = Math.sin(b.beatPhase * Math.PI);
    var motionScale = state.reduceShake ? 0.35 : 1.0;

    var sway = 0;
    var bob = 0;
    var vibX = 0;
    var beatSquashX = 1;
    var beatSquashY = 1;

    if (isSurrender) {
      bob = r * 0.20;
      sway = Math.sin(b.barPhase * Math.PI * 2) * 0.06 * motionScale;
    } else if (isFrozen) {
      vibX = state.reduceShake ? 0 : Math.sin(nowSec * 36) * 1.4;
    } else if (mood === 'PANIC') {
      vibX = state.reduceShake ? 0 : Math.sin(nowSec * 42) * 2.0;
      bob = -beatWave * r * 0.22 * motionScale;
      sway = beatSign * (0.14 + b.kickPulse * 0.07) * motionScale;
      beatSquashX = 1 + b.kickPulse * 0.09 * motionScale;
      beatSquashY = 1 - b.kickPulse * 0.08 * motionScale;
    } else if (mood === 'COCKY') {
      bob = -beatWave * r * 0.20 * motionScale;
      sway = beatSign * (0.17 + b.offbeatPulse * 0.08) * motionScale;
      beatSquashX = 1 + b.kickPulse * 0.11 * motionScale;
      beatSquashY = 1 - b.kickPulse * 0.09 * motionScale;
    } else if (mood === 'SWEAT') {
      bob = -beatWave * r * 0.14 * motionScale;
      sway = beatSign * (0.12 + b.offbeatPulse * 0.04) * motionScale;
      beatSquashX = 1 + b.kickPulse * 0.06 * motionScale;
      beatSquashY = 1 - b.kickPulse * 0.05 * motionScale;
    } else {
      bob = -beatWave * r * 0.16 * motionScale;
      sway = beatSign * (0.15 + b.offbeatPulse * 0.07) * motionScale;
      beatSquashX = 1 + b.kickPulse * 0.10 * motionScale;
      beatSquashY = 1 - b.kickPulse * 0.08 * motionScale;
    }

    // Bar 4 Fill 8th-Note Pre-Drop Sway & Bar 1 Crash Squash-Pop Flourish!
    if (!isSurrender && !isFrozen) {
      if (b.isBar4Fill) {
        sway += Math.sin(b.barPhase * Math.PI * 16) * 0.065 * motionScale;
        bob -= Math.abs(Math.sin(b.barPhase * Math.PI * 8)) * r * 0.05 * motionScale;
      }
      if (b.bar1Crash > 0.12) {
        beatSquashX += b.bar1Crash * 0.08 * motionScale;
        beatSquashY -= b.bar1Crash * 0.07 * motionScale;
      }
    }

    // Beat floor pulse ring + Bar 4 Fill twin rhythm rings on main canvas
    if (!targetCtx && !isSurrender && !isFrozen && !state.reduceFlash) {
      if (b.isBar4Fill) {
        var fillAlpha = 0.26 + 0.26 * (1 - (b.fillProgress || 0));
        ctx.save();
        ctx.globalAlpha = fillAlpha;
        ctx.strokeStyle = mood === 'PANIC' ? '#f43f5e' : '#f59e0b';
        ctx.lineWidth = 2.1;
        var fExp = 0.72 + (b.fillProgress || 0) * 0.56;
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.48, r * fExp, r * fExp * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = fillAlpha * 0.58;
        var fExp2 = 0.56 + ((b.fillProgress || 0) * 0.85);
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.48, r * fExp2, r * fExp2 * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (state.screen === 'start' || mood === 'CHILL' || mood === 'COCKY') {
        var ringAlpha = b.kickPulse * 0.42;
        if (ringAlpha > 0.03) {
          ctx.save();
          ctx.globalAlpha = ringAlpha;
          ctx.strokeStyle = mood === 'COCKY' ? '#f43f5e' : '#00c2ff';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(x, y + r * 0.48, r * (0.76 + (1 - b.kickPulse) * 0.42), r * (0.32 + (1 - b.kickPulse) * 0.18), 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(27, 27, 47, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.52, r * 0.68 * beatSquashX, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x + vibX, y + bob);
    ctx.scale(state.squashX * beatSquashX, state.squashY * beatSquashY);
    ctx.rotate(sway);

    if (mood === 'PANIC' && !isSurrender && !isFrozen) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 46, 99, 0.22)';
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 1.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp vinyl die-cut white outline so protagonist pops off all hexes & barriers!
    if (!targetCtx) {
      drawCharacterDieCutOutline(r, skin, mood, isSurrender, nowSec, b);
    }

    if (skin === 'penguin') {
      drawPenguinSprite(r, mood, isSurrender, isEscaped, nowSec, b);
    } else if (skin === 'suanniao') {
      drawSuanniaoSprite(r, mood, isSurrender, isEscaped, nowSec, b);
    } else {
      drawHajimiSprite(r, mood, isSurrender, isEscaped, nowSec, b);
    }

    // Sweat drops in SWEAT or PANIC
    if ((mood === 'SWEAT' || mood === 'PANIC') && !isSurrender && !isEscaped) {
      var dropY = ((nowSec * 3.5) % 1) * r * 0.45;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r * 0.72, -r * 0.55 + dropY, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // White surrender flag when TRAPPED!
    if (isSurrender) {
      var wave = state.reduceShake ? 0 : Math.sin(nowSec * 12) * 0.2;
      ctx.save();
      ctx.translate(r * 0.62, -r * 0.2);
      ctx.rotate(wave);
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.55);
      ctx.lineTo(0, -r * 0.85);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.82);
      ctx.lineTo(r * 0.72, -r * 0.62);
      ctx.lineTo(0, -r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Shrink-Cage Panic Comic Sweat Drops (arcing blue beads when PANIC or sealed!)
    if (!isSurrender && !isEscaped && !isFrozen && (mood === 'PANIC' || (state.sealed && state.screen === 'playing'))) {
      var dropPhase = state.reduceFlash ? 0.35 : ((nowSec * 2.4) % 1);
      var dropAlpha = 1 - Math.abs(dropPhase * 2 - 1) * 0.45;
      ctx.save();
      ctx.globalAlpha = dropAlpha;
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 1.4;
      for (var sdi = -1; sdi <= 1; sdi += 2) {
        var dxSw = sdi * (r * 0.68 + dropPhase * r * 0.26);
        var dySw = -r * 0.62 - Math.sin(dropPhase * Math.PI) * r * 0.22 + dropPhase * r * 0.18;
        ctx.beginPath();
        ctx.moveTo(dxSw, dySw - r * 0.15);
        ctx.quadraticCurveTo(dxSw + r * 0.11, dySw + r * 0.05, dxSw, dySw + r * 0.11);
        ctx.quadraticCurveTo(dxSw - r * 0.11, dySw + r * 0.05, dxSw, dySw - r * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Frozen Wi-Fi spinner ring OR Fake-Gate Dizzy Orbiting Comic Stars
    if (isFrozen) {
      if (state.stunKind === 'decoy') {
        ctx.save();
        ctx.translate(0, -r * 0.92);
        var starSpin = state.reduceFlash ? 0 : nowSec * 5.2;
        for (var dsi = 0; dsi < 3; dsi++) {
          var sa = starSpin + dsi * (Math.PI * 2 / 3);
          var sx = Math.cos(sa) * r * 0.56;
          var sy = Math.sin(sa) * r * 0.19;
          var sr = r * 0.17;
          ctx.fillStyle = dsi === 0 ? '#fde047' : (dsi === 1 ? '#fb923c' : '#ffffff');
          ctx.strokeStyle = '#1b1b2f';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sr);
          ctx.lineTo(sx + sr * 0.34, sy - sr * 0.34);
          ctx.lineTo(sx + sr, sy);
          ctx.lineTo(sx + sr * 0.34, sy + sr * 0.34);
          ctx.lineTo(sx, sy + sr);
          ctx.lineTo(sx - sr * 0.34, sy + sr * 0.34);
          ctx.lineTo(sx - sr, sy);
          ctx.lineTo(sx - sr * 0.34, sy - sr * 0.34);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(0, -r * 0.2);
        ctx.rotate(state.reduceFlash ? 0 : nowSec * 6);
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, 0, Math.PI * 1.35);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
    ctx = prevCtx;
  }

  var lastAvatarDrawMs = 0;
  var lastAvatarSig = '';

  function drawMoodAvatar(beat, nowMs) {
    if (!moodAvatarCanvas || !moodAvatarCtx || state.screen === 'start') return;
    var sig = state.skin + '_' + state.mood + '_' + state.screen;
    if (sig === lastAvatarSig && (nowMs - lastAvatarDrawMs) < 33) return;
    lastAvatarDrawMs = nowMs;
    lastAvatarSig = sig;

    var w = moodAvatarCanvas.width;
    var h = moodAvatarCanvas.height;
    var actx = moodAvatarCtx;
    actx.save();
    actx.clearRect(0, 0, w, h);
    var r = Math.min(w, h) * 0.41;
    var yOff = state.skin === 'hajimi' ? h * 0.64 : h * 0.58;
    drawCharacter(w * 0.5, yOff, r, state.clock, beat, actx);
    actx.restore();
  }

  var lastDesktopHeroMs = 0;

  function drawDesktopHero(beat, nowMs) {
    if (!desktopHeroCanvas || !desktopHeroCtx || state.screen !== 'start') return;
    if (window.innerWidth < 720) return;
    if ((nowMs - lastDesktopHeroMs) < 33) return;
    lastDesktopHeroMs = nowMs;

    var w = desktopHeroCanvas.width;
    var h = desktopHeroCanvas.height;
    var hctx = desktopHeroCtx;
    hctx.save();
    hctx.clearRect(0, 0, w, h);
    var r = Math.min(w, h) * 0.38;
    var yOff = state.skin === 'hajimi' ? h * 0.68 : h * 0.59;
    drawCharacter(w * 0.5, yOff, r, state.clock, beat, hctx);
    hctx.restore();
  }

  // Icon.png-Grade Elegant Penguin Sprite (Emperor golden cheeks, satin tuxedo lapels, Wayfarer shades!)
  function drawPenguinSprite(r, mood, isSurrender, isEscaped, nowSec, beat) {
    var ink = '#1b1b2f';
    var lw = Math.max(2, r * 0.125);
    var b = beat || { beatIdx: 0, beatPhase: 0, kickPulse: 0, offbeatPulse: 0 };
    var beatSign = (b.beatIdx % 2 === 0) ? 1 : -1;
    var mScale = state.reduceShake ? 0.35 : 1.0;

    // 3-Toe Orange Webbed Feet tapping on beat
    var footStep = beatSign * b.offbeatPulse * r * 0.13 * mScale;
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, r * 0.49 + footStep, r * 0.25, r * 0.13, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * 0.32, r * 0.49 - footStep, r * 0.25, r * 0.13, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flapping Tuxedo Flippers with Crisp White Cuff Highlights!
    var armLift = (mood === 'PANIC') ? (-0.92 + b.kickPulse * 0.24 * mScale) : (isSurrender ? 0.5 : beatSign * (0.28 + b.offbeatPulse * 0.26) * mScale);
    ctx.fillStyle = '#1e293b';
    ctx.save();
    ctx.translate(-r * 0.58, -r * 0.04);
    ctx.rotate(-0.45 + armLift);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(-r * 0.10, r * 0.38);
    ctx.lineTo(r * 0.10, r * 0.34);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.translate(r * 0.58, -r * 0.04);
    ctx.rotate(0.45 - armLift);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.21, r * 0.43, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(-r * 0.10, r * 0.34);
    ctx.lineTo(r * 0.10, r * 0.38);
    ctx.stroke();
    ctx.restore();

    // Plump Tuxedo Body
    ctx.fillStyle = mood === 'PANIC' ? '#331c2c' : '#1e293b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.10, r * 0.69, r * 0.83, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Emperor Penguin Golden Cheek Patches (#fbbf24) matching icon.png!
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(-r * 0.48, -r * 0.24, r * 0.15, r * 0.20, 0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.48, -r * 0.24, r * 0.15, r * 0.20, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Crisp White Tuxedo Belly / Shirt V
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.43, r * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Satin Tuxedo Lapels + 2 Shirt Buttons + White Pocket Square!
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, -r * 0.12);
    ctx.lineTo(-r * 0.12, r * 0.32);
    ctx.lineTo(-r * 0.36, r * 0.34);
    ctx.closePath();
    ctx.moveTo(r * 0.46, -r * 0.12);
    ctx.lineTo(r * 0.12, r * 0.32);
    ctx.lineTo(r * 0.36, r * 0.34);
    ctx.closePath();
    ctx.fill();

    // Pocket square
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(r * 0.22, r * 0.08);
    ctx.lineTo(r * 0.35, r * 0.03);
    ctx.lineTo(r * 0.33, r * 0.14);
    ctx.closePath();
    ctx.fill();

    // 2 obsidian shirt buttons
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, r * 0.15, r * 0.055, 0, Math.PI * 2);
    ctx.arc(0, r * 0.32, r * 0.055, 0, Math.PI * 2);
    ctx.fill();

    // Pleated Crimson Bowtie with Center Knot
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, lw * 0.72);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.07);
    ctx.lineTo(-r * 0.27, -r * 0.19);
    ctx.lineTo(-r * 0.27, r * 0.05);
    ctx.closePath();
    ctx.moveTo(0, -r * 0.07);
    ctx.lineTo(r * 0.27, -r * 0.19);
    ctx.lineTo(r * 0.27, r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.07, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cheerful Orange Beak (Open Panic O when PANIC!)
    ctx.fillStyle = '#f97316';
    if (mood === 'PANIC') {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.28, r * 0.16, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-r * 0.18, -r * 0.34);
      ctx.lineTo(r * 0.18, -r * 0.34);
      ctx.lineTo(0, -r * 0.17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Tapered Wayfarer Sunglasses / Surrender X Eyes
    if (isSurrender) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, r * 0.11);
      var ex = [-r * 0.24, r * 0.24];
      for (var i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(ex[i] - r * 0.1, -r * 0.56);
        ctx.lineTo(ex[i] + r * 0.1, -r * 0.38);
        ctx.moveTo(ex[i] + r * 0.1, -r * 0.56);
        ctx.lineTo(ex[i] - r * 0.1, -r * 0.38);
        ctx.stroke();
      }
    } else {
      var glassDrop = mood === 'SWEAT' ? r * 0.08 : (mood === 'PANIC' ? r * 0.15 : 0);
      if (mood === 'SWEAT' || mood === 'PANIC') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.56, r * 0.14, 0, Math.PI * 2);
        ctx.arc(r * 0.24, -r * 0.56, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b1b2f';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.56, r * 0.06, 0, Math.PI * 2);
        ctx.arc(r * 0.24, -r * 0.56, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wayfarer tapered trapezoid frames with crisp white outline
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.64 + glassDrop);
      ctx.lineTo(-r * 0.07, -r * 0.62 + glassDrop);
      ctx.lineTo(-r * 0.11, -r * 0.37 + glassDrop);
      ctx.lineTo(-r * 0.49, -r * 0.39 + glassDrop);
      ctx.closePath();
      ctx.moveTo(r * 0.55, -r * 0.64 + glassDrop);
      ctx.lineTo(r * 0.07, -r * 0.62 + glassDrop);
      ctx.lineTo(r * 0.11, -r * 0.37 + glassDrop);
      ctx.lineTo(r * 0.49, -r * 0.39 + glassDrop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bridge
      ctx.fillRect(-r * 0.09, -r * 0.57 + glassDrop, r * 0.18, r * 0.09);

      // Twin crisp diagonal white Wayfarer glare stripes (gated on reduceFlash!)
      var glareBoost = (!state.reduceFlash && (b.kickPulse > 0.35 || b.bar1Crash > 0.15)) ? 1 : 0;
      ctx.strokeStyle = glareBoost ? '#ffffff' : 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = glareBoost ? 2.1 : 1.5;
      var gShift = state.reduceFlash ? 0 : (b.beatPhase - 0.5) * r * 0.06;
      ctx.beginPath();
      ctx.moveTo(-r * 0.44 + gShift, -r * 0.42 + glassDrop);
      ctx.lineTo(-r * 0.28 + gShift, -r * 0.59 + glassDrop);
      ctx.moveTo(-r * 0.30 + gShift, -r * 0.41 + glassDrop);
      ctx.lineTo(-r * 0.18 + gShift, -r * 0.55 + glassDrop);
      ctx.moveTo(r * 0.16 + gShift, -r * 0.42 + glassDrop);
      ctx.lineTo(r * 0.32 + gShift, -r * 0.59 + glassDrop);
      ctx.moveTo(r * 0.30 + gShift, -r * 0.41 + glassDrop);
      ctx.lineTo(r * 0.42 + gShift, -r * 0.55 + glassDrop);
      ctx.stroke();

      if (isEscaped) {
        ctx.fillStyle = '#ffd60a';
        ctx.fillRect(-r * 0.48, -r * 0.86, r * 0.4, r * 0.2);
        ctx.fillRect(r * 0.08, -r * 0.86, r * 0.4, r * 0.2);
      }
    }
  }

  // Upgraded Suanniao Sprite (Radial highlight bulb, ochre clove ribs, veined sprout, tapping feet!)
  function drawSuanniaoSprite(r, mood, isSurrender, isEscaped, nowSec, beat) {
    var ink = '#1b1b2f';
    var lw = Math.max(2, r * 0.125);
    var b = beat || { beatIdx: 0, kickPulse: 0, offbeatPulse: 0 };
    var beatSign = (b.beatIdx % 2 === 0) ? 1 : -1;
    var mScale = state.reduceShake ? 0.35 : 1.0;

    // Tapping tiny orange bird feet!
    var footStep = beatSign * b.offbeatPulse * r * 0.10 * mScale;
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, r * 0.53 + footStep, r * 0.19, r * 0.10, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * 0.26, r * 0.53 - footStep, r * 0.19, r * 0.10, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Chubby wings flapping on offbeat
    var flap = (b.offbeatPulse - 0.4) * (mood === 'PANIC' ? 0.95 : 0.65) * mScale;
    ctx.fillStyle = '#fef08a';
    ctx.save();
    ctx.translate(-r * 0.66, 0);
    ctx.rotate(-0.3 + flap);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(r * 0.66, 0);
    ctx.rotate(0.3 - flap);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Plump garlic bulb body with soft radial cream highlight
    var bg = ctx.createRadialGradient(-r * 0.20, -r * 0.26, r * 0.08, 0, 0, r * 0.95);
    if (mood === 'PANIC') {
      bg.addColorStop(0, '#fff1f2');
      bg.addColorStop(1, '#fecdd3');
    } else {
      bg.addColorStop(0, '#fffef7');
      bg.addColorStop(0.55, '#fef9c3');
      bg.addColorStop(1, '#fde68a');
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.bezierCurveTo(r * 0.85, -r * 0.55, r * 0.88, r * 0.58, 0, r * 0.56);
    ctx.bezierCurveTo(-r * 0.88, r * 0.58, -r * 0.85, -r * 0.55, 0, -r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm ochre garlic clove ribs
    ctx.strokeStyle = 'rgba(180, 115, 35, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.44, 0, -r * 0.22, r * 0.48);
    ctx.moveTo(r * 0.25, -r * 0.55);
    ctx.quadraticCurveTo(r * 0.44, 0, r * 0.22, r * 0.48);
    ctx.stroke();

    // 2-Tone Fresh Mint Sprout Crest with Midrib Leaf Veins!
    var sproutSway = Math.sin(nowSec * 8) * 0.18 * mScale;
    ctx.save();
    ctx.translate(0, -r * 0.82);
    ctx.rotate(sproutSway);
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.6, lw * 0.8);
    ctx.beginPath();
    ctx.ellipse(-r * 0.21, -r * 0.18, r * 0.23, r * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(r * 0.21, -r * 0.20, r * 0.23, r * 0.12, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Leaf veins
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.08, -r * 0.12);
    ctx.lineTo(-r * 0.31, -r * 0.23);
    ctx.moveTo(r * 0.08, -r * 0.14);
    ctx.lineTo(r * 0.31, -r * 0.25);
    ctx.stroke();
    ctx.restore();

    // Rosy cheeks
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.arc(-r * 0.36, -r * 0.02, r * 0.13, 0, Math.PI * 2);
    ctx.arc(r * 0.36, -r * 0.02, r * 0.13, 0, Math.PI * 2);
    ctx.fill();

    // Cute glossy bean eyes
    ctx.fillStyle = ink;
    if (isSurrender) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, -r * 0.24);
      ctx.lineTo(-r * 0.16, -r * 0.12);
      ctx.moveTo(r * 0.34, -r * 0.24);
      ctx.lineTo(r * 0.16, -r * 0.12);
      ctx.stroke();
    } else {
      var eyeR = mood === 'PANIC' ? r * 0.13 : r * 0.105;
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.22, eyeR, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.22, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.27, -r * 0.25, r * 0.04, 0, Math.PI * 2);
      ctx.arc(r * 0.21, -r * 0.25, r * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little orange beak
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.08);
    ctx.lineTo(r * 0.15, -r * 0.08);
    ctx.lineTo(0, r * 0.10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isEscaped) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-r * 0.42, -r * 0.34, r * 0.36, r * 0.18);
      ctx.fillRect(r * 0.06, -r * 0.34, r * 0.36, r * 0.18);
    }
  }

  // Upgraded Hajimi Sprite (Pink inner ears, M tabby forehead, whiskers, pink nose, white paws!)
  function drawHajimiSprite(r, mood, isSurrender, isEscaped, nowSec, beat) {
    var ink = '#1b1b2f';
    var lw = Math.max(2, r * 0.125);
    var b = beat || { beatIdx: 0, beatPhase: 0, offbeatPulse: 0 };
    var beatSign = (b.beatIdx % 2 === 0) ? 1 : -1;
    var mScale = state.reduceShake ? 0.35 : 1.0;
    var neckSwing = beatSign * Math.sin(b.beatPhase * Math.PI) * r * (mood === 'PANIC' ? 0.24 : 0.20) * mScale;

    // Swishing striped cat tail with crisp black ink outline
    var tailWave = Math.sin(b.beatPhase * Math.PI * 2) * r * 0.22 * mScale;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(6.2, r * 0.34);
    ctx.beginPath();
    ctx.moveTo(r * 0.36, r * 0.32);
    ctx.quadraticCurveTo(r * 0.90, r * 0.10 + tailWave, r * 0.72, -r * 0.25);
    ctx.stroke();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = Math.max(3.6, r * 0.19);
    ctx.beginPath();
    ctx.moveTo(r * 0.36, r * 0.32);
    ctx.quadraticCurveTo(r * 0.90, r * 0.10 + tailWave, r * 0.72, -r * 0.25);
    ctx.stroke();

    // Long goofy orange tabby body
    ctx.fillStyle = mood === 'PANIC' ? '#fecdd3' : '#fdba74';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, r * 0.52);
    ctx.quadraticCurveTo(-r * 0.42 + neckSwing * 0.5, -r * 0.05, -r * 0.38 + neckSwing, -r * 0.55);
    ctx.lineTo(r * 0.38 + neckSwing, -r * 0.55);
    ctx.quadraticCurveTo(r * 0.42 + neckSwing * 0.5, -r * 0.05, r * 0.44, r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream tummy patch + cute white front paws!
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.ellipse(neckSwing * 0.25, r * 0.18, r * 0.24, r * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, lw * 0.75);
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, r * 0.48, r * 0.16, r * 0.10, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.25, r * 0.48, r * 0.16, r * 0.10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head on top of swaying neck
    ctx.save();
    ctx.translate(neckSwing, -r * 0.62);

    // Pointy ears + pink inner triangles
    ctx.fillStyle = '#fdba74';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.15);
    ctx.lineTo(-r * 0.48, -r * 0.58);
    ctx.lineTo(-r * 0.12, -r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.42, -r * 0.15);
    ctx.lineTo(r * 0.48, -r * 0.58);
    ctx.lineTo(r * 0.12, -r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.23);
    ctx.lineTo(-r * 0.41, -r * 0.46);
    ctx.lineTo(-r * 0.21, -r * 0.32);
    ctx.closePath();
    ctx.moveTo(r * 0.36, -r * 0.23);
    ctx.lineTo(r * 0.41, -r * 0.46);
    ctx.lineTo(r * 0.21, -r * 0.32);
    ctx.closePath();
    ctx.fill();

    // Round cat head
    ctx.fillStyle = mood === 'PANIC' ? '#fecdd3' : '#fdba74';
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.04, r * 0.53, r * 0.40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Forehead Tabby "M" Stripes
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = Math.max(1.4, r * 0.085);
    ctx.beginPath();
    ctx.moveTo(-r * 0.14, -r * 0.35);
    ctx.lineTo(-r * 0.08, -r * 0.23);
    ctx.moveTo(0, -r * 0.39);
    ctx.lineTo(0, -r * 0.23);
    ctx.moveTo(r * 0.14, -r * 0.35);
    ctx.lineTo(r * 0.08, -r * 0.23);
    ctx.stroke();

    // Giant goofy comic eyes
    if (isSurrender) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-r * 0.20, -r * 0.07, r * 0.10, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.20, -r * 0.07, r * 0.10, 0, Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-r * 0.20, -r * 0.07, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.20, -r * 0.07, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      var pShift = state.reduceShake ? 0 : Math.sin(nowSec * 5) * r * 0.04;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(-r * 0.20 + pShift, -r * 0.07, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.20 + pShift, -r * 0.07, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // Whiskers + Pink Nose + :3 Mouth
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.05);
    ctx.lineTo(-r * 0.62, r * 0.01);
    ctx.moveTo(-r * 0.42, r * 0.12);
    ctx.lineTo(-r * 0.60, r * 0.16);
    ctx.moveTo(r * 0.42, r * 0.05);
    ctx.lineTo(r * 0.62, r * 0.01);
    ctx.moveTo(r * 0.42, r * 0.12);
    ctx.lineTo(r * 0.60, r * 0.16);
    ctx.stroke();

    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, r * 0.05, r * 0.055, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    if (mood === 'PANIC') {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.17, r * 0.12, r * 0.10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, r * 0.12);
      ctx.quadraticCurveTo(-r * 0.06, r * 0.22, 0, r * 0.12);
      ctx.quadraticCurveTo(r * 0.06, r * 0.22, r * 0.14, r * 0.12);
      ctx.stroke();
    }

    if (isEscaped) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-r * 0.42, -r * 0.20, r * 0.36, r * 0.18);
      ctx.fillRect(r * 0.06, -r * 0.20, r * 0.36, r * 0.18);
    }

    ctx.restore();
  }

  function roundRectPath(x, y, w, h, rad) {
    var r = Math.min(rad, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  // Peripheral Pop-Comic Speedlines & Victory Sunburst (ZERO center play clutter, reduceFlash-gated!)
  function drawComicSpeedlines(charX, charY, nowSec) {
    if (state.reduceFlash) return;
    var isWinBurst = state.screen === 'won';
    var isDangerPlay = state.screen === 'playing' && (
      state.doubleSealArmed || state.doubleSealPending > 0 || state.autoSweep.active ||
      (!state.sealed && state.distToEdge <= 2)
    );
    if (!isWinBurst && !isDangerPlay) return;

    var w = metrics.w;
    var h = metrics.h;
    var maxDist = Math.hypot(w, h) * 0.72;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();

    if (isWinBurst) {
      var spin = nowSec * 0.35;
      var innerR = metrics.hexR * 2.1;
      ctx.globalAlpha = 0.17;
      for (var wi = 0; wi < SPEEDLINE_COUNT; wi++) {
        var a0 = SPEEDLINE_ANG[wi] + spin;
        var a1 = a0 + 0.11;
        ctx.fillStyle = (wi % 2 === 0) ? '#ffd60a' : '#34d399';
        ctx.beginPath();
        ctx.moveTo(charX + Math.cos(a0) * innerR, charY + Math.sin(a0) * innerR);
        ctx.lineTo(charX + Math.cos(a0) * maxDist, charY + Math.sin(a0) * maxDist);
        ctx.lineTo(charX + Math.cos(a1) * maxDist, charY + Math.sin(a1) * maxDist);
        ctx.lineTo(charX + Math.cos(a1) * innerR, charY + Math.sin(a1) * innerR);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      var cx = w * 0.5;
      var cy = h * 0.5;
      var outerStart = Math.min(w, h) * 0.44;
      var jitter = Math.sin(nowSec * 14) * 0.03;
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = state.autoSweep.active
        ? '#10b981'
        : ((state.doubleSealArmed || state.doubleSealPending > 0) ? '#f59e0b' : '#f43f5e');
      for (var si = 0; si < SPEEDLINE_COUNT; si++) {
        var sa = SPEEDLINE_ANG[si] + ((si % 2 === 0) ? jitter : -jitter);
        var spread = 0.042;
        var tipR = outerStart + ((si % 3) * 14);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(sa) * tipR, cy + Math.sin(sa) * tipR);
        ctx.lineTo(cx + Math.cos(sa - spread) * maxDist, cy + Math.sin(sa - spread) * maxDist);
        ctx.lineTo(cx + Math.cos(sa + spread) * maxDist, cy + Math.sin(sa + spread) * maxDist);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Highlight the 2-ring magnetic lure attraction radius around a Fake Gate (when selecting, hovering, or placed!)
  function drawDecoyLureRadius(centerR, centerC, isPreview, nowSec) {
    var r = metrics.hexR;
    var cIdx = centerR * BOARD_SIZE + centerC;
    var cx = cellX[cIdx];
    var cy = cellY[cIdx];
    var pulse = state.reduceFlash ? 0.72 : (0.55 + 0.45 * Math.sin(nowSec * 6.0));

    for (var rr = 0; rr < BOARD_SIZE; rr++) {
      for (var cc = 0; cc < BOARD_SIZE; cc++) {
        if (rr === centerR && cc === centerC) continue;
        var d = AI.hexRingDist(centerR, centerC, rr, cc);
        if (d > 2) continue;
        if (state.grid[rr][cc] === Data.CELL_WALL) continue;
        var idx = rr * BOARD_SIZE + cc;
        var px = cellX[idx];
        var py = cellY[idx];
        ctx.save();
        traceHex(px, py, r * 0.88);
        if (d === 1) {
          ctx.fillStyle = isPreview ? 'rgba(250, 204, 21, 0.28)' : 'rgba(251, 191, 36, 0.22)';
        } else {
          ctx.fillStyle = isPreview ? 'rgba(56, 189, 248, 0.20)' : 'rgba(251, 191, 36, 0.13)';
        }
        ctx.fill();
        ctx.strokeStyle = d === 1 ? '#d97706' : (isPreview ? '#0284c7' : '#f59e0b');
        ctx.globalAlpha = (d === 1 ? 0.88 : 0.62) * (0.78 + 0.22 * pulse);
        ctx.lineWidth = d === 1 ? 2.0 : 1.5;
        ctx.setLineDash([4, 3]);
        ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 16;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Outer glowing 2-ring compass circle + magnetic pull arc when protagonist is within 2 rings!
    ctx.save();
    ctx.strokeStyle = isPreview ? '#0284c7' : '#d97706';
    ctx.globalAlpha = 0.62 + 0.24 * pulse;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 20;
    ctx.beginPath();
    ctx.arc(cx, cy, metrics.hexW * 2.15, 0, Math.PI * 2);
    ctx.stroke();

    var distToPenguin = AI.hexRingDist(centerR, centerC, state.pos.r, state.pos.c);
    var pIdx = state.pos.r * BOARD_SIZE + state.pos.c;
    if (distToPenguin <= 2 && distToPenguin > 0) {
      var realEdgeCloser = state.distToEdge <= 2 && AI.countImmediateBorderExits(
        state.grid, state.pos,
        state.specials.filter(function (s) { return s && !s.used && s.type === 'portal'; }),
        state.specials.filter(function (s) { return s && !s.used && s.type === 'freeze'; })
      ) > 0;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = realEdgeCloser ? '#dc2626' : '#f59e0b';
      ctx.lineWidth = 2.8;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(cellX[pIdx], cellY[pIdx]);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      // Small directional lure arrowhead along the pull line (zero text collision on small hexes!)
      var angPull = Math.atan2(cy - cellY[pIdx], cx - cellX[pIdx]);
      var midPX = (cellX[pIdx] + cx) * 0.5;
      var midPY = (cellY[pIdx] + cy) * 0.5;
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(midPX, midPY);
      ctx.rotate(angPull);
      ctx.fillStyle = realEdgeCloser ? '#fb7185' : '#fde047';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.28, 0);
      ctx.lineTo(-r * 0.16, -r * 0.20);
      ctx.lineTo(-r * 0.16, r * 0.20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // High-contrast Keyboard Selection Cursor rendered ABOVE all tiles & sprites so it is ALWAYS visible!
  function drawKeyboardCursor(cellR, cellC, nowSec) {
    var r = metrics.hexR;
    var idx = cellR * BOARD_SIZE + cellC;
    var cx = cellX[idx];
    var cy = cellY[idx];
    var isDSMode = state.doubleSealArmed || state.doubleSealPending > 0;
    var isDecoyMode = state.decoyArmed && state.decoyLeft > 0 && !state.sealed && state.doubleSealPending === 0;
    var canPlace = state.grid[cellR][cellC] === 0 &&
      !(cellR === state.pos.r && cellC === state.pos.c) &&
      (!isDecoyMode || (!AI.isBorderCell(cellR, cellC, BOARD_SIZE) && activeSpecialIdx[idx] < 0));
    var pulse = state.reduceFlash ? 1.0 : (1.0 + 0.045 * Math.sin(nowSec * 7.5));
    var ringR = r * 1.04 * pulse;
    var mainStroke = !canPlace ? '#fb7185' : (isDSMode ? '#fb923c' : (isDecoyMode ? '#38bdf8' : '#00e5ff'));

    ctx.save();
    // 1. Thick dark obsidian halo -> 100% crisp contrast on yellow borders, green grass, AND dark rocks!
    traceHex(cx, cy, ringR);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(5.8, r * 0.34);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 2. Electric high-contrast primary solid cursor ring
    traceHex(cx, cy, ringR);
    ctx.strokeStyle = mainStroke;
    ctx.lineWidth = Math.max(3.0, r * 0.18);
    ctx.stroke();

    // 3. Bright white inner specular highlight line
    traceHex(cx, cy, r * 0.90);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 4. Six crisp high-contrast corner reticle dots on hex vertices
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    var dotR = Math.max(2.3, r * 0.14);
    for (var vi = 0; vi < 6; vi++) {
      var vx = cx + HEX_COS[vi] * ringR;
      var vy = cy + HEX_SIN[vi] * ringR;
      ctx.beginPath();
      ctx.arc(vx, vy, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // Main 60fps Zero-GC Render Loop
  // =========================================================================
  function render(nowMs) {
    var nowSec = state.clock;
    var beat = Audio.getBeatState();
    ctx.save();
    ctx.scale((metrics.bufW || canvas.width) / metrics.w, (metrics.bufH || canvas.height) / metrics.h);

    ctx.fillStyle = '#fffef7';
    ctx.fillRect(0, 0, metrics.w, metrics.h);

    ctx.save();
    ctx.translate(metrics.w * 0.5 + camera.offsetX, metrics.h * 0.5 + camera.offsetY);
    ctx.rotate(camera.rotation);
    ctx.translate(-metrics.w * 0.5, -metrics.h * 0.5);

    // 1. Single GPU blit of static board cache
    ctx.drawImage(bgOffscreen, 0, 0, metrics.w, metrics.h);

    // Zero-alloc character position computation (shared by sunburst + sprite!)
    var posIdx = state.pos.r * BOARD_SIZE + state.pos.c;
    var charX = cellX[posIdx];
    var charY = cellY[posIdx];
    if (state.anim.active) {
      var aFromIdx = state.anim.fromR * BOARD_SIZE + state.anim.fromC;
      var aFromX = cellX[aFromIdx];
      var aFromY = cellY[aFromIdx];
      var aToX;
      var aToY;
      if (state.anim.kind === 'escape' && state.anim.escapeDir) {
        aToX = aFromX + state.anim.escapeDir.dc * metrics.hexW * 2.1;
        aToY = aFromY + state.anim.escapeDir.dr * metrics.rowStep * 2.1;
      } else {
        var aToIdx = state.anim.toR * BOARD_SIZE + state.anim.toC;
        aToX = cellX[aToIdx];
        aToY = cellY[aToIdx];
      }
      var prog = Math.max(0, Math.min(1, state.anim.t));
      var ease = 1 - Math.pow(1 - prog, 2.4);
      charX = aFromX + (aToX - aFromX) * ease;
      charY = aFromY + (aToY - aFromY) * ease;
      if (state.anim.kind === 'hop' || state.anim.kind === 'escape') {
        charY -= Math.sin(prog * Math.PI) * metrics.hexR * 0.95;
      } else if (state.anim.kind === 'decoy') {
        charY -= Math.sin(prog * Math.PI) * metrics.hexR * 1.25;
      } else if (state.anim.kind === 'slip') {
        charY -= Math.sin(prog * Math.PI) * metrics.hexR * 0.35;
      }
    }

    // 1b. Peripheral Pop-Comic Speedlines / Victory Sunburst
    drawComicSpeedlines(charX, charY, nowSec);

    var r = metrics.hexR;
    var dangerPulse = state.reduceFlash ? 0.65 : (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(nowSec * 9.0)));
    var cagePulse = state.reduceFlash ? 0.72 : (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(nowSec * 6.5)));
    var sweepAng = (beat.barPhase * Math.PI * 2) - Math.PI;
    var showEmeraldCage = state.sealed && (state.screen === 'playing' || state.screen === 'won');

    // 2. Dynamic cells (Atlas Barriers, Specials, Danger Borders, Clockwise Emerald Cage Sweep)
    for (var row = 0; row < BOARD_SIZE; row++) {
      var rowBase = row * BOARD_SIZE;
      for (var col = 0; col < BOARD_SIZE; col++) {
        var idx = rowBase + col;
        var px = cellX[idx];
        var py = cellY[idx];
        var isWall = state.grid[row][col] === Data.CELL_WALL;

        if (isWall) {
          var wOwner = (state.wallOwners && state.wallOwners[row]) ? state.wallOwners[row][col] : 1;
          drawBarrierHex(px, py, r, state.stickers[row][col], wOwner, row * 7 + col * 13, state.stampTimes[row][col], nowMs);
          if (showEmeraldCage && sealedWallMask[idx]) {
            var wallAlpha = 0.78;
            if (!state.reduceFlash) {
              var angDiff = Math.abs(sealedWallAngle[idx] - sweepAng);
              if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
              var waveBoost = Math.max(0, 1 - angDiff / 1.15);
              wallAlpha = 0.48 + 0.50 * waveBoost;
            }
            ctx.save();
            ctx.globalAlpha = wallAlpha;
            traceHex(px, py, r * 0.99);
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = Math.max(2.6, r * 0.16);
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }

        var spIdx = activeSpecialIdx[idx];
        var spTile = spIdx >= 0 ? state.specials[spIdx] : null;
        var isDangerBorder = dangerBorderMask[idx] === 1;

        if (spTile || isDangerBorder) {
          var fill = '#fff3b0';
          var stroke = '#1b1b2f';
          var lineW = Math.max(1.5, r * 0.1);
          if (spTile) {
            // Translucent ground tint so green grass shows through -> unmistakably PASSABLE (never confused with solid walls!)
            if (spTile.type === 'freeze') { fill = 'rgba(56, 189, 248, 0.28)'; stroke = '#0369a1'; }
            else if (spTile.type === 'slip') { fill = 'rgba(255, 140, 66, 0.30)'; stroke = '#c2410c'; }
            else if (spTile.type === 'portal') { fill = 'rgba(168, 85, 247, 0.28)'; stroke = '#7e22ce'; }
            else if (spTile.type === 'decoy') { fill = 'rgba(253, 224, 71, 0.38)'; stroke = '#b45309'; }
            lineW = Math.max(2.1, r * 0.13);
          }
          if (isDangerBorder) {
            fill = '#fff3b0';
            stroke = (dangerPulse > 0.72) ? '#fb7185' : '#f97316';
            lineW = Math.max(2.5, r * 0.16);
          }

          ctx.save();
          traceHex(px, py, r * 0.91);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lineW;
          if (spTile && !isDangerBorder) {
            ctx.setLineDash([5, 3]);
            ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 12;
          }
          ctx.stroke();
          ctx.restore();

          if (isDangerBorder) {
            ctx.save();
            ctx.globalAlpha = 0.38 + 0.42 * dangerPulse;
            traceHex(px, py, r * 0.79);
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = Math.max(1.8, r * 0.11);
            ctx.stroke();
            ctx.restore();
            if (!spTile) {
              drawOutwardChevron(px, py, r, row, col, dangerPulse);
            }
          }
          if (spTile) {
            drawSpecialIcon(spTile, px, py, r, nowSec);
          }
        }

        if (showEmeraldCage && sealedIslandMask[idx]) {
          var tightCageBoost = state.sealedIsland.length <= 10 ? 0.10 : 0;
          ctx.save();
          ctx.globalAlpha = 0.14 + tightCageBoost + 0.12 * cagePulse;
          traceHex(px, py, r * 0.86);
          ctx.fillStyle = state.sealedIsland.length <= 10 ? '#10b981' : '#34d399';
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 2b. Fake Gate / 假门诱饵 2-Ring Lure Attraction Radius (visibly shown when placed, selected, OR hovered!)
    for (var dSp = 0; dSp < state.specials.length; dSp++) {
      var actDecoy = state.specials[dSp];
      if (actDecoy && !actDecoy.used && actDecoy.type === 'decoy') {
        drawDecoyLureRadius(actDecoy.r, actDecoy.c, false, nowSec);
      }
    }

    // Resolve active preview cell BEFORE decoy radius check so hovering/cursoring shows the hovered Fake Gate's 2-ring radius!
    var previewCell = null;
    if (state.screen === 'playing' && !state.autoSweep.active) {
      if (state.touchAim.active) {
        previewCell = state.touchAim.cell;
      } else if (state.cursorVisible && state.cursorCell) {
        previewCell = state.cursorCell;
      } else if (state.hoverCell && state.grid[state.hoverCell.r][state.hoverCell.c] === 0 &&
          !(state.hoverCell.r === state.pos.r && state.hoverCell.c === state.pos.c)) {
        previewCell = state.hoverCell;
      }
    } else if (state.screen === 'start' && state.hoverCell &&
        state.grid[state.hoverCell.r][state.hoverCell.c] === 0 &&
        !(state.hoverCell.r === state.pos.r && state.hoverCell.c === state.pos.c)) {
      previewCell = state.hoverCell;
    }

    if (state.screen === 'playing' && state.decoyArmed && state.decoyLeft > 0 && !state.sealed && state.doubleSealPending === 0) {
      var hoveredValidDecoy = previewCell &&
        state.grid[previewCell.r][previewCell.c] === 0 &&
        !(previewCell.r === state.pos.r && previewCell.c === state.pos.c) &&
        !AI.isBorderCell(previewCell.r, previewCell.c, BOARD_SIZE) &&
        activeSpecialIdx[previewCell.r * BOARD_SIZE + previewCell.c] < 0;
      if (hoveredValidDecoy) {
        drawDecoyLureRadius(previewCell.r, previewCell.c, true, nowSec);
      } else {
        // Show 2-ring lure sweet spot around the penguin so players immediately see valid placement range!
        drawDecoyLureRadius(state.pos.r, state.pos.c, true, nowSec);
      }
    }

    // 3. Rim-Anchored High-Contrast Portal Pair Comic Tether (NEVER slices portal icons/labels!)
    for (var pi = 0; pi < state.specials.length; pi++) {
      var p1 = state.specials[pi];
      if (!p1 || p1.used || p1.type !== 'portal' || !p1.target) continue;
      if (!(p1.r < p1.target.r || (p1.r === p1.target.r && p1.c < p1.target.c))) continue;
      var aIdx = p1.r * BOARD_SIZE + p1.c;
      var bIdx = p1.target.r * BOARD_SIZE + p1.target.c;
      var ax = cellX[aIdx];
      var ay = cellY[aIdx];
      var bx = cellX[bIdx];
      var by = cellY[bIdx];
      if (Math.hypot(bx - ax, by - ay) <= r * 1.75) continue;
      var midPX = (ax + bx) * 0.5;
      var midPY = (ay + by) * 0.5 - 18;
      var d1x = midPX - ax;
      var d1y = midPY - ay;
      var l1 = Math.hypot(d1x, d1y) || 1;
      var s1x = ax + (d1x / l1) * (r * 0.78);
      var s1y = ay + (d1y / l1) * (r * 0.78);
      var d2x = midPX - bx;
      var d2y = midPY - by;
      var l2 = Math.hypot(d2x, d2y) || 1;
      var s2x = bx + (d2x / l2) * (r * 0.78);
      var s2y = by + (d2y / l2) * (r * 0.78);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(s1x, s1y);
      ctx.quadraticCurveTo(midPX, midPY, s2x, s2y);
      // Soft white halo underlay
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 4.4;
      ctx.stroke();
      // Animated violet dash overlay
      ctx.strokeStyle = '#7e22ce';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5.5, 4.5]);
      ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 22;
      ctx.stroke();
      ctx.restore();
    }

    // 3b. First-Turn Non-Modal Golden Ring-2 Perimeter Choke Coach on Uncleared Level 1 Turn 0!
    if (state.screen === 'playing' && state.steps === 0 && !state.anim.active &&
        state.mode === 'campaign' && state.levelIndex === 0 && !state.clearedLevels[0] && state.coachCell) {
      var hIdx = state.coachCell.r * BOARD_SIZE + state.coachCell.c;
      var hPulse = state.reduceFlash ? 0.90 : (0.64 + 0.36 * Math.sin(nowSec * 6.5));
      ctx.save();
      ctx.globalAlpha = hPulse;
      traceHex(cellX[hIdx], cellY[hIdx], r * 0.92);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.fill();
      traceHex(cellX[hIdx], cellY[hIdx], r * 1.05);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      var htSize = Math.max(8.5, Math.round(r * 0.42));
      ctx.font = '900 ' + htSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.strokeText('先卡这', cellX[hIdx], cellY[hIdx]);
      ctx.fillStyle = '#92400e';
      ctx.fillText('先卡这', cellX[hIdx], cellY[hIdx]);
      ctx.restore();
    }

    // 4. Touch Aim-Preview / Hover / Double-Seal Golden Preview Ghost Stamp
    if (previewCell) {
      var pvIdx = previewCell.r * BOARD_SIZE + previewCell.c;
      var pvX = cellX[pvIdx];
      var pvY = cellY[pvIdx];
      var isDSMode = state.doubleSealArmed || state.doubleSealPending > 0;
      var isDecoyMode = state.decoyArmed && state.decoyLeft > 0 && !state.sealed && state.doubleSealPending === 0;
      var canPlace = state.grid[previewCell.r][previewCell.c] === 0 &&
                     !(previewCell.r === state.pos.r && previewCell.c === state.pos.c) &&
                     (!isDecoyMode || (!AI.isBorderCell(previewCell.r, previewCell.c, BOARD_SIZE) && activeSpecialIdx[pvIdx] < 0));
      ctx.save();
      traceHex(pvX, pvY, r * 0.95);
      ctx.fillStyle = !canPlace ? 'rgba(255, 89, 94, 0.28)' : (isDecoyMode ? 'rgba(56, 189, 248, 0.40)' : (isDSMode ? 'rgba(249, 115, 22, 0.42)' : 'rgba(255, 214, 10, 0.40)'));
      ctx.fill();
      ctx.strokeStyle = !canPlace ? '#dc2626' : (isDecoyMode ? '#0284c7' : (isDSMode ? '#ea580c' : '#1b1b2f'));
      ctx.lineWidth = (isDSMode || isDecoyMode) ? 3.2 : 2.8;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      if (canPlace && isDSMode) {
        ctx.fillStyle = '#7c2d12';
        ctx.font = '900 ' + Math.max(9, Math.round(r * 0.5)) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.doubleSealPending > 0 ? '2/2' : '×2', pvX, pvY);
      } else if (canPlace && isDecoyMode) {
        ctx.fillStyle = '#0c4a6e';
        ctx.font = '900 ' + Math.max(9, Math.round(r * 0.46)) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('假门', pvX, pvY);
      }

      // Anti-Thumb-Occlusion Finger-Offset Crosshair Callout during Touch Aim-Preview!
      if (state.touchAim.active) {
        var popBelow = (pvY - r * 2.55) < 18;
        var callY = popBelow ? (pvY + r * 2.35) : (pvY - r * 2.35);
        var callX = Math.max(36, Math.min(metrics.w - 36, pvX));
        var callTxt = !canPlace ? (isDecoyMode ? '需内圈空位' : '不可拍') : (isDecoyMode ? '立假校门' : (isDSMode ? (state.doubleSealPending > 0 ? '双封2/2' : '双封×2') : '松手拍障'));
        ctx.setLineDash([3, 2.5]);
        ctx.strokeStyle = '#1b1b2f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pvX, pvY + (popBelow ? r * 0.92 : -r * 0.92));
        ctx.lineTo(callX, callY + (popBelow ? -12 : 12));
        ctx.stroke();
        ctx.setLineDash([]);

        var bw = 62;
        var bh = 22;
        ctx.fillStyle = '#1b1b2f';
        roundRectPath(callX - bw * 0.5 + 2, callY - bh * 0.5 + 2, bw, bh, 99);
        ctx.fill();
        ctx.fillStyle = !canPlace ? '#ffe4e6' : (isDSMode ? '#fed7aa' : '#fef08a');
        ctx.strokeStyle = '#1b1b2f';
        ctx.lineWidth = 2;
        roundRectPath(callX - bw * 0.5, callY - bh * 0.5, bw, bh, 99);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = !canPlace ? '#9f1239' : '#1b1b2f';
        ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(callTxt, callX, callY + 0.5);
      }
      ctx.restore();
    }

    // 4b. Honest Buffered Input Preview Ring
    if (state.queuedCell && state.screen === 'playing') {
      var qIdx = state.queuedCell.r * BOARD_SIZE + state.queuedCell.c;
      ctx.save();
      traceHex(cellX[qIdx], cellY[qIdx], r * 0.96);
      ctx.fillStyle = 'rgba(0, 194, 255, 0.24)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([5, 3]);
      ctx.lineDashOffset = state.reduceFlash ? 0 : -nowSec * 24;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Hex Shockwave Ripples
    ripples.draw(ctx);

    // 6. Character Sprite (using zero-alloc charX / charY computed above)
    drawCharacter(charX, charY - r * 0.15, r * 0.95, nowSec, beat);

    // 6a. High-Contrast Visible Keyboard Cursor (rendered ABOVE tiles & sprites so it is NEVER lost!)
    if (state.screen === 'playing' && state.cursorVisible && state.cursorCell && !state.autoSweep.active) {
      drawKeyboardCursor(state.cursorCell.r, state.cursorCell.c, nowSec);
    }

    // 6b. 100% Honest AI Intent Arrow (zero-alloc flat array lookup)
    if (state.screen === 'playing' && !state.anim.active && !state.sealed && state.intentCell) {
      var iFromIdx = state.pos.r * BOARD_SIZE + state.pos.c;
      var iToIdx = state.intentCell.r * BOARD_SIZE + state.intentCell.c;
      var fPx = cellX[iFromIdx];
      var fPy = cellY[iFromIdx];
      var dxLean = cellX[iToIdx] - fPx;
      var dyLean = cellY[iToIdx] - fPy;
      var leanAng = Math.atan2(dyLean, dxLean);
      var leanPulse = state.reduceFlash ? 0.5 : beat.offbeatPulse;
      var tipFrac = 0.68 + leanPulse * 0.16;
      var startFrac = 0.50;
      var startX = fPx + dxLean * startFrac;
      var startY = fPy + dyLean * startFrac;
      var midX = fPx + dxLean * tipFrac;
      var midY = fPy + dyLean * tipFrac;
      ctx.save();
      ctx.strokeStyle = state.distToEdge <= 2 ? '#dc2626' : '#1b1b2f';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(midX, midY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.translate(midX, midY);
      ctx.rotate(leanAng);
      ctx.fillStyle = state.distToEdge <= 2 ? '#fb7185' : '#ffd60a';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(r * 0.28, 0);
      ctx.lineTo(-r * 0.17, -r * 0.22);
      ctx.lineTo(-r * 0.17, r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6c. Optically Centered Start Screen Teasing Caption strictly in top margin (0% hex occlusion!)
    if (state.screen === 'start') {
      var teaser = getActiveSkinMeta().teaser;
      ctx.save();
      var tSize = Math.max(10.5, Math.min(12.5, Math.round(metrics.w * 0.032)));
      ctx.font = '900 ' + tSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tW = ctx.measureText(teaser).width;
      var pW = Math.min(metrics.w - 20, tW + 18);
      var pH = tSize + 8;
      var pX = (metrics.w - pW) * 0.5;
      var boardTopY = metrics.originY - metrics.hexR;
      var pY = Math.max(4, Math.min(boardTopY - pH - 3, Math.round((boardTopY - pH) * 0.52)));
      ctx.fillStyle = '#1b1b2f';
      roundRectPath(pX + 2, pY + 2, pW, pH, pH * 0.5);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 2;
      roundRectPath(pX, pY, pW, pH, pH * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1b1b2f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(teaser, metrics.w * 0.5, pY + pH * 0.5 + 0.5, pW - 12);
      ctx.restore();
    }

    // 7. Particles & Double-Lock Gated Floating Callouts (NEVER paint behind #overlay-result!)
    particles.draw(ctx);
    if (!overlayResult || overlayResult.classList.contains('hidden')) {
      floaters.draw(ctx, metrics.w);
    }

    ctx.restore(); // end camera shake

    // 8. WCAG-capped Screen Flash Overlay
    if (flasher.alpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = flasher.alpha;
      ctx.fillStyle = flasher.color;
      ctx.fillRect(0, 0, metrics.w, metrics.h);
      ctx.restore();
    }

    ctx.restore();

    // 9. Throttled 30Hz Live Character Mood Avatar & Desktop Hero Medallion
    drawMoodAvatar(beat, nowMs);
    drawDesktopHero(beat, nowMs);
  }

  // =========================================================================
  // Fixed-Delta Animation & Timer Loop
  // =========================================================================
  var frameId = null;
  var lastFrameMs = null;
  var hudTimerAccum = 0;
  var pageHidden = false;
  var windowBlurred = false;

  function syncLifecycle() {
    if (document.hidden || pageHidden || windowBlurred) {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = null;
      Audio.setSuspended(true);
    } else if (frameId === null && !getOpenModalEl()) {
      Audio.setSuspended(false);
      lastFrameMs = null;
      frameId = window.requestAnimationFrame(tick);
    }
  }

  function tick(nowMs) {
    if (lastFrameMs === null) lastFrameMs = nowMs;
    var realDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    camera.update(nowMs);
    var timeScale = hitStop.update(nowMs);
    var simDt = realDt * timeScale;

    state.clock += realDt;
    flasher.update(realDt);
    particles.update(simDt);
    floaters.update(realDt);
    ripples.update(realDt);

    var lerpK = Math.min(1, realDt * 18);
    state.squashX += (1 - state.squashX) * lerpK;
    state.squashY += (1 - state.squashY) * lerpK;
    if (Math.abs(state.squashX - 1) < 0.002) state.squashX = 1;
    if (Math.abs(state.squashY - 1) < 0.002) state.squashY = 1;

    if (state.anim.active) {
      state.anim.t += simDt / state.anim.dur;
      if (state.anim.t >= 1) {
        state.anim.t = 1;
        state.anim.active = false;
        var cb = state.anim.onDone;
        state.anim.onDone = null;
        if (cb) cb();
      }
    }

    // Accelerating Domino Auto-Sweep (95ms -> 44ms crescendo!)
    if (state.autoSweep.active && state.screen === 'playing') {
      state.autoSweep.timer -= realDt;
      if (state.autoSweep.timer <= 0) {
        var nextInt = Math.max(0.044, 0.095 - state.autoSweep.stepNum * 0.006);
        state.autoSweep.timer = nextInt;
        stepAutoSweep(nowMs);
      }
    }

    if (state.baitFlashUntil > 0 && state.clock >= state.baitFlashUntil) {
      state.baitFlashUntil = 0;
      if (hudExtraChip) hudExtraChip.classList.remove('bonus-flash');
    }

    var modalOpen = !!getOpenModalEl();
    var escapeAnimPlaying = state.anim.active && state.anim.kind === 'escape';
    var sweepPlaying = state.autoSweep.active;
    if (state.mode === 'blitz' && state.screen === 'playing' && !document.hidden && !modalOpen && !escapeAnimPlaying && !sweepPlaying) {
      state.blitzTimeLeft = Math.max(0, state.blitzTimeLeft - realDt);
      var secCeil = Math.ceil(state.blitzTimeLeft);
      if (secCeil <= 5 && secCeil > 0 && secCeil < state.lastTickSec) {
        state.lastTickSec = secCeil;
        Audio.playTick(secCeil <= 3);
      }
      hudTimerAccum += realDt;
      if (hudTimerAccum >= 0.08) {
        hudTimerAccum = 0;
        hudExtraVal.textContent = state.blitzTimeLeft.toFixed(1) + 's';
        var isUrg = state.blitzTimeLeft <= 8;
        if (isUrg) hudExtraChip.classList.add('urgent');
        else hudExtraChip.classList.remove('urgent');
        Audio.setBgmMood(state.mood, state.sealed, isUrg);
      }
      if (state.blitzTimeLeft <= 0) {
        handleLoss('timeout');
      }
    }

    render(nowMs);
    frameId = window.requestAnimationFrame(tick);
  }

  // =========================================================================
  // Pointer (Subpixel-Exact Touch Aim-Preview + Slide-to-Cancel + Instant Mouse) & Keyboard
  // =========================================================================
  function getOpenModalEl() {
    if (modalPoster && !modalPoster.classList.contains('hidden')) return modalPoster;
    if (modalSettings && !modalSettings.classList.contains('hidden')) return modalSettings;
    return null;
  }

  function trapModalTab(modalEl, ev) {
    if (!modalEl) return;
    var nodes = modalEl.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent !== null) list.push(nodes[i]);
    }
    if (list.length === 0) return;
    var first = list[0];
    var last = list[list.length - 1];
    if (ev.shiftKey) {
      if (document.activeElement === first || !modalEl.contains(document.activeElement)) {
        ev.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last || !modalEl.contains(document.activeElement)) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  function blurActiveButton() {
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    } catch (e) {}
  }

  function getCanvasCoords(ev) {
    var rect = canvas.getBoundingClientRect();
    var scaleX = rect.width > 0 ? (metrics.w / rect.width) : 1;
    var scaleY = rect.height > 0 ? (metrics.h / rect.height) : 1;
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY
    };
  }

  function clearTouchAim(pointerId) {
    if (!state.touchAim.active) return;
    if (pointerId !== undefined && state.touchAim.pointerId !== pointerId) return;
    var pid = state.touchAim.pointerId;
    state.touchAim.active = false;
    state.touchAim.pointerId = -1;
    state.touchAim.cell = null;
    state.touchAim.moved = false;
    try {
      if (pid >= 0 && canvas.hasPointerCapture && canvas.hasPointerCapture(pid)) {
        canvas.releasePointerCapture(pid);
      }
    } catch (e) {}
  }

  canvas.addEventListener('pointermove', function (ev) {
    if (state.touchAim.active && ev.pointerId === state.touchAim.pointerId) {
      if (state.screen !== 'playing') {
        clearTouchAim(ev.pointerId);
        return;
      }
      var tpt = getCanvasCoords(ev);
      var nextCell = pixelToCell(tpt.x, tpt.y);
      var prev = state.touchAim.cell;
      var changed = (!prev && !!nextCell) || (!!prev && !nextCell) ||
        (!!prev && !!nextCell && (prev.r !== nextCell.r || prev.c !== nextCell.c));
      if (changed) {
        state.touchAim.cell = nextCell;
        state.touchAim.moved = true;
        if (nextCell) {
          Audio.playTick(false);
          triggerHaptic(5, false);
        }
      }
      return;
    }
    if (ev.pointerType === 'mouse' && (state.screen === 'playing' || state.screen === 'start')) {
      var dxM = state.lastPointerX >= 0 ? Math.abs(ev.clientX - state.lastPointerX) : 99;
      var dyM = state.lastPointerY >= 0 ? Math.abs(ev.clientY - state.lastPointerY) : 99;
      state.lastPointerX = ev.clientX;
      state.lastPointerY = ev.clientY;
      var pt = getCanvasCoords(ev);
      state.hoverCell = pixelToCell(pt.x, pt.y);
      if (dxM > 2 || dyM > 2) {
        state.cursorVisible = false;
      }
    }
  });

  canvas.addEventListener('pointerleave', function () {
    state.hoverCell = null;
  });

  canvas.addEventListener('pointerdown', function (ev) {
    if (ev.isPrimary === false) return;
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (getOpenModalEl()) return;
    if (isBoardInputLocked()) return;
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();

    var pt = getCanvasCoords(ev);

    // 0-Second Click-Board-To-Start! Compute hex BEFORE layout transition!
    if (state.screen === 'start') {
      var startCell = pixelToCell(pt.x, pt.y);
      if (!startCell) return;
      state.mode = 'campaign';
      state.screen = 'playing';
      state.quipCounter = 0;
      state.hoverCell = null;
      overlayStart.classList.add('hidden');
      overlayResult.classList.add('hidden');
      syncScreenLayout();
      refreshBoardAnalysis(true);
      updateHUD();
      if (state.grid[startCell.r][startCell.c] === 0 && !(startCell.r === state.pos.r && startCell.c === state.pos.c)) {
        state.cursorCell = { r: startCell.r, c: startCell.c };
        tryPlaceWall(startCell.r, startCell.c);
      } else {
        state.squashX = 1.22;
        state.squashY = 0.80;
        Audio.playUI();
        setBubble(pickMoodQuip(state.mood), 1.8);
      }
      return;
    }

    if (state.screen !== 'playing') return;
    var cell = pixelToCell(pt.x, pt.y);
    if (!cell) return;

    // Touch Aim-Preview + Finger-Offset Crosshair + Slide-to-Cancel on real touch screens!
    if (ev.pointerType === 'touch') {
      if (state.autoSweep.active) return;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      state.touchAim.active = true;
      state.touchAim.pointerId = ev.pointerId;
      state.touchAim.cell = cell;
      state.touchAim.moved = false;
      state.cursorVisible = false;
      triggerHaptic(5, false);
      return;
    }

    // Mouse / Pen: 0ms instant placement on pointerdown
    state.cursorCell = { r: cell.r, c: cell.c };
    tryPlaceWall(cell.r, cell.c);
  });

  canvas.addEventListener('pointerup', function (ev) {
    if (!state.touchAim.active || ev.pointerId !== state.touchAim.pointerId) return;
    var targetCell = state.touchAim.cell;
    clearTouchAim(ev.pointerId);
    if (isBoardInputLocked()) return;
    if (state.screen === 'playing' && targetCell) {
      state.cursorCell = { r: targetCell.r, c: targetCell.c };
      tryPlaceWall(targetCell.r, targetCell.c);
    }
  });

  canvas.addEventListener('pointercancel', function (ev) {
    clearTouchAim(ev.pointerId);
  });

  canvas.addEventListener('lostpointercapture', function (ev) {
    clearTouchAim(ev.pointerId);
  });

  var lastNavRepeatMs = 0;

  window.addEventListener('keydown', function (ev) {
    hasUserGesture = true;
    var key = ev.key;

    // Modal priority gate: Escape closes + restores focus, Tab traps focus, Space/Enter natively clicks modal buttons!
    var openModal = getOpenModalEl();
    if (openModal) {
      if (key === 'Escape') {
        ev.preventDefault();
        Audio.playUI();
        if (openModal === modalPoster) closePosterModal();
        else closeSettingsModal();
      } else if (key === 'Tab') {
        trapModalTab(openModal, ev);
      }
      return;
    }

    var isDirKey = (
      key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' ||
      key === 'w' || key === 'W' || key === 's' || key === 'S' ||
      key === 'a' || key === 'A' || key === 'd' || key === 'D'
    );
    var isActionKey = (key === ' ' || key === 'Spacebar' || key === 'Enter');

    // Never hijack Space/Enter when user tabbed onto a specific button inside Start or Result cards!
    var activeBtn = (document.activeElement && document.activeElement.tagName === 'BUTTON') ? document.activeElement : null;
    if (isActionKey && activeBtn) {
      if ((state.screen === 'start' && overlayStart && overlayStart.contains(activeBtn)) ||
          ((state.screen === 'won' || state.screen === 'lost') && overlayResult && overlayResult.contains(activeBtn))) {
        return;
      }
    }

    if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' || key === ' ' || key === 'Spacebar') {
      ev.preventDefault();
    }

    if (ev.repeat) {
      if (!(state.screen === 'playing' && isDirKey)) {
        return;
      }
      var nowRep = Date.now();
      if (nowRep - lastNavRepeatMs < 85) return;
      lastNavRepeatMs = nowRep;
    }

    if (key === 'Escape') {
      if (state.doubleSealArmed || state.decoyArmed) {
        state.doubleSealArmed = false;
        state.decoyArmed = false;
        updateHUD();
      }
      return;
    }

    if (key === 'r' || key === 'R') {
      if (state.screen === 'start') return;
      blurActiveButton();
      Audio.init();
      Audio.playUI();
      restartCurrent();
      return;
    }

    if (key === 'm' || key === 'M') {
      toggleMute();
      return;
    }

    if (key === 'b' || key === 'B') {
      toggleBgm();
      return;
    }

    if (key === 'z' || key === 'Z') {
      if (state.screen === 'playing') performUndo();
      return;
    }

    if (ev.code === 'KeyQ' || key === 'q' || key === 'Q') {
      if (state.screen === 'playing') {
        ev.preventDefault();
        blurActiveButton();
        toggleDoubleSeal();
      }
      return;
    }

    if (ev.code === 'KeyF' || key === 'f' || key === 'F') {
      if (state.screen === 'playing') {
        ev.preventDefault();
        blurActiveButton();
        toggleDecoy();
      }
      return;
    }

    if (ev.code === 'KeyE' || key === 'e' || key === 'E') {
      if (state.screen === 'playing' && state.sealed && !state.autoSweep.active) {
        ev.preventDefault();
        blurActiveButton();
        startAutoSweep();
      }
      return;
    }

    if (key === '1') { switchSkin('penguin'); return; }
    if (key === '2') { switchSkin('suanniao'); return; }
    if (key === '3') { switchSkin('hajimi'); return; }

    if (state.screen === 'start') {
      if (isActionKey) {
        ev.preventDefault();
        blurActiveButton();
        Audio.init();
        Audio.playUI();
        state.mode = 'campaign';
        initBoard();
        state.cursorVisible = true;
      }
      return;
    }

    if (state.screen === 'won' || state.screen === 'lost') {
      if (isActionKey) {
        ev.preventDefault();
        if (!overlayResult.classList.contains('hidden') && (Date.now() - state.resultShownAt >= 400)) {
          blurActiveButton();
          Audio.init();
          Audio.playUI();
          triggerResultPrimary();
        }
      }
      return;
    }

    if (state.screen === 'playing') {
      var dr = 0;
      var dc = 0;
      if (key === 'ArrowUp' || key === 'w' || key === 'W') dr = -1;
      else if (key === 'ArrowDown' || key === 's' || key === 'S') dr = 1;
      else if (key === 'ArrowLeft' || key === 'a' || key === 'A') dc = -1;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') dc = 1;

      if (dr !== 0 || dc !== 0) {
        if (!ev.repeat) lastNavRepeatMs = Date.now();
        state.cursorVisible = true;
        state.hoverCell = null;
        if (dc !== 0) {
          state.cursorCell.c = Math.max(0, Math.min(BOARD_SIZE - 1, state.cursorCell.c + dc));
          state.cursorAnchorX = cellX[state.cursorCell.r * BOARD_SIZE + state.cursorCell.c];
        } else if (dr !== 0) {
          if (state.cursorAnchorX === null) {
            state.cursorAnchorX = cellX[state.cursorCell.r * BOARD_SIZE + state.cursorCell.c];
          }
          var nextR = Math.max(0, Math.min(BOARD_SIZE - 1, state.cursorCell.r + dr));
          var bestCol = state.cursorCell.c;
          var bestDx = Infinity;
          for (var nc = 0; nc < BOARD_SIZE; nc++) {
            var dX = Math.abs(cellX[nextR * BOARD_SIZE + nc] - state.cursorAnchorX);
            if (dX < bestDx) {
              bestDx = dX;
              bestCol = nc;
            }
          }
          state.cursorCell.r = nextR;
          state.cursorCell.c = bestCol;
        }
        Audio.init();
        Audio.playUI();
        return;
      }

      if (isActionKey) {
        ev.preventDefault();
        blurActiveButton();
        if (isBoardInputLocked()) return;
        if (!state.cursorVisible) {
          state.cursorVisible = true;
          state.hoverCell = null;
          Audio.init();
          Audio.playUI();
          showBoardToast('键盘光标已激活 · 方向键/WASD移动 · 空格落障', '#0c4a6e', '#e0f2fe', 1600);
          return;
        }
        tryPlaceWall(state.cursorCell.r, state.cursorCell.c);
      }
    }
  });

  // =========================================================================
  // Button Actions
  // =========================================================================
  function switchSkin(skinId) {
    if (skinId !== 'penguin' && skinId !== 'suanniao' && skinId !== 'hajimi') return;
    hasUserGesture = true;
    Audio.init();
    Audio.playUI();
    state.skin = skinId;
    Audio.setSkin(skinId);
    SafeStore.setItem('skin', skinId);
    state.squashX = 1.24;
    state.squashY = 0.78;
    if (state.screen === 'won' || state.screen === 'lost') {
      refreshResultCardForSkin();
    } else if (state.screen !== 'start') {
      setBubble(pickMoodQuip(state.mood), 1.8);
    }
    updateHUD();
  }

  function toggleMute() {
    hasUserGesture = true;
    state.muted = !state.muted;
    Audio.setMuted(state.muted);
    SafeStore.setItem('muted', state.muted ? '1' : '0');
    if (!state.muted) {
      Audio.init();
      Audio.playUI();
    }
    updateHUD();
  }

  function toggleBgm() {
    hasUserGesture = true;
    Audio.init();
    Audio.playUI();
    state.bgmMuted = !state.bgmMuted;
    Audio.setBgmMuted(state.bgmMuted);
    SafeStore.setItem('bgmMuted', state.bgmMuted ? '1' : '0');
    updateHUD();
  }

  function openSettingsModal() {
    hasUserGesture = true;
    state.lastFocusBeforeModal = document.activeElement;
    Audio.init();
    Audio.playUI();
    renderLevelPicker();
    renderAchievements();
    modalSettings.classList.remove('hidden');
    if (modalBody) modalBody.scrollTop = 0;
    updateModalScrollFade();
    if (btnCloseSettings) {
      try { btnCloseSettings.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function closeSettingsModal() {
    if (!modalSettings || modalSettings.classList.contains('hidden')) return;
    modalSettings.classList.add('hidden');
    lockBoardInput(350);
    syncLifecycle();
    if (state.lastFocusBeforeModal && typeof state.lastFocusBeforeModal.focus === 'function') {
      try { state.lastFocusBeforeModal.focus({ preventScroll: true }); } catch (e) {}
    }
    state.lastFocusBeforeModal = null;
  }

  function restartCurrent() {
    lockBoardInput(350);
    if (state.mode === 'blitz') {
      state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
      if (state.screen === 'playing') {
        state.blitzStreak = 0;
      }
    }
    initBoard();
  }

  function triggerResultPrimary() {
    if (state.screen === 'won') {
      if (state.mode === 'campaign') {
        if (state.levelIndex < Data.CAMPAIGN_LEVELS.length - 1) {
          state.levelIndex++;
          initBoard();
        } else {
          state.mode = 'daily';
          initBoard();
        }
      } else if (state.mode === 'daily') {
        initBoard();
      } else {
        state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
        initBoard();
      }
    } else {
      restartCurrent();
    }
  }

  function triggerResultSecondary() {
    if (state.screen === 'won') {
      if (state.mode === 'campaign') {
        initBoard();
      } else if (state.mode === 'daily') {
        state.mode = 'blitz';
        state.blitzStreak = 0;
        state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
        initBoard();
      } else {
        state.blitzStreak = 0;
        state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
        initBoard();
      }
    } else {
      if (state.mode === 'campaign') {
        state.mode = 'daily';
        initBoard();
      } else {
        state.mode = 'campaign';
        initBoard();
      }
    }
  }

  btnStartCampaign.addEventListener('click', function () {
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();
    Audio.playUI();
    state.mode = 'campaign';
    initBoard();
  });

  btnStartBlitz.addEventListener('click', function () {
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();
    Audio.playUI();
    state.mode = 'blitz';
    state.blitzStreak = 0;
    state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
    initBoard();
  });

  if (btnStartDaily) {
    btnStartDaily.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      Audio.init();
      Audio.playUI();
      state.mode = 'daily';
      initBoard();
    });
  }

  btnResultPrimary.addEventListener('click', function () {
    if (!overlayResult || overlayResult.classList.contains('hidden')) return;
    if (Date.now() - state.resultShownAt < 450) return;
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();
    Audio.playUI();
    triggerResultPrimary();
  });

  btnResultRetry.addEventListener('click', function () {
    if (!overlayResult || overlayResult.classList.contains('hidden')) return;
    if (Date.now() - state.resultShownAt < 450) return;
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();
    Audio.playUI();
    triggerResultSecondary();
  });

  if (btnModeCampaign) {
    btnModeCampaign.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      Audio.init();
      Audio.playUI();
      var shouldInit = (state.mode !== 'campaign' || state.screen !== 'playing');
      state.mode = 'campaign';
      closeSettingsModal();
      if (shouldInit) {
        initBoard();
      } else {
        updateHUD();
      }
    });
  }

  if (btnModeDaily) {
    btnModeDaily.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      Audio.init();
      Audio.playUI();
      var shouldInit = (state.mode !== 'daily' || state.screen !== 'playing');
      state.mode = 'daily';
      closeSettingsModal();
      if (shouldInit) {
        initBoard();
      } else {
        updateHUD();
      }
    });
  }

  if (btnModeBlitz) {
    btnModeBlitz.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      Audio.init();
      Audio.playUI();
      var shouldInit = (state.mode !== 'blitz' || state.screen !== 'playing');
      state.mode = 'blitz';
      closeSettingsModal();
      if (shouldInit) {
        state.blitzStreak = 0;
        state.blitzSeed = makeFreshBlitzSeed(state.blitzSeed);
        initBoard();
      } else {
        updateHUD();
      }
    });
  }

  if (btnDecoy) {
    btnDecoy.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      toggleDecoy();
    });
  }

  if (btnDoubleSeal) {
    btnDoubleSeal.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      toggleDoubleSeal();
    });
  }

  if (btnUndo) {
    btnUndo.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      performUndo();
    });
  }

  if (btnAutoSweep) {
    btnAutoSweep.addEventListener('click', function () {
      hasUserGesture = true;
      blurActiveButton();
      startAutoSweep();
    });
  }

  btnRestart.addEventListener('click', function () {
    hasUserGesture = true;
    blurActiveButton();
    Audio.init();
    Audio.playUI();
    restartCurrent();
  });

  btnMute.addEventListener('click', function () {
    blurActiveButton();
    toggleMute();
  });

  btnSettings.addEventListener('click', openSettingsModal);
  if (btnStarProgress) btnStarProgress.addEventListener('click', openSettingsModal);
  if (hudModeChip) hudModeChip.addEventListener('click', openSettingsModal);

  btnCloseSettings.addEventListener('click', function () {
    Audio.playUI();
    closeSettingsModal();
  });

  modalSettings.addEventListener('click', function (ev) {
    if (ev.target === modalSettings) {
      closeSettingsModal();
    }
  });

  if (modalBody) {
    modalBody.addEventListener('scroll', updateModalScrollFade);
  }

  if (btnSavePoster) {
    btnSavePoster.addEventListener('click', function () {
      hasUserGesture = true;
      Audio.init();
      Audio.playUI();
      openPosterModal();
    });
  }

  if (btnClosePoster) {
    btnClosePoster.addEventListener('click', function () {
      Audio.playUI();
      closePosterModal();
    });
  }

  if (modalPoster) {
    modalPoster.addEventListener('click', function (ev) {
      if (ev.target === modalPoster) {
        closePosterModal();
      }
    });
  }

  if (btnPosterDone) {
    btnPosterDone.addEventListener('click', function () {
      hasUserGesture = true;
      Audio.init();
      Audio.playUI();
      closePosterModal();
    });
  }

  optMute.addEventListener('click', toggleMute);

  if (optBgm) {
    optBgm.addEventListener('click', toggleBgm);
  }

  optShake.addEventListener('click', function () {
    hasUserGesture = true;
    Audio.init();
    Audio.playUI();
    state.reduceShake = !state.reduceShake;
    camera.setReduced(state.reduceShake);
    hitStop.setReduced(state.reduceShake);
    SafeStore.setItem('reduceShake', state.reduceShake ? '1' : '0');
    updateHUD();
  });

  optFlash.addEventListener('click', function () {
    hasUserGesture = true;
    Audio.init();
    Audio.playUI();
    state.reduceFlash = !state.reduceFlash;
    flasher.setReduced(state.reduceFlash);
    SafeStore.setItem('reduceFlash', state.reduceFlash ? '1' : '0');
    updateHUD();
  });

  for (var sbIdx = 0; sbIdx < skinButtons.length; sbIdx++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        blurActiveButton();
        switchSkin(btn.getAttribute('data-skin'));
      });
    })(skinButtons[sbIdx]);
  }

  window.addEventListener('resize', resizeCanvas);
  document.addEventListener('visibilitychange', syncLifecycle);
  window.addEventListener('pagehide', function () { pageHidden = true; syncLifecycle(); });
  window.addEventListener('pageshow', function () { pageHidden = false; syncLifecycle(); });
  window.addEventListener('blur', function () { windowBlurred = true; syncLifecycle(); });
  window.addEventListener('focus', function () { windowBlurred = false; syncLifecycle(); });
  window.addEventListener('orientationchange', function () {
    setTimeout(resizeCanvas, 80);
  });

  // =========================================================================
  // Boot
  // =========================================================================
  initBoard({ keepStartScreen: true });
  renderLevelPicker();
  renderAchievements();
  setTimeout(function () {
    try {
      AI.generateDailyBoard(state.dailyInfo);
    } catch (e) {}
  }, 600);
  syncLifecycle();
})();

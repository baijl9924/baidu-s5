(function (global) {
  'use strict';

  var Data = global.S5Data;
  var AI = global.S5AI;
  var AudioSys = global.S5Audio;
  var Juice = global.S5Juice;
  var STAGE = Data.STAGE;
  var COLORS = Data.COLORS;
  var COLOR_KEYS = Data.COLOR_KEYS;
  var LEVELS = Data.LEVELS;

  var STORE_KEY = 's5_screw_deadline_v1';

  var ICON_SOUND_ON = '<svg class="icon-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>';
  var ICON_SOUND_OFF = '<svg class="icon-svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"></polygon><line x1="22" y1="9" x2="16" y2="15" stroke="#D92D42" stroke-width="2.4"></line><line x1="16" y1="9" x2="22" y2="15" stroke="#D92D42" stroke-width="2.4"></line></svg>';

  // ---- SafeStore (appInfo.rights: [4] strict fail-closed compliance) ----
  var SafeStore = (function () {
    var mem = {};

    function isRightsAllowed() {
      try {
        if (typeof window !== 'undefined' && typeof window.appInfo !== 'undefined') {
          if (!window.appInfo || !Array.isArray(window.appInfo.rights)) {
            return false;
          }
          return window.appInfo.rights.indexOf(4) !== -1 || window.appInfo.rights.indexOf('4') !== -1;
        }
      } catch (e) {
        return false;
      }
      return true;
    }

    function getLocalStorageSafe() {
      if (!isRightsAllowed()) return null;
      try {
        var ls = window.localStorage;
        if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
          return ls;
        }
      } catch (e) {}
      return null;
    }

    return {
      load: function (defaults) {
        var out = {};
        var k;
        for (k in defaults) {
          if (Object.prototype.hasOwnProperty.call(defaults, k)) {
            out[k] = defaults[k];
          }
        }
        var raw = null;
        var ls = getLocalStorageSafe();
        if (ls) {
          try {
            raw = ls.getItem(STORE_KEY);
          } catch (e) {
            raw = mem[STORE_KEY] || null;
          }
        } else {
          raw = mem[STORE_KEY] || null;
        }
        if (raw) {
          try {
            var parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              for (k in defaults) {
                if (Object.prototype.hasOwnProperty.call(parsed, k) && typeof parsed[k] === typeof defaults[k]) {
                  out[k] = parsed[k];
                }
              }
            }
          } catch (e2) {}
        }
        return out;
      },
      save: function (obj) {
        var serialized = '';
        try {
          serialized = JSON.stringify(obj);
        } catch (e) {
          return;
        }
        mem[STORE_KEY] = serialized;
        var ls = getLocalStorageSafe();
        if (ls) {
          try {
            ls.setItem(STORE_KEY, serialized);
          } catch (e2) {}
        }
      }
    };
  })();

  var prefs = SafeStore.load({
    bestScore: 0,
    unlockedLevel: 0,
    endlessBest: 0,
    muted: false,
    reduceShake: false,
    reduceFlash: false
  });

  // ---- DOM references ----
  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
  var stageWrap = document.getElementById('stageWrap');
  var hudLevel = document.getElementById('hudLevel');
  var hudScore = document.getElementById('hudScore');
  var btnMute = document.getElementById('btnMute');
  var btnRestartTop = document.getElementById('btnRestartTop');
  var btnSettings = document.getElementById('btnSettings');
  var directorBar = document.getElementById('directorBar');
  var directorMood = document.getElementById('directorMood');
  var directorQuip = document.getElementById('directorQuip');
  var directorStatus = document.getElementById('directorStatus');
  var directorMeta = document.getElementById('directorMeta');
  var hudClock = document.getElementById('hudClock');
  var hudRescue = document.getElementById('hudRescue');
  var btnRescueGiveUp = document.getElementById('btnRescueGiveUp');
  var titleOverlay = document.getElementById('titleOverlay');
  var openingCoach = document.getElementById('openingCoach');
  var btnStart = document.getElementById('btnStart');
  var titleLevelStrip = document.getElementById('titleLevelStrip');
  var titleBestStrip = document.getElementById('titleBestStrip');
  var btnPropOpen3 = document.getElementById('btnPropOpen3');
  var btnPropPack1 = document.getElementById('btnPropPack1');
  var btnPropClear = document.getElementById('btnPropClear');
  var cntOpen3 = document.getElementById('cntOpen3');
  var cntPack1 = document.getElementById('cntPack1');
  var cntClear = document.getElementById('cntClear');
  var resultModal = document.getElementById('resultModal');
  var resultPanel = document.getElementById('resultPanel');
  var resVerifyCode = document.getElementById('resVerifyCode');
  var resStamp = document.getElementById('resStamp');
  var resGpaNum = document.getElementById('resGpaNum');
  var resGpaTag = document.getElementById('resGpaTag');
  var resultBadge = document.getElementById('resultBadge');
  var resultTitle = document.getElementById('resultTitle');
  var resultQuip = document.getElementById('resultQuip');
  var resStamps = document.getElementById('resStamps');
  var resScore = document.getElementById('resScore');
  var resBoxes = document.getElementById('resBoxes');
  var resRank = document.getElementById('resRank');
  var resMechRow = document.getElementById('resMechRow');
  var resNextTitle = document.getElementById('resNextTitle');
  var resNextPct = document.getElementById('resNextPct');
  var resNextBar = document.getElementById('resNextBar');
  var btnResultPrimary = document.getElementById('btnResultPrimary');
  var btnResultRetry = document.getElementById('btnResultRetry');
  var settingsModal = document.getElementById('settingsModal');
  var settingsHeading = document.getElementById('settingsHeading');
  var btnCloseSettings = document.getElementById('btnCloseSettings');
  var btnResumePlay = document.getElementById('btnResumePlay');
  var toggleMute = document.getElementById('toggleMute');
  var toggleShake = document.getElementById('toggleShake');
  var toggleFlash = document.getElementById('toggleFlash');
  var settingsLevelGrid = document.getElementById('settingsLevelGrid');
  var restartModal = document.getElementById('restartModal');
  var restartConfirmDesc = document.getElementById('restartConfirmDesc');
  var btnCloseRestart = document.getElementById('btnCloseRestart');
  var btnRestartCancel = document.getElementById('btnRestartCancel');
  var btnRestartConfirm = document.getElementById('btnRestartConfirm');

  // Desktop Right Workshop Control Console DOM references
  var deskProgressCard = document.getElementById('deskProgressCard');
  var deskProgressLabel = document.getElementById('deskProgressLabel');
  var deskEnergyLabel = document.getElementById('deskEnergyLabel');
  var deskProgressFill = document.getElementById('deskProgressFill');
  var deskVipStrip = document.getElementById('deskVipStrip');
  var deskVipCount = document.getElementById('deskVipCount');
  var deskVipScrews = document.getElementById('deskVipScrews');
  var deskBoxesHint = document.getElementById('deskBoxesHint');
  var deskStagingCount = document.getElementById('deskStagingCount');
  var deskStagingRail = document.getElementById('deskStagingRail');
  var deskBoxLockBtn = document.getElementById('deskBoxLockBtn');
  var deskBoxEls = [];
  for (var dbIdx = 0; dbIdx < 3; dbIdx++) {
    deskBoxEls.push({
      root: document.getElementById('deskBox' + dbIdx),
      mark: document.getElementById('deskBoxMark' + dbIdx),
      badge: document.getElementById('deskBoxBadge' + dbIdx),
      count: document.getElementById('deskBoxCount' + dbIdx),
      holes: [
        document.getElementById('deskBoxHole' + dbIdx + '_0'),
        document.getElementById('deskBoxHole' + dbIdx + '_1'),
        document.getElementById('deskBoxHole' + dbIdx + '_2')
      ],
      rushTrack: document.getElementById('deskBoxRushTrack' + dbIdx),
      rushFill: document.getElementById('deskBoxRushFill' + dbIdx),
      sealed: document.getElementById('deskBoxSealed' + dbIdx),
      done: document.getElementById('deskBoxDone' + dbIdx)
    });
  }
  var deskHoleEls = [];
  for (var dhIdx = 0; dhIdx < 5; dhIdx++) {
    deskHoleEls.push(document.getElementById('deskHole' + dhIdx));
  }

  var DESK_VIEW = { X: 0, Y: 148, W: 360, H: 372 };
  var desktopWorkbenchMode = false;
  var deskSyncCache = {
    progKey: '',
    progScale: '',
    vipKey: '',
    boxes: ['', '', ''],
    rushScale: ['', '', ''],
    stagingKey: ''
  };

  var COLOR_MARK_SVG = {
    cross: '<svg viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><line x1="3.5" y1="3.5" x2="12.5" y2="12.5"></line><line x1="12.5" y1="3.5" x2="3.5" y2="12.5"></line></svg>',
    slot: '<svg viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"><line x1="3" y1="8" x2="13" y2="8"></line></svg>',
    triangle: '<svg viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linejoin="round"><polygon points="8,3 13,12.5 3,12.5"></polygon></svg>',
    diamond: '<svg viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linejoin="round"><polygon points="8,2.5 13.5,8 8,13.5 2.5,8"></polygon></svg>',
    circle: '<svg viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" stroke-width="2.3"><circle cx="8" cy="8" r="4.5"></circle></svg>'
  };

  function computeDesktopWorkbenchMode() {
    return typeof window !== 'undefined' && window.innerWidth >= 960 && window.innerWidth > window.innerHeight;
  }

  function getStageViewport() {
    if (desktopWorkbenchMode) {
      return { ox: DESK_VIEW.X, oy: DESK_VIEW.Y, w: DESK_VIEW.W, h: DESK_VIEW.H };
    }
    return { ox: 0, oy: 0, w: STAGE.W, h: STAGE.H };
  }

  function makeUiScrewHtml(colorKey) {
    var col = COLORS[colorKey] || COLORS.coral;
    var svg = COLOR_MARK_SVG[col.mark] || COLOR_MARK_SVG.circle;
    return '<span class="ui-screw" data-color="' + col.key + '">' + svg + '</span>';
  }

  function triggerDesktopBoxPop(slotIndex) {
    if (!desktopWorkbenchMode) return;
    var entry = deskBoxEls[slotIndex];
    if (!entry || !entry.root) return;
    entry.root.classList.remove('is-pop');
    // Schedule on next animation frame to avoid synchronous layout reflow
    requestAnimationFrame(function () {
      if (entry.root) entry.root.classList.add('is-pop');
    });
  }

  // ---- Engine state & zero-GC pools ----
  var camera = new Juice.TraumaCamera();
  var hitStop = new Juice.HitStopController();
  var flasher = new Juice.FlashLimiter();
  var particles = new Juice.ParticlePool(180);
  var trails = new Juice.TrailPool(16, 7);
  var comboTracker = new Juice.ComboTracker(3.5);
  var floatTexts = new Juice.FloatTextPool(32);
  var boxSprings = [new Juice.SpringScale(), new Juice.SpringScale(), new Juice.SpringScale()];
  var stagingSprings = [
    new Juice.SpringScale(), new Juice.SpringScale(), new Juice.SpringScale(),
    new Juice.SpringScale(), new Juice.SpringScale()
  ];

  var screenMode = 'title'; // 'title' | 'playing' | 'won' | 'lost'
  var currentLevelIndex = 0;
  var currentLevelData = null;
  var state = null;
  var score = 0;
  var levelScore = 0;
  var lastDisplayedScore = 0;
  var levelStartScore = 0;
  var quipSeq = 0;
  var hoverScrewId = null;
  var pressedScrewId = null;
  var keyboardFocusId = null;
  var activePointer = null;
  var pendingTapBuffer = null;
  var canvasScale = 1;
  var canvasDpr = 1;
  var renderScale = 1;
  var lastFrameMs = Juice.nowMs();
  var elapsedSec = 0;
  var levelElapsedSec = 0;
  var lastClockSec = -1;
  var pendingResultTimer = 0;
  var pendingResultKind = null;
  var directorInfo = { mood: 'CHILL', text: '', statusLabel: 'AI导演：心流控局中' };
  var lv1GuideStepsLeft = 3;
  var screwById = {};
  var plateById = {};
  var feverIntensity = 0;
  var feverDomActive = false;
  var feverMeter = 0; // 0..100 charge
  var feverOverdriveTimer = 0; // 0..6.5s active Overdrive window
  var FEVER_OVERDRIVE_DUR = 6.5;
  var boxRushTimers = [null, null, null]; // { t, max, color, delay, announced }
  var resultRollup = null;
  var levelRunStats = {
    propsUsed: 0,
    peakStaging: 0,
    maxCombo: 0,
    rescueSaved: false,
    blindsRevealed: 0,
    chainsBroken: 0,
    sealsShattered: 0,
    feverCount: 0,
    rushCleared: 0,
    rushExpired: 0,
    rushDebtCleared: 0,
    magnetPulled: 0
  };

  // Lifecycle state
  var rafId = null;
  var loopPaused = false;
  var resizeRaf = null;
  var scorePopTimer = null;
  var coachHideTimer = null;

  // Presentation overlays (never mutate logical Mod-3 state!)
  var flightAnims = [];
  var inFlightIds = {};
  var sealedGhosts = [];
  var nextGhostId = 1;
  var boxEnterTimers = [0, 0, 0];
  var boxPulseTimers = [0, 0, 0];
  var boxRescueBadges = [null, null, null];
  var blockerFlashTimers = {};
  var hintScrewTimers = {};
  var screwRattleTimers = {};
  var drillFlashes = [];
  var plateVisualHolds = {};
  var plateHingeAlphas = {};

  // Special mechanic synced visual state
  var blindVisualHidden = {};
  var blindReveals = {};
  var chainVisualLocked = {};
  var chainStrainTimers = {};
  var chainShatters = [];
  var sealVisualHits = {};
  var sealCracks = [];

  // Reusable per-frame arrays (zero GC churn)
  var reusableAccScrews = [];
  var reusableAccPlates = [];
  var reusableActiveColors = {};
  var reusableOpenColorCounts = {};

  // Offscreen high-DPR caches (60fps DPR2 engine even on Lv5 5-layer towers!)
  var bgCacheCanvas = null;
  var bgCacheKey = '';
  var feverGlowCanvas = null;
  var toolboxSpriteCache = {};
  var toolboxCacheKey = '';
  var boardStaticCanvas = null;
  var boardStaticKey = '';
  var boardStaticDirty = true;
  var boardStaticSplitLayer = -2;
  var boardStaticHasChains = false;
  var boardStaticHasOpenPass2 = false;
  var boardStaticHingeCount = -1;
  var visTopologyVersion = 1;
  var cachedVisVersion = -1;
  var plateBoardScrews = {};
  var screwSpriteCache = {};
  var screwCacheKey = '';
  var plateSpriteCache = {};

  function invalidateBoardVisualCache() {
    visTopologyVersion++;
    boardStaticDirty = true;
  }

  function releaseBoardStaticCache() {
    if (boardStaticCanvas) {
      boardStaticCanvas.width = 0;
      boardStaticCanvas.height = 0;
      boardStaticCanvas = null;
    }
    boardStaticKey = '';
    boardStaticDirty = true;
    boardStaticSplitLayer = -2;
    boardStaticHasChains = false;
    boardStaticHasOpenPass2 = false;
    boardStaticHingeCount = -1;
  }

  // ---- Offscreen Canvas Utilities ----
  function makeOffscreen(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function releaseBgCache() {
    if (bgCacheCanvas) {
      bgCacheCanvas.width = 0;
      bgCacheCanvas.height = 0;
      bgCacheCanvas = null;
    }
    if (feverGlowCanvas) {
      feverGlowCanvas.width = 0;
      feverGlowCanvas.height = 0;
      feverGlowCanvas = null;
    }
    bgCacheKey = '';
  }

  function releaseToolboxSprites() {
    for (var k in toolboxSpriteCache) {
      if (Object.prototype.hasOwnProperty.call(toolboxSpriteCache, k)) {
        var entry = toolboxSpriteCache[k];
        if (entry && entry.canvas) {
          entry.canvas.width = 0;
          entry.canvas.height = 0;
        }
      }
    }
    toolboxSpriteCache = {};
    toolboxCacheKey = '';
  }

  function releasePlateSprites() {
    for (var k in plateSpriteCache) {
      if (Object.prototype.hasOwnProperty.call(plateSpriteCache, k)) {
        var entry = plateSpriteCache[k];
        if (entry && entry.canvas) {
          entry.canvas.width = 0;
          entry.canvas.height = 0;
        }
      }
    }
    plateSpriteCache = {};
  }

  function releaseScrewSprites() {
    for (var k in screwSpriteCache) {
      if (Object.prototype.hasOwnProperty.call(screwSpriteCache, k)) {
        var entry = screwSpriteCache[k];
        if (entry && entry.canvas) {
          entry.canvas.width = 0;
          entry.canvas.height = 0;
        }
      }
    }
    screwSpriteCache = {};
    screwCacheKey = '';
  }

  // ---- Geometry coordinate helpers ----
  function getBoxRect(slotIndex) {
    if (desktopWorkbenchMode) {
      return {
        x: STAGE.BOARD_X + 20 + slotIndex * 98,
        y: STAGE.BOARD_Y + 14,
        w: 96,
        h: 48
      };
    }
    return {
      x: STAGE.BOX_START_X + slotIndex * (STAGE.BOX_W + STAGE.BOX_GAP),
      y: STAGE.BOX_Y,
      w: STAGE.BOX_W,
      h: STAGE.BOX_H
    };
  }

  function getBoxHolePos(slotIndex, holeIndex) {
    if (desktopWorkbenchMode) {
      return {
        x: STAGE.W + 18,
        y: DESK_VIEW.Y + 72 + slotIndex * 46
      };
    }
    var r = getBoxRect(slotIndex);
    return {
      x: r.x + 23 + holeIndex * 28,
      y: r.y + 44
    };
  }

  function getStagingPos(idx) {
    var clamped = Math.max(0, Math.min(STAGE.STAGING_MAX - 1, idx));
    if (desktopWorkbenchMode) {
      return {
        x: STAGE.W + 18,
        y: DESK_VIEW.Y + 238 + clamped * 15
      };
    }
    return {
      x: 60 + clamped * 60,
      y: STAGE.STAGING_Y + STAGE.STAGING_H * 0.5
    };
  }

  function getReserveSlotPos(idx) {
    var clamped = Math.max(0, Math.min(5, idx));
    if (desktopWorkbenchMode) {
      return {
        x: STAGE.W + 18,
        y: DESK_VIEW.Y + 26
      };
    }
    return {
      x: 249 + clamped * 15,
      y: STAGE.RESERVE_Y + STAGE.RESERVE_H * 0.5
    };
  }

  function savePrefs() {
    SafeStore.save(prefs);
  }

  function toggleMuteState() {
    prefs.muted = !prefs.muted;
    applyPrefsToSystems();
    savePrefs();
    if (!prefs.muted) {
      AudioSys.init();
      AudioSys.playClick();
    }
  }

  function applyPrefsToSystems() {
    AudioSys.setMuted(prefs.muted);
    camera.reduceShake = !!prefs.reduceShake;
    hitStop.disabled = !!prefs.reduceShake;
    flasher.reduceFlash = !!prefs.reduceFlash;
    if (document.body) {
      document.body.classList.toggle('reduce-flash', !!prefs.reduceFlash);
      document.body.classList.toggle('reduce-shake', !!prefs.reduceShake);
    }
    btnMute.innerHTML = prefs.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    btnMute.setAttribute('aria-label', prefs.muted ? '取消静音' : '开启静音');
    updateToggleUI(toggleMute, prefs.muted);
    updateToggleUI(toggleShake, prefs.reduceShake);
    updateToggleUI(toggleFlash, prefs.reduceFlash);
  }

  function updateToggleUI(btn, val) {
    btn.setAttribute('aria-checked', val ? 'true' : 'false');
    btn.textContent = val ? '开启' : '关闭';
  }

  function blurActiveElement() {
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    } catch (e) {}
  }

  function setDirector(eventType, context) {
    quipSeq++;
    var ctxObj = context || {};
    ctxObj.seq = quipSeq;
    directorInfo = AI.pickDirectorQuip(state, eventType, ctxObj);
    directorQuip.textContent = directorInfo.text;
    directorStatus.textContent = directorInfo.statusLabel;
    directorBar.className = 'director-bar mood-' + directorInfo.mood.toLowerCase();
    var moodLabels = {
      CHILL: '工坊搭子',
      HYPE: '狂飙中',
      SWEAT: '稳住别慌',
      PANIC: '高能预警',
      RESCUE: '急救窗口',
      WIN: '满绩封神',
      LOSE: '暂存爆仓'
    };
    directorMood.textContent = moodLabels[directorInfo.mood] || '工坊搭子';
  }

  function syncBodyModeClass() {
    if (!document.body) return;
    if (screenMode === 'title') {
      document.body.classList.add('mode-title');
    } else {
      document.body.classList.remove('mode-title');
    }
  }

  function addScore(points) {
    if (!points) return;
    levelScore += points;
    score += points;
  }

  function formatClock(sec) {
    var total = Math.max(0, Math.floor(sec || 0));
    var mm = Math.floor(total / 60);
    var ss = total % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function syncClockDisplay(force) {
    if (!hudClock) return;
    var secInt = Math.max(0, Math.floor(levelElapsedSec));
    if (!force && secInt === lastClockSec) return;
    lastClockSec = secInt;
    hudClock.textContent = formatClock(secInt);
  }

  function showOpeningCoach() {
    if (!openingCoach) return;
    if (coachHideTimer !== null) {
      clearTimeout(coachHideTimer);
      coachHideTimer = null;
    }
    openingCoach.classList.remove('coach-fading', 'hidden');
  }

  function dismissOpeningCoach(immediate) {
    if (!openingCoach) return;
    if (coachHideTimer !== null) {
      clearTimeout(coachHideTimer);
      coachHideTimer = null;
    }
    if (immediate) {
      openingCoach.classList.remove('coach-fading');
      openingCoach.classList.add('hidden');
      return;
    }
    if (openingCoach.classList.contains('hidden')) return;
    openingCoach.classList.add('coach-fading');
    coachHideTimer = setTimeout(function () {
      coachHideTimer = null;
      if (openingCoach) {
        openingCoach.classList.add('hidden');
        openingCoach.classList.remove('coach-fading');
      }
    }, 360);
  }

  function clearInputInteraction() {
    activePointer = null;
    pressedScrewId = null;
    pendingTapBuffer = null;
  }

  function openSettingsModal() {
    if (pendingResultKind !== null) return;
    clearInputInteraction();
    if (restartModal) restartModal.classList.add('hidden');
    AudioSys.init();
    AudioSys.playClick();
    AudioSys.resetTension();
    if (settingsHeading) {
      settingsHeading.textContent = screenMode === 'playing' ? '已暂停 · 工坊设置 & 选关' : '工坊设置 & 选关';
    }
    if (btnResumePlay) {
      btnResumePlay.classList.toggle('hidden', screenMode !== 'playing');
    }
    renderLevelSelectors();
    settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    if (!settingsModal) return;
    settingsModal.classList.add('hidden');
    blurActiveElement();
    var now = Juice.nowMs();
    lastFrameMs = now;
    camera.lastTime = now;
  }

  // ---- Level Loading & Reset ----
  function loadLevel(levelIdx, startPlaying, scoreMode) {
    currentLevelIndex = Math.max(0, levelIdx);
    levelScore = 0;

    if (currentLevelIndex === 0 || scoreMode === 'fresh') {
      levelStartScore = 0;
      score = 0;
    } else if (scoreMode === 'advance') {
      levelStartScore = score;
    } else {
      score = levelStartScore;
    }
    lastDisplayedScore = 0;

    if (scorePopTimer !== null) {
      clearTimeout(scorePopTimer);
      scorePopTimer = null;
      if (hudScore) hudScore.classList.remove('pop');
    }
    clearInputInteraction();
    releasePlateSprites();

    currentLevelData = AI.generateLevel(currentLevelIndex);
    state = AI.createGameState(currentLevelData);
    screwById = {};
    plateById = {};
    lv1GuideStepsLeft = currentLevelIndex === 0 ? 3 : 0;
    hoverScrewId = null;
    keyboardFocusId = null;
    levelElapsedSec = 0;
    lastClockSec = -1;
    pendingResultTimer = 0;
    pendingResultKind = null;
    resultRollup = null;
    feverIntensity = 0;
    feverMeter = 0;
    feverOverdriveTimer = 0;
    boxRushTimers = [null, null, null];
    if (feverDomActive && document.body) {
      document.body.classList.remove('is-fever');
    }
    feverDomActive = false;
    AudioSys.resetTension();
    levelRunStats = {
      propsUsed: 0,
      peakStaging: 0,
      maxCombo: 0,
      rescueSaved: false,
      blindsRevealed: 0,
      chainsBroken: 0,
      sealsShattered: 0,
      feverCount: 0,
      rushCleared: 0,
      rushExpired: 0,
      rushDebtCleared: 0,
      magnetPulled: 0
    };
    if (resStamp) {
      resStamp.classList.remove('stamp-slam', 'stamp-pending');
    }
    if (resultPanel) {
      resultPanel.classList.remove('panel-thud');
    }
    flightAnims.length = 0;
    inFlightIds = {};
    sealedGhosts.length = 0;
    drillFlashes.length = 0;
    blockerFlashTimers = {};
    hintScrewTimers = {};
    screwRattleTimers = {};
    plateVisualHolds = {};
    plateHingeAlphas = {};
    blindVisualHidden = {};
    blindReveals = {};
    chainVisualLocked = {};
    chainStrainTimers = {};
    chainShatters.length = 0;
    sealVisualHits = {};
    sealCracks.length = 0;
    boxEnterTimers = [0.22, 0.22, 0];
    boxPulseTimers = [0, 0, 0];
    boxRescueBadges = [null, null, null];

    var pi, si;
    for (pi = 0; pi < state.plates.length; pi++) {
      var plInit = state.plates[pi];
      plateById[plInit.id] = plInit;
      plateHingeAlphas[plInit.id] = 1.0;
    }
    for (si = 0; si < state.screws.length; si++) {
      var sc = state.screws[si];
      screwById[sc.id] = sc;
      if (sc.blind) blindVisualHidden[sc.id] = true;
      if (sc.linkedBy) chainVisualLocked[sc.id] = sc.linkedBy;
      if (sc.sealHits > 0) sealVisualHits[sc.id] = sc.sealHits;
    }

    camera.reset();
    hitStop.reset();
    flasher.reset();
    particles.reset();
    trails.reset();
    comboTracker.reset();
    floatTexts.reset();
    for (var i = 0; i < 3; i++) boxSprings[i].reset();
    for (var j = 0; j < 5; j++) stagingSprings[j].reset();

    screenMode = startPlaying ? 'playing' : 'title';
    syncBodyModeClass();
    if (startPlaying) {
      titleOverlay.classList.add('hidden');
      blurActiveElement();
    } else {
      titleOverlay.classList.remove('hidden');
    }
    if (startPlaying && currentLevelIndex === 0) {
      showOpeningCoach();
    } else {
      dismissOpeningCoach(true);
    }
    resultModal.classList.add('hidden');
    settingsModal.classList.add('hidden');
    if (restartModal) restartModal.classList.add('hidden');

    var resetNow = Juice.nowMs();
    lastFrameMs = resetNow;
    camera.lastTime = resetNow;

    // Only bake level plates if resizeCanvas did NOT already rebuild all caches (eliminates double-bake!)
    if (!resizeCanvas()) {
      bakeAllLevelPlates();
    }
    invalidateBoardVisualCache();

    setDirector('start');
    syncClockDisplay(true);
    syncHudAndButtons();
    syncDesktopConsole(true);
    renderLevelSelectors();
  }

  function syncHudAndButtons() {
    if (!state) return;
    var isNarrow = typeof window !== 'undefined' && window.innerWidth <= 400;
    var prefix = currentLevelIndex < LEVELS.length
      ? (isNarrow ? ('Lv' + (currentLevelIndex + 1) + ' ') : ('第' + (currentLevelIndex + 1) + '关 · '))
      : '';
    hudLevel.textContent = prefix + state.levelName;
    hudScore.textContent = levelScore + '分';
    if (levelScore !== lastDisplayedScore) {
      lastDisplayedScore = levelScore;
      hudScore.classList.add('pop');
      if (scorePopTimer) clearTimeout(scorePopTimer);
      scorePopTimer = setTimeout(function () {
        scorePopTimer = null;
        hudScore.classList.remove('pop');
      }, 150);
    }

    cntOpen3.textContent = '×' + state.props.openBox3;
    cntPack1.textContent = '×' + state.props.packBox1;
    cntClear.textContent = '×' + state.props.clearStaging;

    var inRescue = (screenMode === 'playing' && state.status === 'rescue');
    var canUseProps = (screenMode === 'playing' && (state.status === 'playing' || state.status === 'rescue'));
    var effectiveMax = AI.getEffectiveStagingMax(state);

    var rLeft = state.directorRescueLeft !== undefined ? state.directorRescueLeft : 1;
    var rMax = state.directorRescueMax !== undefined ? state.directorRescueMax : 1;
    if (hudRescue) {
      hudRescue.textContent = '救场 ' + rLeft + '/' + rMax;
      hudRescue.classList.toggle('depleted', rLeft <= 0);
    }
    if (hudClock) {
      hudClock.classList.toggle('hidden', inRescue);
    }

    var hasDeck = state.colorDeck && state.colorDeck.length > 0;
    btnPropOpen3.disabled = !canUseProps || state.props.openBox3 <= 0 || state.maxActiveBoxes >= 3 || !hasDeck;
    btnPropOpen3.title = state.maxActiveBoxes >= 3 ? '第3盒已开启' : (state.props.openBox3 <= 0 ? '道具已用完' : '加打一孔：解锁第3工具盒 (1)');

    var hasOpenBox = false;
    for (var i = 0; i < state.maxActiveBoxes; i++) {
      if (state.activeBoxes[i] && state.activeBoxes[i].filled < 3) {
        hasOpenBox = true;
        break;
      }
    }
    btnPropPack1.disabled = !canUseProps || state.props.packBox1 <= 0 || !hasOpenBox;
    btnPropPack1.title = state.props.packBox1 <= 0 ? '道具已用完' : '强拆封箱：秒封1号工具盒 (2)';

    btnPropClear.disabled = !canUseProps || state.props.clearStaging <= 0 || state.staging.length === 0;
    btnPropClear.title = state.props.clearStaging <= 0 ? '道具已用完' : (state.staging.length === 0 ? '暂存孔为空时不可用' : '清空孔位：将暂存螺丝移入VIP托盘 (3)');

    if (btnRescueGiveUp) {
      if (inRescue) {
        btnRescueGiveUp.classList.remove('hidden');
      } else {
        btnRescueGiveUp.classList.add('hidden');
      }
    }

    var urgent = canUseProps && (state.staging.length >= Math.max(1, effectiveMax - 1) || inRescue);
    btnPropClear.classList.toggle('pulse-rescue', urgent && !btnPropClear.disabled);
    btnPropOpen3.classList.toggle('pulse-rescue', urgent && !btnPropOpen3.disabled);
    btnPropPack1.classList.toggle('pulse-rescue', inRescue && !btnPropPack1.disabled);

    if (deskBoxLockBtn) {
      deskBoxLockBtn.disabled = btnPropOpen3.disabled;
    }

    var endlessSuffix = prefs.endlessBest > 0 ? (' · 无限最高 #' + prefs.endlessBest + ' 轮') : '';
    titleBestStrip.textContent = '最高纪录：' + prefs.bestScore + '分 · 已解锁 ' + Math.min(LEVELS.length, prefs.unlockedLevel + 1) + '/5 关' + (prefs.unlockedLevel >= LEVELS.length ? ' + 无限死线' : '') + endlessSuffix;
  }

  function renderLevelSelectors() {
    titleLevelStrip.innerHTML = '';
    var i, btn, unlocked;
    var maxShown = LEVELS.length + (prefs.unlockedLevel >= LEVELS.length ? 1 : 0);
    for (i = 0; i < maxShown; i++) {
      btn = document.createElement('button');
      btn.type = 'button';
      unlocked = i <= prefs.unlockedLevel;
      var isTitleCur = (i === currentLevelIndex);
      btn.className = 'level-chip' + (isTitleCur ? ' active' : '') + (!unlocked ? ' locked' : '');
      var chipLabel = document.createElement('span');
      chipLabel.className = 'level-chip-label';
      chipLabel.textContent = i < LEVELS.length ? ('Lv' + (i + 1) + ' ' + LEVELS[i].name) : '无限死线';
      btn.appendChild(chipLabel);
      var chipTag = document.createElement('span');
      chipTag.className = 'level-chip-tag';
      chipTag.textContent = !unlocked ? '🔒' : (isTitleCur ? '▶' : (i >= LEVELS.length ? '∞' : '★'));
      btn.appendChild(chipTag);
      btn.disabled = !unlocked;
      (function (idx) {
        btn.addEventListener('click', function () {
          this.blur();
          AudioSys.init();
          AudioSys.playClick();
          loadLevel(idx, true, 'fresh');
        });
      })(i);
      titleLevelStrip.appendChild(btn);
    }

    settingsLevelGrid.innerHTML = '';
    for (i = 0; i < LEVELS.length + 1; i++) {
      btn = document.createElement('button');
      btn.type = 'button';
      unlocked = i <= prefs.unlockedLevel || i === 0;
      var isCur = (i < LEVELS.length ? currentLevelIndex === i : currentLevelIndex >= LEVELS.length);
      btn.className = 'level-grid-btn' + (isCur ? ' current' : '') + (!unlocked ? ' locked' : '');
      btn.disabled = !unlocked;
      var lblSpan = document.createElement('span');
      lblSpan.className = 'level-grid-label';
      lblSpan.textContent = i < LEVELS.length
        ? ('Lv' + (i + 1) + ' ' + LEVELS[i].name)
        : '无限死线模式';
      btn.appendChild(lblSpan);
      var suffix = !unlocked ? '🔒' : (i >= LEVELS.length ? '∞' : '');
      if (suffix) {
        var lockSpan = document.createElement('span');
        lockSpan.className = 'level-grid-lock';
        lockSpan.textContent = suffix;
        btn.appendChild(lockSpan);
      }
      (function (idx) {
        btn.addEventListener('click', function () {
          this.blur();
          AudioSys.init();
          AudioSys.playClick();
          loadLevel(idx, true, 'fresh');
        });
      })(i);
      settingsLevelGrid.appendChild(btn);
    }
  }

  // ---- Processing Atomic Logic Events into Synced Juicy Visuals ----
  function enqueueFlight(opts) {
    inFlightIds[opts.screwId] = true;
    var turbo = feverOverdriveTimer > 0 ? 0.68 : 1.0;
    var fa = {
      screwId: opts.screwId,
      color: opts.color,
      sx: opts.sx,
      sy: opts.sy,
      tx: opts.tx,
      ty: opts.ty,
      delay: opts.delay || 0,
      t: 0,
      unscrewDur: (opts.skipUnscrew ? 0 : 0.14) * turbo,
      flyDur: (opts.flyDur || 0.21) * turbo,
      arcLift: opts.arcLift || 44,
      drillThrough: !!opts.drillThrough,
      originKind: opts.originKind || 'board',
      originSlot: typeof opts.originSlot === 'number' ? opts.originSlot : -1,
      isAutoOrProp: !!opts.isAutoOrProp,
      isRescuePull: !!opts.isRescuePull,
      sealGhostId: null,
      targetKind: opts.targetKind,
      targetSlot: opts.targetSlot || 0,
      targetHole: opts.targetHole || 0,
      onLandTriggered: false
    };
    flightAnims.push(fa);
    return fa;
  }

  function findFlightReleaseDelay(screwId) {
    if (!screwId) return 0.14;
    for (var fi = flightAnims.length - 1; fi >= 0; fi--) {
      var fl = flightAnims[fi];
      if (fl.screwId === screwId) {
        return Math.max(0, fl.delay) + Math.max(0, fl.unscrewDur - fl.t);
      }
    }
    return 0.14;
  }

  function computePlateArea(plate) {
    if (!plate) return 10000;
    var shape = plate.shape || 'rect';
    if (shape === 'disc') {
      var r = plate.radius || (plate.w * 0.5);
      return Math.PI * r * r;
    }
    if (shape === 'lbracket') {
      var aw = plate.armW || plate.w * 0.4;
      var ah = plate.armH || plate.h * 0.4;
      return plate.w * ah + aw * Math.max(0, plate.h - ah);
    }
    if (shape === 'tplate') {
      var bh = plate.barH || plate.h * 0.38;
      var sw = plate.stemW || plate.w * 0.38;
      return plate.w * bh + sw * Math.max(0, plate.h - bh);
    }
    if (shape === 'hex') {
      return plate.w * plate.h * 0.72;
    }
    return plate.w * plate.h;
  }

  function triggerPlateVisualEvent(ev, now) {
    if (!ev) return;
    if (ev.type === 'plateHinge') {
      AudioSys.playHingeSwing(ev.pivotX);
      particles.emitRing(ev.pivotX, ev.pivotY, '#FFE066', 28);
      var hy = Math.max(STAGE.BOARD_Y + 18, ev.pivotY - 22);
      floatTexts.emit(ev.pivotX, hy, '单钉松动!', '#FFE57F', 0.88);
    } else if (ev.type === 'plateFall') {
      var fallenPlate = plateById[ev.plateId] || null;
      AudioSys.playPlateFall(ev.x, computePlateArea(fallenPlate));
      camera.add(0.28);
      hitStop.trigger(38, now);
      var pCol = COLORS[ev.color] || COLORS.coral;
      particles.emitBurst(ev.x, ev.y, 16, {
        colors: [pCol.main, pCol.light, '#FFFFFF', '#FFE8B6'],
        speedMin: 70, speedMax: 210, shape: 'shard', gravity: 480, sizeMin: 4, sizeMax: 8
      });
      var fy = Math.max(STAGE.BOARD_Y + 20, ev.y - 26);
      floatTexts.emit(ev.x, fy, '拆板 +60', '#FFF9DB', 0.94);
    }
  }

  // Unified visual-logic occlusion gate (prevents 140ms plateVisualHolds click-through & 150ms blind flip click-through!)
  function isScrewVisuallyOccluded(screw) {
    if (!screw || screw.removed || screw.state !== 'board') return true;
    if (!AI.isScrewAccessible(screw, state.plates)) return true;
    for (var i = 0; i < state.plates.length; i++) {
      var p = state.plates[i];
      if (p.layer <= screw.layer) continue;
      var hold = plateVisualHolds[p.id];
      if (hold && hold.holdPose && hold.holdPose.visualState === 'fixed') {
        if (AI.pointInPlate(screw.x, screw.y, p, 3)) {
          return true;
        }
      }
    }
    return false;
  }

  function getScrewVisualLock(screw) {
    if (!screw || screw.removed || screw.state !== 'board') return { status: 'gone' };
    if (isScrewVisuallyOccluded(screw)) {
      var blockers = AI.getBlockingPlatesForScrew(screw, state.plates);
      if (blockers.length === 0) {
        for (var bi = 0; bi < state.plates.length; bi++) {
          var hp = state.plates[bi];
          if (hp.layer > screw.layer && plateVisualHolds[hp.id] && AI.pointInPlate(screw.x, screw.y, hp, 3)) {
            blockers.push(hp.id);
          }
        }
      }
      return { status: 'occluded', blockers: blockers };
    }
    if (blindVisualHidden[screw.id] || screw.blind) {
      return { status: 'revealing' };
    }
    var chainKey = screw.linkedBy || chainVisualLocked[screw.id] || null;
    if (chainKey && (AI.isChainLocked(screw, state.screws) || chainVisualLocked[screw.id])) {
      return { status: 'chained', keyScrewId: chainKey };
    }
    var hits = Math.max(screw.sealHits || 0, sealVisualHits[screw.id] || 0);
    if (hits > 0) {
      return { status: 'sealed', sealHits: hits };
    }
    return { status: 'open' };
  }

  function addFeverCharge(delta) {
    if (!state || state.status === 'won' || state.status === 'lost') return false;
    if (feverOverdriveTimer > 0) {
      if (delta >= 25) {
        feverOverdriveTimer = Math.min(FEVER_OVERDRIVE_DUR, feverOverdriveTimer + 1.15);
      }
      return false;
    }
    feverMeter = Math.max(0, Math.min(100, feverMeter + delta));
    if (feverMeter >= 100) {
      feverMeter = 100;
      feverOverdriveTimer = FEVER_OVERDRIVE_DUR;
      levelRunStats.feverCount++;
      AudioSys.playFeverTrigger();
      camera.add(0.26);
      flasher.trigger('#FFE680', 0.18, Juice.nowMs());
      particles.emitBurst(STAGE.W * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 42) : (STAGE.BOX_Y + 32), 22, {
        colors: ['#FFD43B', '#FFB703', '#FFF5B8', '#FFFFFF'],
        speedMin: 75, speedMax: 220, shape: 'confetti', gravity: 280, lifeMin: 0.4, lifeMax: 0.8
      });
      floatTexts.emit(STAGE.W * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 38) : (STAGE.STAGING_Y - 12), '⚡ 狂暴过载 ×2!', '#FFF3B0', 1.12, { vy: -28, maxLife: 1.05 });
      return true;
    }
    return false;
  }

  function refillOnePropCharge() {
    if (!state || !state.props) return null;
    if (state.props.clearStaging <= 0) {
      state.props.clearStaging = 1;
      return '清空孔位';
    }
    if (state.props.packBox1 <= 0) {
      state.props.packBox1 = 1;
      return '强拆封箱';
    }
    if (state.props.openBox3 <= 0 && state.maxActiveBoxes < 3) {
      state.props.openBox3 = 1;
      return '加打一孔';
    }
    return null;
  }

  function maybeArmRushBox(slotIndex, nextColor, delaySec) {
    if (!state || !nextColor || state.status !== 'playing') return false;
    var hasDebt = (state.rushDebtSlots || 0) > 0;
    var remBoxes = state.totalBoxes - state.boxesPacked;
    if (hasDebt) {
      if (remBoxes < 1) return false;
    } else {
      if (state.boxesPacked < 1 || remBoxes < 2) return false;
      if (state.boxesPacked % 2 !== 1) return false;
    }
    for (var s = 0; s < 3; s++) {
      if (boxRushTimers[s]) return false;
    }
    boxRushTimers[slotIndex] = {
      t: 14.0,
      max: 14.0,
      color: nextColor,
      delay: Math.max(0.24, delaySec || 0.28),
      announced: false
    };
    return true;
  }

  function applyRushBoxTimeout(slotIndex) {
    if (!state || state.status !== 'playing') return;
    boxRushTimers[slotIndex] = null;
    levelRunStats.rushExpired++;

    // Reset FEVER meter & combo streak as immediate tactical consequence
    feverOverdriveTimer = 0;
    feverMeter = 0;
    comboTracker.reset();

    var maxDebt = STAGE.MAX_RUSH_DEBT !== undefined ? STAGE.MAX_RUSH_DEBT : 2;
    var curDebt = state.rushDebtSlots || 0;
    var nextEffMax = STAGE.STAGING_MAX - (curDebt + 1);
    var expR = getBoxRect(slotIndex);

    if (curDebt < maxDebt && nextEffMax >= 2 && state.staging.length <= nextEffMax) {
      state.rushDebtSlots = curDebt + 1;
      var lockedSlot = STAGE.STAGING_MAX - state.rushDebtSlots;
      var lockPos = getStagingPos(lockedSlot);
      if (stagingSprings[lockedSlot]) {
        stagingSprings[lockedSlot].impulse(1.28, 0.76);
      }
      particles.emitBurst(lockPos.x, lockPos.y, 12, {
        colors: ['#FF4D5E', '#B51A30', '#FFE066', '#FFFFFF'],
        speedMin: 55, speedMax: 175, shape: 'shard', gravity: 340, sizeMin: 3, sizeMax: 6.5
      });
      particles.emitRing(lockPos.x, lockPos.y, '#FF4D5E', 34);
      floatTexts.emit(desktopWorkbenchMode ? (STAGE.W * 0.5) : lockPos.x, desktopWorkbenchMode ? (STAGE.BOARD_Y + 34) : (lockPos.y - 16), '死线债! 槽位-1', '#FF8A96', 0.96, { vy: -22, maxLife: 1.05 });
      floatTexts.emit(expR.x + expR.w * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 56) : (expR.y - 4), '加急超时 · 记债!', '#FF9BA6', 0.88, { vy: -18 });
    } else {
      floatTexts.emit(expR.x + expR.w * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 36) : (expR.y - 4), '加急超时 · 过载清零', '#FF9BA6', 0.88, { vy: -18 });
    }

    AudioSys.playRushExpire();
    camera.add(0.24);
    flasher.trigger('#FF4D5E', 0.14, Juice.nowMs());

    var expEvents = [];
    AI.finalizeStatus(state, expEvents);
    if (expEvents.length > 0) {
      processActionEvents(expEvents, 'rush_expire');
    } else {
      setDirector('rush_expire', { debt: state.rushDebtSlots });
      syncHudAndButtons();
    }
  }

  function processActionEvents(events, actionType) {
    var slotAvailableAt = [0, 0, 0];
    var slotPullSeq = [0, 0, 0];
    var slotRescueActive = [null, null, null];
    var gi;
    for (gi = 0; gi < sealedGhosts.length; gi++) {
      var prevSg = sealedGhosts[gi];
      var remWait = Math.max(0, prevSg.delay) + Math.max(0, prevSg.dur * 0.78 - prevSg.t);
      if (remWait > slotAvailableAt[prevSg.slotIndex]) {
        slotAvailableAt[prevSg.slotIndex] = remWait;
      }
    }

    var sealedCount = 0;
    var anyHinge = false;
    var anyFall = false;
    var anyDrill = false;
    var anyRescueWindow = false;
    var anyRescueSaved = false;
    var anyBlindReveal = false;
    var anyChainBreak = false;
    var anySealCrack = false;
    var anySealShatter = false;
    var anyFeverTriggered = false;
    var anyFeverMagnet = false;
    var anyRushWin = false;
    var anyRushDebtClear = false;
    var anyRushSpawn = false;
    var lastFallLabel = null;
    var lastHingeLabel = null;
    var rescueEvent = null;
    var directorReason = null;
    var maxSealTrigger = 0;
    var maxFlightArrive = 0;
    var pendingSealCracks = [];

    function recordArrival(fa) {
      var arr = Math.max(0, fa.delay) + fa.unscrewDur + fa.flyDur;
      if (arr > maxFlightArrive) maxFlightArrive = arr;
    }

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];

      if (ev.type === 'unscrewToBox') {
        var bPos = getBoxHolePos(ev.slotIndex, ev.holeIndex);
        var isFev = feverOverdriveTimer > 0;
        AudioSys.playUnscrew(comboTracker.combo, ev.holeIndex, ev.x, isFev);
        particles.emitBurst(ev.x, ev.y, isFev ? 9 : 6, {
          colors: isFev ? ['#FFD43B', COLORS[ev.color].main, '#FFFFFF'] : [COLORS[ev.color].main, '#FFFFFF', COLORS[ev.color].light],
          speedMin: 40, speedMax: isFev ? 150 : 120, shape: 'spark', gravity: 180, lifeMin: 0.2, lifeMax: 0.36
        });
        camera.add(0.10);
        addScore(isFev ? 40 : 20);
        if (addFeverCharge(18)) anyFeverTriggered = true;
        var waitSlot = slotAvailableAt[ev.slotIndex] || 0;
        var flyDurBox = waitSlot > 0.14 ? Math.max(0.22, waitSlot - 0.10) : 0.21;
        var faBox = enqueueFlight({
          screwId: ev.screwId,
          color: ev.color,
          sx: ev.x,
          sy: ev.y,
          tx: bPos.x,
          ty: bPos.y,
          delay: 0,
          flyDur: flyDurBox,
          arcLift: waitSlot > 0.14 ? 64 : 44,
          originKind: 'board',
          targetKind: 'box',
          targetSlot: ev.slotIndex,
          targetHole: ev.holeIndex
        });
        recordArrival(faBox);
      } else if (ev.type === 'unscrewToStaging') {
        var sPos = getStagingPos(ev.stagingIndex);
        AudioSys.playUnscrew(0, -1, ev.x, feverOverdriveTimer > 0);
        particles.emitBurst(ev.x, ev.y, 4, {
          colors: [COLORS[ev.color].main, '#FFF3C4'],
          speedMin: 35, speedMax: 100, shape: 'spark', gravity: 180, lifeMin: 0.2, lifeMax: 0.34
        });
        camera.add(0.08);
        addScore(10);
        if (feverOverdriveTimer <= 0) {
          feverMeter = Math.max(0, feverMeter - 8);
        }
        var faSt = enqueueFlight({
          screwId: ev.screwId,
          color: ev.color,
          sx: ev.x,
          sy: ev.y,
          tx: sPos.x,
          ty: sPos.y,
          delay: 0,
          originKind: 'board',
          targetKind: 'staging',
          targetSlot: ev.stagingIndex
        });
        recordArrival(faSt);
      } else if (ev.type === 'blindReveal') {
        anyBlindReveal = true;
        levelRunStats.blindsRevealed++;
        var revDelay = findFlightReleaseDelay(ev.triggerScrewId) + 0.04;
        blindReveals[ev.screwId] = {
          delay: revDelay,
          t: 0,
          dur: 0.22,
          triggered: false,
          halfFlipped: false,
          x: ev.x,
          y: ev.y,
          color: ev.color
        };
      } else if (ev.type === 'chainBreak') {
        anyChainBreak = true;
        levelRunStats.chainsBroken++;
        var brkDelay = findFlightReleaseDelay(ev.keyScrewId);
        chainShatters.push({
          delay: brkDelay,
          keyScrewId: ev.keyScrewId,
          targetScrewId: ev.targetScrewId,
          fromX: ev.fromX,
          fromY: ev.fromY,
          toX: ev.toX,
          toY: ev.toY,
          t: 0,
          dur: 0.26,
          triggered: false
        });
      } else if (ev.type === 'sealCrack') {
        anySealCrack = true;
        if (ev.shattered) {
          anySealShatter = true;
          levelRunStats.sealsShattered++;
        }
        // Sync wax seal crack to the exact box-seal slam moment (or immediate if drilled via Prop #2)
        pendingSealCracks.push({
          screwId: ev.screwId,
          slotIndex: ev.slotIndex,
          remaining: ev.remaining,
          shattered: !!ev.shattered,
          x: ev.x,
          y: ev.y,
          color: ev.color
        });
      } else if (ev.type === 'plateHinge') {
        anyHinge = true;
        if (ev.label) lastHingeLabel = ev.label;
        var hingeDelay = findFlightReleaseDelay(ev.screwId);
        if (hingeDelay > 0.001) {
          plateVisualHolds[ev.plateId] = {
            kind: 'hinge',
            delay: hingeDelay,
            holdPose: { visualState: 'fixed' },
            ev: ev
          };
        } else {
          delete plateVisualHolds[ev.plateId];
          triggerPlateVisualEvent(ev, Juice.nowMs());
        }
      } else if (ev.type === 'plateFall') {
        anyFall = true;
        if (ev.label) lastFallLabel = ev.label;
        addScore(feverOverdriveTimer > 0 ? 120 : 60);
        if (addFeverCharge(16)) anyFeverTriggered = true;
        var fallDelay = findFlightReleaseDelay(ev.screwId);
        var prevHold = plateVisualHolds[ev.plateId];
        var holdVisState = (prevHold && prevHold.holdPose)
          ? prevHold.holdPose.visualState
          : (ev.fromHinged ? 'hinged' : 'fixed');
        if (fallDelay > 0.001) {
          plateVisualHolds[ev.plateId] = {
            kind: 'fall',
            delay: fallDelay,
            holdPose: { visualState: holdVisState },
            ev: ev
          };
        } else {
          delete plateVisualHolds[ev.plateId];
          triggerPlateVisualEvent(ev, Juice.nowMs());
        }
      } else if (ev.type === 'propOpenBox3') {
        levelRunStats.propsUsed++;
        AudioSys.playProp('openBox3');
        boxEnterTimers[2] = 0.24;
        boxSprings[2].impulse(1.22, 0.80);
        slotAvailableAt[2] = 0.08;
        var r2 = getBoxRect(2);
        particles.emitRing(r2.x + r2.w * 0.5, r2.y + r2.h * 0.5, '#00B4D8', 54);
        floatTexts.emit(r2.x + r2.w * 0.5, r2.y + 4, '第3盒解锁!', '#8EEBFF', 1.0, { vy: -24 });
        if (ev.color && (ev.reason === 'rescue_staging' || ev.reason === 'rescue_reserve')) {
          boxRescueBadges[2] = {
            color: ev.color,
            reason: ev.reason,
            delay: 0,
            t: 0,
            dur: 2.5,
            announced: true
          };
          slotRescueActive[2] = { color: ev.color, reason: ev.reason };
          rescueEvent = { color: ev.color, reason: ev.reason, slotIndex: 2 };
        }
      } else if (ev.type === 'propPackBox1') {
        levelRunStats.propsUsed++;
        AudioSys.playProp('packBox1');
        var list = ev.extracted || [];
        var basePackDelay = slotAvailableAt[ev.slotIndex] || 0;
        for (var k = 0; k < list.length; k++) {
          var ex = list[k];
          var dest = getBoxHolePos(ex.slotIndex, ex.holeIndex);
          var srcP = ex.source === 'reserve'
            ? getReserveSlotPos(ex.sourceIndex || 0)
            : (ex.source === 'staging' ? getStagingPos(ex.sourceIndex || 0) : { x: ex.x, y: ex.y });
          // Clear any lingering visual lock on drill-extracted screw
          delete blindVisualHidden[ex.screwId];
          delete blindReveals[ex.screwId];
          delete chainVisualLocked[ex.screwId];
          if (ex.drillThrough) {
            anyDrill = true;
            drillFlashes.push({ x: ex.x, y: ex.y, t: 0, dur: 0.32 });
            particles.emitBurst(ex.x, ex.y, 12, {
              colors: ['#FFB703', '#FFFFFF', COLORS[ex.color].main],
              speedMin: 80, speedMax: 210, shape: 'spark', gravity: 240
            });
          }
          var faPack = enqueueFlight({
            screwId: ex.screwId,
            color: ex.color,
            sx: srcP.x,
            sy: srcP.y,
            tx: dest.x,
            ty: dest.y,
            delay: basePackDelay + k * 0.055,
            skipUnscrew: ex.source === 'reserve' || ex.source === 'staging',
            drillThrough: ex.drillThrough,
            originKind: ex.source === 'reserve' ? 'reserve' : (ex.source === 'staging' ? 'staging' : 'board'),
            originSlot: (ex.source === 'reserve' || ex.source === 'staging') ? ex.sourceIndex : -1,
            isAutoOrProp: true,
            targetKind: 'box',
            targetSlot: ex.slotIndex,
            targetHole: ex.holeIndex
          });
          recordArrival(faPack);
        }
        if (anyDrill) {
          floatTexts.emit(STAGE.W * 0.5, STAGE.BOARD_Y + 26, '电钻穿板强拆!', '#FFE57F', 1.06);
        }
      } else if (ev.type === 'propClearStaging') {
        levelRunStats.propsUsed++;
        AudioSys.playProp('clearStaging');
        var moved = ev.moved || [];
        for (var m = 0; m < moved.length; m++) {
          var mv = moved[m];
          var fromS = getStagingPos(mv.fromIndex);
          var toIdx = typeof mv.toIndex === 'number' ? mv.toIndex : Math.max(0, state.reserve.length - moved.length + m);
          var toR = getReserveSlotPos(toIdx);
          var faClr = enqueueFlight({
            screwId: mv.screwId,
            color: mv.color,
            sx: fromS.x,
            sy: fromS.y,
            tx: toR.x,
            ty: toR.y,
            delay: m * 0.045,
            skipUnscrew: true,
            flyDur: 0.22,
            originKind: 'staging',
            originSlot: mv.fromIndex,
            isAutoOrProp: true,
            targetKind: 'reserve'
          });
          recordArrival(faClr);
        }
        floatTexts.emit(STAGE.W * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 34) : (STAGE.STAGING_Y - 6), '暂存移入VIP托盘!', '#D3C0FF', 0.96);
      } else if (ev.type === 'pull') {
        var fromP = ev.source === 'reserve'
          ? getReserveSlotPos(ev.sourceIndex || 0)
          : getStagingPos(ev.sourceIndex || 0);
        var toB = getBoxHolePos(ev.slotIndex, ev.holeIndex);
        var pullDelay = slotAvailableAt[ev.slotIndex] + slotPullSeq[ev.slotIndex] * 0.075;
        slotPullSeq[ev.slotIndex] += 1;
        var isRescuePull = !!(slotRescueActive[ev.slotIndex] && slotRescueActive[ev.slotIndex].color === ev.color);
        var faPull = enqueueFlight({
          screwId: ev.screwId,
          color: ev.color,
          sx: fromP.x,
          sy: fromP.y,
          tx: toB.x,
          ty: toB.y,
          delay: pullDelay,
          skipUnscrew: true,
          flyDur: 0.19,
          originKind: ev.source,
          originSlot: ev.sourceIndex,
          isAutoOrProp: true,
          isRescuePull: isRescuePull,
          targetKind: 'box',
          targetSlot: ev.slotIndex,
          targetHole: ev.holeIndex
        });
        recordArrival(faPull);
      } else if (ev.type === 'feverMagnetReserve') {
        anyFeverMagnet = true;
        levelRunStats.magnetPulled++;
        var fromMag = getStagingPos(ev.fromIndex || 0);
        var toMag = getReserveSlotPos(ev.toIndex || 0);
        AudioSys.playFeverMagnet(fromMag.x);
        var faMag = enqueueFlight({
          screwId: ev.screwId,
          color: ev.color,
          sx: fromMag.x,
          sy: fromMag.y,
          tx: toMag.x,
          ty: toMag.y,
          delay: 0.08,
          skipUnscrew: true,
          flyDur: 0.20,
          originKind: 'staging',
          originSlot: ev.fromIndex || 0,
          isAutoOrProp: true,
          isRescuePull: true,
          targetKind: 'reserve'
        });
        recordArrival(faMag);
        floatTexts.emit(STAGE.W * 0.5, desktopWorkbenchMode ? (STAGE.BOARD_Y + 34) : (STAGE.STAGING_Y - 6), '⚡ 磁吸清暂存!', '#FFF3B0', 0.96, { vy: -24 });
      } else if (ev.type === 'seal') {
        sealedCount++;
        if (currentLevelIndex === 0 && state.boxesPacked >= 1) {
          dismissOpeningCoach(false);
        }
        var curCombo = comboTracker.recordSeal();
        if (curCombo > levelRunStats.maxCombo) levelRunStats.maxCombo = curCombo;
        var fevMult = feverOverdriveTimer > 0 ? 2 : 1;
        var bonus = (100 + (curCombo - 1) * 40) * fevMult;
        addScore(bonus);

        var rushEarned = 0;
        var rushPropGot = null;
        var rushDebtClearedNow = false;
        var activeRushSlot = boxRushTimers[ev.slotIndex];
        if (activeRushSlot && activeRushSlot.color === ev.color) {
          boxRushTimers[ev.slotIndex] = null;
          anyRushWin = true;
          levelRunStats.rushCleared++;
          rushEarned = 250 * fevMult;
          rushPropGot = refillOnePropCharge();
          if (!rushPropGot) {
            rushEarned += 100 * fevMult;
          }
          addScore(rushEarned);
          if ((state.rushDebtSlots || 0) > 0) {
            var unlockIdx = STAGE.STAGING_MAX - state.rushDebtSlots;
            state.rushDebtSlots -= 1;
            levelRunStats.rushDebtCleared++;
            anyRushDebtClear = true;
            rushDebtClearedNow = true;
            var uPos = getStagingPos(unlockIdx);
            if (stagingSprings[unlockIdx]) {
              stagingSprings[unlockIdx].impulse(1.24, 0.80);
            }
            AudioSys.playDebtClear(uPos.x);
            particles.emitRing(uPos.x, uPos.y, '#8EF4D0', 34);
            particles.emitBurst(uPos.x, uPos.y, 12, {
              colors: ['#8EF4D0', '#FFE066', '#FFFFFF'],
              speedMin: 55, speedMax: 165, shape: 'confetti', gravity: 240
            });
            floatTexts.emit(desktopWorkbenchMode ? (STAGE.W * 0.5) : uPos.x, desktopWorkbenchMode ? (STAGE.BOARD_Y + 34) : (uPos.y - 16), '⚡清债! 槽位恢复', '#8EF4D0', 0.96, { vy: -24, maxLife: 1.05 });
          }
          if (addFeverCharge(24)) anyFeverTriggered = true;
        }
        if (addFeverCharge(34 + Math.min(3, curCombo - 1) * 12)) anyFeverTriggered = true;
        if (ev.nextReason === 'fever_magnet') {
          anyFeverMagnet = true;
          levelRunStats.magnetPulled++;
        }

        var evIds = ev.screwIds || [];
        var matchingFlights = [];
        var maxArriveForSlot = 0;
        for (var fi = 0; fi < flightAnims.length; fi++) {
          var fl = flightAnims[fi];
          if (fl.sealGhostId !== null || fl.targetKind !== 'box' || fl.targetSlot !== ev.slotIndex) continue;
          if (evIds.length > 0 && evIds.indexOf(fl.screwId) === -1) continue;
          matchingFlights.push(fl);
          var flArrive = Math.max(0, fl.delay) + Math.max(0, fl.unscrewDur + fl.flyDur - fl.t);
          if (flArrive > maxArriveForSlot) maxArriveForSlot = flArrive;
        }
        var initialFilled = Math.max(0, 3 - matchingFlights.length);
        var sealDelay = maxArriveForSlot + 0.035;
        if (sealDelay > maxSealTrigger) maxSealTrigger = sealDelay;

        var ghostId = nextGhostId++;
        for (var mfi = 0; mfi < matchingFlights.length; mfi++) {
          matchingFlights[mfi].sealGhostId = ghostId;
        }

        // Flush pending wax-seal cracks in staggered 55ms domino cascade (cracks -> shatters, left -> right)!
        if (pendingSealCracks.length > 1) {
          pendingSealCracks.sort(function (a, b) {
            if (a.shattered !== b.shattered) return a.shattered ? 1 : -1;
            return a.x - b.x;
          });
        }
        for (var pci = 0; pci < pendingSealCracks.length; pci++) {
          var pc = pendingSealCracks[pci];
          sealCracks.push({
            delay: sealDelay + 0.04 + pci * 0.055,
            cascadeIdx: pci,
            screwId: pc.screwId,
            remaining: pc.remaining,
            shattered: pc.shattered,
            x: pc.x,
            y: pc.y,
            color: pc.color,
            t: 0,
            dur: 0.24,
            triggered: false
          });
        }
        pendingSealCracks.length = 0;

        sealedGhosts.push({
          id: ghostId,
          slotIndex: ev.slotIndex,
          color: ev.color,
          screwIds: evIds.slice(),
          initialFilled: initialFilled,
          landedCount: 0,
          delay: sealDelay,
          t: 0,
          dur: 0.38,
          combo: curCombo,
          bonus: bonus,
          feverMult: fevMult,
          rushBonus: rushEarned,
          rushPropName: rushPropGot,
          rushDebtCleared: rushDebtClearedNow,
          nextColor: ev.nextColor,
          nextReason: ev.nextReason || 'normal',
          triggered: false,
          enterTriggered: false
        });

        // 3-stage zero-ghosting cadence: wait until lid finishes lifting out (0.78 * 0.38 = 0.296s)
        slotAvailableAt[ev.slotIndex] = sealDelay + 0.30;
        slotPullSeq[ev.slotIndex] = 0;

        if (ev.nextColor && (ev.nextReason === 'rescue_staging' || ev.nextReason === 'rescue_reserve')) {
          boxRescueBadges[ev.slotIndex] = {
            color: ev.nextColor,
            reason: ev.nextReason,
            delay: sealDelay + 0.29,
            t: 0,
            dur: 2.5,
            announced: false
          };
          slotRescueActive[ev.slotIndex] = { color: ev.nextColor, reason: ev.nextReason };
          rescueEvent = { color: ev.nextColor, reason: ev.nextReason, slotIndex: ev.slotIndex };
        } else {
          slotRescueActive[ev.slotIndex] = null;
          if (ev.nextReason === 'pressure' || ev.nextReason === 'combo_feed') {
            directorReason = ev.nextReason;
          }
          if (ev.nextColor && maybeArmRushBox(ev.slotIndex, ev.nextColor, sealDelay + 0.29)) {
            anyRushSpawn = true;
          }
        }
      } else if (ev.type === 'rescueWindow') {
        anyRescueWindow = true;
        AudioSys.playRescueAlarm();
        camera.add(0.24);
        var effCap = ev.effectiveMax || AI.getEffectiveStagingMax(state);
        floatTexts.shiftOutOfBand(STAGE.BOARD_Y - 6, STAGE.BOARD_Y + 52, STAGE.BOARD_Y + 62);
        floatTexts.emit(STAGE.W * 0.5, STAGE.BOARD_Y + 66, effCap + '/' + effCap + ' 满仓！主管救场(1/1)快点道具！', '#FFE066', 0.94, {
          vy: -14,
          minY: STAGE.BOARD_Y + 56
        });
      } else if (ev.type === 'rescueSaved') {
        anyRescueSaved = true;
        levelRunStats.rescueSaved = true;
        AudioSys.playRescueSaved();
        var rRem = ev.rescueLeft !== undefined ? ev.rescueLeft : (state.directorRescueLeft || 0);
        floatTexts.emit(STAGE.W * 0.5, STAGE.BOARD_Y + 26, '救场脱险! (剩余 ' + rRem + '/1)', '#8EF4D0', 1.02);
      } else if (ev.type === 'win') {
        dismissOpeningCoach(true);
        pendingResultKind = 'won';
        pendingResultTimer = Math.min(0.76, Math.max(0.46, maxSealTrigger + 0.30));
      } else if (ev.type === 'lose') {
        dismissOpeningCoach(true);
        pendingResultKind = 'lost';
        pendingResultTimer = Math.max(0.42, maxFlightArrive + 0.14);
      }
    }

    // Flush any remaining drill-shattered seal cracks not paired with a seal event
    for (var rci = 0; rci < pendingSealCracks.length; rci++) {
      var rpc = pendingSealCracks[rci];
      sealCracks.push({
        delay: 0.04 + rci * 0.055,
        cascadeIdx: rci,
        screwId: rpc.screwId,
        remaining: rpc.remaining,
        shattered: rpc.shattered,
        x: rpc.x,
        y: rpc.y,
        color: rpc.color,
        t: 0,
        dur: 0.24,
        triggered: false
      });
    }

    if (state && state.staging.length > levelRunStats.peakStaging) {
      levelRunStats.peakStaging = state.staging.length;
    }

    // Decoupled AI Director routing (pressure is NEVER swallowed by combo >= 2!)
    if (pendingResultKind === 'won') {
      setDirector('win');
    } else if (pendingResultKind === 'lost') {
      setDirector('lose');
    } else if (anyRescueWindow) {
      setDirector('rescue_window');
    } else if (anyRescueSaved) {
      setDirector('rescue_saved');
    } else if (rescueEvent) {
      setDirector(rescueEvent.reason, {
        rescueColor: rescueEvent.color,
        rescueReason: rescueEvent.reason
      });
    } else if (anyRushDebtClear) {
      setDirector('rush_debt_clear');
    } else if (anyRushWin) {
      setDirector('rush_win');
    } else if (anyFeverTriggered) {
      setDirector('fever_overdrive');
    } else if (anyFeverMagnet) {
      setDirector('fever_magnet');
    } else if (anyRushSpawn) {
      setDirector('rush_spawn');
    } else if (actionType === 'prop_openBox3' || actionType === 'prop_packBox1' || actionType === 'prop_clearStaging') {
      setDirector(actionType);
    } else if (directorReason === 'pressure') {
      setDirector('pressure', { combo: comboTracker.combo });
    } else if (anySealShatter) {
      setDirector('seal_shatter', { directorReason: directorReason });
    } else if (anyChainBreak) {
      setDirector('chain_break', { directorReason: directorReason });
    } else if (anyBlindReveal) {
      setDirector('blind_reveal', { directorReason: directorReason });
    } else if (sealedCount >= 2 || (sealedCount >= 1 && comboTracker.combo >= 2)) {
      setDirector('combo');
    } else if (anySealCrack) {
      setDirector('seal_crack', { directorReason: directorReason });
    } else if (directorReason === 'combo_feed' && sealedCount >= 1) {
      setDirector('combo_feed');
    } else if (sealedCount >= 1) {
      setDirector('pack', lastFallLabel ? { plateLabel: lastFallLabel } : null);
    } else if (anyFall) {
      setDirector('fall', lastFallLabel ? { plateLabel: lastFallLabel } : null);
    } else if (anyHinge) {
      setDirector('hinge', lastHingeLabel ? { plateLabel: lastHingeLabel } : null);
    } else if (state.staging.length >= 4) {
      setDirector('warning');
    } else if (state.staging.length >= 3) {
      setDirector('stuck');
    }

    if (score > prefs.bestScore) {
      prefs.bestScore = score;
      savePrefs();
    }
    invalidateBoardVisualCache();
    syncHudAndButtons();
  }

  function showResultModal(kind) {
    screenMode = kind;
    var isWin = kind === 'won';
    AudioSys.resetTension();
    feverIntensity = 0;
    if (feverDomActive && document.body) {
      document.body.classList.remove('is-fever');
      feverDomActive = false;
    }

    if (isWin) {
      AudioSys.playWin();
      camera.add(0.45);
      particles.emitBurst(STAGE.W * 0.5, STAGE.H * 0.38, 38, {
        colors: ['#FF4D5E', '#FFB703', '#00B4D8', '#10B981', '#8B5CF6'],
        speedMin: 90, speedMax: 280, shape: 'confetti', gravity: 320, lifeMin: 0.7, lifeMax: 1.3
      });
      if (currentLevelIndex + 1 > prefs.unlockedLevel) {
        prefs.unlockedLevel = Math.min(LEVELS.length, currentLevelIndex + 1);
      }
      if (currentLevelIndex >= LEVELS.length) {
        var eNum = currentLevelIndex - LEVELS.length + 1;
        if (eNum > prefs.endlessBest) prefs.endlessBest = eNum;
      }
      if (score > prefs.bestScore) prefs.bestScore = score;
      savePrefs();
      renderLevelSelectors();
    } else {
      AudioSys.playLose();
      camera.add(0.36);
    }

    var isRescueExhausted = !isWin && state && (state.directorRescueLeft !== undefined && state.directorRescueLeft <= 0);
    var transcript = Data.evaluateTranscript({
      isWin: isWin,
      score: score,
      levelScore: levelScore,
      levelIndex: currentLevelIndex,
      boxesPacked: state.boxesPacked,
      totalBoxes: state.totalBoxes,
      propsUsed: levelRunStats.propsUsed,
      peakStaging: levelRunStats.peakStaging,
      maxCombo: levelRunStats.maxCombo,
      rescueSaved: levelRunStats.rescueSaved,
      rescueExhausted: isRescueExhausted,
      feverCount: levelRunStats.feverCount,
      rushCleared: levelRunStats.rushCleared
    });

    if (resVerifyCode) {
      resVerifyCode.textContent = currentLevelIndex < LEVELS.length
        ? ('LV.' + (currentLevelIndex + 1) + ' · ' + state.levelName)
        : ('ENDLESS #' + (currentLevelIndex - LEVELS.length + 1));
    }

    resultBadge.textContent = isWin ? '满绩通关' : (isRescueExhausted ? '救场耗尽 · 爆仓' : '暂存孔爆仓');
    resultBadge.className = 'result-badge' + (isWin ? '' : ' is-lose');
    resultTitle.textContent = isWin
      ? (currentLevelIndex < LEVELS.length - 1 ? '死线全拧爆！' : '终极死线全清空！')
      : (isRescueExhausted ? '本关救场已用尽！' : '暂存孔塞满啦！');
    resultQuip.textContent = transcript.remark || directorInfo.text;

    if (resGpaNum) resGpaNum.textContent = transcript.gpaNum;
    if (resGpaTag) resGpaTag.textContent = transcript.gpaTag;
    if (resStamp) {
      resStamp.className = 'result-stamp ' + transcript.gpaClass;
    }
    if (resultPanel) {
      resultPanel.classList.remove('panel-thud');
    }

    if (resStamps) {
      resStamps.innerHTML = '';
      for (var sti = 0; sti < transcript.stamps.length; sti++) {
        var stItem = transcript.stamps[sti];
        var chip = document.createElement('span');
        chip.className = 'honor-chip tone-' + (stItem.tone || 'amber');
        chip.textContent = stItem.text;
        resStamps.appendChild(chip);
      }
    }

    if (resMechRow) {
      resMechRow.innerHTML = '';
      var mechItems = [];
      mechItems.push('用时 ' + formatClock(levelElapsedSec));
      if (levelRunStats.feverCount > 0) mechItems.push('狂暴过载 ×' + levelRunStats.feverCount);
      if (levelRunStats.rushCleared > 0) mechItems.push('加急金盒 ×' + levelRunStats.rushCleared);
      if (levelRunStats.rushDebtCleared > 0) mechItems.push('清债 ×' + levelRunStats.rushDebtCleared);
      if (levelRunStats.blindsRevealed > 0) mechItems.push('盲审揭牌 ×' + levelRunStats.blindsRevealed);
      if (levelRunStats.chainsBroken > 0) mechItems.push('崩断锁链 ×' + levelRunStats.chainsBroken);
      if (levelRunStats.sealsShattered > 0) mechItems.push('震碎封条 ×' + levelRunStats.sealsShattered);
      if (mechItems.length > 0) {
        for (var mki = 0; mki < mechItems.length; mki++) {
          var pill = document.createElement('span');
          pill.className = 'mech-pill';
          pill.textContent = mechItems[mki];
          resMechRow.appendChild(pill);
        }
        resMechRow.classList.remove('hidden');
      } else {
        resMechRow.classList.add('hidden');
      }
    }

    resBoxes.textContent = state.boxesPacked + '/' + state.totalBoxes;
    resRank.textContent = transcript.titleProgress.currentTitle;

    if (resNextTitle && resNextPct && resNextBar) {
      var tp = transcript.titleProgress;
      if (tp.nextTitle) {
        resNextTitle.textContent = '累计 ' + score + '分 · 距「' + tp.nextTitle + '」差 ' + tp.diff + '分';
        resNextPct.textContent = tp.pct + '%';
        resNextBar.style.width = tp.pct + '%';
      } else {
        resNextTitle.textContent = '累计 ' + score + '分 · 已登顶最高称号';
        resNextPct.textContent = 'MAX';
        resNextBar.style.width = '100%';
      }
    }

    var instantReveal = prefs.reduceShake || prefs.reduceFlash || levelScore <= 0;
    if (instantReveal) {
      resultRollup = null;
      resScore.textContent = String(levelScore);
    } else {
      resScore.textContent = '0';
      if (resStamp) resStamp.classList.add('stamp-pending');
      resultRollup = {
        active: true,
        t: 0,
        dur: 0.52,
        to: levelScore,
        tickAcc: 0,
        stamped: false,
        isWin: isWin
      };
    }

    if (isWin) {
      if (currentLevelIndex < LEVELS.length - 1) {
        btnResultPrimary.textContent = '挑战第' + (currentLevelIndex + 2) + '关';
      } else if (currentLevelIndex === LEVELS.length - 1) {
        btnResultPrimary.textContent = '进入无限死线模式 ∞';
      } else {
        btnResultPrimary.textContent = '挑战无限第 #' + (currentLevelIndex - LEVELS.length + 2) + ' 轮 ∞';
      }
      btnResultRetry.textContent = '重玩本关';
    } else {
      btnResultPrimary.textContent = '0.1秒立即重开';
      btnResultRetry.textContent = '回到选关首页';
    }

    clearInputInteraction();
    resultModal.classList.remove('hidden');
    resultModal.scrollTop = 0;
    if (resultPanel) resultPanel.scrollTop = 0;
    blurActiveElement();
    syncHudAndButtons();
  }

  function handleResultPrimaryAction() {
    if (screenMode !== 'won' && screenMode !== 'lost') return;
    AudioSys.init();
    AudioSys.playClick();
    blurActiveElement();
    if (screenMode === 'won') {
      loadLevel(currentLevelIndex + 1, true, 'advance');
    } else {
      loadLevel(currentLevelIndex, true, 'retry');
    }
  }

  function findTopPinScrewsForBlockers(blockerPlateIds) {
    if (!state || !blockerPlateIds || blockerPlateIds.length === 0) return [];
    var visitedPlates = {};
    var queue = [];
    var i;
    for (i = 0; i < blockerPlateIds.length; i++) {
      if (!visitedPlates[blockerPlateIds[i]]) {
        visitedPlates[blockerPlateIds[i]] = true;
        queue.push(blockerPlateIds[i]);
      }
    }

    var directPins = [];
    var chainPins = [];
    var qIdx = 0;
    while (qIdx < queue.length) {
      var pid = queue[qIdx++];
      var isDirect = blockerPlateIds.indexOf(pid) !== -1;
      for (i = 0; i < state.screws.length; i++) {
        var s = state.screws[i];
        if (s.removed || s.state !== 'board' || s.plateId !== pid) continue;
        if (!isScrewVisuallyOccluded(s)) {
          if (isDirect) {
            directPins.push(s);
          } else {
            chainPins.push(s);
          }
        } else {
          var higher = AI.getBlockingPlatesForScrew(s, state.plates);
          for (var h = 0; h < higher.length; h++) {
            if (!visitedPlates[higher[h]]) {
              visitedPlates[higher[h]] = true;
              queue.push(higher[h]);
            }
          }
        }
      }
    }
    return directPins.length > 0 ? directPins : chainPins;
  }

  // ---- Player Actions & Bespoke Locked Feedback ----
  function feedbackLockedScrew(screw, blockerIds) {
    AudioSys.playLocked(screw ? screw.x : STAGE.W * 0.5);
    if (screw) {
      screwRattleTimers[screw.id] = 0.22;
      floatTexts.emit(screw.x, Math.max(STAGE.BOARD_Y + 18, screw.y - 16), '先拆顶层钉!', '#FFD6DC', 0.86);
    }
    var bIds = blockerIds || [];
    for (var i = 0; i < bIds.length; i++) {
      blockerFlashTimers[bIds[i]] = 0.50;
    }
    var pinScrews = findTopPinScrewsForBlockers(bIds);
    for (var pi = 0; pi < pinScrews.length; pi++) {
      hintScrewTimers[pinScrews[pi].id] = 0.85;
      particles.emitRing(pinScrews[pi].x, pinScrews[pi].y, '#FFE066', 26);
    }
    setDirector('locked');
  }

  function feedbackChainLocked(screw, keyScrewId) {
    AudioSys.playChainTaut(screw ? screw.x : STAGE.W * 0.5);
    if (screw) {
      screwRattleTimers[screw.id] = 0.24;
      chainStrainTimers[screw.id] = 0.26;
      boardStaticDirty = true;
      floatTexts.emit(screw.x, Math.max(STAGE.BOARD_Y + 18, screw.y - 18), '先拆钥匙主钉!', '#FFE89A', 0.88);
    }
    if (keyScrewId) {
      var keySc = findScrewById(keyScrewId);
      if (keySc && !keySc.removed) {
        hintScrewTimers[keySc.id] = 1.05;
        particles.emitRing(keySc.x, keySc.y, '#FFD43B', 32);
        particles.emitRing(keySc.x, keySc.y, '#FFFFFF', 20);
      }
    }
    setDirector('chain_locked');
  }

  function feedbackSealLocked(screw, hits) {
    AudioSys.playLocked(screw ? screw.x : STAGE.W * 0.5);
    if (screw) {
      screwRattleTimers[screw.id] = 0.22;
      floatTexts.emit(screw.x, Math.max(STAGE.BOARD_Y + 18, screw.y - 18), '封' + hits + '箱震裂封条!', '#FFC9D2', 0.88);
    }
    for (var b = 0; b < state.maxActiveBoxes; b++) {
      if (state.activeBoxes[b] && state.activeBoxes[b].filled < 3) {
        boxPulseTimers[b] = 0.65;
      }
    }
    setDirector('seal_locked');
  }

  function tryUnscrew(screwId) {
    if (screenMode !== 'playing' || !state) return false;
    if (state.status === 'rescue') {
      AudioSys.playLocked(STAGE.W * 0.5);
      floatTexts.emit(STAGE.W * 0.5, STAGE.BOARD_Y + 66, '先点高亮道具急救!', '#FFE066', 0.94, {
        vy: -14,
        minY: STAGE.BOARD_Y + 56
      });
      return false;
    }
    if (state.status !== 'playing') return false;
    AudioSys.init();

    var sc = findScrewById(screwId);
    if (!sc || sc.removed || sc.state !== 'board') return false;

    // Enforce unified visual-logic sync across occlusion, blind flip, chains & wax seals!
    var vLock = getScrewVisualLock(sc);
    if (vLock.status === 'revealing') {
      return false;
    }
    if (vLock.status === 'occluded') {
      feedbackLockedScrew(sc, vLock.blockers);
      return false;
    }
    if (vLock.status === 'chained') {
      feedbackChainLocked(sc, vLock.keyScrewId);
      return false;
    }
    if (vLock.status === 'sealed') {
      feedbackSealLocked(sc, vLock.sealHits);
      return false;
    }

    var res = AI.unscrewBoardScrew(state, screwId, { feverActive: feverOverdriveTimer > 0 });
    if (!res.ok) {
      if (res.reason === 'occluded') {
        feedbackLockedScrew(sc, res.blockers);
      } else if (res.reason === 'chained') {
        feedbackChainLocked(sc, res.keyScrewId);
      } else if (res.reason === 'sealed') {
        feedbackSealLocked(sc, res.sealHits);
      }
      return false;
    }
    if (lv1GuideStepsLeft > 0) lv1GuideStepsLeft--;
    if (keyboardFocusId === screwId) keyboardFocusId = null;
    processActionEvents(res.events, 'unscrew');
    return true;
  }

  function triggerPropOpenBox3() {
    if (screenMode !== 'playing' || !state || (state.status !== 'playing' && state.status !== 'rescue')) return;
    AudioSys.init();
    var res = AI.applyPropOpenBox3(state);
    if (res.ok) {
      processActionEvents(res.events, 'prop_openBox3');
    }
  }

  function triggerPropPackBox1() {
    if (screenMode !== 'playing' || !state || (state.status !== 'playing' && state.status !== 'rescue')) return;
    AudioSys.init();
    var res = AI.applyPropPackBox(state);
    if (res.ok) {
      processActionEvents(res.events, 'prop_packBox1');
    }
  }

  function triggerPropClearStaging() {
    if (screenMode !== 'playing' || !state || (state.status !== 'playing' && state.status !== 'rescue')) return;
    AudioSys.init();
    var res = AI.applyPropClearStaging(state);
    if (res.ok) {
      processActionEvents(res.events, 'prop_clearStaging');
    }
  }

  function findScrewById(id) {
    if (!state || !id) return null;
    if (screwById[id]) return screwById[id];
    for (var i = 0; i < state.screws.length; i++) {
      if (state.screws[i].id === id) {
        screwById[id] = state.screws[i];
        return state.screws[i];
      }
    }
    return null;
  }

  function hasActiveMovingPlates() {
    if (!state) return false;
    var k;
    for (k in plateVisualHolds) {
      if (Object.prototype.hasOwnProperty.call(plateVisualHolds, k)) return true;
    }
    for (k in blindReveals) {
      if (Object.prototype.hasOwnProperty.call(blindReveals, k)) return true;
    }
    if (chainShatters.length > 0 || hitStop.isFrozen(Juice.nowMs())) return true;
    for (var i = 0; i < state.plates.length; i++) {
      var p = state.plates[i];
      if ((p.state === 'hinged' && !p._hingeSettled) || p.state === 'falling') {
        return true;
      }
    }
    return false;
  }

  function isTransitionallyBlocked(screw) {
    if (!screw || screw.removed || screw.state !== 'board') return false;
    var vLock = getScrewVisualLock(screw);
    if (vLock.status === 'revealing') return true;
    if (vLock.status === 'occluded' && vLock.blockers && vLock.blockers.length > 0) {
      for (var i = 0; i < vLock.blockers.length; i++) {
        if (!plateVisualHolds[vLock.blockers[i]]) return false;
      }
      return true;
    }
    if (vLock.status === 'chained') {
      for (var c = 0; c < chainShatters.length; c++) {
        if (chainShatters[c].targetScrewId === screw.id) return true;
      }
    }
    return false;
  }

  function findNearestScrew(lx, ly, isTouch, movingBoost) {
    if (!state) return null;
    var testX = lx;
    var testY = isTouch ? (ly + STAGE.TOUCH_OFFSET_Y) : ly;
    var extra = (isTouch ? 13.5 : 11.5) + (movingBoost ? 3.0 : 0);
    var hitR = STAGE.SCREW_R + extra;
    var bestOpen = null;
    var bestOpenD2 = hitR * hitR;

    var lockedR = STAGE.SCREW_R + (isTouch ? 5 : 4.5);
    var bestLocked = null;
    var bestLockedD2 = lockedR * lockedR;

    for (var i = 0; i < state.screws.length; i++) {
      var s = state.screws[i];
      if (s.removed || s.state !== 'board') continue;
      var dx = s.x - testX;
      var dy = s.y - testY;
      var d2 = dx * dx + dy * dy;
      var isOpen = getScrewVisualLock(s).status === 'open';
      if (isOpen) {
        if (d2 < bestOpenD2) {
          bestOpenD2 = d2;
          bestOpen = s;
        }
      } else if (d2 < bestLockedD2) {
        bestLockedD2 = d2;
        bestLocked = s;
      }
    }

    // Direct tap on a locked/chained/sealed cap gives its bespoke hint; nearby taps strongly favor open screws!
    var directLockedR = STAGE.SCREW_R + 1.5;
    if (bestLocked && bestLockedD2 <= directLockedR * directLockedR && (!bestOpen || bestLockedD2 < bestOpenD2)) {
      return bestLocked;
    }
    return bestOpen || bestLocked;
  }

  function isPointInPegboard(pt) {
    return pt.x >= STAGE.BOARD_X && pt.x <= STAGE.BOARD_X + STAGE.BOARD_W &&
      pt.y >= STAGE.BOARD_Y && pt.y <= STAGE.BOARD_Y + STAGE.BOARD_H;
  }

  function handleTapCommit(pt, isTouch, downTargetId) {
    if (screenMode !== 'playing' || !state) return;
    if (state.status === 'rescue') {
      AudioSys.playLocked(STAGE.W * 0.5);
      floatTexts.emit(STAGE.W * 0.5, STAGE.BOARD_Y + 66, '先点高亮道具救场!', '#FFE066', 0.94, {
        vy: -14,
        minY: STAGE.BOARD_Y + 56
      });
      return;
    }
    if (state.status !== 'playing') return;

    var moving = hasActiveMovingPlates();
    var target = null;
    if (downTargetId) {
      var downSc = findScrewById(downTargetId);
      if (downSc && !downSc.removed && downSc.state === 'board') {
        var ddx = downSc.x - pt.x;
        var ddy = downSc.y - (isTouch ? (pt.y + STAGE.TOUCH_OFFSET_Y) : pt.y);
        var maxHoldR = STAGE.SCREW_R + (isTouch ? 16.5 : 14.5);
        if (ddx * ddx + ddy * ddy <= maxHoldR * maxHoldR) {
          target = downSc;
        }
      }
    }
    if (!target) {
      target = findNearestScrew(pt.x, pt.y, isTouch, moving);
    }

    if (target && getScrewVisualLock(target).status === 'open') {
      pendingTapBuffer = null;
      tryUnscrew(target.id);
      return;
    }

    // ~130ms moving-plate hit buffer: catch taps landing just as an upper plate hinges/falls or blind/chain finishes!
    if ((target && isTransitionallyBlocked(target)) || (moving && isPointInPegboard(pt))) {
      pendingTapBuffer = {
        x: pt.x,
        y: pt.y,
        isTouch: isTouch,
        ttl: 0.13,
        targetId: target ? target.id : null
      };
      return;
    }

    if (target) {
      tryUnscrew(target.id);
    } else if (isPointInPegboard(pt)) {
      particles.emitRing(pt.x, pt.y, 'rgba(92, 54, 24, 0.34)', 16);
    }
  }

  // ---- Responsive Dual-Mode Canvas Sizing (Portrait 9:13 & Desktop Board Workbench 360:372, distortion <= 1.005) ----
  function resizeCanvas() {
    var prevDesktopMode = desktopWorkbenchMode;
    desktopWorkbenchMode = computeDesktopWorkbenchMode();
    var v = getStageViewport();
    var rect = stageWrap.getBoundingClientRect();
    var availW = Math.max(180, Math.floor(rect.width));
    var availH = Math.max(200, Math.floor(rect.height));
    var aspect = v.w / v.h;
    var cssW, cssH;
    if (availW / availH <= aspect) {
      cssW = availW;
      cssH = Math.round(cssW / aspect);
      if (cssH > availH) {
        cssH = availH;
        cssW = Math.round(cssH * aspect);
      }
    } else {
      cssH = availH;
      cssW = Math.round(cssH * aspect);
      if (cssW > availW) {
        cssW = availW;
        cssH = Math.round(cssW / aspect);
      }
    }
    canvasScale = cssW / v.w;
    canvasDpr = Math.min(window.devicePixelRatio || 1, 2);

    var targetBufW = Math.round(cssW * canvasDpr);
    var targetBufH = Math.round(cssH * canvasDpr);
    var changed = (canvas.width !== targetBufW || canvas.height !== targetBufH || prevDesktopMode !== desktopWorkbenchMode);

    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.style.setProperty('--stage-w', cssW + 'px');
      document.documentElement.style.setProperty('--stage-half-w', Math.ceil(cssW * 0.5) + 'px');
    }
    if (changed) {
      canvas.width = targetBufW;
      canvas.height = targetBufH;
      renderScale = canvas.width / v.w;
      rebuildStaticCaches();
    } else {
      renderScale = canvas.width / v.w;
    }
    if (state) {
      syncHudAndButtons();
      syncDesktopConsole(true);
    }
    return changed;
  }

  function scheduleResize() {
    if (resizeRaf !== null) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = null;
      resizeCanvas();
    });
  }

  function clientToLogical(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: -100, y: -100 };
    var v = getStageViewport();
    return {
      x: v.ox + ((clientX - rect.left) / rect.width) * v.w,
      y: v.oy + ((clientY - rect.top) / rect.height) * v.h
    };
  }

  // ---- Pointer & Keyboard Input (with Cancel-on-Drag-Out & Moving-Plate Buffer) ----
  var DRAG_CANCEL_LOGICAL = 26;

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (screenMode !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((settingsModal && !settingsModal.classList.contains('hidden')) ||
        (restartModal && !restartModal.classList.contains('hidden')) ||
        (resultModal && !resultModal.classList.contains('hidden'))) {
      return;
    }
    AudioSys.init();
    pendingTapBuffer = null;
    var pt = clientToLogical(e.clientX, e.clientY);
    var isTouch = e.pointerType === 'touch';

    var targetSlot3 = false;
    if (!desktopWorkbenchMode && state && state.maxActiveBoxes < 3 && state.props.openBox3 > 0 && state.colorDeck.length > 0) {
      var r2 = getBoxRect(2);
      if (pt.x >= r2.x && pt.x <= r2.x + r2.w && pt.y >= r2.y && pt.y <= r2.y + r2.h) {
        targetSlot3 = true;
      }
    }

    var target = targetSlot3 ? null : findNearestScrew(pt.x, pt.y, isTouch, hasActiveMovingPlates());
    activePointer = {
      id: e.pointerId,
      downPt: pt,
      isTouch: isTouch,
      targetScrewId: target ? target.id : null,
      targetSlot3: targetSlot3,
      cancelled: false
    };
    pressedScrewId = (target && getScrewVisualLock(target).status === 'open') ? target.id : null;
    try {
      if (typeof canvas.setPointerCapture === 'function') {
        canvas.setPointerCapture(e.pointerId);
      }
    } catch (capErr) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    var pt = clientToLogical(e.clientX, e.clientY);
    if (activePointer && e.pointerId === activePointer.id) {
      if (!activePointer.cancelled) {
        var dDown = Math.sqrt(
          (pt.x - activePointer.downPt.x) * (pt.x - activePointer.downPt.x) +
          (pt.y - activePointer.downPt.y) * (pt.y - activePointer.downPt.y)
        );
        var draggedOut = dDown > DRAG_CANCEL_LOGICAL;
        if (!draggedOut && activePointer.targetScrewId) {
          var tSc = findScrewById(activePointer.targetScrewId);
          if (tSc) {
            var dSc = Math.sqrt((pt.x - tSc.x) * (pt.x - tSc.x) + (pt.y - tSc.y) * (pt.y - tSc.y));
            if (dSc > DRAG_CANCEL_LOGICAL + 4) draggedOut = true;
          }
        } else if (!draggedOut && activePointer.targetSlot3) {
          var r2m = getBoxRect(2);
          if (pt.x < r2m.x - 10 || pt.x > r2m.x + r2m.w + 10 || pt.y < r2m.y - 10 || pt.y > r2m.y + r2m.h + 10) {
            draggedOut = true;
          }
        }
        if (draggedOut) {
          activePointer.cancelled = true;
          pressedScrewId = null;
        }
      }
      return;
    }

    if (screenMode !== 'playing' || e.pointerType === 'touch' || !state || state.status !== 'playing') {
      hoverScrewId = null;
      return;
    }
    var near = findNearestScrew(pt.x, pt.y, false, false);
    if (near && getScrewVisualLock(near).status === 'open') {
      hoverScrewId = near.id;
      canvas.style.cursor = 'pointer';
    } else {
      hoverScrewId = null;
      canvas.style.cursor = 'default';
    }
  });

  canvas.addEventListener('pointerup', function (e) {
    if (!activePointer || e.pointerId !== activePointer.id) return;
    var ap = activePointer;
    activePointer = null;
    pressedScrewId = null;
    try {
      if (typeof canvas.releasePointerCapture === 'function' && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch (relErr) {}

    if (ap.cancelled || screenMode !== 'playing') return;
    var upPt = clientToLogical(e.clientX, e.clientY);
    var dUp = Math.sqrt(
      (upPt.x - ap.downPt.x) * (upPt.x - ap.downPt.x) +
      (upPt.y - ap.downPt.y) * (upPt.y - ap.downPt.y)
    );
    if (dUp > DRAG_CANCEL_LOGICAL) {
      return;
    }

    if (ap.targetSlot3) {
      var r2u = getBoxRect(2);
      if (upPt.x >= r2u.x - 10 && upPt.x <= r2u.x + r2u.w + 10 && upPt.y >= r2u.y - 10 && upPt.y <= r2u.y + r2u.h + 10) {
        triggerPropOpenBox3();
      }
      return;
    }

    handleTapCommit(upPt, ap.isTouch, ap.targetScrewId);
  });

  canvas.addEventListener('pointercancel', function (e) {
    if (activePointer && e.pointerId === activePointer.id) {
      activePointer = null;
      pressedScrewId = null;
    }
  });

  canvas.addEventListener('pointerleave', function () {
    hoverScrewId = null;
    canvas.style.cursor = 'default';
  });

  function isColorActiveInBoxes(colorKey) {
    if (!state) return false;
    for (var i = 0; i < state.maxActiveBoxes; i++) {
      var b = state.activeBoxes[i];
      if (b && b.color === colorKey && b.filled < 3) return true;
    }
    return false;
  }

  function pickBestPriorityScrew(accScrews) {
    if (!state || !accScrews || accScrews.length === 0) return null;
    var ck;
    for (ck in reusableOpenColorCounts) reusableOpenColorCounts[ck] = 0;
    var i, s;
    for (i = 0; i < accScrews.length; i++) {
      s = accScrews[i];
      reusableOpenColorCounts[s.color] = (reusableOpenColorCounts[s.color] || 0) + 1;
    }

    var best = null;
    var bestScore = -1e9;
    for (i = 0; i < accScrews.length; i++) {
      s = accScrews[i];
      if (!isColorActiveInBoxes(s.color)) continue;
      var sc = s.layer * 120;
      // Directly sealable color bonus (+1000)
      for (var bi = 0; bi < state.maxActiveBoxes; bi++) {
        var bx = state.activeBoxes[bi];
        if (bx && bx.color === s.color && bx.filled < 3) {
          var need = 3 - bx.filled;
          if ((reusableOpenColorCounts[s.color] || 0) >= need) {
            sc += 1000;
          }
          break;
        }
      }
      // Triggers hinge/fall on its plate (+500)
      var pScrews = plateBoardScrews[s.plateId];
      if (pScrews && pScrews.length <= 2) {
        sc += 500;
      }
      // Slight tie-breaker favoring central/upper bolts for clean first glance
      sc -= Math.abs(s.x - STAGE.W * 0.5) * 0.12 + s.y * 0.05;
      if (sc > bestScore) {
        bestScore = sc;
        best = s;
      }
    }
    return best;
  }

  function moveKeyboardFocus(dx, dy) {
    if (!state || state.status !== 'playing') return;
    refreshVisualTopologyIfNeeded();
    var acc = [];
    var i;
    for (i = 0; i < state.screws.length; i++) {
      if (getScrewVisualLock(state.screws[i]).status === 'open') {
        acc.push(state.screws[i]);
      }
    }
    if (acc.length === 0) {
      keyboardFocusId = null;
      return;
    }
    var cur = null;
    for (i = 0; i < acc.length; i++) {
      if (acc[i].id === keyboardFocusId) {
        cur = acc[i];
        break;
      }
    }
    if (!cur) {
      var topPick = pickBestPriorityScrew(acc);
      keyboardFocusId = topPick ? topPick.id : acc[0].id;
      return;
    }
    var best = null;
    var bestScore = 1e9;
    for (i = 0; i < acc.length; i++) {
      var cand = acc[i];
      if (cand.id === cur.id) continue;
      var vx = cand.x - cur.x;
      var vy = cand.y - cur.y;
      var dot = vx * dx + vy * dy;
      if (dot <= 4) continue;
      var perp = Math.abs(vx * dy - vy * dx);
      var metric = dot + perp * 2.2;
      if (metric < bestScore) {
        bestScore = metric;
        best = cand;
      }
    }
    if (best) {
      keyboardFocusId = best.id;
    } else {
      var curIdx = acc.indexOf(cur);
      var step = (dx + dy) >= 0 ? 1 : -1;
      keyboardFocusId = acc[(curIdx + step + acc.length) % acc.length].id;
    }
  }

  function closeRestartConfirm() {
    if (restartModal) restartModal.classList.add('hidden');
    blurActiveElement();
    var now = Juice.nowMs();
    lastFrameMs = now;
    camera.lastTime = now;
  }

  function openRestartConfirm() {
    if (pendingResultKind !== null) return;
    clearInputInteraction();
    AudioSys.resetTension();
    if (screenMode !== 'playing' || !restartModal) {
      loadLevel(currentLevelIndex, true, 'retry');
      return;
    }
    if (settingsModal) settingsModal.classList.add('hidden');
    var hasProg = state && (
      state.moves > 0 ||
      state.boxesPacked > 0 ||
      levelRunStats.propsUsed > 0 ||
      state.staging.length > 0 ||
      state.reserve.length > 0 ||
      (state.rushDebtSlots || 0) > 0
    );
    if (restartConfirmDesc) {
      if (hasProg) {
        restartConfirmDesc.textContent = '当前已封箱 ' + state.boxesPacked + '/' + state.totalBoxes + ' · 本关得分 ' + levelScore + '分，确定清空本关全部状态并重新开始吗？';
      } else {
        restartConfirmDesc.textContent = '确定重置当前关卡并重新开始吗？';
      }
    }
    restartModal.classList.remove('hidden');
  }

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var key = e.key;
    var settingsOpen = !settingsModal.classList.contains('hidden');
    var restartOpen = restartModal && !restartModal.classList.contains('hidden');
    if (
      !settingsOpen && !restartOpen && (
        key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' ||
        key === ' ' || key === 'Enter'
      )
    ) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (restartOpen) {
      if (key === 'Escape') {
        AudioSys.playClick();
        closeRestartConfirm();
      } else if (key === 'Enter' || key === 'r' || key === 'R') {
        closeRestartConfirm();
        AudioSys.init();
        AudioSys.playClick();
        loadLevel(currentLevelIndex, true, 'retry');
      }
      return;
    }

    if (settingsOpen) {
      if (key === 'Escape' || key === 'p' || key === 'P') {
        AudioSys.playClick();
        closeSettingsModal();
      }
      return;
    }

    // Global Mute hotkey (M)
    if (key === 'm' || key === 'M') {
      toggleMuteState();
      return;
    }

    if (screenMode === 'title') {
      if (key === ' ' || key === 'Enter') {
        blurActiveElement();
        AudioSys.init();
        AudioSys.playClick();
        loadLevel(currentLevelIndex, true, 'fresh');
      }
      return;
    }

    if (screenMode === 'won' || screenMode === 'lost') {
      if (key === ' ' || key === 'Enter') {
        handleResultPrimaryAction();
      } else if (key === 'r' || key === 'R') {
        blurActiveElement();
        AudioSys.playClick();
        loadLevel(currentLevelIndex, true, 'retry');
      }
      return;
    }

    if (screenMode === 'playing') {
      if (key === 'p' || key === 'P' || key === 'Escape') {
        openSettingsModal();
      } else if (key === '1') {
        triggerPropOpenBox3();
      } else if (key === '2') {
        triggerPropPackBox1();
      } else if (key === '3') {
        triggerPropClearStaging();
      } else if (key === 'r' || key === 'R') {
        AudioSys.init();
        AudioSys.playClick();
        openRestartConfirm();
      } else if (key === 'ArrowLeft') {
        moveKeyboardFocus(-1, 0);
      } else if (key === 'ArrowRight') {
        moveKeyboardFocus(1, 0);
      } else if (key === 'ArrowUp') {
        moveKeyboardFocus(0, -1);
      } else if (key === 'ArrowDown') {
        moveKeyboardFocus(0, 1);
      } else if (key === ' ' || key === 'Enter') {
        if (keyboardFocusId) {
          tryUnscrew(keyboardFocusId);
        } else {
          moveKeyboardFocus(1, 0);
        }
      }
    }
  });

  // ---- Button Event Bindings ----
  btnStart.addEventListener('click', function () {
    this.blur();
    AudioSys.init();
    AudioSys.playClick();
    loadLevel(currentLevelIndex, true, 'fresh');
  });

  btnPropOpen3.addEventListener('click', function () {
    this.blur();
    triggerPropOpenBox3();
  });
  if (deskBoxLockBtn) {
    deskBoxLockBtn.addEventListener('click', function () {
      this.blur();
      AudioSys.init();
      triggerPropOpenBox3();
    });
  }
  btnPropPack1.addEventListener('click', function () {
    this.blur();
    triggerPropPackBox1();
  });
  btnPropClear.addEventListener('click', function () {
    this.blur();
    triggerPropClearStaging();
  });

  if (btnRescueGiveUp) {
    btnRescueGiveUp.addEventListener('click', function () {
      this.blur();
      AudioSys.init();
      AudioSys.playClick();
      loadLevel(currentLevelIndex, true, 'retry');
    });
  }

  btnMute.addEventListener('click', function () {
    this.blur();
    toggleMuteState();
  });

  btnRestartTop.addEventListener('click', function () {
    this.blur();
    AudioSys.init();
    AudioSys.playClick();
    openRestartConfirm();
  });

  if (btnCloseRestart) {
    btnCloseRestart.addEventListener('click', function () {
      this.blur();
      AudioSys.playClick();
      closeRestartConfirm();
    });
  }

  if (btnRestartCancel) {
    btnRestartCancel.addEventListener('click', function () {
      this.blur();
      AudioSys.playClick();
      closeRestartConfirm();
    });
  }

  if (btnRestartConfirm) {
    btnRestartConfirm.addEventListener('click', function () {
      this.blur();
      closeRestartConfirm();
      AudioSys.init();
      AudioSys.playClick();
      loadLevel(currentLevelIndex, true, 'retry');
    });
  }

  if (restartModal) {
    restartModal.addEventListener('click', function (e) {
      if (e.target === restartModal) {
        AudioSys.playClick();
        closeRestartConfirm();
      }
    });
  }

  btnSettings.addEventListener('click', function () {
    this.blur();
    openSettingsModal();
  });

  btnCloseSettings.addEventListener('click', function () {
    this.blur();
    AudioSys.playClick();
    closeSettingsModal();
  });

  if (btnResumePlay) {
    btnResumePlay.addEventListener('click', function () {
      this.blur();
      AudioSys.playClick();
      closeSettingsModal();
    });
  }

  settingsModal.addEventListener('click', function (e) {
    if (e.target === settingsModal) {
      closeSettingsModal();
    }
  });

  toggleMute.addEventListener('click', function () {
    this.blur();
    toggleMuteState();
  });

  toggleShake.addEventListener('click', function () {
    this.blur();
    prefs.reduceShake = !prefs.reduceShake;
    applyPrefsToSystems();
    savePrefs();
    AudioSys.playClick();
  });

  toggleFlash.addEventListener('click', function () {
    this.blur();
    prefs.reduceFlash = !prefs.reduceFlash;
    applyPrefsToSystems();
    savePrefs();
    AudioSys.playClick();
  });

  btnResultPrimary.addEventListener('click', function () {
    this.blur();
    handleResultPrimaryAction();
  });

  btnResultRetry.addEventListener('click', function () {
    this.blur();
    AudioSys.init();
    AudioSys.playClick();
    if (screenMode === 'won') {
      loadLevel(currentLevelIndex, true, 'retry');
    } else {
      loadLevel(currentLevelIndex, false, 'retry');
    }
  });

  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', scheduleResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }

  // ---- Simulation Tick (Strictly Freezes ALL Timers & Animations When Paused or Modal Open!) ----
  function updateSimulation(dt, now) {
    var settingsOpenNow = settingsModal && !settingsModal.classList.contains('hidden');
    var restartOpenNow = restartModal && !restartModal.classList.contains('hidden');
    var resultOpenNow = resultModal && !resultModal.classList.contains('hidden');

    // Hard freeze when Pause/Settings or Restart modal is open
    if (settingsOpenNow || restartOpenNow) {
      AudioSys.resetTension();
      camera.lastTime = now;
      return;
    }

    // When Win/Lose modal is open: freeze ALL gameplay timers & board animations; advance only modal score rollup
    if (resultOpenNow) {
      AudioSys.resetTension();
      camera.lastTime = now;
      if (resultRollup && resultRollup.active) {
        resultRollup.t += dt;
        var ruR = Math.min(1, resultRollup.t / resultRollup.dur);
        var easedR = 1 - Math.pow(1 - ruR, 3);
        resScore.textContent = String(Math.round(resultRollup.to * easedR));
        resultRollup.tickAcc += dt;
        if (ruR < 1 && resultRollup.tickAcc >= 0.068) {
          resultRollup.tickAcc = 0;
          AudioSys.playScoreTick(ruR);
        }
        if (ruR >= 1 && !resultRollup.stamped) {
          resultRollup.stamped = true;
          resultRollup.active = false;
          resScore.textContent = String(resultRollup.to);
          if (resStamp) {
            resStamp.classList.remove('stamp-pending');
            resStamp.classList.add('stamp-slam');
          }
          if (resultPanel) {
            resultPanel.classList.add('panel-thud');
          }
          AudioSys.playStampSlam(resultRollup.isWin);
        }
      }
      return;
    }

    elapsedSec += dt;
    camera.update(now);
    flasher.update(dt);

    var frozen = hitStop.isFrozen(now);
    var simDt = frozen ? 0 : dt;
    var activeGameplayTick = (screenMode === 'playing' && state && state.status === 'playing' && pendingResultKind === null && simDt > 0);

    if (activeGameplayTick) {
      levelElapsedSec += simDt;
      syncClockDisplay(false);
      comboTracker.update(simDt);

      // Process ~130ms moving-plate input buffer as soon as target screw unlocks
      if (pendingTapBuffer) {
        pendingTapBuffer.ttl -= simDt;
        var bufSc = null;
        if (pendingTapBuffer.targetId) {
          var candBuf = findScrewById(pendingTapBuffer.targetId);
          if (candBuf && !candBuf.removed && candBuf.state === 'board' && getScrewVisualLock(candBuf).status === 'open') {
            bufSc = candBuf;
          }
        }
        if (!bufSc) {
          var nearBuf = findNearestScrew(pendingTapBuffer.x, pendingTapBuffer.y, pendingTapBuffer.isTouch, true);
          if (nearBuf && getScrewVisualLock(nearBuf).status === 'open') {
            bufSc = nearBuf;
          }
        }
        if (bufSc) {
          pendingTapBuffer = null;
          tryUnscrew(bufSc.id);
        } else if (pendingTapBuffer.ttl <= 0) {
          var expiredBuf = pendingTapBuffer;
          pendingTapBuffer = null;
          var fallbackLocked = findNearestScrew(expiredBuf.x, expiredBuf.y, expiredBuf.isTouch, false);
          if (fallbackLocked && getScrewVisualLock(fallbackLocked).status !== 'open' && getScrewVisualLock(fallbackLocked).status !== 'revealing') {
            tryUnscrew(fallbackLocked.id);
          } else if (isPointInPegboard(expiredBuf)) {
            particles.emitRing(expiredBuf.x, expiredBuf.y, 'rgba(92, 54, 24, 0.34)', 16);
          }
        }
      }

      // Fever Overdrive countdown & gentle idle meter decay (strictly frozen when paused/modal/win-pending)
      if (feverOverdriveTimer > 0) {
        feverOverdriveTimer = Math.max(0, feverOverdriveTimer - simDt);
        feverMeter = (feverOverdriveTimer / FEVER_OVERDRIVE_DUR) * 100;
        if (feverOverdriveTimer <= 0) {
          feverMeter = 0;
        }
      } else if (feverMeter > 0) {
        feverMeter = Math.max(0, feverMeter - simDt * 5.2);
      }
    }

    // Smooth Golden Fever intensity + zero-churn body class toggle
    var isFeverNow = (screenMode === 'playing' && (feverOverdriveTimer > 0 || (comboTracker.combo >= 2 && comboTracker.getRatio() > 0.05)));
    if (isFeverNow) {
      feverIntensity = Math.min(1, feverIntensity + dt * 3.2);
    } else if (feverIntensity > 0) {
      feverIntensity = Math.max(0, feverIntensity - dt * 2.0);
    }
    if (isFeverNow !== feverDomActive) {
      feverDomActive = isFeverNow;
      if (document.body) {
        document.body.classList.toggle('is-fever', isFeverNow);
      }
    }

    // RAF-driven zero-leak adaptive tension bed (danger escapement -> rescue heartbeat)
    var tensionLevel = 0;
    if (screenMode === 'playing' && state && pendingResultKind === null) {
      var effMaxT = AI.getEffectiveStagingMax(state);
      if (state.status === 'rescue') tensionLevel = 2;
      else if (state.status === 'playing' && state.staging.length >= Math.max(1, effMaxT - 1)) tensionLevel = 1;
    }
    AudioSys.tickTension(dt, tensionLevel);

    var i, k;
    for (i = 0; i < 3; i++) {
      boxSprings[i].update(dt);
      if (boxEnterTimers[i] > 0) boxEnterTimers[i] = Math.max(0, boxEnterTimers[i] - dt);
      if (boxPulseTimers[i] > 0) boxPulseTimers[i] = Math.max(0, boxPulseTimers[i] - dt);

      var rb = boxRescueBadges[i];
      if (rb) {
        if (rb.delay > 0) {
          rb.delay -= dt;
        } else {
          if (!rb.announced) {
            rb.announced = true;
            AudioSys.playRescueAirdrop();
            var rbr = getBoxRect(i);
            floatTexts.emit(rbr.x + rbr.w * 0.5, rbr.y - 4, 'AI配盒支援!', '#FFE066', 0.92, { vy: -22 });
          }
          rb.t += dt;
          if (rb.t >= rb.dur) {
            boxRescueBadges[i] = null;
          }
        }
      }

      // Golden Rush Box countdown -> triggers real 死线债 (Rush Debt) on expiration!
      var rsh = boxRushTimers[i];
      if (rsh && activeGameplayTick) {
        if (rsh.delay > 0) {
          rsh.delay -= simDt;
        } else {
          if (!rsh.announced) {
            rsh.announced = true;
            var rshr = getBoxRect(i);
            floatTexts.emit(rshr.x + rshr.w * 0.5, rshr.y - 4, '⚡ 加急金盒!', '#FFE066', 0.94, { vy: -22 });
          }
          var curBoxR = state.activeBoxes[i];
          if (!curBoxR || curBoxR.color !== rsh.color) {
            boxRushTimers[i] = null;
          } else {
            rsh.t -= simDt;
            if (rsh.t <= 0) {
              applyRushBoxTimeout(i);
            }
          }
        }
      }
    }
    for (i = 0; i < 5; i++) {
      stagingSprings[i].update(dt);
    }

    for (k in blockerFlashTimers) {
      if (Object.prototype.hasOwnProperty.call(blockerFlashTimers, k)) {
        blockerFlashTimers[k] -= dt;
        if (blockerFlashTimers[k] <= 0) delete blockerFlashTimers[k];
      }
    }
    for (k in hintScrewTimers) {
      if (Object.prototype.hasOwnProperty.call(hintScrewTimers, k)) {
        hintScrewTimers[k] -= dt;
        if (hintScrewTimers[k] <= 0) delete hintScrewTimers[k];
      }
    }
    for (k in screwRattleTimers) {
      if (Object.prototype.hasOwnProperty.call(screwRattleTimers, k)) {
        screwRattleTimers[k] -= dt;
        if (screwRattleTimers[k] <= 0) delete screwRattleTimers[k];
      }
    }
    for (k in chainStrainTimers) {
      if (Object.prototype.hasOwnProperty.call(chainStrainTimers, k)) {
        chainStrainTimers[k] -= dt;
        if (chainStrainTimers[k] <= 0) {
          delete chainStrainTimers[k];
          boardStaticDirty = true;
        }
      }
    }

    // Blind '?' screw synced kraft-rip + flip animation
    for (k in blindReveals) {
      if (Object.prototype.hasOwnProperty.call(blindReveals, k)) {
        var brv = blindReveals[k];
        if (brv.delay > 0) {
          brv.delay -= dt;
          continue;
        }
        if (!brv.triggered) {
          brv.triggered = true;
          AudioSys.playBlindRip(brv.x);
          particles.emitBurst(brv.x, brv.y, 8, {
            colors: ['#EED29F', '#D4A85B', '#FFF8E0'],
            speedMin: 40, speedMax: 125, shape: 'shard', gravity: 240, sizeMin: 3, sizeMax: 6, lifeMin: 0.25, lifeMax: 0.45
          });
          particles.emitRing(brv.x, brv.y, '#FFE57F', 24);
          floatTexts.emit(brv.x, Math.max(STAGE.BOARD_Y + 18, brv.y - 18), '盲审揭牌!', '#FFF5C2', 0.86, { vy: -34 });
        }
        brv.t += dt;
        if (!brv.halfFlipped && brv.t >= brv.dur * 0.5) {
          brv.halfFlipped = true;
          delete blindVisualHidden[k];
          var brvSc = findScrewById(k);
          if (!brvSc || brvSc._visOcc || boardStaticHasOpenPass2) {
            invalidateBoardVisualCache();
          }
        }
        if (brv.t >= brv.dur) {
          delete blindVisualHidden[k];
          delete blindReveals[k];
          if (boardStaticHasOpenPass2) {
            boardStaticDirty = true;
          }
        }
      }
    }

    // Brass chain snap choreography
    for (i = chainShatters.length - 1; i >= 0; i--) {
      var cs = chainShatters[i];
      if (cs.delay > 0) {
        cs.delay -= dt;
        continue;
      }
      if (!cs.triggered) {
        cs.triggered = true;
        delete chainVisualLocked[cs.targetScrewId];
        invalidateBoardVisualCache();
        var midX = (cs.fromX + cs.toX) * 0.5;
        var midY = (cs.fromY + cs.toY) * 0.5;
        AudioSys.playChainSnap(midX);
        camera.add(0.16);
        particles.emitBurst(midX, midY, 12, {
          colors: ['#F5D06C', '#FFF2B2', '#B57A1A', '#FFFFFF'],
          speedMin: 60, speedMax: 185, shape: 'spark', gravity: 380, lifeMin: 0.25, lifeMax: 0.5
        });
        particles.emitRing(cs.toX, cs.toY, '#FFE066', 28);
        floatTexts.emit(midX, Math.max(STAGE.BOARD_Y + 18, midY - 12), '锁链崩断!', '#FFE57F', 0.90, { vy: -36 });
      }
      cs.t += dt;
      if (cs.t >= cs.dur) {
        chainShatters.splice(i, 1);
      }
    }

    // Advisor wax-seal crack/shatter choreography synced to box-seal slam
    for (i = sealCracks.length - 1; i >= 0; i--) {
      var sck = sealCracks[i];
      if (sck.delay > 0) {
        sck.delay -= dt;
        continue;
      }
      if (!sck.triggered) {
        sck.triggered = true;
        if (sck.remaining > 0) {
          sealVisualHits[sck.screwId] = sck.remaining;
        } else {
          delete sealVisualHits[sck.screwId];
        }
        var sckObj = findScrewById(sck.screwId);
        if (!sckObj || sckObj._visOcc || (sck.remaining <= 0 && boardStaticHasOpenPass2)) {
          invalidateBoardVisualCache();
        }
        if (sck.shattered) {
          AudioSys.playAdvisorShatter(sck.x, sck.cascadeIdx || 0);
          camera.add(0.20);
          particles.emitBurst(sck.x, sck.y, 14, {
            colors: ['#A81028', '#D92638', '#FFE066', '#FFFFFF'],
            speedMin: 65, speedMax: 195, shape: 'shard', gravity: 400, sizeMin: 3.5, sizeMax: 7
          });
          particles.emitRing(sck.x, sck.y, '#FF4D5E', 30);
          floatTexts.emit(sck.x, Math.max(STAGE.BOARD_Y + 18, sck.y - 18), '封条碎裂!', '#FFD1DA', 0.92, { vy: -38 });
        } else {
          AudioSys.playAdvisorCrack(sck.x, sck.remaining, sck.cascadeIdx || 0);
          particles.emitBurst(sck.x, sck.y, 7, {
            colors: ['#A81028', '#FFE066', '#FFC2CC'],
            speedMin: 40, speedMax: 120, shape: 'shard', gravity: 320, sizeMin: 2.5, sizeMax: 5
          });
          floatTexts.emit(sck.x, Math.max(STAGE.BOARD_Y + 18, sck.y - 16), '封条裂纹!', '#FFE0A3', 0.84, { vy: -30 });
        }
      }
      sck.t += dt;
      if (sck.t >= sck.dur) {
        sealCracks.splice(i, 1);
      }
    }

    for (k in plateVisualHolds) {
      if (Object.prototype.hasOwnProperty.call(plateVisualHolds, k)) {
        var ph = plateVisualHolds[k];
        ph.delay -= dt;
        if (ph.delay <= 0) {
          delete plateVisualHolds[k];
          triggerPlateVisualEvent(ph.ev, now);
          invalidateBoardVisualCache();
        }
      }
    }

    // Physical hinged pendulum with safe pegboard-frame elastic bounce + falling gravity
    if (state && simDt > 0) {
      var newlySettled = false;
      var anyStillSwinging = false;
      for (i = 0; i < state.plates.length; i++) {
        var p = state.plates[i];
        if (plateVisualHolds[p.id]) continue;
        if (p.state === 'hinged') {
          var diff = p.hingeAngle - p.hingeTarget;
          var alpha = -28 * Math.sin(diff) - 4.4 * p.hingeVel;
          p.hingeVel += alpha * simDt;
          p.hingeAngle += p.hingeVel * simDt;
          if (p.hingeMin !== undefined && p.hingeAngle < p.hingeMin) {
            p.hingeAngle = p.hingeMin;
            if (p.hingeVel < 0) p.hingeVel *= -0.35;
          } else if (p.hingeMax !== undefined && p.hingeAngle > p.hingeMax) {
            p.hingeAngle = p.hingeMax;
            if (p.hingeVel > 0) p.hingeVel *= -0.35;
          }
          var curA = plateHingeAlphas[p.id] !== undefined ? plateHingeAlphas[p.id] : 1.0;
          if (curA > 0.68) {
            plateHingeAlphas[p.id] = Math.max(0.68, curA - simDt * 2.0);
          }
          if (!p._hingeSettled) {
            if (curA <= 0.685 && Math.abs(p.hingeVel) < 0.025 && Math.abs(p.hingeAngle - p.hingeTarget) < 0.015) {
              p.hingeVel = 0;
              p.hingeAngle = p.hingeTarget;
              plateHingeAlphas[p.id] = 0.68;
              p._hingeSettled = true;
              newlySettled = true;
            } else {
              anyStillSwinging = true;
            }
          }
        } else if (p.state === 'falling') {
          p.fallVy += 1560 * simDt;
          p.fallX += p.fallVx * simDt;
          p.fallY += p.fallVy * simDt;
          p.fallAngle += p.fallVAngle * simDt;
          if (p.fallY > STAGE.BOARD_Y + STAGE.BOARD_H + 140) {
            p.state = 'gone';
            var doneSp = plateSpriteCache[p.id];
            if (doneSp && doneSp.canvas) {
              doneSp.canvas.width = 0;
              doneSp.canvas.height = 0;
            }
            delete plateSpriteCache[p.id];
          }
        }
      }
      // Rebuild static cache ONCE only after ALL swinging plates finish settling (zero staggered rebuild spikes!)
      if (newlySettled && !anyStillSwinging) {
        boardStaticDirty = true;
      }
    }

    for (i = drillFlashes.length - 1; i >= 0; i--) {
      drillFlashes[i].t += dt;
      if (drillFlashes[i].t >= drillFlashes[i].dur) {
        drillFlashes.splice(i, 1);
      }
    }

    for (i = flightAnims.length - 1; i >= 0; i--) {
      var fa = flightAnims[i];
      if (fa.delay > 0) {
        fa.delay -= dt;
        continue;
      }
      fa.t += dt;
      if (fa.t >= fa.unscrewDur) {
        var curPose = computeFlightPose(fa);
        trails.sample(
          fa.screwId,
          curPose.x,
          curPose.y,
          (COLORS[fa.color] || COLORS.coral).main,
          feverOverdriveTimer > 0 || comboTracker.combo >= 2 || fa.isRescuePull
        );
      }
      var total = fa.unscrewDur + fa.flyDur;
      if (fa.t >= total) {
        delete inFlightIds[fa.screwId];
        if (fa.sealGhostId !== null) {
          for (var sgi = 0; sgi < sealedGhosts.length; sgi++) {
            if (sealedGhosts[sgi].id === fa.sealGhostId) {
              sealedGhosts[sgi].landedCount += 1;
              break;
            }
          }
        }
        if (!fa.onLandTriggered) {
          fa.onLandTriggered = true;
          if (fa.targetKind === 'box') {
            boxSprings[fa.targetSlot].impulse(1.16, 0.86);
            triggerDesktopBoxPop(fa.targetSlot);
            AudioSys.playBoxLand(fa.targetHole + 1, fa.tx);
            particles.emitBurst(fa.tx, fa.ty, 5, {
              colors: [COLORS[fa.color].main, '#FFFFFF'],
              speedMin: 35, speedMax: 110, shape: 'spark', gravity: 160, lifeMin: 0.16, lifeMax: 0.3
            });
          } else if (fa.targetKind === 'staging') {
            stagingSprings[fa.targetSlot].impulse(1.18, 0.84);
            AudioSys.playStagingLand(fa.targetSlot + 1, fa.tx);
          } else if (fa.targetKind === 'reserve') {
            AudioSys.playReserveLand();
          }
        }
        flightAnims.splice(i, 1);
      }
    }

    // 3-stage zero-ghosting sealed box lid-slam (0-52% solid slam -> 52-78% lift fade -> 78-100% clean new box pop)
    for (i = sealedGhosts.length - 1; i >= 0; i--) {
      var sg = sealedGhosts[i];
      if (sg.delay > 0) {
        sg.delay -= dt;
        continue;
      }
      if (!sg.triggered) {
        sg.triggered = true;
        var br = getBoxRect(sg.slotIndex);
        var bcx = br.x + br.w * 0.5;
        var bcy = br.y + br.h * 0.5;
        var tier = Math.min(4, sg.combo || 1);
        boxSprings[sg.slotIndex].impulse(1.22 + tier * 0.02, 0.80 - tier * 0.02);
        triggerDesktopBoxPop(sg.slotIndex);
        camera.add(0.24 + tier * 0.08);
        hitStop.trigger(32 + tier * 11, now);
        flasher.trigger('#FFF6D6', 0.12 + tier * 0.03, now);
        AudioSys.playBoxSeal(sg.combo, bcx);
        if (sg.rushBonus > 0) {
          AudioSys.playRushSuccess(bcx);
        }
        var col = COLORS[sg.color] || COLORS.coral;
        particles.emitBurst(bcx, bcy, 16 + tier * 8 + (sg.rushBonus > 0 ? 12 : 0), {
          colors: sg.rushBonus > 0 ? ['#FFD43B', '#FFF5B8', col.main, '#FFFFFF'] : [col.main, col.light, '#FFE066', '#FFFFFF'],
          speedMin: 70, speedMax: 230 + tier * 20, shape: 'confetti', gravity: 340, lifeMin: 0.4, lifeMax: 0.82
        });
        particles.emitRing(bcx, bcy, sg.rushBonus > 0 ? '#FFD43B' : col.main, 48 + tier * 6);
        var tag = sg.rushBonus > 0
          ? ('⚡加急 +' + sg.rushBonus + (sg.rushPropName ? ' +道具!' : '!'))
          : (sg.feverMult > 1 ? ('⚡过载×2 +' + sg.bonus) : (sg.combo >= 2 ? ('连环封箱 ×' + sg.combo + '!') : ('封箱 +' + sg.bonus)));
        // Delayed 140ms & anchored cleanly above stamp pill so text NEVER collides with '已封箱 ✓'!
        floatTexts.emit(bcx, br.y + 4, tag, sg.rushBonus > 0 ? '#FFF3B0' : '#FFE57F', (sg.rushBonus > 0 || sg.combo >= 2 || sg.feverMult > 1) ? 1.06 : 0.96, {
          delay: 0.14,
          vy: -26,
          maxLife: 0.82
        });
      }
      sg.t += simDt;
      if (!sg.enterTriggered && sg.t >= sg.dur * 0.76) {
        sg.enterTriggered = true;
        boxEnterTimers[sg.slotIndex] = 0.20;
      }
      if (sg.t >= sg.dur) {
        sealedGhosts.splice(i, 1);
      }
    }

    trails.update(dt);
    particles.update(dt);
    floatTexts.update(dt);

    if (pendingResultKind && pendingResultTimer > 0) {
      pendingResultTimer -= dt;
      if (pendingResultTimer <= 0) {
        var kind = pendingResultKind;
        pendingResultKind = null;
        showResultModal(kind);
      }
    }
  }

  // ---- Shared Vector Path Helpers (All 6 Analytical Shapes, Zero Double-Alpha Seams!) ----
  function drawRoundedRectPathOn(c, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function drawRoundedRectPath(x, y, w, h, r) {
    drawRoundedRectPathOn(ctx, x, y, w, h, r);
  }

  // Exact single-path polygon offset & fillet renderer for lbracket, tplate, hex
  function drawRoundedPolyPathOn(c, pts, ox, oy, expand, convexR, concaveR) {
    var n = pts.length;
    if (n < 3) return;
    // Signed shoelace area in canvas Y-down coords (> 0 means clockwise)
    var area2 = 0;
    var i;
    for (i = 0; i < n; i++) {
      var p0 = pts[i];
      var p1 = pts[(i + 1) % n];
      area2 += p0.x * p1.y - p1.x * p0.y;
    }
    var cwSign = area2 >= 0 ? 1 : -1;

    // Outward unit edge normals
    var norms = [];
    for (i = 0; i < n; i++) {
      var a = pts[i];
      var b = pts[(i + 1) % n];
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      norms.push({ x: (dy / len) * cwSign, y: (-dx / len) * cwSign });
    }

    // Offset vertices via exact miter formula (for 90-deg orthogonal corners, denom = 1 -> exact!)
    var out = [];
    var isConcave = [];
    for (i = 0; i < n; i++) {
      var nPrev = norms[(i - 1 + n) % n];
      var nCur = norms[i];
      var cross = (nPrev.x * nCur.y - nPrev.y * nCur.x) * cwSign;
      isConcave.push(cross < -0.01);
      var denom = 1 + nPrev.x * nCur.x + nPrev.y * nCur.y;
      var scale = denom > 0.2 ? (expand / denom) : expand;
      out.push({
        x: ox + pts[i].x + (nPrev.x + nCur.x) * scale,
        y: oy + pts[i].y + (nPrev.y + nCur.y) * scale
      });
    }

    // Start at midpoint of last edge so every single vertex gets arcTo rounding cleanly!
    var startX = (out[n - 1].x + out[0].x) * 0.5;
    var startY = (out[n - 1].y + out[0].y) * 0.5;
    c.beginPath();
    c.moveTo(startX, startY);
    for (i = 0; i < n; i++) {
      var prev = out[(i - 1 + n) % n];
      var cur = out[i];
      var next = out[(i + 1) % n];
      var len1 = Math.sqrt((cur.x - prev.x) * (cur.x - prev.x) + (cur.y - prev.y) * (cur.y - prev.y));
      var len2 = Math.sqrt((next.x - cur.x) * (next.x - cur.x) + (next.y - cur.y) * (next.y - cur.y));
      var baseR = isConcave[i] ? (concaveR - expand * 0.5) : (convexR + expand * 0.5);
      var r = Math.max(1.5, Math.min(baseR, Math.min(len1, len2) * 0.44));
      c.arcTo(cur.x, cur.y, next.x, next.y, r);
    }
    c.closePath();
  }

  function drawPlateShapePathOn(c, plate, ox, oy, expand) {
    var exp = expand || 0;
    var shape = plate.shape || 'rect';
    var hw = plate.w * 0.5;
    var hh = plate.h * 0.5;

    if (shape === 'disc') {
      var rad = Math.max(4, (plate.radius || hw) + exp);
      c.beginPath();
      c.arc(ox, oy, rad, 0, Math.PI * 2);
      c.closePath();
      return;
    }
    if (shape === 'bar') {
      var bw = Math.max(8, plate.w + exp * 2);
      var bh = Math.max(8, plate.h + exp * 2);
      drawRoundedRectPathOn(c, ox - bw * 0.5, oy - bh * 0.5, bw, bh, bh * 0.5);
      return;
    }
    if (shape === 'hex') {
      var hPts = AI.getPlateLocalOutline(plate);
      drawRoundedPolyPathOn(c, hPts, ox, oy, exp, plate.cornerR || 8, 6);
      return;
    }
    if (shape === 'lbracket' || shape === 'tplate') {
      var pPts = AI.getPlateLocalOutline(plate);
      drawRoundedPolyPathOn(c, pPts, ox, oy, exp, plate.cornerR || 12, 8.5);
      return;
    }
    // 'rect'
    var rw = Math.max(8, plate.w + exp * 2);
    var rh = Math.max(8, plate.h + exp * 2);
    drawRoundedRectPathOn(c, ox - rw * 0.5, oy - rh * 0.5, rw, rh, (plate.cornerR || 13) + exp);
  }

  function strokeColorMarkPath(c, size, mark) {
    if (mark === 'cross') {
      c.beginPath();
      c.moveTo(-size, 0);
      c.lineTo(size, 0);
      c.moveTo(0, -size);
      c.lineTo(0, size);
      c.stroke();
    } else if (mark === 'slot') {
      c.beginPath();
      c.moveTo(-size, 0);
      c.lineTo(size, 0);
      c.stroke();
    } else if (mark === 'triangle') {
      c.beginPath();
      c.moveTo(0, -size * 0.9);
      c.lineTo(size * 0.9, size * 0.7);
      c.lineTo(-size * 0.9, size * 0.7);
      c.closePath();
      c.stroke();
    } else if (mark === 'diamond') {
      c.beginPath();
      c.moveTo(0, -size);
      c.lineTo(size, 0);
      c.lineTo(0, size);
      c.lineTo(-size, 0);
      c.closePath();
      c.stroke();
    } else {
      c.beginPath();
      c.arc(0, 0, size * 0.65, 0, Math.PI * 2);
      c.stroke();
    }
  }

  function drawColorMarkOn(c, x, y, size, mark, strokeColor, lineW) {
    c.save();
    c.translate(x, y);
    c.strokeStyle = strokeColor;
    c.lineWidth = lineW || 2.1;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    strokeColorMarkPath(c, size, mark);
    c.restore();
  }

  function drawColorMark(x, y, size, mark, strokeColor, lineW) {
    drawColorMarkOn(ctx, x, y, size, mark, strokeColor, lineW);
  }

  // ---- Offscreen Static Workbench & Screw/Mechanic Sprite Baking ----
  function bakeWorkbenchBg() {
    var scale = Math.max(1, renderScale);
    var key = canvas.width + 'x' + canvas.height + (desktopWorkbenchMode ? 'D' : 'P');
    if (bgCacheCanvas && bgCacheKey === key) return;
    releaseBgCache();
    bgCacheKey = key;

    var pad = 24;
    var logW = STAGE.W + pad * 2;
    var logH = STAGE.H + pad * 2;
    bgCacheCanvas = makeOffscreen(logW * scale, logH * scale);
    var bc = bgCacheCanvas.getContext('2d', { alpha: false }) || bgCacheCanvas.getContext('2d');
    bc.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);

    var bgGrad = bc.createLinearGradient(0, -pad, 0, STAGE.H + pad);
    bgGrad.addColorStop(0, '#F6DEC0');
    bgGrad.addColorStop(0.35, '#EBC99F');
    bgGrad.addColorStop(1, '#DDA973');
    bc.fillStyle = bgGrad;
    bc.fillRect(-pad, -pad, logW, logH);

    // Subtle maple plank seams
    bc.strokeStyle = 'rgba(130, 74, 30, 0.08)';
    bc.lineWidth = 1;
    for (var x = -15; x < STAGE.W + pad; x += 60) {
      bc.beginPath();
      bc.moveTo(x, -pad);
      bc.lineTo(x, STAGE.H + pad);
      bc.stroke();
    }

    // Recessed craft cutting-mat pegboard
    drawRoundedRectPathOn(bc, STAGE.BOARD_X, STAGE.BOARD_Y, STAGE.BOARD_W, STAGE.BOARD_H, 18);
    var matGrad = bc.createLinearGradient(0, STAGE.BOARD_Y, 0, STAGE.BOARD_Y + STAGE.BOARD_H);
    matGrad.addColorStop(0, '#DFBA8B');
    matGrad.addColorStop(1, '#CCA06B');
    bc.fillStyle = matGrad;
    bc.fill();

    // Recessed 8px top inner bevel shadow clipped strictly inside pegboard cavity
    bc.save();
    bc.clip();
    var insetSh = bc.createLinearGradient(0, STAGE.BOARD_Y, 0, STAGE.BOARD_Y + 9);
    insetSh.addColorStop(0, 'rgba(72, 34, 10, 0.22)');
    insetSh.addColorStop(1, 'rgba(72, 34, 10, 0)');
    bc.fillStyle = insetSh;
    bc.fillRect(STAGE.BOARD_X, STAGE.BOARD_Y, STAGE.BOARD_W, 10);
    bc.restore();

    drawRoundedRectPathOn(bc, STAGE.BOARD_X, STAGE.BOARD_Y, STAGE.BOARD_W, STAGE.BOARD_H, 18);
    bc.lineWidth = 2.6;
    bc.strokeStyle = 'rgba(124, 68, 26, 0.46)';
    bc.stroke();
    drawRoundedRectPathOn(bc, STAGE.BOARD_X + 2.5, STAGE.BOARD_Y + 2.5, STAGE.BOARD_W - 5, STAGE.BOARD_H - 5, 16);
    bc.lineWidth = 1.2;
    bc.strokeStyle = 'rgba(255, 240, 212, 0.38)';
    bc.stroke();

    // Subtle craft-mat ruler tick marks along top & left recessed edges
    bc.strokeStyle = 'rgba(116, 62, 24, 0.22)';
    bc.lineWidth = 1;
    for (var tx = STAGE.BOARD_X + 28; tx <= STAGE.BOARD_X + STAGE.BOARD_W - 28; tx += 20) {
      var longT = ((tx - STAGE.BOARD_X) % 40 === 8);
      bc.beginPath();
      bc.moveTo(tx, STAGE.BOARD_Y + 3);
      bc.lineTo(tx, STAGE.BOARD_Y + (longT ? 8 : 6));
      bc.stroke();
    }
    for (var ty = STAGE.BOARD_Y + 28; ty <= STAGE.BOARD_Y + STAGE.BOARD_H - 28; ty += 20) {
      var longY = ((ty - STAGE.BOARD_Y) % 40 === 8);
      bc.beginPath();
      bc.moveTo(STAGE.BOARD_X + 3, ty);
      bc.lineTo(STAGE.BOARD_X + (longY ? 8 : 6), ty);
      bc.stroke();
    }

    // Pegboard dot grid (baked ONCE instead of 240 arcs per frame!)
    bc.fillStyle = 'rgba(116, 62, 24, 0.19)';
    for (var gx = STAGE.BOARD_X + 18; gx <= STAGE.BOARD_X + STAGE.BOARD_W - 18; gx += 20) {
      for (var gy = STAGE.BOARD_Y + 18; gy <= STAGE.BOARD_Y + STAGE.BOARD_H - 18; gy += 20) {
        bc.beginPath();
        bc.arc(gx, gy, 1.5, 0, Math.PI * 2);
        bc.fill();
      }
    }

    // Chamfered 6-sided brass corner hex nuts
    var corners = [
      [STAGE.BOARD_X + 13, STAGE.BOARD_Y + 13],
      [STAGE.BOARD_X + STAGE.BOARD_W - 13, STAGE.BOARD_Y + 13],
      [STAGE.BOARD_X + 13, STAGE.BOARD_Y + STAGE.BOARD_H - 13],
      [STAGE.BOARD_X + STAGE.BOARD_W - 13, STAGE.BOARD_Y + STAGE.BOARD_H - 13]
    ];
    for (var c = 0; c < corners.length; c++) {
      var cx = corners[c][0], cy = corners[c][1];
      bc.fillStyle = 'rgba(66, 32, 10, 0.32)';
      bc.beginPath();
      bc.arc(cx + 0.6, cy + 1.2, 4.6, 0, Math.PI * 2);
      bc.fill();
      bc.beginPath();
      for (var hk = 0; hk < 6; hk++) {
        var ha = hk * (Math.PI / 3) - Math.PI / 6;
        var hx = cx + Math.cos(ha) * 4.6;
        var hy = cy + Math.sin(ha) * 4.6;
        if (hk === 0) bc.moveTo(hx, hy);
        else bc.lineTo(hx, hy);
      }
      bc.closePath();
      bc.fillStyle = '#B87B3B';
      bc.fill();
      bc.lineWidth = 0.8;
      bc.strokeStyle = '#6B3F14';
      bc.stroke();
      bc.fillStyle = '#FFE4B5';
      bc.beginPath();
      bc.arc(cx - 1.0, cy - 1.0, 1.4, 0, Math.PI * 2);
      bc.fill();
    }

    // Pre-bake default (non-danger) machined 5-hole staging rail + recessed 1..5 indices (Portrait only)
    if (!desktopWorkbenchMode) {
      var sx = 20, sy = STAGE.STAGING_Y, sw = STAGE.W - 40, sh = STAGE.STAGING_H;
      drawRoundedRectPathOn(bc, sx, sy + 3.5, sw, sh, 15);
      bc.fillStyle = 'rgba(94, 52, 20, 0.34)';
      bc.fill();
      drawRoundedRectPathOn(bc, sx, sy, sw, sh, 15);
      var stRailGrad = bc.createLinearGradient(0, sy, 0, sy + sh);
      stRailGrad.addColorStop(0, '#EFE2CE');
      stRailGrad.addColorStop(1, '#D9C09E');
      bc.fillStyle = stRailGrad;
      bc.fill();
      bc.lineWidth = 2;
      bc.strokeStyle = 'rgba(130, 76, 34, 0.50)';
      bc.stroke();
      bc.fillStyle = 'rgba(104, 62, 28, 0.45)';
      bc.beginPath();
      bc.arc(sx + 9, sy + sh * 0.5, 2.2, 0, Math.PI * 2);
      bc.arc(sx + sw - 9, sy + sh * 0.5, 2.2, 0, Math.PI * 2);
      bc.fill();
      bc.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      bc.textAlign = 'center';
      bc.textBaseline = 'middle';
      for (var sti = 0; sti < STAGE.STAGING_MAX; sti++) {
        var stPos = getStagingPos(sti);
        bc.fillStyle = 'rgba(68, 38, 16, 0.28)';
        bc.beginPath();
        bc.arc(stPos.x, stPos.y, 14, 0, Math.PI * 2);
        bc.fill();
        bc.strokeStyle = 'rgba(255, 248, 232, 0.55)';
        bc.lineWidth = 1.3;
        bc.beginPath();
        bc.arc(stPos.x, stPos.y, 13.5, 0.22 * Math.PI, 0.78 * Math.PI);
        bc.stroke();
        bc.lineWidth = 1.5;
        bc.strokeStyle = 'rgba(120, 72, 34, 0.45)';
        bc.beginPath();
        bc.arc(stPos.x, stPos.y, 14, 0, Math.PI * 2);
        bc.stroke();
        bc.fillStyle = 'rgba(96, 54, 22, 0.34)';
        bc.fillText(String(sti + 1), stPos.x, stPos.y + 0.5);
      }
    }

    // Pre-bake warm golden Fever perimeter glow sprite sized to active logical viewport
    var gv = getStageViewport();
    feverGlowCanvas = makeOffscreen(gv.w * scale, gv.h * scale);
    var fc = feverGlowCanvas.getContext('2d');
    fc.setTransform(scale, 0, 0, scale, 0, 0);
    var rim = 18;
    var gTop = fc.createLinearGradient(0, 0, 0, rim);
    gTop.addColorStop(0, 'rgba(255, 206, 60, 0.34)');
    gTop.addColorStop(1, 'rgba(255, 206, 60, 0)');
    fc.fillStyle = gTop;
    fc.fillRect(0, 0, gv.w, rim);
    var gBot = fc.createLinearGradient(0, gv.h, 0, gv.h - rim);
    gBot.addColorStop(0, 'rgba(255, 196, 40, 0.32)');
    gBot.addColorStop(1, 'rgba(255, 196, 40, 0)');
    fc.fillStyle = gBot;
    fc.fillRect(0, gv.h - rim, gv.w, rim);
    var gLeft = fc.createLinearGradient(0, 0, rim, 0);
    gLeft.addColorStop(0, 'rgba(255, 206, 60, 0.28)');
    gLeft.addColorStop(1, 'rgba(255, 206, 60, 0)');
    fc.fillStyle = gLeft;
    fc.fillRect(0, 0, rim, gv.h);
    var gRight = fc.createLinearGradient(gv.w, 0, gv.w - rim, 0);
    gRight.addColorStop(0, 'rgba(255, 206, 60, 0.28)');
    gRight.addColorStop(1, 'rgba(255, 206, 60, 0)');
    fc.fillStyle = gRight;
    fc.fillRect(gv.w - rim, 0, rim, gv.h);
    drawRoundedRectPathOn(fc, 2.5, 2.5, gv.w - 5, gv.h - 5, 18);
    fc.lineWidth = 3.2;
    fc.strokeStyle = 'rgba(255, 224, 102, 0.85)';
    fc.stroke();
    drawRoundedRectPathOn(fc, 6, 6, gv.w - 12, gv.h - 12, 15);
    fc.lineWidth = 1.2;
    fc.strokeStyle = 'rgba(255, 248, 204, 0.55)';
    fc.stroke();
  }

  function bakeScrewSprites() {
    var scale = Math.max(1, renderScale);
    var key = String(Math.round(scale * 100));
    if (screwCacheKey === key) return;
    releaseScrewSprites();
    screwCacheKey = key;

    var baseR = STAGE.SCREW_R;
    var pad = 6;
    var sizeLog = (baseR + pad) * 2;
    var pix = Math.ceil(sizeLog * scale);
    var halfLog = baseR + pad;

    // 1. Standard 5 anodized color screws (3 tiers: _a = open playable, _m = exposed mechanic-locked, _l = buried occluded)
    var tierSuffixes = ['a', 'm', 'l'];
    for (var ci = 0; ci < COLOR_KEYS.length; ci++) {
      var ck = COLOR_KEYS[ci];
      var col = COLORS[ck];
      for (var tierIdx = 0; tierIdx < 3; tierIdx++) {
        var isOpenTier = tierIdx === 0;
        var isMechTier = tierIdx === 1;
        var scCanvas = makeOffscreen(pix, pix);
        var sc = scCanvas.getContext('2d');
        sc.setTransform(scale, 0, 0, scale, halfLog * scale, halfLog * scale);

        sc.fillStyle = (isOpenTier || isMechTier) ? 'rgba(42, 20, 6, 0.56)' : 'rgba(22, 14, 10, 0.54)';
        sc.beginPath();
        sc.arc(0.4, 1.1, baseR + 2.0, 0, Math.PI * 2);
        sc.fill();

        var rimGrad = sc.createLinearGradient(-baseR, -baseR, baseR, baseR);
        if (isOpenTier) {
          rimGrad.addColorStop(0, '#FFFDF7');
          rimGrad.addColorStop(0.45, '#CFC0AE');
          rimGrad.addColorStop(1, '#584434');
        } else if (isMechTier) {
          rimGrad.addColorStop(0, '#F6EFE4');
          rimGrad.addColorStop(0.5, '#BAA997');
          rimGrad.addColorStop(1, '#544232');
        } else {
          rimGrad.addColorStop(0, '#9E9388');
          rimGrad.addColorStop(1, '#443931');
        }
        sc.fillStyle = rimGrad;
        sc.beginPath();
        sc.arc(0, 0, baseR + 0.8, 0, Math.PI * 2);
        sc.fill();

        var capGrad = sc.createRadialGradient(-baseR * 0.34, -baseR * 0.36, baseR * 0.12, 0, 0, baseR);
        capGrad.addColorStop(0, col.light);
        capGrad.addColorStop(0.52, col.main);
        capGrad.addColorStop(1, col.dark);
        sc.fillStyle = capGrad;
        sc.beginPath();
        sc.arc(0, 0, baseR - 1.1, 0, Math.PI * 2);
        sc.fill();

        var markSize = baseR * 0.44;
        sc.lineCap = 'round';
        sc.lineJoin = 'round';
        sc.strokeStyle = 'rgba(44, 22, 8, 0.64)';
        sc.lineWidth = 3.2;
        sc.save();
        sc.translate(0.4, 0.6);
        strokeColorMarkPath(sc, markSize, col.mark);
        sc.restore();

        sc.strokeStyle = (isOpenTier || isMechTier) ? 'rgba(255, 253, 245, 0.95)' : 'rgba(225, 218, 210, 0.48)';
        sc.lineWidth = 1.9;
        strokeColorMarkPath(sc, markSize, col.mark);

        if (isOpenTier) {
          sc.fillStyle = 'rgba(255, 255, 255, 0.68)';
          sc.beginPath();
          sc.ellipse(-baseR * 0.32, -baseR * 0.38, baseR * 0.24, baseR * 0.14, -0.5, 0, Math.PI * 2);
          sc.fill();
        } else if (isMechTier) {
          sc.fillStyle = 'rgba(255, 255, 255, 0.42)';
          sc.beginPath();
          sc.ellipse(-baseR * 0.32, -baseR * 0.38, baseR * 0.22, baseR * 0.12, -0.5, 0, Math.PI * 2);
          sc.fill();
          // Whisper 0.08 satin tint only: preserves 100% color + colorblind mark clarity inside wax & chain!
          sc.fillStyle = 'rgba(30, 18, 10, 0.08)';
          sc.beginPath();
          sc.arc(0, 0, baseR + 0.8, 0, Math.PI * 2);
          sc.fill();
        } else {
          // Slightly deeper matte veil (0.56) so buried vs exposed contrast pops instantly
          sc.fillStyle = 'rgba(26, 18, 12, 0.56)';
          sc.beginPath();
          sc.arc(0, 0, baseR + 0.9, 0, Math.PI * 2);
          sc.fill();
        }

        screwSpriteCache[ck + '_' + tierSuffixes[tierIdx]] = {
          canvas: scCanvas,
          halfLog: halfLog
        };
      }
    }

    // 2. Blind-Review '?' Anti-Tamper Octagonal Brass Cap (blind_a / blind_l)
    for (var bIdx = 0; bIdx < 2; bIdx++) {
      var bAcc = bIdx === 0;
      var bcCanvas = makeOffscreen(pix, pix);
      var bc = bcCanvas.getContext('2d');
      bc.setTransform(scale, 0, 0, scale, halfLog * scale, halfLog * scale);

      bc.fillStyle = 'rgba(30, 16, 6, 0.58)';
      bc.beginPath();
      bc.arc(0.4, 1.2, baseR + 2.2, 0, Math.PI * 2);
      bc.fill();

      // Octagonal knurled brass outer nut
      bc.beginPath();
      for (var ok = 0; ok < 8; ok++) {
        var oa = (ok + 0.5) * (Math.PI / 4);
        var ox = Math.cos(oa) * (baseR + 1.3);
        var oy = Math.sin(oa) * (baseR + 1.3);
        if (ok === 0) bc.moveTo(ox, oy);
        else bc.lineTo(ox, oy);
      }
      bc.closePath();
      var bRim = bc.createLinearGradient(-baseR, -baseR, baseR, baseR);
      bRim.addColorStop(0, '#FFF1B8');
      bRim.addColorStop(0.5, '#D4A244');
      bRim.addColorStop(1, '#6E4612');
      bc.fillStyle = bRim;
      bc.fill();
      bc.lineWidth = 1.1;
      bc.strokeStyle = '#4A2B08';
      bc.stroke();

      // Walnut-titanium inner cap
      var bCap = bc.createRadialGradient(-3, -3, 1, 0, 0, baseR - 1);
      bCap.addColorStop(0, '#5A3E2B');
      bCap.addColorStop(0.6, '#362317');
      bCap.addColorStop(1, '#1E120B');
      bc.fillStyle = bCap;
      bc.beginPath();
      bc.arc(0, 0, baseR - 1.3, 0, Math.PI * 2);
      bc.fill();

      // -24 deg diagonal kraft paper seal strip clipped inside cap
      bc.save();
      bc.beginPath();
      bc.arc(0, 0, baseR - 1.5, 0, Math.PI * 2);
      bc.clip();
      bc.rotate(-0.42);
      bc.fillStyle = 'rgba(238, 210, 159, 0.28)';
      bc.fillRect(-baseR, -4.5, baseR * 2, 9);
      bc.strokeStyle = 'rgba(255, 240, 200, 0.45)';
      bc.lineWidth = 0.8;
      bc.strokeRect(-baseR, -4.5, baseR * 2, 9);
      bc.restore();

      // Engraved cream-gold '?' mark (extra crisp through translucent acrylic!)
      bc.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      bc.textAlign = 'center';
      bc.textBaseline = 'middle';
      bc.fillStyle = 'rgba(20, 10, 4, 0.80)';
      bc.fillText('?', 0.6, 1.3);
      bc.fillStyle = '#FFF5B8';
      bc.fillText('?', 0, 0.6);

      if (!bAcc) {
        bc.fillStyle = 'rgba(26, 18, 12, 0.16)';
        bc.beginPath();
        bc.arc(0, 0, baseR + 1.4, 0, Math.PI * 2);
        bc.fill();
      }

      screwSpriteCache['blind_' + (bAcc ? 'a' : 'l')] = {
        canvas: bcCanvas,
        halfLog: halfLog
      };
    }

    // 2b. Blind-Review '?' X-Ray Ghost (Pass 1.5 subtle silhouette above translucent covering plates for instant frame-1 suspense!)
    var xrCanvas = makeOffscreen(pix, pix);
    var xr = xrCanvas.getContext('2d');
    xr.setTransform(scale, 0, 0, scale, halfLog * scale, halfLog * scale);
    xr.fillStyle = 'rgba(34, 16, 6, 0.56)';
    xr.beginPath();
    xr.arc(0, 0, baseR - 0.8, 0, Math.PI * 2);
    xr.fill();
    xr.beginPath();
    for (var xk = 0; xk < 8; xk++) {
      var xa = (xk + 0.5) * (Math.PI / 4);
      var xx = Math.cos(xa) * (baseR + 0.9);
      var xy = Math.sin(xa) * (baseR + 0.9);
      if (xk === 0) xr.moveTo(xx, xy);
      else xr.lineTo(xx, xy);
    }
    xr.closePath();
    xr.setLineDash([3.5, 2.5]);
    xr.lineWidth = 1.6;
    xr.strokeStyle = '#FFE082';
    xr.stroke();
    xr.setLineDash([]);
    xr.font = '900 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    xr.textAlign = 'center';
    xr.textBaseline = 'middle';
    xr.fillStyle = 'rgba(20, 10, 4, 0.72)';
    xr.fillText('?', 0.6, 1.1);
    xr.fillStyle = '#FFF2AD';
    xr.fillText('?', 0, 0.5);
    screwSpriteCache.blind_xray = {
      canvas: xrCanvas,
      halfLog: halfLog
    };

    // 3. Advisor Molten Oxblood Wax Seals (wax_1, wax_2, wax_3) — wide translucent center window lets screw color & mark shine!
    var waxHalf = baseR + 9;
    var waxPix = Math.ceil(waxHalf * 2 * scale);
    for (var wHits = 1; wHits <= 3; wHits++) {
      var wcCanvas = makeOffscreen(waxPix, waxPix);
      var wc = wcCanvas.getContext('2d');
      wc.setTransform(scale, 0, 0, scale, waxHalf * scale, waxHalf * scale);

      // Twin crimson-gold ribbon tails extending bottom-right
      wc.save();
      wc.fillStyle = '#9E142A';
      wc.strokeStyle = '#560814';
      wc.lineWidth = 0.9;
      wc.beginPath();
      wc.moveTo(4, 7);
      wc.lineTo(14.5, 13.5);
      wc.lineTo(10.5, 15.5);
      wc.lineTo(8.5, 18.0);
      wc.lineTo(1, 10);
      wc.closePath();
      wc.fill();
      wc.stroke();
      wc.restore();

      // Soft shadow beneath wax seal ring
      wc.fillStyle = 'rgba(42, 8, 14, 0.42)';
      wc.beginPath();
      wc.arc(0.8, 1.8, baseR + 4.5, 0, Math.PI * 2);
      wc.fill();

      // 10-lobed wavy molten oxblood wax perimeter with wide center cutout window (r = baseR - 3.2 = 8.3px!)
      wc.save();
      wc.beginPath();
      var lobes = 10;
      var steps = 60;
      for (var st = 0; st <= steps; st++) {
        var ang = (st / steps) * Math.PI * 2;
        var rr = baseR + 4.0 + Math.sin(ang * lobes) * 1.45;
        var wx = Math.cos(ang) * rr;
        var wy = Math.sin(ang) * rr;
        if (st === 0) wc.moveTo(wx, wy);
        else wc.lineTo(wx, wy);
      }
      wc.closePath();
      wc.arc(0, 0, baseR - 3.2, 0, Math.PI * 2, true);
      var wGrad = wc.createRadialGradient(-4, -4, 3, 0, 0, baseR + 5.2);
      wGrad.addColorStop(0, '#DF2C45');
      wGrad.addColorStop(0.55, '#A81028');
      wGrad.addColorStop(1, '#630816');
      wc.fillStyle = wGrad;
      wc.fill('evenodd');

      wc.lineWidth = 1.25;
      wc.strokeStyle = 'rgba(255, 220, 158, 0.72)';
      wc.beginPath();
      wc.arc(0, 0, baseR - 3.2, 0, Math.PI * 2);
      wc.stroke();
      wc.restore();

      // Progressive fracture cracks when hits === 1 or 2
      if (wHits <= 2) {
        wc.strokeStyle = '#FFE8B6';
        wc.lineWidth = 1.2;
        wc.beginPath();
        wc.moveTo(-baseR - 3, -3);
        wc.lineTo(-baseR + 2, -1);
        wc.lineTo(-baseR + 4, 2);
        if (wHits === 1) {
          wc.moveTo(baseR + 2, -5);
          wc.lineTo(baseR - 3, -2);
          wc.moveTo(-2, baseR + 3);
          wc.lineTo(1, baseR - 3);
        }
        wc.stroke();
      }

      // Top-right gold HP counter badge (1 / 2 / 3) + pip dots
      var bx = baseR - 1.5;
      var by = -baseR + 1.5;
      wc.fillStyle = '#4A0812';
      wc.beginPath();
      wc.arc(bx, by, 6.4, 0, Math.PI * 2);
      wc.fill();
      wc.lineWidth = 1.4;
      wc.strokeStyle = '#FFE066';
      wc.stroke();
      wc.fillStyle = '#FFF5C0';
      wc.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      wc.textAlign = 'center';
      wc.textBaseline = 'middle';
      wc.fillText(String(wHits), bx, by + 0.5);

      screwSpriteCache['wax_' + wHits] = {
        canvas: wcCanvas,
        halfLog: waxHalf
      };
    }

    // 4. Chain-Locked Iron-Steel Collar (chain_collar) & Unmistakable Crimson-Gold Master Key Ring (key_lug)
    var ccCanvas = makeOffscreen(waxPix, waxPix);
    var cc = ccCanvas.getContext('2d');
    cc.setTransform(scale, 0, 0, scale, waxHalf * scale, waxHalf * scale);
    cc.strokeStyle = '#1E242B';
    cc.lineWidth = 5.0;
    cc.beginPath();
    cc.arc(0, 0, baseR + 2.5, 0, Math.PI * 2);
    cc.stroke();
    cc.strokeStyle = '#788494';
    cc.lineWidth = 2.4;
    cc.beginPath();
    cc.arc(0, 0, baseR + 2.5, 0, Math.PI * 2);
    cc.stroke();
    // 4 dark-iron collar rivets
    for (var rv = 0; rv < 4; rv++) {
      var ra = rv * Math.PI * 0.5 + Math.PI * 0.25;
      cc.fillStyle = '#D2DAE2';
      cc.beginPath();
      cc.arc(Math.cos(ra) * (baseR + 2.5), Math.sin(ra) * (baseR + 2.5), 1.35, 0, Math.PI * 2);
      cc.fill();
    }
    // Crisp dark-crimson padlock emblem at bottom-right (unmistakably LOCKED)
    var lx = baseR - 0.5;
    var ly = baseR - 0.5;
    cc.fillStyle = '#2B0912';
    cc.beginPath();
    cc.arc(lx, ly, 6.4, 0, Math.PI * 2);
    cc.fill();
    cc.lineWidth = 1.3;
    cc.strokeStyle = '#FF6B7A';
    cc.stroke();
    cc.strokeStyle = '#FFE8B6';
    cc.lineWidth = 1.4;
    cc.beginPath();
    cc.arc(lx, ly - 1.6, 2.0, Math.PI, 0, false);
    cc.stroke();
    cc.fillStyle = '#FF4D5E';
    drawRoundedRectPathOn(cc, lx - 3.1, ly - 1.2, 6.2, 4.8, 1.2);
    cc.fill();
    cc.fillStyle = '#FFF5C0';
    cc.beginPath();
    cc.arc(lx, ly + 1.0, 1.0, 0, Math.PI * 2);
    cc.fill();
    screwSpriteCache.chain_collar = { canvas: ccCanvas, halfLog: waxHalf };

    // Unmistakable Crimson + Bright Gold Master Keycap Ring (distinguishes Level 3+ key-screws instantly!)
    var klCanvas = makeOffscreen(waxPix, waxPix);
    var kl = klCanvas.getContext('2d');
    kl.setTransform(scale, 0, 0, scale, waxHalf * scale, waxHalf * scale);
    // Deep crimson outer rim + vivid crimson bezel
    kl.strokeStyle = '#560814';
    kl.lineWidth = 6.2;
    kl.beginPath();
    kl.arc(0, 0, baseR + 3.0, 0, Math.PI * 2);
    kl.stroke();
    kl.strokeStyle = '#E0243C';
    kl.lineWidth = 4.0;
    kl.beginPath();
    kl.arc(0, 0, baseR + 3.0, 0, Math.PI * 2);
    kl.stroke();
    // Bright gold inner keycap crown ring
    kl.strokeStyle = '#FFE047';
    kl.lineWidth = 2.0;
    kl.beginPath();
    kl.arc(0, 0, baseR + 3.0, 0, Math.PI * 2);
    kl.stroke();
    // 4 cardinal bright-gold keycap teeth tabs
    for (var kt = 0; kt < 4; kt++) {
      var ka = kt * Math.PI * 0.5;
      var tx0 = Math.cos(ka) * (baseR + 1.4);
      var ty0 = Math.sin(ka) * (baseR + 1.4);
      var tx1 = Math.cos(ka) * (baseR + 6.4);
      var ty1 = Math.sin(ka) * (baseR + 6.4);
      kl.strokeStyle = '#560814';
      kl.lineWidth = 3.8;
      kl.lineCap = 'round';
      kl.beginPath();
      kl.moveTo(tx0, ty0);
      kl.lineTo(tx1, ty1);
      kl.stroke();
      kl.strokeStyle = '#FFF066';
      kl.lineWidth = 2.0;
      kl.beginPath();
      kl.moveTo(tx0, ty0);
      kl.lineTo(tx1, ty1);
      kl.stroke();
    }
    // Bold crimson-backed gold KEY emblem at top-right
    var kx = baseR - 0.5;
    var ky = -baseR + 0.5;
    kl.fillStyle = '#B5142C';
    kl.beginPath();
    kl.arc(kx, ky, 6.8, 0, Math.PI * 2);
    kl.fill();
    kl.lineWidth = 1.6;
    kl.strokeStyle = '#FFE566';
    kl.stroke();
    // Crisp high-contrast gold key silhouette
    kl.strokeStyle = '#FFF8CC';
    kl.lineWidth = 1.7;
    kl.lineCap = 'round';
    kl.beginPath();
    kl.arc(kx - 1.6, ky - 0.8, 2.0, 0, Math.PI * 2);
    kl.moveTo(kx + 0.2, ky + 0.4);
    kl.lineTo(kx + 3.5, ky + 2.8);
    kl.moveTo(kx + 2.2, ky + 1.9);
    kl.lineTo(kx + 1.2, ky + 3.2);
    kl.stroke();
    screwSpriteCache.key_lug = { canvas: klCanvas, halfLog: waxHalf };

    // 5. Pre-baked high-contrast Target-Reticle Gold Halos (halo_gold & halo_focus -> 1 blit instead of 7 strokes!)
    var haloHalf = baseR + 10;
    var haloPix = Math.ceil(haloHalf * 2 * scale);
    for (var hIdx = 0; hIdx < 2; hIdx++) {
      var hFoc = hIdx === 1;
      var hcCanvas = makeOffscreen(haloPix, haloPix);
      var hc = hcCanvas.getContext('2d');
      hc.setTransform(scale, 0, 0, scale, haloHalf * scale, haloHalf * scale);
      var haloR = baseR + (hFoc ? 4.8 : 3.2);
      hc.strokeStyle = 'rgba(42, 18, 4, 0.78)';
      hc.lineWidth = hFoc ? 5.0 : 3.8;
      hc.beginPath();
      hc.arc(0, 0, haloR, 0, Math.PI * 2);
      hc.stroke();
      hc.strokeStyle = hFoc ? '#FFF066' : '#FFE047';
      hc.lineWidth = hFoc ? 2.6 : 1.9;
      hc.beginPath();
      hc.arc(0, 0, haloR, 0, Math.PI * 2);
      hc.stroke();
      var tickIn = haloR - 1.5;
      var tickOut = haloR + (hFoc ? 3.2 : 2.3);
      hc.strokeStyle = hFoc ? '#FFFFFF' : '#FFE047';
      hc.lineWidth = 1.6;
      hc.beginPath();
      hc.moveTo(0, -tickIn); hc.lineTo(0, -tickOut);
      hc.moveTo(0, tickIn); hc.lineTo(0, tickOut);
      hc.moveTo(-tickIn, 0); hc.lineTo(-tickOut, 0);
      hc.moveTo(tickIn, 0); hc.lineTo(tickOut, 0);
      hc.stroke();
      screwSpriteCache[hFoc ? 'halo_focus' : 'halo_gold'] = { canvas: hcCanvas, halfLog: haloHalf };
    }
  }

  function drawVectorPadlockOn(c, cx, cy) {
    c.save();
    c.strokeStyle = '#6E3B16';
    c.lineWidth = 2.6;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(cx, cy - 3.5, 5.2, Math.PI, 0, false);
    c.moveTo(cx - 5.2, cy - 3.5);
    c.lineTo(cx - 5.2, cy + 1.5);
    c.moveTo(cx + 5.2, cy - 3.5);
    c.lineTo(cx + 5.2, cy + 1.5);
    c.stroke();

    drawRoundedRectPathOn(c, cx - 8.5, cy + 0.5, 17, 13, 3.5);
    var bodyGrad = c.createLinearGradient(cx, cy, cx, cy + 13.5);
    bodyGrad.addColorStop(0, '#FFE47A');
    bodyGrad.addColorStop(0.55, '#F2AE2E');
    bodyGrad.addColorStop(1, '#C97B12');
    c.fillStyle = bodyGrad;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = '#6E3B16';
    c.stroke();

    c.fillStyle = '#4B240A';
    c.beginPath();
    c.arc(cx, cy + 5.8, 2.0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(cx - 1.0, cy + 6.4, 2.0, 3.8);
    c.restore();
  }

  // Pre-bake 6 ABS molded toolbox shells (5 colors + locked slot3) -> eliminates 3 gradients + ~55 paths per frame!
  function bakeToolboxSprites() {
    var scale = Math.max(1, renderScale);
    var key = String(Math.round(scale * 100));
    if (toolboxCacheKey === key) return;
    releaseToolboxSprites();
    toolboxCacheKey = key;

    var bw = STAGE.BOX_W;
    var bh = STAGE.BOX_H;
    var padX = 6;
    var padTop = 4;
    var padBot = 10;
    var logW = bw + padX * 2;
    var logH = bh + padTop + padBot;

    for (var ci = 0; ci < COLOR_KEYS.length; ci++) {
      var ck = COLOR_KEYS[ci];
      var col = COLORS[ck];
      var tcCanvas = makeOffscreen(logW * scale, logH * scale);
      var tc = tcCanvas.getContext('2d');
      tc.setTransform(scale, 0, 0, scale, padX * scale, padTop * scale);

      // 2.5D Injection-Molded ABS Toolbox: drop shadow + 4.2px dark lower wall
      drawRoundedRectPathOn(tc, 0, 6.5, bw, bh, 14);
      tc.fillStyle = 'rgba(54, 24, 6, 0.28)';
      tc.fill();

      drawRoundedRectPathOn(tc, 0, 4.2, bw, bh, 14);
      tc.fillStyle = col.dark;
      tc.fill();

      // Main molded body
      drawRoundedRectPathOn(tc, 0, 0, bw, bh, 14);
      tc.fillStyle = col.boxBg;
      tc.fill();
      tc.lineWidth = 2.4;
      tc.strokeStyle = col.dark;
      tc.stroke();

      // Glossy top lid bar
      drawRoundedRectPathOn(tc, 2, 2, bw - 4, 23, 11);
      var hdrGrad = tc.createLinearGradient(0, 0, 0, 25);
      hdrGrad.addColorStop(0, col.light);
      hdrGrad.addColorStop(0.45, col.main);
      hdrGrad.addColorStop(1, col.dark);
      tc.fillStyle = hdrGrad;
      tc.fill();

      // Twin molded snap-latch clasps
      tc.fillStyle = col.dark;
      drawRoundedRectPathOn(tc, -1.5, 15, 4.5, 9, 2);
      tc.fill();
      drawRoundedRectPathOn(tc, bw - 3.0, 15, 4.5, 9, 2);
      tc.fill();

      drawColorMarkOn(tc, 17, 13.5, 5.2, col.mark, '#FFFFFF');

      // 3 inverted-light countersunk sockets + subtle colorblind shape watermarks
      for (var h = 0; h < 3; h++) {
        var hx = 23 + h * 28;
        var hy = 44;
        tc.fillStyle = 'rgba(54, 28, 10, 0.30)';
        tc.beginPath();
        tc.arc(hx, hy, 11.6, 0, Math.PI * 2);
        tc.fill();

        tc.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        tc.lineWidth = 1.4;
        tc.beginPath();
        tc.arc(hx, hy, 11.2, 0.25 * Math.PI, 0.85 * Math.PI);
        tc.stroke();

        tc.strokeStyle = col.main;
        tc.lineWidth = 1.2;
        tc.beginPath();
        tc.arc(hx, hy, 11.6, 0, Math.PI * 2);
        tc.stroke();

        tc.save();
        tc.globalAlpha = 0.26;
        drawColorMarkOn(tc, hx, hy, 4.0, col.mark, col.dark, 1.6);
        tc.restore();
      }

      toolboxSpriteCache[ck] = {
        canvas: tcCanvas,
        padX: padX,
        padTop: padTop,
        logW: logW,
        logH: logH
      };
    }

    // Locked Slot-3 shell
    var lkCanvas = makeOffscreen(logW * scale, logH * scale);
    var lk = lkCanvas.getContext('2d');
    lk.setTransform(scale, 0, 0, scale, padX * scale, padTop * scale);
    drawRoundedRectPathOn(lk, 0, 3, bw, bh, 14);
    lk.fillStyle = 'rgba(72, 38, 14, 0.14)';
    lk.fill();
    drawRoundedRectPathOn(lk, 0, 0, bw, bh, 14);
    lk.fillStyle = 'rgba(110, 64, 28, 0.24)';
    lk.fill();
    lk.save();
    lk.setLineDash([5, 4]);
    lk.lineWidth = 2;
    lk.strokeStyle = 'rgba(128, 72, 28, 0.58)';
    lk.stroke();
    lk.restore();
    drawVectorPadlockOn(lk, bw * 0.5, 21);
    lk.fillStyle = '#6E3B16';
    lk.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    lk.textAlign = 'center';
    lk.textBaseline = 'middle';
    lk.fillText('加打一孔解锁', bw * 0.5, 49);

    toolboxSpriteCache.locked_slot3 = {
      canvas: lkCanvas,
      padX: padX,
      padTop: padTop,
      logW: logW,
      logH: logH
    };
  }

  // Shape-aware nameplate solver: checks own + same-layer neighbor bolts with exact mechanic outer radii & 2D interior scan!
  function computeStickerLayout(plate) {
    if (plate._stickerLayout) return plate._stickerLayout;
    var shape = plate.shape || 'rect';
    var stH = (shape === 'bar' || plate.h <= 74) ? 14.5 : 16.5;
    var baseW = Math.min(plate.stickerMaxW || 62, plate.w - 28);
    var ax = plate.stickerAnchorX || 0;
    var ay = plate.stickerAnchorY || 0;

    // Gather own screws AND same-layer neighbor screws (transformed into plate's local frame) with exact outer radii!
    var hazards = [];
    var cosA = Math.cos(-plate.angle);
    var sinA = Math.sin(-plate.angle);
    if (state && state.screws) {
      for (var i = 0; i < state.screws.length; i++) {
        var sc = state.screws[i];
        var lx, ly;
        if (sc.plateId === plate.id) {
          lx = sc.localX;
          ly = sc.localY;
        } else if (sc.layer === plate.layer) {
          var dxW = sc.x - plate.cx;
          var dyW = sc.y - plate.cy;
          lx = dxW * cosA - dyW * sinA;
          ly = dxW * sinA + dyW * cosA;
          if (Math.abs(lx) > plate.w * 0.5 + 24 || Math.abs(ly) > plate.h * 0.5 + 24) continue;
        } else {
          continue;
        }
        var extraR = sc.sealHits > 0 ? 6.5 : (sc.isChainKey ? 8.2 : (sc.linkedBy ? 5.2 : 2.2));
        hazards.push({ x: lx, y: ly, r: STAGE.SCREW_R + extraR });
      }
    }

    // Build candidate list: authored anchor first + dense 2D interior scan across all 6 shapes
    var cands = [{ x: ax, y: ay, authored: true }];
    var hwLim = Math.max(8, plate.w * 0.5 - 22);
    var hhLim = Math.max(6, plate.h * 0.5 - 12);
    var stepX = Math.max(10, Math.floor(hwLim / 3));
    var stepY = Math.max(8, Math.floor(hhLim / 3));
    for (var gy = -hhLim; gy <= hhLim + 0.1; gy += stepY) {
      for (var gx = -hwLim; gx <= hwLim + 0.1; gx += stepX) {
        if (AI.pointInPlateLocal(gx, gy, plate, -5)) {
          cands.push({ x: gx, y: gy, authored: false });
        }
      }
    }
    if (AI.pointInPlateLocal(0, 0, plate, -5)) {
      cands.push({ x: 0, y: 0, authored: false });
    }

    var bestScore = -1e9;
    var best = { x: ax, y: ay, w: Math.max(38, baseW), h: stH, rot: 0 };

    for (var ci = 0; ci < cands.length; ci++) {
      var cx = cands[ci].x;
      var cy = cands[ci].y;
      var safeW = baseW;
      while (safeW > 38) {
        var hwS = safeW * 0.5;
        var hhS = stH * 0.5;
        if (
          AI.pointInPlateLocal(cx - hwS, cy - hhS, plate, -3) &&
          AI.pointInPlateLocal(cx + hwS, cy - hhS, plate, -3) &&
          AI.pointInPlateLocal(cx - hwS, cy + hhS, plate, -3) &&
          AI.pointInPlateLocal(cx + hwS, cy + hhS, plate, -3)
        ) {
          break;
        }
        safeW -= 4;
      }

      var minClr = 999;
      for (var hi = 0; hi < hazards.length; hi++) {
        var hz = hazards[hi];
        var dx = Math.max(Math.abs(hz.x - cx) - safeW * 0.5, 0);
        var dy = Math.max(Math.abs(hz.y - cy) - stH * 0.5, 0);
        var dist = (dx > 0 || dy > 0)
          ? Math.sqrt(dx * dx + dy * dy)
          : -Math.min(safeW * 0.5 - Math.abs(hz.x - cx), stH * 0.5 - Math.abs(hz.y - cy));
        var clr = dist - hz.r;
        if (clr < minClr) minClr = clr;
      }

      var insideAll = (
        AI.pointInPlateLocal(cx - safeW * 0.5, cy - stH * 0.5, plate, -2.5) &&
        AI.pointInPlateLocal(cx + safeW * 0.5, cy - stH * 0.5, plate, -2.5) &&
        AI.pointInPlateLocal(cx - safeW * 0.5, cy + stH * 0.5, plate, -2.5) &&
        AI.pointInPlateLocal(cx + safeW * 0.5, cy + stH * 0.5, plate, -2.5)
      ) ? 1 : 0;
      var distFromAnchor = Math.sqrt((cx - ax) * (cx - ax) + (cy - ay) * (cy - ay));
      var cappedClr = Math.min(minClr, 14);
      var candScore = insideAll * 120 + cappedClr * 12 + (minClr >= 4 ? 30 : 0) + safeW * 0.25 - distFromAnchor * 0.14 + (cands[ci].authored ? 4 : 0);
      if (candScore > bestScore) {
        bestScore = candScore;
        best = { x: cx, y: cy, w: Math.max(38, safeW), h: stH, rot: 0 };
      }
    }

    plate._stickerLayout = best;
    return best;
  }

  // Bake each shaped 2.5D optical acrylic plate ONCE onto an offscreen canvas (ZERO per-frame shadowBlur!)
  function bakePlateSprite(plate) {
    var scale = Math.max(1, renderScale);
    var col = COLORS[plate.color] || COLORS.coral;
    var hw = plate.w * 0.5;
    var hh = plate.h * 0.5;
    var shape = plate.shape || 'rect';
    var extrude = 4.5 + Math.min(2.0, plate.layer * 0.45);
    var shadowDepth = 3.2 + plate.layer * 2.1;
    var padX = 16;
    var padTop = 12;
    var padBottom = Math.ceil(extrude + shadowDepth + 14);

    var logW = plate.w + padX * 2;
    var logH = plate.h + padTop + padBottom;
    var ox = hw + padX;
    var oy = hh + padTop;

    var pc = makeOffscreen(logW * scale, logH * scale);
    var g = pc.getContext('2d');
    g.setTransform(scale, 0, 0, scale, ox * scale, oy * scale);

    // 1. Soft 3-layer zero-blur warm drop shadow matching exact shaped outline
    var layers = [
      { dy: shadowDepth + 4.2, expand: 3.0, alpha: 0.08 },
      { dy: shadowDepth + 2.0, expand: 1.5, alpha: 0.13 },
      { dy: shadowDepth, expand: 0.2, alpha: 0.19 }
    ];
    for (var li = 0; li < layers.length; li++) {
      var L = layers[li];
      drawPlateShapePathOn(g, plate, 0, L.dy, L.expand);
      g.fillStyle = 'rgba(46, 20, 6, ' + L.alpha + ')';
      g.fill();
    }

    // 2. Layer-scaled 2.5D vertical acrylic extrusion sidewall + bottom TIR refractive rim
    drawPlateShapePathOn(g, plate, 0, extrude, 0);
    g.fillStyle = col.acrylicDark;
    g.fill();
    g.lineWidth = 1.25;
    g.strokeStyle = 'rgba(255, 255, 255, 0.30)';
    g.stroke();

    // 3. Main single-path translucent glossy acrylic slab (ZERO double-alpha seam on L/T!)
    drawPlateShapePathOn(g, plate, 0, 0, 0);
    g.fillStyle = col.acrylic;
    g.fill();

    // 4. Clipped optical sheen, double specular streaks & shape-specific laser-etched blueprint micro-details
    g.save();
    g.clip();
    var sheenGrad = g.createLinearGradient(-hw, -hh, hw, hh);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.46)');
    sheenGrad.addColorStop(0.30, 'rgba(255, 255, 255, 0.14)');
    sheenGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.13)');
    g.fillStyle = sheenGrad;
    g.fillRect(-hw - 4, -hh - 4, plate.w + 8, plate.h + 8);

    // Primary & secondary glass reflection streaks
    g.fillStyle = 'rgba(255, 255, 255, 0.17)';
    g.beginPath();
    g.moveTo(-hw + 14, -hh);
    g.lineTo(-hw + 42, -hh);
    g.lineTo(-hw - 6, hh);
    g.lineTo(-hw - 34, hh);
    g.closePath();
    g.fill();

    g.fillStyle = 'rgba(255, 255, 255, 0.10)';
    g.beginPath();
    g.moveTo(-hw + 52, -hh);
    g.lineTo(-hw + 62, -hh);
    g.lineTo(-hw + 14, hh);
    g.lineTo(-hw + 4, hh);
    g.closePath();
    g.fill();

    // Shape-specific blueprint micro-engravings
    g.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    g.lineWidth = 1.0;
    if (shape === 'disc') {
      var rDial = (plate.radius || hw) - 6.5;
      for (var dt = 0; dt < 12; dt++) {
        var da = dt * (Math.PI / 6);
        var tickL = dt % 3 === 0 ? 5.5 : 3.2;
        g.beginPath();
        g.moveTo(Math.cos(da) * (rDial - tickL), Math.sin(da) * (rDial - tickL));
        g.lineTo(Math.cos(da) * rDial, Math.sin(da) * rDial);
        g.stroke();
      }
    } else if (shape === 'bar') {
      for (var bx = -hw + 24; bx <= hw - 24; bx += 12) {
        g.beginPath();
        g.moveTo(bx, -hh + 2.5);
        g.lineTo(bx, -hh + (Math.abs(bx) % 24 < 6 ? 7.5 : 5.2));
        g.stroke();
      }
    } else {
      g.save();
      if (shape === 'lbracket' || shape === 'tplate') g.setLineDash([5, 4]);
      drawPlateShapePathOn(g, plate, 0, 0, -5.2);
      g.stroke();
      g.restore();
    }
    g.restore();

    // Outer polished bevel rim
    drawPlateShapePathOn(g, plate, 0, 0, 0);
    g.lineWidth = 2.1;
    g.strokeStyle = col.acrylicEdge;
    g.stroke();

    // 5. Persistent chamfered metallic bolt drill holes
    if (state && state.screws) {
      for (var si = 0; si < state.screws.length; si++) {
        var sc = state.screws[si];
        if (sc.plateId !== plate.id) continue;
        var hx = sc.localX;
        var hy = sc.localY;
        var hr = 6.2;
        g.fillStyle = 'rgba(255, 255, 255, 0.38)';
        g.beginPath();
        g.arc(hx, hy + 0.7, hr + 1.8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(54, 28, 10, 0.58)';
        g.beginPath();
        g.arc(hx, hy, hr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = col.acrylicDark;
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(hx, hy, hr - 0.6, 0, Math.PI * 2);
        g.stroke();
      }
    }

    // 6. Shape-anchored micro-riveted frosted laser-etched deadline nameplate
    var stLay = computeStickerLayout(plate);
    g.save();
    g.translate(stLay.x, stLay.y);
    g.rotate(stLay.rot);
    var stW = stLay.w;
    var stH = stLay.h;
    drawRoundedRectPathOn(g, -stW * 0.5, -stH * 0.5, stW, stH, stH <= 15 ? 4.5 : 5.5);
    g.fillStyle = 'rgba(255, 252, 244, 0.87)';
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(66, 32, 10, 0.42)';
    g.stroke();

    // Twin miniature brass micro-rivets on nameplate ends
    g.fillStyle = '#B87B3B';
    g.beginPath();
    g.arc(-stW * 0.5 + 3.4, 0, 1.15, 0, Math.PI * 2);
    g.arc(stW * 0.5 - 3.4, 0, 1.15, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#361A08';
    var stFontSize = stH <= 15 ? 9.0 : 10.2;
    g.font = '900 ' + stFontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(plate.label, 0, 0.5, stW - 12);
    g.restore();

    plateSpriteCache[plate.id] = {
      canvas: pc,
      ox: ox,
      oy: oy,
      logW: logW,
      logH: logH
    };
  }

  function bakeAllLevelPlates() {
    if (!state || !state.plates) return;
    releasePlateSprites();
    for (var i = 0; i < state.plates.length; i++) {
      state.plates[i]._stickerLayout = null;
      bakePlateSprite(state.plates[i]);
    }
  }

  function rebuildStaticCaches() {
    bakeWorkbenchBg();
    bakeScrewSprites();
    bakeToolboxSprites();
    releaseBoardStaticCache();
    if (state && state.plates) {
      bakeAllLevelPlates();
    }
    invalidateBoardVisualCache();
  }

  // Recompute cached screw visual-occlusion, blind cover depth & plate groupings ONLY on topology changes!
  function refreshVisualTopologyIfNeeded() {
    if (!state || cachedVisVersion === visTopologyVersion) return;
    cachedVisVersion = visTopologyVersion;
    plateBoardScrews = {};
    var i, pi, s;
    for (i = 0; i < state.plates.length; i++) {
      plateBoardScrews[state.plates[i].id] = [];
    }
    for (i = 0; i < state.screws.length; i++) {
      s = state.screws[i];
      if (s.removed || s.state !== 'board') {
        s._visOcc = true;
        s._occDepth = 0;
        continue;
      }
      s._visOcc = isScrewVisuallyOccluded(s);
      s._occDepth = 0;
      if (s._visOcc && (s.blind || blindVisualHidden[s.id])) {
        var depth = 0;
        for (pi = 0; pi < state.plates.length; pi++) {
          var cp = state.plates[pi];
          if (cp.layer <= s.layer) continue;
          var ch = plateVisualHolds[cp.id];
          var cvs = (ch && ch.holdPose) ? ch.holdPose.visualState : cp.state;
          if (cvs === 'fixed' && AI.pointInPlate(s.x, s.y, cp, 3)) {
            depth++;
          }
        }
        s._occDepth = Math.max(1, depth);
      }
      if (plateBoardScrews[s.plateId]) {
        plateBoardScrews[s.plateId].push(s);
      }
    }
  }

  function drawScrewVisualOn(targetCtx, x, y, r, colorKey, opts) {
    var prev = ctx;
    ctx = targetCtx;
    drawScrewVisual(x, y, r, colorKey, opts);
    ctx = prev;
  }

  function isPointNearActiveHinge(x, y, activeHinges) {
    for (var i = 0; i < activeHinges.length; i++) {
      var h = activeHinges[i];
      var dx = x - h.px;
      var dy = y - h.py;
      if (dx * dx + dy * dy <= h.r2) return true;
    }
    return false;
  }

  // Composite static board cavity (opaque {alpha:false}!) with pegboard bg, fixed/settled-hinged plates,
  // occluded screws, blind_xray ghosts, static chains & non-intersecting open Pass-2 screws into ONE fast memcpy blit!
  function ensureBoardStaticCache(staticMaxLayer, includeStaticChains, includeOpenPass2, activeHinges) {
    var scale = Math.max(1, renderScale);
    var key = canvas.width + 'x' + canvas.height;
    var bw = STAGE.BOARD_W + 8;
    var bh = STAGE.BOARD_H + 8;
    var bx = STAGE.BOARD_X - 4;
    var by = STAGE.BOARD_Y - 4;
    var ahList = activeHinges || [];

    if (!boardStaticCanvas || boardStaticKey !== key) {
      releaseBoardStaticCache();
      boardStaticKey = key;
      boardStaticCanvas = makeOffscreen(bw * scale, bh * scale);
      boardStaticDirty = true;
    }
    if (
      boardStaticSplitLayer !== staticMaxLayer ||
      boardStaticHasChains !== !!includeStaticChains ||
      boardStaticHasOpenPass2 !== !!includeOpenPass2 ||
      boardStaticHingeCount !== ahList.length
    ) {
      boardStaticDirty = true;
    }
    if (!boardStaticDirty) return;
    boardStaticDirty = false;
    boardStaticSplitLayer = staticMaxLayer;
    boardStaticHasChains = !!includeStaticChains;
    boardStaticHasOpenPass2 = !!includeOpenPass2;
    boardStaticHingeCount = ahList.length;

    if (!bgCacheCanvas) bakeWorkbenchBg();
    var bc = boardStaticCanvas.getContext('2d', { alpha: false }) || boardStaticCanvas.getContext('2d');
    bc.setTransform(scale, 0, 0, scale, -bx * scale, -by * scale);
    // Start with opaque pegboard background cavity so runtime blit is a zero-alpha memcpy!
    bc.drawImage(bgCacheCanvas, -24, -24, STAGE.W + 48, STAGE.H + 48);
    if (staticMaxLayer < 0) return;

    var layer, i, j;
    for (layer = 0; layer <= staticMaxLayer; layer++) {
      for (i = 0; i < state.plates.length; i++) {
        var plate = state.plates[i];
        var hold = plateVisualHolds[plate.id];
        var visState = (hold && hold.holdPose) ? hold.holdPose.visualState : plate.state;
        var isSettledHinge = (visState === 'hinged' && plate._hingeSettled);
        if (plate.layer !== layer || (visState !== 'fixed' && !isSettledHinge)) continue;
        if (!plateSpriteCache[plate.id]) bakePlateSprite(plate);
        var sp = plateSpriteCache[plate.id];
        if (sp && sp.canvas) {
          bc.save();
          if (isSettledHinge) {
            bc.beginPath();
            bc.rect(STAGE.BOARD_X + 2, STAGE.BOARD_Y + 2, STAGE.BOARD_W - 4, STAGE.BOARD_H - 4);
            bc.clip();
            bc.translate(plate.pivotX, plate.pivotY);
            bc.rotate(plate.hingeAngle);
            bc.translate(plate.cx - plate.pivotX, plate.cy - plate.pivotY);
            bc.rotate(plate.angle);
            bc.globalAlpha = 0.68;
            bc.drawImage(sp.canvas, -sp.ox, -sp.oy, sp.logW, sp.logH);
            drawPlateShapePathOn(bc, plate, 0, 0, 0);
            bc.setLineDash([7, 5]);
            bc.lineWidth = 2.4;
            bc.strokeStyle = '#FFE89A';
            bc.stroke();
          } else {
            bc.translate(plate.cx, plate.cy);
            bc.rotate(plate.angle);
            bc.drawImage(sp.canvas, -sp.ox, -sp.oy, sp.logW, sp.logH);
          }
          bc.restore();
        }
        var pScrews = plateBoardScrews[plate.id] || [];
        for (j = 0; j < pScrews.length; j++) {
          var s = pScrews[j];
          if (!s._visOcc) continue;
          var isVisBlindOcc = !!(s.blind || blindVisualHidden[s.id]);
          var visWaxOcc = sealVisualHits[s.id] !== undefined ? sealVisualHits[s.id] : (s.sealHits || 0);
          drawScrewVisualOn(bc, s.x, s.y, STAGE.SCREW_R, s.color, {
            accessible: false,
            blind: isVisBlindOcc,
            waxHits: visWaxOcc,
            chainCollar: !!chainVisualLocked[s.id],
            isKeyLug: !!s.isChainKey,
            showHalo: false,
            focused: false
          });
        }
      }
    }

    // Bake Pass 1.5 blind_xray ghosts that sit outside any active swinging plate's sweep circle
    var xrSpB = screwSpriteCache.blind_xray;
    if (xrSpB && xrSpB.canvas) {
      for (i = 0; i < state.screws.length; i++) {
        var bsB = state.screws[i];
        if (bsB.removed || bsB.state !== 'board' || !bsB._visOcc || bsB.layer > staticMaxLayer) continue;
        if (!bsB.blind && !blindVisualHidden[bsB.id]) continue;
        if (ahList.length > 0 && isPointNearActiveHinge(bsB.x, bsB.y, ahList)) continue;
        bc.save();
        bc.globalAlpha = (bsB._occDepth && bsB._occDepth <= 1) ? 0.56 : 0.38;
        bc.drawImage(xrSpB.canvas, bsB.x - xrSpB.halfLog, bsB.y - xrSpB.halfLog, xrSpB.halfLog * 2, xrSpB.halfLog * 2);
        bc.restore();
      }
    }

    // Bake non-strained static brass chains whose endpoints sit within staticMaxLayer!
    if (includeStaticChains) {
      for (i = 0; i < state.screws.length; i++) {
        var cs = state.screws[i];
        if (cs.removed || cs.state !== 'board' || cs.layer > staticMaxLayer) continue;
        var kId = chainVisualLocked[cs.id];
        if (!kId || chainStrainTimers[cs.id]) continue;
        var keySc = findScrewById(kId);
        if (!keySc || keySc.layer > staticMaxLayer) continue;
        drawSingleBrassChainOn(bc, keySc.x, keySc.y, cs.x, cs.y, 0, 0);
      }
    }

    // Bake open playable Pass 2 screws outside active hinge sweep circles directly into opaque boardStaticCanvas!
    if (includeOpenPass2) {
      for (i = 0; i < reusableAccScrews.length; i++) {
        var os = reusableAccScrews[i];
        if (os.layer > staticMaxLayer) continue;
        var osWax = sealVisualHits[os.id] !== undefined ? sealVisualHits[os.id] : (os.sealHits || 0);
        if (osWax > 0 || chainVisualLocked[os.id] || blindVisualHidden[os.id] || blindReveals[os.id]) continue;
        if (ahList.length > 0 && isPointNearActiveHinge(os.x, os.y, ahList)) continue;
        var osKeyLug = false;
        if (os.isChainKey) {
          for (var cK in chainVisualLocked) {
            if (Object.prototype.hasOwnProperty.call(chainVisualLocked, cK) && chainVisualLocked[cK] === os.id) {
              osKeyLug = true;
              break;
            }
          }
        }
        if (osKeyLug) continue;
        drawScrewVisualOn(bc, os.x, os.y, STAGE.SCREW_R, os.color, {
          accessible: true,
          mechLocked: false,
          blind: false,
          waxHits: 0,
          chainCollar: false,
          isKeyLug: false,
          showHalo: false,
          focused: false
        });
      }
    }
  }

  // ---- Runtime Drawing ----
  function drawScrewVisual(x, y, r, colorKey, opts) {
    var o = opts || {};
    var accessible = o.accessible !== false;
    var mechLocked = !!o.mechLocked;
    var rot = o.rot || 0;
    var sc = (o.scale || 1) * (r / STAGE.SCREW_R);
    var scaleX = o.scaleX !== undefined ? o.scaleX : 1;
    var isFocused = !!o.focused;
    var isBlind = !!o.blind;
    var tierKey = accessible ? 'a' : (mechLocked ? 'm' : 'l');
    var spriteKey = isBlind
      ? ('blind_' + (accessible ? 'a' : 'l'))
      : ((COLORS[colorKey] ? colorKey : 'coral') + '_' + tierKey);
    var sp = screwSpriteCache[spriteKey];

    ctx.save();
    ctx.translate(x, y);

    // Optional spiral metal thread shaft when spinning out of board
    if (o.threadLen && o.threadLen > 0.5) {
      var tLen = o.threadLen;
      ctx.fillStyle = '#8F877E';
      ctx.fillRect(-3.2, 2, 6.4, tLen);
      ctx.strokeStyle = '#E8E0D5';
      ctx.lineWidth = 1.2;
      for (var ty = 4; ty < 2 + tLen; ty += 3.2) {
        ctx.beginPath();
        ctx.moveTo(-3.2, ty);
        ctx.lineTo(3.2, ty + 1.2);
        ctx.stroke();
      }
    }

    ctx.scale(sc * scaleX, sc);

    // High-contrast Target-Reticle Gold Halo (1 pre-baked sprite blit instead of 7 stroked paths!)
    if (accessible && (o.showHalo || isFocused)) {
      var hSp = screwSpriteCache[isFocused ? 'halo_focus' : 'halo_gold'];
      if (hSp && hSp.canvas) {
        var pulseA = isFocused ? 1 : (prefs.reduceFlash ? 0.90 : (0.78 + 0.22 * Math.sin(elapsedSec * 5.6)));
        if (pulseA < 0.99) {
          ctx.save();
          ctx.globalAlpha = pulseA;
          ctx.drawImage(hSp.canvas, -hSp.halfLog, -hSp.halfLog, hSp.halfLog * 2, hSp.halfLog * 2);
          ctx.restore();
        } else {
          ctx.drawImage(hSp.canvas, -hSp.halfLog, -hSp.halfLog, hSp.halfLog * 2, hSp.halfLog * 2);
        }
      }
    }

    if (sp && sp.canvas) {
      if (rot !== 0) ctx.rotate(rot);
      var h = sp.halfLog;
      ctx.drawImage(sp.canvas, -h, -h, h * 2, h * 2);
    }

    // Special mechanic overlays (pre-baked sprites -> ZERO per-frame gradients or shadowBlur!)
    if (o.chainCollar && screwSpriteCache.chain_collar) {
      var cSp = screwSpriteCache.chain_collar;
      ctx.drawImage(cSp.canvas, -cSp.halfLog, -cSp.halfLog, cSp.halfLog * 2, cSp.halfLog * 2);
    }
    if (o.isKeyLug && screwSpriteCache.key_lug) {
      var kSp = screwSpriteCache.key_lug;
      ctx.drawImage(kSp.canvas, -kSp.halfLog, -kSp.halfLog, kSp.halfLog * 2, kSp.halfLog * 2);
    }
    if (o.waxHits && o.waxHits > 0) {
      var wKey = 'wax_' + Math.max(1, Math.min(3, o.waxHits));
      var wSp = screwSpriteCache[wKey];
      if (wSp && wSp.canvas) {
        ctx.drawImage(wSp.canvas, -wSp.halfLog, -wSp.halfLog, wSp.halfLog * 2, wSp.halfLog * 2);
      }
    }

    ctx.restore();
  }

  // Real catenary antique brass link chain connecting Master Key screw <-> Locked Target screw
  function drawSingleBrassChainOn(c, x0, y0, x1, y1, strainT, shatterProg) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 8) return;

    var nx = -dy / dist;
    var ny = dx / dist;
    var sag = strainT > 0 ? Math.min(4, dist * 0.03) : Math.min(18, dist * 0.14);
    var vib = strainT > 0 ? Math.sin(strainT * 115) * 3.0 * (strainT / 0.26) : 0;
    var mx = (x0 + x1) * 0.5 + nx * vib;
    var my = (y0 + y1) * 0.5 + sag + ny * vib;

    var linkCount = Math.max(5, Math.min(20, Math.round(dist / 7.5)));
    c.save();
    if (shatterProg > 0) {
      c.globalAlpha = Math.max(0, 1 - shatterProg);
    }

    // Soft cast shadow on acrylic plates below
    c.strokeStyle = 'rgba(42, 18, 6, 0.34)';
    c.lineWidth = 4.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x0, y0 + 2.5);
    c.quadraticCurveTo(mx, my + 2.8, x1, y1 + 2.5);
    c.stroke();

    // Alternating brass oval links along quadratic catenary curve
    for (var i = 1; i < linkCount; i++) {
      var u = i / linkCount;
      var inv = 1 - u;
      var px = inv * inv * x0 + 2 * inv * u * mx + u * u * x1;
      var py = inv * inv * y0 + 2 * inv * u * my + u * u * y1;
      if (shatterProg > 0) {
        var splitDir = u < 0.5 ? -1 : 1;
        px += splitDir * shatterProg * 14 + nx * ((i % 2 === 0 ? 1 : -1) * shatterProg * 10);
        py += shatterProg * shatterProg * 28;
      }
      var tx = 2 * inv * (mx - x0) + 2 * u * (x1 - mx);
      var ty = 2 * inv * (my - y0) + 2 * u * (y1 - my);
      var ang = Math.atan2(ty, tx);

      c.save();
      c.translate(px, py);
      c.rotate(ang);
      if (i % 2 === 0) {
        c.fillStyle = strainT > 0 ? '#FFE670' : '#EAB949';
        c.strokeStyle = '#5C3408';
        c.lineWidth = 1.3;
        c.beginPath();
        c.ellipse(0, 0, 4.4, 2.7, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(58, 30, 8, 0.72)';
        c.beginPath();
        c.ellipse(0, 0, 1.8, 0.9, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = '#FFF0A8';
        c.strokeStyle = '#5C3408';
        c.lineWidth = 1.0;
        drawRoundedRectPathOn(c, -3.4, -1.2, 6.8, 2.4, 1.1);
        c.fill();
        c.stroke();
      }
      c.restore();
    }

    // Crisp gold-crimson directional chevron at chain midpoint pointing Key -> Locked Target
    if (shatterProg <= 0) {
      var midX = 0.25 * x0 + 0.5 * mx + 0.25 * x1;
      var midY = 0.25 * y0 + 0.5 * my + 0.25 * y1;
      var mAng = Math.atan2(y1 - y0, x1 - x0);
      c.save();
      c.translate(midX, midY);
      c.rotate(mAng);
      c.fillStyle = '#C81E36';
      c.strokeStyle = '#FFE566';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(5.6, 0);
      c.lineTo(-3.8, -4.4);
      c.lineTo(-1.8, 0);
      c.lineTo(-3.8, 4.4);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  function drawBrassChains(bakedMaxLayer) {
    if (!state) return;
    var i, s, keySc;
    for (i = 0; i < state.screws.length; i++) {
      s = state.screws[i];
      if (s.removed || s.state !== 'board') continue;
      var kId = chainVisualLocked[s.id];
      if (!kId) continue;
      var strainT = chainStrainTimers[s.id] || 0;
      keySc = findScrewById(kId);
      if (!keySc) continue;
      if (bakedMaxLayer >= 0 && strainT <= 0 && s.layer <= bakedMaxLayer && keySc.layer <= bakedMaxLayer) continue;
      drawSingleBrassChainOn(ctx, keySc.x, keySc.y, s.x, s.y, strainT, 0);
    }
    for (i = 0; i < chainShatters.length; i++) {
      var cs = chainShatters[i];
      if (cs.delay > 0) continue;
      drawSingleBrassChainOn(ctx, cs.fromX, cs.fromY, cs.toX, cs.toY, 0, cs.t / cs.dur);
    }
  }

  function drawWorkbenchBackground() {
    if (!bgCacheCanvas) bakeWorkbenchBg();
    var sc = Math.max(1, renderScale);
    var pad = 24;
    var bx0 = STAGE.BOARD_X - 4;
    var by0 = STAGE.BOARD_Y - 4;
    var bx1 = STAGE.BOARD_X + STAGE.BOARD_W + 4;
    var by1 = STAGE.BOARD_Y + STAGE.BOARD_H + 4;
    // Blit ONLY the 4 outer workbench strips around opaque boardStaticCanvas (saves 484,000 px double-overdraw/frame!)
    if (boardStaticCanvas) {
      var fullW = STAGE.W + pad * 2;
      var topH = by0 + pad;
      var botH = STAGE.H + pad - by1;
      var midH = by1 - by0;
      var leftW = bx0 + pad;
      var rightW = STAGE.W + pad - bx1;
      // Top header (reserve + toolboxes + staging rail)
      ctx.drawImage(bgCacheCanvas, 0, 0, fullW * sc, topH * sc, -pad, -pad, fullW, topH);
      // Bottom workbench bevel
      ctx.drawImage(bgCacheCanvas, 0, (by1 + pad) * sc, fullW * sc, botH * sc, -pad, by1, fullW, botH);
      // Left margin
      ctx.drawImage(bgCacheCanvas, 0, (by0 + pad) * sc, leftW * sc, midH * sc, -pad, by0, leftW, midH);
      // Right margin
      ctx.drawImage(bgCacheCanvas, (bx1 + pad) * sc, (by0 + pad) * sc, rightW * sc, midH * sc, bx1, by0, rightW, midH);
    } else {
      ctx.drawImage(bgCacheCanvas, -pad, -pad, STAGE.W + pad * 2, STAGE.H + pad * 2);
    }
  }

  function drawReserveTray() {
    var x = 16;
    var y = STAGE.RESERVE_Y;
    var fullW = STAGE.W - 32;
    var h = STAGE.RESERVE_H;
    var resLen = state ? state.reserve.length : 0;

    var waitingResSlots = {};
    var waitingResCount = 0;
    for (var fi = 0; fi < flightAnims.length; fi++) {
      var fl = flightAnims[fi];
      if (fl.originKind === 'reserve' && fl.delay > 0 && fl.originSlot >= 0) {
        if (!waitingResSlots[fl.originSlot]) {
          waitingResSlots[fl.originSlot] = true;
          waitingResCount++;
        }
      }
    }
    var visResLen = resLen + waitingResCount;
    var hasVip = visResLen > 0;
    var isFevBar = feverOverdriveTimer > 0;

    // Left status pill ALWAYS remains visible (box-pack progress + FEVER energy / overdrive bar)
    var progW = hasVip ? 180 : fullW;
    drawRoundedRectPath(x, y, progW, h, 12);
    ctx.fillStyle = isFevBar ? 'rgba(180, 96, 8, 0.94)' : 'rgba(92, 54, 24, 0.80)';
    ctx.fill();
    ctx.lineWidth = isFevBar ? 2.0 : 1.6;
    ctx.strokeStyle = isFevBar ? '#FFE066' : 'rgba(255, 232, 198, 0.45)';
    ctx.stroke();

    ctx.textBaseline = 'middle';
    if (isFevBar) {
      var fevFrac = Math.max(0, Math.min(1, feverOverdriveTimer / FEVER_OVERDRIVE_DUR));
      ctx.font = (hasVip ? '800 10px' : '800 11px') + ' "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#FFF9DB';
      ctx.textAlign = 'left';
      ctx.fillText(hasVip ? '⚡过载×2' : '⚡ 狂暴过载 ×2', x + (hasVip ? 8 : 12), y + h * 0.5);

      var fBarX = x + (hasVip ? 56 : 114);
      var fBarW = hasVip ? 70 : 108;
      drawRoundedRectPath(fBarX, y + 7, fBarW, 9, 4.5);
      ctx.fillStyle = 'rgba(56, 24, 4, 0.45)';
      ctx.fill();
      if (fevFrac > 0.01) {
        drawRoundedRectPath(fBarX, y + 7, Math.max(8, fBarW * fevFrac), 9, 4.5);
        ctx.fillStyle = '#FFF3B0';
        ctx.fill();
      }
      ctx.fillStyle = '#FFF5B8';
      ctx.textAlign = 'right';
      ctx.fillText(
        hasVip ? (feverOverdriveTimer.toFixed(1) + 's') : (feverOverdriveTimer.toFixed(1) + 's 磁吸'),
        x + progW - (hasVip ? 7 : 10),
        y + h * 0.5
      );
    } else {
      var packed = state ? state.boxesPacked : 0;
      var total = state ? state.totalBoxes : 4;
      var remDeck = state ? state.colorDeck.length : 0;
      ctx.font = (hasVip ? '800 10px' : '800 11px') + ' "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#FFECC7';
      ctx.textAlign = 'left';
      ctx.fillText('封箱 ' + packed + '/' + total, x + (hasVip ? 8 : 12), y + h * 0.5);

      var barX = x + (hasVip ? 60 : 82);
      var barW = hasVip ? 56 : 108;
      drawRoundedRectPath(barX, y + 7, barW, 9, 4.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fill();
      if (feverMeter > 2) {
        drawRoundedRectPath(barX, y + 7, Math.max(8, barW * (feverMeter / 100)), 9, 4.5);
        ctx.fillStyle = feverMeter >= 75 ? '#FFF099' : '#FFB703';
        ctx.fill();
      } else if (total > 0 && packed > 0) {
        drawRoundedRectPath(barX, y + 7, Math.max(8, barW * (packed / total)), 9, 4.5);
        ctx.fillStyle = '#E69F30';
        ctx.fill();
      }

      var rPad = hasVip ? 7 : 10;
      if (feverMeter >= 18) {
        ctx.fillStyle = feverMeter >= 75 ? '#FFF3B0' : '#FFE066';
        ctx.textAlign = 'right';
        ctx.fillText(
          hasVip ? ('⚡' + Math.round(feverMeter) + '%') : ('⚡能量 ' + Math.round(feverMeter) + '% · 余' + remDeck + '盒'),
          x + progW - rPad,
          y + h * 0.5
        );
      } else if (comboTracker.combo >= 2 && comboTracker.getRatio() > 0) {
        ctx.fillStyle = comboTracker.combo >= 3 ? '#FFF3B0' : '#FFE047';
        ctx.textAlign = 'right';
        var comboLbl = comboTracker.combo >= 3 ? ('狂飙 ×' + comboTracker.combo) : ('连击 ×' + comboTracker.combo);
        ctx.fillText(
          hasVip ? ('×' + comboTracker.combo + ' 余' + remDeck) : (comboLbl + ' · 余' + remDeck + '盒'),
          x + progW - rPad,
          y + h * 0.5
        );
      } else {
        ctx.fillStyle = '#F7D9AA';
        ctx.textAlign = 'right';
        ctx.fillText(
          hasVip ? ('⚡' + Math.round(feverMeter) + '% 余' + remDeck) : ('⚡能量 ' + Math.round(feverMeter) + '% · 余' + remDeck + '盒'),
          x + progW - rPad,
          y + h * 0.5
        );
      }
    }

    // Sleek 3px Golden Fever Gauge along bottom rim of the progress/FEVER pill
    var gaugeRatio = feverOverdriveTimer > 0
      ? Math.max(0, Math.min(1, feverOverdriveTimer / FEVER_OVERDRIVE_DUR))
      : Math.max(comboTracker.getRatio(), feverMeter / 100);
    if (gaugeRatio > 0.02) {
      var hPad = hasVip ? 8 : 10;
      var heatW = (progW - hPad * 2) * gaugeRatio;
      ctx.save();
      ctx.fillStyle = (feverOverdriveTimer > 0 || comboTracker.combo >= 3) ? '#FFF3B0' : '#FFB703';
      drawRoundedRectPath(x + hPad, y + h - 3.2, Math.max(4, heatW), 2.6, 1.3);
      ctx.fill();
      ctx.restore();
    }

    // Compact right-hand purple VIP tray (coexists side-by-side without hiding progress or FEVER bar!)
    if (hasVip) {
      var vipX = x + progW + 5;
      var vipW = fullW - progW - 5;
      drawRoundedRectPath(vipX, y, vipW, h, 12);
      ctx.fillStyle = 'rgba(92, 46, 178, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#D0BCFF';
      ctx.stroke();

      ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#FFF7D6';
      ctx.textAlign = 'left';
      ctx.fillText('VIP×' + visResLen, vipX + 6, y + h * 0.5);

      var maxVisibleSlots = visResLen > 6 ? 5 : 6;
      var nextSlot = 0;
      for (var i = 0; i < resLen && nextSlot < maxVisibleSlots; i++) {
        while (nextSlot < maxVisibleSlots && waitingResSlots[nextSlot]) {
          nextSlot++;
        }
        if (nextSlot >= maxVisibleSlots) break;
        var rs = state.reserve[i];
        if (!inFlightIds[rs.id]) {
          var pos = getReserveSlotPos(nextSlot);
          drawScrewVisual(pos.x, pos.y, 6.0, rs.color, { accessible: true, showHalo: false });
        }
        nextSlot++;
      }
      if (visResLen > 6) {
        ctx.font = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#FFF7D6';
        ctx.textAlign = 'center';
        ctx.fillText('+' + (visResLen - 5), vipX + vipW - 14, y + h * 0.5 + 0.5);
      }
    }
  }

  function drawTopToolboxes() {
    if (!toolboxSpriteCache.locked_slot3) bakeToolboxSprites();
    for (var slot = 0; slot < 3; slot++) {
      var rect = getBoxRect(slot);
      var cx = rect.x + rect.w * 0.5;
      var cy = rect.y + rect.h * 0.5;
      var sp = boxSprings[slot];
      var springActive = (sp.sx !== 1 || sp.sy !== 1);

      ctx.save();
      if (springActive) {
        ctx.translate(cx, cy);
        ctx.scale(sp.sx, sp.sy);
        ctx.translate(-cx, -cy);
      }

      if (slot === 2 && state && state.maxActiveBoxes < 3) {
        var lkSp = toolboxSpriteCache.locked_slot3;
        if (lkSp && lkSp.canvas) {
          ctx.drawImage(lkSp.canvas, rect.x - lkSp.padX, rect.y - lkSp.padTop, lkSp.logW, lkSp.logH);
        }
        ctx.restore();
        continue;
      }

      var pendingSeal = null;
      var coveringGhost = null;
      for (var psi = 0; psi < sealedGhosts.length; psi++) {
        var sgCheck = sealedGhosts[psi];
        if (sgCheck.slotIndex !== slot) continue;
        if (sgCheck.delay > 0) {
          pendingSeal = sgCheck;
          break;
        }
        if (sgCheck.t < sgCheck.dur * 0.78) {
          coveringGhost = sgCheck;
        }
      }

      if (!pendingSeal && coveringGhost) {
        drawRoundedRectPath(rect.x, rect.y, rect.w, rect.h, 14);
        ctx.fillStyle = 'rgba(90, 52, 22, 0.22)';
        ctx.fill();
        ctx.restore();
        continue;
      }

      var box = state ? state.activeBoxes[slot] : null;
      var visFilled = 0;
      var socketIds = [];
      if (pendingSeal) {
        box = {
          slotIndex: slot,
          color: pendingSeal.color,
          filled: Math.min(3, pendingSeal.initialFilled + pendingSeal.landedCount),
          screwIds: pendingSeal.screwIds
        };
        visFilled = box.filled;
        socketIds = pendingSeal.screwIds || [];
      } else if (box) {
        socketIds = box.screwIds || [];
        for (var vf = 0; vf < socketIds.length; vf++) {
          if (!inFlightIds[socketIds[vf]]) visFilled++;
        }
      }

      if (!box) {
        drawRoundedRectPath(rect.x, rect.y, rect.w, rect.h, 14);
        ctx.fillStyle = 'rgba(90, 56, 28, 0.18)';
        ctx.fill();
        ctx.fillStyle = '#6B4220';
        ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('已全部封箱 ✓', cx, cy);
        ctx.restore();
        continue;
      }

      var allowEnterSlide = !pendingSeal || pendingSeal.initialFilled === 0;
      var enterShift = (allowEnterSlide && boxEnterTimers[slot] > 0) ? Math.min(1, boxEnterTimers[slot] / 0.20) * -14 : 0;
      if (enterShift !== 0) ctx.translate(0, enterShift);

      var rbCandidate = boxRescueBadges[slot];
      var activeRescue = (rbCandidate && rbCandidate.delay <= 0 && rbCandidate.color === box.color) ? rbCandidate : null;
      var rshCandidate = boxRushTimers[slot];
      var activeRush = (!activeRescue && !pendingSeal && rshCandidate && rshCandidate.delay <= 0 && rshCandidate.color === box.color) ? rshCandidate : null;

      if (activeRescue || activeRush || boxPulseTimers[slot] > 0) {
        ctx.save();
        var rPulse = prefs.reduceFlash ? 0.85 : (0.65 + 0.35 * Math.sin(elapsedSec * 12));
        drawRoundedRectPath(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 9, 16);
        ctx.lineWidth = activeRush ? 3.0 : 3.2;
        ctx.strokeStyle = boxPulseTimers[slot] > 0
          ? ('rgba(255, 77, 94, ' + rPulse.toFixed(2) + ')')
          : ('rgba(255, 214, 64, ' + rPulse.toFixed(2) + ')');
        ctx.stroke();
        ctx.restore();
      }

      // Single-blit pre-baked 2.5D ABS toolbox shell (includes shadow, wall, gradient lid, clasps, mark & sockets!)
      var boxSp = toolboxSpriteCache[box.color] || toolboxSpriteCache.coral;
      if (boxSp && boxSp.canvas) {
        ctx.drawImage(boxSp.canvas, rect.x - boxSp.padX, rect.y - boxSp.padTop, boxSp.logW, boxSp.logH);
      }
      if (activeRescue || activeRush) {
        drawRoundedRectPath(rect.x, rect.y, rect.w, rect.h, 14);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = activeRush ? '#FFE066' : '#D97706';
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(visFilled + '/3', rect.x + rect.w - 9, rect.y + 14);

      // Draw only occupied screws on top of pre-baked countersunk sockets
      for (var h = 0; h < 3; h++) {
        var showScrewInHole = false;
        if (h < socketIds.length) {
          showScrewInHole = !inFlightIds[socketIds[h]];
        } else if (pendingSeal && socketIds.length === 0) {
          showScrewInHole = h < visFilled;
        }
        if (showScrewInHole) {
          var hp = getBoxHolePos(slot, h);
          drawScrewVisual(hp.x, hp.y, 10, box.color, { accessible: true, showHalo: false });
        }
      }

      if (activeRescue) {
        var bFade = activeRescue.t > activeRescue.dur - 0.35
          ? Math.max(0, (activeRescue.dur - activeRescue.t) / 0.35)
          : 1;
        ctx.save();
        ctx.globalAlpha = bFade;
        var bw = 62;
        var bh = 14;
        var bx = cx - bw * 0.5;
        var by = rect.y + 6;
        drawRoundedRectPath(bx, by, bw, bh, 7);
        ctx.fillStyle = '#FFD43B';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#7C2D12';
        ctx.stroke();
        ctx.fillStyle = '#4A1D06';
        ctx.font = '900 9px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('AI配盒支援', cx, by + bh * 0.5 + 0.5);
        ctx.restore();
      } else if (activeRush) {
        var rFrac = Math.max(0, Math.min(1, activeRush.t / activeRush.max));
        ctx.save();
        var rbw = 50;
        var rbh = 13;
        var rbx = rect.x + 23;
        var rby = rect.y + 7;
        drawRoundedRectPath(rbx, rby, rbw, rbh, 6.5);
        ctx.fillStyle = activeRush.t <= 4.5 ? '#FFB703' : '#FFE066';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = '#6B2F06';
        ctx.stroke();
        ctx.fillStyle = '#3B1804';
        ctx.font = '900 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡加急' + Math.ceil(activeRush.t) + 's', rbx + rbw * 0.5, rby + rbh * 0.5 + 0.5);

        /* Sleek countdown bar along bottom of golden box */
        var barPad = 10;
        var barFullW = rect.w - barPad * 2;
        drawRoundedRectPath(rect.x + barPad, rect.y + rect.h - 6.5, barFullW, 3.6, 1.8);
        ctx.fillStyle = 'rgba(42, 18, 4, 0.45)';
        ctx.fill();
        if (rFrac > 0.01) {
          drawRoundedRectPath(rect.x + barPad, rect.y + rect.h - 6.5, Math.max(4, barFullW * rFrac), 3.6, 1.8);
          ctx.fillStyle = '#FFF3B0';
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
    }

    // 3-Stage Industrial 45-degree Hazard-Tape Lid-Slam (0-52% solid slam -> 52-78% lift fade -> 78%+ gone!)
    for (var gi = 0; gi < sealedGhosts.length; gi++) {
      var sg = sealedGhosts[gi];
      if (sg.delay > 0) continue;
      var p = Math.min(1, sg.t / sg.dur);
      if (p >= 0.78) continue;

      var r = getBoxRect(sg.slotIndex);
      var colG = COLORS[sg.color] || COLORS.coral;
      var liftProg = p > 0.52 ? Math.min(1, (p - 0.52) / 0.26) : 0;
      var lift = liftProg * -15;
      var ghostScale = p < 0.14 ? (1.06 - (p / 0.14) * 0.06) : (1 - liftProg * 0.12);
      var alpha = p > 0.52 ? (1 - liftProg) : 1;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(r.x + r.w * 0.5, r.y + r.h * 0.5 + lift);
      ctx.scale(ghostScale, ghostScale);
      ctx.translate(-(r.x + r.w * 0.5), -(r.y + r.h * 0.5));

      drawRoundedRectPath(r.x, r.y + 4, r.w, r.h, 14);
      ctx.fillStyle = colG.dark;
      ctx.fill();

      drawRoundedRectPath(r.x, r.y, r.w, r.h, 14);
      ctx.fillStyle = colG.main;
      ctx.fill();
      ctx.save();
      ctx.clip();

      var tapeY = r.y + r.h * 0.56 - 11;
      ctx.fillStyle = '#FFD43B';
      ctx.fillRect(r.x, tapeY, r.w, 22);
      ctx.fillStyle = 'rgba(54, 28, 8, 0.25)';
      for (var sx = r.x - 16; sx < r.x + r.w + 16; sx += 14) {
        ctx.beginPath();
        ctx.moveTo(sx, tapeY);
        ctx.lineTo(sx + 7, tapeY);
        ctx.lineTo(sx - 3, tapeY + 22);
        ctx.lineTo(sx - 10, tapeY + 22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      drawRoundedRectPath(r.x, r.y, r.w, r.h, 14);
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = '#FFE066';
      ctx.stroke();

      // Lowered crisp stamped seal pill (y = 56% height -> zero collision with float text at br.y + 4!)
      var stampY = r.y + r.h * 0.56;
      drawRoundedRectPath(r.x + 18, stampY - 10, r.w - 36, 20, 6);
      ctx.fillStyle = '#3B1D08';
      ctx.fill();
      ctx.fillStyle = '#FFE57F';
      ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('已封箱 ✓', r.x + r.w * 0.5, stampY + 0.5);
      ctx.restore();
    }
  }

  function drawStagingStrip() {
    var x = 20;
    var y = STAGE.STAGING_Y;
    var w = STAGE.W - 40;
    var h = STAGE.STAGING_H;
    var used = state ? state.staging.length : 0;
    var effectiveMax = AI.getEffectiveStagingMax(state);
    var inRescue = state && state.status === 'rescue';
    var danger = used >= Math.max(1, effectiveMax - 1) || inRescue;

    if (danger) {
      // Dynamic red danger rail override when <= 1 free slot left or in rescue!
      drawRoundedRectPath(x, y + 3.5, w, h, 15);
      ctx.fillStyle = 'rgba(150, 18, 36, 0.35)';
      ctx.fill();

      drawRoundedRectPath(x, y, w, h, 15);
      var railGrad = ctx.createLinearGradient(0, y, 0, y + h);
      railGrad.addColorStop(0, '#FFE0E5');
      railGrad.addColorStop(1, '#FFC2CC');
      ctx.fillStyle = railGrad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = inRescue ? '#D90429' : '#FF3B52';
      ctx.stroke();

      ctx.fillStyle = 'rgba(150, 28, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(x + 9, y + h * 0.5, 2.2, 0, Math.PI * 2);
      ctx.arc(x + w - 9, y + h * 0.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    var reservedSlots = {};
    for (var fi = 0; fi < flightAnims.length; fi++) {
      var fl = flightAnims[fi];
      if (fl.originKind === 'staging' && fl.delay > 0 && fl.originSlot >= 0 && fl.originSlot < effectiveMax) {
        reservedSlots[fl.originSlot] = true;
      }
    }
    var slotScrews = [null, null, null, null, null];
    if (state) {
      var nextFree = 0;
      for (var si = 0; si < state.staging.length; si++) {
        while (nextFree < effectiveMax && reservedSlots[nextFree]) {
          nextFree++;
        }
        if (nextFree >= effectiveMax) break;
        var stCand = state.staging[si];
        if (!inFlightIds[stCand.id]) {
          slotScrews[nextFree] = stCand;
        }
        nextFree++;
      }
    }

    for (var i = 0; i < STAGE.STAGING_MAX; i++) {
      var pos = getStagingPos(i);
      var sp = stagingSprings[i];
      var isDebtLocked = i >= effectiveMax;
      var isLastWarn = (!isDebtLocked && danger && i === effectiveMax - 1 && used === effectiveMax - 1 && !reservedSlots[i]);
      var springActive = (sp.sx !== 1 || sp.sy !== 1);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (springActive) ctx.scale(sp.sx, sp.sy);

      if (isDebtLocked) {
        // Crisp red "死线债" stamped lock over disabled staging slot!
        ctx.fillStyle = '#5E0B1A';
        ctx.beginPath();
        ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
        ctx.fill();

        // Subtle diagonal hazard hatch clipped inside stamp socket
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255, 77, 94, 0.34)';
        ctx.lineWidth = 3.2;
        for (var hx = -18; hx <= 18; hx += 7) {
          ctx.beginPath();
          ctx.moveTo(hx, -15);
          ctx.lineTo(hx - 12, 15);
          ctx.stroke();
        }
        ctx.restore();

        // Double crimson-gold official debt stamp border
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#E0243C';
        ctx.beginPath();
        ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = '#FFE066';
        ctx.beginPath();
        ctx.arc(0, 0, 11.8, 0, Math.PI * 2);
        ctx.stroke();

        // Bold crisp "债" stamp glyph
        ctx.save();
        ctx.rotate(-0.14);
        ctx.font = '900 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(36, 4, 10, 0.72)';
        ctx.fillText('债', 0.6, 1.2);
        ctx.fillStyle = '#FFF0F2';
        ctx.fillText('债', 0, 0.5);
        ctx.restore();

        ctx.restore();
        continue;
      }

      if (danger || springActive) {
        ctx.fillStyle = isLastWarn
          ? (prefs.reduceFlash ? 'rgba(255, 77, 94, 0.35)' : ('rgba(255, 77, 94, ' + (0.25 + 0.35 * Math.abs(Math.sin(elapsedSec * 6))).toFixed(2) + ')'))
          : 'rgba(68, 38, 16, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 248, 232, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0.22 * Math.PI, 0.78 * Math.PI);
        ctx.stroke();

        ctx.lineWidth = isLastWarn ? 2.4 : 1.5;
        ctx.strokeStyle = isLastWarn ? '#E61C38' : 'rgba(120, 72, 34, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isLastWarn) {
        ctx.fillStyle = '#C8102E';
        ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('险!', 0, 0.5);
      } else if ((danger || springActive) && !slotScrews[i] && !reservedSlots[i]) {
        // Only redraw 1..5 numeral over dynamic danger/spring socket (default calm numerals are pre-baked!)
        ctx.fillStyle = 'rgba(96, 54, 22, 0.34)';
        ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), 0, 0.5);
      }

      if (slotScrews[i]) {
        drawScrewVisual(0, 0, 11, slotScrews[i].color, { accessible: true, showHalo: false });
      }
      ctx.restore();
    }
  }

  function drawPlateVisual(plate, isHoveredParent, isBlockerFlash, visualStateOverride) {
    var visState = visualStateOverride || plate.state;
    var isHinged = visState === 'hinged';

    if (!plateSpriteCache[plate.id]) {
      bakePlateSprite(plate);
    }
    var sp = plateSpriteCache[plate.id];

    ctx.save();
    if (isHinged) {
      ctx.translate(plate.pivotX, plate.pivotY);
      ctx.rotate(plate.hingeAngle);
      ctx.translate(plate.cx - plate.pivotX, plate.cy - plate.pivotY);
      ctx.rotate(plate.angle);
      var hAlpha = plateHingeAlphas[plate.id] !== undefined ? plateHingeAlphas[plate.id] : 0.68;
      ctx.globalAlpha = hAlpha;
    } else if (visState === 'falling') {
      ctx.translate(plate.fallX, plate.fallY);
      ctx.rotate(plate.fallAngle);
      var fadeStart = STAGE.BOARD_Y + STAGE.BOARD_H - 56;
      var fallAlpha = plate.fallY > fadeStart
        ? Math.max(0, 0.92 * (1 - (plate.fallY - fadeStart) / 96))
        : 0.92;
      ctx.globalAlpha = fallAlpha;
    } else {
      ctx.translate(plate.cx, plate.cy);
      ctx.rotate(plate.angle);
    }

    if (sp && sp.canvas) {
      ctx.drawImage(sp.canvas, -sp.ox, -sp.oy, sp.logW, sp.logH);
    }

    // Shaped dynamic highlight strokes (zero shadowBlur!)
    if (isHinged || isBlockerFlash || isHoveredParent) {
      drawPlateShapePathOn(ctx, plate, 0, 0, 0);
      if (isBlockerFlash) {
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = '#FF2A42';
        ctx.stroke();
      } else if (isHinged) {
        ctx.save();
        ctx.setLineDash([7, 5]);
        ctx.lineWidth = isHoveredParent ? 3.0 : 2.4;
        ctx.strokeStyle = isHoveredParent ? '#FFF7B8' : '#FFE89A';
        ctx.stroke();
        ctx.restore();
      } else if (isHoveredParent) {
        ctx.lineWidth = 3.0;
        ctx.strokeStyle = '#FFF7B8';
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawBoardLayers() {
    if (!state) return;
    refreshVisualTopologyIfNeeded();

    var hoveredPlateId = null;
    var activeFocusId = hoverScrewId || keyboardFocusId;
    if (activeFocusId) {
      var hs = findScrewById(activeFocusId);
      if (hs && !hs.removed && hs.state === 'board') {
        hoveredPlateId = hs.plateId;
      }
    }

    var ck;
    for (ck in reusableActiveColors) reusableActiveColors[ck] = false;
    for (var bi = 0; bi < state.maxActiveBoxes; bi++) {
      var ab = state.activeBoxes[bi];
      if (ab && ab.filled < 3) {
        reusableActiveColors[ab.color] = true;
      }
    }

    var maxLayer = 0;
    var hasActiveHinged = false;
    var minHingedLayer = 99;
    var hasAnyFalling = false;
    var activeHinges = [];
    var i, layer, j;
    for (i = 0; i < state.plates.length; i++) {
      var plCheck = state.plates[i];
      if (plCheck.layer > maxLayer) maxLayer = plCheck.layer;
      var hCheck = plateVisualHolds[plCheck.id];
      var vsCheck = (hCheck && hCheck.holdPose) ? hCheck.holdPose.visualState : plCheck.state;
      if (vsCheck === 'hinged' && !plCheck._hingeSettled) {
        hasActiveHinged = true;
        if (plCheck.layer < minHingedLayer) minHingedLayer = plCheck.layer;
        var dcx = plCheck.cx - plCheck.pivotX;
        var dcy = plCheck.cy - plCheck.pivotY;
        var swR = Math.sqrt(dcx * dcx + dcy * dcy) + Math.sqrt(plCheck.w * plCheck.w + plCheck.h * plCheck.h) * 0.5 + STAGE.SCREW_R + 8;
        activeHinges.push({ px: plCheck.pivotX, py: plCheck.pivotY, r2: swR * swR });
      }
      if (plCheck.state === 'falling' && !hCheck) hasAnyFalling = true;
    }

    reusableAccScrews.length = 0;
    reusableAccPlates.length = 0;

    // Collect unoccluded screws cleanly using cached topology
    for (layer = 0; layer <= maxLayer; layer++) {
      for (i = 0; i < state.plates.length; i++) {
        var plateC = state.plates[i];
        var holdC = plateVisualHolds[plateC.id];
        var visStateC = (holdC && holdC.holdPose) ? holdC.holdPose.visualState : plateC.state;
        if (plateC.layer !== layer || visStateC === 'gone' || visStateC === 'falling') continue;
        var pScrewsC = plateBoardScrews[plateC.id] || [];
        for (j = 0; j < pScrewsC.length; j++) {
          if (!pScrewsC[j]._visOcc) {
            reusableAccScrews.push(pScrewsC[j]);
            reusableAccPlates.push(plateC);
          }
        }
      }
    }

    // Pass 1 Exact Z-Order Split with Opaque boardStaticCanvas:
    // - Layers [0 .. staticMaxLayer] blit as 1 opaque memcpy (+ static chains + non-intersecting blind_xray & open Pass-2 screws!)
    // - Layers [minHingedLayer .. maxLayer] draw dynamically only while a plate is actively swinging!
    var staticMaxLayer = hasActiveHinged ? (minHingedLayer - 1) : maxLayer;
    var includeStaticChains = staticMaxLayer >= 0;
    var includeOpenPass2 = staticMaxLayer >= 0;

    ensureBoardStaticCache(staticMaxLayer, includeStaticChains, includeOpenPass2, activeHinges);
    if (boardStaticCanvas) {
      ctx.drawImage(boardStaticCanvas, STAGE.BOARD_X - 4, STAGE.BOARD_Y - 4, STAGE.BOARD_W + 8, STAGE.BOARD_H + 8);
    }

    // Lightweight local overlays for hovered/flashing static plates & rattling occluded static screws (ZERO full-board fallback!)
    if (hoveredPlateId) {
      var hp = plateById[hoveredPlateId];
      if (hp && hp.layer <= staticMaxLayer) {
        var hpHold = plateVisualHolds[hp.id];
        var hpState = (hpHold && hpHold.holdPose) ? hpHold.holdPose.visualState : hp.state;
        if (hpState === 'fixed') {
          ctx.save();
          ctx.translate(hp.cx, hp.cy);
          ctx.rotate(hp.angle);
          drawPlateShapePathOn(ctx, hp, 0, 0, 0);
          ctx.lineWidth = 3.0;
          ctx.strokeStyle = '#FFF7B8';
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    for (var bfk in blockerFlashTimers) {
      if (!Object.prototype.hasOwnProperty.call(blockerFlashTimers, bfk)) continue;
      var fpStatic = plateById[bfk];
      if (!fpStatic || fpStatic.layer > staticMaxLayer) continue;
      var fpHold = plateVisualHolds[fpStatic.id];
      var fpState = (fpHold && fpHold.holdPose) ? fpHold.holdPose.visualState : fpStatic.state;
      if (fpState === 'fixed') {
        ctx.save();
        ctx.translate(fpStatic.cx, fpStatic.cy);
        ctx.rotate(fpStatic.angle);
        drawPlateShapePathOn(ctx, fpStatic, 0, 0, 0);
        ctx.lineWidth = 3.6;
        ctx.strokeStyle = '#FF2A42';
        ctx.stroke();
        ctx.restore();
      }
    }
    for (var rk in screwRattleTimers) {
      if (!Object.prototype.hasOwnProperty.call(screwRattleTimers, rk)) continue;
      var rs = findScrewById(rk);
      if (!rs || rs.removed || rs.state !== 'board' || !rs._visOcc || rs.layer > staticMaxLayer) continue;
      var rT = screwRattleTimers[rk];
      var rxOff = Math.sin(rT * 75) * 2.8 * (rT / 0.22);
      // Draw crisp crimson vibration ring instead of redrawing a duplicate screw cap over boardStaticCanvas!
      ctx.save();
      ctx.globalAlpha = Math.min(1, (rT / 0.22) * 0.95);
      ctx.strokeStyle = '#FF3850';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(rs.x + rxOff, rs.y, STAGE.SCREW_R + 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dynamic upper layers [minHingedLayer .. maxLayer] in exact Z-order while a plate is actively swinging
    if (hasActiveHinged) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(STAGE.BOARD_X + 2, STAGE.BOARD_Y + 2, STAGE.BOARD_W - 4, STAGE.BOARD_H - 4);
      ctx.clip();
      for (layer = minHingedLayer; layer <= maxLayer; layer++) {
        for (i = 0; i < state.plates.length; i++) {
          var dPlate = state.plates[i];
          var dHold = plateVisualHolds[dPlate.id];
          var dVis = (dHold && dHold.holdPose) ? dHold.holdPose.visualState : dPlate.state;
          if (dPlate.layer !== layer || dVis === 'gone' || dVis === 'falling') continue;
          drawPlateVisual(dPlate, dPlate.id === hoveredPlateId, !!blockerFlashTimers[dPlate.id], dVis);
          var dScrews = plateBoardScrews[dPlate.id] || [];
          for (j = 0; j < dScrews.length; j++) {
            var ds = dScrews[j];
            if (!ds._visOcc) continue;
            var drT = screwRattleTimers[ds.id] || 0;
            var drxOff = drT > 0 ? Math.sin(drT * 75) * 3.2 * (drT / 0.22) : 0;
            var isVisBlindD = !!(ds.blind || blindVisualHidden[ds.id]);
            var visWaxD = sealVisualHits[ds.id] !== undefined ? sealVisualHits[ds.id] : (ds.sealHits || 0);
            drawScrewVisual(ds.x + drxOff, ds.y, STAGE.SCREW_R, ds.color, {
              accessible: false,
              blind: isVisBlindD,
              waxHits: visWaxD,
              chainCollar: !!chainVisualLocked[ds.id],
              isKeyLug: !!ds.isChainKey,
              showHalo: false,
              focused: false
            });
          }
        }
      }
      ctx.restore();
    }

    // Pass 1.5: Blind '?' X-Ray Ghost (only draw those NOT already baked into opaque boardStaticCanvas!)
    if (hasActiveHinged) {
      var xrSp = screwSpriteCache.blind_xray;
      if (xrSp && xrSp.canvas) {
        for (i = 0; i < state.screws.length; i++) {
          var bs = state.screws[i];
          if (bs.removed || bs.state !== 'board' || !bs._visOcc) continue;
          if (!bs.blind && !blindVisualHidden[bs.id]) continue;
          if (bs.layer <= staticMaxLayer && !isPointNearActiveHinge(bs.x, bs.y, activeHinges)) continue;
          ctx.save();
          ctx.globalAlpha = (bs._occDepth && bs._occDepth <= 1) ? 0.56 : 0.38;
          ctx.drawImage(xrSp.canvas, bs.x - xrSp.halfLog, bs.y - xrSp.halfLog, xrSp.halfLog * 2, xrSp.halfLog * 2);
          ctx.restore();
        }
      }
    }

    // Dynamic Brass Chains (skips static non-strained chains already baked into boardStaticCanvas!)
    drawBrassChains(includeStaticChains ? staticMaxLayer : -1);

    // Pass 2: Unoccluded screws (skips static open caps already baked into opaque boardStaticCanvas; blits crisp halo sprites!)
    var lv1GuideTarget = (screenMode === 'playing' && lv1GuideStepsLeft > 0 && currentLevelIndex === 0)
      ? pickBestPriorityScrew(reusableAccScrews)
      : null;
    var haloPulseAlpha = prefs.reduceFlash ? 0.90 : (0.78 + 0.22 * Math.sin(elapsedSec * 5.6));
    var hGoldSp = screwSpriteCache.halo_gold;
    var hFocSp = screwSpriteCache.halo_focus;
    for (i = 0; i < reusableAccScrews.length; i++) {
      var accS = reusableAccScrews[i];
      var accPlate = reusableAccPlates[i];
      var focused = (accS.id === activeFocusId);
      var visWax = sealVisualHits[accS.id] !== undefined ? sealVisualHits[accS.id] : (accS.sealHits || 0);
      var visChain = !!chainVisualLocked[accS.id];
      var isVisBlind = !!blindVisualHidden[accS.id];
      var isOpenPlayable = !visChain && visWax === 0 && !isVisBlind;
      var matchesActiveBox = isOpenPlayable && !!reusableActiveColors[accS.color];
      var revObj = blindReveals[accS.id];
      var activeKeyLug = false;
      if (accS.isChainKey) {
        for (var cKey in chainVisualLocked) {
          if (Object.prototype.hasOwnProperty.call(chainVisualLocked, cKey) && chainVisualLocked[cKey] === accS.id) {
            activeKeyLug = true;
            break;
          }
        }
      }
      var isPressedNow = (pressedScrewId === accS.id);
      var bakedIntoStatic = includeOpenPass2 && accS.layer <= staticMaxLayer && isOpenPlayable && !revObj && !activeKeyLug && (activeHinges.length === 0 || !isPointNearActiveHinge(accS.x, accS.y, activeHinges));

      // Distinct subtle crimson-gold halo for exposed active Master Key screws (Level 3+ unmistakable cue!)
      if (activeKeyLug) {
        var kPulse = prefs.reduceFlash ? 0.55 : (0.5 + 0.5 * Math.sin(elapsedSec * 4.8));
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 36, 60, ' + (0.42 + kPulse * 0.36).toFixed(2) + ')';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 7.2 + kPulse * 2.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 224, 71, ' + (0.62 + kPulse * 0.32).toFixed(2) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 5.2 + kPulse * 1.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (bakedIntoStatic) {
        // Screw cap already baked into opaque boardStaticCanvas -> blit ONLY exterior gold halo if matching/focused!
        if ((matchesActiveBox || focused || isPressedNow) && ((focused || isPressedNow) ? hFocSp : hGoldSp)) {
          var hsSp = (focused || isPressedNow) ? hFocSp : hGoldSp;
          if (!focused && !isPressedNow && haloPulseAlpha < 0.99) {
            ctx.save();
            ctx.globalAlpha = haloPulseAlpha;
            ctx.drawImage(hsSp.canvas, accS.x - hsSp.halfLog, accS.y - hsSp.halfLog, hsSp.halfLog * 2, hsSp.halfLog * 2);
            ctx.restore();
          } else {
            ctx.drawImage(hsSp.canvas, accS.x - hsSp.halfLog, accS.y - hsSp.halfLog, hsSp.halfLog * 2, hsSp.halfLog * 2);
          }
        }
      } else {
        var flipScaleX = 1;
        if (revObj && revObj.delay <= 0) {
          flipScaleX = Math.max(0.08, Math.abs(Math.cos((revObj.t / revObj.dur) * Math.PI)));
        }

        var rT2 = screwRattleTimers[accS.id] || 0;
        var rxOff2 = rT2 > 0 ? Math.sin(rT2 * 75) * 3.2 * (rT2 / 0.22) : 0;

        drawScrewVisual(accS.x + rxOff2, accS.y, STAGE.SCREW_R, accS.color, {
          accessible: isOpenPlayable,
          mechLocked: !isOpenPlayable && !isVisBlind,
          blind: isVisBlind,
          waxHits: visWax,
          chainCollar: visChain,
          isKeyLug: activeKeyLug,
          scaleX: flipScaleX,
          showHalo: matchesActiveBox && !activeKeyLug,
          focused: focused || isPressedNow
        });
      }

      if (isPressedNow) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R - 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 6.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (activeKeyLug) {
        var placeBelow = false;
        if (accPlate && accPlate._stickerLayout) {
          var stWorldY = accPlate.cy + accPlate._stickerLayout.y;
          if (stWorldY < accS.y) placeBelow = true;
        }
        var tagY = placeBelow ? (accS.y + STAGE.SCREW_R + 12.0) : (accS.y - STAGE.SCREW_R - 12.0);
        if (tagY < STAGE.BOARD_Y + 12) tagY = accS.y + STAGE.SCREW_R + 12.0;
        if (tagY > STAGE.BOARD_Y + STAGE.BOARD_H - 12) tagY = accS.y - STAGE.SCREW_R - 12.0;
        ctx.save();
        drawRoundedRectPath(accS.x - 15, tagY - 6.5, 30, 13, 6.5);
        ctx.fillStyle = '#B5142C';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#FFE566';
        ctx.stroke();
        ctx.fillStyle = '#FFF9DB';
        ctx.font = '900 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('钥匙钉', accS.x, tagY + 0.5);
        ctx.restore();
      }

      var accHold = plateVisualHolds[accPlate.id];
      var accVisState = (accHold && accHold.holdPose) ? accHold.holdPose.visualState : accPlate.state;
      if (accVisState === 'hinged') {
        ctx.save();
        ctx.strokeStyle = '#FFE066';
        ctx.lineWidth = 2.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      var hintT = hintScrewTimers[accS.id];
      if (hintT > 0) {
        var hProg = hintT / 0.85;
        var hPulse = prefs.reduceFlash ? 0.5 : (0.5 + 0.5 * Math.sin(elapsedSec * 18));
        ctx.save();
        ctx.globalAlpha = Math.min(1, hProg * 1.4);
        ctx.strokeStyle = '#FF9F1C';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 5.8 + hPulse * 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FFF5B8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(accS.x, accS.y, STAGE.SCREW_R + 3.4 + hPulse * 2.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Lv1 Zero-Text First-3-Moves Golden Ripple Guide (static double-gold ring fallback under reduceFlash!)
    if (screenMode === 'playing' && lv1GuideTarget) {
      ctx.save();
      if (prefs.reduceFlash) {
        ctx.strokeStyle = 'rgba(255, 224, 71, 0.82)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(lv1GuideTarget.x, lv1GuideTarget.y, STAGE.SCREW_R + 7.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 248, 200, 0.58)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(lv1GuideTarget.x, lv1GuideTarget.y, STAGE.SCREW_R + 11.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        var rp = (elapsedSec * 1.25) % 1;
        ctx.globalAlpha = (1 - rp) * 0.78;
        ctx.strokeStyle = '#FFE047';
        ctx.lineWidth = 2.4 * (1 - rp * 0.5);
        ctx.beginPath();
        ctx.arc(lv1GuideTarget.x, lv1GuideTarget.y, STAGE.SCREW_R + 5 + rp * 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pass 3: Falling detached plates (only clip when a plate is actively falling!)
    if (hasAnyFalling) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(STAGE.BOARD_X + 2, STAGE.BOARD_Y + 2, STAGE.BOARD_W - 4, STAGE.BOARD_H - 4);
      ctx.clip();
      for (i = 0; i < state.plates.length; i++) {
        var fp = state.plates[i];
        if (fp.state === 'falling' && !plateVisualHolds[fp.id]) {
          drawPlateVisual(fp, false, false, 'falling');
        }
      }
      ctx.restore();
    }

    // Pass 4: 5/5 Crisis Rescue banner inside pegboard header
    if (screenMode === 'playing' && state.status === 'rescue') {
      var bw = 278;
      var bh = 30;
      var bx = STAGE.W * 0.5 - bw * 0.5;
      var by = STAGE.BOARD_Y + 8;
      ctx.save();
      drawRoundedRectPath(bx, by, bw, bh, 11);
      ctx.fillStyle = 'rgba(196, 18, 44, 0.94)';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#FFE066';
      ctx.stroke();
      ctx.fillStyle = '#FFF9DB';
      ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡ 主管救场 (1/1) · 任选道具清槽或重开', STAGE.W * 0.5, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }

  function drawDrillFlashes() {
    for (var i = 0; i < drillFlashes.length; i++) {
      var df = drillFlashes[i];
      var p = df.t / df.dur;
      ctx.save();
      ctx.translate(df.x, df.y);
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + p * 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -48 * (1 - p));
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  function computeFlightPose(fa) {
    var startR = fa.originKind === 'reserve' ? 6.0 : (fa.originKind === 'staging' ? 11 : STAGE.SCREW_R);
    var endR = fa.targetKind === 'reserve' ? 6.0 : (fa.targetKind === 'box' ? 10.2 : 11);
    if (fa.delay > 0) {
      return { x: fa.sx, y: fa.sy, rot: 0, sc: 1, r: startR, threadLen: 0, waiting: true };
    }
    var x, y, rot, sc, r, threadLen = 0;
    if (fa.t < fa.unscrewDur) {
      var u = fa.t / fa.unscrewDur;
      x = fa.sx;
      y = fa.sy - u * 10;
      rot = -u * Math.PI * 2;
      sc = 1 + u * 0.24;
      r = startR;
      threadLen = Math.sin(u * Math.PI) * 7.5;
    } else {
      var f = Math.min(1, (fa.t - fa.unscrewDur) / fa.flyDur);
      var e = 1 - Math.pow(1 - f, 2.2);
      var startY = fa.unscrewDur > 0 ? (fa.sy - 10) : fa.sy;
      var mx = (fa.sx + fa.tx) * 0.5 + (fa.sx < STAGE.W * 0.5 ? -22 : 22);
      var my = Math.min(startY, fa.ty) - (fa.arcLift || 44);
      var inv = 1 - e;
      x = inv * inv * fa.sx + 2 * inv * e * mx + e * e * fa.tx;
      y = inv * inv * startY + 2 * inv * e * my + e * e * fa.ty;
      rot = (fa.unscrewDur > 0 ? -Math.PI * 2 : 0) - e * 4.2;
      sc = (fa.unscrewDur > 0 ? 1.24 : 1.06) - e * (fa.unscrewDur > 0 ? 0.24 : 0.06);
      r = startR + (endR - startR) * e;
    }
    return { x: x, y: y, rot: rot, sc: sc, r: r, threadLen: threadLen, waiting: false };
  }

  function drawFlightAnims() {
    var i, fa, pose;

    for (i = 0; i < flightAnims.length; i++) {
      fa = flightAnims[i];
      if (desktopWorkbenchMode && fa.originKind !== 'board') continue;
      if (!fa.isRescuePull) continue;
      var badge = boxRescueBadges[fa.targetSlot];
      if (badge && badge.delay > 0) continue;
      pose = computeFlightPose(fa);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -(elapsedSec * 46);
      ctx.beginPath();
      ctx.moveTo(pose.x, pose.y);
      ctx.lineTo(fa.tx, fa.ty);
      ctx.stroke();

      ctx.strokeStyle = '#FFF3A8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(pose.x, pose.y);
      ctx.lineTo(fa.tx, fa.ty);
      ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < flightAnims.length; i++) {
      fa = flightAnims[i];
      if (desktopWorkbenchMode && fa.originKind !== 'board') continue;
      pose = computeFlightPose(fa);
      if (pose.waiting) {
        if (fa.isAutoOrProp) {
          var glint = prefs.reduceFlash ? 0.72 : (0.52 + 0.42 * Math.sin(elapsedSec * 14 + i));
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 224, 102, ' + glint.toFixed(2) + ')';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(pose.x, pose.y, pose.r + 3.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        drawScrewVisual(pose.x, pose.y, pose.r, fa.color, {
          accessible: true,
          showHalo: false,
          rot: 0,
          scale: 1
        });
      } else {
        drawScrewVisual(pose.x, pose.y, pose.r, fa.color, {
          accessible: true,
          showHalo: false,
          rot: pose.rot,
          scale: pose.sc,
          threadLen: pose.threadLen
        });
      }
    }
  }

  // ---- Zero-Reflow Dirty-Checked Sync for Desktop Right Workshop Console ----
  function syncDesktopConsole(force) {
    if (!desktopWorkbenchMode || !state || !deskProgressCard) return;

    // 1. Packing Progress & FEVER / Energy Bar
    var isFev = feverOverdriveTimer > 0;
    var packed = state.boxesPacked || 0;
    var total = state.totalBoxes || 1;
    var remDeck = state.colorDeck ? state.colorDeck.length : 0;
    var fevPct = Math.round(feverMeter);
    var fevSecStr = isFev ? feverOverdriveTimer.toFixed(1) : '';
    var comboVal = (comboTracker.combo >= 2 && comboTracker.getRatio() > 0) ? comboTracker.combo : 0;
    var progKey = (isFev ? '1' : '0') + '|' + packed + '|' + total + '|' + remDeck + '|' + fevPct + '|' + fevSecStr + '|' + comboVal;
    if (force || deskSyncCache.progKey !== progKey) {
      deskSyncCache.progKey = progKey;
      deskProgressCard.classList.toggle('is-fever', isFev);
      if (isFev) {
        deskProgressLabel.textContent = '⚡ 狂暴过载 ×2';
        deskEnergyLabel.textContent = fevSecStr + 's 磁吸清仓';
      } else {
        deskProgressLabel.textContent = '封箱 ' + packed + '/' + total;
        if (comboVal >= 2 && fevPct < 18) {
          deskEnergyLabel.textContent = (comboVal >= 3 ? '狂飙 ×' : '连击 ×') + comboVal + ' · 余' + remDeck + '盒';
        } else {
          deskEnergyLabel.textContent = '⚡能量 ' + fevPct + '% · 余' + remDeck + '盒';
        }
      }
    }
    var fillFrac = isFev
      ? Math.max(0, Math.min(1, feverOverdriveTimer / FEVER_OVERDRIVE_DUR))
      : (feverMeter > 2 ? Math.max(0, Math.min(1, feverMeter / 100)) : Math.max(0, Math.min(1, packed / total)));
    var fillScaleStr = fillFrac.toFixed(3);
    if (force || deskSyncCache.progScale !== fillScaleStr) {
      deskSyncCache.progScale = fillScaleStr;
      deskProgressFill.style.transform = 'scaleX(' + fillScaleStr + ')';
    }

    // 2. VIP Reserve Strip
    var resColors = [];
    for (var ri = 0; ri < state.reserve.length; ri++) {
      if (!inFlightIds[state.reserve[ri].id]) {
        resColors.push(state.reserve[ri].color);
      }
    }
    var vipKey = resColors.join(',');
    if (force || deskSyncCache.vipKey !== vipKey) {
      deskSyncCache.vipKey = vipKey;
      if (resColors.length > 0) {
        deskVipStrip.classList.remove('hidden');
        deskVipCount.textContent = 'VIP托盘 ×' + resColors.length;
        var vHtml = '';
        var vLim = Math.min(resColors.length, 6);
        for (var vi = 0; vi < vLim; vi++) {
          vHtml += makeUiScrewHtml(resColors[vi]);
        }
        if (resColors.length > 6) {
          vHtml += '<span class="vip-extra">+' + (resColors.length - 6) + '</span>';
        }
        deskVipScrews.innerHTML = vHtml;
      } else {
        deskVipStrip.classList.add('hidden');
      }
    }

    // 3. Three Color Packing Boxes
    for (var slot = 0; slot < 3; slot++) {
      var entry = deskBoxEls[slot];
      if (!entry || !entry.root) continue;

      if (slot === 2 && state.maxActiveBoxes < 3) {
        var lkKey = 'LOCKED|' + (btnPropOpen3.disabled ? '1' : '0');
        if (force || deskSyncCache.boxes[slot] !== lkKey) {
          deskSyncCache.boxes[slot] = lkKey;
          entry.root.classList.add('is-locked');
          entry.root.classList.remove('is-empty', 'is-rush', 'is-rescue');
          entry.root.removeAttribute('data-color');
          entry.sealed.classList.add('hidden');
          entry.done.classList.add('hidden');
          entry.rushTrack.classList.add('hidden');
          if (deskBoxLockBtn) {
            deskBoxLockBtn.classList.remove('hidden');
            deskBoxLockBtn.disabled = btnPropOpen3.disabled;
          }
        }
        continue;
      }

      if (slot === 2 && deskBoxLockBtn && !deskBoxLockBtn.classList.contains('hidden')) {
        deskBoxLockBtn.classList.add('hidden');
      }

      var pendingSeal = null;
      var coveringGhost = null;
      for (var psi = 0; psi < sealedGhosts.length; psi++) {
        var sgCheck = sealedGhosts[psi];
        if (sgCheck.slotIndex !== slot) continue;
        if (sgCheck.delay > 0) {
          pendingSeal = sgCheck;
          break;
        }
        if (sgCheck.t < sgCheck.dur * 0.78) {
          coveringGhost = sgCheck;
        }
      }

      if (!pendingSeal && coveringGhost) {
        var sealKey = 'SEAL|' + coveringGhost.color;
        if (force || deskSyncCache.boxes[slot] !== sealKey) {
          deskSyncCache.boxes[slot] = sealKey;
          entry.root.classList.remove('is-locked', 'is-empty', 'is-rush', 'is-rescue');
          entry.root.setAttribute('data-color', coveringGhost.color);
          entry.sealed.classList.remove('hidden');
          entry.done.classList.add('hidden');
          entry.rushTrack.classList.add('hidden');
        }
        continue;
      }

      var box = state.activeBoxes[slot];
      var visFilled = 0;
      var socketIds = [];
      if (pendingSeal) {
        box = {
          color: pendingSeal.color,
          filled: Math.min(3, pendingSeal.initialFilled + pendingSeal.landedCount),
          screwIds: pendingSeal.screwIds
        };
        visFilled = box.filled;
        socketIds = pendingSeal.screwIds || [];
      } else if (box) {
        socketIds = box.screwIds || [];
        for (var vf = 0; vf < socketIds.length; vf++) {
          if (!inFlightIds[socketIds[vf]]) visFilled++;
        }
      }

      if (!box) {
        if (force || deskSyncCache.boxes[slot] !== 'DONE') {
          deskSyncCache.boxes[slot] = 'DONE';
          entry.root.classList.remove('is-locked', 'is-rush', 'is-rescue');
          entry.root.classList.add('is-empty');
          entry.root.removeAttribute('data-color');
          entry.sealed.classList.add('hidden');
          entry.done.classList.remove('hidden');
          entry.rushTrack.classList.add('hidden');
        }
        continue;
      }

      var rbCand = boxRescueBadges[slot];
      var activeRescue = (rbCand && rbCand.delay <= 0 && rbCand.color === box.color) ? rbCand : null;
      var rshCand = boxRushTimers[slot];
      var activeRush = (!activeRescue && !pendingSeal && rshCand && rshCand.delay <= 0 && rshCand.color === box.color) ? rshCand : null;
      var rushSec = activeRush ? Math.ceil(activeRush.t) : 0;

      var occMask = '';
      for (var h = 0; h < 3; h++) {
        var hasSc = false;
        if (h < socketIds.length) hasSc = !inFlightIds[socketIds[h]];
        else if (pendingSeal && socketIds.length === 0) hasSc = h < visFilled;
        occMask += hasSc ? '1' : '0';
      }

      var bKey = box.color + '|' + visFilled + '|' + occMask + '|' + (activeRescue ? 'R' : '') + '|' + rushSec;
      if (force || deskSyncCache.boxes[slot] !== bKey) {
        deskSyncCache.boxes[slot] = bKey;
        var colObj = COLORS[box.color] || COLORS.coral;
        entry.root.classList.remove('is-locked', 'is-empty');
        entry.root.classList.toggle('is-rush', !!activeRush);
        entry.root.classList.toggle('is-rescue', !!activeRescue);
        entry.root.setAttribute('data-color', colObj.key);
        entry.sealed.classList.add('hidden');
        entry.done.classList.add('hidden');
        entry.mark.innerHTML = COLOR_MARK_SVG[colObj.mark] || COLOR_MARK_SVG.circle;
        entry.count.textContent = visFilled + '/3';

        if (activeRescue) {
          entry.badge.textContent = 'AI支援';
          entry.badge.classList.remove('hidden');
          entry.rushTrack.classList.add('hidden');
        } else if (activeRush) {
          entry.badge.textContent = '⚡' + rushSec + 's';
          entry.badge.classList.remove('hidden');
          entry.rushTrack.classList.remove('hidden');
        } else {
          entry.badge.classList.add('hidden');
          entry.rushTrack.classList.add('hidden');
        }

        for (var hi = 0; hi < 3; hi++) {
          if (occMask.charAt(hi) === '1') {
            entry.holes[hi].innerHTML = makeUiScrewHtml(colObj.key);
          } else {
            entry.holes[hi].innerHTML = '';
          }
        }
      }

      if (activeRush) {
        var rFracStr = Math.max(0, Math.min(1, activeRush.t / activeRush.max)).toFixed(3);
        if (force || deskSyncCache.rushScale[slot] !== rFracStr) {
          deskSyncCache.rushScale[slot] = rFracStr;
          entry.rushFill.style.transform = 'scaleX(' + rFracStr + ')';
        }
      }
    }

    // 4. Five Buffer Screw Holes Rail
    var used = state.staging.length;
    var effMax = AI.getEffectiveStagingMax(state);
    var inRescue = state.status === 'rescue';
    var danger = used >= Math.max(1, effMax - 1) || inRescue;
    var visStaging = [];
    for (var si = 0; si < state.staging.length; si++) {
      if (!inFlightIds[state.staging[si].id]) {
        visStaging.push(state.staging[si].color);
      }
    }
    var stKey = used + '|' + effMax + '|' + (inRescue ? '1' : '0') + '|' + (danger ? '1' : '0') + '|' + visStaging.join(',');
    if (force || deskSyncCache.stagingKey !== stKey) {
      deskSyncCache.stagingKey = stKey;
      deskStagingRail.classList.toggle('is-danger', danger);
      if (deskStagingCount) {
        var debtNote = effMax < STAGE.STAGING_MAX ? (' · 债锁' + (STAGE.STAGING_MAX - effMax) + '格') : '';
        deskStagingCount.textContent = used + '/' + effMax + (inRescue ? ' 满仓急救!' : (danger ? ' 即将满仓!' : ' 空位充足')) + debtNote;
        deskStagingCount.classList.toggle('is-danger', danger || effMax < STAGE.STAGING_MAX);
      }
      for (var dhi = 0; dhi < 5; dhi++) {
        var hEl = deskHoleEls[dhi];
        if (!hEl) continue;
        var isDebt = dhi >= effMax;
        var isWarn = (!isDebt && danger && dhi === effMax - 1 && used === effMax - 1 && dhi >= visStaging.length);
        hEl.classList.toggle('is-debt', isDebt);
        hEl.classList.toggle('is-warn', isWarn);
        if (isDebt) {
          hEl.innerHTML = '<span class="hole-num">债</span>';
        } else if (dhi < visStaging.length) {
          hEl.innerHTML = makeUiScrewHtml(visStaging[dhi]);
        } else if (isWarn) {
          hEl.innerHTML = '<span class="hole-num">险!</span>';
        } else {
          hEl.innerHTML = '<span class="hole-num">' + (dhi + 1) + '</span>';
        }
      }
    }
  }

  function drawFrame() {
    var v = getStageViewport();
    var uScale = canvas.width / v.w;
    var offY = -v.oy * uScale + (canvas.height - v.h * uScale) * 0.5;
    ctx.setTransform(uScale, 0, 0, uScale, -v.ox * uScale, offY);

    ctx.save();
    if (camera.offsetX !== 0 || camera.offsetY !== 0) {
      // Pixel-snapped axis-aligned trauma shake keeps Skia SIMD blit fast-path (0 rotated full-screen resampling!)
      var snapOx = Math.round(camera.offsetX * renderScale) / renderScale;
      var snapOy = Math.round(camera.offsetY * renderScale) / renderScale;
      ctx.translate(snapOx, snapOy);
    }

    drawWorkbenchBackground();
    if (!desktopWorkbenchMode) {
      drawReserveTray();
      drawTopToolboxes();
      drawStagingStrip();
    }
    drawBoardLayers();
    drawDrillFlashes();
    trails.draw(ctx, prefs.reduceFlash);
    drawFlightAnims();
    particles.draw(ctx);
    floatTexts.draw(ctx);

    ctx.restore();

    if (desktopWorkbenchMode) {
      syncDesktopConsole(false);
    }

    if (feverIntensity > 0.01 && feverGlowCanvas) {
      var fBreath = prefs.reduceFlash ? 0.78 : (0.68 + 0.32 * Math.sin(elapsedSec * 5.34));
      ctx.save();
      ctx.globalAlpha = feverIntensity * fBreath;
      ctx.drawImage(feverGlowCanvas, v.ox, v.oy, v.w, v.h);
      ctx.restore();
    }

    if (flasher.alpha > 0.005) {
      ctx.save();
      ctx.fillStyle = flasher.color;
      ctx.globalAlpha = flasher.alpha;
      ctx.fillRect(v.ox, v.oy, v.w, v.h);
      ctx.restore();
    }
  }

  // ---- Main RAF Loop with Full Visibility & Pagehide Lifecycle ----
  function loop() {
    if (loopPaused) {
      rafId = null;
      return;
    }
    var now = Juice.nowMs();
    var dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
    lastFrameMs = now;

    updateSimulation(dt, now);
    drawFrame();
    rafId = requestAnimationFrame(loop);
  }

  function pauseLoop() {
    loopPaused = true;
    clearInputInteraction();
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (resizeRaf !== null) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = null;
    }
    if (scorePopTimer !== null) {
      clearTimeout(scorePopTimer);
      scorePopTimer = null;
      if (hudScore) hudScore.classList.remove('pop');
    }
    if (coachHideTimer !== null) {
      clearTimeout(coachHideTimer);
      coachHideTimer = null;
    }
  }

  function resumeLoop() {
    if (typeof document !== 'undefined' && document.hidden) return;
    loopPaused = false;
    var now = Juice.nowMs();
    lastFrameMs = now;
    camera.lastTime = now;
    if (rafId === null) {
      rafId = requestAnimationFrame(loop);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      pauseLoop();
    } else {
      resumeLoop();
    }
  });
  window.addEventListener('pagehide', pauseLoop);
  window.addEventListener('pageshow', resumeLoop);
  window.addEventListener('blur', pauseLoop);
  window.addEventListener('focus', resumeLoop);

  // ---- Boot (single clean resize & bake inside loadLevel) ----
  applyPrefsToSystems();
  loadLevel(0, false, 'fresh');
  resumeLoop();
})(typeof window !== 'undefined' ? window : this);

/* 《这束光不走直线》主控引擎：三视口等比缩放、变力臂黄铜刻度环、64px 触控准星、三重后台暂停与断权存储降级 */
(function () {
  'use strict';

  var Optics = window.LightBendsOptics;
  var LevelsMod = window.LightBendsLevels;
  var AudioMod = window.LightBendsAudio;
  var RendererMod = window.LightBendsRenderer;

  var STAGE_W = Optics.STAGE_W; // 360
  var STAGE_H = Optics.STAGE_H; // 450
  var STORAGE_KEY = 'light_bends_save_v1';

  // ==================== 1. localStorage 安全断权降级封装 ====================
  function getSafeStorage() {
    var mem = {};
    var nativeStore = null;
    try {
      var probe = '__lb_probe__';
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
          return (v === null || v === undefined) ? fallback : v;
        } catch (_) {
          return mem[k] !== undefined ? mem[k] : fallback;
        }
      },
      set: function (k, val) {
        mem[k] = String(val);
        if (!nativeStore) return false;
        try {
          nativeStore.setItem(k, String(val));
          return true;
        } catch (_) {
          return false;
        }
      }
    };
  }

  var storage = getSafeStorage();

  var TOTAL_LEVELS = LevelsMod.LEVELS.length;

  function loadProgress() {
    var def = {
      unlockedMax: 1,
      stars: {},       // { "1": 3, ... }
      zeroHaz: {},     // { "1": true, ... }
      masterSeals: {}, // { "1": true, ... } 大师盲测通关鎏金大师印
      masterBlind: false,
      bestChain: 0,
      muted: false
    };
    try {
      var raw = storage.get(STORAGE_KEY, '');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          def.unlockedMax = Math.max(1, Math.min(TOTAL_LEVELS, parsed.unlockedMax || 1));
          def.stars = parsed.stars || {};
          def.zeroHaz = parsed.zeroHaz || {};
          def.masterSeals = parsed.masterSeals || {};
          def.masterBlind = !!parsed.masterBlind;
          def.bestChain = parsed.bestChain || 0;
          def.muted = !!parsed.muted;
        }
      }
    } catch (_) {}
    return def;
  }

  var progress = loadProgress();
  function saveProgress() {
    try {
      storage.set(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  // ==================== 2. DOM 引用 ====================
  var appEl = document.getElementById('app');
  var uiShellEl = document.getElementById('ui-shell');
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var toastEl = document.getElementById('toast-banner');
  var openingCueEl = document.getElementById('opening-cue');

  var btnStart = document.getElementById('btn-start');
  var btnSandbox = document.getElementById('btn-sandbox');
  var btnLevels = document.getElementById('btn-levels');
  var btnJournal = document.getElementById('btn-journal');
  var btnHint = document.getElementById('btn-hint');
  var btnMaster = document.getElementById('btn-master');
  var btnMasterModal = document.getElementById('btn-master-modal');
  var btnMute = document.getElementById('btn-mute');
  var btnPrevItem = document.getElementById('btn-prev-item');
  var btnNextItem = document.getElementById('btn-next-item');
  var btnNormal = document.getElementById('btn-normal');
  var btnReset = document.getElementById('btn-reset');
  var btnRotLeft = document.getElementById('btn-rot-left');
  var btnRotRight = document.getElementById('btn-rot-right');
  var btnWater = document.getElementById('btn-water');

  var missionBarEl = document.getElementById('mission-bar');
  var brassDockEl = document.getElementById('brass-dock');
  var levelTitleEl = document.getElementById('level-title');
  var timeTagEl = document.getElementById('time-tag');
  var wmCaptionEl = document.getElementById('wm-caption');
  var desktopHintsEl = document.getElementById('desktop-hints');
  var starStripEl = document.getElementById('star-strip');
  var missionTextEl = document.getElementById('mission-text');
  var mobTelAngleEl = document.getElementById('mob-tel-angle');
  var mobTelMediumEl = document.getElementById('mob-tel-medium');
  var dockReadoutEl = document.getElementById('dock-readout');
  var ctrlContinuousEl = document.getElementById('ctrl-continuous');
  var vernierTrackEl = document.getElementById('vernier-track');
  var vernierRailEl = document.getElementById('vernier-rail');
  var vernierFillEl = document.getElementById('vernier-fill');
  var vernierThumbEl = document.getElementById('vernier-thumb');
  var vernierMinLblEl = document.getElementById('vernier-min-lbl');
  var vernierMaxLblEl = document.getElementById('vernier-max-lbl');
  var vernierInputEl = document.getElementById('vernier-input');
  var clearAchievedEl = document.getElementById('clear-achieved');
  var clearMasterSealEl = document.getElementById('clear-master-seal');
  var btnPeekLight = document.getElementById('btn-peek-light');
  var btnResumeClear = document.getElementById('btn-resume-clear');

  var telLawEl = document.getElementById('tel-law');
  var telAngleEl = document.getElementById('tel-angle');
  var telMediumEl = document.getElementById('tel-medium');
  var telGoalEl = document.getElementById('tel-goal');

  var titleOverlay = document.getElementById('title-overlay');
  var btnPour = document.getElementById('btn-pour');
  var titleRevealEl = document.getElementById('title-reveal');
  var titleActionsEl = document.getElementById('title-actions');
  var modalLevels = document.getElementById('modal-levels');
  var modalJournal = document.getElementById('modal-journal');
  var modalClear = document.getElementById('modal-clear');
  var modalGrad = document.getElementById('modal-grad');
  var sandboxBar = document.getElementById('sandbox-bar');
  var btnSbDrawer = document.getElementById('btn-sb-drawer');
  var btnSbSource = document.getElementById('btn-sb-source');
  var btnSbUndo = document.getElementById('btn-sb-undo');
  var btnSbPostcard = document.getElementById('btn-sb-postcard');
  var btnSbDel = document.getElementById('btn-sb-del');
  var btnSbBeam = document.getElementById('btn-sb-beam');
  var levelsNaturalistEl = document.getElementById('levels-naturalist');
  var journalNaturalistEl = document.getElementById('journal-naturalist');

  // ==================== 3. 单一定标严格等比视口映射与自适应 DPR 稳帧（零每帧回流） ====================
  var dprCap = 2.0; // 低端机/软渲染连续 20 帧 >36ms 时平滑降档至 1.25
  var slowFrameStreak = 0;
  var lastFrameWallMs = 0;

  var view = {
    left: 0, top: 0, cssW: 390, cssH: 844, dpr: 1,
    scale: 1, offsetX: 0, offsetY: 0,
    safeTop: 150, safeBottom: 185,
    isDesktop: false
  };

  function resizeViewport() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width || window.innerWidth));
    var cssH = Math.max(1, Math.round(rect.height || window.innerHeight));
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    var bufW = Math.max(1, Math.round(cssW * dpr));
    var bufH = Math.max(1, Math.round(cssH * dpr));

    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }

    // 先同步窄屏 2 字时段色签，再量取任务卡高度，立即释放 ~20px 垂直舞台视野
    view.cssW = cssW;
    view.cssH = cssH;
    if (typeof activeLevel !== 'undefined' && activeLevel) {
      syncTimeOfDayUI(activeLevel);
    }

    var isDesktop = cssW >= 960;
    var isMobileLandscape = !isDesktop && cssW > cssH && cssH <= 540;
    var safeLeft = 8;
    var safeRight = 8;
    var safeTop = cssH <= 700 ? 132 : 140;
    var safeBottom = cssH <= 700 ? 176 : 186;
    if (isDesktop) {
      safeRight = Math.round(Math.min(384, Math.max(328, cssW * 0.30))) + 10;
      safeTop = 18;
      safeBottom = 92;
      if (sandboxBar) sandboxBar.style.bottom = '';
      if (openingCueEl) openingCueEl.style.top = '';
      if (toastEl && !toastEl.classList.contains('is-hint')) {
        toastEl.style.top = '';
        toastEl.style.bottom = '';
      }
      if (btnResumeClear) btnResumeClear.style.top = '';
    } else if (isMobileLandscape) {
      safeRight = Math.round(Math.min(356, Math.max(288, cssW * 0.42))) + 8;
      safeTop = 8;
      safeBottom = 8;
      if (sandboxBar) sandboxBar.style.bottom = '';
      if (openingCueEl) openingCueEl.style.top = '';
      if (toastEl && !toastEl.classList.contains('is-hint')) {
        toastEl.style.top = '';
        toastEl.style.bottom = '';
      }
      if (btnResumeClear) btnResumeClear.style.top = '';
    } else {
      // 竖屏按实际任务卡底边与底坞顶边动态留白（仅在 resize/切关触发，零每帧回流）
      if (missionBarEl) {
        var mbRect = missionBarEl.getBoundingClientRect();
        if (mbRect.height > 0) {
          safeTop = Math.max(118, Math.ceil(mbRect.bottom - rect.top) + 6);
        }
      }
      var dockH = safeBottom;
      if (brassDockEl) {
        var dkRect = brassDockEl.getBoundingClientRect();
        if (dkRect.height > 0) {
          dockH = Math.ceil(rect.bottom - dkRect.top);
          safeBottom = Math.max(safeBottom, dockH + 4);
        }
      }
      if (sandboxBar) {
        // 自由窗台抽屉栏始终距底坞金边 >= 8px，根治 375x667 矮屏碰触瑕疵
        var sbBottomPx = dockH + 8;
        sandboxBar.style.bottom = sbBottomPx + 'px';
        if (!sandboxBar.classList.contains('hidden')) {
          // 仅按折叠单行高频条留白，抽屉展开时上浮而不挤压/抖动窗台舞台
          safeBottom = Math.max(safeBottom, sbBottomPx + 46);
        }
      }
      if (openingCueEl) openingCueEl.style.top = (safeTop + 4) + 'px';
      if (toastEl && !toastEl.classList.contains('is-hint')) {
        toastEl.style.top = (safeTop + 4) + 'px';
        toastEl.style.bottom = '';
      }
      if (btnResumeClear) btnResumeClear.style.top = (safeTop + 8) + 'px';
    }

    // 开场舞台留白：桌面与手机横屏走左右双栏，竖屏按 667p/844p 自适应上下安全区
    if (appMode === 'title') {
      if (isDesktop) {
        safeLeft = 16;
        safeRight = Math.round(cssW * 0.40);
        safeTop = 24;
        safeBottom = 28;
      } else if (isMobileLandscape) {
        safeLeft = 8;
        safeRight = Math.round(cssW * 0.43);
        safeTop = 8;
        safeBottom = 8;
      } else {
        safeLeft = 8;
        safeRight = 8;
        safeTop = cssH <= 700 ? 128 : 154;
        safeBottom = cssH <= 700 ? 152 : 168;
      }
    }

    var safeW = Math.max(160, cssW - safeLeft - safeRight);
    var safeH = Math.max(200, cssH - safeTop - safeBottom);
    var scale = Math.min(safeW / STAGE_W, safeH / STAGE_H);

    view.left = rect.left;
    view.top = rect.top;
    view.dpr = dpr;
    view.isDesktop = isDesktop;
    view.safeTop = safeTop;
    view.safeBottom = safeBottom;
    view.scale = scale;
    view.offsetX = safeLeft + (safeW - STAGE_W * scale) * 0.5;
    view.offsetY = safeTop + (safeH - STAGE_H * scale) * 0.5;
    positionPourCue();
    if (toastEl && toastEl.classList.contains('is-hint') && toastEl.classList.contains('show')) {
      positionHintBanner();
    }
    renderer.invalidateBg();
  }

  function clientToLogical(clientX, clientY) {
    return {
      x: (clientX - view.left - view.offsetX) / view.scale,
      y: (clientY - view.top - view.offsetY) / view.scale
    };
  }

  // ==================== 4. 游戏核心状态 ====================
  var audio = AudioMod.createAudioEngine();
  var renderer = RendererMod.createRenderer(Optics);
  var traceResult = Optics.createTraceResult();
  var reboundProbe = Optics.createTraceResult();

  var SOURCE_IDX = -2;
  var appMode = 'title'; // 'title' | 'playing' | 'clearing' | 'clear' | 'sandbox'
  var currentLevelIdx = 0; // 0..11
  var activeLevel = LevelsMod.LEVELS[0];
  var state = {};
  var selectedIdx = 0;
  var showNormal = false;
  var levelClearedOnce = false;
  var levelHadHazard = false;
  var levelBlindValid = false;
  var l1Interacted = false;
  var l1MovedSlot = false;
  var l1Rotated = false;
  var l1EnterElapsed = 0;
  var levelElapsedSec = 0;
  var hintStage = 0;
  var hintUsedThisLevel = false;
  var sandboxDrawerOpen = false;
  var sandboxSourceMode = 'angle'; // 'angle' | 'height'
  var sandboxUndoStack = [];
  var pendingUndoSnapshot = null;
  var lastStepUndoKey = '';
  var lastStepUndoMs = 0;
  var lastCardTouchMs = 0;
  var lastGlareClearState = false;
  var lastChimeHitState = false;
  var lastSandboxChimeMask = 0;
  var lastMusicPrewarm = false;
  var lastMiracleState = { brewster: false, focus: false, tirBroken: false, streamLock: false, spectrum: false };
  var resumeClearAfterJournal = false;
  var continuousStopped = false;
  var modalRenderSkip = 0;

  function isSourceSelected() {
    return !!(activeLevel && activeLevel.isSandbox && selectedIdx === SOURCE_IDX && activeLevel.sources && activeLevel.sources[0]);
  }

  function isMasterBlindActive() {
    return !!(progress.masterBlind && activeLevel && !activeLevel.isSandbox);
  }

  function blurActiveControl() {
    var ae = document.activeElement;
    if (ae && ae !== document.body && typeof ae.blur === 'function') {
      ae.blur();
    }
  }

  var anim = {
    charge: 0,         // 0..1 (需稳态维持 1.2s)
    lastChargeStep: 0, // 玻璃琴 3 阶蓄能音步进 (0..3)
    clearBloom: 0,     // 0..1 (0.55s 通关光影绽放演出)
    scorchProgress: 0, // 0..1 (报纸超 1.5s 触发焦烟警示与回弹)
    hazardMeter: 0,    // 0..1 (通用隐患蓄满后触发 0.9s 三次缓动局部回弹)
    hazardFlash: 0,
    hazardCooldown: 0,
    catAlertTime: 0,   // 橘猫两段式反应计时：0..0.35s 抖耳轻喵 -> >=0.35s 拍下百叶帘
    catWarnPlayed: false,
    hintTimer: 0,      // L1-L12 3.2 秒非剧透柔和虚线光锥倒计时
    hintFocusTimer: 0, // 二阶线索优先器件外环呼吸提示倒计时
    miracleFlash: 0,   // 光学临界奇观 60ms 暖金卡榫高光闪烁
    miracleX: 180,
    miracleY: 225
  };

  // 0.9s 三次缓动柔和局部回弹状态（绝不清空整桌光路）
  var rebound = {
    active: false,
    key: '',
    from: 0,
    to: 0,
    t: 0,
    dur: 0.9
  };

  function cancelRebound() {
    rebound.active = false;
  }

  var uiOverlay = {
    selectedIdx: 0,
    sourceSelected: false,
    showNormal: false,
    masterBlind: false,
    openingCueVisible: false,
    l1SlotPulse: 0,
    l1KnobPulse: 0,
    hintFocusIdx: -1,
    hintShowCones: false,
    introPour: 0,    // 水壶位姿 0 静置 .. 1 倾倒
    introStream: 0,  // 水柱粗细 0..1
    introWater: 1,   // 壶内余水 0..1
    tankLevels: {},  // 正篇玻璃槽平滑水位动画
    peekingClear: false,
    postcardCaption: '',
    postcardStats: '',
    postcardMaster: false,
    dragMode: '',
    detentFlash: 0,
    dragBubble: { active: false, x: 0, y: 0, targetX: 0, targetY: 0, text: '', isTouch: false, isDetent: false }
  };

  function dismissL1Intro() {
    if (activeLevel && activeLevel.id === 1 && !l1Interacted) {
      l1Interacted = true;
      syncOpeningCue();
    }
  }

  function exitPeekClearState(restorePlaying) {
    uiOverlay.peekingClear = false;
    resumeClearAfterJournal = false;
    if (btnResumeClear) {
      btnResumeClear.classList.add('hidden');
      btnResumeClear.textContent = '返回结算卡';
    }
    if (activeLevel && activeLevel.isSandbox && sandboxBar) {
      sandboxBar.classList.remove('hidden');
    }
    if (restorePlaying && (appMode === 'clear' || appMode === 'clearing')) {
      appMode = (activeLevel && activeLevel.isSandbox) ? 'sandbox' : 'playing';
    }
  }

  function triggerMiracleFlash(x, y) {
    anim.miracleFlash = 1.0;
    anim.miracleX = x;
    anim.miracleY = y;
    audio.playMiracleHarmonic();
  }

  var toastTimer = 0;
  var toastKind = '';
  function clearToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = 0;
    }
    toastKind = '';
    if (toastEl) {
      toastEl.classList.remove('show', 'is-warn', 'is-danger', 'is-hint', 'is-bottom');
      toastEl.style.bottom = '';
      if (!view.isDesktop && view.cssW <= 959 && !(view.cssW > view.cssH && view.cssH <= 540)) {
        toastEl.style.top = (view.safeTop + 4) + 'px';
      } else {
        toastEl.style.top = '';
      }
      toastEl.textContent = '';
    }
    syncOpeningCue();
  }

  // 线索羊皮纸浮卡动态避让刻度环与二阶外环提示（L9 及全关竖屏/桌面绝不触碰顶部三棱镜刻度环）
  function positionHintBanner() {
    if (!toastEl || !toastEl.classList.contains('is-hint')) return;
    var dialTopCss = 9999;
    var dialBotCss = -9999;
    var selIt = getSelectedItem();
    if (selIt && activeLevel && !activeLevel.isSandbox) {
      var sp = Optics.getItemPos(selIt, state);
      var rLog = selIt.rotatable ? 68 : 38;
      dialTopCss = Math.min(dialTopCss, view.offsetY + (sp.y - rLog) * view.scale);
      dialBotCss = Math.max(dialBotCss, view.offsetY + (sp.y + rLog) * view.scale);
    }
    if (anim.hintFocusTimer > 0 && uiOverlay.hintFocusIdx >= 0 && activeLevel && activeLevel.items[uiOverlay.hintFocusIdx]) {
      var fIt = activeLevel.items[uiOverlay.hintFocusIdx];
      var fp = Optics.getItemPos(fIt, state);
      var fLog = fIt.rotatable ? 84 : 62;
      dialTopCss = Math.min(dialTopCss, view.offsetY + (fp.y - fLog) * view.scale);
      dialBotCss = Math.max(dialBotCss, view.offsetY + (fp.y + fLog) * view.scale);
    }
    var isMobileLandscape = !view.isDesktop && view.cssW > view.cssH && view.cssH <= 540;
    var hintH = toastEl.offsetHeight || 42;

    if (view.isDesktop) {
      var dTopY = 14;
      var dHitTop = (dTopY + hintH) > (dialTopCss - 10) && dTopY < (dialBotCss + 10);
      if (dHitTop) {
        toastEl.classList.add('is-bottom');
        toastEl.style.top = 'auto';
        toastEl.style.bottom = '96px';
      } else {
        toastEl.classList.remove('is-bottom');
        toastEl.style.bottom = '';
        toastEl.style.top = dTopY + 'px';
      }
      return;
    }

    if (isMobileLandscape) {
      toastEl.classList.remove('is-bottom');
      toastEl.style.bottom = '';
      toastEl.style.top = '10px';
      return;
    }

    // 手机竖屏：优先贴紧任务栏下方；若会触碰选中器件（如 L9 顶部三棱镜）刻度环或二阶外环，则优雅切至底坞上方安全位
    var topY = Math.max(114, view.safeTop - 2);
    var dkTop = view.cssH - view.safeBottom;
    if (brassDockEl) {
      var dr = brassDockEl.getBoundingClientRect();
      if (dr.height > 0) dkTop = dr.top;
    }
    var botTopY = dkTop - 8 - hintH;
    var topOverlaps = (topY + hintH) > (dialTopCss - 10) && topY < (dialBotCss + 10);
    var botOverlaps = (botTopY + hintH) > (dialTopCss - 10) && botTopY < (dialBotCss + 10);

    if (topOverlaps && !botOverlaps) {
      toastEl.classList.add('is-bottom');
      toastEl.style.top = 'auto';
      toastEl.style.bottom = Math.max(92, Math.round(view.cssH - dkTop + 8)) + 'px';
    } else {
      toastEl.classList.remove('is-bottom');
      toastEl.style.bottom = '';
      toastEl.style.top = topY + 'px';
    }
  }

  function showToast(msg, kind, durationMs) {
    if (!toastEl) return;
    toastKind = kind || 'info';
    toastEl.textContent = msg;
    toastEl.classList.remove('is-warn', 'is-danger', 'is-hint', 'is-bottom');
    toastEl.style.bottom = '';
    if (toastKind === 'warn') toastEl.classList.add('is-warn');
    else if (toastKind === 'danger') toastEl.classList.add('is-danger');
    else if (toastKind === 'hint') toastEl.classList.add('is-hint');
    if (toastKind === 'hint') {
      positionHintBanner();
    } else if (!view.isDesktop && view.cssW <= 959 && !(view.cssW > view.cssH && view.cssH <= 540)) {
      toastEl.style.top = (view.safeTop + 4) + 'px';
    } else {
      toastEl.style.top = '';
    }
    toastEl.classList.add('show');
    if (toastKind === 'hint') {
      positionHintBanner();
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = 0;
    }
    var dur = durationMs !== undefined ? durationMs : 2400;
    if (dur > 0) {
      toastTimer = setTimeout(function () {
        clearToast();
      }, dur);
    }
    syncOpeningCue();
  }

  function syncOpeningCue() {
    if (!openingCueEl) return;
    // 第 1 关首 4 秒以零字呼吸金光脉冲牵引上手；4 秒后若仍未触碰再显现极简兜底提示
    var show = appMode === 'playing' &&
      activeLevel && activeLevel.id === 1 &&
      !l1Interacted &&
      l1EnterElapsed >= 4.0 &&
      !showNormal &&
      !hasOpenModal() &&
      !(toastEl && toastEl.classList.contains('show'));
    openingCueEl.classList.toggle('hidden', !show);
    uiOverlay.openingCueVisible = show;
  }

  // ==================== 5. 关卡装载与沙盒操作 ====================
  var LAW_NAMES = [
    '镜面反射 · 两倍角',
    '球形厚透镜焦散',
    '临界角与全内反射',
    '水流连续性光纤',
    '斯涅尔折射虚像',
    '重火石玻璃色散',
    '布鲁斯特角与马吕斯',
    '双镜平行潜望平移',
    '光谱分离与副镜导引',
    '半透分束与光强分流',
    '多介质串联折反切换',
    '六大光学定律联奏'
  ];

  function cloneState(src) {
    var out = {};
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    }
    return out;
  }

  var TIME_SHORT_LABELS = {
    dawn: '晨光',
    noon: '正午',
    afternoon: '午后',
    dusk: '暮色'
  };

  function syncTimeOfDayUI(lv) {
    var tod = (lv && lv.timeOfDay) || 'afternoon';
    var fullLbl = (lv && lv.timeLabel) || '午后蜜阳';
    var narrowPortrait = (view.cssW || window.innerWidth || 390) <= 480;
    var displayLbl = narrowPortrait ? (TIME_SHORT_LABELS[tod] || fullLbl.slice(0, 2)) : fullLbl;
    if (timeTagEl) {
      timeTagEl.textContent = displayLbl;
      timeTagEl.classList.remove('is-dawn', 'is-noon', 'is-afternoon', 'is-dusk');
      timeTagEl.classList.add('is-' + tod);
    }
    if (wmCaptionEl) {
      wmCaptionEl.textContent = fullLbl + ' · 老阁楼博物光学图谱';
    }
  }

  function syncMasterBlindUI() {
    var on = isMasterBlindActive();
    if (appEl) appEl.classList.toggle('mode-master-blind', on);
    uiOverlay.masterBlind = on;
    if (btnMaster) {
      btnMaster.classList.toggle('is-active', !!progress.masterBlind);
      btnMaster.textContent = progress.masterBlind ? '盲测中' : '盲测';
      btnMaster.setAttribute('aria-pressed', progress.masterBlind ? 'true' : 'false');
    }
    if (btnMasterModal) {
      btnMasterModal.classList.toggle('is-active', !!progress.masterBlind);
      btnMasterModal.textContent = progress.masterBlind ? '大师盲测：开' : '大师盲测：关';
      btnMasterModal.setAttribute('aria-pressed', progress.masterBlind ? 'true' : 'false');
    }
  }

  function toggleMasterBlind(fromModal) {
    progress.masterBlind = !progress.masterBlind;
    saveProgress();
    syncMasterBlindUI();
    if (activeLevel && !activeLevel.isSandbox) {
      if (progress.masterBlind) {
        if (state._touched && !levelClearedOnce && appMode === 'playing') {
          loadLevel(currentLevelIdx);
          showToast('大师盲测已开 · 本关重调，通关烙鎏金大师印', 'info', 2600);
          return;
        }
        levelBlindValid = true;
        if (!fromModal) showToast('大师盲测已开 · 隐藏数值读数，凭眼观光路调校', 'info', 2400);
      } else {
        levelBlindValid = false;
        if (!fromModal) showToast('已切回标准光学读数模式', 'info', 1800);
      }
      retraceAndSyncUI();
    }
  }

  // ==================== 5A. 开场「倒水破镜」 ====================
  var intro = { target: 0, phase: 'idle', t: 0, revealed: false };

  function positionPourCue() {
    if (!btnPour || appMode !== 'title') return;
    btnPour.style.left = (view.offsetX + 134 * view.scale) + 'px';
    btnPour.style.top = (view.offsetY + 86 * view.scale) + 'px';
  }

  function enterIntro() {
    appMode = 'title';
    intro.target = 0;
    intro.phase = 'idle';
    intro.t = 0;
    intro.revealed = false;
    uiOverlay.introPour = 0;
    uiOverlay.introStream = 0;
    uiOverlay.introWater = 1;
    uiOverlay.tankLevels = {};
    activeLevel = LevelsMod.createIntroLevel();
    state = cloneState(activeLevel.initialState);
    selectedIdx = -1;
    lastSandboxChimeMask = 0;
    if (btnPour) btnPour.classList.remove('is-gone');
    if (titleRevealEl) {
      titleRevealEl.textContent = '点一下水壶倒水，看镜子怎么变透明';
      titleRevealEl.classList.remove('is-on');
    }
    if (titleActionsEl) {
      titleActionsEl.classList.toggle('is-on', Object.keys(progress.stars).length > 0);
    }
    renderer.invalidateBg();
    resizeViewport();
    retraceAndSyncUI();
  }

  function pourIntro() {
    if (appMode !== 'title') return;
    audio.unlock();
    if (intro.phase !== 'idle') return;
    blurActiveControl();
    if (btnPour) btnPour.classList.add('is-gone');
    intro.target = state.in_water ? 0 : 1;
    intro.phase = intro.target ? 'lift' : 'drain';
    intro.t = 0;
    if (!intro.target) audio.playWaterPour(false);
  }

  function setIntroWater(on) {
    state.in_water = on;
    retraceAndSyncUI();
    if (!on) {
      if (titleRevealEl) {
        titleRevealEl.textContent = '放水后，玻璃斜边又变回镜子了';
        titleRevealEl.classList.remove('is-on');
      }
      return;
    }
    triggerMiracleFlash(156, 204);
    intro.revealed = true;
    if (titleRevealEl) {
      titleRevealEl.textContent = '镜子没动，一倒水就变透明了！';
      titleRevealEl.classList.add('is-on');
    }
    if (titleActionsEl) titleActionsEl.classList.add('is-on');
  }

  function updateIntro(dt) {
    intro.t += dt;
    if (intro.phase === 'lift') {
      uiOverlay.introPour = Math.min(1, intro.t / 0.42);
      if (intro.t >= 0.42) {
        intro.phase = 'pour';
        intro.t = 0;
        audio.playWaterPour(true);
      }
    } else if (intro.phase === 'pour') {
      var u = Math.min(1, intro.t / 1.15);
      state.in_level = u;
      uiOverlay.introWater = 1 - u;
      uiOverlay.introStream = Math.min(1, u * 9, (1 - u) * 7);
      // 水面漫过光与斜边的交点，镜面才失效
      if (u >= 0.5 && !state.in_water) setIntroWater(true);
      if (u >= 1) { intro.phase = 'back'; intro.t = 0; }
    } else if (intro.phase === 'back') {
      uiOverlay.introStream = 0;
      uiOverlay.introPour = Math.max(0, 1 - intro.t / 0.45);
      if (intro.t >= 0.45) intro.phase = 'idle';
    } else if (intro.phase === 'drain') {
      var d = Math.min(1, intro.t / 0.8);
      state.in_level = 1 - d;
      uiOverlay.introWater = d;
      if (d >= 0.5 && state.in_water) setIntroWater(false);
      if (d >= 1) {
        intro.phase = 'idle';
        if (btnPour) btnPour.classList.remove('is-gone');
      }
    }
    traceResult.mainTargetHit = !!state.in_water; // 光穿过玻璃后照亮绿萝
    anim.charge += ((state.in_water ? 1 : 0) - anim.charge) * Math.min(1, dt * 5);
  }

  function loadLevel(idx) {
    currentLevelIdx = Optics.clamp(idx, 0, LevelsMod.LEVELS.length - 1);
    activeLevel = LevelsMod.LEVELS[currentLevelIdx];
    appEl.classList.remove('mode-sandbox');
    if (appMode !== 'title') {
      appMode = 'playing';
    }
    exitPeekClearState(false);
    state = cloneState(activeLevel.initialState);
    selectedIdx = 0;
    levelClearedOnce = false;
    levelHadHazard = false;
    levelBlindValid = !!progress.masterBlind;
    l1Interacted = false;
    l1MovedSlot = false;
    l1Rotated = false;
    l1EnterElapsed = 0;
    levelElapsedSec = 0;
    hintStage = 0;
    hintUsedThisLevel = false;
    lastCardTouchMs = 0;
    lastGlareClearState = false;
    lastChimeHitState = false;
    lastSandboxChimeMask = 0;
    lastMusicPrewarm = false;
    lastMiracleState.brewster = false;
    lastMiracleState.focus = false;
    lastMiracleState.tirBroken = false;
    lastMiracleState.streamLock = false;
    lastMiracleState.spectrum = false;
    anim.charge = 0;
    anim.lastChargeStep = 0;
    anim.clearBloom = 0;
    anim.scorchProgress = 0;
    anim.hazardMeter = 0;
    anim.hazardFlash = 0;
    anim.hazardCooldown = 0;
    anim.catAlertTime = 0;
    anim.catWarnPlayed = false;
    anim.hintTimer = 0;
    anim.hintFocusTimer = 0;
    anim.miracleFlash = 0;
    uiOverlay.detentFlash = 0;
    uiOverlay.hintFocusIdx = -1;
    uiOverlay.hintShowCones = false;
    uiOverlay.tankLevels = {};
    if (activeLevel && activeLevel.items) {
      for (var ti = 0; ti < activeLevel.items.length; ti++) {
        var tk = activeLevel.items[ti];
        if (tk.kind === 'glassTank' && tk.fillKey) {
          uiOverlay.tankLevels[tk.fillKey] = state[tk.fillKey] ? 1 : 0;
        }
      }
    }
    uiOverlay.sourceSelected = false;
    uiOverlay.l1SlotPulse = (appMode === 'playing' && activeLevel.id === 1) ? 1.0 : 0;
    uiOverlay.l1KnobPulse = (appMode === 'playing' && activeLevel.id === 1) ? 1.0 : 0;
    uiOverlay.postcardCaption = '';
    uiOverlay.postcardStats = '';
    uiOverlay.postcardMaster = !!progress.masterSeals[String(activeLevel.id)];
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;

    sandboxBar.classList.add('hidden');
    if (btnHint) {
      btnHint.classList.toggle('hidden', !activeLevel.hint);
      btnHint.classList.remove('is-active', 'is-nudge', 'is-subtle');
    }
    if (btnMaster) {
      btnMaster.classList.remove('hidden');
    }
    if (desktopHintsEl) {
      desktopHintsEl.textContent = '←/→ 调角 · Tab 切件 · 空格 注放水 · N 法线 · R 复位';
    }
    btnLevels.textContent = '关 ' + activeLevel.id + '/' + TOTAL_LEVELS;
    levelTitleEl.textContent = activeLevel.shortTitle + ' · ' + activeLevel.title;
    missionTextEl.textContent = activeLevel.mission;
    telLawEl.textContent = LAW_NAMES[currentLevelIdx] || '几何光学';
    syncMasterBlindUI();
    syncTimeOfDayUI(activeLevel);

    renderer.invalidateBg();
    retraceAndSyncUI();
    resizeViewport();
    syncOpeningCue();
  }

  var sandboxCounter = 10;

  function cloneSandboxList(arr) {
    var res = [];
    for (var i = 0; i < arr.length; i++) {
      var o = {};
      for (var k in arr[i]) {
        if (Object.prototype.hasOwnProperty.call(arr[i], k)) o[k] = arr[i][k];
      }
      res.push(o);
    }
    return res;
  }

  function captureSandboxSnapshot() {
    if (!activeLevel || !activeLevel.isSandbox) return null;
    return {
      sources: cloneSandboxList(activeLevel.sources || []),
      items: cloneSandboxList(activeLevel.items || []),
      state: cloneState(state),
      selectedIdx: selectedIdx,
      sandboxSourceMode: sandboxSourceMode
    };
  }

  function snapshotEquals(a, b) {
    if (!a || !b) return false;
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function pushSandboxUndo(snap) {
    if (!activeLevel || !activeLevel.isSandbox) return;
    var s = snap || captureSandboxSnapshot();
    if (!s) return;
    if (sandboxUndoStack.length > 0 && snapshotEquals(sandboxUndoStack[sandboxUndoStack.length - 1], s)) {
      return;
    }
    sandboxUndoStack.push(s);
    if (sandboxUndoStack.length > 12) {
      sandboxUndoStack.shift();
    }
    syncSandboxBarUI();
  }

  function undoSandboxAction() {
    if (!activeLevel || !activeLevel.isSandbox) return;
    if (!sandboxUndoStack.length) {
      showToast('暂无可撤销步骤', 'info', 1400);
      return;
    }
    var prev = sandboxUndoStack.pop();
    activeLevel.sources = cloneSandboxList(prev.sources);
    activeLevel.items = cloneSandboxList(prev.items);
    state = cloneState(prev.state);
    selectedIdx = prev.selectedIdx;
    if (selectedIdx >= activeLevel.items.length) selectedIdx = activeLevel.items.length - 1;
    sandboxSourceMode = prev.sandboxSourceMode || 'angle';
    audio.playPageFlip();
    renderer.invalidateBg();
    syncSandboxBarUI();
    retraceAndSyncUI();
  }

  function setSandboxDrawerOpen(open) {
    sandboxDrawerOpen = !!open;
    if (sandboxBar) sandboxBar.classList.toggle('is-expanded', sandboxDrawerOpen);
    if (btnSbDrawer) {
      btnSbDrawer.textContent = sandboxDrawerOpen ? '摆件箱 ▾' : '摆件箱 ▴';
      btnSbDrawer.classList.toggle('is-open', sandboxDrawerOpen);
      btnSbDrawer.setAttribute('aria-expanded', sandboxDrawerOpen ? 'true' : 'false');
    }
  }

  function syncSandboxBarUI() {
    if (!activeLevel || !activeLevel.isSandbox) return;
    var presetBtns = document.querySelectorAll('.sb-btn-preset[data-preset]');
    for (var pi = 0; pi < presetBtns.length; pi++) {
      var pk = presetBtns[pi].getAttribute('data-preset');
      presetBtns[pi].classList.toggle('is-active', pk === activeLevel.presetKey);
    }
    if (btnSbBeam) {
      var isMulti = activeLevel.sources && activeLevel.sources[0] && (activeLevel.sources[0].rayCount || 1) > 1;
      btnSbBeam.textContent = isMulti ? '多束' : '单束';
      btnSbBeam.classList.toggle('is-multi', !!isMulti);
    }
    if (btnSbSource) {
      btnSbSource.classList.toggle('is-active', isSourceSelected());
    }
    if (btnSbUndo) {
      btnSbUndo.disabled = sandboxUndoStack.length === 0;
    }
  }

  function enterSandboxPostcard() {
    if (!activeLevel || !activeLevel.isSandbox) return;
    clearCanvasDrag();
    clearVernierDrag();
    stopHoldRepeat();
    clearToast();
    setSandboxDrawerOpen(false);
    var src = activeLevel.sources && activeLevel.sources[0];
    var angStr = src ? ('窗光 ' + src.dirDeg.toFixed(1) + '°') : '自由窗光';
    var chimes = traceResult.sandboxChimeHits || 0;
    uiOverlay.postcardStats = traceResult.opticalEvents + '次折反 · ' + traceResult.mediumCount + '种介质';
    uiOverlay.postcardCaption = angStr + ' · ' + activeLevel.items.length + '件摆件' + (chimes > 0 ? (' · 风铃 ' + chimes + ' 响') : '');
    uiOverlay.postcardMaster = false;
    uiOverlay.peekingClear = true;
    if (sandboxBar) sandboxBar.classList.add('hidden');
    if (btnResumeClear) {
      btnResumeClear.textContent = '退出明信片';
      btnResumeClear.classList.remove('hidden');
    }
    audio.playPageFlip();
  }

  function enterSandbox(presetKey) {
    appMode = 'sandbox';
    appEl.classList.remove('mode-title');
    appEl.classList.add('mode-sandbox');
    titleOverlay.classList.add('hidden');
    hideAllModals();
    exitPeekClearState(false);
    activeLevel = LevelsMod.createSandboxLevel(presetKey || '');
    state = cloneState(activeLevel.initialState);
    selectedIdx = 0;
    sandboxSourceMode = 'angle';
    sandboxUndoStack = [];
    pendingUndoSnapshot = null;
    levelClearedOnce = false;
    levelBlindValid = false;
    l1Interacted = true;
    l1MovedSlot = true;
    l1Rotated = true;
    l1EnterElapsed = 0;
    levelElapsedSec = 0;
    hintStage = 0;
    lastSandboxChimeMask = 0;
    lastMiracleState.brewster = false;
    lastMiracleState.focus = false;
    lastMiracleState.tirBroken = false;
    lastMiracleState.streamLock = false;
    lastMiracleState.spectrum = false;
    anim.charge = 0;
    anim.lastChargeStep = 0;
    anim.clearBloom = 0;
    anim.scorchProgress = 0;
    anim.hazardMeter = 0;
    anim.catAlertTime = 0;
    anim.catWarnPlayed = false;
    anim.hintTimer = 0;
    anim.hintFocusTimer = 0;
    anim.miracleFlash = 0;
    uiOverlay.hintFocusIdx = -1;
    uiOverlay.sourceSelected = false;
    uiOverlay.l1SlotPulse = 0;
    uiOverlay.l1KnobPulse = 0;
    uiOverlay.postcardMaster = false;
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;

    setSandboxDrawerOpen(false);
    sandboxBar.classList.remove('hidden');
    if (btnHint) {
      btnHint.classList.add('hidden');
      btnHint.classList.remove('is-active', 'is-subtle', 'is-nudge');
    }
    if (btnMaster) {
      btnMaster.classList.add('hidden');
    }
    if (desktopHintsEl) {
      desktopHintsEl.textContent = '←/→ 调角 · Tab 切件/窗光 · Z 撤销 · N 法线 · R 复位';
    }
    btnLevels.textContent = '选关';
    levelTitleEl.textContent = activeLevel.title;
    missionTextEl.textContent = activeLevel.mission;
    telLawEl.textContent = '自由组合光学实验';
    syncMasterBlindUI();
    syncTimeOfDayUI(activeLevel);
    syncSandboxBarUI();

    renderer.invalidateBg();
    retraceAndSyncUI();
    resizeViewport();
    syncOpeningCue();
  }

  // 智能防重叠选点：扫描老阁楼窗台网格，最大化到已有器件与光源的最小安全距离
  function findSmartSandboxSpot() {
    var bestX = 180;
    var bestY = 220;
    var bestScore = -1;
    var items = activeLevel.items || [];
    var sources = activeLevel.sources || [];
    for (var cy = 88; cy <= 368; cy += 24) {
      for (var cx = 76; cx <= 296; cx += 24) {
        var minD = 999;
        for (var i = 0; i < items.length; i++) {
          var p = Optics.getItemPos(items[i], state);
          var d = Math.hypot(cx - p.x, cy - p.y);
          if (d < minD) minD = d;
        }
        for (var s = 0; s < sources.length; s++) {
          var ds = Math.hypot(cx - sources[s].x, cy - sources[s].y);
          if (ds < minD) minD = ds;
        }
        // 轻微偏好窗台中央视野区并打破平局
        var centerPenalty = Math.hypot(cx - 186, cy - 224) * 0.04;
        var tieJitter = ((cx * 7 + cy * 13 + sandboxCounter * 19) % 11) * 0.15;
        var score = minD - centerPenalty + tieJitter;
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
          bestY = cy;
        }
      }
    }
    return { x: bestX, y: bestY };
  }

  function addSandboxItem(kind) {
    if (!activeLevel.isSandbox || activeLevel.items.length >= 11) {
      showToast('窗台摆件已满，可先撤除再添新件');
      return;
    }
    pushSandboxUndo();
    sandboxCounter++;
    var id = 'sb_' + sandboxCounter;
    var spot = findSmartSandboxSpot();
    var cx = spot.x;
    var cy = spot.y;
    var item;
    if (kind === 'mirror') {
      item = { id: id, name: '梳妆圆镜', kind: 'mirror', railType: 'free', x: cx, y: cy, angKey: id + '_a', angDefault: 35, halfLen: 34, rotatable: true, movable: true };
      state[id + '_a'] = 35;
    } else if (kind === 'beamSplitter') {
      item = { id: id, name: '半透分束片', kind: 'beamSplitter', railType: 'free', x: cx, y: cy, angKey: id + '_a', angDefault: 45, halfLen: 34, ratio: 0.5, rotatable: true, movable: true };
      state[id + '_a'] = 45;
    } else if (kind === 'glassTank') {
      item = { id: id, name: '玻璃砖水槽', kind: 'glassTank', railType: 'free', x: cx, y: cy, leg: 52, orient: 'down', fillKey: id + '_w', fillDefault: false, rotatable: false, movable: true, toggleWater: true };
      state[id + '_w'] = false;
    } else if (kind === 'waterBall') {
      item = { id: id, name: '透明圆水球', kind: 'waterBall', railType: 'free', x: cx, y: cy, fillKey: id + '_f', fillDefault: true, radius: 34, rotatable: false, movable: true, toggleWater: true };
      state[id + '_f'] = true;
    } else if (kind === 'prism') {
      item = { id: id, name: '重火石三棱镜', kind: 'prism', railType: 'free', x: cx, y: cy, side: 56, angKey: id + '_a', angDefault: 36, rotatable: true, movable: true };
      state[id + '_a'] = 36;
    } else if (kind === 'polarizer') {
      item = { id: id, name: '偏振滤光片', kind: 'polarizer', railType: 'free', x: cx, y: cy, length: 58, segAngleDeg: 90, role: 1, angKey: id + '_a', angDefault: 45, rotatable: true, movable: true };
      state[id + '_a'] = 45;
    } else if (kind === 'chimeTarget') {
      item = { id: id, name: '玻璃风铃', kind: 'chimeTarget', railType: 'free', x: cx, y: cy, r: 18, rotatable: false, movable: true };
    } else {
      item = { id: id, name: '遮光黑卡', kind: 'card', railType: 'free', x: cx, y: cy, height: 24, rotatable: false, movable: true };
    }
    activeLevel.items.push(item);
    selectedIdx = activeLevel.items.length - 1;
    audio.playWoodTap();
    retraceAndSyncUI();
  }

  function toggleSandboxBeamMode() {
    if (!activeLevel || !activeLevel.isSandbox || !activeLevel.sources || !activeLevel.sources[0]) return;
    pushSandboxUndo();
    var src = activeLevel.sources[0];
    var toMulti = (src.rayCount || 1) <= 1;
    src.rayCount = toMulti ? 9 : 1;
    src.spacing = toMulti ? 4.2 : 0;
    audio.playWoodTap();
    syncSandboxBarUI();
    renderer.invalidateBg();
    retraceAndSyncUI();
  }

  function removeSelectedSandboxItem() {
    if (!activeLevel.isSandbox) return;
    if (isSourceSelected()) {
      showToast('窗棂光源不可撤除，可选中光学摆件再撤', 'info', 1800);
      return;
    }
    if (activeLevel.items.length <= 1) return;
    pushSandboxUndo();
    activeLevel.items.splice(selectedIdx, 1);
    selectedIdx = Math.max(0, selectedIdx - 1);
    audio.playWoodTap();
    syncSandboxBarUI();
    retraceAndSyncUI();
  }

  // ==================== 6. 追踪求解与黄铜控制坞同步 ====================
  function retraceAndSyncUI() {
    if (activeLevel && activeLevel.id === 1) {
      var angMoved = state.m1_ang !== undefined && Math.abs(state.m1_ang - activeLevel.initialState.m1_ang) >= 0.3;
      var posMoved = state.m1_t !== undefined && Math.abs(state.m1_t - activeLevel.initialState.m1_t) >= 0.04;
      if (posMoved) l1MovedSlot = true;
      if (angMoved) l1Rotated = true;
      if (!l1Interacted && (angMoved || posMoved)) {
        dismissL1Intro();
      }
    }
    Optics.traceScene(activeLevel, state, traceResult);
    // 自由窗台可放置多枚玻璃风铃受光清音反馈
    if (activeLevel && activeLevel.isSandbox) {
      var curMask = traceResult.sandboxChimeMask || 0;
      var newlyLit = curMask & (~lastSandboxChimeMask);
      if (newlyLit) {
        for (var ci = 0; ci < 16; ci++) {
          if (newlyLit & (1 << ci)) {
            audio.playGlassChime(0.94 + (ci % 4) * 0.11);
            break;
          }
        }
      }
      lastSandboxChimeMask = curMask;
    }
    uiOverlay.selectedIdx = selectedIdx;
    uiOverlay.sourceSelected = isSourceSelected();
    uiOverlay.showNormal = showNormal;
    uiOverlay.masterBlind = isMasterBlindActive();
    syncSandboxBarUI();
    syncDockUI();
    syncTelemetryUI();
    syncOpeningCue();
  }

  function getSelectedItem() {
    if (selectedIdx < 0) return null;
    return activeLevel.items[selectedIdx] || null;
  }

  var DOCK_SHORT_NAMES = {
    '高窗反光镜': '反光镜',
    '高窗圆镜': '高窗镜',
    '中左圆镜': '圆镜',
    '窗边圆镜': '圆镜',
    '上左圆镜': '圆镜',
    '上左主镜': '主镜',
    '上梁圆镜': '上梁镜',
    '桌底圆镜': '桌底镜',
    '折色副镜': '副镜',
    '半透分束片': '分束片',
    '桌角圆镜': '桌角镜',
    '右墙折光镜': '右墙镜',
    '矿泉水瓶': '水瓶',
    '遮光黑卡': '黑卡',
    '透明圆水球': '圆水球',
    '上层玻璃砖槽': '上砖槽',
    '下层玻璃砖槽': '下砖槽',
    '上层玻璃水槽': '玻璃槽',
    '玻璃砖水槽': '玻璃槽',
    '鱼缸换水栓': '换水栓',
    '重火石三棱镜': '三棱镜',
    '偏振墨镜片': '墨镜片',
    '调光检偏片': '检偏片',
    '偏振滤光片': '偏振片',
    '玻璃风铃': '风铃'
  };

  function setStepBtnLabel(btn, mainTxt, subTxt) {
    if (!btn) return;
    var mainEl = btn.querySelector('.step-main');
    var subEl = btn.querySelector('.step-sub');
    if (mainEl) mainEl.textContent = mainTxt;
    else btn.textContent = mainTxt;
    if (subEl) subEl.textContent = subTxt || '';
  }

  function getItemRangeInfo(item) {
    if (!item) return null;
    if (item.rotatable) {
      var val = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
      var minV = item.minAng !== undefined ? item.minAng : (item.kind === 'polarizer' ? 0 : -180);
      var maxV = item.maxAng !== undefined ? item.maxAng : 180;
      var disp = item.kind === 'polarizer' ? Optics.normDeg(val) % 180 : val;
      return {
        mode: 'angle',
        val: disp,
        min: minV,
        max: maxV,
        step: 0.2,
        wrap: item.kind === 'polarizer' || (item.minAng === undefined && item.maxAng === undefined),
        minLbl: Math.round(minV) + '°',
        maxLbl: Math.round(maxV) + '°',
        ariaLabel: item.kind === 'polarizer' ? '精密透光轴角度滑尺' : '精密黄铜角度微调尺',
        valueText: disp.toFixed(1) + '°',
        leftTxt: '左转',
        rightTxt: '右转',
        label: (item.kind === 'polarizer' ? '轴 ' : '') + disp.toFixed(1) + '°'
      };
    }
    if (item.pressureControl) {
      var v0 = state[item.v0Key] !== undefined ? state[item.v0Key] : item.v0Default;
      var pct = Math.round(((v0 - item.v0Min) / (item.v0Max - item.v0Min)) * 100);
      return {
        mode: 'pressure',
        val: v0,
        min: item.v0Min,
        max: item.v0Max,
        step: 0.5,
        wrap: false,
        minLbl: '0%',
        maxLbl: '100%',
        ariaLabel: '水压精密滑尺',
        valueText: '水压 ' + pct + '%',
        leftTxt: '减压',
        rightTxt: '增压',
        label: '水压 ' + pct + '%'
      };
    }
    if (item.railType === 'horiz') {
      var x = state[item.xKey] !== undefined ? state[item.xKey] : item.xDefault;
      var pctX = Math.round(((x - item.minX) / (item.maxX - item.minX)) * 100);
      return {
        mode: 'horiz',
        val: x,
        min: item.minX,
        max: item.maxX,
        step: 0.5,
        wrap: false,
        minLbl: '0%',
        maxLbl: '100%',
        ariaLabel: '木槽滑位尺',
        valueText: '槽位 ' + pctX + '%',
        leftTxt: '左移',
        rightTxt: '右移',
        label: '槽位 ' + pctX + '%'
      };
    }
    if (item.railType === 'vert') {
      var y = state[item.yKey] !== undefined ? state[item.yKey] : item.yDefault;
      var pctY = Math.round(((y - item.minY) / (item.maxY - item.minY)) * 100);
      return {
        mode: 'vert',
        val: y,
        min: item.minY,
        max: item.maxY,
        step: 0.5,
        wrap: false,
        minLbl: '0%',
        maxLbl: '100%',
        ariaLabel: '黑卡高度滑尺',
        valueText: '高度 ' + pctY + '%',
        leftTxt: '上移',
        rightTxt: '下移',
        label: '高度 ' + pctY + '%'
      };
    }
    return null;
  }

  function getSourceRangeInfo() {
    if (!isSourceSelected()) return null;
    var src = activeLevel.sources[0];
    if (sandboxSourceMode === 'height') {
      var pctH = Math.round(((src.y - 44) / (340 - 44)) * 100);
      return {
        mode: 'source_height',
        val: src.y,
        min: 44,
        max: 340,
        step: 1,
        wrap: false,
        minLbl: '高',
        maxLbl: '低',
        ariaLabel: '窗棂光源高度滑尺',
        valueText: '高度 ' + pctH + '%',
        leftTxt: '上移',
        rightTxt: '下移',
        label: '高度 ' + pctH + '%'
      };
    }
    return {
      mode: 'source_angle',
      val: src.dirDeg,
      min: -15,
      max: 55,
      step: 0.2,
      wrap: false,
      minLbl: '-15°',
      maxLbl: '55°',
      ariaLabel: '窗棂入射阳光角度微调尺',
      valueText: '倾角 ' + src.dirDeg.toFixed(1) + '°',
      leftTxt: '左转',
      rightTxt: '右转',
      label: '倾角 ' + src.dirDeg.toFixed(1) + '°'
    };
  }

  function syncVernierSlider(info) {
    var blind = isMasterBlindActive();
    var norm = Optics.clamp((info.val - info.min) / Math.max(1e-5, info.max - info.min), 0, 1);
    vernierFillEl.style.width = 'calc(7px + (100% - 14px) * ' + norm.toFixed(4) + ')';
    vernierThumbEl.style.left = 'calc(7px + (100% - 14px) * ' + norm.toFixed(4) + ')';
    if (vernierMinLblEl) vernierMinLblEl.textContent = blind ? '—' : info.minLbl;
    if (vernierMaxLblEl) vernierMaxLblEl.textContent = blind ? '—' : info.maxLbl;
    if (vernierInputEl) {
      var valFixed = String(Math.round(info.val * 100) / 100);
      vernierInputEl.min = String(info.min);
      vernierInputEl.max = String(info.max);
      vernierInputEl.step = String(info.step || 0.25);
      vernierInputEl.value = valFixed;
      vernierInputEl.setAttribute('aria-label', info.ariaLabel || '精密黄铜微调尺');
      vernierInputEl.setAttribute('aria-valuemin', String(info.min));
      vernierInputEl.setAttribute('aria-valuemax', String(info.max));
      vernierInputEl.setAttribute('aria-valuenow', valFixed);
      vernierInputEl.setAttribute('aria-valuetext', blind ? '大师盲调' : (info.valueText || valFixed));
    }
    btnRotLeft.classList.toggle('is-limit', !info.wrap && info.val <= info.min + 1e-4);
    btnRotRight.classList.toggle('is-limit', !info.wrap && info.val >= info.max - 1e-4);
  }

  function syncDockUI() {
    var blind = isMasterBlindActive();

    // 自由窗台选中「窗棂光源」：0.2° 精密黄铜游标尺调角 + 一键「调高/调角」切高度滑尺
    if (isSourceSelected()) {
      var sInfo = getSourceRangeInfo();
      dockReadoutEl.textContent = '窗棂光源 · ' + sInfo.label;
      ctrlContinuousEl.classList.remove('hidden');
      btnWater.classList.remove('hidden');
      btnWater.classList.add('is-compact');
      btnWater.style.flex = '';
      btnWater.textContent = sandboxSourceMode === 'height' ? '调角' : '调高';
      btnWater.setAttribute('aria-pressed', sandboxSourceMode === 'height' ? 'true' : 'false');
      btnWater.classList.toggle('is-filled', sandboxSourceMode === 'height');
      var sSub = sInfo.mode === 'source_angle' ? '0.2°' : '';
      setStepBtnLabel(btnRotLeft, sInfo.leftTxt, sSub);
      setStepBtnLabel(btnRotRight, sInfo.rightTxt, sSub);
      syncVernierSlider(sInfo);
      btnNormal.classList.toggle('is-active', showNormal);
      starStripEl.textContent = '自由实验';
      return;
    }

    var item = getSelectedItem();
    if (!item) return;

    var idxTag = activeLevel.items.length > 1 ? ((selectedIdx + 1) + '/' + activeLevel.items.length + ' ') : '';
    var dockName = DOCK_SHORT_NAMES[item.name] || item.name;
    var info = getItemRangeInfo(item);

    if (item.toggleWater && !info) {
      // 纯注放水器件（玻璃砖水槽、鱼缸水阀）：选中后以底部独立大按钮切换注水/放水
      var filled = !!state[item.fillKey];
      var emptyTag = item.kind === 'valve' ? '空缸' : '空腔';
      dockReadoutEl.textContent = idxTag + dockName + ' · ' + (filled ? '已注水' : emptyTag);
      ctrlContinuousEl.classList.add('hidden');
      btnWater.classList.remove('hidden', 'is-compact');
      btnWater.style.flex = '';
      btnWater.textContent = filled ? '已注水 · 点击放水' : (emptyTag + ' · 点击注水');
      btnWater.setAttribute('aria-pressed', filled ? 'true' : 'false');
      btnWater.classList.toggle('is-filled', filled);
    } else if (item.toggleWater && info) {
      // 圆水球：同时支持水平滑轨与注放水对比
      var bFilled = state[item.fillKey] !== false;
      var pctBall = Math.round(((info.val - info.min) / Math.max(1e-5, info.max - info.min)) * 100);
      dockReadoutEl.textContent = blind
        ? (idxTag + dockName + ' · ' + (bFilled ? '满水' : '空球') + '盲调')
        : (idxTag + dockName + '·' + (bFilled ? '满水' : '空球') + ' ' + pctBall + '%');
      ctrlContinuousEl.classList.remove('hidden');
      btnWater.classList.remove('hidden');
      btnWater.classList.add('is-compact');
      btnWater.style.flex = '';
      btnWater.textContent = bFilled ? '放水' : '注水';
      btnWater.setAttribute('aria-pressed', bFilled ? 'true' : 'false');
      btnWater.classList.toggle('is-filled', bFilled);
      setStepBtnLabel(btnRotLeft, info.leftTxt, '');
      setStepBtnLabel(btnRotRight, info.rightTxt, '');
      syncVernierSlider(info);
    } else if (info) {
      dockReadoutEl.textContent = blind
        ? (idxTag + dockName + ' · 大师盲调')
        : (idxTag + dockName + ' · ' + info.label);
      ctrlContinuousEl.classList.remove('hidden');
      btnWater.classList.add('hidden');
      btnWater.classList.remove('is-compact');
      btnWater.style.flex = '';
      var subStep = (!blind && info.mode === 'angle') ? '0.2°' : '';
      setStepBtnLabel(btnRotLeft, info.leftTxt, subStep);
      setStepBtnLabel(btnRotRight, info.rightTxt, subStep);
      syncVernierSlider(info);
    } else if (item.toggleWater && item.railType === 'free') {
      // 自由窗台可移动玻璃砖槽：可自由拖动且底栏提供一键注放水
      var fFilled = !!state[item.fillKey];
      dockReadoutEl.textContent = idxTag + dockName + ' · ' + (fFilled ? '已注水' : '空腔');
      ctrlContinuousEl.classList.add('hidden');
      btnWater.classList.remove('hidden', 'is-compact');
      btnWater.style.flex = '';
      btnWater.textContent = fFilled ? '已注水 · 点击放水' : '空腔 · 点击注水';
      btnWater.setAttribute('aria-pressed', fFilled ? 'true' : 'false');
      btnWater.classList.toggle('is-filled', fFilled);
    } else {
      dockReadoutEl.textContent = idxTag + dockName + ' · 窗台拖动';
      ctrlContinuousEl.classList.add('hidden');
      btnWater.classList.add('hidden');
      btnWater.classList.remove('is-compact');
      btnWater.style.flex = '';
    }

    btnNormal.classList.toggle('is-active', showNormal);

    // 实时更新三星徽标条：开局未过关保持 ☆ ☆ ☆，仅达标蓄能预览或已通关时点亮
    if (activeLevel.isSandbox) {
      starStripEl.textContent = '自由实验';
    } else if (traceResult.mainTargetHit && !traceResult.hazardType) {
      var s1 = '★';
      var s2 = !levelHadHazard ? '★' : '☆';
      var s3 = traceResult.chimeHit ? '★' : '☆';
      starStripEl.textContent = s1 + ' ' + s2 + ' ' + s3;
    } else {
      var saved = progress.stars[String(activeLevel.id)] || 0;
      starStripEl.textContent = (saved >= 1 ? '★' : '☆') + ' ' + (saved >= 2 ? '★' : '☆') + ' ' + (saved >= 3 ? '★' : '☆');
    }
  }

  function syncTelemetryUI() {
    if (isMasterBlindActive()) {
      telAngleEl.classList.remove('is-brewster');
      telAngleEl.textContent = '大师盲测 · 数值已隐';
      telMediumEl.textContent = '凭眼观光路 · 感棘轮阻尼';
      telGoalEl.textContent = levelClearedOnce
        ? '实验已达成'
        : (traceResult.mainTargetHit ? '目标正在蓄能' : '纯视觉调光中');
      if (mobTelAngleEl) {
        mobTelAngleEl.textContent = '大师盲测 · 数值已隐';
        mobTelAngleEl.classList.remove('is-brewster');
      }
      if (mobTelMediumEl) {
        mobTelMediumEl.textContent = '凭眼观光路调校';
      }
      return;
    }

    var tel = traceResult.telemetry;
    var mode = activeLevel.evalMode;
    var isBrewster = mode === 'l7_polar' && !!tel.isBrewster && Math.abs((tel.brewsterIncDeg || 0) - 53.13) <= 1.5;
    telAngleEl.classList.toggle('is-brewster', isBrewster);

    if (mode === 'l2_ball') {
      var focusClamped = Optics.clamp(tel.focusCount, 0, 13);
      if (!tel.mirrorHit) {
        telAngleEl.textContent = '尚无光入射 · 0/13 道';
      } else if (!tel.ballHit) {
        telAngleEl.textContent = '水球尚无光入射 · 0/13 道';
      } else {
        telAngleEl.textContent = '汇聚光线 ' + focusClamped + '/13 道';
      }
      telMediumEl.textContent = (state.ball_filled !== false ? '清水 · 折射率 1.33' : '空气 · 折射率 1.00');
      telGoalEl.textContent = traceResult.mainTargetHit ? '铜翅风车加速中' : '需汇聚十道以上';
    } else if (mode === 'l3_tir') {
      var sel3 = getSelectedItem();
      if (!tel.tankHypHit) {
        telAngleEl.textContent = '尚无光入射';
        if (sel3 && sel3.kind === 'glassTank') {
          var selFilled3 = !!state[sel3.fillKey];
          telMediumEl.textContent = selFilled3 ? '清水 1.33 · 临界角 61.3°' : '空气 1.00 · 临界角 41.1°';
        } else {
          telMediumEl.textContent = (state.tankA_water || state.tankB_water)
            ? ('上' + (state.tankA_water ? '满' : '空') + '/下' + (state.tankB_water ? '满' : '空') + ' · 临界角 ' + (state.tankA_water ? '61.3°' : '41.1°'))
            : '空气 1.00 · 临界角 41.1°';
        }
      } else {
        telAngleEl.textContent = '斜边入射 ' + tel.tankIncDeg.toFixed(1) + '° · ' + (tel.tankEventKind === 3 ? '全反' : ('折射 ' + tel.tankRefDeg.toFixed(1) + '°'));
        telMediumEl.textContent = (tel.tankCritDeg > 50 ? '清水 1.33' : '空气 1.00') + ' · 临界角 ' + tel.tankCritDeg.toFixed(1) + '°';
      }
      telGoalEl.textContent = traceResult.mainTargetHit ? '八音盒正在蓄能' : '引光点亮水晶八音盒';
    } else if (mode === 'l4_stream') {
      if (!tel.bottleHit) {
        telAngleEl.textContent = '水柱尚无光入射';
      } else if (tel.streamBounces === 0 && !traceResult.streamLeaked) {
        telAngleEl.textContent = '已入水柱 · 未触壁';
      } else {
        telAngleEl.textContent = '全反 ' + tel.streamBounces + ' 次 · 最小角 ' + tel.streamMinInc.toFixed(1) + '°';
      }
      telMediumEl.textContent = '水对空气临界角 48.6°';
      telGoalEl.textContent = traceResult.streamLeaked ? '曲率过急发生漏光' : (traceResult.mainTargetHit ? '锁光稳落苔藓瓶' : '调节水压滑尺');
    } else if (mode === 'l5_fish') {
      var tankFilled5 = state.tank_filled !== false;
      if (!tankFilled5) {
        telAngleEl.textContent = tel.mirrorHit ? ('空气直穿 · 镜入射 ' + tel.incDeg.toFixed(1) + '°') : '尚无光入射';
        telMediumEl.textContent = '空气 · 折射率 1.00';
      } else if (!tel.waterSurfaceHit) {
        telAngleEl.textContent = '水面尚无光入射';
        telMediumEl.textContent = '清水 · 折射率 1.33';
      } else {
        telAngleEl.textContent = '水面入射 ' + tel.waterIncDeg.toFixed(1) + '° · 折射 ' + tel.waterRefDeg.toFixed(1) + '°';
        telMediumEl.textContent = '清水 · 折射率 1.33';
      }
      telGoalEl.textContent = traceResult.mainTargetHit ? '真钥匙正在蓄能' : '顺虚像照真钥匙，避开河豚';
    } else if (mode === 'l6_prism' || mode === 'l9_rainbow') {
      if (!tel.prismHit) {
        telAngleEl.textContent = '棱镜尚无光入射';
      } else {
        telAngleEl.textContent = '棱镜倾角 ' + (state.p_rot || 0).toFixed(1) + '° · 入射 ' + tel.prismIncDeg.toFixed(1) + '°';
      }
      telMediumEl.textContent = '重火石 1.72 至 1.76';
      telGoalEl.textContent = traceResult.badBoxHit
        ? '绿/蓝光入箱 · 谨防过曝'
        : ((traceResult.redBoxHit ? '红光入箱' : '待引红光') + ' · ' + (traceResult.algaeBlueHit ? '蓝光照藻' : '待引蓝光'));
    } else if (mode === 'l7_polar') {
      if (!tel.waterSurfaceHit) {
        telAngleEl.textContent = '水面尚无光入射';
        telMediumEl.textContent = '眩光未入画卷';
        telGoalEl.textContent = '幽兰尚无光入射';
      } else {
        telAngleEl.textContent = isBrewster
          ? ('布鲁斯特角 ' + tel.waterIncDeg.toFixed(1) + '°')
          : ('水面入射 ' + tel.waterIncDeg.toFixed(1) + '° · 折射 ' + tel.waterRefDeg.toFixed(1) + '°');
        telMediumEl.textContent = traceResult.glareHitPainting ? ('眩光残留 ' + tel.glarePct.toFixed(1) + '%') : '眩光未入画卷';
        telGoalEl.textContent = traceResult.orchidHit ? ('幽兰透光 ' + Math.round(tel.orchidPct) + '%') : '幽兰尚无光入射';
      }
    } else if (mode === 'l8_periscope') {
      var a1 = (state.m1_ang || 0).toFixed(1);
      var a2 = (state.m2_ang || 0).toFixed(1);
      telAngleEl.textContent = '上镜 ' + a1 + '° · 底镜 ' + a2 + '°';
      telMediumEl.textContent = Math.abs((state.m1_ang || 0) - (state.m2_ang || 0)) <= 1.5 ? '双镜平行 · 出射平直' : '双镜夹角 ' + Math.abs((state.m1_ang || 0) - (state.m2_ang || 0)).toFixed(1) + '°';
      telGoalEl.textContent = traceResult.mainTargetHit ? '绿萝沐浴斜阳中' : '绕过双层木梁接力';
    } else if (mode === 'l10_split') {
      telAngleEl.textContent = '风车 ' + Optics.clamp(tel.focusCount, 0, 11) + '/11 · 绿萝 ' + Optics.clamp(tel.pothosCount, 0, 11) + '/11';
      telMediumEl.textContent = '分束 50% · ' + (state.ball_filled !== false ? '满水' : '空球');
      telGoalEl.textContent = traceResult.mainTargetHit ? '双路稳态齐明' : ('已点亮 ' + traceResult.mainTargetCount + '/2 处目标');
    } else if (mode === 'l11_dual_water') {
      if (tel.waterSurfaceHit && state.fish_filled !== false) {
        telAngleEl.textContent = '鱼缸入射 ' + tel.waterIncDeg.toFixed(1) + '° · 折射 ' + tel.waterRefDeg.toFixed(1) + '°';
      } else if (tel.tankHypHit) {
        telAngleEl.textContent = '玻璃斜边 ' + tel.tankIncDeg.toFixed(1) + '° · ' + (tel.tankEventKind === 3 ? '全反' : '透射');
      } else {
        telAngleEl.textContent = '调高窗镜引光入槽';
      }
      telMediumEl.textContent = '水槽' + (state.tankA_water ? '满水' : '空腔') + ' · 鱼缸' + (state.fish_filled !== false ? '满水' : '空缸');
      telGoalEl.textContent = traceResult.mainTargetHit ? '水晶八音盒蓄能中' : '串联折反点亮八音盒';
    } else if (mode === 'l12_finale' || mode === 'l8_finale') {
      var litCount = Optics.clamp(traceResult.mainTargetCount, 0, 4);
      telAngleEl.textContent = '已点亮 ' + litCount + '/4 件珍藏';
      telMediumEl.textContent = traceResult.orchidHit ? ('幽兰透光 ' + Math.round(tel.orchidPct) + '%') : '幽兰尚无光入射';
      telGoalEl.textContent = traceResult.mainTargetHit ? '四路稳态齐明' : '协调上下双光路';
    } else {
      if (!tel.anyOpticalHit) {
        telAngleEl.textContent = '尚无光入射';
        telMediumEl.textContent = '空气 · 折射率 1.00';
      } else {
        var evLbl = tel.eventKind === 2 ? '折射 ' : (tel.eventKind === 3 ? '全反 ' : '反射 ');
        telAngleEl.textContent = '入射 ' + tel.incDeg.toFixed(1) + '° · ' + evLbl + tel.refDeg.toFixed(1) + '°';
        telMediumEl.textContent = '折射率 ' + tel.mediumN.toFixed(2);
      }
      telGoalEl.textContent = traceResult.mainTargetHit ? '目标正在蓄能' : '调整窗台器件';
    }

    if (levelClearedOnce && !activeLevel.isSandbox) {
      telGoalEl.textContent = '实验已达成';
    }
    // 同步移动端实时光学读数条
    if (mobTelAngleEl) {
      mobTelAngleEl.textContent = telAngleEl.textContent;
      mobTelAngleEl.classList.toggle('is-brewster', isBrewster);
    }
    if (mobTelMediumEl) {
      mobTelMediumEl.textContent = telMediumEl.textContent;
    }
  }

  // ==================== 7. 瑞士表级 0.2° 精密参数步进调整 ====================
  function maybePushStepUndo(tagKey) {
    if (!activeLevel || !activeLevel.isSandbox) return;
    var nowMs = performance.now();
    if (tagKey !== lastStepUndoKey || nowMs - lastStepUndoMs > 520) {
      pushSandboxUndo();
    }
    lastStepUndoKey = tagKey;
    lastStepUndoMs = nowMs;
  }

  function adjustSelected(deltaSign, fine, stepMult) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    if (uiOverlay.peekingClear) return;
    var mult = stepMult || 1.0;

    // 自由窗台选中「窗棂光源」时支持 0.2° 精调入射阳光角与高度
    if (isSourceSelected()) {
      var src = activeLevel.sources[0];
      maybePushStepUndo('src_' + sandboxSourceMode);
      if (sandboxSourceMode === 'height') {
        var stepH = (fine ? 2.0 : 5.0) * mult;
        src.y = Math.round(Optics.clamp(src.y + deltaSign * stepH, 44, 340) * 10) / 10;
      } else {
        var stepA = (fine ? 0.2 : 0.6) * mult;
        src.dirDeg = Math.round(Optics.clamp(src.dirDeg + deltaSign * stepA, -15, 55) * 100) / 100;
      }
      audio.playBrassClick(!!fine);
      retraceAndSyncUI();
      return;
    }

    var item = getSelectedItem();
    if (!item) return;
    dismissL1Intro();
    cancelRebound();
    state._touched = true;
    if (item.kind === 'card') lastCardTouchMs = performance.now();
    maybePushStepUndo('item_' + item.id);
    if (item.rotatable) {
      var step = (fine ? 0.2 : 0.6) * mult;
      var next = (state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault) + deltaSign * step;
      if (item.kind === 'polarizer') {
        next = Optics.normDeg(next) % 180;
        audio.notifyPolarizerTouch();
      } else if (item.minAng !== undefined && item.maxAng !== undefined) {
        next = Optics.clamp(next, item.minAng, item.maxAng);
      } else {
        if (next > 180) next -= 360;
        if (next < -180) next += 360;
      }
      state[item.angKey] = Math.round(next * 100) / 100;
      audio.playBrassClick(!!fine);
    } else if (item.pressureControl) {
      var stepV = (fine ? 0.8 : 2.5) * mult;
      state[item.v0Key] = Optics.clamp((state[item.v0Key] || item.v0Default) + deltaSign * stepV, item.v0Min, item.v0Max);
      audio.playBrassClick(!!fine);
    } else if (item.railType === 'horiz') {
      var stepX = (fine ? 1.2 : 3.5) * mult;
      state[item.xKey] = Optics.clamp((state[item.xKey] || item.xDefault) + deltaSign * stepX, item.minX, item.maxX);
      audio.playBrassClick(!!fine);
    } else if (item.railType === 'vert') {
      var stepY = (fine ? 0.8 : 2.5) * mult;
      state[item.yKey] = Optics.clamp((state[item.yKey] || item.yDefault) + deltaSign * stepY, item.minY, item.maxY);
      audio.playBrassClick(!!fine);
    }
    retraceAndSyncUI();
  }

  function toggleSelectedWater(allowFallback) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    if (uiOverlay.peekingClear) return;
    // 自由窗台选中窗棂光源时，复用紧凑按键切换「调角 / 调高」
    if (isSourceSelected() && !allowFallback) {
      sandboxSourceMode = sandboxSourceMode === 'height' ? 'angle' : 'height';
      audio.playWoodTap();
      syncDockUI();
      return;
    }
    var item = getSelectedItem();
    if ((!item || !item.toggleWater) && allowFallback) {
      // 空格自动兜底查找本关水阀件（tank / valve / waterBall / bottle）
      var foundWater = -1;
      var foundBottle = -1;
      for (var i = 0; i < activeLevel.items.length; i++) {
        var cand = activeLevel.items[i];
        if (cand.toggleWater && foundWater < 0) foundWater = i;
        if (cand.pressureControl && foundBottle < 0) foundBottle = i;
      }
      if (foundWater >= 0) {
        selectedIdx = foundWater;
        item = activeLevel.items[foundWater];
      } else if (foundBottle >= 0) {
        selectedIdx = foundBottle;
        var bItem = activeLevel.items[foundBottle];
        cancelRebound();
        state._touched = true;
        var curV = state[bItem.v0Key] !== undefined ? state[bItem.v0Key] : bItem.v0Default;
        var nextV = curV + 10 > bItem.v0Max ? bItem.v0Min + 8 : curV + 10;
        state[bItem.v0Key] = nextV;
        audio.playBrassClick();
        retraceAndSyncUI();
        return;
      }
    }
    if (!item || !item.toggleWater) return;
    if (activeLevel.isSandbox) pushSandboxUndo();
    dismissL1Intro();
    cancelRebound();
    state._touched = true;
    var wasTir = item.kind === 'glassTank' && traceResult.telemetry.tankHypHit && traceResult.telemetry.tankEventKind === 3;
    var next = !state[item.fillKey];
    state[item.fillKey] = next;
    audio.playWaterPour(next);
    retraceAndSyncUI();
    // 注水破除玻璃砖全反射瞬间 -> 60ms 暖金卡榫高光闪烁 + 晶莹泛音
    if (item.kind === 'glassTank' && next && (wasTir || (traceResult.telemetry.tankHypHit && traceResult.telemetry.tankEventKind === 2))) {
      var tp = Optics.getItemPos(item, state);
      triggerMiracleFlash(tp.x, tp.y);
      lastMiracleState.tirBroken = true;
    }
  }

  function cycleItem(dir) {
    if (activeLevel && activeLevel.isSandbox) {
      // 自由窗台将「窗棂光源 (SOURCE_IDX)」纳入统一切件循环
      var order = [SOURCE_IDX];
      for (var i = 0; i < activeLevel.items.length; i++) order.push(i);
      var pos = order.indexOf(selectedIdx);
      if (pos < 0) pos = 0;
      selectedIdx = order[(pos + dir + order.length) % order.length];
      audio.playWoodTap();
      retraceAndSyncUI();
      return;
    }
    if (!activeLevel.items.length) return;
    selectedIdx = (selectedIdx + dir + activeLevel.items.length) % activeLevel.items.length;
    audio.playWoodTap();
    retraceAndSyncUI();
  }

  // ==================== 8. 画布多指隔离交互 (中心>=28px拖移 + 外圈旋钮1:1旋角 + 物理特征角微阻尼棘轮 + 一键点水阀) ====================
  var drag = {
    pointerId: -1,
    mode: '', // 'move' | 'rotate' | 'pressure'
    itemIdx: -1,
    lastAngle: 0,
    hasAngle: false,
    activeDetent: null,
    offsetX: 0,
    offsetY: 0,
    startY: 0,
    startV0: 0,
    accumClickDeg: 0,
    isTouch: false
  };

  // 纯物理特征角列表（绝不读取 verifiedSolution 作弊吸附！仅标定 0/30/45/60/90/120/135° 与物理布鲁斯特角）
  function getPhysicalDetentAngles(level, item) {
    if (!item || !item.rotatable) return [];
    var list = [];
    if (item.kind === 'polarizer') {
      return [
        { ang: 0, lbl: '0° 水平' },
        { ang: 45, lbl: '45° 半透' },
        { ang: 90, lbl: '90° 竖直' },
        { ang: 135, lbl: '135° 半透' }
      ];
    }
    var std = [0, 30, 45, 60, 90, 120, 135, 150];
    var minA = item.minAng !== undefined ? item.minAng : -180;
    var maxA = item.maxAng !== undefined ? item.maxAng : 180;
    for (var i = 0; i < std.length; i++) {
      if (std[i] >= minA && std[i] <= maxA) {
        list.push({ ang: std[i], lbl: std[i] + '°' });
      }
    }
    // 若本关含静水托盘，按纯光学公式由空气-清水折射率导出布鲁斯特入射对应的镜角物理卡榫
    if (item.kind === 'mirror' && level.statics && level.sources && level.sources[0]) {
      for (var si = 0; si < level.statics.length; si++) {
        if (level.statics[si].kind === 'waterTray') {
          var brewInc = Math.atan(Optics.N_WATER / Optics.N_AIR) * Optics.RAD; // 53.13°
          var refDir = 90 - brewInc; // 36.87°
          var mirrorBrew = (level.sources[0].dirDeg + refDir) * 0.5;
          if (mirrorBrew >= minA && mirrorBrew <= maxA) {
            list.push({ ang: mirrorBrew, lbl: '布鲁斯特角' });
          }
          break;
        }
      }
    }
    return list;
  }

  // 克制细腻的物理卡榫微阻尼棘轮：靠近特征角 ±1.1° 时降低转速模拟机械微阻尼，绝不强行锁死或弹跳
  function applyMicroDampingDetent(curAng, deltaDeg, landmarks, isPolarizer) {
    if (!landmarks || !landmarks.length) {
      return { nextAng: curAng + deltaDeg, hitDetent: null };
    }
    var nearDetent = null;
    var bestDist = 999;
    var midAng = curAng + deltaDeg * 0.5;
    for (var i = 0; i < landmarks.length; i++) {
      var lm = landmarks[i];
      var d = midAng - lm.ang;
      if (isPolarizer) {
        d = ((d + 90) % 180 + 180) % 180 - 90;
      }
      var ad = Math.abs(d);
      if (ad < 1.15 && ad < bestDist) {
        bestDist = ad;
        nearDetent = lm;
      }
    }
    if (!nearDetent) {
      return { nextAng: curAng + deltaDeg, hitDetent: null };
    }
    // 阻尼系数在 ±0.5° 内柔和降至 0.45，外缘平顺过渡回 1.0，手指滑过自然顺畅
    var damp = bestDist <= 0.5 ? 0.45 : (0.45 + ((bestDist - 0.5) / 0.65) * 0.55);
    var nextAng = curAng + deltaDeg * damp;
    var postDiff = nextAng - nearDetent.ang;
    if (isPolarizer) {
      postDiff = ((postDiff + 90) % 180 + 180) % 180 - 90;
    }
    return {
      nextAng: nextAng,
      hitDetent: Math.abs(postDiff) <= 0.65 ? nearDetent : null
    };
  }

  // 检测是否直接点击了画布上的注放水标牌/水阀/玻璃槽（一键注放水）
  function findDirectWaterTap(lx, ly) {
    for (var i = 0; i < activeLevel.items.length; i++) {
      var it = activeLevel.items[i];
      if (!it.toggleWater) continue;
      var p = Optics.getItemPos(it, state);
      if (it.kind === 'waterBall') {
        var r = it.radius || 38;
        var tagY = Math.max(6, p.y - r - 23) + 9;
        if (Math.abs(lx - p.x) <= 28 && Math.abs(ly - tagY) <= 15) {
          return i;
        }
      } else if (it.kind === 'valve') {
        if (Math.hypot(lx - p.x, ly - p.y) <= 24 || (Math.abs(lx - p.x) <= 26 && Math.abs(ly - (p.y - 20)) <= 16)) {
          return i;
        }
      } else if (it.kind === 'glassTank') {
        var half = (it.leg || 56) * 0.5;
        var pad = 10;
        var boxL = p.x - half - pad;
        var boxR = (it.rightWallX ? it.rightWallX : (p.x + half + 8));
        var boxT = p.y - half - (it.rightWallX ? 34 : pad);
        var boxB = (it.bottomY ? it.bottomY : (p.y + half + 8)) + 6;
        if (it.movable) {
          // 自由窗台可移动玻璃砖槽：点侧边水阀或状态标牌直接注放水，拖槽体则自由挪位
          var vx = boxR + 5;
          var vy = p.y;
          var tagHit = lx >= boxR + 6 && lx <= boxR + 60 && ly >= p.y - half - 10 && ly <= p.y - half + 20;
          if (Math.hypot(lx - vx, ly - vy) <= 16 || tagHit) {
            return i;
          }
        } else if (lx >= boxL && lx <= boxR + 58 && ly >= boxT && ly <= boxB) {
          return i;
        }
      }
    }
    return -1;
  }

  function findHitItem(lx, ly) {
    var bestIdx = -1;
    var bestD = 54;
    for (var i = 0; i < activeLevel.items.length; i++) {
      var it = activeLevel.items[i];
      var p = Optics.getItemPos(it, state);
      var d = Math.hypot(lx - p.x, ly - p.y);
      var hitR = it.kind === 'waterBall' ? 42 : (it.kind === 'glassTank' ? 46 : (it.kind === 'bottle' ? 38 : 36));
      if (d < hitR && d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function setDragBubble(active, lx, ly, targetX, targetY, text, isTouch, isDetent) {
    uiOverlay.dragBubble.active = !!active;
    if (active) {
      uiOverlay.dragBubble.x = lx;
      uiOverlay.dragBubble.y = ly;
      uiOverlay.dragBubble.targetX = targetX;
      uiOverlay.dragBubble.targetY = targetY;
      uiOverlay.dragBubble.text = text || '';
      uiOverlay.dragBubble.isTouch = !!isTouch;
      uiOverlay.dragBubble.isDetent = !!isDetent;
    }
  }

  function startCanvasRotate(e, idx, it, pt, cp) {
    cancelRebound();
    blurActiveControl();
    if (activeLevel.isSandbox) pendingUndoSnapshot = captureSandboxSnapshot();
    var r0 = Math.hypot(pt.x - cp.x, pt.y - cp.y);
    drag.pointerId = e.pointerId;
    drag.mode = 'rotate';
    drag.itemIdx = idx;
    drag.hasAngle = r0 >= 6;
    drag.lastAngle = drag.hasAngle ? (Math.atan2(pt.y - cp.y, pt.x - cp.x) * Optics.RAD) : 0;
    drag.activeDetent = null;
    drag.accumClickDeg = 0;
    drag.isTouch = (e.pointerType === 'touch');
    uiOverlay.dragMode = 'rotate';
    var curA = state[it.angKey] !== undefined ? state[it.angKey] : it.angDefault;
    var dispA = it.kind === 'polarizer' ? (Optics.normDeg(curA) % 180) : curA;
    setDragBubble(true, pt.x, pt.y, cp.x, cp.y, (it.kind === 'polarizer' ? '轴 ' : '') + dispA.toFixed(1) + '°', drag.isTouch, false);
    if (it.kind === 'polarizer') audio.notifyPolarizerTouch();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }

  function startCanvasMove(e, idx, it, pt, p0) {
    cancelRebound();
    blurActiveControl();
    if (activeLevel.isSandbox) pendingUndoSnapshot = captureSandboxSnapshot();
    drag.pointerId = e.pointerId;
    drag.mode = 'move';
    drag.itemIdx = idx;
    drag.offsetX = p0.x - pt.x;
    drag.offsetY = p0.y - pt.y;
    drag.isTouch = (e.pointerType === 'touch');
    uiOverlay.dragMode = 'move';
    setDragBubble(true, pt.x, pt.y, p0.x, p0.y, formatMoveBubble(it), drag.isTouch, false);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }

  function startSourceDrag(e, mode, pt, src) {
    cancelRebound();
    blurActiveControl();
    pendingUndoSnapshot = captureSandboxSnapshot();
    selectedIdx = SOURCE_IDX;
    sandboxSourceMode = (mode === 'source_move') ? 'height' : 'angle';
    drag.pointerId = e.pointerId;
    drag.mode = mode;
    drag.itemIdx = SOURCE_IDX;
    drag.offsetY = src.y - pt.y;
    drag.activeDetent = null;
    drag.accumClickDeg = 0;
    drag.isTouch = (e.pointerType === 'touch');
    uiOverlay.dragMode = mode;
    var txt = mode === 'source_move'
      ? ('窗光高度 ' + Math.round(((src.y - 44) / (340 - 44)) * 100) + '%')
      : ('窗光 ' + src.dirDeg.toFixed(1) + '°');
    setDragBubble(true, pt.x, pt.y, src.x, src.y, txt, drag.isTouch, false);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    retraceAndSyncUI();
  }

  function formatMoveBubble(item) {
    if (item.railType === 'line') {
      var t = Optics.clamp(state[item.tKey] !== undefined ? state[item.tKey] : item.tDefault, 0, 1);
      return '槽位 ' + Math.round(t * 100) + '%';
    }
    if (item.railType === 'horiz') {
      var x = state[item.xKey] !== undefined ? state[item.xKey] : item.xDefault;
      return '槽位 ' + Math.round(((x - item.minX) / Math.max(1, item.maxX - item.minX)) * 100) + '%';
    }
    if (item.railType === 'vert') {
      var y = state[item.yKey] !== undefined ? state[item.yKey] : item.yDefault;
      return '高度 ' + Math.round(((y - item.minY) / Math.max(1, item.maxY - item.minY)) * 100) + '%';
    }
    var p = Optics.getItemPos(item, state);
    return '位置 ' + Math.round(p.x) + ',' + Math.round(p.y);
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    if (uiOverlay.peekingClear) return;
    audio.unlock();
    dismissL1Intro();
    blurActiveControl();
    if (drag.pointerId !== -1) return; // 主指针锁定，屏蔽多余手指

    var pt = clientToLogical(e.clientX, e.clientY);

    // 0A. 自由窗台专属：左侧窗棂可调入射阳光滑块 / 角度旋钮直接交互
    if (activeLevel.isSandbox && activeLevel.sources && activeLevel.sources[0]) {
      var sbSrc = activeLevel.sources[0];
      var distSrc = Math.hypot(pt.x - sbSrc.x, pt.y - sbSrc.y);
      var sRad = sbSrc.dirDeg * Optics.DEG;
      var knobX = sbSrc.x + Math.cos(sRad) * (isSourceSelected() ? 46 : 22);
      var knobY = sbSrc.y + Math.sin(sRad) * (isSourceSelected() ? 46 : 22);
      var distKnob = Math.hypot(pt.x - knobX, pt.y - knobY);
      if (distKnob <= 22 || (isSourceSelected() && distSrc > 20 && distSrc <= 66 && pt.x >= sbSrc.x - 4)) {
        if (!isSourceSelected()) audio.playWoodTap();
        startSourceDrag(e, 'source_rotate', pt, sbSrc);
        return;
      }
      if (distSrc <= 22 || (pt.x <= 26 && pt.y >= 36 && pt.y <= 350)) {
        if (!isSourceSelected()) audio.playWoodTap();
        if (distSrc > 22) {
          pendingUndoSnapshot = captureSandboxSnapshot();
          sbSrc.y = Optics.clamp(pt.y, 44, 340);
        }
        startSourceDrag(e, 'source_move', pt, sbSrc);
        return;
      }
    }

    // 0. 优先检测画布水阀/玻璃槽/水球注水标：一键直接注放水（不再强迫二次去点底栏）
    var waterTapIdx = findDirectWaterTap(pt.x, pt.y);
    if (waterTapIdx >= 0) {
      selectedIdx = waterTapIdx;
      toggleSelectedWater(false);
      return;
    }

    var curItem = getSelectedItem();

    // 1. 当前选中可旋器件：可移动件中心 >=28px 为拖动热区，外圈铜环/旋钮(28..84px)直控旋转；固定可旋件全身(0..84px)直控旋转
    if (curItem && curItem.rotatable) {
      var cp = Optics.getItemPos(curItem, state);
      var distC = Math.hypot(pt.x - cp.x, pt.y - cp.y);
      var minRotR = curItem.movable ? 28 : 0;
      if (curItem.movable && distC <= 28) {
        startCanvasMove(e, selectedIdx, curItem, pt, cp);
        return;
      }
      if (distC > minRotR && distC <= 84) {
        startCanvasRotate(e, selectedIdx, curItem, pt, cp);
        return;
      }
    }

    // 2. 点击器件本体：选中并进入拖拽/旋转/水瓶竖拖调压
    var hit = findHitItem(pt.x, pt.y);
    if (hit >= 0) {
      var changed = (hit !== selectedIdx);
      selectedIdx = hit;
      var it = activeLevel.items[hit];
      if (changed) audio.playWoodTap();

      var p0 = Optics.getItemPos(it, state);
      var distHit = Math.hypot(pt.x - p0.x, pt.y - p0.y);
      if (it.rotatable && (!it.movable || distHit > 28)) {
        startCanvasRotate(e, hit, it, pt, p0);
      } else if (it.movable) {
        startCanvasMove(e, hit, it, pt, p0);
      } else if (it.pressureControl) {
        cancelRebound();
        drag.pointerId = e.pointerId;
        drag.mode = 'pressure';
        drag.itemIdx = hit;
        drag.startY = pt.y;
        drag.startV0 = state[it.v0Key] !== undefined ? state[it.v0Key] : it.v0Default;
        drag.isTouch = (e.pointerType === 'touch');
        uiOverlay.dragMode = 'pressure';
        var pct0 = Math.round(((drag.startV0 - it.v0Min) / (it.v0Max - it.v0Min)) * 100);
        setDragBubble(true, pt.x, pt.y, p0.x, p0.y, '水压 ' + pct0 + '%', drag.isTouch, false);
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      retraceAndSyncUI();
    } else if (activeLevel.isSandbox && sandboxDrawerOpen) {
      setSandboxDrawerOpen(false);
    }
  });

  var SOURCE_DETENTS = [
    { ang: 0, lbl: '0° 平射' },
    { ang: 15, lbl: '15°' },
    { ang: 30, lbl: '30°' },
    { ang: 45, lbl: '45°' }
  ];

  canvas.addEventListener('pointermove', function (e) {
    if (drag.pointerId !== e.pointerId) return;
    var pt = clientToLogical(e.clientX, e.clientY);

    if (drag.mode === 'source_move' || drag.mode === 'source_rotate') {
      var src = activeLevel.sources && activeLevel.sources[0];
      if (!src) return;
      if (drag.mode === 'source_move') {
        src.y = Math.round(Optics.clamp(pt.y + drag.offsetY, 44, 340) * 10) / 10;
        var pctH = Math.round(((src.y - 44) / (340 - 44)) * 100);
        setDragBubble(true, pt.x, pt.y, src.x, src.y, '窗光高度 ' + pctH + '%', drag.isTouch, false);
        retraceAndSyncUI();
      } else {
        var rSrc = Math.hypot(pt.x - src.x, pt.y - src.y);
        if (rSrc < 6) return;
        var rawDeg = Math.atan2(pt.y - src.y, Math.max(2, pt.x - src.x)) * Optics.RAD;
        var clamped = Optics.clamp(rawDeg, -15, 55);
        var prevDeg = src.dirDeg;
        var hitDet = null;
        if (!e.shiftKey) {
          var dRes = applyMicroDampingDetent(prevDeg, clamped - prevDeg, SOURCE_DETENTS, false);
          clamped = Optics.clamp(dRes.nextAng, -15, 55);
          hitDet = dRes.hitDetent;
          if (hitDet && (!drag.activeDetent || drag.activeDetent.ang !== hitDet.ang)) {
            audio.playDetentClick();
          }
          drag.activeDetent = hitDet;
        }
        src.dirDeg = Math.round(clamped * 10) / 10;
        drag.accumClickDeg += Math.abs(src.dirDeg - prevDeg);
        if (drag.accumClickDeg >= 2.2) {
          drag.accumClickDeg = 0;
          if (!hitDet) audio.playBrassClick(true);
        }
        var sTxt = '窗光 ' + src.dirDeg.toFixed(1) + '°' + (hitDet ? (' · ' + hitDet.lbl) : '');
        setDragBubble(true, pt.x, pt.y, src.x, src.y, sTxt, drag.isTouch, !!hitDet);
        retraceAndSyncUI();
      }
      return;
    }

    var item = activeLevel.items[drag.itemIdx];
    if (!item) return;
    state._touched = true;
    if (item.kind === 'card') lastCardTouchMs = performance.now();

    if (drag.mode === 'rotate') {
      cancelRebound();
      var cp = Optics.getItemPos(item, state);
      var r = Math.hypot(pt.x - cp.x, pt.y - cp.y);
      if (r < 6) return;
      var angNow = Math.atan2(pt.y - cp.y, pt.x - cp.x) * Optics.RAD;
      if (!drag.hasAngle) {
        drag.lastAngle = angNow;
        drag.hasAngle = true;
        return;
      }
      var diff = angNow - drag.lastAngle;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      drag.lastAngle = angNow;

      // 1:1 顺滑跟手（手指远拉 >96px 平滑过渡到精密微调）
      var stepScale = r > 96 ? (96 / r) : 1.0;
      var applied = diff * stepScale;
      var curA = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
      var hitDetent = null;
      var finalAng;
      if (!e.shiftKey) {
        var landmarks = getPhysicalDetentAngles(activeLevel, item);
        var dampRes = applyMicroDampingDetent(curA, applied, landmarks, item.kind === 'polarizer');
        finalAng = dampRes.nextAng;
        hitDetent = dampRes.hitDetent;
        if (hitDetent && (!drag.activeDetent || drag.activeDetent.ang !== hitDetent.ang)) {
          audio.playDetentClick();
          uiOverlay.detentFlash = 1.0;
        }
        drag.activeDetent = hitDetent;
      } else {
        finalAng = curA + applied;
        drag.activeDetent = null;
      }

      if (item.kind === 'polarizer') {
        finalAng = Optics.normDeg(finalAng) % 180;
        audio.notifyPolarizerTouch();
      } else if (item.minAng !== undefined && item.maxAng !== undefined) {
        finalAng = Optics.clamp(finalAng, item.minAng, item.maxAng);
      } else {
        if (finalAng > 180) finalAng -= 360;
        if (finalAng < -180) finalAng += 360;
      }
      state[item.angKey] = Math.round(finalAng * 100) / 100;
      drag.accumClickDeg += Math.abs(applied);
      if (drag.accumClickDeg >= 2.5) {
        drag.accumClickDeg = 0;
        if (!hitDetent) audio.playBrassClick();
      }
      var dispAng = item.kind === 'polarizer' ? (Optics.normDeg(state[item.angKey]) % 180) : state[item.angKey];
      var bubTxt = (item.kind === 'polarizer' ? '轴 ' : '') + dispAng.toFixed(1) + '°' + (hitDetent ? (' · ' + hitDetent.lbl) : '');
      setDragBubble(true, pt.x, pt.y, cp.x, cp.y, bubTxt, drag.isTouch, !!hitDetent);
      retraceAndSyncUI();
    } else if (drag.mode === 'move') {
      cancelRebound();
      var tx = pt.x + drag.offsetX;
      var ty = pt.y + drag.offsetY;
      if (item.railType === 'line') {
        var vx = item.x1 - item.x0;
        var vy = item.y1 - item.y0;
        var lenSq = vx * vx + vy * vy || 1;
        var t = ((tx - item.x0) * vx + (ty - item.y0) * vy) / lenSq;
        state[item.tKey] = Optics.clamp(t, 0, 1);
      } else if (item.railType === 'horiz') {
        state[item.xKey] = Optics.clamp(tx, item.minX, item.maxX);
      } else if (item.railType === 'vert') {
        state[item.yKey] = Optics.clamp(ty, item.minY, item.maxY);
      } else if (item.railType === 'free') {
        item.x = Optics.clamp(tx, 34, STAGE_W - 34);
        item.y = Optics.clamp(ty, 44, STAGE_H - 36);
      }
      var np = Optics.getItemPos(item, state);
      setDragBubble(true, pt.x, pt.y, np.x, np.y, formatMoveBubble(item), drag.isTouch, false);
      retraceAndSyncUI();
    } else if (drag.mode === 'pressure') {
      cancelRebound();
      var deltaY = drag.startY - pt.y;
      var nextV = Optics.clamp(drag.startV0 + deltaY * 0.9, item.v0Min, item.v0Max);
      state[item.v0Key] = Math.round(nextV * 2) / 2;
      var pctNow = Math.round(((state[item.v0Key] - item.v0Min) / (item.v0Max - item.v0Min)) * 100);
      var bp = Optics.getItemPos(item, state);
      setDragBubble(true, pt.x, pt.y, bp.x, bp.y, '水压 ' + pctNow + '%', drag.isTouch, false);
      audio.playBrassClick();
      retraceAndSyncUI();
    }
  });

  function commitPendingUndo() {
    if (pendingUndoSnapshot && activeLevel && activeLevel.isSandbox) {
      var curSnap = captureSandboxSnapshot();
      if (!snapshotEquals(pendingUndoSnapshot, curSnap)) {
        pushSandboxUndo(pendingUndoSnapshot);
      }
    }
    pendingUndoSnapshot = null;
  }

  function clearCanvasDrag(e) {
    if (e && e.pointerId !== undefined && drag.pointerId !== -1 && e.pointerId !== drag.pointerId) return;
    if (drag.pointerId !== -1) {
      try { canvas.releasePointerCapture(drag.pointerId); } catch (_) {}
      commitPendingUndo();
    }
    drag.pointerId = -1;
    drag.mode = '';
    drag.hasAngle = false;
    drag.activeDetent = null;
    uiOverlay.dragMode = '';
    setDragBubble(false);
  }

  canvas.addEventListener('pointerup', clearCanvasDrag);
  canvas.addEventListener('pointercancel', clearCanvasDrag);

  // 鼠标滚轮旋角/调压
  canvas.addEventListener('wheel', function (e) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    e.preventDefault();
    audio.unlock();
    adjustSelected(e.deltaY > 0 ? 1 : -1, e.shiftKey);
  }, { passive: false });

  // ==================== 9. 1:1 绝对角度精密黄铜滑块 & 长按连发按钮 ====================
  var vernierPtr = -1;
  function applyVernierValue(rawVal) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    if (uiOverlay.peekingClear) return;
    if (isSourceSelected()) {
      var sInfo = getSourceRangeInfo();
      if (!sInfo || isNaN(rawVal)) return;
      var sval = Optics.clamp(rawVal, sInfo.min, sInfo.max);
      var src = activeLevel.sources[0];
      if (sInfo.mode === 'source_height') {
        src.y = Math.round(sval);
      } else {
        src.dirDeg = Math.round(sval * 5) / 5;
      }
      audio.playBrassClick(true);
      retraceAndSyncUI();
      return;
    }
    var item = getSelectedItem();
    var info = getItemRangeInfo(item);
    if (!info || isNaN(rawVal)) return;
    var val = Optics.clamp(rawVal, info.min, info.max);
    dismissL1Intro();
    cancelRebound();
    state._touched = true;
    if (item.kind === 'card') lastCardTouchMs = performance.now();
    if (info.mode === 'angle') {
      state[item.angKey] = Math.round(val * 5) / 5;
      if (item.kind === 'polarizer') audio.notifyPolarizerTouch();
    } else if (info.mode === 'pressure') {
      state[item.v0Key] = Math.round(val * 2) / 2;
    } else if (info.mode === 'horiz') {
      state[item.xKey] = Math.round(val * 2) / 2;
    } else if (info.mode === 'vert') {
      state[item.yKey] = Math.round(val * 2) / 2;
    }
    audio.playBrassClick(true);
    retraceAndSyncUI();
  }

  function updateVernierFromClientX(clientX) {
    var info = isSourceSelected() ? getSourceRangeInfo() : getItemRangeInfo(getSelectedItem());
    if (!info) return;
    var railEl = vernierRailEl || vernierTrackEl;
    var rect = railEl.getBoundingClientRect();
    var innerW = Math.max(1, rect.width - 14);
    var ratio = Optics.clamp((clientX - (rect.left + 7)) / innerW, 0, 1);
    var val = info.min + ratio * (info.max - info.min);
    applyVernierValue(val);
  }

  var vernierTargetEl = vernierInputEl || vernierRailEl || vernierTrackEl;
  vernierTargetEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio.unlock();
    blurActiveControl();
    if (vernierPtr !== -1) return;
    if (activeLevel && activeLevel.isSandbox) pendingUndoSnapshot = captureSandboxSnapshot();
    vernierPtr = e.pointerId;
    try { vernierTargetEl.setPointerCapture(e.pointerId); } catch (_) {}
    updateVernierFromClientX(e.clientX);
  });
  vernierTargetEl.addEventListener('pointermove', function (e) {
    if (vernierPtr !== e.pointerId) return;
    updateVernierFromClientX(e.clientX);
  });
  function clearVernierDrag(e) {
    if (e && e.pointerId !== undefined && vernierPtr !== -1 && e.pointerId !== vernierPtr) return;
    if (vernierPtr !== -1) {
      try { vernierTargetEl.releasePointerCapture(vernierPtr); } catch (_) {}
      commitPendingUndo();
    }
    vernierPtr = -1;
    blurActiveControl();
  }
  vernierTargetEl.addEventListener('pointerup', clearVernierDrag);
  vernierTargetEl.addEventListener('pointercancel', clearVernierDrag);

  if (vernierInputEl) {
    vernierInputEl.addEventListener('input', function () {
      audio.unlock();
      applyVernierValue(parseFloat(vernierInputEl.value));
    });
    vernierInputEl.addEventListener('change', function () {
      applyVernierValue(parseFloat(vernierInputEl.value));
      blurActiveControl();
    });
  }

  // 长按精调按钮（点按稳定 1°，长按 280ms 后平滑加速，防卡死全局清理）
  var holdTimeout = 0;
  var holdInterval = 0;
  var holdPtrId = -1;
  var holdStartMs = 0;
  function stopHoldRepeat(e) {
    if (e && e.pointerId !== undefined && holdPtrId !== -1 && e.pointerId !== holdPtrId) return;
    holdPtrId = -1;
    if (holdTimeout) { clearTimeout(holdTimeout); holdTimeout = 0; }
    if (holdInterval) { clearInterval(holdInterval); holdInterval = 0; }
  }
  window.addEventListener('pointerup', stopHoldRepeat);
  window.addEventListener('pointercancel', stopHoldRepeat);

  function bindStepButton(btn, sign) {
    var lastDownMs = 0;
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      audio.unlock();
      dismissL1Intro();
      blurActiveControl();
      lastDownMs = performance.now();
      if (holdPtrId !== -1) stopHoldRepeat();
      holdPtrId = e.pointerId;
      holdStartMs = lastDownMs;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      // 单点瑞士表级 0.2° 精密步进，长按自动提速至流畅连调
      adjustSelected(sign, true, 1.0);
      holdTimeout = setTimeout(function () {
        holdInterval = setInterval(function () {
          var held = performance.now() - holdStartMs;
          if (held > 1300) {
            adjustSelected(sign, false, 2.5);
          } else if (held > 720) {
            adjustSelected(sign, false, 1.0);
          } else {
            adjustSelected(sign, true, 1.0);
          }
        }, 48);
      }, 260);
    });
    btn.addEventListener('pointerup', function (e) {
      stopHoldRepeat(e);
      btn.blur();
    });
    btn.addEventListener('pointercancel', function (e) {
      stopHoldRepeat(e);
      btn.blur();
    });
    btn.addEventListener('click', function () {
      if (performance.now() - lastDownMs > 400) {
        audio.unlock();
        dismissL1Intro();
        adjustSelected(sign, true, 1.0);
      }
      btn.blur();
    });
  }
  bindStepButton(btnRotLeft, -1);
  bindStepButton(btnRotRight, 1);

  // 点击操控坞或顶栏任一按钮后立即归还键盘焦点，杜绝按键死区
  if (uiShellEl) {
    uiShellEl.addEventListener('click', function (e) {
      var target = e.target;
      if (target && target.closest) {
        var btn = target.closest('button');
        if (btn) btn.blur();
      }
    });
  }

  // 键盘桌面全等效控制（支持 ←/→/A/D/Q/E 调角 + Space 注放水 + Tab 切件 + N 法线 + R 复位 + Escape 关窗）
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (uiOverlay.peekingClear && activeLevel && activeLevel.isSandbox) {
        e.preventDefault();
        exitPeekClearState(false);
        return;
      }
      if (!modalJournal.classList.contains('hidden')) {
        e.preventDefault();
        closeModalById('modal-journal');
      } else if (!modalLevels.classList.contains('hidden')) {
        e.preventDefault();
        closeModalById('modal-levels');
      } else if (!modalGrad.classList.contains('hidden')) {
        e.preventDefault();
        closeModalById('modal-grad');
      } else if (!modalClear.classList.contains('hidden')) {
        e.preventDefault();
        closeModalById('modal-clear');
      }
      return;
    }

    if (appMode === 'title') {
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target && e.target.closest && e.target.closest('button'))) {
        e.preventDefault();
        pourIntro();
      }
      return;
    }

    if ((e.key === 'z' || e.key === 'Z') && activeLevel && activeLevel.isSandbox && !hasOpenModal() && !uiOverlay.peekingClear) {
      if (!e.altKey) {
        e.preventDefault();
        audio.unlock();
        undoSandboxAction();
        return;
      }
    }

    if (e.key === 'r' || e.key === 'R') {
      if (appMode === 'clear' && uiOverlay.peekingClear && !hasOpenModal()) {
        e.preventDefault();
        audio.unlock();
        audio.playWoodTap();
        exitPeekClearState(true);
        loadLevel(currentLevelIdx);
        return;
      }
    }

    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    if (hasOpenModal()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'a' || k === 'A' || k === 'q' || k === 'Q') {
      e.preventDefault();
      audio.unlock();
      adjustSelected(-1, e.shiftKey);
    } else if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'd' || k === 'D' || k === 'e' || k === 'E') {
      e.preventDefault();
      audio.unlock();
      adjustSelected(1, e.shiftKey);
    } else if (k === ' ') {
      e.preventDefault();
      audio.unlock();
      toggleSelectedWater(true);
    } else if (k === 'Tab') {
      e.preventDefault();
      audio.unlock();
      cycleItem(e.shiftKey ? -1 : 1);
    } else if (k === 'n' || k === 'N') {
      e.preventDefault();
      audio.unlock();
      showNormal = !showNormal;
      audio.playWoodTap();
      retraceAndSyncUI();
    } else if (k === 'r' || k === 'R') {
      e.preventDefault();
      audio.unlock();
      audio.playWoodTap();
      if (activeLevel.isSandbox) enterSandbox(activeLevel.presetKey);
      else loadLevel(currentLevelIdx);
    }
  });

  // ==================== 10. 弹窗、手账与按钮绑定 ====================
  function hasOpenModal() {
    return !modalLevels.classList.contains('hidden') ||
      !modalJournal.classList.contains('hidden') ||
      !modalClear.classList.contains('hidden') ||
      !modalGrad.classList.contains('hidden');
  }

  function hideAllModals() {
    modalLevels.classList.add('hidden');
    modalJournal.classList.add('hidden');
    modalClear.classList.add('hidden');
    modalGrad.classList.add('hidden');
  }

  function countMasterSeals() {
    var cnt = 0;
    for (var i = 1; i <= TOTAL_LEVELS; i++) {
      if (progress.masterSeals && progress.masterSeals[String(i)]) cnt++;
    }
    return cnt;
  }

  function renderNaturalistBar(el) {
    if (!el) return;
    var totalStars = 0;
    var clearedCount = 0;
    var zeroCount = 0;
    for (var i = 1; i <= TOTAL_LEVELS; i++) {
      var st = progress.stars[String(i)] || 0;
      totalStars += st;
      if (st > 0) clearedCount++;
      if (progress.zeroHaz[String(i)]) zeroCount++;
    }
    var masterCount = countMasterSeals();
    var s1 = clearedCount >= 1;
    var s2 = zeroCount >= 6;
    var s3 = clearedCount >= TOTAL_LEVELS;
    el.innerHTML = '<div><span class="nat-stars">★ ' + totalStars + '/' + (TOTAL_LEVELS * 3) + '</span>' +
      '<span class="nat-master">大师印 ' + masterCount + '/' + TOTAL_LEVELS + '</span></div>' +
      '<div class="nat-seals">' +
      '<span class="nat-seal' + (s1 ? ' is-earned' : '') + '">初识折光</span>' +
      '<span class="nat-seal' + (s2 ? ' is-earned' : '') + '">零险大师</span>' +
      '<span class="nat-seal' + (s3 ? ' is-earned' : '') + '">十二幕全启封</span>' +
      '</div>';
  }

  function closeModalById(targetId) {
    var el = document.getElementById(targetId);
    if (el) el.classList.add('hidden');
    blurActiveControl();
    if (targetId === 'modal-journal' && resumeClearAfterJournal) {
      resumeClearAfterJournal = false;
      modalClear.classList.remove('hidden');
      appMode = 'clear';
      syncOpeningCue();
      return;
    }
    if (targetId === 'modal-grad') {
      openLevelsModal();
      return;
    }
    if (!hasOpenModal()) {
      exitPeekClearState(true);
    }
    syncOpeningCue();
  }

  function openLevelsModal() {
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    exitPeekClearState(false);
    hideAllModals();
    renderNaturalistBar(levelsNaturalistEl);
    syncMasterBlindUI();
    var grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    for (var i = 0; i < LevelsMod.LEVELS.length; i++) {
      (function (idx, lv) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-card' + (idx === currentLevelIdx && !activeLevel.isSandbox ? ' is-current' : '');
        var earned = progress.stars[String(lv.id)] || 0;
        var hasMaster = !!(progress.masterSeals && progress.masterSeals[String(lv.id)]);
        var starsTxt = (earned >= 1 ? '★' : '☆') + (earned >= 2 ? '★' : '☆') + (earned >= 3 ? '★' : '☆');
        var masterBadge = hasMaster ? '<span class="lv-master-tag">大师印</span>' : '';
        btn.innerHTML = '<div class="lv-card-top"><span>第 ' + lv.id + ' 关 · ' + (lv.timeLabel || '') + '</span><span>' + starsTxt + '</span></div>' +
          '<div class="lv-card-name">' + lv.title + masterBadge + '</div>';
        btn.addEventListener('click', function () {
          audio.unlock();
          audio.playWoodTap();
          appMode = 'playing';
          appEl.classList.remove('mode-title');
          titleOverlay.classList.add('hidden');
          hideAllModals();
          loadLevel(idx);
        });
        grid.appendChild(btn);
      })(i, LevelsMod.LEVELS[i]);
    }
    modalLevels.classList.remove('hidden');
    syncOpeningCue();
  }

  var activeJournalPage = 0;
  function getJournalStatus(idx, lv) {
    if ((progress.stars[String(lv.id)] || 0) > 0) return 'cleared';
    if (idx === currentLevelIdx || lv.id <= progress.unlockedMax) return 'preview';
    return 'locked';
  }

  function renderJournalPage(pageIdx) {
    activeJournalPage = Optics.clamp(pageIdx, 0, LevelsMod.LEVELS.length - 1);
    var tabs = document.getElementById('journal-tabs');
    var body = document.getElementById('journal-body');
    tabs.innerHTML = '';

    for (var i = 0; i < LevelsMod.LEVELS.length; i++) {
      (function (idx, lv) {
        var st = getJournalStatus(idx, lv);
        var stTxt = st === 'cleared' ? '启封' : (st === 'preview' ? '预读' : '未启');
        var tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'j-tab' +
          (idx === activeJournalPage ? ' is-active' : '') +
          (st === 'preview' ? ' is-preview' : '') +
          (st === 'locked' ? ' is-locked' : '');
        tb.innerHTML = '<span>' + lv.journal.num + '</span><span class="j-tab-st">' + stTxt + '</span>';
        tb.addEventListener('click', function () {
          audio.playPageFlip();
          renderJournalPage(idx);
        });
        tabs.appendChild(tb);
      })(i, LevelsMod.LEVELS[i]);
    }

    var lv = LevelsMod.LEVELS[activeJournalPage];
    var status = getJournalStatus(activeJournalPage, lv);
    var j = lv.journal;
    var badgeHtml = status === 'cleared'
      ? '<span class="j-badge j-badge-cleared">已启封</span>'
      : (status === 'preview'
        ? '<span class="j-badge j-badge-preview">预读</span>'
        : '<span class="j-badge j-badge-locked">待解锁</span>');

    if (status === 'cleared') {
      body.innerHTML = '<div class="j-heading-row"><div class="j-heading">第' + j.num + '页 · ' + j.title + '</div>' + badgeHtml + '</div>' +
        '<div class="j-sec"><div class="j-sec-title">常见误区</div><p class="j-sec-text">' + j.myth + '</p></div>' +
        '<div class="j-sec"><div class="j-sec-title">亲手验证</div><p class="j-sec-text">' + j.verify + '</p></div>' +
        '<div class="j-sec"><div class="j-sec-title">科学原理</div><p class="j-sec-text">' + j.principle + '</p></div>' +
        '<div class="j-sec"><div class="j-sec-title">生活延伸</div><p class="j-sec-text">' + j.daily + '</p></div>';
    } else if (status === 'preview') {
      body.innerHTML = '<div class="j-heading-row"><div class="j-heading">第' + j.num + '页 · ' + j.title + '</div>' + badgeHtml + '</div>' +
        '<div class="j-sec"><div class="j-sec-title">本页预读</div>' +
        '<p class="j-sec-text">完成第 ' + lv.id + ' 关《' + lv.title + '》后即可永久启封本页完整四段光学实录。</p></div>' +
        '<div class="j-sec"><div class="j-sec-title">常见误区抢先看</div>' +
        '<p class="j-sec-text">' + j.myth + '</p></div>';
    } else {
      body.innerHTML = '<div class="j-heading-row"><div class="j-heading">第' + j.num + '页 · ' + j.title + '</div>' + badgeHtml + '</div>' +
        '<div class="j-sec"><div class="j-sec-title">本页待解锁</div>' +
        '<p class="j-sec-text">抵达第 ' + lv.id + ' 关《' + lv.title + '》后可开启预读，过关后收录完整四段光学手账。</p></div>' +
        '<div class="j-sec"><div class="j-sec-title">常见误区抢先看</div>' +
        '<p class="j-sec-text">' + j.myth + '</p></div>';
    }
  }

  function openJournalModal(pageIdx) {
    audio.stopContinuous();
    continuousStopped = true;
    hideAllModals();
    renderNaturalistBar(journalNaturalistEl);
    renderJournalPage(pageIdx !== undefined ? pageIdx : currentLevelIdx);
    modalJournal.classList.remove('hidden');
    syncOpeningCue();
  }

  function openGradModal() {
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    resumeClearAfterJournal = false;
    uiOverlay.peekingClear = false;
    if (btnResumeClear) btnResumeClear.classList.add('hidden');
    hideAllModals();
    var totalStars = 0;
    var zeroCount = 0;
    for (var i = 1; i <= TOTAL_LEVELS; i++) {
      totalStars += (progress.stars[String(i)] || 0);
      if (progress.zeroHaz[String(i)]) zeroCount++;
    }
    var masterCount = countMasterSeals();
    document.getElementById('grad-stats').innerHTML =
      '<div class="grad-stat"><div class="grad-num">' + totalStars + '/' + (TOTAL_LEVELS * 3) + '</div><div class="grad-lbl">累计星章</div></div>' +
      '<div class="grad-stat"><div class="grad-num">' + zeroCount + '/' + TOTAL_LEVELS + '</div><div class="grad-lbl">零险稳控关</div></div>' +
      '<div class="grad-stat"><div class="grad-num">' + masterCount + '/' + TOTAL_LEVELS + '</div><div class="grad-lbl">鎏金大师印</div></div>' +
      '<div class="grad-stat"><div class="grad-num">' + Math.max(6, progress.bestChain) + '</div><div class="grad-lbl">最长光路链</div></div>';
    modalGrad.classList.remove('hidden');
    syncOpeningCue();
  }

  // 出版级结算卡双枚对称黄铜徽章数据 + 光学明信片单行实测题签（彻底杜绝孤字换行）
  function buildAchievedMetrics() {
    var tel = traceResult.telemetry;
    var mode = activeLevel.evalMode;
    if (mode === 'l1_mirror') {
      return [
        { label: '圆镜倾角', value: (state.m1_ang || 0).toFixed(1) + '°' },
        { label: '入射 / 反射', value: tel.incDeg.toFixed(1) + '° = ' + tel.refDeg.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l2_ball') {
      return [
        { label: '高窗反光镜', value: (state.m1_ang || 0).toFixed(1) + '°' },
        { label: '水球焦散', value: Optics.clamp(tel.focusCount, 0, 13) + ' / 13 道' }
      ];
    }
    if (mode === 'l3_tir') {
      return [
        { label: '斜边入射角', value: tel.tankIncDeg.toFixed(1) + '°' },
        { label: '破镜临界角', value: tel.tankCritDeg.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l4_stream') {
      return [
        { label: '水柱全反射', value: tel.streamBounces + ' 次锁光' },
        { label: '最小入射角', value: tel.streamMinInc.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l5_fish') {
      return [
        { label: '水面入射角', value: tel.waterIncDeg.toFixed(1) + '°' },
        { label: '入水折射角', value: tel.waterRefDeg.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l6_prism') {
      return [
        { label: '三棱镜倾角', value: (state.p_rot || 0).toFixed(1) + '°' },
        { label: '棱镜入射角', value: tel.prismIncDeg.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l7_polar') {
      return [
        { label: '布鲁斯特角', value: tel.waterIncDeg.toFixed(1) + '°' },
        { label: '眩光 / 幽兰', value: tel.glarePct.toFixed(0) + '% · ' + Math.round(tel.orchidPct) + '%' }
      ];
    }
    if (mode === 'l8_periscope') {
      return [
        { label: '上梁圆镜', value: (state.m1_ang || 0).toFixed(1) + '°' },
        { label: '桌底圆镜', value: (state.m2_ang || 0).toFixed(1) + '°' }
      ];
    }
    if (mode === 'l9_rainbow') {
      return [
        { label: '三棱镜倾角', value: (state.p_rot || 0).toFixed(1) + '°' },
        { label: '折色副镜', value: (state.m2_ang || 0).toFixed(1) + '°' }
      ];
    }
    if (mode === 'l10_split') {
      return [
        { label: '半透分束片', value: (state.bs1_ang || 0).toFixed(1) + '°' },
        { label: '风车 / 绿萝', value: Optics.clamp(tel.focusCount, 0, 11) + ' · ' + Optics.clamp(tel.pothosCount, 0, 11) + ' 道' }
      ];
    }
    if (mode === 'l11_dual_water') {
      return [
        { label: '高窗 / 右镜', value: (state.m1_ang || 0).toFixed(1) + '° · ' + (state.m2_ang || 0).toFixed(1) + '°' },
        { label: '鱼缸折射角', value: tel.waterRefDeg.toFixed(1) + '°' }
      ];
    }
    if (mode === 'l12_finale' || mode === 'l8_finale') {
      var pol12 = Optics.normDeg(state.pol_ang || 0) % 180;
      return [
        { label: '棱镜 / 检偏', value: (state.p_rot || 0).toFixed(1) + '° · ' + pol12.toFixed(1) + '°' },
        { label: '四宝齐明', value: '4/4 · 幽兰 ' + Math.round(tel.orchidPct) + '%' }
      ];
    }
    return [
      { label: '主光路角', value: tel.incDeg.toFixed(1) + '°' },
      { label: '介质折射率', value: tel.mediumN.toFixed(2) }
    ];
  }

  function startClearBloom() {
    if (levelClearedOnce || activeLevel.isSandbox) return;
    levelClearedOnce = true;
    appMode = 'clearing';
    anim.clearBloom = 0.001;
    clearCanvasDrag();
    clearVernierDrag();
    stopHoldRepeat();
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    audio.playClearChord();
    renderer.triggerClearBurst(activeLevel);

    var s1 = true;
    var s2 = !levelHadHazard;
    var s3 = !!traceResult.chimeHit;
    var starCount = (s1 ? 1 : 0) + (s2 ? 1 : 0) + (s3 ? 1 : 0);

    var idKey = String(activeLevel.id);
    progress.stars[idKey] = Math.max(progress.stars[idKey] || 0, starCount);
    if (s2) progress.zeroHaz[idKey] = true;
    var earnedMasterNow = !!(progress.masterBlind && levelBlindValid);
    if (earnedMasterNow) {
      if (!progress.masterSeals) progress.masterSeals = {};
      progress.masterSeals[idKey] = true;
    }
    progress.unlockedMax = Math.max(progress.unlockedMax, Math.min(TOTAL_LEVELS, activeLevel.id + 1));
    progress.bestChain = Math.max(progress.bestChain, traceResult.maxChainDepth);
    saveProgress();

    if (clearMasterSealEl) {
      clearMasterSealEl.classList.toggle('hidden', !earnedMasterNow);
    }
    document.getElementById('clear-title').textContent = activeLevel.shortTitle + ' · ' + activeLevel.title;
    document.getElementById('clear-stars').innerHTML =
      '<span class="star-pill earned">★ 引光达标</span>' +
      '<span class="star-pill' + (s2 ? ' earned' : '') + '">' + (s2 ? '★' : '☆') + ' 零险稳控</span>' +
      '<span class="star-pill' + (s3 ? ' earned' : '') + '">' + (s3 ? '★' : '☆') + ' 余光巧手</span>';
    var metrics = buildAchievedMetrics();
    if (clearAchievedEl) {
      clearAchievedEl.innerHTML =
        '<div class="achieved-badge"><span class="achieved-lbl">' + metrics[0].label + '</span><span class="achieved-val">' + metrics[0].value + '</span></div>' +
        '<div class="achieved-badge"><span class="achieved-lbl">' + metrics[1].label + '</span><span class="achieved-val">' + metrics[1].value + '</span></div>';
    }
    uiOverlay.postcardStats = traceResult.opticalEvents + '次折反 · ' + traceResult.mediumCount + '种介质';
    uiOverlay.postcardCaption = metrics[0].label + ' ' + metrics[0].value + ' · ' + metrics[1].label + ' ' + metrics[1].value;
    uiOverlay.postcardMaster = !!(progress.masterSeals && progress.masterSeals[idKey]);
    document.getElementById('clear-takeaway').textContent = activeLevel.takeaway;

    var btnNext = document.getElementById('btn-next-level');
    btnNext.textContent = currentLevelIdx < LevelsMod.LEVELS.length - 1 ? '下一关' : '领取结业印章';
    syncDockUI();
    syncTelemetryUI();
    syncOpeningCue();
  }

  function finishClearBloom() {
    appMode = 'clear';
    anim.clearBloom = 0;
    uiOverlay.peekingClear = false;
    if (btnResumeClear) btnResumeClear.classList.add('hidden');
    modalClear.classList.remove('hidden', 'is-clear-fade');
    void modalClear.offsetWidth;
    modalClear.classList.add('is-clear-fade');
    syncOpeningCue();
  }

  // 按钮事件绑定
  titleOverlay.addEventListener('click', function (e) {
    if (titleActionsEl && titleActionsEl.contains(e.target)) return;
    pourIntro();
  });

  btnStart.addEventListener('click', function () {
    audio.unlock();
    audio.playWoodTap();
    blurActiveControl();
    appMode = 'playing';
    appEl.classList.remove('mode-title');
    titleOverlay.classList.add('hidden');
    loadLevel(currentLevelIdx);
  });

  btnSandbox.addEventListener('click', function () {
    audio.unlock();
    audio.playWoodTap();
    enterSandbox();
  });

  document.getElementById('btn-sandbox-from-levels').addEventListener('click', function () {
    audio.unlock();
    enterSandbox();
  });

  document.getElementById('btn-grad-sandbox').addEventListener('click', function () {
    audio.unlock();
    enterSandbox();
  });

  btnLevels.addEventListener('click', function () {
    audio.unlock();
    audio.playWoodTap();
    openLevelsModal();
  });

  btnJournal.addEventListener('click', function () {
    audio.unlock();
    audio.playPageFlip();
    exitPeekClearState(true);
    openJournalModal(currentLevelIdx);
  });

  function findItemIdxById(itemId) {
    if (!activeLevel || !activeLevel.items) return -1;
    for (var i = 0; i < activeLevel.items.length; i++) {
      if (activeLevel.items[i].id === itemId) return i;
    }
    return -1;
  }

  // 二阶非剧透线索：按实时物理光路状态自动指出本关最优先调节的光学器件（绝不读 verifiedSolution，绝不报精确度数）
  function resolveHintFocusIdx() {
    if (!activeLevel || !activeLevel.items || !activeLevel.items.length) return -1;
    var mode = activeLevel.evalMode;
    var tel = traceResult.telemetry;
    var pickId = (activeLevel.hint && activeLevel.hint.focusItem) || activeLevel.items[0].id;
    if (mode === 'l2_ball') {
      pickId = !tel.ballHit ? 'm1' : 'b1';
    } else if (mode === 'l3_tir') {
      pickId = !tel.tankHypHit ? 'm1' : (state.tankA_water ? 'tankA' : 'tankB');
    } else if (mode === 'l4_stream') {
      pickId = !tel.bottleHit ? 'm1' : 'bottle';
    } else if (mode === 'l5_fish') {
      pickId = state.tank_filled === false ? 'valve' : 'm1';
    } else if (mode === 'l6_prism') {
      pickId = (!traceResult.redBoxHit && !traceResult.algaeBlueHit) ? 'p1' : 'card';
    } else if (mode === 'l7_polar') {
      if (!tel.waterSurfaceHit || (!tel.isBrewster && !traceResult.glareHitPainting)) pickId = 'm1';
      else if (traceResult.glareResidual > 0.03) pickId = 'polA';
      else pickId = 'polB';
    } else if (mode === 'l8_periscope') {
      pickId = !tel.mirrorHit || Math.abs((state.m1_ang || 0) - 45) > 5 ? 'm1' : 'm2';
    } else if (mode === 'l9_rainbow') {
      pickId = !traceResult.redBoxHit ? 'p1' : 'm2';
    } else if (mode === 'l10_split') {
      if (!traceResult.windmillHit) pickId = 'b1';
      else pickId = !tel.mirrorHit ? 'bs1' : 'm1';
    } else if (mode === 'l11_dual_water') {
      if (!state.tankA_water) pickId = 'tankA';
      else if (!tel.tankHypHit) pickId = 'm1';
      else pickId = 'm2';
    } else if (mode === 'l12_finale') {
      if (!traceResult.redBoxHit && !traceResult.algaeBlueHit) pickId = 'p1';
      else if (traceResult.badBoxHit) pickId = 'card';
      else if (!state.tank_filled) pickId = 't1';
      else if (traceResult.streamLeaked || traceResult.streamEndX < 272 || traceResult.streamEndX > 336) pickId = 'w1';
      else pickId = 'polB';
    }
    var idx = findItemIdxById(pickId);
    return idx >= 0 ? idx : 0;
  }

  if (btnHint) {
    btnHint.addEventListener('click', function () {
      if (!activeLevel || !activeLevel.hint) return;
      audio.unlock();
      audio.playPageFlip();
      hintUsedThisLevel = true;
      // 三层渐进线索：1 看现象 -> 2 指出该动哪件 -> 3 完整做法 + 光锥
      hintStage = Math.min(3, hintStage + 1);
      btnHint.classList.remove('is-subtle', 'is-nudge');
      btnHint.classList.add('is-active');
      var fIdx = hintStage >= 2 ? resolveHintFocusIdx() : -1;
      var fName = (fIdx >= 0 && activeLevel.items[fIdx]) ? activeLevel.items[fIdx].name : '';
      var msg = hintStage === 1 ? (activeLevel.hint.observe || activeLevel.hint.text)
        : (hintStage === 2 ? ('先动动「' + fName + '」') : activeLevel.hint.text);
      var holdSec = hintStage === 1 ? 5.6 : (hintStage === 2 ? 4.4 : 8.5);
      anim.hintTimer = holdSec;
      anim.hintFocusTimer = fIdx >= 0 ? holdSec : 0;
      uiOverlay.hintFocusIdx = fIdx;
      uiOverlay.hintShowCones = hintStage === 3;
      showToast('【线索 ' + hintStage + '/3】' + msg, 'hint', holdSec * 1000);
    });
  }

  if (btnMaster) {
    btnMaster.addEventListener('click', function () {
      audio.unlock();
      audio.playWoodTap();
      toggleMasterBlind(false);
    });
  }
  if (btnMasterModal) {
    btnMasterModal.addEventListener('click', function () {
      audio.unlock();
      audio.playWoodTap();
      toggleMasterBlind(true);
    });
  }

  function updateMuteBtn() {
    btnMute.textContent = audio.isMuted() ? '静音' : '声效';
  }
  btnMute.addEventListener('click', function () {
    audio.unlock();
    var next = !audio.isMuted();
    audio.setMuted(next);
    progress.muted = next;
    saveProgress();
    updateMuteBtn();
  });

  btnPrevItem.addEventListener('click', function () { audio.unlock(); cycleItem(-1); });
  btnNextItem.addEventListener('click', function () { audio.unlock(); cycleItem(1); });
  btnWater.addEventListener('click', function () { audio.unlock(); toggleSelectedWater(); });
  btnNormal.addEventListener('click', function () {
    audio.unlock();
    showNormal = !showNormal;
    audio.playWoodTap();
    retraceAndSyncUI();
  });
  btnReset.addEventListener('click', function () {
    audio.unlock();
    audio.playWoodTap();
    exitPeekClearState(true);
    if (activeLevel.isSandbox) {
      enterSandbox(activeLevel.presetKey);
    } else {
      appMode = 'playing';
      loadLevel(currentLevelIdx);
    }
  });

  if (btnPeekLight) {
    btnPeekLight.addEventListener('click', function () {
      audio.playWoodTap();
      modalClear.classList.add('hidden');
      uiOverlay.peekingClear = true;
      if (btnResumeClear) {
        btnResumeClear.textContent = '返回结算卡';
        btnResumeClear.classList.remove('hidden');
      }
    });
  }
  if (btnResumeClear) {
    btnResumeClear.addEventListener('click', function () {
      audio.playWoodTap();
      if (activeLevel && activeLevel.isSandbox) {
        exitPeekClearState(false);
        return;
      }
      uiOverlay.peekingClear = false;
      btnResumeClear.classList.add('hidden');
      modalClear.classList.remove('hidden');
    });
  }
  document.getElementById('btn-open-journal-clear').addEventListener('click', function () {
    audio.playPageFlip();
    resumeClearAfterJournal = true;
    uiOverlay.peekingClear = false;
    if (btnResumeClear) btnResumeClear.classList.add('hidden');
    openJournalModal(currentLevelIdx);
  });
  document.getElementById('btn-replay').addEventListener('click', function () {
    audio.playWoodTap();
    resumeClearAfterJournal = false;
    uiOverlay.peekingClear = false;
    if (btnResumeClear) btnResumeClear.classList.add('hidden');
    hideAllModals();
    appMode = 'playing';
    loadLevel(currentLevelIdx);
  });
  document.getElementById('btn-next-level').addEventListener('click', function () {
    audio.playWoodTap();
    resumeClearAfterJournal = false;
    uiOverlay.peekingClear = false;
    if (btnResumeClear) btnResumeClear.classList.add('hidden');
    hideAllModals();
    if (currentLevelIdx < LevelsMod.LEVELS.length - 1) {
      appMode = 'playing';
      loadLevel(currentLevelIdx + 1);
    } else {
      openGradModal();
    }
  });

  var closeBtns = document.querySelectorAll('.modal-close, [data-close]');
  for (var ci = 0; ci < closeBtns.length; ci++) {
    closeBtns[ci].addEventListener('click', function (e) {
      audio.playWoodTap();
      var targetId = e.currentTarget.getAttribute('data-close');
      closeModalById(targetId);
    });
  }

  // 点击暗色遮罩背景优雅关闭选关/手账/结业弹窗
  var backdropModals = [modalLevels, modalJournal, modalGrad];
  for (var bm = 0; bm < backdropModals.length; bm++) {
    (function (mEl) {
      mEl.addEventListener('click', function (e) {
        if (e.target === mEl) {
          audio.playWoodTap();
          closeModalById(mEl.id);
        }
      });
    })(backdropModals[bm]);
  }

  var sbPresetBtns = document.querySelectorAll('.sb-btn-preset[data-preset]');
  for (var spi = 0; spi < sbPresetBtns.length; spi++) {
    sbPresetBtns[spi].addEventListener('click', function (e) {
      audio.unlock();
      audio.playWoodTap();
      enterSandbox(e.currentTarget.getAttribute('data-preset'));
    });
  }
  if (btnSbDrawer) {
    btnSbDrawer.addEventListener('click', function () {
      audio.unlock();
      audio.playWoodTap();
      setSandboxDrawerOpen(!sandboxDrawerOpen);
    });
  }
  if (btnSbSource) {
    btnSbSource.addEventListener('click', function () {
      audio.unlock();
      audio.playWoodTap();
      selectedIdx = SOURCE_IDX;
      retraceAndSyncUI();
    });
  }
  if (btnSbUndo) {
    btnSbUndo.addEventListener('click', function () {
      audio.unlock();
      undoSandboxAction();
    });
  }
  if (btnSbPostcard) {
    btnSbPostcard.addEventListener('click', function () {
      audio.unlock();
      enterSandboxPostcard();
    });
  }
  if (btnSbBeam) {
    btnSbBeam.addEventListener('click', function () {
      audio.unlock();
      toggleSandboxBeamMode();
    });
  }
  var sbBtns = document.querySelectorAll('.sb-btn[data-add]');
  for (var si = 0; si < sbBtns.length; si++) {
    sbBtns[si].addEventListener('click', function (e) {
      audio.unlock();
      addSandboxItem(e.currentTarget.getAttribute('data-add'));
    });
  }
  btnSbDel.addEventListener('click', function () {
    audio.unlock();
    removeSelectedSandboxItem();
  });

  // ==================== 11. 物理生活化小剧场隐患预警与 1.2s 蓄能主循环 ====================
  var HAZARD_PREWARN = {
    cat: '橘猫要拉帘挡光啦 · {s}秒',
    newspaper: '旧报纸快晒冒烟啦 · {s}秒',
    dove: '白鸽被光晃眨眼啦 · {s}秒',
    leak: '水柱太弯半路漏光 · {s}秒',
    overflow: '水花溅向插座盒啦 · {s}秒',
    puffer: '河豚气鼓鼓吐泡啦 · {s}秒',
    overexpose: '相纸要晒过曝啦 · {s}秒',
    orchid_bright: '幽兰怕晒快调柔光 · {s}秒'
  };

  var HAZARD_TIPS = {
    cat: '橘猫拍下百叶帘，圆镜已轻退',
    newspaper: '旧报纸烤出焦香，水球已挪开',
    dove: '窗沿白鸽扑翅飞起，圆镜轻退',
    leak: '水柱急弯漏了光，水压已轻调',
    overflow: '水柱溅湿插座边，水压已收缓',
    puffer: '鼓腮河豚吹起泡泡，圆镜轻退',
    overexpose: '强光晒白了相纸，棱镜已退开',
    orchid_bright: '强光晒蔫了幽兰，偏振已回柔'
  };

  var HAZARD_DUR = {
    newspaper: 2.2,
    overexpose: 3.2,
    cat: 1.8,
    dove: 1.8,
    leak: 1.8,
    overflow: 1.8,
    puffer: 1.8,
    orchid_bright: 1.8
  };

  var rafId = 0;
  var lastTime = 0;
  var elapsed = 0;
  var isBackgroundPaused = false;

  // 验证局部回弹目标是否安全（既脱离隐患，又绝不误送通关）
  function isSafeReboundTarget(key, val) {
    var prev = state[key];
    state[key] = val;
    Optics.traceScene(activeLevel, state, reboundProbe);
    state[key] = prev;
    return !reboundProbe.hazardType && !reboundProbe.mainTargetHit;
  }

  // 为引发隐患的单一摆件计算安全局部回弹目标（先干净中断当次拖拽/滑块，杜绝按住滑块假回弹 Bug）
  function startLocalRebound(haz) {
    if (rebound.active) return;
    var key = '';
    var toVal = 0;
    if (haz === 'cat') {
      if (activeLevel.evalMode === 'l10_split' && state.m1_ang !== undefined) {
        var candM10 = Optics.clamp(state.m1_ang - 16.0, 15, 100);
        if (isSafeReboundTarget('m1_ang', candM10)) {
          key = 'm1_ang';
          toVal = candM10;
        } else if (isSafeReboundTarget('m1_ang', activeLevel.initialState.m1_ang)) {
          key = 'm1_ang';
          toVal = activeLevel.initialState.m1_ang;
        } else if (state.bs1_ang !== undefined) {
          key = 'bs1_ang';
          toVal = activeLevel.initialState.bs1_ang;
        }
      } else if (state.bs1_ang !== undefined) {
        key = 'bs1_ang';
        toVal = activeLevel.initialState.bs1_ang;
      } else if (state.m1_ang !== undefined) {
        key = 'm1_ang';
        var candCat = Optics.clamp(state.m1_ang - 14.0, 0, 90);
        toVal = isSafeReboundTarget('m1_ang', candCat) ? candCat : activeLevel.initialState.m1_ang;
      }
    } else if (haz === 'newspaper' && state.ball_x !== undefined) {
      var candX = Optics.clamp(state.ball_x - 36, 126, 232);
      key = 'ball_x';
      toVal = isSafeReboundTarget('ball_x', candX) ? candX : 126;
    } else if (haz === 'dove' && state.m1_ang !== undefined) {
      key = 'm1_ang';
      toVal = activeLevel.initialState.m1_ang;
    } else if (haz === 'overflow' && state.v0 !== undefined) {
      key = 'v0';
      toVal = activeLevel.id === 12 ? 127.0 : 122.5;
    } else if (haz === 'leak' && state.v0 !== undefined) {
      key = 'v0';
      if (activeLevel.id === 12) {
        toVal = 127.0;
      } else {
        toVal = isSafeReboundTarget('v0', 75.0) ? 75.0 : 122.5;
      }
    } else if (haz === 'puffer') {
      if (activeLevel.evalMode === 'l11_dual_water' && state.m2_ang !== undefined) {
        key = 'm2_ang';
        toVal = activeLevel.initialState.m2_ang;
      } else if (state.m1_ang !== undefined) {
        key = 'm1_ang';
        var candPuf = Optics.clamp(state.m1_ang + 8.0, 15, 75);
        toVal = isSafeReboundTarget('m1_ang', candPuf) ? candPuf : 31.0;
      }
    } else if (haz === 'overexpose' && state.p_rot !== undefined) {
      key = 'p_rot';
      var candP = state.p_rot <= 38.0
        ? Optics.clamp(state.p_rot - 11.0, -10, 80)
        : Optics.clamp(state.p_rot + 10.0, -10, 80);
      toVal = isSafeReboundTarget('p_rot', candP) ? candP : activeLevel.initialState.p_rot;
    } else if (haz === 'orchid_bright') {
      var polKey = state.polB_ang !== undefined ? 'polB_ang' : (state.pol_ang !== undefined ? 'pol_ang' : '');
      if (polKey) {
        key = polKey;
        var curP = Optics.normDeg(state[polKey]) % 180;
        toVal = curP <= 90 ? 36.0 : 144.0;
      }
    }
    if (!key || state[key] === undefined) return;
    if (Math.abs(state[key] - toVal) < 0.4) return;
    rebound.active = true;
    rebound.key = key;
    rebound.from = state[key];
    rebound.to = toVal;
    rebound.t = 0;
    rebound.dur = 0.9;
    audio.playReboundWhoosh();
  }

  function tick(now) {
    if (isBackgroundPaused) {
      rafId = 0;
      return;
    }
    var rawFrameMs = lastFrameWallMs ? Math.max(1, now - lastFrameWallMs) : 16.7;
    lastFrameWallMs = now;
    if (!lastTime) lastTime = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    var modalOpen = hasOpenModal();
    // 轻量滚动帧耗监控：连续 20 帧 > 36ms 且当前渲染 DPR > 1.25 时自动平滑降档至 1.25 并重建离屏缓存
    if (!modalOpen && rawFrameMs < 250) {
      if (rawFrameMs > 36 && view.dpr > 1.25) {
        slowFrameStreak++;
        if (slowFrameStreak >= 20) {
          dprCap = 1.25;
          slowFrameStreak = 0;
          resizeViewport();
        }
      } else if (rawFrameMs <= 36) {
        slowFrameStreak = 0;
      }
    }

    if (uiOverlay.detentFlash > 0) {
      uiOverlay.detentFlash = Math.max(0, uiOverlay.detentFlash - dt * 3.5);
    }
    if (anim.miracleFlash > 0) {
      anim.miracleFlash = Math.max(0, anim.miracleFlash - dt / 0.14);
    }
    if (anim.hintTimer > 0) {
      anim.hintTimer = Math.max(0, anim.hintTimer - dt);
      if (anim.hintTimer <= 0 && anim.hintFocusTimer <= 0 && btnHint) {
        btnHint.classList.remove('is-active');
      }
    }
    if (anim.hintFocusTimer > 0) {
      anim.hintFocusTimer = Math.max(0, anim.hintFocusTimer - dt);
      if (anim.hintFocusTimer <= 0) {
        uiOverlay.hintFocusIdx = -1;
        if (anim.hintTimer <= 0 && btnHint) {
          btnHint.classList.remove('is-active');
        }
      }
    }

    // 第 1 关沿槽金色光珠与中心拖移环轻脉冲持久化：在玩家真正完成沿槽移动镜座前始终柔和保留
    if (appMode === 'playing' && activeLevel && activeLevel.id === 1 && !modalOpen) {
      var prevUnder4 = l1EnterElapsed < 4.0;
      l1EnterElapsed += dt;
      if (prevUnder4 && l1EnterElapsed >= 4.0 && !l1Interacted) {
        syncOpeningCue();
      }
      var slotTarget = l1MovedSlot ? 0 : 1.0;
      var knobTarget = (!l1Rotated && l1EnterElapsed < 8.0) ? 1.0 : 0;
      uiOverlay.l1SlotPulse += (slotTarget - uiOverlay.l1SlotPulse) * Math.min(1, dt * 6);
      uiOverlay.l1KnobPulse += (knobTarget - uiOverlay.l1KnobPulse) * Math.min(1, dt * 6);
    } else {
      uiOverlay.l1SlotPulse = 0;
      uiOverlay.l1KnobPulse = 0;
    }

    // L1-L5 若 22 秒未过关则轻脉冲温和提醒「线索」铜章
    if (appMode === 'playing' && activeLevel && !activeLevel.isSandbox && !modalOpen && !levelClearedOnce) {
      levelElapsedSec += dt;
      if (activeLevel.id <= 5 && !hintUsedThisLevel && levelElapsedSec >= 22.0 && btnHint && !btnHint.classList.contains('is-nudge')) {
        btnHint.classList.remove('is-subtle');
        btnHint.classList.add('is-nudge');
      }
    }

    var renderDt = dt;
    if (appMode !== 'title' && activeLevel && activeLevel.items && uiOverlay.tankLevels) {
      // 正篇/自由窗台玻璃槽平滑水位过渡动画
      for (var tl = 0; tl < activeLevel.items.length; tl++) {
        var tItem = activeLevel.items[tl];
        if (tItem.kind === 'glassTank' && tItem.fillKey && !tItem.levelKey) {
          var targetLvl = state[tItem.fillKey] ? 1 : 0;
          var curLvl = uiOverlay.tankLevels[tItem.fillKey];
          if (curLvl === undefined) curLvl = targetLvl;
          uiOverlay.tankLevels[tItem.fillKey] = curLvl + (targetLvl - curLvl) * Math.min(1, dt * 8.5);
        }
      }
    }
    if (appMode === 'title') {
      updateIntro(dt);
    } else if (appMode === 'clearing') {
      // 通关 0.55s 星尘绽放按真实墙钟时间（带上限 0.18s 保护）稳定推进，确保软渲染与低端机丝滑一致
      var bloomDt = Math.min(0.18, Math.max(0.001, rawFrameMs / 1000));
      renderDt = Math.min(0.10, bloomDt);
      anim.clearBloom = Math.min(1, anim.clearBloom + bloomDt / 0.55);
      if (anim.clearBloom >= 1) {
        finishClearBloom();
      }
    } else if (appMode === 'playing' && !modalOpen) {
      continuousStopped = false;

      // 0. 0.9s 三次缓动柔和局部回弹插值
      if (rebound.active) {
        rebound.t += dt;
        var u = Math.min(1, rebound.t / rebound.dur);
        var ease = 1 - Math.pow(1 - u, 3);
        state[rebound.key] = rebound.from + (rebound.to - rebound.from) * ease;
        if (u >= 1) {
          state[rebound.key] = rebound.to;
          rebound.active = false;
        }
        retraceAndSyncUI();
      }

      // 1. 风铃清音彩蛋反馈
      if (traceResult.chimeHit && !lastChimeHitState) {
        audio.playGlassChime(1.0);
      }
      lastChimeHitState = traceResult.chimeHit;

      // 1B. 橘猫两段式反应（L1 与 L10 完全一致）：前 0.35s 警觉抖耳+轻声警告喵 -> 持续照射拍下真实木百叶帘遮光
      var haz = traceResult.hazardType;
      if (haz === 'cat' && state._touched && !rebound.active) {
        anim.catAlertTime += dt;
        if (!anim.catWarnPlayed) {
          anim.catWarnPlayed = true;
          audio.playCatWarnMeow();
        }
        if (anim.catAlertTime >= 0.35 && !state._catCurtain) {
          state._catCurtain = true;
          audio.playCatBlindClatter();
          retraceAndSyncUI();
        }
      } else {
        anim.catAlertTime = Math.max(0, anim.catAlertTime - dt * 2.4);
        if (anim.catAlertTime < 0.04) anim.catWarnPlayed = false;
      }

      // 1C. 近靶 35px 生命预热预览泛音（八音盒星点预热触发）
      var musicWarmNow = false;
      if (activeLevel.targets && traceResult.targetWarmth) {
        for (var tw = 0; tw < activeLevel.targets.length && tw < 8; tw++) {
          if (activeLevel.targets[tw].kind === 'musicbox' && !traceResult.mainTargetHit && traceResult.targetWarmth[tw] >= 0.35) {
            musicWarmNow = true;
            break;
          }
        }
      }
      if (musicWarmNow && !lastMusicPrewarm && state._touched) {
        audio.playPrewarmHarmonic();
      }
      lastMusicPrewarm = musicWarmNow;

      // 1D. 光学临界奇观谐振触发（布鲁斯特消光 / 水球焦散点燃风车 / 水流全反锁光 / 重火石分光入位）
      if (state._touched) {
        var evMode = activeLevel.evalMode;
        var telNow = traceResult.telemetry;
        var brewNow = evMode === 'l7_polar' && (!!telNow.isBrewster || (traceResult.glareHitPainting && traceResult.glareResidual <= 0.03));
        if (brewNow && !lastMiracleState.brewster) {
          triggerMiracleFlash(164, 224);
        }
        lastMiracleState.brewster = brewNow;

        var focusNow = (evMode === 'l2_ball' && state.ball_filled !== false && traceResult.ballFocusHits >= 10) ||
          (evMode === 'l10_split' && traceResult.windmillHit);
        if (focusNow && !lastMiracleState.focus) {
          var wmT = activeLevel.targets && activeLevel.targets[0];
          triggerMiracleFlash(wmT ? wmT.x : 180, wmT ? wmT.y : 260);
        }
        lastMiracleState.focus = focusNow;

        var streamLockNow = (evMode === 'l4_stream' || evMode === 'l12_finale') &&
          traceResult.streamBounces >= 1 && !traceResult.streamLeaked &&
          activeLevel.targets && activeLevel.targets.some(function (tg) {
            return tg.kind === 'moss' && traceResult.streamEndX >= tg.xMin && traceResult.streamEndX <= tg.xMax;
          });
        if (streamLockNow && !lastMiracleState.streamLock) {
          triggerMiracleFlash(304, 380);
        }
        lastMiracleState.streamLock = streamLockNow;

        var specNow = (evMode === 'l6_prism' || evMode === 'l9_rainbow' || evMode === 'l12_finale') &&
          traceResult.redBoxHit && !traceResult.badBoxHit && traceResult.algaeBlueHit;
        if (specNow && !lastMiracleState.spectrum) {
          var dbT = activeLevel.targets && activeLevel.targets[0];
          triggerMiracleFlash(dbT ? dbT.x : 324, dbT ? (0.5 * (dbT.yMin + dbT.yMax)) : 320);
        }
        lastMiracleState.spectrum = specNow;
      }

      // 2. 自动救援前清晰预警（倒计时读秒+画布预警环，满条先中断拖拽再干净回退）
      if (anim.hazardCooldown > 0) anim.hazardCooldown -= dt;
      haz = traceResult.hazardType;
      var nowMs = performance.now();
      var activeGesture = (drag.pointerId !== -1 || vernierPtr !== -1 || (haz === 'overexpose' && nowMs - lastCardTouchMs < 650));
      var hazRate = activeGesture ? 0.25 : 1.0;
      var hazDur = HAZARD_DUR[haz] || 1.8;

      if (haz && state._touched && !rebound.active && anim.hazardCooldown <= 0) {
        if (haz === 'newspaper') {
          anim.scorchProgress = Math.min(1, anim.scorchProgress + (dt * hazRate) / hazDur);
          anim.hazardMeter = anim.scorchProgress;
        } else {
          anim.scorchProgress = Math.max(0, anim.scorchProgress - dt * 1.4);
          anim.hazardMeter = Math.min(1, anim.hazardMeter + (dt * hazRate) / hazDur);
        }

        if (anim.hazardMeter >= 1) {
          levelHadHazard = true;
          anim.hazardCooldown = 3.0;
          anim.hazardFlash = 0.9;
          anim.hazardMeter = 0;
          if (haz === 'newspaper') anim.scorchProgress = 0;
          // 即使玩家手指按住滑块/画布，也先干净中断本次手势，确保局部回弹真实执行
          clearCanvasDrag();
          clearVernierDrag();
          stopHoldRepeat();
          audio.playHazardFoley(haz);
          showToast(HAZARD_TIPS[haz] || '光路触发居家隐患，摆件已轻退', 'danger', 2800);
          startLocalRebound(haz);
        } else if (anim.hazardMeter >= 0.20) {
          var remSec = Math.max(1, Math.ceil((1 - anim.hazardMeter) * hazDur));
          var tpl = HAZARD_PREWARN[haz] || '光束正靠近隐患 · {s}秒';
          var warnMsg = tpl.replace('{s}', String(remSec));
          if (toastKind !== 'warn' || toastEl.textContent !== warnMsg || !toastEl.classList.contains('show')) {
            showToast(warnMsg, 'warn', 0);
          }
        }
      } else {
        anim.scorchProgress = Math.max(0, anim.scorchProgress - dt * 1.6);
        anim.hazardMeter = Math.max(0, anim.hazardMeter - dt * 2.0);
        if (!haz && toastKind === 'warn') {
          clearToast();
        }
      }
      if (anim.hazardFlash > 0) anim.hazardFlash = Math.max(0, anim.hazardFlash - dt);

      // 橘猫拉帘脱险后平滑卷起恢复打盹
      if (state._catCurtain && haz !== 'cat' && anim.hazardFlash <= 0.05 && !rebound.active) {
        state._catCurtain = false;
        retraceAndSyncUI();
      }

      // 3. 目标达标 1.2s 稳态蓄能 + 玻璃琴 3 阶蓄能音 -> 进入 0.55s 通关光影绽放演出
      if (traceResult.mainTargetHit && !haz) {
        if (toastKind === 'danger' || toastKind === 'warn') clearToast();
        anim.charge = Math.min(1, anim.charge + dt / 1.2);
        var stepNow = anim.charge >= 0.75 ? 3 : (anim.charge >= 0.50 ? 2 : (anim.charge >= 0.25 ? 1 : 0));
        if (stepNow > anim.lastChargeStep && anim.charge < 1) {
          audio.playChargeStep(stepNow - 1);
          anim.lastChargeStep = stepNow;
        }
        if (anim.charge >= 1) {
          startClearBloom();
        }
      } else {
        anim.charge = Math.max(0, anim.charge - dt * 1.8);
        if (anim.charge < 0.08) anim.lastChargeStep = 0;
      }

      // 4. 连续音频调制（水流、水流弯曲漏光溅水支路、焦灼嘶嘶声、偏振两级门控柔燥与清音）
      var glareClearNow = activeLevel.evalMode === 'l7_polar' && traceResult.glareHitPainting && traceResult.glareResidual <= 0.03;
      audio.updateContinuous({
        chargeProgress: anim.charge,
        streamActive: activeLevel.evalMode === 'l4_stream' || ((activeLevel.evalMode === 'l12_finale' || activeLevel.evalMode === 'l8_finale') && !!state.tank_filled),
        streamV0: state.v0 || 80,
        streamLeaked: !!traceResult.streamLeaked,
        scorchLevel: anim.scorchProgress,
        glareLevel: activeLevel.evalMode === 'l7_polar' ? traceResult.glareResidual : 0,
        glareJustCleared: glareClearNow && !lastGlareClearState
      });
      lastGlareClearState = glareClearNow;
    } else if (!continuousStopped) {
      audio.stopContinuous();
      continuousStopped = true;
    }

    // 弹窗打开时降低背景画布重绘频次节省功耗；活跃游玩态与标题舞台全速 60fps 推进
    if (modalOpen && appMode !== 'title') {
      modalRenderSkip = (modalRenderSkip + 1) % 3;
      if (modalRenderSkip === 0) {
        renderer.render(ctx, view, activeLevel, state, traceResult, anim, uiOverlay, renderDt * 3, elapsed);
      }
    } else {
      modalRenderSkip = 0;
      renderer.render(ctx, view, activeLevel, state, traceResult, anim, uiOverlay, renderDt, elapsed);
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || isBackgroundPaused) return;
    lastTime = 0;
    lastFrameWallMs = 0;
    slowFrameStreak = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = 0;
    lastFrameWallMs = 0;
    slowFrameStreak = 0;
  }

  // ==================== 12. 三重后台静默生命周期 (visibilitychange + pagehide + blur) ====================
  function handleBackgroundPause() {
    isBackgroundPaused = true;
    stopLoop();
    stopHoldRepeat();
    clearCanvasDrag();
    clearVernierDrag();
    clearToast();
    audio.pauseForBackground();
  }

  function handleForegroundResume() {
    if (document.hidden) return;
    isBackgroundPaused = false;
    audio.resumeFromBackground();
    startLoop();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) handleBackgroundPause();
    else handleForegroundResume();
  });
  window.addEventListener('pagehide', handleBackgroundPause);
  window.addEventListener('blur', handleBackgroundPause);
  window.addEventListener('pageshow', handleForegroundResume);
  window.addEventListener('focus', handleForegroundResume);

  // ==================== 13. 启动初始化 ====================
  window.addEventListener('resize', resizeViewport);
  window.addEventListener('orientationchange', resizeViewport);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resizeViewport);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeViewport).observe(canvas);
  }

  if (progress.muted) audio.setMuted(true);
  updateMuteBtn();
  enterIntro();
  startLoop();
})();

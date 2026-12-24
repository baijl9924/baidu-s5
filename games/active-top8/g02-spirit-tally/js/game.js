/* Spirit Tally - Main Game Engine, 60fps Canvas Renderer & Chain Scorer (ES5 Strict) */
(function (global) {
  'use strict';

  var Data = global.SpiritData;
  var Audio = global.SpiritAudio;

  var STORAGE_KEY_SETTINGS = 'spirit_tally_settings_v1';
  var STORAGE_KEY_RECORD = 'spirit_tally_record_v1';
  var STORAGE_KEY_GUIDE = 'spirit_tally_guide_done_v1';
  var memStorage = {};

  function getAllowedStorage() {
    try {
      var info = global.appInfo;
      if (info && (!Array.isArray(info.rights) || info.rights.indexOf(4) === -1)) {
        return null;
      }
      var st = global.localStorage;
      if (st && typeof st.getItem === 'function' && typeof st.setItem === 'function') {
        return st;
      }
    } catch (e) {}
    return null;
  }

  function safeStorageGet(key) {
    var st = getAllowedStorage();
    if (st) {
      try {
        var val = st.getItem(key);
        if (val !== null && val !== undefined) {
          return val;
        }
      } catch (e) {}
    }
    return memStorage.hasOwnProperty(key) ? memStorage[key] : null;
  }

  function safeStorageSet(key, val) {
    memStorage[key] = val;
    var st = getAllowedStorage();
    if (st) {
      try {
        st.setItem(key, val);
      } catch (e) {}
    }
  }

  function loadJson(key, fallback) {
    var raw = safeStorageGet(key);
    if (!raw) {
      return fallback;
    }
    try {
      var parsed = JSON.parse(raw);
      return parsed || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, obj) {
    try {
      safeStorageSet(key, JSON.stringify(obj));
    } catch (e) {}
  }

  /* Settings & Best Record */
  var settings = loadJson(STORAGE_KEY_SETTINGS, {
    sound: true,
    fastMode: false,
    reduceShake: false,
    reduceFlash: false
  });

  function normalizeRecord(rec) {
    var r = (rec && typeof rec === 'object') ? rec : {};
    return {
      bestStage: Math.max(0, Number(r.bestStage) || 0),
      bestHand: Math.max(0, Number(r.bestHand) || 0),
      bestScore: Math.max(0, Number(r.bestScore) || 0),
      clears: Math.max(0, Number(r.clears) || 0)
    };
  }

  var bestRecord = normalizeRecord(loadJson(STORAGE_KEY_RECORD, {
    bestStage: 0,
    bestHand: 0,
    bestScore: 0,
    clears: 0
  }));

  var guideDone = (safeStorageGet(STORAGE_KEY_GUIDE) === '1');

  /* DOM Cache */
  var dom = {};
  function cacheDom() {
    var ids = [
      'stage', 'game-canvas', 'fx-canvas',
      'screen-title', 'screen-play', 'screen-shop', 'screen-result',
      'btn-title-mute', 'btn-title-settings', 'btn-start', 'btn-title-hands', 'title-best-record',
      'hud-stage-pill', 'btn-hands', 'btn-mute', 'btn-settings',
      'dealer-card', 'hud-dealer-name', 'hud-dealer-rule', 'hud-dealer-quote', 'hud-coins', 'hud-aura',
      'progress-track', 'progress-fill', 'progress-threshold', 'hud-score', 'hud-target', 'hud-sealed-banner',
      'talisman-strip', 'talisman-inspector', 'insp-name', 'insp-lore', 'insp-desc',
      'btn-tal-left', 'btn-tal-right', 'btn-tal-sell', 'btn-tal-close',
      'score-machine', 'hud-hand-name', 'hud-hand-level', 'btn-oath', 'equation-row',
      'oath-confirm-bar', 'oath-confirm-text', 'btn-oath-cancel',
      'desktop-rail-extras', 'desktop-hand-ref-list', 'btn-rail-hands',
      'eq-chips-box', 'eq-mult-box', 'eq-total-box',
      'hud-chips', 'hud-mult', 'hud-hand-total', 'hud-total-tag',
      'table-open-zone', 'speedup-pill',
      'first-hand-guide', 'guide-step-badge', 'guide-text', 'guide-s1', 'guide-s2', 'guide-s3', 'btn-guide-hands', 'btn-guide-next', 'btn-guide-skip',
      'fate-popover', 'fate-target-info', 'btn-fate-cancel',
      'btn-fate-minus', 'btn-fate-plus', 'btn-fate-suit', 'fate-suit-label', 'fate-suit-cta', 'btn-fate-jade',
      'hud-deck', 'hud-selected', 'btn-recommend', 'btn-sort', 'btn-clear',
      'btn-reroll', 'hud-rerolls', 'btn-play', 'hud-plays', 'btn-fate', 'hud-fate-aura',
      'shop-bounty-text', 'shop-coins', 'btn-shop-hands', 'btn-shop-settings',
      'shop-next-title', 'shop-next-target', 'shop-next-rule', 'shop-next-taunt', 'shop-tal-count',
      'shop-talisman-strip', 'shop-talisman-inspector', 'shop-insp-name', 'shop-insp-lore', 'shop-insp-desc',
      'btn-shop-tal-left', 'btn-shop-tal-right', 'btn-shop-tal-sell', 'btn-shop-tal-close',
      'shop-talismans-grid', 'shop-consumables-grid',
      'btn-shop-refresh', 'btn-shop-next',
      'result-badge', 'result-title', 'result-desc',
      'res-stage', 'res-best-hand', 'res-total-score', 'res-tal-count',
      'btn-endless', 'btn-restart', 'btn-back-title',
      'modal-settings', 'btn-settings-close', 'sw-audio', 'sw-fast', 'sw-reduce-shake', 'sw-reduce-flash',
      'btn-settings-restart', 'btn-settings-resume',
      'modal-hands', 'btn-hands-close', 'hands-guide-list',
      'modal-jade-reveal', 'btn-jade-close', 'btn-jade-ok', 'jade-reveal-cards',
      'modal-deck', 'btn-deck-close', 'deck-summary-bar', 'deck-suits-grid', 'deck-jades-grid',
      'hud-tooltip', 'toast-banner'
    ];
    var i;
    for (i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }
  }

  /* Game State */
  var state = {
    screen: 'title',     /* 'title' | 'play' | 'shop' | 'result' */
    phase: 'idle',       /* 'idle' | 'playing' | 'dice' | 'scoring' | 'transition' */
    stage: 1,
    stageConfig: Data.getStageConfig(1),
    endlessMode: false,
    stageScore: 0,
    displayScore: 0,
    thresholdBroken: false,
    playsLeft: 4,
    rerollsLeft: 3,
    stagePlaysMade: 0,
    stageRerollsUsed: 0,
    stageDiceUsed: 0,
    oathActive: false,
    oathArmed: false,
    oathClears: 0,
    guideStep: 0,
    thunderBreaks: 0,
    thunderTriggeredThisStage: false,
    resonatingSlots: [],
    lastHandQuoted: false,
    aura: 2,
    coins: 4,
    sealedSuit: null,
    sortMode: 'rank',    /* 'rank' | 'suit' */

    masterDeck: [],
    drawPile: [],
    discardPile: [],
    hand: [],            /* Array of tile objects */
    selectedUids: {},    /* uid -> true */
    playedTiles: [],     /* Currently displayed in scoring tray */
    scoringUidMap: {},

    handLevels: Data.createInitialHandLevels(),
    talismans: [],       /* Array of { id } */
    snowballMult: Data.SNOWBALL_INIT,
    inspectedTalIdx: -1,
    hintsLeft: 1,
    hintsMax: 1,
    hintedUids: {},

    curChips: 0,
    curMult: 0,
    curHandTotal: 0,
    shownChips: 0,
    shownMult: 0,
    shownHandTotal: 0,
    dispChips: 0,
    dispMult: 0,
    dispHandTotal: 0,
    bestHandScore: 0,
    totalRunScore: 0,

    /* Shop */
    shopTalismans: [],
    shopConsumables: [],
    shopRefreshCount: 0,
    shopTotalRefreshes: 0,
    shopWhisperIdx: 0,
    shopUseStageWhisper: true,
    lastBountyText: '',

    /* Fate Dice */
    fateOpen: false,
    fateTargetUid: null
  };

  /* Canvas & Visual Engine State */
  var canvas = null;
  var ctx = null;
  var fxCanvas = null;
  var fxCtx = null;
  var stageW = 390;
  var stageH = 844;
  var dpr = 1;
  var feltPattern = null;
  var scanlinePattern = null;
  var bgCacheCanvas = null;
  var fxCanvasDirty = false;
  var cachedTableRect = null;
  var cachedScoreMachineRect = null;
  var oathArmTimer = null;

  var animTime = 0;
  var lastFrameTs = 0;
  var trauma = 0;
  var _shakeT = 0;
  var hitstopTimer = 0;
  var flashAlpha = 0;
  var flashColor = '#fae094';
  var lastFlashMs = 0;
  var borderPulseAlpha = 0;
  var blazingSparkTimer = 0;
  var floatStaggerDir = 1;

  var tileVisuals = {};  /* uid -> { x, y, tx, ty, rot, trot, sx, sy, vsx, vsy, glow, hover, alpha, flash, nx, ny, targetNx, targetNy, dealDelay, dealIdx, dealSoundPlayed, isDealing } */
  var hoveredUid = null;
  var pointerStageX = 0;
  var pointerStageY = 0;
  var swipeActive = false;
  var swipeMode = 'select';
  var swipeVisited = {};
  var activePointerId = null;
  var swipeCapWarned = false;
  var holdSpeedupPointer = false;
  var holdSpeedupKey = false;
  var lastSpeedupShown = false;
  var inStageClearHold = false;
  var stageClearHoldElapsed = 0;
  var inDefeatHold = false;
  var defeatHoldElapsed = 0;
  var pendingThresholdBreak = false;
  var pendingBreakSlamY = 0;
  var pendingBreakMinY = 0;
  var lastSlamTimeMs = 0;
  var stageBreakAudioTimer = null;
  var jadeRevealAudioTimer = null;
  var rafId = null;

  var titleShowcaseTiles = [];
  var dustMotes = [];
  var particles = [];
  var floatingTexts = [];
  var discardGhosts = [];
  var fateDieAnim = null;

  /* Scoring Queue & Input Transition Lock */
  var scoringQueue = [];
  var scoringWait = 0;
  var scoringStepCount = 0;
  var scoringStartedMs = 0;
  var scoringSlammed = false;
  var activeScoringResolution = null;
  var inputLockUntilMs = 0;
  var bootComplete = false;
  var toastTimer = null;
  var hudTooltipTimer = null;

  function lockInputsFor(ms) {
    var until = Date.now() + (ms || 350);
    if (until > inputLockUntilMs) {
      inputLockUntilMs = until;
    }
  }

  function isInputLocked() {
    return Date.now() < inputLockUntilMs;
  }

  /* ==================== HELPERS ==================== */
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fmtNum(n) {
    if (n === null || n === undefined || isNaN(n)) {
      return '0';
    }
    var sign = n < 0 ? '-' : '';
    var absN = Math.abs(n);
    if (absN >= 1000000000000) {
      return sign + (absN / 1000000000000).toFixed(2).replace(/\.?0+$/, '') + '兆';
    }
    if (absN >= 100000000) {
      return sign + (absN / 100000000).toFixed(2).replace(/\.?0+$/, '') + '亿';
    }
    if (absN >= 10000000) {
      var wanInt = Math.round(absN / 10000);
      if (wanInt >= 10000) {
        return sign + '1亿';
      }
      return sign + wanInt + '万';
    }
    if (absN >= 100000) {
      return sign + (absN / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    }
    var r = Math.round(n * 10) / 10;
    if (Math.abs(r - Math.round(r)) < 0.01) {
      return String(Math.round(r));
    }
    return r.toFixed(1);
  }

  function setEqVal(el, text) {
    if (!el) {
      return;
    }
    el.textContent = text;
    if (text.length >= 6) {
      el.classList.add('is-compact');
    } else {
      el.classList.remove('is-compact');
    }
  }

  function isFinePointerDevice() {
    return !!(global.matchMedia && global.matchMedia('(pointer: fine)').matches);
  }

  function isAnyModalOpen() {
    var mSet = dom['modal-settings'];
    var mHands = dom['modal-hands'];
    var mJade = dom['modal-jade-reveal'];
    var mDeck = dom['modal-deck'];
    return !!(
      (mSet && !mSet.classList.contains('hidden')) ||
      (mHands && !mHands.classList.contains('hidden')) ||
      (mJade && !mJade.classList.contains('hidden')) ||
      (mDeck && !mDeck.classList.contains('hidden'))
    );
  }

  function getCanvasBaseRect() {
    var baseEl = fxCanvas || canvas || dom.stage;
    if (!baseEl) {
      return { left: 0, top: 0, width: stageW, height: stageH, scaleX: 1, scaleY: 1 };
    }
    var cr = baseEl.getBoundingClientRect();
    var w = cr.width > 1 ? cr.width : stageW;
    var h = cr.height > 1 ? cr.height : stageH;
    return {
      left: cr.left,
      top: cr.top,
      width: w,
      height: h,
      scaleX: stageW / w,
      scaleY: stageH / h
    };
  }

  function getElementRectInStage(el, fallbackRect) {
    var fb = fallbackRect || {
      x: stageW * 0.5 - 40,
      y: stageH * 0.5 - 20,
      w: 80,
      h: 40,
      cx: stageW * 0.5,
      cy: stageH * 0.5
    };
    if (!el || (!canvas && !dom.stage)) {
      return fb;
    }
    var er = el.getBoundingClientRect();
    if (er.width < 1 && er.height < 1) {
      return fb;
    }
    var base = getCanvasBaseRect();
    var x = (er.left - base.left) * base.scaleX;
    var y = (er.top - base.top) * base.scaleY;
    var w = er.width * base.scaleX;
    var h = er.height * base.scaleY;
    return {
      x: x,
      y: y,
      w: w,
      h: h,
      cx: x + w * 0.5,
      cy: y + h * 0.5
    };
  }

  function getElementCenterInStage(el, fallbackX, fallbackY) {
    var fx = fallbackX !== undefined ? fallbackX : stageW * 0.5;
    var fy = fallbackY !== undefined ? fallbackY : stageH * 0.5;
    var r = getElementRectInStage(el, { x: fx, y: fy, w: 0, h: 0, cx: fx, cy: fy });
    return { x: r.cx, y: r.cy };
  }

  function positionToastBanner() {
    var el = dom['toast-banner'];
    if (!el) {
      return;
    }
    el.classList.remove('in-shop');
    if (state.screen === 'play') {
      var rect = getTableRect(true);
      var topY = rect.y + 6;
      if (state.fateOpen && dom['fate-popover'] && !dom['fate-popover'].classList.contains('hidden')) {
        var popH = dom['fate-popover'].offsetHeight || 84;
        var popTop = dom['fate-popover'].offsetTop || 6;
        topY = rect.y + popTop + popH + 8;
      } else if (dom['first-hand-guide'] && !dom['first-hand-guide'].classList.contains('hidden')) {
        var guideH = dom['first-hand-guide'].offsetHeight || 42;
        var guideTop = dom['first-hand-guide'].offsetTop || 6;
        topY = rect.y + guideTop + guideH + 6;
      }
      el.style.top = Math.round(topY) + 'px';
      el.style.bottom = 'auto';
      el.style.left = Math.round(rect.x + rect.w * 0.5) + 'px';
    } else if (state.screen === 'shop') {
      el.classList.add('in-shop');
      el.style.top = '';
      el.style.bottom = '';
      el.style.left = '';
    } else {
      el.style.top = '';
      el.style.bottom = '';
      el.style.left = '';
    }
  }

  function hideHudTooltip() {
    if (hudTooltipTimer) {
      global.clearTimeout(hudTooltipTimer);
      hudTooltipTimer = null;
    }
    if (dom['hud-tooltip']) {
      dom['hud-tooltip'].classList.add('hidden');
    }
  }

  function showHudTooltip(anchorEl, text, autoHideMs) {
    var tipEl = dom['hud-tooltip'];
    if (!tipEl || !text) {
      return;
    }
    tipEl.textContent = text;
    tipEl.classList.remove('hidden');
    var anchorRect = getElementRectInStage(anchorEl, null);
    var tipW = Math.min(stageW - 28, Math.max(150, tipEl.offsetWidth || 220));
    var tipH = tipEl.offsetHeight || 42;
    var cx = clamp(anchorRect.cx, tipW * 0.5 + 14, stageW - tipW * 0.5 - 14);
    var topY = anchorRect.y + anchorRect.h + 6;
    if (topY + tipH > stageH - 18) {
      topY = Math.max(12, anchorRect.y - tipH - 6);
    }
    tipEl.style.left = Math.round(cx) + 'px';
    tipEl.style.top = Math.round(topY) + 'px';
    if (hudTooltipTimer) {
      global.clearTimeout(hudTooltipTimer);
      hudTooltipTimer = null;
    }
    if (autoHideMs && autoHideMs > 0) {
      hudTooltipTimer = global.setTimeout(function () {
        hudTooltipTimer = null;
        if (dom['hud-tooltip']) {
          dom['hud-tooltip'].classList.add('hidden');
        }
      }, autoHideMs);
    }
  }

  function hideToast() {
    if (toastTimer) {
      global.clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (dom['toast-banner']) {
      dom['toast-banner'].classList.add('hidden');
    }
  }

  function showToast(msg, durationMs) {
    if (!dom['toast-banner']) {
      return;
    }
    dom['toast-banner'].textContent = msg;
    positionToastBanner();
    dom['toast-banner'].classList.remove('hidden');
    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }
    toastTimer = global.setTimeout(function () {
      dom['toast-banner'].classList.add('hidden');
    }, durationMs || 1800);
  }

  function addTrauma(amount) {
    if (settings.reduceShake) {
      trauma = 0;
      if (amount >= 0.2) {
        borderPulseAlpha = clamp(borderPulseAlpha + amount * 0.95, 0, 0.85);
      }
      return;
    }
    trauma = clamp(trauma + amount, 0, 1);
  }

  function triggerHitstop(dur) {
    hitstopTimer = Math.max(hitstopTimer, dur || 0.055);
  }

  function triggerFlash(color, alpha) {
    /* WCAG 2.3.1 throttle: >= 340ms between flash peaks (<= 3Hz) */
    var nowMs = Date.now();
    if (nowMs - lastFlashMs < 340) {
      return;
    }
    lastFlashMs = nowMs;
    flashColor = color || '#fae094';
    flashAlpha = Math.max(flashAlpha, alpha || 0.24);
  }

  function pulseTile(vis, sx, sy, vsx, vsy) {
    if (!vis) {
      return;
    }
    vis.sx = sx;
    vis.sy = sy;
    vis.vsx = vsx !== undefined ? vsx : (sx > 1 ? 1.5 : -0.9);
    vis.vsy = vsy !== undefined ? vsy : (sy > 1 ? 1.5 : -0.9);
  }

  function bumpBox(el, extraClass) {
    if (!el) {
      return;
    }
    var cls = extraClass || 'bump';
    if (el._bumpTimer) {
      global.clearTimeout(el._bumpTimer);
      el._bumpTimer = null;
    }
    el.classList.remove('bump');
    el.classList.remove('slam-pop');
    void el.offsetWidth;
    el.classList.add(cls);
    el._bumpTimer = global.setTimeout(function () {
      el.classList.remove(cls);
      el._bumpTimer = null;
    }, 140);
  }

  function shakeElement(el) {
    if (!el || settings.reduceShake) {
      return;
    }
    if (el._shakeTimer) {
      global.clearTimeout(el._shakeTimer);
      el._shakeTimer = null;
    }
    el.classList.remove('err-shake');
    void el.offsetWidth;
    el.classList.add('err-shake');
    el._shakeTimer = global.setTimeout(function () {
      el.classList.remove('err-shake');
      el._shakeTimer = null;
    }, 280);
  }

  function formatShopDesc(text) {
    return String(text || '').replace(/([+×]\d+(?:\.\d+)?(?:[筹倍×钱]|灵气)?)/g, '<span class="nowrap">$1</span>');
  }

  function setSpeedupPillVisible(show) {
    var next = !!show;
    if (next === lastSpeedupShown) {
      return;
    }
    lastSpeedupShown = next;
    if (dom['speedup-pill']) {
      if (next) {
        dom['speedup-pill'].classList.remove('hidden');
      } else {
        dom['speedup-pill'].classList.add('hidden');
      }
    }
  }

  function setDealerQuote(text, mode) {
    var el = dom['hud-dealer-quote'];
    if (!el) {
      return;
    }
    el.textContent = text ? ('「' + text + '」') : '';
    el.classList.remove('quote-shock');
    el.classList.remove('quote-broken');
    if (mode === 'shock') {
      el.classList.add('quote-shock');
    } else if (mode === 'broken') {
      el.classList.add('quote-broken');
    }
  }

  function syncPlayBgmMood() {
    if (state.screen !== 'play' || !Audio || typeof Audio.setMood !== 'function') {
      return;
    }
    var isBoss = (state.stage >= 5 || state.endlessMode || (state.stageConfig && state.stageConfig.endless));
    var isHot = (state.phase === 'scoring' || state.playsLeft === 1);
    if (isBoss && isHot) {
      Audio.setMood('boss_hot');
    } else if (isHot) {
      Audio.setMood('hot');
    } else if (isBoss) {
      Audio.setMood('boss');
    } else {
      Audio.setMood('play');
    }
  }

  function triggerThresholdBreakFX() {
    if (state.thresholdBroken) {
      return;
    }
    state.thresholdBroken = true;
    var rect = getTableRect();
    var threshPt = getElementCenterInStage(dom['progress-threshold'], stageW * 0.65, 90);
    spawnShardBurst(threshPt.x, threshPt.y, 28);
    dom['progress-threshold'].classList.add('shattered');
    dom['progress-fill'].classList.add('broken');
    if (dom['progress-track']) {
      dom['progress-track'].classList.remove('broken-pop');
      void dom['progress-track'].offsetWidth;
      dom['progress-track'].classList.add('broken-pop');
    }
    setDealerQuote(state.stageConfig.broken, 'broken');

    /* Ensure bronze bell resonates cleanly >=150ms after playSlam (skip duplicate bell if thunder fanfare already fired) */
    if (!state.thunderTriggeredThisStage) {
      var sinceSlam = Date.now() - lastSlamTimeMs;
      var audioDelay = Math.max(0, 150 - sinceSlam);
      if (stageBreakAudioTimer) {
        global.clearTimeout(stageBreakAudioTimer);
        stageBreakAudioTimer = null;
      }
      if (audioDelay <= 10) {
        Audio.playStageBreak();
      } else {
        stageBreakAudioTimer = global.setTimeout(function () {
          stageBreakAudioTimer = null;
          Audio.playStageBreak();
        }, audioDelay);
      }
    }

    triggerHitstop(0.085);
    addTrauma(0.85);
    triggerFlash('#ffdf82', 0.34);
    var progPt = getElementCenterInStage(dom['progress-track'], stageW * 0.5, rect.y + 30);
    spawnCoinFountain(progPt.x, progPt.y, 28);
    spawnCoinFountain(rect.x + rect.w * 0.5, rect.y + 30, 20);
    var breakY = clamp((pendingBreakSlamY || (rect.y + rect.h * 0.45)) + 26, (pendingBreakMinY || (rect.y + 40)) + 24, rect.y + rect.h - 20);
    spawnFloatText(rect.x + rect.w * 0.5, breakY, '击穿庄局门槛！', '#fff0a8', 20, { vy: -16, noPushUp: true });
  }

  function syncProgressBarDisplay() {
    var cfg = state.stageConfig;
    var target = cfg ? Math.max(1, cfg.target) : 350;
    if (dom['hud-score']) {
      dom['hud-score'].textContent = fmtNum(Math.round(state.displayScore));
    }
    if (dom['progress-fill']) {
      var pct = clamp((state.displayScore / target) * 100, 0, 100);
      dom['progress-fill'].style.width = pct.toFixed(2) + '%';
    }
    if (pendingThresholdBreak && !state.thresholdBroken && state.displayScore >= target) {
      pendingThresholdBreak = false;
      triggerThresholdBreakFX();
    }
  }

  function snapEquationDisplay(chips, mult, total) {
    state.shownChips = chips;
    state.shownMult = mult;
    state.shownHandTotal = total;
    state.dispChips = chips;
    state.dispMult = mult;
    state.dispHandTotal = total;
    setEqVal(dom['hud-chips'], fmtNum(chips));
    setEqVal(dom['hud-mult'], fmtNum(mult));
    setEqVal(dom['hud-hand-total'], fmtNum(total));
  }

  function refreshScoreMachineHeat() {
    if (!dom['score-machine']) {
      return;
    }
    var est = Math.round(state.shownChips * state.shownMult);
    var target = state.stageConfig ? state.stageConfig.target : 350;
    if (est >= target * 0.6 || state.stageScore >= target * 0.75) {
      dom['score-machine'].classList.add('blazing');
    } else if (est >= target * 0.35) {
      dom['score-machine'].classList.add('hot');
    }
  }

  function getSelectedTiles() {
    var list = [];
    var i;
    for (i = 0; i < state.hand.length; i++) {
      if (state.selectedUids[state.hand[i].uid]) {
        list.push(state.hand[i]);
      }
    }
    return list;
  }

  function countSelected() {
    var c = 0;
    var k;
    for (k in state.selectedUids) {
      if (state.selectedUids.hasOwnProperty(k) && state.selectedUids[k]) {
        c++;
      }
    }
    return c;
  }

  function refreshTableRect() {
    if (!dom['table-open-zone'] || (!canvas && !dom.stage) || state.screen !== 'play') {
      cachedTableRect = { x: 18, y: stageH * 0.28, w: stageW - 36, h: stageH * 0.44 };
      cachedScoreMachineRect = null;
      return cachedTableRect;
    }
    var r = getElementRectInStage(dom['table-open-zone'], null);
    if (!r || r.w < 40 || r.h < 60) {
      cachedTableRect = { x: 18, y: stageH * 0.28, w: stageW - 36, h: stageH * 0.44 };
    } else {
      cachedTableRect = { x: r.x, y: r.y, w: r.w, h: r.h };
    }
    if (dom['score-machine']) {
      cachedScoreMachineRect = getElementRectInStage(dom['score-machine'], null);
    }
    return cachedTableRect;
  }

  function getTableRect(forceRefresh) {
    if (state.screen !== 'play') {
      return { x: 18, y: stageH * 0.28, w: stageW - 36, h: stageH * 0.44 };
    }
    if (forceRefresh || !cachedTableRect) {
      return refreshTableRect();
    }
    return cachedTableRect;
  }

  function computeTileSize(zoneW, zoneH, count) {
    var n = Math.max(5, count || 7);
    var isWide = (zoneW >= 540 && zoneH >= 280);
    var gap = isWide ? clamp(Math.floor(zoneW * 0.015), 10, 16) : clamp(Math.floor(zoneW * 0.012), 4, 8);
    var padX = isWide ? 18 : 4;
    var maxW = Math.floor((zoneW - gap * (n - 1) - padX) / n);
    var wCap = isWide ? 96 : 62;
    var w = clamp(maxW, 40, wCap);
    var h = Math.floor(w * 1.48);
    var hRatio = zoneH < 250 ? 0.36 : (isWide ? 0.37 : 0.40);
    var hCap = isWide ? 142 : 90;
    var maxH = Math.floor(zoneH * hRatio);
    if (h > maxH) {
      h = clamp(maxH, 54, hCap);
      w = Math.floor(h / 1.48);
    }
    return { w: w, h: h, gap: gap };
  }

  /* ==================== SCREEN SWITCHING ==================== */
  function setScreen(name) {
    var prevScreen = state.screen;
    state.screen = name;
    hideHudTooltip();
    if (bootComplete && prevScreen !== name) {
      lockInputsFor(350);
    }
    var map = {
      title: dom['screen-title'],
      play: dom['screen-play'],
      shop: dom['screen-shop'],
      result: dom['screen-result']
    };
    var k;
    for (k in map) {
      if (map.hasOwnProperty(k) && map[k]) {
        if (k === name) {
          map[k].classList.add('active');
        } else {
          map[k].classList.remove('active');
        }
      }
    }
    if (name !== 'play') {
      cancelStageOathArm(true);
      clearGuideHighlights();
      if (dom['first-hand-guide']) {
        dom['first-hand-guide'].classList.add('hidden');
      }
      floatingTexts = [];
      discardGhosts = [];
      inStageClearHold = false;
      stageClearHoldElapsed = 0;
      inDefeatHold = false;
      defeatHoldElapsed = 0;
      pendingThresholdBreak = false;
      holdSpeedupPointer = false;
      holdSpeedupKey = false;
      setSpeedupPillVisible(false);
      swipeActive = false;
      swipeVisited = {};
      activePointerId = null;
      swipeCapWarned = false;
    }
    if (name === 'shop' || name === 'title') {
      particles = [];
    }
    if (name === 'title') {
      updateBestRecordUI();
      if (Audio && typeof Audio.setMood === 'function') {
        Audio.setMood('title');
      }
    } else if (name === 'shop') {
      if (Audio && typeof Audio.setMood === 'function') {
        Audio.setMood('shop');
      }
    }
    if (name === 'play') {
      refreshTableRect();
      layoutHandVisuals(false);
    }
  }

  function updateBestRecordUI() {
    var el = dom['title-best-record'];
    if (!el) {
      return;
    }
    bestRecord = normalizeRecord(loadJson(STORAGE_KEY_RECORD, bestRecord));
    if (bestRecord.bestStage > 0 || bestRecord.bestHand > 0 || bestRecord.bestScore > 0 || (bestRecord.clears && bestRecord.clears > 0)) {
      var scorePart = bestRecord.bestScore > 0 ? (' · 最佳总分 ' + fmtNum(bestRecord.bestScore)) : '';
      var clearPart = (bestRecord.clears && bestRecord.clears > 0) ? (' · 通关 ' + bestRecord.clears + ' 次') : '';
      el.textContent = '历史战绩：最高第 ' + bestRecord.bestStage + ' 重 · 单手最高 ' + fmtNum(bestRecord.bestHand) + scorePart + clearPart;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function saveRecordIfBetter(incrementClear) {
    var stored = normalizeRecord(loadJson(STORAGE_KEY_RECORD, bestRecord));
    var nextStage = Math.max(bestRecord.bestStage || 0, stored.bestStage, state.stage || 0);
    var nextHand = Math.max(bestRecord.bestHand || 0, stored.bestHand, state.bestHandScore || 0);
    var nextScore = Math.max(bestRecord.bestScore || 0, stored.bestScore, state.totalRunScore || 0);
    var nextClears = Math.max(bestRecord.clears || 0, stored.clears) + (incrementClear ? 1 : 0);

    var changed = (
      nextStage !== bestRecord.bestStage ||
      nextHand !== bestRecord.bestHand ||
      nextScore !== bestRecord.bestScore ||
      nextClears !== bestRecord.clears ||
      nextStage !== stored.bestStage ||
      nextHand !== stored.bestHand ||
      nextScore !== stored.bestScore ||
      nextClears !== stored.clears
    );
    bestRecord = {
      bestStage: nextStage,
      bestHand: nextHand,
      bestScore: nextScore,
      clears: nextClears
    };
    if (changed || incrementClear) {
      saveJson(STORAGE_KEY_RECORD, bestRecord);
    }
  }

  /* ==================== RUN & STAGE LIFECYCLE ==================== */
  function startNewRun() {
    Audio.unlock();
    Audio.playButton();
    state.stage = 1;
    state.endlessMode = false;
    state.coins = 4;
    state.handLevels = Data.createInitialHandLevels();
    state.talismans = [];
    state.snowballMult = Data.SNOWBALL_INIT;
    state.inspectedTalIdx = -1;
    state.hintsLeft = 1;
    state.hintsMax = 1;
    state.hintedUids = {};
    state.bestHandScore = 0;
    state.totalRunScore = 0;
    state.oathClears = 0;
    state.thunderBreaks = 0;
    state.masterDeck = Data.createStarterDeck();
    state.shopRefreshCount = 0;
    state.shopTotalRefreshes = 0;
    state.shopWhisperIdx = 0;
    state.shopUseStageWhisper = true;
    state.lastHandQuoted = false;
    tileVisuals = {};
    particles = [];
    floatingTexts = [];
    discardGhosts = [];
    scoringQueue = [];
    scoringStepCount = 0;
    scoringSlammed = false;
    activeScoringResolution = null;
    fateDieAnim = null;
    inStageClearHold = false;
    stageClearHoldElapsed = 0;
    inDefeatHold = false;
    defeatHoldElapsed = 0;
    pendingThresholdBreak = false;
    holdSpeedupPointer = false;
    holdSpeedupKey = false;
    setSpeedupPillVisible(false);
    activePointerId = null;
    swipeCapWarned = false;
    if (stageBreakAudioTimer) {
      global.clearTimeout(stageBreakAudioTimer);
      stageBreakAudioTimer = null;
    }
    if (jadeRevealAudioTimer) {
      global.clearTimeout(jadeRevealAudioTimer);
      jadeRevealAudioTimer = null;
    }

    setScreen('play');
    beginStage(1);
  }

  function beginStage(stageNum) {
    state.stage = stageNum;
    state.stageConfig = Data.getStageConfig(stageNum);
    state.stageScore = 0;
    state.displayScore = 0;
    state.thresholdBroken = false;
    state.playsLeft = state.stageConfig.plays;
    state.rerollsLeft = state.stageConfig.rerolls;
    state.stagePlaysMade = 0;
    state.stageRerollsUsed = 0;
    state.stageDiceUsed = 0;
    state.oathActive = false;
    cancelStageOathArm(true);
    state.thunderTriggeredThisStage = false;
    state.resonatingSlots = [];
    state.lastHandQuoted = false;
    state.sealedSuit = null;
    state.selectedUids = {};
    state.playedTiles = [];
    state.scoringUidMap = {};
    state.inspectedTalIdx = -1;
    state.hintsMax = state.stageConfig.isBoss ? 0 : 1;
    state.hintsLeft = state.hintsMax;
    state.hintedUids = {};
    state.fateOpen = false;
    state.fateTargetUid = null;
    state.guideStep = (stageNum === 1 && !guideDone) ? 1 : 0;
    scoringSlammed = false;
    activeScoringResolution = null;
    discardGhosts = [];
    inStageClearHold = false;
    stageClearHoldElapsed = 0;
    inDefeatHold = false;
    defeatHoldElapsed = 0;
    pendingThresholdBreak = false;
    holdSpeedupPointer = false;
    holdSpeedupKey = false;
    setSpeedupPillVisible(false);
    if (stageBreakAudioTimer) {
      global.clearTimeout(stageBreakAudioTimer);
      stageBreakAudioTimer = null;
    }
    dom['fate-popover'].classList.add('hidden');
    dom['progress-threshold'].classList.remove('shattered');
    dom['progress-fill'].classList.remove('broken');
    if (dom['progress-track']) {
      dom['progress-track'].classList.remove('broken-pop');
    }
    if (dom['equation-row']) {
      dom['equation-row'].classList.remove('squeezing');
    }
    dom['score-machine'].classList.remove('hot');
    dom['score-machine'].classList.remove('blazing');
    if (dom['btn-play']) {
      dom['btn-play'].classList.remove('is-rule-warn');
    }
    if (dom['dealer-card']) {
      dom['dealer-card'].classList.remove('oath-active');
    }
    setDealerQuote(state.stageConfig.taunt, '');
    if (dom['hud-dealer-rule']) {
      dom['hud-dealer-rule'].setAttribute('title', state.stageConfig.ruleFull || state.stageConfig.ruleShort);
    }

    /* Aura: base 2 + 1 per Lingquan talisman (or copied by Mirror) */
    var bonusAura = 0;
    var i;
    for (i = 0; i < state.talismans.length; i++) {
      if (Data.resolveTalismanEffectId(state.talismans, i) === 'lingquan') {
        bonusAura += 1;
      }
    }
    state.aura = state.stageConfig.aura + bonusAura;

    /* Reset draw pile from masterDeck */
    state.drawPile = Data.shuffleArray(state.masterDeck);
    state.discardPile = [];
    state.hand = [];

    drawUpToSeven(true);
    state.phase = 'playing';
    refreshTableRect();
    syncPlayBgmMood();
    updatePlayHUD();
    renderTalismanStrip('play');
    renderDesktopHandRef(null);
    updateHandPreview();
    renderFirstHandGuide();
    saveRecordIfBetter();

    if (!(stageNum === 1 && state.guideStep > 0)) {
      showToast('第 ' + state.stage + ' 重 · ' + state.stageConfig.title + '（门槛 ' + fmtNum(state.stageConfig.target) + '）', 2000);
    }
  }

  function drawUpToSeven(isFreshDeal, extraDealOffset) {
    var needed = 7 - state.hand.length;
    var newlyDealt = {};
    var dealtCount = 0;
    while (needed > 0) {
      if (state.drawPile.length === 0) {
        if (state.discardPile.length === 0) {
          break;
        }
        state.drawPile = Data.shuffleArray(state.discardPile);
        state.discardPile = [];
      }
      var tile = state.drawPile.pop();
      state.hand.push(tile);
      newlyDealt[tile.uid] = true;
      /* Spawn visual from right deck edge for Balatro waterfall cascade */
      tileVisuals[tile.uid] = {
        x: stageW + 52,
        y: stageH * 0.56 + dealtCount * 5,
        tx: stageW * 0.5,
        ty: stageH * 0.56,
        rot: 0.24,
        trot: 0,
        sx: 0.86,
        sy: 0.86,
        vsx: 0,
        vsy: 0,
        glow: 0,
        hover: 0,
        nx: 0,
        ny: 0,
        targetNx: 0,
        targetNy: 0,
        alpha: 0,
        flash: 0,
        isDealing: true,
        dealDelay: 0,
        dealIdx: dealtCount,
        dealSoundPlayed: false,
        playDelay: 0,
        isLandingPlay: false,
        playIdx: 0
      };
      dealtCount++;
      needed--;
    }
    sortHand(true);
    layoutHandVisuals(false);

    /* Assign crisp 52ms (28ms fast) left-to-right waterfall deal stagger */
    var baseOffset = extraDealOffset || 0;
    var stagger = settings.fastMode ? 0.028 : 0.052;
    var cascadeIdx = 0;
    var i, vis;
    for (i = 0; i < state.hand.length; i++) {
      if (newlyDealt[state.hand[i].uid]) {
        vis = tileVisuals[state.hand[i].uid];
        if (vis) {
          vis.dealIdx = cascadeIdx;
          vis.dealDelay = baseOffset + cascadeIdx * stagger;
          vis.dealSoundPlayed = false;
          vis.isDealing = true;
          vis.alpha = (vis.dealDelay <= 0) ? 1 : 0;
          if (vis.dealDelay <= 0) {
            vis.dealSoundPlayed = true;
            if (isFreshDeal || dealtCount <= 5) {
              Audio.playDeal(0, 0);
            }
          }
          cascadeIdx++;
        }
      }
    }
  }

  function sortHand(silent) {
    var suitRank = { zhuque: 0, xuanwu: 1, baihu: 2, qinglong: 3 };
    state.hand.sort(function (a, b) {
      if (state.sortMode === 'suit') {
        if (suitRank[a.suit] !== suitRank[b.suit]) {
          return suitRank[a.suit] - suitRank[b.suit];
        }
        return b.rank - a.rank;
      }
      if (b.rank !== a.rank) {
        return b.rank - a.rank;
      }
      return suitRank[a.suit] - suitRank[b.suit];
    });
    if (!silent) {
      Audio.playButton();
      layoutHandVisuals(false);
      updatePlayHUD();
    }
  }

  function layoutHandVisuals(immediate) {
    var rect = getTableRect();
    var count = state.hand.length;
    var sz = computeTileSize(rect.w, rect.h, Math.max(7, count));
    var totalW = count * sz.w + Math.max(0, count - 1) * sz.gap;
    var startX = rect.x + (rect.w - totalW) * 0.5 + sz.w * 0.5;
    var isWideZone = (rect.w >= 540 && rect.h >= 280);
    var baseY = rect.y + rect.h - sz.h * 0.5 - (isWideZone ? 28 : 22);

    var i, tile, vis, isSel, arcOffset, tilt;
    for (i = 0; i < count; i++) {
      tile = state.hand[i];
      isSel = !!state.selectedUids[tile.uid];
      var norm = count > 1 ? (i / (count - 1)) * 2 - 1 : 0;
      arcOffset = norm * norm * 5;
      tilt = norm * 0.042;

      vis = tileVisuals[tile.uid];
      if (!vis) {
        vis = {
          x: startX + i * (sz.w + sz.gap),
          y: baseY + arcOffset,
          tx: 0,
          ty: 0,
          rot: tilt,
          trot: tilt,
          sx: 1,
          sy: 1,
          vsx: 0,
          vsy: 0,
          glow: 0,
          hover: 0,
          nx: 0,
          ny: 0,
          targetNx: 0,
          targetNy: 0,
          alpha: 1,
          flash: 0,
          isDealing: false,
          dealDelay: 0,
          dealIdx: 0,
          dealSoundPlayed: true
        };
        tileVisuals[tile.uid] = vis;
      }
      vis.tx = startX + i * (sz.w + sz.gap);
      vis.ty = baseY + arcOffset - (isSel ? (rect.h < 250 ? 15 : (isWideZone ? 26 : 22)) : 0);
      vis.trot = isSel ? tilt * 0.45 : tilt;
      vis.w = sz.w;
      vis.h = sz.h;
      if (!(vis.dealDelay > 0)) {
        vis.alpha = 1;
      }
      if (immediate) {
        vis.x = vis.tx;
        vis.y = vis.ty;
        vis.rot = vis.trot;
        vis.dealDelay = 0;
        vis.isDealing = false;
        vis.alpha = 1;
      }
    }
  }

  function layoutPlayedVisuals(isNewPlay) {
    var rect = getTableRect();
    var count = state.playedTiles.length;
    if (count === 0) {
      return;
    }
    var sz = computeTileSize(rect.w, rect.h, 6);
    var gap = Math.min(12, sz.gap + 4);
    var totalW = count * sz.w + Math.max(0, count - 1) * gap;
    var startX = rect.x + (rect.w - totalW) * 0.5 + sz.w * 0.5;
    var trayY = rect.y + Math.max(sz.h * 0.5 + 14, rect.h * 0.28);
    var playStagger = settings.fastMode ? 0.015 : 0.025;

    var i, tile, vis;
    for (i = 0; i < count; i++) {
      tile = state.playedTiles[i];
      vis = tileVisuals[tile.uid];
      if (!vis) {
        vis = {
          x: startX + i * (sz.w + gap),
          y: trayY + 60,
          tx: 0, ty: 0, rot: 0, trot: 0, sx: 1, sy: 1, vsx: 0, vsy: 0, glow: 0, hover: 0, alpha: 1, flash: 0
        };
        tileVisuals[tile.uid] = vis;
      }
      vis.tx = startX + i * (sz.w + gap);
      vis.ty = trayY;
      vis.trot = 0;
      vis.w = sz.w;
      vis.h = sz.h;
      vis.alpha = state.scoringUidMap[tile.uid] ? 1 : 0.45;
      vis.dealDelay = 0;
      vis.isDealing = false;
      if (isNewPlay) {
        vis.playIdx = i;
        vis.playDelay = i * playStagger;
        vis.isLandingPlay = true;
      }
    }
  }

  /* ==================== HAND SELECTION & PREVIEW ==================== */
  function toggleTileSelection(uid, opts) {
    if (state.phase !== 'playing') {
      return;
    }
    if (state.oathArmed) {
      cancelStageOathArm(true);
    }
    if (state.fateOpen) {
      closeFatePopover();
    }
    var idx = -1;
    var i;
    for (i = 0; i < state.hand.length; i++) {
      if (state.hand[i].uid === uid) {
        idx = i;
        break;
      }
    }
    if (idx < 0) {
      return;
    }
    var vis = tileVisuals[uid];
    if (state.selectedUids[uid]) {
      delete state.selectedUids[uid];
      Audio.playDeselect();
      if (vis) {
        pulseTile(vis, 0.91, 1.09, -0.8, 0.9);
      }
    } else {
      if (countSelected() >= 5) {
        if (opts && opts.fromSwipe) {
          if (!swipeCapWarned) {
            swipeCapWarned = true;
            Audio.playError();
            showToast('单手最多选择 5 枚玉骨牌', 1300);
          }
        } else {
          Audio.playError();
          showToast('单手最多选择 5 枚玉骨牌', 1300);
        }
        return;
      }
      state.selectedUids[uid] = true;
      Audio.playSelect(idx);
      if (vis) {
        pulseTile(vis, 1.15, 0.87, 1.5, -1.1);
        vis.glow = 0.9;
      }
    }
    layoutHandVisuals(false);
    updateHandPreview();
    updatePlayHUD();
    syncFirstHandGuideOnSelection();
  }

  function clearSelection() {
    if (state.phase !== 'playing') {
      return;
    }
    if (state.oathArmed) {
      cancelStageOathArm(true);
    }
    if (countSelected() === 0) {
      return;
    }
    state.selectedUids = {};
    closeFatePopover();
    Audio.playDeselect();
    layoutHandVisuals(false);
    updateHandPreview();
    updatePlayHUD();
    syncFirstHandGuideOnSelection();
  }

  function clearGuideHighlights() {
    var els = [dom['btn-recommend'], dom['score-machine'], dom['btn-play']];
    var i;
    for (i = 0; i < els.length; i++) {
      if (els[i]) {
        els[i].classList.remove('guide-focus');
      }
    }
  }

  function renderFirstHandGuide() {
    var el = dom['first-hand-guide'];
    clearGuideHighlights();
    if (!el) {
      return;
    }
    var eligible = (
      state.screen === 'play' &&
      state.phase === 'playing' &&
      state.stage === 1 &&
      state.stagePlaysMade === 0 &&
      !guideDone &&
      !state.fateOpen &&
      !state.oathArmed &&
      state.guideStep >= 1
    );
    if (!eligible) {
      el.classList.add('hidden');
      if (dom['toast-banner'] && !dom['toast-banner'].classList.contains('hidden')) {
        positionToastBanner();
      }
      return;
    }

    var badgeEl = dom['guide-step-badge'];
    var s1 = dom['guide-s1'];
    var s2 = dom['guide-s2'];
    var s3 = dom['guide-s3'];
    var nextBtn = dom['btn-guide-next'];
    var skipBtn = dom['btn-guide-skip'];
    var hasSel = countSelected() > 0;
    el.setAttribute('data-step', hasSel ? '2' : '1');

    if (badgeEl) badgeEl.textContent = hasSel ? '出牌' : '起手';
    if (nextBtn) nextBtn.classList.add('hidden');
    if (skipBtn) skipBtn.textContent = hasSel ? '懂了' : '跳过';

    if (s1) {
      s1.className = 'guide-step ' + (hasSel ? 'done' : 'active');
    }
    if (s2) {
      s2.className = 'guide-step ' + (hasSel ? 'active' : '');
    }
    if (s3) {
      s3.className = 'guide-step ' + (hasSel ? 'active' : '');
    }

    if (hasSel) {
      if (dom['score-machine']) dom['score-machine'].classList.add('guide-focus');
      if (dom['btn-play']) dom['btn-play'].classList.add('guide-focus');
    }

    el.classList.remove('hidden');
    if (dom['toast-banner'] && !dom['toast-banner'].classList.contains('hidden')) {
      positionToastBanner();
    }
  }

  function syncFirstHandGuideOnSelection() {
    if (state.stage !== 1 || state.stagePlaysMade !== 0 || guideDone || state.guideStep <= 0) {
      return;
    }
    var selCount = countSelected();
    state.guideStep = selCount > 0 ? 2 : 1;
    renderFirstHandGuide();
  }

  function advanceFirstHandGuide() {
    dismissFirstHandGuide(true);
  }

  function dismissFirstHandGuide(playSfx) {
    guideDone = true;
    state.guideStep = 0;
    safeStorageSet(STORAGE_KEY_GUIDE, '1');
    clearGuideHighlights();
    if (dom['first-hand-guide']) {
      dom['first-hand-guide'].classList.add('hidden');
    }
    if (dom['toast-banner'] && !dom['toast-banner'].classList.contains('hidden')) {
      positionToastBanner();
    }
    if (playSfx) {
      Audio.playButton();
    }
  }

  function recommendBestSelection() {
    if (state.screen !== 'play' || state.phase !== 'playing' || isInputLocked()) {
      return;
    }
    cancelStageOathArm(true);
    closeFatePopover();
    closeTalismanInspector('play');

    if (state.stageConfig && state.stageConfig.isBoss) {
      Audio.playError();
      shakeElement(dom['btn-recommend']);
      showToast('Boss 庄局禁开天机提示，请亲自推演牌型！', 1900);
      return;
    }

    if (state.hintsLeft <= 0) {
      Audio.playError();
      shakeElement(dom['btn-recommend']);
      showToast('本重天机提示已用尽（每重限 1 次）', 1700);
      return;
    }

    var hint = Data.findSmartHint(state.hand, state.handLevels, state.talismans, state.stageConfig, buildStateSnap());
    if (!hint || !hint.anchorUids || hint.anchorUids.length === 0) {
      Audio.playError();
      shakeElement(dom['btn-recommend']);
      showToast('当前手牌暂无合规牌型，可点「重掷」或「改命」', 1700);
      return;
    }

    /* Consume 1 hint and highlight up to 2 anchor tiles WITHOUT auto-selecting the hand */
    state.hintsLeft = Math.max(0, state.hintsLeft - 1);
    state.hintedUids = {};
    var i, uid, vis;
    for (i = 0; i < hint.anchorUids.length; i++) {
      uid = hint.anchorUids[i];
      state.hintedUids[uid] = true;
      vis = tileVisuals[uid];
      if (vis) {
        pulseTile(vis, 1.15, 0.87, 1.5, -1.0);
        vis.glow = 1.0;
      }
    }

    if (Audio && typeof Audio.playRecommend === 'function') {
      Audio.playRecommend();
    } else {
      Audio.playSelect(0);
    }
    updatePlayHUD();
    showToast('天机提示：可凑「' + hint.handName + '」· 锚点 ' + hint.anchorLabels.join('/') + '（请自选）', 2800);
  }

  function buildStateSnap() {
    return {
      sealedSuit: state.sealedSuit,
      rerollsLeft: state.rerollsLeft,
      stageRerollsUsed: state.stageRerollsUsed,
      playsLeft: state.playsLeft,
      coins: state.coins,
      deckJadeCount: Data.countDeckJades(state.masterDeck),
      snowballMult: state.snowballMult,
      stageDiceUsed: state.stageDiceUsed,
      oathActive: state.oathActive
    };
  }

  function applyTalismanResonanceClasses() {
    var strip = dom['talisman-strip'];
    if (!strip) return;
    var i, slot;
    for (i = 0; i < strip.children.length; i++) {
      slot = strip.children[i];
      if (state.resonatingSlots && state.resonatingSlots[i]) {
        slot.classList.add('resonating');
      } else {
        slot.classList.remove('resonating');
      }
    }
  }

  function cancelStageOathArm(silent) {
    if (oathArmTimer) {
      global.clearTimeout(oathArmTimer);
      oathArmTimer = null;
    }
    var wasArmed = state.oathArmed;
    state.oathArmed = false;
    if (dom['oath-confirm-bar']) {
      dom['oath-confirm-bar'].classList.add('hidden');
    }
    if (dom['btn-oath']) {
      dom['btn-oath'].classList.remove('armed');
    }
    if (wasArmed) {
      if (!silent) {
        Audio.playDeselect();
      }
      if (state.screen === 'play') {
        updatePlayHUD();
        renderFirstHandGuide();
      }
    }
  }

  function activateStageOath() {
    if (state.phase !== 'playing' || isInputLocked()) {
      return;
    }
    if (state.oathActive) {
      Audio.playButton();
      showToast('血誓已立：本重门槛+35%且少1手，通关基础赏金×2！', 2000);
      return;
    }
    if (state.stagePlaysMade > 0) {
      Audio.playError();
      showToast('仅限每重首手落筹前可立誓破局', 1500);
      return;
    }

    /* Two-step confirmation: 1st tap arms, 2nd tap confirms and locks wager */
    if (!state.oathArmed) {
      closeFatePopover();
      closeTalismanInspector('play');
      hideToast();
      state.oathArmed = true;
      Audio.playButton();
      renderFirstHandGuide();
      if (dom['oath-confirm-text'] && state.stageConfig) {
        var nextTarget = Math.round((state.stageConfig.target * 1.35) / 10) * 10;
        dom['oath-confirm-text'].textContent = '门槛 ' + fmtNum(state.stageConfig.target) + '→' + fmtNum(nextTarget) + ' (+35%) · 少1手 · +1掷+1灵 · 赏金×2';
      }
      if (dom['oath-confirm-bar']) {
        dom['oath-confirm-bar'].classList.remove('hidden');
      }
      if (oathArmTimer) {
        global.clearTimeout(oathArmTimer);
      }
      oathArmTimer = global.setTimeout(function () {
        oathArmTimer = null;
        cancelStageOathArm(true);
      }, 5500);
      updatePlayHUD();
      return;
    }

    /* Confirmed on 2nd tap/press */
    if (oathArmTimer) {
      global.clearTimeout(oathArmTimer);
      oathArmTimer = null;
    }
    state.oathArmed = false;
    if (dom['oath-confirm-bar']) {
      dom['oath-confirm-bar'].classList.add('hidden');
    }
    state.oathActive = true;
    state.stageConfig.target = Math.round((state.stageConfig.target * 1.35) / 10) * 10;
    state.playsLeft = Math.max(1, state.playsLeft - 1);
    state.rerollsLeft += 1;
    state.aura += 1;

    Audio.playOathSeal();
    triggerHitstop(0.05);
    addTrauma(0.45);
    triggerFlash('#ff5266', 0.22);
    if (dom['dealer-card']) {
      dom['dealer-card'].classList.add('oath-active');
    }
    setDealerQuote('竟敢立血誓加注？好胆色，且看你如何破槛！', 'shock');
    var tRect = getTableRect(true);
    var tgtPt = getElementCenterInStage(dom['hud-target'], stageW * 0.72, 110);
    var auraPt = getElementCenterInStage(dom['hud-aura'], stageW * 0.85, 86);
    spawnBurst(tgtPt.x, tgtPt.y, '#ff5266', 18, 175);
    spawnBurst(auraPt.x, auraPt.y, '#c084fc', 14, 150);
    spawnFloatText(tRect.x + tRect.w * 0.5, tRect.y + 34, '立誓破局！赏金×2 · +1掷 +1灵', '#ffd970', 17, { vy: -18 });
    showToast('血誓已立！门槛+35%少1手，立赠+1掷+1灵，赏×2', 2400);
    updatePlayHUD();
    renderTalismanStrip('play');
    updateHandPreview();
  }

  function setEquationBoostClasses(chipsBoosted, multBoosted, totalBoosted) {
    if (dom['eq-chips-box']) {
      if (chipsBoosted) dom['eq-chips-box'].classList.add('boosted');
      else dom['eq-chips-box'].classList.remove('boosted');
    }
    if (dom['eq-mult-box']) {
      if (multBoosted) dom['eq-mult-box'].classList.add('boosted');
      else dom['eq-mult-box'].classList.remove('boosted');
    }
    if (dom['eq-total-box']) {
      if (totalBoosted) dom['eq-total-box'].classList.add('boosted');
      else dom['eq-total-box'].classList.remove('boosted');
    }
  }

  function updateHandPreview() {
    var sel = getSelectedTiles();
    var evalRes = Data.evaluateHand(sel, state.handLevels, state.talismans, state.stageConfig);
    dom['hud-hand-name'].classList.remove('warning');
    if (dom['hud-total-tag']) {
      dom['hud-total-tag'].textContent = '基础';
    }

    if (!evalRes) {
      state.scoringUidMap = {};
      state.resonatingSlots = [];
      applyTalismanResonanceClasses();
      setEquationBoostClasses(false, false, false);
      dom['hud-hand-name'].textContent = '点选 1–5 枚玉骨牌落筹';
      dom['hud-hand-level'].classList.add('hidden');
      if (dom['btn-play']) {
        dom['btn-play'].classList.remove('is-rule-warn');
      }
      highlightDesktopHandRef(null);
      snapEquationDisplay(0, 0, 0);
      return;
    }

    var held = [];
    var hi;
    for (hi = 0; hi < state.hand.length; hi++) {
      if (!state.selectedUids[state.hand[hi].uid]) {
        held.push(state.hand[hi]);
      }
    }
    var preview = Data.previewHandResonance(sel, state.handLevels, state.talismans, state.stageConfig, buildStateSnap(), held);
    state.resonatingSlots = preview.slotFlags || [];
    applyTalismanResonanceClasses();

    state.scoringUidMap = evalRes.scoringUidMap;
    var baseTotal = Math.round(evalRes.baseChips * evalRes.baseMult);
    if (!evalRes.ruleValid) {
      dom['hud-hand-name'].textContent = evalRes.ruleWarning;
      dom['hud-hand-name'].classList.add('warning');
      if (dom['btn-play']) {
        dom['btn-play'].classList.add('is-rule-warn');
      }
      dom['hud-hand-level'].textContent = 'Lv.' + evalRes.level;
      dom['hud-hand-level'].classList.remove('hidden');
      highlightDesktopHandRef(evalRes.isFiveKind ? 'four_kind' : evalRes.typeId);
      setEquationBoostClasses(false, false, false);
      snapEquationDisplay(evalRes.baseChips, evalRes.baseMult, baseTotal);
      return;
    }

    var lockSuffix = state.stageConfig.ruleId === 'lock_reroll' ? '·×1.2' : '';
    var resSuffix = preview.resonanceCount > 0 ? (' · 共振' + preview.resonanceCount) : '';
    dom['hud-hand-name'].textContent = evalRes.name + lockSuffix + resSuffix;
    if (dom['btn-play']) {
      dom['btn-play'].classList.remove('is-rule-warn');
    }
    dom['hud-hand-level'].textContent = 'Lv.' + evalRes.level;
    dom['hud-hand-level'].classList.remove('hidden');
    highlightDesktopHandRef(evalRes.isFiveKind ? 'four_kind' : evalRes.typeId);

    /* Keep left-hand Chips * Mult strictly consistent with right-hand Total */
    var effChips = preview.chips;
    var effMult = preview.mult;
    var effTotal = preview.total;
    var chipsBoosted = (effChips > evalRes.baseChips);
    var multBoosted = (effMult > evalRes.baseMult);
    var totalBoosted = (effTotal > baseTotal || chipsBoosted || multBoosted);
    if (dom['hud-total-tag']) {
      dom['hud-total-tag'].textContent = totalBoosted ? '预估' : '基础';
    }
    setEquationBoostClasses(chipsBoosted, multBoosted, totalBoosted);
    snapEquationDisplay(effChips, effMult, effTotal);
  }

  /* ==================== REROLL ==================== */
  function doReroll() {
    if (state.phase !== 'playing' || isInputLocked()) {
      return;
    }
    cancelStageOathArm(true);
    closeFatePopover();
    var sel = getSelectedTiles();
    if (state.rerollsLeft <= 0) {
      Audio.playError();
      shakeElement(dom['btn-reroll']);
      showToast('本重庄局已无剩余重掷次数', 1400);
      return;
    }
    if (sel.length === 0) {
      Audio.playError();
      shakeElement(dom['btn-reroll']);
      showToast('请先点选要重掷的 1–5 枚玉骨牌', 1400);
      return;
    }

    state.rerollsLeft -= 1;
    state.stageRerollsUsed += 1;
    state.hintedUids = {};
    Audio.playDiscard();
    var ghostDur = settings.fastMode ? 0.095 : 0.14;
    var kept = [];
    var i, t, vis;
    for (i = 0; i < state.hand.length; i++) {
      t = state.hand[i];
      if (state.selectedUids[t.uid]) {
        vis = tileVisuals[t.uid];
        if (vis) {
          spawnBurst(vis.x, vis.y, '#34b3d4', 10, 140);
          discardGhosts.push({
            tile: { uid: t.uid, suit: t.suit, rank: t.rank, jade: t.jade },
            x: vis.x,
            y: vis.y,
            startX: vis.x,
            startY: vis.y,
            endX: vis.x - 120,
            endY: vis.y + 38,
            rot: vis.rot || 0,
            startRot: vis.rot || 0,
            endRot: (vis.rot || 0) - 0.35,
            w: vis.w || 48,
            h: vis.h || 72,
            life: 0,
            maxLife: ghostDur
          });
        }
        state.discardPile.push(t);
      } else {
        kept.push(t);
      }
    }
    state.hand = kept;
    state.selectedUids = {};
    drawUpToSeven(false, settings.fastMode ? 0.045 : 0.07);
    updateHandPreview();
    updatePlayHUD();
    renderTalismanStrip('play');
    syncFirstHandGuideOnSelection();
  }

  /* ==================== FATE DICE (天机改命骰) ==================== */
  function openFatePopover() {
    if (state.phase !== 'playing' || isInputLocked()) {
      return;
    }
    cancelStageOathArm(true);
    closeTalismanInspector('play');
    if (state.fateOpen) {
      closeFatePopover();
      return;
    }
    if (state.aura <= 0) {
      Audio.playError();
      shakeElement(dom['btn-fate']);
      showToast('天机灵气不足！每重庄局重置灵气', 1500);
      return;
    }
    var sel = getSelectedTiles();
    if (sel.length !== 1) {
      Audio.playError();
      shakeElement(dom['btn-fate']);
      showToast('请仅选中 1 枚手牌施放天机改命骰', 1500);
      return;
    }
    Audio.playButton();
    var target = sel[0];
    state.fateOpen = true;
    state.fateTargetUid = target.uid;

    var sDef = Data.SUITS[target.suit];
    var jadeName = target.jade ? (' · ' + Data.JADES[target.jade].name) : '';
    dom['fate-target-info'].textContent = sDef.name + ' ' + target.rank + '点' + jadeName;

    var domSuit = Data.getDominantSuit(state.hand, target.uid, target.suit, state.sealedSuit);
    if (domSuit) {
      dom['btn-fate-suit'].disabled = false;
      dom['fate-suit-label'].textContent = '转为「' + Data.SUITS[domSuit].name + '」';
      if (dom['fate-suit-cta']) {
        dom['fate-suit-cta'].textContent = '归宗转换';
      }
    } else {
      dom['btn-fate-suit'].disabled = true;
      dom['fate-suit-label'].textContent = '已与手牌同宗';
      if (dom['fate-suit-cta']) {
        dom['fate-suit-cta'].textContent = '无需转换';
      }
    }
    dom['fate-popover'].classList.remove('hidden');
    renderFirstHandGuide();
    hideToast();
  }

  function closeFatePopover() {
    var wasOpen = state.fateOpen;
    state.fateOpen = false;
    state.fateTargetUid = null;
    if (dom['fate-popover']) {
      dom['fate-popover'].classList.add('hidden');
    }
    if (wasOpen) {
      renderFirstHandGuide();
    }
  }

  function castFateDice(mode) {
    if (state.phase !== 'playing' || !state.fateOpen || state.aura <= 0) {
      return;
    }
    var target = null;
    var i;
    for (i = 0; i < state.hand.length; i++) {
      if (state.hand[i].uid === state.fateTargetUid) {
        target = state.hand[i];
        break;
      }
    }
    if (!target) {
      closeFatePopover();
      return;
    }

    var targetSuit = null;
    if (mode === 'suit') {
      targetSuit = Data.getDominantSuit(state.hand, target.uid, target.suit, state.sealedSuit);
      if (!targetSuit) {
        Audio.playError();
        showToast('已与手牌同宗，无需转换', 1400);
        return;
      }
    }

    closeFatePopover();
    closeTalismanInspector('play');
    state.aura -= 1;
    state.stageDiceUsed += 1;
    state.hintedUids = {};
    state.phase = 'dice';
    updatePlayHUD();
    renderTalismanStrip('play');
    Audio.playDiceRoll(!!settings.fastMode);

    var rect = getTableRect();
    var tVis = tileVisuals[target.uid] || { x: rect.x + rect.w * 0.5, y: rect.y + rect.h * 0.72 };

    fateDieAnim = {
      t: 0,
      windup: 0.09,
      flightDur: settings.fastMode ? 0.34 : 0.56,
      holdDur: 0.28,
      holdTimer: 0,
      startX: rect.x + rect.w * 0.5,
      startY: rect.y + rect.h * 0.42,
      endX: tVis.x,
      endY: tVis.y - 26,
      pip: Math.floor(Math.random() * 6) + 1,
      pipTimer: 0,
      target: target,
      targetSuit: targetSuit,
      mode: mode,
      applied: false
    };
  }

  function applyFateDiceImpact(anim) {
    var tile = anim.target;
    var label = '';
    var color = '#c084fc';

    if (anim.mode === 'plus') {
      tile.rank = tile.rank >= 9 ? 1 : tile.rank + 1;
      label = '天机升点 → ' + tile.rank;
      color = '#fae094';
    } else if (anim.mode === 'minus') {
      tile.rank = tile.rank <= 1 ? 9 : tile.rank - 1;
      label = '天机降点 → ' + tile.rank;
      color = '#fae094';
    } else if (anim.mode === 'suit') {
      var domSuit = anim.targetSuit || Data.getDominantSuit(state.hand, tile.uid, tile.suit, state.sealedSuit);
      if (domSuit) {
        tile.suit = domSuit;
        label = '四象归宗 → ' + Data.SUITS[domSuit].name;
        color = Data.SUITS[domSuit].color;
      }
    } else if (anim.mode === 'jade') {
      var pool = [];
      var j;
      for (j = 0; j < Data.JADE_RANDOM_LIST.length; j++) {
        if (Data.JADE_RANDOM_LIST[j] !== tile.jade) {
          pool.push(Data.JADE_RANDOM_LIST[j]);
        }
      }
      var picked = pool[Math.floor(Math.random() * pool.length)] || 'gold';
      tile.jade = picked;
      label = '点化「' + Data.JADES[picked].name + '」!';
      color = Data.JADES[picked].color;
    }

    Audio.playDiceLand();
    triggerHitstop(0.045);
    addTrauma(0.26);
    triggerFlash(color, 0.22);

    var vis = tileVisuals[tile.uid];
    if (vis) {
      pulseTile(vis, 1.32, 0.72, 2.2, -1.6);
      vis.glow = 1.0;
      vis.flash = 1.0;
      spawnBurst(vis.x, vis.y, color, 24, 210);
      spawnFloatText(vis.x, vis.y - 34, label, color, 16);
    }

    if (state.stageDiceUsed === 1 && state.stageConfig && state.stageConfig.fateQuote) {
      setDealerQuote(state.stageConfig.fateQuote, 'shock');
    }

    updateHandPreview();
    updatePlayHUD();
    renderTalismanStrip('play');
  }

  /* ==================== BALATRO SEQUENTIAL CHAIN SCORING ==================== */
  function doPlayHand() {
    if (state.phase !== 'playing' || isInputLocked()) {
      return;
    }
    cancelStageOathArm(true);
    closeFatePopover();
    hideHudTooltip();
    var sel = getSelectedTiles();
    if (sel.length === 0) {
      Audio.playError();
      shakeElement(dom['btn-play']);
      showToast('请先选择 1–5 枚玉骨牌', 1300);
      return;
    }

    var remaining = [];
    var i, t;
    for (i = 0; i < state.hand.length; i++) {
      t = state.hand[i];
      if (!state.selectedUids[t.uid]) {
        remaining.push(t);
      }
    }

    /* Single Pure Source of Truth: exact same resolver used by live preview! */
    var prePlaySnap = buildStateSnap();
    var resolution = Data.resolveHandScore(sel, state.handLevels, state.talismans, state.stageConfig, prePlaySnap, remaining);
    var evalRes = resolution ? resolution.evalRes : null;
    if (!resolution || !resolution.valid || !evalRes || !evalRes.ruleValid) {
      Audio.playError();
      shakeElement(dom['btn-play']);
      showToast(evalRes ? evalRes.ruleWarning : '牌型不合法', 1700);
      return;
    }

    if (state.guideStep > 0) {
      dismissFirstHandGuide(false);
    }
    hideToast();

    state.playsLeft -= 1;
    state.stagePlaysMade += 1;
    state.hintedUids = {};
    state.phase = 'scoring';
    syncPlayBgmMood();
    if (dom['btn-play']) {
      dom['btn-play'].classList.remove('is-rule-warn');
    }
    closeTalismanInspector('play');

    /* Move selected tiles from hand into playedTiles in exact canonical scoring order */
    state.hand = remaining;
    state.playedTiles = resolution.orderedPlayed.slice();
    state.selectedUids = {};
    state.scoringUidMap = evalRes.scoringUidMap;

    layoutHandVisuals(false);
    layoutPlayedVisuals(true);
    updatePlayHUD();
    renderTalismanStrip('play');

    buildScoringQueue(resolution);
  }

  function buildScoringQueue(resolution) {
    scoringQueue = [];
    scoringStepCount = 0;
    scoringStartedMs = Date.now();
    scoringSlammed = false;
    activeScoringResolution = resolution;

    var evalRes = resolution.evalRes;
    var played = resolution.orderedPlayed;
    var stepPitch = 0;
    var sIdx, step;

    /* Helper: sync equation UI update & bumpBox to Energy Arc arrival */
    function emitSyncedValue(srcX, srcY, hasSrc, kind, targetVal, col) {
      if (kind === 'chips') {
        if (hasSrc) {
          spawnEnergyArc(srcX, srcY, dom['eq-chips-box'], col, function () {
            if (state.phase !== 'scoring') return;
            state.shownChips = Math.max(state.shownChips, targetVal);
            state.shownHandTotal = Math.round(state.shownChips * state.shownMult);
            bumpBox(dom['eq-chips-box']);
            refreshScoreMachineHeat();
          });
        } else {
          state.shownChips = Math.max(state.shownChips, targetVal);
          state.shownHandTotal = Math.round(state.shownChips * state.shownMult);
          bumpBox(dom['eq-chips-box']);
          refreshScoreMachineHeat();
        }
      } else {
        if (hasSrc) {
          spawnEnergyArc(srcX, srcY, dom['eq-mult-box'], col, function () {
            if (state.phase !== 'scoring') return;
            state.shownMult = Math.max(state.shownMult, targetVal);
            state.shownHandTotal = Math.round(state.shownChips * state.shownMult);
            bumpBox(dom['eq-mult-box']);
            refreshScoreMachineHeat();
          });
        } else {
          state.shownMult = Math.max(state.shownMult, targetVal);
          state.shownHandTotal = Math.round(state.shownChips * state.shownMult);
          bumpBox(dom['eq-mult-box']);
          refreshScoreMachineHeat();
        }
      }
    }

    /* Step 0: Activate scoring equation as played tiles settle into tray */
    scoringQueue.push({
      phase: 'init',
      delay: 0.22,
      run: function () {
        state.curChips = resolution.baseChips;
        state.curMult = resolution.baseMult;
        state.curHandTotal = 0;
        dom['hud-hand-name'].textContent = evalRes.name;
        dom['hud-hand-name'].classList.remove('warning');
        dom['hud-hand-level'].textContent = 'Lv.' + evalRes.level;
        dom['hud-hand-level'].classList.remove('hidden');
        if (dom['hud-total-tag']) {
          dom['hud-total-tag'].textContent = '本手';
        }
        setEquationBoostClasses(false, false, false);
        snapEquationDisplay(state.curChips, state.curMult, Math.round(state.curChips * state.curMult));
        bumpBox(dom['eq-chips-box']);
        bumpBox(dom['eq-mult-box']);
        refreshScoreMachineHeat();
      }
    });

    /* Steps 1-3: Replay the exact pure resolution.steps visually */
    for (sIdx = 0; sIdx < resolution.steps.length; sIdx++) {
      step = resolution.steps[sIdx];
      (function (st) {
        if (st.kind === 'sealed') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.22,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              Audio.playSealLock();
              if (vis) {
                vis.sx = 0.86;
                vis.sy = 1.12;
                spawnFloatText(vis.x, vis.y - 30, '花色封印!', '#ff7676', 14);
              }
            }
          });
        } else if (st.kind === 'retrigger') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.19,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              Audio.playTrigger(stepPitch++, 'retrigger');
              if (st.sourceSlotIdx >= 0) {
                flashTalismanSlot(st.sourceSlotIdx, '再触发!');
                var rtSlotEl = dom['talisman-strip'] && dom['talisman-strip'].children[st.sourceSlotIdx];
                var rtSlotPt = getElementCenterInStage(rtSlotEl, stageW * 0.5, 140);
                spawnBurst(rtSlotPt.x, rtSlotPt.y, '#fae094', 8, 110);
              }
              if (vis) {
                pulseTile(vis, 1.24, 0.78, 1.9, -1.3);
                vis.glow = 1.0;
                spawnBurst(vis.x, vis.y, st.isGlass ? '#5de8ff' : '#fae094', 14, 165);
                spawnFloatText(vis.x, vis.y - 34, st.isGlass ? '琉璃重触!' : '双生重触!', '#7df0ff', 14);
              }
            }
          });
        } else if (st.kind === 'tile_cut_zhuque') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.23,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              var sCol = Data.SUITS[st.tile.suit].color;
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              if (vis) {
                pulseTile(vis, 1.26, 0.76, 2.0, -1.4);
                vis.glow = 1.0;
                vis.y -= 10;
                spawnBurst(vis.x, vis.y, sCol, 12, 145);
                spawnFloatText(vis.x, vis.y - 32, '断朱雀 +' + st.addMult + '倍', '#ff8585', 15);
              }
              Audio.playTrigger(stepPitch++, 'mult');
              emitSyncedValue(vis ? vis.x : 0, vis ? vis.y : 0, !!vis, 'mult', state.curMult, '#ff8585');
            }
          });
        } else if (st.kind === 'tile_chips') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.23,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              var sCol = Data.SUITS[st.tile.suit].color;
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              if (vis) {
                pulseTile(vis, 1.26, 0.76, 2.0, -1.4);
                vis.glow = 1.0;
                vis.y -= 10;
                spawnBurst(vis.x, vis.y, sCol, 12, 145);
                spawnFloatText(vis.x, vis.y - 30, '+' + st.addChips + '筹', '#8ee7ff', 15);
              }
              Audio.playTrigger(stepPitch++, 'chips');
              emitSyncedValue(vis ? vis.x : 0, vis ? vis.y : 0, !!vis, 'chips', state.curChips, '#8ee7ff');
            }
          });
        } else if (st.kind === 'tile_jade_gold') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.21,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              Audio.playTrigger(stepPitch++, 'chips');
              if (vis) {
                pulseTile(vis, 1.22, 0.80, 1.7, -1.2);
                vis.flash = 0.9;
                spawnBurst(vis.x, vis.y, '#f6cb5a', 16, 175);
                spawnFloatText(vis.x, vis.y - 34, '鎏金 +' + st.addChips + '筹', '#ffe588', 15);
              }
              emitSyncedValue(vis ? vis.x : 0, vis ? vis.y : 0, !!vis, 'chips', state.curChips, '#ffe588');
            }
          });
        } else if (st.kind === 'tile_jade_blood') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.26,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              Audio.playTrigger(stepPitch++, 'xmult');
              triggerHitstop(0.055);
              addTrauma(0.42);
              triggerFlash('#ff5266', 0.16);
              if (vis) {
                pulseTile(vis, 1.32, 0.70, 2.4, -1.7);
                vis.flash = 1.0;
                spawnBurst(vis.x, vis.y, '#ff5266', 22, 220);
                spawnFloatText(vis.x, vis.y - 36, '血玉 ×' + st.effMul + (st.tapered ? '(递减)!' : '倍!'), '#ff768a', 17);
              }
              emitSyncedValue(vis ? vis.x : 0, vis ? vis.y : 0, !!vis, 'mult', state.curMult, '#ff5266');
            }
          });
        } else if (st.kind === 'tile_talisman') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.20,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              flashTalismanSlot(st.slotIdx, st.label);
              Audio.playTrigger(stepPitch++, st.addMult ? 'mult' : 'chips');
              var slotEl = dom['talisman-strip'] && dom['talisman-strip'].children[st.slotIdx];
              var slotPt = getElementCenterInStage(slotEl, stageW * 0.5, 140);
              spawnBurst(slotPt.x, slotPt.y, st.color, 7, 105);
              if (vis) {
                pulseTile(vis, 1.18, 0.84, 1.5, -1.0);
                spawnBurst(vis.x, vis.y, st.color, 10, 140);
                spawnFloatText(vis.x, vis.y - 26, st.label, st.color, 14);
              }
              if (st.addChips) emitSyncedValue(vis ? vis.x : slotPt.x, vis ? vis.y : slotPt.y, true, 'chips', state.curChips, st.color);
              if (st.addMult) emitSyncedValue(vis ? vis.x : slotPt.x, vis ? vis.y : slotPt.y, true, 'mult', state.curMult, st.color);
            }
          });
        } else if (st.kind === 'held_iron') {
          scoringQueue.push({
            phase: 'step',
            delay: 0.22,
            run: function () {
              var vis = tileVisuals[st.tile.uid];
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              Audio.playTrigger(stepPitch++, 'mult');
              if (vis) {
                pulseTile(vis, 1.24, 0.78, 1.9, -1.3);
                vis.y -= 14;
                vis.glow = 1.0;
                spawnBurst(vis.x, vis.y, '#c8d8e6', 14, 155);
                spawnFloatText(vis.x, vis.y - 34, '玄铁留手 +' + st.addMult + '倍', '#dbe9f5', 15);
              }
              emitSyncedValue(vis ? vis.x : 0, vis ? vis.y : 0, !!vis, 'mult', state.curMult, '#dbe9f5');
            }
          });
        } else if (st.kind === 'hand_talisman') {
          scoringQueue.push({
            phase: 'step',
            delay: st.effMul ? 0.30 : 0.24,
            run: function () {
              state.curChips = st.chipsAfter;
              state.curMult = st.multAfter;
              if (st.effMul) {
                triggerHitstop(0.068);
                addTrauma(0.58);
                triggerFlash(st.color, 0.22);
              } else {
                addTrauma(0.14);
              }
              flashTalismanSlot(st.slotIdx, st.label);
              Audio.playTrigger(stepPitch++, st.effMul ? 'xmult' : (st.addMult ? 'mult' : 'chips'));

              var rect = getTableRect();
              var slotEl = dom['talisman-strip'] && dom['talisman-strip'].children[st.slotIdx];
              var slotPt = getElementCenterInStage(slotEl, rect.x + rect.w * (0.14 + st.slotIdx * 0.18), rect.y + 10);
              spawnBurst(slotPt.x, slotPt.y, st.color, st.effMul ? 24 : 12, st.effMul ? 220 : 140);
              if (st.addChips) emitSyncedValue(slotPt.x, slotPt.y, true, 'chips', state.curChips, st.color);
              if (st.addMult || st.effMul) emitSyncedValue(slotPt.x, slotPt.y, true, 'mult', state.curMult, st.color);
              spawnFloatText(rect.x + rect.w * 0.5, rect.y + rect.h * 0.16, st.label, st.color, st.effMul ? 19 : 16);
            }
          });
        }
      })(step);
    }

    /* Step 3.9: 0.16s Inward Squeeze Anticipation before Grand Multiply Slam */
    scoringQueue.push({
      phase: 'squeeze',
      delay: 0.15,
      noAccel: true,
      run: function () {
        var pi;
        for (pi = 0; pi < particles.length; pi++) {
          if (particles[pi].kind === 'arc' && particles[pi].onArrive) {
            particles[pi].onArrive = null;
          }
        }
        state.curChips = resolution.chips;
        state.curMult = resolution.mult;
        state.shownChips = resolution.chips;
        state.shownMult = resolution.mult;
        state.shownHandTotal = resolution.total;
        if (dom['equation-row']) {
          dom['equation-row'].classList.add('squeezing');
        }
      }
    });

    /* Step 4: Grand Multiply Slam (exact resolution.total!) */
    scoringQueue.push({
      phase: 'slam',
      delay: 0.44,
      noAccel: true,
      run: function () {
        scoringSlammed = true;
        var pi;
        for (pi = 0; pi < particles.length; pi++) {
          if (particles[pi].kind === 'arc' && particles[pi].onArrive) {
            particles[pi].onArrive = null;
          }
        }
        if (dom['equation-row']) {
          dom['equation-row'].classList.remove('squeezing');
        }
        state.curChips = resolution.chips;
        state.curMult = resolution.mult;
        var handTotal = resolution.total;
        state.curHandTotal = handTotal;
        state.shownChips = resolution.chips;
        state.shownMult = resolution.mult;
        state.dispChips = resolution.chips;
        state.dispMult = resolution.mult;
        state.shownHandTotal = handTotal;
        state.dispHandTotal = handTotal;
        setEqVal(dom['hud-chips'], fmtNum(resolution.chips));
        setEqVal(dom['hud-mult'], fmtNum(resolution.mult));
        setEqVal(dom['hud-hand-total'], fmtNum(handTotal));
        bumpBox(dom['eq-total-box'], 'slam-pop');

        state.stageScore += handTotal;
        state.totalRunScore += handTotal;
        if (handTotal > state.bestHandScore) {
          state.bestHandScore = handTotal;
        }
        saveRecordIfBetter(false);

        var isHuge = (handTotal >= state.stageConfig.target * 0.6);
        var willClear = (state.stageScore >= state.stageConfig.target);
        var isThunderOverkill = (!state.thunderTriggeredThisStage && state.stageScore >= state.stageConfig.target * 1.5);
        lastSlamTimeMs = Date.now();
        if (isThunderOverkill) {
          state.thunderTriggeredThisStage = true;
          state.thunderBreaks += 1;
          var isSupremeThunder = (state.stageScore >= state.stageConfig.target * 2.2);
          var thunderCoins = isSupremeThunder ? 2 : 1;
          state.coins += thunderCoins;
          Audio.playThunderBreak();
          triggerHitstop(0.09);
          addTrauma(0.92);
          triggerFlash(isSupremeThunder ? '#d9a7ff' : '#ffe47a', 0.34);
          var tRect = getTableRect(true);
          var playedSzT = computeTileSize(tRect.w, tRect.h, 6);
          var trayCx = tRect.x + tRect.w * 0.5;
          var trayCy = tRect.y + Math.max(playedSzT.h * 0.5 + 14, tRect.h * 0.28);
          var smBoxT = getElementRectInStage(dom['score-machine'], {
            x: trayCx - 120, y: Math.max(16, tRect.y - 64), w: 240, h: 64,
            cx: trayCx, cy: Math.max(48, tRect.y - 32)
          });
          var bolt1TopX = clamp(smBoxT.cx - 42, 18, stageW - 18);
          var bolt2TopX = clamp(trayCx + 48, 18, stageW - 18);
          spawnLightningBolt(bolt1TopX, 0, smBoxT.cx, smBoxT.cy, '#ffe680');
          spawnLightningBolt(bolt2TopX, 0, trayCx, trayCy, isSupremeThunder ? '#d09eff' : '#fff0a8');
          spawnBurst(smBoxT.cx, smBoxT.cy, '#ffe680', 16, 185);
          spawnBurst(trayCx, trayCy, isSupremeThunder ? '#d09eff' : '#fff0a8', 18, 200);
          spawnEnergyArc(trayCx, trayCy, dom['hud-coins'], '#ffe08a');
          spawnEnergyArc(smBoxT.cx, smBoxT.cy, dom['hud-coins'], '#ffd866');
          spawnFloatText(trayCx, clamp(tRect.y + 24, 28, tRect.y + tRect.h * 0.30), (isSupremeThunder ? '⚡ 九霄神雷！+' : '⚡ 天雷破槛！+') + thunderCoins + '钱', '#fff099', 20, { vy: -14, noPushUp: true });
        } else {
          Audio.playSlam(isHuge);
        }

        var rect = getTableRect(true);
        var playedSz = computeTileSize(rect.w, rect.h, 6);
        var trayY = rect.y + Math.max(playedSz.h * 0.5 + 14, rect.h * 0.28);
        var handSz = computeTileSize(rect.w, rect.h, Math.max(7, state.hand.length));
        var handTopY = rect.y + rect.h - handSz.h - 22;
        var minSlamY = trayY + playedSz.h * 0.5 + 16;
        var maxSlamY = Math.max(minSlamY, handTopY - 16);
        var slamY = clamp(trayY + playedSz.h * 0.5 + 26, minSlamY, maxSlamY);

        if (isHuge) {
          dom['score-machine'].classList.add('blazing');
          triggerHitstop(0.075);
          addTrauma(0.74);
          triggerFlash('#f6cb5a', 0.28);
          var smBox = getElementRectInStage(dom['score-machine'], {
            x: rect.x + rect.w * 0.5 - 100, y: rect.y, w: 200, h: 60,
            cx: rect.x + rect.w * 0.5, cy: rect.y + 20
          });
          cachedScoreMachineRect = smBox;
          spawnFireBurst(smBox.cx, smBox.cy, 26, Math.min(140, smBox.w * 0.72));
          spawnFireBurst(rect.x + rect.w * 0.5, rect.y + 26, 18, Math.min(140, rect.w * 0.45));
          spawnFloatText(rect.x + rect.w * 0.5, slamY, '天算惊筹 +' + fmtNum(handTotal) + '!', '#ffe785', 22, { vy: -20, noPushUp: true });
          if (!willClear) {
            setDealerQuote(state.stageConfig.shock, 'shock');
          }
        } else {
          dom['score-machine'].classList.add('hot');
          addTrauma(0.28);
          spawnBurst(rect.x + rect.w * 0.5, slamY, '#f6cb5a', 18, 180);
          spawnFloatText(rect.x + rect.w * 0.5, slamY, '+' + fmtNum(handTotal) + ' 筹', '#fae094', 19, { vy: -22, noPushUp: true });
        }
        refreshScoreMachineHeat();

        /* Arm Threshold Break: triggers the exact frame displayScore contacts the red line */
        if (willClear && !state.thresholdBroken) {
          pendingThresholdBreak = true;
          pendingBreakSlamY = slamY;
          pendingBreakMinY = minSlamY;
        }

        updatePlayHUD();

        if (willClear) {
          /* Stage-Clear Celebration Hold: 1.05s (0.6s fast), skippable via click/Space/Enter */
          inStageClearHold = true;
          stageClearHoldElapsed = 0;
          return settings.fastMode ? 0.60 : 1.05;
        } else if (state.playsLeft <= 0) {
          /* Near-Miss Defeat Hold: 0.75s (0.45s fast), skippable via click/Space/Enter */
          inDefeatHold = true;
          defeatHoldElapsed = 0;
          return settings.fastMode ? 0.45 : 0.75;
        }
      }
    });

    /* Step 5: Post-hand Resolution */
    scoringQueue.push({
      phase: 'resolve',
      delay: 0.36,
      run: function () {
        inStageClearHold = false;
        stageClearHoldElapsed = 0;
        inDefeatHold = false;
        defeatHoldElapsed = 0;
        scoringSlammed = false;
        activeScoringResolution = null;
        setSpeedupPillVisible(false);
        state.displayScore = state.stageScore;
        syncProgressBarDisplay();
        if (dom['equation-row']) {
          dom['equation-row'].classList.remove('squeezing');
        }
        /* Stage 5 Iron Wall first-hand aura gift */
        if (state.stageConfig.ruleId === 'iron_wall' && state.stagePlaysMade === 1) {
          state.aura += 1;
          Audio.playDiceLand();
          showToast('玄铁壁馈赠：天机灵气 +1！', 1800);
          var auraPt = getElementCenterInStage(dom['hud-aura'], stageW * 0.8, 70);
          spawnBurst(auraPt.x, auraPt.y, '#c084fc', 18, 160);
        }

        /* Stage 6 Seal dominant suit for next hand */
        if (state.stageConfig.ruleId === 'seal_top_suit' && played.length > 0) {
          var sCounts = { zhuque: 0, xuanwu: 0, baihu: 0, qinglong: 0 };
          var k, topSuit = played[0].suit, topN = -1;
          for (k = 0; k < played.length; k++) {
            sCounts[played[k].suit]++;
          }
          for (k = 0; k < Data.SUIT_ORDER.length; k++) {
            var sid = Data.SUIT_ORDER[k];
            if (sCounts[sid] > topN) {
              topN = sCounts[sid];
              topSuit = sid;
            }
          }
          state.sealedSuit = topSuit;
        }

        /* Move played tiles to discard */
        var p;
        for (p = 0; p < state.playedTiles.length; p++) {
          state.discardPile.push(state.playedTiles[p]);
        }
        state.playedTiles = [];
        dom['score-machine'].classList.remove('hot');
        dom['score-machine'].classList.remove('blazing');

        if (state.stageScore >= state.stageConfig.target) {
          onStageCleared();
        } else if (state.playsLeft <= 0) {
          onRunDefeat();
        } else {
          drawUpToSeven(false);
          state.phase = 'playing';
          lockInputsFor(350);
          syncPlayBgmMood();
          updateHandPreview();
          updatePlayHUD();
          renderTalismanStrip('play');
          if (state.sealedSuit) {
            Audio.playSealLock();
            showToast('九霄封印：下回合「' + Data.SUITS[state.sealedSuit].name + '」不计分', 1800);
          }
          if (state.playsLeft === 1 && state.stageScore < state.stageConfig.target && !state.lastHandQuoted) {
            state.lastHandQuoted = true;
            setDealerQuote('最后一手落筹——定生死了。', 'shock');
          }
        }
      }
    });

    scoringWait = settings.fastMode ? 0.10 : 0.16;
  }

  function skipScoringAnimation() {
    if (state.screen !== 'play' || state.phase !== 'scoring' || isAnyModalOpen()) {
      return false;
    }
    /* Guard 150ms so the triggering click/Space that played the hand never insta-skips */
    if (Date.now() - scoringStartedMs < 150) {
      return false;
    }

    if (scoringSlammed) {
      scoringWait = 0;
      hitstopTimer = 0;
      state.displayScore = state.stageScore;
      syncProgressBarDisplay();
      return true;
    }

    if (!activeScoringResolution || scoringQueue.length === 0) {
      return false;
    }

    /* Fast-forward cleanly to Grand Multiply Slam with exact resolved score */
    var pi;
    for (pi = 0; pi < particles.length; pi++) {
      if (particles[pi].kind === 'arc' && particles[pi].onArrive) {
        particles[pi].onArrive = null;
      }
    }
    hitstopTimer = 0;
    var slamIdx = -1;
    var qi;
    for (qi = 0; qi < scoringQueue.length; qi++) {
      if (scoringQueue[qi].phase === 'slam') {
        slamIdx = qi;
        break;
      }
    }
    if (slamIdx < 0) {
      return false;
    }
    scoringQueue = scoringQueue.slice(slamIdx);
    var slamStep = scoringQueue.shift();
    if (slamStep && typeof slamStep.run === 'function') {
      slamStep.run();
    }
    state.displayScore = state.stageScore;
    syncProgressBarDisplay();
    scoringWait = 0.24;
    return true;
  }

  function flashTalismanSlot(idx, label) {
    var strip = dom['talisman-strip'];
    if (!strip || !strip.children[idx]) {
      return;
    }
    var card = strip.children[idx];
    if (card._trigTimer) {
      global.clearTimeout(card._trigTimer);
      card._trigTimer = null;
    }
    card.classList.remove('triggering');
    void card.offsetWidth;
    card.classList.add('triggering');
    if (label) {
      var pop = document.createElement('span');
      pop.className = 'tal-pop';
      pop.textContent = label;
      card.appendChild(pop);
      global.setTimeout(function () {
        if (pop.parentNode) {
          pop.parentNode.removeChild(pop);
        }
      }, 660);
    }
    card._trigTimer = global.setTimeout(function () {
      card.classList.remove('triggering');
      card._trigTimer = null;
    }, 340);
  }

  /* ==================== STAGE CLEAR / SHOP / RESULT ==================== */
  function onStageCleared() {
    state.phase = 'transition';

    /* Snowball talisman grows with diminishing returns (+3/+2/+1) up to SNOWBALL_CAP (+16) */
    var sIdx;
    for (sIdx = 0; sIdx < state.talismans.length; sIdx++) {
      if (Data.resolveTalismanEffectId(state.talismans, sIdx) === 'gunxueqiu') {
        state.snowballMult = Data.getNextSnowballMult(state.snowballMult);
      }
    }

    /* Compute bounty */
    var baseReward = state.stageConfig.reward;
    var oathBonus = state.oathActive ? baseReward : 0;
    if (state.oathActive) {
      state.oathClears += 1;
    }
    var leftHandBonus = state.playsLeft * 1;
    var overBonus = 0;
    if (state.stageScore >= state.stageConfig.target * 2.5) {
      overBonus = 3;
    } else if (state.stageScore >= state.stageConfig.target * 1.5) {
      overBonus = 2;
    }
    var treasureBonus = 0;
    var i;
    for (i = 0; i < state.talismans.length; i++) {
      if (Data.resolveTalismanEffectId(state.talismans, i) === 'jubaopen') {
        treasureBonus += 2;
      }
    }
    var totalCoins = baseReward + oathBonus + leftHandBonus + overBonus + treasureBonus;
    state.coins += totalCoins;

    var parts = ['过关+' + baseReward];
    if (oathBonus > 0) parts.push('立誓×2(+' + oathBonus + ')');
    if (leftHandBonus > 0) parts.push('余手+' + leftHandBonus);
    if (overBonus > 0) parts.push('破槛+' + overBonus);
    if (treasureBonus > 0) parts.push('聚宝+' + treasureBonus);
    state.lastBountyText = parts.join(' · ') + '（共+' + totalCoins + '钱）';

    /* Stage 6 Victory Gate */
    if (state.stage === 6 && !state.endlessMode) {
      saveRecordIfBetter(true);
      showResultScreen(true);
      return;
    }

    saveRecordIfBetter(false);
    openShop();
  }

  function onRunDefeat() {
    state.phase = 'idle';
    if (Audio && typeof Audio.setMood === 'function') {
      Audio.setMood('defeat');
    }
    Audio.playFail();
    saveRecordIfBetter(false);
    showResultScreen(false);
  }

  function getDefeatTacticalTip() {
    if (state.talismans.length < 3) {
      return '破局贴士：休局灵阁优先补齐灵符槽，叠起核心流派再冲高重。';
    }
    if (state.stageConfig.ruleId === 'five_or_pair') {
      return '破局贴士：五筹满局须出满 5 张或 2 张对子，善用天机骰改点凑对。';
    }
    if (state.stageConfig.ruleId === 'seal_top_suit') {
      return '破局贴士：九霄封象轮换花色，双花色构筑或天机归宗最易破封。';
    }
    if (state.stageConfig.ruleId === 'lock_reroll') {
      return '破局贴士：机枢锁筹仅剩 2 掷，留重掷触发算盘鬼，改命直冲大牌型。';
    }
    return '破局贴士：点选灵符左右调序——「+倍」置左、「×倍」置右即可指数暴涨！';
  }

  function getVictoryArchetype() {
    var has = {};
    var suitTalCount = 0;
    var i, id;
    for (i = 0; i < state.talismans.length; i++) {
      id = state.talismans[i].id;
      has[id] = true;
      if (id === 'chiyan' || id === 'xuanshui' || id === 'baihuxiao' || id === 'qinglongyin') {
        suitTalCount++;
      }
    }
    if (has.qingyisezun || suitTalCount >= 2) {
      return '万象归宗';
    }
    if (has.yujiangyin || Data.countDeckJades(state.masterDeck) >= 7) {
      return '琢玉通神';
    }
    if (has.tiansuan || has.huntianyi || has.xuantiejing) {
      return '星盘定鼎';
    }
    return '破封天算';
  }

  function showResultScreen(isVictory) {
    setScreen('result');
    var cfg = state.stageConfig;
    dom['res-stage'].textContent = '第 ' + state.stage + ' 重';
    dom['res-best-hand'].textContent = fmtNum(state.bestHandScore);
    dom['res-total-score'].textContent = fmtNum(state.totalRunScore);
    dom['res-tal-count'].textContent = state.talismans.length + ' 枚';

    if (isVictory) {
      if (Audio && typeof Audio.setMood === 'function') {
        Audio.setMood('title');
      }
      if (Audio && typeof Audio.playGrandVictory === 'function') {
        Audio.playGrandVictory();
      }
      var archetype = getVictoryArchetype();
      dom['result-badge'].textContent = '六重破局 · 天算至尊';
      dom['result-title'].textContent = archetype;
      dom['result-desc'].innerHTML =
        '九霄金算盘应声崩裂，玄帘后盲玉匠执礼长揖——自今日起，翡翠长案为你而留。' +
        ((state.oathClears > 0 || state.thunderBreaks > 0) ? ('<span class="result-tip">本局战绩：立誓破局 ' + state.oathClears + ' 局 · 天雷破槛 ' + state.thunderBreaks + ' 次</span>') : '') +
        '<span class="result-quote">' + cfg.dealer + '：「' + cfg.broken + '」</span>' +
        '<span class="result-tip">可携当前灵符阵势踏入「无尽天算模式」，挑战更高倍率极限。</span>';
      dom['btn-endless'].classList.remove('hidden');
      dom['btn-restart'].textContent = '重开六重新局';
      spawnCoinFountain(stageW * 0.5, stageH * 0.35, 50);
    } else {
      var gap = Math.max(0, cfg.target - state.stageScore);
      dom['result-badge'].textContent = state.endlessMode ? '无尽天算止步' : '筹尽局终';
      dom['result-title'].textContent = state.endlessMode ? ('止步第 ' + state.stage + ' 重') : '惜败庄局';
      dom['result-desc'].innerHTML =
        '于「' + cfg.title + '」尚差 ' + fmtNum(gap) + ' 筹破开庄槛，案前玉筹暂歇。' +
        '<span class="result-quote">' + cfg.dealer + '：「' + cfg.winLine + '」</span>' +
        '<span class="result-tip">' + getDefeatTacticalTip() + '</span>';
      dom['btn-endless'].classList.add('hidden');
      dom['btn-restart'].textContent = '再破庄局';
    }
  }

  function enterEndlessMode() {
    Audio.playButton();
    state.endlessMode = true;
    openShop();
  }

  /* ==================== SHOP (休局灵阁) ==================== */
  function getShopRefreshCost() {
    return 2 + state.shopRefreshCount;
  }

  function openShop() {
    state.shopRefreshCount = 0;
    state.inspectedTalIdx = -1;
    state.shopUseStageWhisper = true;
    dom['shop-talisman-inspector'].classList.add('hidden');
    rollShopInventory();
    setScreen('shop');
    renderShopUI(true);
  }

  function rollShopInventory() {
    var owned = {};
    var i;
    for (i = 0; i < state.talismans.length; i++) {
      owned[state.talismans[i].id] = true;
    }
    var pool = [];
    for (i = 0; i < Data.TALISMANS.length; i++) {
      if (!owned[Data.TALISMANS[i].id]) {
        pool.push(Data.TALISMANS[i]);
      }
    }
    var shuffledTals = Data.shuffleArray(pool);
    state.shopTalismans = [];
    for (i = 0; i < Math.min(3, shuffledTals.length); i++) {
      state.shopTalismans.push({
        def: shuffledTals[i],
        sold: false
      });
    }

    var shuffledScrolls = Data.shuffleArray(Data.SCROLLS);
    state.shopConsumables = [
      { kind: 'scroll', def: shuffledScrolls[0], cost: shuffledScrolls[0].cost, sold: false },
      { kind: 'scroll', def: shuffledScrolls[1], cost: shuffledScrolls[1].cost, sold: false },
      {
        kind: 'jade_pack',
        def: {
          id: 'jade_pack',
          name: '玉质雕琢包',
          glyph: '琢',
          desc: '为牌库 2 枚玉牌永久镀上随机玉质'
        },
        cost: 4,
        sold: false
      }
    ];
  }

  function renderShopUI(animateEntrance, bounceTalIdx) {
    var nextCfg = Data.getStageConfig(state.stage + 1);
    var stageWhisper = (Data.STAGE_WHISPERS && Data.STAGE_WHISPERS[state.stage])
      ? Data.STAGE_WHISPERS[state.stage]
      : (Data.STAGE_WHISPERS ? Data.STAGE_WHISPERS.endless : Data.SHOP_WHISPERS[0]);
    var whisper = state.shopUseStageWhisper
      ? stageWhisper
      : Data.SHOP_WHISPERS[state.shopWhisperIdx % Data.SHOP_WHISPERS.length];
    dom['shop-bounty-text'].innerHTML =
      '<div class="shop-bounty-main">' + (state.lastBountyText || '休局整备，构筑灵符') + '</div>' +
      '<div class="shop-whisper">' + whisper + '</div>';
    dom['shop-coins'].textContent = '钱 ' + state.coins;
    dom['shop-next-title'].textContent = '第' + nextCfg.stage + '重 · ' + nextCfg.title;
    dom['shop-next-target'].textContent = '门槛 ' + fmtNum(nextCfg.target);
    dom['shop-next-rule'].textContent = nextCfg.ruleShort;
    if (dom['shop-next-taunt']) {
      dom['shop-next-taunt'].textContent = nextCfg.dealer + '：「' + nextCfg.taunt + '」';
    }
    dom['shop-tal-count'].textContent = state.talismans.length + '/5';
    dom['btn-shop-next'].textContent = '踏入第 ' + nextCfg.stage + ' 重';

    var refreshCost = getShopRefreshCost();
    dom['btn-shop-refresh'].disabled = state.coins < refreshCost;
    dom['btn-shop-refresh'].textContent = '刷新灵阁 (' + refreshCost + '钱)';

    renderTalismanStrip('shop', bounceTalIdx);

    /* Render 3 Talismans (stagger entrance capped at 24ms on open/refresh) */
    var tGrid = dom['shop-talismans-grid'];
    tGrid.innerHTML = '';
    var i, item, card, canBuy;
    var enterIdx = 0;
    for (i = 0; i < state.shopTalismans.length; i++) {
      item = state.shopTalismans[i];
      card = document.createElement('button');
      card.type = 'button';
      card.className = 'merch-card rarity-' + item.def.rarity + (item.sold ? ' sold' : '') + (animateEntrance ? ' merch-enter' : '');
      if (animateEntrance) {
        card.style.animationDelay = (enterIdx * 24) + 'ms';
        enterIdx++;
      }
      canBuy = !item.sold && state.coins >= item.def.cost;
      card.innerHTML =
        '<div class="merch-top">' +
          '<span class="merch-glyph" style="color:' + item.def.accent + '">' + item.def.glyph + '</span>' +
          '<div><div class="merch-name">' + item.def.name + '</div><div class="merch-tag">' + item.def.tag + '</div></div>' +
        '</div>' +
        '<div class="merch-desc">' + formatShopDesc(item.def.desc) + '</div>' +
        '<div class="merch-price' + (canBuy ? '' : ' cant-afford') + '">' + (item.sold ? '已购入' : (item.def.cost + ' 铜钱')) + '</div>';
      (function (idx, cardEl) {
        cardEl.addEventListener('click', function () {
          buyShopTalisman(idx, cardEl);
        });
      })(i, card);
      tGrid.appendChild(card);
    }

    /* Render 2 Scrolls + 1 Jade Pack */
    var cGrid = dom['shop-consumables-grid'];
    cGrid.innerHTML = '';
    for (i = 0; i < state.shopConsumables.length; i++) {
      item = state.shopConsumables[i];
      card = document.createElement('button');
      card.type = 'button';
      card.className = 'merch-card' + (item.kind === 'jade_pack' ? ' rarity-rare' : '') + (item.sold ? ' sold' : '') + (animateEntrance ? ' merch-enter' : '');
      if (animateEntrance) {
        card.style.animationDelay = (enterIdx * 24) + 'ms';
        enterIdx++;
      }
      canBuy = !item.sold && state.coins >= item.cost;
      var tagText = item.kind === 'jade_pack' ? '雕琢×2' : '升阶卷';
      var accentCol = item.kind === 'jade_pack' ? '#5de8ff' : '#f6cb5a';
      card.innerHTML =
        '<div class="merch-top">' +
          '<span class="merch-glyph" style="color:' + accentCol + '">' + item.def.glyph + '</span>' +
          '<div><div class="merch-name">' + item.def.name + '</div><div class="merch-tag">' + tagText + '</div></div>' +
        '</div>' +
        '<div class="merch-desc">' + formatShopDesc(item.def.desc) + '</div>' +
        '<div class="merch-price' + (canBuy ? '' : ' cant-afford') + '">' + (item.sold ? '已使用' : (item.cost + ' 铜钱')) + '</div>';
      (function (idx, cardEl) {
        cardEl.addEventListener('click', function () {
          buyShopConsumable(idx, cardEl);
        });
      })(i, card);
      cGrid.appendChild(card);
    }
  }

  function buyShopTalisman(idx, cardEl) {
    if (isInputLocked()) {
      return;
    }
    var item = state.shopTalismans[idx];
    if (!item || item.sold) {
      return;
    }
    if (state.talismans.length >= 5) {
      Audio.playError();
      shakeElement(cardEl);
      showToast('灵符槽已满(5/5)，点击上方灵符可先售出腾位', 1700);
      return;
    }
    if (state.coins < item.def.cost) {
      Audio.playError();
      shakeElement(cardEl);
      showToast('铜钱不足', 1200);
      return;
    }
    state.coins -= item.def.cost;
    item.sold = true;
    state.talismans.push({ id: item.def.id });
    Audio.playBuy();
    showToast('已装备「' + item.def.name + '」', 1400);
    renderShopUI(false, state.talismans.length - 1);
  }

  function buyShopConsumable(idx, cardEl) {
    if (isInputLocked()) {
      return;
    }
    var item = state.shopConsumables[idx];
    if (!item || item.sold) {
      return;
    }
    if (state.coins < item.cost) {
      Audio.playError();
      shakeElement(cardEl);
      showToast('铜钱不足', 1200);
      return;
    }
    state.coins -= item.cost;
    item.sold = true;
    Audio.playBuy();

    if (item.kind === 'scroll') {
      var names = [];
      var h;
      for (h = 0; h < item.def.hands.length; h++) {
        var hid = item.def.hands[h];
        state.handLevels[hid] = (state.handLevels[hid] || 1) + 1;
        names.push(Data.HAND_MAP[hid].name + '→Lv.' + state.handLevels[hid]);
      }
      showToast('星宿升阶：' + names.join('、'), 2000);
    } else if (item.kind === 'jade_pack') {
      openJadePack();
    }
    renderShopUI();
  }

  function openJadePack() {
    var plainTiles = [];
    var jadedTiles = [];
    var i, j;
    for (i = 0; i < state.masterDeck.length; i++) {
      if (!state.masterDeck[i].jade) {
        plainTiles.push(state.masterDeck[i]);
      } else {
        jadedTiles.push(state.masterDeck[i]);
      }
    }
    var picks = Data.shuffleArray(plainTiles).slice(0, 2);
    if (picks.length < 2) {
      var backfill = Data.shuffleArray(jadedTiles).slice(0, 2 - picks.length);
      picks = picks.concat(backfill);
    }
    var html = '';
    for (i = 0; i < picks.length; i++) {
      var jadePool = [];
      for (j = 0; j < Data.JADE_ALL_LIST.length; j++) {
        if (Data.JADE_ALL_LIST[j] !== picks[i].jade) {
          jadePool.push(Data.JADE_ALL_LIST[j]);
        }
      }
      var jId = jadePool[Math.floor(Math.random() * jadePool.length)] || 'gold';
      picks[i].jade = jId;
      var sDef = Data.SUITS[picks[i].suit];
      var jDef = Data.JADES[jId];
      html +=
        '<div class="reveal-tile-card" style="border-color:' + jDef.border + '">' +
          '<div class="reveal-tile-rank" style="color:' + sDef.color + '">' + picks[i].rank + '</div>' +
          '<div class="reveal-tile-suit" style="color:' + sDef.color + '">' + sDef.name + '</div>' +
          '<span class="jade-chip jade-' + jId + '">' + jDef.name + '</span>' +
          '<div style="font-size:10px;color:#3d4a43;margin-top:4px;font-weight:700">' + jDef.desc + '</div>' +
        '</div>';
    }
    dom['jade-reveal-cards'].innerHTML = html;
    dom['modal-jade-reveal'].classList.remove('hidden');
    lockInputsFor(350);
    if (jadeRevealAudioTimer) {
      global.clearTimeout(jadeRevealAudioTimer);
    }
    jadeRevealAudioTimer = global.setTimeout(function () {
      jadeRevealAudioTimer = null;
      Audio.playDiceLand();
    }, 140);
  }

  function doShopRefresh() {
    if (isInputLocked()) {
      return;
    }
    var cost = getShopRefreshCost();
    if (state.coins < cost) {
      Audio.playError();
      shakeElement(dom['btn-shop-refresh']);
      showToast('刷新需要 ' + cost + ' 铜钱', 1200);
      return;
    }
    state.coins -= cost;
    state.shopRefreshCount += 1;
    if (state.shopTotalRefreshes > 0) {
      state.shopWhisperIdx = (state.shopWhisperIdx + 1) % Data.SHOP_WHISPERS.length;
    }
    state.shopTotalRefreshes += 1;
    state.shopUseStageWhisper = false;
    Audio.playShopRefresh();
    rollShopInventory();
    renderShopUI(true);
  }

  /* ==================== TALISMAN STRIP & REORDER ==================== */
  function closeTalismanInspector(context) {
    var insp = (context === 'shop') ? dom['shop-talisman-inspector'] : dom['talisman-inspector'];
    var wasOpen = !!(insp && !insp.classList.contains('hidden'));
    if (insp) {
      insp.classList.add('hidden');
    }
    if (state.inspectedTalIdx !== -1) {
      state.inspectedTalIdx = -1;
      renderTalismanStrip(context);
    }
    if (context === 'play' && wasOpen) {
      refreshTableRect();
      layoutHandVisuals(false);
    }
  }

  function getTalismanLiveBadge(idx) {
    var ownId = state.talismans[idx].id;
    var effId = Data.resolveTalismanEffectId(state.talismans, idx);
    if (!effId) {
      return { text: ownId === 'xuantiejing' ? '无右侧' : '', cls: '', slotCls: '' };
    }
    if (ownId === 'xuantiejing') {
      if (effId === 'pofu') {
        var mirrorPofuReady = (state.screen === 'play' && state.playsLeft === 1);
        return {
          text: mirrorPofuReady ? '复·就绪×2.2' : ('复·' + Data.TALISMAN_MAP[effId].glyph),
          cls: mirrorPofuReady ? ' live-hot' : ' live-mirror',
          slotCls: mirrorPofuReady ? ' pofu-ready' : ''
        };
      }
      return { text: '复·' + Data.TALISMAN_MAP[effId].glyph, cls: ' live-mirror', slotCls: '' };
    }
    if (effId === 'suanpangui') return { text: '+' + Math.min(Data.SUANPANGUI_CAP, state.rerollsLeft * Data.SUANPANGUI_STEP) + '倍', cls: '', slotCls: '' };
    if (effId === 'gunxueqiu') return { text: '+' + Math.min(Data.SNOWBALL_CAP, state.snowballMult) + '倍', cls: '', slotCls: '' };
    if (effId === 'jubaopen') return { text: '+' + Math.min(Data.JUBAOPEN_CAP, state.coins) + '倍', cls: '', slotCls: '' };
    if (effId === 'yujiangyin') {
      var jc = Data.countDeckJades(state.masterDeck);
      var yCur = Math.min(Data.YUJIANGYIN_CAP, Math.round((1 + jc * Data.YUJIANGYIN_STEP) * 100) / 100);
      return { text: '×' + yCur, cls: '', slotCls: '' };
    }
    if (effId === 'lingquan') return { text: '+' + Math.min(Data.LINGQUAN_CAP, state.stageDiceUsed * Data.LINGQUAN_STEP) + '倍', cls: '', slotCls: '' };
    if (effId === 'pofu') {
      var isReady = (state.screen === 'play' && state.playsLeft === 1);
      return {
        text: isReady ? '就绪×2.2!' : '末手×2.2',
        cls: isReady ? ' live-hot' : '',
        slotCls: isReady ? ' pofu-ready' : ''
      };
    }
    if (effId === 'tiansuan') return { text: '×1.85', cls: '', slotCls: '' };
    if (effId === 'qingyisezun') return { text: '×1.9', cls: '', slotCls: '' };
    if (effId === 'xuleifu') {
      var xCur = Math.min(Data.XULEIFU_CAP, Math.round((1 + state.stageRerollsUsed * Data.XULEIFU_STEP) * 100) / 100);
      return { text: '×' + xCur, cls: state.stageRerollsUsed > 0 ? ' live-hot' : '', slotCls: '' };
    }
    if (effId === 'ranyuyin') return { text: '同花重触', cls: '', slotCls: '' };
    if (effId === 'wuxinglian') return { text: '≥6阶×', cls: '', slotCls: '' };
    if (effId === 'dujieyin') {
      return {
        text: state.oathActive ? '立誓×1.75!' : '+6倍',
        cls: state.oathActive ? ' live-hot' : '',
        slotCls: state.oathActive ? ' pofu-ready' : ''
      };
    }
    return { text: Data.TALISMAN_MAP[ownId].tag, cls: '', slotCls: '' };
  }

  function renderTalismanStrip(context, bounceIdx) {
    var strip = (context === 'shop') ? dom['shop-talisman-strip'] : dom['talisman-strip'];
    var insp = (context === 'shop') ? dom['shop-talisman-inspector'] : dom['talisman-inspector'];
    if (!strip) {
      return;
    }
    strip.innerHTML = '';
    var i, slot, tItem, def, badge;
    for (i = 0; i < 5; i++) {
      slot = document.createElement('button');
      slot.type = 'button';
      if (i < state.talismans.length) {
        tItem = state.talismans[i];
        def = Data.TALISMAN_MAP[tItem.id];
        badge = getTalismanLiveBadge(i);
        slot.className = 'tal-slot filled rarity-' + def.rarity + badge.slotCls + (state.inspectedTalIdx === i ? ' selected' : '') + (bounceIdx === i ? ' tal-bounce' : '');
        slot.innerHTML =
          '<span class="tal-glyph" style="color:' + def.accent + '">' + def.glyph + '</span>' +
          '<span class="tal-name">' + def.name + '</span>' +
          '<span class="tal-live' + badge.cls + '">' + badge.text + '</span>';
        (function (slotIdx, ctxName) {
          slot.addEventListener('click', function () {
            if (ctxName === 'play' && state.phase !== 'playing') {
              return;
            }
            if (ctxName === 'play' && state.fateOpen) {
              closeFatePopover();
            }
            Audio.playButton();
            state.inspectedTalIdx = (state.inspectedTalIdx === slotIdx) ? -1 : slotIdx;
            renderTalismanStrip(ctxName);
          });
        })(i, context);
      } else {
        slot.className = 'tal-slot empty';
        slot.disabled = true;
        slot.textContent = '灵符位';
      }
      strip.appendChild(slot);
    }
    if (context === 'play') {
      applyTalismanResonanceClasses();
    }

    /* Update inspector */
    if (state.inspectedTalIdx >= 0 && state.inspectedTalIdx < state.talismans.length) {
      var curId = state.talismans[state.inspectedTalIdx].id;
      var curDef = Data.TALISMAN_MAP[curId];
      var sellPrice = Math.max(2, Math.floor(curDef.cost / 2));
      var nameEl = (context === 'shop') ? dom['shop-insp-name'] : dom['insp-name'];
      var loreEl = (context === 'shop') ? dom['shop-insp-lore'] : dom['insp-lore'];
      var descEl = (context === 'shop') ? dom['shop-insp-desc'] : dom['insp-desc'];
      var leftBtn = (context === 'shop') ? dom['btn-shop-tal-left'] : dom['btn-tal-left'];
      var rightBtn = (context === 'shop') ? dom['btn-shop-tal-right'] : dom['btn-tal-right'];
      var sellBtn = (context === 'shop') ? dom['btn-shop-tal-sell'] : dom['btn-tal-sell'];
      nameEl.textContent = curDef.name + ' (' + (state.inspectedTalIdx + 1) + '/' + state.talismans.length + ')';
      if (loreEl) {
        loreEl.textContent = curDef.lore ? ('「' + curDef.lore + '」') : '';
      }
      var descText = curDef.desc;
      if (curId === 'xuantiejing') {
        var copiedId = Data.resolveTalismanEffectId(state.talismans, state.inspectedTalIdx);
        if (copiedId && Data.TALISMAN_MAP[copiedId]) {
          descText += ' · 当前复制：' + Data.TALISMAN_MAP[copiedId].name;
        } else {
          descText += ' · 右侧空槽 · 请左移';
        }
      }
      descEl.textContent = descText;
      leftBtn.disabled = (state.inspectedTalIdx <= 0);
      rightBtn.disabled = (state.inspectedTalIdx >= state.talismans.length - 1);
      sellBtn.textContent = '售出 (+' + sellPrice + '钱)';
      insp.classList.remove('hidden');
      if (context === 'play') {
        refreshTableRect();
        layoutHandVisuals(false);
      }
    } else if (insp) {
      var hadOpen = !insp.classList.contains('hidden');
      insp.classList.add('hidden');
      if (context === 'play' && hadOpen) {
        refreshTableRect();
        layoutHandVisuals(false);
      }
    }
  }

  function moveInspectedTalisman(dir, context) {
    if (context === 'play' && state.phase !== 'playing') {
      return;
    }
    var idx = state.inspectedTalIdx;
    var next = idx + dir;
    if (idx < 0 || next < 0 || next >= state.talismans.length) {
      return;
    }
    var tmp = state.talismans[idx];
    state.talismans[idx] = state.talismans[next];
    state.talismans[next] = tmp;
    state.inspectedTalIdx = next;
    Audio.playTalismanSwap(dir);
    renderTalismanStrip(context, next);
    if (context === 'play') {
      updateHandPreview();
    }
  }

  function sellInspectedTalisman(context) {
    if (context === 'play' && state.phase !== 'playing') {
      return;
    }
    var idx = state.inspectedTalIdx;
    if (idx < 0 || idx >= state.talismans.length) {
      return;
    }
    var def = Data.TALISMAN_MAP[state.talismans[idx].id];
    var sellPrice = Math.max(2, Math.floor(def.cost / 2));
    state.talismans.splice(idx, 1);
    state.coins += sellPrice;
    state.inspectedTalIdx = -1;
    Audio.playCoin();
    showToast('售出「' + def.name + '」获得 +' + sellPrice + ' 铜钱', 1400);
    if (context === 'shop') {
      renderShopUI();
    } else {
      renderTalismanStrip('play');
      updatePlayHUD();
      updateHandPreview();
    }
  }

  /* ==================== HUD SYNC ==================== */
  function updatePlayHUD() {
    var cfg = state.stageConfig;
    var bossTag = cfg.isBoss ? 'BOSS ' : '';
    var stageLabel = cfg.endless ? ('无尽第' + cfg.stage + '重 · ' + bossTag + cfg.title) : ('第' + cfg.stage + '/6重 · ' + bossTag + cfg.title);
    dom['hud-stage-pill'].textContent = stageLabel;
    if (cfg.isBoss) {
      dom['hud-stage-pill'].classList.add('is-boss');
    } else {
      dom['hud-stage-pill'].classList.remove('is-boss');
    }
    dom['hud-stage-pill'].setAttribute('data-tip', stageLabel + '：' + (cfg.ruleFull || cfg.ruleShort));
    dom['hud-dealer-name'].textContent = cfg.dealer;
    dom['hud-dealer-rule'].textContent = cfg.ruleShort;
    dom['hud-dealer-rule'].setAttribute('data-tip', cfg.ruleFull || cfg.ruleShort);
    dom['hud-coins'].textContent = '钱 ' + state.coins;
    dom['hud-aura'].textContent = '灵 ' + state.aura;
    dom['hud-target'].textContent = fmtNum(cfg.target);
    syncProgressBarDisplay();

    var sealedBanner = dom['hud-sealed-banner'];
    var wasSealedHidden = sealedBanner ? sealedBanner.classList.contains('hidden') : true;
    if (state.sealedSuit) {
      sealedBanner.textContent = '九霄封印生效：本手「' + Data.SUITS[state.sealedSuit].name + '」玉牌不计分';
      sealedBanner.classList.remove('hidden');
      if (wasSealedHidden) {
        refreshTableRect();
      }
    } else {
      sealedBanner.classList.add('hidden');
      if (!wasSealedHidden) {
        refreshTableRect();
      }
    }

    var selCount = countSelected();
    var finePtr = isFinePointerDevice();
    var sortKeyHint = finePtr ? ' [S]' : '';
    var recKeyHint = finePtr ? ' [H]' : '';
    dom['hud-deck'].textContent = '牌库 ' + state.drawPile.length + '/' + state.masterDeck.length;
    dom['hud-selected'].textContent = '已选 ' + selCount + '/5';
    dom['btn-sort'].textContent = (state.sortMode === 'rank' ? '按点数' : '按花色') + sortKeyHint;

    var interactive = (state.phase === 'playing');
    if (dom['btn-recommend']) {
      if (cfg.isBoss) {
        dom['btn-recommend'].textContent = 'Boss禁提示';
        dom['btn-recommend'].classList.add('is-boss-locked');
        dom['btn-recommend'].disabled = true;
      } else {
        dom['btn-recommend'].textContent = '提示 ' + state.hintsLeft + '/' + state.hintsMax + recKeyHint;
        dom['btn-recommend'].classList.remove('is-boss-locked');
        dom['btn-recommend'].disabled = !interactive || state.hand.length === 0 || state.hintsLeft <= 0;
      }
    }

    dom['hud-rerolls'].textContent = '剩 ' + state.rerollsLeft + ' 次';
    dom['hud-plays'].textContent = '剩 ' + state.playsLeft + ' 手';
    dom['hud-fate-aura'].textContent = (interactive && state.aura > 0 && selCount !== 1) ? '选1牌改命' : ('灵气 ' + state.aura);

    dom['btn-reroll'].disabled = !interactive || state.rerollsLeft <= 0 || selCount === 0;
    dom['btn-play'].disabled = !interactive || state.playsLeft <= 0 || selCount === 0;
    dom['btn-fate'].disabled = !interactive || state.aura <= 0;
    if (!interactive || selCount !== 1 || state.aura <= 0) {
      dom['btn-fate'].classList.add('is-standby');
    } else {
      dom['btn-fate'].classList.remove('is-standby');
    }
    dom['btn-clear'].disabled = !interactive || selCount === 0;
    dom['btn-sort'].disabled = !interactive;

    if (dom['btn-oath']) {
      if (state.oathActive) {
        dom['btn-oath'].classList.remove('hidden');
        dom['btn-oath'].classList.remove('armed');
        dom['btn-oath'].classList.add('active');
        dom['btn-oath'].textContent = '血誓·赏×2';
        dom['btn-oath'].disabled = false;
      } else if (state.stagePlaysMade === 0) {
        dom['btn-oath'].classList.remove('hidden');
        dom['btn-oath'].classList.remove('active');
        if (state.oathArmed) {
          dom['btn-oath'].classList.add('armed');
          dom['btn-oath'].textContent = '再点确认立誓';
        } else {
          dom['btn-oath'].classList.remove('armed');
          dom['btn-oath'].textContent = '立誓破局';
        }
        dom['btn-oath'].disabled = !interactive;
      } else {
        dom['btn-oath'].classList.add('hidden');
        dom['btn-oath'].classList.remove('active');
        dom['btn-oath'].classList.remove('armed');
      }
    }
  }

  /* ==================== MODALS & SETTINGS ==================== */
  function syncSettingsUI() {
    Audio.setMuted(!settings.sound);
    if (settings.reduceShake) {
      trauma = 0;
    }
    if (document.body) {
      if (settings.reduceShake) {
        document.body.classList.add('reduce-motion');
      } else {
        document.body.classList.remove('reduce-motion');
      }
    }
    updateSwitch(dom['sw-audio'], settings.sound);
    updateSwitch(dom['sw-fast'], settings.fastMode);
    updateSwitch(dom['sw-reduce-shake'], settings.reduceShake);
    updateSwitch(dom['sw-reduce-flash'], settings.reduceFlash);

    var muteBtns = [dom['btn-mute'], dom['btn-title-mute']];
    var i;
    for (i = 0; i < muteBtns.length; i++) {
      if (muteBtns[i]) {
        muteBtns[i].setAttribute('aria-label', settings.sound ? '关闭音效' : '开启音效');
        muteBtns[i].setAttribute('aria-pressed', settings.sound ? 'false' : 'true');
        if (settings.sound) {
          muteBtns[i].classList.remove('muted');
        } else {
          muteBtns[i].classList.add('muted');
        }
      }
    }
    saveJson(STORAGE_KEY_SETTINGS, settings);
  }

  function updateSwitch(btn, isOn) {
    if (!btn) {
      return;
    }
    btn.setAttribute('aria-checked', isOn ? 'true' : 'false');
    btn.textContent = isOn ? '开启' : '关闭';
    if (isOn) {
      btn.classList.add('on');
    } else {
      btn.classList.remove('on');
    }
  }

  var desktopHandRows = {};

  function renderDesktopHandRef(activeHandId) {
    var list = dom['desktop-hand-ref-list'];
    if (!list) {
      return;
    }
    list.innerHTML = '';
    desktopHandRows = {};
    var i, def, stats, row;
    for (i = 0; i < Data.HAND_TYPES.length; i++) {
      def = Data.HAND_TYPES[i];
      stats = Data.getHandStats(def.id, state.handLevels);
      row = document.createElement('div');
      row.className = 'rail-hand-row' + (activeHandId === def.id ? ' is-active' : '');
      row.setAttribute('title', def.name + '：' + def.shortDesc);
      row.innerHTML =
        '<div class="rail-hand-left">' +
          '<span class="rail-hand-name">' + def.name + '</span>' +
          '<span class="rail-hand-lv' + (stats.level > 1 ? ' is-up' : '') + '">Lv.' + stats.level + '</span>' +
        '</div>' +
        '<div class="rail-hand-score"><span class="hg-c">' + stats.baseChips + '</span><span class="rail-hand-x">×</span><span class="hg-m">' + stats.baseMult + '</span></div>';
      list.appendChild(row);
      desktopHandRows[def.id] = row;
    }
  }

  function highlightDesktopHandRef(activeHandId) {
    var k;
    for (k in desktopHandRows) {
      if (desktopHandRows.hasOwnProperty(k) && desktopHandRows[k]) {
        if (k === activeHandId) {
          desktopHandRows[k].classList.add('is-active');
        } else {
          desktopHandRows[k].classList.remove('is-active');
        }
      }
    }
  }

  function openHandsGuide() {
    Audio.playButton();
    hideToast();
    var list = dom['hands-guide-list'];
    list.innerHTML = '';

    /* Secret Bonus Tier: 五福同筹 (5-of-a-kind, scales with four_kind upgrades) */
    var fkStats = Data.getHandStats('four_kind', state.handLevels);
    var fkDef = Data.HAND_MAP.four_kind;
    var fiveChips = 140 + (fkStats.level - 1) * fkDef.upChips;
    var fiveMult = 10 + (fkStats.level - 1) * fkDef.upMult;
    var secretRow = document.createElement('div');
    secretRow.className = 'hand-guide-row secret-tier';
    secretRow.innerHTML =
      '<div class="hg-left">' +
        '<span class="hg-name">五福同筹</span>' +
        '<span class="hg-lv">隐藏·四喜Lv.' + fkStats.level + '</span>' +
        '<span class="hg-desc">改命凑齐五枚同点数</span>' +
      '</div>' +
      '<div class="hg-score"><span class="hg-c">' + fiveChips + '筹</span> × <span class="hg-m">' + fiveMult + '倍</span></div>';
    list.appendChild(secretRow);

    var i, def, stats, row;
    for (i = 0; i < Data.HAND_TYPES.length; i++) {
      def = Data.HAND_TYPES[i];
      stats = Data.getHandStats(def.id, state.handLevels);
      row = document.createElement('div');
      row.className = 'hand-guide-row';
      row.innerHTML =
        '<div class="hg-left">' +
          '<span class="hg-name">' + def.name + '</span>' +
          '<span class="hg-lv">Lv.' + stats.level + '</span>' +
          '<span class="hg-desc">' + def.shortDesc + '</span>' +
        '</div>' +
        '<div class="hg-score"><span class="hg-c">' + stats.baseChips + '筹</span> × <span class="hg-m">' + stats.baseMult + '倍</span></div>';
      list.appendChild(row);
    }
    dom['modal-hands'].classList.remove('hidden');
  }

  function openDeckPopover() {
    if (state.screen !== 'play') {
      return;
    }
    Audio.playButton();
    hideToast();
    var drawCount = state.drawPile.length;
    var discCount = state.discardPile.length;
    var totalCount = state.masterDeck.length;
    dom['deck-summary-bar'].textContent = '待抽 ' + drawCount + ' 枚 · 弃牌 ' + discCount + ' 枚 · 全库 ' + totalCount + ' 枚';

    var suitRanks = { zhuque: [], xuanwu: [], baihu: [], qinglong: [] };
    var drawJadeCounts = { gold: 0, blood: 0, glass: 0, iron: 0 };
    var totalJadeCounts = { gold: 0, blood: 0, glass: 0, iron: 0 };
    var i, t, sid, sDef, jid, jDef;

    for (i = 0; i < state.drawPile.length; i++) {
      t = state.drawPile[i];
      if (suitRanks[t.suit]) {
        suitRanks[t.suit].push(t.rank);
      }
      if (t.jade && drawJadeCounts.hasOwnProperty(t.jade)) {
        drawJadeCounts[t.jade]++;
      }
    }
    for (i = 0; i < state.masterDeck.length; i++) {
      t = state.masterDeck[i];
      if (t.jade && totalJadeCounts.hasOwnProperty(t.jade)) {
        totalJadeCounts[t.jade]++;
      }
    }

    var suitsHtml = '';
    for (i = 0; i < Data.SUIT_ORDER.length; i++) {
      sid = Data.SUIT_ORDER[i];
      sDef = Data.SUITS[sid];
      var ranks = suitRanks[sid].slice();
      ranks.sort(function (a, b) { return b - a; });
      var rankStr = ranks.length > 0 ? ranks.join(' ') : '已抽空';
      suitsHtml +=
        '<div class="deck-suit-card" style="border-color:' + sDef.glow + '">' +
          '<div class="deck-suit-head">' +
            '<span style="color:' + sDef.color + '">' + sDef.name + '</span>' +
            '<span style="color:#fae094">余 ' + ranks.length + ' 枚</span>' +
          '</div>' +
          '<div class="deck-suit-ranks">' + rankStr + '</div>' +
        '</div>';
    }
    dom['deck-suits-grid'].innerHTML = suitsHtml;

    var jadesHtml = '';
    for (i = 0; i < Data.JADE_ALL_LIST.length; i++) {
      jid = Data.JADE_ALL_LIST[i];
      jDef = Data.JADES[jid];
      jadesHtml +=
        '<div class="deck-jade-row">' +
          '<span class="jade-chip jade-' + jid + '">' + jDef.name + '</span>' +
          '<span>' + drawJadeCounts[jid] + ' / ' + totalJadeCounts[jid] + '</span>' +
        '</div>';
    }
    dom['deck-jades-grid'].innerHTML = jadesHtml;
    dom['modal-deck'].classList.remove('hidden');
  }

  function openSettingsModal() {
    Audio.playButton();
    hideToast();
    dom['modal-settings'].classList.remove('hidden');
  }

  function closeAllModals() {
    dom['modal-settings'].classList.add('hidden');
    dom['modal-hands'].classList.add('hidden');
    dom['modal-jade-reveal'].classList.add('hidden');
    if (dom['modal-deck']) {
      dom['modal-deck'].classList.add('hidden');
    }
  }

  /* ==================== PARTICLES & FX ==================== */
  function spawnBurst(x, y, color, count, speed) {
    var n = settings.reduceFlash ? Math.ceil(count * 0.5) : count;
    var i, ang, spd;
    for (i = 0; i < n; i++) {
      ang = Math.random() * Math.PI * 2;
      spd = (0.35 + Math.random() * 0.85) * (speed || 150);
      particles.push({
        kind: 'spark',
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 2.2 + Math.random() * 3.4,
        color: color,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.34,
        gravity: 340
      });
    }
  }

  function spawnFireBurst(x, y, count, spreadW) {
    var cols = ['#ff5a3c', '#f5b93b', '#fae094', '#ff8c42'];
    var n = settings.reduceFlash ? Math.ceil(count * 0.5) : count;
    var span = spreadW || 140;
    var i;
    for (i = 0; i < n; i++) {
      particles.push({
        kind: 'flame',
        x: x + (Math.random() - 0.5) * span,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 85,
        vy: -90 - Math.random() * 140,
        size: 5 + Math.random() * 8,
        color: cols[Math.floor(Math.random() * cols.length)],
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        gravity: -40
      });
    }
  }

  function spawnCoinFountain(x, y, count) {
    var n = settings.reduceFlash ? Math.ceil(count * 0.5) : count;
    var i, ang, spd;
    for (i = 0; i < n; i++) {
      ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.45;
      spd = 170 + Math.random() * 240;
      particles.push({
        kind: 'coin',
        x: x + (Math.random() - 0.5) * 60,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 6 + Math.random() * 4,
        color: (i % 5 === 0) ? '#ff5266' : '#f6cb5a',
        spin: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.55,
        gravity: 480
      });
    }
  }

  function spawnShardBurst(x, y, count) {
    var cols = ['#ff4a4a', '#ff6b57', '#f6cb5a', '#fff0a8'];
    var n = settings.reduceFlash ? Math.ceil(count * 0.55) : count;
    var i, ang, spd;
    for (i = 0; i < n; i++) {
      ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.4;
      spd = 135 + Math.random() * 245;
      particles.push({
        kind: 'shard',
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 3.5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: cols[i % cols.length],
        life: 0,
        maxLife: 0.55 + Math.random() * 0.42,
        gravity: 520
      });
    }
  }

  function spawnLightningBolt(x1, y1, x2, y2, color) {
    if (particles.length >= 240) {
      return;
    }
    var pts = [{ x: x1, y: y1 }];
    var segs = 7;
    var i, t, jx, jy;
    for (i = 1; i < segs; i++) {
      t = i / segs;
      jx = (Math.random() - 0.5) * 34;
      jy = (Math.random() - 0.5) * 14;
      pts.push({ x: lerp(x1, x2, t) + jx, y: lerp(y1, y2, t) + jy });
    }
    pts.push({ x: x2, y: y2 });
    particles.push({
      kind: 'lightning',
      pts: pts,
      x: x2,
      y: y2,
      vx: 0,
      vy: 0,
      size: 3.4,
      color: color || '#ffe680',
      life: 0,
      maxLife: 0.34,
      gravity: 0
    });
  }

  function spawnEnergyArc(startX, startY, targetEl, color, onArrive) {
    var end = getElementCenterInStage(targetEl, stageW * 0.5, 190);
    var dx = end.x - startX;
    var dy = end.y - startY;
    var bend = (dx >= 0 ? -1 : 1) * clamp(Math.sqrt(dx * dx + dy * dy) * 0.24, 22, 68);
    var ctrlX = clamp((startX + end.x) * 0.5 + bend * 0.45, 18, stageW - 18);
    var ctrlY = clamp(Math.min(startY, end.y) - Math.abs(bend) * 0.65, 18, stageH - 18);
    var dur = settings.fastMode ? 0.11 : 0.18;
    var trailCount = settings.reduceFlash ? 1 : 3;
    var i;
    for (i = 0; i < trailCount; i++) {
      particles.push({
        kind: 'arc',
        sx: startX,
        sy: startY,
        cx: ctrlX,
        cy: ctrlY,
        ex: end.x,
        ey: end.y,
        x: startX,
        y: startY,
        px: startX,
        py: startY,
        size: i === 0 ? 5.2 : (3.8 - i * 0.9),
        color: color || '#fae094',
        life: -i * 0.018,
        maxLife: dur,
        onArrive: i === 0 ? onArrive : null
      });
    }
  }

  function spawnFloatText(x, y, text, color, size, opts) {
    var adjustedX = x;
    var adjustedY = y;
    var noPushUp = !!(opts && opts.noPushUp);
    var hasOverlap = !noPushUp;
    var guard = 0;
    var staggered = false;
    var i, ft;
    while (hasOverlap && guard < 6) {
      hasOverlap = false;
      for (i = 0; i < floatingTexts.length; i++) {
        ft = floatingTexts[i];
        if (ft.life < ft.maxLife * 0.82 && Math.abs(ft.x - adjustedX) < 68 && Math.abs(ft.y - adjustedY) < 26) {
          adjustedY -= 26;
          if (!staggered) {
            adjustedX = clamp(adjustedX + floatStaggerDir * 10, 56, stageW - 56);
            floatStaggerDir = -floatStaggerDir;
            staggered = true;
          }
          hasOverlap = true;
          break;
        }
      }
      guard++;
    }
    var textPad = clamp(Math.round((text ? String(text).length : 4) * (size || 16) * 0.26), 54, Math.floor(stageW * 0.36));
    adjustedX = clamp(adjustedX, textPad, stageW - textPad);
    adjustedY = Math.max(28, adjustedY);
    floatingTexts.push({
      x: adjustedX,
      y: adjustedY,
      vy: (opts && opts.vy !== undefined) ? opts.vy : -48,
      text: text,
      color: color || '#fae094',
      size: size || 16,
      life: 0,
      maxLife: 0.92
    });
  }

  /* ==================== CANVAS INITIALIZATION & RENDERING ==================== */
  function initCanvas() {
    canvas = dom['game-canvas'];
    ctx = canvas.getContext('2d');
    fxCanvas = dom['fx-canvas'];
    fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
    buildFeltPattern();
    buildScanlinePattern();
    initDustMotes();
    initTitleShowcase();
    resizeCanvas();
  }

  function buildScanlinePattern() {
    var scCanvas = document.createElement('canvas');
    scCanvas.width = 4;
    scCanvas.height = 4;
    var scCtx = scCanvas.getContext('2d');
    scCtx.fillStyle = 'rgba(0, 0, 0, 0.045)';
    scCtx.fillRect(0, 0, 4, 1);
    scanlinePattern = ctx.createPattern(scCanvas, 'repeat');
  }

  function rebuildBgCache() {
    if (!ctx || stageW < 10 || stageH < 10) {
      return;
    }
    if (!bgCacheCanvas) {
      bgCacheCanvas = document.createElement('canvas');
    }
    bgCacheCanvas.width = Math.round(stageW * dpr);
    bgCacheCanvas.height = Math.round(stageH * dpr);
    var bc = bgCacheCanvas.getContext('2d');
    bc.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* Emerald velvet base */
    if (feltPattern) {
      bc.fillStyle = feltPattern;
      bc.fillRect(0, 0, stageW, stageH);
    } else {
      bc.fillStyle = '#0a291f';
      bc.fillRect(0, 0, stageW, stageH);
    }

    /* Radial table spotlight */
    var rad = bc.createRadialGradient(stageW * 0.5, stageH * 0.45, 24, stageW * 0.5, stageH * 0.48, Math.max(stageW, stageH) * 0.68);
    rad.addColorStop(0, 'rgba(32, 108, 78, 0.28)');
    rad.addColorStop(0.58, 'rgba(9, 36, 27, 0.12)');
    rad.addColorStop(1, 'rgba(2, 10, 7, 0.72)');
    bc.fillStyle = rad;
    bc.fillRect(0, 0, stageW, stageH);

    /* Gilded copper inner trim */
    bc.strokeStyle = 'rgba(229, 183, 90, 0.24)';
    bc.lineWidth = 1.2;
    drawRoundedRect(bc, 8, 8, stageW - 16, stageH - 16, 14);
    bc.stroke();

    /* Corner filigree accents */
    bc.strokeStyle = 'rgba(229, 183, 90, 0.42)';
    bc.lineWidth = 1.8;
    var corners = [
      [14, 14, 1, 1],
      [stageW - 14, 14, -1, 1],
      [14, stageH - 14, 1, -1],
      [stageW - 14, stageH - 14, -1, -1]
    ];
    var ci, cx, cy, dx, dy;
    for (ci = 0; ci < 4; ci++) {
      cx = corners[ci][0];
      cy = corners[ci][1];
      dx = corners[ci][2];
      dy = corners[ci][3];
      bc.beginPath();
      bc.moveTo(cx + dx * 18, cy);
      bc.lineTo(cx, cy);
      bc.lineTo(cx, cy + dy * 18);
      bc.stroke();
    }

    /* Bake subtle CRT scanlines directly into static bg cache (zero per-frame full-screen fill) */
    if (!settings.reduceFlash && scanlinePattern) {
      bc.fillStyle = scanlinePattern;
      bc.fillRect(0, 0, stageW, stageH);
    }
  }

  function buildFeltPattern() {
    var pCanvas = document.createElement('canvas');
    pCanvas.width = 64;
    pCanvas.height = 64;
    var pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#0b2b20';
    pCtx.fillRect(0, 0, 64, 64);

    /* Subtle velvet diamond weave */
    pCtx.strokeStyle = 'rgba(229, 183, 90, 0.045)';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(32, 0); pCtx.lineTo(64, 32); pCtx.lineTo(32, 64); pCtx.lineTo(0, 32); pCtx.closePath();
    pCtx.stroke();

    /* Micro velvet speckle */
    var i;
    for (i = 0; i < 40; i++) {
      pCtx.fillStyle = (i % 2 === 0) ? 'rgba(255, 245, 210, 0.018)' : 'rgba(0, 0, 0, 0.045)';
      pCtx.fillRect((i * 19) % 64, (i * 37) % 64, 2, 2);
    }
    feltPattern = ctx.createPattern(pCanvas, 'repeat');
  }

  function initDustMotes() {
    dustMotes = [];
    var i;
    for (i = 0; i < 26; i++) {
      dustMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.9 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.012,
        vy: -0.008 - Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function initTitleShowcase() {
    titleShowcaseTiles = [
      { suit: 'zhuque', rank: 9, jade: 'blood', ox: -120, oy: -48, rot: -0.22, ph: 0 },
      { suit: 'xuanwu', rank: 7, jade: 'glass', ox: -62, oy: 12, rot: -0.1, ph: 1.2 },
      { suit: 'baihu', rank: 8, jade: 'gold', ox: 0, oy: -28, rot: 0.03, ph: 2.4 },
      { suit: 'qinglong', rank: 6, jade: 'iron', ox: 64, oy: 18, rot: 0.12, ph: 3.6 },
      { suit: 'zhuque', rank: 5, jade: null, ox: 124, oy: -42, rot: 0.24, ph: 4.8 }
    ];
  }

  function resizeCanvas() {
    if (!dom.stage || !canvas) {
      return;
    }
    var r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) {
      r = dom.stage.getBoundingClientRect();
    }
    stageW = Math.max(300, Math.round(r.width));
    stageH = Math.max(300, Math.round(r.height));
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    if (fxCanvas) {
      fxCanvas.width = Math.round(stageW * dpr);
      fxCanvas.height = Math.round(stageH * dpr);
    }
    rebuildBgCache();
    refreshTableRect();
    if (state.screen === 'play') {
      layoutHandVisuals(false);
      layoutPlayedVisuals(false);
    }
    if (dom['toast-banner'] && !dom['toast-banner'].classList.contains('hidden')) {
      positionToastBanner();
    }
  }

  function drawRoundedRect(c, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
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

  function drawSuitCrest(c, suitId, cx, cy, radius) {
    var s = Data.SUITS[suitId];
    c.save();
    c.translate(cx, cy);
    c.fillStyle = s.color;
    c.strokeStyle = s.dark;
    c.lineWidth = 1.4;

    if (suitId === 'zhuque') {
      /* Triple Vermilion Flame Crest */
      c.beginPath();
      c.moveTo(0, -radius * 1.05);
      c.quadraticCurveTo(radius * 0.85, -radius * 0.15, radius * 0.52, radius * 0.85);
      c.quadraticCurveTo(0, radius * 0.42, -radius * 0.52, radius * 0.85);
      c.quadraticCurveTo(-radius * 0.85, -radius * 0.15, 0, -radius * 1.05);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffe596';
      c.beginPath();
      c.moveTo(0, -radius * 0.45);
      c.quadraticCurveTo(radius * 0.34, radius * 0.1, 0, radius * 0.45);
      c.quadraticCurveTo(-radius * 0.34, radius * 0.1, 0, -radius * 0.45);
      c.fill();
    } else if (suitId === 'xuanwu') {
      /* Hex Tortoise Shell + Water Ring */
      var k;
      c.beginPath();
      for (k = 0; k < 6; k++) {
        var a = (Math.PI / 3) * k - Math.PI / 2;
        var px = Math.cos(a) * radius * 0.92;
        var py = Math.sin(a) * radius * 0.92;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.strokeStyle = '#dff8ff';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
      c.stroke();
    } else if (suitId === 'baihu') {
      /* Gilded Twin-Fang Diamond Crest */
      c.beginPath();
      c.moveTo(0, -radius);
      c.lineTo(radius * 0.86, 0);
      c.lineTo(0, radius);
      c.lineTo(-radius * 0.86, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#fff5cc';
      c.beginPath();
      c.moveTo(-radius * 0.34, -radius * 0.25);
      c.lineTo(0, radius * 0.42);
      c.lineTo(radius * 0.34, -radius * 0.25);
      c.lineTo(0, -radius * 0.05);
      c.closePath();
      c.fill();
    } else {
      /* Azure Dragon Jade Ring + Scale Core */
      c.beginPath();
      c.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#f6f0df';
      c.beginPath();
      c.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#125937';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(0, 0, radius * 0.62, -Math.PI * 0.7, Math.PI * 0.55);
      c.stroke();
    }
    c.restore();
  }

  function drawTile(c, tile, vis, opts) {
    var w = vis.w || 48;
    var h = vis.h || 72;
    var sDef = Data.SUITS[tile.suit];
    var jDef = tile.jade ? Data.JADES[tile.jade] : null;
    var isSel = opts && opts.selected;
    var isSealed = opts && opts.sealed;
    var isScoringHint = opts && opts.scoringHint;
    var isHintAnchor = opts && opts.hintAnchor;
    var keyIdx = opts ? opts.keyIdx : 0;

    c.save();
    c.globalAlpha = vis.alpha !== undefined ? vis.alpha : 1;
    var hoverLift = (vis.hover || 0) * 6;
    var tiltNx = vis.nx || 0;
    var tiltNy = vis.ny || 0;
    var tiltRot = tiltNx * 0.065;
    var tiltScaleX = 1 - Math.abs(tiltNx) * 0.045;
    var tiltScaleY = 1 - Math.abs(tiltNy) * 0.03;
    c.translate(vis.x, vis.y - hoverLift);
    c.rotate((vis.rot || 0) + tiltRot);
    c.scale((vis.sx || 1) * tiltScaleX, (vis.sy || 1) * tiltScaleY);

    var hw = w * 0.5;
    var hh = h * 0.5;
    var depth = 5;

    /* Shadow on velvet table with 3D tilt parallax */
    var shOx = 2 - tiltNx * 5;
    var shOy = (isSel ? 12 : 6) - tiltNy * 4;
    c.fillStyle = isSel ? 'rgba(0, 0, 0, 0.52)' : 'rgba(0, 0, 0, 0.38)';
    drawRoundedRect(c, -hw + shOx, -hh + shOy, w, h, 8);
    c.fill();

    /* Selection / Trigger / Smart-Hint Anchor Halo */
    if (isSel || isHintAnchor || vis.glow > 0.04) {
      c.save();
      c.shadowColor = isSel ? '#fae094' : (isHintAnchor ? '#5de8ff' : (jDef ? jDef.color : sDef.color));
      c.shadowBlur = isSel ? 16 : (isHintAnchor ? 18 : 20 * vis.glow);
      c.strokeStyle = isSel ? '#fae094' : (isHintAnchor ? '#5de8ff' : sDef.color);
      c.lineWidth = isHintAnchor && !isSel ? 2.6 : 2.2;
      drawRoundedRect(c, -hw - 1, -hh - 1, w + 2, h + 2, 9);
      c.stroke();
      c.restore();
    }

    /* 3D Bone Base Extrusion */
    var baseCol = '#baa679';
    if (tile.jade === 'gold') baseCol = '#b8851d';
    else if (tile.jade === 'blood') baseCol = '#8c192a';
    else if (tile.jade === 'glass') baseCol = '#257c94';
    else if (tile.jade === 'iron') baseCol = '#3b4a57';
    c.fillStyle = baseCol;
    drawRoundedRect(c, -hw, -hh + depth, w, h, 8);
    c.fill();

    /* Ivory-Jade Front Face */
    var grad = c.createLinearGradient(-hw, -hh, hw, hh);
    if (tile.jade === 'gold') {
      grad.addColorStop(0, '#fff7d4');
      grad.addColorStop(0.55, '#f5d98a');
      grad.addColorStop(1, '#e1b54f');
    } else if (tile.jade === 'blood') {
      grad.addColorStop(0, '#fff1f0');
      grad.addColorStop(0.65, '#f7d5d7');
      grad.addColorStop(1, '#e6aeb4');
    } else if (tile.jade === 'glass') {
      grad.addColorStop(0, '#f0fdff');
      grad.addColorStop(0.55, '#d1f3fa');
      grad.addColorStop(1, '#a9dfee');
    } else if (tile.jade === 'iron') {
      grad.addColorStop(0, '#e3eaef');
      grad.addColorStop(0.6, '#c1ced8');
      grad.addColorStop(1, '#98a9b8');
    } else {
      grad.addColorStop(0, '#fbf6e8');
      grad.addColorStop(0.65, '#f2e8cf');
      grad.addColorStop(1, '#e2d2ae');
    }
    c.fillStyle = grad;
    drawRoundedRect(c, -hw, -hh, w, h, 8);
    c.fill();

    /* Outer Frame */
    c.strokeStyle = jDef ? jDef.border : '#c9b381';
    c.lineWidth = jDef ? 2 : 1.3;
    drawRoundedRect(c, -hw, -hh, w, h, 8);
    c.stroke();

    /* Inner Engraved Hairline */
    c.strokeStyle = 'rgba(130, 102, 48, 0.24)';
    c.lineWidth = 1;
    drawRoundedRect(c, -hw + 3.5, -hh + 3.5, w - 7, h - 7, 5);
    c.stroke();

    /* Animated Gold / Glass Specular Sweep */
    if (tile.jade === 'gold' || tile.jade === 'glass') {
      var sweep = ((animTime * 0.75 + tile.uid * 0.37) % 2.4) - 0.7;
      c.save();
      drawRoundedRect(c, -hw + 1, -hh + 1, w - 2, h - 2, 7);
      c.clip();
      c.fillStyle = tile.jade === 'gold' ? 'rgba(255, 255, 230, 0.32)' : 'rgba(255, 255, 255, 0.45)';
      c.beginPath();
      c.moveTo(-hw + sweep * w, -hh);
      c.lineTo(-hw + (sweep + 0.28) * w, -hh);
      c.lineTo(-hw + (sweep - 0.14) * w, hh);
      c.lineTo(-hw + (sweep - 0.42) * w, hh);
      c.closePath();
      c.fill();
      c.restore();
    }

    /* 3D Hover Angled Specular Highlight Band */
    if ((vis.hover || 0) > 0.08 && !settings.reduceFlash) {
      c.save();
      drawRoundedRect(c, -hw + 1, -hh + 1, w - 2, h - 2, 7);
      c.clip();
      var specShift = tiltNx * w * 0.42 + tiltNy * h * 0.16;
      var specAlpha = clamp((vis.hover || 0) * 0.24, 0, 0.24);
      var specGrad = c.createLinearGradient(-hw + specShift - w * 0.35, -hh, -hw + specShift + w * 0.35, hh);
      specGrad.addColorStop(0, 'rgba(255, 250, 230, 0)');
      specGrad.addColorStop(0.5, 'rgba(255, 252, 236, ' + specAlpha.toFixed(3) + ')');
      specGrad.addColorStop(1, 'rgba(255, 250, 230, 0)');
      c.fillStyle = specGrad;
      c.fillRect(-hw, -hh, w, h);
      c.restore();
    }

    /* Iron Corner Rivets */
    if (tile.jade === 'iron') {
      c.fillStyle = '#4e5f6e';
      var rv = [[-hw + 6, -hh + 6], [hw - 6, -hh + 6], [-hw + 6, hh - 6], [hw - 6, hh - 6]];
      var ri;
      for (ri = 0; ri < 4; ri++) {
        c.beginPath();
        c.arc(rv[ri][0], rv[ri][1], 1.7, 0, Math.PI * 2);
        c.fill();
      }
    }

    /* Top-left Rank Number */
    c.fillStyle = sDef.color;
    c.font = '900 ' + Math.round(w * 0.36) + 'px -apple-system, "PingFang SC", sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText(String(tile.rank), -hw + 5, -hh + 4);

    /* Center Geometric Suit Crest */
    drawSuitCrest(c, tile.suit, 0, 2, w * 0.25);

    /* Bottom-right Suit Seal */
    c.fillStyle = sDef.dark;
    c.font = '800 ' + Math.round(w * 0.22) + 'px -apple-system, "PingFang SC", sans-serif';
    c.textAlign = 'right';
    c.textBaseline = 'bottom';
    c.fillText(sDef.shortName, hw - 5, hh - 4);

    /* Jade Badge Pill (Top-right) */
    if (jDef) {
      var bw = w >= 72 ? 20 : 15;
      var bh = w >= 72 ? 20 : 15;
      c.fillStyle = jDef.border;
      drawRoundedRect(c, hw - bw - 4, -hh + 4, bw, bh, w >= 72 ? 5 : 4);
      c.fill();
      c.fillStyle = '#121a16';
      c.font = '900 ' + (w >= 72 ? 12 : 10) + 'px -apple-system, "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(jDef.badge, hw - bw * 0.5 - 4, -hh + bh * 0.5 + 4.5);
    }

    /* Smart-Hint Anchor Badge (Bottom-left) when highlighted by [H] */
    if (isHintAnchor && !isSel && !isSealed) {
      var hbw = w >= 72 ? 20 : 15;
      var hbh = w >= 72 ? 18 : 14;
      c.fillStyle = '#0f3f4a';
      drawRoundedRect(c, -hw + 4, hh - hbh - 4, hbw, hbh, 4);
      c.fill();
      c.strokeStyle = '#5de8ff';
      c.lineWidth = 1.2;
      c.stroke();
      c.fillStyle = '#d6fbff';
      c.font = '900 ' + (w >= 72 ? 11.5 : 9.5) + 'px -apple-system, "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('荐', -hw + 4 + hbw * 0.5, hh - 4 - hbh * 0.5 + 0.5);
    }

    /* Scoring Hint Dot when selected (never on sealed tiles) */
    if (isSel && isScoringHint && !isSealed) {
      c.fillStyle = '#39c983';
      c.beginPath();
      c.arc(-hw + (w >= 72 ? 10 : 8), hh - (w >= 72 ? 10 : 8), w >= 72 ? 4.4 : 3.2, 0, Math.PI * 2);
      c.fill();
    }

    /* Stage 6 Sealed Overlay */
    if (isSealed) {
      c.save();
      drawRoundedRect(c, -hw, -hh, w, h, 8);
      c.clip();
      c.fillStyle = 'rgba(130, 14, 22, 0.42)';
      c.fillRect(-hw, -hh, w, h);
      c.strokeStyle = 'rgba(255, 86, 86, 0.85)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-hw + 6, -hh + 6); c.lineTo(hw - 6, hh - 6);
      c.moveTo(hw - 6, -hh + 6); c.lineTo(-hw + 6, hh - 6);
      c.stroke();
      c.fillStyle = '#ffe5e5';
      c.font = '900 ' + (w >= 72 ? 16 : 12) + 'px -apple-system, "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('封', 0, 0);
      c.restore();
    }

    /* Flash Hit Overlay */
    if (vis.flash > 0.02) {
      var tileFlashA = settings.reduceFlash ? (vis.flash * 0.22) : (vis.flash * 0.65);
      c.fillStyle = 'rgba(255, 250, 220, ' + tileFlashA.toFixed(2) + ')';
      drawRoundedRect(c, -hw, -hh, w, h, 8);
      c.fill();
    }

    /* Subtle Desktop Key Index (only on fine-pointer desktop) */
    if (keyIdx > 0 && isFinePointerDevice() && stageW >= 410 && state.screen === 'play') {
      c.fillStyle = 'rgba(235, 198, 114, 0.78)';
      c.font = '800 ' + (w >= 72 ? 12 : 10) + 'px monospace';
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(String(keyIdx), 0, hh + depth + 5);
    }

    c.restore();
  }

  function drawFateDie(c, anim) {
    var windup = anim.windup || 0.09;
    var flightDur = anim.flightDur || 0.56;
    var holdDur = anim.holdDur || 0.28;
    var x, y, groundY, rot, sz, dieSx, dieSy, alpha;
    dieSx = 1;
    dieSy = 1;
    alpha = 1;

    if (anim.applied) {
      /* 0.22s post-impact landing hold */
      var hp = clamp(1 - (anim.holdTimer || 0) / holdDur, 0, 1);
      var settle = clamp(hp * 2.4, 0, 1);
      x = anim.endX;
      y = anim.endY;
      groundY = anim.endY;
      rot = 0;
      sz = 36;
      dieSx = lerp(1.22, 1.0, settle);
      dieSy = lerp(0.78, 1.0, settle);
      alpha = 1 - hp * hp * 0.92;
    } else if (anim.t < windup) {
      /* 0.09s anticipation windup */
      var wp = clamp(anim.t / windup, 0, 1);
      x = anim.startX;
      groundY = anim.startY;
      y = anim.startY - Math.sin(wp * Math.PI) * 8;
      rot = -0.35 * wp;
      sz = 34 + wp * 12;
      dieSx = lerp(0.72, 1.16, wp);
      dieSy = lerp(1.20, 0.84, wp);
    } else {
      var fp = clamp((anim.t - windup) / flightDur, 0, 1);
      var ease = 1 - Math.pow(1 - fp, 3);
      x = lerp(anim.startX, anim.endX, ease);
      groundY = lerp(anim.startY, anim.endY, ease);
      /* Triple bounce arc + squash (1.22 / 0.78) on table contact */
      var sinB = Math.abs(Math.sin(fp * Math.PI * 3));
      var bounce = sinB * (1 - fp) * 76;
      y = groundY - bounce;
      rot = fp * Math.PI * 4.5;
      sz = 36 + (1 - fp) * 10;
      if (fp > 0.05 && sinB < 0.24) {
        var contact = 1 - (sinB / 0.24);
        dieSx = lerp(1.0, 1.22, contact);
        dieSy = lerp(1.0, 0.78, contact);
      } else if (sinB > 0.75) {
        dieSx = 0.94;
        dieSy = 1.06;
      }
    }

    c.save();
    c.globalAlpha = alpha;
    /* Shadow (legacy WebView fallback when ctx.ellipse is missing) */
    c.fillStyle = 'rgba(0, 0, 0, 0.42)';
    var shRx = Math.max(1, sz * 0.48 * dieSx);
    var shRy = Math.max(1, sz * 0.2);
    if (typeof c.ellipse === 'function') {
      c.beginPath();
      c.ellipse(x, groundY + 14, shRx, shRy, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      c.save();
      c.translate(x, groundY + 14);
      c.scale(shRx, shRy);
      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /* Windup aura ring */
    if (!anim.applied && anim.t < windup) {
      var ringP = clamp(anim.t / windup, 0, 1);
      c.strokeStyle = 'rgba(192, 132, 252, ' + (0.75 * (1 - ringP * 0.4)).toFixed(2) + ')';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(x, y, sz * (0.55 + ringP * 0.55), 0, Math.PI * 2);
      c.stroke();
    }

    /* Die body */
    c.translate(x, y);
    c.rotate(rot);
    c.scale(dieSx, dieSy);
    c.shadowColor = '#c084fc';
    c.shadowBlur = 18;
    var g = c.createLinearGradient(-sz * 0.5, -sz * 0.5, sz * 0.5, sz * 0.5);
    g.addColorStop(0, '#fff9e6');
    g.addColorStop(1, '#e6c97a');
    c.fillStyle = g;
    drawRoundedRect(c, -sz * 0.5, -sz * 0.5, sz, sz, 9);
    c.fill();
    c.strokeStyle = '#c084fc';
    c.lineWidth = 2.2;
    c.stroke();

    /* Pips */
    c.shadowBlur = 0;
    c.fillStyle = anim.pip === 1 ? '#ef4747' : '#2a183b';
    var off = sz * 0.24;
    var pipLayouts = {
      1: [[0, 0]],
      2: [[-off, -off], [off, off]],
      3: [[-off, -off], [0, 0], [off, off]],
      4: [[-off, -off], [off, -off], [-off, off], [off, off]],
      5: [[-off, -off], [off, -off], [0, 0], [-off, off], [off, off]],
      6: [[-off, -off], [off, -off], [-off, 0], [off, 0], [-off, off], [off, off]]
    };
    var pts = pipLayouts[anim.pip] || pipLayouts[5];
    var i;
    for (i = 0; i < pts.length; i++) {
      c.beginPath();
      c.arc(pts[i][0], pts[i][1], anim.pip === 1 ? 4.8 : 3.2, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function renderBackground(c) {
    if (bgCacheCanvas) {
      c.drawImage(bgCacheCanvas, 0, 0, stageW, stageH);
    } else {
      c.fillStyle = '#0a291f';
      c.fillRect(0, 0, stageW, stageH);
    }

    /* Drifting golden dust motes */
    var i, m, a;
    for (i = 0; i < dustMotes.length; i++) {
      m = dustMotes[i];
      a = 0.14 + 0.16 * Math.sin(animTime * 1.4 + m.phase);
      c.fillStyle = 'rgba(250, 224, 148, ' + a.toFixed(3) + ')';
      c.beginPath();
      c.arc(m.x * stageW, m.y * stageH, m.r, 0, Math.PI * 2);
      c.fill();
    }
  }

  function isFirstHandGuideVisible() {
    return !!(dom['first-hand-guide'] && !dom['first-hand-guide'].classList.contains('hidden'));
  }

  function renderTableMotif(c, rect) {
    /* Subtle celestial compass & scoring tray slot outlines */
    var cx = rect.x + rect.w * 0.5;
    var trayY = rect.y + Math.max(46, rect.h * 0.28);

    c.save();
    c.translate(cx, trayY);
    c.rotate(animTime * 0.08);
    c.strokeStyle = 'rgba(229, 183, 90, 0.11)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(0, 0, Math.min(rect.w, rect.h) * 0.24, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, Math.min(rect.w, rect.h) * 0.18, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    if (state.playedTiles.length === 0 && !fateDieAnim && !state.fateOpen && !isFirstHandGuideVisible()) {
      var sz = computeTileSize(rect.w, rect.h, 6);
      var gap = Math.min(10, sz.gap + 2);
      var totalW = 5 * sz.w + 4 * gap;
      var sx = rect.x + (rect.w - totalW) * 0.5;
      var i;
      c.strokeStyle = 'rgba(229, 183, 90, 0.16)';
      c.lineWidth = 1;
      for (i = 0; i < 5; i++) {
        drawRoundedRect(c, sx + i * (sz.w + gap), trayY - sz.h * 0.5, sz.w, sz.h, 8);
        c.stroke();
      }
      c.fillStyle = 'rgba(246, 224, 162, 0.82)';
      c.font = '700 ' + (rect.w >= 540 ? 14 : 12) + 'px -apple-system, "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('落筹计分区 · 逐枚点名叠倍', cx, trayY);
    }
  }

  function renderTitleScene(c) {
    var isDesktopWide = (stageW >= 900 && stageH >= 520);
    var isLandscape = !isDesktopWide && (stageW > stageH * 1.3);
    var cx = isDesktopWide ? stageW * 0.5 : (isLandscape ? stageW * 0.525 : stageW * 0.5);
    var cy = isDesktopWide ? stageH * 0.34 : (isLandscape ? stageH * 0.48 : stageH * 0.25);
    c.save();
    c.translate(cx, cy);
    c.rotate(animTime * 0.12);
    c.strokeStyle = isDesktopWide ? 'rgba(229, 183, 90, 0.18)' : (isLandscape ? 'rgba(229, 183, 90, 0.12)' : 'rgba(229, 183, 90, 0.16)');
    c.lineWidth = isDesktopWide ? 1.8 : 1.4;
    c.beginPath();
    c.arc(0, 0, isDesktopWide ? 210 : (isLandscape ? 94 : Math.min(stageW * 0.34, 134)), 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, isDesktopWide ? 156 : (isLandscape ? 68 : Math.min(stageW * 0.25, 98)), 0, Math.PI * 2);
    c.stroke();
    c.restore();

    var tileW = isDesktopWide ? 68 : (isLandscape ? 38 : 44);
    var tileH = isDesktopWide ? 100 : (isLandscape ? 56 : 65);
    var tileAlpha = isDesktopWide ? 0.56 : (isLandscape ? 0.42 : 0.48);
    var tileGlow = isDesktopWide ? 0.28 : (isLandscape ? 0.14 : 0.26);

    /* Desktop widescreen: grand wide canopy framing both sides of the crest */
    var desktopArc = [
      { ox: -355, oy: 42,   rot: -0.26 },
      { ox: -235, oy: -58,  rot: -0.14 },
      { ox: 0,    oy: -128, rot: 0.02 },
      { ox: 235,  oy: -58,  rot: 0.14 },
      { ox: 355,  oy: 42,   rot: 0.26 }
    ];

    /* Portrait: wide upper/outer canopy halo above subtitle & feature pills */
    var portraitArc = [
      { x: -0.40, y: 0.04, rot: -0.28 },
      { x: -0.24, y: -0.09, rot: -0.14 },
      { x: 0.0,   y: -0.14, rot: 0.02 },
      { x: 0.24,  y: -0.09, rot: 0.14 },
      { x: 0.40,  y: 0.04, rot: 0.28 }
    ];

    /* Landscape: clean non-overlapping canopy arc */
    var landscapeArc = [
      { ox: -86, oy: 14,  rot: -0.26 },
      { ox: -44, oy: -22, rot: -0.13 },
      { ox: 0,   oy: -34, rot: 0 },
      { ox: 44,  oy: -22, rot: 0.13 },
      { ox: 86,  oy: 14,  rot: 0.26 }
    ];

    var i, item, tx, ty, trot, vis;
    for (i = 0; i < titleShowcaseTiles.length; i++) {
      item = titleShowcaseTiles[i];
      if (isDesktopWide) {
        var dSlot = desktopArc[i];
        tx = cx + dSlot.ox;
        ty = cy + dSlot.oy + Math.sin(animTime * 1.3 + item.ph) * 7;
        trot = dSlot.rot + Math.sin(animTime * 0.8 + item.ph) * 0.025;
      } else if (isLandscape) {
        var lSlot = landscapeArc[i];
        tx = cx + lSlot.ox;
        ty = cy + lSlot.oy + Math.sin(animTime * 1.45 + item.ph) * 5;
        trot = lSlot.rot + Math.sin(animTime * 0.9 + item.ph) * 0.03;
      } else {
        var slot = portraitArc[i];
        tx = cx + slot.x * Math.min(stageW, 430);
        ty = cy + slot.y * stageH + Math.sin(animTime * 1.35 + item.ph) * 6;
        trot = slot.rot + Math.sin(animTime * 0.85 + item.ph) * 0.025;
      }
      vis = {
        x: tx,
        y: ty,
        rot: trot,
        sx: 1,
        sy: 1,
        w: tileW,
        h: tileH,
        glow: tileGlow,
        alpha: tileAlpha
      };
      drawTile(c, { uid: 900 + i, suit: item.suit, rank: item.rank, jade: item.jade }, vis, null);
    }
  }

  function renderParticlesAndPopups(c) {
    var i, p, a, ft;
    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      if (p.life < 0) {
        continue;
      }
      a = clamp(1 - p.life / p.maxLife, 0, 1);
      c.save();
      c.globalAlpha = a;
      if (p.kind === 'arc') {
        var arcA = clamp(Math.sin(clamp(p.life / p.maxLife, 0, 1) * Math.PI) * 1.35, 0.25, 1);
        c.globalAlpha = settings.reduceFlash ? arcA * 0.65 : arcA;
        if (!settings.reduceFlash) {
          c.shadowColor = p.color;
          c.shadowBlur = 12;
        }
        c.strokeStyle = p.color;
        c.lineWidth = Math.max(1.8, p.size * 0.72);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(p.px, p.py);
        c.lineTo(p.x, p.y);
        c.stroke();
        c.fillStyle = '#fff9e6';
        c.beginPath();
        c.arc(p.x, p.y, p.size * 0.68, 0, Math.PI * 2);
        c.fill();
      } else if (p.kind === 'lightning' && p.pts && p.pts.length > 1) {
        var boltA = clamp(a * 1.4, 0, 1);
        c.lineJoin = 'miter';
        c.lineCap = 'round';
        c.globalAlpha = settings.reduceFlash ? boltA * 0.55 : boltA * 0.85;
        c.strokeStyle = p.color;
        c.lineWidth = p.size * 2.4;
        c.beginPath();
        c.moveTo(p.pts[0].x, p.pts[0].y);
        for (var bi = 1; bi < p.pts.length; bi++) {
          c.lineTo(p.pts[bi].x, p.pts[bi].y);
        }
        c.stroke();
        c.globalAlpha = boltA;
        c.strokeStyle = '#ffffff';
        c.lineWidth = Math.max(1.4, p.size * 0.72);
        c.stroke();
      } else if (p.kind === 'coin') {
        var scaleX = Math.max(0.22, Math.abs(Math.cos(p.spin + p.life * 10)));
        c.translate(p.x, p.y);
        c.scale(scaleX, 1);
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(0, 0, p.size, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#754f07';
        c.lineWidth = 1.2;
        c.stroke();
        c.fillStyle = '#09241b';
        c.fillRect(-p.size * 0.25, -p.size * 0.25, p.size * 0.5, p.size * 0.5);
      } else if (p.kind === 'shard') {
        c.translate(p.x, p.y);
        c.rotate(p.rot + p.life * (p.vrot || 6));
        c.fillStyle = p.color;
        c.beginPath();
        c.moveTo(0, -p.size);
        c.lineTo(p.size * 0.58, p.size * 0.2);
        c.lineTo(-p.size * 0.42, p.size * 0.85);
        c.closePath();
        c.fill();
      } else if (p.kind === 'flame') {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    for (i = 0; i < floatingTexts.length; i++) {
      ft = floatingTexts[i];
      var prog = clamp(ft.life / ft.maxLife, 0, 1);
      a = clamp(1 - Math.pow(prog, 2.8), 0, 1);
      var popScale = prog < 0.14 ? (0.82 + (prog / 0.14) * 0.24) : (prog < 0.26 ? (1.06 - ((prog - 0.14) / 0.12) * 0.06) : 1);
      c.save();
      c.globalAlpha = a;
      c.translate(ft.x, ft.y);
      c.scale(popScale, popScale);
      c.font = '900 ' + ft.size + 'px -apple-system, "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.miterLimit = 2;
      c.lineWidth = Math.max(4.5, ft.size * 0.26);
      c.strokeStyle = 'rgba(3, 12, 9, 0.98)';
      c.shadowColor = 'rgba(0, 0, 0, 0.85)';
      c.shadowBlur = 6;
      c.shadowOffsetY = 2;
      c.strokeText(ft.text, 0, 0);
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.fillStyle = ft.color;
      c.fillText(ft.text, 0, 0);
      c.restore();
    }
  }

  function renderCRTScanlines(c) {
    if (settings.reduceFlash) {
      return;
    }
    if (scanlinePattern) {
      c.fillStyle = scanlinePattern;
      c.fillRect(0, 0, stageW, stageH);
      return;
    }
    c.fillStyle = 'rgba(0, 0, 0, 0.045)';
    var y;
    for (y = 0; y < stageH; y += 4) {
      c.fillRect(0, y, stageW, 1);
    }
  }

  /* ==================== MAIN 60FPS LOOP ==================== */
  function scheduleNextFrame() {
    if (document.hidden || rafId !== null) {
      return;
    }
    rafId = global.requestAnimationFrame(stepFrame);
  }

  function stepFrame(ts) {
    rafId = null;
    /* Compliance & battery hygiene: completely halt rAF loop while document is hidden */
    if (document.hidden) {
      lastFrameTs = 0;
      return;
    }

    if (!lastFrameTs) {
      lastFrameTs = ts;
    }
    var rawDt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    var dt = clamp(rawDt, 0.001, 0.05);
    animTime += dt;

    /* Update ambient dust */
    var i, m;
    for (i = 0; i < dustMotes.length; i++) {
      m = dustMotes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      if (m.x < -0.02) m.x = 1.02;
      if (m.x > 1.02) m.x = -0.02;
    }

    /* Trauma, Shake Phase, Border Pulse Fallback & Flash decay (real dt) */
    _shakeT += dt * 36;
    trauma = settings.reduceShake ? 0 : Math.max(0, trauma - dt * 1.9);
    borderPulseAlpha = Math.max(0, borderPulseAlpha - dt * 2.5);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.6);

    /* Real Hitstop: freeze simulation physics to 6% while trauma/flash still breathe */
    var simDt = dt;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      simDt = dt * 0.06;
    }

    /* Frame-rate-independent exponential slide + underdamped spring physics + waterfall deal cascade */
    var k, vis;
    var sp = 1 - Math.exp(-16 * simDt);
    var hoverSp = 1 - Math.exp(-18 * dt);
    var stiffness = 260;
    var dampFactor = Math.exp(-15 * simDt);
    for (k in tileVisuals) {
      if (tileVisuals.hasOwnProperty(k)) {
        vis = tileVisuals[k];
        if (vis.dealDelay > 0) {
          vis.dealDelay = Math.max(0, vis.dealDelay - simDt);
          if (vis.dealDelay <= 0) {
            vis.alpha = 1;
            if (!vis.dealSoundPlayed) {
              vis.dealSoundPlayed = true;
              Audio.playDeal(vis.dealIdx || 0, 0);
            }
          } else {
            continue;
          }
        }
        if (vis.playDelay > 0) {
          vis.playDelay = Math.max(0, vis.playDelay - simDt);
          if (vis.playDelay > 0) {
            continue;
          }
        }
        vis.x = lerp(vis.x, vis.tx, sp);
        vis.y = lerp(vis.y, vis.ty, sp);
        vis.rot = lerp(vis.rot, vis.trot, sp);
        if (vis.isDealing && Math.abs(vis.x - vis.tx) < 10 && Math.abs(vis.y - vis.ty) < 10) {
          vis.isDealing = false;
          pulseTile(vis, 1.12, 0.90, 1.1, -0.8);
        }
        if (vis.isLandingPlay && Math.abs(vis.x - vis.tx) < 10 && Math.abs(vis.y - vis.ty) < 10) {
          vis.isLandingPlay = false;
          pulseTile(vis, 1.14, 0.88, 1.2, -0.9);
          if (Audio && typeof Audio.playTileClack === 'function') {
            Audio.playTileClack(vis.playIdx || 0);
          }
        }
        vis.vsx = (vis.vsx || 0) + (1 - vis.sx) * stiffness * simDt;
        vis.vsy = (vis.vsy || 0) + (1 - vis.sy) * stiffness * simDt;
        vis.vsx *= dampFactor;
        vis.vsy *= dampFactor;
        vis.sx = clamp(vis.sx + vis.vsx * simDt, 0.55, 1.55);
        vis.sy = clamp(vis.sy + vis.vsy * simDt, 0.55, 1.55);
        vis.glow = Math.max(0, vis.glow - simDt * 2.2);
        vis.flash = Math.max(0, vis.flash - simDt * 3.2);
        var isHov = !!(hoveredUid && String(hoveredUid) === String(k));
        vis.hover = lerp(vis.hover || 0, isHov ? 1 : 0, hoverSp);
        if (isHov) {
          var hwHov = (vis.w || 48) * 0.5;
          var hhHov = (vis.h || 72) * 0.5;
          var visY = vis.y - (vis.hover || 0) * 6;
          vis.targetNx = clamp((pointerStageX - vis.x) / Math.max(12, hwHov), -1, 1);
          vis.targetNy = clamp((pointerStageY - visY) / Math.max(18, hhHov), -1, 1);
        } else {
          vis.targetNx = 0;
          vis.targetNy = 0;
        }
        vis.nx = lerp(vis.nx || 0, vis.targetNx || 0, hoverSp);
        vis.ny = lerp(vis.ny || 0, vis.targetNy || 0, hoverSp);
      }
    }

    /* Update Reroll Flick-Out Discard Ghosts */
    var dg;
    for (i = discardGhosts.length - 1; i >= 0; i--) {
      dg = discardGhosts[i];
      dg.life += simDt;
      if (dg.life >= dg.maxLife) {
        discardGhosts.splice(i, 1);
        continue;
      }
      var gp = clamp(dg.life / dg.maxLife, 0, 1);
      var ge = 1 - Math.pow(1 - gp, 2.4);
      dg.x = lerp(dg.startX, dg.endX, ge);
      dg.y = lerp(dg.startY, dg.endY, ge);
      dg.rot = lerp(dg.startRot, dg.endRot, ge);
    }

    var modalOpen = isAnyModalOpen();

    /* Update Fate Dice Animation (0.09s anticipation -> flight -> 0.28s hold -> sort before unlock) */
    if (fateDieAnim && !modalOpen) {
      if (!fateDieAnim.applied) {
        fateDieAnim.t += dt;
        if (fateDieAnim.t >= (fateDieAnim.windup || 0.09)) {
          fateDieAnim.pipTimer += dt;
          if (fateDieAnim.pipTimer > 0.065) {
            fateDieAnim.pipTimer = 0;
            fateDieAnim.pip = (fateDieAnim.pip % 6) + 1;
          }
        }
        if (fateDieAnim.t >= (fateDieAnim.windup || 0.09) + (fateDieAnim.flightDur || 0.56)) {
          fateDieAnim.applied = true;
          fateDieAnim.holdTimer = fateDieAnim.holdDur || 0.28;
          applyFateDiceImpact(fateDieAnim);
        }
      } else {
        fateDieAnim.holdTimer -= dt;
        if (fateDieAnim.holdTimer <= 0) {
          fateDieAnim = null;
          sortHand(true);
          layoutHandVisuals(false);
          state.phase = 'playing';
          updateHandPreview();
          updatePlayHUD();
        }
      }
    }

    /* Stage-clear & Near-miss defeat hold elapsed trackers */
    if (inStageClearHold && !modalOpen) {
      stageClearHoldElapsed += dt;
    }
    if (inDefeatHold && !modalOpen) {
      defeatHoldElapsed += dt;
    }

    /* Scoring Skip / Speedup Pill visibility */
    var isHoldingSpeedup = (state.phase === 'scoring' && !inStageClearHold && !inDefeatHold && (holdSpeedupPointer || holdSpeedupKey));
    var scoreSpeedMul = isHoldingSpeedup ? 2.2 : 1.0;
    if (state.phase === 'scoring' && !modalOpen) {
      if (dom['speedup-pill']) {
        dom['speedup-pill'].textContent = isFinePointerDevice() ? '点击 / 空格 跳过结算' : '轻触屏幕 跳过结算';
      }
      setSpeedupPillVisible(true);
    } else {
      setSpeedupPillVisible(false);
    }

    /* Advance Balatro Scoring Queue (paused when modal open or during hitstop) */
    if (state.phase === 'scoring' && scoringQueue.length > 0 && hitstopTimer <= 0 && !modalOpen) {
      scoringWait -= simDt * scoreSpeedMul;
      if (scoringWait <= 0) {
        var stepObj = scoringQueue.shift();
        var customDelay = stepObj.run();
        scoringStepCount++;
        if (typeof customDelay === 'number' && customDelay > 0) {
          scoringWait = customDelay;
        } else {
          var nextDelay = stepObj.delay || 0.25;
          if (!stepObj.noAccel) {
            if (scoringStepCount >= 20) {
              nextDelay *= 0.48;
            } else if (scoringStepCount >= 10) {
              nextDelay *= 0.65;
            }
          }
          scoringWait = settings.fastMode ? nextDelay * 0.48 : nextDelay;
        }
      }
    }

    /* Smooth Score Machine Mechanical Roll (~0.14s settle) */
    var eqSp = 1 - Math.exp(-22 * dt);
    if (Math.abs(state.dispChips - state.shownChips) > 0.25) {
      state.dispChips = lerp(state.dispChips, state.shownChips, eqSp);
      if (Math.abs(state.dispChips - state.shownChips) < 0.6) {
        state.dispChips = state.shownChips;
      }
      setEqVal(dom['hud-chips'], fmtNum(Math.round(state.dispChips)));
    }
    if (Math.abs(state.dispMult - state.shownMult) > 0.04) {
      state.dispMult = lerp(state.dispMult, state.shownMult, eqSp);
      if (Math.abs(state.dispMult - state.shownMult) < 0.08) {
        state.dispMult = state.shownMult;
      }
      setEqVal(dom['hud-mult'], fmtNum(Math.round(state.dispMult * 10) / 10));
    }
    if (Math.abs(state.dispHandTotal - state.shownHandTotal) > 0.4) {
      state.dispHandTotal = lerp(state.dispHandTotal, state.shownHandTotal, eqSp);
      if (Math.abs(state.dispHandTotal - state.shownHandTotal) < 1) {
        state.dispHandTotal = state.shownHandTotal;
      }
      setEqVal(dom['hud-hand-total'], fmtNum(Math.round(state.dispHandTotal)));
    }

    /* Subtle Rising Sparks from .score-machine.blazing when hot */
    if (state.screen === 'play' && !modalOpen && dom['score-machine'] && dom['score-machine'].classList.contains('blazing')) {
      blazingSparkTimer -= dt;
      if (blazingSparkTimer <= 0) {
        blazingSparkTimer = settings.reduceFlash ? 0.20 : 0.095;
        var smRect = cachedScoreMachineRect || getElementRectInStage(dom['score-machine'], null);
        if (smRect && smRect.w > 20) {
          particles.push({
            kind: 'flame',
            x: smRect.x + Math.random() * smRect.w,
            y: smRect.y + 3,
            vx: (Math.random() - 0.5) * 28,
            vy: -34 - Math.random() * 44,
            size: 2.2 + Math.random() * 2.8,
            color: (Math.random() < 0.55) ? '#fae094' : '#ff6b48',
            life: 0,
            maxLife: 0.36 + Math.random() * 0.24,
            gravity: -25
          });
        }
      }
    }

    /* Smooth Stage Score & Progress Bar Roll (triggers red-line shatter on exact contact) */
    if (Math.abs(state.displayScore - state.stageScore) > 0.4) {
      state.displayScore = lerp(state.displayScore, state.stageScore, 1 - Math.exp(-12 * dt));
      if (Math.abs(state.displayScore - state.stageScore) < 1) {
        state.displayScore = state.stageScore;
      }
      syncProgressBarDisplay();
    } else if (pendingThresholdBreak && !state.thresholdBroken) {
      syncProgressBarDisplay();
    }

    /* Update Particles (driven by simDt; arcs match scoreSpeedMul during hold-speedup) */
    var p;
    var arcDt = simDt * scoreSpeedMul;
    for (i = particles.length - 1; i >= 0; i--) {
      p = particles[i];
      p.life += (p.kind === 'arc') ? arcDt : simDt;
      if (p.life >= p.maxLife) {
        if (p.kind === 'arc' && typeof p.onArrive === 'function') {
          var arriveFn = p.onArrive;
          p.onArrive = null;
          arriveFn();
        }
        particles.splice(i, 1);
        continue;
      }
      if (p.life < 0) {
        continue;
      }
      if (p.kind === 'arc') {
        var rawT = clamp(p.life / p.maxLife, 0, 1);
        var u = 1 - Math.pow(1 - rawT, 2.2);
        var inv = 1 - u;
        p.px = p.x;
        p.py = p.y;
        p.x = inv * inv * p.sx + 2 * inv * u * p.cx + u * u * p.ex;
        p.y = inv * inv * p.sy + 2 * inv * u * p.cy + u * u * p.ey;
      } else {
        p.vy += p.gravity * simDt;
        p.x += p.vx * simDt;
        p.y += p.vy * simDt;
      }
    }

    /* Update Floating Texts (driven by simDt) */
    var ft;
    var ftDamp = Math.pow(0.94, simDt * 60);
    for (i = floatingTexts.length - 1; i >= 0; i--) {
      ft = floatingTexts[i];
      ft.life += simDt;
      if (ft.life >= ft.maxLife) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * simDt;
      ft.vy *= ftDamp;
    }

    /* Compute Shared Shake Transform for Background Canvas & Foreground FX Canvas */
    var shakeActive = (trauma > 0.005 && !settings.reduceShake);
    var shakeOx = 0;
    var shakeOy = 0;
    var shakeRoll = 0;
    var shakeOverscan = 1;
    if (shakeActive) {
      var t2 = trauma * trauma;
      var shakeMag = 10 * t2;
      shakeOx = Math.sin(_shakeT * 1.7) * shakeMag;
      shakeOy = Math.sin(_shakeT * 2.3) * shakeMag;
      shakeRoll = Math.sin(_shakeT * 1.1) * 0.012 * t2;
      var minDim = Math.min(stageW, stageH);
      var maxDim = Math.max(stageW, stageH);
      shakeOverscan = 1 + (shakeMag / minDim) * 2.2 + Math.abs(shakeRoll) * (maxDim / minDim);
    }

    /* Render Base Table Canvas */
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (shakeActive) {
      /* Unshaken solid felt base guarantees zero black seams at any shake angle */
      ctx.fillStyle = '#071d16';
      ctx.fillRect(0, 0, stageW, stageH);
      ctx.translate(stageW * 0.5 + shakeOx, stageH * 0.5 + shakeOy);
      ctx.rotate(shakeRoll);
      ctx.scale(shakeOverscan, shakeOverscan);
      ctx.translate(-stageW * 0.5, -stageH * 0.5);
    }

    renderBackground(ctx);

    if (state.screen === 'title') {
      renderTitleScene(ctx);
    } else if (state.screen === 'play') {
      var rect = getTableRect();
      renderTableMotif(ctx, rect);

      /* Played Tiles in Scoring Tray */
      for (i = 0; i < state.playedTiles.length; i++) {
        var pt = state.playedTiles[i];
        var pVis = tileVisuals[pt.uid];
        if (pVis) {
          drawTile(ctx, pt, pVis, {
            selected: false,
            sealed: !!(state.sealedSuit && pt.suit === state.sealedSuit),
            scoringHint: false,
            keyIdx: 0
          });
        }
      }

      /* Reroll Flick-Out Discard Ghosts */
      for (i = 0; i < discardGhosts.length; i++) {
        var gItem = discardGhosts[i];
        var gProg = clamp(gItem.life / gItem.maxLife, 0, 1);
        drawTile(ctx, gItem.tile, {
          x: gItem.x,
          y: gItem.y,
          rot: gItem.rot,
          sx: 1 - gProg * 0.14,
          sy: 1 - gProg * 0.14,
          w: gItem.w,
          h: gItem.h,
          glow: 0,
          alpha: 1 - gProg
        }, null);
      }

      /* 7-Tile Interactive Hand Rack */
      for (i = 0; i < state.hand.length; i++) {
        var ht = state.hand[i];
        var hVis = tileVisuals[ht.uid];
        if (hVis) {
          var isTileSealed = !!(state.sealedSuit && ht.suit === state.sealedSuit);
          drawTile(ctx, ht, hVis, {
            selected: !!state.selectedUids[ht.uid],
            sealed: isTileSealed,
            scoringHint: !isTileSealed && !!state.scoringUidMap[ht.uid],
            hintAnchor: !!state.hintedUids[ht.uid],
            keyIdx: i + 1
          });
        }
      }

      if (fateDieAnim) {
        drawFateDie(ctx, fateDieAnim);
      }
    }

    if (!fxCtx) {
      renderParticlesAndPopups(ctx);
    }

    if (flashAlpha > 0.01) {
      if (settings.reduceFlash) {
        /* Gentle low-alpha warm edge/border tint when reduceFlash is ON */
        var softA = flashAlpha * 0.30;
        ctx.save();
        var edgeGrad = ctx.createRadialGradient(
          stageW * 0.5, stageH * 0.5, Math.min(stageW, stageH) * 0.30,
          stageW * 0.5, stageH * 0.5, Math.max(stageW, stageH) * 0.68
        );
        edgeGrad.addColorStop(0, 'rgba(250, 224, 148, 0)');
        edgeGrad.addColorStop(1, flashColor);
        ctx.globalAlpha = softA;
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, stageW, stageH);
        ctx.strokeStyle = flashColor;
        ctx.lineWidth = 6;
        ctx.globalAlpha = softA * 1.15;
        drawRoundedRect(ctx, 3, 3, stageW - 6, stageH - 6, 12);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = flashColor;
        ctx.globalAlpha = flashAlpha;
        ctx.fillRect(0, 0, stageW, stageH);
        ctx.globalAlpha = 1;
      }
    }

    /* Gold-Crimson Border Pulse Fallback when reduceShake is ON */
    if (settings.reduceShake && borderPulseAlpha > 0.01) {
      ctx.save();
      var bpGrad = ctx.createLinearGradient(0, 0, stageW, stageH);
      bpGrad.addColorStop(0, '#fae094');
      bpGrad.addColorStop(0.5, '#ff5266');
      bpGrad.addColorStop(1, '#f6cb5a');
      ctx.globalAlpha = borderPulseAlpha * 0.85;
      ctx.strokeStyle = bpGrad;
      ctx.lineWidth = 7;
      drawRoundedRect(ctx, 4, 4, stageW - 8, stageH - 8, 14);
      ctx.stroke();
      ctx.restore();
    }

    if (!bgCacheCanvas) {
      renderCRTScanlines(ctx);
    }
    ctx.restore();

    /* Render Foreground FX Overlay Canvas (skip full-screen clear on idle frames) */
    if (fxCtx) {
      var hasFx = (particles.length > 0 || floatingTexts.length > 0);
      if (hasFx || fxCanvasDirty) {
        fxCtx.save();
        fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fxCtx.clearRect(0, 0, stageW, stageH);
        if (hasFx) {
          if (shakeActive) {
            fxCtx.translate(stageW * 0.5 + shakeOx, stageH * 0.5 + shakeOy);
            fxCtx.rotate(shakeRoll);
            fxCtx.scale(shakeOverscan, shakeOverscan);
            fxCtx.translate(-stageW * 0.5, -stageH * 0.5);
          }
          renderParticlesAndPopups(fxCtx);
          fxCanvasDirty = true;
        } else {
          fxCanvasDirty = false;
        }
        fxCtx.restore();
      }
    }

    scheduleNextFrame();
  }

  /* ==================== POINTER & KEYBOARD INPUT ==================== */
  function hitTestHandTile(clientX, clientY, isSwiping) {
    if (state.screen !== 'play' || state.phase !== 'playing') {
      return null;
    }
    var base = getCanvasBaseRect();
    var px = (clientX - base.left) * base.scaleX;
    var py = (clientY - base.top) * base.scaleY;

    var useSwipeBand = !!(isSwiping || swipeActive);
    var rect = getTableRect();
    var sz = computeTileSize(rect.w, rect.h, Math.max(7, state.hand.length));
    var isWideZone = (rect.w >= 540 && rect.h >= 280);
    var baseY = rect.y + rect.h - sz.h * 0.5 - (isWideZone ? 28 : 22);

    var i, tile, vis, hw, hh, restY, isCurHov;
    for (i = state.hand.length - 1; i >= 0; i--) {
      tile = state.hand[i];
      vis = tileVisuals[tile.uid];
      if (!vis || vis.dealDelay > 0) {
        continue;
      }
      hw = (vis.w || sz.w) * 0.5 + 3;
      hh = (vis.h || sz.h) * 0.5 + 8;
      if (useSwipeBand) {
        if (px >= vis.x - hw && px <= vis.x + hw && py >= baseY - 22 - hh && py <= baseY + hh) {
          return tile.uid;
        }
      } else {
        restY = (vis.ty !== undefined && vis.ty !== 0) ? vis.ty : vis.y;
        isCurHov = (hoveredUid !== null && hoveredUid === tile.uid);
        if (px >= vis.x - hw && px <= vis.x + hw && py >= restY - hh - (isCurHov ? 6 : 0) && py <= restY + hh + (isCurHov ? 6 : 0)) {
          return tile.uid;
        }
      }
    }
    return null;
  }

  function trySkipStageClearHold() {
    return skipScoringAnimation();
  }

  function bindInputs() {
    /* Shared Canvas Pointer / Touch / Mouse Handlers (with PointerEvent fallback) */
    function handleCanvasDown(clientX, clientY, isTouch) {
      Audio.unlock();
      hideHudTooltip();
      if (state.screen !== 'play') {
        return;
      }
      if (state.phase === 'scoring') {
        skipScoringAnimation();
        return;
      }
      if (state.phase !== 'playing' || isInputLocked()) {
        return;
      }
      var uid = hitTestHandTile(clientX, clientY, false);
      if (uid !== null) {
        swipeActive = true;
        swipeCapWarned = false;
        swipeMode = state.selectedUids[uid] ? 'deselect' : 'select';
        swipeVisited = {};
        swipeVisited[uid] = true;
        toggleTileSelection(uid, { fromSwipe: true });
      }
      if (isTouch) {
        hoveredUid = null;
      }
    }

    function handleCanvasMove(clientX, clientY, isTouch) {
      var base = getCanvasBaseRect();
      pointerStageX = (clientX - base.left) * base.scaleX;
      pointerStageY = (clientY - base.top) * base.scaleY;

      if (swipeActive && state.screen === 'play' && state.phase === 'playing') {
        var swipeUid = hitTestHandTile(clientX, clientY, true);
        if (swipeUid !== null && !swipeVisited[swipeUid]) {
          swipeVisited[swipeUid] = true;
          if (swipeMode === 'select' && !state.selectedUids[swipeUid]) {
            toggleTileSelection(swipeUid, { fromSwipe: true });
          } else if (swipeMode === 'deselect' && state.selectedUids[swipeUid]) {
            toggleTileSelection(swipeUid, { fromSwipe: true });
          }
        }
      }

      if (isTouch) {
        hoveredUid = null;
        return;
      }
      hoveredUid = hitTestHandTile(clientX, clientY, false);
      canvas.style.cursor = hoveredUid ? 'pointer' : 'default';
    }

    function handleCanvasUp() {
      swipeActive = false;
      swipeVisited = {};
      swipeCapWarned = false;
      holdSpeedupPointer = false;
      if (!holdSpeedupKey) {
        setSpeedupPillVisible(false);
      }
    }

    if (global.PointerEvent) {
      canvas.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) {
          return;
        }
        if (activePointerId !== null && e.pointerId !== activePointerId) {
          return;
        }
        activePointerId = e.pointerId;
        if (typeof canvas.setPointerCapture === 'function') {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (err) {}
        }
        handleCanvasDown(e.clientX, e.clientY, e.pointerType === 'touch');
      });

      canvas.addEventListener('pointermove', function (e) {
        if (activePointerId !== null && e.pointerId !== activePointerId) {
          return;
        }
        handleCanvasMove(e.clientX, e.clientY, e.pointerType === 'touch');
      });

      function onGlobalPointerEnd(e) {
        if (activePointerId !== null && e.pointerId !== activePointerId) {
          return;
        }
        if (activePointerId !== null && typeof canvas.releasePointerCapture === 'function') {
          try {
            canvas.releasePointerCapture(activePointerId);
          } catch (err) {}
        }
        activePointerId = null;
        if (e.type === 'pointercancel') {
          hoveredUid = null;
        }
        handleCanvasUp();
      }

      global.addEventListener('pointerup', onGlobalPointerEnd, false);
      global.addEventListener('pointercancel', onGlobalPointerEnd, false);

      canvas.addEventListener('pointerleave', function () {
        if (!swipeActive) {
          hoveredUid = null;
        }
      });
    } else {
      /* Legacy WebView fallback: touchstart/touchmove/touchend + mousedown/mousemove/mouseup */
      canvas.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches.length > 0) {
          e.preventDefault();
          handleCanvasDown(e.touches[0].clientX, e.touches[0].clientY, true);
        }
      }, false);

      canvas.addEventListener('touchmove', function (e) {
        if (e.touches && e.touches.length > 0) {
          e.preventDefault();
          handleCanvasMove(e.touches[0].clientX, e.touches[0].clientY, true);
        }
      }, false);

      global.addEventListener('touchend', handleCanvasUp, false);
      canvas.addEventListener('touchcancel', function () {
        hoveredUid = null;
        handleCanvasUp();
      }, false);

      canvas.addEventListener('mousedown', function (e) {
        handleCanvasDown(e.clientX, e.clientY, false);
      }, false);

      canvas.addEventListener('mousemove', function (e) {
        handleCanvasMove(e.clientX, e.clientY, false);
      }, false);

      global.addEventListener('mouseup', handleCanvasUp, false);
      canvas.addEventListener('mouseleave', function () {
        hoveredUid = null;
      }, false);
    }

    global.addEventListener('blur', function () {
      hoveredUid = null;
      swipeActive = false;
      swipeVisited = {};
      activePointerId = null;
      swipeCapWarned = false;
      holdSpeedupPointer = false;
      holdSpeedupKey = false;
      setSpeedupPillVisible(false);
    });

    function haltFrameLoop() {
      if (rafId !== null && typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(rafId);
      }
      rafId = null;
      lastFrameTs = 0;
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cancelStageOathArm(true);
        haltFrameLoop();
      } else {
        lastFrameTs = 0;
        scheduleNextFrame();
      }
    }, false);

    global.addEventListener('pagehide', function () {
      cancelStageOathArm(true);
      haltFrameLoop();
    }, false);
    global.addEventListener('pageshow', function () {
      if (!document.hidden) {
        lastFrameTs = 0;
        scheduleNextFrame();
      }
    }, false);

    /* Click anywhere on gameplay surface during scoring animation to skip cleanly */
    if (dom['screen-play']) {
      dom['screen-play'].addEventListener('click', function (ev) {
        if (state.screen !== 'play' || state.phase !== 'scoring' || isAnyModalOpen()) {
          return;
        }
        var t = ev.target;
        if (t && t.closest && t.closest('.top-tools')) {
          return;
        }
        skipScoringAnimation();
      });
    }

    /* Interactive Hover / Tap Tooltips for HUD Counters & Stage Rule */
    var tipTargets = [
      dom['hud-stage-pill'],
      dom['hud-dealer-rule'],
      dom['hud-coins'],
      dom['hud-aura'],
      dom['eq-chips-box'],
      dom['eq-mult-box'],
      dom['eq-total-box']
    ];
    var ti;
    for (ti = 0; ti < tipTargets.length; ti++) {
      if (tipTargets[ti]) {
        (function (el) {
          el.addEventListener('pointerenter', function (ev) {
            if (ev.pointerType === 'touch') return;
            var tip = el.getAttribute('data-tip') || el.getAttribute('title');
            if (tip) {
              showHudTooltip(el, tip, 0);
            }
          });
          el.addEventListener('pointerleave', function (ev) {
            if (ev.pointerType === 'touch') return;
            hideHudTooltip();
          });
          el.addEventListener('click', function (ev) {
            if (state.phase === 'scoring') {
              return;
            }
            ev.stopPropagation();
            var tip = el.getAttribute('data-tip') || el.getAttribute('title');
            if (tip) {
              Audio.playButton();
              showHudTooltip(el, tip, 2800);
            }
          });
        })(tipTargets[ti]);
      }
    }

    /* Title Buttons */
    dom['btn-start'].addEventListener('click', function () {
      if (isInputLocked()) return;
      startNewRun();
    });
    dom['btn-title-hands'].addEventListener('click', openHandsGuide);
    dom['btn-title-settings'].addEventListener('click', openSettingsModal);
    dom['btn-title-mute'].addEventListener('click', function () {
      Audio.unlock();
      settings.sound = !settings.sound;
      syncSettingsUI();
      if (settings.sound) Audio.playButton();
    });

    /* Play HUD Buttons */
    dom['btn-hands'].addEventListener('click', openHandsGuide);
    if (dom['btn-rail-hands']) {
      dom['btn-rail-hands'].addEventListener('click', openHandsGuide);
    }
    dom['btn-settings'].addEventListener('click', openSettingsModal);
    dom['btn-mute'].addEventListener('click', function () {
      Audio.unlock();
      settings.sound = !settings.sound;
      syncSettingsUI();
      if (settings.sound) Audio.playButton();
    });

    dom['hud-deck'].addEventListener('click', openDeckPopover);
    if (dom['btn-recommend']) {
      dom['btn-recommend'].addEventListener('click', recommendBestSelection);
    }
    dom['btn-sort'].addEventListener('click', function () {
      if (state.phase !== 'playing' || isInputLocked()) return;
      cancelStageOathArm(true);
      state.sortMode = (state.sortMode === 'rank') ? 'suit' : 'rank';
      sortHand(false);
    });
    dom['btn-clear'].addEventListener('click', clearSelection);
    dom['btn-reroll'].addEventListener('click', doReroll);
    dom['btn-play'].addEventListener('click', doPlayHand);
    dom['btn-fate'].addEventListener('click', openFatePopover);
    if (dom['btn-oath']) {
      dom['btn-oath'].addEventListener('click', activateStageOath);
    }
    if (dom['btn-oath-cancel']) {
      dom['btn-oath-cancel'].addEventListener('click', function () {
        cancelStageOathArm(false);
      });
    }
    if (dom['btn-guide-hands']) {
      dom['btn-guide-hands'].addEventListener('click', openHandsGuide);
    }
    if (dom['btn-guide-next']) {
      dom['btn-guide-next'].addEventListener('click', advanceFirstHandGuide);
    }
    if (dom['btn-guide-skip']) {
      dom['btn-guide-skip'].addEventListener('click', function () {
        dismissFirstHandGuide(true);
      });
    }

    /* Tapping outside the Oath button / confirm strip cancels armed confirmation & hides HUD tooltip */
    document.addEventListener(global.PointerEvent ? 'pointerdown' : 'mousedown', function (ev) {
      var target = ev.target;
      if (dom['hud-tooltip'] && !dom['hud-tooltip'].classList.contains('hidden')) {
        var inTipTarget = target && target.closest && target.closest('.hud-tip-target');
        if (!inTipTarget) {
          hideHudTooltip();
        }
      }
      if (!state.oathArmed) {
        return;
      }
      if (dom['btn-oath'] && (target === dom['btn-oath'] || dom['btn-oath'].contains(target))) {
        return;
      }
      if (dom['oath-confirm-bar'] && (target === dom['oath-confirm-bar'] || dom['oath-confirm-bar'].contains(target))) {
        return;
      }
      cancelStageOathArm(true);
    }, true);

    /* Fate Dice Popover */
    dom['btn-fate-cancel'].addEventListener('click', function () {
      Audio.playButton();
      closeFatePopover();
    });
    dom['btn-fate-minus'].addEventListener('click', function () { castFateDice('minus'); });
    dom['btn-fate-plus'].addEventListener('click', function () { castFateDice('plus'); });
    dom['btn-fate-suit'].addEventListener('click', function () { castFateDice('suit'); });
    dom['btn-fate-jade'].addEventListener('click', function () { castFateDice('jade'); });

    /* Talisman Reorder / Sell (Play & Shop) */
    dom['btn-tal-left'].addEventListener('click', function () { moveInspectedTalisman(-1, 'play'); });
    dom['btn-tal-right'].addEventListener('click', function () { moveInspectedTalisman(1, 'play'); });
    dom['btn-tal-sell'].addEventListener('click', function () { sellInspectedTalisman('play'); });
    dom['btn-tal-close'].addEventListener('click', function () {
      closeTalismanInspector('play');
    });

    dom['btn-shop-tal-left'].addEventListener('click', function () { moveInspectedTalisman(-1, 'shop'); });
    dom['btn-shop-tal-right'].addEventListener('click', function () { moveInspectedTalisman(1, 'shop'); });
    dom['btn-shop-tal-sell'].addEventListener('click', function () { sellInspectedTalisman('shop'); });
    dom['btn-shop-tal-close'].addEventListener('click', function () {
      closeTalismanInspector('shop');
    });

    /* Shop Controls */
    dom['btn-shop-hands'].addEventListener('click', openHandsGuide);
    dom['btn-shop-settings'].addEventListener('click', openSettingsModal);
    dom['btn-shop-refresh'].addEventListener('click', doShopRefresh);
    dom['btn-shop-next'].addEventListener('click', function () {
      if (isInputLocked()) return;
      Audio.playButton();
      setScreen('play');
      beginStage(state.stage + 1);
    });

    /* Result Controls */
    dom['btn-endless'].addEventListener('click', function () {
      if (isInputLocked()) return;
      enterEndlessMode();
    });
    dom['btn-restart'].addEventListener('click', function () {
      if (isInputLocked()) return;
      startNewRun();
    });
    dom['btn-back-title'].addEventListener('click', function () {
      if (isInputLocked()) return;
      Audio.playButton();
      setScreen('title');
    });

    /* Settings Modal */
    dom['btn-settings-close'].addEventListener('click', closeAllModals);
    dom['btn-settings-resume'].addEventListener('click', closeAllModals);
    dom['btn-settings-restart'].addEventListener('click', function () {
      closeAllModals();
      startNewRun();
    });

    dom['sw-audio'].addEventListener('click', function () {
      Audio.unlock();
      settings.sound = !settings.sound;
      syncSettingsUI();
      if (settings.sound) Audio.playButton();
    });
    dom['sw-fast'].addEventListener('click', function () {
      settings.fastMode = !settings.fastMode;
      syncSettingsUI();
      Audio.playButton();
    });
    dom['sw-reduce-shake'].addEventListener('click', function () {
      settings.reduceShake = !settings.reduceShake;
      if (settings.reduceShake) {
        trauma = 0;
      }
      syncSettingsUI();
      Audio.playButton();
    });
    dom['sw-reduce-flash'].addEventListener('click', function () {
      settings.reduceFlash = !settings.reduceFlash;
      syncSettingsUI();
      rebuildBgCache();
      Audio.playButton();
    });

    /* Hand Guide, Jade Reveal & Deck Remainder Modals */
    dom['btn-hands-close'].addEventListener('click', closeAllModals);
    dom['btn-jade-close'].addEventListener('click', function () {
      if (isInputLocked()) return;
      closeAllModals();
    });
    dom['btn-jade-ok'].addEventListener('click', function () {
      if (isInputLocked()) return;
      closeAllModals();
    });
    if (dom['btn-deck-close']) {
      dom['btn-deck-close'].addEventListener('click', closeAllModals);
    }

    var closeableBackdrops = [dom['modal-settings'], dom['modal-hands'], dom['modal-deck']];
    var bi;
    for (bi = 0; bi < closeableBackdrops.length; bi++) {
      if (closeableBackdrops[bi]) {
        (function (bd) {
          bd.addEventListener('click', function (ev) {
            if (ev.target === bd) {
              closeAllModals();
            }
          });
        })(closeableBackdrops[bi]);
      }
    }

    /* Desktop Full Keyboard Support */
    global.addEventListener('keydown', function (e) {
      if (e.repeat) {
        return;
      }
      var code = e.code || '';
      var key = e.key || '';

      /* Prevent page scroll on game keys without breaking focused buttons in Modals/Shop/Result */
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      } else if (code === 'Space') {
        if (!isAnyModalOpen() && !state.fateOpen && (state.screen === 'title' || state.screen === 'play')) {
          e.preventDefault();
        }
      } else if (code === 'Enter') {
        var activeEl = document.activeElement;
        var isTargetDisabled = (e.target && e.target.disabled) || (activeEl && activeEl.disabled);
        if (!isTargetDisabled && !isAnyModalOpen() && !state.fateOpen && (state.screen === 'title' || state.screen === 'play')) {
          e.preventDefault();
        }
      }

      if (key === 'Escape' || code === 'Escape') {
        if (isAnyModalOpen()) {
          closeAllModals();
        } else if (state.oathArmed) {
          cancelStageOathArm(false);
        } else if (state.fateOpen) {
          closeFatePopover();
        } else {
          openSettingsModal();
        }
        return;
      }

      /* Ignore game keys if modal open */
      if (isAnyModalOpen()) {
        return;
      }

      if (state.screen === 'play' && state.phase === 'scoring') {
        if (code === 'Space' || code === 'Enter') {
          skipScoringAnimation();
        }
        return;
      }

      if (isInputLocked()) {
        return;
      }

      if (state.screen === 'title' && (code === 'Space' || code === 'Enter')) {
        startNewRun();
        return;
      }

      if (state.screen !== 'play' || state.phase !== 'playing') {
        return;
      }

      if (key >= '1' && key <= '7') {
        var idx = parseInt(key, 10) - 1;
        if (idx >= 0 && idx < state.hand.length) {
          toggleTileSelection(state.hand[idx].uid);
        }
      } else if ((code === 'Space' || code === 'Enter') && !state.fateOpen) {
        if (countSelected() > 0) {
          doPlayHand();
        }
      } else if (key === 'r' || key === 'R') {
        doReroll();
      } else if (key === 'h' || key === 'H') {
        recommendBestSelection();
      } else if (key === 'd' || key === 'D') {
        openFatePopover();
      } else if (key === 'o' || key === 'O') {
        activateStageOath();
      } else if (key === 's' || key === 'S') {
        cancelStageOathArm(true);
        state.sortMode = (state.sortMode === 'rank') ? 'suit' : 'rank';
        sortHand(false);
      }
    }, false);

    global.addEventListener('keyup', function (e) {
      if ((e.code || '') === 'Space') {
        holdSpeedupKey = false;
      }
    }, false);

    global.addEventListener('resize', resizeCanvas, false);
    global.addEventListener('orientationchange', function () {
      global.setTimeout(resizeCanvas, 120);
    }, false);
  }

  /* ==================== BOOT ==================== */
  function boot() {
    cacheDom();
    syncSettingsUI();
    initCanvas();
    bindInputs();
    updateBestRecordUI();
    setScreen('title');
    bootComplete = true;
    scheduleNextFrame();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, false);
  } else {
    boot();
  }
})(window);

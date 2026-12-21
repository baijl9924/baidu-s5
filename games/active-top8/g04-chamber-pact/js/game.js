(function (global) {
  'use strict';

  var Data = global.ChamberData;
  var Audio = global.ChamberAudio;

  /* ==================== Constants & Asset Refs ==================== */
  var EYE_LEFT = { x: 0.4719, y: 0.2775 };
  var EYE_RIGHT = { x: 0.5267, y: 0.2787 };
  var MAX_ITEMS = 6;

  var ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  var ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  var ICON_DEADWIRE_BOLT = '<svg class="deadwire-bolt-svg" viewBox="0 0 12 12" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M7.2 0.8L2.2 6.8h3.2L4.8 11.2 9.8 5.2H6.6l0.6-4.4z"/></svg>';
  var HAS_POINTER = !!global.PointerEvent;

  /* ==================== DOM Cache ==================== */
  var el = {};
  function q(id) {
    return document.getElementById(id);
  }

  function initDom() {
    el.stage = q('game-stage');
    el.canvas = q('stage-canvas');
    el.ctx = el.canvas.getContext('2d');
    el.fxCanvas = q('fx-canvas');
    el.fxCtx = el.fxCanvas.getContext('2d');

    el.hudTop = q('hud-top');
    el.hudMid = q('hud-mid');
    el.controlDeck = q('control-deck');
    el.safeFooter = q('safe-footer');
    el.actBadge = q('act-badge');
    el.chipsValue = q('chips-value');
    el.btnMuteQuick = q('btn-mute-quick');
    el.btnPause = q('btn-pause');

    el.dealerSpeech = q('dealer-speech');
    el.dealerHp = q('dealer-hp');
    el.dealerStatusTag = q('dealer-status-tag');
    el.dealerItems = q('dealer-items');

    el.intelRibbon = q('intel-ribbon');
    el.intelInitLive = q('intel-init-live');
    el.intelInitBlank = q('intel-init-blank');
    el.intelRemain = q('intel-remain');
    el.shellHistory = q('shell-history');
    el.intelInvertNote = q('intel-invert-note');
    el.knownPill = q('known-pill');

    el.toastBanner = q('toast-banner');
    el.act1Tip = q('act1-tip');

    el.playerHp = q('player-hp');
    el.playerStatusTag = q('player-status-tag');
    el.sawBadge = q('saw-badge');
    el.btnWager = q('btn-wager');
    el.turnPill = q('turn-pill');
    el.itemDescBar = q('item-desc-bar');
    el.playerItems = q('player-items');

    el.btnAimDealer = q('btn-aim-dealer');
    el.btnAimSelf = q('btn-aim-self');
    el.labelAimDealer = q('label-aim-dealer');
    el.subAimDealer = q('sub-aim-dealer');
    el.labelAimSelf = q('label-aim-self');
    el.subAimSelf = q('sub-aim-self');

    el.screenTitle = q('screen-title');
    el.btnTitleSettings = q('btn-title-settings');
    el.statEndings = q('stat-endings');
    el.statBestChips = q('stat-best-chips');
    el.btnStartStory = q('btn-start-story');
    el.btnStartEndless = q('btn-start-endless');
    el.endlessBtnLabel = q('endless-btn-label');
    el.btnOpenArchive = q('btn-open-archive');

    el.screenPrologue = q('screen-prologue');
    el.prologueLines = q('prologue-lines');
    el.btnPrologueGo = q('btn-prologue-go');

    el.modalActClear = q('modal-act-clear');
    el.actClearKicker = q('act-clear-kicker');
    el.actClearTitle = q('act-clear-title');
    el.actClearWhisper = q('act-clear-whisper');
    el.actClearBreakdown = q('act-clear-breakdown');
    el.actClearNextPreview = q('act-clear-next-preview');
    el.btnNextAct = q('btn-next-act');

    el.modalFinalChoice = q('modal-final-choice');
    el.finalHaulValue = q('final-haul-value');
    el.finalBonusNote = q('final-bonus-note');
    el.btnChoiceCashout = q('btn-choice-cashout');
    el.btnChoiceDouble = q('btn-choice-double');

    el.modalEndlessChoice = q('modal-endless-choice');
    el.endlessKicker = q('endless-kicker');
    el.endlessHaulValue = q('endless-haul-value');
    el.endlessNextHint = q('endless-next-hint');
    el.btnEndlessCashout = q('btn-endless-cashout');
    el.btnEndlessContinue = q('btn-endless-continue');

    el.modalEnding = q('modal-ending');
    el.endingBadge = q('ending-badge');
    el.endingTitle = q('ending-title');
    el.endingProse = q('ending-prose');
    el.endingStats = q('ending-stats');
    el.endingUnlockNote = q('ending-unlock-note');
    el.btnEndingReplay = q('btn-ending-replay');
    el.btnEndingEndless = q('btn-ending-endless');
    el.btnEndingHome = q('btn-ending-home');

    el.modalArchive = q('modal-archive');
    el.btnCloseArchive = q('btn-close-archive');
    el.tabEndings = q('tab-endings');
    el.tabItems = q('tab-items');
    el.archiveContent = q('archive-content');

    el.modalPause = q('modal-pause');
    el.btnClosePause = q('btn-close-pause');
    el.toggleMute = q('toggle-mute');
    el.toggleFlash = q('toggle-flash');
    el.toggleShake = q('toggle-shake');
    el.btnResume = q('btn-resume');
    el.pauseIngameActions = q('pause-ingame-actions');
    el.btnRestartRun = q('btn-restart-run');
    el.btnQuitHome = q('btn-quit-home');
  }

  /* ==================== Game State ==================== */
  var save = Data.loadSave();

  var dealerImg = null;
  var dealerImgReady = false;
  function initDealerAsset() {
    dealerImg = q('dealer-portrait-asset');
    if (!dealerImg) {
      return;
    }
    if (dealerImg.complete && dealerImg.naturalWidth > 0) {
      dealerImgReady = true;
    } else {
      dealerImg.addEventListener('load', function () {
        if (dealerImg && dealerImg.naturalWidth > 0) {
          dealerImgReady = true;
        }
      });
    }
  }

  var state = {
    screen: 'title', /* title | prologue | playing | act_clear | final_choice | endless_choice | ending */
    paused: false,
    archiveOpen: false,
    archiveTab: 'endings',

    endlessMode: false,
    endlessRound: 0,
    isFinalDuel: false,
    act: 1,
    loadIndex: 0,

    phase: 'idle', /* idle | loading | player_turn | dealer_turn | firing | transition */
    turn: 'player', /* player | dealer */
    armedTarget: null, /* null | 'dealer' | 'player' */
    dealerAimTarget: null, /* null | 'dealer' | 'player' */

    maxHp: 3,
    playerHp: 3,
    dealerHp: 3,
    deadwireThreshold: 0,
    playerDeadwired: false,
    dealerDeadwired: false,

    chamber: [], /* array of 'live' | 'blank', index 0 is current breech */
    initialLive: 0,
    initialBlank: 0,
    /* Honest deductive counts for dealer (updated ONLY from public open-load + public observed outcomes & observed invert count) */
    beliefLive: 0,
    beliefBlank: 0,
    currentShellFlips: 0,
    history: [], /* array of { type: 'live' | 'blank', inverted: boolean } fired or ejected in current load */

    playerKnownShell: null, /* null | 'live' | 'blank' */
    dealerKnownShell: null, /* null | 'live' | 'blank' */
    playerPeekedPublic: false, /* true after player publicly plays prism on current breech */
    dealerTell: null, /* null | 'live_tell' | 'blank_tell' — honest micro-tell ONLY after dealer uses prism */

    sawedOff: false,
    wagerActive: false, /* Black-Pact blind double-down wager for player's next unknown shot */
    playerChained: false,
    dealerChained: false,
    playerChainImmune: false,
    dealerChainImmune: false,

    playerItems: [],
    dealerItems: [],
    dealerSubActions: 0,
    newlyDealtPending: false,
    newlyDealtMap: {},
    selfBlankStreak: 0,
    reloadFastForward: false,

    chips: 0,
    runStats: {
      actsCleared: 0,
      selfBlanks: 0,
      itemsUsed: 0,
      shotsFired: 0,
      wagersWon: 0,
      wagersLost: 0
    },
    act1FirstTurnTipShown: false,

    /* Pause-aware task queue ticked by rAF */
    tasks: [],
    toastTimer: 0,
    speechTimer: 0
  };

  /* ==================== Canvas Visual State ==================== */
  var vis = {
    w: 390,
    h: 844,
    dpr: 1,
    time: 0,
    hitStop: 0,
    trauma: 0,
    shakePhase: 0,
    flashAlpha: 0,
    flashColor: '#fff3e0',
    selfTension: 0,
    dealerFlinch: 0,
    playerHitPulse: 0,
    eyeMode: 'idle', /* idle | think | prism | menace | hurt */
    eyeIntensity: 0.45,

    gunAngle: 0,
    gunAngleVel: 0,
    gunTargetAngle: 0,
    gunRecoil: 0,
    gunRecoilVel: 0,
    gunLoadOffsetY: 0,
    hammerPull: 0,
    hammerWindupActive: false,
    hammerWindupTime: 0,
    hammerWindupDur: 0.18,
    hammerSearSparked: false,
    cylinderAngle: 0,
    cylinderSpinVel: 0,
    muzzleFlash: 0,
    muzzleSawed: false,
    goldHalo: 0,

    chipsDisplay: 0,
    chipsRollFrom: 0,
    chipsRollTarget: 0,
    chipsRollTime: 0.35,
    chipsRollDur: 0.35,

    loadShells: [],
    loadBannerText: '',
    loadBannerAlpha: 0,
    reloadGlint: 0,

    particles: [],
    casings: [],
    floatingTexts: [],
    flyGhosts: [],
    itemFx: null, /* { type, actor, timer, duration, extra } */
    steam: []
  };

  function initSteam() {
    vis.steam = [];
    for (var i = 0; i < 12; i++) {
      vis.steam.push({
        x: Math.random(),
        y: 0.06 + Math.random() * 0.34,
        r: 22 + Math.random() * 34,
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.012 - Math.random() * 0.018,
        alpha: 0.025 + Math.random() * 0.035,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  /* ==================== Pause-Aware Scheduler ==================== */
  function schedule(fn, delayMs) {
    state.tasks.push({
      remaining: Math.max(0, delayMs / 1000),
      fn: fn
    });
  }

  function clearTasks() {
    state.tasks = [];
  }

  /* ==================== Utility Helpers (Strict ES5) ==================== */
  function formatNumber(n) {
    var s = String(Math.floor(Number(n) || 0));
    var out = '';
    var count = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      if (count > 0 && count % 3 === 0) {
        out = ',' + out;
      }
      out = s.charAt(i) + out;
      count++;
    }
    return out;
  }

  function shuffleArray(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function countEndingsUnlocked() {
    var c = 0;
    for (var i = 0; i < Data.ENDING_ORDER.length; i++) {
      if (save.endings[Data.ENDING_ORDER[i]]) {
        c++;
      }
    }
    return c;
  }

  function getActConfig() {
    if (state.isFinalDuel) {
      return {
        act: 4,
        name: '终局 · 黄铜赌约',
        shortTitle: '终局死斗',
        hp: 1,
        minShells: 4,
        maxShells: 4,
        itemsPerLoad: 1,
        itemPool: ['eject', 'invert'],
        deadwireAt: 1,
        clearChips: 0,
        intelLevel: 3
      };
    }
    if (state.endlessMode) {
      var r = Math.max(1, state.endlessRound);
      return {
        act: r,
        name: '无尽倍投 · 第 ' + r + ' 轮',
        shortTitle: '无尽第 ' + r + ' 轮',
        hp: r >= 3 ? 5 : 4,
        minShells: r >= 2 ? 4 : 3,
        maxShells: Math.min(7, 5 + Math.floor(r / 2)),
        itemsPerLoad: r >= 3 ? 4 : 3,
        itemPool: Data.ITEM_ORDER.slice(),
        deadwireAt: r === 1 ? 0 : (r === 2 ? 1 : 2),
        clearChips: 1500,
        intelLevel: 3,
        openingLine: r === 1
          ? '「又推门回来了？无尽倍投没有尽头——赢则奖池翻倍，失手便连本带利归铁馆。」'
          : ('「第 ' + r + ' 轮倍投。贪婪的发条越拧越紧，你听见它快崩断的声响了吗？」')
      };
    }
    return Data.ACTS[Math.max(0, Math.min(Data.ACTS.length - 1, state.act - 1))];
  }

  function isDesktopPointer() {
    return !!(global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }

  function getDealerActTier() {
    if (state.isFinalDuel) {
      return 'final';
    }
    if (state.endlessMode) {
      return state.endlessRound >= 2 ? 'act3' : 'act2';
    }
    if (state.act <= 1) {
      return 'act1';
    }
    if (state.act === 2) {
      return 'act2';
    }
    return 'act3';
  }

  function getHeartbeatIntervalMs() {
    if (state.isFinalDuel || state.playerDeadwired || state.dealerDeadwired) {
      return 460;
    }
    if (state.playerHp <= 2 || (state.maxHp > 0 && state.playerHp / state.maxHp <= 0.45)) {
      return 560;
    }
    return 720;
  }

  function updateAudioTension() {
    if (state.screen !== 'playing') {
      Audio.setTension(0, false);
      return;
    }
    var isDw = !!(state.isFinalDuel || state.playerDeadwired || state.dealerDeadwired);
    var actBase = 0.14;
    if (state.isFinalDuel) {
      actBase = 1.0;
    } else if (state.endlessMode) {
      actBase = Math.min(0.95, 0.35 + Math.max(0, state.endlessRound - 1) * 0.25);
    } else if (state.act === 2) {
      actBase = 0.44;
    } else if (state.act >= 3) {
      actBase = 0.72;
    }
    var minHp = Math.min(state.playerHp, state.dealerHp);
    var hpStress = state.maxHp > 0 ? Math.max(0, 1 - minHp / state.maxHp) * 0.42 : 0;
    var level = Math.min(1, actBase + hpStress);
    if (isDw) {
      level = Math.max(level, 0.86);
    }
    Audio.setTension(level, isDw);
  }

  function snapChipsDisplay(val) {
    var clean = Math.floor(Number(val) || 0);
    vis.chipsDisplay = clean;
    vis.chipsRollFrom = clean;
    vis.chipsRollTarget = clean;
    vis.chipsRollTime = vis.chipsRollDur;
    if (el.chipsValue) {
      el.chipsValue.textContent = formatNumber(clean);
    }
  }

  function syncChipsTarget() {
    var target = Math.floor(Number(state.chips) || 0);
    if (target === vis.chipsRollTarget) {
      return;
    }
    if (target === 0) {
      snapChipsDisplay(0);
      return;
    }
    vis.chipsRollFrom = vis.chipsDisplay;
    vis.chipsRollTarget = target;
    vis.chipsRollTime = 0;
  }

  function clearFlyGhosts() {
    for (var i = 0; i < vis.flyGhosts.length; i++) {
      var node = vis.flyGhosts[i];
      if (node && node.parentNode) {
        node.parentNode.removeChild(node);
      }
    }
    vis.flyGhosts = [];
  }

  function spawnItemFlyGhost(actor, itemId, startX, startY) {
    if (!el.stage || !Data.ITEMS[itemId]) {
      return;
    }
    var item = Data.ITEMS[itemId];
    var dest;
    if (itemId === 'serum') {
      dest = getFighterAnchor(actor === 'player' ? 'player' : 'dealer');
    } else if (itemId === 'chain') {
      dest = getFighterAnchor(actor === 'player' ? 'dealer' : 'player');
    } else {
      dest = getGunCenter();
    }

    var ghost = document.createElement('div');
    ghost.className = 'item-fly-ghost';
    ghost.style.color = item.color;
    ghost.style.borderColor = item.color;
    ghost.innerHTML = item.svg;
    ghost.style.transform = 'translate3d(' + Math.round(startX) + 'px,' + Math.round(startY) + 'px,0) scale(1.06)';
    ghost.style.opacity = '0.98';
    el.stage.appendChild(ghost);
    vis.flyGhosts.push(ghost);

    /* Trigger synchronous reflow so CSS transition glides cleanly to target */
    void ghost.offsetWidth;
    ghost.style.transform = 'translate3d(' + Math.round(dest.x) + 'px,' + Math.round(dest.y) + 'px,0) scale(0.55)';
    ghost.style.opacity = '0';

    schedule(function () {
      if (ghost.parentNode) {
        ghost.parentNode.removeChild(ghost);
      }
      var idx = vis.flyGhosts.indexOf(ghost);
      if (idx !== -1) {
        vis.flyGhosts.splice(idx, 1);
      }
    }, 340);
  }

  /* ==================== Toast & Speech UI ==================== */
  function positionToastBanner() {
    var isLandscape = vis.h <= 520 && vis.w > vis.h;
    if (state.screen === 'playing' && el.controlDeck && el.stage) {
      var stageRect = el.stage.getBoundingClientRect();
      var deckRect = el.controlDeck.getBoundingClientRect();
      if (deckRect.height > 0 && stageRect.height > 0) {
        var clearance = isLandscape ? 6 : 8;
        var bottomPx = Math.max(12, Math.round(stageRect.bottom - deckRect.top + clearance));
        el.toastBanner.style.top = 'auto';
        el.toastBanner.style.bottom = bottomPx + 'px';
        el.toastBanner.style.left = isLandscape ? '75%' : '50%';
        el.toastBanner.style.transform = 'translateX(-50%)';
        return;
      }
    }
    el.toastBanner.style.top = '';
    el.toastBanner.style.bottom = '';
    el.toastBanner.style.left = '';
    el.toastBanner.style.transform = '';
  }

  function showToast(text, variant, durationMs) {
    el.toastBanner.textContent = text;
    el.toastBanner.className = 'toast-banner';
    if (variant) {
      el.toastBanner.className += ' toast-' + variant;
    }
    positionToastBanner();
    state.toastTimer = (durationMs || 1650) / 1000;
  }

  function hideToast() {
    el.toastBanner.className = 'toast-banner hidden';
    state.toastTimer = 0;
  }

  function dealerSpeak(text, durationMs) {
    if (!text) {
      return;
    }
    el.dealerSpeech.textContent = text;
    el.dealerSpeech.className = 'dealer-speech';
    state.speechTimer = (durationMs || 2400) / 1000;
  }

  function hideSpeech() {
    el.dealerSpeech.className = 'dealer-speech hidden';
    state.speechTimer = 0;
  }

  /* ==================== VFX Spawners ==================== */
  function addTrauma(amount) {
    if (save.reducedShake) {
      vis.trauma = 0;
      return;
    }
    vis.trauma = Math.min(1, vis.trauma + amount);
  }

  function triggerHitStop(dur) {
    vis.hitStop = Math.max(vis.hitStop, dur);
  }

  function triggerFlash(color, alpha) {
    vis.flashColor = color || '#fff4e0';
    var cap = save.reducedFlash ? 0.22 : 0.9;
    vis.flashAlpha = Math.min(cap, alpha || 0.72);
  }

  function spawnFloatText(text, x, y, color, size) {
    vis.floatingTexts.push({
      text: text,
      x: x,
      y: y,
      vy: -38,
      color: color || '#ffd984',
      size: size || 20,
      life: 0,
      maxLife: 1.15
    });
  }

  function spawnSparks(x, y, count, color, speed, layer) {
    var spd = speed || 180;
    var pLayer = layer || 'bg';
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var v = (0.35 + Math.random() * 0.85) * spd;
      vis.particles.push({
        kind: 'spark',
        layer: pLayer,
        x: x,
        y: y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v - 25,
        r: 1.6 + Math.random() * 2.4,
        color: color || '#ffba52',
        life: 0,
        maxLife: 0.28 + Math.random() * 0.36
      });
    }
  }

  function spawnBlastVfx(x, y, dirAngle, isSawedOff, casingX, casingY) {
    var count = isSawedOff ? 34 : 24;
    for (var i = 0; i < count; i++) {
      var spread = (Math.random() - 0.5) * (isSawedOff ? 1.1 : 0.75);
      var a = dirAngle + spread;
      var v = (110 + Math.random() * 260) * (isSawedOff ? 1.25 : 1.0);
      var isEmber = i % 2 === 0;
      vis.particles.push({
        kind: isEmber ? 'spark' : 'smoke',
        x: x + Math.cos(dirAngle) * 4,
        y: y + Math.sin(dirAngle) * 4,
        vx: Math.cos(a) * (isEmber ? v : v * 0.35),
        vy: Math.sin(a) * (isEmber ? v : v * 0.35) - (isEmber ? 0 : 20),
        r: isEmber ? (2 + Math.random() * 2.8) : (10 + Math.random() * 16),
        color: isEmber ? (Math.random() > 0.4 ? '#ffcf6e' : '#ff5544') : 'rgba(130, 126, 120, 0.55)',
        life: 0,
        maxLife: isEmber ? (0.35 + Math.random() * 0.4) : (0.7 + Math.random() * 0.65)
      });
    }
    spawnEjectedCasing(casingX !== undefined ? casingX : x, casingY !== undefined ? casingY : y, 'live', true);
  }

  function spawnBlankPuff(x, y, dirAngle) {
    for (var i = 0; i < 12; i++) {
      var spread = (Math.random() - 0.5) * 0.9;
      var a = dirAngle + spread;
      var v = 45 + Math.random() * 90;
      vis.particles.push({
        kind: 'smoke',
        x: x + Math.cos(dirAngle) * 4,
        y: y + Math.sin(dirAngle) * 4,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 12,
        r: 6 + Math.random() * 9,
        color: 'rgba(145, 224, 248, 0.45)',
        life: 0,
        maxLife: 0.35 + Math.random() * 0.3
      });
    }
  }

  function spawnEjectedCasing(x, y, shellType, isSpent) {
    var dir = Math.random() > 0.5 ? 1 : -1;
    var bounds = getTableBounds();
    var maxFloorY = bounds.boxY + bounds.boxH - 12;
    vis.casings.push({
      kind: 'shell',
      x: x,
      y: y,
      vx: dir * (115 + Math.random() * 75),
      vy: -135 - Math.random() * 55,
      rot: Math.random() * Math.PI,
      vrot: dir * (10 + Math.random() * 8),
      floorY: Math.min(maxFloorY, y + 48 + Math.random() * 24),
      bounces: 0,
      shellType: shellType,
      isSpent: !!isSpent,
      life: 0,
      maxLife: 2.2
    });
  }

  function spawnSeveredBarrelPiece(x, y, dirAngle, gunScale) {
    var gs = gunScale || 1;
    var side = Math.random() > 0.5 ? 1 : -1;
    var bounds = getTableBounds();
    var maxFloorY = bounds.boxY + bounds.boxH - 12;
    var vx = Math.cos(dirAngle) * 85 + side * (90 + Math.random() * 55);
    var vy = Math.sin(dirAngle) * 60 - 155 - Math.random() * 45;
    vis.casings.push({
      kind: 'barrelPiece',
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      rot: dirAngle,
      vrot: side * (12 + Math.random() * 7),
      scale: gs,
      floorY: Math.min(maxFloorY, y + 46 + Math.random() * 20),
      bounces: 0,
      life: 0,
      maxLife: 2.0
    });
  }

  function getFighterAnchor(target) {
    var hpEl = target === 'dealer' ? el.dealerHp : el.playerHp;
    if (hpEl && el.stage) {
      var stageRect = el.stage.getBoundingClientRect();
      var rect = hpEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && stageRect.width > 0) {
        return {
          x: rect.left - stageRect.left + rect.width * 0.5,
          y: rect.top - stageRect.top + rect.height * 0.5
        };
      }
    }
    var isLandscape = vis.h <= 520 && vis.w > vis.h;
    if (isLandscape) {
      return {
        x: vis.w * 0.68,
        y: target === 'dealer' ? vis.h * 0.16 : vis.h * 0.64
      };
    }
    return {
      x: vis.w * 0.5,
      y: target === 'dealer' ? vis.h * 0.28 : vis.h * 0.68
    };
  }

  function spawnSerumMist(targetIsPlayer) {
    var anchor = getFighterAnchor(targetIsPlayer ? 'player' : 'dealer');
    var cx = anchor.x;
    var cy = anchor.y;
    /* Fine emerald-mint steam wisps + delicate mint-brass micro-sparkles (no heavy solid bubbles) */
    for (var i = 0; i < 24; i++) {
      var isWisp = (i % 2 === 0);
      vis.particles.push({
        kind: isWisp ? 'wisp' : 'spark',
        layer: 'fg',
        x: cx + (Math.random() - 0.5) * 84,
        y: cy + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * (isWisp ? 26 : 42),
        vy: isWisp ? (-26 - Math.random() * 44) : (-34 - Math.random() * 58),
        r: isWisp ? (6 + Math.random() * 6.5) : (1.3 + Math.random() * 1.4),
        color: isWisp
          ? 'rgba(104, 240, 178, 0.34)'
          : (i % 6 === 1 ? '#f4d382' : '#8ef7c4'),
        phase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: isWisp ? (0.68 + Math.random() * 0.34) : (0.45 + Math.random() * 0.35)
      });
    }
  }

  function getTableBounds() {
    var isLandscape = vis.h <= 520 && vis.w > vis.h;
    if (isLandscape) {
      var lTop = Math.max(46, vis.h * 0.46);
      var lBot = vis.h - 10;
      var lAvailH = Math.max(110, lBot - lTop);
      var lBoxH = Math.min(208, lAvailH - 8);
      var lBoxY = Math.max(lTop + 4, Math.min(lBot - 4 - lBoxH, (lTop + lBot) * 0.5 - lBoxH * 0.5));
      var lBoxW = vis.w * 0.46;
      var lCenterX = vis.w * 0.25;
      return {
        topLimit: lTop,
        botLimit: lBot,
        availH: lAvailH,
        boxX: lCenterX - lBoxW * 0.5,
        boxY: lBoxY,
        boxW: lBoxW,
        boxH: lBoxH,
        centerX: lCenterX,
        centerY: lBoxY + lBoxH * 0.5
      };
    }

    var topLimit = vis.h * 0.37;
    var botLimit = vis.h * 0.66;
    if (state.screen === 'playing' && el.hudMid && el.controlDeck && el.stage) {
      var stageRect = el.stage.getBoundingClientRect();
      var midRect = el.hudMid.getBoundingClientRect();
      var deckRect = el.controlDeck.getBoundingClientRect();
      if (midRect.height > 0 && deckRect.height > 0) {
        var rawGap = deckRect.top - midRect.bottom;
        var toastLane = Math.max(6, Math.min(38, rawGap - 196));
        topLimit = midRect.bottom - stageRect.top + 6;
        botLimit = deckRect.top - stageRect.top - toastLane;
      }
    }

    var availH = Math.max(110, botLimit - topLimit);
    var boxH = Math.min(208, availH - 8);
    var midY = (topLimit + botLimit) * 0.5;
    var boxY = midY - boxH * 0.5;
    if (boxY < topLimit + 4) {
      boxY = topLimit + 4;
    }
    if (boxY + boxH > botLimit - 4) {
      boxY = Math.max(topLimit + 4, botLimit - 4 - boxH);
    }

    var padX = 16;
    var boxW = Math.max(180, vis.w - padX * 2);
    var centerX = vis.w * 0.5;
    return {
      topLimit: topLimit,
      botLimit: botLimit,
      availH: availH,
      boxX: centerX - boxW * 0.5,
      boxY: boxY,
      boxW: boxW,
      boxH: boxH,
      centerX: centerX,
      centerY: boxY + boxH * 0.5
    };
  }

  function getGunScale(bounds) {
    var b = bounds || getTableBounds();
    return Math.min(1, Math.max(0.62, (b.boxH * 0.39) / 104));
  }

  function getGunCenter() {
    var bounds = getTableBounds();
    return {
      x: bounds.centerX,
      y: bounds.centerY + vis.gunLoadOffsetY
    };
  }

  /* ==================== UI Rendering ==================== */
  var hpBarCache = {};

  function resetHpBarTracking() {
    for (var k in hpBarCache) {
      if (Object.prototype.hasOwnProperty.call(hpBarCache, k)) {
        hpBarCache[k].prevHp = -1;
        hpBarCache[k].animCls = [];
        hpBarCache[k].animUntil = [];
      }
    }
  }

  function createPersistentHpCell(baseCls) {
    var cell = document.createElement('span');
    cell.className = baseCls || 'hp-cell';
    cell.addEventListener('animationend', function () {
      this.className = this.className.replace(/\s*hp-cell-(?:hit|heal)/g, '');
    });
    return cell;
  }

  function renderHpBar(container, hp, maxHp, deadwireAt, isDeadwired) {
    if (!container) {
      return;
    }
    var barKey = container.id || 'hp';
    var bar = hpBarCache[barKey];
    if (!bar) {
      bar = { modeKey: '', prevHp: -1, cells: [], animCls: [], animUntil: [] };
      hpBarCache[barKey] = bar;
    }

    if (isDeadwired && hp > 0) {
      var fusedCount = Math.max(hp, deadwireAt || 1);
      var fusedModeKey = 'fused:' + maxHp + ':' + fusedCount;
      container.className = 'hp-bar is-deadwired';
      if (bar.modeKey !== fusedModeKey) {
        container.innerHTML = '';
        bar.cells = [];
        bar.animCls = [];
        bar.animUntil = [];
        var badge = document.createElement('span');
        badge.className = 'hp-fused-deadwire';
        badge.title = '断电临界：再中任意一发实弹即一击致命';
        badge.innerHTML = ICON_DEADWIRE_BOLT + '<span>断电 · 一击杀</span>';
        container.appendChild(badge);

        for (var s = fusedCount + 1; s <= maxHp; s++) {
          var spentCell = createPersistentHpCell('hp-cell deadwired-spent');
          if (bar.prevHp !== -1 && s <= bar.prevHp) {
            spentCell.className = 'hp-cell deadwired-spent hp-cell-hit';
          }
          container.appendChild(spentCell);
          bar.cells.push(spentCell);
        }
        bar.modeKey = fusedModeKey;
      }
      bar.prevHp = hp;
      return;
    }

    var cellsModeKey = 'cells:' + maxHp;
    var wasFusedKo = (bar.modeKey.indexOf('fused:') === 0 && hp === 0);
    var prevHp = bar.prevHp;
    container.className = 'hp-bar';

    if (bar.modeKey !== cellsModeKey || bar.cells.length !== maxHp) {
      container.innerHTML = '';
      bar.cells = [];
      bar.animCls = [];
      bar.animUntil = [];
      for (var c = 0; c < maxHp; c++) {
        var newCell = createPersistentHpCell('hp-cell');
        container.appendChild(newCell);
        bar.cells.push(newCell);
        bar.animCls.push('');
        bar.animUntil.push(0);
      }
      bar.modeKey = cellsModeKey;
      if (!wasFusedKo) {
        prevHp = -1;
      }
    }

    for (var i = 1; i <= maxHp; i++) {
      var idx = i - 1;
      var cell = bar.cells[idx];
      var cls = 'hp-cell';
      var isHazard = deadwireAt > 0 && i <= deadwireAt;
      if (isHazard) {
        cls += ' hazard-zone';
      }
      if (isDeadwired) {
        if (isHazard) {
          cls += ' deadwired-spent';
        }
      } else if (i <= hp) {
        cls += ' filled';
      }

      var triggerAnim = '';
      if (prevHp !== -1 && hp < prevHp && i > hp && i <= prevHp) {
        triggerAnim = 'hp-cell-hit';
      } else if (prevHp !== -1 && hp > prevHp && i > prevHp && i <= hp) {
        triggerAnim = 'hp-cell-heal';
      }

      if (triggerAnim) {
        bar.animCls[idx] = triggerAnim;
        bar.animUntil[idx] = vis.time + (triggerAnim === 'hp-cell-hit' ? 0.37 : 0.41);
        cell.className = cls;
        void cell.offsetWidth;
        cell.className = cls + ' ' + triggerAnim;
      } else {
        if (bar.animCls[idx] && vis.time >= bar.animUntil[idx]) {
          bar.animCls[idx] = '';
        }
        cell.className = bar.animCls[idx] ? (cls + ' ' + bar.animCls[idx]) : cls;
      }
    }
    bar.prevHp = hp;
  }

  function renderDealerItems() {
    var html = '';
    for (var i = 0; i < MAX_ITEMS; i++) {
      var id = state.dealerItems[i];
      if (id && Data.ITEMS[id]) {
        var item = Data.ITEMS[id];
        html += '<button type="button" class="dealer-item-chip" data-dealer-item="' + id + '" style="color:' + item.color + '" title="' + item.name + '：' + item.desc + '" aria-label="庄家道具 ' + item.name + '">' + item.svg + '</button>';
      } else {
        html += '<span class="dealer-item-chip empty-chip"></span>';
      }
    }
    el.dealerItems.innerHTML = html;
  }

  function canUsePlayerItem(id) {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return { ok: false, reason: '当前非你的行动时机' };
    }
    if (id === 'prism' && state.playerKnownShell !== null) {
      return { ok: false, reason: '已看穿当前膛内子弹' };
    }
    if (id === 'chain' && (state.dealerChained || state.dealerChainImmune)) {
      return { ok: false, reason: state.dealerChained ? '庄家已被锁链禁锢' : '锁链不可连续叠加' };
    }
    if (id === 'saw') {
      if (state.sawedOff) {
        return { ok: false, reason: '当前枪管已经锯短' };
      }
      if (state.dealerDeadwired) {
        return { ok: false, reason: '庄家已断电，普通实弹即可一击必杀' };
      }
    }
    if (id === 'serum') {
      if (state.playerDeadwired) {
        return { ok: false, reason: '起搏器已熔断，强心针失效！', deadwireFail: true };
      }
      if (state.playerHp >= state.maxHp) {
        return { ok: false, reason: '你的脉搏已满格' };
      }
    }
    if ((id === 'eject' || id === 'invert' || id === 'prism') && state.chamber.length === 0) {
      return { ok: false, reason: '弹仓为空' };
    }
    if (id === 'scramble' && state.chamber.length < 2) {
      return { ok: false, reason: '剩余不足 2 发，无需重洗' };
    }
    if (id === 'siphon' && state.dealerItems.length === 0) {
      return { ok: false, reason: '庄家托盘为空，无道具可夺' };
    }
    return { ok: true, reason: '' };
  }

  function isBlindWagerEligible() {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return { ok: false, reason: '当前非你的行动回合' };
    }
    if (state.playerKnownShell !== null) {
      return { ok: false, reason: '已看穿膛内明牌，不可押注黑契' };
    }
    if (state.chamber.length < 2) {
      return { ok: false, reason: '弹仓仅剩 1 发，不可押注黑契' };
    }
    if (state.beliefLive <= 0 || state.beliefBlank <= 0) {
      return { ok: false, reason: '余弹实空已定，不可押注黑契' };
    }
    return { ok: true, reason: '' };
  }

  function togglePlayerWager() {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return;
    }
    Audio.unlock();
    el.act1Tip.className = 'act1-tip hidden';
    if (state.wagerActive) {
      state.wagerActive = false;
      Audio.playUiClick();
      el.itemDescBar.textContent = '已撤回黑契加码 · 可重新规划战术';
      showToast('已撤回本发「黑契加码」', '', 1200);
      syncHud();
      return;
    }
    var check = isBlindWagerEligible();
    if (!check.ok) {
      Audio.playUiClick();
      showToast(check.reason, '', 1550);
      return;
    }
    state.wagerActive = true;
    Audio.playWagerSeal();
    addTrauma(0.16);
    var center = getGunCenter();
    spawnSparks(center.x, center.y, 16, '#ffd670', 140);
    spawnFloatText('黑契加码 ×2.5', center.x, center.y - 26, '#ffe08a', 19);
    el.itemDescBar.textContent = '黑契落印！命中庄家/指己空弹：2.5倍筹码+白赚1件道具；失手反噬！';
    showToast('黑契加码！暗膛胜出得 ×2.5 筹码并额外获 1 件道具！', 'gold', 1900);
    if (state.speechTimer < 0.8) {
      dealerSpeak(Data.pickLine('wagerSeal', getDealerActTier()), 2000);
    }
    syncHud();
  }

  function pickSiphonTargetIndex(oppItems, actor) {
    if (!oppItems || oppItems.length === 0) {
      return -1;
    }
    var canHeal = actor === 'player'
      ? (!state.playerDeadwired && state.playerHp < state.maxHp)
      : (!state.dealerDeadwired && state.dealerHp < state.maxHp);
    var priority = canHeal
      ? ['saw', 'prism', 'chain', 'invert', 'serum', 'eject', 'scramble', 'siphon']
      : ['saw', 'prism', 'chain', 'invert', 'eject', 'scramble', 'siphon', 'serum'];
    for (var p = 0; p < priority.length; p++) {
      for (var i = 0; i < oppItems.length; i++) {
        if (oppItems[i] === priority[p]) {
          return i;
        }
      }
    }
    return 0;
  }

  function grantBonusItem(recipient) {
    var cfg = getActConfig();
    var pool = (cfg && cfg.itemPool && cfg.itemPool.length) ? cfg.itemPool : Data.ITEM_ORDER;
    if (recipient === 'player') {
      if (state.playerItems.length >= MAX_ITEMS) {
        return null;
      }
      var picked = pickBalancedItem(pool, state.playerItems);
      var newIdx = state.playerItems.length;
      state.playerItems.push(picked);
      state.newlyDealtPending = true;
      state.newlyDealtMap = {};
      state.newlyDealtMap[newIdx] = 0;
      return picked;
    } else {
      if (state.dealerItems.length >= MAX_ITEMS) {
        return null;
      }
      var dPicked = pickBalancedItem(pool, state.dealerItems);
      state.dealerItems.push(dPicked);
      return dPicked;
    }
  }

  function renderPlayerItems() {
    var html = '';
    var playerActive = (state.screen === 'playing' && state.phase === 'player_turn' && state.turn === 'player');
    var applyDealAnim = !!state.newlyDealtPending;
    var dealMap = state.newlyDealtMap || {};
    state.newlyDealtPending = false;
    state.newlyDealtMap = {};

    for (var i = 0; i < MAX_ITEMS; i++) {
      var id = state.playerItems[i];
      if (id && Data.ITEMS[id]) {
        var item = Data.ITEMS[id];
        var check = canUsePlayerItem(id);
        var cls = 'item-slot';
        if (!playerActive) {
          cls += ' disabled-slot';
        } else if (!check.ok && check.deadwireFail) {
          cls += ' deadwire-blocked';
        } else if (!check.ok) {
          cls += ' disabled-slot';
        }
        var styleStr = '';
        if (check.deadwireFail) {
          styleStr += 'border-color:#e83d46;';
        }
        if (applyDealAnim && typeof dealMap[i] === 'number') {
          cls += ' is-newly-dealt';
          styleStr += 'animation-delay:' + (dealMap[i] * 70) + 'ms;';
        }
        var disabledAttr = !playerActive ? ' disabled' : '';
        html += '<button type="button" class="' + cls + '" data-slot="' + i + '" data-item-id="' + id + '" style="' + styleStr + '"' + disabledAttr + '>';
        html += '<span class="slot-key">' + (i + 1) + '</span>';
        html += '<span class="item-icon-wrap" style="color:' + item.color + ';display:flex;">' + item.svg + '</span>';
        html += '<span class="item-name">' + item.shortName + '</span>';
        html += '<span class="item-hint">' + (check.deadwireFail ? '已熔断' : item.miniHint) + '</span>';
        html += '</button>';
      } else {
        html += '<button type="button" class="item-slot empty" disabled aria-hidden="true"></button>';
      }
    }
    el.playerItems.innerHTML = html;
  }

  function renderIntelRibbon() {
    el.intelInitLive.textContent = state.initialLive + '实';
    el.intelInitBlank.textContent = state.initialBlank + '空';
    el.intelRemain.textContent = state.chamber.length + '发';

    var hasInverted = false;
    if (state.history.length === 0) {
      el.shellHistory.innerHTML = '<span class="hist-empty">暂无弹出</span>';
    } else {
      var h = '';
      for (var i = 0; i < state.history.length; i++) {
        var entry = state.history[i];
        var sType = typeof entry === 'string' ? entry : entry.type;
        var isInv = !!(entry && typeof entry === 'object' && entry.inverted);
        if (isInv) {
          hasInverted = true;
        }
        var pipCls = 'hist-pip ' + sType + (isInv ? ' inverted' : '');
        var tip = (sType === 'live' ? '实弹' : '空弹') + (isInv ? '（经逆转魔方翻转，原为' + (sType === 'live' ? '空弹' : '实弹') + '）' : '');
        h += '<span class="' + pipCls + '" title="' + tip + '">' + (isInv ? '<span class="hist-inv-mark">逆</span>' : '') + '</span>';
      }
      el.shellHistory.innerHTML = h;
    }

    if (el.intelInvertNote) {
      el.intelInvertNote.className = hasInverted ? 'intel-invert-note' : 'intel-invert-note hidden';
    }
    if (el.intelRibbon) {
      el.intelRibbon.title = hasInverted
        ? '紫框「逆」表示该发曾被逆转魔方翻转，核算初装余弹时请按反转前原属性扣减'
        : '本轮明牌装弹总数与已出弹壳记录';
    }

    if (state.playerKnownShell === 'live') {
      el.knownPill.textContent = '膛内明牌：猩红实弹';
      el.knownPill.className = 'known-pill known-live';
    } else if (state.playerKnownShell === 'blank') {
      el.knownPill.textContent = '膛内明牌：冰蓝空弹';
      el.knownPill.className = 'known-pill known-blank';
    } else {
      el.knownPill.className = 'known-pill hidden';
    }
  }

  function updateAimButtons() {
    var canAct = (state.screen === 'playing' && state.phase === 'player_turn' && state.turn === 'player');
    el.btnAimDealer.disabled = !canAct;
    el.btnAimSelf.disabled = !canAct;

    var dealerArmed = canAct && state.armedTarget === 'dealer';
    var selfArmed = canAct && state.armedTarget === 'player';

    el.btnAimDealer.className = 'aim-btn aim-dealer' + (dealerArmed ? ' armed' : '');
    el.btnAimSelf.className = 'aim-btn aim-self' + (selfArmed ? ' armed' : '');

    var desktop = isDesktopPointer();
    var dmgText = state.dealerDeadwired ? '实弹 一击必杀' : (state.sawedOff ? '实弹 -2血重击' : '实弹 -1血');
    var wagerDealerHint = state.wagerActive ? ' · 黑契赢2.5倍+道具' : ' · 交出回合';
    var wagerSelfHint = state.wagerActive ? '空弹连动 · 黑契赢2.5倍+道具' : '空弹连动 · 保留回合';
    el.labelAimDealer.textContent = dealerArmed ? '确认 · 向庄家开火' : '瞄准庄家';
    el.subAimDealer.textContent = dealerArmed
      ? (desktop ? ('再点或 Space 扣扳机 (' + dmgText + ')') : ('再次点击扣动扳机 (' + dmgText + ')'))
      : (dmgText + wagerDealerHint);

    el.labelAimSelf.textContent = selfArmed ? '确认 · 向自己开火' : '瞄准自己';
    el.subAimSelf.textContent = selfArmed
      ? (desktop ? '再点或 Space 赌空弹连动' : '再次点击赌空弹连动')
      : wagerSelfHint;
  }

  function renderStatusTag(node, isDeadwired, isChained) {
    if (isChained) {
      node.textContent = '⛓ 已锁链';
      node.className = 'status-tag chain-tag';
    } else {
      node.textContent = '';
      node.className = 'status-tag hidden';
    }
  }

  function updateStatusTags() {
    renderStatusTag(el.dealerStatusTag, state.dealerDeadwired, state.dealerChained);
    renderStatusTag(el.playerStatusTag, state.playerDeadwired, state.playerChained);

    el.sawBadge.className = state.sawedOff ? 'saw-badge' : 'saw-badge hidden';

    if (el.btnWager) {
      var showWager = (state.screen === 'playing' && (state.phase === 'player_turn' || (state.phase === 'firing' && state.wagerActive)));
      if (!showWager) {
        el.btnWager.className = 'wager-btn hidden';
        el.btnWager.disabled = true;
      } else if (state.wagerActive) {
        el.btnWager.className = 'wager-btn is-active';
        el.btnWager.disabled = (state.phase !== 'player_turn');
        el.btnWager.textContent = '黑契×2.5';
        el.btnWager.setAttribute('aria-pressed', 'true');
      } else {
        var elig = isBlindWagerEligible();
        el.btnWager.className = 'wager-btn' + (elig.ok ? '' : ' is-locked');
        el.btnWager.disabled = false;
        el.btnWager.textContent = '黑契加码';
        el.btnWager.setAttribute('aria-pressed', 'false');
      }
    }

    if (state.phase === 'loading') {
      el.turnPill.textContent = '明牌装弹';
      el.turnPill.className = 'turn-pill';
    } else if (state.turn === 'dealer') {
      el.turnPill.textContent = '庄家回合';
      el.turnPill.className = 'turn-pill dealer-active';
    } else {
      el.turnPill.textContent = '你的回合';
      el.turnPill.className = 'turn-pill';
    }
  }

  function syncHud() {
    var cfg = getActConfig();
    el.actBadge.textContent = cfg.name;
    syncChipsTarget();
    renderHpBar(el.dealerHp, state.dealerHp, state.maxHp, state.deadwireThreshold, state.dealerDeadwired);
    renderHpBar(el.playerHp, state.playerHp, state.maxHp, state.deadwireThreshold, state.playerDeadwired);
    renderDealerItems();
    renderPlayerItems();
    renderIntelRibbon();
    updateStatusTags();
    updateAimButtons();
    updateAudioTension();
    if (state.toastTimer > 0) {
      positionToastBanner();
    }
  }

  function syncSettingsUi() {
    Audio.setMuted(save.muted);
    el.btnMuteQuick.innerHTML = save.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;

    el.toggleMute.textContent = save.muted ? '关闭' : '开启';
    el.toggleMute.className = 'toggle-btn' + (save.muted ? '' : ' is-on');
    el.toggleMute.setAttribute('aria-pressed', save.muted ? 'false' : 'true');

    el.toggleFlash.textContent = save.reducedFlash ? '开启' : '关闭';
    el.toggleFlash.className = 'toggle-btn' + (save.reducedFlash ? ' is-on' : '');
    el.toggleFlash.setAttribute('aria-pressed', save.reducedFlash ? 'true' : 'false');

    el.toggleShake.textContent = save.reducedShake ? '开启' : '关闭';
    el.toggleShake.className = 'toggle-btn' + (save.reducedShake ? ' is-on' : '');
    el.toggleShake.setAttribute('aria-pressed', save.reducedShake ? 'true' : 'false');
    if (save.reducedShake) {
      vis.trauma = 0;
    }
    if (document.body) {
      var bodyCls = document.body.className.replace(/\s*reduce-motion/g, '');
      if (save.reducedShake) {
        bodyCls = bodyCls ? (bodyCls + ' reduce-motion') : 'reduce-motion';
      }
      document.body.className = bodyCls;
    }
  }

  function syncTitleUi() {
    el.statEndings.textContent = countEndingsUnlocked() + '/3';
    el.statBestChips.textContent = formatNumber(save.bestChips);
    if (save.endlessUnlocked) {
      el.btnStartEndless.className = 'secondary-btn';
      el.endlessBtnLabel.textContent = save.bestEndlessRound > 0
        ? ('无尽倍投 (最高第' + save.bestEndlessRound + '轮)')
        : '无尽倍投死斗';
    } else {
      el.btnStartEndless.className = 'secondary-btn locked-btn';
      el.endlessBtnLabel.textContent = '无尽倍投 (通关解锁)';
    }
  }

  function syncSafeFooterVisibility() {
    if (!el.safeFooter) {
      return;
    }
    var showFooter = (state.screen === 'playing' && !state.paused && !state.archiveOpen);
    el.safeFooter.className = 'safe-footer' + (showFooter ? '' : ' hidden');
  }

  function setVisibleScreen(name) {
    state.screen = name;
    var playing = (name === 'playing');
    el.hudTop.className = 'hud-top' + (playing ? '' : ' hidden');
    el.hudMid.className = 'hud-mid' + (playing ? '' : ' hidden');
    el.controlDeck.className = 'control-deck' + (playing ? '' : ' hidden');

    el.screenTitle.className = 'overlay-screen title-screen' + (name === 'title' ? '' : ' hidden');
    el.screenPrologue.className = 'overlay-screen modal-backdrop' + (name === 'prologue' ? '' : ' hidden');
    el.modalActClear.className = 'overlay-screen modal-backdrop' + (name === 'act_clear' ? '' : ' hidden');
    el.modalFinalChoice.className = 'overlay-screen modal-backdrop' + (name === 'final_choice' ? '' : ' hidden');
    el.modalEndlessChoice.className = 'overlay-screen modal-backdrop' + (name === 'endless_choice' ? '' : ' hidden');
    el.modalEnding.className = 'overlay-screen modal-backdrop' + (name === 'ending' ? '' : ' hidden');

    if (!playing) {
      el.act1Tip.className = 'act1-tip hidden';
      Audio.stopHeartbeatLoop();
    }
    updateAudioTension();
    syncSafeFooterVisibility();
  }

  /* ==================== Archive Modal ==================== */
  function renderArchiveContent() {
    var html = '';
    if (state.archiveTab === 'endings') {
      for (var i = 0; i < Data.ENDING_ORDER.length; i++) {
        var eid = Data.ENDING_ORDER[i];
        var end = Data.ENDINGS[eid];
        var unlocked = !!save.endings[eid];
        html += '<div class="archive-item-card">';
        html += '<div class="archive-card-body">';
        html += '<div class="archive-card-title">';
        html += '<span>' + end.index + ' · ' + (unlocked ? end.title : '《未解封结局》') + '</span>';
        html += '<span class="unlock-pill' + (unlocked ? '' : ' locked') + '">' + (unlocked ? '已达成' : '未解锁') + '</span>';
        html += '</div>';
        html += '<div class="archive-card-desc">' + (unlocked ? end.lines.join(' ') : getEndingHint(eid)) + '</div>';
        html += '</div></div>';
      }
      html += '<div class="archive-item-card"><div class="archive-card-body">';
      html += '<div class="archive-card-title"><span>无尽倍投死斗纪录</span><span class="unlock-pill' + (save.endlessUnlocked ? '' : ' locked') + '">' + (save.endlessUnlocked ? '已开放' : '通关解锁') + '</span></div>';
      html += '<div class="archive-card-desc">最高连胜轮次：第 ' + save.bestEndlessRound + ' 轮 · 最高提现奖池：' + formatNumber(save.bestEndlessChips) + ' 筹码 · 累计签约局数：' + save.totalRuns + '</div>';
      html += '</div></div>';
    } else {
      for (var j = 0; j < Data.ITEM_ORDER.length; j++) {
        var iid = Data.ITEM_ORDER[j];
        var item = Data.ITEMS[iid];
        html += '<div class="archive-item-card">';
        html += '<div class="archive-item-icon" style="color:' + item.color + '">' + item.svg + '</div>';
        html += '<div class="archive-card-body">';
        html += '<div class="archive-card-title"><span>' + item.name + '</span><span style="font-size:10px;color:' + item.color + '">' + item.miniHint + '</span></div>';
        html += '<div class="archive-card-desc">' + item.desc + '</div>';
        html += '</div></div>';
      }
    }
    el.archiveContent.innerHTML = html;
  }

  function getEndingHint(eid) {
    if (eid === 'safe_exit') {
      return '线索：连胜三幕后，选择提走黄铜金箱斩断血契。';
    }
    if (eid === 'brass_lord') {
      return '线索：连胜三幕后，押上双倍在终局「2实2空 · 1血断电」死斗中击败庄家。';
    }
    return '线索：在任意一幕铁桌对赌中脉搏归零。';
  }

  function openArchive() {
    Audio.unlock();
    Audio.playUiClick();
    state.archiveOpen = true;
    renderArchiveContent();
    el.modalArchive.className = 'overlay-screen modal-backdrop';
    syncSafeFooterVisibility();
  }

  function closeArchive() {
    Audio.playUiClick();
    state.archiveOpen = false;
    el.modalArchive.className = 'overlay-screen modal-backdrop hidden';
    syncSafeFooterVisibility();
  }

  function openPause() {
    Audio.unlock();
    Audio.playUiClick();
    state.paused = true;
    Audio.stopHeartbeatLoop();
    el.pauseIngameActions.className = 'modal-btn-row' + (state.screen === 'playing' ? '' : ' hidden');
    el.modalPause.className = 'overlay-screen modal-backdrop';
    syncSafeFooterVisibility();
  }

  function closePause() {
    Audio.playUiClick();
    state.paused = false;
    el.modalPause.className = 'overlay-screen modal-backdrop hidden';
    syncSafeFooterVisibility();
    if (state.screen === 'playing' && state.phase === 'player_turn' && state.armedTarget === 'player') {
      Audio.startHeartbeatLoop(getHeartbeatIntervalMs());
    }
  }

  /* ==================== Flow: Start / Acts / Reload ==================== */
  function startStoryPrologue() {
    Audio.unlock();
    Audio.playUiClick();
    clearTasks();
    var pHtml = '';
    for (var i = 0; i < Data.PROLOGUE.length; i++) {
      pHtml += '<p>' + Data.PROLOGUE[i] + '</p>';
    }
    el.prologueLines.innerHTML = pHtml;
    setVisibleScreen('prologue');
  }

  function startNewStoryRun() {
    Audio.unlock();
    Audio.playUiClick();
    clearTasks();
    save.totalRuns += 1;
    Data.saveProgress(save);

    state.endlessMode = false;
    state.endlessRound = 0;
    state.isFinalDuel = false;
    state.act = 1;
    state.chips = 0;
    state.selfBlankStreak = 0;
    snapChipsDisplay(0);
    state.runStats = { actsCleared: 0, selfBlanks: 0, itemsUsed: 0, shotsFired: 0, wagersWon: 0, wagersLost: 0 };
    state.act1FirstTurnTipShown = false;

    beginAct(1);
  }

  function startEndlessRun() {
    Audio.unlock();
    if (!save.endlessUnlocked) {
      Audio.playUiClick();
      showToast('通关三幕主线后解锁「无尽倍投死斗」', 'gold', 2100);
      return;
    }
    Audio.playUiClick();
    clearTasks();
    save.totalRuns += 1;
    Data.saveProgress(save);

    state.endlessMode = true;
    state.endlessRound = 1;
    state.isFinalDuel = false;
    state.act = 1;
    state.chips = 1500;
    state.selfBlankStreak = 0;
    snapChipsDisplay(1500);
    state.runStats = { actsCleared: 0, selfBlanks: 0, itemsUsed: 0, shotsFired: 0, wagersWon: 0, wagersLost: 0 };
    state.act1FirstTurnTipShown = true;

    beginAct(1);
  }

  function resetVisualTransientState(loadOffsetY, eyeMode) {
    clearFlyGhosts();
    resetHpBarTracking();
    vis.hitStop = 0;
    vis.trauma = 0;
    vis.flashAlpha = 0;
    vis.muzzleFlash = 0;
    vis.muzzleSawed = false;
    vis.goldHalo = 0;
    vis.selfTension = 0;
    vis.dealerFlinch = 0;
    vis.playerHitPulse = 0;
    vis.gunAngle = 0;
    vis.gunAngleVel = 0;
    vis.gunTargetAngle = 0;
    vis.gunRecoil = 0;
    vis.gunRecoilVel = 0;
    vis.gunLoadOffsetY = typeof loadOffsetY === 'number' ? loadOffsetY : 0;
    vis.hammerPull = 0;
    vis.hammerWindupActive = false;
    vis.hammerWindupTime = 0;
    vis.hammerSearSparked = false;
    vis.cylinderSpinVel = 0;
    vis.loadShells = [];
    vis.loadBannerAlpha = 0;
    vis.reloadGlint = 0;
    vis.casings = [];
    vis.particles = [];
    vis.floatingTexts = [];
    vis.itemFx = null;
    vis.eyeMode = eyeMode || 'idle';
  }

  function beginAct(actNum) {
    clearTasks();
    state.act = actNum;
    state.loadIndex = 0;
    state.selfBlankStreak = 0;
    state.reloadFastForward = false;
    var cfg = getActConfig();

    state.maxHp = cfg.hp;
    state.playerHp = cfg.hp;
    state.dealerHp = cfg.hp;
    state.deadwireThreshold = cfg.deadwireAt;
    state.playerDeadwired = false;
    state.dealerDeadwired = false;

    state.playerItems = [];
    state.dealerItems = [];
    state.newlyDealtPending = false;
    state.newlyDealtMap = {};
    state.chamber = [];
    state.history = [];
    state.playerKnownShell = null;
    state.dealerKnownShell = null;
    state.playerPeekedPublic = false;
    state.dealerTell = null;
    state.sawedOff = false;
    state.wagerActive = false;
    state.playerChained = false;
    state.dealerChained = false;
    state.playerChainImmune = false;
    state.dealerChainImmune = false;
    state.armedTarget = null;
    state.dealerAimTarget = null;
    state.turn = 'player';
    state.phase = 'loading';

    resetVisualTransientState(18, 'idle');

    setVisibleScreen('playing');
    el.itemDescBar.textContent = '明牌装弹准备中……';
    syncHud();
    if (cfg.openingLine) {
      dealerSpeak(cfg.openingLine, 2600);
    }
    schedule(function () {
      triggerReload('player');
    }, 520);
  }

  function startFinalDuel() {
    Audio.unlock();
    Audio.playUiClick();
    clearTasks();
    state.isFinalDuel = true;
    state.endlessMode = false;
    state.loadIndex = 0;
    state.selfBlankStreak = 0;
    state.reloadFastForward = false;

    state.maxHp = 1;
    state.playerHp = 1;
    state.dealerHp = 1;
    state.deadwireThreshold = 1;
    state.playerDeadwired = true;
    state.dealerDeadwired = true;

    state.playerItems = ['invert', 'eject'];
    if (state.chips >= 14000) {
      state.playerItems.push('chain');
    }
    state.newlyDealtPending = true;
    state.newlyDealtMap = {};
    for (var fi = 0; fi < state.playerItems.length; fi++) {
      state.newlyDealtMap[fi] = fi;
    }
    state.dealerItems = ['eject', 'invert'];
    state.chamber = [];
    state.history = [];
    state.playerKnownShell = null;
    state.dealerKnownShell = null;
    state.playerPeekedPublic = false;
    state.dealerTell = null;
    state.sawedOff = false;
    state.wagerActive = false;
    state.playerChained = false;
    state.dealerChained = false;
    state.playerChainImmune = false;
    state.dealerChainImmune = false;
    state.armedTarget = null;
    state.dealerAimTarget = null;
    state.turn = 'player';
    state.phase = 'loading';

    resetVisualTransientState(18, 'menace');

    setVisibleScreen('playing');
    el.itemDescBar.textContent = '终局明牌装弹 · 2实2空 · 1血断电死斗！';
    syncHud();
    dealerSpeak(Data.pickLine('finalDuel', 'final'), 2800);
    schedule(function () {
      triggerReload('player', true);
    }, 560);
  }

  /* ==================== Open-Load Shell Ritual ==================== */
  function generateShellCounts(cfg) {
    if (state.isFinalDuel) {
      return { live: 2, blank: 2 };
    }
    /* First load of Act 1 is always crisp 2 live + 2 blank so player grasps odds immediately */
    if (!state.endlessMode && state.act === 1 && state.loadIndex === 1) {
      return { live: 2, blank: 2 };
    }
    var total = cfg.minShells + Math.floor(Math.random() * (cfg.maxShells - cfg.minShells + 1));
    var minLive = total >= 5 ? 2 : 1;
    var maxLive = total - (total >= 5 ? 2 : 1);
    var live = minLive + Math.floor(Math.random() * (maxLive - minLive + 1));
    return { live: live, blank: total - live };
  }

  function dealItemsForLoad(cfg) {
    var count = cfg.itemsPerLoad;
    var pool = cfg.itemPool;
    var pAdded = 0;
    var dAdded = 0;
    var dealMap = {};

    for (var i = 0; i < count; i++) {
      if (state.playerItems.length < MAX_ITEMS) {
        var newIdx = state.playerItems.length;
        state.playerItems.push(pickBalancedItem(pool, state.playerItems));
        dealMap[newIdx] = pAdded;
        pAdded++;
      }
      if (state.dealerItems.length < MAX_ITEMS) {
        state.dealerItems.push(pickBalancedItem(pool, state.dealerItems));
        dAdded++;
      }
    }
    if (pAdded > 0) {
      state.newlyDealtPending = true;
      state.newlyDealtMap = dealMap;
    }
    return { pAdded: pAdded, dAdded: dAdded };
  }

  function pickBalancedItem(pool, currentItems) {
    /* Slight anti-duplicate preference so item tray feels tactically rich */
    for (var attempt = 0; attempt < 3; attempt++) {
      var pick = pool[Math.floor(Math.random() * pool.length)];
      var dupCount = 0;
      for (var k = 0; k < currentItems.length; k++) {
        if (currentItems[k] === pick) {
          dupCount++;
        }
      }
      if (dupCount < 2) {
        return pick;
      }
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function triggerReload(nextTurnActor, skipItemDeal, preserveSaw) {
    state.phase = 'loading';
    state.armedTarget = null;
    state.dealerAimTarget = null;
    if (!preserveSaw) {
      state.sawedOff = false;
    }
    state.playerKnownShell = null;
    state.dealerKnownShell = null;
    state.playerPeekedPublic = false;
    state.dealerTell = null;
    state.wagerActive = false;
    state.currentShellFlips = 0;
    state.history = [];
    state.loadIndex += 1;
    state.reloadFastForward = false;
    vis.reloadGlint = 0;
    vis.gunTargetAngle = 0;
    vis.gunLoadOffsetY = 18;
    Audio.stopHeartbeatLoop();

    var cfg = getActConfig();
    if (!skipItemDeal) {
      var dealt = dealItemsForLoad(cfg);
      if (dealt.pAdded > 0) {
        el.itemDescBar.textContent = '本轮补给 +' + dealt.pAdded + ' 件桌面道具 · 点按即可施放';
      } else {
        el.itemDescBar.textContent = '道具铁槽已满 (6/6) · 善用道具改写概率';
      }
    } else if (state.isFinalDuel) {
      el.itemDescBar.textContent = '终局明牌装弹 · 2实2空 · 1血断电死斗！';
    }

    var counts = generateShellCounts(cfg);
    state.initialLive = counts.live;
    state.initialBlank = counts.blank;
    state.beliefLive = counts.live;
    state.beliefBlank = counts.blank;

    /* Build ordered open display list (live first, then blank) and shuffled true chamber */
    var openDisplay = [];
    var chamberArr = [];
    for (var a = 0; a < counts.live; a++) {
      openDisplay.push('live');
      chamberArr.push('live');
    }
    for (var b = 0; b < counts.blank; b++) {
      openDisplay.push('blank');
      chamberArr.push('blank');
    }
    shuffleArray(chamberArr);
    state.chamber = chamberArr;

    syncHud();

    /* Arrange shells neatly inside top of iron table box for open-load ritual */
    var bounds = getTableBounds();
    var loadOffset = bounds.boxH < 140 ? 22 : 18;
    vis.gunLoadOffsetY = loadOffset;
    var gunY = bounds.centerY + loadOffset;
    var total = openDisplay.length;
    var spacing = Math.min(40, (bounds.boxW - 44) / Math.max(1, total));
    var startX = bounds.centerX - ((total - 1) * spacing) * 0.5;
    var lineY = bounds.boxY + (bounds.boxH < 140 ? 46 : 58);

    vis.loadShells = [];
    for (var s = 0; s < total; s++) {
      vis.loadShells.push({
        type: openDisplay[s],
        mode: 'lineup',
        x: startX + s * spacing,
        y: lineY,
        sx: startX + s * spacing,
        sy: lineY,
        cx: bounds.centerX + (s - (total - 1) * 0.5) * 16,
        cy: bounds.boxY + 28,
        tx: bounds.centerX,
        ty: gunY,
        progress: 0,
        rot: 0
      });
    }
    vis.loadBannerText = '本轮装弹：' + counts.live + '实 · ' + counts.blank + '空';
    vis.loadBannerAlpha = 1;

    if (state.loadIndex > 1) {
      dealerSpeak(Data.pickLine('load', getDealerActTier()), 2000);
    }

    /* Hold open-load display briefly; brisk pacing from load 2+ (~1.75s total), tap table to speed up */
    var isBrisk = (state.loadIndex >= 2);
    var holdMs = isBrisk ? 620 : 950;
    var stepMs = isBrisk ? 115 : 145;
    var spinTail = isBrisk ? 480 : 700;
    for (var idx = 0; idx < total; idx++) {
      (function (shellIdx) {
        schedule(function () {
          var sh = vis.loadShells[shellIdx];
          if (!sh) {
            return;
          }
          sh.mode = 'flying';
          sh.progress = 0;
          Audio.playShellLoad(sh.type === 'live', shellIdx);
        }, holdMs + shellIdx * stepMs);
      })(idx);
    }

    var afterFlyMs = holdMs + total * stepMs + (isBrisk ? 170 : 240);
    schedule(function () {
      vis.loadShells = [];
      vis.loadBannerAlpha = 0;
      vis.cylinderSpinVel = 24;
      var spinScale = state.reloadFastForward ? (isBrisk ? 0.28 : 0.38) : (isBrisk ? 0.72 : 1.0);
      Audio.playCylinderSpin(spinScale);
    }, afterFlyMs);

    schedule(function () {
      state.reloadFastForward = false;
      beginTurn(nextTurnActor || 'player');
    }, afterFlyMs + spinTail);
  }

  /* ==================== Turn Management ==================== */
  function beginTurn(actor) {
    if (state.screen !== 'playing') {
      return;
    }
    if (state.chamber.length === 0) {
      triggerReload(actor);
      return;
    }

    state.turn = actor;
    state.armedTarget = null;
    state.dealerAimTarget = null;
    vis.gunTargetAngle = 0;
    Audio.stopHeartbeatLoop();

    if (actor === 'player') {
      state.phase = 'player_turn';
      state.wagerActive = false;
      vis.eyeMode = 'idle';
      el.itemDescBar.textContent = '点按道具改命、按 E 押「黑契加码」，或选目标开火';
      if (!state.endlessMode && state.act === 1 && !state.act1FirstTurnTipShown) {
        state.act1FirstTurnTipShown = true;
        el.act1Tip.className = 'act1-tip';
      }
      syncHud();
    } else {
      state.phase = 'dealer_turn';
      state.dealerSubActions = 0;
      state.selfBlankStreak = 0;
      vis.eyeMode = 'think';
      el.itemDescBar.textContent = '机械庄家正在推演概率……';
      el.act1Tip.className = 'act1-tip hidden';
      Audio.playDealerThink();
      if (state.speechTimer < 0.75) {
        dealerSpeak(Data.pickLine('think', getDealerActTier()), 1500);
      }
      syncHud();
      schedule(function () {
        runDealerStep();
      }, 460);
    }
  }

  /* ==================== Player Aim & Confirm ==================== */
  function selectPlayerTarget(target) {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return;
    }
    Audio.unlock();
    el.act1Tip.className = 'act1-tip hidden';

    if (state.armedTarget === target) {
      /* Second tap on same target -> pull trigger! */
      confirmPlayerFire();
      return;
    }

    state.armedTarget = target;
    vis.gunTargetAngle = target === 'dealer' ? (-Math.PI / 2) : (Math.PI / 2);
    Audio.playAimRotate(target === 'player');
    if (target === 'player') {
      Audio.startHeartbeatLoop(getHeartbeatIntervalMs());
      el.itemDescBar.textContent = '枪口正对着你——若为空弹，直接保留回合连动！';
    } else {
      Audio.stopHeartbeatLoop();
      var desktop = isDesktopPointer();
      el.itemDescBar.textContent = state.sawedOff
        ? (desktop ? '锯管已就绪！再次点击或按 Space 轰出 2 点重击！' : '锯管已就绪！再次点击扣动扳机轰出 2 点重击！')
        : (desktop ? '已瞄准庄家——再次点击或按 Space 扣动扳机' : '已瞄准庄家——再次点击扣动扳机');
    }
    updateAimButtons();
  }

  function confirmPlayerFire() {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return;
    }
    if (!state.armedTarget) {
      showToast('请先选择「瞄准庄家」或「瞄准自己」', '', 1200);
      return;
    }
    executeShot('player', state.armedTarget);
  }

  /* ==================== Item Execution (Shared by Player & Dealer) ==================== */
  function usePlayerItem(slotIndex) {
    if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
      return;
    }
    Audio.unlock();
    var id = state.playerItems[slotIndex];
    if (!id) {
      return;
    }
    var check = canUsePlayerItem(id);
    if (!check.ok) {
      if (check.deadwireFail) {
        Audio.playItemSerum(true);
        addTrauma(0.28);
        var pAnchor = getFighterAnchor('player');
        spawnSparks(pAnchor.x, pAnchor.y, 18, '#ff4852', 175, 'fg');
        showToast(check.reason, 'danger', 1700);
      } else {
        Audio.playUiClick();
        showToast(check.reason, '', 1650);
      }
      return;
    }

    el.act1Tip.className = 'act1-tip hidden';
    if (el.playerItems && el.stage) {
      var slotBtn = el.playerItems.querySelector('[data-slot="' + slotIndex + '"]');
      if (slotBtn) {
        var stRect = el.stage.getBoundingClientRect();
        var btnRect = slotBtn.getBoundingClientRect();
        if (btnRect.width > 0 && stRect.width > 0) {
          spawnItemFlyGhost(
            'player',
            id,
            btnRect.left - stRect.left + btnRect.width * 0.5,
            btnRect.top - stRect.top + btnRect.height * 0.5
          );
        }
      }
    }
    state.playerItems.splice(slotIndex, 1);
    state.runStats.itemsUsed += 1;
    applyItemEffect('player', id);
  }

  function applyItemEffect(actor, id) {
    var center = getGunCenter();
    var isPlayer = (actor === 'player');
    var itemDef = Data.ITEMS[id];
    var tier = getDealerActTier();

    if (id === 'prism') {
      Audio.playItemPrism();
      var peekShell = state.chamber[0];
      if (isPlayer) {
        state.playerKnownShell = peekShell;
        state.playerPeekedPublic = true;
        var wagerRevoked = false;
        if (state.wagerActive) {
          state.wagerActive = false;
          wagerRevoked = true;
        }
        vis.itemFx = { type: 'prism', actor: 'player', timer: 0, duration: 1.05, shell: peekShell };
        showToast(
          (peekShell === 'live' ? '透视棱镜：当前膛内为【猩红实弹】！' : '透视棱镜：当前膛内为【冰蓝空弹】！') +
            (wagerRevoked ? '（明牌已破，黑契加码自动撤回）' : ''),
          peekShell === 'live' ? 'danger' : 'ice',
          2000
        );
      } else {
        state.dealerKnownShell = peekShell;
        state.dealerTell = peekShell === 'live' ? 'live_tell' : 'blank_tell';
        vis.eyeMode = peekShell === 'live' ? 'tell_live' : 'tell_blank';
        vis.itemFx = { type: 'prism', actor: 'dealer', timer: 0, duration: 0.95, shell: null };
        dealerSpeak(Data.pickLine(peekShell === 'live' ? 'prismLive' : 'prismBlank', tier), 2100);
        showToast('庄家掀开了透视棱镜……注意它面具双灯的微光变化', 'gold', 1550);
      }
      syncHud();
      return;
    }

    if (id === 'chain') {
      Audio.playItemChain();
      addTrauma(0.24);
      if (isPlayer) {
        state.dealerChained = true;
        var dChainAnchor = getFighterAnchor('dealer');
        spawnSparks(dChainAnchor.x, dChainAnchor.y, 18, '#f2c66d', 155, 'fg');
        vis.itemFx = { type: 'chain', actor: 'player', timer: 0, duration: 0.85 };
        showToast('黄铜锁链：已禁锢庄家下一回合！', 'gold', 1650);
      } else {
        state.playerChained = true;
        var pChainAnchor = getFighterAnchor('player');
        spawnSparks(pChainAnchor.x, pChainAnchor.y, 18, '#f2c66d', 155, 'fg');
        vis.itemFx = { type: 'chain', actor: 'dealer', timer: 0, duration: 0.85 };
        dealerSpeak(Data.pickLine('chain', tier), 1900);
        showToast('庄家扣上了黄铜锁链！', 'danger', 1500);
      }
      syncHud();
      return;
    }

    if (id === 'saw') {
      Audio.playItemSaw();
      state.sawedOff = true;
      triggerHitStop(0.045);
      addTrauma(0.32);
      var sawScale = getGunScale();
      var cutDist = 60 * sawScale;
      var cutX = center.x + Math.cos(vis.gunAngle) * cutDist;
      var cutY = center.y + Math.sin(vis.gunAngle) * cutDist;
      spawnSparks(cutX, cutY, 22, '#ff9a3d', 220);
      spawnSeveredBarrelPiece(
        center.x + Math.cos(vis.gunAngle) * (76 * sawScale),
        center.y + Math.sin(vis.gunAngle) * (76 * sawScale),
        vis.gunAngle,
        sawScale
      );
      vis.itemFx = { type: 'saw', actor: actor, timer: 0, duration: 0.72 };
      if (isPlayer) {
        showToast('短管锯齿：本发实弹伤害翻倍 (2 点)！', 'danger', 1700);
      } else {
        vis.eyeMode = 'menace';
        dealerSpeak(Data.pickLine('saw', tier), 1900);
        showToast('庄家锯短了枪管 (本发伤害 ×2)！', 'danger', 1550);
      }
      syncHud();
      return;
    }

    if (id === 'eject') {
      Audio.playItemEject();
      vis.cylinderSpinVel = 10;
      vis.gunRecoilVel = 62;
      if (isPlayer) {
        state.armedTarget = null;
        vis.gunTargetAngle = 0;
        Audio.stopHeartbeatLoop();
        el.itemDescBar.textContent = '膛内已变 · 请重新选择瞄准目标';
      } else {
        state.armedTarget = null;
        vis.gunTargetAngle = 0;
        Audio.stopHeartbeatLoop();
      }
      var ejected = state.chamber.shift();
      var wasInverted = (state.currentShellFlips % 2) === 1;
      var origType = wasInverted ? (ejected === 'live' ? 'blank' : 'live') : ejected;
      if (origType === 'live') {
        state.beliefLive = Math.max(0, state.beliefLive - 1);
      } else {
        state.beliefBlank = Math.max(0, state.beliefBlank - 1);
      }
      state.currentShellFlips = 0;
      state.history.push({ type: ejected, inverted: wasInverted });
      state.playerKnownShell = null;
      state.dealerKnownShell = null;
      state.playerPeekedPublic = false;
      state.dealerTell = null;
      if (state.wagerActive && (state.chamber.length < 2 || state.beliefLive <= 0 || state.beliefBlank <= 0)) {
        state.wagerActive = false;
      }

      spawnEjectedCasing(center.x, center.y, ejected, false);
      vis.itemFx = { type: 'eject', actor: actor, timer: 0, duration: 0.7, shell: ejected };

      var ejName = ejected === 'live' ? '猩红实弹' : '冰蓝空弹';
      if (isPlayer) {
        showToast('拉栓退弹：弹出一发【' + ejName + '】！', ejected === 'live' ? 'danger' : 'ice', 1650);
      } else {
        dealerSpeak(Data.pickLine('eject', tier), 1800);
        showToast('庄家拉栓退出一发【' + ejName + '】！', ejected === 'live' ? 'danger' : 'ice', 1550);
      }
      syncHud();

      /* Handle chamber emptied by eject (preserve sawedOff if active!) */
      if (state.chamber.length === 0) {
        var preserveSaw = !!state.sawedOff;
        state.phase = 'transition';
        syncHud();
        schedule(function () {
          if (preserveSaw) {
            showToast('空仓重装 · 短管锯齿已保留至下一发！', 'gold', 1750);
          } else {
            showToast('弹仓已空，重新明牌装弹！', 'gold', 1300);
          }
          triggerReload(actor, false, preserveSaw);
        }, 720);
      }
      return;
    }

    if (id === 'serum') {
      Audio.playItemSerum(false);
      if (isPlayer) {
        state.playerHp = Math.min(state.maxHp, state.playerHp + 1);
        spawnSerumMist(true);
        var pSerumAnchor = getFighterAnchor('player');
        spawnFloatText('+1 脉搏', pSerumAnchor.x, pSerumAnchor.y - 10, '#66eda7', 18);
        showToast('薄荷强心针：恢复 1 点生命值！', 'ice', 1500);
      } else {
        state.dealerHp = Math.min(state.maxHp, state.dealerHp + 1);
        spawnSerumMist(false);
        var dSerumAnchor = getFighterAnchor('dealer');
        spawnFloatText('+1 血', dSerumAnchor.x, dSerumAnchor.y - 4, '#66eda7', 18);
        dealerSpeak(Data.pickLine('serum', tier), 1800);
        showToast('庄家注射了薄荷强心针 (+1 血)', 'gold', 1400);
      }
      vis.itemFx = { type: 'serum', actor: actor, timer: 0, duration: 0.75 };
      syncHud();
      return;
    }

    if (id === 'invert') {
      Audio.playItemInvert();
      state.armedTarget = null;
      vis.gunTargetAngle = 0;
      Audio.stopHeartbeatLoop();
      if (isPlayer) {
        el.itemDescBar.textContent = '膛内属性已翻转 · 请重新选择瞄准目标';
      }
      var flipped = state.chamber[0] === 'live' ? 'blank' : 'live';
      state.chamber[0] = flipped;
      state.currentShellFlips += 1;

      if (isPlayer) {
        if (state.playerKnownShell !== null) {
          state.playerKnownShell = flipped;
          showToast(
            '逆转魔方：已翻转为【' + (flipped === 'live' ? '猩红实弹' : '冰蓝空弹') + '】！',
            flipped === 'live' ? 'danger' : 'ice',
            1800
          );
        } else {
          showToast('逆转魔方：已反转当前膛内子弹属性！', 'gold', 1650);
        }
      } else {
        if (state.dealerKnownShell !== null) {
          state.dealerKnownShell = flipped;
          state.dealerTell = flipped === 'live' ? 'live_tell' : 'blank_tell';
          vis.eyeMode = flipped === 'live' ? 'tell_live' : 'tell_blank';
        }
        dealerSpeak(Data.pickLine('invert', tier), 1900);
        showToast('庄家转动了逆转魔方，反转当前子弹！', 'gold', 1550);
      }
      spawnSparks(center.x, center.y, 18, '#c982ff', 155);
      vis.itemFx = { type: 'invert', actor: actor, timer: 0, duration: 0.8 };
      syncHud();
      return;
    }

    if (id === 'scramble') {
      Audio.playItemScramble();
      vis.cylinderSpinVel = 28;
      addTrauma(0.18);
      state.armedTarget = null;
      vis.gunTargetAngle = 0;
      Audio.stopHeartbeatLoop();
      shuffleArray(state.chamber);
      state.currentShellFlips = 0;
      state.playerKnownShell = null;
      state.dealerKnownShell = null;
      state.playerPeekedPublic = false;
      state.dealerTell = null;
      spawnSparks(center.x, center.y, 20, '#f2a949', 165);
      vis.itemFx = { type: 'scramble', actor: actor, timer: 0, duration: 0.85 };
      if (isPlayer) {
        state.chips += 80;
        el.itemDescBar.textContent = '暗膛已彻底重洗！可趁势押「黑契加码」盲赌！';
        spawnFloatText('+80 筹码 · 重洗', center.x, center.y - 24, '#ffd978', 18);
        showToast('乱序拨轮：剩余弹仓已重洗，抹除双方明牌 (+80筹码)！', 'gold', 1850);
      } else {
        vis.eyeMode = 'think';
        dealerSpeak(Data.pickLine('scramble', tier), 2000);
        showToast('庄家拨动乱序棘轮，剩余弹仓已彻底重洗！', 'danger', 1650);
      }
      syncHud();
      return;
    }

    if (id === 'siphon') {
      Audio.playItemSiphon();
      addTrauma(0.22);
      var oppArr = isPlayer ? state.dealerItems : state.playerItems;
      var myArr = isPlayer ? state.playerItems : state.dealerItems;
      var stealIdx = pickSiphonTargetIndex(oppArr, actor);
      if (stealIdx !== -1 && myArr.length < MAX_ITEMS) {
        var stolenId = oppArr.splice(stealIdx, 1)[0];
        var stolenDef = Data.ITEMS[stolenId];
        var newSlotIdx = myArr.length;
        myArr.push(stolenId);
        if (isPlayer) {
          state.newlyDealtPending = true;
          state.newlyDealtMap = {};
          state.newlyDealtMap[newSlotIdx] = 0;
          var dStolenAnchor = getFighterAnchor('dealer');
          spawnSparks(dStolenAnchor.x, dStolenAnchor.y, 18, '#ff9c78', 165, 'fg');
          spawnFloatText('夺得 ' + stolenDef.shortName + '！', center.x, center.y - 22, '#ffae8c', 20);
          el.itemDescBar.textContent = '已从庄家托盘夺得【' + stolenDef.name + '】！';
          showToast('黄铜窃械钩：成功夺取庄家的【' + stolenDef.name + '】！', 'gold', 1850);
        } else {
          var pStolenAnchor = getFighterAnchor('player');
          spawnSparks(pStolenAnchor.x, pStolenAnchor.y, 18, '#ff6870', 165, 'fg');
          spawnFloatText('被窃 ' + stolenDef.shortName, center.x, center.y - 22, '#ff7d84', 20);
          vis.eyeMode = 'menace';
          dealerSpeak(Data.pickLine('siphon', tier), 2000);
          showToast('庄家甩出窃械钩，夺走了你的【' + stolenDef.name + '】！', 'danger', 1750);
        }
        vis.itemFx = { type: 'siphon', actor: actor, timer: 0, duration: 0.85, stolenId: stolenId };
      }
      syncHud();
      return;
    }

    if (itemDef) {
      syncHud();
    }
  }

  /* ==================== Trigger Windup (180ms) & Shot Resolution ==================== */
  function executeShot(shooter, target) {
    if (state.chamber.length === 0) {
      triggerReload(shooter);
      return;
    }
    state.phase = 'firing';
    state.armedTarget = null;
    state.runStats.shotsFired += 1;
    Audio.stopHeartbeatLoop();

    vis.gunTargetAngle = target === 'dealer' ? (-Math.PI / 2) : (Math.PI / 2);
    vis.hammerPull = 0;
    vis.hammerWindupActive = true;
    vis.hammerWindupTime = 0;
    vis.hammerWindupDur = 0.18;
    vis.hammerSearSparked = false;
    Audio.playTriggerWindup();
    syncHud();

    /* 180ms tactile trigger suspense anticipation */
    schedule(function () {
      resolveShotImpact(shooter, target);
    }, 180);
  }

  function resolveShotImpact(shooter, target) {
    var shell = state.chamber.shift();
    var wasInverted = (state.currentShellFlips % 2) === 1;
    var origType = wasInverted ? (shell === 'live' ? 'blank' : 'live') : shell;
    if (origType === 'live') {
      state.beliefLive = Math.max(0, state.beliefLive - 1);
    } else {
      state.beliefBlank = Math.max(0, state.beliefBlank - 1);
    }
    state.currentShellFlips = 0;
    state.history.push({ type: shell, inverted: wasInverted });
    state.playerKnownShell = null;
    state.dealerKnownShell = null;
    state.playerPeekedPublic = false;
    state.dealerTell = null;
    state.dealerAimTarget = null;

    var usedSaw = state.sawedOff;
    state.sawedOff = false;
    var usedWager = (shooter === 'player' && state.wagerActive);
    state.wagerActive = false;
    vis.hammerWindupActive = false;
    vis.hammerWindupTime = 0;
    vis.hammerPull = 0;
    vis.hammerSearSparked = false;
    /* Mechanical cylinder ratchet advance on every trigger pull */
    vis.cylinderSpinVel = 8.5;

    var tier = getDealerActTier();
    var bounds = getTableBounds();
    var gunScale = getGunScale(bounds);
    var center = getGunCenter();
    var muzzleAngle = target === 'dealer' ? (-Math.PI / 2) : (Math.PI / 2);
    /* Lock barrel cleanly to target angle on detonation before applying angular recoil kick */
    vis.gunTargetAngle = muzzleAngle;
    vis.gunAngle = vis.gunTargetAngle;
    vis.gunAngleVel = 0;
    var muzzleDist = (usedSaw ? 62 : 90) * gunScale;
    var muzzleX = center.x + Math.cos(muzzleAngle) * muzzleDist;
    var muzzleY = center.y + Math.sin(muzzleAngle) * muzzleDist;

    if (shell === 'live') {
      /* === LIVE SHELL EXPLOSION === */
      state.selfBlankStreak = 0;
      Audio.playLiveShot(usedSaw);
      triggerHitStop(usedSaw ? 0.14 : 0.11);
      vis.gunRecoil = usedSaw ? 16 : 10;
      vis.gunRecoilVel = usedSaw ? 235 : 160;
      vis.gunAngleVel += (Math.random() > 0.5 ? 1 : -1) * (usedSaw ? 4.5 : 2.9);
      vis.muzzleFlash = 0.09;
      vis.muzzleSawed = usedSaw;
      addTrauma(usedSaw ? 1.0 : 0.78);
      triggerFlash(target === 'player' ? '#ff3b45' : '#fff0d8', usedSaw ? 0.88 : 0.72);
      spawnBlastVfx(muzzleX, muzzleY, muzzleAngle, usedSaw, center.x, center.y);

      var dmg = usedSaw ? 2 : 1;
      var deadwireJustTriggered = applyDamage(target, dmg);

      var tgtAnchor = getFighterAnchor(target);
      var hitLabel = usedSaw ? ('-' + dmg + ' 重击！') : ('-' + dmg);
      if ((target === 'dealer' && state.dealerHp === 0 && state.dealerDeadwired) ||
          (target === 'player' && state.playerHp === 0 && state.playerDeadwired)) {
        hitLabel = '电闸击穿！';
      }
      spawnFloatText(hitLabel, tgtAnchor.x, tgtAnchor.y, '#ff6870', usedSaw ? 26 : 22);

      var allowFinalLethalSpeak = !!state.isFinalDuel;
      if (target === 'dealer') {
        vis.dealerFlinch = 1;
        vis.eyeMode = 'hurt';
        if (shooter === 'player') {
          var baseHitChips = usedSaw ? 350 : 180;
          if (usedWager) {
            state.runStats.wagersWon += 1;
            var wagerGain = Math.round(baseHitChips * 2.5);
            state.chips += wagerGain;
            var bonusItem = grantBonusItem('player');
            if (!bonusItem) {
              state.chips += 200;
            }
            schedule(function () { Audio.playWagerOutcome(true); }, 120);
            spawnSparks(center.x, center.y, 24, '#ffd978', 190, 'fg');
            spawnFloatText(bonusItem ? ('黑契大胜 +' + wagerGain + ' +道具') : ('黑契大胜 +' + (wagerGain + 200)), center.x, center.y - 34, '#ffe184', 19);
            showToast(
              bonusItem
                ? ('黑契加码大胜！+' + wagerGain + ' 筹码，额外夺得【' + Data.ITEMS[bonusItem].name + '】！')
                : ('黑契加码大胜！+' + (wagerGain + 200) + ' 筹码（满槽折现 +200）！'),
              'gold',
              2200
            );
            if ((state.dealerHp > 0 || allowFinalLethalSpeak) && !deadwireJustTriggered) {
              dealerSpeak(Data.pickLine('wagerWin', tier), 2100);
            }
          } else {
            state.chips += baseHitChips;
            if ((state.dealerHp > 0 || allowFinalLethalSpeak) && !deadwireJustTriggered) {
              dealerSpeak(Data.pickLine('playerHitDealer', tier), allowFinalLethalSpeak ? 1500 : 1900);
            }
          }
        } else if ((state.dealerHp > 0 || allowFinalLethalSpeak) && !deadwireJustTriggered) {
          dealerSpeak(Data.pickLine('dealerSelfLive', tier), allowFinalLethalSpeak ? 1500 : 1900);
        }
      } else {
        vis.playerHitPulse = 1;
        if (usedWager) {
          state.runStats.wagersLost += 1;
          state.chips = Math.max(0, state.chips - 120);
          var dGiftLive = grantBonusItem('dealer');
          schedule(function () { Audio.playWagerOutcome(false); }, 140);
          spawnFloatText(dGiftLive ? '黑契反噬 · 庄家+道具' : '黑契反噬 -120', center.x, center.y - 34, '#ff6870', 18);
          showToast(
            dGiftLive
              ? ('黑契加码反噬！-120 筹码，庄家白赚【' + Data.ITEMS[dGiftLive].name + '】！')
              : '黑契加码反噬！-120 筹码！',
            'danger',
            2200
          );
        }
        if ((state.playerHp > 0 || allowFinalLethalSpeak) && !deadwireJustTriggered) {
          if (shooter === 'dealer') {
            dealerSpeak(Data.pickLine('dealerHitPlayer', tier), allowFinalLethalSpeak ? 1500 : 1900);
          } else {
            dealerSpeak(Data.pickLine(usedWager ? 'wagerLose' : 'playerSelfLive', tier), allowFinalLethalSpeak ? 1500 : 2000);
          }
        }
      }

      syncHud();

      /* Check KO */
      if (state.dealerHp <= 0 || state.playerHp <= 0) {
        state.phase = 'transition';
        var koDelayMs = state.isFinalDuel ? 1550 : 1050;
        schedule(function () {
          handleMatchEnd(state.dealerHp <= 0);
        }, koDelayMs);
        return;
      }

      /* Turn passes to opponent unless opponent is chained */
      var nextActor = computeNextTurnAfterPass(shooter);
      schedule(function () {
        finishShotTransition(nextActor);
      }, deadwireJustTriggered ? 1250 : 880);
    } else {
      /* === BLANK SHELL CLICK === */
      var isSelfShot = (shooter === target);
      if (isSelfShot && shooter === 'player') {
        state.selfBlankStreak += 1;
        Audio.playBlankShot(true, state.selfBlankStreak);
      } else if (isSelfShot) {
        state.selfBlankStreak = 0;
        Audio.playBlankShot(true, 1);
      } else {
        state.selfBlankStreak = 0;
        Audio.playBlankShot(false, 0);
      }
      vis.gunRecoilVel = 54;
      vis.gunAngleVel += (Math.random() > 0.5 ? 1 : -1) * 0.68;
      spawnBlankPuff(muzzleX, muzzleY, muzzleAngle);

      if (isSelfShot) {
        /* Bold self-aim blank -> retain turn! */
        vis.goldHalo = 1.0;
        if (shooter === 'player') {
          state.runStats.selfBlanks += 1;
          if (usedWager) {
            state.runStats.wagersWon += 1;
            var selfWagerChips = 375;
            state.chips += selfWagerChips;
            var selfBonusItem = grantBonusItem('player');
            if (!selfBonusItem) {
              state.chips += 200;
            }
            schedule(function () { Audio.playWagerOutcome(true); }, 100);
            spawnSparks(center.x, center.y, 24, '#ffd978', 190, 'fg');
            spawnFloatText(selfBonusItem ? '黑契连动！+道具' : '黑契连动！+575', center.x, center.y - 28, '#ffe184', 21);
            showToast(
              selfBonusItem
                ? ('空弹黑契大胜！保留回合 +375 筹码，夺得【' + Data.ITEMS[selfBonusItem].name + '】！')
                : '空弹黑契大胜！保留回合 +575 筹码（满槽折现）！',
              'gold',
              2200
            );
            dealerSpeak(Data.pickLine('wagerWin', tier), 2050);
          } else {
            state.chips += 150;
            spawnFloatText('孤注连动！', center.x, center.y - 24, '#ffd978', 22);
            showToast('空弹！孤注连动 · 保留你的行动权 (+150筹码)', 'gold', 1750);
            dealerSpeak(Data.pickLine('playerSelfBlank', tier), 1950);
          }
        } else {
          spawnFloatText('庄家连动', center.x, center.y - 24, '#f0b84b', 20);
          showToast('空弹！庄家指己连动，继续行动！', 'gold', 1500);
          dealerSpeak(Data.pickLine('dealerSelfBlank', tier), 1900);
        }
        syncHud();
        schedule(function () {
          finishShotTransition(shooter);
        }, 620);
      } else {
        /* Shot opponent with blank -> hand over turn */
        spawnFloatText('空响！', center.x, center.y - 16, '#8ae4fc', 20);
        if (shooter === 'player') {
          el.itemDescBar.textContent = usedSaw ? '空弹落空 · 锯管已复原，回合交予庄家' : '空弹落空 · 回合交予庄家';
          if (usedWager) {
            state.runStats.wagersLost += 1;
            state.chips = Math.max(0, state.chips - 120);
            var dGiftBlank = grantBonusItem('dealer');
            vis.eyeMode = 'menace';
            schedule(function () { Audio.playWagerOutcome(false); }, 110);
            var dMissAnchor = getFighterAnchor('dealer');
            spawnSparks(dMissAnchor.x, dMissAnchor.y, 18, '#ff5c66', 160, 'fg');
            spawnFloatText(dGiftBlank ? '黑契落空 · 庄家+道具' : '黑契落空 -120', center.x, center.y - 34, '#ff6870', 18);
            dealerSpeak(Data.pickLine('wagerLose', tier), 2100);
            showToast(
              dGiftBlank
                ? ('黑契加码落空！-120 筹码，庄家白赚【' + Data.ITEMS[dGiftBlank].name + '】！')
                : '黑契加码落空！-120 筹码，回合交予庄家',
              'danger',
              2150
            );
          } else {
            dealerSpeak(Data.pickLine('playerMissDealer', tier), 1850);
            showToast('空弹！击针空响，回合交予庄家', 'ice', 1450);
          }
        } else {
          el.itemDescBar.textContent = '庄家击针空响 · 准备迎接你的回合';
          dealerSpeak(Data.pickLine('dealerMissPlayer', tier), 1850);
          showToast('空弹！你逃过一劫，轮到你行动', 'ice', 1450);
        }
        syncHud();
        var next = computeNextTurnAfterPass(shooter);
        schedule(function () {
          finishShotTransition(next);
        }, 800);
      }
    }
  }

  function applyDamage(target, dmg) {
    var deadwireTriggeredNow = false;
    var center = getGunCenter();

    if (target === 'dealer') {
      if (state.dealerDeadwired) {
        state.dealerHp = 0;
      } else {
        state.dealerHp = Math.max(0, state.dealerHp - dmg);
        if (state.dealerHp > 0 && state.deadwireThreshold > 0 && state.dealerHp <= state.deadwireThreshold) {
          state.dealerDeadwired = true;
          deadwireTriggeredNow = true;
        }
      }
    } else {
      if (state.playerDeadwired) {
        state.playerHp = 0;
      } else {
        state.playerHp = Math.max(0, state.playerHp - dmg);
        if (state.playerHp > 0 && state.deadwireThreshold > 0 && state.playerHp <= state.deadwireThreshold) {
          state.playerDeadwired = true;
          deadwireTriggeredNow = true;
        }
      }
    }

    if (deadwireTriggeredNow) {
      /* Stagger +210ms after live shot boom so gunshot and deadwire relay arc both hit cleanly */
      schedule(function () {
        Audio.playDeadwireSnap();
      }, 210);
      addTrauma(0.58);
      triggerFlash('#ff2a36', 0.42);
      var dwAnchor = getFighterAnchor(target);
      spawnSparks(dwAnchor.x, dwAnchor.y, 28, '#ff4d56', 215, 'fg');
      dealerSpeak(Data.pickLine('deadwire', getDealerActTier()), 2600);
      showToast(
        (target === 'dealer' ? '庄家' : '你的') + '起搏器熔断！强心针失效 · 再中一发即死！',
        'danger',
        2300
      );
    }

    return deadwireTriggeredNow;
  }

  function computeNextTurnAfterPass(currentShooter) {
    if (currentShooter === 'player') {
      if (state.dealerChained) {
        state.dealerChained = false;
        state.dealerChainImmune = true;
        /* Stagger chain-skip SFX & toast +420ms off gunshot (and cleanly past +210ms Deadwire snap) */
        schedule(function () {
          if (state.screen !== 'playing') {
            return;
          }
          Audio.playItemChain();
          showToast('黄铜锁链生效！跳过庄家回合，继续由你行动！', 'gold', 1750);
          updateStatusTags();
        }, 420);
        return 'player';
      }
      state.dealerChainImmune = false;
      return 'dealer';
    } else {
      if (state.playerChained) {
        state.playerChained = false;
        state.playerChainImmune = true;
        schedule(function () {
          if (state.screen !== 'playing') {
            return;
          }
          Audio.playItemChain();
          showToast('你被锁链禁锢，跳过本回合！', 'danger', 1700);
          updateStatusTags();
        }, 420);
        return 'dealer';
      }
      state.playerChainImmune = false;
      return 'player';
    }
  }

  function finishShotTransition(nextActor) {
    if (state.screen !== 'playing') {
      return;
    }
    if (state.chamber.length === 0) {
      showToast('弹仓已空，开启新一轮明牌装弹！', 'gold', 1200);
      triggerReload(nextActor);
      return;
    }
    beginTurn(nextActor);
  }

  /* ==================== Honest Deductive Dealer Decision Engine ==================== */
  function findDealerItem(id) {
    for (var i = 0; i < state.dealerItems.length; i++) {
      if (state.dealerItems[i] === id) {
        return i;
      }
    }
    return -1;
  }

  function runDealerStep() {
    if (state.screen !== 'playing' || state.phase !== 'dealer_turn' || state.turn !== 'dealer') {
      return;
    }
    if (state.chamber.length === 0) {
      triggerReload('dealer');
      return;
    }

    var cfg = getActConfig();
    var remTotal = state.chamber.length;
    /* Beliefs track original shells. An odd flip swaps only the current shot's odds. */
    var flipped = cfg.intelLevel === 3 && state.currentShellFlips % 2 === 1;
    var remLive = Math.min(remTotal, Math.max(0, flipped ? state.beliefBlank : state.beliefLive));
    var remBlank = Math.min(remTotal, Math.max(0, flipped ? state.beliefLive : state.beliefBlank));

    /* Pure public deduction (ZERO peeking at hidden chamber!) */
    if (state.dealerKnownShell === null) {
      if (remLive === 0 && remTotal > 0) {
        state.dealerKnownShell = 'blank';
      } else if (remBlank === 0 && remTotal > 0) {
        state.dealerKnownShell = 'live';
      }
    }

    /* Try item decisions if sub-actions budget allows */
    if (state.dealerSubActions < 5) {
      var chosenSlot = chooseDealerItem(cfg.intelLevel, remTotal, remLive, remBlank);
      if (chosenSlot !== -1) {
        var usedId = state.dealerItems[chosenSlot];
        if (el.dealerItems && el.stage) {
          var chipNodes = el.dealerItems.querySelectorAll('.dealer-item-chip');
          var chipEl = chipNodes[chosenSlot];
          if (chipEl) {
            var stR = el.stage.getBoundingClientRect();
            var chR = chipEl.getBoundingClientRect();
            if (chR.width > 0 && stR.width > 0) {
              spawnItemFlyGhost(
                'dealer',
                usedId,
                chR.left - stR.left + chR.width * 0.5,
                chR.top - stR.top + chR.height * 0.5
              );
            }
          }
        }
        state.dealerItems.splice(chosenSlot, 1);
        state.dealerSubActions += 1;
        applyItemEffect('dealer', usedId);
        /* If eject emptied the chamber, applyItemEffect already scheduled reload */
        if (state.chamber.length === 0) {
          return;
        }
        schedule(function () {
          runDealerStep();
        }, 560);
        return;
      }
    }

    /* Choose firing target based solely on knownShell or public probability */
    var target = 'player';
    if (state.dealerKnownShell === 'live') {
      target = 'player';
    } else if (state.dealerKnownShell === 'blank') {
      target = 'dealer';
    } else if (cfg.intelLevel === 3) {
      target = shouldDealerAttack(remTotal, remLive, state.sawedOff ? 2 : 1) ? 'player' : 'dealer';
    } else {
      var pLive = remTotal > 0 ? (remLive / remTotal) : 0.5;
      if (pLive < 0.5) {
        target = 'dealer';
      } else {
        target = 'player';
      }
    }

    state.dealerAimTarget = target;
    vis.gunTargetAngle = target === 'dealer' ? (-Math.PI / 2) : (Math.PI / 2);
    vis.eyeMode = target === 'player' ? 'menace' : 'think';
    Audio.playAimRotate(target === 'player');
    if (target === 'player') {
      Audio.playHeartbeat();
    }
    dealerSpeak(Data.pickLine(target === 'player' ? 'aimPlayer' : 'aimSelf', getDealerActTier()), 1750);
    el.itemDescBar.textContent = target === 'player' ? '警告：机械庄家将枪口对准了你！' : '机械庄家将枪口缓缓转向了自己……';

    schedule(function () {
      executeShot('dealer', target);
    }, 680);
  }

  /* Unknown shell only. Value retaining the turn at one ordinary hit.
     A tie favors keeping the saw for a better shot. */
  function shouldDealerAttack(remTotal, remLive, damage) {
    if (state.playerChained || state.playerDeadwired || state.playerHp <= damage ||
        state.dealerDeadwired || state.dealerHp <= 1 || state.sawedOff) {
      return true;
    }
    var pLive = remLive / remTotal;
    var attackValue = pLive * damage;
    var selfValue = (remTotal - remLive) / remTotal - pLive;
    return attackValue > selfValue;
  }

  function chooseDealerItem(intelLevel, remTotal, remLive, remBlank) {
    var idx;

    /* Secure a guaranteed finish before spending healing or turn control. */
    if (intelLevel === 3 && state.dealerKnownShell !== null && state.playerHp <= 2) {
      var saw = findDealerItem('saw');
      var needsSaw = !state.playerDeadwired && state.playerHp > 1 && !state.sawedOff;
      if (!needsSaw || saw !== -1) {
        if (state.dealerKnownShell === 'live') {
          return needsSaw ? saw : -1;
        }
        return findDealerItem('invert');
      }
    }

    /* 1. Heal if wounded and not deadwired (proactively heal before falling into Deadwire!) */
    idx = findDealerItem('serum');
    if (idx !== -1 && !state.dealerDeadwired && state.dealerHp < state.maxHp) {
      if (state.dealerHp <= Math.max(2, state.deadwireThreshold + 1) || (intelLevel >= 2 && state.dealerItems.length >= 4)) {
        return idx;
      }
    }

    /* 1b. Steal high-value tool from player with Brass Siphon when tactical */
    idx = findDealerItem('siphon');
    if (idx !== -1 && state.playerItems.length > 0) {
      var playerHasHighValue = false;
      for (var pi = 0; pi < state.playerItems.length; pi++) {
        var pid = state.playerItems[pi];
        if (pid === 'saw' || pid === 'prism' || pid === 'chain' || pid === 'invert') {
          playerHasHighValue = true;
          break;
        }
      }
      if (playerHasHighValue || intelLevel >= 2 || state.dealerItems.length <= 2) {
        return idx;
      }
    }

    /* 1c. Scramble cylinder honestly if player publicly peeked with prism and dealer does NOT know shell */
    idx = findDealerItem('scramble');
    if (idx !== -1 && remTotal >= 2 && state.dealerKnownShell === null) {
      if (state.playerPeekedPublic || (intelLevel >= 3 && remLive < remBlank && state.dealerHp <= 2)) {
        return idx;
      }
    }

    /* 2. Use prism to gather intel if current shell unknown and >1 shell left */
    idx = findDealerItem('prism');
    if (idx !== -1 && state.dealerKnownShell === null && remTotal > 1) {
      return idx;
    }

    /* 3. Known LIVE shell combos */
    if (state.dealerKnownShell === 'live') {
      idx = findDealerItem('chain');
      if (idx !== -1 && intelLevel >= 2 && !state.playerChained && !state.playerChainImmune && remTotal > 1 && !state.playerDeadwired && state.playerHp > 1) {
        return idx;
      }
      idx = findDealerItem('saw');
      if (idx !== -1 && !state.sawedOff && (!state.playerDeadwired && state.playerHp > 1)) {
        return idx;
      }
      return -1;
    }

    /* 4. Known BLANK shell combos */
    if (state.dealerKnownShell === 'blank') {
      idx = findDealerItem('invert');
      if (idx !== -1) {
        var hasSaw = findDealerItem('saw') !== -1;
        var lethalNow = state.playerHp <= 1 || state.playerDeadwired || (hasSaw && state.playerHp <= 2);
        if (lethalNow || remLive === 0 || remTotal === 1 || (intelLevel >= 2 && hasSaw)) {
          return idx;
        }
      }
      /* Otherwise save items and boldly shoot self for a free chained turn! */
      return -1;
    }

    /* 5. Unknown shell probability tactics */
    var pLive = remTotal > 0 ? (remLive / remTotal) : 0.5;

    var chain = state.playerChained || state.playerChainImmune ? -1 : findDealerItem('chain');
    /* With one of each, chain covers both shots. Eject + invert guarantees a hit sooner. */
    var keepPair = intelLevel === 3 && remTotal === 2 && (state.playerChained || chain !== -1) &&
      findDealerItem('invert') === -1;
    idx = findDealerItem('eject');
    if (idx !== -1 && remTotal >= 2 && remLive === remBlank && !keepPair) {
      return idx;
    }

    if (intelLevel === 3) {
      idx = findDealerItem('invert');
      if (idx !== -1 && remBlank > remLive) {
        return idx;
      }
      if (chain !== -1) {
        return chain;
      }
      idx = findDealerItem('saw');
      if (idx !== -1 && !state.sawedOff && !state.playerDeadwired && state.playerHp > 1 &&
          shouldDealerAttack(remTotal, remLive, 2)) {
        return idx;
      }
      return -1;
    }

    if (chain !== -1 && intelLevel >= 2 && remTotal >= 3 && pLive >= 0.5) {
      return chain;
    }

    idx = findDealerItem('saw');
    if (idx !== -1 && !state.sawedOff && pLive >= 0.66 && (!state.playerDeadwired && state.playerHp > 1)) {
      return idx;
    }

    return -1;
  }

  /* ==================== Match Resolution, Choices & 3 Endings ==================== */
  function handleMatchEnd(playerWon) {
    clearTasks();
    clearFlyGhosts();
    Audio.stopHeartbeatLoop();
    state.dealerAimTarget = null;
    vis.hammerWindupActive = false;
    vis.hammerWindupTime = 0;
    vis.hammerPull = 0;

    if (!playerWon) {
      Audio.playDefeat();
      triggerEnding('eternal_gear', state.endlessMode ? '无尽倍投归零 · 失约留名' : null);
      return;
    }

    /* Player won current duel! */
    if (state.isFinalDuel) {
      state.chips = Math.max(2000, state.chips * 2);
      state.runStats.actsCleared += 1;
      Audio.playVictory();
      triggerEnding('brass_lord', null);
      return;
    }

    if (state.endlessMode) {
      state.runStats.actsCleared += 1;
      if (state.endlessRound > 1) {
        state.chips = state.chips * 2;
      } else {
        state.chips = Math.max(3000, state.chips + 1500);
      }
      Audio.playActClear();
      openEndlessChoiceModal();
      return;
    }

    /* Story Acts 1..3 */
    var cfg = getActConfig();
    var hpBonus = state.playerHp * 300;
    var actGain = cfg.clearChips + hpBonus;
    state.chips += actGain;
    state.runStats.actsCleared += 1;

    if (state.act < 3) {
      Audio.playActClear();
      openActClearModal(cfg, hpBonus);
    } else {
      Audio.playActClear();
      openFinalChoiceModal();
    }
  }

  function openActClearModal(cfg, hpBonus) {
    var nextCfg = Data.ACTS[state.act]; /* state.act is 1 or 2 -> index 1 or 2 */
    el.actClearKicker.textContent = '第 ' + state.act + ' 幕胜出';
    el.actClearTitle.textContent = cfg.shortTitle + ' · 庄家退让';

    if (el.actClearWhisper) {
      if (cfg.clearWhisper) {
        el.actClearWhisper.textContent = cfg.clearWhisper;
        el.actClearWhisper.className = 'dealer-whisper';
      } else {
        el.actClearWhisper.textContent = '';
        el.actClearWhisper.className = 'dealer-whisper hidden';
      }
    }

    el.actClearBreakdown.innerHTML =
      '<div class="breakdown-row"><span>通关基础赏金</span><strong>+' + formatNumber(cfg.clearChips) + '</strong></div>' +
      '<div class="breakdown-row"><span>剩余脉搏奖励 (' + state.playerHp + ' 血)</span><strong>+' + formatNumber(hpBonus) + '</strong></div>' +
      '<div class="breakdown-row"><span>当前金箱累计筹码</span><strong>' + formatNumber(state.chips) + '</strong></div>';

    var warnHtml = '<div class="next-preview-title">下一幕：' + nextCfg.name + '</div>';
    warnHtml += '<div>' + nextCfg.subtitle + '</div>';
    warnHtml += '<div style="margin-top:4px;color:#b8aa92;">双方 ' + nextCfg.hp + ' 血 · 每轮补给 ' + nextCfg.itemsPerLoad + ' 件道具</div>';
    el.actClearNextPreview.innerHTML = warnHtml;
    el.btnNextAct.textContent = '步入' + nextCfg.shortTitle;

    setVisibleScreen('act_clear');
  }

  function openFinalChoiceModal() {
    el.finalHaulValue.textContent = formatNumber(state.chips) + ' 筹码';
    if (state.chips >= 14000) {
      el.finalBonusNote.textContent = '筹码压制触发（≥14,000）：若押上终局「2实2空 · 1血断电」对决，开局额外加赠 1 条「黄铜锁链」！';
      el.finalBonusNote.className = 'bonus-note';
    } else {
      el.finalBonusNote.className = 'bonus-note hidden';
    }
    setVisibleScreen('final_choice');
  }

  function openEndlessChoiceModal() {
    el.endlessKicker.textContent = '无尽倍投 · 第 ' + state.endlessRound + ' 轮胜出';
    el.endlessHaulValue.textContent = formatNumber(state.chips) + ' 筹码';
    var nextRound = state.endlessRound + 1;
    var dwText = nextRound === 2 ? '（下轮引入 ≤1 血电闸熔断）' : '（下轮启用 ≤2 血电闸熔断）';
    el.endlessNextHint.textContent = '选择倍投进入第 ' + nextRound + ' 轮，胜出后基础奖池翻倍（至少 ' + formatNumber(state.chips * 2) + '，局内命中另计翻倍）' + dwText + '；战败则本轮奖池归零。';
    setVisibleScreen('endless_choice');
  }

  function triggerEnding(endingId, customSubtitle) {
    var end = Data.ENDINGS[endingId];
    var isFirstUnlockEndless = false;

    save.endings[endingId] = true;
    if (endingId === 'safe_exit' || endingId === 'brass_lord') {
      if (!save.endlessUnlocked) {
        save.endlessUnlocked = true;
        isFirstUnlockEndless = true;
      }
      if (state.chips > save.bestChips) {
        save.bestChips = state.chips;
      }
    }
    if (state.endlessMode && endingId === 'safe_exit') {
      if (state.endlessRound > save.bestEndlessRound) {
        save.bestEndlessRound = state.endlessRound;
      }
      if (state.chips > save.bestEndlessChips) {
        save.bestEndlessChips = state.chips;
      }
    }
    Data.saveProgress(save);
    syncTitleUi();

    el.endingBadge.textContent = customSubtitle || (end.index + ' · ' + end.badge);
    el.endingBadge.className = 'ending-badge' + (endingId === 'eternal_gear' ? ' bad-ending' : '');
    el.endingTitle.textContent = end.title;

    var pHtml = '';
    for (var i = 0; i < end.lines.length; i++) {
      pHtml += '<p>' + end.lines[i] + '</p>';
    }
    el.endingProse.innerHTML = pHtml;

    var finalChipsDisplay = endingId === 'eternal_gear' ? 0 : state.chips;
    el.endingStats.innerHTML =
      '<div class="stat-cell"><span>带走筹码</span><strong>' + formatNumber(finalChipsDisplay) + '</strong></div>' +
      '<div class="stat-cell"><span>指己空弹连动</span><strong>' + state.runStats.selfBlanks + ' 次</strong></div>' +
      '<div class="stat-cell"><span>黑契大胜 / 道具</span><strong>' + (state.runStats.wagersWon || 0) + ' 胜 · ' + state.runStats.itemsUsed + ' 件</strong></div>' +
      '<div class="stat-cell"><span>结局档案收集</span><strong>' + countEndingsUnlocked() + ' / 3</strong></div>';

    if (isFirstUnlockEndless) {
      el.endingUnlockNote.textContent = '新模式已解锁：「无尽倍投死斗」现已在主界面开放！';
      el.endingUnlockNote.className = 'bonus-note';
    } else {
      el.endingUnlockNote.className = 'bonus-note hidden';
    }

    el.btnEndingReplay.textContent = state.endlessMode ? '再启无尽倍投' : '再签血契 · 重开一局';
    el.btnEndingEndless.className = 'secondary-btn' + (save.endlessUnlocked ? '' : ' hidden');
    setVisibleScreen('ending');
  }

  function triggerEndlessCashout() {
    /* Dedicated Endless Cashout summary: records Endless stats WITHOUT silently unlocking Story Ending 1 (safe_exit) */
    if (state.chips > save.bestChips) {
      save.bestChips = state.chips;
    }
    if (state.endlessRound > save.bestEndlessRound) {
      save.bestEndlessRound = state.endlessRound;
    }
    if (state.chips > save.bestEndlessChips) {
      save.bestEndlessChips = state.chips;
    }
    Data.saveProgress(save);
    syncTitleUi();

    el.endingBadge.textContent = '无尽倍投 · 第 ' + state.endlessRound + ' 轮提现离场';
    el.endingBadge.className = 'ending-badge';
    el.endingTitle.textContent = '《见好就收》';

    var lines = [
      '你按下锁扣合拢沉甸甸的黄铜铁箱，在贪婪发条彻底崩断前收住了手。',
      '面具后的琥珀双灯静静目送你起身——在这间永无止境的地下铁馆里，懂得止步的赌客比敢押命的人更稀罕。',
      '本局第 ' + state.endlessRound + ' 轮连胜与 ' + formatNumber(state.chips) + ' 枚筹码已铭刻入契约档案。'
    ];
    var pHtml = '';
    for (var i = 0; i < lines.length; i++) {
      pHtml += '<p>' + lines[i] + '</p>';
    }
    el.endingProse.innerHTML = pHtml;

    el.endingStats.innerHTML =
      '<div class="stat-cell"><span>本轮提现筹码</span><strong>' + formatNumber(state.chips) + '</strong></div>' +
      '<div class="stat-cell"><span>无尽连胜轮次</span><strong>第 ' + state.endlessRound + ' 轮</strong></div>' +
      '<div class="stat-cell"><span>指己空弹连动</span><strong>' + state.runStats.selfBlanks + ' 次</strong></div>' +
      '<div class="stat-cell"><span>施放道具</span><strong>' + state.runStats.itemsUsed + ' 件</strong></div>';

    el.endingUnlockNote.className = 'bonus-note hidden';
    el.btnEndingReplay.textContent = '再启无尽倍投';
    el.btnEndingEndless.className = 'secondary-btn hidden';
    setVisibleScreen('ending');
  }

  function returnToTitle() {
    clearTasks();
    Audio.stopHeartbeatLoop();
    state.paused = false;
    state.archiveOpen = false;
    state.playerDeadwired = false;
    state.dealerDeadwired = false;
    state.isFinalDuel = false;
    state.phase = 'idle';
    state.armedTarget = null;
    state.dealerAimTarget = null;
    state.sawedOff = false;
    state.wagerActive = false;
    state.playerPeekedPublic = false;
    state.dealerTell = null;
    state.playerChained = false;
    state.dealerChained = false;
    state.selfBlankStreak = 0;
    state.reloadFastForward = false;
    state.newlyDealtPending = false;
    state.newlyDealtMap = {};
    snapChipsDisplay(0);
    el.modalPause.className = 'overlay-screen modal-backdrop hidden';
    el.modalArchive.className = 'overlay-screen modal-backdrop hidden';
    hideToast();
    hideSpeech();
    resetVisualTransientState(0, 'idle');
    syncTitleUi();
    setVisibleScreen('title');
  }

  /* ==================== Canvas Rendering Engine ==================== */
  function resizeCanvas() {
    var rect = el.stage.getBoundingClientRect();
    vis.w = Math.max(240, rect.width);
    vis.h = Math.max(240, rect.height);
    vis.dpr = Math.min(2, global.devicePixelRatio || 1);
    el.canvas.width = Math.floor(vis.w * vis.dpr);
    el.canvas.height = Math.floor(vis.h * vis.dpr);
    if (el.fxCanvas) {
      el.fxCanvas.width = Math.floor(vis.w * vis.dpr);
      el.fxCanvas.height = Math.floor(vis.h * vis.dpr);
    }
    if (state.toastTimer > 0) {
      positionToastBanner();
    }
  }

  function drawDealerPortrait(ctx, w, h) {
    var isLandscape = h <= 520 && w > h;
    var isLandscapeTitle = isLandscape && state.screen === 'title';
    var isPortraitTitle = !isLandscape && state.screen === 'title';
    var topOffset = isLandscape ? 0 : 18;
    var destW = isLandscapeTitle ? w * 0.54 : (isLandscape ? w * 0.5 : w);
    var destH = isLandscapeTitle
      ? h * 0.96
      : (isLandscape ? h * 0.62 : (isPortraitTitle ? Math.min(h * 0.56, w * 1.12) : Math.min(h * 0.43, w * 0.92)));
    var destX = 0;
    var breathY = Math.sin(vis.time * 1.45) * 1.8;
    var flinchX = vis.dealerFlinch > 0.01 ? (Math.sin(vis.time * 52) * vis.dealerFlinch * 9) : 0;
    var flinchY = vis.dealerFlinch > 0.01 ? (-vis.dealerFlinch * 5) : 0;
    var destY = topOffset + breathY + flinchY;
    var bleedX = 12;
    var bleedTop = 8;

    if (dealerImgReady && dealerImg && dealerImg.naturalWidth > 0) {
      var iw = dealerImg.naturalWidth;
      var ih = dealerImg.naturalHeight;
      var targetAspect = destW / Math.max(1, destH);
      var srcH = ih * 0.95;
      var srcW = Math.min(iw, srcH * targetAspect);
      if (srcW < iw * 0.52) {
        srcW = iw * 0.52;
        srcH = Math.min(ih, srcW / targetAspect);
      }
      var srcX = (iw - srcW) * 0.5;
      var srcY = 0;

      var drawX = destX - bleedX + flinchX;
      var drawY = destY - bleedTop;
      var drawW = destW + bleedX * 2;
      var drawH = destH + bleedTop;

      ctx.save();
      ctx.drawImage(dealerImg, srcX, srcY, srcW, srcH, drawX, drawY, drawW, drawH);

      /* Map exact dealer eye coordinates to canvas */
      var scaleX = drawW / srcW;
      var scaleY = drawH / srcH;
      var lx = drawX + (EYE_LEFT.x * iw - srcX) * scaleX;
      var ly = drawY + (EYE_LEFT.y * ih - srcY) * scaleY;
      var rx = drawX + (EYE_RIGHT.x * iw - srcX) * scaleX;
      var ry = drawY + (EYE_RIGHT.y * ih - srcY) * scaleY;

      drawDealerEyeGlow(ctx, lx, ly, rx, ry, Math.max(14, destW * 0.048));
      ctx.restore();
    } else {
      /* Fallback dark atmospheric backdrop while portrait loads */
      var bg = ctx.createRadialGradient(destW * 0.5, topOffset + destH * 0.35, 10, destW * 0.5, topOffset + destH * 0.4, destW * 0.7);
      bg.addColorStop(0, '#241e16');
      bg.addColorStop(1, '#0c0d10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, topOffset, destW, destH);
    }

    /* Soft 32px top dark vignette on portrait so .title-tag / #chips-badge frame above the brass cranium cleanly */
    if (!isLandscape) {
      var topVig = ctx.createLinearGradient(0, 0, 0, 32);
      topVig.addColorStop(0, '#0c0d10');
      topVig.addColorStop(0.52, 'rgba(12, 13, 16, 0.76)');
      topVig.addColorStop(1, 'rgba(12, 13, 16, 0)');
      ctx.fillStyle = topVig;
      ctx.fillRect(0, 0, w, 32);
    }

    /* Seamless gradient blend from portrait bottom into dark iron table / title card */
    var portraitBottom = topOffset + destH;
    var fadeStart = topOffset + (isLandscapeTitle ? destH * 0.72 : (isPortraitTitle ? destH * 0.66 : destH * 0.58));
    var fade = ctx.createLinearGradient(0, fadeStart, 0, portraitBottom + 14);
    fade.addColorStop(0, 'rgba(12, 13, 16, 0)');
    fade.addColorStop(0.68, 'rgba(12, 13, 16, 0.72)');
    fade.addColorStop(1, '#0c0d10');
    ctx.fillStyle = fade;
    ctx.fillRect(0, fadeStart, w, portraitBottom - fadeStart + 18);

    if (isLandscape) {
      var sideFade = ctx.createLinearGradient(destW * 0.65, 0, destW + bleedX + 4, 0);
      sideFade.addColorStop(0, 'rgba(12, 13, 16, 0)');
      sideFade.addColorStop(1, '#0c0d10');
      ctx.fillStyle = sideFade;
      ctx.fillRect(destW * 0.65, 0, destW * 0.4 + bleedX + 8, h);
    }
  }

  function drawDealerEyeGlow(ctx, lx, ly, rx, ry, radius) {
    /* Public-odds subtle idle breath speed (strictly honest, zero hidden peeking) */
    var pubTotal = state.chamber.length;
    var pubPLive = (state.screen === 'playing' && pubTotal > 0) ? (state.beliefLive / pubTotal) : 0.5;
    var idleFreq = pubPLive >= 0.66 ? 5.6 : 3.2;
    var pulseFreq = vis.eyeMode === 'menace' ? 9.5 : (vis.eyeMode === 'tell_live' ? 12.2 : (vis.eyeMode === 'tell_blank' ? 4.4 : idleFreq));
    var pulse = 0.72 + 0.28 * Math.sin(vis.time * pulseFreq);
    var baseAlpha = pubPLive >= 0.66 && state.screen === 'playing' ? 0.32 : 0.22;
    var rgb = pubPLive >= 0.66 && state.screen === 'playing' ? '255, 168, 84' : '255, 198, 96';
    if (vis.eyeMode === 'think') {
      baseAlpha = 0.52;
      rgb = '255, 208, 102';
    } else if (vis.eyeMode === 'prism') {
      baseAlpha = 0.68;
      rgb = '88, 224, 255';
    } else if (vis.eyeMode === 'tell_live') {
      baseAlpha = 0.78;
      rgb = '255, 68, 64';
    } else if (vis.eyeMode === 'tell_blank') {
      baseAlpha = 0.64;
      rgb = '96, 228, 245';
    } else if (vis.eyeMode === 'menace') {
      baseAlpha = 0.72;
      rgb = '255, 76, 82';
    } else if (vis.eyeMode === 'hurt') {
      baseAlpha = 0.38 + 0.28 * Math.sin(vis.time * 14);
      rgb = '255, 130, 80';
    }
    var alpha = Math.min(0.85, baseAlpha * pulse);
    var eyes = [{ x: lx, y: ly }, { x: rx, y: ry }];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < eyes.length; i++) {
      var ex = eyes[i].x;
      var ey = eyes[i].y;
      var g = ctx.createRadialGradient(ex, ey, 1, ex, ey, radius * 1.45);
      g.addColorStop(0, 'rgba(' + rgb + ', ' + alpha.toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(' + rgb + ', ' + (alpha * 0.42).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ', 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      /* Sharp horizontal glint when dealer is active */
      if (vis.eyeMode !== 'idle') {
        ctx.strokeStyle = 'rgba(' + rgb + ', ' + (alpha * 0.75).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ex - radius * 0.9, ey);
        ctx.lineTo(ex + radius * 0.9, ey);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawGaslampAndSteam(ctx, w, h) {
    /* Swaying warm amber overhead gaslamp cone */
    var swayX = w * 0.5 + Math.sin(vis.time * 0.75) * 18;
    var flicker = 0.075 + Math.sin(vis.time * 5.2) * 0.008 + Math.sin(vis.time * 13.7) * 0.004;
    var lamp = ctx.createRadialGradient(swayX, 0, 12, swayX, h * 0.42, h * 0.58);
    lamp.addColorStop(0, 'rgba(245, 186, 88, ' + (flicker * 1.5).toFixed(3) + ')');
    lamp.addColorStop(0.55, 'rgba(212, 146, 56, ' + (flicker * 0.55).toFixed(3) + ')');
    lamp.addColorStop(1, 'rgba(12, 13, 16, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h * 0.78);
    ctx.restore();

    /* Subtle drifting steam wisps */
    ctx.save();
    for (var i = 0; i < vis.steam.length; i++) {
      var st = vis.steam[i];
      var sx = st.x * w;
      var sy = st.y * h;
      var sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, st.r);
      sg.addColorStop(0, 'rgba(185, 175, 155, ' + st.alpha.toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(185, 175, 155, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawIronTabletop(ctx, w, h) {
    var bounds = getTableBounds();
    var center = getGunCenter();
    var tableTop = Math.max(h * 0.28, bounds.boxY - 26);
    var tableGrad = ctx.createLinearGradient(0, tableTop, 0, h);
    tableGrad.addColorStop(0, 'rgba(12, 13, 16, 0)');
    tableGrad.addColorStop(0.14, '#13151b');
    tableGrad.addColorStop(0.65, '#0e1015');
    tableGrad.addColorStop(1, '#090a0d');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(0, tableTop, w, h - tableTop);

    /* Subtle etched brass tabletop frame & corner rivets around gun cradle */
    var boxX = bounds.boxX;
    var boxY = bounds.boxY;
    var boxW = bounds.boxW;
    var boxH = bounds.boxH;

    ctx.save();

    /* Warm overhead radial gaslight spotlight inside iron table harmonizing with dealer.jpg */
    var spotR = Math.max(boxW, boxH) * 0.62;
    var spot = ctx.createRadialGradient(bounds.centerX, bounds.centerY - boxH * 0.08, 10, bounds.centerX, bounds.centerY, spotR);
    spot.addColorStop(0, 'rgba(232, 168, 72, 0.095)');
    spot.addColorStop(0.55, 'rgba(176, 118, 46, 0.035)');
    spot.addColorStop(1, 'rgba(8, 9, 13, 0.22)');
    ctx.fillStyle = spot;
    ctx.fillRect(boxX, boxY, boxW, boxH);

    /* Outer iron-frame brass hairline border + inner subtle dark bevel */
    if (state.screen === 'playing' && state.wagerActive) {
      var wp = 0.68 + 0.32 * Math.sin(vis.time * 7.5);
      ctx.strokeStyle = 'rgba(255, 186, 86, ' + (0.68 * wp).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = 'rgba(232, 61, 70, ' + (0.55 * wp).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);
    } else {
      ctx.strokeStyle = 'rgba(212, 162, 76, 0.26)';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.strokeRect(boxX + 1.5, boxY + 1.5, boxW - 3, boxH - 3);
    }

    /* Subtle circular brass compass etching & etched crosshairs beneath revolver */
    var outerR = Math.min(68, Math.max(36, boxH * 0.42));
    var innerR = outerR * 0.8;
    ctx.strokeStyle = (state.screen === 'playing' && state.wagerActive)
      ? 'rgba(255, 198, 96, 0.42)'
      : 'rgba(212, 162, 76, 0.17)';
    ctx.beginPath();
    ctx.arc(bounds.centerX, bounds.centerY, innerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = (state.screen === 'playing' && state.wagerActive)
      ? 'rgba(232, 68, 76, 0.42)'
      : 'rgba(212, 162, 76, 0.1)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(bounds.centerX, bounds.centerY, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (state.screen === 'playing' && state.wagerActive) {
      var sealW = 92;
      var sealH = 18;
      var sealX = boxX + boxW - sealW - 10;
      var sealY = boxY + 8;
      ctx.fillStyle = 'rgba(116, 16, 24, 0.92)';
      traceRoundedRect(ctx, sealX, sealY, sealW, sealH, 4);
      ctx.fill();
      ctx.strokeStyle = '#ffd87a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#fff1c4';
      ctx.font = '800 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('黑契加码 ×2.5', sealX + sealW * 0.5, sealY + sealH * 0.5 + 0.5);
    }

    /* Etched hairline crosshairs & graduation ticks */
    var crossGap = outerR + 6;
    var maxHoriz = Math.max(crossGap + 8, boxW * 0.46);
    var maxVert = Math.max(crossGap + 4, boxH * 0.44);
    ctx.strokeStyle = 'rgba(212, 162, 76, 0.14)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    if (maxHoriz > crossGap) {
      ctx.moveTo(bounds.centerX - maxHoriz, bounds.centerY);
      ctx.lineTo(bounds.centerX - crossGap, bounds.centerY);
      ctx.moveTo(bounds.centerX + crossGap, bounds.centerY);
      ctx.lineTo(bounds.centerX + maxHoriz, bounds.centerY);
    }
    if (maxVert > crossGap) {
      ctx.moveTo(bounds.centerX, bounds.centerY - maxVert);
      ctx.lineTo(bounds.centerX, bounds.centerY - crossGap);
      ctx.moveTo(bounds.centerX, bounds.centerY + crossGap);
      ctx.lineTo(bounds.centerX, bounds.centerY + maxVert);
    }
    /* Four subtle compass cardinal ticks on outer circle */
    for (var tk = 0; tk < 4; tk++) {
      var ta = tk * (Math.PI * 0.5);
      ctx.moveTo(bounds.centerX + Math.cos(ta) * (innerR - 4), bounds.centerY + Math.sin(ta) * (innerR - 4));
      ctx.lineTo(bounds.centerX + Math.cos(ta) * (outerR + 3), bounds.centerY + Math.sin(ta) * (outerR + 3));
    }
    ctx.stroke();

    /* Beveled brass corner brackets + corner rivets */
    var brk = 14;
    var bracketCorners = [
      { x: boxX, y: boxY, dx: 1, dy: 1 },
      { x: boxX + boxW, y: boxY, dx: -1, dy: 1 },
      { x: boxX, y: boxY + boxH, dx: 1, dy: -1 },
      { x: boxX + boxW, y: boxY + boxH, dx: -1, dy: -1 }
    ];
    for (var bc = 0; bc < bracketCorners.length; bc++) {
      var bItem = bracketCorners[bc];
      /* Outer shadow bevel */
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(bItem.x + bItem.dx * 1, bItem.y + bItem.dy * brk);
      ctx.lineTo(bItem.x + bItem.dx * 1, bItem.y + bItem.dy * 1);
      ctx.lineTo(bItem.x + bItem.dx * brk, bItem.y + bItem.dy * 1);
      ctx.stroke();
      /* Gleaming beveled brass bracket */
      ctx.strokeStyle = 'rgba(232, 186, 98, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bItem.x + bItem.dx * 1.5, bItem.y + bItem.dy * brk);
      ctx.lineTo(bItem.x + bItem.dx * 1.5, bItem.y + bItem.dy * 1.5);
      ctx.lineTo(bItem.x + bItem.dx * brk, bItem.y + bItem.dy * 1.5);
      ctx.stroke();

      /* Rivet inside corner bracket */
      var rvx = bItem.x + bItem.dx * 8;
      var rvy = bItem.y + bItem.dy * 8;
      ctx.fillStyle = 'rgba(222, 174, 84, 0.44)';
      ctx.beginPath();
      ctx.arc(rvx, rvy, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 198, 0.55)';
      ctx.beginPath();
      ctx.arc(rvx - 0.6, rvy - 0.6, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShellGraphic(ctx, x, y, type, scale, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(scale || 1, scale || 1);

    var isLive = (type === 'live');
    /* Shell body */
    var bodyGrad = ctx.createLinearGradient(-7, -14, 7, -14);
    if (isLive) {
      bodyGrad.addColorStop(0, '#961720');
      bodyGrad.addColorStop(0.42, '#f24a53');
      bodyGrad.addColorStop(1, '#701118');
    } else {
      bodyGrad.addColorStop(0, '#18637a');
      bodyGrad.addColorStop(0.42, '#5ad8fa');
      bodyGrad.addColorStop(1, '#124a5c');
    }
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-7, -16, 14, 22, [4, 4, 1, 1]) : ctx.rect(-7, -16, 14, 22);
    ctx.fill();

    /* Brass / steel rim base */
    var rimGrad = ctx.createLinearGradient(-8, 6, 8, 6);
    if (isLive) {
      rimGrad.addColorStop(0, '#8f611c');
      rimGrad.addColorStop(0.45, '#f4ca72');
      rimGrad.addColorStop(1, '#6f4812');
    } else {
      rimGrad.addColorStop(0, '#626b75');
      rimGrad.addColorStop(0.45, '#cfd8e2');
      rimGrad.addColorStop(1, '#4c535c');
    }
    ctx.fillStyle = rimGrad;
    ctx.fillRect(-7.5, 6, 15, 8);
    ctx.fillRect(-8.5, 12, 17, 2.5);

    /* Crisp label glyph */
    ctx.fillStyle = 'rgba(255, 250, 240, 0.92)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isLive ? '实' : '空', 0, -5);

    ctx.restore();
  }

  function traceEllipse(c, x, y, rx, ry, rot, startAngle, endAngle) {
    if (typeof c.ellipse === 'function') {
      c.ellipse(x, y, rx, ry, rot || 0, startAngle, endAngle);
      return;
    }
    c.save();
    c.translate(x, y);
    if (rot) {
      c.rotate(rot);
    }
    c.scale(rx, ry);
    c.arc(0, 0, 1, startAngle, endAngle);
    c.restore();
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawBrassRevolver(ctx) {
    var bounds = getTableBounds();
    var gunScale = getGunScale(bounds);
    var center = getGunCenter();
    var recoilDx = -Math.cos(vis.gunAngle) * vis.gunRecoil * gunScale;
    var recoilDy = -Math.sin(vis.gunAngle) * vis.gunRecoil * gunScale;
    var effectiveSaw = state.sawedOff || (vis.muzzleFlash > 0 && vis.muzzleSawed);

    var clampMinY = bounds.boxY + 20;
    var clampMaxY = bounds.boxY + bounds.boxH - 20;
    var tipDist = (effectiveSaw ? 62 : 90) * gunScale;

    /* Subtle aiming guide line when player is armed (strictly clamped inside riveted iron table frame) */
    if (state.screen === 'playing' && state.phase === 'player_turn' && state.armedTarget) {
      var aAng = state.armedTarget === 'dealer' ? (-Math.PI / 2) : (Math.PI / 2);
      var aSin = Math.sin(aAng);
      var pDesiredDist = tipDist + 22 * gunScale;
      var pRetY = Math.max(clampMinY, Math.min(clampMaxY, center.y + aSin * pDesiredDist));
      var pStartDist = Math.min(tipDist, Math.max(20 * gunScale, Math.abs(pRetY - center.y) - 6));
      var pStartY = Math.max(clampMinY, Math.min(clampMaxY, center.y + aSin * pStartDist));
      var pRetR = Math.min(6.8, 5.4 * gunScale + 1.1) + Math.sin(vis.time * 8) * 0.9;

      ctx.save();
      ctx.strokeStyle = state.armedTarget === 'dealer' ? 'rgba(232, 61, 70, 0.64)' : 'rgba(62, 197, 232, 0.64)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(center.x, pStartY);
      ctx.lineTo(center.x, pRetY);
      ctx.stroke();
      ctx.setLineDash([]);
      /* Target reticle ring + center pip */
      ctx.beginPath();
      ctx.arc(center.x, pRetY, pRetR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = state.armedTarget === 'dealer' ? 'rgba(255, 96, 104, 0.85)' : 'rgba(116, 224, 250, 0.85)';
      ctx.beginPath();
      ctx.arc(center.x, pRetY, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* Menacing crimson targeting reticle / dashed laser sight when Dealer aims (strictly clamped inside frame) */
    if (state.screen === 'playing' && state.turn === 'dealer' &&
        (state.phase === 'dealer_turn' || state.phase === 'firing') && state.dealerAimTarget) {
      var dAng = state.dealerAimTarget === 'player' ? (Math.PI / 2) : (-Math.PI / 2);
      var dSin = Math.sin(dAng);
      var dDesiredDist = tipDist + (state.dealerAimTarget === 'player' ? 28 : 22) * gunScale;
      var ry = Math.max(clampMinY, Math.min(clampMaxY, center.y + dSin * dDesiredDist));
      var dStartDist = Math.min(tipDist, Math.max(20 * gunScale, Math.abs(ry - center.y) - 6));
      var sy = Math.max(clampMinY, Math.min(clampMaxY, center.y + dSin * dStartDist));
      var rx = center.x;
      var dPulse = 0.65 + 0.35 * Math.sin(vis.time * 16);

      ctx.save();
      if (state.dealerAimTarget === 'player') {
        /* Soft crimson glow beam */
        ctx.strokeStyle = 'rgba(255, 42, 54, ' + (0.28 * dPulse).toFixed(3) + ')';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(rx, sy);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        /* Crisp dashed crimson laser sight */
        ctx.strokeStyle = 'rgba(255, 76, 86, ' + (0.88 * dPulse).toFixed(3) + ')';
        ctx.lineWidth = 1.7;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(rx, sy);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.setLineDash([]);

        /* Concentric pulsing targeting reticle + crosshair ticks (bounded < 13px radius inside 14px clamp) */
        var retR = Math.min(8.5, 7.2 * gunScale + 1.4) + Math.sin(vis.time * 14) * 1.1;
        ctx.strokeStyle = 'rgba(255, 72, 82, ' + (0.92 * dPulse).toFixed(3) + ')';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(rx, ry, retR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 165, 170, ' + (0.74 * dPulse).toFixed(3) + ')';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.arc(rx, ry, retR * 0.48, 0, Math.PI * 2);
        ctx.moveTo(rx - retR - 3, ry);
        ctx.lineTo(rx - retR + 2.5, ry);
        ctx.moveTo(rx + retR - 2.5, ry);
        ctx.lineTo(rx + retR + 3, ry);
        ctx.moveTo(rx, ry - retR - 3);
        ctx.lineTo(rx, ry - retR + 2.5);
        ctx.moveTo(rx, ry + retR - 2.5);
        ctx.lineTo(rx, ry + retR + 3);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 84, 92, ' + (0.95 * dPulse).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        /* Subtle cool-amber sight when dealer turns gun on itself */
        ctx.strokeStyle = 'rgba(240, 184, 75, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(rx, sy);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(rx, ry, Math.min(7.5, 6 * gunScale + 1) + Math.sin(vis.time * 9) * 1.1, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* Visual-only dread & trigger-sear tremor (zero when reducedShake is enabled) */
    var tremorX = 0;
    var tremorY = 0;
    var tremorAng = 0;
    if (!save.reducedShake && state.screen === 'playing') {
      var selfAiming = (state.phase === 'player_turn' && state.armedTarget === 'player');
      var dealerAimPlayer = (state.turn === 'dealer' &&
        (state.phase === 'dealer_turn' || state.phase === 'firing') &&
        state.dealerAimTarget === 'player');
      var tremorAmt = 0;
      if (selfAiming) {
        tremorAmt = 0.36;
      } else if (dealerAimPlayer) {
        tremorAmt = 0.3;
      }
      if (vis.hammerWindupActive) {
        var hp2 = vis.hammerPull * vis.hammerPull;
        tremorAmt = Math.max(tremorAmt, hp2);
      }
      if (tremorAmt > 0.005) {
        tremorAng = (Math.sin(vis.time * 67) * 0.65 + Math.sin(vis.time * 109) * 0.35) * 0.022 * tremorAmt;
        tremorX = (Math.sin(vis.time * 79) * 0.6 + Math.cos(vis.time * 123) * 0.4) * 2.2 * tremorAmt;
        tremorY = (Math.cos(vis.time * 83) * 0.6 + Math.sin(vis.time * 131) * 0.4) * 2.2 * tremorAmt;
      }
    }

    ctx.save();
    ctx.translate(center.x + recoilDx + tremorX, center.y + recoilDy + tremorY);
    ctx.rotate(vis.gunAngle + tremorAng);
    ctx.scale(gunScale, gunScale);

    /* Drop shadow on iron tabletop */
    ctx.save();
    ctx.translate(4, 11);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    traceEllipse(ctx, 6, 0, effectiveSaw ? 64 : 84, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* === Walnut & Oxidized-Brass Capped Grip (left/rear side) === */
    var gripGrad = ctx.createLinearGradient(-62, -6, -24, 24);
    gripGrad.addColorStop(0, '#4a2915');
    gripGrad.addColorStop(0.42, '#6d3d20');
    gripGrad.addColorStop(0.78, '#381d0e');
    gripGrad.addColorStop(1, '#1e0e06');
    ctx.fillStyle = gripGrad;
    ctx.beginPath();
    ctx.moveTo(-26, -7);
    ctx.quadraticCurveTo(-40, -6, -54, 1);
    ctx.quadraticCurveTo(-65, 11, -59, 22);
    ctx.quadraticCurveTo(-49, 24, -36, 17);
    ctx.quadraticCurveTo(-27, 13, -21, 9);
    ctx.closePath();
    ctx.fill();

    /* Subtle walnut diagonal checkering lines */
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(18, 8, 3, 0.42)';
    ctx.lineWidth = 0.9;
    for (var ck = -56; ck <= -28; ck += 5) {
      ctx.beginPath();
      ctx.moveTo(ck, -4);
      ctx.lineTo(ck + 10, 22);
      ctx.moveTo(ck + 10, -4);
      ctx.lineTo(ck, 22);
      ctx.stroke();
    }
    ctx.restore();

    /* Oxidized brass grip outline & butt cap */
    ctx.strokeStyle = '#a5762e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-26, -7);
    ctx.quadraticCurveTo(-40, -6, -54, 1);
    ctx.quadraticCurveTo(-65, 11, -59, 22);
    ctx.quadraticCurveTo(-49, 24, -36, 17);
    ctx.quadraticCurveTo(-27, 13, -21, 9);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#c89238';
    ctx.beginPath();
    ctx.moveTo(-60, 17);
    ctx.quadraticCurveTo(-61, 22, -56, 23);
    ctx.lineTo(-47, 21);
    ctx.lineTo(-50, 16);
    ctx.closePath();
    ctx.fill();

    /* Brass grip medallion rivet */
    ctx.fillStyle = '#e8bd63';
    ctx.beginPath();
    ctx.arc(-43, 10, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2208';
    ctx.beginPath();
    ctx.arc(-43, 10, 1.0, 0, Math.PI * 2);
    ctx.fill();

    /* === Sculpted Curved Spur Hammer === */
    ctx.save();
    ctx.translate(-26, -9);
    ctx.rotate(-0.14 - vis.hammerPull * 0.62);
    var hamGrad = ctx.createLinearGradient(-12, -10, 4, 2);
    hamGrad.addColorStop(0, '#ffe39c');
    hamGrad.addColorStop(0.5, '#c48b30');
    hamGrad.addColorStop(1, '#5d3b0e');
    ctx.fillStyle = hamGrad;
    ctx.beginPath();
    ctx.moveTo(-1, 2);
    ctx.lineTo(-6, -3);
    ctx.quadraticCurveTo(-13, -5, -13, -9.5);
    ctx.quadraticCurveTo(-10, -11.5, -5.5, -9.5);
    ctx.quadraticCurveTo(-2, -7, 2, -6);
    ctx.lineTo(3, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffebb6';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    /* Hammer pivot pin */
    ctx.fillStyle = '#2d1c08';
    ctx.beginPath();
    ctx.arc(0, -1, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    /* === Sculpted Oxidized-Brass Receiver Frame & Top Strap === */
    var frameGrad = ctx.createLinearGradient(-30, -17, -30, 16);
    frameGrad.addColorStop(0, '#f5d282');
    frameGrad.addColorStop(0.28, '#be8730');
    frameGrad.addColorStop(0.7, '#7c5218');
    frameGrad.addColorStop(1, '#3e270a');
    ctx.fillStyle = frameGrad;
    ctx.beginPath();
    ctx.moveTo(-29, -11);
    ctx.quadraticCurveTo(-29, -16, -22, -16.5);
    ctx.lineTo(22, -16.5);
    ctx.lineTo(24, -12);
    ctx.lineTo(24, 13.5);
    ctx.lineTo(18, 15.5);
    ctx.lineTo(-22, 15.5);
    ctx.quadraticCurveTo(-28, 15, -29, 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 229, 166, 0.72)';
    ctx.lineWidth = 1;
    ctx.stroke();

    /* Engraved dark iron side-plate recess behind cylinder */
    ctx.fillStyle = 'rgba(18, 14, 12, 0.56)';
    traceRoundedRect(ctx, -26.5, -9, 11, 19, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 178, 86, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    /* Receiver brass rivets / screws */
    var frameRivets = [[-22, -4], [-22, 6], [20.5, -10.5], [20.5, 10.5]];
    for (var rv = 0; rv < frameRivets.length; rv++) {
      ctx.fillStyle = '#f2cc78';
      ctx.beginPath();
      ctx.arc(frameRivets[rv][0], frameRivets[rv][1], 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#33200a';
      ctx.fillRect(frameRivets[rv][0] - 1.1, frameRivets[rv][1] - 0.3, 2.2, 0.6);
    }

    /* === Crisp Beveled Trigger Guard & Curved Trigger Blade === */
    ctx.strokeStyle = '#2d1c09';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-22, 14.5);
    ctx.bezierCurveTo(-22, 26.5, -2, 26.5, -2, 14.5);
    ctx.stroke();

    ctx.strokeStyle = '#d7a043';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, 14.5);
    ctx.bezierCurveTo(-22, 26.5, -2, 26.5, -2, 14.5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 236, 184, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-20.5, 15.5);
    ctx.bezierCurveTo(-20.5, 24.5, -3.5, 24.5, -3.5, 15.5);
    ctx.stroke();

    /* Curved trigger blade pulling smoothly with hammerPull */
    var trigPull = vis.hammerPull * 3.8;
    ctx.strokeStyle = '#f5d282';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 12.5);
    ctx.quadraticCurveTo(-9 - trigPull, 18, -13.5 - trigPull, 21);
    ctx.stroke();
    ctx.lineCap = 'butt';

    /* === Sleek 3/4 Fluted Oxidized-Brass Cylinder (center) === */
    ctx.save();
    /* Recessed dark cylinder window cavity inside receiver */
    ctx.fillStyle = '#121014';
    traceRoundedRect(ctx, -16.5, -14.8, 34, 29.6, 4);
    ctx.fill();

    /* Cylindrical 3/4 brass drum body with specular banding */
    var drumX = -14.5;
    var drumY = -14.2;
    var drumW = 30.5;
    var drumH = 28.4;

    var drumGrad = ctx.createLinearGradient(0, drumY, 0, drumY + drumH);
    drumGrad.addColorStop(0.0, '#442a0a');
    drumGrad.addColorStop(0.14, '#a87424');
    drumGrad.addColorStop(0.28, '#ffe9aa');
    drumGrad.addColorStop(0.45, '#cf9434');
    drumGrad.addColorStop(0.68, '#774d14');
    drumGrad.addColorStop(0.84, '#b8822d');
    drumGrad.addColorStop(1.0, '#2e1b06');

    ctx.save();
    traceRoundedRect(ctx, drumX, drumY, drumW, drumH, 5.5);
    ctx.fillStyle = drumGrad;
    ctx.fill();
    ctx.clip();

    /* Rear chamfered knurled ratchet rim (rolls vertically with cylinderAngle) */
    ctx.fillStyle = '#5c3a0f';
    ctx.fillRect(drumX, drumY, 4.2, drumH);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.55)';
    ctx.lineWidth = 0.9;
    for (var rk = 0; rk < 8; rk++) {
      var rTheta = vis.cylinderAngle + (rk / 8) * Math.PI * 2;
      if (Math.cos(rTheta) > -0.1) {
        var rTickY = Math.sin(rTheta) * (drumH * 0.46);
        ctx.beginPath();
        ctx.moveTo(drumX + 0.5, rTickY);
        ctx.lineTo(drumX + 3.8, rTickY);
        ctx.stroke();
      }
    }

    /* 6 Perspective-Projected Beveled Cylinder Flutes (rotate smoothly on spin!) */
    for (var ch = 0; ch < 6; ch++) {
      var theta = vis.cylinderAngle + (ch / 6) * Math.PI * 2;
      var facing = Math.cos(theta);
      if (facing <= -0.12) {
        continue;
      }
      var fluteY = Math.sin(theta) * 11.4;
      var fluteH = Math.max(1.8, Math.max(0.18, facing) * 5.2);
      var fluteX = drumX + 5.6;
      var fluteW = drumW - 9.4;

      var fGrad = ctx.createLinearGradient(0, fluteY - fluteH * 0.5, 0, fluteY + fluteH * 0.5);
      fGrad.addColorStop(0, '#271705');
      fGrad.addColorStop(0.45, '#4b2f0c');
      fGrad.addColorStop(1, '#85581b');

      traceRoundedRect(ctx, fluteX, fluteY - fluteH * 0.5, fluteW, fluteH, fluteH * 0.48);
      ctx.fillStyle = fGrad;
      ctx.fill();

      /* Lower gleaming brass specular lip on each milled flute */
      ctx.strokeStyle = 'rgba(255, 232, 168, ' + (0.24 + Math.max(0, facing) * 0.46).toFixed(3) + ')';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(fluteX + 2.5, fluteY + fluteH * 0.5);
      ctx.lineTo(fluteX + fluteW - 2.5, fluteY + fluteH * 0.5);
      ctx.stroke();
    }

    /* Subtle diagonal metallic specular band across turned cylinder */
    var sheenGrad = ctx.createLinearGradient(drumX, drumY, drumX + drumW, drumY + drumH);
    sheenGrad.addColorStop(0, 'rgba(255, 245, 210, 0)');
    sheenGrad.addColorStop(0.42, 'rgba(255, 242, 198, 0.16)');
    sheenGrad.addColorStop(0.54, 'rgba(255, 250, 224, 0.05)');
    sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(drumX, drumY, drumW, drumH);

    /* Front cylinder bevel seam */
    ctx.fillStyle = 'rgba(255, 232, 174, 0.35)';
    ctx.fillRect(drumX + drumW - 2.4, drumY, 1.1, drumH);
    ctx.restore();

    /* Crisp drum contour border */
    traceRoundedRect(ctx, drumX, drumY, drumW, drumH, 5.5);
    ctx.strokeStyle = '#241506';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    /* === Top Mechanical Chamber-Count Indicator Pips (neutral gold — NEVER spoils live vs blank!) === */
    ctx.save();
    ctx.fillStyle = '#1b1612';
    traceRoundedRect(ctx, -14.5, -19.2, 30.5, 4.4, 1.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 168, 78, 0.72)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    var pipStart = -11.4;
    var pipStep = 4.85;
    for (var pip = 0; pip < 6; pip++) {
      var px = pipStart + pip * pipStep;
      var filledPip = pip < state.chamber.length;
      ctx.fillStyle = filledPip ? '#f5cb6e' : '#2d292f';
      ctx.beginPath();
      ctx.arc(px, -17.0, filledPip ? 1.55 : 1.15, 0, Math.PI * 2);
      ctx.fill();
      if (filledPip) {
        ctx.fillStyle = '#fff5d4';
        ctx.beginPath();
        ctx.arc(px - 0.35, -17.35, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    /* === Blued Gunmetal Barrel (Visibly Shortened when Sawed-Off!) === */
    var barrelLen = effectiveSaw ? 40 : 68;
    var barGrad = ctx.createLinearGradient(22, -10, 22, 10);
    barGrad.addColorStop(0, '#626a78');
    barGrad.addColorStop(0.24, '#363b46');
    barGrad.addColorStop(0.58, '#1a1d24');
    barGrad.addColorStop(0.84, '#292e38');
    barGrad.addColorStop(1, '#464d5c');
    ctx.fillStyle = barGrad;
    ctx.fillRect(22, -9.5, barrelLen, 19);

    /* Barrel crisp specular highlight ridge */
    ctx.fillStyle = 'rgba(186, 202, 228, 0.24)';
    ctx.fillRect(22, -6.5, barrelLen, 2);

    /* Barrel-to-frame brass collar */
    ctx.fillStyle = '#b9832f';
    ctx.fillRect(22, -10.5, 4, 21);
    ctx.fillStyle = 'rgba(255, 232, 174, 0.5)';
    ctx.fillRect(22.5, -9.5, 1.2, 19);

    /* Slotted top brass vent rib along barrel */
    ctx.fillStyle = '#c99337';
    ctx.fillRect(24, -12.2, barrelLen - 4, 3.2);
    ctx.fillStyle = '#181a20';
    var ventSlots = effectiveSaw ? 2 : 4;
    var ventGap = (barrelLen - 14) / ventSlots;
    for (var vs = 0; vs < ventSlots; vs++) {
      ctx.fillRect(28 + vs * ventGap, -11.4, Math.max(4, ventGap * 0.52), 1.6);
    }

    /* Sculpted under-barrel ejector shroud & rod */
    var rodLen = Math.min(barrelLen - 5, 44);
    ctx.fillStyle = '#3c424e';
    ctx.fillRect(24, 9.5, rodLen, 4.2);
    ctx.fillStyle = '#c68f35';
    ctx.fillRect(24 + rodLen - 3, 9.5, 3, 4.2);

    if (effectiveSaw) {
      /* Jagged hot-metal saw cut edge */
      ctx.strokeStyle = '#ff8a4c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var cutX = 22 + barrelLen;
      ctx.moveTo(cutX, -10);
      ctx.lineTo(cutX + 2.5, -5);
      ctx.lineTo(cutX - 1.5, 0);
      ctx.lineTo(cutX + 2.5, 5);
      ctx.lineTo(cutX, 10);
      ctx.stroke();
    } else {
      /* Brass crowned muzzle band & front sight blade */
      ctx.fillStyle = '#c89135';
      ctx.fillRect(22 + barrelLen - 3.5, -10, 3.5, 20);
      ctx.fillStyle = '#f2c76e';
      ctx.beginPath();
      ctx.moveTo(22 + barrelLen - 9, -12.2);
      ctx.lineTo(22 + barrelLen - 1.5, -17.5);
      ctx.lineTo(22 + barrelLen - 1.5, -12.2);
      ctx.closePath();
      ctx.fill();
    }

    /* === Volumetric Muzzle Flame Cone (anchored at exact barrel tip 62 / 90, crisp 0.09s snap) === */
    if (vis.muzzleFlash > 0) {
      var fRatio = Math.min(1, vis.muzzleFlash / 0.09);
      var mx = 22 + barrelLen;
      var fLen = (vis.muzzleSawed ? 98 : 74) * (0.65 + 0.35 * fRatio);
      var fSpread = (vis.muzzleSawed ? 44 : 30) * fRatio;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var flame = ctx.createRadialGradient(mx + 12, 0, 4, mx + fLen * 0.45, 0, fLen);
      flame.addColorStop(0, 'rgba(255, 255, 240, ' + (0.95 * fRatio).toFixed(3) + ')');
      flame.addColorStop(0.35, 'rgba(255, 178, 56, ' + (0.85 * fRatio).toFixed(3) + ')');
      flame.addColorStop(0.75, 'rgba(232, 52, 46, ' + (0.55 * fRatio).toFixed(3) + ')');
      flame.addColorStop(1, 'rgba(232, 52, 46, 0)');
      ctx.fillStyle = flame;

      ctx.beginPath();
      ctx.moveTo(mx, -6);
      ctx.lineTo(mx + fLen, -fSpread);
      ctx.lineTo(mx + fLen * 0.78, -fSpread * 0.25);
      ctx.lineTo(mx + fLen * 1.15, 0);
      ctx.lineTo(mx + fLen * 0.78, fSpread * 0.25);
      ctx.lineTo(mx + fLen, fSpread);
      ctx.lineTo(mx, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawOpenLoadRitual(ctx) {
    if (vis.loadShells.length === 0 && vis.loadBannerAlpha <= 0.01 && vis.reloadGlint <= 0.01) {
      return;
    }
    var bounds = getTableBounds();
    var isShortBox = bounds.boxH < 140;
    var bw = Math.min(204, bounds.boxW - 24);
    var bh = isShortBox ? 19 : 22;
    var bx = bounds.centerX - bw * 0.5;
    var by = bounds.boxY + (isShortBox ? 5 : 8);

    if (vis.loadBannerAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = vis.loadBannerAlpha;
      ctx.fillStyle = 'rgba(12, 13, 18, 0.92)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(212, 162, 76, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#fae5b4';
      ctx.font = isShortBox ? 'bold 11px sans-serif' : 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(vis.loadBannerText, bounds.centerX, by + bh * 0.5);

      /* Subtle reload speed-up sub-hint from load 2+ when not yet fast-forwarding */
      if (state.loadIndex >= 2 && !state.reloadFastForward) {
        ctx.fillStyle = 'rgba(216, 186, 124, 0.72)';
        ctx.font = '600 9.5px sans-serif';
        var hintY = isShortBox ? (bounds.boxY + bounds.boxH - 9) : (by + bh + 7.5);
        ctx.fillText('轻点铁桌加速', bounds.centerX, hintY);
      }
      ctx.restore();
    }

    /* Brief x2.6 brass glint flash when player taps iron table to fast-forward reload */
    if (vis.reloadGlint > 0.01) {
      var gt = Math.min(1, vis.reloadGlint / 0.55);
      var gx = Math.min(bounds.boxX + bounds.boxW - 24, bx + bw + 20);
      var gy = by + bh * 0.5;
      if (gx + 18 > bounds.boxX + bounds.boxW - 4) {
        gx = bounds.centerX;
        gy = isShortBox ? (bounds.boxY + bounds.boxH - 11) : (by + bh + 8);
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, gt * 1.45);
      var pillW = 34;
      var pillH = 15;
      ctx.fillStyle = 'rgba(42, 30, 10, 0.94)';
      traceRoundedRect(ctx, gx - pillW * 0.5, gy - pillH * 0.5, pillW, pillH, 4);
      ctx.fill();
      ctx.strokeStyle = '#ffd978';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#fff2c4';
      ctx.font = '800 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×2.6', gx, gy + 0.5);
      ctx.restore();
    }

    var baseScale = isShortBox ? 0.86 : 1.02;
    var total = vis.loadShells.length;
    var spacing = Math.min(40, (bounds.boxW - 44) / Math.max(1, total));
    var startX = bounds.centerX - ((total - 1) * spacing) * 0.5;
    var lineY = bounds.boxY + (isShortBox ? 46 : 58);

    for (var i = 0; i < total; i++) {
      var sh = vis.loadShells[i];
      if (sh.mode === 'loaded') {
        continue;
      }
      if (sh.mode === 'lineup') {
        sh.x = startX + i * spacing;
        sh.y = lineY;
        sh.sx = sh.x;
        sh.sy = sh.y;
        sh.cx = bounds.centerX + (i - (total - 1) * 0.5) * 16;
        sh.cy = bounds.boxY + 28;
        sh.tx = bounds.centerX;
        sh.ty = bounds.centerY + vis.gunLoadOffsetY;
      }
      var sc = sh.mode === 'flying' ? (baseScale + 0.05 - sh.progress * 0.4) : baseScale;
      drawShellGraphic(ctx, sh.x, sh.y, sh.type, sc, sh.rot);
    }
  }

  function drawItemFx(ctx) {
    if (!vis.itemFx) {
      return;
    }
    var fx = vis.itemFx;
    /* Chain, Serum and Siphon render on the foreground FX canvas (#fx-canvas) above opaque HUD */
    if (fx.type === 'chain' || fx.type === 'serum' || fx.type === 'siphon') {
      return;
    }
    var t = Math.min(1, fx.timer / fx.duration);
    var alpha = t < 0.2 ? (t / 0.2) : (1 - (t - 0.2) / 0.8);
    var center = getGunCenter();
    var gunScale = getGunScale();

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);

    if (fx.type === 'prism') {
      /* Brass monocle lens ring descending over cylinder */
      var r = (34 + (1 - alpha) * 12) * gunScale;
      ctx.strokeStyle = fx.shell === 'live' ? '#ff646c' : (fx.shell === 'blank' ? '#58daf9' : '#f0c46c');
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = fx.shell === 'live' ? 'rgba(232, 61, 70, 0.2)' : (fx.shell === 'blank' ? 'rgba(62, 197, 232, 0.2)' : 'rgba(212, 162, 76, 0.18)');
      ctx.fill();

      if (fx.actor === 'player' && fx.shell) {
        drawShellGraphic(ctx, center.x, center.y - 38 * gunScale - t * 14, fx.shell, 1.3 * gunScale, 0);
      }
    } else if (fx.type === 'invert') {
      /* Rotating arcane brass-violet cube */
      ctx.translate(center.x, center.y);
      ctx.rotate(t * Math.PI * 1.5);
      ctx.strokeStyle = '#d08cff';
      ctx.lineWidth = 2.5;
      var sz = (24 + t * 18) * gunScale;
      ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.beginPath();
      ctx.arc(0, 0, sz * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    } else if (fx.type === 'saw') {
      /* Saw slash flash across barrel in revolver-local coordinates (tracks vis.gunAngle!) */
      ctx.translate(center.x, center.y);
      ctx.rotate(vis.gunAngle);
      ctx.strokeStyle = '#ffb559';
      ctx.lineWidth = 3;
      var slash = Math.sin(t * Math.PI * 4) * 18 * gunScale;
      ctx.beginPath();
      ctx.moveTo(60 * gunScale, -26 * gunScale + slash);
      ctx.lineTo(60 * gunScale, 26 * gunScale + slash);
      ctx.stroke();
    } else if (fx.type === 'eject') {
      /* Mechanical slide kick + ejection port flash + crisp brass bolt chevron in revolver-local coordinates */
      ctx.translate(center.x, center.y);
      ctx.rotate(vis.gunAngle);
      var kick = Math.sin(Math.min(1, t * 2.4) * Math.PI) * 6 * gunScale;
      var portColor = fx.shell === 'live' ? '255, 92, 102' : '98, 224, 252';
      var portGlow = ctx.createRadialGradient(
        -kick,
        -8 * gunScale,
        2,
        -kick,
        -8 * gunScale,
        (22 + t * 14) * gunScale
      );
      portGlow.addColorStop(0, 'rgba(255, 245, 214, ' + (0.78 * alpha).toFixed(3) + ')');
      portGlow.addColorStop(0.45, 'rgba(' + portColor + ', ' + (0.52 * alpha).toFixed(3) + ')');
      portGlow.addColorStop(1, 'rgba(' + portColor + ', 0)');
      ctx.fillStyle = portGlow;
      ctx.beginPath();
      ctx.arc(-kick, -8 * gunScale, (22 + t * 14) * gunScale, 0, Math.PI * 2);
      ctx.fill();

      /* Crisp sliding bolt rail + upward eject chevron */
      ctx.strokeStyle = '#f4cb72';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14 * gunScale - kick, -16 * gunScale);
      ctx.lineTo(12 * gunScale - kick, -16 * gunScale);
      ctx.stroke();

      var chevY = -(20 + t * 18) * gunScale;
      ctx.strokeStyle = fx.shell === 'live' ? '#ff7d84' : '#7ae6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7 * gunScale, chevY + 5 * gunScale);
      ctx.lineTo(0, chevY);
      ctx.lineTo(7 * gunScale, chevY + 5 * gunScale);
      ctx.stroke();
    } else if (fx.type === 'scramble') {
      /* Spinning notched brass ratchet wheel & centrifugal gold sweep around cylinder */
      ctx.translate(center.x, center.y);
      ctx.rotate(t * Math.PI * 4.2);
      var gr = (28 + t * 18) * gunScale;
      ctx.strokeStyle = '#f6bc58';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.stroke();
      for (var tooth = 0; tooth < 8; tooth++) {
        var ta = tooth * (Math.PI * 0.25);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * (gr - 4 * gunScale), Math.sin(ta) * (gr - 4 * gunScale));
        ctx.lineTo(Math.cos(ta) * (gr + 6 * gunScale), Math.sin(ta) * (gr + 6 * gunScale));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 236, 178, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, gr * 0.62, 0, Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSeveredBarrelPiece(ctx, cs) {
    var sc = cs.scale || 1;
    ctx.save();
    ctx.translate(cs.x, cs.y);
    ctx.rotate(cs.rot || 0);
    ctx.scale(sc, sc);
    /* Severed blued gunmetal barrel tip */
    var bg = ctx.createLinearGradient(0, -9, 0, 9);
    bg.addColorStop(0, '#626a78');
    bg.addColorStop(0.3, '#363b46');
    bg.addColorStop(0.65, '#1a1d24');
    bg.addColorStop(1, '#464d5c');
    ctx.fillStyle = bg;
    ctx.fillRect(-14, -9.5, 28, 19);
    /* Top brass vent rib */
    ctx.fillStyle = '#c99337';
    ctx.fillRect(-12, -12.2, 24, 3);
    /* Crowned brass muzzle band & front sight blade */
    ctx.fillStyle = '#c89135';
    ctx.fillRect(10.5, -10, 3.5, 20);
    ctx.fillStyle = '#f2c76e';
    ctx.beginPath();
    ctx.moveTo(5, -12.2);
    ctx.lineTo(12.5, -17.5);
    ctx.lineTo(12.5, -12.2);
    ctx.closePath();
    ctx.fill();
    /* Hot glowing saw-cut rear edge */
    ctx.strokeStyle = '#ff9852';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -9.5);
    ctx.lineTo(-12.2, -3);
    ctx.lineTo(-14.5, 3);
    ctx.lineTo(-13.5, 9.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawParticleBatch(ctx, layerName) {
    for (var i = 0; i < vis.particles.length; i++) {
      var p = vis.particles[i];
      var pLayer = p.layer || 'bg';
      if (pLayer !== layerName) {
        continue;
      }
      var ratio = 1 - (p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.max(0, ratio);
      if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * ratio, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'wisp') {
        var wr = p.r * (1.45 - ratio * 0.45);
        var wg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, wr);
        wg.addColorStop(0, p.color);
        wg.addColorStop(0.55, 'rgba(92, 232, 166, 0.14)');
        wg.addColorStop(1, 'rgba(92, 232, 166, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, wr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1.25 - ratio * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawParticlesAndCasings(ctx) {
    /* Bouncing brass/shell casings & severed barrel chunks */
    for (var c = 0; c < vis.casings.length; c++) {
      var cs = vis.casings[c];
      var ca = cs.life > cs.maxLife - 0.5 ? Math.max(0, (cs.maxLife - cs.life) / 0.5) : 1;
      ctx.save();
      ctx.globalAlpha = ca;
      if (cs.kind === 'barrelPiece') {
        drawSeveredBarrelPiece(ctx, cs);
      } else {
        drawShellGraphic(ctx, cs.x, cs.y, cs.shellType, cs.isSpent ? 0.85 : 1.0, cs.rot);
      }
      ctx.restore();
    }

    /* Tabletop background smoke & sparks */
    drawParticleBatch(ctx, 'bg');
  }

  function computeCameraTransform(w, h) {
    var shake = save.reducedShake ? 0 : (vis.trauma * vis.trauma);
    var shakeAmp = shake * 15;
    var p = vis.shakePhase;
    var sx = Math.sin(p * 1.15) * shakeAmp;
    var sy = Math.sin(p * 1.63) * shakeAmp;
    var roll = Math.sin(p * 0.85) * 0.011 * shake;
    var minDim = Math.max(1, Math.min(w, h));
    var maxDim = Math.max(w, h);
    var overscan = 1 + (shakeAmp / minDim) * 2.2 + Math.abs(roll) * (maxDim / minDim);
    /* Respect reducedShake by disabling self-tension & trigger-pull micro-zoom as well */
    var tensionZoom = save.reducedShake ? 0 : (vis.selfTension * 0.032);
    var windupZoom = (save.reducedShake || !vis.hammerWindupActive) ? 0 : (0.014 * vis.hammerPull * vis.hammerPull);
    var zoom = (1 + tensionZoom + windupZoom) * overscan;
    return { sx: sx, sy: sy, roll: roll, zoom: zoom };
  }

  function renderForegroundFx(cam) {
    if (!el.fxCtx || !el.fxCanvas) {
      return;
    }
    var fxCtx = el.fxCtx;
    var w = vis.w;
    var h = vis.h;
    fxCtx.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);

    if (state.screen !== 'playing' && state.screen !== 'act_clear' &&
        state.screen !== 'final_choice' && state.screen !== 'endless_choice') {
      return;
    }

    fxCtx.save();
    fxCtx.scale(vis.dpr, vis.dpr);

    /* Sync foreground FX canvas with main camera shake & tension zoom */
    if (cam) {
      fxCtx.translate(w * 0.5 + cam.sx, h * 0.5 + cam.sy);
      fxCtx.rotate(cam.roll);
      fxCtx.scale(cam.zoom, cam.zoom);
      fxCtx.translate(-w * 0.5, -h * 0.5);
    }

    /* 1. Foreground particles: fine serum wisps, deadwire sparks, brass chain sparks (above HUD!) */
    drawParticleBatch(fxCtx, 'fg');

    /* 2. Foreground item FX: heavy brass chain links, brass-mint serum ring & brass grapple siphon */
    if (vis.itemFx && (vis.itemFx.type === 'chain' || vis.itemFx.type === 'serum' || vis.itemFx.type === 'siphon')) {
      var fx = vis.itemFx;
      var t = Math.min(1, fx.timer / fx.duration);
      var alpha = t < 0.18 ? (t / 0.18) : (1 - (t - 0.18) / 0.82);
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, alpha);

      if (fx.type === 'chain') {
        var chainAnchor = getFighterAnchor(fx.actor === 'player' ? 'dealer' : 'player');
        var slamScale = t < 0.18 ? (1.32 - (t / 0.18) * 0.32) : 1.0;
        fxCtx.translate(chainAnchor.x, chainAnchor.y);
        fxCtx.scale(slamScale, slamScale);
        for (var k = -3; k <= 3; k++) {
          var lx = k * 19;
          var tilt = (k % 2 === 0 ? 0.22 : -0.22);
          /* Dark iron outline for contrast over HUD */
          fxCtx.strokeStyle = 'rgba(10, 8, 6, 0.88)';
          fxCtx.lineWidth = 6.5;
          fxCtx.beginPath();
          traceEllipse(fxCtx, lx, 0, 12, 5.5, tilt, 0, Math.PI * 2);
          fxCtx.stroke();
          /* Gleaming oxidized brass chain link */
          fxCtx.strokeStyle = '#f2c665';
          fxCtx.lineWidth = 3.6;
          fxCtx.beginPath();
          traceEllipse(fxCtx, lx, 0, 12, 5.5, tilt, 0, Math.PI * 2);
          fxCtx.stroke();
          /* Inner specular gleam */
          fxCtx.strokeStyle = 'rgba(255, 245, 206, 0.72)';
          fxCtx.lineWidth = 1.1;
          fxCtx.beginPath();
          traceEllipse(fxCtx, lx, -0.8, 10, 3.6, tilt, Math.PI * 1.1, Math.PI * 1.9);
          fxCtx.stroke();
        }
      } else if (fx.type === 'serum') {
        var serumAnchor = getFighterAnchor(fx.actor === 'player' ? 'player' : 'dealer');
        var sr = 14 + t * 38;
        var sg = fxCtx.createRadialGradient(serumAnchor.x, serumAnchor.y, 2, serumAnchor.x, serumAnchor.y, sr);
        sg.addColorStop(0, 'rgba(116, 246, 184, 0.34)');
        sg.addColorStop(0.55, 'rgba(82, 214, 148, 0.14)');
        sg.addColorStop(1, 'rgba(82, 214, 148, 0)');
        fxCtx.fillStyle = sg;
        fxCtx.beginPath();
        fxCtx.arc(serumAnchor.x, serumAnchor.y, sr, 0, Math.PI * 2);
        fxCtx.fill();

        /* Delicate outer brass hairline ring + inner emerald-mint ring */
        fxCtx.strokeStyle = 'rgba(232, 194, 108, 0.78)';
        fxCtx.lineWidth = 1.3;
        fxCtx.beginPath();
        fxCtx.arc(serumAnchor.x, serumAnchor.y, 14 + t * 30, 0, Math.PI * 2);
        fxCtx.stroke();

        fxCtx.strokeStyle = 'rgba(132, 250, 192, 0.72)';
        fxCtx.lineWidth = 1.8 * (1 - t * 0.45);
        fxCtx.beginPath();
        fxCtx.arc(serumAnchor.x, serumAnchor.y, 10 + t * 24, 0, Math.PI * 2);
        fxCtx.stroke();
      } else if (fx.type === 'siphon') {
        var fromA = getFighterAnchor(fx.actor === 'player' ? 'player' : 'dealer');
        var toA = getFighterAnchor(fx.actor === 'player' ? 'dealer' : 'player');
        var reach = t < 0.35 ? (t / 0.35) : (t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45));
        var hx = fromA.x + (toA.x - fromA.x) * reach;
        var hy = fromA.y + (toA.y - fromA.y) * reach;

        /* Dark outline + gleaming brass grapple cable */
        fxCtx.strokeStyle = 'rgba(10, 8, 6, 0.85)';
        fxCtx.lineWidth = 5.5;
        fxCtx.beginPath();
        fxCtx.moveTo(fromA.x, fromA.y);
        fxCtx.lineTo(hx, hy);
        fxCtx.stroke();

        fxCtx.strokeStyle = '#ff9c70';
        fxCtx.lineWidth = 2.6;
        fxCtx.setLineDash([7, 4]);
        fxCtx.beginPath();
        fxCtx.moveTo(fromA.x, fromA.y);
        fxCtx.lineTo(hx, hy);
        fxCtx.stroke();
        fxCtx.setLineDash([]);

        /* Brass claw ring at hook tip */
        fxCtx.fillStyle = '#ffd584';
        fxCtx.strokeStyle = '#24140a';
        fxCtx.lineWidth = 1.8;
        fxCtx.beginPath();
        fxCtx.arc(hx, hy, 7.5, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.stroke();
      }
      fxCtx.restore();
    }

    /* 3. Golden adrenaline blast rings on bold self-blank (pops cleanly over tabletop & HUD edges) */
    if (vis.goldHalo > 0.01) {
      var center = getGunCenter();
      var prog = 1 - vis.goldHalo;
      var hrOuter = 28 + prog * 135;
      var hrInner = 16 + prog * 88;
      fxCtx.save();
      fxCtx.globalCompositeOperation = 'lighter';
      fxCtx.strokeStyle = 'rgba(255, 216, 114, ' + (vis.goldHalo * 0.92).toFixed(3) + ')';
      fxCtx.lineWidth = 4.5 * vis.goldHalo;
      fxCtx.beginPath();
      fxCtx.arc(center.x, center.y, hrOuter, 0, Math.PI * 2);
      fxCtx.stroke();

      fxCtx.strokeStyle = 'rgba(255, 244, 198, ' + (vis.goldHalo * 0.72).toFixed(3) + ')';
      fxCtx.lineWidth = 2.2 * vis.goldHalo;
      fxCtx.beginPath();
      fxCtx.arc(center.x, center.y, hrInner, 0, Math.PI * 2);
      fxCtx.stroke();
      fxCtx.restore();
    }

    /* 4. Damage / heal / combo floating texts with crisp 0.13s impact pop-in scale */
    for (var f = 0; f < vis.floatingTexts.length; f++) {
      var ft = vis.floatingTexts[f];
      var fa = 1 - (ft.life / ft.maxLife);
      var popScale = 1;
      if (ft.life < 0.13) {
        var pt = ft.life / 0.13;
        popScale = pt < 0.65
          ? (0.45 + (pt / 0.65) * 0.77)
          : (1.22 - ((pt - 0.65) / 0.35) * 0.22);
      }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, Math.min(1, fa * 1.4));
      fxCtx.translate(ft.x, ft.y);
      fxCtx.scale(popScale, popScale);
      fxCtx.font = '900 ' + ft.size + 'px sans-serif';
      fxCtx.textAlign = 'center';
      fxCtx.textBaseline = 'middle';
      fxCtx.lineWidth = 4.5;
      fxCtx.strokeStyle = 'rgba(8, 9, 12, 0.94)';
      fxCtx.strokeText(ft.text, 0, 0);
      fxCtx.fillStyle = ft.color;
      fxCtx.fillText(ft.text, 0, 0);
      fxCtx.restore();
    }

    fxCtx.restore();
  }

  function drawTensionAndFlashOverlays(ctx, w, h) {
    /* Crimson vignette strictly gated on active gameplay so deadwire NEVER leaks onto Title/Overlays */
    var isPlaying = (state.screen === 'playing');
    var deadwirePulse = (isPlaying && state.playerDeadwired) ? (0.32 + 0.14 * Math.sin(vis.time * 5.2)) : 0;
    var tension = isPlaying
      ? Math.max(vis.selfTension, deadwirePulse, vis.playerHitPulse * 0.85)
      : 0;
    if (tension > 0.01) {
      var vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(180, 18, 28, 0)');
      vig.addColorStop(1, 'rgba(196, 18, 30, ' + Math.min(0.68, tension * 0.62).toFixed(3) + ')');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    /* High-contrast impact burst flash (soft radial border tint when reducedFlash is enabled) */
    if (state.screen !== 'title' && vis.flashAlpha > 0.005) {
      ctx.save();
      if (save.reducedFlash) {
        var borderGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
        borderGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        borderGrad.addColorStop(1, vis.flashColor);
        ctx.globalAlpha = Math.min(0.24, vis.flashAlpha);
        ctx.fillStyle = borderGrad;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.globalAlpha = vis.flashAlpha;
        ctx.fillStyle = vis.flashColor;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  /* ==================== Main Loop ==================== */
  var lastTime = 0;

  function stepSimulation(dt) {
    /* Pause truly freezes the entire simulation (timers, hitStop, loadShells, itemFx, particles, casings, gunAngle) */
    if (state.paused) {
      return;
    }

    vis.time += dt;

    /* Real-time trauma decay, shake phase & hit-stop BEFORE state.tasks so gameplay tasks freeze crisply on impact */
    vis.trauma = save.reducedShake ? 0 : Math.max(0, vis.trauma - dt * 1.9);
    vis.shakePhase += dt * 42;

    if (vis.hitStop > 0) {
      vis.hitStop = Math.max(0, vis.hitStop - dt);
      vis.flashAlpha = Math.max(0, vis.flashAlpha - dt * 2.2);
      return;
    }

    /* Pause-aware timers & toast/speech decay */
    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) {
        hideToast();
      }
    }
    if (state.speechTimer > 0) {
      state.speechTimer -= dt;
      if (state.speechTimer <= 0) {
        hideSpeech();
      }
    }

    /* Smooth #chips-value roll over 0.35s */
    if (vis.chipsRollTime < vis.chipsRollDur) {
      vis.chipsRollTime = Math.min(vis.chipsRollDur, vis.chipsRollTime + dt);
      var rt = vis.chipsRollTime / vis.chipsRollDur;
      var easeOut = 1 - Math.pow(1 - rt, 3);
      var nextVal = Math.round(vis.chipsRollFrom + (vis.chipsRollTarget - vis.chipsRollFrom) * easeOut);
      if (nextVal !== vis.chipsDisplay) {
        vis.chipsDisplay = nextVal;
        if (el.chipsValue) {
          el.chipsValue.textContent = formatNumber(nextVal);
        }
      }
    } else if (vis.chipsDisplay !== vis.chipsRollTarget) {
      vis.chipsDisplay = vis.chipsRollTarget;
      if (el.chipsValue) {
        el.chipsValue.textContent = formatNumber(vis.chipsDisplay);
      }
    }

    /* Run due scheduled tasks (accelerated when player taps table to speed up reload) */
    var taskDt = (state.phase === 'loading' && state.reloadFastForward) ? (dt * 2.6) : dt;
    var i = 0;
    while (i < state.tasks.length) {
      state.tasks[i].remaining -= taskDt;
      if (state.tasks[i].remaining <= 0) {
        var task = state.tasks.splice(i, 1)[0];
        task.fn();
      } else {
        i++;
      }
    }

    vis.flashAlpha = Math.max(0, vis.flashAlpha - dt * 3.4);
    vis.dealerFlinch = Math.max(0, vis.dealerFlinch - dt * 3.2);
    vis.playerHitPulse = Math.max(0, vis.playerHitPulse - dt * 2.1);
    vis.muzzleFlash = Math.max(0, vis.muzzleFlash - dt);
    vis.goldHalo = Math.max(0, vis.goldHalo - dt * 1.45);
    vis.reloadGlint = Math.max(0, vis.reloadGlint - dt);

    /* 120Hz sub-stepped recoil spring (k=420, c=24) — rock-solid at 20-120fps */
    var maxSubDt = 0.0083;
    var springSteps = Math.max(1, Math.ceil(dt / maxSubDt));
    var subDt = dt / springSteps;

    if (Math.abs(vis.gunRecoil) > 0.04 || Math.abs(vis.gunRecoilVel) > 0.4) {
      for (var rs = 0; rs < springSteps; rs++) {
        var recoilForce = -420 * vis.gunRecoil - 24 * vis.gunRecoilVel;
        vis.gunRecoilVel += recoilForce * subDt;
        vis.gunRecoil += vis.gunRecoilVel * subDt;
      }
      if (Math.abs(vis.gunRecoil) <= 0.04 && Math.abs(vis.gunRecoilVel) <= 0.4) {
        vis.gunRecoil = 0;
        vis.gunRecoilVel = 0;
      }
    } else {
      vis.gunRecoil = 0;
      vis.gunRecoilVel = 0;
    }

    /* Smooth 180ms hammer-cock easing (easeInQuad 0 -> 1) + tiny brass sear spark near t=0.85 */
    if (vis.hammerWindupActive) {
      vis.hammerWindupTime = Math.min(vis.hammerWindupDur, vis.hammerWindupTime + dt);
      var ht = vis.hammerWindupDur > 0 ? (vis.hammerWindupTime / vis.hammerWindupDur) : 1;
      vis.hammerPull = ht * ht;
      if (ht >= 0.85 && !vis.hammerSearSparked) {
        vis.hammerSearSparked = true;
        var searCenter = getGunCenter();
        var searScale = getGunScale();
        var cosA = Math.cos(vis.gunAngle);
        var sinA = Math.sin(vis.gunAngle);
        var hx = searCenter.x + (cosA * -26 - sinA * -9) * searScale;
        var hy = searCenter.y + (sinA * -26 + cosA * -9) * searScale;
        spawnSparks(hx, hy, 5, '#ffe399', 105, 'bg');
      }
    }

    /* Smooth revolver vertical nudge during open-load ritual */
    var tableBounds = getTableBounds();
    var wantLoadOffset = (state.screen === 'playing' && state.phase === 'loading') ? (tableBounds.boxH < 140 ? 22 : 18) : 0;
    vis.gunLoadOffsetY += (wantLoadOffset - vis.gunLoadOffsetY) * Math.min(1, dt * 10);
    if (Math.abs(wantLoadOffset - vis.gunLoadOffsetY) < 0.15) {
      vis.gunLoadOffsetY = wantLoadOffset;
    }

    /* Crimson tension target (self-aim OR menacing dealer aim at player) */
    var dealerAimingPlayer = (state.screen === 'playing' && state.turn === 'dealer' &&
      (state.phase === 'dealer_turn' || state.phase === 'firing') && state.dealerAimTarget === 'player');
    var wantTension = 0;
    if (state.screen === 'playing' && state.phase === 'player_turn' && state.armedTarget === 'player') {
      wantTension = 0.78;
    } else if (dealerAimingPlayer) {
      wantTension = 0.82 + 0.12 * Math.sin(vis.time * 12);
    }
    vis.selfTension += (wantTension - vis.selfTension) * Math.min(1, dt * 6);

    /* 120Hz sub-stepped rotational spring (2x stiffer during hammer windup to prevent 180-deg aim-switch desync) */
    var stiffness = vis.hammerWindupActive ? 280 : 135;
    var damping = vis.hammerWindupActive ? 24 : 16;
    for (var as = 0; as < springSteps; as++) {
      var diff = vis.gunTargetAngle - vis.gunAngle;
      vis.gunAngleVel += (diff * stiffness - vis.gunAngleVel * damping) * subDt;
      vis.gunAngle += vis.gunAngleVel * subDt;
    }

    /* Inertial cylinder spin */
    if (Math.abs(vis.cylinderSpinVel) > 0.05) {
      vis.cylinderAngle += vis.cylinderSpinVel * dt;
      vis.cylinderSpinVel *= Math.pow(0.03, dt);
    } else {
      vis.cylinderSpinVel = 0;
    }

    /* Update flying load shells along quadratic Bezier */
    var flySpeed = (state.phase === 'loading' && state.reloadFastForward) ? 10.5 : 4.4;
    for (var s = 0; s < vis.loadShells.length; s++) {
      var sh = vis.loadShells[s];
      if (sh.mode === 'flying') {
        sh.progress = Math.min(1, sh.progress + dt * flySpeed);
        var u = 1 - sh.progress;
        sh.x = u * u * sh.sx + 2 * u * sh.progress * sh.cx + sh.progress * sh.progress * sh.tx;
        sh.y = u * u * sh.sy + 2 * u * sh.progress * sh.cy + sh.progress * sh.progress * sh.ty;
        sh.rot = sh.progress * Math.PI * 1.6;
        if (sh.progress >= 1) {
          sh.mode = 'loaded';
          vis.cylinderAngle += Math.PI / 3;
          spawnSparks(sh.tx, sh.ty, 6, sh.type === 'live' ? '#ff6a72' : '#6be0fc', 95);
        }
      }
    }

    /* Update steam wisps */
    for (var stIdx = 0; stIdx < vis.steam.length; stIdx++) {
      var st = vis.steam[stIdx];
      st.x += (st.vx + Math.sin(vis.time * 0.6 + st.phase) * 0.006) * dt;
      st.y += st.vy * dt;
      if (st.y < -0.05) {
        st.y = 0.42;
        st.x = 0.1 + Math.random() * 0.8;
      }
    }

    /* Frame-rate-independent damping factors */
    var dt60 = dt * 60;
    var sparkDrag = Math.pow(0.96, dt60);
    var smokeDrag = Math.pow(0.94, dt60);
    var floorDrag = Math.pow(0.82, dt60);
    var floorRotDrag = Math.pow(0.78, dt60);
    var floatDrag = Math.pow(0.94, dt60);

    /* Update particles */
    for (var p = vis.particles.length - 1; p >= 0; p--) {
      var pt = vis.particles[p];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        vis.particles.splice(p, 1);
        continue;
      }
      if (pt.kind === 'wisp') {
        pt.x += (pt.vx + Math.sin(vis.time * 5 + (pt.phase || 0)) * 14) * dt;
        pt.y += pt.vy * dt;
        pt.vx *= smokeDrag;
        pt.vy *= smokeDrag;
      } else {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.kind === 'spark') {
          pt.vy += 320 * dt;
          pt.vx *= sparkDrag;
        } else {
          pt.vx *= smokeDrag;
          pt.vy *= smokeDrag;
        }
      }
    }

    /* Update bouncing casings & severed barrel chunks + physical iron-table bounce foley */
    for (var c = vis.casings.length - 1; c >= 0; c--) {
      var cs = vis.casings[c];
      cs.life += dt;
      if (cs.life >= cs.maxLife) {
        vis.casings.splice(c, 1);
        continue;
      }
      cs.vy += 580 * dt;
      cs.x += cs.vx * dt;
      cs.y += cs.vy * dt;
      cs.rot += cs.vrot * dt;
      if (cs.y >= cs.floorY) {
        cs.y = cs.floorY;
        if (cs.bounces < 2) {
          cs.vy = -cs.vy * 0.42;
          cs.vx *= 0.66;
          cs.vrot *= 0.62;
          cs.bounces += 1;
          Audio.playCasingClink(cs.bounces);
        } else {
          cs.vy = 0;
          cs.vx *= floorDrag;
          cs.vrot *= floorRotDrag;
        }
      }
    }

    /* Update floating texts */
    for (var f = vis.floatingTexts.length - 1; f >= 0; f--) {
      var ft = vis.floatingTexts[f];
      ft.life += dt;
      ft.y += ft.vy * dt;
      ft.vy *= floatDrag;
      if (ft.life >= ft.maxLife) {
        vis.floatingTexts.splice(f, 1);
      }
    }

    /* Update item FX */
    if (vis.itemFx) {
      vis.itemFx.timer += dt;
      if (vis.itemFx.timer >= vis.itemFx.duration) {
        vis.itemFx = null;
      }
    }
  }

  function renderFrame() {
    var ctx = el.ctx;
    var w = vis.w;
    var h = vis.h;

    ctx.save();
    ctx.scale(vis.dpr, vis.dpr);

    /* Base dark charcoal fill */
    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, w, h);

    /* Shared camera transform synced between #stage-canvas and #fx-canvas */
    var cam = computeCameraTransform(w, h);

    ctx.save();
    ctx.translate(w * 0.5 + cam.sx, h * 0.5 + cam.sy);
    ctx.rotate(cam.roll);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-w * 0.5, -h * 0.5);

    drawDealerPortrait(ctx, w, h);
    drawGaslampAndSteam(ctx, w, h);
    if (state.screen !== 'title') {
      drawIronTabletop(ctx, w, h);
    }
    if (state.screen === 'playing' || state.screen === 'act_clear' || state.screen === 'final_choice' || state.screen === 'endless_choice') {
      drawBrassRevolver(ctx);
      drawOpenLoadRitual(ctx);
      drawItemFx(ctx);
      drawParticlesAndCasings(ctx);
    }

    ctx.restore();

    drawTensionAndFlashOverlays(ctx, w, h);
    ctx.restore();
    renderForegroundFx(cam);
  }

  var rafId = null;

  function startLoop() {
    if (rafId !== null || document.hidden) {
      return;
    }
    lastTime = 0;
    rafId = global.requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) {
      if (typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(rafId);
      }
      rafId = null;
    }
    lastTime = 0;
  }

  function loop(ts) {
    rafId = null;
    if (document.hidden) {
      lastTime = 0;
      return;
    }
    if (!lastTime) {
      lastTime = ts;
    }
    var dt = Math.min(0.05, Math.max(0.001, (ts - lastTime) / 1000));
    lastTime = ts;

    stepSimulation(dt);
    renderFrame();
    rafId = global.requestAnimationFrame(loop);
  }

  /* ==================== Event Bindings & Keyboard Support ==================== */
  function getEventClientPoint(evt) {
    if (evt && evt.touches && evt.touches.length > 0) {
      return { x: evt.touches[0].clientX, y: evt.touches[0].clientY };
    }
    if (evt && typeof evt.clientX === 'number' && typeof evt.clientY === 'number') {
      return { x: evt.clientX, y: evt.clientY };
    }
    return null;
  }

  function bindDown(node, handler) {
    if (!node) {
      return;
    }
    if (HAS_POINTER) {
      node.addEventListener('pointerdown', function (evt) {
        if (evt && evt.pointerType === 'mouse' && evt.button !== 0) {
          return;
        }
        handler(evt);
      });
      return;
    }
    var lastTouchTs = 0;
    node.addEventListener('touchstart', function (evt) {
      lastTouchTs = Date.now();
      handler(evt);
    }, false);
    node.addEventListener('mousedown', function (evt) {
      if (Date.now() - lastTouchTs < 500) {
        return;
      }
      handler(evt);
    }, false);
  }

  function bindPress(node, onDown, onUp) {
    if (!node) {
      return;
    }
    if (HAS_POINTER) {
      node.addEventListener('pointerdown', onDown);
      node.addEventListener('pointerup', onUp);
      node.addEventListener('pointercancel', onUp);
      node.addEventListener('pointerleave', onUp);
      return;
    }
    var lastTouchTs = 0;
    node.addEventListener('touchstart', function (evt) {
      lastTouchTs = Date.now();
      onDown(evt);
    }, false);
    node.addEventListener('touchend', onUp, false);
    node.addEventListener('touchcancel', onUp, false);
    node.addEventListener('mousedown', function (evt) {
      if (Date.now() - lastTouchTs < 500) {
        return;
      }
      onDown(evt);
    }, false);
    node.addEventListener('mouseup', onUp, false);
    node.addEventListener('mouseleave', onUp, false);
  }

  function bindTactilePress(node) {
    if (!node) {
      return;
    }
    var onDown = function () {
      if (node.disabled) {
        return;
      }
      Audio.unlock();
      if (node.className.indexOf('is-pressed') === -1) {
        node.className += ' is-pressed';
      }
    };
    var onUp = function () {
      node.className = node.className.replace(/\s*is-pressed/g, '');
    };
    bindPress(node, onDown, onUp);
  }

  function bindEvents() {
    global.addEventListener('resize', resizeCanvas);
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          stopLoop();
        } else {
          startLoop();
        }
      });
    }
    global.addEventListener('pagehide', stopLoop);
    global.addEventListener('pageshow', startLoop);
    global.addEventListener('blur', stopLoop);
    global.addEventListener('focus', startLoop);

    /* Tap iron table during open-load to fast-forward, or tap centerpiece revolver while armed to pull trigger */
    bindDown(el.canvas, function (evt) {
      if (state.screen !== 'playing' || state.paused || state.archiveOpen) {
        return;
      }
      if (state.phase === 'loading' && !state.reloadFastForward) {
        Audio.unlock();
        state.reloadFastForward = true;
        vis.reloadGlint = 0.55;
        Audio.playUiClick();
        return;
      }
      if (state.phase === 'player_turn' && state.turn === 'player' && state.armedTarget !== null) {
        var pt = getEventClientPoint(evt);
        if (!pt || !el.canvas) {
          return;
        }
        var rect = el.canvas.getBoundingClientRect();
        var tx = pt.x - rect.left;
        var ty = pt.y - rect.top;
        var bounds = getTableBounds();
        var center = getGunCenter();
        var hitR = Math.max(78, 98 * getGunScale(bounds));
        var dx = tx - center.x;
        var dy = ty - center.y;
        if ((dx * dx + dy * dy <= hitR * hitR) ||
            (tx >= bounds.boxX && tx <= bounds.boxX + bounds.boxW && ty >= bounds.boxY && ty <= bounds.boxY + bounds.boxH)) {
          Audio.unlock();
          confirmPlayerFire();
        }
      }
    });

    bindTactilePress(el.btnAimDealer);
    bindTactilePress(el.btnAimSelf);
    bindTactilePress(el.btnWager);

    bindDown(el.playerItems, function (evt) {
      var btn = evt.target;
      while (btn && btn !== el.playerItems && !btn.getAttribute('data-slot')) {
        btn = btn.parentNode;
      }
      if (btn && btn !== el.playerItems && !btn.disabled) {
        Audio.unlock();
        if (btn.className.indexOf('is-pressed') === -1) {
          btn.className += ' is-pressed';
        }
        var clearPress = function () {
          btn.className = btn.className.replace(/\s*is-pressed/g, '');
          if (HAS_POINTER) {
            btn.removeEventListener('pointerup', clearPress);
            btn.removeEventListener('pointercancel', clearPress);
            btn.removeEventListener('pointerleave', clearPress);
          } else {
            btn.removeEventListener('touchend', clearPress, false);
            btn.removeEventListener('touchcancel', clearPress, false);
            btn.removeEventListener('mouseup', clearPress, false);
            btn.removeEventListener('mouseleave', clearPress, false);
          }
        };
        if (HAS_POINTER) {
          btn.addEventListener('pointerup', clearPress);
          btn.addEventListener('pointercancel', clearPress);
          btn.addEventListener('pointerleave', clearPress);
        } else {
          btn.addEventListener('touchend', clearPress, false);
          btn.addEventListener('touchcancel', clearPress, false);
          btn.addEventListener('mouseup', clearPress, false);
          btn.addEventListener('mouseleave', clearPress, false);
        }
      }
    });

    el.btnStartStory.addEventListener('click', startStoryPrologue);
    el.btnStartEndless.addEventListener('click', startEndlessRun);
    el.btnOpenArchive.addEventListener('click', openArchive);
    el.btnTitleSettings.addEventListener('click', openPause);

    el.btnPrologueGo.addEventListener('click', startNewStoryRun);

    el.btnMuteQuick.addEventListener('click', function () {
      Audio.unlock();
      save.muted = !save.muted;
      Data.saveProgress(save);
      syncSettingsUi();
      if (!save.muted) {
        Audio.playUiClick();
      }
    });
    el.btnPause.addEventListener('click', openPause);

    el.btnAimDealer.addEventListener('click', function () {
      selectPlayerTarget('dealer');
    });
    el.btnAimSelf.addEventListener('click', function () {
      selectPlayerTarget('player');
    });
    if (el.btnWager) {
      el.btnWager.addEventListener('click', togglePlayerWager);
    }

    /* Player item delegation + desktop hover description */
    el.playerItems.addEventListener('click', function (evt) {
      var btn = evt.target;
      while (btn && btn !== el.playerItems && !btn.getAttribute('data-slot')) {
        btn = btn.parentNode;
      }
      if (!btn || btn === el.playerItems) {
        return;
      }
      var idx = parseInt(btn.getAttribute('data-slot'), 10);
      if (!isNaN(idx)) {
        usePlayerItem(idx);
      }
    });

    el.playerItems.addEventListener('mouseover', function (evt) {
      var btn = evt.target;
      while (btn && btn !== el.playerItems && !btn.getAttribute('data-item-id')) {
        btn = btn.parentNode;
      }
      if (btn && btn !== el.playerItems) {
        var iid = btn.getAttribute('data-item-id');
        if (iid && Data.ITEMS[iid]) {
          el.itemDescBar.textContent = Data.ITEMS[iid].name + '：' + Data.ITEMS[iid].desc;
        }
      }
    });

    /* Dealer item tap-to-inspect */
    el.dealerItems.addEventListener('click', function (evt) {
      var btn = evt.target;
      while (btn && btn !== el.dealerItems && !btn.getAttribute('data-dealer-item')) {
        btn = btn.parentNode;
      }
      if (btn && btn !== el.dealerItems) {
        var did = btn.getAttribute('data-dealer-item');
        if (did && Data.ITEMS[did]) {
          Audio.unlock();
          Audio.playUiClick();
          showToast('庄家持有【' + Data.ITEMS[did].name + '】：' + Data.ITEMS[did].miniHint, 'gold', 1700);
        }
      }
    });

    /* Act Clear */
    el.btnNextAct.addEventListener('click', function () {
      Audio.playUiClick();
      beginAct(state.act + 1);
    });

    /* Final Endgame Choice */
    el.btnChoiceCashout.addEventListener('click', function () {
      Audio.playCashoutEnding();
      triggerEnding('safe_exit', null);
    });
    el.btnChoiceDouble.addEventListener('click', startFinalDuel);

    /* Endless Choice */
    el.btnEndlessCashout.addEventListener('click', function () {
      Audio.playCashoutEnding();
      triggerEndlessCashout();
    });
    el.btnEndlessContinue.addEventListener('click', function () {
      Audio.playUiClick();
      state.endlessRound += 1;
      beginAct(state.endlessRound);
    });

    /* Ending Actions */
    el.btnEndingReplay.addEventListener('click', function () {
      if (state.endlessMode) {
        startEndlessRun();
      } else {
        startNewStoryRun();
      }
    });
    el.btnEndingEndless.addEventListener('click', startEndlessRun);
    el.btnEndingHome.addEventListener('click', function () {
      Audio.playUiClick();
      returnToTitle();
    });

    /* Archive Tabs & Close (including dimmed backdrop tap) */
    el.btnCloseArchive.addEventListener('click', closeArchive);
    el.modalArchive.addEventListener('click', function (evt) {
      if (evt.target === el.modalArchive && state.archiveOpen) {
        closeArchive();
      }
    });
    el.tabEndings.addEventListener('click', function () {
      Audio.playUiClick();
      state.archiveTab = 'endings';
      el.tabEndings.className = 'tab-btn active';
      el.tabItems.className = 'tab-btn';
      renderArchiveContent();
    });
    el.tabItems.addEventListener('click', function () {
      Audio.playUiClick();
      state.archiveTab = 'items';
      el.tabItems.className = 'tab-btn active';
      el.tabEndings.className = 'tab-btn';
      renderArchiveContent();
    });

    /* Pause & Settings (including dimmed backdrop tap) */
    el.btnClosePause.addEventListener('click', closePause);
    el.btnResume.addEventListener('click', closePause);
    el.modalPause.addEventListener('click', function (evt) {
      if (evt.target === el.modalPause && state.paused) {
        closePause();
      }
    });
    el.toggleMute.addEventListener('click', function () {
      Audio.unlock();
      save.muted = !save.muted;
      Data.saveProgress(save);
      syncSettingsUi();
      if (!save.muted) {
        Audio.playUiClick();
      }
    });
    el.toggleFlash.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      save.reducedFlash = !save.reducedFlash;
      Data.saveProgress(save);
      syncSettingsUi();
    });
    el.toggleShake.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      save.reducedShake = !save.reducedShake;
      Data.saveProgress(save);
      syncSettingsUi();
    });
    el.btnRestartRun.addEventListener('click', function () {
      state.paused = false;
      el.modalPause.className = 'overlay-screen modal-backdrop hidden';
      if (state.endlessMode) {
        startEndlessRun();
      } else {
        startNewStoryRun();
      }
    });
    el.btnQuitHome.addEventListener('click', function () {
      Audio.playUiClick();
      returnToTitle();
    });

    /* Full Desktop Keyboard Controls: 1-6 items, W/Up dealer, S/Down self, Space/Enter fire, Esc pause */
    global.addEventListener('keydown', function (evt) {
      if (evt.repeat) {
        return;
      }

      var key = evt.key || '';
      var code = evt.keyCode || 0;

      if (key === 'Escape' || code === 27) {
        evt.preventDefault();
        if (state.archiveOpen) {
          closeArchive();
        } else if (state.paused) {
          closePause();
        } else {
          openPause();
        }
        return;
      }

      if (state.paused || state.archiveOpen) {
        return;
      }

      if (state.screen === 'title' && (key === ' ' || key === 'Enter' || code === 13 || code === 32)) {
        var activeEl = document.activeElement;
        if (!activeEl || activeEl === document.body || activeEl === el.btnStartStory || !el.screenTitle.contains(activeEl)) {
          evt.preventDefault();
          startStoryPrologue();
          return;
        }
      }

      if (state.screen === 'prologue' && (key === ' ' || key === 'Enter' || code === 13 || code === 32)) {
        evt.preventDefault();
        startNewStoryRun();
        return;
      }

      if (state.screen === 'act_clear' && (key === ' ' || key === 'Enter' || code === 13 || code === 32)) {
        evt.preventDefault();
        beginAct(state.act + 1);
        return;
      }

      if (state.screen === 'final_choice') {
        if (key === '1' || code === 49) {
          evt.preventDefault();
          Audio.unlock();
          Audio.playCashoutEnding();
          triggerEnding('safe_exit', null);
          return;
        }
        if (key === '2' || code === 50) {
          evt.preventDefault();
          startFinalDuel();
          return;
        }
      }

      if (state.screen === 'endless_choice') {
        if (key === '1' || code === 49) {
          evt.preventDefault();
          Audio.unlock();
          Audio.playCashoutEnding();
          triggerEndlessCashout();
          return;
        }
        if (key === '2' || code === 50) {
          evt.preventDefault();
          Audio.unlock();
          Audio.playUiClick();
          state.endlessRound += 1;
          beginAct(state.endlessRound);
          return;
        }
      }

      if (state.screen !== 'playing' || state.phase !== 'player_turn' || state.turn !== 'player') {
        return;
      }

      /* 1..6 -> Use item slot 0..5 */
      if (key >= '1' && key <= '6') {
        evt.preventDefault();
        usePlayerItem(parseInt(key, 10) - 1);
        return;
      }

      /* E -> Toggle Blind Black-Pact Wager */
      if (key === 'e' || key === 'E' || code === 69) {
        evt.preventDefault();
        togglePlayerWager();
        return;
      }

      /* W / ArrowUp -> Aim at Dealer */
      if (key === 'w' || key === 'W' || key === 'ArrowUp' || code === 38) {
        evt.preventDefault();
        if (state.armedTarget !== 'dealer') {
          selectPlayerTarget('dealer');
        }
        return;
      }

      /* S / ArrowDown -> Aim at Self */
      if (key === 's' || key === 'S' || key === 'ArrowDown' || code === 40) {
        evt.preventDefault();
        if (state.armedTarget !== 'player') {
          selectPlayerTarget('player');
        }
        return;
      }

      /* Space / Enter -> Confirm pull trigger */
      if (key === ' ' || key === 'Enter' || code === 32 || code === 13) {
        evt.preventDefault();
        confirmPlayerFire();
      }
    });
  }

  /* ==================== Bootstrap ==================== */
  function init() {
    initDom();
    initDealerAsset();
    initSteam();
    resizeCanvas();
    syncSettingsUi();
    syncTitleUi();
    setVisibleScreen('title');
    bindEvents();
    renderFrame();
    startLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

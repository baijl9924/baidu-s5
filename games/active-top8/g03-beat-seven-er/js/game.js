/* ==========================================================================
   《第七拍急诊》 - Main Game Engine, Pixel-Art Ward & ECG Canvas Renderer
   Strict ES5 compatible | Zero drift | Full touch/keyboard support
   ========================================================================== */
(function (global) {
  'use strict';

  var Songs = global.BeatSevenSongs;
  var Audio = global.BeatSevenAudio;

  var STORAGE_KEY = 'beat_seven_er_save_v1';
  var MAX_HP = 6;
  var PRO_MAX_HP = 5;
  var PERFECT_SEC = 0.070;
  var OK_SEC = 0.145;
  var PRO_PERFECT_SEC = 0.052;
  var PRO_OK_SEC = 0.110;
  var EARLY_MISS_SEC = 0.240;
  var OFFSET_MIN_MS = -120;
  var OFFSET_MAX_MS = 180;

  function getActiveMaxHp() {
    return (saveState && saveState.settings && saveState.settings.proMode) ? PRO_MAX_HP : MAX_HP;
  }

  function getPerfectSec() {
    return (saveState && saveState.settings && saveState.settings.proMode) ? PRO_PERFECT_SEC : PERFECT_SEC;
  }

  function getOkSec() {
    return (saveState && saveState.settings && saveState.settings.proMode) ? PRO_OK_SEC : OK_SEC;
  }

  /* ==================== PERSISTENCE (appInfo.rights GATE + SAFE MEMORY) ==================== */
  var memoryFallbackStore = {};

  function hasStorageRight() {
    try {
      var info = global.appInfo;
      if (!info || typeof info !== 'object' || !Array.isArray(info.rights)) {
        return false;
      }
      var i;
      for (i = 0; i < info.rights.length; i++) {
        if (info.rights[i] === 4) {
          return true;
        }
      }
    } catch (e) {
      return false;
    }
    return false;
  }

  function getAllowedStorage() {
    if (!hasStorageRight()) {
      return null;
    }
    try {
      var st = global.localStorage;
      if (st && typeof st.getItem === 'function' && typeof st.setItem === 'function') {
        return st;
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function safeLoadData() {
    var raw = null;
    var st = getAllowedStorage();
    if (st) {
      try {
        raw = st.getItem(STORAGE_KEY);
      } catch (e) {
        raw = null;
      }
    }
    if (!raw && memoryFallbackStore.hasOwnProperty(STORAGE_KEY)) {
      raw = memoryFallbackStore[STORAGE_KEY];
    }
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e2) {
      return null;
    }
  }

  function safeSaveData(obj) {
    var str = '';
    try {
      str = JSON.stringify(obj);
      memoryFallbackStore[STORAGE_KEY] = str;
    } catch (e) {
      return;
    }
    var st = getAllowedStorage();
    if (st) {
      try {
        st.setItem(STORAGE_KEY, str);
      } catch (e2) {
        /* Storage unavailable or quota exceeded - memory copy already saved */
      }
    }
  }

  /* ==================== STATE ==================== */
  var saveState = {
    settings: {
      muted: false,
      reduceShake: false,
      reduceGlitch: false,
      reduceFlash: false,
      proMode: false,
      offsetMs: 0
    },
    records: {},
    unlockedEnding: null,
    act5Revealed: false,
    nextStoryAct: 0
  };

  var state = {
    screen: 'title', /* 'title' | 'story' | 'playing' | 'result' | 'ending' */
    paused: false,
    modalStack: null, /* 'musicbox' | 'settings' | null */
    settingsReturnTo: null, /* 'title' | 'pause' */

    actIndex: 0,
    activeSong: null,
    hp: MAX_HP,
    prevHp: MAX_HP,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectStreak: 0,
    overdriveTier: 0, /* 0: normal | 1: x1.5 (streak>=3) | 2: x2.0 (streak>=6) */
    overdriveHeals: 0,
    lastDefibHintMode: '',
    perfectCount: 0,
    okCount: 0,
    missCount: 0,
    judgedCount: 0,
    songFinished: false,
    failingOut: false,
    failBufferTimer: 0,
    failFlatlineTime: 0,
    failFlatlineBeat: 1.0,
    endingId: null,
    resultNextTarget: 0,
    resultNextIsEnding: false,

    /* Visual animation & juice state */
    lastBeatInt: -99,
    lastBpm: 0,
    lastInputPerfMs: 0,
    lastFlashPerfMs: -9999,
    tempoCalloutText: '',
    tempoCalloutColor: '#38e4ff',
    tempoCalloutTimer: 0,
    beatPulse: 0,
    heartScaleX: 1,
    heartScaleY: 1,
    heartVelX: 0,
    heartVelY: 0,
    trauma: 0,
    shakeClock: 0,
    hitStopTimer: 0,
    frozenVisualSongTime: 0,
    flashColor: null,
    flashBorderColor: null,
    flashAlpha: 0,
    expressionOverride: null,
    expressionTimer: 0,
    padPressTimer: 0,
    particles: [],
    rings: [],
    floatTexts: [],
    shards: [],
    crackFlashes: [],
    curtainSlide: null,
    hitMarkers: [],
    bullseyeStamps: [],
    perfectSpikes: [],
    titleAnimTime: 0,
    lastFrameTs: 0
  };

  /* ==================== DOM REFS ==================== */
  var el = {};

  function cacheDom() {
    el.screenTitle = document.getElementById('screen-title');
    el.screenPlay = document.getElementById('screen-play');
    el.titleCanvas = document.getElementById('title-ecg-canvas');
    el.titleProgressText = document.getElementById('title-ward-status');
    el.btnProMode = document.getElementById('btn-pro-mode');
    el.titlePips = document.getElementById('title-patient-pips');
    el.btnStartDuty = document.getElementById('btn-start-duty');
    el.btnStartLabel = document.getElementById('btn-start-label');
    el.btnOpenMusicbox = document.getElementById('btn-open-musicbox');
    el.btnOpenSettings = document.getElementById('btn-open-settings');
    el.btnTitleSettings = document.getElementById('btn-title-settings');

    el.hudActCode = document.getElementById('hud-act-code');
    el.hudActName = document.getElementById('hud-act-name');
    el.hudMechanicTag = document.getElementById('hud-mechanic-tag');
    el.hudBpmLed = document.getElementById('hud-bpm-led');
    el.hudBpmVal = document.getElementById('hud-bpm-val');
    el.hudHpBar = document.getElementById('hud-hp-bar');
    el.hpCells = [];
    el.btnHudMute = document.getElementById('btn-hud-mute');
    el.btnHudPause = document.getElementById('btn-hud-pause');
    el.gameCanvas = document.getElementById('game-canvas');
    el.hudCombo = document.getElementById('hud-combo');
    el.hudSync = document.getElementById('hud-sync');
    el.hudProgress = document.getElementById('hud-progress');
    el.btnDefib = document.getElementById('btn-defib');
    el.defibHintText = document.getElementById('defib-hint-text');

    el.overlayStory = document.getElementById('overlay-story');
    el.storyActBadge = document.getElementById('story-act-badge');
    el.storyBpmBadge = document.getElementById('story-bpm-badge');
    el.storyPortrait = document.getElementById('story-portrait-canvas');
    el.storyTitle = document.getElementById('story-title');
    el.storyMechanicDesc = document.getElementById('story-mechanic-desc');
    el.storyLines = document.getElementById('story-lines');
    el.btnStoryBack = document.getElementById('btn-story-back');
    el.btnStoryStart = document.getElementById('btn-story-start');

    el.overlayPause = document.getElementById('overlay-pause');
    el.pauseReasonTag = document.getElementById('pause-reason-tag');
    el.pauseActTitle = document.getElementById('pause-act-title');
    el.btnPauseResume = document.getElementById('btn-pause-resume');
    el.btnPauseRestart = document.getElementById('btn-pause-restart');
    el.btnPauseSettings = document.getElementById('btn-pause-settings');
    el.btnPauseHome = document.getElementById('btn-pause-home');

    el.overlayResult = document.getElementById('overlay-result');
    el.resultStatusPill = document.getElementById('result-status-pill');
    el.resultActName = document.getElementById('result-act-name');
    el.resultGradeStamp = document.getElementById('result-grade-stamp');
    el.resSync = document.getElementById('res-sync');
    el.resCombo = document.getElementById('res-combo');
    el.resPerfect = document.getElementById('res-perfect');
    el.resOther = document.getElementById('res-other');
    el.resultPortrait = document.getElementById('result-portrait-canvas');
    el.echoLabel = document.getElementById('echo-label');
    el.echoSub = document.getElementById('echo-sub');
    el.resultEchoText = document.getElementById('result-echo-text');
    el.btnResRetry = document.getElementById('btn-res-retry');
    el.btnResHome = document.getElementById('btn-res-home');
    el.btnResNext = document.getElementById('btn-res-next');

    el.overlayEnding = document.getElementById('overlay-ending');
    el.endingTierBadge = document.getElementById('ending-tier-badge');
    el.endingAvgBadge = document.getElementById('ending-avg-badge');
    el.endingCanvas = document.getElementById('ending-scene-canvas');
    el.endingTitle = document.getElementById('ending-title');
    el.endingDesc = document.getElementById('ending-desc');
    el.endingRibbon = document.getElementById('ending-act-ribbon');
    el.btnEndingMusicbox = document.getElementById('btn-ending-musicbox');
    el.btnEndingHome = document.getElementById('btn-ending-home');

    el.overlayMusicbox = document.getElementById('overlay-musicbox');
    el.musicboxList = document.getElementById('musicbox-list');
    el.musicboxEndingBar = document.getElementById('musicbox-ending-bar');
    el.musicboxEndingLabel = document.getElementById('musicbox-ending-label');
    el.btnMusicboxViewEnding = document.getElementById('btn-musicbox-view-ending');
    el.btnMusicboxClose = document.getElementById('btn-musicbox-close');

    el.overlaySettings = document.getElementById('overlay-settings');
    el.btnSettingsClose = document.getElementById('btn-settings-close');
    el.btnSettingsDone = document.getElementById('btn-settings-done');
    el.setProBtn = document.getElementById('set-pro-btn');
    el.setSoundBtn = document.getElementById('set-sound-btn');
    el.setShakeBtn = document.getElementById('set-shake-btn');
    el.setGlitchBtn = document.getElementById('set-glitch-btn');
    el.setFlashBtn = document.getElementById('set-flash-btn');
    el.setOffsetVal = document.getElementById('set-offset-val');
    el.setOffsetGroup = document.getElementById('set-offset-group');
    el.btnOffsetMinus = document.getElementById('btn-offset-minus');
    el.btnOffsetReset = document.getElementById('btn-offset-reset');
    el.btnOffsetPlus = document.getElementById('btn-offset-plus');
  }

  /* ==================== PIXEL-ART PORTRAIT ENGINE (24x24) ==================== */
  var PORTRAIT_PALETTES = {
    chen: {
      bg: '#1b2b3e',
      bgAccent: '#263c54',
      hair: '#2a3342',
      hairHi: '#425066',
      hat: '#1f4e79',
      hatDark: '#12314f',
      hatBadge: '#f7b754',
      skin: '#f3c39b',
      skinShade: '#d89f74',
      skinHi: '#fbd8ba',
      coat: '#2d4a63',
      coatDark: '#1d3448',
      shirt: '#f7b754',
      accent: '#2ef2a4',
      glasses: false,
      style: 'cap'
    },
    xiaoman: {
      bg: '#2b2034',
      bgAccent: '#3d2d4a',
      hair: '#241a30',
      hairHi: '#46355a',
      hat: null,
      hatDark: null,
      hatBadge: '#ff8da1',
      skin: '#fbd4ba',
      skinShade: '#e3ae8d',
      skinHi: '#ffe5d3',
      coat: '#fff4e3',
      coatDark: '#e2d2bc',
      shirt: '#d16b7c',
      accent: '#38e4ff',
      glasses: false,
      style: 'bob'
    },
    gu: {
      bg: '#2b241b',
      bgAccent: '#3f3426',
      hair: '#dde6ef',
      hairHi: '#f4f8fc',
      hat: null,
      hatDark: null,
      hatBadge: '#ffd166',
      skin: '#efc4a2',
      skinShade: '#d29e78',
      skinHi: '#f8d7bc',
      coat: '#6c584c',
      coatDark: '#514138',
      shirt: '#f7b754',
      accent: '#ffd166',
      glasses: true,
      style: 'elder'
    },
    azhe: {
      bg: '#181c36',
      bgAccent: '#252b52',
      hair: '#1b2030',
      hairHi: '#343e59',
      hat: '#ff5666',
      hatDark: '#c83444',
      hatBadge: '#38e4ff',
      skin: '#f2c199',
      skinShade: '#d69c72',
      skinHi: '#fbd5b6',
      coat: '#203254',
      coatDark: '#14213a',
      shirt: '#38e4ff',
      accent: '#ff5666',
      glasses: false,
      style: 'street'
    },
    doctor: {
      bg: '#132d3b',
      bgAccent: '#1c4254',
      hair: '#1e2a38',
      hairHi: '#3a4e66',
      hat: null,
      hatDark: null,
      hatBadge: '#2ef2a4',
      skin: '#f8cfb1',
      skinShade: '#dda782',
      skinHi: '#ffe1ca',
      coat: '#f4f9ff',
      coatDark: '#cfddec',
      shirt: '#1ea884',
      accent: '#2ef2a4',
      glasses: false,
      style: 'doctor'
    }
  };

  function pxRect(ctx, ox, oy, unit, gx, gy, gw, gh, color) {
    var x0 = Math.round(ox + gx * unit);
    var y0 = Math.round(oy + gy * unit);
    var x1 = Math.round(ox + (gx + gw) * unit);
    var y1 = Math.round(oy + (gy + gh) * unit);
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  }

  function drawPixelPortrait(ctx, id, expression, x, y, size, bouncePx) {
    var pal = PORTRAIT_PALETTES[id] || PORTRAIT_PALETTES.chen;
    var u = size / 24;
    var by = y + (bouncePx || 0);

    ctx.save();
    /* Soft card background with subtle pixel ambient band */
    ctx.fillStyle = pal.bg;
    ctx.fillRect(x, y, size, size);
    pxRect(ctx, x, y, u, 0, 0, 24, 9, pal.bgAccent);
    pxRect(ctx, x, y, u, 0, 0, 24, 1, 'rgba(255,255,255,0.12)');

    /* Shoulders, coat silhouette & collar */
    pxRect(ctx, x, by, u, 3, 19, 18, 5, pal.coat);
    pxRect(ctx, x, by, u, 4, 18, 16, 2, pal.coat);
    pxRect(ctx, x, by, u, 3, 22, 3, 2, pal.coatDark);
    pxRect(ctx, x, by, u, 18, 22, 3, 2, pal.coatDark);
    pxRect(ctx, x, by, u, 9, 18, 6, 6, pal.shirt);
    pxRect(ctx, x, by, u, 10, 17, 4, 2, pal.skinShade);

    /* Character signature outfit & props */
    if (pal.style === 'doctor') {
      /* Coat lapels + stethoscope + golden chestpiece */
      pxRect(ctx, x, by, u, 7, 18, 2, 5, pal.coatDark);
      pxRect(ctx, x, by, u, 15, 18, 2, 5, pal.coatDark);
      pxRect(ctx, x, by, u, 8, 18, 1, 4, '#7b97b3');
      pxRect(ctx, x, by, u, 15, 18, 1, 4, '#7b97b3');
      pxRect(ctx, x, by, u, 9, 21, 6, 1, '#7b97b3');
      pxRect(ctx, x, by, u, 15, 21, 2, 2, '#ffd166');
    } else if (pal.style === 'bob') {
      /* Conservatory scarf ribbon + wooden cello scroll peeking right */
      pxRect(ctx, x, by, u, 9, 19, 6, 2, '#e87a8c');
      pxRect(ctx, x, by, u, 20, 9, 3, 14, '#a4572c');
      pxRect(ctx, x, by, u, 21, 9, 1, 14, '#c77442');
      pxRect(ctx, x, by, u, 20, 7, 3, 2, '#ffd166');
      pxRect(ctx, x, by, u, 19, 10, 1, 1, '#3a2216');
      pxRect(ctx, x, by, u, 23, 11, 1, 1, '#3a2216');
    } else if (pal.style === 'elder') {
      /* Warm knit vest + antique brass pocket watch chain */
      pxRect(ctx, x, by, u, 14, 20, 4, 3, '#ffd166');
      pxRect(ctx, x, by, u, 15, 21, 2, 1, '#fff3c4');
      pxRect(ctx, x, by, u, 12, 19, 2, 1, '#d9a441');
    } else if (pal.style === 'street') {
      /* Neon hoodie drawstrings & glowing collar stripe */
      pxRect(ctx, x, by, u, 7, 18, 2, 2, pal.hat);
      pxRect(ctx, x, by, u, 15, 18, 2, 2, pal.hat);
      pxRect(ctx, x, by, u, 10, 20, 1, 3, '#ffffff');
      pxRect(ctx, x, by, u, 13, 20, 1, 3, '#ffffff');
    } else if (pal.style === 'cap') {
      /* Taxi driver jacket collar */
      pxRect(ctx, x, by, u, 7, 18, 2, 2, pal.coatDark);
      pxRect(ctx, x, by, u, 15, 18, 2, 2, pal.coatDark);
    }

    /* Hair back layer */
    if (pal.style === 'bob') {
      pxRect(ctx, x, by, u, 4, 5, 16, 13, pal.hair);
      pxRect(ctx, x, by, u, 3, 8, 2, 9, pal.hair);
      pxRect(ctx, x, by, u, 19, 8, 2, 9, pal.hair);
    } else if (pal.style === 'elder') {
      pxRect(ctx, x, by, u, 5, 4, 14, 9, pal.hair);
      pxRect(ctx, x, by, u, 4, 7, 2, 5, pal.hair);
      pxRect(ctx, x, by, u, 18, 7, 2, 5, pal.hair);
    } else {
      pxRect(ctx, x, by, u, 5, 4, 14, 8, pal.hair);
    }

    /* Refined rounded facial silhouette & ears */
    pxRect(ctx, x, by, u, 6, 7, 12, 8, pal.skin);
    pxRect(ctx, x, by, u, 7, 15, 10, 2, pal.skin);
    pxRect(ctx, x, by, u, 9, 17, 6, 1, pal.skin);
    /* Subtle brow/cheek highlight & chin shading */
    pxRect(ctx, x, by, u, 7, 8, 10, 2, pal.skinHi);
    pxRect(ctx, x, by, u, 8, 16, 8, 1, pal.skinShade);
    /* Ears */
    pxRect(ctx, x, by, u, 5, 10, 1, 3, pal.skinShade);
    pxRect(ctx, x, by, u, 18, 10, 1, 3, pal.skinShade);

    /* Front hair, bangs & headwear */
    if (pal.style === 'cap') {
      pxRect(ctx, x, by, u, 5, 3, 14, 4, pal.hat);
      pxRect(ctx, x, by, u, 6, 2, 12, 1, pal.hat);
      pxRect(ctx, x, by, u, 3, 6, 18, 2, pal.hatDark);
      pxRect(ctx, x, by, u, 10, 3, 4, 2, pal.hatBadge);
      /* Kindly driver sideburns & light stubble */
      pxRect(ctx, x, by, u, 6, 8, 1, 2, pal.hair);
      pxRect(ctx, x, by, u, 17, 8, 1, 2, pal.hair);
      pxRect(ctx, x, by, u, 8, 15, 8, 2, 'rgba(60,40,30,0.16)');
    } else if (pal.style === 'street') {
      /* Backwards coral cap + cyan visor badge + angled bangs */
      pxRect(ctx, x, by, u, 5, 3, 13, 4, pal.hat);
      pxRect(ctx, x, by, u, 6, 2, 11, 1, pal.hat);
      pxRect(ctx, x, by, u, 17, 5, 4, 2, pal.hatDark);
      pxRect(ctx, x, by, u, 9, 4, 5, 2, pal.hatBadge);
      pxRect(ctx, x, by, u, 6, 7, 4, 2, pal.hair);
      pxRect(ctx, x, by, u, 15, 7, 3, 1, pal.hair);
      pxRect(ctx, x, by, u, 8, 7, 2, 1, pal.hairHi);
    } else if (pal.style === 'bob') {
      pxRect(ctx, x, by, u, 5, 4, 14, 3, pal.hair);
      pxRect(ctx, x, by, u, 6, 7, 3, 2, pal.hair);
      pxRect(ctx, x, by, u, 15, 7, 3, 2, pal.hair);
      pxRect(ctx, x, by, u, 9, 7, 2, 1, pal.hair);
      pxRect(ctx, x, by, u, 7, 5, 5, 1, pal.hairHi);
      /* Pink conservatory hairpin */
      pxRect(ctx, x, by, u, 15, 6, 3, 1, pal.hatBadge);
    } else if (pal.style === 'elder') {
      pxRect(ctx, x, by, u, 6, 3, 12, 4, pal.hair);
      pxRect(ctx, x, by, u, 8, 4, 6, 1, pal.hairHi);
      pxRect(ctx, x, by, u, 6, 7, 2, 2, pal.hair);
      pxRect(ctx, x, by, u, 16, 7, 2, 2, pal.hair);
    } else {
      /* Neat doctor hair with soft parted bangs */
      pxRect(ctx, x, by, u, 5, 3, 14, 4, pal.hair);
      pxRect(ctx, x, by, u, 7, 4, 5, 1, pal.hairHi);
      pxRect(ctx, x, by, u, 6, 7, 3, 2, pal.hair);
      pxRect(ctx, x, by, u, 15, 7, 3, 2, pal.hair);
      pxRect(ctx, x, by, u, 10, 7, 2, 1, pal.hair);
    }

    /* Expressive Facial Features (24x24 precision!) */
    var eyeColor = '#141e2b';
    var browColor = (pal.style === 'elder') ? '#c4d0dc' : '#4a3224';

    if (expression === 'distressed') {
      /* Worried upward-slanted brows */
      pxRect(ctx, x, by, u, 7, 10, 2, 1, browColor);
      pxRect(ctx, x, by, u, 9, 9, 1, 1, browColor);
      pxRect(ctx, x, by, u, 15, 10, 2, 1, browColor);
      pxRect(ctx, x, by, u, 14, 9, 1, 1, browColor);
      /* Tense squeezed > < eyes */
      pxRect(ctx, x, by, u, 7, 11, 2, 1, eyeColor);
      pxRect(ctx, x, by, u, 8, 12, 2, 1, eyeColor);
      pxRect(ctx, x, by, u, 15, 11, 2, 1, eyeColor);
      pxRect(ctx, x, by, u, 14, 12, 2, 1, eyeColor);
      /* Tense open gasp mouth */
      pxRect(ctx, x, by, u, 10, 14, 4, 2, '#9c3b47');
      pxRect(ctx, x, by, u, 11, 15, 2, 1, '#d96b77');
      /* Cyan pixel sweat drop */
      pxRect(ctx, x, by, u, 19, 8, 1, 2, '#5ae5ff');
      pxRect(ctx, x, by, u, 18, 9, 1, 2, '#5ae5ff');
      pxRect(ctx, x, by, u, 19, 9, 1, 1, '#d4fbff');
    } else if (expression === 'smiling') {
      /* Soft relaxed happy brows */
      pxRect(ctx, x, by, u, 7, 9, 3, 1, browColor);
      pxRect(ctx, x, by, u, 14, 9, 3, 1, browColor);
      /* Crisp curved ^ ^ smiling eyes */
      pxRect(ctx, x, by, u, 7, 12, 1, 1, eyeColor);
      pxRect(ctx, x, by, u, 8, 11, 2, 1, eyeColor);
      pxRect(ctx, x, by, u, 10, 12, 1, 1, eyeColor);
      pxRect(ctx, x, by, u, 13, 12, 1, 1, eyeColor);
      pxRect(ctx, x, by, u, 14, 11, 2, 1, eyeColor);
      pxRect(ctx, x, by, u, 16, 12, 1, 1, eyeColor);
      /* Rosy warm cheeks */
      pxRect(ctx, x, by, u, 6, 13, 2, 1, 'rgba(255, 105, 130, 0.58)');
      pxRect(ctx, x, by, u, 16, 13, 2, 1, 'rgba(255, 105, 130, 0.58)');
      /* Radiant curved smile */
      pxRect(ctx, x, by, u, 9, 14, 6, 1, '#a93b49');
      pxRect(ctx, x, by, u, 10, 15, 4, 1, '#ff8f9d');
    } else {
      /* Stabilizing: bright focused eyes with white specular catchlights */
      pxRect(ctx, x, by, u, 7, 9, 3, 1, browColor);
      pxRect(ctx, x, by, u, 14, 9, 3, 1, browColor);
      pxRect(ctx, x, by, u, 8, 11, 2, 2, eyeColor);
      pxRect(ctx, x, by, u, 14, 11, 2, 2, eyeColor);
      pxRect(ctx, x, by, u, 8, 11, 1, 1, '#ffffff');
      pxRect(ctx, x, by, u, 14, 11, 1, 1, '#ffffff');
      /* Calm gentle smile */
      pxRect(ctx, x, by, u, 10, 15, 4, 1, '#8c4b44');
    }

    /* Grandpa Gu round brass spectacles */
    if (pal.glasses) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = Math.max(1, u * 0.9);
      ctx.strokeRect(x + 6.4 * u, by + 10.2 * u, 4.4 * u, 3.6 * u);
      ctx.strokeRect(x + 13.2 * u, by + 10.2 * u, 4.4 * u, 3.6 * u);
      pxRect(ctx, x, by, u, 11, 11, 2, 1, '#ffd166');
    }

    ctx.restore();
  }

  /* Spoiler-free mystery silhouette + glowing pulse emblem for Act 5 before reveal */
  function drawMysteryPortrait(ctx, x, y, size) {
    var u = size / 24;
    ctx.save();
    ctx.fillStyle = '#0f2236';
    ctx.fillRect(x, y, size, size);
    pxRect(ctx, x, y, u, 0, 0, 24, 10, '#17324e');
    pxRect(ctx, x, y, u, 0, 0, 24, 1, 'rgba(255, 209, 102, 0.25)');

    /* Soft shadowed silhouette */
    pxRect(ctx, x, y, u, 4, 19, 16, 5, '#19354d');
    pxRect(ctx, x, y, u, 6, 17, 12, 3, '#19354d');
    pxRect(ctx, x, y, u, 7, 5, 10, 10, '#19354d');
    pxRect(ctx, x, y, u, 8, 4, 8, 2, '#1f415e');

    /* Glowing golden-emerald question mark emblem */
    pxRect(ctx, x, y, u, 9, 6, 6, 2, '#ffd166');
    pxRect(ctx, x, y, u, 8, 7, 2, 2, '#ffd166');
    pxRect(ctx, x, y, u, 14, 7, 2, 3, '#ffd166');
    pxRect(ctx, x, y, u, 11, 10, 4, 2, '#ffd166');
    pxRect(ctx, x, y, u, 11, 12, 2, 2, '#ffd166');
    pxRect(ctx, x, y, u, 11, 15, 2, 2, '#2ef2a4');

    /* Glowing ECG pulse line across chest */
    pxRect(ctx, x, y, u, 2, 21, 5, 1, 'rgba(46, 242, 164, 0.65)');
    pxRect(ctx, x, y, u, 7, 20, 2, 1, '#2ef2a4');
    pxRect(ctx, x, y, u, 9, 18, 2, 4, '#2ef2a4');
    pxRect(ctx, x, y, u, 11, 21, 2, 2, '#ffd166');
    pxRect(ctx, x, y, u, 13, 21, 9, 1, 'rgba(46, 242, 164, 0.65)');
    ctx.restore();
  }

  /* ==================== HELPERS ==================== */
  function isAct5Revealed() {
    if (saveState.act5Revealed) return true;
    if (saveState.records.act5 && saveState.records.act5.cleared) return true;
    var i;
    for (i = 0; i < 4; i++) {
      var rec = saveState.records[Songs.ACTS[i].id];
      if (!rec || !rec.cleared) {
        return false;
      }
    }
    return true;
  }

  function prefersReducedMotion() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }
  function calcSyncRate() {
    if (!state.activeSong || state.judgedCount === 0) {
      return 100;
    }
    var raw = ((state.perfectCount * 1.0 + state.okCount * 0.65) / state.judgedCount) * 100;
    var r = Math.round(raw);
    if (r < 0) r = 0;
    if (r > 100) r = 100;
    return r;
  }

  function calcFinalSyncRate() {
    if (!state.activeSong || !state.activeSong.notes.length) return 0;
    var total = state.activeSong.notes.length;
    var raw = ((state.perfectCount * 1.0 + state.okCount * 0.65) / total) * 100;
    var r = Math.round(raw);
    if (r < 0) r = 0;
    if (r > 100) r = 100;
    return r;
  }

  function gradeFromSync(sync, missedAny) {
    if (sync >= 100 && !missedAny) return 'S+';
    if (sync >= 92) return 'S';
    if (sync >= 82) return 'A';
    if (sync >= 70) return 'B';
    return 'C';
  }

  function determineEnding() {
    var sum = 0;
    var count = 0;
    var clearedAll = true;
    var firstUncleared = -1;
    var i;
    for (i = 0; i < Songs.ACTS.length; i++) {
      var rec = saveState.records[Songs.ACTS[i].id];
      if (rec && rec.cleared) {
        sum += rec.bestSync;
        count++;
      } else {
        clearedAll = false;
        if (firstUncleared === -1) {
          firstUncleared = i;
        }
      }
    }
    var avg = count > 0 ? Math.round(sum / count) : 0;
    var endingId = null;
    if (clearedAll) {
      endingId = 'grit';
      if (avg >= 88) {
        endingId = 'true';
      } else if (avg >= 72) {
        endingId = 'warm';
      }
    }
    return {
      endingId: endingId,
      avgSync: avg,
      clearedCount: count,
      clearedAll: clearedAll,
      firstUncleared: firstUncleared
    };
  }

  function recomputeStoryProgress() {
    var endRes = determineEnding();
    if (!endRes.clearedAll) {
      saveState.nextStoryAct = (endRes.firstUncleared !== -1) ? endRes.firstUncleared : 0;
      saveState.unlockedEnding = null;
      state.endingId = null;
    } else {
      saveState.nextStoryAct = 0;
      saveState.unlockedEnding = endRes.endingId;
      state.endingId = endRes.endingId;
    }
    return endRes;
  }

  function isPhraseJudged(song, phraseIndex) {
    if (!song || !song.notes) return false;
    var ni;
    for (ni = 0; ni < song.notes.length; ni++) {
      if (song.notes[ni].phraseIndex === phraseIndex && song.notes[ni].judged) {
        return true;
      }
    }
    return false;
  }

  function syncCanvasDpr(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.round(rect.width);
    var cssH = Math.round(rect.height);
    if (cssW < 10 || cssH < 10) return null;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var targetW = Math.round(cssW * dpr);
    var targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: cssW, h: cssH, dpr: dpr };
  }

  function getCurrentExpression() {
    if (state.expressionTimer > 0 && state.expressionOverride) {
      return state.expressionOverride;
    }
    if (!state.activeSong) return 'stabilizing';
    if (state.hp <= 2) return 'distressed';
    var total = state.activeSong.notes.length || 1;
    var progress = state.judgedCount / total;
    if (progress >= 0.62 && state.combo >= 2) return 'smiling';
    if (progress >= 0.25 || state.combo >= 2) return 'stabilizing';
    return 'distressed';
  }

  function setOverlayOpen(node, open) {
    if (!node) return;
    if (open) {
      node.classList.add('overlay-open');
      node.setAttribute('aria-hidden', 'false');
    } else {
      node.classList.remove('overlay-open');
      node.setAttribute('aria-hidden', 'true');
    }
  }

  function closeAllOverlays() {
    setOverlayOpen(el.overlayStory, false);
    setOverlayOpen(el.overlayPause, false);
    setOverlayOpen(el.overlayResult, false);
    setOverlayOpen(el.overlayEnding, false);
    setOverlayOpen(el.overlayMusicbox, false);
    setOverlayOpen(el.overlaySettings, false);
    state.modalStack = null;
  }

  function showScreen(name) {
    el.screenTitle.classList.remove('screen-active');
    el.screenPlay.classList.remove('screen-active');
    if (name === 'title') {
      el.screenTitle.classList.add('screen-active');
    } else {
      el.screenPlay.classList.add('screen-active');
    }
  }

  /* ==================== UI REFRESH ==================== */
  function ensureHpCells() {
    if (!el.hudHpBar) return;
    var capHp = getActiveMaxHp();
    if (el.hpCells && el.hpCells.length === capHp) return;
    el.hudHpBar.innerHTML = '';
    el.hpCells = [];
    var i;
    for (i = 0; i < capHp; i++) {
      var cell = document.createElement('span');
      cell.className = 'hp-cell hp-high';
      el.hudHpBar.appendChild(cell);
      el.hpCells.push(cell);
    }
  }

  function syncMuteIcon() {
    if (!el.btnHudMute) return;
    if (saveState.settings.muted) {
      el.btnHudMute.classList.add('is-muted');
      el.btnHudMute.setAttribute('aria-label', '取消静音');
    } else {
      el.btnHudMute.classList.remove('is-muted');
      el.btnHudMute.setAttribute('aria-label', '静音');
    }
  }

  function refreshTitleUI() {
    var cleared = 0;
    var act5Visible = isAct5Revealed();
    var html = '';
    var i;
    for (i = 0; i < Songs.ACTS.length; i++) {
      var act = Songs.ACTS[i];
      var rec = saveState.records[act.id];
      var isDone = !!(rec && rec.cleared);
      if (isDone) cleared++;
      var isMystery = (i === 4 && !act5Visible);
      var pipCls = 'patient-pip' + (isDone ? ' pip-cleared' : (isMystery ? ' pip-mystery' : ''));
      var pid = isMystery ? 'mystery' : act.portraitId;
      var pname = isMystery ? '破晓末诊' : act.patientName;
      var pgrade = isDone ? rec.bestGrade : (isMystery ? '？？？' : act.code);

      html += '<div class="' + pipCls + '">';
      html += '<canvas class="pip-avatar" data-portrait="' + pid + '" data-done="' + (isDone ? '1' : '0') + '" width="48" height="48"></canvas>';
      html += '<span class="pip-name">' + pname + '</span>';
      html += '<span class="pip-grade">' + pgrade + '</span>';
      html += '</div>';
    }
    el.titlePips.innerHTML = html;

    var avatars = el.titlePips.querySelectorAll('.pip-avatar');
    for (i = 0; i < avatars.length; i++) {
      var av = avatars[i];
      var aCtx = av.getContext('2d');
      aCtx.imageSmoothingEnabled = false;
      var avPid = av.getAttribute('data-portrait');
      var doneFlag = av.getAttribute('data-done') === '1';
      if (avPid === 'mystery') {
        drawMysteryPortrait(aCtx, 0, 0, 48);
      } else {
        drawPixelPortrait(aCtx, avPid, doneFlag ? 'smiling' : 'stabilizing', 0, 0, 48, 0);
      }
    }

    el.titleProgressText.textContent = '已治愈 ' + cleared + ' / 5';
    if (el.btnProMode) {
      var isPro = !!saveState.settings.proMode;
      el.btnProMode.textContent = isPro ? '主治 ±52ms ★' : '标准值班';
      el.btnProMode.className = 'mode-switch-btn' + (isPro ? ' is-pro' : '');
      el.btnProMode.setAttribute('aria-pressed', isPro ? 'true' : 'false');
    }

    if (cleared === 0) {
      el.btnStartLabel.textContent = '开始夜班值守';
    } else if (cleared < 5) {
      var nextIdx = Math.min(4, saveState.nextStoryAct);
      el.btnStartLabel.textContent = (nextIdx === 4) ? '进入破晓终章' : ('继续值守 · 第' + (nextIdx + 1) + '幕');
    } else {
      el.btnStartLabel.textContent = '重温夜班全程';
    }
  }

  function triggerComboMilestoneBounce() {
    if (!el.hudCombo) return;
    el.hudCombo.classList.remove('combo-pop');
    void el.hudCombo.offsetWidth;
    el.hudCombo.classList.add('combo-pop');
  }

  function refreshHud() {
    if (!state.activeSong) return;
    ensureHpCells();
    el.hudActCode.textContent = state.activeSong.code;
    el.hudActName.textContent = state.activeSong.shortName;
    el.hudMechanicTag.textContent = saveState.settings.proMode
      ? ('主治 ±52ms · ' + state.activeSong.mechanicTag)
      : state.activeSong.mechanicTag;
    el.hudCombo.textContent = state.overdriveTier >= 2
      ? (state.combo + ' ×2')
      : (state.overdriveTier === 1 ? (state.combo + ' ×1.5') : String(state.combo));
    if (state.overdriveTier >= 1) {
      el.hudCombo.classList.add('tel-overdrive');
    } else {
      el.hudCombo.classList.remove('tel-overdrive');
    }
    el.hudSync.textContent = calcSyncRate() + '%';
    el.hudProgress.textContent = state.judgedCount + '/' + state.activeSong.notes.length;
    syncMuteIcon();

    var capHp = getActiveMaxHp();
    var hpTier = (state.hp >= Math.max(4, capHp - 1)) ? 'hp-high' : ((state.hp >= 3) ? 'hp-mid' : 'hp-low');
    var lostJustNow = (state.hp < state.prevHp);
    var i;
    for (i = 0; i < capHp; i++) {
      var cell = el.hpCells[i];
      if (!cell) continue;
      if (i >= state.hp) {
        if (lostJustNow && i < state.prevHp) {
          cell.className = 'hp-cell hp-lost';
          void cell.offsetWidth;
          cell.className = 'hp-cell hp-lost hp-shatter';
        } else if (cell.className.indexOf('hp-shatter') === -1) {
          cell.className = 'hp-cell hp-lost';
        }
      } else {
        cell.className = 'hp-cell ' + hpTier;
      }
    }
    state.prevHp = state.hp;
  }

  function refreshSettingsUI() {
    var s = saveState.settings;
    if (el.setProBtn) {
      el.setProBtn.textContent = s.proMode ? '主治 ±52ms' : '标准值班';
      el.setProBtn.className = 'toggle-btn' + (s.proMode ? ' toggle-on' : '');
    }
    el.setSoundBtn.textContent = s.muted ? '静音' : '开启';
    el.setSoundBtn.className = 'toggle-btn' + (s.muted ? '' : ' toggle-on');

    el.setShakeBtn.textContent = s.reduceShake ? '开启' : '关闭';
    el.setShakeBtn.className = 'toggle-btn' + (s.reduceShake ? ' toggle-on' : '');
    if (document.body) {
      if (s.reduceShake) {
        document.body.classList.add('reduce-shake');
      } else {
        document.body.classList.remove('reduce-shake');
      }
    }

    el.setGlitchBtn.textContent = s.reduceGlitch ? '开启' : '关闭';
    el.setGlitchBtn.className = 'toggle-btn' + (s.reduceGlitch ? ' toggle-on' : '');

    if (el.setFlashBtn) {
      el.setFlashBtn.textContent = s.reduceFlash ? '开启' : '关闭';
      el.setFlashBtn.className = 'toggle-btn' + (s.reduceFlash ? ' toggle-on' : '');
    }

    var formattedOffset = (s.offsetMs > 0 ? '+' : '') + s.offsetMs + 'ms';
    el.setOffsetVal.textContent = formattedOffset;

    if (el.btnOffsetReset) {
      el.btnOffsetReset.textContent = (s.offsetMs === 0) ? '0ms · 默认' : (formattedOffset + ' · 归零');
      el.btnOffsetReset.className = 'offset-btn offset-center-btn' + (s.offsetMs === 0 ? ' offset-active' : '');
    }
    if (el.btnOffsetMinus) {
      el.btnOffsetMinus.disabled = (s.offsetMs <= OFFSET_MIN_MS);
    }
    if (el.btnOffsetPlus) {
      el.btnOffsetPlus.disabled = (s.offsetMs >= OFFSET_MAX_MS);
    }
    syncMuteIcon();
  }

  function refreshMusicboxUI() {
    var act5Visible = isAct5Revealed();
    var html = '';
    var i;
    for (i = 0; i < Songs.ACTS.length; i++) {
      var act = Songs.ACTS[i];
      var rec = saveState.records[act.id];
      var done = !!(rec && rec.cleared);
      var isMystery = (i === 4 && !act5Visible);
      var cardTitle = isMystery ? '凌晨五点 · 未知急诊' : act.shortName;
      var cardMeta = isMystery ? '破晓终章 · 治愈前四位后揭晓真容' : (act.bpmLabel + ' · ' + act.mechanicTag);
      var numBg = isMystery ? '#f7b754' : act.accentColor;

      html += '<button class="case-card' + (done ? ' case-cleared' : (isMystery ? ' case-mystery' : '')) + '" data-act="' + i + '" type="button">';
      html += '<div class="case-card-left">';
      html += '<span class="case-num" style="background:' + numBg + ';">' + act.code + '</span>';
      html += '<div class="case-info">';
      html += '<span class="case-card-title">' + cardTitle + '</span>';
      html += '<span class="case-card-meta">' + cardMeta + '</span>';
      html += '</div></div>';
      html += '<div class="case-card-right">';
      if (done) {
        html += '<span class="case-grade-pill">' + rec.bestGrade + '</span>';
        html += '<span class="case-sync-text">最高 ' + rec.bestSync + '%</span>';
      } else if (isMystery) {
        html += '<span class="case-grade-pill" style="color:#ffd166;">？？？</span>';
        html += '<span class="case-sync-text">提前探诊</span>';
      } else {
        html += '<span class="case-grade-pill" style="color:#98b4ce;">接诊</span>';
        html += '<span class="case-sync-text">自由体验</span>';
      }
      html += '</div></button>';
    }
    el.musicboxList.innerHTML = html;

    if (saveState.unlockedEnding && Songs.ENDINGS[saveState.unlockedEnding]) {
      var endObj = Songs.ENDINGS[saveState.unlockedEnding];
      el.musicboxEndingBar.style.display = 'flex';
      el.musicboxEndingLabel.textContent = '已解锁结局：《' + endObj.title + '》';
    } else {
      el.musicboxEndingBar.style.display = 'none';
    }
  }

  function blurFocusedControl() {
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    } catch (e) {}
  }

  /* ==================== FLOW TRANSITIONS ==================== */
  function goToTitle() {
    Audio.stopSong();
    Audio.stopEndingTheme();
    Audio.setBlackoutSoftening(false);
    state.screen = 'title';
    state.paused = false;
    state.failingOut = false;
    state.failBufferTimer = 0;
    state.activeSong = null;
    closeAllOverlays();
    showScreen('title');
    refreshTitleUI();
    blurFocusedControl();
  }

  function openStoryForAct(actIndex) {
    Audio.stopSong();
    Audio.stopEndingTheme();
    Audio.setBlackoutSoftening(false);
    state.actIndex = actIndex;
    state.screen = 'story';
    state.paused = false;
    if (actIndex === 4 && !saveState.act5Revealed) {
      saveState.act5Revealed = true;
      safeSaveData(saveState);
    }
    var act = Songs.getAct(actIndex);

    closeAllOverlays();
    showScreen('play');
    state.activeSong = Songs.cloneActForPlay(actIndex);
    resetRunStats();
    refreshHud();
    resizeGameCanvas();

    el.storyActBadge.textContent = '第 ' + act.code + ' 幕 · 病房接诊速写';
    el.storyBpmBadge.textContent = act.bpmLabel + ' · ' + act.genreLabel;
    el.storyTitle.textContent = act.title;
    el.storyMechanicDesc.textContent = act.mechanicDesc;

    var linesHtml = '';
    var i;
    for (i = 0; i < act.storyLines.length; i++) {
      var line = act.storyLines[i];
      linesHtml += '<div class="dialog-line' + (line.isDoctor ? ' dialog-doctor' : '') + '">';
      linesHtml += '<span class="dialog-speaker">' + line.speaker + '：</span>' + line.text;
      linesHtml += '</div>';
    }
    el.storyLines.innerHTML = linesHtml;

    var pCtx = el.storyPortrait.getContext('2d');
    pCtx.imageSmoothingEnabled = false;
    drawPixelPortrait(pCtx, act.portraitId, 'distressed', 0, 0, 96, 0);

    setOverlayOpen(el.overlayStory, true);
    blurFocusedControl();
  }

  function clearDefibPadClasses() {
    if (!el.btnDefib) return;
    el.btnDefib.classList.remove('pad-hit-perfect');
    el.btnDefib.classList.remove('pad-hit-ok');
    el.btnDefib.classList.remove('pad-hit-miss');
    el.btnDefib.classList.remove('pad-hit-neutral');
  }

  function setDefibPadState(cls, durationSec) {
    if (!el.btnDefib) return;
    clearDefibPadClasses();
    if (cls === 'pad-hit-miss') {
      void el.btnDefib.offsetWidth;
    }
    el.btnDefib.classList.add(cls);
    state.padPressTimer = durationSec;
  }

  function resetRunStats() {
    var capHp = getActiveMaxHp();
    state.hp = capHp;
    state.prevHp = capHp;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.perfectStreak = 0;
    state.overdriveTier = 0;
    state.overdriveHeals = 0;
    state.lastDefibHintMode = '';
    if (el.defibHintText) {
      el.defibHintText.innerHTML = '数到第 7 拍按下<span class="kb-hint"> · SPACE / J</span>';
    }
    state.perfectCount = 0;
    state.okCount = 0;
    state.missCount = 0;
    state.judgedCount = 0;
    state.songFinished = false;
    state.failingOut = false;
    state.failBufferTimer = 0;
    state.failFlatlineTime = 0;
    state.failFlatlineBeat = 1.0;
    state.lastBeatInt = -99;
    state.lastBpm = 0;
    state.lastInputPerfMs = 0;
    state.lastFlashPerfMs = -9999;
    state.tempoCalloutText = '';
    state.tempoCalloutColor = '#38e4ff';
    state.tempoCalloutTimer = 0;
    state.beatPulse = 0;
    state.heartScaleX = 1;
    state.heartScaleY = 1;
    state.heartVelX = 0;
    state.heartVelY = 0;
    state.trauma = 0;
    state.shakeClock = 0;
    state.hitStopTimer = 0;
    state.frozenVisualSongTime = 0;
    state.flashColor = null;
    state.flashBorderColor = null;
    state.flashAlpha = 0;
    state.expressionOverride = null;
    state.expressionTimer = 0;
    state.padPressTimer = 0;
    state.particles = [];
    state.rings = [];
    state.floatTexts = [];
    state.shards = [];
    state.crackFlashes = [];
    state.curtainSlide = null;
    state.hitMarkers = [];
    state.bullseyeStamps = [];
    state.perfectSpikes = [];
    clearDefibPadClasses();
    if (el.btnDefib) {
      el.btnDefib.classList.remove('pad-charge');
    }
    if (el.hpCells && el.hpCells.length) {
      var ci;
      for (ci = 0; ci < el.hpCells.length; ci++) {
        el.hpCells[ci].className = 'hp-cell hp-high';
      }
    }
  }

  function startActGameplay(actIndex) {
    Audio.unlockAudio();
    Audio.setBlackoutSoftening(false);
    state.actIndex = actIndex;
    if (actIndex === 4 && !saveState.act5Revealed) {
      saveState.act5Revealed = true;
      safeSaveData(saveState);
    }
    state.activeSong = Songs.cloneActForPlay(actIndex);
    resetRunStats();
    state.lastBpm = Math.round(state.activeSong.clock.getBpmAtSec(0));
    state.screen = 'playing';
    state.paused = false;

    closeAllOverlays();
    showScreen('play');
    resizeGameCanvas();
    refreshHud();

    Audio.setMuted(saveState.settings.muted);
    Audio.setOffsetMs(saveState.settings.offsetMs);
    Audio.startSong(state.activeSong);
    blurFocusedControl();
  }

  function pauseGameplay(reasonText) {
    if (state.screen !== 'playing' || state.paused || state.failingOut || state.songFinished) return;
    state.paused = true;
    Audio.setBlackoutSoftening(false);
    Audio.pauseSong();
    el.pauseActTitle.textContent = state.activeSong ? state.activeSong.title : '急诊监护';
    el.pauseReasonTag.textContent = reasonText || '心电时钟已精准锁定';
    setOverlayOpen(el.overlayPause, true);
  }

  function resumeGameplay() {
    if (state.screen !== 'playing' || !state.paused) return;
    setOverlayOpen(el.overlayPause, false);
    setOverlayOpen(el.overlaySettings, false);
    state.paused = false;
    Audio.resumeSong();
    blurFocusedControl();
  }

  function finishAct(passed) {
    if (state.songFinished) return;
    state.songFinished = true;
    state.failingOut = false;
    state.failBufferTimer = 0;
    Audio.setBlackoutSoftening(false);
    Audio.stopSong();

    var song = state.activeSong;
    var jingleKeyRoot = (song && typeof song.finalKeyRootMidi === 'number')
      ? song.finalKeyRootMidi
      : ((song && typeof song.keyRootMidi === 'number') ? song.keyRootMidi : 60);
    var jingleMinor = !!(song && song.isMinor);
    Audio.playActClearJingle(passed, jingleKeyRoot, jingleMinor);

    state.screen = 'result';
    state.paused = false;

    var sync = calcFinalSyncRate();
    var grade = passed ? gradeFromSync(sync, state.missCount > 0) : 'FAIL';
    var wasAllCleared = determineEnding().clearedAll;
    var endInfo = null;

    if (passed) {
      var prev = saveState.records[song.id];
      var bestSync = prev ? Math.max(prev.bestSync, sync) : sync;
      var bestScore = prev ? Math.max(prev.bestScore, state.score) : state.score;
      var bestGrade = grade;
      var gradeOrder = ['C', 'B', 'A', 'S', 'S+'];
      if (prev && prev.bestGrade && gradeOrder.indexOf(prev.bestGrade) > gradeOrder.indexOf(grade)) {
        bestGrade = prev.bestGrade;
      }
      saveState.records[song.id] = {
        cleared: true,
        bestSync: bestSync,
        bestGrade: bestGrade,
        bestScore: bestScore
      };
      if (song.id === 'act5') {
        saveState.act5Revealed = true;
      }
      endInfo = recomputeStoryProgress();
      safeSaveData(saveState);
    } else {
      endInfo = determineEnding();
    }

    el.resultActName.textContent = song.title;
    el.resSync.textContent = sync + '%';
    el.resCombo.textContent = String(state.maxCombo);
    el.resPerfect.textContent = String(state.perfectCount);
    el.resOther.textContent = state.okCount + ' / ' + state.missCount;

    var rCtx = el.resultPortrait.getContext('2d');
    rCtx.imageSmoothingEnabled = false;

    if (passed) {
      var isProClear = !!saveState.settings.proMode;
      el.resultStatusPill.textContent = isProClear ? '主治医师 · 抢救成功' : '抢救成功 · 心律回稳';
      el.resultStatusPill.className = 'pill-badge' + (isProClear ? ' pill-gold' : '');
      el.resultGradeStamp.textContent = (isProClear && grade === 'S+') ? 'S+★' : grade;
      el.resultGradeStamp.className = 'grade-stamp' + (isProClear ? ' grade-pro-gold' : '');
      void el.resultGradeStamp.offsetWidth;
      el.resultGradeStamp.className = 'grade-stamp stamp-animate' + (isProClear ? ' grade-pro-gold' : '');
      el.echoLabel.textContent = '诊后回响手记';
      drawPixelPortrait(rCtx, song.portraitId, 'smiling', 0, 0, 56, 0);

      el.btnResNext.style.display = 'inline-flex';
      if (state.actIndex === 4 && endInfo.clearedCount < 5) {
        /* Narrative truth: Act 5 cleared via Music Box before all 5 patients are cured */
        el.echoSub.textContent = '提前稳住心律 · 夜班尚余未诊病历 (' + endInfo.clearedCount + '/5)';
        el.resultEchoText.textContent = '监护仪上的翡翠长波渐渐平复，你在凌晨微凉的诊室里缓过一口气。案头还有几份夜班病历等待接诊——等今夜的每一位病友都平安度过黎明，这场破晓合奏便会真正完整。';
        el.btnResNext.textContent = '继续接诊未愈病友 (' + endInfo.clearedCount + '/5)';
        state.resultNextIsEnding = false;
        state.resultNextTarget = (endInfo.firstUncleared !== -1) ? endInfo.firstUncleared : 0;
      } else if (endInfo.clearedAll && (state.actIndex === 4 || !wasAllCleared)) {
        el.echoSub.textContent = song.echoSub;
        el.resultEchoText.textContent = song.echoText;
        el.btnResNext.textContent = '开启破晓结局 →';
        state.resultNextIsEnding = true;
        state.resultNextTarget = 0;
      } else {
        el.echoSub.textContent = song.echoSub;
        el.resultEchoText.textContent = song.echoText;
        el.btnResNext.textContent = '接诊下一位 →';
        state.resultNextIsEnding = false;
        state.resultNextTarget = Math.min(4, state.actIndex + 1);
      }
    } else {
      el.resultStatusPill.textContent = '心律失稳 · 需要重救';
      el.resultStatusPill.className = 'pill-badge pill-coral';
      el.resultGradeStamp.textContent = '!';
      el.resultGradeStamp.className = 'grade-stamp grade-fail';
      void el.resultGradeStamp.offsetWidth;
      el.resultGradeStamp.className = 'grade-stamp grade-fail stamp-animate';
      el.echoLabel.textContent = '病房鼓励手记';
      el.echoSub.textContent = '稳定值归零 · 可一键立刻重救';
      el.resultEchoText.textContent = song.failEchoText ||
        '别气馁！闭眼跟着 1-2-3-4-5-6 的清脆节拍，在第 7 拍脉冲抵达发光靶心时果断按下。若感觉延迟可去设置微调音画偏移。';
      drawPixelPortrait(rCtx, song.portraitId, 'distressed', 0, 0, 56, 0);
      el.btnResNext.style.display = 'none';
      state.resultNextIsEnding = false;
    }

    setOverlayOpen(el.overlayResult, true);
    blurFocusedControl();
  }

  function openEndingOverlay() {
    var endInfo = determineEnding();
    if (!endInfo.clearedAll || !endInfo.endingId) {
      return;
    }
    var endData = Songs.ENDINGS[endInfo.endingId] || Songs.ENDINGS.warm;
    state.screen = 'ending';
    state.endingId = endData.id;
    closeAllOverlays();
    showScreen('title');
    refreshTitleUI();

    el.endingTierBadge.textContent = endData.tier;
    el.endingAvgBadge.textContent = '平均同步率 ' + endInfo.avgSync + '%';
    el.endingTitle.textContent = '《' + endData.title + '》';
    el.endingDesc.textContent = endData.desc;

    var rib = '';
    var i;
    for (i = 0; i < Songs.ACTS.length; i++) {
      var act = Songs.ACTS[i];
      var rec = saveState.records[act.id];
      rib += '<div class="ribbon-chip">';
      rib += '<strong>' + (rec ? rec.bestGrade : '-') + '</strong>';
      rib += '<span>' + act.patientName + '</span>';
      rib += '</div>';
    }
    el.endingRibbon.innerHTML = rib;

    setOverlayOpen(el.overlayEnding, true);
    renderEndingCanvas(endData.id);
    Audio.playEndingTheme(endData.id);
  }

  function renderEndingCanvas(endingId) {
    var c = el.endingCanvas;
    if (!c) return;
    var info = syncCanvasDpr(c);
    var ctx = info ? info.ctx : c.getContext('2d');
    var w = info ? info.w : c.width;
    var h = info ? info.h : c.height;

    /* Dawn sky gradient */
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    if (endingId === 'true') {
      grad.addColorStop(0, '#1d3c6a');
      grad.addColorStop(0.55, '#f29f58');
      grad.addColorStop(1, '#ffe49e');
    } else if (endingId === 'warm') {
      grad.addColorStop(0, '#162f4d');
      grad.addColorStop(0.6, '#d98c5f');
      grad.addColorStop(1, '#f7c985');
    } else {
      grad.addColorStop(0, '#0d1f36');
      grad.addColorStop(0.65, '#2b4d6d');
      grad.addColorStop(1, '#f7b754');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    /* Rising sun halo */
    var sunR = Math.min(48, Math.floor(h * 0.4));
    ctx.fillStyle = 'rgba(255, 245, 200, 0.35)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.68, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5cc';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.68, Math.round(sunR * 0.48), 0, Math.PI * 2);
    ctx.fill();

    /* United emerald-gold ECG wave across dawn sky */
    ctx.strokeStyle = '#2ef2a4';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    var waveY = Math.max(16, Math.round(h * 0.2));
    var x;
    for (x = 0; x <= w; x += 3) {
      var wy = waveY + Math.sin(x * 0.05) * 3.5;
      if (Math.abs(x - w * 0.5) < 12) {
        wy = waveY - Math.cos((x - w * 0.5) * 0.26) * Math.min(14, waveY - 3);
      }
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    /* All 5 smiling 1:1 pixel portraits lined up in sunrise! */
    ctx.imageSmoothingEnabled = false;
    var ids = ['chen', 'xiaoman', 'doctor', 'gu', 'azhe'];
    var maxSlot = Math.floor((w - 18) / ids.length);
    var pSize = Math.min(48, Math.min(Math.floor(h * 0.46), maxSlot - 5));
    if (pSize < 28) pSize = 28;
    var gap = Math.max(4, Math.min(10, Math.floor((w - ids.length * pSize - 16) / (ids.length - 1))));
    var totalW = ids.length * pSize + (ids.length - 1) * gap;
    var startX = Math.floor((w - totalW) / 2);
    var py = h - pSize - 10;
    var k;
    for (k = 0; k < ids.length; k++) {
      var px = startX + k * (pSize + gap);
      var lift = (ids[k] === 'doctor') ? -7 : 0;
      ctx.fillStyle = 'rgba(10, 25, 41, 0.58)';
      ctx.fillRect(px - 2, py + lift - 2, pSize + 4, pSize + 4);
      drawPixelPortrait(ctx, ids[k], 'smiling', px, py + lift, pSize, 0);
    }
  }

  /* ==================== HIT JUDGMENT & JUICE ==================== */
  function addTrauma(amount) {
    if (saveState.settings.reduceShake || prefersReducedMotion()) return;
    state.trauma = Math.min(1, state.trauma + amount);
  }

  /* WCAG flash limiter: throttle bright flashes >= 280ms; reduceFlash uses soft 4px inner border glow */
  function triggerMonitorFlash(fillColor, borderColor, alpha) {
    var nowMs = (global.performance && typeof global.performance.now === 'function')
      ? global.performance.now()
      : (+new Date());
    if (nowMs - state.lastFlashPerfMs < 280) {
      return;
    }
    state.lastFlashPerfMs = nowMs;
    state.flashColor = fillColor;
    state.flashBorderColor = borderColor || fillColor;
    state.flashAlpha = Math.min(1, alpha);
  }

  /* Blackout glass-shatter shards (16 polygon shards + 4 radial crack flashes, or 220ms frosted slide) */
  function spawnBlackoutShatter(phrase, hitPos) {
    var m = getLayoutMetrics();
    var startB = phrase.blackoutStart;
    var xStart = Math.max(0, localBeatToX(startB - 0.2, m));
    var veilW = Math.max(24, canvasW - xStart);
    var y0 = m.ecgY + 4;
    var h = Math.max(40, m.ecgH - 8);

    if (saveState.settings.reduceGlitch || prefersReducedMotion()) {
      state.curtainSlide = {
        xStart: xStart,
        veilW: veilW,
        y0: y0,
        h: h,
        timer: 0.22,
        duration: 0.22
      };
      return;
    }

    var shardCount = 16;
    var i;
    for (i = 0; i < shardCount; i++) {
      var col = i % 4;
      var row = Math.floor(i / 4);
      var sx = xStart + ((col + 0.15 + Math.random() * 0.7) / 4) * veilW;
      var sy = y0 + ((row + 0.15 + Math.random() * 0.7) / 4) * h;
      var dx = sx - hitPos.x;
      var dy = sy - hitPos.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      var speed = 95 + Math.random() * 145;
      var rad = 7 + Math.random() * 9;
      var sides = (i % 2 === 0) ? 3 : 4;
      var pts = [];
      var k;
      for (k = 0; k < sides; k++) {
        var pa = (Math.PI * 2 * k) / sides + (Math.random() - 0.5) * 0.5;
        var pr = rad * (0.65 + Math.random() * 0.5);
        pts.push({ x: Math.cos(pa) * pr, y: Math.sin(pa) * pr });
      }
      var maxL = 0.62 + Math.random() * 0.28;
      state.shards.push({
        x: sx,
        y: sy,
        vx: (dx / dist) * speed + (Math.random() - 0.5) * 45,
        vy: (dy / dist) * speed - 90 - Math.random() * 70,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 11,
        pts: pts,
        tint: (i % 3 === 0) ? 'rgba(255, 224, 138, 0.52)' : 'rgba(180, 225, 250, 0.44)',
        stroke: (i % 3 === 0) ? 'rgba(255, 209, 102, 0.85)' : 'rgba(215, 245, 255, 0.78)',
        life: maxL,
        maxLife: maxL
      });
    }

    /* 4 radial crack flashes bursting from the bullseye */
    var baseAng = Math.random() * Math.PI * 0.5;
    for (i = 0; i < 4; i++) {
      var ang = baseAng + i * (Math.PI * 0.5) + (Math.random() - 0.5) * 0.35;
      var len = 54 + Math.random() * 68;
      var midA = ang + (Math.random() - 0.5) * 0.24;
      state.crackFlashes.push({
        x0: hitPos.x,
        y0: hitPos.y,
        xm: hitPos.x + Math.cos(midA) * len * 0.52,
        ym: hitPos.y + Math.sin(midA) * len * 0.52,
        x1: hitPos.x + Math.cos(ang) * len,
        y1: hitPos.y + Math.sin(ang) * len,
        life: 0.16,
        maxLife: 0.16
      });
    }
  }

  function spawnHitEffects(grade, note, errMs, errSec, fromInput) {
    var pos = getNoteScreenPos(note);
    var color = '#2ef2a4';
    var count = 16;
    if (grade === 'ok') {
      color = '#f7b754';
      count = 9;
    } else if (grade === 'miss') {
      color = '#ff5666';
      count = 8;
    }

    state.rings.push({
      x: pos.x,
      y: pos.y,
      radius: 10,
      maxRadius: grade === 'perfect' ? 68 : 44,
      color: color,
      alpha: 1
    });

    if (grade === 'perfect') {
      state.rings.push({
        x: pos.x,
        y: pos.y,
        radius: 6,
        maxRadius: 48,
        color: '#ffd166',
        alpha: 0.95
      });
      /* Bullseye elastic stamp (1.0 -> 1.38 -> 1.0, 160ms) */
      state.bullseyeStamps.push({
        track: note.track || 0,
        beat: note.localBeat,
        timer: 0.16,
        duration: 0.16
      });
      /* Permanent emerald-gold -34px defibrillation QRS spike on current phrase trace */
      state.perfectSpikes.push({
        phraseIndex: note.phraseIndex,
        track: note.track || 0,
        localBeat: note.localBeat,
        dualSync: !!note.dualSync
      });
    } else if (grade === 'ok') {
      state.bullseyeStamps.push({
        track: note.track || 0,
        beat: note.localBeat,
        timer: 0.13,
        duration: 0.13
      });
    }

    /* Spatial timing hit-marker tick (0.45s) on player input so early/late is instantly readable */
    if (fromInput && state.activeSong) {
      var curBpm = state.activeSong.clock.getBpmAtSec(note.time) || 100;
      var hitLocalBeat = note.localBeat + (errSec * curBpm / 60);
      if (hitLocalBeat < 1.05) hitLocalBeat = 1.05;
      if (hitLocalBeat > 7.95) hitLocalBeat = 7.95;
      state.hitMarkers.push({
        track: note.track || 0,
        hitBeat: hitLocalBeat,
        targetBeat: note.localBeat,
        color: color,
        life: 0.45,
        maxLife: 0.45
      });
    }

    /* Act 5 Dawn Unison: dual-rail simultaneous burst! */
    if (note.dualSync && state.activeSong && state.activeSong.dualTrack) {
      var m = getLayoutMetrics();
      var altTrack = (note.track === 0) ? 1 : 0;
      var altY = getTrackCenterY(altTrack, true, m);
      state.rings.push({
        x: pos.x,
        y: altY,
        radius: 10,
        maxRadius: grade === 'perfect' ? 68 : 44,
        color: '#ffd166',
        alpha: 1
      });
      if (grade === 'perfect') {
        state.bullseyeStamps.push({
          track: altTrack,
          beat: note.localBeat,
          timer: 0.16,
          duration: 0.16
        });
      }
    }

    var i;
    for (i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var spd = (grade === 'perfect' ? 95 : 65) + Math.random() * 110;
      state.particles.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: (grade === 'perfect' ? 5 : 4),
        color: (grade === 'perfect' && i % 3 === 0) ? '#ffd166' : color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7
      });
    }

    var label = '';
    var sub = '';
    if (grade === 'perfect') {
      label = '完美共振!';
      sub = (errMs >= 0 ? '+' : '') + errMs + 'ms';
      /* Explosive Beat 7 spring rebound */
      state.heartScaleX = 1.48;
      state.heartScaleY = 0.66;
      state.heartVelX = 2.4;
      state.heartVelY = -2.0;

      /* Trauma² shake + 38ms/48ms visual-only hit-stop (never hit-stop double_first 6.5 so cursor glides cleanly into 7.0!) */
      if (note.type === 'double_first') {
        addTrauma(0.16);
      } else if (note.dualSync) {
        addTrauma(0.42);
        if (!prefersReducedMotion()) {
          state.hitStopTimer = 0.048;
          state.frozenVisualSongTime = Audio.getSongTime();
        }
      } else {
        addTrauma(0.28);
        if (!prefersReducedMotion()) {
          state.hitStopTimer = 0.038;
          state.frozenVisualSongTime = Audio.getSongTime();
        }
      }

      triggerMonitorFlash('rgba(46, 242, 164, 0.2)', 'rgba(46, 242, 164, 0.9)', 0.95);
      state.expressionOverride = 'smiling';
      state.expressionTimer = 0.8;
    } else if (grade === 'ok') {
      label = errMs < 0 ? '微偏 · 偏早 ▲' : '微偏 · 偏晚 ▼';
      sub = (errMs >= 0 ? '+' : '') + errMs + 'ms';
      state.heartScaleX = 1.25;
      state.heartScaleY = 0.82;
      state.heartVelX = 1.1;
      state.heartVelY = -0.9;
      addTrauma(0.12);
      triggerMonitorFlash('rgba(247, 183, 84, 0.15)', 'rgba(247, 183, 84, 0.85)', 0.78);
    } else {
      label = note.tutorial ? '教学引导 · 再试一次' : (errMs < 0 ? '过早失拍 ▲' : '失拍!');
      sub = '';
      state.heartScaleX = 0.86;
      state.heartScaleY = 1.14;
      state.heartVelX = -1.2;
      state.heartVelY = 1.0;
      addTrauma(0.55);
      triggerMonitorFlash('rgba(255, 86, 102, 0.22)', 'rgba(255, 86, 102, 0.92)', 1);
      state.expressionOverride = 'distressed';
      state.expressionTimer = 1.0;
    }

    /* Dedicated non-colliding judgment lane cleanly above active rail */
    var mLane = getLayoutMetrics();
    var isDualLane = !!(state.activeSong && state.activeSong.dualTrack);
    var trackIdx = note.track || 0;
    var laneOffset = (isDualLane && mLane.isLandscape) ? 50 : 52;
    var floatY = Math.max(mLane.ecgY + 14, pos.y - laneOffset);

    /* Immediately replace any existing popup on the same track so 6.5 & 7.0 never collide */
    var fi;
    for (fi = state.floatTexts.length - 1; fi >= 0; fi--) {
      if (state.floatTexts[fi].track === trackIdx) {
        state.floatTexts.splice(fi, 1);
      }
    }

    state.floatTexts.push({
      track: trackIdx,
      x: pos.x,
      y: floatY,
      text: label,
      sub: sub,
      color: color,
      life: 0.78,
      maxLife: 0.78
    });
  }

  function judgeNote(note, errSec, fromInput) {
    if (!note || note.judged || state.failingOut) return null;
    var absErr = Math.abs(errSec);
    var errMs = Math.round(errSec * 1000);
    var grade = 'miss';

    var perfectWin = getPerfectSec();
    var okWin = getOkSec();
    if (absErr <= perfectWin) {
      grade = 'perfect';
    } else if (absErr <= okWin) {
      grade = 'ok';
    } else {
      grade = 'miss';
    }

    var activeSong = state.activeSong;
    var notePhrase = (activeSong && activeSong.phrases && activeSong.phrases[note.phraseIndex])
      ? activeSong.phrases[note.phraseIndex]
      : null;

    /* Trigger blackout glass-shatter shards BEFORE marking note judged! */
    if (notePhrase && notePhrase.blackoutStart > 0 && !isPhraseJudged(activeSong, note.phraseIndex)) {
      var curSongBeat = activeSong.clock.secToBeat(Audio.getSongTime());
      var curLocalBeat = (curSongBeat - notePhrase.startBeat) + 1.0;
      if (curLocalBeat >= notePhrase.blackoutStart - 0.55) {
        spawnBlackoutShatter(notePhrase, getNoteScreenPos(note));
      }
      Audio.setBlackoutSoftening(false);
    }

    note.judged = true;
    note.grade = grade;
    note.errMs = errMs;
    state.judgedCount++;

    var keyRootMidi = (notePhrase && typeof notePhrase.keyRootMidi === 'number')
      ? notePhrase.keyRootMidi
      : ((activeSong && typeof activeSong.keyRootMidi === 'number') ? activeSong.keyRootMidi : 60);
    var isMinor = (notePhrase && typeof notePhrase.isMinor === 'boolean')
      ? notePhrase.isMinor
      : !!(activeSong && activeSong.isMinor);

    var prevCombo = state.combo;
    var prevOverdrive = state.overdriveTier;
    var healedByOverdrive = false;
    var proMult = saveState.settings.proMode ? 1.25 : 1.0;
    if (grade === 'perfect') {
      state.perfectCount++;
      state.combo++;
      state.perfectStreak++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.overdriveTier = state.perfectStreak >= 6 ? 2 : (state.perfectStreak >= 3 ? 1 : 0);
      var odMult = state.overdriveTier === 2 ? 2.0 : (state.overdriveTier === 1 ? 1.5 : 1.0);
      state.score += Math.round((300 + state.combo * 15) * odMult * proMult);
      Audio.playPerfectSfx(state.combo, keyRootMidi, isMinor, state.overdriveTier);
      if (state.overdriveTier > prevOverdrive) {
        Audio.playOverdriveSurge(state.overdriveTier, keyRootMidi);
        state.tempoCalloutText = state.overdriveTier === 2 ? '⚡ 满频共振 ×2.0!' : '⚡ 心律超频 ×1.5!';
        state.tempoCalloutColor = '#ffd166';
        state.tempoCalloutTimer = 1.65;
      }
      /* Every 3 consecutive Perfects during Overdrive heals +1 HP if wounded */
      if (state.perfectStreak > 0 && state.perfectStreak % 3 === 0 && state.hp < getActiveMaxHp()) {
        state.hp = Math.min(getActiveMaxHp(), state.hp + 1);
        state.overdriveHeals++;
        healedByOverdrive = true;
        state.tempoCalloutText = '⚡ 超频稳心 · 心率稳定 +1!';
        state.tempoCalloutColor = '#2ef2a4';
        state.tempoCalloutTimer = 1.75;
      }
    } else if (grade === 'ok') {
      state.okCount++;
      state.combo++;
      state.perfectStreak = Math.min(state.perfectStreak, 2);
      state.overdriveTier = 0;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.score += Math.round((150 + state.combo * 8) * proMult);
      Audio.playOkSfx(errSec < 0, keyRootMidi);
    } else {
      state.missCount++;
      state.combo = 0;
      state.perfectStreak = 0;
      state.overdriveTier = 0;
      if (!note.tutorial) {
        state.hp = Math.max(0, state.hp - 1);
      }
      Audio.playMissSfx();
    }

    if (fromInput) {
      if (grade === 'perfect') setDefibPadState('pad-hit-perfect', 0.085);
      else if (grade === 'ok') setDefibPadState('pad-hit-ok', 0.085);
      else setDefibPadState('pad-hit-miss', 0.18);
    }

    spawnHitEffects(grade, note, errMs, errSec, !!fromInput);
    refreshHud();

    /* Combo milestone #hud-combo bounce at 5 / 10 / 15+ */
    if (state.combo > prevCombo && (state.combo === 5 || state.combo === 10 || state.combo === 15 || (state.combo > 15 && state.combo % 5 === 0))) {
      triggerComboMilestoneBounce();
    }

    /* 420ms flatline buffer before fail modal (sweeps forward cleanly from exact failLocalBeat!) */
    if (state.hp <= 0 && !state.songFinished && !state.failingOut) {
      state.failingOut = true;
      state.failBufferTimer = 0.42;
      state.failFlatlineTime = Audio.getSongTime();
      var failBeat = note.localBeat;
      if (activeSong) {
        var fSongBeat = activeSong.clock.secToBeat(state.failFlatlineTime);
        if (notePhrase) {
          failBeat = (fSongBeat - notePhrase.startBeat) + 1.0;
        }
      }
      if (failBeat < 1.0) failBeat = 1.0;
      if (failBeat > 7.95) failBeat = 7.95;
      state.failFlatlineBeat = failBeat;
      state.hitStopTimer = 0;
      Audio.setBlackoutSoftening(false);
      Audio.stopSong();
      Audio.playFlatlineSfx();
    }
    return grade;
  }

  function handleDefibInput() {
    if (state.screen !== 'playing' || state.paused || !state.activeSong || state.songFinished || state.failingOut) {
      return;
    }

    /* Recover audio focus immediately on any player tap if OS interrupted AudioContext */
    if (!Audio.isRunning()) {
      Audio.unlockAudio();
    }

    /* 35ms touch-bounce debounce so hardware chatter never double-fires */
    var perfMs = (global.performance && typeof global.performance.now === 'function')
      ? global.performance.now()
      : (+new Date());
    if (perfMs - state.lastInputPerfMs < 35) {
      return;
    }
    state.lastInputPerfMs = perfMs;

    var now = Audio.getSongTime();
    var notes = state.activeSong.notes;
    var candidate = null;
    var candidateErr = 999;
    var candidateAbs = 999;
    var firstDoubleInWindow = null;
    var firstDoubleErr = 999;
    var i;

    /* Chronological priority for double-beats (6.5 -> 7.0) + closest-unjudged arbitration */
    var activeOkWin = getOkSec();
    for (i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.judged) continue;
      var prevNote = (i > 0) ? notes[i - 1] : null;
      var isUnjudgedPairSecond = !!(
        n.type === 'double_second' &&
        prevNote &&
        prevNote.phraseIndex === n.phraseIndex &&
        prevNote.type === 'double_first' &&
        !prevNote.judged
      );
      var gapToPrev = prevNote ? (n.time - prevNote.time) : 999;
      var earlyLimit = (gapToPrev <= 0.32)
        ? Math.min(0.18, gapToPrev * 0.55)
        : EARLY_MISS_SEC;
      if (isUnjudgedPairSecond) {
        var capAfterFirst = Math.max(0, n.time - (prevNote.time + activeOkWin));
        if (earlyLimit > capAfterFirst) {
          earlyLimit = capAfterFirst;
        }
      }
      var err = now - n.time;
      if (n.type === 'double_first' && Math.abs(err) <= activeOkWin) {
        firstDoubleInWindow = n;
        firstDoubleErr = err;
        break;
      }
      if (err >= -earlyLimit && err <= activeOkWin) {
        var absErr = Math.abs(err);
        if (!candidate || absErr < candidateAbs) {
          candidate = n;
          candidateErr = err;
          candidateAbs = absErr;
        }
      }
      if (n.time > now + EARLY_MISS_SEC) {
        break;
      }
    }

    if (firstDoubleInWindow) {
      candidate = firstDoubleInWindow;
      candidateErr = firstDoubleErr;
    }

    if (candidate) {
      judgeNote(candidate, candidateErr, true);
    } else {
      /* Harmless neutral charge tap outside note windows */
      setDefibPadState('pad-hit-neutral', 0.085);
      Audio.playTapNeutralSfx();
      state.heartScaleX = 1.12;
      state.heartScaleY = 0.9;
      state.heartVelX += 0.35;
      state.heartVelY -= 0.3;
    }
  }

  /* ==================== CANVAS GEOMETRY & RENDERING ==================== */
  var canvasW = 360;
  var canvasH = 420;
  var canvasDpr = 1;

  function resizeGameCanvas() {
    if (!el.gameCanvas || !el.gameCanvas.parentElement) return;
    var rect = el.gameCanvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      var pEl = el.gameCanvas.parentElement;
      rect = { width: pEl.clientWidth, height: pEl.clientHeight };
    }
    if (rect.width < 10 || rect.height < 10) return;
    canvasDpr = Math.min(global.devicePixelRatio || 1, 2);
    canvasW = rect.width;
    canvasH = rect.height;
    el.gameCanvas.width = Math.max(1, Math.round(canvasW * canvasDpr));
    el.gameCanvas.height = Math.max(1, Math.round(canvasH * canvasDpr));
  }

  function getLayoutMetrics() {
    var isLandscape = canvasW > canvasH;
    var wardH = isLandscape
      ? Math.max(78, Math.min(110, Math.floor(canvasH * 0.29)))
      : Math.max(106, Math.min(162, Math.floor(canvasH * 0.36)));
    var ecgY = wardH;
    var ecgH = Math.max(120, canvasH - wardH);
    var railLeft = Math.max(18, Math.floor(canvasW * 0.055));
    var railRight = canvasW - Math.max(18, Math.floor(canvasW * 0.055));
    return {
      isLandscape: isLandscape,
      wardH: wardH,
      ecgY: ecgY,
      ecgH: ecgH,
      railLeft: railLeft,
      railRight: railRight
    };
  }

  function localBeatToX(localBeat, m) {
    /* Maps local beat [1.0 .. 8.0] cleanly across [railLeft .. railRight] */
    var t = (localBeat - 1.0) / 7.0;
    return m.railLeft + t * (m.railRight - m.railLeft);
  }

  function getTrackCenterY(track, isDual, m) {
    if (!isDual) {
      return m.ecgY + m.ecgH * 0.49;
    }
    if (m.isLandscape) {
      return track === 0
        ? (m.ecgY + m.ecgH * 0.32)
        : (m.ecgY + m.ecgH * 0.74);
    }
    return track === 0
      ? (m.ecgY + m.ecgH * 0.33)
      : (m.ecgY + m.ecgH * 0.73);
  }

  function getNoteScreenPos(note) {
    var m = getLayoutMetrics();
    var isDual = !!(state.activeSong && state.activeSong.dualTrack);
    return {
      x: localBeatToX(note.localBeat, m),
      y: getTrackCenterY(note.track || 0, isDual, m)
    };
  }

  /* Procedural ECG spike shape centered around integer beats + permanent Perfect QRS spikes */
  function ecgWaveOffset(localBeat, spikes) {
    if (spikes && spikes.length) {
      var si;
      for (si = 0; si < spikes.length; si++) {
        var sd = localBeat - spikes[si].localBeat;
        var absSd = Math.abs(sd);
        if (absSd < 0.035) {
          return -34 * (1 - absSd / 0.035); /* Permanent glowing defibrillation QRS peak */
        }
        if (absSd < 0.075) {
          return 11 * (1 - (absSd - 0.035) / 0.04); /* Crisp Q / S dip */
        }
      }
    }
    var frac = localBeat - Math.floor(localBeat);
    var d = frac > 0.5 ? frac - 1.0 : frac;
    var absD = Math.abs(d);
    if (absD < 0.035) {
      return -22 * (1 - absD / 0.035); /* Sharp R peak */
    }
    if (absD < 0.075) {
      return 8 * (1 - (absD - 0.035) / 0.04); /* Q / S dip */
    }
    if (d > 0.12 && d < 0.28) {
      return -5 * Math.sin(((d - 0.12) / 0.16) * Math.PI); /* T wave */
    }
    return 0;
  }

  /* Aliasing-free sorted world-beat sample points (fixed 0.015 grid + exact R-peak & spike vertices) */
  function buildEcgSampleBeats(startBeat, endBeat, spikes) {
    var step = 0.015;
    var raw = [];
    raw.push(startBeat);
    var gStart = Math.ceil(startBeat / step) * step;
    var b;
    for (b = gStart; b < endBeat; b += step) {
      raw.push(b);
    }
    var kStart = Math.floor(startBeat);
    var kEnd = Math.ceil(endBeat);
    var k;
    var offsets = [-0.075, -0.035, 0, 0.035, 0.075];
    var oi;
    for (k = kStart; k <= kEnd; k++) {
      for (oi = 0; oi < offsets.length; oi++) {
        var vb = k + offsets[oi];
        if (vb > startBeat && vb < endBeat) {
          raw.push(vb);
        }
      }
    }
    if (spikes && spikes.length) {
      var si;
      for (si = 0; si < spikes.length; si++) {
        var sb = spikes[si].localBeat;
        for (oi = 0; oi < offsets.length; oi++) {
          var svb = sb + offsets[oi];
          if (svb > startBeat && svb < endBeat) {
            raw.push(svb);
          }
        }
      }
    }
    raw.push(endBeat);
    raw.sort(function (a, c) { return a - c; });

    var dedup = [raw[0]];
    var i;
    for (i = 1; i < raw.length; i++) {
      if (raw[i] - dedup[dedup.length - 1] > 0.0005) {
        dedup.push(raw[i]);
      }
    }
    return dedup;
  }

  /* Crisp 7-point canvas polygon lightning bolt matching DOM SVG bolt */
  function drawBoltIcon(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(-8, 2);
    ctx.lineTo(-0.5, 2);
    ctx.lineTo(-1.5, 10);
    ctx.lineTo(8, -2);
    ctx.lineTo(0.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHeartIcon(ctx, cx, cy, r, sx, sy, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.75);
    ctx.bezierCurveTo(-r * 1.15, r * 0.05, -r * 1.1, -r * 0.9, 0, -r * 0.3);
    ctx.bezierCurveTo(r * 1.1, -r * 0.9, r * 1.15, r * 0.05, 0, r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWardScene(ctx, song, currentBeat, activePhrase, m) {
    var w = canvasW;
    var h = m.wardH;
    var progress = song.notes.length ? (state.judgedCount / song.notes.length) : 0;

    /* Act-themed warm ward backdrop */
    var bgGrad = ctx.createLinearGradient(0, 0, w, h);
    if (song.id === 'act1') {
      bgGrad.addColorStop(0, '#1c2436');
      bgGrad.addColorStop(0.6, '#2b2733');
      bgGrad.addColorStop(1, '#3d2f22');
    } else if (song.id === 'act2') {
      bgGrad.addColorStop(0, '#271e32');
      bgGrad.addColorStop(0.6, '#382736');
      bgGrad.addColorStop(1, '#473026');
    } else if (song.id === 'act3') {
      bgGrad.addColorStop(0, '#222126');
      bgGrad.addColorStop(0.55, '#352b20');
      bgGrad.addColorStop(1, '#4d3a22');
    } else if (song.id === 'act4') {
      bgGrad.addColorStop(0, '#141933');
      bgGrad.addColorStop(0.55, '#241c3c');
      bgGrad.addColorStop(1, '#1a2f44');
    } else {
      /* Act 5 transitions from night ER to warm sunrise! */
      var rMix = Math.min(1, progress * 1.15);
      bgGrad.addColorStop(0, rMix > 0.6 ? '#263a5c' : '#142033');
      bgGrad.addColorStop(0.55, rMix > 0.5 ? '#6d4a3c' : '#2a2a38');
      bgGrad.addColorStop(1, rMix > 0.4 ? '#c78a47' : '#433528');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    /* Subtle warm window blinds & thematic props */
    var beatFrac = currentBeat - Math.floor(currentBeat);
    if (beatFrac < 0) beatFrac += 1;
    var beatPop = Math.max(0, 1 - beatFrac * 3.2);

    if (song.id === 'act1') {
      /* Soft radial-gradient taxi blinker glow strictly behind header & progress bar + rain streaks */
      var blinkOn = (Math.floor(currentBeat) % 2 === 0);
      if (blinkOn) {
        var blinkAlpha = Math.min(0.24, 0.16 + beatPop * 0.08);
        var blinkCx = w - 38;
        var blinkCy = 26;
        var blinkR = 46;
        var bGrad = ctx.createRadialGradient(blinkCx, blinkCy, 2, blinkCx, blinkCy, blinkR);
        bGrad.addColorStop(0, 'rgba(247, 183, 84, ' + blinkAlpha.toFixed(3) + ')');
        bGrad.addColorStop(0.55, 'rgba(247, 183, 84, ' + (blinkAlpha * 0.32).toFixed(3) + ')');
        bGrad.addColorStop(1, 'rgba(247, 183, 84, 0)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(blinkCx, blinkCy, blinkR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(180, 215, 255, 0.18)';
      ctx.lineWidth = 1;
      var rx;
      for (rx = 0; rx < 8; rx++) {
        var xPos = ((rx * 57 + currentBeat * 40) % (w + 40)) - 20;
        var yPos = ((rx * 29 + currentBeat * 70) % h);
        ctx.beginPath();
        ctx.moveTo(xPos, yPos);
        ctx.lineTo(xPos - 5, yPos + 14);
        ctx.stroke();
      }
    } else if (song.id === 'act2') {
      /* Floating warm conservatory music lines */
      ctx.strokeStyle = 'rgba(247, 183, 84, 0.16)';
      ctx.lineWidth = 1;
      var st;
      for (st = 0; st < 4; st++) {
        ctx.beginPath();
        ctx.moveTo(0, 20 + st * 9);
        ctx.lineTo(w, 20 + st * 9);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(56, 228, 255, ' + (0.35 + beatPop * 0.4) + ')';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('♪', w - 42, 34 - beatPop * 6);
      ctx.fillText('♫', w - 70, 44 - beatPop * 4);
    } else if (song.id === 'act3') {
      /* Swinging antique pocket watch pendulum */
      var swing = Math.sin(currentBeat * Math.PI) * 0.42;
      ctx.save();
      ctx.translate(w - 42, 8);
      ctx.rotate(swing);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 42);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(0, 46, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (song.id === 'act4') {
      /* Bouncing neon equalizer bars */
      var bar;
      for (bar = 0; bar < 10; bar++) {
        var bh = 8 + Math.abs(Math.sin(currentBeat * 1.4 + bar * 0.8)) * (24 + beatPop * 18);
        ctx.fillStyle = (bar % 2 === 0) ? 'rgba(56, 228, 255, 0.22)' : 'rgba(255, 86, 102, 0.22)';
        ctx.fillRect(w - 118 + bar * 11, h - bh - 6, 7, bh);
      }
    }

    /* Act 5 cheering patient cameos strictly inside a clean right-aligned glass strip */
    var cStartX = w - 12;
    var cameoBottom = 0;
    if (song.id === 'act5') {
      var cameos = ['chen', 'xiaoman', 'gu', 'azhe'];
      var cSize = m.isLandscape
        ? Math.min(28, Math.max(24, Math.floor(h * 0.28)))
        : 24;
      var cGap = m.isLandscape ? 4 : 3;
      var stripW = cameos.length * cSize + (cameos.length - 1) * cGap;
      cStartX = w - stripW - (m.isLandscape ? 10 : 8);
      var cTop = m.isLandscape ? 6 : 8;
      cameoBottom = cTop + cSize + 5;

      /* Subtle glass window strip housing the 4 cameos */
      ctx.fillStyle = 'rgba(10, 25, 41, 0.52)';
      ctx.fillRect(cStartX - 4, cTop - 3, stripW + 8, cSize + 6);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cStartX - 4, cTop - 3, stripW + 8, cSize + 6);

      var activeCameo = activePhrase ? activePhrase.cameo : 'all';
      var ci;
      ctx.imageSmoothingEnabled = false;
      for (ci = 0; ci < cameos.length; ci++) {
        var cid = cameos[ci];
        var isLit = (activeCameo === 'all' || activeCameo === cid);
        var cx = cStartX + ci * (cSize + cGap);
        var cy = cTop;
        var cbounce = isLit ? -Math.round(beatPop * 3) : 0;
        ctx.globalAlpha = isLit ? 1 : 0.42;
        ctx.fillStyle = isLit ? '#ffd166' : 'rgba(152,180,206,0.3)';
        ctx.fillRect(cx - 1.5, cy + cbounce - 1.5, cSize + 3, cSize + 3);
        drawPixelPortrait(ctx, cid, 'smiling', cx, cy, cSize, cbounce);
      }
      ctx.globalAlpha = 1;
    }

    /* Main patient pixel portrait on left */
    var pSize = m.isLandscape
      ? Math.min(64, Math.max(46, h - 18))
      : ((song.id === 'act5' && w < 380) ? 62 : Math.min(72, Math.max(54, h - 30)));
    var px = 12;
    var py = Math.floor((h - pSize) / 2);
    var expr = getCurrentExpression();
    var pBounce = -Math.round(beatPop * 3);

    /* Portrait frame glow */
    var frameColor = (expr === 'distressed') ? '#ff5666' : ((expr === 'smiling') ? '#2ef2a4' : '#f7b754');
    ctx.fillStyle = frameColor;
    ctx.fillRect(px - 3, py - 3, pSize + 6, pSize + 6);
    ctx.imageSmoothingEnabled = false;
    drawPixelPortrait(ctx, song.portraitId, expr, px, py, pSize, pBounce);

    /* Right column header & progress bar (strictly bounded left of Act 5 cameo strip) */
    var colTop = m.isLandscape ? 8 : 12;
    var heartGap = (song.id === 'act5' && !m.isLandscape) ? 13 : 15;
    drawHeartIcon(
      ctx,
      px + pSize + heartGap,
      colTop + 10,
      m.isLandscape ? 8.5 : 9,
      state.heartScaleX,
      state.heartScaleY,
      expr === 'smiling' ? '#2ef2a4' : '#ff5666'
    );

    var infoX = px + pSize + ((song.id === 'act5' && !m.isLandscape) ? 24 : 28);
    var infoRight = (song.id === 'act5') ? (cStartX - 10) : (w - 14);
    var barW = Math.max(60, infoRight - infoX);

    var pct = Math.round(progress * 100);
    var headerText = (song.id === 'act5')
      ? ('07号医生 · 治愈 ' + pct + '%')
      : (song.patientName + ' · 治愈进度 ' + pct + '%');

    ctx.fillStyle = '#fff4df';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var headerFontSize = (song.id === 'act5' && !m.isLandscape) ? 11.5 : (m.isLandscape ? 11.5 : 12);
    ctx.font = 'bold ' + headerFontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    if (ctx.measureText(headerText).width > barW) {
      ctx.font = 'bold 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    }
    ctx.fillText(truncateText(ctx, headerText, barW), infoX, colTop + 7);

    var barY = colTop + (m.isLandscape ? 17 : 19);
    var barH = m.isLandscape ? 6 : 7;
    ctx.fillStyle = 'rgba(10, 25, 41, 0.72)';
    ctx.fillRect(infoX, barY, barW, barH);
    ctx.fillStyle = '#2ef2a4';
    ctx.fillRect(infoX, barY, Math.round(barW * progress), barH);

    /* 2-line wrapped narrative subtitle pill (never cuts off Act 4 syncopation cues!) */
    var subText = activePhrase ? activePhrase.subtitle : '准备接诊，听清节拍数到第七拍……';
    var subMinTop = Math.max(barY + barH + 6, cameoBottom + 4);
    var availH = Math.max(28, h - subMinTop - 6);
    var pillH = Math.min(availH, m.isLandscape ? 36 : 42);
    var subTop = subMinTop + Math.floor((availH - pillH) * 0.5);
    var subMaxW = w - infoX - 10;

    ctx.fillStyle = 'rgba(10, 25, 41, 0.82)';
    ctx.fillRect(infoX - 2, subTop, subMaxW + 4, pillH);
    ctx.strokeStyle = 'rgba(247, 183, 84, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(infoX - 2, subTop, subMaxW + 4, pillH);

    ctx.fillStyle = '#ffe5b4';
    var subFontSize = m.isLandscape ? 11 : 11.5;
    var subLineH = m.isLandscape ? 14 : 16;
    ctx.font = '600 ' + subFontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawWrappedText(ctx, subText, infoX + 5, subTop + pillH * 0.5, subMaxW - 10, subLineH, 2);

    /* Clean divider bezel */
    ctx.fillStyle = 'rgba(46, 242, 164, 0.45)';
    ctx.fillRect(0, h - 2, w, 2);
  }

  function truncateText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var s = text;
    while (s.length > 4 && ctx.measureText(s + '…').width > maxW) {
      s = s.slice(0, -1);
    }
    return s + '…';
  }

  function tokenizeWrapText(text) {
    var tokens = [];
    var i = 0;
    var len = text.length;
    var asciiRunRe = /^[0-9A-Za-z.%+\-]$/;
    while (i < len) {
      var ch = text.charAt(i);
      if (asciiRunRe.test(ch)) {
        var run = ch;
        i++;
        while (i < len && asciiRunRe.test(text.charAt(i))) {
          run += text.charAt(i);
          i++;
        }
        tokens.push(run);
      } else {
        var code = text.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < len) {
          tokens.push(text.substr(i, 2));
          i += 2;
        } else {
          tokens.push(ch);
          i++;
        }
      }
    }
    return tokens;
  }

  function wrapChineseText(ctx, text, maxW, maxLines) {
    var limit = maxLines || 2;
    var tokens = tokenizeWrapText(text);
    var noStart = '！。，、；：？”’】）》~!?.,;:)]}…—-';
    var noEnd = '【（《“‘([{-';
    var lines = [];
    var curTokens = [];
    var curStr = '';
    var i = 0;

    while (i < tokens.length) {
      var tok = tokens[i];
      if (curTokens.length === 0 && lines.length > 0 && tok === ' ') {
        i++;
        continue;
      }
      var test = curStr + tok;
      if (curTokens.length > 0 && ctx.measureText(test).width > maxW) {
        if (lines.length >= limit - 1) {
          var last = curStr.replace(/\s+$/, '');
          while (last.length > 2 && ctx.measureText(last + '…').width > maxW) {
            last = last.slice(0, -1);
          }
          lines.push(last + '…');
          return lines;
        }

        /* Kinsoku rule: never start next line with forbidden closing punctuation or hyphen,
           and never strand an opening bracket or hyphen at the end of line 1 */
        var carry = [];
        var peekTok = (tok === ' ' && i + 1 < tokens.length) ? tokens[i + 1] : tok;
        var isForbiddenStart = (peekTok.length === 1 && noStart.indexOf(peekTok) !== -1);

        if (isForbiddenStart && curTokens.length > 1) {
          while (curTokens.length > 1 && curTokens[curTokens.length - 1] === ' ') {
            curTokens.pop();
          }
          if (curTokens.length > 1) {
            carry.unshift(curTokens.pop());
            while (carry.length > 0 && carry[0].length === 1 && noStart.indexOf(carry[0]) !== -1 && curTokens.length > 1) {
              while (curTokens.length > 1 && curTokens[curTokens.length - 1] === ' ') {
                carry.unshift(curTokens.pop());
              }
              if (curTokens.length > 1) {
                carry.unshift(curTokens.pop());
              }
            }
          }
        }

        /* Pull any stranded opening bracket, trailing connector hyphen, or CJK AA-reduplication split onto line 2 */
        var pulling = true;
        while (pulling && curTokens.length > 1) {
          pulling = false;
          while (curTokens.length > 1 && curTokens[curTokens.length - 1] === ' ') {
            curTokens.pop();
          }
          if (curTokens.length > 1) {
            var tailTok = curTokens[curTokens.length - 1];
            var nextHead = (carry.length > 0) ? carry[0] : peekTok;
            if (tailTok.length === 1 && noEnd.indexOf(tailTok) !== -1) {
              if (carry.length > 0 && tailTok === '-') {
                carry.unshift(' ');
              }
              carry.unshift(curTokens.pop());
              /* If we pulled '-', also keep its preceding operand together on line 2 */
              if (tailTok === '-' && curTokens.length > 1) {
                while (curTokens.length > 1 && curTokens[curTokens.length - 1] === ' ') {
                  carry.unshift(curTokens.pop());
                }
                if (curTokens.length > 1) {
                  carry.unshift(curTokens.pop());
                }
              }
              pulling = true;
            } else if (tailTok && nextHead && tailTok === nextHead && /[\u4e00-\u9fff]/.test(tailTok)) {
              carry.unshift(curTokens.pop());
              pulling = true;
            }
          }
        }

        lines.push(curTokens.join('').replace(/\s+$/, ''));
        curTokens = carry.slice();
        while (curTokens.length > 0 && curTokens[0] === ' ') {
          curTokens.shift();
        }
        curStr = curTokens.join('');
        if (!(curTokens.length === 0 && tok === ' ')) {
          curTokens.push(tok);
          curStr += tok;
        }
        i++;
      } else {
        curTokens.push(tok);
        curStr = test;
        i++;
      }
    }
    if (curStr.length > 0) {
      lines.push(curStr.replace(/\s+$/, ''));
    }

    /* Eliminate orphan CJK tail line (<= 2 non-punctuation chars) by pulling 2 tokens from previous line */
    if (lines.length >= 2) {
      var lastLine = lines[lines.length - 1];
      var prevLine = lines[lines.length - 2];
      var stripPunctRe = /[\s！。，、；：？”’】）》~!?.,;:)\]}…—\-【（《“‘(\[{]/g;
      var tailCore = lastLine.replace(stripPunctRe, '');
      if (tailCore.length > 0 && tailCore.length <= 2) {
        var prevToks = tokenizeWrapText(prevLine);
        var lastToks = tokenizeWrapText(lastLine);
        if (prevToks.length >= 5) {
          var pulled = [];
          var pullTarget = 2;
          var pulledNonPunct = 0;
          while (prevToks.length > 3 && pulledNonPunct < pullTarget) {
            var moved = prevToks.pop();
            pulled.unshift(moved);
            if (moved.replace(stripPunctRe, '').length > 0) {
              pulledNonPunct++;
            }
          }
          /* Respect Kinsoku & CJK AA-reduplication (e.g. 稳稳 / 慢慢 / 轻轻) */
          while (prevToks.length > 2) {
            var pTail = prevToks[prevToks.length - 1];
            var lHead = pulled[0];
            if ((pTail && pTail.length === 1 && noEnd.indexOf(pTail) !== -1) ||
                (lHead && lHead.length === 1 && noStart.indexOf(lHead) !== -1) ||
                (pTail && lHead && pTail === lHead && /[\u4e00-\u9fff]/.test(pTail))) {
              pulled.unshift(prevToks.pop());
              continue;
            } else {
              break;
            }
          }
          var candPrev = prevToks.join('').replace(/\s+$/, '');
          var candLast = (pulled.join('') + lastToks.join('')).replace(/^\s+/, '');
          if (candPrev.length > 0 && ctx.measureText(candLast).width <= maxW) {
            lines[lines.length - 2] = candPrev;
            lines[lines.length - 1] = candLast;
          }
        }
      }
    }
    return lines;
  }

  function drawWrappedText(ctx, text, x, centerY, maxW, lineHeight, maxLines) {
    var lines = wrapChineseText(ctx, text, maxW, maxLines || 2);
    var totalH = lines.length * lineHeight;
    var startY = centerY - totalH * 0.5 + lineHeight * 0.5;
    var i;
    for (i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x, startY + i * lineHeight);
    }
    return lines.length;
  }

  function drawEcgGrid(ctx, m) {
    var w = canvasW;
    var y0 = m.ecgY;
    var h = m.ecgH;

    ctx.fillStyle = '#0a1929';
    ctx.fillRect(0, y0, w, h);

    /* Minor 16px ECG paper grid */
    ctx.strokeStyle = 'rgba(46, 242, 164, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var x;
    for (x = 0; x <= w; x += 16) {
      ctx.moveTo(x + 0.5, y0);
      ctx.lineTo(x + 0.5, y0 + h);
    }
    var y;
    for (y = y0; y <= y0 + h; y += 16) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    /* Major 64px grid */
    ctx.strokeStyle = 'rgba(46, 242, 164, 0.14)';
    ctx.beginPath();
    for (x = 0; x <= w; x += 64) {
      ctx.moveTo(x + 0.5, y0);
      ctx.lineTo(x + 0.5, y0 + h);
    }
    for (y = y0; y <= y0 + h; y += 64) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
  }

  function drawSingleTrackAura(ctx, song, currentBeat, activePhrase, m) {
    var w = canvasW;
    var y0 = m.ecgY;
    var comboLevel = Math.min(1, state.combo / 8);
    var pulseBoost = state.beatPulse * 0.08;
    var hasBlackout = !!(activePhrase && activePhrase.blackoutStart > 0);

    if (song.dualTrack) {
      /* Act 5 Dual-Track Combo Aura: gentle dawn-gold harmonic border pulse + compact SYNC xN pill */
      if (state.combo >= 2) {
        ctx.save();
        var borderAlpha = Math.min(0.26, 0.07 + comboLevel * 0.13 + state.beatPulse * 0.06);
        ctx.strokeStyle = 'rgba(255, 209, 102, ' + borderAlpha.toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.strokeRect(2.5, y0 + 2.5, w - 5, m.ecgH - 5);

        if (!hasBlackout && currentBeat >= 1.75) {
          var pillText = 'SYNC ×' + state.combo;
          ctx.font = '800 9.5px "SF Mono", Menlo, monospace';
          var pillW = Math.max(66, Math.ceil(ctx.measureText(pillText).width) + 18);
          var pillH = 17;
          var pillX = m.railRight - pillW;
          var pillY = y0 + 5;
          ctx.fillStyle = 'rgba(10, 25, 41, 0.86)';
          ctx.fillRect(pillX, pillY, pillW, pillH);
          ctx.strokeStyle = (state.combo >= 4) ? 'rgba(255, 209, 102, 0.72)' : 'rgba(46, 242, 164, 0.58)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(pillX, pillY, pillW, pillH);
          ctx.fillStyle = (state.combo >= 4) ? '#ffe28a' : '#2ef2a4';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pillText, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
        }
        ctx.restore();
      }
      return;
    }

    /* Subtle top atmospheric glow that warms as resonance combo climbs */
    var auraH = Math.min(54, Math.floor(m.ecgH * 0.28));
    var auraGrad = ctx.createLinearGradient(0, y0, 0, y0 + auraH);
    var topAlpha = (0.08 + comboLevel * 0.09 + pulseBoost).toFixed(3);
    if (state.combo >= 4) {
      auraGrad.addColorStop(0, 'rgba(255, 209, 102, ' + topAlpha + ')');
      auraGrad.addColorStop(0.55, 'rgba(46, 242, 164, ' + (0.04 + comboLevel * 0.05).toFixed(3) + ')');
    } else {
      auraGrad.addColorStop(0, 'rgba(46, 242, 164, ' + topAlpha + ')');
    }
    auraGrad.addColorStop(1, 'rgba(10, 25, 41, 0)');
    ctx.save();
    ctx.fillStyle = auraGrad;
    ctx.fillRect(0, y0, w, auraH);

    /* Delicate ambient harmonic waveform ribbon along top status band */
    var waveBaseY = y0 + 20;
    ctx.strokeStyle = (state.combo >= 4)
      ? 'rgba(255, 209, 102, ' + (0.12 + comboLevel * 0.14 + pulseBoost).toFixed(3) + ')'
      : 'rgba(46, 242, 164, ' + (0.10 + comboLevel * 0.12 + pulseBoost).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    var wx;
    var amp = 2.4 + comboLevel * 3.8 + state.beatPulse * 2.2;
    for (wx = m.railLeft; wx <= m.railRight; wx += 6) {
      var phase = (wx / 32) - currentBeat * 2.2;
      var wy = waveBaseY + Math.sin(phase) * amp * Math.sin(((wx - m.railLeft) / Math.max(1, m.railRight - m.railLeft)) * Math.PI);
      if (wx === m.railLeft) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();

    /* Crisp top-left oscilloscope channel tag (alpha 0.78 for clear readability) */
    ctx.fillStyle = 'rgba(176, 206, 232, 0.78)';
    ctx.font = '700 9.5px "SF Mono", Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('LEAD II · ' + song.bpmLabel, m.railLeft, y0 + 7);

    /* Top-right combo resonance micro-bars (strictly hidden during blackout or count-in) */
    if (!hasBlackout && currentBeat >= 1.75 && state.combo >= 2) {
      var barCount = 5;
      var rightEdge = m.railRight;
      var bi;
      for (bi = 0; bi < barCount; bi++) {
        var bx = rightEdge - (barCount - bi) * 5 + 2;
        var bh = 3 + Math.round((Math.sin(currentBeat * 3.4 + bi * 1.1) * 0.5 + 0.5) * (5 + comboLevel * 5 + state.beatPulse * 3));
        ctx.fillStyle = (state.combo >= 4) ? 'rgba(255, 209, 102, 0.65)' : 'rgba(46, 242, 164, 0.62)';
        ctx.fillRect(bx, y0 + 17 - bh, 3, bh);
      }
      ctx.fillStyle = (state.overdriveTier >= 1 || state.combo >= 4) ? 'rgba(255, 226, 138, 0.92)' : 'rgba(46, 242, 164, 0.78)';
      ctx.font = '800 9.5px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      var syncTag = state.overdriveTier === 2
        ? ('⚡满频×2 · ' + state.combo)
        : (state.overdriveTier === 1 ? ('⚡超频×1.5 · ' + state.combo) : ('SYNC ×' + state.combo));
      ctx.fillText(syncTag, rightEdge - barCount * 5 - 4, y0 + 7);
    }
    ctx.restore();
  }

  function drawRailTrack(ctx, trackIdx, isDual, song, phrase, localBeat, isActiveRail, m) {
    var cy = getTrackCenterY(trackIdx, isDual, m);
    var isOverdriveVisual = (state.overdriveTier >= 1);
    var railColor = (trackIdx === 1 || isOverdriveVisual) ? '#ffd166' : '#2ef2a4';
    var dimColor = (trackIdx === 1 || isOverdriveVisual) ? 'rgba(255, 209, 102, 0.28)' : 'rgba(46, 242, 164, 0.25)';
    var isCompactDual = isDual && m.isLandscape;

    /* Track header label */
    if (isDual) {
      var label = trackIdx === 0 ? '07号医生 · 你的心轨' : '窗外病友 · 合奏接力轨';
      if (trackIdx === 1 && phrase && phrase.cameo) {
        if (phrase.cameo === 'chen') label = '陈叔 · 夜班转向灯';
        else if (phrase.cameo === 'xiaoman') label = '林小满 · 琴房大提琴';
        else if (phrase.cameo === 'gu') label = '顾爷爷 · 老巷铜怀表';
        else if (phrase.cameo === 'azhe') label = '阿哲 · 霓虹电鼓';
        else if (phrase.cameo === 'all') label = '四位病友 · 全员破晓合奏';
      }
      ctx.fillStyle = isActiveRail ? railColor : 'rgba(168, 198, 224, 0.76)';
      ctx.font = (isCompactDual ? 'bold 10.5px ' : 'bold 11px ') + '"PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, m.railLeft, cy - (isCompactDual ? 22 : 28));
    }

    /* Base guide rail line */
    ctx.strokeStyle = isActiveRail ? dimColor : 'rgba(152, 180, 206, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m.railLeft - 8, cy);
    ctx.lineTo(m.railRight + 8, cy);
    ctx.stroke();

    var phraseAlreadyJudged = phrase ? isPhraseJudged(song, phrase.index) : false;

    /* Numbered beat ticks 1..6 */
    var b;
    for (b = 1; b <= 6; b++) {
      var bx = localBeatToX(b, m);
      var passed = isActiveRail && localBeat >= b - 0.05;
      var justHit = isActiveRail && Math.abs(localBeat - b) < 0.25;
      var isBeat6Charge = (b === 6 && isActiveRail && phrase && !phraseAlreadyJudged && localBeat >= 5.95 && localBeat < 7.25);

      if (isBeat6Charge) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 209, 102, ' + (0.16 + state.beatPulse * 0.14).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(bx, cy, isCompactDual ? 11 : 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.strokeStyle = isBeat6Charge ? '#ffd166' : (passed ? railColor : 'rgba(152, 180, 206, 0.35)');
      ctx.lineWidth = justHit ? 3 : (isBeat6Charge ? 2.2 : 1.5);
      ctx.beginPath();
      ctx.moveTo(bx, cy - (justHit ? (isCompactDual ? 10 : 12) : 7));
      ctx.lineTo(bx, cy + (justHit ? (isCompactDual ? 10 : 12) : 7));
      ctx.stroke();

      ctx.fillStyle = justHit ? '#ffffff' : (isBeat6Charge ? '#ffe28a' : (passed ? railColor : 'rgba(168, 198, 224, 0.80)'));
      ctx.font = (justHit ? (isCompactDual ? '900 12px ' : '900 13px ') : '700 11px ') + '"SF Mono", Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(b), bx, cy + (isCompactDual ? 11 : 14));
    }

    /* Target Bullseye(s) for active phrase */
    if (phrase && isActiveRail) {
      var mode = phrase.mode || 'standard';
      var stdR = isCompactDual ? 14 : 16;
      var targets = [];
      if (mode === 'double') {
        targets.push({ beat: 6.5, label: '连6.5', labelPos: 'above', color: '#38e4ff', r: 10 });
        targets.push({ beat: 7.0, label: '7', labelPos: 'below', color: '#ffd166', r: 13 });
      } else if (mode === 'sync_early') {
        targets.push({ beat: 6.5, label: '抢 6.5', labelPos: 'below', color: '#ff5666', r: stdR });
      } else if (mode === 'sync_late') {
        targets.push({ beat: 7.5, label: '反 7.5', labelPos: 'below', color: '#38e4ff', r: stdR });
      } else {
        targets.push({ beat: 7.0, label: '靶心', labelPos: 'below', color: railColor, r: stdR });
      }

      /* Draw double-beat pulsing electric cyan-gold bridge arc */
      if (mode === 'double') {
        var x65 = localBeatToX(6.5, m);
        var x70 = localBeatToX(7.0, m);
        var arcMidX = (x65 + x70) * 0.5;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 228, 255, 0.88)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x65, cy);
        ctx.lineTo(x70, cy);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 209, 102, ' + (0.55 + state.beatPulse * 0.35).toFixed(3) + ')';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x65, cy - 4);
        ctx.quadraticCurveTo(arcMidX, cy - 16 - state.beatPulse * 4, x70, cy - 4);
        ctx.stroke();
        ctx.restore();
      }

      /* Draw syncopation shift chevron from beat 7 */
      if (mode === 'sync_early' || mode === 'sync_late') {
        var xRef = localBeatToX(7.0, m);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(xRef, cy - 12);
        ctx.lineTo(xRef, cy + 12);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      var ti;
      for (ti = 0; ti < targets.length; ti++) {
        var tg = targets[ti];
        var tx = localBeatToX(tg.beat, m);
        var dist = tg.beat - localBeat;

        /* Contracting approach ring (clamped safely so 7.5 rings never clip right bezel) */
        if (dist > -0.15 && dist < 1.35) {
          var maxAllowedR = Math.max(tg.r + 4, canvasW - tx - 4);
          var ar = Math.min(maxAllowedR, tg.r + Math.max(0, dist) * 22);
          ctx.strokeStyle = tg.color;
          ctx.globalAlpha = Math.max(0.2, 1 - Math.abs(dist) * 0.65);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(tx, cy, ar, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        /* Bullseye elastic stamp scale (1.0 -> 1.38 -> 1.0 over 160ms) */
        var stampScale = 1.0;
        var bsi;
        for (bsi = 0; bsi < state.bullseyeStamps.length; bsi++) {
          var bs = state.bullseyeStamps[bsi];
          if (bs.track === trackIdx && Math.abs(bs.beat - tg.beat) < 0.08) {
            var sp = 1 - (bs.timer / bs.duration);
            if (sp < 0.3) {
              stampScale = 1.0 + (sp / 0.3) * 0.38;
            } else {
              var rp = (sp - 0.3) / 0.7;
              stampScale = 1.0 + 0.38 * Math.pow(1 - rp, 2) * Math.cos(rp * Math.PI * 1.15);
            }
          }
        }

        /* Crisp true-radius outer diamond bullseye (zero overlap on 390px double-beat!) */
        var halfSide = tg.r * 0.62;
        ctx.save();
        ctx.translate(tx, cy);
        ctx.scale(stampScale, stampScale);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(10, 25, 41, 0.88)';
        ctx.fillRect(-halfSide, -halfSide, halfSide * 2, halfSide * 2);
        ctx.strokeStyle = tg.color;
        ctx.lineWidth = (tg.r <= 10) ? 2.4 : 2.8;
        ctx.strokeRect(-halfSide, -halfSide, halfSide * 2, halfSide * 2);
        ctx.restore();

        /* Glyph inside target (crisp vector lightning bolt for 6.5/7.5, mono 7 for Beat 7) */
        ctx.save();
        ctx.translate(tx, cy);
        ctx.scale(stampScale, stampScale);
        if (tg.beat === 7.0) {
          ctx.fillStyle = '#ffffff';
          ctx.font = ((tg.r <= 10) ? '900 9px ' : '900 11px ') + '"SF Mono", Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('7', 0, 0.5);
        } else {
          drawBoltIcon(ctx, 0, 0, (tg.r <= 10) ? 0.44 : 0.54, '#ffffff');
        }
        ctx.restore();

        /* Target label positioned cleanly above (6.5 double) or below (7.0 / sync) */
        if (tg.label) {
          ctx.fillStyle = tg.color;
          ctx.font = (isCompactDual ? '800 10.5px ' : '800 11px ') + '"PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          if (tg.labelPos === 'above') {
            var aboveX = isCompactDual ? (tx - 6) : tx;
            ctx.textBaseline = 'bottom';
            ctx.fillText(tg.label, aboveX, cy - (isCompactDual ? 16 : 20));
          } else {
            ctx.textBaseline = 'top';
            ctx.fillText(tg.label, tx, cy + (isCompactDual ? 17 : 20));
          }
        }

        /* Friendly tutorial prompt pill: hides immediately once judged or localBeat > 7.15 */
        if (phrase.tutorial && ti === 0 && !phraseAlreadyJudged && localBeat <= 7.15) {
          var bob = Math.sin(localBeat * Math.PI * 2) * 2.5;
          var tpW = 86;
          var tpH = 20;
          var tpCx = Math.max(tpW * 0.5 + 8, Math.min(canvasW - tpW * 0.5 - 8, tx));
          var tpCy = cy - 36 + bob;
          ctx.fillStyle = 'rgba(10, 25, 41, 0.9)';
          ctx.fillRect(tpCx - tpW * 0.5, tpCy - tpH * 0.5, tpW, tpH);
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(tpCx - tpW * 0.5, tpCy - tpH * 0.5, tpW, tpH);
          ctx.fillStyle = '#ffd166';
          ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('▼ 数到7按下', tpCx, tpCy + 0.5);
        }
      }
    }

    /* Spatial timing hit-marker ticks (0.45s) showing exact early/late hit position */
    if (state.hitMarkers.length) {
      var hmi;
      for (hmi = 0; hmi < state.hitMarkers.length; hmi++) {
        var mk = state.hitMarkers[hmi];
        if (mk.track !== trackIdx) continue;
        var mkX = localBeatToX(mk.hitBeat, m);
        var tgX = localBeatToX(mk.targetBeat, m);
        var mkAlpha = Math.max(0, Math.min(1, mk.life / mk.maxLife));
        ctx.save();
        ctx.globalAlpha = mkAlpha;
        if (Math.abs(mkX - tgX) > 2) {
          ctx.strokeStyle = mk.color;
          ctx.lineWidth = 1.5;
          ctx.globalAlpha = mkAlpha * 0.45;
          ctx.beginPath();
          ctx.moveTo(mkX, cy);
          ctx.lineTo(tgX, cy);
          ctx.stroke();
          ctx.globalAlpha = mkAlpha;
        }
        ctx.strokeStyle = mk.color;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mkX, cy - 17);
        ctx.lineTo(mkX, cy + 17);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(mkX, cy - 17, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    /* Sweeping live ECG Phosphor Trace (aliasing-free 3-stage glow + permanent Perfect QRS spikes) */
    if (phrase && isActiveRail && localBeat >= 0.75 && localBeat <= 8.5) {
      var waveScale = isCompactDual ? 0.8 : 1.0;

      /* Collect permanent Perfect QRS spikes for this phrase & track */
      var phraseSpikes = [];
      var psi;
      for (psi = 0; psi < state.perfectSpikes.length; psi++) {
        var spk = state.perfectSpikes[psi];
        if (spk.phraseIndex === phrase.index && (spk.track === trackIdx || spk.dualSync)) {
          phraseSpikes.push(spk);
        }
      }

      if (state.failingOut) {
        /* 420ms non-teleporting flatline sweep: fade existing trace crimson up to failBeat, then sweep flatline forward to railRight */
        var flProg = 1 - Math.max(0, state.failBufferTimer / 0.42);
        var failBeat = Math.max(1.0, Math.min(8.0, state.failFlatlineBeat || localBeat));
        var flTail = Math.max(1.0, failBeat - 6.6);
        var flStartX = localBeatToX(failBeat, m);
        var flEndX = flStartX + Math.min(1, flProg) * Math.max(0, m.railRight - flStartX);

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (failBeat - flTail > 0.005) {
          var histPts = buildEcgSampleBeats(flTail, failBeat, phraseSpikes);
          ctx.beginPath();
          var hi;
          for (hi = 0; hi < histPts.length; hi++) {
            var hpx = localBeatToX(histPts[hi], m);
            var hpy = cy + ecgWaveOffset(histPts[hi], phraseSpikes) * waveScale;
            if (hi === 0) ctx.moveTo(hpx, hpy);
            else ctx.lineTo(hpx, hpy);
          }
          ctx.strokeStyle = 'rgba(255, 86, 102, ' + (0.24 * (1 - flProg * 0.45)).toFixed(3) + ')';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 138, 150, ' + (0.62 * (1 - flProg * 0.45)).toFixed(3) + ')';
          ctx.lineWidth = 2.1;
          ctx.stroke();
        }

        var dropY = cy + ecgWaveOffset(failBeat, phraseSpikes) * waveScale;
        ctx.strokeStyle = 'rgba(255, 86, 102, 0.42)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(flStartX, dropY);
        ctx.lineTo(flStartX, cy);
        ctx.lineTo(flEndX, cy);
        ctx.stroke();
        ctx.strokeStyle = '#ff8a96';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = '#ff5666';
        ctx.beginPath();
        ctx.arc(flEndX, cy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (localBeat < 1.0) {
        /* 0.25-beat Beat 1 telegraph lead-in glow right at railLeft */
        var leadProg = (localBeat - 0.75) / 0.25;
        var lx = localBeatToX(1.0, m);
        ctx.save();
        ctx.fillStyle = railColor;
        ctx.globalAlpha = 0.25 + leadProg * 0.55;
        ctx.beginPath();
        ctx.arc(lx, cy, 4 + leadProg * 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        var headBeat = Math.min(8.05, localBeat);
        /* Advance visualHeadBeat across any stamped early-Perfect QRS spike so the -34px spike erupts on Frame 0! */
        var visualHeadBeat = headBeat;
        for (psi = 0; psi < phraseSpikes.length; psi++) {
          var spBeat = phraseSpikes[psi].localBeat;
          if (headBeat >= spBeat - 0.35 && spBeat + 0.035 > visualHeadBeat) {
            visualHeadBeat = Math.min(8.05, spBeat + 0.035);
          }
        }
        var tailStart = Math.max(1.0, visualHeadBeat - 6.6);

        /* 3-stage fading phosphor trail segments (tail -> mid -> hot leading phosphor) */
        var seg1End = Math.max(tailStart, visualHeadBeat - 3.6);
        var seg2End = Math.max(seg1End, visualHeadBeat - 1.3);
        var stages = [
          { from: tailStart, to: seg1End, glowW: 4.5, glowA: 0.11, coreW: 1.9, coreA: 0.34, coreColor: railColor },
          { from: seg1End, to: seg2End, glowW: 5.5, glowA: 0.22, coreW: 2.3, coreA: 0.72, coreColor: '#a6ffdc' },
          { from: seg2End, to: visualHeadBeat, glowW: 6.8, glowA: 0.38, coreW: 2.7, coreA: 1.0, coreColor: '#eafff6' }
        ];

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        var stIdx;
        for (stIdx = 0; stIdx < stages.length; stIdx++) {
          var stg = stages[stIdx];
          if (stg.to - stg.from <= 0.002) continue;
          var pts = buildEcgSampleBeats(stg.from, stg.to, phraseSpikes);
          ctx.beginPath();
          var pi;
          for (pi = 0; pi < pts.length; pi++) {
            var pxPt = localBeatToX(pts[pi], m);
            var pyPt = cy + ecgWaveOffset(pts[pi], phraseSpikes) * waveScale;
            if (pi === 0) ctx.moveTo(pxPt, pyPt);
            else ctx.lineTo(pxPt, pyPt);
          }
          /* Outer phosphor halo */
          ctx.strokeStyle = railColor;
          ctx.lineWidth = stg.glowW;
          ctx.globalAlpha = stg.glowA;
          ctx.stroke();

          /* Crisp phosphor core */
          ctx.strokeStyle = (isOverdriveVisual && stIdx >= 1) ? '#fff4c4' : stg.coreColor;
          ctx.lineWidth = stg.coreW;
          ctx.globalAlpha = stg.coreA;
          ctx.stroke();

          /* Tier-2 Full Overdrive dual harmonic emerald overtone trace */
          if (state.overdriveTier >= 2 && stIdx === 2) {
            ctx.strokeStyle = 'rgba(46, 242, 164, 0.62)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            for (pi = 0; pi < pts.length; pi++) {
              var hox = localBeatToX(pts[pi], m);
              var hoy = cy + ecgWaveOffset(pts[pi], phraseSpikes) * waveScale - 4.5;
              if (pi === 0) ctx.moveTo(hox, hoy);
              else ctx.lineTo(hox, hoy);
            }
            ctx.stroke();
          }
        }

        /* Extra emerald-gold glow highlight directly on every stamped Perfect QRS spike */
        for (psi = 0; psi < phraseSpikes.length; psi++) {
          var pBeat = phraseSpikes[psi].localBeat;
          if (pBeat >= tailStart && pBeat <= visualHeadBeat) {
            var sFrom = Math.max(tailStart, pBeat - 0.08);
            var sTo = Math.min(visualHeadBeat, pBeat + 0.08);
            var sPts = buildEcgSampleBeats(sFrom, sTo, phraseSpikes);
            ctx.beginPath();
            var spi;
            for (spi = 0; spi < sPts.length; spi++) {
              var spx = localBeatToX(sPts[spi], m);
              var spy = cy + ecgWaveOffset(sPts[spi], phraseSpikes) * waveScale;
              if (spi === 0) ctx.moveTo(spx, spy);
              else ctx.lineTo(spx, spy);
            }
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 6.5;
            ctx.globalAlpha = 0.44;
            ctx.stroke();
            ctx.strokeStyle = '#fff3c4';
            ctx.lineWidth = 2.6;
            ctx.globalAlpha = 1;
            ctx.stroke();
          }
        }

        /* Check beat-relative amber pre-charge halo on ECG head orb before target (suppressed during blackout blind-count!) */
        var isBlackoutActive = !!(phrase.blackoutStart > 0 && !phraseAlreadyJudged && visualHeadBeat >= phrase.blackoutStart - 0.35);
        var orbPreCharge = false;
        var nextTargetBeat = (phrase.mode === 'double' || phrase.mode === 'sync_early')
          ? 6.5
          : ((phrase.mode === 'sync_late') ? 7.5 : 7.0);
        if (!isBlackoutActive && !phraseAlreadyJudged && visualHeadBeat >= nextTargetBeat - 1.05 && visualHeadBeat <= nextTargetBeat + 0.15) {
          orbPreCharge = true;
        }

        /* Bright Pulse Head Orb */
        var hx = localBeatToX(visualHeadBeat, m);
        var hy = cy + ecgWaveOffset(visualHeadBeat, phraseSpikes) * waveScale;
        if (orbPreCharge) {
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hx, hy, 14 + state.beatPulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = orbPreCharge ? '#ffd166' : railColor;
        ctx.beginPath();
        ctx.arc(hx, hy, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = railColor;
        ctx.beginPath();
        ctx.arc(hx, hy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawBlackoutVeil(ctx, song, phrase, localBeat, m) {
    if (!phrase || !phrase.blackoutStart) return;
    /* Immediately shatter blackout veil & preview once this phrase's note is hit! */
    if (isPhraseJudged(song, phrase.index)) return;

    var startB = phrase.blackoutStart;
    var rangeLabel = Math.round(startB) + '-7';
    var xStart = Math.max(0, localBeatToX(startB - 0.2, m));
    var veilW = canvasW - xStart;
    var y0 = m.ecgY + 4;
    var h = m.ecgH - 8;

    /* Fade in smoothly starting 0.6 beats before blackoutStart, clear right after beat 7.25 */
    var alpha = 0;
    if (localBeat >= startB - 0.6 && localBeat < 7.22) {
      alpha = Math.min(1, (localBeat - (startB - 0.6)) / 0.55);
    } else if (localBeat >= 7.22 && localBeat < 7.75) {
      alpha = Math.max(0, 1 - (localBeat - 7.22) / 0.53);
    }

    /* Early Beat 1 telegraph: subtle dashed amber zone; hide text banner once alpha > 0.12 */
    if (localBeat >= 0.75 && localBeat < startB + 0.1) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - alpha);
      ctx.fillStyle = 'rgba(247, 183, 84, 0.055)';
      ctx.fillRect(xStart, y0, veilW - 3, h);
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(xStart + 1, y0 + 1, veilW - 5, h - 2);
      ctx.setLineDash([]);

      if (alpha <= 0.12) {
        ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
        ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(rangeLabel + ' 即将断片盲数', canvasW - 10, y0 + 6);
      }
      ctx.restore();
    }

    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (saveState.settings.reduceGlitch) {
      /* Calm, completely flicker-free frosted glass curtain */
      ctx.fillStyle = 'rgba(14, 34, 54, 0.96)';
      ctx.fillRect(xStart, y0, veilW, h);
      ctx.strokeStyle = 'rgba(247, 183, 84, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(xStart + 1, y0 + 1, veilW - 2, h - 2);
    } else {
      /* Tasteful retro monitor static curtain (low-contrast, eye-friendly) */
      ctx.fillStyle = 'rgba(12, 28, 46, 0.95)';
      ctx.fillRect(xStart, y0, veilW, h);

      var band;
      for (band = 0; band < 18; band++) {
        var by = y0 + (band / 18) * h;
        var bh = h / 18;
        var shade = ((band * 37 + Math.floor(localBeat * 14)) % 5) * 0.035;
        ctx.fillStyle = 'rgba(180, 215, 240, ' + (0.04 + shade) + ')';
        ctx.fillRect(xStart, by, veilW, bh - 1);
      }
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(xStart + 1, y0 + 1, veilW - 2, h - 2);
    }

    var badgeY = y0 + h - 32;
    /* Muted / accessibility rhythmic visual beat-count pill cleanly at bottom-left of blackout zone */
    if (saveState.settings.muted && localBeat < 7.15) {
      var curStep = Math.floor(localBeat + 0.04);
      var bFrac = localBeat - Math.floor(localBeat);
      if (bFrac < 0) bFrac += 1;
      var stepPop = Math.max(0, 1 - bFrac * 3.5);
      var badgeW = Math.min(veilW - 14, 150);
      var badgeH = 26;
      var badgeX = xStart + 7;

      ctx.fillStyle = 'rgba(10, 25, 41, 0.95)';
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
      ctx.strokeStyle = 'rgba(46, 242, 164, ' + (0.55 + stepPop * 0.45) + ')';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

      ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#98b4ce';
      ctx.fillText('静音节拍', badgeX + 6, badgeY + badgeH * 0.5);

      var steps = [4, 5, 6];
      var si;
      for (si = 0; si < steps.length; si++) {
        var stNum = steps[si];
        var sx = badgeX + 64 + si * 26;
        var isNow = (curStep === stNum);
        var isDone = (curStep > stNum);
        ctx.fillStyle = isNow ? '#2ef2a4' : (isDone ? 'rgba(46, 242, 164, 0.28)' : 'rgba(152, 180, 206, 0.16)');
        ctx.fillRect(sx - 9, badgeY + 4, 18, 18);
        ctx.fillStyle = isNow ? '#062118' : (isDone ? '#2ef2a4' : '#98b4ce');
        ctx.font = (isNow ? '900 12px ' : '700 11px ') + '"SF Mono", Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(stNum), sx, badgeY + badgeH * 0.5 + 0.5);
      }
    }

    /* Friendly calm badge telling player to count by ear (or visual counter when muted) */
    var pillW = Math.min(veilW - 16, 178);
    var pillX = xStart + (veilW - pillW) * 0.5;
    var pillY = y0 + h * 0.50 - 16;
    if (saveState.settings.muted && pillY + 36 > badgeY) {
      pillY = Math.max(y0 + 8, badgeY - 38);
    }
    ctx.fillStyle = 'rgba(10, 25, 41, 0.92)';
    ctx.fillRect(pillX, pillY, pillW, 32);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, 32);

    ctx.fillStyle = '#ffe28a';
    ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var msg = saveState.settings.muted
      ? '静音辅助 · 看拍数到七!'
      : (saveState.settings.reduceGlitch ? '柔和遮光 · 听拍数到七' : '信号断片 · 闭眼数到七!');
    ctx.fillText(msg, pillX + pillW * 0.5, pillY + 16);

    ctx.restore();
  }

  function renderGameCanvas(dt) {
    if (!el.gameCanvas || !state.activeSong) return;
    var ctx = el.gameCanvas.getContext('2d');
    var song = state.activeSong;
    /* Visual-only hit-stop freezes visual songTime & particles for 38-48ms without touching Web Audio clock! */
    var visDt = (state.hitStopTimer > 0) ? 0 : dt;
    var songTime = state.failingOut
      ? state.failFlatlineTime
      : ((state.hitStopTimer > 0) ? state.frozenVisualSongTime : Audio.getSongTime());
    var currentBeat = song.clock.secToBeat(songTime);
    var m = getLayoutMetrics();

    /* Find active phrase cleanly 0.25 beats early so Beat 1 & Act 5 rail switches telegraph without swallow */
    var activePhrase = null;
    var localBeat = 0;
    var i;
    for (i = 0; i < song.phrases.length; i++) {
      var p = song.phrases[i];
      var isLast = (i === song.phrases.length - 1);
      var phraseEnd = isLast ? (p.endBeat + 0.6) : (p.endBeat - 0.25);
      if (currentBeat >= p.startBeat - 0.25 && currentBeat < phraseEnd) {
        activePhrase = p;
        localBeat = (currentBeat - p.startBeat) + 1.0;
        break;
      }
    }

    ctx.save();
    ctx.scale(canvasDpr, canvasDpr);

    /* Unshaken solid navy base eliminates any ghost border smears during trauma shake */
    ctx.fillStyle = '#0a1929';
    ctx.fillRect(0, 0, canvasW, canvasH);

    /* Trauma² multi-frequency sine dynamic-overscan shake + Act 4 & 5 rhythmic zoom bounce */
    var sx = 0;
    var sy = 0;
    var roll = 0;
    var overscan = 1;
    var zoom = 1;
    if (!saveState.settings.reduceShake && !prefersReducedMotion()) {
      if (state.trauma > 0.005) {
        var s2 = state.trauma * state.trauma;
        var st = state.shakeClock;
        sx = (Math.sin(st * 47.3) * 0.6 + Math.sin(st * 89.1) * 0.4) * 7 * s2;
        sy = (Math.cos(st * 53.7) * 0.6 + Math.sin(st * 97.4) * 0.4) * 5 * s2;
        roll = Math.sin(st * 37.9) * 0.012 * s2;
        var overscanX = 1 + ((7 * s2 + Math.abs(roll) * canvasH * 0.5) * 2) / Math.max(1, canvasW);
        var overscanY = 1 + ((5 * s2 + Math.abs(roll) * canvasW * 0.5) * 2) / Math.max(1, canvasH);
        overscan = Math.max(overscanX, overscanY);
      }
      if (song.zoomPulse && state.beatPulse > 0) {
        zoom = 1 + state.beatPulse * 0.016;
      }
    }
    var totalScale = zoom * overscan;
    if (totalScale !== 1 || sx !== 0 || sy !== 0 || roll !== 0) {
      ctx.translate(canvasW * 0.5 + sx, canvasH * 0.5 + sy);
      if (roll !== 0) ctx.rotate(roll);
      ctx.scale(totalScale, totalScale);
      ctx.translate(-canvasW * 0.5, -canvasH * 0.5);
    }

    /* 1. Upper Ward Scene */
    drawWardScene(ctx, song, currentBeat, activePhrase, m);

    /* 2. Lower ECG Oscilloscope Grid + Single-Track Top Status/Combo Aura */
    drawEcgGrid(ctx, m);
    drawSingleTrackAura(ctx, song, currentBeat, activePhrase, m);

    /* 3. Single or Dual ECG Rail(s) */
    if (song.dualTrack) {
      var topActive = activePhrase ? (activePhrase.track === 0 || activePhrase.dualSync) : false;
      var botActive = activePhrase ? (activePhrase.track === 1 || activePhrase.dualSync) : false;
      drawRailTrack(ctx, 0, true, song, activePhrase, localBeat, topActive, m);
      drawRailTrack(ctx, 1, true, song, activePhrase, localBeat, botActive, m);
    } else {
      drawRailTrack(ctx, 0, false, song, activePhrase, localBeat, !!activePhrase, m);
    }

    /* 4. Count-in banner (at ecgY + 0.24*ecgH) + soft ghost [7] diamond preview */
    if (currentBeat < 1.75) {
      var ghostX = localBeatToX(7.0, m);
      var ghostY = getTrackCenterY(0, song.dualTrack, m);
      var ghostR = (song.dualTrack && m.isLandscape) ? 14 : 16;
      var ghostHalf = ghostR * 0.62;
      var ghostAlpha = 0.42 + state.beatPulse * 0.28;

      ctx.save();
      ctx.globalAlpha = ghostAlpha;
      ctx.translate(ghostX, ghostY);
      ctx.rotate(Math.PI / 4);
      ctx.setLineDash([4, 3]);
      ctx.fillStyle = 'rgba(46, 242, 164, 0.12)';
      ctx.fillRect(-ghostHalf, -ghostHalf, ghostHalf * 2, ghostHalf * 2);
      ctx.strokeStyle = song.accentColor || '#2ef2a4';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-ghostHalf, -ghostHalf, ghostHalf * 2, ghostHalf * 2);
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = ghostAlpha + 0.15;
      ctx.fillStyle = '#d7ffef';
      ctx.font = '900 11px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', ghostX, ghostY + 0.5);
      ctx.fillStyle = 'rgba(46, 242, 164, 0.85)';
      ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText('靶心', ghostX, ghostY + 19);
      ctx.restore();

      var ciLabel = '预备 · 1 — 2';
      if (currentBeat >= 1.0) {
        ciLabel = '预备 · 1 — [2]';
      } else if (currentBeat >= 0.0) {
        ciLabel = '预备 · [1] — 2';
      }
      var bannerY = (song.dualTrack && m.isLandscape)
        ? (m.ecgY + 18)
        : (m.ecgY + m.ecgH * 0.24);
      var bannerW = 164;
      var bannerH = 28;
      var pulseScale = 1 + state.beatPulse * 0.06;

      ctx.save();
      ctx.translate(canvasW * 0.5, bannerY);
      ctx.scale(pulseScale, pulseScale);
      ctx.fillStyle = 'rgba(10, 25, 41, 0.92)';
      ctx.fillRect(-bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH);
      ctx.strokeStyle = currentBeat >= 1.0 ? '#ffd166' : '#2ef2a4';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH);
      ctx.fillStyle = currentBeat >= 1.0 ? '#ffe28a' : '#2ef2a4';
      ctx.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ciLabel, 0, 0.5);
      ctx.restore();
    }

    /* 4b. Act 5 Tempo-Lift Flash Callout Banner inside ECG grid */
    if (state.tempoCalloutTimer > 0 && state.tempoCalloutText) {
      var tcAlpha = Math.min(1, state.tempoCalloutTimer * 1.6);
      var tcY = (song.dualTrack && m.isLandscape) ? (m.ecgY + 15) : (m.ecgY + 18);
      var tcW = Math.min(canvasW - 24, 198);
      var tcH = 24;
      ctx.save();
      ctx.globalAlpha = tcAlpha;
      ctx.fillStyle = 'rgba(10, 25, 41, 0.92)';
      ctx.fillRect(canvasW * 0.5 - tcW * 0.5, tcY - tcH * 0.5, tcW, tcH);
      ctx.strokeStyle = state.tempoCalloutColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(canvasW * 0.5 - tcW * 0.5, tcY - tcH * 0.5, tcW, tcH);
      ctx.fillStyle = state.tempoCalloutColor;
      ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.tempoCalloutText, canvasW * 0.5, tcY + 0.5);
      ctx.restore();
    }

    /* 5. Act 3 / Act 5 Signal Blackout Curtain + Glass-Shatter Shards / Frosted Slide */
    if (activePhrase && activePhrase.blackoutStart > 0) {
      drawBlackoutVeil(ctx, song, activePhrase, localBeat, m);
    }

    /* 5b. Smooth 220ms frosted-curtain slide-open (reduceGlitch mode) */
    if (state.curtainSlide) {
      var cs = state.curtainSlide;
      cs.timer -= dt;
      if (cs.timer <= 0) {
        state.curtainSlide = null;
      } else {
        var cProg = 1 - (cs.timer / cs.duration);
        var slideOff = cProg * cProg * cs.veilW;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - cProg);
        ctx.fillStyle = 'rgba(14, 34, 54, 0.94)';
        ctx.fillRect(cs.xStart + slideOff, cs.y0, cs.veilW, cs.h);
        ctx.strokeStyle = 'rgba(247, 183, 84, 0.4)';
        ctx.lineWidth = 2;
        ctx.strokeRect(cs.xStart + slideOff + 1, cs.y0 + 1, cs.veilW - 2, cs.h - 2);
        ctx.restore();
      }
    }

    /* 5c. Radial glass-crack flashes (4 jagged flashes on blackout shatter) */
    for (i = state.crackFlashes.length - 1; i >= 0; i--) {
      var cf = state.crackFlashes[i];
      cf.life -= dt;
      if (cf.life <= 0) {
        state.crackFlashes.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, cf.life / cf.maxLife);
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cf.x0, cf.y0);
      ctx.lineTo(cf.xm, cf.ym);
      ctx.lineTo(cf.x1, cf.y1);
      ctx.stroke();
      ctx.restore();
    }

    /* 5d. Translucent glass polygon shards (gravity 520, rotation) */
    for (i = state.shards.length - 1; i >= 0; i--) {
      var sh = state.shards[i];
      sh.vy += 520 * visDt;
      sh.x += sh.vx * visDt;
      sh.y += sh.vy * visDt;
      sh.angle += sh.vAngle * visDt;
      sh.life -= visDt;
      if (sh.life <= 0) {
        state.shards.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, sh.life / sh.maxLife);
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.angle);
      ctx.beginPath();
      var kSh;
      for (kSh = 0; kSh < sh.pts.length; kSh++) {
        if (kSh === 0) ctx.moveTo(sh.pts[kSh].x, sh.pts[kSh].y);
        else ctx.lineTo(sh.pts[kSh].x, sh.pts[kSh].y);
      }
      ctx.closePath();
      ctx.fillStyle = sh.tint;
      ctx.fill();
      ctx.strokeStyle = sh.stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    /* 6. Shockwave Rings */
    for (i = state.rings.length - 1; i >= 0; i--) {
      var rg = state.rings[i];
      rg.radius += (rg.maxRadius - rg.radius) * Math.min(1, visDt * 11);
      rg.alpha -= visDt * 2.4;
      if (rg.alpha <= 0) {
        state.rings.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = rg.alpha;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    /* 7. Pixel Medical Particles (frame-rate-independent drag Math.pow(0.94, dt * 60)) */
    var pDrag = Math.pow(0.94, visDt * 60);
    for (i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.x += pt.vx * visDt;
      pt.y += pt.vy * visDt;
      pt.vx *= pDrag;
      pt.vy *= pDrag;
      pt.life -= visDt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillRect(Math.round(pt.x - pt.size * 0.5), Math.round(pt.y - pt.size * 0.5), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    /* 8. Floating Judgment Text (0.12s elastic pop-in scale, dedicated non-colliding lane) */
    for (i = state.floatTexts.length - 1; i >= 0; i--) {
      var ft = state.floatTexts[i];
      ft.y -= visDt * 20;
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatTexts.splice(i, 1);
        continue;
      }
      var age = ft.maxLife - ft.life;
      var popScale = 1;
      if (age < 0.12 && !prefersReducedMotion()) {
        var pp = age / 0.12;
        if (pp < 0.55) {
          popScale = 0.65 + (pp / 0.55) * 0.53; /* 0.65 -> 1.18 */
        } else {
          popScale = 1.18 - ((pp - 0.55) / 0.45) * 0.18; /* 1.18 -> 1.0 */
        }
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 2.4);
      var clampedX = Math.max(70, Math.min(canvasW - 70, ft.x));
      var clampedY = Math.max(m.ecgY + 12, ft.y);
      ctx.translate(clampedX, clampedY);
      ctx.scale(popScale, popScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var isCompactDualText = !!(song.dualTrack && m.isLandscape);
      var ftFont = isCompactDualText ? '900 14px ' : '900 15.5px ';
      ctx.font = ftFont + '"PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#071422';
      ctx.fillText(ft.text, 1.5, -1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, -3);
      if (ft.sub) {
        var subDy = isCompactDualText ? 9.5 : 10;
        ctx.font = '700 10.5px "SF Mono", Menlo, monospace';
        ctx.fillStyle = '#071422';
        ctx.fillText(ft.sub, 1, subDy + 1);
        ctx.fillStyle = '#e8f5ff';
        ctx.fillText(ft.sub, 0, subDy);
      }
      ctx.restore();
    }

    /* 9. WCAG-compliant monitor feedback flash (reduceFlash -> soft 4px inner border glow alpha <= 0.25) */
    if (state.flashAlpha > 0.01 && state.flashColor) {
      ctx.save();
      if (saveState.settings.reduceFlash || prefersReducedMotion()) {
        ctx.strokeStyle = state.flashBorderColor || state.flashColor;
        ctx.globalAlpha = Math.min(0.25, state.flashAlpha * 0.25);
        ctx.lineWidth = 4;
        ctx.strokeRect(2, m.ecgY + 2, canvasW - 4, m.ecgH - 4);
      } else {
        ctx.fillStyle = state.flashColor;
        ctx.globalAlpha = state.flashAlpha;
        ctx.fillRect(0, m.ecgY, canvasW, m.ecgH);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /* ==================== TITLE SCREEN LIVE MINI ECG ==================== */
  function renderTitleEcg(dt) {
    if (!el.titleCanvas || state.screen !== 'title') return;
    state.titleAnimTime += dt;
    var info = syncCanvasDpr(el.titleCanvas);
    if (!info) return;
    var ctx = info.ctx;
    var w = info.w;
    var h = info.h;
    var cy = h * 0.52;
    var ampScale = Math.min(1.0, h / 106);

    ctx.fillStyle = '#0a1929';
    ctx.fillRect(0, 0, w, h);

    /* Subtle square grid (1:1 aspect ratio) */
    ctx.strokeStyle = 'rgba(46, 242, 164, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var gx;
    for (gx = 0; gx <= w; gx += 18) {
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, h);
    }
    var gy;
    for (gy = 0; gy <= h; gy += 18) {
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(w, gy + 0.5);
    }
    ctx.stroke();

    /* 7-beat cycle demo animation */
    var cycleBeat = 1.0 + ((state.titleAnimTime * 1.85) % 7.2);
    var left = 24;
    var right = w - 30;
    var circleR = Math.min(12, Math.max(9, Math.floor(h * 0.12)));

    var b;
    for (b = 1; b <= 7; b++) {
      var bx = left + ((b - 1) / 6) * (right - left);
      var isSeven = (b === 7);
      ctx.fillStyle = isSeven ? '#ffd166' : 'rgba(168, 198, 224, 0.80)';
      ctx.font = isSeven ? '900 12px monospace' : '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(isSeven ? '[7]' : String(b), bx, h - 8);

      if (isSeven) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, cy, circleR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    /* Aliasing-free sweeping trace cleanly centered on Beat 7 bullseye */
    var head = Math.min(7.0, cycleBeat);
    var tPts = buildEcgSampleBeats(1.0, head, null);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    var ti;
    for (ti = 0; ti < tPts.length; ti++) {
      var t = tPts[ti];
      var px = left + ((t - 1) / 6) * (right - left);
      var py = cy + ecgWaveOffset(t, null) * ampScale;
      if (ti === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(46, 242, 164, 0.3)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#2ef2a4';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    /* Glow burst right when demo pulse hits beat 7 */
    if (cycleBeat >= 6.9 && cycleBeat < 7.6) {
      var bx7 = right;
      var prog = (cycleBeat - 6.9) / 0.7;
      ctx.strokeStyle = 'rgba(255, 209, 102, ' + (1 - prog) + ')';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(bx7, cy, circleR + prog * 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    var hx = left + ((Math.min(7.0, head) - 1) / 6) * (right - left);
    var hy = cy + ecgWaveOffset(Math.min(7.0, head), null) * ampScale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ==================== MAIN GAME LOOP ==================== */
  function stepHeartSpring(dt) {
    /* Damped harmonic spring (stiffness = 320, damping = 14) */
    var step = Math.min(dt, 0.02);
    var remain = dt;
    while (remain > 0.0001) {
      var h = remain > step ? step : remain;
      var fx = (1 - state.heartScaleX) * 320 - state.heartVelX * 14;
      var fy = (1 - state.heartScaleY) * 320 - state.heartVelY * 14;
      state.heartVelX += fx * h;
      state.heartVelY += fy * h;
      state.heartScaleX += state.heartVelX * h;
      state.heartScaleY += state.heartVelY * h;
      remain -= h;
    }
    if (state.heartScaleX < 0.5) state.heartScaleX = 0.5;
    if (state.heartScaleX > 1.9) state.heartScaleX = 1.9;
    if (state.heartScaleY < 0.45) state.heartScaleY = 0.45;
    if (state.heartScaleY > 1.7) state.heartScaleY = 1.7;
  }

  function updateGameplay(dt) {
    if (state.screen !== 'playing' || state.paused || !state.activeSong || state.songFinished) {
      return;
    }

    /* Real-time trauma decay & visual-only hit-stop countdown */
    state.shakeClock += dt;
    if (state.trauma > 0) {
      state.trauma = Math.max(0, state.trauma - dt * 2.4);
    }
    if (state.hitStopTimer > 0) {
      state.hitStopTimer = Math.max(0, state.hitStopTimer - dt);
    }

    /* 420ms flatline buffer countdown before fail modal opens */
    if (state.failingOut) {
      state.failBufferTimer -= dt;
      stepHeartSpring(dt);
      if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 3.8);
      if (state.padPressTimer > 0) {
        state.padPressTimer -= dt;
        if (state.padPressTimer <= 0) clearDefibPadClasses();
      }
      if (state.failBufferTimer <= 0 && !state.songFinished) {
        finishAct(false);
      }
      return;
    }

    /* 1. Drive zero-drift Web Audio 120ms lookahead scheduler */
    Audio.updateSchedule();

    var song = state.activeSong;
    var now = Audio.getSongTime();
    var curBeat = song.clock.secToBeat(now);
    var curBpm = Math.round(song.clock.getBpmAtSec(now));

    /* Determine active phrase for heartbeat spring pulses & blackout filter softening */
    var activePhrase = null;
    var localBeat = 0;
    var pi;
    for (pi = 0; pi < song.phrases.length; pi++) {
      var ph = song.phrases[pi];
      if (curBeat >= ph.startBeat - 0.1 && curBeat < ph.endBeat) {
        activePhrase = ph;
        localBeat = (curBeat - ph.startBeat) + 1.0;
        break;
      }
    }

    /* Soften musicFilter (1150Hz) during Act 3/5 blackout so watch/cues gleam crystal-clear */
    var shouldSoftenBlackout = !!(
      activePhrase &&
      activePhrase.blackoutStart > 0 &&
      !isPhraseJudged(song, activePhrase.index) &&
      localBeat >= activePhrase.blackoutStart - 0.55 &&
      localBeat < 7.25
    );
    Audio.setBlackoutSoftening(shouldSoftenBlackout);

    /* Update live BPM readout, Act 5 tempo-lift flash callout & LED blink */
    if (el.hudBpmVal.textContent !== String(curBpm)) {
      el.hudBpmVal.textContent = String(curBpm);
    }
    if (state.lastBpm > 0 && curBpm > state.lastBpm) {
      if (curBpm >= 124) {
        state.tempoCalloutText = curBpm + ' BPM · 破晓合奏';
        state.tempoCalloutColor = '#ffd166';
        triggerMonitorFlash('rgba(255, 209, 102, 0.2)', 'rgba(255, 209, 102, 0.9)', 0.85);
      } else {
        state.tempoCalloutText = curBpm + ' BPM · 协奏提速';
        state.tempoCalloutColor = '#38e4ff';
        triggerMonitorFlash('rgba(56, 228, 255, 0.16)', 'rgba(56, 228, 255, 0.85)', 0.85);
      }
      state.tempoCalloutTimer = 2.4;
    }
    state.lastBpm = curBpm;

    var beatInt = Math.floor(curBeat);
    if (beatInt !== state.lastBeatInt) {
      state.lastBeatInt = beatInt;
      state.beatPulse = 1.0;
      el.hudBpmLed.classList.add('led-on');

      /* Live beating heart spring pulse on Beats 1-5 & swelling anticipation on Beat 6 */
      if (activePhrase) {
        var localBeatInt = (beatInt - activePhrase.startBeat) + 1;
        if (localBeatInt >= 1 && localBeatInt <= 5) {
          state.heartScaleX = 1.18;
          state.heartScaleY = 0.86;
          state.heartVelX += 0.55;
          state.heartVelY -= 0.45;
        } else if (localBeatInt === 6) {
          state.heartScaleX = 1.24;
          state.heartScaleY = 0.82;
          state.heartVelX += 0.95;
          state.heartVelY -= 0.72;
        }
      }
    } else if (state.beatPulse < 0.65) {
      el.hudBpmLed.classList.remove('led-on');
    }

    /* 2. Check for missed notes past +activeOkWin + dynamic next-note defib hint */
    var notes = song.notes;
    var activeOkWin = getOkSec();
    var chargeActive = false;
    var nextHintMode = shouldSoftenBlackout ? 'blackout' : 'standard';
    var nextUnjudgedFound = false;
    var i;
    for (i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.judged) continue;
      var delta = now - n.time;
      if (delta > activeOkWin) {
        judgeNote(n, delta, false);
        if (state.songFinished || state.failingOut) return;
      } else {
        if (!nextUnjudgedFound) {
          nextUnjudgedFound = true;
          if (!shouldSoftenBlackout) {
            if (n.type === 'double_first' || n.type === 'double_second') nextHintMode = 'double';
            else if (n.type === 'sync_early') nextHintMode = 'sync_early';
            else if (n.type === 'sync_late') nextHintMode = 'sync_late';
            else nextHintMode = 'standard';
          }
        }
        if (curBeat >= n.beat - 1.05 && delta <= activeOkWin) {
          chargeActive = true;
        }
      }
    }

    if (el.defibHintText && nextHintMode !== state.lastDefibHintMode) {
      state.lastDefibHintMode = nextHintMode;
      if (nextHintMode === 'blackout') {
        el.defibHintText.innerHTML = '🎧 屏幕断片 · 听怀表节拍盲数起搏';
      } else if (nextHintMode === 'double') {
        el.defibHintText.innerHTML = '⚡ 危急双拍 · 6.5 + 7 连续按两下！';
      } else if (nextHintMode === 'sync_early') {
        el.defibHintText.innerHTML = '⚡ 抢拍切分 · 提前在 6.5 拍按下！';
      } else if (nextHintMode === 'sync_late') {
        el.defibHintText.innerHTML = '⚡ 反拍切分 · 延后至 7.5 拍按下！';
      } else {
        el.defibHintText.innerHTML = '数到第 7 拍按下<span class="kb-hint"> · SPACE / J</span>';
      }
    }

    /* Highlight Defib pad when target beat is imminent (strictly suppressed during blackout blind-count!) */
    if (chargeActive && !shouldSoftenBlackout) {
      el.btnDefib.classList.add('pad-charge');
    } else {
      el.btnDefib.classList.remove('pad-charge');
    }

    /* 3. Decay juice animations & spring physics */
    if (state.hitStopTimer <= 0) {
      state.beatPulse = Math.max(0, state.beatPulse - dt * 5.2);
    }
    stepHeartSpring(dt);
    if (state.flashAlpha > 0) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 3.8);
    if (state.expressionTimer > 0) {
      state.expressionTimer = Math.max(0, state.expressionTimer - dt);
    }
    if (state.tempoCalloutTimer > 0) {
      state.tempoCalloutTimer = Math.max(0, state.tempoCalloutTimer - dt);
    }
    if (state.padPressTimer > 0) {
      state.padPressTimer -= dt;
      if (state.padPressTimer <= 0) {
        clearDefibPadClasses();
      }
    }

    for (i = state.hitMarkers.length - 1; i >= 0; i--) {
      state.hitMarkers[i].life -= dt;
      if (state.hitMarkers[i].life <= 0) {
        state.hitMarkers.splice(i, 1);
      }
    }
    for (i = state.bullseyeStamps.length - 1; i >= 0; i--) {
      state.bullseyeStamps[i].timer -= dt;
      if (state.bullseyeStamps[i].timer <= 0) {
        state.bullseyeStamps.splice(i, 1);
      }
    }

    /* 4. Check song completion */
    if (now >= song.duration && !state.songFinished) {
      finishAct(true);
    }
  }

  var rafId = null;

  function startMainLoop() {
    if (rafId !== null) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    state.lastFrameTs = 0;
    rafId = global.requestAnimationFrame(mainLoop);
  }

  function stopMainLoop() {
    if (rafId !== null) {
      if (typeof global.cancelAnimationFrame === 'function') {
        global.cancelAnimationFrame(rafId);
      }
      rafId = null;
    }
    state.lastFrameTs = 0;
  }

  function mainLoop(ts) {
    rafId = null;
    /* Completely halt rAF while tab is hidden (WebView battery & lifecycle compliance) */
    if (typeof document !== 'undefined' && document.hidden) {
      state.lastFrameTs = 0;
      return;
    }

    if (!state.lastFrameTs) state.lastFrameTs = ts;
    var dt = (ts - state.lastFrameTs) / 1000;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    state.lastFrameTs = ts;

    if (state.screen === 'title') {
      renderTitleEcg(dt);
    } else if (state.screen === 'playing' || state.screen === 'story') {
      updateGameplay(dt);
      renderGameCanvas(dt);
    }

    rafId = global.requestAnimationFrame(mainLoop);
  }

  /* ==================== EVENTS & INPUT BINDINGS ==================== */
  function openSettingsModal(returnTo) {
    state.settingsReturnTo = returnTo;
    state.modalStack = 'settings';
    refreshSettingsUI();
    setOverlayOpen(el.overlaySettings, true);
  }

  function closeSettingsModal() {
    setOverlayOpen(el.overlaySettings, false);
    state.settingsReturnTo = null;
    if (state.modalStack === 'settings') state.modalStack = null;
  }

  function openMusicboxModal() {
    state.modalStack = 'musicbox';
    refreshMusicboxUI();
    setOverlayOpen(el.overlayMusicbox, true);
  }

  function closeMusicboxModal() {
    setOverlayOpen(el.overlayMusicbox, false);
    if (state.modalStack === 'musicbox') state.modalStack = null;
  }

  /* Zero-latency pointerdown with primary-button guard & touchstart/mousedown fallback */
  function bindFastTap(node, handler) {
    if (!node) return;
    if (global.PointerEvent) {
      node.addEventListener('pointerdown', function (e) {
        if (e && e.pointerType === 'mouse' && e.button !== 0) return;
        if (e && e.preventDefault) e.preventDefault();
        handler();
      });
    } else {
      var usedTouch = false;
      node.addEventListener('touchstart', function (e) {
        usedTouch = true;
        if (e && e.preventDefault) e.preventDefault();
        handler();
      });
      node.addEventListener('mousedown', function (e) {
        if (usedTouch) {
          usedTouch = false;
          return;
        }
        if (e && e.button !== 0) return;
        if (e && e.preventDefault) e.preventDefault();
        handler();
      });
    }
  }

  function bindEvents() {
    /* Zero-latency tap for Defib button & ECG canvas */
    bindFastTap(el.btnDefib, handleDefibInput);
    bindFastTap(el.gameCanvas, handleDefibInput);

    /* Keyboard controls: defib, pause, Esc, and Space/Enter confirm on Title/Story/Result/Ending */
    document.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var kc = e.keyCode || 0;
      var isConfirmKey = (code === 'Space' || code === 'Enter' || kc === 32 || kc === 13);
      var isDefibKey = (isConfirmKey || code === 'KeyJ' || code === 'KeyK' || kc === 74 || kc === 75);
      var isEscKey = (code === 'Escape' || kc === 27);
      var isPauseKey = (isEscKey || code === 'KeyP' || kc === 80);

      if (isEscKey && !e.repeat) {
        if (el.overlaySettings.classList.contains('overlay-open')) {
          e.preventDefault();
          closeSettingsModal();
          return;
        }
        if (el.overlayMusicbox.classList.contains('overlay-open')) {
          e.preventDefault();
          closeMusicboxModal();
          return;
        }
      }

      if (state.screen === 'playing') {
        if (isPauseKey && !e.repeat) {
          e.preventDefault();
          if (el.overlaySettings.classList.contains('overlay-open')) {
            closeSettingsModal();
            return;
          }
          if (state.paused) resumeGameplay();
          else pauseGameplay('手动暂停监护');
          return;
        }
        if (isDefibKey && !state.paused && !state.failingOut) {
          e.preventDefault();
          if (e.repeat) return;
          handleDefibInput();
        }
        return;
      }

      /* Space / Enter confirmation on Title / Story / Result / Ending when no utility modal is open */
      if (isConfirmKey && !e.repeat) {
        if (el.overlaySettings.classList.contains('overlay-open') ||
            el.overlayMusicbox.classList.contains('overlay-open')) {
          return;
        }
        /* Let native button activation handle Space/Enter when focus is explicitly on a button */
        var activeEl = document.activeElement;
        if (activeEl && activeEl.tagName === 'BUTTON') {
          return;
        }
        if (state.screen === 'title') {
          e.preventDefault();
          el.btnStartDuty.click();
        } else if (state.screen === 'story') {
          e.preventDefault();
          el.btnStoryStart.click();
        } else if (state.screen === 'result') {
          e.preventDefault();
          if (el.btnResNext.style.display !== 'none') {
            el.btnResNext.click();
          } else {
            el.btnResRetry.click();
          }
        } else if (state.screen === 'ending') {
          e.preventDefault();
          el.btnEndingHome.click();
        }
      }
    });

    /* Auto-pause, halt rAF & suspend on background/pagehide; restart cleanly on foreground */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (state.screen === 'playing' && !state.paused && !state.failingOut) {
          pauseGameplay('切出页面已自动锁定节拍');
        }
        Audio.suspendForBackground();
        stopMainLoop();
      } else {
        if (state.screen !== 'playing' || state.paused) {
          Audio.resumeFromBackground();
        }
        startMainLoop();
      }
    });

    global.addEventListener('pagehide', function () {
      if (state.screen === 'playing' && !state.paused && !state.failingOut) {
        pauseGameplay('离开页面已自动锁定节拍');
      }
      Audio.stopEndingTheme();
      Audio.suspendNow();
      stopMainLoop();
    });

    global.addEventListener('pageshow', function () {
      if (typeof document === 'undefined' || !document.hidden) {
        if (state.screen !== 'playing' || state.paused) {
          Audio.resumeFromBackground();
        }
        startMainLoop();
      }
    });

    global.addEventListener('blur', function () {
      if (state.screen === 'playing' && !state.paused && !state.failingOut) {
        pauseGameplay('窗口失焦已自动锁定节拍');
      }
      Audio.suspendForBackground();
      stopMainLoop();
    });

    global.addEventListener('focus', function () {
      if (typeof document === 'undefined' || !document.hidden) {
        if (state.screen !== 'playing' || state.paused) {
          Audio.resumeFromBackground();
        }
        startMainLoop();
      }
    });

    /* Title screen buttons */
    el.btnStartDuty.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      var startIdx = saveState.nextStoryAct;
      var allCleared = true;
      var i;
      for (i = 0; i < Songs.ACTS.length; i++) {
        if (!saveState.records[Songs.ACTS[i].id] || !saveState.records[Songs.ACTS[i].id].cleared) {
          allCleared = false;
          break;
        }
      }
      if (allCleared) startIdx = 0;
      openStoryForAct(startIdx);
    });

    el.btnOpenMusicbox.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      openMusicboxModal();
    });

    if (el.btnProMode) {
      el.btnProMode.addEventListener('click', function () {
        Audio.unlockAudio();
        Audio.playUiClick();
        saveState.settings.proMode = !saveState.settings.proMode;
        safeSaveData(saveState);
        refreshTitleUI();
        refreshSettingsUI();
      });
    }

    el.btnOpenSettings.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      openSettingsModal('title');
    });

    el.btnTitleSettings.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      openSettingsModal('title');
    });

    /* Story modal buttons */
    el.btnStoryBack.addEventListener('click', function () {
      Audio.playUiClick();
      goToTitle();
    });

    el.btnStoryStart.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      startActGameplay(state.actIndex);
    });

    /* Play HUD buttons */
    el.btnHudMute.addEventListener('click', function () {
      Audio.unlockAudio();
      saveState.settings.muted = !saveState.settings.muted;
      Audio.setMuted(saveState.settings.muted);
      safeSaveData(saveState);
      refreshSettingsUI();
      if (!saveState.settings.muted) {
        Audio.playUiClick();
      }
    });

    el.btnHudPause.addEventListener('click', function () {
      Audio.playUiClick();
      pauseGameplay('手动暂停监护');
    });

    /* Pause modal buttons */
    el.btnPauseResume.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      resumeGameplay();
    });

    el.btnPauseRestart.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      startActGameplay(state.actIndex);
    });

    el.btnPauseSettings.addEventListener('click', function () {
      Audio.playUiClick();
      openSettingsModal('pause');
    });

    el.btnPauseHome.addEventListener('click', function () {
      Audio.playUiClick();
      goToTitle();
    });

    /* Result modal buttons */
    el.btnResRetry.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      startActGameplay(state.actIndex);
    });

    el.btnResHome.addEventListener('click', function () {
      Audio.playUiClick();
      goToTitle();
      openMusicboxModal();
    });

    el.btnResNext.addEventListener('click', function () {
      Audio.unlockAudio();
      Audio.playUiClick();
      if (state.resultNextIsEnding) {
        openEndingOverlay();
      } else {
        openStoryForAct(state.resultNextTarget);
      }
    });

    /* Ending modal buttons */
    el.btnEndingMusicbox.addEventListener('click', function () {
      Audio.playUiClick();
      setOverlayOpen(el.overlayEnding, false);
      openMusicboxModal();
    });

    el.btnEndingHome.addEventListener('click', function () {
      Audio.playUiClick();
      goToTitle();
    });

    /* Music Box modal */
    el.btnMusicboxClose.addEventListener('click', function () {
      Audio.playUiClick();
      closeMusicboxModal();
    });

    el.btnMusicboxViewEnding.addEventListener('click', function () {
      Audio.playUiClick();
      openEndingOverlay();
    });

    el.musicboxList.addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== el.musicboxList) {
        if (target.getAttribute && target.getAttribute('data-act') !== null) {
          var idx = parseInt(target.getAttribute('data-act'), 10);
          var isMysteryCard = (idx === 4 && !isAct5Revealed());
          Audio.unlockAudio();
          Audio.playActPreviewChime(idx, isMysteryCard);
          openStoryForAct(idx);
          return;
        }
        target = target.parentNode;
      }
    });

    /* Settings modal */
    el.btnSettingsClose.addEventListener('click', function () {
      Audio.playUiClick();
      closeSettingsModal();
    });

    el.btnSettingsDone.addEventListener('click', function () {
      Audio.playUiClick();
      closeSettingsModal();
    });

    if (el.setProBtn) {
      el.setProBtn.addEventListener('click', function () {
        Audio.unlockAudio();
        Audio.playUiClick();
        saveState.settings.proMode = !saveState.settings.proMode;
        safeSaveData(saveState);
        refreshTitleUI();
        refreshSettingsUI();
      });
    }

    el.setSoundBtn.addEventListener('click', function () {
      Audio.unlockAudio();
      saveState.settings.muted = !saveState.settings.muted;
      Audio.setMuted(saveState.settings.muted);
      safeSaveData(saveState);
      refreshSettingsUI();
      if (!saveState.settings.muted) Audio.playUiClick();
    });

    el.setShakeBtn.addEventListener('click', function () {
      Audio.playUiClick();
      saveState.settings.reduceShake = !saveState.settings.reduceShake;
      safeSaveData(saveState);
      refreshSettingsUI();
    });

    el.setGlitchBtn.addEventListener('click', function () {
      Audio.playUiClick();
      saveState.settings.reduceGlitch = !saveState.settings.reduceGlitch;
      safeSaveData(saveState);
      refreshSettingsUI();
    });

    if (el.setFlashBtn) {
      el.setFlashBtn.addEventListener('click', function () {
        Audio.playUiClick();
        saveState.settings.reduceFlash = !saveState.settings.reduceFlash;
        safeSaveData(saveState);
        refreshSettingsUI();
      });
    }

    el.setOffsetGroup.addEventListener('click', function (e) {
      var target = e.target;
      while (target && target !== el.setOffsetGroup) {
        if (target.getAttribute) {
          var stepAttr = target.getAttribute('data-offset-step');
          var resetAttr = target.getAttribute('data-offset-reset');
          if (stepAttr !== null) {
            var delta = parseInt(stepAttr, 10) || 0;
            var nextMs = Math.max(OFFSET_MIN_MS, Math.min(OFFSET_MAX_MS, saveState.settings.offsetMs + delta));
            if (nextMs !== saveState.settings.offsetMs) {
              Audio.playUiClick();
              saveState.settings.offsetMs = nextMs;
              Audio.setOffsetMs(nextMs);
              safeSaveData(saveState);
              refreshSettingsUI();
            }
            return;
          }
          if (resetAttr !== null) {
            Audio.playUiClick();
            saveState.settings.offsetMs = 0;
            Audio.setOffsetMs(0);
            safeSaveData(saveState);
            refreshSettingsUI();
            return;
          }
        }
        target = target.parentNode;
      }
    });

    var handleViewportResize = function () {
      resizeGameCanvas();
      if (state.screen === 'ending' && state.endingId) {
        renderEndingCanvas(state.endingId);
      }
    };
    global.addEventListener('resize', handleViewportResize);
    global.addEventListener('orientationchange', function () {
      setTimeout(handleViewportResize, 120);
    });
  }

  /* ==================== BOOTSTRAP ==================== */
  function init() {
    cacheDom();
    ensureHpCells();

    var loaded = safeLoadData();
    if (loaded) {
      if (loaded.settings) {
        saveState.settings.muted = !!loaded.settings.muted;
        saveState.settings.reduceShake = !!loaded.settings.reduceShake;
        saveState.settings.reduceGlitch = !!loaded.settings.reduceGlitch;
        saveState.settings.reduceFlash = !!loaded.settings.reduceFlash;
        saveState.settings.proMode = !!loaded.settings.proMode;
        var loadedOffset = parseInt(loaded.settings.offsetMs, 10) || 0;
        saveState.settings.offsetMs = Math.max(OFFSET_MIN_MS, Math.min(OFFSET_MAX_MS, loadedOffset));
      }
      if (loaded.records && typeof loaded.records === 'object') {
        saveState.records = loaded.records;
      }
      if (loaded.unlockedEnding) {
        saveState.unlockedEnding = loaded.unlockedEnding;
      }
      if (loaded.act5Revealed) {
        saveState.act5Revealed = true;
      }
      if (typeof loaded.nextStoryAct === 'number') {
        saveState.nextStoryAct = Math.max(0, Math.min(4, loaded.nextStoryAct));
      }
    } else if (prefersReducedMotion()) {
      saveState.settings.reduceShake = true;
      saveState.settings.reduceFlash = true;
    }

    recomputeStoryProgress();
    Audio.setMuted(saveState.settings.muted);
    Audio.setOffsetMs(saveState.settings.offsetMs);

    bindEvents();
    refreshTitleUI();
    refreshSettingsUI();
    showScreen('title');

    startMainLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);

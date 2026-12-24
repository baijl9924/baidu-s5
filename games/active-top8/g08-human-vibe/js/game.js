/* Main controller for 《活人感大作战：今天也要装正常》 (04-human-vibe).
 * Consumes JuiceCore, AudioCore, VibeData, VibeActs, VibeArt.
 * 100% offline, alpha:false 60fps canvas, unified-clock Slam input buffer & continuous-hold handoff,
 * pointerId-isolated dual-thumb multitouch, Certificate 2.0 + offline 750x1200 PNG share poster + Archive 2.0.
 * ES5/ES2017 compatible.
 */
(function () {
  'use strict';

  var Juice = window.JuiceCore;
  var Audio = window.AudioCore;
  var Data = window.VibeData;
  var Acts = window.VibeActs;
  var Art = window.VibeArt;

  var LW = Acts.LOGICAL_W;
  var LH = Acts.LOGICAL_H;
  var INK = '#1D1D2C';
  var SAVE_KEY = 's5_human_vibe_v1';

  /* DOM handles */
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
  var titleSpacer = document.getElementById('title-spacer');
  var hudTop = document.getElementById('hud-top');
  var hudPill = hudTop ? hudTop.querySelector('.hud-pill') : null;
  var hudAct = document.getElementById('hud-act');
  var hudMetric = document.getElementById('hud-metric');
  var hudVibe = document.getElementById('hud-vibe');
  var gameTagline = document.querySelector('.game-tagline');
  var mutatorBar = document.getElementById('mutator-bar');
  var muteIcon = document.getElementById('mute-icon');
  var muteIconTitle = document.getElementById('mute-icon-title');
  var btnMuteModal = document.getElementById('btn-mute-modal');

  var screenTitle = document.getElementById('screen-title');
  var screenPause = document.getElementById('screen-pause');
  var screenResult = document.getElementById('screen-result');
  var screenPoster = document.getElementById('screen-poster');
  var screenEndings = document.getElementById('screen-endings');
  var btnEndlessTitle = document.getElementById('btn-endless');
  var btnGalleryTitle = document.getElementById('btn-gallery');
  var galleryCount = document.getElementById('gallery-count');

  var endingList = document.getElementById('ending-list');
  var secretList = document.getElementById('secret-list');
  var secretSectionTitle = document.getElementById('secret-section-title');
  var secretDetailBar = document.getElementById('secret-detail-bar');
  var galleryArchiveMeta = document.getElementById('gallery-archive-meta');

  var certPortraitCanvas = document.getElementById('cert-portrait');
  var certQuadrantCanvas = document.getElementById('cert-quadrant');
  var certActsStrip = document.getElementById('cert-acts-strip');
  var resultStamp = document.getElementById('result-stamp');
  var stampLine1 = document.getElementById('stamp-line-1');
  var stampLine2 = document.getElementById('stamp-line-2');
  var resultBadge = document.getElementById('result-badge');
  var resultSerial = document.getElementById('result-serial');
  var resultTitle = document.getElementById('result-title');
  var certTags = document.getElementById('cert-tags');
  var resultDesc = document.getElementById('result-desc');
  var meterDecency = document.getElementById('meter-decency');
  var meterVibe = document.getElementById('meter-vibe');
  var valDecency = document.getElementById('val-decency');
  var valVibe = document.getElementById('val-vibe');
  var stat1Label = document.getElementById('stat-1-label');
  var stat1Val = document.getElementById('stat-1-val');
  var stat2Label = document.getElementById('stat-2-label');
  var stat2Val = document.getElementById('stat-2-val');
  var statCombo = document.getElementById('stat-combo');
  var statBestLabel = document.getElementById('stat-best-label');
  var statBest = document.getElementById('stat-best');
  var statSecretLabel = document.getElementById('stat-secret-label');
  var statSecret = document.getElementById('stat-secret');
  var verdictQuip = document.getElementById('verdict-quip');
  var btnResultReplay = document.getElementById('btn-result-replay');
  var btnResultAlt = document.getElementById('btn-result-alt');
  var btnResultGallery = document.getElementById('btn-result-gallery');

  var posterPreviewImg = document.getElementById('poster-preview-img');
  var posterStatusTip = document.getElementById('poster-status-tip');

  /* Desktop Pop-Art Comic Side Panels DOM handles (dirty-checked, 0 per-frame reflow) */
  var deskModePill = document.getElementById('desk-mode-pill');
  var deskTimeline = document.getElementById('desk-timeline');
  var deskObjBadge = document.getElementById('desk-obj-badge');
  var deskObjProgress = document.getElementById('desk-obj-progress');
  var deskObjTitle = document.getElementById('desk-obj-title');
  var deskChipFever = document.getElementById('desk-chip-fever');
  var deskChipShield = document.getElementById('desk-chip-shield');
  var deskChipMutator = document.getElementById('desk-chip-mutator');
  var deskScorePill = document.getElementById('desk-score-pill');
  var deskValDecency = document.getElementById('desk-val-decency');
  var deskBarDecency = document.getElementById('desk-bar-decency');
  var deskValVibe = document.getElementById('desk-val-vibe');
  var deskBarVibe = document.getElementById('desk-bar-vibe');
  var deskTrendV = document.getElementById('desk-trend-v');
  var deskCtrlHeading = document.getElementById('desk-ctrl-heading');
  var deskCtrlList = document.getElementById('desk-ctrl-list');
  var deskCtrlTip = document.getElementById('desk-ctrl-tip');
  var deskBtnMute = document.getElementById('desk-btn-mute');
  var deskBtnPause = document.getElementById('desk-btn-pause');

  var deskTimelineNodes = [];
  var deskUiCache = {
    timelineKey: '',
    ctrlKey: '',
    objKey: '',
    progressText: '',
    meterKey: '',
    statusKey: '',
    actionKey: ''
  };

  var DESK_SHORT_NAMES = [
    '早八滑铲',
    '高数摸鱼',
    '夺命连问',
    '食堂手抖',
    '小组踢球',
    '精修对账',
    '卡死DDL',
    '深夜和解'
  ];

  var DESK_CONTROLS = {
    title: {
      heading: '键鼠操作总览',
      rows: [
        { keys: ['Space', 'Enter'], desc: '一键开局冲进第 1 幕' },
        { keys: ['A / D', '← / →'], desc: '奔跑、瞄准与左右移盘' },
        { keys: ['鼠标拖拽', 'P / Esc'], desc: '拉弓撕贴纸 · 随时暂停' }
      ],
      tip: '提示：选择工位词条可叠高狂热与得分倍率！'
    },
    0: {
      heading: 'ACT 01 · 键鼠操作',
      rows: [
        { keys: ['A', 'D'], desc: '交替狂搓加速冲刺（也可用 ← / →）' },
        { keys: ['Space', 'W'], desc: '遇到水坑起跳跨栏（或点上方）' }
      ],
      tip: '节奏踩稳不踩坑，丝滑压哨进卷帘门！'
    },
    1: {
      heading: 'ACT 02 · 键鼠操作',
      rows: [
        { keys: ['按住 Space'], desc: '或按住鼠标偷刷热梗涨活人感' },
        { keys: ['秒松手'], desc: '绿→黄→红警报亮起立刻切回笔记' }
      ],
      tip: '黄灯丝血松手可触发「极限摸鱼」狂热暴涨！'
    },
    2: {
      heading: 'ACT 03 · 键鼠操作',
      rows: [
        { keys: ['← / →', 'A / D'], desc: '转动弹弓瞄准飘来的亲戚提问' },
        { keys: ['按住 Space'], desc: '蓄力松手发射（或鼠标后拉/上划）' }
      ],
      tip: '满蓄力穿透嘴炮可一箭双杀！'
    },
    3: {
      heading: 'ACT 04 · 键鼠操作',
      rows: [
        { keys: ['A / D', '← / →'], desc: '左右移动不锈钢餐盘接住 8 块大肉' },
        { keys: ['鼠标拖拽'], desc: '紧跟阿姨铁勺，精准避开青椒香菜' }
      ],
      tip: '零青椒满肉过关解锁隐藏高分标签！'
    },
    4: {
      heading: 'ACT 05 · 键鼠操作',
      rows: [
        { keys: ['A / D', '← / →'], desc: '滑挡板把黑锅精准弹给划水队友' },
        { keys: ['鼠标快划'], desc: '击球瞬间横移打出香蕉旋球暴击' }
      ],
      tip: '命中 4 次甩锅，今晚不用通宵单刷 PPT！'
    },
    5: {
      heading: 'ACT 06 · 键鼠操作',
      rows: [
        { keys: ['鼠标外拖'], desc: '顺着贴纸箭头向外撕碎精修滤镜' },
        { keys: ['连按 Space'], desc: '快速连扯曝光真实宿舍名场面' }
      ],
      tip: '想冲「满级影帝」结局？也可尝试不撕滤镜！'
    },
    6: {
      heading: 'ACT 07 · 打破死局',
      rows: [
        { keys: ['鼠标拖拽'], desc: '提交键灰了？别按套路，到处拖敲试试！' },
        { keys: ['Space', 'D', 'W'], desc: '键盘也可尝试不同野路子破墙秘技' }
      ],
      tip: '本幕暗藏 3 种破墙秘技，打破 99.9% 魔咒！'
    },
    7: {
      heading: 'ACT 08 · 终幕清场',
      rows: [
        { keys: ['狂按 Space'], desc: '高频充气撑爆「爱你老己！」金泡泡' },
        { keys: ['鼠标连点'], desc: '顶住焦虑怪啃咬，一路冲破 100%' }
      ],
      tip: '键鼠齐按手速拉满，轰隆炸飞深夜内耗！'
    }
  };

  /* Engines */
  var juice = Juice.createJuiceState();
  var mascotSpring = Juice.createSpring(1, 1);
  var audio = Audio.createAudioEngine();
  var slamBuffer = Juice.createInputBuffer(240);

  /* Zero-alloc scratch point & active pointer set (isolates W3C lostpointercapture!) */
  var pointerScratch = { x: 210, y: 420 };
  var activePointers = {};
  var activePointerCount = 0;

  /* Viewport mapping (uniform contain, cached rectLeft/rectTop/bleed/titleBox/preferKeyHint) */
  var view = {
    cssW: LW,
    cssH: LH,
    rectLeft: 0,
    rectTop: 0,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    preferKeyHint: false,
    bleed: { x: -24, y: -24, w: LW + 48, h: LH + 48 },
    titleBox: { cy: 386, h: 270 }
  };

  /* Offline persisted archive (graceful in-memory fallback if storage blocked) */
  var save = {
    bestCampaignScore: 0,
    bestEndlessScore: 0,
    bestEndlessWins: 0,
    bestCombo: 0,
    runSeq: 0,
    seenAct7: false,
    unlockedEndings: {},
    unlockedSecrets: {},
    endingRecords: {},
    muted: false
  };

  var physicalKeys = {};
  var heldKeys = {};
  var blockedKeys = {};
  var stalePointers = {};
  var lastPickedLine = {};

  /* Run state */
  var state = {
    phase: 'title', // title | slam | play | verdict | speedup | pause | result
    prevPhase: 'play',
    mode: 'campaign', // campaign | endless
    queue: [],
    actPointer: 0,
    endlessRound: 0,
    endlessTier: 0,
    lives: 3,
    speedMult: 1.0,
    decency: 50,
    vibe: 50,
    score: 0,
    combo: 0,
    maxCombo: 0,
    wins: 0,
    actResults: [],
    inputLockTimer: 0,
    secrets: {},
    runStats: {},
    currentAct: null,
    phaseTimer: 0,
    phaseDur: 1.0,
    lastResult: null,
    titleTime: 0,
    activePointerId: null,
    slamHeldPointer: false,
    slamPointerId: null,
    slamDownX: 210,
    slamDownY: 420,
    slamCurX: 210,
    slamCurY: 420,
    windowBlurred: false,
    galleryOpen: false,
    posterOpen: false,
    selectedSecretId: 'bar_breaker',
    selectedMutatorId: 'standard',
    activeMutator: Data.getMutatorById ? Data.getMutatorById('standard') : { id: 'standard', shortLabel: '标准日', label: '标准摸鱼日', speedMult: 1, durMult: 1, feverChargeMult: 1, scoreMult: 1, startFever: 0, stuntWindowMult: 1, shieldStuntNeed: 0 },
    fever: 0,
    feverTier: 0, // 0=normal, 1=x2 (>=55), 2=MAX x3 (100)
    maxFeverReached: false,
    shield: false,
    shieldSaves: 0,
    stuntCount: 0,
    stuntMap: {},
    danmaku: [],
    hudExtraScratch: { fever: 0, feverTier: 0, shield: false, mutator: null, danmaku: null, time: 0, score: 0, wins: 0, mode: 'campaign', actTotal: 8, actPointer: 0 },
    resultFromArchive: false,
    activeCertRecord: null,
    posterDataUrl: ''
  };

  var rafId = 0;
  var lastFrameMs = 0;

  /* ---------- Safe Offline Persistence ---------- */

  function getNowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function loadSave() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (typeof parsed.bestCampaignScore === 'number') save.bestCampaignScore = parsed.bestCampaignScore;
      if (typeof parsed.bestEndlessScore === 'number') save.bestEndlessScore = parsed.bestEndlessScore;
      if (typeof parsed.bestEndlessWins === 'number') save.bestEndlessWins = parsed.bestEndlessWins;
      if (typeof parsed.bestCombo === 'number') save.bestCombo = parsed.bestCombo;
      if (typeof parsed.runSeq === 'number') save.runSeq = parsed.runSeq;
      if (typeof parsed.seenAct7 === 'boolean') save.seenAct7 = parsed.seenAct7;
      if (parsed.unlockedEndings && typeof parsed.unlockedEndings === 'object') save.unlockedEndings = parsed.unlockedEndings;
      if (parsed.unlockedSecrets && typeof parsed.unlockedSecrets === 'object') save.unlockedSecrets = parsed.unlockedSecrets;
      if (parsed.endingRecords && typeof parsed.endingRecords === 'object') save.endingRecords = parsed.endingRecords;
      if (typeof parsed.muted === 'boolean') save.muted = parsed.muted;
      /* Back-compat: if any Act 7 secret is already unlocked, seenAct7 is true */
      for (var sk in save.unlockedSecrets) {
        if (Object.prototype.hasOwnProperty.call(save.unlockedSecrets, sk) && save.unlockedSecrets[sk]) {
          save.seenAct7 = true;
          break;
        }
      }
    } catch (err) {}
  }

  function persistSave() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (err) {}
  }

  function getArchiveCounts() {
    var eCount = 0;
    var sCount = 0;
    var i;
    for (i = 0; i < Data.ENDINGS.length; i++) {
      if (save.unlockedEndings[Data.ENDINGS[i].id]) eCount++;
    }
    for (i = 0; i < Data.SECRETS.length; i++) {
      if (save.unlockedSecrets[Data.SECRETS[i].id]) sCount++;
    }
    return { endings: eCount, secrets: sCount, total: eCount + sCount, maxTotal: Data.ENDINGS.length + Data.SECRETS.length };
  }

  function isGrandMaster() {
    var cnt = getArchiveCounts();
    return cnt.total >= cnt.maxTotal;
  }

  /* ---------- Utilities ---------- */

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function formatSerial(seq) {
    var n = Math.max(1, Math.floor(Number(seq) || 1));
    var s = String(n);
    while (s.length < 4) s = '0' + s;
    return 'NO.HV-' + s;
  }

  function pickFreshLine(key, list, fallback) {
    if (!list || !list.length) return fallback || '';
    if (list.length === 1) return list[0];
    var prev = lastPickedLine[key];
    var idx = Math.floor(Math.random() * list.length);
    if (list[idx] === prev) {
      idx = (idx + 1) % list.length;
    }
    lastPickedLine[key] = list[idx];
    return list[idx];
  }

  function getSlamDur() {
    /* Punchy title slam card — live scene then opens with a 1.0s-1.45s timer freeze + gesture ghost hint */
    if (save.runSeq === 0 && state.actPointer === 0 && state.mode === 'campaign') {
      return 0.86;
    }
    return Math.max(0.52, 0.74 / Math.pow(state.speedMult, 0.65));
  }

  function getVerdictDur() {
    /* Readable verdict card with visible countdown ring, cleanly skippable after 350ms anti-misclick lock */
    return Math.max(1.35, 1.88 / Math.pow(state.speedMult, 0.45));
  }

  function shuffleIndices(n) {
    var arr = [];
    var i, j, tmp;
    for (i = 0; i < n; i++) arr.push(i);
    for (i = n - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function measureTitleBox() {
    if (!titleSpacer || screenTitle.hidden) return;
    var cRect = canvas.getBoundingClientRect();
    var sRect = titleSpacer.getBoundingClientRect();
    if (sRect.height > 40 && view.scale > 0) {
      var topLog = (sRect.top - cRect.top - view.offsetY) / view.scale;
      var botLog = (sRect.bottom - cRect.top - view.offsetY) / view.scale;
      view.titleBox.cy = (topLog + botLog) * 0.5;
      view.titleBox.h = Math.max(120, botLog - topLog);
    }
  }

  function refreshCanvasOrigin() {
    var rect = canvas.getBoundingClientRect();
    view.rectLeft = rect.left;
    view.rectTop = rect.top;
    return rect;
  }

  function resizeCanvas() {
    var rect = refreshCanvasOrigin();
    var w = Math.max(1, rect.width || canvas.clientWidth || LW);
    var h = Math.max(1, rect.height || canvas.clientHeight || LH);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.cssW = w;
    view.cssH = h;
    view.dpr = dpr;
    var isCoarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    view.preferKeyHint = (typeof window !== 'undefined' && window.innerWidth >= 720 && !isCoarsePointer);
    view.scale = Math.min(w / LW, h / LH);
    view.offsetX = (w - LW * view.scale) * 0.5;
    view.offsetY = (h - LH * view.scale) * 0.5;
    view.bleed.x = (-view.offsetX) / view.scale - 24;
    view.bleed.y = (-view.offsetY) / view.scale - 24;
    view.bleed.w = w / view.scale + 48;
    view.bleed.h = h / view.scale + 48;

    var tw = Math.round(w * dpr);
    var th = Math.round(h * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
      if (state.phase === 'pause') {
        renderFrame();
      }
    }
    measureTitleBox();
  }

  /* Zero-alloc logical coordinate converter using cached rectLeft/rectTop */
  function clientToLogicalInto(clientX, clientY, out) {
    var px = clientX - view.rectLeft;
    var py = clientY - view.rectTop;
    out.x = (px - view.offsetX) / view.scale;
    out.y = (py - view.offsetY) / view.scale;
    return out;
  }

  /* ---------- UI / Audio Lifecycle ---------- */

  function getLiveActGoalText(act) {
    if (!act || !act.meta) return '8幕实测';
    if (act.actIndex === 0) return '冲刺 ' + Math.round(act.dist) + '/100%';
    if (act.actIndex === 1) return act.vibeMeter >= 60 ? ('刷梗 ' + Math.round(act.vibeMeter) + '% ✓') : ('刷梗 ' + Math.round(act.vibeMeter) + '/60%');
    if (act.actIndex === 2) return '击破 ' + act.hits + '/' + act.goalHits;
    if (act.actIndex === 3) return '大肉 ' + act.caughtMeat + '/' + act.goalMeat;
    if (act.actIndex === 4) return '甩锅 ' + act.hits + '/' + act.goalHits;
    if (act.actIndex === 5) return '撕下 ' + act.peeledCount + '/' + act.goalPeel;
    if (act.actIndex === 6) return act.smashCount > 0 ? ('裂纹 ' + act.smashCount + '/' + act.smashGoal) : (act.progressPct >= 100 ? ('突破 ' + Math.round(act.progressPct) + '%') : (act.lockedSolution ? '补丁 99.9%' : '破局 99.9%'));
    if (act.actIndex === 7) return '充气 ' + Math.round(act.inflation) + '/100%';
    return act.meta.goalText || '进行中';
  }

  function initDesktopTimeline() {
    if (!deskTimeline || !Data.ACTS) return;
    deskTimeline.innerHTML = '';
    deskTimelineNodes = [];
    for (var i = 0; i < Data.ACTS.length; i++) {
      var actMeta = Data.ACTS[i];
      var li = document.createElement('li');
      li.className = 'desk-act-item';
      li.setAttribute('data-act-index', String(i));

      var num = document.createElement('span');
      num.className = 'desk-act-num';
      num.textContent = '0' + (i + 1);

      var info = document.createElement('div');
      info.className = 'desk-act-info';

      var name = document.createElement('span');
      name.className = 'desk-act-name';
      name.textContent = DESK_SHORT_NAMES[i] || actMeta.title;

      var tm = document.createElement('span');
      tm.className = 'desk-act-time';
      tm.textContent = actMeta.timeLabel || '';

      info.appendChild(name);
      info.appendChild(tm);

      var st = document.createElement('span');
      st.className = 'desk-act-state';
      st.textContent = '·';

      li.appendChild(num);
      li.appendChild(info);
      li.appendChild(st);
      deskTimeline.appendChild(li);
      deskTimelineNodes.push({ li: li, stateEl: st });
    }
  }

  function renderDesktopControls(ctrlKey) {
    if (!deskCtrlList) return;
    var spec = DESK_CONTROLS[ctrlKey] || DESK_CONTROLS.title;
    if (deskCtrlHeading) deskCtrlHeading.textContent = spec.heading;
    if (deskCtrlTip) deskCtrlTip.textContent = spec.tip;
    deskCtrlList.innerHTML = '';
    for (var i = 0; i < spec.rows.length; i++) {
      var rowSpec = spec.rows[i];
      var row = document.createElement('div');
      row.className = 'desk-ctrl-row';

      var keysWrap = document.createElement('div');
      keysWrap.className = 'desk-ctrl-keys';
      for (var k = 0; k < rowSpec.keys.length; k++) {
        if (k > 0) {
          var sep = document.createElement('span');
          sep.className = 'desk-ctrl-sep';
          sep.textContent = '/';
          keysWrap.appendChild(sep);
        }
        var kbd = document.createElement('kbd');
        kbd.className = 'comic-kbd' + (k > 0 ? ' comic-kbd-alt' : '');
        kbd.textContent = rowSpec.keys[k];
        keysWrap.appendChild(kbd);
      }

      var desc = document.createElement('div');
      desc.className = 'desk-ctrl-desc';
      desc.textContent = rowSpec.desc;

      row.appendChild(keysWrap);
      row.appendChild(desc);
      deskCtrlList.appendChild(row);
    }
  }

  function syncDesktopPanels() {
    if (!deskTimeline) return;
    var inRun = state.phase !== 'title';
    var curActIdx = state.currentAct ? state.currentAct.actIndex : (inRun && state.lastResult && state.lastResult.actIndex != null ? state.lastResult.actIndex : -1);

    /* 1. Mode & 8-Act Timeline Tracker */
    var resSig = '';
    for (var r = 0; r < state.actResults.length; r++) {
      resSig += state.actResults[r].actIndex + ':' + (state.actResults[r].success ? '1' : '0') + ',';
    }
    var tlKey = state.phase + '|' + state.mode + '|' + curActIdx + '|' + state.endlessRound + '|' + state.lives + '|' + resSig;
    if (tlKey !== deskUiCache.timelineKey) {
      deskUiCache.timelineKey = tlKey;
      if (deskModePill) {
        if (state.mode === 'endless' && inRun) {
          deskModePill.textContent = '无尽 R' + (state.endlessRound + 1) + ' ♥' + state.lives;
        } else {
          deskModePill.textContent = inRun ? ('第 ' + Math.min(8, state.actPointer + 1) + '/8 幕') : '剧情 8幕';
        }
      }
      var resultByIdx = {};
      for (var ar = 0; ar < state.actResults.length; ar++) {
        resultByIdx[state.actResults[ar].actIndex] = state.actResults[ar].success;
      }
      for (var i = 0; i < deskTimelineNodes.length; i++) {
        var node = deskTimelineNodes[i];
        var isCurrent = inRun && i === curActIdx;
        var hasResult = Object.prototype.hasOwnProperty.call(resultByIdx, i);
        node.li.classList.remove('is-current', 'is-pass', 'is-fail');
        if (isCurrent) {
          node.li.classList.add('is-current');
          node.stateEl.textContent = state.phase === 'pause' ? '⏸' : '▶';
        } else if (state.mode === 'campaign' && hasResult) {
          if (resultByIdx[i]) {
            node.li.classList.add('is-pass');
            node.stateEl.textContent = '✓';
          } else {
            node.li.classList.add('is-fail');
            node.stateEl.textContent = '✗';
          }
        } else if (!inRun && i === 0) {
          node.li.classList.add('is-current');
          node.stateEl.textContent = '首幕';
        } else {
          node.stateEl.textContent = '·';
        }
      }
    }

    /* 2. Current Act Objective + Live Progress */
    var progressText = (state.currentAct && (state.phase === 'play' || state.phase === 'pause'))
      ? getLiveActGoalText(state.currentAct)
      : (state.phase === 'verdict' && state.lastResult
        ? (state.lastResult.success ? '✓ 本幕过关' : '✗ 本幕翻车')
        : (state.phase === 'result' ? ('已过 ' + state.wins + (state.mode === 'endless' ? ' 幕' : '/8 幕')) : '60秒 · 8幕'));
    var objKey = state.phase + '|' + curActIdx + '|' + state.mode;
    if (objKey !== deskUiCache.objKey) {
      deskUiCache.objKey = objKey;
      if (state.currentAct && state.currentAct.meta) {
        if (deskObjBadge) deskObjBadge.textContent = state.currentAct.meta.badge + ' · ' + state.currentAct.meta.timeLabel;
        if (deskObjTitle) deskObjTitle.textContent = state.currentAct.meta.title + ' · ' + state.currentAct.meta.goalText;
      } else if (state.phase === 'result') {
        if (deskObjBadge) deskObjBadge.textContent = '本局结算';
        if (deskObjTitle) deskObjTitle.textContent = '赛博活人鉴定证书已出炉';
      } else {
        if (deskObjBadge) deskObjBadge.textContent = '准备开演';
        if (deskObjTitle) deskObjTitle.textContent = '活人感大作战 · 60秒连闯8幕';
      }
    }
    if (progressText !== deskUiCache.progressText) {
      deskUiCache.progressText = progressText;
      if (deskObjProgress) deskObjProgress.textContent = progressText;
    }

    /* 3. Fever / Shield / Mutator Status Chips */
    var mutObj = (inRun ? state.activeMutator : (Data.getMutatorById ? Data.getMutatorById(state.selectedMutatorId) : state.activeMutator)) || { id: 'standard', shortLabel: '标准日', scoreMult: 1 };
    var fvRound = Math.round(state.fever || 0);
    var statusKey = fvRound + '|' + state.feverTier + '|' + (state.shield ? 1 : 0) + '|' + mutObj.id;
    if (statusKey !== deskUiCache.statusKey) {
      deskUiCache.statusKey = statusKey;
      if (deskChipFever) {
        deskChipFever.classList.remove('tier-1', 'tier-2');
        if (state.feverTier >= 2) {
          deskChipFever.classList.add('tier-2');
          deskChipFever.textContent = '★ MAX 狂热 ×3';
        } else if (state.feverTier === 1) {
          deskChipFever.classList.add('tier-1');
          deskChipFever.textContent = '🔥 狂热 ×2 · ' + fvRound + '%';
        } else {
          deskChipFever.textContent = '🔥 狂热 ' + fvRound + '%';
        }
      }
      if (deskChipShield) {
        if (state.shield) {
          deskChipShield.classList.add('is-active');
          deskChipShield.textContent = '🛡 盾已就位';
        } else {
          deskChipShield.classList.remove('is-active');
          deskChipShield.textContent = '🛡 满热赠盾';
        }
      }
      if (deskChipMutator) {
        if (mutObj.id !== 'standard') {
          deskChipMutator.classList.add('is-special');
          deskChipMutator.textContent = mutObj.shortLabel + ' ×' + mutObj.scoreMult;
        } else {
          deskChipMutator.classList.remove('is-special');
          deskChipMutator.textContent = mutObj.shortLabel || '标准日';
        }
      }
    }

    /* 4. Right Panel: Decency & Vibe Dual Visual Meters + Live Ending Trend + Score */
    var dVal = Math.round(state.decency);
    var vVal = Math.round(state.vibe);
    var meterKey = dVal + '|' + vVal + '|' + state.score + '|' + state.combo + '|' + (inRun ? 1 : 0);
    if (meterKey !== deskUiCache.meterKey) {
      deskUiCache.meterKey = meterKey;
      if (deskValDecency) deskValDecency.textContent = String(dVal);
      if (deskBarDecency) deskBarDecency.style.width = dVal + '%';
      if (deskValVibe) deskValVibe.textContent = String(vVal);
      if (deskBarVibe) deskBarVibe.style.width = vVal + '%';
      if (deskScorePill) {
        deskScorePill.textContent = state.combo >= 2 ? (state.score + '分 · ' + state.combo + '连') : (state.score + ' 分');
      }
      if (deskTrendV) {
        if (!inRun) {
          deskTrendV.textContent = '双值 50 · 4结局待测';
        } else {
          var liveEnding = Acts.resolveEnding(dVal, vVal);
          deskTrendV.textContent = '偏向「' + (liveEnding ? liveEnding.shortTitle : '待定') + '」';
        }
      }
    }

    /* 5. Dynamic Keycap Control Guide */
    var ctrlKey = (inRun && curActIdx >= 0 && curActIdx < 8) ? String(curActIdx) : 'title';
    if (ctrlKey !== deskUiCache.ctrlKey) {
      deskUiCache.ctrlKey = ctrlKey;
      renderDesktopControls(ctrlKey);
    }

    /* 6. Desktop Audio & Pause Tactile Buttons */
    var muted = audio.isMuted();
    var canPause = isActiveAudioPhase() || state.phase === 'pause';
    var actionKey = (muted ? 1 : 0) + '|' + state.phase + '|' + (canPause ? 1 : 0);
    if (actionKey !== deskUiCache.actionKey) {
      deskUiCache.actionKey = actionKey;
      if (deskBtnMute) {
        deskBtnMute.textContent = muted ? '🔇 声音：关' : '🔊 声音：开';
      }
      if (deskBtnPause) {
        if (state.phase === 'pause') {
          deskBtnPause.textContent = '▶ 继续';
          deskBtnPause.classList.remove('is-standby');
          deskBtnPause.disabled = false;
        } else if (canPause) {
          deskBtnPause.textContent = '⏸ 暂停';
          deskBtnPause.classList.remove('is-standby');
          deskBtnPause.disabled = false;
        } else {
          deskBtnPause.textContent = '⏸ 暂停';
          deskBtnPause.classList.add('is-standby');
          deskBtnPause.disabled = true;
        }
      }
    }
  }

  function updateMuteIcons() {
    var muted = audio.isMuted();
    var svg = muted
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"></polygon><line x1="22" y1="9" x2="16" y2="15"></line><line x1="16" y1="9" x2="22" y2="15"></line></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"></polygon><path d="M15.5 8.5a5 5 0 0 1 0 7"></path><path d="M19 5.5a9.5 9.5 0 0 1 0 13"></path></svg>';
    if (muteIcon) muteIcon.innerHTML = svg;
    if (muteIconTitle) muteIconTitle.innerHTML = svg;
    if (btnMuteModal) btnMuteModal.textContent = muted ? '声音：关' : '声音：开';
    syncDesktopPanels();
  }

  function isActiveAudioPhase() {
    return state.phase === 'slam' || state.phase === 'play' || state.phase === 'verdict' || state.phase === 'speedup';
  }

  function getEffectiveSpeedMult() {
    var mSpd = (state.activeMutator && state.activeMutator.speedMult) ? state.activeMutator.speedMult : 1.0;
    return clamp(state.speedMult * mSpd, 0.85, 2.35);
  }

  function getFeverScoreMult() {
    var mScore = (state.activeMutator && state.activeMutator.scoreMult) ? state.activeMutator.scoreMult : 1.0;
    var fMult = state.feverTier >= 2 ? 3.0 : (state.feverTier === 1 ? 2.0 : 1.0);
    return fMult * mScore;
  }

  function pushDanmaku(text, bg, color) {
    if (!text) return;
    if (state.danmaku.length >= 3) state.danmaku.shift();
    state.danmaku.push({
      text: text,
      x: LW + 12,
      vx: -(128 + Math.random() * 34),
      bg: bg || '#FFFFFF',
      color: color || INK,
      alpha: 0.94
    });
  }

  function addFever(rawGain, isStunt) {
    if (!rawGain || rawGain <= 0) return;
    var mult = (state.activeMutator && state.activeMutator.feverChargeMult) ? state.activeMutator.feverChargeMult : 1.0;
    var prevTier = state.feverTier;
    state.fever = clamp(state.fever + rawGain * mult, 0, 100);
    if (state.fever >= 100) {
      state.feverTier = 2;
      state.maxFeverReached = true;
    } else if (state.fever >= 55 && state.feverTier < 2) {
      state.feverTier = 1;
    }
    audio.setFeverLevel(state.feverTier);
    if (prevTier < 2 && state.feverTier === 2) {
      if (!state.shield) {
        state.shield = true;
        if (state.currentAct) state.currentAct.shieldAvailable = true;
      }
      audio.playStinger('fever');
      Juice.addTrauma(juice, 0.42);
      Juice.triggerFlash(juice, '#FFD93D', 0.28, 150);
      Juice.spawnBurst(juice, 210, 210, 28, { colors: ['#FFD93D', '#FF3D5A', '#2ED8A3', '#FFFFFF'], speedMax: 320, kind: 'star' });
      Juice.spawnPopup(juice, 210, 194, '★ MAX 影帝狂热 ×3！赠🛡体面盾！', { style: 'burst', badgeColor: '#FF3D5A', color: '#FFFFFF', fontSize: 17, life: 1.05, vy: -10 });
      if (Data.FEVER_DANMAKU && Data.FEVER_DANMAKU.fever) {
        pushDanmaku(pickFreshLine('dm_fever', Data.FEVER_DANMAKU.fever, '★ MAX 活人狂热！'), '#FF3D5A', '#FFD93D');
      }
    } else if (prevTier === 0 && state.feverTier === 1) {
      audio.playSfx('stunt', { pitch: 1.12 });
      Juice.spawnPopup(juice, 210, 196, '🔥 活人狂热 ×2 上头！', { style: 'pill', badgeColor: '#FF9F1C', color: '#1D1D2C', fontSize: 16, life: 0.8 });
    } else if (isStunt && Data.FEVER_DANMAKU && Data.FEVER_DANMAKU.stunt) {
      pushDanmaku(pickFreshLine('dm_stunt', Data.FEVER_DANMAKU.stunt, '这波太丝滑了！'), '#FFF8DC', INK);
    }
    updateHud();
  }

  function updateMutatorUI() {
    var mut = Data.getMutatorById ? Data.getMutatorById(state.selectedMutatorId) : state.activeMutator;
    if (mutatorBar) {
      var chips = mutatorBar.querySelectorAll('.mutator-chip');
      for (var i = 0; i < chips.length; i++) {
        var cid = chips[i].getAttribute('data-mutator-id');
        if (cid === mut.id) chips[i].classList.add('active');
        else chips[i].classList.remove('active');
      }
    }
    if (gameTagline && mut && mut.tagline) {
      gameTagline.textContent = mut.tagline;
    }
    syncDesktopPanels();
  }

  function syncBgm() {
    audio.setTempoMult(getEffectiveSpeedMult());
    audio.setFeverLevel(state.feverTier);
    if (isActiveAudioPhase() && !audio.isMuted() && !document.hidden && !state.windowBlurred) {
      audio.startBgm();
      audio.resumeIfAllowed();
    } else {
      audio.stopBgm();
    }
  }

  function updateHud() {
    var shMark = state.shield ? '🛡' : '';
    var fvMark = state.feverTier >= 2 ? '×3' : (state.feverTier === 1 ? '×2' : '');
    if (hudPill) {
      if (state.feverTier >= 2) hudPill.classList.add('fever-hot');
      else hudPill.classList.remove('fever-hot');
    }
    if (state.mode === 'endless') {
      hudAct.textContent = 'R' + (state.endlessRound + 1) + ' ♥' + state.lives + shMark;
      hudMetric.textContent = Math.round(getEffectiveSpeedMult() * 100) + '%' + fvMark;
      hudVibe.textContent = state.score + '分';
    } else {
      var num = Math.min(8, state.actPointer + 1);
      hudAct.textContent = num + '/8' + shMark + fvMark;
      hudMetric.textContent = '体面' + Math.round(state.decency);
      hudVibe.textContent = '活人' + Math.round(state.vibe);
    }
    if (hudTop) {
      var modeDesc = state.mode === 'endless'
        ? ('无尽第' + (state.endlessRound + 1) + '幕 过关' + state.wins + '幕 得分' + state.score)
        : ('第' + Math.min(8, state.actPointer + 1) + '/8幕 已过' + state.wins + '/8 得分' + state.score);
      hudTop.setAttribute('aria-label', modeDesc);
    }
    syncDesktopPanels();
  }

  function updateGalleryCount() {
    var cnt = getArchiveCounts();
    if (galleryCount) {
      galleryCount.textContent = cnt.total >= cnt.maxTotal ? '★7/7' : (cnt.total + '/' + cnt.maxTotal);
    }
    if (btnGalleryTitle) {
      if (cnt.total >= cnt.maxTotal) btnGalleryTitle.classList.add('grand-master');
      else btnGalleryTitle.classList.remove('grand-master');
    }
    if (btnEndlessTitle) {
      if (save.bestEndlessWins > 0) {
        var rk = Data.resolveEndlessRank(save.bestEndlessWins);
        btnEndlessTitle.textContent = '无尽狂飙 · ' + rk.tier + '级';
      } else {
        btnEndlessTitle.textContent = '无尽加速狂飙';
      }
    }
  }

  function updateSecretDetailBar() {
    if (!secretDetailBar || !Data.SECRETS) return;
    var found = null;
    for (var i = 0; i < Data.SECRETS.length; i++) {
      if (Data.SECRETS[i].id === state.selectedSecretId) {
        found = Data.SECRETS[i];
        break;
      }
    }
    if (!found) found = Data.SECRETS[0];
    var unlocked = !!save.unlockedSecrets[found.id];
    var canShowClue = !!(save.seenAct7 || getArchiveCounts().secrets > 0);
    if (unlocked) {
      secretDetailBar.textContent = '★ ' + found.label + '：' + found.desc;
    } else if (!canShowClue) {
      /* Protect first-run Act 7 blind discovery surprise! Single-line concise copy */
      secretDetailBar.textContent = '抵达深夜神秘卡死事件后解锁破墙线索！';
    } else {
      secretDetailBar.textContent = found.clue || '在第七幕打破常规即可发掘！';
    }
  }

  function renderGallery() {
    var cnt = getArchiveCounts();
    var gm = cnt.total >= cnt.maxTotal;
    var canShowAct7Name = !!(save.seenAct7 || cnt.secrets > 0);
    var i;

    endingList.innerHTML = '';
    for (i = 0; i < Data.ENDINGS.length; i++) {
      var e = Data.ENDINGS[i];
      var unlocked = !!save.unlockedEndings[e.id];
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'ending-item' + (unlocked ? '' : ' locked');
      if (unlocked) {
        card.style.background = e.bg;
        card.setAttribute('data-action', 'review-ending');
        card.setAttribute('data-ending-id', e.id);
      } else {
        card.disabled = true;
      }

      var head = document.createElement('div');
      head.className = 'ending-item-head';
      var t = document.createElement('span');
      t.className = 'ending-item-title';
      t.textContent = unlocked ? e.title : ('未解锁结局 0' + (i + 1));
      var p = document.createElement('span');
      p.className = 'ending-pill';
      p.textContent = unlocked ? (e.stamp + ' · 回看›') : '待探索';
      if (unlocked) p.style.background = e.accent;
      head.appendChild(t);
      head.appendChild(p);

      var d = document.createElement('p');
      d.className = 'ending-item-desc';
      d.textContent = unlocked ? e.desc : e.clue;

      card.appendChild(head);
      card.appendChild(d);
      endingList.appendChild(card);
    }

    if (secretList && Data.SECRETS) {
      secretList.innerHTML = '';
      for (i = 0; i < Data.SECRETS.length; i++) {
        var sc = Data.SECRETS[i];
        var sUnlocked = !!save.unlockedSecrets[sc.id];
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'secret-chip' + (sUnlocked ? ' unlocked' : '') + (state.selectedSecretId === sc.id ? ' selected' : '');
        chip.setAttribute('data-action', 'inspect-secret');
        chip.setAttribute('data-secret-id', sc.id);
        chip.textContent = sUnlocked ? ('★ ' + sc.label) : ('秘技 0' + (i + 1) + ' ?');
        secretList.appendChild(chip);
      }
      if (secretSectionTitle) {
        secretSectionTitle.textContent = (canShowAct7Name ? '第七幕 · 破墙秘技收集 (' : '隐藏彩蛋 · 破墙秘技收集 (') + cnt.secrets + '/3)';
      }
      updateSecretDetailBar();
    }

    if (galleryArchiveMeta) {
      var rank = Data.resolveEndlessRank(save.bestEndlessWins);
      var endlessTag = save.bestEndlessWins > 0 ? ('无尽' + rank.tier + '级(' + save.bestEndlessWins + '幕)') : '无尽待定级';
      if (gm) {
        galleryArchiveMeta.classList.add('grand-master');
        galleryArchiveMeta.textContent = '★ 7/7 满图鉴活人宗师 · ' + endlessTag + ' · 最高' + save.bestCombo + '连';
      } else {
        galleryArchiveMeta.classList.remove('grand-master');
        galleryArchiveMeta.textContent = '档案 ' + cnt.total + '/7 · ' + endlessTag + ' · 最高' + save.bestCombo + '连';
      }
    }
  }

  function setOverlays() {
    screenTitle.hidden = state.phase !== 'title';
    screenPause.hidden = state.phase !== 'pause';
    screenResult.hidden = state.phase !== 'result';
    screenEndings.hidden = !state.galleryOpen;
    if (screenPoster) screenPoster.hidden = !state.posterOpen;
    hudTop.hidden = !isActiveAudioPhase() && state.phase !== 'pause';
    if (!screenTitle.hidden) {
      measureTitleBox();
    }
    syncDesktopPanels();
  }

  function clearActivePointers() {
    for (var pid in activePointers) {
      if (Object.prototype.hasOwnProperty.call(activePointers, pid)) {
        delete activePointers[pid];
      }
    }
    activePointerCount = 0;
  }

  function flushAllInputs(lockSec, clearPhysical) {
    var k, pid;
    if (clearPhysical) {
      physicalKeys = {};
      blockedKeys = {};
      stalePointers = {};
    } else {
      for (k in physicalKeys) {
        if (Object.prototype.hasOwnProperty.call(physicalKeys, k) && physicalKeys[k]) {
          blockedKeys[k] = true;
        }
      }
      for (pid in activePointers) {
        if (Object.prototype.hasOwnProperty.call(activePointers, pid) && activePointers[pid]) {
          stalePointers[pid] = true;
        }
      }
      if (state.activePointerId != null) stalePointers[state.activePointerId] = true;
      if (state.slamPointerId != null) stalePointers[state.slamPointerId] = true;
    }
    heldKeys = {};
    state.activePointerId = null;
    state.slamHeldPointer = false;
    state.slamPointerId = null;
    clearActivePointers();
    slamBuffer.clear();
    if (typeof lockSec === 'number' && lockSec > 0) {
      state.inputLockTimer = Math.max(state.inputLockTimer || 0, lockSec);
    } else if (lockSec === 0) {
      state.inputLockTimer = 0;
    }
    if (state.currentAct) {
      Acts.onActPointerCancel(state.currentAct);
    }
  }

  function cancelActivePointer(clearKeys) {
    flushAllInputs(0, clearKeys === 'blur');
  }

  function drainActEvents() {
    if (!state.currentAct) return;
    var evs = Acts.drainEvents(state.currentAct);
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      var d = ev.data || {};
      if (ev.kind === 'sfx') {
        audio.playSfx(d.name || 'pop', d);
      } else if (ev.kind === 'stinger') {
        audio.playStinger(d.kind || 'slam', d);
      } else if (ev.kind === 'bgm_climax') {
        audio.setUrgency(false);
        audio.triggerAct8Climax();
      } else if (ev.kind === 'shake') {
        Juice.addTrauma(juice, d.amount || 0.25);
      } else if (ev.kind === 'hitstop') {
        Juice.triggerHitStop(juice, d.ms || 45);
      } else if (ev.kind === 'flash') {
        Juice.triggerFlash(juice, d.color || '#FFFFFF', d.alpha || 0.28, d.ms || 130);
      } else if (ev.kind === 'ring') {
        Juice.spawnRing(juice, d.x || 210, d.y || 370, d);
      } else if (ev.kind === 'spring') {
        Juice.punchSpring(mascotSpring, d.sx || 1.15, d.sy || 0.85);
      } else if (ev.kind === 'burst') {
        Juice.spawnBurst(juice, d.x || 210, d.y || 370, d.count || 10, d);
      } else if (ev.kind === 'popup') {
        Juice.spawnPopup(juice, d.x || 210, d.y || 340, d.text || '', d);
      } else if (ev.kind === 'score_bonus') {
        var rawPts = Math.round(Number(d.rawPts) || 0);
        if (rawPts > 0) {
          var liveGain = Math.round(rawPts * state.speedMult * getFeverScoreMult());
          state.score += liveGain;
          if (state.currentAct) {
            state.currentAct.rawBonusApplied = (state.currentAct.rawBonusApplied || 0) + rawPts;
            state.currentAct.actScoreEarned = (state.currentAct.actScoreEarned || 0) + liveGain;
          }
          updateHud();
        }
      } else if (ev.kind === 'fever_pulse') {
        addFever(d.amount || 10, false);
      } else if (ev.kind === 'stunt') {
        state.stuntCount++;
        if (d.id) state.stuntMap[d.id] = (state.stuntMap[d.id] || 0) + 1;
        var needSh = state.activeMutator && state.activeMutator.shieldStuntNeed;
        if (needSh && state.stuntCount % needSh === 0 && !state.shield) {
          state.shield = true;
          if (state.currentAct) state.currentAct.shieldAvailable = true;
          Juice.spawnPopup(juice, 210, 174, '词条触发：赠🛡体面急救盾！', { style: 'pill', badgeColor: '#2ED8A3', color: INK, fontSize: 15, life: 0.85 });
        }
        addFever(d.feverGain || 30, true);
      } else if (ev.kind === 'shield_break') {
        state.shield = false;
        state.shieldSaves++;
        if (Data.FEVER_DANMAKU && Data.FEVER_DANMAKU.shield) {
          pushDanmaku(pickFreshLine('dm_shield', Data.FEVER_DANMAKU.shield, '体面盾救场！'), '#D7FAEE', INK);
        }
        updateHud();
      }
    }
  }

  /* ---------- Mode & Act Flow ---------- */

  function launchActAt(actIdx) {
    Juice.clearJuice(juice);
    flushAllInputs(0.60, false);
    if (actIdx === 6 && !save.seenAct7) {
      save.seenAct7 = true;
      persistSave();
    }
    state.currentAct = Acts.createActState(
      actIdx,
      getEffectiveSpeedMult(),
      state.mode === 'endless' ? state.endlessTier : 0,
      {
        lastAct7Solution: state.runStats.lastAct7Solution || null,
        mutator: state.activeMutator,
        hasShield: state.shield,
        feverTier: state.feverTier
      }
    );
    state.phase = 'slam';
    state.phaseDur = getSlamDur();
    state.phaseTimer = state.phaseDur;
    audio.setUrgency(false);
    audio.setContinuousNoise(false, 0);
    if (actIdx === 7) {
      audio.setBgmMood('midnight', 0.06);
    } else {
      audio.setBgmMood('normal', 1);
    }
    Juice.addTrauma(juice, 0.24);
    audio.unlock(function () {
      audio.playStinger('slam', { pitch: 0.96 + (actIdx % 4) * 0.06 });
    });
    updateHud();
    setOverlays();
    syncBgm();
  }

  function startRun(mode) {
    audio.unlock();
    flushAllInputs(0.60, false);
    state.mode = mode === 'endless' ? 'endless' : 'campaign';
    state.galleryOpen = false;
    state.posterOpen = false;
    state.resultFromArchive = false;
    state.actPointer = 0;
    state.endlessRound = 0;
    state.endlessTier = 0;
    state.lives = 3;
    state.speedMult = 1.0;
    state.decency = 50;
    state.vibe = 50;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.wins = 0;
    state.actResults = [];
    state.secrets = {};
    state.activeMutator = Data.getMutatorById ? Data.getMutatorById(state.selectedMutatorId) : state.activeMutator;
    state.fever = clamp(Number(state.activeMutator && state.activeMutator.startFever) || 0, 0, 100);
    state.feverTier = state.fever >= 100 ? 2 : (state.fever >= 55 ? 1 : 0);
    state.maxFeverReached = state.feverTier >= 2;
    state.shield = false;
    state.shieldSaves = 0;
    state.stuntCount = 0;
    state.stuntMap = {};
    state.danmaku = [];
    audio.setFeverLevel(state.feverTier);
    state.runStats = {
      tumbles: 0,
      dodges: 0,
      meat: 0,
      doubleKills: 0,
      spinHits: 0,
      act1Clean: false,
      act1AllHurdles: false,
      act4NoBomb: false,
      act6KeptFilter: false,
      act8NoBite: false,
      lastAct7Solution: null
    };
    state.lastResult = null;
    if (state.mode === 'endless') {
      state.queue = shuffleIndices(8);
    } else {
      state.queue = [0, 1, 2, 3, 4, 5, 6, 7];
    }
    launchActAt(state.queue[0]);
  }

  function buildDynamicTags(decency, vibe, secrets, rs, maxCombo, stuntMap, maxFever, shieldSaves, mutator) {
    var tags = [];
    if (secrets.clock_hacker) tags.push({ text: '#时空骇客', secret: true });
    else if (secrets.bar_breaker) tags.push({ text: '#104%物理外挂', secret: true });
    else if (secrets.glass_smasher) tags.push({ text: '#八拳碎屏', secret: true });

    if (maxFever) tags.push({ text: '#MAX影帝狂热', secret: true });
    if (stuntMap && stuntMap.water_glide) tags.push({ text: '#凌波微步', secret: false });
    if (stuntMap && stuntMap.clutch_scroll) tags.push({ text: '#极限摸鱼影帝', secret: false });
    if (shieldSaves > 0) tags.push({ text: '#体面盾挽尊', secret: false });
    if (mutator && mutator.id !== 'standard') tags.push({ text: '#' + mutator.label, secret: false });

    if (rs.act1AllHurdles) tags.push({ text: '#跨栏战神', secret: false });
    else if (rs.tumbles >= 2) tags.push({ text: '#早八滚筒洗衣机', secret: false });
    else if (rs.act1Clean) tags.push({ text: '#早八丝滑滑铲', secret: false });

    if (rs.doubleKills > 0) tags.push({ text: '#嘴炮一箭双杀', secret: false });
    if (rs.spinHits > 0) tags.push({ text: '#香蕉旋球甩锅', secret: false });
    if (rs.dodges >= 2) tags.push({ text: '#高数影帝', secret: false });
    if (rs.act4NoBomb) tags.push({ text: '#零香菜满肉王', secret: false });
    else if (rs.meat >= 8) tags.push({ text: '#食堂大肉赢家', secret: false });
    if (rs.act6KeptFilter) tags.push({ text: '#十级滤镜守卫', secret: false });
    if (rs.act8NoBite) tags.push({ text: '#零内耗秒爆', secret: false });
    if (maxCombo >= 5) tags.push({ text: '#' + maxCombo + '连击狂飙', secret: false });

    /* Ensure every run (even chaotic low-score runs) displays 2-3 balanced share tags */
    if (tags.length < 2) {
      if (vibe < 45 && decency < 45) {
        tags.push({ text: '#全糖波霸急救', secret: false });
        tags.push({ text: '#今日电量告急', secret: false });
      } else {
        tags.push({ text: vibe >= 60 ? '#野生活人' : '#演技在线', secret: false });
        tags.push({ text: decency >= 60 ? '#体面硬扛' : '#放飞自我', secret: false });
      }
    }
    return tags.slice(0, 3);
  }

  function getSecretLabelFromMap(secrets) {
    if (secrets && secrets.clock_hacker) return '★ 时空骇客';
    if (secrets && secrets.bar_breaker) return '★ 物理外挂';
    if (secrets && secrets.glass_smasher) return '★ 暴力美学';
    return '待发掘';
  }

  function pickRunQuip(ending, secrets, rs, maxCombo) {
    var Q = Data.RUN_QUIPS;
    if (secrets.clock_hacker) return pickFreshLine('q_clk', Q.clock_hacker, '');
    if (secrets.bar_breaker) return pickFreshLine('q_bar', Q.bar_breaker, '');
    if (secrets.glass_smasher) return pickFreshLine('q_gls', Q.glass_smasher, '');
    if (rs.tumbles >= 3) return pickFreshLine('q_tmb', Q.tumbleKing, '');
    if (maxCombo >= 6) return pickFreshLine('q_cmb', Q.highCombo, '');
    if (ending && Q[ending.id]) return pickFreshLine('q_' + ending.id, Q[ending.id], '');
    return pickFreshLine('q_hot', Q.hotpot_escape, '');
  }

  function drawCertCanvases(rec) {
    if (certPortraitCanvas && Art.drawEndingPortraitOn) {
      var pc = certPortraitCanvas.getContext('2d');
      pc.clearRect(0, 0, certPortraitCanvas.width, certPortraitCanvas.height);
      Art.drawEndingPortraitOn(pc, 4, 4, certPortraitCanvas.width - 8, rec.ending, !!rec.isGrandMaster);
    }
    if (certQuadrantCanvas && Art.drawQuadrantChartOn) {
      var qc = certQuadrantCanvas.getContext('2d');
      qc.clearRect(0, 0, certQuadrantCanvas.width, certQuadrantCanvas.height);
      Art.drawQuadrantChartOn(qc, 2, 2, certQuadrantCanvas.width - 4, rec.decency, rec.vibe, (rec.ending && rec.ending.accent) || '#FF5A5F');
    }
  }

  function populateCertificate(rec, fromArchive) {
    state.activeCertRecord = rec;
    state.resultFromArchive = !!fromArchive;
    state.posterDataUrl = '';

    var ending = rec.ending;
    var stampCol = ending.id === 'hotpot_escape' ? '#D97706' : ending.accent;
    var sLines = rec.stampLines || ending.stampLines || ['活人', '认证'];
    if (stampLine1) stampLine1.textContent = sLines[0] || '活人';
    if (stampLine2) stampLine2.textContent = sLines[1] || '认证';
    resultStamp.style.borderColor = stampCol;
    resultStamp.style.color = stampCol;

    resultBadge.textContent = rec.badge;
    if (resultSerial) resultSerial.textContent = rec.serial || 'NO.HV-0001';
    resultTitle.textContent = ending.title;
    resultDesc.textContent = ending.desc;

    if (certTags) {
      certTags.innerHTML = '';
      var tags = rec.tags || [];
      for (var t = 0; t < tags.length; t++) {
        var sp = document.createElement('span');
        sp.className = 'cert-tag' + (tags[t].secret ? ' secret-tag' : '');
        sp.textContent = tags[t].text;
        certTags.appendChild(sp);
      }
    }

    var dVal = Math.round(rec.decency);
    var vVal = Math.round(rec.vibe);
    meterDecency.style.width = dVal + '%';
    meterVibe.style.width = vVal + '%';
    valDecency.textContent = String(dVal);
    valVibe.textContent = String(vVal);

    if (certActsStrip) {
      var ar = rec.actResults;
      if (rec.mode === 'campaign' && ar && ar.length > 0) {
        certActsStrip.hidden = false;
        certActsStrip.innerHTML = '';
        for (var ai = 0; ai < Math.min(8, ar.length); ai++) {
          var chip = document.createElement('span');
          chip.className = 'cert-act-chip ' + (ar[ai].success ? 'pass' : 'fail');
          chip.textContent = (ai + 1) + (ar[ai].success ? '✓' : '✗');
          certActsStrip.appendChild(chip);
        }
      } else {
        certActsStrip.hidden = true;
        certActsStrip.innerHTML = '';
      }
    }

    stat1Label.textContent = rec.stat1Label;
    stat1Val.textContent = rec.stat1Val;
    stat2Label.textContent = '本局得分';
    stat2Val.textContent = String(rec.score);
    if (statCombo) statCombo.textContent = (rec.maxCombo || 0) + '连';
    statBestLabel.textContent = rec.statBestLabel;
    statBest.textContent = rec.endlessRankText ? (rec.bestScore + ' · ' + rec.endlessRankText) : String(rec.bestScore);

    var cnt = getArchiveCounts();
    if (statSecretLabel) statSecretLabel.textContent = '破墙秘技 (' + cnt.secrets + '/3)';
    statSecret.textContent = rec.secretText;

    verdictQuip.textContent = rec.quip;

    if (fromArchive) {
      if (btnResultReplay) {
        btnResultReplay.textContent = '返回档案';
        btnResultReplay.setAttribute('data-action', 'back-to-archive');
      }
      if (btnResultAlt) btnResultAlt.textContent = '开新挑战';
      /* Deduplicate archive review buttons: hide redundant gallery button */
      if (btnResultGallery) btnResultGallery.hidden = true;
    } else {
      if (btnResultReplay) {
        btnResultReplay.textContent = '再来一局';
        btnResultReplay.setAttribute('data-action', 'restart');
      }
      if (btnResultAlt) btnResultAlt.textContent = state.mode === 'endless' ? '8幕剧情' : '无尽狂飙';
      if (btnResultGallery) {
        btnResultGallery.hidden = false;
        btnResultGallery.textContent = '活人档案';
      }
    }

    drawCertCanvases(rec);
  }

  function showResult() {
    if (Juice.clearPopups) Juice.clearPopups(juice);
    state.danmaku.length = 0;
    state.phase = 'result';
    state.currentAct = null;
    state.posterOpen = false;
    audio.setUrgency(false);
    audio.setBgmMood('normal', 1);
    audio.setContinuousNoise(false, 0);
    syncBgm();

    save.runSeq = (save.runSeq || 0) + 1;
    if (state.mode === 'endless') {
      if (state.score > save.bestEndlessScore) save.bestEndlessScore = state.score;
      if (state.wins > save.bestEndlessWins) save.bestEndlessWins = state.wins;
    } else {
      if (state.score > save.bestCampaignScore) save.bestCampaignScore = state.score;
    }
    if (state.maxCombo > save.bestCombo) save.bestCombo = state.maxCombo;

    var ending = Acts.resolveEnding(state.decency, state.vibe);
    save.unlockedEndings[ending.id] = true;

    var dVal = Math.round(state.decency);
    var vVal = Math.round(state.vibe);
    var tags = buildDynamicTags(dVal, vVal, state.secrets, state.runStats, state.maxCombo, state.stuntMap, state.maxFeverReached, state.shieldSaves, state.activeMutator);
    var rank = Data.resolveEndlessRank(state.wins);
    var isEndless = state.mode === 'endless';
    var quip;
    if (isEndless) {
      quip = rank.nextName
        ? ('无尽冲破 ' + state.wins + ' 幕（' + rank.tier + '级·' + rank.name + ' · 骚操作 ' + state.stuntCount + ' 次）！再撑 ' + rank.needForNext + ' 幕晋升 ' + rank.nextName + '！')
        : ('★ 封顶 SSS 超频活人神（' + state.wins + ' 幕 · 骚操作 ' + state.stuntCount + ' 次）！全校早八与 DDL 都得排队！');
    } else {
      quip = pickRunQuip(ending, state.secrets, state.runStats, state.maxCombo);
    }

    var serial = formatSerial(save.runSeq);
    var secretText = getSecretLabelFromMap(state.secrets);
    var cnt = getArchiveCounts();

    var rec = {
      ending: ending,
      endingId: ending.id,
      mode: state.mode,
      badge: isEndless ? ('无尽 · ' + rank.tier + '级' + rank.name) : (ending.badge + (state.activeMutator && state.activeMutator.id !== 'standard' ? (' · ' + state.activeMutator.shortLabel) : '')),
      posterBadge: isEndless ? ('无尽 ' + rank.tier + '级') : ending.badge,
      posterSub: isEndless ? ('无尽 ' + rank.tier + '级·' + rank.name + ' · 通关 ' + state.wins + ' 幕 · 骚操作 ' + state.stuntCount) : ('活人 ' + vVal + '% · 体面 ' + dVal + ' · 骚操作 ' + state.stuntCount + ' 次'),
      stampLines: isEndless ? rank.stampLines : ending.stampLines,
      serial: serial,
      decency: dVal,
      vibe: vVal,
      score: state.score,
      wins: state.wins,
      actResults: state.actResults.slice(),
      maxCombo: state.maxCombo,
      stat1Label: isEndless ? '过关 · 骚操作' : '过关 · 骚操作',
      stat1Val: isEndless ? (state.wins + '幕 · ' + state.stuntCount + '次') : (state.wins + '/8 · ' + state.stuntCount + '次'),
      statBestLabel: isEndless ? '无尽最高 · 段位' : '历史最高分',
      bestScore: isEndless ? save.bestEndlessScore : save.bestCampaignScore,
      endlessRankText: isEndless ? (rank.tier + '级') : '',
      secretText: secretText,
      secretSummary: secretText + ' (' + cnt.secrets + '/3)',
      tags: tags,
      quip: quip,
      isGrandMaster: isGrandMaster()
    };
    rec.challengeText = Data.buildPosterChallenge ? Data.buildPosterChallenge(rec) : '';

    /* Preserve HIGHEST-SCORE archive certificate per ending (never overwrite a personal best with a weaker run!) */
    var prev = save.endingRecords[ending.id];
    var times = (prev && typeof prev.timesUnlocked === 'number' ? prev.timesUnlocked : 0) + 1;
    if (!prev || state.score > (prev.score || 0) || (state.score === (prev.score || 0) && state.wins >= (prev.wins || 0))) {
      save.endingRecords[ending.id] = {
        decency: dVal,
        vibe: vVal,
        score: state.score,
        wins: state.wins,
        actResults: state.actResults.slice(),
        maxCombo: state.maxCombo,
        mode: state.mode,
        serial: serial,
        secretText: secretText,
        tags: tags,
        quip: quip,
        timesUnlocked: times
      };
    } else {
      prev.timesUnlocked = times;
    }

    persistSave();
    updateGalleryCount();
    populateCertificate(rec, false);
    audio.playSfx('win', { volume: 0.78 });
    setOverlays();
  }

  function openEndingReviewFromArchive(endingId) {
    var ending = null;
    for (var i = 0; i < Data.ENDINGS.length; i++) {
      if (Data.ENDINGS[i].id === endingId) {
        ending = Data.ENDINGS[i];
        break;
      }
    }
    if (!ending || !save.unlockedEndings[ending.id]) return;
    var saved = save.endingRecords[ending.id] || null;
    var cnt = getArchiveCounts();
    var dVal = saved ? saved.decency : (ending.defaultD || 60);
    var vVal = saved ? saved.vibe : (ending.defaultV || 60);
    var rec = {
      ending: ending,
      endingId: ending.id,
      mode: saved ? saved.mode : 'campaign',
      badge: ending.badge + ' · 最高分存档',
      posterBadge: ending.badge,
      posterSub: '档案最高分收藏 · 活人 ' + vVal + '% · 体面 ' + dVal,
      stampLines: ending.stampLines,
      serial: (saved && saved.serial) || 'NO.HV-ARCH',
      decency: dVal,
      vibe: vVal,
      score: saved ? saved.score : save.bestCampaignScore,
      wins: saved ? saved.wins : 8,
      actResults: (saved && saved.actResults) ? saved.actResults : [],
      maxCombo: saved ? saved.maxCombo : save.bestCombo,
      stat1Label: (saved && saved.mode === 'endless') ? '通关幕数' : '过关幕数',
      stat1Val: (saved && saved.mode === 'endless') ? (saved.wins + ' 幕') : ((saved ? saved.wins : 8) + '/8'),
      statBestLabel: '历史最高分',
      bestScore: Math.max(save.bestCampaignScore, save.bestEndlessScore),
      endlessRankText: '',
      secretText: (saved && saved.secretText) || '档案收录',
      secretSummary: ((saved && saved.secretText) || '档案收录') + ' (' + cnt.secrets + '/3)',
      tags: (saved && saved.tags && saved.tags.length) ? saved.tags : [{ text: '#' + ending.shortTitle, secret: false }],
      quip: (saved && saved.quip) || pickFreshLine('q_' + ending.id, Data.RUN_QUIPS[ending.id], ending.desc),
      isGrandMaster: isGrandMaster()
    };
    rec.challengeText = Data.buildPosterChallenge ? Data.buildPosterChallenge(rec) : '';

    state.galleryOpen = false;
    state.posterOpen = false;
    state.phase = 'result';
    populateCertificate(rec, true);
    setOverlays();
  }

  function openPosterModal() {
    if (!state.activeCertRecord || !Art.renderSharePosterDataUrl) return;
    var url = Art.renderSharePosterDataUrl(state.activeCertRecord);
    if (!url) return;
    state.posterDataUrl = url;
    if (posterPreviewImg) posterPreviewImg.src = url;
    if (posterStatusTip) posterStatusTip.textContent = '长按图片保存至相册';
    state.posterOpen = true;
    setOverlays();
  }

  function focusPosterSaveGuide() {
    if (!state.posterDataUrl) openPosterModal();
    if (!state.posterDataUrl) return;
    if (posterStatusTip) posterStatusTip.textContent = '长按上方海报即可保存相册';
    if (posterPreviewImg) {
      if (posterPreviewImg.scrollIntoView) {
        try { posterPreviewImg.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) {}
      }
      posterPreviewImg.classList.remove('poster-focus-pulse');
      void posterPreviewImg.offsetWidth;
      posterPreviewImg.classList.add('poster-focus-pulse');
    }
    audio.playSfx('pop', { pitch: 1.12, volume: 0.55 });
  }

  function advanceAfterVerdict() {
    flushAllInputs(0.60, false);
    if (state.mode === 'endless') {
      if (state.lives <= 0) {
        showResult();
        return;
      }
      state.endlessRound++;
      var pos = state.endlessRound % 8;
      if (pos === 0) {
        state.endlessTier++;
        var lastIdx = state.queue[7];
        state.queue = shuffleIndices(8);
        if (state.queue[0] === lastIdx) {
          var tmp = state.queue[0];
          state.queue[0] = state.queue[1];
          state.queue[1] = tmp;
        }
      }
      state.actPointer = pos;

      var targetSpeed = Math.min(2.2, Number((1 + Math.floor(state.wins / 4) * 0.14).toFixed(2)));
      if (targetSpeed > state.speedMult + 0.001) {
        state.speedMult = targetSpeed;
        /* Endless loop rotates live workplace mutators on every Speed-Up! */
        if (Data.MUTATORS && Data.MUTATORS.length > 1) {
          var nextMutIdx = (Math.floor(state.wins / 4) % (Data.MUTATORS.length - 1)) + 1;
          state.activeMutator = Data.MUTATORS[nextMutIdx];
        }
        if (Juice.clearPopups) Juice.clearPopups(juice);
        state.phase = 'speedup';
        state.phaseDur = 1.05;
        state.phaseTimer = 1.05;
        audio.setTempoMult(getEffectiveSpeedMult());
        audio.playStinger('speedup');
        Juice.addTrauma(juice, 0.38);
        updateHud();
        setOverlays();
        return;
      }

      launchActAt(state.queue[pos]);
    } else {
      state.actPointer++;
      if (state.actPointer >= 8) {
        showResult();
        return;
      }
      launchActAt(state.queue[state.actPointer]);
    }
  }

  function onActFinished(res) {
    /* Flush ALL held keys/pointers immediately on act exit (anti-bleed + 350ms verdict anti-misclick lock) */
    flushAllInputs(0.35, false);
    /* Clear lingering in-act floating popups immediately before opening the settlement banner */
    if (Juice.clearPopups) Juice.clearPopups(juice);
    state.danmaku.length = 0;

    var finishedAct = state.currentAct;
    if (finishedAct && finishedAct.meta) {
      var meta = finishedAct.meta;
      if (res.success && res.remark === meta.winRemark && meta.winRemarks) {
        res.remark = pickFreshLine('win_' + meta.id, meta.winRemarks, meta.winRemark);
      } else if (!res.success && res.remark === meta.failRemark && meta.failRemarks) {
        res.remark = pickFreshLine('fail_' + meta.id, meta.failRemarks, meta.failRemark);
      }
    }

    state.lastResult = res;
    audio.setUrgency(false);
    audio.setBgmMood('normal', 1);
    audio.setContinuousNoise(false, 0);
    state.decency = clamp(state.decency + res.decencyDelta, 0, 100);
    state.vibe = clamp(state.vibe + res.vibeDelta, 0, 100);

    var hl = res.highlights || {};
    if (typeof hl.act1Tumbles === 'number') state.runStats.tumbles += hl.act1Tumbles;
    if (hl.act1Clean) state.runStats.act1Clean = true;
    if (hl.act1AllHurdles) state.runStats.act1AllHurdles = true;
    if (typeof hl.act2Dodges === 'number') state.runStats.dodges += hl.act2Dodges;
    if (typeof hl.act3DoubleKills === 'number') state.runStats.doubleKills += hl.act3DoubleKills;
    if (typeof hl.act4Meat === 'number') state.runStats.meat = Math.max(state.runStats.meat || 0, hl.act4Meat);
    if (hl.act4NoBomb) state.runStats.act4NoBomb = true;
    if (typeof hl.act5SpinHits === 'number') state.runStats.spinHits += hl.act5SpinHits;
    if (finishedAct && finishedAct.actIndex === 5 && !res.success) state.runStats.act6KeptFilter = true;
    if (hl.act8NoBite) state.runStats.act8NoBite = true;
    if (hl.act7Solution && hl.act7Solution !== 'timeout') state.runStats.lastAct7Solution = hl.act7Solution;

    /* Single source of truth for score: live score_bonus events were already added; apply only unapplied remainder + secret + act pass/fail */
    var scoreMult = getFeverScoreMult();
    var actScore = finishedAct ? (finishedAct.actScoreEarned || 0) : 0;
    var rawApplied = finishedAct ? (finishedAct.rawBonusApplied || 0) : 0;
    var unappliedBonus = Math.max(0, (res.scoreBonus || 0) - rawApplied);
    if (unappliedBonus > 0) {
      var extraSkillPts = Math.round(unappliedBonus * state.speedMult * scoreMult);
      state.score += extraSkillPts;
      actScore += extraSkillPts;
    }

    if (res.secretFlag) {
      state.secrets[res.secretFlag] = true;
      save.unlockedSecrets[res.secretFlag] = true;
      var secretPts = Math.round(150 * scoreMult);
      state.score += secretPts;
      actScore += secretPts;
      persistSave();
      updateGalleryCount();
    }

    if (res.success) {
      state.wins++;
      state.combo++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      var clearPts = Math.round((120 + state.combo * 35) * state.speedMult * scoreMult);
      state.score += clearPts;
      actScore += clearPts;
      /* Cross-act Vibe Streak charges Fever & awards Clutch Shield on 3-win streak! */
      addFever(22 + Math.min(state.combo, 4) * 4, false);
      if (state.combo >= 3 && state.combo % 3 === 0 && !state.shield) {
        state.shield = true;
        Juice.spawnPopup(juice, 210, 174, '3连过关！获赠🛡体面急救盾！', { style: 'pill', badgeColor: '#2ED8A3', color: INK, fontSize: 16, life: 0.9 });
      }
      audio.playSfx('shine', { combo: Math.min(state.combo * 2, 12) });
      Juice.punchSpring(mascotSpring, 1.32, 0.72);
      Juice.spawnBurst(juice, 210, 310, 26, {
        colors: ['#FFD93D', '#2ED8A3', '#FF5A5F', '#3A86FF'],
        speedMax: 300,
        kind: 'star'
      });

      if (state.mode === 'endless' && state.combo > 0 && state.combo % 8 === 0 && state.lives < 3) {
        state.lives++;
        audio.playStinger('oneup');
        Juice.spawnPopup(juice, 210, 180, '1-UP! 续命 +1 ♥', { style: 'burst', badgeColor: '#2ED8A3', color: INK, fontSize: 21 });
      }
    } else {
      state.combo = 0;
      state.fever = Math.max(0, Math.round(state.fever * 0.25));
      state.feverTier = 0;
      audio.setFeverLevel(0);
      if (state.mode === 'endless') {
        state.lives = Math.max(0, state.lives - 1);
      }
      state.score += 30;
      actScore += 30;
      audio.playSfx('fail', { volume: 0.72 });
      Juice.punchSpring(mascotSpring, 0.76, 1.24);
      Juice.addTrauma(juice, 0.42);
    }

    res.actScoreEarned = actScore;
    res.totalScore = state.score;
    res.winsSoFar = state.wins;
    res.mode = state.mode;
    res.actIndex = finishedAct ? finishedAct.actIndex : state.actPointer;
    res.actNum = state.mode === 'endless' ? (state.endlessRound + 1) : Math.min(8, state.actPointer + 1);
    res.actTotal = state.mode === 'endless' ? (state.endlessRound + 1) : 8;
    state.actResults.push({
      actIndex: res.actIndex,
      success: !!res.success,
      scoreEarned: actScore
    });

    state.phase = 'verdict';
    state.phaseDur = getVerdictDur();
    state.phaseTimer = state.phaseDur;
    updateHud();
    setOverlays();
  }

  function togglePause() {
    if (state.posterOpen) {
      state.posterOpen = false;
      setOverlays();
      return;
    }
    if (state.galleryOpen) {
      state.galleryOpen = false;
      setOverlays();
      return;
    }
    if (isActiveAudioPhase()) {
      cancelActivePointer(true);
      state.prevPhase = state.phase;
      state.phase = 'pause';
      syncBgm();
      setOverlays();
    } else if (state.phase === 'pause') {
      state.phase = state.prevPhase || 'play';
      syncBgm();
      setOverlays();
    }
  }

  function goHome() {
    cancelActivePointer(true);
    Juice.clearJuice(juice);
    state.danmaku.length = 0;
    state.galleryOpen = false;
    state.posterOpen = false;
    state.resultFromArchive = false;
    state.phase = 'title';
    state.currentAct = null;
    audio.setUrgency(false);
    audio.setBgmMood('normal', 1);
    audio.setContinuousNoise(false, 0);
    syncBgm();
    setOverlays();
  }

  function toggleMute() {
    audio.unlock();
    var nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    save.muted = nextMuted;
    persistSave();
    updateMuteIcons();
    syncBgm();
  }

  /* ---------- Frame Renderer ---------- */

  function renderFrame() {
    if (document.hidden) return;
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    ctx.translate(view.offsetX + juice.shakeX * view.scale, view.offsetY + juice.shakeY * view.scale);
    ctx.scale(view.scale, view.scale);
    if (juice.shakeRot) {
      ctx.translate(LW * 0.5, LH * 0.5);
      ctx.rotate(juice.shakeRot);
      ctx.translate(-LW * 0.5, -LH * 0.5);
    }

    var hExtra = state.hudExtraScratch;
    hExtra.fever = state.fever;
    hExtra.feverTier = state.feverTier;
    hExtra.shield = state.shield;
    hExtra.mutator = state.activeMutator;
    hExtra.danmaku = state.danmaku;
    hExtra.time = state.titleTime + (state.currentAct ? (state.currentAct.visualTime || state.currentAct.elapsed) : 0);
    hExtra.score = state.score;
    hExtra.wins = state.wins;
    hExtra.mode = state.mode;
    hExtra.actTotal = 8;
    hExtra.actPointer = state.actPointer;

    if (state.phase === 'title' || state.phase === 'result') {
      Art.renderTitlePreview(ctx, state.titleTime, view, juice);
    } else if (state.phase === 'slam') {
      Art.renderSlamIntro(ctx, state.currentAct, state.phaseTimer, state.phaseDur, view, juice, hExtra);
    } else if (state.phase === 'speedup') {
      Art.renderSpeedUpInterlude(ctx, getEffectiveSpeedMult(), state.wins, state.phaseTimer, state.phaseDur, view, juice, Data, hExtra);
    } else if (state.phase === 'verdict') {
      Art.renderVerdictBanner(ctx, state.lastResult, state.combo, state.phaseTimer, state.phaseDur, view, juice, mascotSpring, hExtra);
    } else if (state.currentAct) {
      var idx = state.currentAct.actIndex;
      if (idx === 0) Art.renderAct1(ctx, state.currentAct, view, juice, mascotSpring);
      else if (idx === 1) Art.renderAct2(ctx, state.currentAct, view, juice);
      else if (idx === 2) Art.renderAct3(ctx, state.currentAct, view, juice, Data);
      else if (idx === 3) Art.renderAct4(ctx, state.currentAct, view, juice);
      else if (idx === 4) Art.renderAct5(ctx, state.currentAct, view, juice);
      else if (idx === 5) Art.renderAct6(ctx, state.currentAct, view, juice);
      else if (idx === 6) Art.renderAct7(ctx, state.currentAct, view, juice);
      else if (idx === 7) Art.renderAct8(ctx, state.currentAct, view, juice);
      if (Art.renderOpeningGuide) Art.renderOpeningGuide(ctx, state.currentAct, view);
      Art.renderFuseHeader(ctx, state.currentAct, view, hExtra);
    }

    Juice.renderJuiceFX(ctx, juice, LW, LH, view.bleed);
    ctx.restore();
  }

  /* ---------- Strict Inter-Act Input Isolation (Zero Cross-Act Key/Pointer Bleed) ---------- */

  function beginPlayPhaseWithIsolation() {
    state.phase = 'play';
    flushAllInputs(0.60, false);
    if (state.currentAct) {
      state.currentAct.inputLockTimer = 0.60;
    }
    setOverlays();
  }

  /* ---------- Main Loop ---------- */

  function stopRafLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameMs = 0;
  }

  function ensureRafLoop() {
    if (!rafId && !document.hidden && !state.windowBlurred) {
      lastFrameMs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function tick(nowMs) {
    rafId = 0;
    if (document.hidden || state.windowBlurred) {
      lastFrameMs = 0;
      return;
    }
    if (!lastFrameMs) lastFrameMs = nowMs;
    var rawDt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (state.phase !== 'pause') {
      var jStep = Juice.stepJuice(juice, rawDt);
      Juice.stepSpring(mascotSpring, rawDt);

      if (state.danmaku.length > 0) {
        for (var di = state.danmaku.length - 1; di >= 0; di--) {
          var dm = state.danmaku[di];
          dm.x += dm.vx * rawDt;
          if (dm.x < -280) state.danmaku.splice(di, 1);
        }
      }

      if (state.phase === 'title' || state.phase === 'result') {
        state.titleTime += rawDt;
      } else if (state.phase === 'slam') {
        state.phaseTimer -= rawDt;
        if (state.phaseTimer <= 0) {
          beginPlayPhaseWithIsolation();
        }
      } else if (state.phase === 'speedup') {
        state.phaseTimer -= rawDt;
        if (state.phaseTimer <= 0) {
          launchActAt(state.queue[state.actPointer]);
        }
      } else if (state.phase === 'play' && state.currentAct) {
        if (state.inputLockTimer > 0) {
          state.inputLockTimer = Math.max(0, state.inputLockTimer - rawDt);
        }
        if (!jStep.hitStopped) {
          var res = Acts.stepAct(state.currentAct, jStep.simDt);
          drainActEvents();
          var remSec = state.currentAct.duration - state.currentAct.elapsed;
          audio.setUrgency(!res.done && state.currentAct.openingFreezeTimer <= 0 && remSec <= 3.0 && state.currentAct.outroTimer <= 0 && !state.currentAct.burstDone);
          if (state.currentAct.actIndex === 1) {
            audio.setContinuousNoise(state.currentAct.teacherState === 'writing' && state.currentAct.openingFreezeTimer <= 0 && !res.done, 0.55);
          } else {
            audio.setContinuousNoise(false, 0);
          }
          if (state.currentAct.actIndex === 7 && !state.currentAct.burstDone && !res.done) {
            audio.setBgmMood('midnight', state.currentAct.inflation / 100);
          }
          if (res.done) {
            onActFinished(res);
          } else if (deskObjProgress) {
            var liveGoal = getLiveActGoalText(state.currentAct);
            if (liveGoal !== deskUiCache.progressText) {
              deskUiCache.progressText = liveGoal;
              deskObjProgress.textContent = liveGoal;
            }
          }
        }
      } else if (state.phase === 'verdict') {
        state.phaseTimer -= rawDt;
        if (state.phaseTimer <= 0) {
          advanceAfterVerdict();
        }
      }
      renderFrame();
    }

    if (!document.hidden && !state.windowBlurred) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  /* ---------- Event Wiring (pointerId-Isolated Dual-Thumb Multitouch!) ---------- */

  function bindCanvasEvents() {
    canvas.addEventListener('pointerdown', function (evt) {
      state.windowBlurred = false;
      refreshCanvasOrigin();
      audio.unlock();
      syncBgm();
      clientToLogicalInto(evt.clientX, evt.clientY, pointerScratch);

      if (state.phase === 'slam' || state.phase === 'speedup') {
        /* Strictly isolate inputs during Slam/Speedup — require a fresh pointerdown after play isolation lock ends */
        stalePointers[evt.pointerId] = true;
        return;
      }
      if (state.phase === 'verdict') {
        var verdictElapsed = state.phaseDur - state.phaseTimer;
        stalePointers[evt.pointerId] = true;
        if (verdictElapsed >= 0.35) {
          advanceAfterVerdict();
        }
        return;
      }
      if (state.phase !== 'play' || !state.currentAct) return;
      if (state.inputLockTimer > 0 || state.currentAct.inputLockTimer > 0) {
        stalePointers[evt.pointerId] = true;
        return;
      }
      delete stalePointers[evt.pointerId];

      var isMultitouchAct = state.currentAct.actIndex === 0 || state.currentAct.actIndex === 7;
      if (!isMultitouchAct && state.activePointerId !== null && evt.pointerId !== state.activePointerId) {
        return;
      }
      state.activePointerId = evt.pointerId;
      if (!activePointers[evt.pointerId]) {
        activePointers[evt.pointerId] = true;
        activePointerCount++;
      }
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(evt.pointerId); } catch (err) {}
      }
      Acts.onActPointerDown(state.currentAct, pointerScratch.x, pointerScratch.y);
      drainActEvents();
    });

    canvas.addEventListener('pointermove', function (evt) {
      if (stalePointers[evt.pointerId]) return;
      if (state.phase !== 'play' || !state.currentAct) return;
      if (state.inputLockTimer > 0 || state.currentAct.inputLockTimer > 0) return;
      if (state.activePointerId !== null && evt.pointerId !== state.activePointerId) return;
      clientToLogicalInto(evt.clientX, evt.clientY, pointerScratch);
      Acts.onActPointerMove(state.currentAct, pointerScratch.x, pointerScratch.y);
      drainActEvents();
    });

    canvas.addEventListener('pointerup', function (evt) {
      if (stalePointers[evt.pointerId]) {
        delete stalePointers[evt.pointerId];
        return;
      }
      if (evt.pointerId === state.slamPointerId) {
        state.slamHeldPointer = false;
        state.slamPointerId = null;
      }
      var wasTracked = !!activePointers[evt.pointerId];
      if (wasTracked) {
        delete activePointers[evt.pointerId];
        activePointerCount = Math.max(0, activePointerCount - 1);
      }
      if (canvas.releasePointerCapture) {
        try { canvas.releasePointerCapture(evt.pointerId); } catch (err) {}
      }
      if (state.activePointerId !== null && evt.pointerId !== state.activePointerId) return;
      state.activePointerId = null;
      if (state.phase === 'play' && state.currentAct && wasTracked) {
        Acts.onActPointerUp(state.currentAct);
        drainActEvents();
      }
    });

    /* Strictly isolate pointerId on pointercancel/lostpointercapture so normal pointerup never kills 2nd thumb or keyboard! */
    Juice.bindSafePointerCancel(canvas, function (evt) {
      var pid = evt ? evt.pointerId : null;
      if (pid != null && stalePointers[pid]) {
        delete stalePointers[pid];
        return;
      }
      if (pid != null && pid === state.slamPointerId) {
        state.slamHeldPointer = false;
        state.slamPointerId = null;
      }
      if (pid != null && !activePointers[pid] && pid !== state.activePointerId) {
        return;
      }
      if (pid != null && activePointers[pid]) {
        delete activePointers[pid];
        activePointerCount = Math.max(0, activePointerCount - 1);
      }
      if (pid == null || pid === state.activePointerId) {
        state.activePointerId = null;
      }
      if (activePointerCount === 0 && state.phase === 'play' && state.currentAct) {
        Acts.onActPointerCancel(state.currentAct);
      }
    });
  }

  function bindButtons() {
    document.addEventListener('click', function (evt) {
      var target = evt.target && evt.target.closest ? evt.target.closest('[data-action]') : null;
      if (!target) return;
      if (target.blur && evt.detail > 0) target.blur();
      var action = target.getAttribute('data-action');
      audio.unlock();
      if (action === 'start') {
        startRun('campaign');
      } else if (action === 'mutator') {
        var mid = target.getAttribute('data-mutator-id') || 'standard';
        state.selectedMutatorId = mid;
        state.activeMutator = Data.getMutatorById ? Data.getMutatorById(mid) : state.activeMutator;
        updateMutatorUI();
        audio.playSfx('pop', { pitch: 1.15, volume: 0.6 });
      } else if (action === 'endless') {
        startRun('endless');
      } else if (action === 'restart') {
        startRun(state.mode);
      } else if (action === 'alt-mode') {
        if (state.resultFromArchive) {
          startRun('campaign');
        } else {
          startRun(state.mode === 'endless' ? 'campaign' : 'endless');
        }
      } else if (action === 'pause' || action === 'resume') {
        togglePause();
      } else if (action === 'mute' || action === 'mute-modal') {
        toggleMute();
      } else if (action === 'home') {
        goHome();
      } else if (action === 'gallery') {
        renderGallery();
        state.galleryOpen = true;
        setOverlays();
      } else if (action === 'close-gallery') {
        state.galleryOpen = false;
        setOverlays();
      } else if (action === 'back-to-archive') {
        state.resultFromArchive = false;
        state.phase = 'title';
        renderGallery();
        state.galleryOpen = true;
        setOverlays();
      } else if (action === 'review-ending') {
        openEndingReviewFromArchive(target.getAttribute('data-ending-id'));
      } else if (action === 'inspect-secret') {
        var sid = target.getAttribute('data-secret-id');
        if (sid) {
          state.selectedSecretId = sid;
          renderGallery();
        }
      } else if (action === 'poster') {
        openPosterModal();
      } else if (action === 'save-poster-tip') {
        focusPosterSaveGuide();
      } else if (action === 'close-poster') {
        state.posterOpen = false;
        setOverlays();
      }
    });
  }

  function bindKeyboard() {
    window.addEventListener('keydown', function (evt) {
      var k = evt.key || '';
      var kl = k.toLowerCase();
      var isTitleButton = state.phase === 'title' && evt.target && evt.target.closest && evt.target.closest('button');
      if ((k === ' ' && !isTitleButton) || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
        evt.preventDefault();
      }
      physicalKeys[kl] = true;
      if (evt.repeat) return;
      if (window.innerWidth >= 720) view.preferKeyHint = true;
      state.windowBlurred = false;
      audio.unlock();
      syncBgm();

      if (k === 'p' || k === 'P' || k === 'Escape') {
        togglePause();
        return;
      }
      if (state.phase === 'slam' || state.phase === 'speedup') {
        /* Isolate keys pressed during Slam/Speedup: must release & press fresh after play lock ends! */
        blockedKeys[kl] = true;
        return;
      }
      if (state.phase === 'verdict') {
        if (blockedKeys[kl]) return;
        var verdictElapsed = state.phaseDur - state.phaseTimer;
        blockedKeys[kl] = true;
        if (verdictElapsed >= 0.35 && (k === ' ' || k === 'Enter')) {
          advanceAfterVerdict();
        }
        return;
      }
      if (state.phase === 'play' && state.currentAct) {
        if (state.inputLockTimer > 0 || state.currentAct.inputLockTimer > 0) {
          blockedKeys[kl] = true;
          return;
        }
        if (blockedKeys[kl]) return;
        heldKeys[kl] = true;
        Acts.onActKey(state.currentAct, k, true);
        drainActEvents();
      } else if (
        state.phase === 'title' &&
        !state.galleryOpen &&
        !state.posterOpen &&
        (k === ' ' || k === 'Enter') &&
        !isTitleButton
      ) {
        blockedKeys[kl] = true;
        startRun('campaign');
      }
    });

    window.addEventListener('keyup', function (evt) {
      var k = evt.key || '';
      var kl = k.toLowerCase();
      physicalKeys[kl] = false;
      delete blockedKeys[kl];
      var wasHeldInPlay = !!heldKeys[kl];
      heldKeys[kl] = false;
      if (wasHeldInPlay && state.phase === 'play' && state.currentAct) {
        Acts.onActKey(state.currentAct, k, false);
        drainActEvents();
      }
    });
  }

  function bindLifecycle() {
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('scroll', refreshCanvasOrigin, { passive: true });
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener('resize', resizeCanvas);
    }
    if (typeof ResizeObserver !== 'undefined') {
      try {
        var ro = new ResizeObserver(function () { resizeCanvas(); });
        ro.observe(canvas);
      } catch (err) {}
    }
    function pauseForBackground() {
      state.windowBlurred = true;
      flushAllInputs(0, true);
      stopRafLoop();
      audio.stopBgm();
      audio.suspend();
    }
    function resumeFromForeground() {
      if (document.hidden) return;
      state.windowBlurred = false;
      syncBgm();
      ensureRafLoop();
    }
    window.addEventListener('blur', pauseForBackground);
    window.addEventListener('pagehide', pauseForBackground);
    window.addEventListener('focus', resumeFromForeground);
    window.addEventListener('pageshow', resumeFromForeground);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        pauseForBackground();
      } else {
        resumeFromForeground();
      }
    });
    if (Art && Art.onAssetLoaded) {
      Art.onAssetLoaded(function () {
        if (state.phase === 'result' && state.activeCertRecord) {
          drawCertCanvases(state.activeCertRecord);
          if (state.posterOpen) {
            state.posterDataUrl = Art.renderSharePosterDataUrl(state.activeCertRecord);
            if (posterPreviewImg && state.posterDataUrl) posterPreviewImg.src = state.posterDataUrl;
          }
        }
      });
    }
  }

  function init() {
    loadSave();
    if (save.muted) audio.setMuted(true);
    if (window.matchMedia) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        juice.reduceMotion = true;
        juice.reduceFlash = true;
      }
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        view.preferKeyHint = true;
      }
    }
    initDesktopTimeline();
    resizeCanvas();
    updateMuteIcons();
    updateGalleryCount();
    updateMutatorUI();
    setOverlays();
    syncDesktopPanels();
    bindCanvasEvents();
    bindButtons();
    bindKeyboard();
    bindLifecycle();
    ensureRafLoop();
  }

  init();
})();

(function (global) {
  'use strict';

  var STORAGE_KEY = 'midnight_switchboard_save_v2';
  var ENDING_LOCK_MS = 700;
  var SPIKE_PRE_DURATION = 1.5;
  var SPIKE_ACTIVE_DURATION = 1.15;
  var SPIKE_PENALTY_AMOUNT = 26;
  var SPIKE_FLOOR_BOOST = 15;
  var SPIKE_PROGRESS_KNOCKBACK = 0.10;
  var SPIKE_DODGE_COOL = 5;

  var canvas = document.getElementById('board-canvas');
  var ctx = canvas.getContext('2d');
  var scopeCanvas = document.getElementById('scope-canvas');
  var scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

  var ui = {
    hudBar: document.getElementById('hud-bar'),
    hudTime: document.getElementById('hud-time'),
    alertGauge: document.getElementById('alert-gauge'),
    barSuspicion: document.getElementById('bar-suspicion'),
    hudSuspicionPct: document.getElementById('hud-suspicion-pct'),
    hudAlertDelta: document.getElementById('hud-alert-delta'),
    clueCounter: document.getElementById('clue-counter'),
    hudClues: document.getElementById('hud-clues'),
    playArea: document.getElementById('play-area'),
    transcriptPanel: document.getElementById('transcript-panel'),
    callBadge: document.getElementById('call-badge'),
    callShift: document.getElementById('call-shift'),
    callerStrip: document.getElementById('caller-strip'),
    callerEmblem: document.getElementById('caller-emblem'),
    callerName: document.getElementById('caller-name'),
    callerStatus: document.getElementById('caller-status'),
    onboardingGuide: document.getElementById('onboarding-guide'),
    guideStep1: document.getElementById('guide-step-1'),
    guideStep2: document.getElementById('guide-step-2'),
    guideStep3: document.getElementById('guide-step-3'),
    btnDismissGuide: document.getElementById('btn-dismiss-guide'),
    interceptBar: document.getElementById('intercept-bar'),
    interceptStatus: document.getElementById('intercept-status'),
    interceptPct: document.getElementById('intercept-pct'),
    interceptFill: document.getElementById('intercept-fill'),
    transcriptBody: document.getElementById('transcript-body'),
    actionBar: document.getElementById('action-bar'),
    boardWrap: document.querySelector('.board-wrap'),
    btnEavesdrop: document.getElementById('btn-eavesdrop'),
    eavesdropLabel: document.getElementById('eavesdrop-label'),
    boardHint: document.getElementById('board-hint'),
    screenTitle: document.getElementById('screen-title'),
    screenPause: document.getElementById('screen-pause'),
    pauseSummary: document.getElementById('pause-summary'),
    screenDossier: document.getElementById('screen-dossier'),
    screenEndings: document.getElementById('screen-endings'),
    screenResult: document.getElementById('screen-result'),
    btnStartShift: document.getElementById('btn-start-shift'),
    btnResumeShift: document.getElementById('btn-resume-shift'),
    titleUnlockNote: document.getElementById('title-unlock-note'),
    dossierClueList: document.getElementById('dossier-clue-list'),
    dossierCharList: document.getElementById('dossier-char-list'),
    endingGalleryList: document.getElementById('ending-gallery-list'),
    resEndingTag: document.getElementById('res-ending-tag'),
    resHeadline: document.getElementById('result-heading'),
    resStory: document.getElementById('res-story'),
    resMeta: document.getElementById('res-meta'),
    btnReplay: document.getElementById('btn-replay'),
    btnResEndings: document.getElementById('btn-res-endings'),
    btnResTitle: document.getElementById('btn-res-title'),
    btnPause: document.getElementById('btn-pause'),
    btnMute: document.getElementById('btn-mute'),
    btnTitleMute: document.getElementById('btn-title-mute')
  };

  // ==================== 安全本地存储（受限环境下自动降级内存存储） ====================
  var memoryStore = {};
  var storageOk = false;

  function safeStorageGet(key) {
    try {
      var ls = global.localStorage;
      if (ls) {
        var val = ls.getItem(key);
        storageOk = true;
        return val;
      }
    } catch (e) {
      storageOk = false;
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function safeStorageSet(key, val) {
    memoryStore[key] = val;
    try {
      var ls = global.localStorage;
      if (ls) {
        ls.setItem(key, val);
        storageOk = true;
      }
    } catch (e) {
      storageOk = false;
    }
  }

  var saveData = {
    unlockedEndings: [],
    activeRun: null,
    muted: false
  };

  function cloneRouteMap(src) {
    var out = {};
    if (!src || typeof src !== 'object') return out;
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    }
    return out;
  }

  function cloneTrust(src) {
    var base = { shen: 0, gu: 0, zhou: 0, lu: 0, afu: 0 };
    if (!src || typeof src !== 'object') return base;
    for (var k in base) {
      if (Object.prototype.hasOwnProperty.call(src, k) && typeof src[k] === 'number' && isFinite(src[k])) {
        base[k] = src[k];
      }
    }
    return base;
  }

  function sanitizeActiveRun(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var maxShift = global.SwitchboardStory.SHIFTS.length - 1;
    var idx = typeof raw.shiftIndex === 'number' ? Math.floor(raw.shiftIndex) : -1;
    if (idx < 0 || idx > maxShift) return null;
    var clues = [];
    if (Array.isArray(raw.collectedClues)) {
      for (var i = 0; i < raw.collectedClues.length; i++) {
        var cid = raw.collectedClues[i];
        if (typeof cid === 'string' && global.SwitchboardStory.CLUES[cid] && clues.indexOf(cid) === -1) {
          clues.push(cid);
        }
      }
    }
    return {
      shiftIndex: idx,
      suspicion: Math.max(0, Math.min(99, Number(raw.suspicion) || 0)),
      peakSuspicion: Math.max(0, Math.min(100, Number(raw.peakSuspicion) || 0)),
      suspicionFloor: Math.max(0, Math.min(92, Number(raw.suspicionFloor) || 0)),
      line6Unlocked: !!raw.line6Unlocked || idx >= maxShift,
      collectedClues: clues,
      routeHistory: Array.isArray(raw.routeHistory) ? raw.routeHistory.slice(0, 10) : [],
      routeMap: cloneRouteMap(raw.routeMap),
      trust: cloneTrust(raw.trust),
      crossPatchCount: Math.max(0, Math.floor(Number(raw.crossPatchCount) || 0)),
      spikesDodged: Math.max(0, Math.floor(Number(raw.spikesDodged) || 0)),
      onboardingDone: !!raw.onboardingDone,
      explicitSaved: !!raw.explicitSaved
    };
  }

  function loadSave() {
    try {
      var raw = safeStorageGet(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (Array.isArray(p.unlockedEndings)) {
            saveData.unlockedEndings = p.unlockedEndings.filter(function (id) {
              return typeof id === 'string' && !!global.SwitchboardStory.ENDINGS[id];
            });
          }
          saveData.activeRun = sanitizeActiveRun(p.activeRun);
          if (typeof p.muted === 'boolean') {
            saveData.muted = p.muted;
            global.SwitchboardAudio.setMuted(saveData.muted);
          }
        }
      }
    } catch (e) {}
    updateTitleUnlockNote();
    updateTitleResumeUI();
  }

  function persistSave() {
    try {
      safeStorageSet(STORAGE_KEY, JSON.stringify(saveData));
    } catch (e) {}
  }

  function unlockEnding(id) {
    if (saveData.unlockedEndings.indexOf(id) === -1) {
      saveData.unlockedEndings.push(id);
      persistSave();
    }
    updateTitleUnlockNote();
  }

  function updateTitleUnlockNote() {
    ui.titleUnlockNote.textContent = '已解锁结局：' + saveData.unlockedEndings.length + ' / 5';
  }

  function hasResumableRun() {
    var r = saveData.activeRun;
    if (!r) return false;
    return r.shiftIndex > 0 || r.collectedClues.length > 0 || r.suspicion > 0 || r.explicitSaved;
  }

  function updateTitleResumeUI() {
    if (!ui.btnResumeShift || !ui.btnStartShift) return;
    if (hasResumableRun()) {
      var sh = global.SwitchboardStory.SHIFTS[saveData.activeRun.shiftIndex] || global.SwitchboardStory.SHIFTS[0];
      ui.btnResumeShift.textContent = '继续值班 · ' + sh.title + '（' + sh.time + '）';
      ui.btnResumeShift.classList.remove('hidden');
      ui.btnStartShift.classList.remove('btn-primary');
      ui.btnStartShift.classList.add('btn-secondary');
      ui.btnStartShift.textContent = '重新开始 · 从 00:05 值班';
    } else {
      ui.btnResumeShift.classList.add('hidden');
      ui.btnStartShift.classList.remove('btn-secondary');
      ui.btnStartShift.classList.add('btn-primary');
      ui.btnStartShift.textContent = '戴上耳机 · 开始零点值班';
    }
  }

  // 缓存画布尺寸（配合 ResizeObserver 消除 60Hz 强制重排）
  var boardMetrics = { cw: 340, ch: 185, dirty: true };
  function measureBoard() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width >= 10 && rect.height >= 10) {
      boardMetrics.cw = rect.width;
      boardMetrics.ch = rect.height;
      boardMetrics.dirty = true;
    }
  }
  if (typeof global.ResizeObserver === 'function') {
    var ro = new global.ResizeObserver(measureBoard);
    ro.observe(canvas);
  }
  global.addEventListener('resize', measureBoard);

  var state = {
    mode: 'title', // title | ringing | connected | emergency | result
    paused: false,
    shiftIndex: 0,
    suspicion: 0,
    peakSuspicion: 0,
    suspicionFloor: 0,
    eavesdropping: false,
    line6Unlocked: false,
    collectedClues: [],
    routeHistory: [],
    routeMap: {},
    trust: { shen: 0, gu: 0, zhou: 0, lu: 0, afu: 0 },
    crossPatchCount: 0,
    spikesDodged: 0,
    onboardingDone: false,
    onboardingDismissed: false,
    sockets: [],
    selectedSource: null,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    dragX: 0,
    dragY: 0,
    hoverSocketId: null,
    activeCord: null,
    unplugDrag: null,
    unplugConfirmArmed: false,
    realTime: 0,
    ringReminderTimer: 0,
    eavesdropTickTimer: 0,
    // 实时流式窃听 + 1.5s 琥珀→赤红前摇 + 尖峰惩罚
    pendingSecret: null,
    interceptDone: false,
    interceptProgress: 0,
    interceptDuration: 4.5,
    spikePhase: 'none', // none | pre | active | done
    spikePreTimer: 0,
    spikeTimer: 0,
    spikePenaltyPaid: false,
    spikeDodgeCounted: false,
    streamMsgEl: null,
    streamTextEl: null,
    // 结局防双击穿透锁
    resultUnlockAt: 0,
    preShiftCheckpoint: null
  };

  var resultLockTimer = 0;
  var alertDeltaTimer = 0;
  var cluePulseTimer = 0;
  var hitFlashTimer = 0;

  function buildCheckpointFromState(shiftIdxOverride, explicitFlag) {
    return {
      shiftIndex: typeof shiftIdxOverride === 'number' ? shiftIdxOverride : state.shiftIndex,
      suspicion: Math.round(state.suspicion),
      peakSuspicion: Math.round(state.peakSuspicion),
      suspicionFloor: Math.round(state.suspicionFloor),
      line6Unlocked: !!state.line6Unlocked,
      collectedClues: state.collectedClues.slice(),
      routeHistory: state.routeHistory.slice(),
      routeMap: cloneRouteMap(state.routeMap),
      trust: cloneTrust(state.trust),
      crossPatchCount: state.crossPatchCount,
      spikesDodged: state.spikesDodged,
      onboardingDone: !!state.onboardingDone,
      explicitSaved: !!explicitFlag
    };
  }

  function saveShiftCheckpoint(explicitFlag) {
    if (state.mode === 'result' || state.mode === 'title') return;
    var maxShift = global.SwitchboardStory.SHIFTS.length - 1;
    var ckpt = null;
    if (state.mode === 'connected' && state.interceptDone && !global.SwitchboardStory.SHIFTS[state.shiftIndex].isFinale) {
      ckpt = buildCheckpointFromState(Math.min(state.shiftIndex + 1, maxShift), explicitFlag);
    } else if (state.mode === 'connected' && state.preShiftCheckpoint) {
      ckpt = sanitizeActiveRun(state.preShiftCheckpoint);
      if (ckpt && explicitFlag) ckpt.explicitSaved = true;
    } else {
      ckpt = buildCheckpointFromState(state.shiftIndex, explicitFlag);
    }
    if (ckpt) {
      saveData.activeRun = ckpt;
      persistSave();
      updateTitleResumeUI();
    }
  }

  function isModalOpen() {
    return state.paused ||
      !ui.screenPause.classList.contains('hidden') ||
      !ui.screenDossier.classList.contains('hidden') ||
      !ui.screenEndings.classList.contains('hidden');
  }

  function clearResultLockTimer() {
    if (resultLockTimer) {
      global.clearTimeout(resultLockTimer);
      resultLockTimer = 0;
    }
  }

  function setResultButtonsLocked(locked) {
    var btns = [ui.btnReplay, ui.btnResEndings, ui.btnResTitle];
    for (var i = 0; i < btns.length; i++) {
      if (!btns[i]) continue;
      btns[i].disabled = !!locked;
      btns[i].setAttribute('aria-disabled', locked ? 'true' : 'false');
      btns[i].classList.toggle('is-locked', !!locked);
    }
  }

  function setPaused(paused) {
    if (state.mode === 'title' || state.mode === 'result') {
      state.paused = false;
      ui.screenPause.classList.add('hidden');
      ui.btnPause.classList.remove('active');
      ui.btnPause.setAttribute('aria-pressed', 'false');
      global.SwitchboardAudio.setManualPaused(false);
      return;
    }
    state.paused = !!paused;
    ui.btnPause.classList.toggle('active', state.paused);
    ui.btnPause.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    if (state.paused) {
      state.dragging = false;
      state.unplugDrag = null;
      state.hoverSocketId = null;
      global.SwitchboardAudio.setManualPaused(true);
      saveShiftCheckpoint(true);
      var sh = global.SwitchboardStory.SHIFTS[state.shiftIndex] || global.SwitchboardStory.SHIFTS[0];
      ui.pauseSummary.textContent =
        '当前：' + sh.title + '（' + sh.time + '）｜警觉 ' + Math.round(state.suspicion) + '% ｜ 证词 ' +
        state.collectedClues.length + '/5。' + (storageOk ? '进度已自动保存，计时器与示波器已冻结。' : '计时器与示波器已冻结。');
      ui.screenPause.classList.remove('hidden');
    } else {
      ui.screenPause.classList.add('hidden');
      lastTime = performance.now();
      global.SwitchboardAudio.setManualPaused(false);
      if (state.mode === 'connected' && state.eavesdropping && state.pendingSecret) {
        global.SwitchboardAudio.setEavesdropStatic(true, state.spikePhase === 'active');
      }
      startLoop();
    }
  }

  function resetRun() {
    setPaused(false);
    clearResultLockTimer();
    state.mode = 'ringing';
    state.shiftIndex = 0;
    state.suspicion = 0;
    state.peakSuspicion = 0;
    state.suspicionFloor = 0;
    state.eavesdropping = false;
    state.line6Unlocked = false;
    state.collectedClues = [];
    state.routeHistory = [];
    state.routeMap = {};
    state.trust = { shen: 0, gu: 0, zhou: 0, lu: 0, afu: 0 };
    state.crossPatchCount = 0;
    state.spikesDodged = 0;
    state.onboardingDone = false;
    state.onboardingDismissed = false;
    state.selectedSource = null;
    state.dragging = false;
    state.dragMoved = false;
    state.hoverSocketId = null;
    state.activeCord = null;
    state.unplugDrag = null;
    state.unplugConfirmArmed = false;
    state.preShiftCheckpoint = null;
    if (ui.boardWrap) ui.boardWrap.classList.remove('emergency-locked');
    clearInterceptState();
    updateEavesdropUI();
    boardMetrics.dirty = true;
    startShift(0);
  }

  function resumeSavedRun() {
    var ckpt = sanitizeActiveRun(saveData.activeRun);
    if (!ckpt) {
      resetRun();
      return;
    }
    setPaused(false);
    clearResultLockTimer();
    state.mode = 'ringing';
    state.shiftIndex = ckpt.shiftIndex;
    state.suspicion = ckpt.suspicion;
    state.peakSuspicion = ckpt.peakSuspicion;
    state.suspicionFloor = ckpt.suspicionFloor;
    state.line6Unlocked = ckpt.line6Unlocked;
    state.collectedClues = ckpt.collectedClues.slice();
    state.routeHistory = ckpt.routeHistory.slice();
    state.routeMap = cloneRouteMap(ckpt.routeMap);
    state.trust = cloneTrust(ckpt.trust);
    state.crossPatchCount = ckpt.crossPatchCount;
    state.spikesDodged = ckpt.spikesDodged;
    state.onboardingDone = ckpt.onboardingDone || ckpt.shiftIndex > 0;
    state.onboardingDismissed = false;
    state.selectedSource = null;
    state.dragging = false;
    state.dragMoved = false;
    state.hoverSocketId = null;
    state.activeCord = null;
    state.unplugDrag = null;
    state.unplugConfirmArmed = false;
    state.eavesdropping = false;
    if (ui.boardWrap) ui.boardWrap.classList.remove('emergency-locked');
    clearInterceptState();
    updateEavesdropUI();
    boardMetrics.dirty = true;
    startShift(ckpt.shiftIndex);
  }

  function clearInterceptState() {
    state.pendingSecret = null;
    state.interceptDone = false;
    state.interceptProgress = 0;
    state.spikePhase = 'none';
    state.spikePreTimer = 0;
    state.spikeTimer = 0;
    state.spikePenaltyPaid = false;
    state.spikeDodgeCounted = false;
    state.eavesdropTickTimer = 0;
    state.streamMsgEl = null;
    state.streamTextEl = null;
    ui.interceptBar.classList.add('hidden');
    ui.interceptBar.classList.remove('spike', 'pre-warn');
    ui.btnEavesdrop.classList.remove('spike', 'pre-warn', 'need-listen', 'done');
    ui.callerStrip.classList.remove('spike', 'pre-warn');
    if (scopeCanvas) scopeCanvas.classList.remove('spike', 'pre-warn');
    global.SwitchboardAudio.setEavesdropStatic(false, false);
  }

  function getLineDef(id) {
    var list = global.SwitchboardStory.LINES;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function getDynamicLineBio(lineDef) {
    if (!lineDef) return '';
    if (lineDef.id === 4 && state.collectedClues.indexOf('forged_manifest') !== -1) {
      return '古董商，已查实伪造“安神药材”舱单企图三点偷运星盘';
    }
    if (lineDef.id === 6 && state.line6Unlocked) {
      return state.collectedClues.indexOf('zhou_complicit') !== -1
        ? '已破译激活！巡捕房副官赵铭暗控的海关专线'
        : '已破译激活！发自海澄海关的神秘零号专线';
    }
    return lineDef.baseBio;
  }

  function pickContextualIntro(sh) {
    if (sh.introByHistory) {
      var bestShift = -1;
      var bestText = null;
      for (var key in sh.introByHistory) {
        if (Object.prototype.hasOwnProperty.call(sh.introByHistory, key)) {
          var parts = key.split(':');
          var sId = parseInt(parts[0], 10);
          var tId = parseInt(parts[1], 10);
          if (state.routeMap[sId] === tId && sId > bestShift) {
            bestShift = sId;
            bestText = sh.introByHistory[key];
          }
        }
      }
      if (bestText) return bestText;
    }
    return sh.intro;
  }

  function updateOnboardingGuide() {
    if (!ui.onboardingGuide) return;
    var show = state.shiftIndex === 0 && !state.onboardingDone && !state.onboardingDismissed &&
      (state.mode === 'ringing' || state.mode === 'connected');
    ui.onboardingGuide.classList.toggle('hidden', !show);
    if (!show) return;

    var connected = state.mode === 'connected';
    var listeningOrWarn = connected && (state.eavesdropping || state.spikePhase === 'pre' || state.spikePhase === 'active');

    ui.guideStep1.className = 'guide-step' + (connected ? ' done' : ' active');
    ui.guideStep2.className = 'guide-step' + (listeningOrWarn ? ' done' : (connected ? ' active' : ''));
    ui.guideStep3.className = 'guide-step' + (listeningOrWarn ? ' active' : '');
  }

  function showAlertDelta(delta) {
    if (!ui.hudAlertDelta || !delta) return;
    var rounded = Math.round(delta);
    if (rounded === 0) return;
    ui.hudAlertDelta.textContent = (rounded > 0 ? '+' : '') + rounded + '%';
    ui.hudAlertDelta.className = 'alert-delta ' + (rounded > 0 ? 'up' : 'down');
    if (alertDeltaTimer) global.clearTimeout(alertDeltaTimer);
    alertDeltaTimer = global.setTimeout(function () {
      ui.hudAlertDelta.classList.add('hidden');
      alertDeltaTimer = 0;
    }, 1700);
  }

  function flashClueCounter() {
    if (!ui.clueCounter) return;
    ui.clueCounter.classList.add('pulse');
    if (cluePulseTimer) global.clearTimeout(cluePulseTimer);
    cluePulseTimer = global.setTimeout(function () {
      ui.clueCounter.classList.remove('pulse');
      cluePulseTimer = 0;
    }, 900);
  }

  function flashTranscriptHit() {
    if (!ui.transcriptPanel) return;
    ui.transcriptPanel.classList.remove('hit-flash');
    void ui.transcriptPanel.offsetWidth;
    ui.transcriptPanel.classList.add('hit-flash');
    if (hitFlashTimer) global.clearTimeout(hitFlashTimer);
    hitFlashTimer = global.setTimeout(function () {
      ui.transcriptPanel.classList.remove('hit-flash');
      hitFlashTimer = 0;
    }, 520);
  }

  function startShift(idx) {
    state.shiftIndex = idx;
    if (idx > 0) state.onboardingDone = true;
    state.mode = 'ringing';
    state.activeCord = null;
    state.unplugDrag = null;
    state.selectedSource = null;
    state.dragging = false;
    state.dragMoved = false;
    state.hoverSocketId = null;
    state.unplugConfirmArmed = false;
    state.eavesdropping = false;
    state.ringReminderTimer = 0;
    if (ui.boardWrap) ui.boardWrap.classList.remove('emergency-locked');
    clearInterceptState();
    updateEavesdropUI();

    var sh = global.SwitchboardStory.SHIFTS[idx];
    if (sh.isFinale) state.line6Unlocked = true;
    boardMetrics.dirty = true;

    // 每次进入新班次记录干净的班次边界存档点
    state.preShiftCheckpoint = buildCheckpointFromState(idx, idx > 0);
    saveShiftCheckpoint(idx > 0);

    var callerLine = getLineDef(sh.caller);
    var reqLine = getLineDef(sh.requested);
    ui.hudTime.textContent = sh.time;
    ui.callShift.textContent = sh.title + ' · ' + sh.time;
    ui.callBadge.textContent = '振铃来电：' + callerLine.code + ' 号呼入';
    ui.callBadge.classList.add('ringing');

    ui.callerEmblem.textContent = callerLine.code;
    ui.callerName.textContent = callerLine.name + ' · ' + callerLine.role;
    ui.callerStatus.textContent = sh.isFinale
      ? '指令转接 ' + reqLine.code + ' ' + reqLine.name + '（终局定结局）'
      : '请求转接 ' + reqLine.code + ' ' + reqLine.name + '（可自由错线）';
    ui.callerStatus.classList.remove('spike');

    ui.transcriptBody.innerHTML = '';
    appendLine(callerLine.code + ' ' + callerLine.name + ' · ' + callerLine.role, pickContextualIntro(sh), false, null);
    var hintP = document.createElement('p');
    hintP.className = 'system-note';
    hintP.textContent = sh.hint;
    ui.transcriptBody.appendChild(hintP);

    var brief = document.createElement('div');
    brief.className = 'dossier-mini-brief';
    var bio = getDynamicLineBio(callerLine);
    brief.innerHTML = '<strong>值班简报 · ' + callerLine.code + ' 号来电</strong><br>' +
      callerLine.role + '：' + bio + '。<br>' +
      '<strong>当前进度</strong>：已收录证词 ' + state.collectedClues.length + '/5 条 · 警觉 ' +
      Math.round(state.suspicion) + '% · 06 号暗线' + (state.line6Unlocked ? '已激活' : '未破译');
    ui.transcriptBody.appendChild(brief);

    ui.actionBar.innerHTML = '';
    ui.boardHint.textContent = sh.isFinale
      ? '【终局】从发光的 06 号孔拖线（或依次点击两孔）决定今夜命运'
      : '从发光的 ' + callerLine.code + ' 号孔拖线（或依次点击两孔）完成转接';

    updateOnboardingGuide();
    global.SwitchboardAudio.playRing();
    syncHud();
  }

  function appendLine(speaker, text, isSecret, clueId, isAlert) {
    var div = document.createElement('div');
    div.className = 'line-msg' + (isSecret ? ' secret' : '') + (isAlert ? ' alert' : '');
    var sp = document.createElement('span');
    sp.className = 'line-speaker';
    sp.textContent = speaker;
    div.appendChild(sp);

    var body = document.createElement('span');
    body.textContent = text;
    div.appendChild(body);

    if (clueId && global.SwitchboardStory.CLUES[clueId]) {
      appendClueChipToEl(div, clueId);
    }

    ui.transcriptBody.appendChild(div);
    ui.transcriptBody.scrollTop = ui.transcriptBody.scrollHeight;
    return { wrap: div, textNode: body };
  }

  function appendClueChipToEl(div, clueId) {
    var clueObj = global.SwitchboardStory.CLUES[clueId];
    if (!clueObj) return;
    var already = state.collectedClues.indexOf(clueId) !== -1;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clue-chip-btn' + (already ? ' collected' : '');
    btn.setAttribute('data-clue', clueId);
    btn.textContent = already ? '✓ 已自动归档：' + clueObj.title : '★ 点击摘录：' + clueObj.title;
    div.appendChild(document.createElement('br'));
    div.appendChild(btn);
  }

  function collectClue(clueId, btnEl) {
    if (!clueId || !global.SwitchboardStory.CLUES[clueId]) return false;
    var added = false;
    if (state.collectedClues.indexOf(clueId) === -1) {
      state.collectedClues.push(clueId);
      added = true;
      global.SwitchboardAudio.playClueStamp();
      flashClueCounter();
    }
    if (btnEl) {
      btnEl.classList.add('collected');
      btnEl.textContent = '✓ 已归档卷宗：' + global.SwitchboardStory.CLUES[clueId].title;
    }
    syncHud();
    return added;
  }

  function connectLines(fromId, toId) {
    if (state.mode !== 'ringing' || state.paused) return;
    var sh = global.SwitchboardStory.SHIFTS[state.shiftIndex];
    if (fromId === toId) return;

    var targetId = null;
    if (fromId === sh.caller) targetId = toId;
    else if (toId === sh.caller) targetId = fromId;
    else {
      state.selectedSource = null;
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '请先连接正在振铃的 0' + sh.caller + ' 号来电插孔！';
      return;
    }

    if (targetId === 6 && !state.line6Unlocked) {
      state.selectedSource = null;
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '06 号海关密线尚未破译解锁！';
      return;
    }

    global.SwitchboardAudio.playPlugSnap(1.0);
    state.activeCord = { fromId: sh.caller, toId: targetId, sagOffset: 34, sagVel: 135 };
    state.selectedSource = null;
    state.hoverSocketId = null;
    state.unplugDrag = null;
    state.unplugConfirmArmed = false;
    state.mode = 'connected';
    state.routeHistory.push({ shift: sh.id, from: sh.caller, to: targetId });
    state.routeMap[sh.id] = targetId;

    var isRequested = (targetId === sh.requested) ||
      (Array.isArray(sh.requestedAlts) && sh.requestedAlts.indexOf(targetId) !== -1);
    if (!isRequested) state.crossPatchCount += 1;

    ui.callBadge.classList.remove('ringing');

    if (sh.unlockLine6OnConnect && !state.line6Unlocked) {
      state.line6Unlocked = true;
      boardMetrics.dirty = true;
      global.SwitchboardAudio.playClueStamp();
    }

    if (sh.isFinale) {
      resolveFinale(targetId);
      return;
    }

    var route = sh.routes[targetId] || sh.fallbackRoute;
    var callerLine = getLineDef(sh.caller);
    var targetLine = getLineDef(targetId);
    ui.callBadge.textContent = route.badge;
    ui.callerEmblem.textContent = '互通';
    ui.callerName.textContent = callerLine.code + ' ' + callerLine.name + ' ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerStatus.textContent = '通话已接通 · 拨动监听窃听密谈';

    if (route.suspicionDelta) {
      state.suspicionFloor = Math.min(48, state.suspicionFloor + Math.round(route.suspicionDelta * 0.4));
      addSuspicion(route.suspicionDelta, true);
    }
    if (state.mode === 'emergency' || state.mode === 'result') return;

    if (route.trustDelta) {
      for (var k in route.trustDelta) {
        if (Object.prototype.hasOwnProperty.call(route.trustDelta, k)) {
          state.trust[k] = (state.trust[k] || 0) + route.trustDelta[k];
        }
      }
    }

    ui.transcriptBody.innerHTML = '';
    var first = route.lines[0];
    if (first) {
      // 若首句自带证词（如第四班破译 06 号线【证词四】），先归档 +1 再附带可见归档标签，杜绝 3/5->5/5 跳变
      if (first.clue) collectClue(first.clue, null);
      appendLine(first.speaker, first.text, false, first.clue || null);
    }

    if (route.lines.length > 1) {
      state.pendingSecret = route.lines[1];
      state.interceptDone = false;
      state.interceptProgress = 0;
      state.interceptDuration = state.shiftIndex >= 2 ? 4.8 : 4.4;
      state.spikePhase = 'none';
      state.spikePreTimer = 0;
      state.spikeTimer = 0;
      state.spikePenaltyPaid = false;
      state.spikeDodgeCounted = false;
      ui.interceptBar.classList.remove('hidden', 'spike', 'pre-warn');
      ui.interceptStatus.textContent = '检测到加密低语 · 请拨动「监听拨钮」窃听';
      ui.interceptPct.textContent = '0%';
      ui.interceptFill.style.width = '0%';
    } else {
      clearInterceptState();
      state.interceptDone = true;
    }

    updateEavesdropUI();
    updateOnboardingGuide();
    renderPostConnectActions(route.note);
    syncHud();
  }

  function advanceToNextShift() {
    if (state.mode !== 'connected' || state.paused) return;
    if (global.SwitchboardStory.SHIFTS[state.shiftIndex].isFinale) return;
    global.SwitchboardAudio.playPlugSnap(0.8);
    clearInterceptState();
    state.eavesdropping = false;
    state.unplugDrag = null;
    state.unplugConfirmArmed = false;
    if (state.shiftIndex === 0) state.onboardingDone = true;
    updateEavesdropUI();
    if (state.shiftIndex + 1 < global.SwitchboardStory.SHIFTS.length) {
      startShift(state.shiftIndex + 1);
    }
  }

  function renderPostConnectActions(note) {
    ui.actionBar.innerHTML = '';
    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    if (state.pendingSecret) {
      nextBtn.className = 'choice-btn subtle';
      nextBtn.textContent = '跳过密谈 · 直接拔线';
    } else {
      nextBtn.className = 'choice-btn primary';
      nextBtn.textContent = '拔线归位 · 接下一班来电';
    }
    nextBtn.addEventListener('click', advanceToNextShift);
    ui.actionBar.appendChild(nextBtn);
    ui.boardHint.textContent = note || '拨钮截获密谈（遇 1.5s 尖峰预警立刻切离避险），截完后拖出插头或点按钮拔线';
  }

  // 警觉触顶 100% 专属惊悚拉闸演出！
  function enterBreakerEmergency() {
    state.mode = 'emergency';
    state.eavesdropping = false;
    state.unplugDrag = null;
    state.dragging = false;
    clearInterceptState();
    updateEavesdropUI();
    updateOnboardingGuide();
    if (ui.boardWrap) ui.boardWrap.classList.add('emergency-locked');
    global.SwitchboardAudio.playWarning();

    ui.callBadge.textContent = '⚡ 警觉 100% · 暗桩破门';
    ui.callBadge.classList.add('ringing');
    ui.callerEmblem.textContent = '危';
    ui.callerName.textContent = '二楼总机房 · 紧急避险';
    ui.callerStatus.textContent = '门外传来急促砸门声与拉栓声！';
    ui.callerStatus.classList.add('spike');

    appendLine('系统紧急警报', '「咔嚓——」警觉值触顶 100%！走廊传来沉重皮靴声与砸门巨响，幕后暗桩察觉了总机房的监听回声，正逼近二楼！你必须立刻拉断总电闸，携卷宗趁黑脱身！', false, null, true);
    ui.actionBar.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn danger-cta';
    btn.textContent = '⚡ 猛拉二楼总电闸 · 携卷宗逃离！';
    var triggered = false;
    btn.addEventListener('click', function () {
      if (triggered || state.mode === 'result') return;
      triggered = true;
      btn.disabled = true;
      global.SwitchboardAudio.playBreakerPull();
      triggerEnding('breaker_escape');
    });
    ui.actionBar.appendChild(btn);
    ui.boardHint.textContent = '总机已警报锁死！立刻点击上方红色按钮拉断总电闸脱身';
  }

  function addSuspicion(delta, showBadge) {
    var prev = state.suspicion;
    state.suspicion = Math.max(state.suspicionFloor, Math.min(100, state.suspicion + delta));
    if (state.suspicion > state.peakSuspicion) state.peakSuspicion = Math.round(state.suspicion);
    if (showBadge && Math.round(state.suspicion - prev) !== 0) {
      showAlertDelta(state.suspicion - prev);
    }
    syncHud();
    if (state.suspicion >= 100 && state.mode !== 'result' && state.mode !== 'emergency') {
      enterBreakerEmergency();
    }
  }

  function toggleEavesdrop() {
    if (state.mode !== 'connected' || state.paused) return;
    if (state.interceptDone && !state.pendingSecret) return;
    global.SwitchboardAudio.ensure();
    state.eavesdropping = !state.eavesdropping;
    global.SwitchboardAudio.playSwitchToggle(state.eavesdropping);
    updateEavesdropUI();
    updateOnboardingGuide();

    if (state.eavesdropping && state.pendingSecret) {
      if (!state.streamMsgEl) {
        var nodes = appendLine(state.pendingSecret.speaker + '（窃听流式截获）', '', true, null);
        state.streamMsgEl = nodes.wrap;
        state.streamTextEl = nodes.textNode;
      }
      global.SwitchboardAudio.setEavesdropStatic(true, state.spikePhase === 'active');
    } else {
      global.SwitchboardAudio.setEavesdropStatic(false, false);
      if ((state.spikePhase === 'pre' || state.spikePhase === 'active') && !state.spikePenaltyPaid && !state.spikeDodgeCounted) {
        state.spikeDodgeCounted = true;
        state.spikesDodged += 1;
        var beforeCool = state.suspicion;
        state.suspicion = Math.max(state.suspicionFloor, state.suspicion - SPIKE_DODGE_COOL);
        if (Math.round(state.suspicion - beforeCool) < 0) {
          showAlertDelta(state.suspicion - beforeCool);
        }
        syncHud();
        ui.callerStatus.textContent = '✓ 完美切离避峰！警觉 -' + SPIKE_DODGE_COOL + '% · 等待尖峰过境';
        ui.callerStatus.classList.remove('spike');
        ui.interceptStatus.textContent = '✓ 已切离避峰（警觉 -' + SPIKE_DODGE_COOL + '%）· 等红峰过境后继续窃听';
        ui.btnEavesdrop.classList.remove('spike', 'pre-warn');
      }
    }
  }

  function updateEavesdropUI() {
    var sh = global.SwitchboardStory.SHIFTS[state.shiftIndex];
    var isFinaleConnected = !!(sh && sh.isFinale && state.mode === 'connected');
    var canUse = state.mode === 'connected' && !state.interceptDone && !isFinaleConnected;
    ui.btnEavesdrop.classList.toggle('disabled', !canUse);
    ui.btnEavesdrop.classList.toggle('on', state.eavesdropping && canUse);
    ui.btnEavesdrop.classList.toggle('need-listen', canUse && !state.eavesdropping && state.spikePhase !== 'active' && state.spikePhase !== 'pre');
    ui.btnEavesdrop.classList.toggle('done', state.mode === 'connected' && state.interceptDone && !isFinaleConnected);
    ui.btnEavesdrop.setAttribute('aria-pressed', state.eavesdropping ? 'true' : 'false');

    if (state.mode === 'emergency') {
      ui.eavesdropLabel.textContent = '总机警报锁死';
    } else if (state.mode === 'ringing') {
      ui.eavesdropLabel.textContent = '接通后启用监听';
    } else if (isFinaleConnected) {
      ui.eavesdropLabel.textContent = '终局专线已锁定';
    } else if (state.interceptDone) {
      ui.eavesdropLabel.textContent = '✓ 密谈已截获';
    } else if (state.eavesdropping) {
      if (state.spikePhase === 'pre' || state.spikePhase === 'active') {
        ui.eavesdropLabel.textContent = '⚡ 立刻切离监听！';
      } else {
        ui.eavesdropLabel.textContent = '监听拨钮：开（窃听中）';
      }
    } else if (state.spikePhase === 'active') {
      ui.eavesdropLabel.textContent = '尖峰过境（保持关闭）';
    } else if (state.spikePhase === 'pre') {
      ui.eavesdropLabel.textContent = '尖峰预警（保持关闭）';
    } else {
      ui.eavesdropLabel.textContent = '监听拨钮：关（点击窃听）';
    }
  }

  // 带 1.5s 清晰琥珀→赤红前摇的公平窃听博弈 + 真实警觉惩罚 + 100% 自动收口归档！
  function stepEavesdrop(dt) {
    if (state.mode !== 'connected' || isModalOpen()) {
      global.SwitchboardAudio.setEavesdropStatic(false, false);
      return;
    }

    // 1. 1.5s 清晰琥珀→赤红尖峰预警倒计时 -> 转入 1.15s 红灯尖峰
    if (state.spikePhase === 'pre') {
      state.spikePreTimer -= dt;
      var rem = Math.max(0.1, state.spikePreTimer).toFixed(1);
      if (state.eavesdropping) {
        ui.interceptStatus.textContent = '⚠ 监听尖峰！立刻拔线/切离（' + rem + 's）';
        ui.callerStatus.textContent = '⚠ 监听尖峰！立刻拔线/切离（' + rem + 's）';
        ui.callerStatus.classList.add('spike');
      } else {
        ui.interceptStatus.textContent = '✓ 已切离预警 · 尖峰将在 ' + rem + 's 后过境';
        ui.callerStatus.textContent = '尖峰预警中 · 保持关闭即可安全避峰';
        ui.callerStatus.classList.remove('spike');
      }

      if (state.spikePreTimer <= 0) {
        state.spikePhase = 'active';
        state.spikeTimer = SPIKE_ACTIVE_DURATION;
        ui.interceptBar.classList.remove('pre-warn');
        ui.interceptBar.classList.add('spike');
        ui.callerStrip.classList.remove('pre-warn');
        ui.callerStrip.classList.add('spike');
        if (scopeCanvas) {
          scopeCanvas.classList.remove('pre-warn');
          scopeCanvas.classList.add('spike');
        }
        ui.btnEavesdrop.classList.remove('pre-warn');
        if (state.eavesdropping) {
          ui.btnEavesdrop.classList.add('spike');
          ui.interceptStatus.textContent = '⚡ 监听尖峰！立刻拔线/切离！';
          ui.callerStatus.textContent = '⚡ 监听尖峰！立刻拔线/切离！';
          ui.callerStatus.classList.add('spike');
          global.SwitchboardAudio.playSpikeAlert();
        } else {
          ui.btnEavesdrop.classList.remove('spike');
          ui.interceptStatus.textContent = '✓ 尖峰过境中 · 保持关闭安全避峰';
          ui.callerStatus.textContent = '杂音尖峰过境中 · 请保持监听关闭';
          ui.callerStatus.classList.remove('spike');
        }
        updateEavesdropUI();
      }
    } else if (state.spikePhase === 'active') {
      state.spikeTimer -= dt;
      if (state.spikeTimer <= 0) {
        state.spikePhase = 'done';
        ui.interceptBar.classList.remove('spike', 'pre-warn');
        ui.btnEavesdrop.classList.remove('spike', 'pre-warn');
        ui.callerStrip.classList.remove('spike', 'pre-warn');
        if (scopeCanvas) scopeCanvas.classList.remove('spike', 'pre-warn');
        ui.callerStatus.classList.remove('spike');
        ui.callerStatus.textContent = '线路回稳 · 可安全继续窃听';
        if (state.pendingSecret) {
          ui.interceptStatus.textContent = state.eavesdropping ? '正在流式监听密谈……' : '线路回稳 · 请再次打开「监听拨钮」续听';
        }
        updateEavesdropUI();
      }
    }

    // 2. 窃听完成前推进截获与真实警觉增长
    if (state.eavesdropping && state.pendingSecret) {
      global.SwitchboardAudio.setEavesdropStatic(true, state.spikePhase === 'active');

      state.eavesdropTickTimer += dt;
      if (state.eavesdropTickTimer >= 1.15) {
        state.eavesdropTickTimer = 0;
        addSuspicion(state.spikePhase === 'active' ? 4 : 2, false);
        if (state.mode !== 'connected') return;
      }

      if (!state.streamMsgEl) {
        var nodes = appendLine(state.pendingSecret.speaker + '（窃听流式截获）', '', true, null);
        state.streamMsgEl = nodes.wrap;
        state.streamTextEl = nodes.textNode;
      }

      // 38% 进度触发清晰 1.5s 示波器琥珀→赤红预警
      if (state.spikePhase === 'none' && state.interceptProgress >= 0.38) {
        state.spikePhase = 'pre';
        state.spikePreTimer = SPIKE_PRE_DURATION;
        ui.interceptBar.classList.add('pre-warn');
        ui.btnEavesdrop.classList.add('pre-warn');
        ui.callerStrip.classList.add('pre-warn');
        if (scopeCanvas) scopeCanvas.classList.add('pre-warn');
        ui.interceptStatus.textContent = '⚠ 监听尖峰！立刻拔线/切离（' + SPIKE_PRE_DURATION.toFixed(1) + 's）';
        ui.callerStatus.textContent = '⚠ 监听尖峰！立刻拔线/切离！';
        ui.callerStatus.classList.add('spike');
        global.SwitchboardAudio.playSpikePreWarn();
        updateEavesdropUI();
        updateOnboardingGuide();
      }

      // 若玩家无视 1.5s 预警仍未切离，进入 active 0.15s 后触发真实可感惩罚！
      if (state.spikePhase === 'active' && !state.spikePenaltyPaid && state.spikeTimer < SPIKE_ACTIVE_DURATION - 0.15) {
        state.spikePenaltyPaid = true;
        state.suspicionFloor = Math.min(92, state.suspicionFloor + SPIKE_FLOOR_BOOST);
        state.interceptProgress = Math.max(0.12, state.interceptProgress - SPIKE_PROGRESS_KNOCKBACK);
        flashTranscriptHit();
        global.SwitchboardAudio.playSpikeAlert();
        global.SwitchboardAudio.playWarning();
        addSuspicion(SPIKE_PENALTY_AMOUNT, true);
        if (state.mode !== 'connected') return;
        ui.interceptStatus.textContent = '⚡ 尖峰命中！警觉 +' + SPIKE_PENALTY_AMOUNT + '%（信号干扰回退 -10%）';
        ui.callerStatus.textContent = '⚡ 尖峰命中！警觉 +' + SPIKE_PENALTY_AMOUNT + '% · 立刻切离监听！';
        ui.callerStatus.classList.add('spike');
      }

      // 预警阶段降低截获增速，保证通话绝不会在 1.5s 反应窗口内提前结束
      var speedScale = state.spikePhase === 'pre' ? 0.35 : (state.spikePhase === 'active' ? 0.25 : 1.0);
      state.interceptProgress = Math.min(1, state.interceptProgress + (dt * speedScale) / state.interceptDuration);
      var fullText = state.pendingSecret.text;
      var chars = Math.max(1, Math.floor(fullText.length * state.interceptProgress));
      state.streamTextEl.textContent = fullText.slice(0, chars) + (state.interceptProgress < 1 ? '▌' : '');
      ui.transcriptBody.scrollTop = ui.transcriptBody.scrollHeight;

      var pct = Math.round(state.interceptProgress * 100);
      ui.interceptPct.textContent = pct + '%';
      ui.interceptFill.style.width = pct + '%';
      if (state.spikePhase === 'none' || state.spikePhase === 'done') {
        ui.interceptStatus.textContent = '正在流式监听密谈……';
      }

      // 100% 完成：自动归档该句证词（严格 +1）+ 关闭静噪 + 清除首班引导 + 自动存档
      if (state.interceptProgress >= 1) {
        var sec = state.pendingSecret;
        state.pendingSecret = null;
        state.interceptDone = true;
        state.eavesdropping = false;
        state.spikePhase = 'done';
        state.spikeTimer = 0;
        if (state.shiftIndex === 0) state.onboardingDone = true;
        ui.interceptBar.classList.remove('spike', 'pre-warn');
        ui.btnEavesdrop.classList.remove('spike', 'pre-warn');
        ui.callerStrip.classList.remove('spike', 'pre-warn');
        if (scopeCanvas) scopeCanvas.classList.remove('spike', 'pre-warn');
        ui.callerStatus.classList.remove('spike');
        ui.interceptStatus.textContent = '✓ 密谈截获完毕，证词已自动归档！';
        ui.callerStatus.textContent = '截获完成 · 请拔线接下一班来电';
        state.streamTextEl.textContent = sec.text;

        if (sec.clue) {
          collectClue(sec.clue, null);
          appendClueChipToEl(state.streamMsgEl, sec.clue);
          ui.transcriptBody.scrollTop = ui.transcriptBody.scrollHeight;
        }

        global.SwitchboardAudio.setEavesdropStatic(false, false);
        updateEavesdropUI();
        updateOnboardingGuide();
        renderPostConnectActions('证词已安全入档！点击下方按钮、点击插孔或拖出插头拔线进入下一班。');
        saveShiftCheckpoint(true);
      }
    } else {
      global.SwitchboardAudio.setEavesdropStatic(false, false);
      if (state.suspicion > state.suspicionFloor) {
        state.suspicion = Math.max(state.suspicionFloor, state.suspicion - dt * 1.8);
        syncHud();
      }
    }
  }

  function resolveFinale(targetId) {
    clearInterceptState();
    state.interceptDone = true;
    state.unplugDrag = null;
    updateEavesdropUI();
    ui.transcriptBody.innerHTML = '';
    ui.actionBar.innerHTML = '';
    var clueCount = state.collectedClues.length;
    var allyTrust = (state.trust.shen || 0) + (state.trust.gu || 0) + (state.trust.afu || 0);
    var targetLine = getLineDef(targetId);
    ui.callBadge.textContent = '终局直连：06 海关密线 ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerEmblem.textContent = '终局';
    ui.callerName.textContent = '06 海关密线 ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerStatus.textContent = '02:50 终局判定已锁定 · 请查阅次日晨报';
    ui.boardHint.textContent = '02:50 终局专线已锁定 · 点击上方按钮翻开次日《海澄晨报》';

    if (targetId === 3) {
      if (clueCount >= 3 || (clueCount >= 2 && (state.trust.zhou || 0) >= 3) || ((state.trust.zhou || 0) >= 4 && state.routeMap[3] === 3)) {
        appendLine('周督察（巡捕房）', '赵铭！我早凭林晚送来的线索与暗码守在线这头——你竟敢借 06 号密线放行陆怀安！全员出动，封锁六号码头！', true, null);
        showFinaleContinue('true_dawn');
      } else {
        appendLine('周督察（巡捕房）', '什么？谁把 06 号密线转到这儿的？手里实证不足，赵铭反咬是沈馆长设局，我只能先扣押博物院的人……', false, null, true);
        showFinaleContinue('wrong_accuse');
      }
    } else if (targetId === 1) {
      if (allyTrust >= 1 || clueCount >= 2) {
        appendLine('顾曼卿（和平饭店）', '（慵懒唱腔拖住赵铭）哟，赵副官急什么呢？——林晚妹妹，多亏你把密线切进我化妆间，我拖住了他三分钟，阿福和沈馆长已经把真星盘送上雾港小舟啦！', true, null);
        showFinaleContinue('mist_ferry');
      } else {
        appendLine('顾曼卿（和平饭店）', '06 号专线？我还没来得及和沈馆长对上暗号，电话那头就起疑挂断了……六号码头的汽笛已经拉响了！', false, null, true);
        showFinaleContinue('wrong_accuse');
      }
    } else if (targetId === 2 || targetId === 5) {
      if (allyTrust >= 1 || clueCount >= 2) {
        var spk = targetId === 2 ? '沈知行（博物院）' : '小阿福（码头电报）';
        appendLine(spk, '林晚！你把 06 号密线的发船暗号直切给了我们！趁巡捕房和陆怀安在主码头对撞，我们已经划起舢板护送真星盘驶入外海浓雾！', true, null);
        showFinaleContinue('mist_ferry');
      } else {
        appendLine('沈知行 & 小阿福', '怎么突然切进来一条陌生暗线？我们彼此还没对上信任暗号，耽搁了潮水窗口，陆怀安的人已经先一步封了码头……', false, null, true);
        showFinaleContinue('wrong_accuse');
      }
    } else if (targetId === 4) {
      appendLine('陆怀安（仁和古玩）', '（轻笑）还是海澄局的接线姑娘识时务。三点整，六号码头鸣笛起锚。', false, null);
      showFinaleContinue('silent_pact');
    } else {
      showFinaleContinue('wrong_accuse');
    }
  }

  function showFinaleContinue(endingId) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-open-newspaper';
    btn.className = 'choice-btn primary';
    btn.textContent = '翻开次日《海澄晨报》· 查看结局';
    var clicked = false;
    btn.addEventListener('click', function () {
      if (clicked || state.mode === 'result') return;
      clicked = true;
      btn.disabled = true;
      triggerEnding(endingId);
    });
    ui.actionBar.appendChild(btn);
  }

  function buildDutyReview() {
    var style;
    if (state.peakSuspicion >= 100) {
      style = '险中脱身破局者';
    } else if (state.crossPatchCount >= 3) {
      style = '大胆错线破局者';
    } else if (state.crossPatchCount === 0 && state.collectedClues.length <= 1) {
      style = '严守规程缄默派';
    } else if (state.crossPatchCount === 0) {
      style = '审慎监听守序派';
    } else {
      style = '沉着暗线布局者';
    }
    var allyTrust = (state.trust.shen || 0) + (state.trust.gu || 0) + (state.trust.afu || 0);
    var camp = (state.trust.zhou || 0) >= 3
      ? '巡捕房倚重线人'
      : (allyTrust >= 3 ? '孤岛盟友核心枢纽' : '暗夜独行接线手');
    return '【林晚值班评述】风格：' + style + ' · ' + camp + '（错线 ' + state.crossPatchCount + ' 次 · 避开尖峰 ' + state.spikesDodged + ' 次）' +
      '｜证词 ' + state.collectedClues.length + '/5 · 警觉峰值 ' + Math.round(state.peakSuspicion) + '% · 结局图鉴 ' + saveData.unlockedEndings.length + '/5';
  }

  function triggerEnding(endingId) {
    setPaused(false);
    state.mode = 'result';
    state.eavesdropping = false;
    state.dragging = false;
    state.unplugDrag = null;
    clearInterceptState();
    updateEavesdropUI();
    unlockEnding(endingId);

    // 结局达成后清空进行中班次断点，保留已解锁图鉴
    saveData.activeRun = null;
    persistSave();
    updateTitleResumeUI();

    var end = global.SwitchboardStory.ENDINGS[endingId];
    ui.resEndingTag.textContent = end.tag;
    ui.resHeadline.textContent = end.title;
    ui.resStory.textContent = end.newspaper;
    ui.resMeta.textContent = buildDutyReview();

    // 严格 700ms 结局输入锁：期间禁用全部结局操作按钮，彻底杜绝双击穿透跳过结局！
    clearResultLockTimer();
    state.resultUnlockAt = performance.now() + ENDING_LOCK_MS;
    setResultButtonsLocked(true);
    ui.screenResult.classList.remove('hidden');

    resultLockTimer = global.setTimeout(function () {
      resultLockTimer = 0;
      setResultButtonsLocked(false);
    }, ENDING_LOCK_MS);
  }

  function syncHud() {
    var pct = Math.round(state.suspicion);
    ui.barSuspicion.style.width = pct + '%';
    if (ui.hudSuspicionPct) ui.hudSuspicionPct.textContent = pct + '%';
    if (ui.alertGauge) {
      ui.alertGauge.classList.toggle('warn', pct >= 50 && pct < 75);
      ui.alertGauge.classList.toggle('critical', pct >= 75);
    }
    ui.hudClues.textContent = state.collectedClues.length + '/5';
  }

  // ==================== 模拟电子管示波器（192x60 等比高清 + 1.5s 琥珀→赤红预警） ====================
  function renderOscilloscope() {
    if (!scopeCtx) return;
    var w = scopeCanvas.width;
    var h = scopeCanvas.height;
    scopeCtx.fillStyle = '#06110e';
    scopeCtx.fillRect(0, 0, w, h);

    // 细密示波器标尺格线
    scopeCtx.strokeStyle = 'rgba(155, 226, 200, 0.14)';
    scopeCtx.lineWidth = 1;
    scopeCtx.beginPath();
    scopeCtx.moveTo(0, h * 0.5);
    scopeCtx.lineTo(w, h * 0.5);
    scopeCtx.stroke();

    var isSpike = state.spikePhase === 'active';
    var isPre = state.spikePhase === 'pre';
    var preRatio = isPre ? Math.max(0, Math.min(1, 1 - state.spikePreTimer / SPIKE_PRE_DURATION)) : 0;

    // 预警或尖峰阶段叠加脉冲危险底光与顶部进度标尺
    if (isPre || isSpike) {
      var glowAlpha = isSpike ? 0.24 : (0.08 + preRatio * 0.16);
      scopeCtx.fillStyle = isSpike
        ? 'rgba(255, 72, 54, ' + glowAlpha.toFixed(2) + ')'
        : 'rgba(255, ' + Math.round(184 - preRatio * 104) + ', 66, ' + glowAlpha.toFixed(2) + ')';
      scopeCtx.fillRect(0, 0, w, h);

      if (isPre) {
        scopeCtx.fillStyle = preRatio > 0.65 ? '#ff5b42' : '#ffb84d';
        scopeCtx.fillRect(0, 0, w * (1 - preRatio), 4);
      }
    }

    var amp = state.mode === 'ringing'
      ? 9
      : (state.eavesdropping
        ? (isSpike ? 24 : (isPre ? 15 + preRatio * 9 : 16))
        : (isSpike ? 16 : 6));
    var freq = isSpike ? 0.24 : (isPre ? 0.14 + preRatio * 0.08 : (state.eavesdropping ? 0.12 : 0.075));

    if (isSpike) {
      scopeCtx.strokeStyle = '#ff5b42';
    } else if (isPre) {
      var gChan = Math.round(184 - preRatio * 96);
      scopeCtx.strokeStyle = 'rgb(255, ' + gChan + ', 68)';
    } else {
      scopeCtx.strokeStyle = state.eavesdropping ? '#f7ba52' : '#53c79e';
    }

    scopeCtx.lineWidth = isSpike ? 3.2 : (isPre ? 2.4 + preRatio * 0.8 : 2.2);
    scopeCtx.beginPath();
    var speed = isSpike ? 30 : (isPre ? 14 + preRatio * 14 : 11);
    for (var x = 0; x <= w; x += 3) {
      var env = Math.sin((x / w) * Math.PI);
      var wave = Math.sin(x * freq + state.realTime * speed) * 0.72 + Math.cos(x * freq * 2.2 - state.realTime * (speed + 4)) * 0.28;
      var y = h * 0.5 + wave * amp * env;
      if (x === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
    }
    scopeCtx.stroke();
  }

  // ==================== 黄铜接线盘物理渲染（ResizeObserver 零每帧重排 + 扩大黄铜热区） ====================
  function layoutSockets(cw, ch) {
    var defs = global.SwitchboardStory.LINES;
    var cols = 3;
    var padX = cw * 0.175;
    var gapX = (cw - padX * 2) / (cols - 1);
    var rowYs = ch < 155 ? [ch * 0.25, ch * 0.72] : [ch * 0.27, ch * 0.72];
    var rowGap = rowYs[1] - rowYs[0];
    var radius = Math.min(cw * 0.068, ch * (ch < 155 ? 0.105 : 0.116), 21);
    var hitR = Math.min(Math.max(radius + 22, 42), gapX * 0.46, rowGap * 0.48);
    var hitHalfW = Math.min(Math.max(radius + 24, 46), gapX * 0.45);
    state.sockets = [];
    for (var i = 0; i < defs.length; i++) {
      var col = i % cols;
      var row = Math.floor(i / cols);
      state.sockets.push({
        id: defs[i].id,
        code: defs[i].code,
        name: defs[i].name,
        role: defs[i].role,
        unlocked: defs[i].id !== 6 || state.line6Unlocked,
        x: padX + col * gapX,
        y: rowYs[row],
        r: radius,
        hitR: hitR,
        hitHalfW: hitHalfW
      });
    }
  }

  function getSocketById(id) {
    for (var i = 0; i < state.sockets.length; i++) if (state.sockets[i].id === id) return state.sockets[i];
    return null;
  }

  function renderBoard(dt) {
    if (boardMetrics.dirty || state.sockets.length === 0) {
      var rect = canvas.getBoundingClientRect();
      if (rect.width >= 10 && rect.height >= 10) {
        boardMetrics.cw = rect.width;
        boardMetrics.ch = rect.height;
      }
      layoutSockets(boardMetrics.cw, boardMetrics.ch);
      boardMetrics.dirty = false;
    }

    var cw = boardMetrics.cw;
    var ch = boardMetrics.ch;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var tw = Math.max(1, Math.round(cw * dpr));
    var th = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    var bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#16352c');
    bg.addColorStop(1, '#0c1f19');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    ctx.strokeStyle = 'rgba(213, 161, 71, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(4, 4, cw - 8, ch - 8);

    var currShift = global.SwitchboardStory.SHIFTS[state.shiftIndex];
    var ringingId = (state.mode === 'ringing' && currShift) ? currShift.caller : -1;
    var reqId = (state.mode === 'ringing' && currShift) ? currShift.requested : -1;

    for (var i = 0; i < state.sockets.length; i++) {
      var s = state.sockets[i];
      var isRinging = s.id === ringingId;
      var isSelected = s.id === state.selectedSource;
      var isHovered = state.dragging && state.hoverSocketId === s.id && s.id !== state.selectedSource && s.unlocked;
      var isConnected = state.activeCord && (state.activeCord.fromId === s.id || state.activeCord.toId === s.id);
      var isReq = s.id === reqId && s.unlocked;

      // 来电脉动外环引导
      if (isRinging) {
        var rPulse = (state.realTime * 1.4) % 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 130, 90, ' + ((1 - rPulse) * 0.72).toFixed(2) + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r + 5 + rPulse * 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 拖拽磁吸预览高亮环（避免松手落点误判）
      if (isHovered) {
        ctx.save();
        ctx.strokeStyle = '#ffe39e';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      var lampY = s.y - s.r - 8;
      var pulse = isRinging ? (0.55 + 0.45 * Math.sin(state.realTime * 11)) : (isConnected ? 1 : 0.15);
      if (isRinging || isConnected) {
        var lg = ctx.createRadialGradient(s.x, lampY, 1, s.x, lampY, 13);
        lg.addColorStop(0, isRinging ? 'rgba(255, 110, 74, 0.95)' : 'rgba(247, 198, 92, 0.9)');
        lg.addColorStop(1, 'rgba(247, 186, 82, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(s.x, lampY, 13, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = isRinging
        ? 'rgba(255, 130, 90, ' + pulse.toFixed(2) + ')'
        : (isConnected ? '#ffd97d' : (isReq ? 'rgba(244, 203, 119, 0.65)' : '#283d36'));
      ctx.beginPath(); ctx.arc(s.x, lampY, 4.2, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.globalAlpha = s.unlocked ? 1 : 0.36;

      // 外圈黄铜底盘（视觉呈现完整可点黄铜边圈）
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isHovered ? 'rgba(244, 203, 119, 0.28)' : 'rgba(213, 161, 71, 0.14)';
      ctx.fill();
      ctx.strokeStyle = isSelected || isHovered ? 'rgba(255, 227, 158, 0.72)' : 'rgba(213, 161, 71, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      var rim = ctx.createLinearGradient(s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r);
      rim.addColorStop(0, isSelected || isRinging || isHovered ? '#ffe49e' : '#d5a147');
      rim.addColorStop(1, '#7c561a');
      ctx.fillStyle = rim;
      ctx.fill();

      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.54, 0, Math.PI * 2);
      ctx.fillStyle = isConnected ? '#f4cb77' : '#0b120f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      var compactText = ch < 155;
      ctx.fillStyle = isRinging ? '#ffd4c7' : '#f3e5c6';
      ctx.font = (compactText ? '800 9.5px' : '800 10.5px') + ' "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.code + ' ' + s.name, s.x, s.y + s.r + (compactText ? 11 : 13));
      ctx.fillStyle = 'rgba(239, 228, 204, 0.68)';
      ctx.font = (compactText ? '600 8.5px' : '600 9.5px') + ' "PingFang SC", serif';
      ctx.fillText(s.unlocked ? s.role : '未解锁', s.x, s.y + s.r + (compactText ? 20 : 23));
      ctx.restore();
    }

    if (state.activeCord) {
      var c = state.activeCord;
      var sA = getSocketById(c.fromId);
      var sB = getSocketById(c.toId);
      if (sA && sB) {
        if (state.unplugDrag && state.unplugDrag.moved) {
          var anchor = getSocketById(state.unplugDrag.otherId);
          if (anchor) {
            drawBraidedCord(anchor.x, anchor.y, state.unplugDrag.curX, state.unplugDrag.curY, 16, '#ffb84d');
          }
        } else {
          var sameRow = Math.abs(sA.y - sB.y) < 12;
          var targetSag = sameRow ? -26 : 30;
          if (!state.paused) {
            var accel = (targetSag - c.sagOffset) * 140 - c.sagVel * 8.5;
            c.sagVel += accel * dt;
            c.sagOffset += c.sagVel * dt;
          }
          var cordCol = state.spikePhase === 'active'
            ? '#ff5b42'
            : (state.spikePhase === 'pre' ? '#ffb84d' : (state.eavesdropping ? '#ff9c54' : '#c94332'));
          drawBraidedCord(sA.x, sA.y, sB.x, sB.y, c.sagOffset, cordCol);
        }
      }
    }

    if (state.dragging && state.selectedSource) {
      var src = getSocketById(state.selectedSource);
      if (src) {
        var endX = state.dragX;
        var endY = state.dragY;
        if (state.hoverSocketId && state.hoverSocketId !== state.selectedSource) {
          var hov = getSocketById(state.hoverSocketId);
          if (hov && hov.unlocked) {
            endX = hov.x;
            endY = hov.y;
          }
        }
        drawBraidedCord(src.x, src.y, endX, endY, 18, '#f4cb77');
      }
    }

    ctx.restore();
  }

  function drawBraidedCord(x1, y1, x2, y2, sag, color) {
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 3);
    ctx.quadraticCurveTo(mx, my + 6, x2, y2 + 3);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 234, 185, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#f4cb77';
    ctx.strokeStyle = '#47300b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x1, y1, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x2, y2, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 扩大热区覆盖完整黄铜外圈、上方信号灯与下方铭牌，并按最近距离择优命中（杜绝误吸附）
  function findSocketAt(x, y) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < state.sockets.length; i++) {
      var s = state.sockets[i];
      var dx = x - s.x;
      var dy = y - s.y;
      var dist = Math.hypot(dx, dy);
      var inCircle = dist <= (s.hitR || (s.r + 22));
      var inPlate = Math.abs(dx) <= (s.hitHalfW || (s.r + 24)) && dy >= -(s.r + 16) && dy <= (s.r + 26);
      if ((inCircle || inPlate) && dist < bestDist) {
        best = s;
        bestDist = dist;
      }
    }
    return best;
  }

  function boardCoords(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (isModalOpen()) return;
    global.SwitchboardAudio.ensure();
    var pt = boardCoords(e);
    var sock = findSocketAt(pt.x, pt.y);
    if (!sock) return;

    // 已接通状态物理拔线（支持轻点确认与拖拽拔出，均严格遵守未截完二次确认）
    if (state.mode === 'connected' && state.activeCord && !global.SwitchboardStory.SHIFTS[state.shiftIndex].isFinale) {
      if (sock.id === state.activeCord.fromId || sock.id === state.activeCord.toId) {
        var otherId = sock.id === state.activeCord.fromId ? state.activeCord.toId : state.activeCord.fromId;
        state.unplugDrag = {
          socketId: sock.id,
          otherId: otherId,
          startX: pt.x,
          startY: pt.y,
          curX: pt.x,
          curY: pt.y,
          moved: false
        };
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      return;
    }

    if (state.mode !== 'ringing') return;

    if (!sock.unlocked) {
      state.selectedSource = null;
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '06 号海关密线尚未破译解锁，无法插接！';
      return;
    }

    if (state.selectedSource === sock.id) {
      state.selectedSource = null;
      state.dragging = false;
      state.hoverSocketId = null;
      return;
    }
    if (state.selectedSource && state.selectedSource !== sock.id) {
      connectLines(state.selectedSource, sock.id);
      return;
    }

    state.selectedSource = sock.id;
    state.dragging = true;
    state.dragStartX = pt.x;
    state.dragStartY = pt.y;
    state.dragMoved = false;
    state.dragX = pt.x;
    state.dragY = pt.y;
    state.hoverSocketId = sock.id;
    global.SwitchboardAudio.playPlugSnap(1.25);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    if (state.unplugDrag) {
      var up = boardCoords(e);
      state.unplugDrag.curX = up.x;
      state.unplugDrag.curY = up.y;
      if (Math.hypot(up.x - state.unplugDrag.startX, up.y - state.unplugDrag.startY) > 12) {
        state.unplugDrag.moved = true;
      }
      return;
    }
    if (!state.dragging) return;
    var pt = boardCoords(e);
    state.dragX = pt.x;
    state.dragY = pt.y;
    if (Math.hypot(pt.x - state.dragStartX, pt.y - state.dragStartY) > 12) {
      state.dragMoved = true;
    }
    var hov = findSocketAt(pt.x, pt.y);
    state.hoverSocketId = hov ? hov.id : null;
  });

  canvas.addEventListener('pointerup', function (e) {
    if (state.unplugDrag) {
      var drag = state.unplugDrag;
      state.unplugDrag = null;
      var up = boardCoords(e);
      var releaseSock = findSocketAt(up.x, up.y);
      var pullDist = Math.hypot(up.x - drag.startX, up.y - drag.startY);
      var draggedOut = drag.moved && pullDist >= 26 && (!releaseSock || releaseSock.id !== drag.socketId);
      var cleanTap = !drag.moved;

      if (draggedOut || cleanTap) {
        if (state.pendingSecret && !state.unplugConfirmArmed) {
          state.unplugConfirmArmed = true;
          if (state.activeCord) {
            state.activeCord.sagOffset = 42;
            state.activeCord.sagVel = 90;
          }
          global.SwitchboardAudio.playWarning();
          ui.boardHint.textContent = '密谈尚未截完！请先拨监听窃听，或再次拖出/点击插孔确认拔线';
          return;
        }
        advanceToNextShift();
      } else {
        // 拖出一小段又放回原孔：取消拔线，弹回插稳
        if (state.activeCord) {
          state.activeCord.sagOffset = 38;
          state.activeCord.sagVel = 70;
        }
      }
      return;
    }

    if (!state.dragging) return;
    var wasDragged = state.dragMoved;
    state.dragging = false;
    state.dragMoved = false;
    state.hoverSocketId = null;

    var pt = boardCoords(e);
    var target = findSocketAt(pt.x, pt.y);
    if (target && state.selectedSource && target.id !== state.selectedSource) {
      if (!target.unlocked) {
        global.SwitchboardAudio.playWarning();
        ui.boardHint.textContent = '06 号海关密线尚未破译解锁！';
        state.selectedSource = null;
      } else {
        connectLines(state.selectedSource, target.id);
      }
    } else if (wasDragged && (!target || target.id === state.selectedSource)) {
      // 拖到空白区松手：干净取消，不残留幻影选中状态
      if (!target) state.selectedSource = null;
    }
  });

  canvas.addEventListener('pointercancel', function () {
    state.dragging = false;
    state.dragMoved = false;
    state.hoverSocketId = null;
    state.unplugDrag = null;
    state.selectedSource = null;
  });

  global.addEventListener('keydown', function (e) {
    if (e.code === 'Escape') {
      if (!ui.screenDossier.classList.contains('hidden')) {
        ui.screenDossier.classList.add('hidden');
        return;
      }
      if (!ui.screenEndings.classList.contains('hidden')) {
        ui.screenEndings.classList.add('hidden');
        return;
      }
      if (state.paused || !ui.screenPause.classList.contains('hidden')) {
        setPaused(false);
        return;
      }
      if (state.mode === 'ringing' || state.mode === 'connected' || state.mode === 'emergency') {
        setPaused(true);
      }
      return;
    }
    if (isModalOpen()) return;
    if (state.mode === 'ringing' && e.key >= '1' && e.key <= '6') {
      global.SwitchboardAudio.ensure();
      var id = parseInt(e.key, 10);
      var sock = getSocketById(id);
      if (sock && !sock.unlocked) {
        state.selectedSource = null;
        global.SwitchboardAudio.playWarning();
        ui.boardHint.textContent = '06 号海关密线尚未破译解锁！';
        return;
      }
      if (!state.selectedSource) {
        state.selectedSource = id;
        global.SwitchboardAudio.playPlugSnap(1.25);
      } else if (state.selectedSource === id) {
        state.selectedSource = null;
      } else {
        connectLines(state.selectedSource, id);
      }
    } else if ((e.code === 'KeyE' || e.code === 'Space') && state.mode === 'connected') {
      if (e.repeat) return;
      if (e.code === 'Space' && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      e.preventDefault();
      toggleEavesdrop();
    }
  });

  ui.transcriptBody.addEventListener('click', function (e) {
    var btn = e.target.closest('.clue-chip-btn');
    if (!btn) return;
    collectClue(btn.getAttribute('data-clue'), btn);
  });

  ui.btnEavesdrop.addEventListener('click', toggleEavesdrop);

  if (ui.btnDismissGuide) {
    ui.btnDismissGuide.addEventListener('click', function () {
      state.onboardingDismissed = true;
      updateOnboardingGuide();
    });
  }

  function openDossier() {
    var html = '';
    if (state.collectedClues.length === 0) {
      html = '<div class="clue-item">暂未收录任何核心证词。接通后拨动「监听拨钮」即可自动截获并归档证词。</div>';
    } else {
      for (var i = 0; i < state.collectedClues.length; i++) {
        var c = global.SwitchboardStory.CLUES[state.collectedClues[i]];
        if (c) html += '<div class="clue-item"><strong>' + c.title + '</strong>' + c.detail + '</div>';
      }
    }
    ui.dossierClueList.innerHTML = html;

    var charHtml = '';
    var lines = global.SwitchboardStory.LINES;
    for (var j = 0; j < lines.length; j++) {
      var l = lines[j];
      var bio = getDynamicLineBio(l);
      charHtml += '<li><strong>' + l.code + ' ' + l.name + '</strong>：' + (l.id === 6 && !state.line6Unlocked ? bio : (l.role + '（' + bio + '）')) + '</li>';
    }
    ui.dossierCharList.innerHTML = charHtml;
    ui.screenDossier.classList.remove('hidden');
  }

  function openEndingsGallery() {
    var ends = global.SwitchboardStory.ENDINGS;
    var keys = ['true_dawn', 'mist_ferry', 'silent_pact', 'breaker_escape', 'wrong_accuse'];
    var html = '';
    for (var i = 0; i < keys.length; i++) {
      var e = ends[keys[i]];
      var unlocked = saveData.unlockedEndings.indexOf(e.id) !== -1;
      html += '<div class="ending-item"><strong>' + e.tag + ' · ' + (unlocked ? e.title : '？？？') + '</strong>' +
        (unlocked ? e.summary : '探索指引：' + e.hint) + '</div>';
    }
    ui.endingGalleryList.innerHTML = html;
    ui.screenEndings.classList.remove('hidden');
  }

  function updateMuteUI() {
    var m = global.SwitchboardAudio.muted;
    ui.btnMute.textContent = m ? '静' : '音';
    ui.btnMute.setAttribute('aria-pressed', m ? 'true' : 'false');
    ui.btnTitleMute.textContent = m ? '音效：关' : '音效：开';
  }

  function toggleMute() {
    var nextMuted = !global.SwitchboardAudio.muted;
    global.SwitchboardAudio.setMuted(nextMuted);
    if (!nextMuted) global.SwitchboardAudio.ensure();
    saveData.muted = nextMuted;
    persistSave();
    updateMuteUI();
  }

  function enterPlayView() {
    ui.screenTitle.classList.add('hidden');
    ui.hudBar.classList.remove('hidden');
    ui.playArea.classList.remove('hidden');
    measureBoard();
  }

  function returnToTitle(keepSavedRun) {
    if (keepSavedRun) {
      saveShiftCheckpoint(true);
    } else {
      saveData.activeRun = null;
      persistSave();
    }
    setPaused(false);
    clearResultLockTimer();
    ui.screenResult.classList.add('hidden');
    ui.screenDossier.classList.add('hidden');
    ui.screenEndings.classList.add('hidden');
    ui.hudBar.classList.add('hidden');
    ui.playArea.classList.add('hidden');
    clearInterceptState();
    state.mode = 'title';
    updateTitleResumeUI();
    ui.screenTitle.classList.remove('hidden');
  }

  ui.btnStartShift.addEventListener('click', function () {
    global.SwitchboardAudio.ensure();
    enterPlayView();
    resetRun();
  });

  if (ui.btnResumeShift) {
    ui.btnResumeShift.addEventListener('click', function () {
      global.SwitchboardAudio.ensure();
      enterPlayView();
      resumeSavedRun();
    });
  }

  ui.btnPause.addEventListener('click', function () {
    setPaused(!state.paused);
  });
  document.getElementById('btn-close-pause').addEventListener('click', function () { setPaused(false); });
  document.getElementById('btn-pause-resume').addEventListener('click', function () { setPaused(false); });
  document.getElementById('btn-pause-restart').addEventListener('click', function () {
    setPaused(false);
    resetRun();
  });
  document.getElementById('btn-pause-title').addEventListener('click', function () {
    returnToTitle(true);
  });

  document.getElementById('btn-dossier').addEventListener('click', openDossier);
  document.getElementById('btn-close-dossier').addEventListener('click', function () { ui.screenDossier.classList.add('hidden'); });
  document.getElementById('btn-title-endings').addEventListener('click', openEndingsGallery);
  ui.btnResEndings.addEventListener('click', function () {
    if (performance.now() < state.resultUnlockAt) return;
    openEndingsGallery();
  });
  document.getElementById('btn-close-endings').addEventListener('click', function () { ui.screenEndings.classList.add('hidden'); });
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnTitleMute.addEventListener('click', toggleMute);

  ui.btnReplay.addEventListener('click', function () {
    if (performance.now() < state.resultUnlockAt) return;
    ui.screenResult.classList.add('hidden');
    resetRun();
  });

  ui.btnResTitle.addEventListener('click', function () {
    if (performance.now() < state.resultUnlockAt) return;
    returnToTitle(false);
  });

  var lastTime = performance.now();
  var rafId = 0;
  var bgSuspended = false;

  function stopLoop() {
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startLoop() {
    if (!rafId && !bgSuspended && !document.hidden) {
      lastTime = performance.now();
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function loop(now) {
    rafId = 0;
    if (bgSuspended || document.hidden) return;
    var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (!state.paused) {
      state.realTime += dt;
      // 振铃期间每 4.8 秒柔和二次提醒铃声
      if (state.mode === 'ringing' && !isModalOpen()) {
        state.ringReminderTimer += dt;
        if (state.ringReminderTimer >= 4.8) {
          state.ringReminderTimer = 0;
          global.SwitchboardAudio.playRing();
        }
      }
      if (state.mode === 'ringing' || state.mode === 'connected' || state.mode === 'emergency') {
        stepEavesdrop(dt);
        renderOscilloscope();
        renderBoard(dt);
      }
    } else if (state.mode === 'ringing' || state.mode === 'connected' || state.mode === 'emergency') {
      // 暂停时冻结计时器与示波器扫描，仅在尺寸变化时重绘静止画布
      if (boardMetrics.dirty) renderBoard(0);
    }

    if (!bgSuspended && !document.hidden) {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function onBgPause() {
    bgSuspended = true;
    stopLoop();
  }
  function onFgResume() {
    if (document.hidden) return;
    bgSuspended = false;
    startLoop();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onBgPause();
    else onFgResume();
  });
  global.addEventListener('pagehide', onBgPause);
  global.addEventListener('blur', onBgPause);
  global.addEventListener('pageshow', onFgResume);
  global.addEventListener('focus', onFgResume);

  loadSave();
  updateMuteUI();
  startLoop();
})(window);

(function (global) {
  'use strict';

  var STORAGE_KEY = 'midnight_switchboard_save_v2';
  var canvas = document.getElementById('board-canvas');
  var ctx = canvas.getContext('2d');
  var scopeCanvas = document.getElementById('scope-canvas');
  var scopeCtx = scopeCanvas ? scopeCanvas.getContext('2d') : null;

  var ui = {
    hudBar: document.getElementById('hud-bar'),
    hudTime: document.getElementById('hud-time'),
    barSuspicion: document.getElementById('bar-suspicion'),
    hudClues: document.getElementById('hud-clues'),
    playArea: document.getElementById('play-area'),
    callBadge: document.getElementById('call-badge'),
    callShift: document.getElementById('call-shift'),
    callerEmblem: document.getElementById('caller-emblem'),
    callerName: document.getElementById('caller-name'),
    callerStatus: document.getElementById('caller-status'),
    interceptBar: document.getElementById('intercept-bar'),
    interceptStatus: document.getElementById('intercept-status'),
    interceptPct: document.getElementById('intercept-pct'),
    interceptFill: document.getElementById('intercept-fill'),
    transcriptBody: document.getElementById('transcript-body'),
    actionBar: document.getElementById('action-bar'),
    btnEavesdrop: document.getElementById('btn-eavesdrop'),
    eavesdropLabel: document.getElementById('eavesdrop-label'),
    boardHint: document.getElementById('board-hint'),
    screenTitle: document.getElementById('screen-title'),
    screenDossier: document.getElementById('screen-dossier'),
    screenEndings: document.getElementById('screen-endings'),
    screenResult: document.getElementById('screen-result'),
    titleUnlockNote: document.getElementById('title-unlock-note'),
    dossierClueList: document.getElementById('dossier-clue-list'),
    dossierCharList: document.getElementById('dossier-char-list'),
    endingGalleryList: document.getElementById('ending-gallery-list'),
    resEndingTag: document.getElementById('res-ending-tag'),
    resHeadline: document.getElementById('result-heading'),
    resStory: document.getElementById('res-story'),
    resMeta: document.getElementById('res-meta'),
    btnMute: document.getElementById('btn-mute'),
    btnTitleMute: document.getElementById('btn-title-mute')
  };

  var saveData = { unlockedEndings: [] };
  function loadSave() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.unlockedEndings)) saveData.unlockedEndings = p.unlockedEndings;
      }
    } catch (e) {}
    updateTitleUnlockNote();
  }
  function persistSave() {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData)); } catch (e) {}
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
    sockets: [],
    selectedSource: null,
    dragging: false,
    dragX: 0,
    dragY: 0,
    activeCord: null,
    unplugConfirmArmed: false,
    realTime: 0,
    ringReminderTimer: 0,
    eavesdropTickTimer: 0,
    // 实时流式窃听 + 琥珀前摇 + 红色尖峰避险
    pendingSecret: null,
    interceptDone: false,
    interceptProgress: 0,
    interceptDuration: 2.8,
    spikePhase: 'none', // none | pre | active | done
    spikePreTimer: 0,
    spikeTimer: 0,
    spikePenaltyPaid: false,
    streamMsgEl: null,
    streamTextEl: null
  };

  function isModalOpen() {
    return !ui.screenDossier.classList.contains('hidden') || !ui.screenEndings.classList.contains('hidden');
  }

  function resetRun() {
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
    state.selectedSource = null;
    state.dragging = false;
    state.activeCord = null;
    state.unplugConfirmArmed = false;
    clearInterceptState();
    updateEavesdropUI();
    boardMetrics.dirty = true;
    startShift(0);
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
    global.SwitchboardAudio.setEavesdropStatic(false, false);
  }

  function getLineDef(id) {
    var list = global.SwitchboardStory.LINES;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function pickContextualIntro(sh) {
    if (sh.introByHistory) {
      for (var key in sh.introByHistory) {
        if (Object.prototype.hasOwnProperty.call(sh.introByHistory, key)) {
          var parts = key.split(':');
          var sId = parseInt(parts[0], 10);
          var tId = parseInt(parts[1], 10);
          if (state.routeMap[sId] === tId) return sh.introByHistory[key];
        }
      }
    }
    return sh.intro;
  }

  function startShift(idx) {
    state.shiftIndex = idx;
    state.mode = 'ringing';
    state.activeCord = null;
    state.selectedSource = null;
    state.unplugConfirmArmed = false;
    state.eavesdropping = false;
    state.ringReminderTimer = 0;
    clearInterceptState();
    updateEavesdropUI();

    var sh = global.SwitchboardStory.SHIFTS[idx];
    if (sh.isFinale) state.line6Unlocked = true;
    boardMetrics.dirty = true;

    var callerLine = getLineDef(sh.caller);
    var reqLine = getLineDef(sh.requested);
    ui.hudTime.textContent = sh.time;
    ui.callShift.textContent = sh.title + ' · ' + sh.time;
    ui.callBadge.textContent = '振铃来电：' + callerLine.code + ' 号呼入';
    ui.callBadge.classList.add('ringing');

    ui.callerEmblem.textContent = callerLine.code;
    ui.callerName.textContent = callerLine.name + ' · ' + callerLine.role;
    ui.callerStatus.textContent = '请求转接 ' + reqLine.code + ' ' + reqLine.name + '（亦可自由错线）';
    ui.callerStatus.classList.remove('spike');

    ui.transcriptBody.innerHTML = '';
    appendLine(callerLine.code + ' ' + callerLine.name + ' · ' + callerLine.role, pickContextualIntro(sh), false, null);
    var hintP = document.createElement('p');
    hintP.className = 'system-note';
    hintP.textContent = sh.hint;
    ui.transcriptBody.appendChild(hintP);

    // 振铃态补全当班小档案卡，彻底消除转录区下方大片空洞！
    var brief = document.createElement('div');
    brief.className = 'dossier-mini-brief';
    brief.innerHTML = '<strong>值班简报 · ' + callerLine.code + ' 号来电</strong><br>' +
      callerLine.role + '：' + callerLine.baseBio + '。<br>' +
      '<strong>当前进度</strong>：已收录证词 ' + state.collectedClues.length + '/5 条 · 06 号暗线' + (state.line6Unlocked ? '已激活' : '未破译');
    ui.transcriptBody.appendChild(brief);

    ui.actionBar.innerHTML = '';
    ui.boardHint.textContent = '从发光的 ' + callerLine.code + ' 号孔拖线（或依次点击两孔）完成转接';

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
    if (!clueId || !global.SwitchboardStory.CLUES[clueId]) return;
    if (state.collectedClues.indexOf(clueId) === -1) {
      state.collectedClues.push(clueId);
      global.SwitchboardAudio.playClueStamp();
    }
    if (btnEl) {
      btnEl.classList.add('collected');
      btnEl.textContent = '✓ 已归档卷宗：' + global.SwitchboardStory.CLUES[clueId].title;
    }
    syncHud();
  }

  function connectLines(fromId, toId) {
    if (state.mode !== 'ringing') return;
    var sh = global.SwitchboardStory.SHIFTS[state.shiftIndex];
    if (fromId === toId) return;

    var targetId = null;
    if (fromId === sh.caller) targetId = toId;
    else if (toId === sh.caller) targetId = fromId;
    else {
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '请先连接正在振铃的 0' + sh.caller + ' 号来电插孔！';
      return;
    }

    if (targetId === 6 && !state.line6Unlocked) {
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '06 号海关密线尚未破译解锁！';
      return;
    }

    global.SwitchboardAudio.playPlugSnap(1.0);
    state.activeCord = { fromId: sh.caller, toId: targetId, sagOffset: 34, sagVel: 135 };
    state.selectedSource = null;
    state.unplugConfirmArmed = false;
    state.mode = 'connected';
    state.routeHistory.push({ shift: sh.id, from: sh.caller, to: targetId });
    state.routeMap[sh.id] = targetId;
    if (targetId !== sh.requested) state.crossPatchCount += 1;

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
    // 双线互通铭牌 + 简短不截断的状态文案！
    ui.callerEmblem.textContent = '互通';
    ui.callerName.textContent = callerLine.code + ' ' + callerLine.name + ' ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerStatus.textContent = '通话已接通 · 拨动监听窃听密谈';

    if (route.suspicionDelta) {
      state.suspicionFloor = Math.min(40, state.suspicionFloor + Math.round(route.suspicionDelta * 0.35));
      addSuspicion(route.suspicionDelta);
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
    if (first) appendLine(first.speaker, first.text, false, null);

    if (route.lines.length > 1) {
      state.pendingSecret = route.lines[1];
      state.interceptDone = false;
      state.interceptProgress = 0;
      state.spikePhase = 'none';
      state.spikePreTimer = 0;
      state.spikeTimer = 0;
      state.spikePenaltyPaid = false;
      ui.interceptBar.classList.remove('hidden', 'spike', 'pre-warn');
      ui.interceptStatus.textContent = '检测到加密低语 · 请拨动「监听拨钮」窃听';
      ui.interceptPct.textContent = '0%';
      ui.interceptFill.style.width = '0%';
    } else {
      clearInterceptState();
      state.interceptDone = true;
    }

    updateEavesdropUI();
    renderPostConnectActions(route.note);
    syncHud();
  }

  function advanceToNextShift() {
    if (state.mode !== 'connected') return;
    global.SwitchboardAudio.playPlugSnap(0.8);
    clearInterceptState();
    state.eavesdropping = false;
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
      // 未截获密谈前降为次级按钮，将视觉焦点让给监听拨钮！
      nextBtn.className = 'choice-btn subtle';
      nextBtn.textContent = '跳过密谈 · 直接拔线';
    } else {
      nextBtn.className = 'choice-btn primary';
      nextBtn.textContent = '拔线归位 · 接下一班来电';
    }
    nextBtn.addEventListener('click', advanceToNextShift);
    ui.actionBar.appendChild(nextBtn);
    ui.boardHint.textContent = note || '拨钮截获密谈（遇红灯关钮避险），截完后拔线接下一班';
  }

  // 警觉触顶 100% 专属惊悚拉闸演出！
  function enterBreakerEmergency() {
    state.mode = 'emergency';
    state.eavesdropping = false;
    clearInterceptState();
    updateEavesdropUI();
    global.SwitchboardAudio.playWarning();

    ui.callBadge.textContent = '⚡ 警觉触顶 · 暗桩破门';
    ui.callBadge.classList.add('ringing');
    ui.callerEmblem.textContent = '危';
    ui.callerName.textContent = '二楼总机房 · 紧急避险';
    ui.callerStatus.textContent = '门外传来急促砸门声与拉栓声！';
    ui.callerStatus.classList.add('spike');

    appendLine('系统紧急警报', '「咔嚓——」走廊传来沉重皮靴声与砸门巨响！幕后暗桩察觉到总机房的监听回声，正逼近二楼！你必须立刻拉断总电闸，携卷宗趁黑脱身！', false, null, true);
    ui.actionBar.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn danger-cta';
    btn.textContent = '⚡ 猛拉二楼总电闸 · 携卷宗逃离！';
    btn.addEventListener('click', function () {
      global.SwitchboardAudio.playBreakerPull();
      triggerEnding('breaker_escape');
    });
    ui.actionBar.appendChild(btn);
    ui.boardHint.textContent = '千钧一发！立刻拉断总电闸脱身';
  }

  function addSuspicion(delta) {
    state.suspicion = Math.max(state.suspicionFloor, Math.min(100, state.suspicion + delta));
    if (state.suspicion > state.peakSuspicion) state.peakSuspicion = Math.round(state.suspicion);
    syncHud();
    if (state.suspicion >= 100 && state.mode !== 'result' && state.mode !== 'emergency') {
      enterBreakerEmergency();
    }
  }

  function toggleEavesdrop() {
    if (state.mode !== 'connected') return;
    if (state.interceptDone && !state.pendingSecret) return;
    global.SwitchboardAudio.ensure();
    state.eavesdropping = !state.eavesdropping;
    global.SwitchboardAudio.playSwitchToggle(state.eavesdropping);
    updateEavesdropUI();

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
        ui.callerStatus.textContent = '漂亮！已及时关钮避开杂音尖峰';
        ui.callerStatus.classList.remove('spike');
      }
    }
  }

  function updateEavesdropUI() {
    var canUse = state.mode === 'connected' && !state.interceptDone;
    ui.btnEavesdrop.classList.toggle('disabled', !canUse);
    ui.btnEavesdrop.classList.toggle('on', state.eavesdropping && canUse);
    ui.btnEavesdrop.classList.toggle('need-listen', canUse && !state.eavesdropping && state.spikePhase !== 'active' && state.spikePhase !== 'pre');
    ui.btnEavesdrop.classList.toggle('done', state.mode === 'connected' && state.interceptDone);
    ui.btnEavesdrop.setAttribute('aria-pressed', state.eavesdropping ? 'true' : 'false');

    if (state.mode === 'ringing') {
      ui.eavesdropLabel.textContent = '接通后启用监听';
    } else if (state.interceptDone) {
      ui.eavesdropLabel.textContent = '✓ 密谈已截获';
    } else if (state.eavesdropping) {
      ui.eavesdropLabel.textContent = state.spikePhase === 'active' ? '⚡ 立刻关钮避险！' : '监听拨钮：开（窃听中）';
    } else if (state.spikePhase === 'active') {
      ui.eavesdropLabel.textContent = '尖峰过境（保持关闭）';
    } else if (state.spikePhase === 'pre') {
      ui.eavesdropLabel.textContent = '电流预警（保持关闭）';
    } else {
      ui.eavesdropLabel.textContent = '监听拨钮：关（点击窃听）';
    }
  }

  // 带 0.65s 琥珀色前摇的公平窃听博弈 + 100% 自动收口归档！
  function stepEavesdrop(dt) {
    if (state.mode !== 'connected' || isModalOpen()) {
      global.SwitchboardAudio.setEavesdropStatic(false, false);
      return;
    }

    // 1. 琥珀色 0.65s 前摇倒计时 -> 转入 1.15s 红灯尖峰
    if (state.spikePhase === 'pre') {
      state.spikePreTimer -= dt;
      if (state.spikePreTimer <= 0) {
        state.spikePhase = 'active';
        state.spikeTimer = 1.15;
        ui.interceptBar.classList.remove('pre-warn');
        ui.interceptBar.classList.add('spike');
        ui.btnEavesdrop.classList.remove('pre-warn');
        if (state.eavesdropping) {
          ui.btnEavesdrop.classList.add('spike');
          ui.interceptStatus.textContent = '⚡ 杂音尖峰！立刻关闭拨钮避险！';
          ui.callerStatus.textContent = '⚡ 对方顿住了——快关拨钮避峰！';
          ui.callerStatus.classList.add('spike');
          global.SwitchboardAudio.playSpikeAlert();
        } else {
          ui.btnEavesdrop.classList.remove('spike');
          ui.interceptStatus.textContent = '✓ 尖峰过境中 · 保持关闭即可安全避峰';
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
        ui.callerStatus.classList.remove('spike');
        ui.callerStatus.textContent = '线路回稳 · 可安全继续窃听';
        if (state.pendingSecret) {
          ui.interceptStatus.textContent = state.eavesdropping ? '正在流式监听密谈……' : '线路回稳 · 请再次打开「监听拨钮」续听';
        }
        updateEavesdropUI();
      }
    }

    // 2. 窃听完成前才消耗警觉与推进截获（满 100% 立即自动休眠绝不坑玩家！）
    if (state.eavesdropping && state.pendingSecret) {
      global.SwitchboardAudio.setEavesdropStatic(true, state.spikePhase === 'active');

      state.eavesdropTickTimer += dt;
      if (state.eavesdropTickTimer >= 1.1) {
        state.eavesdropTickTimer = 0;
        addSuspicion(state.spikePhase === 'active' ? 4 : 2);
        if (state.mode !== 'connected') return;
      }

      if (!state.streamMsgEl) {
        var nodes = appendLine(state.pendingSecret.speaker + '（窃听流式截获）', '', true, null);
        state.streamMsgEl = nodes.wrap;
        state.streamTextEl = nodes.textNode;
      }

      // 42% 触发 0.65s 琥珀前摇预警（总反应时间 ~0.95s 极度公平！）
      if (state.spikePhase === 'none' && state.interceptProgress >= 0.42) {
        state.spikePhase = 'pre';
        state.spikePreTimer = 0.65;
        ui.interceptBar.classList.add('pre-warn');
        ui.btnEavesdrop.classList.add('pre-warn');
        ui.interceptStatus.textContent = '⚠ 听筒电流滋响！准备关闭拨钮避峰…';
        ui.callerStatus.textContent = '⚠ 线路电流波动，准备关闭监听！';
      }

      if (state.spikePhase === 'active' && !state.spikePenaltyPaid && state.spikeTimer < 0.85) {
        state.spikePenaltyPaid = true;
        state.suspicionFloor = Math.min(85, state.suspicionFloor + 10);
        addSuspicion(18);
        global.SwitchboardAudio.playWarning();
        if (state.mode !== 'connected') return;
      }

      state.interceptProgress = Math.min(1, state.interceptProgress + dt / state.interceptDuration);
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

      // 100% 完成：自动归档全部证词 + 自动收口关闭静噪与警觉扣分！
      if (state.interceptProgress >= 1) {
        var sec = state.pendingSecret;
        state.pendingSecret = null;
        state.interceptDone = true;
        state.eavesdropping = false;
        state.spikePhase = 'done';
        state.spikeTimer = 0;
        ui.interceptBar.classList.remove('spike', 'pre-warn');
        ui.btnEavesdrop.classList.remove('spike', 'pre-warn');
        ui.callerStatus.classList.remove('spike');
        ui.interceptStatus.textContent = '✓ 密谈截获完毕，关键证词已自动归档！';
        ui.callerStatus.textContent = '截获完成 · 请拔线接下一班来电';
        state.streamTextEl.textContent = sec.text;

        if (sec.clue) {
          collectClue(sec.clue, null);
          appendClueChipToEl(state.streamMsgEl, sec.clue);
          ui.transcriptBody.scrollTop = ui.transcriptBody.scrollHeight;
        }
        if (sec.extraClue) collectClue(sec.extraClue, null);

        global.SwitchboardAudio.setEavesdropStatic(false, false);
        updateEavesdropUI();
        renderPostConnectActions('证词已安全入档！点击下方按钮或黄铜插孔即可拔线进入下一班。');
      }
    } else {
      global.SwitchboardAudio.setEavesdropStatic(false, false);
      if (state.suspicion > state.suspicionFloor) {
        state.suspicion = Math.max(state.suspicionFloor, state.suspicion - dt * 2.2);
        syncHud();
      }
    }
  }

  function resolveFinale(targetId) {
    clearInterceptState();
    state.interceptDone = true;
    updateEavesdropUI();
    ui.transcriptBody.innerHTML = '';
    ui.actionBar.innerHTML = '';
    var clueCount = state.collectedClues.length;
    var allyTrust = (state.trust.shen || 0) + (state.trust.gu || 0) + (state.trust.afu || 0);
    var targetLine = getLineDef(targetId);
    ui.callBadge.textContent = '终局直连：06 海关密线 ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerEmblem.textContent = '终局';
    ui.callerName.textContent = '06 海关密线 ↔ ' + targetLine.code + ' ' + targetLine.name;
    ui.callerStatus.textContent = '02:50 终局判定已锁定';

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
    btn.className = 'choice-btn primary';
    btn.textContent = '翻开次日《海澄晨报》· 查看结局';
    btn.addEventListener('click', function () { triggerEnding(endingId); });
    ui.actionBar.appendChild(btn);
  }

  function buildDutyReview() {
    var style = state.crossPatchCount >= 3
      ? '大胆错线破局者'
      : (state.crossPatchCount === 0 ? '极度克制守序派' : '沉着暗线布局者');
    var allyTrust = (state.trust.shen || 0) + (state.trust.gu || 0) + (state.trust.afu || 0);
    var camp = (state.trust.zhou || 0) >= 3
      ? '巡捕房倚重线人'
      : (allyTrust >= 3 ? '孤岛盟友核心枢纽' : '暗夜独行接线手');
    return '【林晚值班评述】风格：' + style + ' · ' + camp + '（错线 ' + state.crossPatchCount + ' 次 · 避开杂音尖峰 ' + state.spikesDodged + ' 次）' +
      '｜证词 ' + state.collectedClues.length + '/5 · 警觉峰值 ' + Math.round(state.peakSuspicion) + '% · 结局图鉴 ' + saveData.unlockedEndings.length + '/5';
  }

  function triggerEnding(endingId) {
    state.mode = 'result';
    state.eavesdropping = false;
    clearInterceptState();
    updateEavesdropUI();
    unlockEnding(endingId);

    var end = global.SwitchboardStory.ENDINGS[endingId];
    ui.resEndingTag.textContent = end.tag;
    ui.resHeadline.textContent = end.title;
    ui.resStory.textContent = end.newspaper;
    ui.resMeta.textContent = buildDutyReview();
    ui.screenResult.classList.remove('hidden');
  }

  function syncHud() {
    ui.barSuspicion.style.width = Math.round(state.suspicion) + '%';
    ui.hudClues.textContent = state.collectedClues.length + '/5';
  }

  // ==================== 模拟示波器 ====================
  function renderOscilloscope() {
    if (!scopeCtx) return;
    var w = scopeCanvas.width;
    var h = scopeCanvas.height;
    scopeCtx.fillStyle = '#06110e';
    scopeCtx.fillRect(0, 0, w, h);

    scopeCtx.strokeStyle = 'rgba(155, 226, 200, 0.18)';
    scopeCtx.lineWidth = 1;
    scopeCtx.beginPath();
    scopeCtx.moveTo(0, h * 0.5);
    scopeCtx.lineTo(w, h * 0.5);
    scopeCtx.stroke();

    var isSpike = state.spikePhase === 'active';
    var isPre = state.spikePhase === 'pre';
    var amp = state.mode === 'ringing' ? 5 : (state.eavesdropping ? (isSpike ? 13 : (isPre ? 11 : 9)) : 3.2);
    var freq = isSpike ? 0.45 : (isPre ? 0.34 : (state.eavesdropping ? 0.24 : 0.14));
    scopeCtx.strokeStyle = isSpike ? '#ff5b42' : (isPre ? '#ffb84d' : (state.eavesdropping ? '#f7ba52' : '#53c79e'));
    scopeCtx.lineWidth = isSpike ? 2 : 1.5;
    scopeCtx.beginPath();
    for (var x = 0; x <= w; x += 2) {
      var env = Math.sin((x / w) * Math.PI);
      var y = h * 0.5 + (Math.sin(x * freq + state.realTime * (isSpike ? 28 : 11)) * 0.7 + Math.cos(x * freq * 2.3 - state.realTime * 15) * 0.3) * amp * env;
      if (x === 0) scopeCtx.moveTo(x, y);
      else scopeCtx.lineTo(x, y);
    }
    scopeCtx.stroke();
  }

  // ==================== 黄铜接线盘物理渲染（ResizeObserver 零每帧重排） ====================
  function layoutSockets(cw, ch) {
    var defs = global.SwitchboardStory.LINES;
    var cols = 3;
    var padX = cw * 0.175;
    var gapX = (cw - padX * 2) / (cols - 1);
    var rowYs = [ch * 0.26, ch * 0.73];
    var radius = Math.min(cw * 0.062, ch * 0.105, 19);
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
        r: radius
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
      var isConnected = state.activeCord && (state.activeCord.fromId === s.id || state.activeCord.toId === s.id);
      var isReq = s.id === reqId && s.unlocked;

      // 来电脉动外环引导（首班清晰指引从发光孔拖线！）
      if (isRinging) {
        var rPulse = (state.realTime * 1.4) % 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 130, 90, ' + ((1 - rPulse) * 0.7).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r + 4 + rPulse * 10, 0, Math.PI * 2);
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
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      var rim = ctx.createLinearGradient(s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r);
      rim.addColorStop(0, isSelected || isRinging ? '#ffe49e' : '#d5a147');
      rim.addColorStop(1, '#7c561a');
      ctx.fillStyle = rim;
      ctx.fill();

      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = isConnected ? '#f4cb77' : '#0b120f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = isRinging ? '#ffd4c7' : '#f3e5c6';
      ctx.font = '800 10.5px "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(s.code + ' ' + s.name, s.x, s.y + s.r + 12);
      ctx.fillStyle = 'rgba(239, 228, 204, 0.68)';
      ctx.font = '600 9.5px "PingFang SC", serif';
      ctx.fillText(s.unlocked ? s.role : '未解锁', s.x, s.y + s.r + 22);
      ctx.restore();
    }

    if (state.activeCord) {
      var c = state.activeCord;
      var sA = getSocketById(c.fromId);
      var sB = getSocketById(c.toId);
      if (sA && sB) {
        // 同排连接走微上拱弧（绝不挡铭牌与中间插孔！），跨排连接走经典垂坠重力弧！
        var sameRow = Math.abs(sA.y - sB.y) < 12;
        var targetSag = sameRow ? -26 : 30;
        var accel = (targetSag - c.sagOffset) * 140 - c.sagVel * 8.5;
        c.sagVel += accel * dt;
        c.sagOffset += c.sagVel * dt;
        var cordCol = state.spikePhase === 'active' ? '#ff5b42' : (state.eavesdropping ? '#ff9c54' : '#c94332');
        drawBraidedCord(sA.x, sA.y, sB.x, sB.y, c.sagOffset, cordCol);
      }
    }

    if (state.dragging && state.selectedSource) {
      var src = getSocketById(state.selectedSource);
      if (src) drawBraidedCord(src.x, src.y, state.dragX, state.dragY, 18, '#f4cb77');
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

  function findSocketAt(x, y) {
    for (var i = 0; i < state.sockets.length; i++) {
      var s = state.sockets[i];
      if (Math.hypot(x - s.x, y - s.y) <= s.r + 14) return s;
    }
    return null;
  }

  function boardCoords(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', function (e) {
    global.SwitchboardAudio.ensure();
    var pt = boardCoords(e);
    var sock = findSocketAt(pt.x, pt.y);
    if (!sock) return;

    // 已接通状态物理拔线：若密谈尚未截完，增二次轻触确认防误触吞证词！
    if (state.mode === 'connected' && state.activeCord && !global.SwitchboardStory.SHIFTS[state.shiftIndex].isFinale) {
      if (sock.id === state.activeCord.fromId || sock.id === state.activeCord.toId) {
        if (state.pendingSecret && !state.unplugConfirmArmed) {
          state.unplugConfirmArmed = true;
          global.SwitchboardAudio.playWarning();
          ui.boardHint.textContent = '密谈尚未截完！可先拨监听，或再点一次插孔确认拔线';
          return;
        }
        advanceToNextShift();
      }
      return;
    }

    if (state.mode !== 'ringing') return;

    // 拦截未解锁 06 号孔直接拉线！
    if (!sock.unlocked) {
      global.SwitchboardAudio.playWarning();
      ui.boardHint.textContent = '06 号海关密线尚未破译解锁，无法插接！';
      return;
    }

    if (state.selectedSource === sock.id) {
      state.selectedSource = null;
      return;
    }
    if (state.selectedSource && state.selectedSource !== sock.id) {
      connectLines(state.selectedSource, sock.id);
      return;
    }

    state.selectedSource = sock.id;
    state.dragging = true;
    state.dragX = pt.x;
    state.dragY = pt.y;
    global.SwitchboardAudio.playPlugSnap(1.25);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!state.dragging) return;
    var pt = boardCoords(e);
    state.dragX = pt.x;
    state.dragY = pt.y;
  });

  canvas.addEventListener('pointerup', function (e) {
    if (!state.dragging) return;
    state.dragging = false;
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
    }
  });

  canvas.addEventListener('pointercancel', function () {
    state.dragging = false;
    state.selectedSource = null;
  });

  global.addEventListener('keydown', function (e) {
    if (e.code === 'Escape') {
      if (!ui.screenDossier.classList.contains('hidden')) ui.screenDossier.classList.add('hidden');
      if (!ui.screenEndings.classList.contains('hidden')) ui.screenEndings.classList.add('hidden');
      return;
    }
    if (isModalOpen()) return;
    if (state.mode === 'ringing' && e.key >= '1' && e.key <= '6') {
      global.SwitchboardAudio.ensure();
      var id = parseInt(e.key, 10);
      var sock = getSocketById(id);
      if (sock && !sock.unlocked) {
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
      var bio = l.baseBio;
      if (l.id === 4 && state.collectedClues.indexOf('forged_manifest') !== -1) {
        bio = '古董商，已查实伪造“安神药材”舱单企图三点偷运星盘！';
      } else if (l.id === 6 && state.line6Unlocked) {
        bio = state.collectedClues.indexOf('zhou_complicit') !== -1
          ? '已破译！巡捕房副官赵铭暗控的海关专线。'
          : '已破译解锁！发自海澄海关的神秘零号专线。';
      }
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
    ui.btnTitleMute.textContent = m ? '音效：关' : '音效：开';
  }
  function toggleMute() {
    global.SwitchboardAudio.setMuted(!global.SwitchboardAudio.muted);
    if (!global.SwitchboardAudio.muted) global.SwitchboardAudio.ensure();
    updateMuteUI();
  }

  document.getElementById('btn-start-shift').addEventListener('click', function () {
    global.SwitchboardAudio.ensure();
    ui.screenTitle.classList.add('hidden');
    ui.hudBar.classList.remove('hidden');
    ui.playArea.classList.remove('hidden');
    measureBoard();
    resetRun();
  });

  document.getElementById('btn-dossier').addEventListener('click', openDossier);
  document.getElementById('btn-close-dossier').addEventListener('click', function () { ui.screenDossier.classList.add('hidden'); });
  document.getElementById('btn-title-endings').addEventListener('click', openEndingsGallery);
  document.getElementById('btn-res-endings').addEventListener('click', openEndingsGallery);
  document.getElementById('btn-close-endings').addEventListener('click', function () { ui.screenEndings.classList.add('hidden'); });
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnTitleMute.addEventListener('click', toggleMute);

  document.getElementById('btn-replay').addEventListener('click', function () {
    ui.screenResult.classList.add('hidden');
    resetRun();
  });
  document.getElementById('btn-res-title').addEventListener('click', function () {
    ui.screenResult.classList.add('hidden');
    ui.hudBar.classList.add('hidden');
    ui.playArea.classList.add('hidden');
    clearInterceptState();
    state.mode = 'title';
    ui.screenTitle.classList.remove('hidden');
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

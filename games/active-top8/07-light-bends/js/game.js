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

  function loadProgress() {
    var def = {
      unlockedMax: 1,
      stars: {},      // { "1": 3, ... }
      zeroHaz: {},    // { "1": true, ... }
      bestChain: 0,
      muted: false
    };
    try {
      var raw = storage.get(STORAGE_KEY, '');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          def.unlockedMax = Math.max(1, Math.min(8, parsed.unlockedMax || 1));
          def.stars = parsed.stars || {};
          def.zeroHaz = parsed.zeroHaz || {};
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
  var starStripEl = document.getElementById('star-strip');
  var missionTextEl = document.getElementById('mission-text');
  var mobTelAngleEl = document.getElementById('mob-tel-angle');
  var mobTelMediumEl = document.getElementById('mob-tel-medium');
  var dockReadoutEl = document.getElementById('dock-readout');
  var ctrlContinuousEl = document.getElementById('ctrl-continuous');
  var vernierTrackEl = document.getElementById('vernier-track');
  var vernierFillEl = document.getElementById('vernier-fill');
  var vernierThumbEl = document.getElementById('vernier-thumb');
  var vernierMinLblEl = document.getElementById('vernier-min-lbl');
  var vernierMaxLblEl = document.getElementById('vernier-max-lbl');
  var vernierInputEl = document.getElementById('vernier-input');
  var clearAchievedEl = document.getElementById('clear-achieved');

  var telLawEl = document.getElementById('tel-law');
  var telAngleEl = document.getElementById('tel-angle');
  var telMediumEl = document.getElementById('tel-medium');
  var telGoalEl = document.getElementById('tel-goal');

  var titleOverlay = document.getElementById('title-overlay');
  var modalLevels = document.getElementById('modal-levels');
  var modalJournal = document.getElementById('modal-journal');
  var modalClear = document.getElementById('modal-clear');
  var modalGrad = document.getElementById('modal-grad');
  var sandboxBar = document.getElementById('sandbox-bar');
  var btnSbDel = document.getElementById('btn-sb-del');

  // ==================== 3. 单一定标严格等比视口映射（零每帧回流） ====================
  var view = {
    left: 0, top: 0, cssW: 390, cssH: 844, dpr: 1,
    scale: 1, offsetX: 0, offsetY: 0,
    isDesktop: false
  };

  function resizeViewport() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width || window.innerWidth));
    var cssH = Math.max(1, Math.round(rect.height || window.innerHeight));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var bufW = Math.round(cssW * dpr);
    var bufH = Math.round(cssH * dpr);

    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }

    var isDesktop = cssW >= 960;
    var isMobileLandscape = !isDesktop && cssW > cssH && cssH <= 540;
    var safeLeft = 8;
    var safeRight = 8;
    var safeTop = cssH <= 700 ? 148 : 156;
    var safeBottom = cssH <= 700 ? 178 : 190;
    if (isDesktop) {
      safeRight = Math.round(Math.min(384, Math.max(328, cssW * 0.30))) + 10;
      safeTop = 18;
      safeBottom = 92;
      if (openingCueEl) openingCueEl.style.top = '';
      if (toastEl) toastEl.style.top = '';
    } else if (isMobileLandscape) {
      safeRight = Math.round(Math.min(356, Math.max(288, cssW * 0.42))) + 8;
      safeTop = 8;
      safeBottom = 8;
      if (openingCueEl) openingCueEl.style.top = '';
      if (toastEl) toastEl.style.top = '';
    } else {
      // 竖屏按实际任务卡底边与底坞顶边动态留白（仅在 resize/切关触发，零每帧回流）
      if (missionBarEl) {
        var mbRect = missionBarEl.getBoundingClientRect();
        if (mbRect.height > 0) {
          safeTop = Math.max(safeTop, Math.ceil(mbRect.bottom - rect.top) + 6);
        }
      }
      if (brassDockEl) {
        var dkRect = brassDockEl.getBoundingClientRect();
        if (dkRect.height > 0) {
          safeBottom = Math.max(safeBottom, Math.ceil(rect.bottom - dkRect.top) + 4);
        }
      }
      if (openingCueEl) openingCueEl.style.top = (safeTop + 4) + 'px';
      if (toastEl) toastEl.style.top = (safeTop + 4) + 'px';
    }

    var safeW = Math.max(160, cssW - safeLeft - safeRight);
    var safeH = Math.max(200, cssH - safeTop - safeBottom);
    var scale = Math.min(safeW / STAGE_W, safeH / STAGE_H);

    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.isDesktop = isDesktop;
    view.scale = scale;
    view.offsetX = safeLeft + (safeW - STAGE_W * scale) * 0.5;
    view.offsetY = safeTop + (safeH - STAGE_H * scale) * 0.5;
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

  var appMode = 'title'; // 'title' | 'playing' | 'clear' | 'sandbox'
  var currentLevelIdx = 0; // 0..7
  var activeLevel = LevelsMod.LEVELS[0];
  var state = {};
  var selectedIdx = 0;
  var showNormal = false;
  var levelClearedOnce = false;
  var levelHadHazard = false;
  var levelUsedGuide = false;
  var l1MirrorRotated = false;
  var lastInputMs = 0;
  var lastCardTouchMs = 0;
  var lastGlareClearState = false;
  var lastChimeHitState = false;
  var resumeClearAfterJournal = false;
  var continuousStopped = false;
  var modalRenderSkip = 0;

  function blurActiveControl() {
    var ae = document.activeElement;
    if (ae && ae !== document.body && typeof ae.blur === 'function') {
      ae.blur();
    }
  }

  var anim = {
    charge: 0,         // 0..1 (需稳态维持 1.2s)
    lastChargeStep: 0, // 玻璃琴 3 阶蓄能音步进 (0..3)
    scorchProgress: 0, // 0..1 (报纸超 1.5s 触发焦烟警示与回弹)
    hazardMeter: 0,    // 0..1 (通用隐患蓄满后触发 0.9s 三次缓动局部回弹)
    hazardFlash: 0,
    hazardCooldown: 0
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
    showNormal: false,
    touchCrosshair: { active: false, x: 0, y: 0, targetX: 0, targetY: 0 }
  };

  var toastTimer = 0;
  var toastKind = '';
  function clearToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = 0;
    }
    toastKind = '';
    if (toastEl) {
      toastEl.classList.remove('show', 'is-warn', 'is-danger');
      toastEl.textContent = '';
    }
    syncOpeningCue();
  }

  function showToast(msg, kind, durationMs) {
    if (!toastEl) return;
    toastKind = kind || 'info';
    toastEl.textContent = msg;
    toastEl.classList.remove('is-warn', 'is-danger');
    if (toastKind === 'warn') toastEl.classList.add('is-warn');
    else if (toastKind === 'danger') toastEl.classList.add('is-danger');
    toastEl.classList.add('show');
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
    var show = appMode === 'playing' &&
      activeLevel && activeLevel.id === 1 &&
      !l1MirrorRotated &&
      !hasOpenModal() &&
      !(toastEl && toastEl.classList.contains('show'));
    openingCueEl.classList.toggle('hidden', !show);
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
    '六大光学定律联奏'
  ];

  function cloneState(src) {
    var out = {};
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
    }
    return out;
  }

  function loadLevel(idx) {
    currentLevelIdx = Optics.clamp(idx, 0, LevelsMod.LEVELS.length - 1);
    activeLevel = LevelsMod.LEVELS[currentLevelIdx];
    state = cloneState(activeLevel.initialState);
    selectedIdx = 0;
    levelClearedOnce = false;
    levelHadHazard = false;
    levelUsedGuide = false;
    l1MirrorRotated = false;
    lastInputMs = 0;
    lastCardTouchMs = 0;
    lastGlareClearState = false;
    lastChimeHitState = false;
    anim.charge = 0;
    anim.lastChargeStep = 0;
    anim.scorchProgress = 0;
    anim.hazardMeter = 0;
    anim.hazardFlash = 0;
    anim.hazardCooldown = 0;
    resumeClearAfterJournal = false;
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;

    sandboxBar.classList.add('hidden');
    btnLevels.textContent = '关 ' + activeLevel.id + '/8';
    levelTitleEl.textContent = activeLevel.shortTitle + ' · ' + activeLevel.title;
    missionTextEl.textContent = activeLevel.mission;
    telLawEl.textContent = LAW_NAMES[currentLevelIdx] || '几何光学';

    renderer.invalidateBg();
    retraceAndSyncUI();
    resizeViewport();
    syncOpeningCue();
  }

  var sandboxCounter = 10;
  function enterSandbox() {
    appMode = 'sandbox';
    appEl.classList.remove('mode-title');
    titleOverlay.classList.add('hidden');
    hideAllModals();
    activeLevel = LevelsMod.createSandboxLevel();
    state = cloneState(activeLevel.initialState);
    selectedIdx = 0;
    levelClearedOnce = false;
    l1MirrorRotated = true;
    anim.charge = 0;
    anim.lastChargeStep = 0;
    anim.scorchProgress = 0;
    anim.hazardMeter = 0;
    resumeClearAfterJournal = false;
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;

    sandboxBar.classList.remove('hidden');
    btnLevels.textContent = '选关';
    levelTitleEl.textContent = '自由光影窗台 · 沙盒实验室';
    missionTextEl.textContent = activeLevel.mission;
    telLawEl.textContent = '自由组合光学实验';

    renderer.invalidateBg();
    retraceAndSyncUI();
    resizeViewport();
    syncOpeningCue();
  }

  function addSandboxItem(kind) {
    if (!activeLevel.isSandbox || activeLevel.items.length >= 9) {
      showToast('窗台摆件已满，可先撤除再添新件');
      return;
    }
    sandboxCounter++;
    var id = 'sb_' + sandboxCounter;
    var cx = 110 + ((sandboxCounter * 43) % 150);
    var cy = 120 + ((sandboxCounter * 67) % 240);
    var item;
    if (kind === 'mirror') {
      item = { id: id, name: '梳妆圆镜', kind: 'mirror', railType: 'free', x: cx, y: cy, angKey: id + '_a', angDefault: 35, halfLen: 34, rotatable: true, movable: true };
      state[id + '_a'] = 35;
    } else if (kind === 'waterBall') {
      item = { id: id, name: '透明圆水球', kind: 'waterBall', railType: 'free', x: cx, y: cy, fillKey: id + '_f', fillDefault: true, radius: 34, rotatable: false, movable: true, toggleWater: true };
      state[id + '_f'] = true;
    } else if (kind === 'prism') {
      item = { id: id, name: '重火石三棱镜', kind: 'prism', railType: 'free', x: cx, y: cy, side: 56, angKey: id + '_a', angDefault: 36, rotatable: true, movable: true };
      state[id + '_a'] = 36;
    } else if (kind === 'polarizer') {
      item = { id: id, name: '偏振滤光片', kind: 'polarizer', railType: 'free', x: cx, y: cy, length: 58, segAngleDeg: 90, role: 1, angKey: id + '_a', angDefault: 45, rotatable: true, movable: true };
      state[id + '_a'] = 45;
    } else {
      item = { id: id, name: '遮光黑卡', kind: 'card', railType: 'free', x: cx, y: cy, height: 24, rotatable: false, movable: true };
    }
    activeLevel.items.push(item);
    selectedIdx = activeLevel.items.length - 1;
    audio.playWoodTap();
    retraceAndSyncUI();
  }

  function removeSelectedSandboxItem() {
    if (!activeLevel.isSandbox || activeLevel.items.length <= 1) return;
    activeLevel.items.splice(selectedIdx, 1);
    selectedIdx = Math.max(0, selectedIdx - 1);
    audio.playWoodTap();
    retraceAndSyncUI();
  }

  // ==================== 6. 追踪求解与黄铜控制坞同步 ====================
  function retraceAndSyncUI() {
    if (activeLevel && activeLevel.id === 1 && !l1MirrorRotated && state.m1_ang !== undefined) {
      if (Math.abs(state.m1_ang - activeLevel.initialState.m1_ang) >= 0.2) {
        l1MirrorRotated = true;
      }
    }
    Optics.traceScene(activeLevel, state, traceResult);
    uiOverlay.selectedIdx = selectedIdx;
    uiOverlay.showNormal = showNormal;
    syncDockUI();
    syncTelemetryUI();
    syncOpeningCue();
  }

  function getSelectedItem() {
    return activeLevel.items[selectedIdx] || null;
  }

  var DOCK_SHORT_NAMES = {
    '高窗反光镜': '反光镜',
    '中左圆镜': '圆镜',
    '窗边圆镜': '圆镜',
    '上左圆镜': '圆镜',
    '上左主镜': '主镜',
    '矿泉水瓶': '水瓶',
    '遮光黑卡': '黑卡',
    '透明圆水球': '圆水球',
    '上层玻璃砖槽': '上砖槽',
    '下层玻璃砖槽': '下砖槽',
    '玻璃砖水槽': '玻璃槽',
    '鱼缸换水栓': '换水栓',
    '重火石三棱镜': '三棱镜',
    '偏振墨镜片': '墨镜片',
    '调光检偏片': '检偏片',
    '偏振滤光片': '偏振片'
  };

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
        step: 0.25,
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

  function syncVernierSlider(info) {
    var norm = Optics.clamp((info.val - info.min) / Math.max(1e-5, info.max - info.min), 0, 1);
    vernierFillEl.style.width = (norm * 100).toFixed(1) + '%';
    vernierThumbEl.style.left = (norm * 100).toFixed(1) + '%';
    if (vernierMinLblEl) vernierMinLblEl.textContent = info.minLbl;
    if (vernierMaxLblEl) vernierMaxLblEl.textContent = info.maxLbl;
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
      vernierInputEl.setAttribute('aria-valuetext', info.valueText || valFixed);
    }
    btnRotLeft.classList.toggle('is-limit', !info.wrap && info.val <= info.min + 1e-4);
    btnRotRight.classList.toggle('is-limit', !info.wrap && info.val >= info.max - 1e-4);
  }

  function syncDockUI() {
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
      dockReadoutEl.textContent = idxTag + dockName + '·' + (bFilled ? '满水' : '空球') + ' ' + pctBall + '%';
      ctrlContinuousEl.classList.remove('hidden');
      btnWater.classList.remove('hidden');
      btnWater.classList.add('is-compact');
      btnWater.style.flex = '';
      btnWater.textContent = bFilled ? '放水' : '注水';
      btnWater.setAttribute('aria-pressed', bFilled ? 'true' : 'false');
      btnWater.classList.toggle('is-filled', bFilled);
      btnRotLeft.textContent = info.leftTxt;
      btnRotRight.textContent = info.rightTxt;
      syncVernierSlider(info);
    } else if (info) {
      dockReadoutEl.textContent = idxTag + dockName + ' · ' + info.label;
      ctrlContinuousEl.classList.remove('hidden');
      btnWater.classList.add('hidden');
      btnWater.classList.remove('is-compact');
      btnWater.style.flex = '';
      btnRotLeft.textContent = info.leftTxt;
      btnRotRight.textContent = info.rightTxt;
      syncVernierSlider(info);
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
      var s3 = (!levelUsedGuide && traceResult.chimeHit) ? '★' : '☆';
      starStripEl.textContent = s1 + ' ' + s2 + ' ' + s3;
    } else {
      var saved = progress.stars[String(activeLevel.id)] || 0;
      starStripEl.textContent = (saved >= 1 ? '★' : '☆') + ' ' + (saved >= 2 ? '★' : '☆') + ' ' + (saved >= 3 ? '★' : '☆');
    }
  }

  function syncTelemetryUI() {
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
      telGoalEl.textContent = traceResult.mainTargetHit ? '八音盒正在蓄能' : '上空下满破全反';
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
      telGoalEl.textContent = traceResult.mainTargetHit ? '真钥匙正在蓄能' : '避开河豚瞄真钥匙';
    } else if (mode === 'l6_prism') {
      if (!tel.prismHit) {
        telAngleEl.textContent = '棱镜尚无光入射';
      } else {
        telAngleEl.textContent = '棱镜倾角 ' + (state.p_rot || 0).toFixed(1) + '° · 入射 ' + tel.prismIncDeg.toFixed(1) + '°';
      }
      telMediumEl.textContent = '重火石 1.72 至 1.76';
      telGoalEl.textContent = traceResult.badBoxHit
        ? '绿/蓝光入箱 · 移黑卡遮挡'
        : ((traceResult.redBoxHit ? '红光入箱' : '待分红光') + ' · ' + (traceResult.algaeBlueHit ? '蓝光照藻' : '待引蓝光'));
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
    } else if (mode === 'l8_finale') {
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

    // 同步移动端实时光学读数条
    if (mobTelAngleEl) {
      mobTelAngleEl.textContent = telAngleEl.textContent;
      mobTelAngleEl.classList.toggle('is-brewster', isBrewster);
    }
    if (mobTelMediumEl) {
      mobTelMediumEl.textContent = telMediumEl.textContent;
    }
  }

  // ==================== 7. 精确参数步进调整 ====================
  function adjustSelected(deltaSign, fine, stepMult) {
    var item = getSelectedItem();
    if (!item) return;
    cancelRebound();
    state._touched = true;
    lastInputMs = performance.now();
    if (item.kind === 'card') lastCardTouchMs = lastInputMs;
    var mult = stepMult || 1.0;
    if (item.rotatable) {
      var step = (fine ? 0.25 : 1.0) * mult;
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
      audio.playBrassClick();
    } else if (item.pressureControl) {
      var stepV = (fine ? 1.0 : 3.0) * mult;
      state[item.v0Key] = Optics.clamp((state[item.v0Key] || item.v0Default) + deltaSign * stepV, item.v0Min, item.v0Max);
      audio.playBrassClick();
    } else if (item.railType === 'horiz') {
      var stepX = (fine ? 1.5 : 4.0) * mult;
      state[item.xKey] = Optics.clamp((state[item.xKey] || item.xDefault) + deltaSign * stepX, item.minX, item.maxX);
      audio.playBrassClick();
    } else if (item.railType === 'vert') {
      var stepY = (fine ? 1.0 : 3.0) * mult;
      state[item.yKey] = Optics.clamp((state[item.yKey] || item.yDefault) + deltaSign * stepY, item.minY, item.maxY);
      audio.playBrassClick();
    }
    retraceAndSyncUI();
  }

  function toggleSelectedWater(allowFallback) {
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
    cancelRebound();
    state._touched = true;
    var next = !state[item.fillKey];
    state[item.fillKey] = next;
    audio.playWaterPour(next);
    retraceAndSyncUI();
  }

  function cycleItem(dir) {
    if (!activeLevel.items.length) return;
    selectedIdx = (selectedIdx + dir + activeLevel.items.length) % activeLevel.items.length;
    audio.playWoodTap();
    retraceAndSyncUI();
  }

  // ==================== 8. 画布多指隔离交互 (1:1 直控旋镜 + 关键光学角 ±1.5° 柔和吸附 + 64px 准星) ====================
  var drag = {
    pointerId: -1,
    mode: '', // 'move' | 'rotate'
    itemIdx: -1,
    lastAngle: 0,
    rawAngle: 0,
    hasAngle: false,
    snappedKey: null,
    offsetX: 0,
    offsetY: 0,
    accumClickDeg: 0,
    isTouch: false
  };

  function getKeyOpticalAngles(level, item, curState) {
    if (!item || !item.rotatable) return [];
    if (level.isSandbox) return [0, 45, 90, -45];
    if (item.kind === 'polarizer') {
      if (item.role === 1) return [0, 90];
      if (item.role === 2) return [45, 135];
      return [0, 45, 90, 135];
    }
    if (level.id === 1 && item.id === 'm1' && level.sources[0] && level.targets[0]) {
      var mp = Optics.getItemPos(item, curState);
      var src = level.sources[0];
      var tgt = level.targets[0];
      var inDeg = Math.atan2(mp.y - src.y, mp.x - src.x) * Optics.RAD;
      var outDeg = Math.atan2(tgt.y - mp.y, tgt.x - mp.x) * Optics.RAD;
      return [Math.round(((inDeg + outDeg) * 0.5) * 10) / 10];
    }
    if (level.verifiedSolution && level.verifiedSolution[item.angKey] !== undefined) {
      return [level.verifiedSolution[item.angKey]];
    }
    return [];
  }

  function applyGentleOpticalSnap(rawAng, keyAngles, isPolarizer) {
    if (!keyAngles || !keyAngles.length) return { ang: rawAng, snapped: null };
    var bestKey = null;
    var bestDiff = 999;
    for (var i = 0; i < keyAngles.length; i++) {
      var ka = keyAngles[i];
      var d = rawAng - ka;
      if (isPolarizer) {
        d = ((d + 90) % 180 + 180) % 180 - 90;
      }
      var ad = Math.abs(d);
      if (ad <= 1.5 && ad < bestDiff) {
        bestDiff = ad;
        bestKey = ka;
      }
    }
    if (bestKey === null) return { ang: rawAng, snapped: null };
    if (bestDiff <= 0.75) {
      return { ang: bestKey, snapped: bestKey };
    }
    // 0.75°..1.5° 平滑柔和过渡，脱离吸附丝滑无卡顿
    var t = (bestDiff - 0.75) / 0.75;
    var diffSigned = rawAng - bestKey;
    if (isPolarizer) {
      diffSigned = ((diffSigned + 90) % 180 + 180) % 180 - 90;
    }
    return { ang: bestKey + diffSigned * t, snapped: bestKey };
  }

  function findHitItem(lx, ly) {
    var bestIdx = -1;
    var bestD = 50;
    for (var i = 0; i < activeLevel.items.length; i++) {
      var it = activeLevel.items[i];
      var p = Optics.getItemPos(it, state);
      var d = Math.hypot(lx - p.x, ly - p.y);
      var hitR = it.kind === 'waterBall' ? 42 : (it.kind === 'glassTank' ? 44 : 34);
      if (d < hitR && d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function startCanvasRotate(e, idx, it, pt, cp) {
    cancelRebound();
    blurActiveControl();
    var r0 = Math.hypot(pt.x - cp.x, pt.y - cp.y);
    drag.pointerId = e.pointerId;
    drag.mode = 'rotate';
    drag.itemIdx = idx;
    drag.hasAngle = r0 >= 6;
    drag.lastAngle = drag.hasAngle ? (Math.atan2(pt.y - cp.y, pt.x - cp.x) * Optics.RAD) : 0;
    drag.rawAngle = state[it.angKey] !== undefined ? state[it.angKey] : it.angDefault;
    drag.snappedKey = null;
    drag.accumClickDeg = 0;
    drag.isTouch = (e.pointerType === 'touch');
    if (it.kind === 'polarizer') audio.notifyPolarizerTouch();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (appMode !== 'playing' && appMode !== 'sandbox') return;
    audio.unlock();
    blurActiveControl();
    if (drag.pointerId !== -1) return; // 主指针锁定，屏蔽多余手指

    var pt = clientToLogical(e.clientX, e.clientY);
    var curItem = getSelectedItem();

    // 1. 当前选中可旋器件：固定件全身/刻度环(<=78px)直控旋转；可滑移圆镜中心(<=14px)滑槽、外侧镜缘与刻度环(14..78px)直控旋转
    if (curItem && curItem.rotatable) {
      var cp = Optics.getItemPos(curItem, state);
      var distC = Math.hypot(pt.x - cp.x, pt.y - cp.y);
      var minRotR = curItem.movable ? 14 : 0;
      if (distC >= minRotR && distC <= 78) {
        startCanvasRotate(e, selectedIdx, curItem, pt, cp);
        return;
      }
    }

    // 2. 点击器件本体：选中并进入拖拽/旋转（纯注放水器件仅选中，绝不顺手触发注水/放水）
    var hit = findHitItem(pt.x, pt.y);
    if (hit >= 0) {
      var changed = (hit !== selectedIdx);
      selectedIdx = hit;
      var it = activeLevel.items[hit];
      if (changed) audio.playWoodTap();

      if (it.toggleWater && !it.movable && !it.rotatable) {
        retraceAndSyncUI();
        return;
      }

      var p0 = Optics.getItemPos(it, state);
      var distHit = Math.hypot(pt.x - p0.x, pt.y - p0.y);
      if (it.rotatable && (!it.movable || distHit > 14)) {
        startCanvasRotate(e, hit, it, pt, p0);
      } else if (it.movable) {
        cancelRebound();
        drag.pointerId = e.pointerId;
        drag.mode = 'move';
        drag.itemIdx = hit;
        drag.offsetX = p0.x - pt.x;
        drag.offsetY = p0.y - pt.y;
        drag.isTouch = (e.pointerType === 'touch');
        if (drag.isTouch) {
          uiOverlay.touchCrosshair.active = true;
          uiOverlay.touchCrosshair.x = pt.x;
          uiOverlay.touchCrosshair.y = pt.y;
          uiOverlay.touchCrosshair.targetX = p0.x;
          uiOverlay.touchCrosshair.targetY = p0.y;
        }
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      retraceAndSyncUI();
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (drag.pointerId !== e.pointerId) return;
    var item = activeLevel.items[drag.itemIdx];
    if (!item) return;
    var pt = clientToLogical(e.clientX, e.clientY);
    state._touched = true;
    lastInputMs = performance.now();
    if (item.kind === 'card') lastCardTouchMs = lastInputMs;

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

      // 1:1 顺滑跟手（仅在手指远拉 >96px 时平滑过渡到精密微调）
      var stepScale = r > 96 ? (96 / r) : 1.0;
      var applied = diff * stepScale;
      var rawNext = drag.rawAngle + applied;
      if (item.kind === 'polarizer') {
        rawNext = Optics.normDeg(rawNext) % 180;
        audio.notifyPolarizerTouch();
      } else if (item.minAng !== undefined && item.maxAng !== undefined) {
        rawNext = Optics.clamp(rawNext, item.minAng, item.maxAng);
      } else {
        if (rawNext > 180) rawNext -= 360;
        if (rawNext < -180) rawNext += 360;
      }
      drag.rawAngle = rawNext;

      var finalAng = rawNext;
      if (!e.shiftKey) {
        var keyAngles = getKeyOpticalAngles(activeLevel, item, state);
        var snapRes = applyGentleOpticalSnap(rawNext, keyAngles, item.kind === 'polarizer');
        finalAng = snapRes.ang;
        if (snapRes.snapped !== null && snapRes.snapped !== drag.snappedKey) {
          audio.playBrassClick();
        }
        drag.snappedKey = snapRes.snapped;
      } else {
        drag.snappedKey = null;
      }

      if (item.kind === 'polarizer') {
        finalAng = Optics.normDeg(finalAng) % 180;
      } else if (item.minAng !== undefined && item.maxAng !== undefined) {
        finalAng = Optics.clamp(finalAng, item.minAng, item.maxAng);
      }
      state[item.angKey] = Math.round(finalAng * 100) / 100;
      drag.accumClickDeg += Math.abs(applied);
      if (drag.accumClickDeg >= 2.5) {
        drag.accumClickDeg = 0;
        audio.playBrassClick();
      }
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
      if (drag.isTouch) {
        var np = Optics.getItemPos(item, state);
        uiOverlay.touchCrosshair.active = true;
        uiOverlay.touchCrosshair.x = pt.x;
        uiOverlay.touchCrosshair.y = pt.y;
        uiOverlay.touchCrosshair.targetX = np.x;
        uiOverlay.touchCrosshair.targetY = np.y;
      }
      retraceAndSyncUI();
    }
  });

  function clearCanvasDrag(e) {
    if (e && e.pointerId !== undefined && drag.pointerId !== -1 && e.pointerId !== drag.pointerId) return;
    if (drag.pointerId !== -1) {
      try { canvas.releasePointerCapture(drag.pointerId); } catch (_) {}
    }
    drag.pointerId = -1;
    drag.mode = '';
    drag.hasAngle = false;
    drag.snappedKey = null;
    uiOverlay.touchCrosshair.active = false;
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
    var item = getSelectedItem();
    var info = getItemRangeInfo(item);
    if (!info || isNaN(rawVal)) return;
    var val = Optics.clamp(rawVal, info.min, info.max);
    cancelRebound();
    state._touched = true;
    lastInputMs = performance.now();
    if (item.kind === 'card') lastCardTouchMs = lastInputMs;
    if (info.mode === 'angle') {
      state[item.angKey] = Math.round(val * 4) / 4;
      if (item.kind === 'polarizer') audio.notifyPolarizerTouch();
    } else if (info.mode === 'pressure') {
      state[item.v0Key] = Math.round(val * 2) / 2;
    } else if (info.mode === 'horiz') {
      state[item.xKey] = Math.round(val * 2) / 2;
    } else if (info.mode === 'vert') {
      state[item.yKey] = Math.round(val * 2) / 2;
    }
    audio.playBrassClick();
    retraceAndSyncUI();
  }

  function updateVernierFromClientX(clientX) {
    var item = getSelectedItem();
    var info = getItemRangeInfo(item);
    if (!info) return;
    var rect = vernierTrackEl.getBoundingClientRect();
    var ratio = Optics.clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    var val = info.min + ratio * (info.max - info.min);
    applyVernierValue(val);
  }

  var vernierTargetEl = vernierInputEl || vernierTrackEl;
  vernierTargetEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio.unlock();
    blurActiveControl();
    if (vernierPtr !== -1) return;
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
      blurActiveControl();
      lastDownMs = performance.now();
      if (holdPtrId !== -1) stopHoldRepeat();
      holdPtrId = e.pointerId;
      holdStartMs = lastDownMs;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      adjustSelected(sign, false);
      holdTimeout = setTimeout(function () {
        holdInterval = setInterval(function () {
          var held = performance.now() - holdStartMs;
          if (held > 700) {
            adjustSelected(sign, false, 1.5);
          } else {
            adjustSelected(sign, true, 2.0);
          }
        }, 45);
      }, 280);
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
        adjustSelected(sign, false);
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

  // 键盘桌面全等效控制（支持 Arrow / A / D / Q / E 旋角 + Space 控水 + Tab 换件 + Escape 关窗）
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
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
    if (!hasOpenModal() && appMode === 'clear') {
      appMode = 'playing';
    }
    syncOpeningCue();
  }

  function openLevelsModal() {
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    resumeClearAfterJournal = false;
    hideAllModals();
    var grid = document.getElementById('level-grid');
    grid.innerHTML = '';
    for (var i = 0; i < LevelsMod.LEVELS.length; i++) {
      (function (idx, lv) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-card' + (idx === currentLevelIdx && !activeLevel.isSandbox ? ' is-current' : '');
        var earned = progress.stars[String(lv.id)] || 0;
        var starsTxt = (earned >= 1 ? '★' : '☆') + (earned >= 2 ? '★' : '☆') + (earned >= 3 ? '★' : '☆');
        btn.innerHTML = '<div class="lv-card-top"><span>第 ' + lv.id + ' 关</span><span>' + starsTxt + '</span></div>' +
          '<div class="lv-card-name">' + lv.title + '</div>';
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
        var stTxt = st === 'cleared' ? '已启封' : (st === 'preview' ? '预读' : '待解锁');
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
    renderJournalPage(pageIdx !== undefined ? pageIdx : currentLevelIdx);
    modalJournal.classList.remove('hidden');
    syncOpeningCue();
  }

  function openGradModal() {
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    resumeClearAfterJournal = false;
    hideAllModals();
    var totalStars = 0;
    var zeroCount = 0;
    for (var i = 1; i <= 8; i++) {
      totalStars += (progress.stars[String(i)] || 0);
      if (progress.zeroHaz[String(i)]) zeroCount++;
    }
    document.getElementById('grad-stats').innerHTML =
      '<div class="grad-stat"><div class="grad-num">' + totalStars + '/24</div><div class="grad-lbl">累计星章</div></div>' +
      '<div class="grad-stat"><div class="grad-num">' + zeroCount + '/8</div><div class="grad-lbl">零险稳控关</div></div>' +
      '<div class="grad-stat"><div class="grad-num">' + Math.max(6, progress.bestChain) + '</div><div class="grad-lbl">最长光路链</div></div>';
    modalGrad.classList.remove('hidden');
    syncOpeningCue();
  }

  function buildAchievedReadout() {
    var tel = traceResult.telemetry;
    var mode = activeLevel.evalMode;
    if (mode === 'l1_mirror') {
      return '本次实测：圆镜倾角 ' + (state.m1_ang || 0).toFixed(1) + '° · 入射角 ' + tel.incDeg.toFixed(1) + '° = 反射角 ' + tel.refDeg.toFixed(1) + '°';
    }
    if (mode === 'l2_ball') {
      return '本次实测：反光镜 ' + (state.m1_ang || 0).toFixed(1) + '° · 汇聚光线 ' + Optics.clamp(tel.focusCount, 0, 13) + '/13 道';
    }
    if (mode === 'l3_tir') {
      return '本次实测：圆镜 ' + (state.m1_ang || 0).toFixed(1) + '° · 玻璃斜边入射 ' + tel.tankIncDeg.toFixed(1) + '°（临界角 ' + tel.tankCritDeg.toFixed(1) + '°）';
    }
    if (mode === 'l4_stream') {
      return '本次实测：圆镜 ' + (state.m1_ang || 0).toFixed(1) + '° · 水柱全反 ' + tel.streamBounces + ' 次（最小角 ' + tel.streamMinInc.toFixed(1) + '°）';
    }
    if (mode === 'l5_fish') {
      return '本次实测：圆镜 ' + (state.m1_ang || 0).toFixed(1) + '° · 水面入射 ' + tel.waterIncDeg.toFixed(1) + '° → 折射 ' + tel.waterRefDeg.toFixed(1) + '°';
    }
    if (mode === 'l6_prism') {
      return '本次实测：三棱镜倾角 ' + (state.p_rot || 0).toFixed(1) + '° · 入射 ' + tel.prismIncDeg.toFixed(1) + '° · 黑卡拦绿护箱';
    }
    if (mode === 'l7_polar') {
      var polA = Optics.normDeg(state.polA_ang || 0) % 180;
      var polB = Optics.normDeg(state.polB_ang || 0) % 180;
      return '本次实测：水面入射 ' + tel.waterIncDeg.toFixed(1) + '° · 墨镜 ' + polA.toFixed(1) + '°（眩光 ' + tel.glarePct.toFixed(1) + '%）· 检偏 ' + polB.toFixed(1) + '°（幽兰 ' + Math.round(tel.orchidPct) + '%）';
    }
    if (mode === 'l8_finale') {
      var pol8 = Optics.normDeg(state.pol_ang || 0) % 180;
      return '本次实测：三棱镜 ' + (state.p_rot || 0).toFixed(1) + '° · 检偏 ' + pol8.toFixed(1) + '°（幽兰 ' + Math.round(tel.orchidPct) + '%）· 四宝齐明 4/4';
    }
    return '';
  }

  function triggerLevelClear() {
    if (levelClearedOnce || activeLevel.isSandbox) return;
    levelClearedOnce = true;
    appMode = 'clear';
    cancelRebound();
    clearToast();
    audio.stopContinuous();
    continuousStopped = true;
    audio.playClearChord();

    var s1 = true;
    var s2 = !levelHadHazard;
    var s3 = (!levelUsedGuide && traceResult.chimeHit);
    var starCount = (s1 ? 1 : 0) + (s2 ? 1 : 0) + (s3 ? 1 : 0);

    var idKey = String(activeLevel.id);
    progress.stars[idKey] = Math.max(progress.stars[idKey] || 0, starCount);
    if (s2) progress.zeroHaz[idKey] = true;
    progress.unlockedMax = Math.max(progress.unlockedMax, Math.min(8, activeLevel.id + 1));
    progress.bestChain = Math.max(progress.bestChain, traceResult.maxChainDepth);
    saveProgress();

    document.getElementById('clear-title').textContent = activeLevel.shortTitle + ' · ' + activeLevel.title;
    document.getElementById('clear-stars').innerHTML =
      '<span class="star-pill earned">★ 引光达标</span>' +
      '<span class="star-pill' + (s2 ? ' earned' : '') + '">' + (s2 ? '★' : '☆') + ' 零险稳控</span>' +
      '<span class="star-pill' + (s3 ? ' earned' : '') + '">' + (s3 ? '★' : '☆') + ' 余光巧手</span>';
    if (clearAchievedEl) clearAchievedEl.textContent = buildAchievedReadout();
    document.getElementById('clear-takeaway').textContent = activeLevel.takeaway;

    var btnNext = document.getElementById('btn-next-level');
    btnNext.textContent = currentLevelIdx < LevelsMod.LEVELS.length - 1 ? '下一关' : '领取结业印章';
    modalClear.classList.remove('hidden');
    syncOpeningCue();
  }

  // 按钮事件绑定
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
    resumeClearAfterJournal = false;
    openJournalModal(currentLevelIdx);
  });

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
    if (activeLevel.isSandbox) {
      enterSandbox();
    } else {
      loadLevel(currentLevelIdx);
    }
  });

  document.getElementById('btn-open-journal-clear').addEventListener('click', function () {
    audio.playPageFlip();
    resumeClearAfterJournal = true;
    openJournalModal(currentLevelIdx);
  });
  document.getElementById('btn-replay').addEventListener('click', function () {
    audio.playWoodTap();
    resumeClearAfterJournal = false;
    hideAllModals();
    appMode = 'playing';
    loadLevel(currentLevelIdx);
  });
  document.getElementById('btn-next-level').addEventListener('click', function () {
    audio.playWoodTap();
    resumeClearAfterJournal = false;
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
    cat: '预警：镜光正晃向午睡橘猫，快移开（{s}秒后自动救援并扣零险星）',
    newspaper: '预警：水球焦斑正烤热旧报纸，快移开（{s}秒后自动救援并扣零险星）',
    dove: '预警：干槽全反射正惊扰白鸽，快点选下槽并点注水或调角（{s}秒后自动救援并扣零险星）',
    leak: '预警：水柱曲率过急漏光，快增压（{s}秒后自动救援并扣零险星）',
    overflow: '预警：水柱正冲向插座盒，快减压（{s}秒后自动救援并扣零险星）',
    puffer: '预警：折射光正照向河豚，快抬平圆镜（{s}秒后自动救援并扣零险星）',
    overexpose: '预警：绿/蓝光正照进暗箱，快下移黑卡遮挡（{s}秒后自动救援并扣零险星）',
    orchid_bright: '预警：幽兰光照过强，快旋转检偏片（{s}秒后自动救援并扣零险星）'
  };

  var HAZARD_TIPS = {
    cat: '镜光晃醒午睡橘猫，圆镜已自动退开（已扣除本关零险星）',
    newspaper: '水球焦斑烤热旧报纸，已自动挪离水球（已扣除本关零险星）',
    dove: '下槽干着全反惊起白鸽，圆镜已自动轻回（已扣除本关零险星）',
    leak: '水柱急弯跌破 48.6° 漏光，已自动轻调水压（已扣除本关零险星）',
    overflow: '水柱冲向防溅插座盒，已自动收缓水压（已扣除本关零险星）',
    puffer: '光斜入水照醒鼓腮河豚，圆镜已自动退开（已扣除本关零险星）',
    overexpose: '高能绿/蓝光令相纸过曝，三棱镜已自动退开（已扣除本关零险星）',
    orchid_bright: '透光超七成晒蔫幽兰，检偏片已自动回柔（已扣除本关零险星）'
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

  // 为引发隐患的单一摆件计算安全局部回弹目标（0.9s 三次缓动，绝不清空整桌光路，绝不误送通关）
  function startLocalRebound(haz) {
    if (rebound.active || drag.pointerId !== -1 || vernierPtr !== -1) return;
    var key = '';
    var toVal = 0;
    if (haz === 'cat' && state.m1_ang !== undefined) {
      key = 'm1_ang';
      toVal = Optics.clamp(state.m1_ang - 12.0, 0, 90);
    } else if (haz === 'newspaper' && state.ball_x !== undefined) {
      var candX = Optics.clamp(state.ball_x - 36, 120, 224);
      if (isSafeReboundTarget('ball_x', candX)) {
        key = 'ball_x';
        toVal = candX;
      } else {
        key = 'ball_x';
        toVal = 120;
      }
    } else if (haz === 'dove' && state.m1_ang !== undefined) {
      key = 'm1_ang';
      toVal = activeLevel.initialState.m1_ang;
    } else if (haz === 'overflow' && state.v0 !== undefined) {
      key = 'v0';
      toVal = activeLevel.id === 8 ? 127.0 : 122.5;
    } else if (haz === 'leak' && state.v0 !== undefined) {
      key = 'v0';
      if (activeLevel.id === 8) {
        toVal = 127.0;
      } else {
        toVal = isSafeReboundTarget('v0', 75.0) ? 75.0 : 122.5;
      }
    } else if (haz === 'puffer' && state.m1_ang !== undefined) {
      key = 'm1_ang';
      var candPuf = Optics.clamp(state.m1_ang + 8.0, 15, 75);
      toVal = isSafeReboundTarget('m1_ang', candPuf) ? candPuf : 31.0;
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
    if (!lastTime) lastTime = now;
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    var modalOpen = hasOpenModal();
    if (appMode === 'playing' && !modalOpen) {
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

      // 2. 自动救援前清晰预警（倒计时读秒+画布预警环，玩家及时避让可保全零险星；满条才扣星并柔和局部回弹）
      if (anim.hazardCooldown > 0) anim.hazardCooldown -= dt;
      var haz = traceResult.hazardType;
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
          audio.playHazardFoley(haz);
          showToast(HAZARD_TIPS[haz] || '光路出现居家隐患，已自动退回安全位（已扣除零险星）', 'danger', 3200);
          startLocalRebound(haz);
        } else if (anim.hazardMeter >= 0.20) {
          var remSec = Math.max(1, Math.ceil((1 - anim.hazardMeter) * hazDur));
          var tpl = HAZARD_PREWARN[haz] || '预警：光路正靠近隐患，快移开（{s}秒后自动救援并扣零险星）';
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

      // 3. 目标达标 1.2s 稳态蓄能 + 玻璃琴 3 阶蓄能音（25% / 50% / 75%，防手滑扫过误判）
      if (traceResult.mainTargetHit && !haz) {
        if (toastKind === 'danger' || toastKind === 'warn') clearToast();
        anim.charge = Math.min(1, anim.charge + dt / 1.2);
        var stepNow = anim.charge >= 0.75 ? 3 : (anim.charge >= 0.50 ? 2 : (anim.charge >= 0.25 ? 1 : 0));
        if (stepNow > anim.lastChargeStep && anim.charge < 1) {
          audio.playChargeStep(stepNow - 1);
          anim.lastChargeStep = stepNow;
        }
        if (anim.charge >= 1) {
          triggerLevelClear();
        }
      } else {
        anim.charge = Math.max(0, anim.charge - dt * 1.8);
        if (anim.charge < 0.08) anim.lastChargeStep = 0;
      }

      // 4. 连续音频调制（水流、水流弯曲漏光溅水支路、焦灼嘶嘶声、偏振两级门控柔燥与清音）
      var glareClearNow = activeLevel.evalMode === 'l7_polar' && traceResult.glareHitPainting && traceResult.glareResidual <= 0.03;
      audio.updateContinuous({
        chargeProgress: anim.charge,
        streamActive: activeLevel.evalMode === 'l4_stream' || (activeLevel.evalMode === 'l8_finale' && !!state.tank_filled),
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
        renderer.render(ctx, view, activeLevel, state, traceResult, anim, uiOverlay, dt * 3, elapsed);
      }
    } else {
      modalRenderSkip = 0;
      renderer.render(ctx, view, activeLevel, state, traceResult, anim, uiOverlay, dt, elapsed);
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || isBackgroundPaused) return;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = 0;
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
  resizeViewport();
  loadLevel(0);
  startLoop();
})();

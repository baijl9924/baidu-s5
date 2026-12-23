(function (global) {
  'use strict';

  var SW = (global.SW = global.SW || {});

  function getSafeStorage() {
    var mem = new Map();
    var nativeStore = null;
    try {
      var probe = '__sw_s5_probe__';
      global.localStorage.setItem(probe, '1');
      global.localStorage.removeItem(probe);
      nativeStore = global.localStorage;
    } catch (_) {
      nativeStore = null;
    }
    return {
      get: function (key, fallback) {
        try {
          var v = nativeStore ? nativeStore.getItem(key) : mem.get(key);
          return v === undefined || v === null ? fallback : v;
        } catch (_) {
          return mem.has(key) ? mem.get(key) : fallback;
        }
      },
      set: function (key, val) {
        mem.set(key, String(val));
        if (!nativeStore) return false;
        try {
          nativeStore.setItem(key, String(val));
          return true;
        } catch (_) {
          return false;
        }
      }
    };
  }

  function bindS5Lifecycle(hooks) {
    var bgPaused = false;
    function handlePause() {
      if (bgPaused) return;
      bgPaused = true;
      hooks.onBackground();
    }
    function handleResume() {
      if (!bgPaused || document.hidden) return;
      bgPaused = false;
      hooks.onForeground();
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) handlePause();
      else handleResume();
    });
    global.addEventListener('pagehide', handlePause);
    global.addEventListener('blur', function (e) {
      if (e && e.target && e.target !== global) return;
      handlePause();
    });
    global.addEventListener('pageshow', handleResume);
    global.addEventListener('focus', handleResume);
  }

  function boot() {
    var storage = getSafeStorage();
    var canvas = document.getElementById('game-canvas');
    var stageEl = document.getElementById('stage');
    var hudTop = document.getElementById('hud-top');
    var hudTime = document.getElementById('hud-time');
    var hudScore = document.getElementById('hud-score');
    var hudSaved = document.getElementById('hud-saved');
    var hudTier = document.getElementById('hud-tier');
    var hudStamps = document.getElementById('hud-stamps');
    var stampDots = hudStamps ? hudStamps.querySelectorAll('.stamp-dot') : [];

    var overlayTitle = document.getElementById('overlay-title');
    var overlayPause = document.getElementById('overlay-pause');
    var overlayResult = document.getElementById('overlay-result');
    var gulpDock = document.getElementById('gulp-dock');
    var reportSheet = document.getElementById('report-sheet');
    var resultSnapCanvas = document.getElementById('result-snap');

    var btnStart = document.getElementById('btn-start');
    var btnGulp = document.getElementById('btn-gulp');
    var gulpHint = document.getElementById('gulp-hint');
    var btnPause = document.getElementById('btn-pause');
    var btnMute = document.getElementById('btn-mute');
    var btnResume = document.getElementById('btn-resume');
    var btnPauseRestart = document.getElementById('btn-pause-restart');
    var btnRestart = document.getElementById('btn-restart');

    var titleBest = document.getElementById('title-best');
    var pauseSummary = document.getElementById('pause-summary');
    var snapCaption = document.getElementById('snap-caption');
    var clinicSeal = document.getElementById('clinic-seal');
    var resNewRecord = document.getElementById('res-new-record');
    var resArchetype = document.getElementById('res-archetype');
    var resultGrade = document.getElementById('result-grade');
    var resultReason = document.getElementById('result-reason');
    var resScore = document.getElementById('res-score');
    var resLiters = document.getElementById('res-liters');
    var resSaved = document.getElementById('res-saved');
    var resTier = document.getElementById('res-tier');
    var resSpoils = document.getElementById('res-spoils');
    var resDiagnosis = document.getElementById('res-diagnosis');
    var resBest = document.getElementById('res-best');

    var bestScore = parseInt(storage.get('sw_best_score', '0'), 10) || 0;
    var bestLiters = parseFloat(storage.get('sw_best_liters', '0')) || 0;
    var savedMuted = storage.get('sw_muted', '0') === '1';
    SW.audio.initMutePreference(savedMuted);

    var state = SW.physics.createGameState();
    var renderer = SW.createRenderer(canvas);

    var rafId = 0;
    var lastFrameTs = 0;
    var isHiddenBg = false;
    var resultRendered = false;
    var tearTimeoutId = null;
    var sealTimeoutId = null;
    var isTearing = false;
    var resultLockUntil = 0;
    var pauseLockUntil = 0;

    // 缓存 HUD 文本，零无效 DOM 回流
    var lastHudTimeStr = '';
    var lastHudScoreStr = '';
    var lastHudSavedStr = '';
    var lastHudTierStr = '';
    var lastHudStamps = -1;
    var lastGulpClass = '';
    var lastGulpHintStr = '';
    var lastBeatScaleStr = '';

    // 解耦多指触控：横向滑动拍飞与按住灌水严格隔离 + 支持长按「吨！」/画布/空格灌水并在亮金区松手咽下
    var stagePointerId = null;
    var pointerIntent = 'NONE'; // 'NONE' | 'PENDING' | 'POUR' | 'SWIPE' | 'GULP'
    var pointerStartX = 0;
    var pointerStartY = 0;
    var pointerStartT = 0;
    var pointerStartMouth = 0;

    var gulpBtnPointerId = null;
    var gulpBtnMode = 'NONE'; // 'NONE' | 'POUR' | 'INSTANT_GULP'
    var gulpBtnStartT = 0;
    var pourKeyDown = false;

    var TRAIL_CAP = 24;
    var trailX = new Float32Array(TRAIL_CAP);
    var trailY = new Float32Array(TRAIL_CAP);
    var trailT = new Float64Array(TRAIL_CAP);
    var trailCount = 0;
    var trailHead = 0;
    var swipeLockUntil = 0;

    function blurActiveElement() {
      try {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      } catch (_) {}
    }

    function clearAllInputs() {
      stagePointerId = null;
      pointerIntent = 'NONE';
      gulpBtnPointerId = null;
      gulpBtnMode = 'NONE';
      pourKeyDown = false;
      state.pourHeld = false;
      state.requireRepress = false;
      btnGulp.classList.remove('is-pressed');
    }

    function isAnyPourHeld() {
      return pourKeyDown || pointerIntent === 'POUR' || gulpBtnMode === 'POUR';
    }

    function refreshBestLabels() {
      var str = '历史最高：' + bestScore + '分 · 最高纪录：' + bestLiters.toFixed(1) + 'L';
      if (titleBest) titleBest.textContent = str;
    }
    refreshBestLabels();

    function syncMuteButton() {
      var muted = SW.audio.isMuted();
      btnMute.textContent = muted ? '静' : '声';
      btnMute.classList.toggle('is-muted', muted);
    }
    syncMuteButton();

    function showModeUI(mode) {
      overlayTitle.classList.toggle('is-hidden', mode !== 'TITLE');
      overlayPause.classList.toggle('is-hidden', mode !== 'PAUSED');
      overlayResult.classList.toggle('is-hidden', mode !== 'RESULT');
      hudTop.classList.toggle('is-hidden', mode === 'TITLE');
      gulpDock.classList.toggle('is-hidden', mode !== 'PLAYING');
    }
    showModeUI('TITLE');

    function syncHud(force) {
      if (!force && state.mode !== 'PLAYING') return;
      var tStr = state.timeLeft.toFixed(1) + '秒';
      if (tStr !== lastHudTimeStr) {
        lastHudTimeStr = tStr;
        hudTime.textContent = tStr;
      }
      var sStr = state.score + '分';
      if (sStr !== lastHudScoreStr) {
        lastHudScoreStr = sStr;
        hudScore.textContent = sStr;
      }
      var svStr = '省¥' + state.savedMoney;
      if (svStr !== lastHudSavedStr) {
        lastHudSavedStr = svStr;
        hudSaved.textContent = svStr;
      }
      var tierObj = SW.physics.getTier(state);
      var trStr = tierObj.badge + ' ' + tierObj.liters + 'L';
      if (trStr !== lastHudTierStr) {
        lastHudTierStr = trStr;
        hudTier.textContent = trStr;
      }
      if (state.stamps !== lastHudStamps) {
        lastHudStamps = state.stamps;
        for (var i = 0; i < stampDots.length; i++) {
          stampDots[i].classList.toggle('is-on', i < state.stamps);
          stampDots[i].classList.toggle('is-off', i >= state.stamps);
        }
      }

      // 「吨！」圆戳满度色阶（与判定严格同源动态黄金线）+ 灌水实时百分比 + 四分拍同步脉冲
      var mPct = SW.physics.getMouthPct(state.mouth);
      var goldMin = SW.physics.getGoldMin(state);
      var activelyPouring = state.pouring || state.pourHeld || gulpBtnMode === 'POUR';
      var gCls = 'gulp-stamp';
      var gSub = '按住灌水';
      if (mPct >= 97) {
        gCls += ' is-godlike';
        gSub = activelyPouring ? '贴边松手!' : '贴边!';
      } else if (mPct >= goldMin) {
        gCls += ' is-golden';
        gSub = activelyPouring ? '松手咽下!' : '黄金咽下';
      } else if (activelyPouring) {
        gCls += ' is-pouring';
        gSub = mPct > 0 ? (mPct + '%灌水') : '举桶中…';
      } else if (state.gulpCooldown > 0.05) {
        gCls += ' is-cooldown';
        gSub = '缓气';
      }
      if (gulpBtnPointerId !== null && mPct < goldMin && !activelyPouring) gCls += ' is-pressed';
      if (gCls !== lastGulpClass) {
        lastGulpClass = gCls;
        btnGulp.className = gCls;
      }
      if (gSub !== lastGulpHintStr) {
        lastGulpHintStr = gSub;
        gulpHint.textContent = gSub;
      }

      if (state.mode === 'PLAYING' && gulpBtnPointerId === null) {
        var beat = SW.audio.getBeatState();
        var rawSc = 1 + beat.pulse * (mPct >= goldMin ? 0.085 : 0.045);
        var qSc = Math.round(rawSc * 50) / 50;
        var scStr = qSc.toFixed(2);
        if (scStr !== lastBeatScaleStr) {
          lastBeatScaleStr = scStr;
          btnGulp.style.setProperty('--beat-scale', scStr);
        }
      }
    }

    function openResultReport() {
      if (resultRendered) return;
      resultRendered = true;
      isTearing = false;
      clearAllInputs();
      blurActiveElement();
      // 650ms 结算输入防误触锁：死亡瞬间按着/连点 Space 或 Enter 绝不直接跳过体检单！
      resultLockUntil = performance.now() + 650;

      var prevBest = bestScore;
      var isNewRecord = state.score > 0 && state.score > prevBest;
      if (state.score > bestScore) {
        bestScore = state.score;
        storage.set('sw_best_score', bestScore);
      }
      if (state.totalLiters > bestLiters) {
        bestLiters = state.totalLiters;
        storage.set('sw_best_liters', bestLiters.toFixed(2));
      }
      refreshBestLabels();

      var report = SW.physics.evaluateMedicalReport(state);
      resultGrade.textContent = report.grade;
      resultReason.textContent = report.reason;
      if (resArchetype) resArchetype.textContent = report.archetype;
      if (resNewRecord) resNewRecord.classList.toggle('is-hidden', !isNewRecord);
      resScore.textContent = state.score + '分';
      resLiters.textContent = state.totalLiters.toFixed(1) + 'L';
      resSaved.textContent = '¥' + state.savedMoney;
      resTier.textContent = report.tierName;
      if (resSpoils) resSpoils.textContent = report.spoilsLine;
      resDiagnosis.textContent = report.diagnosis;
      resBest.textContent = '历史纪录：' + bestScore + '分';

      // 叙事防错位：致死局若展示局内最高光帧，图注前清晰标明【高光抓拍】，杜绝死因与照片打架！
      var capText = state.bestSnapCaption || '强者实拍';
      var isFailEnd = state.endReason === 'stamps' || state.endReason === 'heat';
      if (isFailEnd && state.bestSnapCause !== state.lastFailCause && capText.indexOf('【高光抓拍】') !== 0) {
        capText = '【高光抓拍】' + capText;
      }
      snapCaption.textContent = capText;

      syncHud(true);
      renderer.renderSnapshotToResultCanvas(resultSnapCanvas);
      reportSheet.classList.remove('is-tearing');

      // 弹窗后 160ms 触发红戳砸纸盖章动效，精准卡合 playStamp() 音效！
      if (sealTimeoutId !== null) {
        global.clearTimeout(sealTimeoutId);
        sealTimeoutId = null;
      }
      if (clinicSeal) {
        clinicSeal.classList.remove('is-slammed');
        clinicSeal.classList.add('is-ready');
      }
      showModeUI('RESULT');

      sealTimeoutId = global.setTimeout(function () {
        sealTimeoutId = null;
        if (state.mode !== 'RESULT' || isHiddenBg) return;
        if (clinicSeal) {
          clinicSeal.classList.remove('is-ready');
          clinicSeal.classList.add('is-slammed');
        }
        SW.audio.playStamp();
      }, 160);
    }

    function startNewRun() {
      if (tearTimeoutId !== null) {
        global.clearTimeout(tearTimeoutId);
        tearTimeoutId = null;
      }
      if (sealTimeoutId !== null) {
        global.clearTimeout(sealTimeoutId);
        sealTimeoutId = null;
      }
      if (clinicSeal) {
        clinicSeal.classList.remove('is-ready', 'is-slammed');
      }
      isTearing = false;
      resultRendered = false;
      clearAllInputs();
      blurActiveElement();
      lastHudTimeStr = '';
      lastHudScoreStr = '';
      lastHudSavedStr = '';
      lastHudTierStr = '';
      lastHudStamps = -1;
      lastGulpClass = '';
      lastGulpHintStr = '';
      lastBeatScaleStr = '';

      SW.physics.resetForNewRun(state);
      showModeUI('PLAYING');
      SW.audio.resetMusic();
      SW.audio.unlock();
      SW.audio.setMusicActive(true);
      syncHud(true);
      ensureLoopRunning();
    }

    function tearAndRestart() {
      if (isTearing) return;
      isTearing = true;
      if (sealTimeoutId !== null) {
        global.clearTimeout(sealTimeoutId);
        sealTimeoutId = null;
      }
      // 必先 unlock() 再 playPaperTear()！
      SW.audio.unlock();
      SW.audio.playPaperTear();
      reportSheet.classList.add('is-tearing');
      if (tearTimeoutId !== null) {
        global.clearTimeout(tearTimeoutId);
      }
      tearTimeoutId = global.setTimeout(function () {
        tearTimeoutId = null;
        startNewRun();
      }, 200);
    }

    function pauseGame() {
      if (state.mode !== 'PLAYING') return;
      state.mode = 'PAUSED';
      clearAllInputs();
      blurActiveElement();
      pauseLockUntil = performance.now() + 260;
      SW.audio.setMusicActive(false);
      var tObj = SW.physics.getTier(state);
      pauseSummary.textContent = '当前进度：' + tObj.name + ' · ' + state.score + '分 · 余' + state.timeLeft.toFixed(1) + '秒';
      showModeUI('PAUSED');
    }

    function resumeGame() {
      if (state.mode !== 'PAUSED') return;
      clearAllInputs();
      blurActiveElement();
      state.mode = 'PLAYING';
      // 暂停恢复给 0.8s 呼吸缓冲期（防刚回来立刻被吸管戳嘴或红温跳死）
      state.resumeGraceTimer = 0.8;
      lastFrameTs = 0;
      showModeUI('PLAYING');
      SW.audio.unlock();
      SW.audio.setMusicActive(true);
      ensureLoopRunning();
    }

    function resetTrail(x, y, ts) {
      trailX[0] = x;
      trailY[0] = y;
      trailT[0] = ts;
      trailCount = 1;
      trailHead = 0;
    }

    function pushTrail(x, y, ts) {
      // 静止长按 >175ms 后自动在 ts-16ms 补锚点，保证长按后骤甩/下滑 0 帧丢位移！
      if (trailCount > 0 && ts - trailT[trailHead] > 175) {
        var anchorX = trailX[trailHead];
        var anchorY = trailY[trailHead];
        trailHead = (trailHead + 1) % TRAIL_CAP;
        trailX[trailHead] = anchorX;
        trailY[trailHead] = anchorY;
        trailT[trailHead] = ts - 16;
        if (trailCount < TRAIL_CAP) trailCount += 1;
      }
      trailHead = (trailHead + 1) % TRAIL_CAP;
      trailX[trailHead] = x;
      trailY[trailHead] = y;
      trailT[trailHead] = ts;
      if (trailCount < TRAIL_CAP) trailCount += 1;
    }

    // 主舞台触控：80ms 意图分流（横向拖滑干净触发拍飞绝不同时倒水；静止按住即灌水，松手直接咽下零残留！）
    canvas.addEventListener('pointerdown', function (e) {
      if (state.mode !== 'PLAYING') return;
      blurActiveElement();
      SW.audio.unlock();

      if (e.button === 2) {
        e.preventDefault();
        SW.physics.requestGulp(state);
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      var relY = e.clientY - renderer.view.top;
      if (e.pointerType !== 'mouse' && relY < 56) {
        return;
      }
      if (stagePointerId !== null && e.pointerType !== 'mouse') return;

      stagePointerId = e.pointerId;
      pointerIntent = 'PENDING';
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      pointerStartT = performance.now();
      pointerStartMouth = state.mouth;
      state.requireRepress = false;

      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      resetTrail(e.clientX, e.clientY, pointerStartT);
    });

    canvas.addEventListener('pointermove', function (e) {
      if (state.mode !== 'PLAYING' || e.pointerId !== stagePointerId) return;
      var now = performance.now();
      pushTrail(e.clientX, e.clientY, now);

      var totDx = e.clientX - pointerStartX;
      var totDy = e.clientY - pointerStartY;
      var absTotDx = Math.abs(totDx);
      var absTotDy = Math.abs(totDy);
      var elapsedMs = now - pointerStartT;

      // 1) 待判态：横向拖拽 >=18px 立即识别为纯拍飞防御，绝不启动灌水！
      if (pointerIntent === 'PENDING') {
        if (now >= swipeLockUntil && absTotDx >= 18 && absTotDx > absTotDy * 1.12) {
          pointerIntent = 'SWIPE';
          state.pourHeld = false;
          if (SW.physics.triggerSwing(state, totDx > 0 ? 1 : -1)) {
            swipeLockUntil = now + 170;
            resetTrail(e.clientX, e.clientY, now);
          }
          return;
        }
        if (now >= swipeLockUntil && totDy >= 26 && absTotDy > absTotDx * 1.25 && state.mouth >= 5) {
          pointerIntent = 'GULP';
          SW.physics.requestGulp(state);
          swipeLockUntil = now + 200;
          resetTrail(e.clientX, e.clientY, now);
          return;
        }
        return;
      }

      if (now < swipeLockUntil) return;

      // 2) 已进入灌水态但在起手 420ms 内发生明显横向拖拽：立刻切换为纯拍飞防御并回滚微滴，杜绝拖拽污染水位
      if (pointerIntent === 'POUR' && elapsedMs <= 420 && absTotDx >= 24 && absTotDx > absTotDy * 1.20) {
        pointerIntent = 'SWIPE';
        state.pourHeld = false;
        state.requireRepress = true;
        if (pointerStartMouth < 1 && state.mouth < 12) {
          state.mouth = 0;
        }
        if (SW.physics.triggerSwing(state, totDx > 0 ? 1 : -1)) {
          swipeLockUntil = now + 170;
          resetTrail(e.clientX, e.clientY, now);
        }
        return;
      }

      // 3) 滚动 240ms 轨迹环形缓冲：按住灌水任意久后突然横甩或下滑依旧零延迟响应！
      for (var i = 1; i < trailCount; i++) {
        var idx = (trailHead - i + TRAIL_CAP) % TRAIL_CAP;
        var dtMs = now - trailT[idx];
        if (dtMs > 240) break;
        if (dtMs < 6) continue;

        var dx = e.clientX - trailX[idx];
        var dy = e.clientY - trailY[idx];
        var adx = Math.abs(dx);
        var ady = Math.abs(dy);

        var vx = (adx / dtMs) * 1000;
        if ((vx >= 420 && adx >= 20 && adx > ady * 1.20) || (adx >= 30 && adx > ady * 1.25)) {
          pointerIntent = 'SWIPE';
          state.pourHeld = false;
          state.requireRepress = true;
          if (SW.physics.triggerSwing(state, dx > 0 ? 1 : -1)) {
            swipeLockUntil = now + 170;
            resetTrail(e.clientX, e.clientY, now);
            return;
          }
        }

        if (dy >= 30 && ady > adx * 1.35) {
          pointerIntent = 'GULP';
          SW.physics.requestGulp(state);
          swipeLockUntil = now + 210;
          resetTrail(e.clientX, e.clientY, now);
          return;
        }
      }
    });

    function releaseStagePointer(e) {
      if (e.pointerId !== stagePointerId) return;
      var wasPour = pointerIntent === 'POUR';
      stagePointerId = null;
      pointerIntent = 'NONE';
      state.requireRepress = false;

      if (wasPour && !pourKeyDown && gulpBtnMode !== 'POUR') {
        SW.physics.releasePourGulp(state);
      } else if (!isAnyPourHeld()) {
        state.pourHeld = false;
      }
    }

    canvas.addEventListener('pointerup', releaseStagePointer);
    canvas.addEventListener('pointercancel', releaseStagePointer);
    canvas.addEventListener('lostpointercapture', releaseStagePointer);
    global.addEventListener('pointerup', releaseStagePointer);
    global.addEventListener('pointercancel', releaseStagePointer);
    stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 独立 pointerId 绑定「吨！」圆戳：按住直接灌水 + 松手立即咽下；若另一手已在灌水则点按秒咽！
    btnGulp.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      blurActiveElement();
      if (state.mode !== 'PLAYING') return;
      SW.audio.unlock();

      gulpBtnPointerId = e.pointerId;
      gulpBtnStartT = performance.now();
      btnGulp.classList.add('is-pressed');
      try { btnGulp.setPointerCapture(e.pointerId); } catch (_) {}

      if (SW.physics.getMouthPct(state.mouth) >= 5 && (pourKeyDown || pointerIntent === 'POUR')) {
        gulpBtnMode = 'INSTANT_GULP';
        SW.physics.requestGulp(state);
      } else {
        gulpBtnMode = 'POUR';
        state.requireRepress = false;
        state.pourHeld = true;
      }
    });

    function releaseGulpBtn(e) {
      if (e.pointerId !== gulpBtnPointerId) return;
      var mode = gulpBtnMode;
      var heldMs = performance.now() - gulpBtnStartT;
      gulpBtnPointerId = null;
      gulpBtnMode = 'NONE';
      btnGulp.classList.remove('is-pressed');
      state.requireRepress = false;

      if (mode === 'POUR') {
        if (!pourKeyDown && pointerIntent !== 'POUR') {
          var didGulp = SW.physics.releasePourGulp(state);
          if (!didGulp && heldMs < 180 && state.mode === 'PLAYING') {
            SW.physics.requestGulp(state);
          }
        }
      }
    }
    btnGulp.addEventListener('pointerup', releaseGulpBtn);
    btnGulp.addEventListener('pointercancel', releaseGulpBtn);
    btnGulp.addEventListener('lostpointercapture', releaseGulpBtn);
    global.addEventListener('pointerup', releaseGulpBtn);
    global.addEventListener('pointercancel', releaseGulpBtn);

    btnStart.addEventListener('click', function () {
      blurActiveElement();
      SW.audio.unlock();
      startNewRun();
    });

    btnMute.addEventListener('click', function () {
      blurActiveElement();
      var nextMuted = !SW.audio.isMuted();
      SW.audio.setMuted(nextMuted);
      storage.set('sw_muted', nextMuted ? '1' : '0');
      syncMuteButton();
    });

    btnPause.addEventListener('click', function () {
      blurActiveElement();
      pauseGame();
    });

    btnResume.addEventListener('click', function () {
      blurActiveElement();
      resumeGame();
    });

    btnPauseRestart.addEventListener('click', function () {
      blurActiveElement();
      startNewRun();
    });

    btnRestart.addEventListener('click', function () {
      blurActiveElement();
      if (performance.now() < resultLockUntil - 350) return;
      tearAndRestart();
    });

    // 桌面键鼠全功能映射（屏蔽焦点按钮误触发 + 结算 650ms 防误触锁 + 空格按住灌水松手咽下！）
    global.addEventListener('keydown', function (e) {
      var code = e.code;
      if (code === 'Space' || code === 'Enter' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (state.mode === 'TITLE' && (code === 'Space' || code === 'Enter')) {
        blurActiveElement();
        SW.audio.unlock();
        startNewRun();
        return;
      }
      if (state.mode === 'PAUSED' && (code === 'Escape' || code === 'KeyP' || code === 'Enter')) {
        if (performance.now() < pauseLockUntil) return;
        resumeGame();
        return;
      }
      if (state.mode === 'RESULT' && (code === 'Space' || code === 'Enter')) {
        if (performance.now() < resultLockUntil) return;
        tearAndRestart();
        return;
      }
      if (state.mode !== 'PLAYING') return;

      blurActiveElement();
      SW.audio.unlock();
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        pourKeyDown = true;
        state.requireRepress = false;
        state.pourHeld = true;
      } else if (code === 'KeyS' || code === 'ArrowDown' || code === 'KeyJ' || code === 'Enter') {
        SW.physics.requestGulp(state);
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        SW.physics.triggerSwing(state, -1);
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        SW.physics.triggerSwing(state, 1);
      } else if (code === 'Escape' || code === 'KeyP') {
        pauseGame();
      }
    });

    global.addEventListener('keyup', function (e) {
      var code = e.code;
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        var wasDown = pourKeyDown;
        pourKeyDown = false;
        state.requireRepress = false;
        if (wasDown && state.mode === 'PLAYING' && pointerIntent !== 'POUR' && gulpBtnMode !== 'POUR') {
          SW.physics.releasePourGulp(state);
        } else if (!isAnyPourHeld()) {
          state.pourHeld = false;
        }
      }
    });

    function frame(ts) {
      if (isHiddenBg) {
        rafId = 0;
        return;
      }
      if (lastFrameTs === 0) lastFrameTs = ts;
      var dt = Math.min((ts - lastFrameTs) / 1000, 0.05);
      lastFrameTs = ts;

      // 80ms 静止按住分流：确认不是横向拖滑后立即起灌！
      if (state.mode === 'PLAYING' && stagePointerId !== null && pointerIntent === 'PENDING') {
        if (performance.now() - pointerStartT >= 80) {
          pointerIntent = 'POUR';
          if (!state.requireRepress) {
            state.pourHeld = true;
          }
        }
      }

      SW.audio.tickVisualClock(dt);
      SW.physics.step(state, dt);
      renderer.render(state);
      syncHud();

      if (state.mode === 'RESULT' && !resultRendered) {
        openResultReport();
      }

      rafId = global.requestAnimationFrame(frame);
    }

    function ensureLoopRunning() {
      if (isHiddenBg || rafId !== 0) return;
      lastFrameTs = 0;
      rafId = global.requestAnimationFrame(frame);
    }

    function stopLoop() {
      if (rafId !== 0) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastFrameTs = 0;
    }

    bindS5Lifecycle({
      onBackground: function () {
        isHiddenBg = true;
        if (tearTimeoutId !== null) {
          global.clearTimeout(tearTimeoutId);
          tearTimeoutId = null;
          isTearing = false;
        }
        if (sealTimeoutId !== null) {
          global.clearTimeout(sealTimeoutId);
          sealTimeoutId = null;
        }
        stopLoop();
        SW.audio.suspendAll();
        clearAllInputs();
        if (state.mode === 'PLAYING') {
          pauseGame();
        }
      },
      onForeground: function () {
        isHiddenBg = false;
        SW.audio.resumeAll();
        ensureLoopRunning();
      }
    });

    renderer.render(state);
    ensureLoopRunning();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

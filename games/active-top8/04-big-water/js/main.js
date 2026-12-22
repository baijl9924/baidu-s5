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
    global.addEventListener('blur', handlePause);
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

    // 缓存 HUD 文本，零无效 DOM 回流
    var lastHudTimeStr = '';
    var lastHudScoreStr = '';
    var lastHudSavedStr = '';
    var lastHudTierStr = '';
    var lastHudStamps = -1;
    var lastGulpClass = '';
    var lastBeatScaleStr = '';

    // 独立多指触控 + 24 采样滚动 180ms 环形滑窗（按住倒水 >220ms 后依然丝滑下滑吞咽或横甩！）
    var stagePointerId = null;
    var gulpBtnPointerId = null;
    var pourKeyDown = false;
    var TRAIL_CAP = 24;
    var trailX = new Float32Array(TRAIL_CAP);
    var trailY = new Float32Array(TRAIL_CAP);
    var trailT = new Float64Array(TRAIL_CAP);
    var trailCount = 0;
    var trailHead = 0;
    var swipeLockUntil = 0;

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

      // 「吨！」圆戳满度色阶（与判定严格同源整数口径）+ 四分拍同步律动脉冲
      var mPct = SW.physics.getMouthPct(state.mouth);
      var gCls = 'gulp-stamp';
      var gSub = '吞咽';
      if (mPct >= 97) {
        gCls += ' is-godlike';
        gSub = '贴边!';
      } else if (mPct >= 80) {
        gCls += ' is-golden';
        gSub = '黄金!';
      } else if (state.gulpCooldown > 0.05) {
        gCls += ' is-cooldown';
        gSub = '缓气';
      }
      if (gulpBtnPointerId !== null) gCls += ' is-pressed';
      if (gCls !== lastGulpClass) {
        lastGulpClass = gCls;
        btnGulp.className = gCls;
        gulpHint.textContent = gSub;
      }

      if (state.mode === 'PLAYING' && gulpBtnPointerId === null) {
        var beat = SW.audio.getBeatState();
        var rawSc = 1 + beat.pulse * (mPct >= 80 ? 0.085 : 0.045);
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
      stagePointerId = null;
      gulpBtnPointerId = null;
      pourKeyDown = false;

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
      stagePointerId = null;
      gulpBtnPointerId = null;
      pourKeyDown = false;
      lastHudTimeStr = '';
      lastHudScoreStr = '';
      lastHudSavedStr = '';
      lastHudTierStr = '';
      lastHudStamps = -1;
      lastGulpClass = '';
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
      state.pourHeld = false;
      stagePointerId = null;
      gulpBtnPointerId = null;
      pourKeyDown = false;
      SW.audio.setMusicActive(false);
      var tObj = SW.physics.getTier(state);
      pauseSummary.textContent = '当前进度：' + tObj.name + ' · ' + state.score + '分 · 余' + state.timeLeft.toFixed(1) + '秒';
      showModeUI('PAUSED');
    }

    function resumeGame() {
      if (state.mode !== 'PAUSED') return;
      state.mode = 'PLAYING';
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

    // 主舞台触控：0ms 按住即倒水，滚动 180ms 滑窗支持按住任意久后丝滑下滑吞咽或横甩抽飞！
    canvas.addEventListener('pointerdown', function (e) {
      if (state.mode !== 'PLAYING') return;
      SW.audio.unlock();

      if (e.button === 2) {
        e.preventDefault();
        SW.physics.requestGulp(state);
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      var relY = e.clientY - renderer.view.top;
      var bottomGuard = renderer.view.cssH <= 480 ? 88 : 148;
      if (e.pointerType !== 'mouse' && (relY < 62 || relY > renderer.view.cssH - bottomGuard)) {
        return;
      }
      if (stagePointerId !== null) return;

      stagePointerId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

      if (!state.requireRepress) {
        state.pourHeld = true;
      }
      resetTrail(e.clientX, e.clientY, performance.now());
    });

    canvas.addEventListener('pointermove', function (e) {
      if (state.mode !== 'PLAYING' || e.pointerId !== stagePointerId) return;
      var now = performance.now();
      pushTrail(e.clientX, e.clientY, now);
      if (now < swipeLockUntil) return;

      // 在滚动 180ms 轨迹环形缓冲内检索瞬时横甩与下滑吞咽（按住倒水 >220ms 后依旧零延迟识别！）
      for (var i = 1; i < trailCount; i++) {
        var idx = (trailHead - i + TRAIL_CAP) % TRAIL_CAP;
        var dtMs = now - trailT[idx];
        if (dtMs > 180) break;
        if (dtMs < 6) continue;

        var dx = e.clientX - trailX[idx];
        var dy = e.clientY - trailY[idx];
        var adx = Math.abs(dx);
        var ady = Math.abs(dy);

        // 横向急甩（<=180ms |Δx| >= 32px 且 |Δx| > 1.35|Δy|，或高速 |vx| >= 480px/s 且 |Δx| >= 22px）
        var vx = (adx / dtMs) * 1000;
        if ((vx >= 480 && adx >= 22 && adx > ady * 1.25) || (adx >= 32 && adx > ady * 1.35)) {
          if (SW.physics.triggerSwing(state, dx > 0 ? 1 : -1)) {
            swipeLockUntil = now + 170;
            resetTrail(e.clientX, e.clientY, now);
            return;
          }
        }

        // 下滑急吞（<=180ms Δy >= 30px 且 |Δy| > 1.35|Δx|）
        if (dy >= 30 && ady > adx * 1.35) {
          SW.physics.requestGulp(state);
          swipeLockUntil = now + 210;
          resetTrail(e.clientX, e.clientY, now);
          return;
        }
      }
    });

    function releaseStagePointer(e) {
      if (e.pointerId !== stagePointerId) return;
      stagePointerId = null;
      state.requireRepress = false;
      if (!pourKeyDown) state.pourHeld = false;
    }

    canvas.addEventListener('pointerup', releaseStagePointer);
    canvas.addEventListener('pointercancel', releaseStagePointer);
    canvas.addEventListener('lostpointercapture', releaseStagePointer);
    stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // 独立 pointerId 绑定「吨！」圆戳（与左手倒水零冲突）
    btnGulp.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (state.mode !== 'PLAYING') return;
      SW.audio.unlock();
      gulpBtnPointerId = e.pointerId;
      btnGulp.classList.add('is-pressed');
      SW.physics.requestGulp(state);
    });

    function releaseGulpBtn(e) {
      if (e.pointerId !== gulpBtnPointerId) return;
      gulpBtnPointerId = null;
      btnGulp.classList.remove('is-pressed');
    }
    btnGulp.addEventListener('pointerup', releaseGulpBtn);
    btnGulp.addEventListener('pointercancel', releaseGulpBtn);

    btnStart.addEventListener('click', function () {
      SW.audio.unlock();
      startNewRun();
    });

    btnMute.addEventListener('click', function () {
      var nextMuted = !SW.audio.isMuted();
      SW.audio.setMuted(nextMuted);
      storage.set('sw_muted', nextMuted ? '1' : '0');
      syncMuteButton();
    });

    btnPause.addEventListener('click', function () {
      pauseGame();
    });

    btnResume.addEventListener('click', function () {
      resumeGame();
    });

    btnPauseRestart.addEventListener('click', function () {
      startNewRun();
    });

    btnRestart.addEventListener('click', function () {
      tearAndRestart();
    });

    // 桌面键鼠全功能映射
    global.addEventListener('keydown', function (e) {
      var code = e.code;
      if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (state.mode === 'TITLE' && (code === 'Space' || code === 'Enter')) {
        SW.audio.unlock();
        startNewRun();
        return;
      }
      if (state.mode === 'PAUSED' && (code === 'Escape' || code === 'KeyP' || code === 'Enter')) {
        resumeGame();
        return;
      }
      if (state.mode === 'RESULT' && (code === 'Space' || code === 'Enter')) {
        tearAndRestart();
        return;
      }
      if (state.mode !== 'PLAYING') return;

      SW.audio.unlock();
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        pourKeyDown = true;
        if (!state.requireRepress) state.pourHeld = true;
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
        pourKeyDown = false;
        state.requireRepress = false;
        if (stagePointerId === null) state.pourHeld = false;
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
        stagePointerId = null;
        gulpBtnPointerId = null;
        pourKeyDown = false;
        state.pourHeld = false;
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

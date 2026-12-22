(function (global) {
  'use strict';

  var NS = global.SereneStep = global.SereneStep || {};

  // Safe localStorage wrapper honoring Baidu S5 rights:[4] & full permission-denied fallback
  function createSafeStorage() {
    var mem = {};
    var allowDisk = true;
    try {
      if (global.appInfo && Array.isArray(global.appInfo.rights) && global.appInfo.rights.indexOf(4) === -1) {
        allowDisk = false;
      }
    } catch (_) {
      allowDisk = false;
    }

    var native = null;
    if (allowDisk) {
      try {
        var probeKey = '__s5_serene_probe__';
        global.localStorage.setItem(probeKey, '1');
        global.localStorage.removeItem(probeKey);
        native = global.localStorage;
      } catch (_) {
        native = null;
      }
    }

    return {
      get: function (key, fallback) {
        if (native) {
          try {
            var v = native.getItem(key);
            return v === null || v === undefined ? fallback : v;
          } catch (_) {
            return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : fallback;
          }
        }
        return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : fallback;
      },
      set: function (key, val) {
        var str = String(val);
        mem[key] = str;
        if (!native) return false;
        try {
          native.setItem(key, str);
          return true;
        } catch (_) {
          return false;
        }
      }
    };
  }

  function boot() {
    var canvas = document.getElementById('game-canvas');
    if (!canvas) return;

    var elWave = document.getElementById('hud-wave');
    var elScore = document.getElementById('hud-score');
    var elHearts = document.getElementById('hud-hearts');
    var elMult = document.getElementById('hud-mult');
    var elSereneWrap = document.getElementById('serene-wrap');
    var elSereneFill = document.getElementById('serene-fill');
    var elSereneLabel = document.getElementById('serene-label');

    var elSideChain = document.getElementById('side-max-chain');
    var elSideGraze = document.getElementById('side-graze');
    var elSideBestLabel = document.getElementById('side-best-label');
    var elSideBest = document.getElementById('side-best');
    var elSideTip = document.getElementById('side-tip');

    var overlayTitle = document.getElementById('overlay-title');
    var overlayPause = document.getElementById('overlay-pause');
    var overlayGameOver = document.getElementById('overlay-gameover');

    var btnStart = document.getElementById('btn-start');
    var btnPause = document.getElementById('btn-pause');
    var btnResume = document.getElementById('btn-resume');
    var btnRestartPause = document.getElementById('btn-restart-pause');
    var btnRestart = document.getElementById('btn-restart');
    var btnMute = document.getElementById('btn-mute');

    var goWave = document.getElementById('go-wave');
    var goChain = document.getElementById('go-chain');
    var goGraze = document.getElementById('go-graze');
    var goQuiet = document.getElementById('go-quiet');
    var goScore = document.getElementById('go-score');
    var goStamp = document.getElementById('go-stamp');
    var goStampSub = document.getElementById('go-stamp-sub');
    var goStampWrap = document.getElementById('go-stamp-wrap');
    var ticketSerial = document.getElementById('ticket-serial');
    var ticketBestTag = document.getElementById('ticket-best-tag');
    var ticketShift = document.getElementById('ticket-shift');
    var ticketRecordHook = document.getElementById('ticket-record-hook');

    var storage = createSafeStorage();
    var audio = NS.createAudioEngine();
    var sim = NS.createSimulation(audio, storage);
    var renderer = NS.createRenderer(canvas);

    // Pre-build 3 crisp CSS heart pips inside #hud-hearts (NO Emoji!)
    var heartPips = [];
    if (elHearts) {
      elHearts.textContent = '';
      for (var hi = 0; hi < sim.state.maxHearts; hi++) {
        var pip = document.createElement('span');
        pip.className = 'heart-pip';
        elHearts.appendChild(pip);
        heartPips.push(pip);
      }
    }

    var lastMode = '';
    var lastScore = -1;
    var lastWave = -1;
    var lastHearts = -1;
    var lastMult = -1;
    var lastSereneInt = -1;
    var lastSereneActive = false;

    function syncUI() {
      var s = sim.state;

      if (s.mode !== lastMode) {
        lastMode = s.mode;
        var modeClass = s.mode === 'TITLE_LIVE' ? 'state-title' : ('state-' + s.mode.toLowerCase());
        document.body.className = modeClass;

        if (overlayTitle) {
          overlayTitle.setAttribute('aria-hidden', s.mode === 'TITLE_LIVE' ? 'false' : 'true');
        }
        if (overlayPause) {
          if (s.mode === 'PAUSED') {
            overlayPause.classList.remove('is-hidden');
            overlayPause.setAttribute('aria-hidden', 'false');
          } else {
            overlayPause.classList.add('is-hidden');
            overlayPause.setAttribute('aria-hidden', 'true');
          }
        }
        if (overlayGameOver) {
          if (s.mode === 'GAMEOVER') {
            overlayGameOver.classList.remove('is-hidden');
            overlayGameOver.setAttribute('aria-hidden', 'false');
            if (ticketSerial) ticketSerial.textContent = sim.getTicketSerial();
            if (ticketBestTag) ticketBestTag.textContent = sim.getRecordTagText();
            if (ticketShift) ticketShift.textContent = sim.getRunShiftText();
            if (goWave) goWave.textContent = '第 ' + s.wave + ' 波';
            if (goChain) goChain.textContent = s.maxSingleChain + ' 连';
            if (goGraze) goGraze.textContent = '×' + s.grazeCount;
            if (goQuiet) goQuiet.textContent = sim.getQuietContributionPct() + '%';
            if (goScore) goScore.textContent = String(s.score);

            // Composite Score + MaxChain + Wave dual-ink stamp rating
            var rating = sim.getCompositeInkStamp(s.score, s.maxSingleChain, s.wave);
            if (goStamp) goStamp.textContent = rating.title;
            if (goStampSub) goStampSub.textContent = rating.sub;
            if (goStampWrap) {
              goStampWrap.className = 'ink-stamp-wrap stamp-tier-' + rating.tier;
            }

            // Dynamic near-record station broadcast footer
            if (ticketRecordHook) {
              ticketRecordHook.textContent = sim.getRecordHookText();
              if (sim.isNewRecord()) {
                ticketRecordHook.classList.add('is-new-record');
              } else {
                ticketRecordHook.classList.remove('is-new-record');
              }
            }
          } else {
            overlayGameOver.classList.add('is-hidden');
            overlayGameOver.setAttribute('aria-hidden', 'true');
          }
        }
      }

      if (s.wave !== lastWave) {
        lastWave = s.wave;
        if (elWave) elWave.textContent = '第 ' + s.wave + ' 波';
        if (elSideTip) elSideTip.textContent = s.tip;
      }

      if (s.score !== lastScore) {
        lastScore = s.score;
        if (elScore) elScore.textContent = String(s.score);
        if (elSideBest) {
          var showBench = s.prevBestScore === 0 && !sim.isNewRecord();
          if (elSideBestLabel) elSideBestLabel.textContent = showBench ? '站台纪录' : '最高纪录';
          elSideBest.textContent = String(showBench ? sim.FIRST_RUN_BENCHMARK : Math.max(s.bestScore, s.score));
        }
      }

      if (s.hearts !== lastHearts) {
        lastHearts = s.hearts;
        if (elHearts) {
          elHearts.setAttribute('aria-label', '剩余' + s.hearts + '颗心');
          for (var i = 0; i < heartPips.length; i++) {
            if (i < s.hearts) heartPips[i].classList.remove('lost');
            else heartPips[i].classList.add('lost');
          }
        }
      }

      var curMult = sim.MULT_TIERS[s.streakTier] || 1;
      if (curMult !== lastMult) {
        lastMult = curMult;
        if (elMult) {
          elMult.textContent = '×' + curMult;
          elMult.setAttribute('data-tier', String(s.streakTier));
        }
      }

      var sereneInt = Math.round(s.sereneMeter);
      var sereneNow = s.sereneTimer > 0;
      if (sereneInt !== lastSereneInt || sereneNow !== lastSereneActive) {
        lastSereneInt = sereneInt;
        lastSereneActive = sereneNow;
        if (elSereneFill) elSereneFill.style.width = sereneInt + '%';
        if (elSereneWrap) {
          if (sereneNow) elSereneWrap.classList.add('is-serene-active');
          else elSereneWrap.classList.remove('is-serene-active');
        }
        if (elSereneLabel) {
          elSereneLabel.textContent = sereneNow ? '海阔天空 · 清净时刻' : '淡定槽';
        }
      }

      if (elSideChain) elSideChain.textContent = s.maxSingleChain + ' 连';
      if (elSideGraze) elSideGraze.textContent = s.grazeCount + ' 次';
      s.uiDirty = false;
    }

    function updateMuteButton() {
      if (!btnMute) return;
      var m = audio.isMuted();
      btnMute.setAttribute('aria-pressed', m ? 'true' : 'false');
      var txt = btnMute.querySelector('.btn-text');
      if (txt) txt.textContent = m ? '静' : '声';
    }

    // =========================================================================
    // 0ms UNCONDITIONAL BLIND ANYWHERE-SWIPE + TAP CONTROLLER
    // Any touchdown (including on a Reflector) swipes in 0ms once dist >= 14px;
    // Reflector/Hero/Arrow tap triggers cleanly on pointerup if maxDist < 14px.
    // =========================================================================
    var activePointerId = null;
    var downX = 0;
    var downY = 0;
    var downTime = 0;
    var maxDist = 0;
    var gestureConsumed = false;

    function resetPointer() {
      activePointerId = null;
      gestureConsumed = false;
      maxDist = 0;
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointerId !== null) return;
      if (sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') return;

      audio.unlock();
      activePointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      maxDist = 0;
      gestureConsumed = false;

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (activePointerId !== e.pointerId) return;
      if (gestureConsumed) return;

      var dx = e.clientX - downX;
      var dy = e.clientY - downY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > maxDist) maxDist = dist;

      // 0ms blind anywhere-swipe on >= 14px (works even when drag starts on a Reflector!)
      if (dist >= 14) {
        var ax = Math.abs(dx);
        var ay = Math.abs(dy);
        var ratio = Math.max(ax, ay) / Math.max(0.001, Math.min(ax, ay));
        if (ratio >= 1.303 || dist >= 22) {
          var dir;
          if (ax >= ay) {
            dir = dx > 0 ? 1 : 3; // R : L
          } else {
            dir = dy > 0 ? 2 : 0; // D : U
          }
          gestureConsumed = true;
          sim.executeSidestep(dir);
          syncUI();
        }
      }
    });

    canvas.addEventListener('pointerup', function (e) {
      if (activePointerId !== e.pointerId) return;
      var elapsed = performance.now() - downTime;
      var dx = e.clientX - downX;
      var dy = e.clientY - downY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > maxDist) maxDist = dist;

      if (!gestureConsumed && maxDist < 14 && elapsed < 380) {
        var cell = renderer.clientToGrid(e.clientX, e.clientY);
        if (cell.inBoard) {
          sim.tapCell(cell.r, cell.c);
          syncUI();
        }
      }
      resetPointer();
    });

    canvas.addEventListener('pointercancel', function (e) {
      if (activePointerId === e.pointerId) resetPointer();
    });

    // Right-click on Happy protagonist on desktop also triggers Tea-Taunt cleanly
    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (sim.state.mode !== 'PLAYING' && sim.state.mode !== 'TITLE_LIVE') return;
      audio.unlock();
      var cell = renderer.clientToGrid(e.clientX, e.clientY);
      if (cell.inBoard && cell.r === sim.state.happy.r && cell.c === sim.state.happy.c) {
        sim.tryTeaTaunt();
        syncUI();
      }
    });

    // =========================================================================
    // DESKTOP KEYBOARD CONTROLS (Directional / Space / Enter / P / M / R)
    // =========================================================================
    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();

      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
        e.preventDefault();
      }

      if (key === 'm') {
        audio.setMute(!audio.isMuted());
        updateMuteButton();
        return;
      }

      if (key === 'p' || code === 'Escape') {
        if (sim.state.mode === 'PLAYING') {
          sim.pauseGame();
          syncUI();
        } else if (sim.state.mode === 'PAUSED') {
          sim.resumeGame();
          syncUI();
        }
        return;
      }

      if (code === 'Enter' && sim.state.mode === 'TITLE_LIVE') {
        e.preventDefault();
        sim.beginPlay();
        syncUI();
        return;
      }

      if (key === 'r' || (code === 'Enter' && sim.state.mode === 'GAMEOVER')) {
        if (sim.state.mode === 'PLAYING' || sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') {
          e.preventDefault();
          sim.startNewRun(true);
          syncUI();
        }
        return;
      }

      if (sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') return;
      audio.unlock();

      if (code === 'ArrowUp' || key === 'w') {
        sim.executeSidestep(0);
        syncUI();
      } else if (code === 'ArrowRight' || key === 'd') {
        sim.executeSidestep(1);
        syncUI();
      } else if (code === 'ArrowDown' || key === 's') {
        sim.executeSidestep(2);
        syncUI();
      } else if (code === 'ArrowLeft' || key === 'a') {
        sim.executeSidestep(3);
        syncUI();
      } else if (code === 'Space') {
        sim.tryTeaTaunt();
        syncUI();
      }
    }, { passive: false });

    // =========================================================================
    // UI BUTTON HANDLERS
    // =========================================================================
    if (btnStart) {
      btnStart.addEventListener('click', function () {
        if (sim.state.mode === 'TITLE_LIVE') {
          sim.beginPlay();
          syncUI();
        }
      });
    }

    if (btnPause) {
      btnPause.addEventListener('click', function () {
        audio.unlock();
        if (sim.state.mode === 'PLAYING') {
          sim.pauseGame();
          syncUI();
        }
      });
    }

    if (btnResume) {
      btnResume.addEventListener('click', function () {
        audio.unlock();
        sim.resumeGame();
        syncUI();
      });
    }

    function handleRestart() {
      audio.unlock();
      sim.startNewRun(true);
      syncUI();
    }

    if (btnRestart) btnRestart.addEventListener('click', handleRestart);
    if (btnRestartPause) btnRestartPause.addEventListener('click', handleRestart);

    if (btnMute) {
      btnMute.addEventListener('click', function () {
        audio.setMute(!audio.isMuted());
        updateMuteButton();
      });
    }

    // =========================================================================
    // MAIN rAF LOOP + TRIPLE BACKGROUND PAUSE (visibilitychange / pagehide / blur)
    // =========================================================================
    var rafId = 0;
    var lastFrameTime = 0;
    var bgPaused = false;

    function frame(now) {
      rafId = 0;
      if (bgPaused) return;

      if (!lastFrameTime) lastFrameTime = now;
      var dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      sim.update(dt);
      renderer.render(sim.state);
      if (sim.state.uiDirty) syncUI();

      rafId = global.requestAnimationFrame(frame);
    }

    function startLoop() {
      if (rafId || bgPaused) return;
      lastFrameTime = 0;
      rafId = global.requestAnimationFrame(frame);
    }

    function stopLoop() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastFrameTime = 0;
    }

    function onBackgroundPause() {
      if (bgPaused) return;
      bgPaused = true;
      stopLoop();
      resetPointer();
      audio.pauseForBackground();
    }

    function onForegroundResume() {
      if (!bgPaused || document.hidden) return;
      bgPaused = false;
      audio.resumeFromBackground(sim.state.mode === 'PLAYING');
      startLoop();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) onBackgroundPause();
      else onForegroundResume();
    });
    global.addEventListener('pagehide', onBackgroundPause);
    global.addEventListener('blur', onBackgroundPause);
    global.addEventListener('pageshow', onForegroundResume);
    global.addEventListener('focus', onForegroundResume);

    syncUI();
    updateMuteButton();
    renderer.render(sim.state);
    startLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

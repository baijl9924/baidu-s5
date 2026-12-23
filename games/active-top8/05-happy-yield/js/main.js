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
    var elRemain = document.getElementById('hud-remain');
    var elRemainLabel = document.getElementById('hud-remain-label');
    var elRemainWrap = document.getElementById('metric-remain-wrap');
    var elScore = document.getElementById('hud-score');
    var elHearts = document.getElementById('hud-hearts');
    var elMult = document.getElementById('hud-mult');
    var elSereneWrap = document.getElementById('serene-wrap');
    var elSereneFill = document.getElementById('serene-fill');
    var elSereneLabel = document.getElementById('serene-label');
    var elDrillBar = document.getElementById('drill-bar');
    var drillDots = document.querySelectorAll('#drill-steps .drill-dot');

    var elSideRemain = document.getElementById('side-remain');
    var elSideClearCond = document.getElementById('side-clear-cond');
    var elSideChain = document.getElementById('side-max-chain');
    var elSideGraze = document.getElementById('side-graze');
    var elSideBestLabel = document.getElementById('side-best-label');
    var elSideBest = document.getElementById('side-best');
    var elSideTip = document.getElementById('side-tip');

    var overlayTitle = document.getElementById('overlay-title');
    var overlayPause = document.getElementById('overlay-pause');
    var overlayGameOver = document.getElementById('overlay-gameover');

    var btnStart = document.getElementById('btn-start');
    var btnDrill = document.getElementById('btn-drill');
    var btnDrillPause = document.getElementById('btn-drill-pause');
    var btnSkipDrill = document.getElementById('btn-skip-drill');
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
    var lastDrillKey = '';
    var lastRemainKey = '';
    var lastScore = -1;
    var lastWave = -1;
    var lastTip = '';
    var lastHearts = -1;
    var lastMult = -1;
    var lastSereneInt = -1;
    var lastSereneActive = false;

    function blurActiveButton() {
      try {
        var ae = document.activeElement;
        if (ae && ae.tagName === 'BUTTON' && typeof ae.blur === 'function') {
          ae.blur();
        }
      } catch (_) {}
    }

    function syncUI() {
      var s = sim.state;
      var inDrill = !!(s.drill && s.drill.active);
      var drillKey = inDrill ? (s.drill.step + ':' + (s.drill.stepSuccess ? 1 : 0)) : 'off';

      if (s.mode !== lastMode || drillKey !== lastDrillKey) {
        lastMode = s.mode;
        lastDrillKey = drillKey;
        var modeClass = s.mode === 'TITLE_LIVE' ? 'state-title' : ('state-' + s.mode.toLowerCase());
        document.body.className = inDrill ? (modeClass + ' is-drill') : modeClass;
        if (s.mode === 'PLAYING') {
          blurActiveButton();
        }
        if (elDrillBar) {
          if (inDrill && s.mode === 'PLAYING') {
            elDrillBar.classList.remove('is-hidden');
          } else {
            elDrillBar.classList.add('is-hidden');
          }
        }
        if (drillDots && drillDots.length > 0) {
          for (var di = 0; di < drillDots.length; di++) {
            var dStep = di + 1;
            drillDots[di].classList.remove('is-done', 'is-current');
            if (inDrill) {
              if (dStep < s.drill.step || (dStep === s.drill.step && s.drill.stepSuccess)) {
                drillDots[di].classList.add('is-done');
              } else if (dStep === s.drill.step) {
                drillDots[di].classList.add('is-current');
              }
            }
          }
        }
        if (elWave) {
          elWave.textContent = inDrill ? ('演练 ' + s.drill.step + '/5') : ('第 ' + s.wave + ' 波');
        }
        lastWave = inDrill ? -1 : s.wave;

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

      if (!inDrill && s.wave !== lastWave) {
        lastWave = s.wave;
        if (elWave) elWave.textContent = '第 ' + s.wave + ' 波';
      }

      var remKey = (inDrill ? 'D' : 'W') + ':' + s.remainingTargets + ':' + s.remainingIrons + ':' + s.wave;
      if (remKey !== lastRemainKey) {
        lastRemainKey = remKey;
        if (elRemainLabel) {
          elRemainLabel.textContent = inDrill ? '目标' : '剩余';
        }
        if (elRemain) {
          elRemain.textContent = String(s.remainingTargets);
        }
        if (elRemainWrap) {
          elRemainWrap.classList.toggle('is-low', !inDrill && s.remainingTargets > 0 && s.remainingTargets <= 3);
          elRemainWrap.classList.toggle('is-clear', s.remainingTargets === 0);
        }
        if (elSideRemain) {
          if (inDrill) {
            elSideRemain.textContent = '演练 ' + s.drill.step + '/5';
          } else if (s.remainingIrons > 0) {
            elSideRemain.textContent = s.remainingTargets + ' 个（含' + s.remainingIrons + '铁块）';
          } else {
            elSideRemain.textContent = s.remainingTargets + ' 支暴躁箭';
          }
        }
        if (elSideClearCond) {
          if (inDrill) {
            elSideClearCond.textContent = '演练目标：按提示完成 5 项核心机制（随时可跳过）';
          } else if (s.remainingIrons > 0) {
            elSideClearCond.textContent = '通关条件：清掉全部暴躁箭与铁块 · 剩余 ' + s.remainingTargets;
          } else {
            elSideClearCond.textContent = '通关条件：清掉全部暴躁箭即过关 · 剩余 ' + s.remainingTargets + '（蓝牌不用清）';
          }
        }
      }

      var curTip = (s.coach && s.coach.text) ? s.coach.text : s.tip;
      if (curTip !== lastTip) {
        lastTip = curTip;
        if (elSideTip) elSideTip.textContent = curTip;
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
    // DECOUPLED TAP / SWIPE CONTROLLER
    // - Clicking/tapping a blue REFLECTOR tile NEVER moves the player on jitter
    //   or rapid clicks (mouse/pen strictly locked to flip; touch requires >=44px).
    // - Dragging from board / Happy still responds immediately as a sidestep.
    // =========================================================================
    var activePointerId = null;
    var downX = 0;
    var downY = 0;
    var downTime = 0;
    var maxDist = 0;
    var gestureConsumed = false;
    var downKind = 'BOARD'; // 'REFLECTOR' | 'HAPPY' | 'PIECE' | 'BOARD' | 'OUTSIDE_NEAR' | 'OUTSIDE_FAR'
    var downCellR = -1;
    var downCellC = -1;
    var downPointerType = 'mouse';

    function resetPointer() {
      activePointerId = null;
      gestureConsumed = false;
      maxDist = 0;
      downKind = 'BOARD';
      downCellR = -1;
      downCellC = -1;
    }

    function classifyTouchdown(clientX, clientY) {
      var cell = renderer.clientToGrid(clientX, clientY);
      if (cell.inBoard) {
        if (cell.r === sim.state.happy.r && cell.c === sim.state.happy.c) {
          return { kind: 'HAPPY', r: cell.r, c: cell.c };
        }
        var ent = sim.state.grid[cell.r] && sim.state.grid[cell.r][cell.c];
        if (ent && ent.alive && ent.type === 'REFLECTOR') {
          return { kind: 'REFLECTOR', r: cell.r, c: cell.c };
        }
        if (ent && ent.alive) {
          return { kind: 'PIECE', r: cell.r, c: cell.c };
        }
        return { kind: 'BOARD', r: cell.r, c: cell.c };
      }
      // Allow comfortable near-board mobile thumb swipes while ignoring far desktop side-wall drags
      var v = renderer.view;
      var pad = v.isDesktop ? 42 : 76;
      var near = cell.x >= v.boardX - pad && cell.x <= v.boardX + v.boardSize + pad &&
                 cell.y >= v.boardY - pad && cell.y <= v.boardY + v.boardSize + pad;
      return { kind: near ? 'OUTSIDE_NEAR' : 'OUTSIDE_FAR', r: -1, c: -1 };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointerId !== null) return;
      if (sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') return;

      blurActiveButton();
      audio.unlock();
      activePointerId = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      maxDist = 0;
      gestureConsumed = false;
      downPointerType = e.pointerType || 'mouse';

      var hit = classifyTouchdown(e.clientX, e.clientY);
      downKind = hit.kind;
      downCellR = hit.r;
      downCellC = hit.c;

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

      // Never convert far off-board drags into unintended player moves
      if (downKind === 'OUTSIDE_FAR') return;

      // CRITICAL DECOUPLE: Pointerdowns on blue REFLECTOR tiles NEVER move player on mouse/pen,
      // and on touch require a deliberate long swipe (>= 44px) so rapid blue-tile clicks never kill Happy!
      if (downKind === 'REFLECTOR') {
        if (downPointerType !== 'touch' || dist < 44) return;
      }

      var swipeMin = downKind === 'HAPPY' ? 18 : 14;
      if (dist >= swipeMin) {
        var ax = Math.abs(dx);
        var ay = Math.abs(dy);
        var ratio = Math.max(ax, ay) / Math.max(0.001, Math.min(ax, ay));
        if (ratio >= 1.303 || dist >= swipeMin + 8) {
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

      if (!gestureConsumed) {
        if (downKind === 'REFLECTOR') {
          // Generous click tolerance on blue reflector tile without ever triggering movement!
          var upCell = renderer.clientToGrid(e.clientX, e.clientY);
          if ((upCell.inBoard && upCell.r === downCellR && upCell.c === downCellC) || (maxDist < 36 && elapsed < 480)) {
            sim.tapCell(downCellR, downCellC);
            syncUI();
          }
        } else if (maxDist < (downKind === 'HAPPY' ? 18 : 14) && elapsed < 380) {
          var cell = renderer.clientToGrid(e.clientX, e.clientY);
          if (cell.inBoard) {
            sim.tapCell(cell.r, cell.c);
            syncUI();
          }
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
    // DESKTOP KEYBOARD CONTROLS (Capture-phase Space guard prevents button swallowing!)
    // =========================================================================
    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = (e.key || '').toLowerCase();
      var isSpace = (code === 'Space' || e.key === ' ' || key === 'spacebar');

      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || isSpace) {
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
        blurActiveButton();
        sim.beginPlay(false);
        syncUI();
        return;
      }

      if (code === 'Enter' && sim.state.mode === 'PLAYING' && sim.state.drill && sim.state.drill.active && sim.state.drill.step === 4) {
        e.preventDefault();
        blurActiveButton();
        sim.tapCell(2, 4);
        syncUI();
        return;
      }

      if (key === 'r' || (code === 'Enter' && sim.state.mode === 'GAMEOVER')) {
        if (sim.state.mode === 'PLAYING' || sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') {
          e.preventDefault();
          blurActiveButton();
          sim.startNewRun(true);
          syncUI();
        }
        return;
      }

      if (sim.state.mode === 'PAUSED' || sim.state.mode === 'GAMEOVER') return;
      audio.unlock();

      if (isSpace) {
        e.stopPropagation();
        blurActiveButton();
        sim.tryTeaTaunt();
        syncUI();
        return;
      }

      if (code === 'ArrowUp' || key === 'w') {
        blurActiveButton();
        sim.executeSidestep(0);
        syncUI();
      } else if (code === 'ArrowRight' || key === 'd') {
        blurActiveButton();
        sim.executeSidestep(1);
        syncUI();
      } else if (code === 'ArrowDown' || key === 's') {
        blurActiveButton();
        sim.executeSidestep(2);
        syncUI();
      } else if (code === 'ArrowLeft' || key === 'a') {
        blurActiveButton();
        sim.executeSidestep(3);
        syncUI();
      }
    }, { capture: true, passive: false });

    // Prevent Space keyup from activating any previously focused HTML button during gameplay
    global.addEventListener('keyup', function (e) {
      var isSpace = (e.code === 'Space' || e.key === ' ');
      if (isSpace && (sim.state.mode === 'PLAYING' || sim.state.mode === 'TITLE_LIVE')) {
        e.preventDefault();
        e.stopPropagation();
        blurActiveButton();
      }
    }, { capture: true });

    // =========================================================================
    // UI BUTTON HANDLERS (blur() on click so Space/Arrows are never swallowed!)
    // =========================================================================
    if (btnStart) {
      btnStart.addEventListener('click', function () {
        btnStart.blur();
        if (sim.state.mode === 'TITLE_LIVE') {
          sim.beginPlay(false);
          syncUI();
        }
      });
    }

    if (btnDrill) {
      btnDrill.addEventListener('click', function () {
        btnDrill.blur();
        audio.unlock();
        sim.startDrill();
        syncUI();
      });
    }

    if (btnDrillPause) {
      btnDrillPause.addEventListener('click', function () {
        btnDrillPause.blur();
        audio.unlock();
        sim.startDrill();
        syncUI();
      });
    }

    if (btnSkipDrill) {
      btnSkipDrill.addEventListener('click', function () {
        btnSkipDrill.blur();
        audio.unlock();
        sim.skipDrill();
        syncUI();
      });
    }

    if (btnPause) {
      btnPause.addEventListener('click', function () {
        btnPause.blur();
        audio.unlock();
        if (sim.state.mode === 'PLAYING') {
          sim.pauseGame();
          syncUI();
        }
      });
    }

    if (btnResume) {
      btnResume.addEventListener('click', function () {
        btnResume.blur();
        audio.unlock();
        sim.resumeGame();
        syncUI();
      });
    }

    function handleRestart() {
      blurActiveButton();
      audio.unlock();
      sim.startNewRun(true);
      syncUI();
    }

    if (btnRestart) btnRestart.addEventListener('click', handleRestart);
    if (btnRestartPause) btnRestartPause.addEventListener('click', handleRestart);

    if (btnMute) {
      btnMute.addEventListener('click', function () {
        btnMute.blur();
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

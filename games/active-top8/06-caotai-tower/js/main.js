(function (global) {
  'use strict';

  const Caotai = global.Caotai || (global.Caotai = {});

  function boot() {
    const canvas = document.getElementById('game-canvas');
    const stageEl = document.getElementById('stage');

    const elScore = document.getElementById('hud-score');
    const elHeight = document.getElementById('hud-height');
    const elTeaLabel = document.getElementById('hud-tea-label');
    const elTeaFill = document.getElementById('hud-tea-fill');
    const elWindText = document.getElementById('hud-wind-text');
    const elMultChip = document.getElementById('hud-mult-chip');
    const elMultLock = document.getElementById('hud-mult-lock');
    const elMultText = document.getElementById('hud-mult-text');
    const elBestText = document.getElementById('hud-best-text');
    const elTitleBest = document.getElementById('title-best');
    const elMilestoneToast = document.getElementById('milestone-toast');

    const elActionDock = document.getElementById('action-dock');
    const btnStart = document.getElementById('btn-start');
    const btnMute = document.getElementById('btn-mute');
    const btnPause = document.getElementById('btn-pause');
    const btnResume = document.getElementById('btn-resume');
    const btnPauseRestart = document.getElementById('btn-pause-restart');
    const btnRestart = document.getElementById('btn-restart');
    const btnSeal = document.getElementById('btn-seal');
    const elSealTitle = document.getElementById('seal-title');
    const elSealLockBadge = document.getElementById('seal-lock-badge');
    const elSealSub = document.getElementById('seal-sub');
    const btnSlam = document.getElementById('btn-slam');
    const elSlamTitle = document.getElementById('slam-title');
    const elSlamSub = document.getElementById('slam-sub');
    const elSteamPips = document.getElementById('steam-pips');

    const elPauseScore = document.getElementById('pause-score');
    const elPauseHeight = document.getElementById('pause-height');
    const elPauseTiers = document.getElementById('pause-tiers');

    const overlayTitle = document.getElementById('overlay-title');
    const overlayPause = document.getElementById('overlay-pause');
    const overlayGameOver = document.getElementById('overlay-gameover');

    const certCanvas = document.getElementById('certificate-canvas');
    const certSerial = document.getElementById('cert-serial');
    const certStamp = document.getElementById('cert-stamp');
    const certScore = document.getElementById('cert-score');
    const certNewBest = document.getElementById('cert-new-best');
    const certHeight = document.getElementById('cert-height');
    const certStoolPct = document.getElementById('cert-stool-pct');
    const certMaxMult = document.getElementById('cert-max-mult');
    const certRescues = document.getElementById('cert-rescues');
    const certVerdictMain = document.getElementById('cert-verdict-main');
    const certVerdictSub = document.getElementById('cert-verdict-sub');

    const state = Caotai.createGameState();
    const audio = Caotai.createAudioEngine();
    audio.setMuted(state.muted);
    const renderer = Caotai.createRenderer(canvas);

    let sealShakeTimeout = 0;
    let slamWarnTimeout = 0;
    let milestoneTimeout = 0;

    function triggerButtonClass(btn, cls, ms) {
      btn.classList.remove(cls);
      global.requestAnimationFrame(() => {
        btn.classList.add(cls);
      });
      if (cls === 'is-shake') {
        if (sealShakeTimeout) global.clearTimeout(sealShakeTimeout);
        sealShakeTimeout = global.setTimeout(() => btn.classList.remove(cls), ms);
      } else if (cls === 'is-warn') {
        if (slamWarnTimeout) global.clearTimeout(slamWarnTimeout);
        slamWarnTimeout = global.setTimeout(() => btn.classList.remove(cls), ms);
      }
    }

    function hideMilestoneToast() {
      if (milestoneTimeout) {
        global.clearTimeout(milestoneTimeout);
        milestoneTimeout = 0;
      }
      if (elMilestoneToast) {
        elMilestoneToast.classList.add('is-hidden');
      }
    }

    function showMilestoneToast(text) {
      if (!elMilestoneToast || !text) return;
      elMilestoneToast.textContent = text;
      elMilestoneToast.classList.remove('is-hidden');
      if (milestoneTimeout) global.clearTimeout(milestoneTimeout);
      milestoneTimeout = global.setTimeout(() => {
        elMilestoneToast.classList.add('is-hidden');
        milestoneTimeout = 0;
      }, 2200);
    }

    // Timestamp-based (320ms) pointerdown + click deduplication (immune to cancelled-pointer swallowing!)
    function bindInstantAction(el, fn) {
      if (!el) return;
      let lastPointerTs = -9999;
      el.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        lastPointerTs = performance.now();
        fn();
      });
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (performance.now() - lastPointerTs < 320) return;
        fn();
      });
    }

    const world = Caotai.createPhysicsWorld(state, {
      onGentleDropStart() {
        audio.playDropLaunch();
      },
      onHeavySlamStart() {
        // Fires ONCE on slam launch (never duplicated on landing!)
        audio.playHydraulicSlam();
      },
      onEmptySteam() {
        audio.playEmptySteam();
        triggerButtonClass(btnSlam, 'is-warn', 280);
      },
      onLand(type, mode, streakCount) {
        audio.playMaterialLand(type, mode, streakCount);
      },
      onTapeWeld() {
        audio.playTapeWeld();
      },
      onSpringStraighten() {
        audio.playSpringBoing(true);
      },
      onTeaSpill() {
        audio.playTeaSpill();
      },
      onTeacupRattle() {
        audio.playTeacupRattle();
      },
      onRescueCatch() {
        audio.playRescueCatch();
      },
      onAirDrop() {
        audio.playAirDropWhistle();
      },
      onEdgeSlip(type) {
        audio.playDebrisBounce(type, 360);
      },
      onDebrisBounce(type, speed) {
        audio.playDebrisBounce(type, speed);
      },
      onSealReject() {
        audio.playSealReject();
        triggerButtonClass(btnSeal, 'is-shake', 300);
      },
      onSealStart(tierRecord) {
        renderer.bakeSealedTier(tierRecord);
        audio.playSealCascade(tierRecord.layerCount);
      },
      onSealComplete() {
        syncHUD(true);
      },
      onMilestone(ms) {
        showMilestoneToast(ms.text);
        if (audio.playMilestoneChime) audio.playMilestoneChime();
      },
      onCollapseStart() {
        hideMilestoneToast();
        audio.updateMusicMood(false, state.sealedTiers.length, 0, false, 0);
        audio.playCollapseWhistle();
        audio.playWallpaperTear();
        syncHUD(true);
      },
      onTeaColdStart() {
        hideMilestoneToast();
        audio.updateMusicMood(false, state.sealedTiers.length, 0, false, 0);
        audio.playColdTeaChime();
        syncHUD(true);
      },
      onGameOver() {
        showGameOver();
      },
    });

    // Resize listeners (zero getBoundingClientRect calls inside rAF!)
    function handleResize() {
      renderer.resize(world);
      if (state.phase === 'gameover') {
        renderer.renderCertificateCutaway(certCanvas, state);
      }
    }
    handleResize();
    global.addEventListener('resize', handleResize);
    global.addEventListener('orientationchange', handleResize);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', handleResize);
    }
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(handleResize).observe(canvas);
    }

    // Cached DOM HUD state to prevent redundant layout/DOM churn per frame
    const hudCache = {
      score: '',
      height: '',
      teaScale: -1,
      teaMode: '',
      wind: '',
      mult: '',
      locked: null,
      best: '',
      sealTitle: '',
      sealSub: '',
      sealClass: '',
      steamKey: '',
      slamTitle: '',
      slamSub: '',
      slamClass: '',
      dockDisabled: null,
    };

    function syncMuteBtn() {
      btnMute.textContent = state.muted ? '声关' : '声开';
      btnMute.classList.toggle('is-muted', state.muted);
    }

    function syncTitleBest() {
      elTitleBest.textContent = '历史最高：' + Caotai.formatYen(state.bestScore) + ' · ' + state.bestHeight.toFixed(1) + 'm';
    }

    function syncHUD(force) {
      const scoreStr = Caotai.formatYen(state.score);
      if (force || hudCache.score !== scoreStr) {
        hudCache.score = scoreStr;
        elScore.textContent = scoreStr;
      }

      // Uses frozen peak height during collapse transition so HUD never flashes 0.0m!
      const hStr = world.getDisplayHeightMeters().toFixed(1) + 'm';
      if (force || hudCache.height !== hStr) {
        hudCache.height = hStr;
        elHeight.textContent = hStr;
      }

      // GPU-composited scaleX() tea bar + 热茶 / 催工! / 快凉! status tag
      const teaRatio = Math.max(0, Math.min(1, state.teaTemp / 100));
      const teaQuant = Math.round(teaRatio * 200) / 200;
      if (force || hudCache.teaScale !== teaQuant) {
        hudCache.teaScale = teaQuant;
        elTeaFill.style.transform = 'scaleX(' + teaQuant.toFixed(3) + ')';
      }

      let teaMode = 'warm';
      let teaLabel = '热茶';
      if (state.teaTemp <= 18) {
        teaMode = 'cold';
        teaLabel = '快凉!';
      } else if (state.teaTemp <= 40) {
        teaMode = 'urge';
        teaLabel = '催工!';
      }
      if (force || hudCache.teaMode !== teaMode) {
        hudCache.teaMode = teaMode;
        elTeaLabel.textContent = teaLabel;
        elTeaLabel.className = 'tea-tag ' + (teaMode === 'cold' ? 'is-cold' : (teaMode === 'urge' ? 'is-urge' : 'is-warm'));
        elTeaFill.classList.toggle('is-cool', teaMode === 'cold');
      }

      const dir = world.windPreview > 12 ? '→' : (world.windPreview < -12 ? '←' : '·');
      const windStr = world.windLevel === 0 ? '微风 0级' : ('阵风 ' + dir + ' ' + world.windLevel + '级');
      if (force || hudCache.wind !== windStr) {
        hudCache.wind = windStr;
        elWindText.textContent = windStr;
      }

      const mult = Caotai.getGreedMultiplier(state.greedTier);
      const multStr = '倍率 ×' + mult;
      if (force || hudCache.mult !== multStr || hudCache.locked !== state.slamLocked) {
        hudCache.mult = multStr;
        hudCache.locked = state.slamLocked;
        elMultText.textContent = multStr;
        elMultLock.classList.toggle('is-hidden', !state.slamLocked);
        elMultChip.classList.toggle('is-locked', state.slamLocked);
        elSealLockBadge.classList.toggle('is-hidden', !state.slamLocked);
      }

      const bestStr = '最高 ' + Caotai.formatYen(Math.max(state.bestScore, state.score));
      if (force || hudCache.best !== bestStr) {
        hudCache.best = bestStr;
        elBestText.textContent = bestStr;
      }

      // Seal button dynamic preview & single-source canSealNow() stability gate
      const nBare = state.bareLayers.length;
      const sealReady = world.canSealNow();
      let sTitle = '贴牌封顶';
      let sSub = '草台 ' + nBare + '/3';
      let sClass = 'dock-btn seal-btn';

      if (nBare >= 3) {
        const preview = Caotai.calcSealPreview(state.bareLayers, state.greedTier, state.segmentAllCentered);
        if (sealReady) {
          sTitle = '封顶 +' + Caotai.formatYen(preview).slice(1) + '!';
          sSub = '×' + mult + ' · 立即变现';
          sClass = 'dock-btn seal-btn is-ready';
        } else {
          sTitle = '先拍正再封!';
          sSub = '×' + mult + ' · 倾角超限';
          sClass = 'dock-btn seal-btn is-unstable';
        }
      } else if (nBare > 0) {
        sSub = '草台 ' + nBare + '/3（×' + mult + '）';
      }

      if (force || hudCache.sealTitle !== sTitle) {
        hudCache.sealTitle = sTitle;
        elSealTitle.textContent = sTitle;
      }
      if (force || hudCache.sealSub !== sSub) {
        hudCache.sealSub = sSub;
        elSealSub.textContent = sSub;
      }
      if (force || hudCache.sealClass !== sClass) {
        hudCache.sealClass = sClass;
        btnSeal.className = sClass;
      }

      // Steam pips with half-pip charge visualization!
      const steamKey = state.steam + ':' + state.gentleDropHalf;
      if (force || hudCache.steamKey !== steamKey) {
        hudCache.steamKey = steamKey;
        const pips = elSteamPips.children;
        for (let i = 0; i < pips.length; i++) {
          const isFull = i < state.steam;
          const isHalf = !isFull && i === state.steam && state.gentleDropHalf > 0 && state.steam < 3;
          pips[i].classList.toggle('is-full', isFull);
          pips[i].classList.toggle('is-half', isHalf);
        }
      }

      // Dynamic material-specific heavy slam hint + panic rescue callout!
      const curMat = Caotai.MATERIALS[state.currentPieceType] || Caotai.MATERIALS.STOOL;
      let slamTitle = '邪修重拍';
      let slamSub = curMat.slamHint;
      let slamClass = 'dock-btn slam-btn';
      if (state.steam < 1) {
        slamSub = '蒸汽耗尽 · 轻放充能';
        slamClass = 'dock-btn slam-btn is-empty';
      } else if (world.isPanic && !world.ending.active) {
        slamTitle = '反压救杯!';
        slamSub = curMat.id === 'BRICK' ? '重砖反压 · 接杯+600' : '反向重拍 · 接杯+600';
        slamClass = 'dock-btn slam-btn is-rescue';
      }

      if (force || hudCache.slamTitle !== slamTitle) {
        hudCache.slamTitle = slamTitle;
        elSlamTitle.textContent = slamTitle;
      }
      if (force || hudCache.slamSub !== slamSub) {
        hudCache.slamSub = slamSub;
        elSlamSub.textContent = slamSub;
      }
      if (force || hudCache.slamClass !== slamClass) {
        hudCache.slamClass = slamClass;
        btnSlam.className = slamClass;
      }

      // Keep desktop right dock softly disabled during collapse transition instead of leaving empty void
      const dockDisabled = world.ending.active;
      if (force || hudCache.dockDisabled !== dockDisabled) {
        hudCache.dockDisabled = dockDisabled;
        elActionDock.classList.toggle('is-disabled', dockDisabled);
      }
    }

    function startNewRun(autoDropFirst) {
      audio.unlock();
      state.resetRun(true);
      renderer.clearBakedTiers();
      world.reset();
      state.phase = 'playing';

      stageEl.classList.remove('is-title');
      overlayTitle.classList.add('is-hidden');
      overlayPause.classList.add('is-hidden');
      overlayGameOver.classList.add('is-hidden');
      hideMilestoneToast();
      elActionDock.classList.remove('is-hidden');
      elActionDock.classList.remove('is-disabled');

      audio.setPlaying(true);
      audio.updateMusicMood(false, 0, 0, false, 0);

      // Silky opening: clicking start drops the first red plastic stool straight onto pedestal within 1s!
      if (autoDropFirst) {
        world.cranePhase = 0.04;
        world.craneX = 3.5;
        world.craneBlockY = 126;
        world.triggerDrop('gentle');
      }

      syncHUD(true);
      ensureLoopRunning();
    }

    function pauseGame(silentAuto) {
      if (state.phase !== 'playing' || world.ending.active) return;
      state.phase = 'paused';
      audio.setPlaying(false);
      elPauseScore.textContent = Caotai.formatYen(state.score);
      elPauseHeight.textContent = world.getDisplayHeightMeters().toFixed(1) + 'm';
      elPauseTiers.textContent = state.sealedTiers.length + '层';
      overlayPause.classList.remove('is-hidden');
      if (!silentAuto) {
        audio.playDropLaunch();
      }
    }

    function resumeGame() {
      if (state.phase !== 'paused') return;
      state.phase = 'playing';
      overlayPause.classList.add('is-hidden');
      audio.setPlaying(true);
      const altRatio = Math.min(1, world.cameraY * 0.11 / 85);
      const windNorm = Math.min(1, Math.abs(world.windAccel) / 280);
      audio.updateMusicMood(world.isPanic, state.sealedTiers.length, altRatio, world.coyoteTimer > 0, windNorm);
      lastTs = 0;
      ensureLoopRunning();
    }

    function showGameOver() {
      state.phase = 'gameover';
      audio.setPlaying(false);
      audio.playStampThud();

      if (!renderer.view.isDesktop) {
        elActionDock.classList.add('is-hidden');
      } else {
        elActionDock.classList.add('is-disabled');
      }
      overlayPause.classList.add('is-hidden');
      hideMilestoneToast();
      world.clearFloatTexts();
      overlayGameOver.classList.remove('is-hidden');

      const report = state.generateAccidentReport();
      certSerial.textContent = '验收编号 ' + report.serial;
      certStamp.textContent = report.stamp;
      certStamp.classList.remove('is-stamped');
      global.requestAnimationFrame(() => certStamp.classList.add('is-stamped'));

      certScore.textContent = Caotai.formatYen(state.score);
      certNewBest.classList.toggle('is-hidden', !state.isNewBest);
      certHeight.textContent = state.peakHeightMeters.toFixed(1) + 'm';
      certStoolPct.textContent = report.stoolPct + '%';
      certMaxMult.textContent = '×' + state.highestMultiplier;
      certRescues.textContent = state.rescueCount + '次';
      certVerdictMain.textContent = report.verdictMain;
      certVerdictSub.textContent = report.verdictSub;
      syncTitleBest();

      global.requestAnimationFrame(() => {
        renderer.renderCertificateCutaway(certCanvas, state);
      });
    }

    // ======================== Instant Controls (Touch + Mouse + Keyboard) ========================
    let activeStagePointerId = null;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      if (state.phase !== 'playing' || world.ending.active) return;
      if (activeStagePointerId !== null && e.pointerId !== activeStagePointerId) return;
      activeStagePointerId = e.pointerId;
      audio.unlock();
      if (e.button === 2) {
        world.triggerDrop('slam');
      } else {
        world.triggerDrop('gentle');
      }
      syncHUD(false);
    });

    const clearStagePointer = (e) => {
      if (e.pointerId === activeStagePointerId) {
        activeStagePointerId = null;
      }
    };
    canvas.addEventListener('pointerup', clearStagePointer);
    canvas.addEventListener('pointercancel', clearStagePointer);

    // Dual pointerdown + click bindings on all primary & tool buttons
    bindInstantAction(btnSeal, () => {
      audio.unlock();
      world.triggerSeal();
      syncHUD(false);
    });

    bindInstantAction(btnSlam, () => {
      audio.unlock();
      world.triggerDrop('slam');
      syncHUD(false);
    });

    bindInstantAction(btnStart, () => startNewRun(true));
    bindInstantAction(btnResume, () => resumeGame());
    bindInstantAction(btnPauseRestart, () => startNewRun(true));
    bindInstantAction(btnRestart, () => startNewRun(true));

    bindInstantAction(btnPause, () => {
      if (state.phase === 'playing' && !world.ending.active) pauseGame(false);
      else if (state.phase === 'paused') resumeGame();
    });

    bindInstantAction(btnMute, () => {
      audio.unlock();
      state.setMuted(!state.muted);
      audio.setMuted(state.muted);
      syncMuteBtn();
    });

    // Keyboard controls
    global.addEventListener('keydown', (e) => {
      const code = e.code;
      if (code === 'Space' || code === 'ArrowDown' || code === 'ArrowUp' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (state.phase === 'title') {
        if (code === 'Space' || code === 'Enter') {
          startNewRun(true);
        }
        return;
      }
      if (state.phase === 'gameover') {
        if (code === 'Space' || code === 'Enter') {
          startNewRun(true);
        }
        return;
      }
      if (state.phase === 'paused') {
        if (code === 'Escape' || code === 'Space' || code === 'Enter') {
          resumeGame();
        }
        return;
      }

      if (state.phase === 'playing' && !world.ending.active) {
        audio.unlock();
        if (code === 'Space') {
          world.triggerDrop('gentle');
        } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyS' || code === 'ArrowDown') {
          world.triggerDrop('slam');
        } else if (code === 'KeyE' || code === 'Enter') {
          world.triggerSeal();
        } else if (code === 'Escape' || code === 'KeyP') {
          pauseGame(false);
        }
        syncHUD(false);
      }
    });

    // ======================== Main rAF Loop & Triple Background Pause ========================
    let rafId = 0;
    let lastTs = 0;
    let isHiddenOrBlurred = false;

    function tick(ts) {
      if (isHiddenOrBlurred) {
        rafId = 0;
        return;
      }
      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(Math.max(0, (ts - lastTs) / 1000), 0.05);
      lastTs = ts;

      world.step(dt);
      if (state.phase === 'playing') {
        const altRatio = Math.min(1, (world.cameraY * 0.11) / 85);
        const windNorm = Math.min(1, Math.abs(world.windAccel) / 280);
        audio.updateMusicMood(
          world.isPanic && !world.ending.active,
          state.sealedTiers.length,
          altRatio,
          world.coyoteTimer > 0 && !world.ending.active,
          windNorm
        );
        syncHUD(false);
      }

      const beatState = audio.getBeatState();
      renderer.render(world, state, beatState);

      rafId = global.requestAnimationFrame(tick);
    }

    function ensureLoopRunning() {
      if (isHiddenOrBlurred || rafId) return;
      lastTs = 0;
      rafId = global.requestAnimationFrame(tick);
    }

    function stopLoopForBackground() {
      isHiddenOrBlurred = true;
      hideMilestoneToast();
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
      audio.suspendForBackground();
      if (state.phase === 'playing' && !world.ending.active) {
        pauseGame(true);
      }
    }

    function resumeLoopFromBackground() {
      if (document.hidden) return;
      isHiddenOrBlurred = false;
      audio.resumeFromBackground();
      ensureLoopRunning();
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoopForBackground();
      else resumeLoopFromBackground();
    });
    global.addEventListener('pagehide', stopLoopForBackground);
    global.addEventListener('blur', stopLoopForBackground);
    global.addEventListener('pageshow', resumeLoopFromBackground);
    global.addEventListener('focus', resumeLoopFromBackground);

    // Initial HUD & live scenic open-stage render
    syncMuteBtn();
    syncTitleBest();
    syncHUD(true);
    ensureLoopRunning();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

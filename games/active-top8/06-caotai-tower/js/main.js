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
    const elTeaSec = document.getElementById('hud-tea-sec');
    const elTiltLabel = document.getElementById('hud-tilt-label');
    const elTiltNeedle = document.getElementById('hud-tilt-needle');
    const elTiltDeg = document.getElementById('hud-tilt-deg');
    const elAssetCard = document.getElementById('asset-card');
    const elHudTools = document.querySelector('.hud-tools');
    const elDesktopKeys = document.querySelector('.desktop-keys');
    const elOpeningCoach = document.getElementById('opening-coach');
    const elCoachGrace = document.getElementById('coach-grace-text');
    const elCoachStep1 = document.getElementById('coach-step-1');
    const elCoachStep2 = document.getElementById('coach-step-2');
    const elCoachStep3 = document.getElementById('coach-step-3');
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
    let lastUiActionTs = -9999;
    let gameOverShownAt = 0;
    const UI_CLICK_ISOLATION_MS = 160;
    const GAMEOVER_KEY_LOCK_MS = 800;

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

    // Strictly isolate HUD / Dock UI pointer interactions so clicks NEVER leak onto canvas or crane!
    function isolateUiContainer(el) {
      if (!el) return;
      const stop = (e) => {
        e.stopPropagation();
        lastUiActionTs = performance.now();
      };
      el.addEventListener('pointerdown', stop);
      el.addEventListener('mousedown', stop);
      el.addEventListener('touchstart', stop, { passive: true });
      el.addEventListener('click', stop);
    }

    // Timestamp-based (320ms) pointerdown + click deduplication with strict canvas isolation
    function bindInstantAction(el, fn) {
      if (!el) return;
      let lastPointerTs = -9999;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        lastUiActionTs = performance.now();
        if (e.button && e.button !== 0) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        lastPointerTs = performance.now();
        fn();
        if (el.blur) el.blur();
      });
      el.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        lastUiActionTs = performance.now();
      });
      el.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        lastUiActionTs = performance.now();
      }, { passive: true });
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastUiActionTs = performance.now();
        if (performance.now() - lastPointerTs < 320) return;
        fn();
        if (el.blur) el.blur();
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
      teaSec: '',
      tiltZone: '',
      tiltDeg: '',
      tiltShift: '',
      coachVisible: null,
      coachGrace: '',
      coachStage: '',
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

    function resetHudCache() {
      hudCache.score = '';
      hudCache.height = '';
      hudCache.teaScale = -1;
      hudCache.teaMode = '';
      hudCache.teaSec = '';
      hudCache.tiltZone = '';
      hudCache.tiltDeg = '';
      hudCache.tiltShift = '';
      hudCache.coachVisible = null;
      hudCache.coachGrace = '';
      hudCache.coachStage = '';
      hudCache.wind = '';
      hudCache.mult = '';
      hudCache.locked = null;
      hudCache.best = '';
      hudCache.sealTitle = '';
      hudCache.sealSub = '';
      hudCache.sealClass = '';
      hudCache.steamKey = '';
      hudCache.slamTitle = '';
      hudCache.slamSub = '';
      hudCache.slamClass = '';
      hudCache.dockDisabled = null;
    }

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

      // GPU-composited scaleX() tea bar + explicit remaining seconds + 保温/热茶/催工!/快凉! tag
      const teaRatio = Math.max(0, Math.min(1, state.teaTemp / 100));
      const teaQuant = Math.round(teaRatio * 200) / 200;
      if (force || hudCache.teaScale !== teaQuant) {
        hudCache.teaScale = teaQuant;
        elTeaFill.style.transform = 'scaleX(' + teaQuant.toFixed(3) + ')';
      }

      const teaGraceFrozen = world.isTeaGraceFrozen();
      const teaRemSec = world.getTeaRemainingSeconds();
      const teaSecStr = teaRemSec <= 0
        ? '0.0s'
        : (teaRemSec < 9.95 ? (teaRemSec.toFixed(1) + 's') : (Math.round(teaRemSec) + 's'));
      if (force || hudCache.teaSec !== teaSecStr) {
        hudCache.teaSec = teaSecStr;
        if (elTeaSec) elTeaSec.textContent = teaSecStr;
      }

      let teaMode = 'warm';
      let teaLabel = '热茶';
      if (teaGraceFrozen) {
        teaMode = 'grace';
        teaLabel = '保温';
      } else if (state.teaTemp <= 18) {
        teaMode = 'cold';
        teaLabel = '快凉!';
      } else if (state.teaTemp <= 40) {
        teaMode = 'urge';
        teaLabel = '催工!';
      }
      if (force || hudCache.teaMode !== teaMode) {
        hudCache.teaMode = teaMode;
        elTeaLabel.textContent = teaLabel;
        const modeCls = teaMode === 'grace'
          ? 'is-grace'
          : (teaMode === 'cold' ? 'is-cold' : (teaMode === 'urge' ? 'is-urge' : 'is-warm'));
        elTeaLabel.className = 'tea-tag ' + modeCls;
        elTeaFill.classList.toggle('is-cool', teaMode === 'cold');
        elTeaFill.classList.toggle('is-grace', teaMode === 'grace');
        if (elTeaSec) {
          elTeaSec.className = 'tea-sec ' + modeCls;
        }
      }

      // Visible Green / Yellow / Red Tilt Gauge (绿稳 → 黄微斜 → 红危斜)
      const tilt = world.getTiltStatus();
      const tiltShiftPct = (Math.max(-1, Math.min(1, tilt.norm)) * 46).toFixed(1) + '%';
      if (force || hudCache.tiltShift !== tiltShiftPct) {
        hudCache.tiltShift = tiltShiftPct;
        if (elTiltNeedle) {
          elTiltNeedle.style.transform = 'translateX(' + tiltShiftPct + ')';
        }
      }
      const tiltDegStr = tilt.absDeg.toFixed(1) + '°';
      if (force || hudCache.tiltDeg !== tiltDegStr) {
        hudCache.tiltDeg = tiltDegStr;
        if (elTiltDeg) elTiltDeg.textContent = tiltDegStr;
      }
      if (force || hudCache.tiltZone !== tilt.zone) {
        hudCache.tiltZone = tilt.zone;
        const zCls = tilt.zone === 'danger' ? 'is-danger' : (tilt.zone === 'warn' ? 'is-warn' : 'is-safe');
        if (elTiltLabel) {
          elTiltLabel.textContent = tilt.label;
          elTiltLabel.className = 'tilt-tag ' + zCls;
        }
        if (elTiltDeg) {
          elTiltDeg.className = 'tilt-deg ' + zCls;
        }
      }

      // Crisp 3-step opening coach (clears naturally after first seal or stacking past 3rd layer)
      const showCoach = (
        state.phase === 'playing' &&
        !world.ending.active &&
        !world.sealing.active &&
        !state.hasSealedOnce &&
        state.sealedTiers.length === 0 &&
        world.playerDropCount < 4
      );
      if (force || hudCache.coachVisible !== showCoach) {
        hudCache.coachVisible = showCoach;
        if (elOpeningCoach) elOpeningCoach.classList.toggle('is-hidden', !showCoach);
      }
      if (showCoach && elOpeningCoach) {
        const graceLabel = teaGraceFrozen
          ? ('首落前茶温暂缓 · ' + Math.ceil(world.openingGraceRemaining) + 's')
          : '茶温倒计时已开启';
        if (force || hudCache.coachGrace !== graceLabel) {
          hudCache.coachGrace = graceLabel;
          if (elCoachGrace) {
            elCoachGrace.textContent = graceLabel;
            elCoachGrace.classList.toggle('is-live', !teaGraceFrozen);
          }
        }
        const nBareNow = state.bareLayers.length;
        const stageKey = (nBareNow >= 3 ? 'seal' : (world.playerDroppedOnce ? 'stack' : 'aim')) + ':' + tilt.zone;
        if (force || hudCache.coachStage !== stageKey) {
          hudCache.coachStage = stageKey;
          if (elCoachStep1) {
            elCoachStep1.classList.toggle('is-active', nBareNow < 3);
            elCoachStep1.classList.toggle('is-done', nBareNow >= 3);
          }
          if (elCoachStep2) {
            elCoachStep2.classList.toggle('is-active', nBareNow >= 3);
            elCoachStep2.classList.remove('is-done');
          }
          if (elCoachStep3) {
            elCoachStep3.classList.toggle('is-active', nBareNow >= 3 || tilt.zone !== 'safe');
            elCoachStep3.classList.remove('is-done');
          }
        }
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

      // Seal button dynamic preview: full 100% seal, amber 70% "斜塔特价封顶", or 0.6s pre-input buffer!
      const nBare = state.bareLayers.length;
      const sealReady = world.canSealNow();
      const sealBuffered = world.sealBufferTimer > 0;
      const sealTilted = world.isTiltedForSeal();
      let sTitle = '贴牌封顶';
      let sSub = '草台 ' + nBare + '/3';
      let sClass = 'dock-btn seal-btn';

      if (sealBuffered) {
        sTitle = '待稳封顶…';
        sSub = sealTilted ? '已预约 · 落稳7折封顶' : '已预约 · 落稳自动封顶';
        sClass = 'dock-btn seal-btn is-buffered';
      } else if (nBare >= 3) {
        const preview = Caotai.calcSealPreview(state.bareLayers, state.greedTier, state.segmentAllCentered, sealTilted);
        if (sealReady) {
          if (sealTilted) {
            sTitle = '斜塔特价 +' + Caotai.formatYen(preview).slice(1);
            sSub = '7折封顶 · 拍正拿满价';
            sClass = 'dock-btn seal-btn is-tilted-seal';
          } else {
            sTitle = '封顶 +' + Caotai.formatYen(preview).slice(1) + '!';
            sSub = '×' + mult + ' · 稳塔满价';
            sClass = 'dock-btn seal-btn is-ready';
          }
        } else {
          sTitle = sealTilted
            ? ('斜塔特价 +' + Caotai.formatYen(preview).slice(1))
            : ('封顶 +' + Caotai.formatYen(preview).slice(1) + '!');
          sSub = '落稳中 · 可提前点预约';
          sClass = sealTilted ? 'dock-btn seal-btn is-tilted-seal' : 'dock-btn seal-btn is-ready';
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
      if (sealShakeTimeout) {
        global.clearTimeout(sealShakeTimeout);
        sealShakeTimeout = 0;
      }
      if (slamWarnTimeout) {
        global.clearTimeout(slamWarnTimeout);
        slamWarnTimeout = 0;
      }
      btnSeal.classList.remove('is-shake');
      btnSlam.classList.remove('is-warn');

      // Full clean reset across state, world, timers, pointer state, and HUD cache (fixes pause-restart stale tea!)
      activeStagePointerId = null;
      lastTs = 0;
      if (!document.hidden) {
        isHiddenOrBlurred = false;
      }
      state.resetRun(true);
      renderer.clearBakedTiers();
      world.reset();
      state.teaTemp = 100;
      state.phase = 'playing';
      resetHudCache();

      stageEl.classList.remove('is-title');
      overlayTitle.classList.add('is-hidden');
      overlayPause.classList.add('is-hidden');
      overlayGameOver.classList.add('is-hidden');
      hideMilestoneToast();
      elActionDock.classList.remove('is-hidden');
      elActionDock.classList.remove('is-disabled');

      audio.setPlaying(true);
      audio.updateMusicMood(false, 0, 0, false, 0);

      // Silky opening: auto-drop the base red plastic stool cleanly without consuming first-run tea grace!
      if (autoDropFirst) {
        world.cranePhase = 0.04;
        world.craneX = 3.5;
        world.craneVx = 0;
        world.craneBlockY = 126;
        world.triggerDrop('gentle', true);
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
      if (!document.hidden) {
        isHiddenOrBlurred = false;
      }
      overlayPause.classList.add('is-hidden');
      audio.setPlaying(true);
      const altRatio = Math.min(1, world.cameraY * 0.11 / 85);
      const windNorm = Math.min(1, Math.abs(world.windAccel) / 280);
      audio.updateMusicMood(world.isPanic, state.sealedTiers.length, altRatio, world.coyoteTimer > 0, windNorm);
      lastTs = 0;
      syncHUD(true);
      ensureLoopRunning();
    }

    function showGameOver() {
      state.phase = 'gameover';
      gameOverShownAt = performance.now();
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      audio.setPlaying(false);
      audio.playStampThud();

      if (!renderer.view.isDesktop) {
        elActionDock.classList.add('is-hidden');
      } else {
        elActionDock.classList.add('is-disabled');
      }
      overlayPause.classList.add('is-hidden');
      if (elOpeningCoach) elOpeningCoach.classList.add('is-hidden');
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
      if (e.target !== canvas) return;
      if (performance.now() - lastUiActionTs < UI_CLICK_ISOLATION_MS) return;
      if (e.composedPath) {
        const path = e.composedPath();
        for (let i = 0; i < path.length; i++) {
          const node = path[i];
          if (node && node.matches && node.matches('button, .action-dock, .hud-top, .hud-tools, .asset-card, .overlay, .coach-card')) {
            return;
          }
        }
      }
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

    isolateUiContainer(elAssetCard);
    isolateUiContainer(elHudTools);
    isolateUiContainer(elDesktopKeys);
    isolateUiContainer(overlayPause);
    isolateUiContainer(overlayGameOver);

    const clearStagePointer = (e) => {
      if (e.pointerId === activeStagePointerId) {
        activeStagePointerId = null;
      }
    };
    canvas.addEventListener('pointerup', clearStagePointer);
    canvas.addEventListener('pointercancel', clearStagePointer);

    // Dual pointerdown + click bindings on all primary & tool buttons
    bindInstantAction(btnSeal, () => {
      if (state.phase !== 'playing' || world.ending.active) return;
      audio.unlock();
      world.triggerSeal();
      syncHUD(false);
    });

    bindInstantAction(btnSlam, () => {
      if (state.phase !== 'playing' || world.ending.active) return;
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
          e.preventDefault();
          if (performance.now() - gameOverShownAt >= GAMEOVER_KEY_LOCK_MS) {
            startNewRun(true);
          }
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

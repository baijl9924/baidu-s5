/* Main controller: S5 lifecycle, SafeStorage, dual touch/keyboard input, HUD & overlay sync */
(function () {
  'use strict';

  var STORAGE_KEY_BEST = 'cyber_pond_best';
  var STORAGE_KEY_MUTE = 'cyber_pond_mute';
  var STORAGE_KEY_CODEX = 'cyber_pond_codex';
  var STORAGE_KEY_STARS = 'cyber_pond_stars';
  var STORAGE_KEY_TUT = 'cyber_pond_tut';

  function getSafeStorage() {
    var mem = {};
    return {
      get: function (key, fallback) {
        try {
          var v = window.localStorage.getItem(key);
          return v !== null ? v : fallback;
        } catch (_) {
          return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : fallback;
        }
      },
      set: function (key, val) {
        mem[key] = String(val);
        try {
          window.localStorage.setItem(key, String(val));
        } catch (_) {}
      }
    };
  }

  var store = getSafeStorage();
  var stage = document.getElementById('stage');
  var canvas = document.getElementById('game-canvas');
  var polaroidCanvas = document.getElementById('polaroid-canvas');

  // HUD & Overlays
  var hudTop = document.getElementById('hud-top');
  var hudWave = document.getElementById('hud-wave');
  var hudScore = document.getElementById('hud-score');
  var hudKoi = document.getElementById('hud-koi');

  var overlayTitle = document.getElementById('overlay-title');
  var overlayPick = document.getElementById('overlay-pick');
  var overlayPause = document.getElementById('overlay-pause');
  var overlayResult = document.getElementById('overlay-result');

  var titleBest = document.getElementById('title-best');
  var slipList = document.getElementById('slip-list');
  var pickEyebrow = document.getElementById('pick-eyebrow');
  var pickTip = document.getElementById('pick-tip');
  var pauseSlips = document.getElementById('pause-slips');

  var resultEyebrow = document.getElementById('result-eyebrow');
  var resultTitle = document.getElementById('result-title');
  var resultSeal = document.getElementById('result-seal');
  var polaroidCaption = document.getElementById('polaroid-caption');
  var starCrown = document.getElementById('star-crown');
  var starWhale = document.getElementById('star-whale');
  var starSight = document.getElementById('star-sight');
  var resultResHook = document.getElementById('result-res-hook');
  var receiptQuip = document.getElementById('receipt-quip');
  var statScore = document.getElementById('stat-score');
  var statKoi = document.getElementById('stat-koi');
  var statSwallow = document.getElementById('stat-swallow');
  var statFake = document.getElementById('stat-fake');
  var resultSlips = document.getElementById('result-slips');

  // Buttons
  var btnStart = document.getElementById('btn-start');
  var btnPause = document.getElementById('btn-pause');
  var btnMute = document.getElementById('btn-mute');
  var btnResume = document.getElementById('btn-resume');
  var btnRestartPause = document.getElementById('btn-restart-pause');
  var btnMutePause = document.getElementById('btn-mute-pause');
  var btnEndless = document.getElementById('btn-endless');
  var btnRestart = document.getElementById('btn-restart');

  var audio = new window.CyberPondAudio();
  var renderer = new window.CyberPondRender(canvas);

  var savedMute = store.get(STORAGE_KEY_MUTE, '0') === '1';
  audio.muted = savedMute;

  // Persistent Resonance Codex & Best Stars (resilient to denied localStorage)
  var codexList = [];
  (function loadCodex() {
    var raw = store.get(STORAGE_KEY_CODEX, '');
    if (!raw) return;
    var parts = raw.split(',');
    for (var i = 0; i < parts.length; i++) {
      var id = parts[i].trim();
      if (id && codexList.indexOf(id) === -1) codexList.push(id);
    }
  })();
  var bestStars = parseInt(store.get(STORAGE_KEY_STARS, '0'), 10) || 0;

  function recordCodex(resId) {
    if (!resId) return;
    if (codexList.indexOf(resId) === -1) {
      codexList.push(resId);
      store.set(STORAGE_KEY_CODEX, codexList.join(','));
    }
  }

  // Cached HUD strings (avoid redundant DOM writes every frame)
  var hudCache = { wave: '', score: '', koi: '' };
  var stageRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

  // Active timers, 450ms transition click-through locks, pick lock & rAF tracking
  var TRANSITION_LOCK_MS = 450;
  var rafId = 0;
  var lastTs = 0;
  var isBackgrounded = false;
  var activePointerId = null;
  var pickLocked = false;
  var resultShownAtMs = 0;
  var modalOpenedAtMs = 0;
  var playEnteredAtMs = 0;
  var lockVisualTimer = 0;

  var sim = new window.CyberPondSim(handleSimEvent);
  sim.bestScore = parseInt(store.get(STORAGE_KEY_BEST, '0'), 10) || 0;
  sim.tutorialDone = store.get(STORAGE_KEY_TUT, '0') === '1';
  if (sim.guide) sim.guide.enabled = !sim.tutorialDone;

  function clearOverlayLockClasses() {
    if (lockVisualTimer) {
      window.clearTimeout(lockVisualTimer);
      lockVisualTimer = 0;
    }
    overlayPick.classList.remove('is-transition-locked');
    overlayPause.classList.remove('is-transition-locked');
    overlayResult.classList.remove('is-transition-locked');
  }

  function applyOverlayLock(overlayEl) {
    clearOverlayLockClasses();
    modalOpenedAtMs = performance.now();
    if (overlayEl) {
      overlayEl.classList.add('is-transition-locked');
      lockVisualTimer = window.setTimeout(function () {
        lockVisualTimer = 0;
        overlayEl.classList.remove('is-transition-locked');
      }, TRANSITION_LOCK_MS);
    }
  }

  function isModalLocked() {
    return (performance.now() - modalOpenedAtMs) < TRANSITION_LOCK_MS;
  }

  function markPlayEntered() {
    clearOverlayLockClasses();
    playEnteredAtMs = performance.now();
  }

  function isPlayInputLocked() {
    return (performance.now() - playEnteredAtMs) < TRANSITION_LOCK_MS;
  }

  function clearActiveInputs() {
    if (activePointerId !== null) {
      try { canvas.releasePointerCapture(activePointerId); } catch (_) {}
      activePointerId = null;
    }
    sim.cursor.keys.up = false;
    sim.cursor.keys.down = false;
    sim.cursor.keys.left = false;
    sim.cursor.keys.right = false;
    if (sim.hoverPond) sim.hoverPond.active = false;
    sim.inputCancel();
  }

  function handleSimEvent(name, payload) {
    if (name === 'gameStart') {
      renderer.hasSnapshot = false;
      pickLocked = false;
      markPlayEntered();
      audio.startBgm();
      syncAllUI();
    } else if (name === 'baitDrop') {
      audio.playBaitDrop(payload.level);
    } else if (name === 'ladleEmpty') {
      audio.playLadleEmpty();
    } else if (name === 'swipeStart') {
      audio.playSwipe(payload.speed);
    } else if (name === 'vortexBoom') {
      audio.playVortexBoom(payload.chainTier, payload.isGold);
    } else if (name === 'fishSwallow') {
      audio.queueSwallow(payload.chainTier || 1);
    } else if (name === 'koiRescue') {
      audio.playKoiRescue(payload.multiplier, payload.isDragon);
    } else if (name === 'koiStartle') {
      audio.playKoiStartle();
    } else if (name === 'dualClear') {
      audio.playDualClear();
    } else if (name === 'fakeExpose') {
      audio.playFakeExpose();
    } else if (name === 'fakeMisscoop') {
      audio.playFakeMisscoop();
    } else if (name === 'pufferArm') {
      audio.playPufferArm();
    } else if (name === 'pufferBoom') {
      audio.playPufferBoom();
    } else if (name === 'pufferLaunch' || name === 'pufferBounce') {
      audio.playPufferBounce(payload.bounceIdx || 0);
    } else if (name === 'ceramicClang') {
      audio.playCeramicCrack(false);
    } else if (name === 'bossArrive') {
      audio.playBossArrive();
    } else if (name === 'bossSonicShatter') {
      audio.playSonicShatter();
    } else if (name === 'bossArmorBreak' || name === 'bossDefeat') {
      audio.playCeramicCrack(true);
    } else if (name === 'bossMegaphone') {
      audio.playMegaphone();
    } else if (name === 'feverStart') {
      audio.playFeverStart();
    } else if (name === 'heartbeat') {
      audio.playHeartbeat(payload.flood);
    } else if (name === 'waveClear') {
      if (!payload || !payload.pickAfter) {
        audio.playWaveClear(payload ? payload.wave : sim.wave);
      }
    } else if (name === 'openPick') {
      pickLocked = false;
      clearActiveInputs();
      applyOverlayLock(overlayPick);
      audio.pauseForPick();
      renderPickOverlay(payload);
      syncAllUI();
    } else if (name === 'resonanceActivate') {
      if (payload.resonance) recordCodex(payload.resonance.id);
      markPlayEntered();
      audio.resumeForGameplay();
      audio.playSlipPick(true);
      syncAllUI();
    } else if (name === 'slipPick') {
      markPlayEntered();
      audio.resumeForGameplay();
      audio.playSlipPick(false);
      syncAllUI();
    } else if (name === 'waveStart') {
      if (sim.mode === 'playing' && !isBackgrounded && !document.hidden) {
        audio.setIntensity(sim.wave, sim.flood, sim.feverTimer > 0);
        audio.resumeForGameplay();
      }
      syncAllUI();
    } else if (name === 'guideComplete') {
      store.set(STORAGE_KEY_TUT, '1');
    } else if (name === 'gameEnd') {
      clearActiveInputs();
      resultShownAtMs = performance.now();
      applyOverlayLock(overlayResult);
      store.set(STORAGE_KEY_BEST, String(payload.bestScore));
      if (payload.bounty && payload.bounty.stars > bestStars) {
        bestStars = payload.bounty.stars;
        store.set(STORAGE_KEY_STARS, String(bestStars));
      }
      audio.stopBgm();
      if (payload.outcome === 'victory') {
        audio.playVictory();
      } else {
        audio.playGameOver();
      }
      renderer.render(sim, 0.016);
      renderResultOverlay(payload);
      syncAllUI();
    }
  }

  function updateMuteButtons() {
    var m = audio.muted;
    btnMute.textContent = m ? '声关' : '声开';
    btnMutePause.textContent = m ? '音效：关' : '音效：开';
  }

  function selectSlipOnce(slipId) {
    if (pickLocked || sim.mode !== 'pick' || isModalLocked()) return;
    pickLocked = true;
    audio.resumeForGameplay();
    if (!sim.chooseSlip(slipId)) {
      pickLocked = false;
      audio.pauseForPick();
    }
  }

  function renderOwnedChips(container) {
    container.innerHTML = '';
    for (var i = 0; i < sim.ownedSlips.length; i++) {
      var sl = sim.SLIPS[sim.ownedSlips[i]];
      if (!sl) continue;
      var chip = document.createElement('span');
      chip.className = 'owned-chip';
      chip.textContent = sl.code + '·' + sl.name;
      container.appendChild(chip);
    }
    for (var r = 0; r < sim.activeResonances.length; r++) {
      var resObj = sim.getResonanceDef(sim.activeResonances[r]);
      if (!resObj) continue;
      var rChip = document.createElement('span');
      rChip.className = 'owned-chip res';
      rChip.textContent = '★' + resObj.seal + '·' + resObj.name;
      container.appendChild(rChip);
    }
  }

  function renderPickOverlay(payload) {
    pickEyebrow.textContent = '第 ' + payload.waveCompleted + ' 波通关 · 赠竹签一枚';
    pickTip.textContent = sim.ownedSlips.length > 0
      ? '标红印「★共振」的竹签可与囊中竹签联动升级！（键盘 1/2/3 速选）'
      : '择一竹签入囊，后续波次可配成双签共振奇效。（键盘 1/2/3 速选）';

    slipList.innerHTML = '';
    var opts = payload.options || [];
    for (var i = 0; i < opts.length; i++) {
      (function (opt, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slip-card' + (opt.resonance ? ' has-resonance' : '');

        var head = document.createElement('div');
        head.className = 'slip-head';

        var leftWrap = document.createElement('span');
        leftWrap.className = 'slip-name-wrap';

        var keyBadge = document.createElement('span');
        keyBadge.className = 'slip-key';
        keyBadge.textContent = String(idx + 1);
        leftWrap.appendChild(keyBadge);

        var titleWrap = document.createElement('span');
        titleWrap.className = 'slip-name';
        titleWrap.textContent = opt.slip.name;
        leftWrap.appendChild(titleWrap);

        head.appendChild(leftWrap);

        var tag = document.createElement('span');
        if (opt.resonance) {
          tag.className = 'slip-badge';
          tag.textContent = '★' + opt.resonance.seal + '·' + opt.resonance.name;
        } else {
          tag.className = 'slip-code';
          tag.textContent = '竹签 ' + opt.slip.code;
        }
        head.appendChild(tag);
        btn.appendChild(head);

        var desc = document.createElement('span');
        desc.className = 'slip-desc';
        desc.textContent = opt.slip.desc;
        btn.appendChild(desc);

        if (opt.resonance) {
          var syn = document.createElement('span');
          syn.className = 'slip-syn';
          syn.textContent = '共振特效：' + opt.resonance.desc;
          btn.appendChild(syn);
        }

        btn.addEventListener('click', function () {
          selectSlipOnce(opt.slip.id);
        });
        slipList.appendChild(btn);
      })(opts[i], i);
    }
  }

  function applyBountyStamp(el, item) {
    if (!el || !item) return;
    el.textContent = (item.earned ? '★' : '☆') + item.label;
    el.classList.toggle('earned', !!item.earned);
  }

  function renderResultOverlay(payload) {
    var win = payload.outcome === 'victory';
    var bounty = payload.bounty || sim.evaluateBounties(payload.outcome);
    resultEyebrow.textContent = win ? '满月塘王已破 · 今日清塘水产战报' : '第 ' + payload.wave + ' 波沸溢 · 今日清塘水产战报';
    resultTitle.textContent = win ? '满月封王 · 清塘大吉' : '鱼灾溢塘 · 惜败收竿';
    resultSeal.textContent = win ? (bounty.stars >= 3 ? '三星封王' : '封王') : '溢塘';
    polaroidCaption.textContent = sim.snapshotCaption || '沸塘实拍 · 现场存证';

    applyBountyStamp(starCrown, bounty.items[0]);
    applyBountyStamp(starWhale, bounty.items[1]);
    applyBountyStamp(starSight, bounty.items[2]);
    receiptQuip.textContent = payload.quip || sim.buildComedicCaption(payload.outcome, bounty.stars);

    // Next-run Resonance Codex recipe preview hook!
    var totalRes = sim.RESONANCES.length;
    var nextHint = null;
    for (var r = 0; r < totalRes; r++) {
      if (codexList.indexOf(sim.RESONANCES[r].id) === -1) {
        nextHint = sim.RESONANCES[r];
        break;
      }
    }
    if (resultResHook) {
      if (nextHint) {
        var sA = sim.SLIPS[nextHint.pair[0]];
        var sB = sim.SLIPS[nextHint.pair[1]];
        resultResHook.textContent = '共振图鉴 ' + codexList.length + '/' + totalRes + ' · 下局可凑「' + sA.code + '+' + sB.code + ' → ' + nextHint.name + '」';
      } else {
        resultResHook.textContent = '共振图鉴 ' + totalRes + '/' + totalRes + ' 全收录 · 青瓷清塘大宗师！';
      }
    }

    statScore.textContent = payload.score.toLocaleString('zh-CN');
    statKoi.textContent = payload.stats.koiRescued + ' 条';
    statSwallow.textContent = payload.stats.maxSwallow + ' 条';
    statFake.textContent = payload.stats.fakesExposed + ' 次';

    renderOwnedChips(resultSlips);
    renderer.paintPolaroidTo(polaroidCanvas);

    if (win) {
      btnEndless.classList.remove('is-hidden');
    } else {
      btnEndless.classList.add('is-hidden');
    }
  }

  function syncHudDynamic() {
    if (sim.mode !== 'playing') return;
    var def = sim.getWaveDef(sim.wave);
    var wText = 'W' + sim.wave + ' · ' + def.shortName;
    var sText = sim.score + '分 · ×' + sim.multiplier;
    var kText = def.hasBoss && !sim.endlessMode
      ? '塘王战'
      : ('活人 ' + sim.waveKoiRescued + '/' + def.koiQuota);

    if (hudCache.wave !== wText) {
      hudCache.wave = wText;
      hudWave.textContent = wText;
    }
    if (hudCache.score !== sText) {
      hudCache.score = sText;
      hudScore.textContent = sText;
    }
    if (hudCache.koi !== kText) {
      hudCache.koi = kText;
      hudKoi.textContent = kText;
    }
  }

  function syncAllUI() {
    updateMuteButtons();
    if (sim.bestScore > 0 || codexList.length > 0) {
      var bestTxt = '历史最高：' + sim.bestScore.toLocaleString('zh-CN') + ' 分';
      if (codexList.length > 0) bestTxt += ' · 共振图鉴 ' + codexList.length + '/6';
      if (bestStars > 0) bestTxt += ' · ' + '★'.repeat(Math.min(3, bestStars));
      titleBest.textContent = bestTxt;
      titleBest.classList.remove('is-hidden');
    } else {
      titleBest.classList.add('is-hidden');
    }

    var wasHudHidden = hudTop.classList.contains('is-hidden');
    var shouldHideHud = sim.mode !== 'playing';
    hudTop.classList.toggle('is-hidden', shouldHideHud);
    overlayTitle.classList.toggle('is-hidden', sim.mode !== 'title');
    overlayPick.classList.toggle('is-hidden', sim.mode !== 'pick');
    overlayPause.classList.toggle('is-hidden', sim.mode !== 'paused');
    overlayResult.classList.toggle('is-hidden', sim.mode !== 'victory' && sim.mode !== 'gameover');

    if (sim.mode === 'paused') {
      renderOwnedChips(pauseSlips);
    }
    syncHudDynamic();

    // Measure actual .hud-top bottom once when entering playing mode (zero per-frame reflow!)
    if (wasHudHidden && !shouldHideHud) {
      updateStageLayout();
    }
  }

  function updateStageLayout() {
    var r = stage.getBoundingClientRect();
    var vw = Math.max(240, Math.round(r.width || window.innerWidth));
    var vh = Math.max(240, Math.round(r.height || window.innerHeight));
    stageRect.left = r.left || 0;
    stageRect.top = r.top || 0;
    stageRect.width = vw;
    stageRect.height = vh;

    var willBePavilion = vw >= 960 && (vw / vh) >= 1.15;
    if (!willBePavilion && hudTop.classList.contains('is-desktop-pavilion')) {
      hudTop.classList.remove('is-desktop-pavilion');
      hudTop.style.left = '';
      hudTop.style.top = '';
      hudTop.style.right = '';
      hudTop.style.width = '';
    }

    var hudBottom = 0;
    if (!willBePavilion && !hudTop.classList.contains('is-hidden')) {
      var hr = hudTop.getBoundingClientRect();
      if (hr.height > 0) {
        hudBottom = Math.ceil(hr.bottom - stageRect.top);
      }
    }
    renderer.resize(vw, vh, window.devicePixelRatio || 1, hudBottom);

    if (renderer.layout.isDesktopPavilion && renderer.layout.rightPanel) {
      var rp = renderer.layout.rightPanel;
      hudTop.classList.add('is-desktop-pavilion');
      hudTop.style.left = (rp.x + rp.pad) + 'px';
      hudTop.style.top = (rp.y + rp.pad) + 'px';
      hudTop.style.width = (rp.w - rp.pad * 2) + 'px';
      hudTop.style.right = 'auto';
    } else {
      hudTop.classList.remove('is-desktop-pavilion');
      hudTop.style.left = '';
      hudTop.style.top = '';
      hudTop.style.right = '';
      hudTop.style.width = '';
    }
  }

  function pauseGame(fromBackground) {
    // Unconditionally clear active pointer capture & held keyboard keys to prevent WebView touch lockout!
    clearActiveInputs();
    if (sim.mode === 'playing') {
      sim.mode = 'paused';
      if (!fromBackground) applyOverlayLock(overlayPause);
      audio.pauseForMenu();
      syncAllUI();
    }
    if (fromBackground) {
      isBackgrounded = true;
      stopLoop();
      audio.suspendForBackground();
    }
  }

  function resumeGame() {
    if (sim.mode === 'paused') {
      sim.mode = 'playing';
      markPlayEntered();
      audio.resumeForGameplay();
      audio.playUiClick(true);
      syncAllUI();
      ensureLoopRunning();
    }
  }

  function restartGame() {
    clearActiveInputs();
    audio.playUiClick(true);
    renderer.hasSnapshot = false;
    sim.startGame();
    syncAllUI();
    ensureLoopRunning();
  }

  // ==================== MAIN ANIMATION LOOP ====================

  function frame(ts) {
    rafId = 0;
    if (isBackgrounded || document.hidden) return;

    if (!lastTs) lastTs = ts;
    var dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    // Strictly freeze simulation, water-level rise & timers while paused or choosing bamboo slips!
    if (sim.mode !== 'paused' && sim.mode !== 'pick') {
      sim.step(dt);
    }
    if (sim.mode === 'playing') {
      audio.setIntensity(sim.wave, sim.flood, sim.feverTimer > 0);
      audio.tickCoalescer(ts);
      sim.beatPulse = audio.getBeatPulse(sim.time);
      syncHudDynamic();
    } else {
      sim.beatPulse = 0;
    }
    renderer.render(sim, dt);

    if (!isBackgrounded && !document.hidden) {
      rafId = window.requestAnimationFrame(frame);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  function ensureLoopRunning() {
    if (isBackgrounded || document.hidden) return;
    if (!rafId) {
      lastTs = 0;
      rafId = window.requestAnimationFrame(frame);
    }
  }

  // ==================== POINTER & KEYBOARD INPUT ====================

  function eventToPondCoords(e) {
    var localX = e.clientX - stageRect.left;
    var localY = e.clientY - stageRect.top;
    return renderer.clientToPond(localX, localY);
  }

  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (sim.mode !== 'playing' || isPlayInputLocked()) return;
    audio.unlock();
    if (activePointerId !== null) return;

    // Ignore out-of-pond clicks (bottom ladle tray / desktop courtyard banks) so zero rice scoops are wasted!
    var pt = eventToPondCoords(e);
    if (!pt.inPond) return;

    activePointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

    var isTouch = e.pointerType === 'touch';
    var forceSwipe = e.pointerType === 'mouse' && e.button === 2;
    sim.inputDown(pt.x, pt.y, e.timeStamp || performance.now(), isTouch, forceSwipe);
  });

  canvas.addEventListener('pointermove', function (e) {
    var pt = eventToPondCoords(e);
    if (e.pointerType === 'mouse' && sim.hoverPond) {
      sim.hoverPond.active = sim.mode === 'playing' && pt.inPond;
      sim.hoverPond.x = pt.x;
      sim.hoverPond.y = pt.y;
    }
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    sim.inputMove(pt.x, pt.y, e.timeStamp || performance.now());
  });

  canvas.addEventListener('pointerleave', function () {
    if (sim.hoverPond) sim.hoverPond.active = false;
  });

  function finishPointer(e, canceled) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    activePointerId = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (canceled) {
      sim.inputCancel();
    } else {
      var pt = eventToPondCoords(e);
      sim.inputUp(pt.x, pt.y, e.timeStamp || performance.now());
    }
  }

  canvas.addEventListener('pointerup', function (e) { finishPointer(e, false); });
  canvas.addEventListener('pointercancel', function (e) { finishPointer(e, true); });

  window.addEventListener('keydown', function (e) {
    var code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      e.preventDefault();
    }
    if (sim.mode === 'playing') {
      audio.unlock();
    }

    // Anti-repeat guard on all action / menu / pick / result hotkeys!
    if (
      e.repeat &&
      (code === 'Space' || code === 'KeyJ' || code === 'KeyK' || code === 'Enter' ||
       code === 'Digit1' || code === 'Digit2' || code === 'Digit3' ||
       code === 'Numpad1' || code === 'Numpad2' || code === 'Numpad3' ||
       code === 'KeyM' || code === 'Escape' || code === 'KeyP')
    ) {
      return;
    }

    if (code === 'KeyM') {
      var muted = audio.toggleMute();
      store.set(STORAGE_KEY_MUTE, muted ? '1' : '0');
      updateMuteButtons();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (sim.mode === 'playing') pauseGame(false);
      else if (sim.mode === 'paused') resumeGame();
      return;
    }

    if (sim.mode === 'title' && (code === 'Space' || code === 'Enter')) {
      restartGame();
      return;
    }

    // Result screen quick-restart with 450ms anti-misclick protection window!
    if ((sim.mode === 'victory' || sim.mode === 'gameover') && (code === 'Space' || code === 'Enter')) {
      if ((performance.now() - resultShownAtMs) >= TRANSITION_LOCK_MS) {
        restartGame();
      }
      return;
    }

    // Bamboo slip quick-pick hotkeys 1 / 2 / 3 during pick modal (guarded by 450ms lock)!
    if (sim.mode === 'pick') {
      if (isModalLocked()) return;
      var pickIdx = -1;
      if (code === 'Digit1' || code === 'Numpad1') pickIdx = 0;
      else if (code === 'Digit2' || code === 'Numpad2') pickIdx = 1;
      else if (code === 'Digit3' || code === 'Numpad3') pickIdx = 2;
      if (pickIdx >= 0 && sim.pendingPickOptions && sim.pendingPickOptions[pickIdx]) {
        selectSlipOnce(sim.pendingPickOptions[pickIdx].slip.id);
      }
      return;
    }

    if (sim.mode !== 'playing') return;

    if (code === 'KeyW' || code === 'ArrowUp') sim.cursor.keys.up = true;
    else if (code === 'KeyS' || code === 'ArrowDown') sim.cursor.keys.down = true;
    else if (code === 'KeyA' || code === 'ArrowLeft') sim.cursor.keys.left = true;
    else if (code === 'KeyD' || code === 'ArrowRight') sim.cursor.keys.right = true;
    else if (code === 'Space' || code === 'KeyJ') {
      if (!isPlayInputLocked()) sim.triggerKeyboardTap();
    } else if (code === 'KeyK' || code === 'Enter') {
      if (!isPlayInputLocked()) sim.triggerKeyboardSwipe();
    }
  });

  window.addEventListener('keyup', function (e) {
    var code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') sim.cursor.keys.up = false;
    else if (code === 'KeyS' || code === 'ArrowDown') sim.cursor.keys.down = false;
    else if (code === 'KeyA' || code === 'ArrowLeft') sim.cursor.keys.left = false;
    else if (code === 'KeyD' || code === 'ArrowRight') sim.cursor.keys.right = false;
  });

  // ==================== BUTTON HANDLERS ====================

  btnStart.addEventListener('click', function () {
    restartGame();
  });

  btnPause.addEventListener('click', function () {
    if (sim.mode === 'playing') pauseGame(false);
  });

  btnResume.addEventListener('click', function () {
    if (isModalLocked()) return;
    resumeGame();
  });

  btnRestartPause.addEventListener('click', function () {
    if (isModalLocked()) return;
    restartGame();
  });

  btnRestart.addEventListener('click', function () {
    if ((performance.now() - resultShownAtMs) < TRANSITION_LOCK_MS) return;
    restartGame();
  });

  btnEndless.addEventListener('click', function () {
    if ((performance.now() - resultShownAtMs) < TRANSITION_LOCK_MS) return;
    clearActiveInputs();
    markPlayEntered();
    sim.enterEndless();
    audio.startBgm();
    audio.playUiClick(true);
    syncAllUI();
    ensureLoopRunning();
  });

  function onMuteClick() {
    var m = audio.toggleMute();
    store.set(STORAGE_KEY_MUTE, m ? '1' : '0');
    updateMuteButtons();
    if (!m && sim.mode === 'playing') {
      audio.playUiClick(false);
    }
  }
  btnMute.addEventListener('click', onMuteClick);
  btnMutePause.addEventListener('click', onMuteClick);

  // ==================== TRIPLE BACKGROUND PAUSE & RESIZE ====================

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      pauseGame(true);
    } else {
      isBackgrounded = false;
      audio.resumeFromForeground(sim.mode === 'playing');
      ensureLoopRunning();
    }
  });

  window.addEventListener('pagehide', function () {
    pauseGame(true);
  });

  window.addEventListener('blur', function () {
    sim.cursor.keys.up = false;
    sim.cursor.keys.down = false;
    sim.cursor.keys.left = false;
    sim.cursor.keys.right = false;
    pauseGame(true);
  });

  window.addEventListener('pageshow', function () {
    isBackgrounded = false;
    audio.resumeFromForeground(sim.mode === 'playing');
    ensureLoopRunning();
  });

  window.addEventListener('focus', function () {
    if (!document.hidden) {
      isBackgrounded = false;
      audio.resumeFromForeground(sim.mode === 'playing');
      ensureLoopRunning();
    }
  });

  window.addEventListener('resize', updateStageLayout);
  window.addEventListener('orientationchange', updateStageLayout);
  if (typeof window.ResizeObserver === 'function') {
    var ro = new window.ResizeObserver(updateStageLayout);
    ro.observe(stage);
  }

  // Boot!
  updateStageLayout();
  syncAllUI();
  renderer.render(sim, 0.016);
  ensureLoopRunning();
})();

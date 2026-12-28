/* Main controller: S5 lifecycle, SafeStorage, dual touch/keyboard input, HUD & overlay sync */
(function () {
  'use strict';

  var STORAGE_KEY_BEST = 'cyber_pond_best';
  var STORAGE_KEY_MUTE = 'cyber_pond_mute';
  var STORAGE_KEY_CODEX = 'cyber_pond_codex';
  var STORAGE_KEY_STARS = 'cyber_pond_stars';
  var STORAGE_KEY_TUT = 'cyber_pond_tut';
  var STORAGE_KEY_MUT = 'cyber_pond_mut';
  var STORAGE_KEY_CLEARED_MUTS = 'cyber_pond_cleared_muts';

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
  var hudScoreVal = document.getElementById('hud-score-val');
  var hudRiskBoil = document.getElementById('hud-risk-boil');
  var hudKoi = document.getElementById('hud-koi');
  var hudResBadge = document.getElementById('hud-res-badge');

  var mobileSlipTray = document.getElementById('mobile-slip-tray');
  var btnTrayToggle = document.getElementById('btn-tray-toggle');
  var traySlipChips = document.getElementById('tray-slip-chips');
  var trayBasket = document.getElementById('tray-basket');
  var trayBasketCount = document.getElementById('tray-basket-count');
  var trayToast = document.getElementById('tray-toast');
  var trayPopover = document.getElementById('tray-popover');
  var mutatorStrip = document.getElementById('mutator-strip');
  var mutatorDesc = document.getElementById('mutator-desc');
  var titleCodexCount = document.getElementById('title-codex-count');

  var overlayTitle = document.getElementById('overlay-title');
  var overlayPick = document.getElementById('overlay-pick');
  var overlayPause = document.getElementById('overlay-pause');
  var overlayResult = document.getElementById('overlay-result');
  var overlayKeepsake = document.getElementById('overlay-keepsake');
  var overlayCodex = document.getElementById('overlay-codex');
  var codexGrid = document.getElementById('codex-grid');
  var codexCounter = document.getElementById('codex-counter');
  var codexSub = document.getElementById('codex-sub');
  var keepsakeImg = document.getElementById('keepsake-img');
  var btnKeepsake = document.getElementById('btn-keepsake');
  var btnKeepsakeSave = document.getElementById('btn-keepsake-save');
  var btnKeepsakeClose = document.getElementById('btn-keepsake-close');

  var titleBest = document.getElementById('title-best');
  var slipList = document.getElementById('slip-list');
  var pickFooter = document.getElementById('pick-footer');
  var btnPickReroll = document.getElementById('btn-pick-reroll');
  var btnPickRerollTxt = document.getElementById('btn-pick-reroll-txt');
  var pickEyebrow = document.getElementById('pick-eyebrow');
  var pickTitle = document.getElementById('pick-title');
  var pickSeal = document.getElementById('pick-seal');
  var pickTip = document.getElementById('pick-tip');
  var pauseSlips = document.getElementById('pause-slips');
  var resultActions = document.getElementById('result-actions');

  var resultEyebrow = document.getElementById('result-eyebrow');
  var resultTitle = document.getElementById('result-title');
  var resultHonor = document.getElementById('result-honor');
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
  var resultPersonas = document.getElementById('result-personas');

  // Buttons
  var btnStart = document.getElementById('btn-start');
  var btnTitleCodex = document.getElementById('btn-title-codex');
  var btnCodexClose = document.getElementById('btn-codex-close');
  var btnPause = document.getElementById('btn-pause');
  var btnMute = document.getElementById('btn-mute');
  var btnResume = document.getElementById('btn-resume');
  var btnTitlePause = document.getElementById('btn-title-pause');
  var btnRestartPause = document.getElementById('btn-restart-pause');
  var btnMutePause = document.getElementById('btn-mute-pause');
  var btnTitleResult = document.getElementById('btn-title-result');
  var btnEndless = document.getElementById('btn-endless');
  var btnRestart = document.getElementById('btn-restart');

  var audio = new window.CyberPondAudio();
  var renderer = new window.CyberPondRender(canvas);

  var savedMute = store.get(STORAGE_KEY_MUTE, '0') === '1';
  audio.muted = savedMute;

  // Persistent Resonance Codex, Best Stars & Per-Mutator Victory Stamps (resilient to denied localStorage)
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
  var clearedMutators = [];
  (function loadClearedMutators() {
    var raw = store.get(STORAGE_KEY_CLEARED_MUTS, '');
    if (!raw) return;
    var parts = raw.split(',');
    for (var i = 0; i < parts.length; i++) {
      var id = parts[i].trim();
      if (id && clearedMutators.indexOf(id) === -1) clearedMutators.push(id);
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

  function recordClearedMutator(mutId) {
    if (!mutId) return;
    if (clearedMutators.indexOf(mutId) === -1) {
      clearedMutators.push(mutId);
      store.set(STORAGE_KEY_CLEARED_MUTS, clearedMutators.join(','));
    }
  }

  // Cached HUD strings (avoid redundant DOM writes every frame)
  var hudCache = { wave: '', score: '', koi: '', riskBoil: '' };
  var stageRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

  // Active timers, modal anti-misclick lock (380ms) & crisp post-pick/resume lock (180ms)
  var MODAL_LOCK_MS = 380;
  var PLAY_RESUME_LOCK_MS = 180;
  var rafId = 0;
  var lastTs = 0;
  var slowFrames = 0;
  var isBackgrounded = false;
  var activePointerId = null;
  var pickLocked = false;
  var resultShownAtMs = 0;
  var modalOpenedAtMs = 0;
  var playEnteredAtMs = 0;
  var lockVisualTimer = 0;
  var trayToastTimer = 0;
  var trayPopoverTimer = 0;
  var basketPopTimer = 0;
  var slipShakeTimer = 0;
  var lastResultPayload = null;
  var keepsakeOpen = false;
  var codexOpen = false;
  var trayPopoverOpen = false;
  var trayPaused = false;

  var sim = new window.CyberPondSim(handleSimEvent);
  sim.bestScore = parseInt(store.get(STORAGE_KEY_BEST, '0'), 10) || 0;
  sim.tutorialDone = store.get(STORAGE_KEY_TUT, '0') === '1';
  sim.setMutator(store.get(STORAGE_KEY_MUT, 'standard'));
  if (sim.guide) sim.guide.enabled = !sim.tutorialDone;

  function syncMutatorButtons() {
    if (mutatorStrip) {
      var pills = mutatorStrip.querySelectorAll('.mutator-pill');
      for (var i = 0; i < pills.length; i++) {
        var mid = pills[i].getAttribute('data-mutator');
        var active = mid === sim.mutatorId;
        var cleared = clearedMutators.indexOf(mid) !== -1;
        pills[i].classList.toggle('is-active', active);
        pills[i].classList.toggle('is-cleared', cleared);
        pills[i].setAttribute('aria-pressed', active ? 'true' : 'false');
        var crown = pills[i].querySelector('.mut-crown');
        if (crown) crown.classList.toggle('is-hidden', !cleared);
      }
    }
    if (mutatorDesc) {
      var curMut = sim.MUTATORS[sim.mutatorId] || sim.MUTATORS.standard;
      mutatorDesc.textContent = curMut.desc;
    }
  }

  function closeTrayPopover(keepFreeze) {
    var wasOpen = trayPopoverOpen || trayPaused;
    trayPopoverOpen = false;
    if (!keepFreeze) {
      trayPaused = false;
    }
    if (trayPopoverTimer) {
      window.clearTimeout(trayPopoverTimer);
      trayPopoverTimer = 0;
    }
    if (trayPopover) trayPopover.classList.add('is-hidden');
    if (btnTrayToggle) {
      btnTrayToggle.classList.remove('is-open');
      btnTrayToggle.setAttribute('aria-expanded', 'false');
    }
    if (wasOpen && !keepFreeze && sim.mode === 'playing') {
      markPlayEntered();
      ensureLoopRunning();
    }
  }

  function openTrayPopover(focusMsg) {
    if (!trayPopover) return;
    if (trayPopoverTimer) {
      window.clearTimeout(trayPopoverTimer);
      trayPopoverTimer = 0;
    }
    clearActiveInputs();
    trayPopover.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'tray-pop-head';

    var titleCol = document.createElement('div');
    titleCol.className = 'tray-pop-title-col';
    var hTxt = document.createElement('span');
    hTxt.textContent = '囊中竹签 · 精粹与共振';
    var stTxt = document.createElement('span');
    stTxt.className = 'tray-pop-status';
    stTxt.textContent = '查签暂歇 · 点外部继续';
    titleCol.appendChild(hTxt);
    titleCol.appendChild(stTxt);

    var actWrap = document.createElement('div');
    actWrap.className = 'tray-pop-actions';

    var codexBtn = document.createElement('button');
    codexBtn.type = 'button';
    codexBtn.className = 'tray-pop-codex';
    codexBtn.textContent = '共振图鉴 ' + codexList.length + '/' + sim.RESONANCES.length;
    codexBtn.addEventListener('click', function () {
      closeTrayPopover(true);
      openCodexModal();
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tray-pop-close';
    closeBtn.textContent = '收起';
    closeBtn.addEventListener('click', function () {
      audio.playUiClick(false);
      closeTrayPopover(false);
    });

    actWrap.appendChild(codexBtn);
    actWrap.appendChild(closeBtn);
    head.appendChild(titleCol);
    head.appendChild(actWrap);
    trayPopover.appendChild(head);

    var added = 0;
    for (var r = 0; r < sim.activeResonances.length; r++) {
      var resObj = sim.getResonanceDef(sim.activeResonances[r]);
      if (!resObj) continue;
      added++;
      var rRow = document.createElement('div');
      rRow.className = 'tray-pop-item is-res';
      var rs = document.createElement('strong');
      rs.textContent = '★共振·' + resObj.name + '：';
      rRow.appendChild(rs);
      rRow.appendChild(document.createTextNode(resObj.desc));
      trayPopover.appendChild(rRow);
    }
    for (var i = 0; i < sim.ownedSlips.length; i++) {
      var sl = sim.SLIPS[sim.ownedSlips[i]];
      if (!sl) continue;
      added++;
      var sRow = document.createElement('div');
      sRow.className = 'tray-pop-item';
      var ss = document.createElement('strong');
      ss.textContent = sl.code + '·' + sl.name + '：';
      sRow.appendChild(ss);
      sRow.appendChild(document.createTextNode(sl.desc));
      trayPopover.appendChild(sRow);
    }
    if (sim.ownedEssences) {
      for (var e = 0; e < sim.ownedEssences.length; e++) {
        var eid = sim.ownedEssences[e];
        var ess = sim.ESSENCES && sim.ESSENCES[eid];
        var lv = sim.getEssenceLevel ? sim.getEssenceLevel(eid) : 0;
        if (!ess || lv <= 0) continue;
        added++;
        var eRow = document.createElement('div');
        eRow.className = 'tray-pop-item is-ess';
        var es = document.createElement('strong');
        es.textContent = ess.name + ' Lv.' + lv + '：';
        eRow.appendChild(es);
        eRow.appendChild(document.createTextNode(ess.desc));
        trayPopover.appendChild(eRow);
      }
    }
    if (added === 0) {
      var emptyRow = document.createElement('div');
      emptyRow.className = 'tray-pop-item';
      emptyRow.textContent = focusMsg || '过波即赠竹签，W3 赠塘令精粹，双签可激起共振奇效！';
      trayPopover.appendChild(emptyRow);
    }

    trayPopoverOpen = true;
    trayPaused = true;
    trayPopover.classList.remove('is-hidden');
    if (btnTrayToggle) {
      btnTrayToggle.classList.add('is-open');
      btnTrayToggle.setAttribute('aria-expanded', 'true');
    }
  }

  function renderCodexModal() {
    if (!codexGrid) return;
    var total = sim.RESONANCES.length;
    var discoveredCount = 0;
    codexGrid.innerHTML = '';

    for (var i = 0; i < total; i++) {
      var res = sim.RESONANCES[i];
      var sA = sim.SLIPS[res.pair[0]];
      var sB = sim.SLIPS[res.pair[1]];
      var isDisc = codexList.indexOf(res.id) !== -1 || sim.hasResonance(res.id);
      if (isDisc) discoveredCount++;

      var card = document.createElement('div');
      card.className = 'codex-item ' + (isDisc ? 'is-discovered' : 'is-locked');

      var top = document.createElement('div');
      top.className = 'codex-item-top';

      var nameEl = document.createElement('span');
      nameEl.className = 'codex-item-name';
      nameEl.textContent = isDisc ? ('★ ' + res.name) : '？？？ · 秘传共振';

      var stampEl = document.createElement('span');
      stampEl.className = 'codex-item-stamp';
      stampEl.textContent = isDisc ? ('已点亮 · ' + res.seal) : '未点亮 · 凑齐揭晓';

      top.appendChild(nameEl);
      top.appendChild(stampEl);
      card.appendChild(top);

      var pairEl = document.createElement('div');
      pairEl.className = 'codex-item-pair';
      pairEl.textContent = '配方：' + (sA ? (sA.code + '·' + sA.name) : res.pair[0]) + ' ＋ ' + (sB ? (sB.code + '·' + sB.name) : res.pair[1]);
      card.appendChild(pairEl);

      var descEl = document.createElement('div');
      descEl.className = 'codex-item-desc';
      descEl.textContent = isDisc
        ? res.desc
        : ('单局集齐「' + (sA ? sA.short : '') + ' + ' + (sB ? sB.short : '') + '」即可激发共振奇效并盖印收录！');
      card.appendChild(descEl);

      codexGrid.appendChild(card);
    }

    if (codexCounter) codexCounter.textContent = discoveredCount + '/' + total;
    if (codexSub) {
      codexSub.textContent = discoveredCount >= total
        ? '六大双签共振已全部点亮！青瓷清塘大宗师实至名归！'
        : ('已点亮 ' + discoveredCount + '/' + total + ' 枚共振印章，单局集齐对应双签即可揭晓秘传奇效！');
    }
  }

  function closeCodexModal() {
    var wasOpen = codexOpen;
    codexOpen = false;
    trayPaused = false;
    if (overlayCodex) overlayCodex.classList.add('is-hidden');
    if (wasOpen && sim.mode === 'playing') {
      markPlayEntered();
      ensureLoopRunning();
    }
  }

  function openCodexModal() {
    if (!overlayCodex) return;
    clearActiveInputs();
    renderCodexModal();
    codexOpen = true;
    overlayCodex.classList.remove('is-hidden');
    audio.playUiClick(true);
  }

  function clearTrayTimers() {
    if (trayToastTimer) {
      window.clearTimeout(trayToastTimer);
      trayToastTimer = 0;
    }
    if (basketPopTimer) {
      window.clearTimeout(basketPopTimer);
      basketPopTimer = 0;
    }
    if (slipShakeTimer) {
      window.clearTimeout(slipShakeTimer);
      slipShakeTimer = 0;
      if (slipList) slipList.classList.remove('is-shaking');
    }
    closeTrayPopover(false);
    if (trayToast) trayToast.classList.add('is-hidden');
    if (trayBasket) trayBasket.classList.remove('is-pop');
  }

  function showTrayToast(msg) {
    if (!trayToast) return;
    if (trayToastTimer) {
      window.clearTimeout(trayToastTimer);
      trayToastTimer = 0;
    }
    trayToast.textContent = msg;
    trayToast.classList.remove('is-hidden');
    trayToastTimer = window.setTimeout(function () {
      trayToastTimer = 0;
      trayToast.classList.add('is-hidden');
    }, 2600);
  }

  function triggerBasketPop() {
    if (!trayBasket) return;
    if (trayBasketCount) {
      trayBasketCount.textContent = '鱼篓 ' + sim.rescuedKoi.length;
    }
    if (basketPopTimer) {
      window.clearTimeout(basketPopTimer);
      basketPopTimer = 0;
    }
    trayBasket.classList.remove('is-pop');
    void trayBasket.offsetWidth;
    trayBasket.classList.add('is-pop');
    basketPopTimer = window.setTimeout(function () {
      basketPopTimer = 0;
      trayBasket.classList.remove('is-pop');
    }, 440);
  }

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
      }, MODAL_LOCK_MS);
    }
  }

  function isModalLocked() {
    return (performance.now() - modalOpenedAtMs) < MODAL_LOCK_MS;
  }

  function markPlayEntered() {
    clearOverlayLockClasses();
    playEnteredAtMs = performance.now();
  }

  function isPlayInputLocked() {
    return (performance.now() - playEnteredAtMs) < PLAY_RESUME_LOCK_MS;
  }

  function isDesktopKeyboardHintAllowed() {
    var isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return !isCoarse && window.innerWidth >= 960;
  }

  function closeKeepsakeModal() {
    keepsakeOpen = false;
    if (overlayKeepsake) overlayKeepsake.classList.add('is-hidden');
  }

  function openKeepsakeModal() {
    if (!overlayKeepsake || !keepsakeImg) return;
    var url = renderer.renderKeepsakeDataUrl(sim, lastResultPayload);
    keepsakeImg.src = url;
    if (btnKeepsakeSave) {
      btnKeepsakeSave.href = url;
    }
    keepsakeOpen = true;
    overlayKeepsake.classList.remove('is-hidden');
    audio.playUiClick(true);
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
      lastResultPayload = null;
      closeKeepsakeModal();
      closeCodexModal();
      clearTrayTimers();
      markPlayEntered();
      audio.startBgm();
      renderMobileTray();
      syncAllUI();
    } else if (name === 'baitDrop') {
      audio.playBaitDrop(payload.level);
    } else if (name === 'ladleEmpty') {
      audio.playLadleEmpty();
    } else if (name === 'aimLock') {
      audio.playAimLockCue(payload && payload.isDual);
    } else if (name === 'swipeStart') {
      audio.playSwipe(payload.speed);
    } else if (name === 'vortexBoom') {
      audio.playVortexBoom(payload.chainTier, payload.isGold);
    } else if (name === 'fishSwallow') {
      audio.queueSwallow(payload.chainTier || 1);
    } else if (name === 'bigSwallow') {
      audio.playVortexSuction(payload.count || 10);
    } else if (name === 'influencerJackpot') {
      audio.playInfluencerJackpot();
    } else if (name === 'koiRescue') {
      audio.playKoiRescue(payload.multiplier, payload.isDragon);
      triggerBasketPop();
    } else if (name === 'quotaReached') {
      audio.playQuotaReached();
    } else if (name === 'riskBoilEnter') {
      audio.playRiskBoilEnter();
    } else if (name === 'koiStartle') {
      audio.playKoiStartle();
    } else if (name === 'dualClear') {
      audio.playDualClear();
    } else if (name === 'fakeExpose') {
      audio.playFakeExpose();
    } else if (name === 'fakeMisscoop') {
      audio.playFakeMisscoop();
    } else if (name === 'fakeChatter') {
      audio.playFakeChatter();
    } else if (name === 'turTalk') {
      audio.playTurTalk();
    } else if (name === 'titleBait') {
      audio.playBaitDrop(1);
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
      closeTrayPopover(false);
      closeCodexModal();
      applyOverlayLock(overlayPick);
      audio.pauseForPick();
      renderPickOverlay(payload);
      syncAllUI();
    } else if (name === 'pickReroll') {
      audio.playBambooShake();
      renderPickOverlay(payload);
      if (slipList) {
        if (slipShakeTimer) {
          window.clearTimeout(slipShakeTimer);
          slipShakeTimer = 0;
        }
        slipList.classList.remove('is-shaking');
        void slipList.offsetWidth;
        slipList.classList.add('is-shaking');
        slipShakeTimer = window.setTimeout(function () {
          slipShakeTimer = 0;
          if (slipList) slipList.classList.remove('is-shaking');
        }, 300);
      }
    } else if (name === 'resonanceActivate') {
      if (payload.resonance) recordCodex(payload.resonance.id);
      markPlayEntered();
      audio.resumeForGameplay();
      audio.playSlipPick(true);
      renderMobileTray();
      syncAllUI();
    } else if (name === 'slipPick') {
      markPlayEntered();
      audio.resumeForGameplay();
      audio.playSlipPick(false);
      renderMobileTray();
      syncAllUI();
    } else if (name === 'waveStart') {
      if (sim.mode === 'playing' && !isBackgrounded && !document.hidden) {
        audio.setIntensity(sim.wave, sim.flood, sim.feverTimer > 0);
        audio.resumeForGameplay();
      }
      renderMobileTray();
      syncAllUI();
    } else if (name === 'guideComplete') {
      store.set(STORAGE_KEY_TUT, '1');
    } else if (name === 'gameEnd') {
      clearActiveInputs();
      clearTrayTimers();
      closeKeepsakeModal();
      closeCodexModal();
      lastResultPayload = payload;
      resultShownAtMs = performance.now();
      applyOverlayLock(overlayResult);
      store.set(STORAGE_KEY_BEST, String(payload.bestScore));
      if (payload.bounty && payload.bounty.stars > bestStars) {
        bestStars = payload.bounty.stars;
        store.set(STORAGE_KEY_STARS, String(bestStars));
      }
      audio.stopBgm();
      if (payload.outcome === 'victory') {
        recordClearedMutator((payload.mutator && payload.mutator.id) || sim.mutatorId);
        syncMutatorButtons();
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
    if (sim.ownedEssences) {
      for (var e = 0; e < sim.ownedEssences.length; e++) {
        var eid = sim.ownedEssences[e];
        var ess = sim.ESSENCES && sim.ESSENCES[eid];
        var lv = sim.getEssenceLevel ? sim.getEssenceLevel(eid) : 0;
        if (!ess || lv <= 0) continue;
        var eChip = document.createElement('span');
        eChip.className = 'owned-chip ess';
        eChip.textContent = ess.code + '·' + ess.short + 'Lv.' + lv;
        container.appendChild(eChip);
      }
    }
  }

  function renderMobileTray() {
    if (!traySlipChips) return;
    traySlipChips.innerHTML = '';
    if (trayBasketCount) {
      trayBasketCount.textContent = '鱼篓 ' + sim.rescuedKoi.length;
    }

    var count = 0;
    for (var r = 0; r < sim.activeResonances.length; r++) {
      (function (resObj) {
        if (!resObj) return;
        count++;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tray-chip is-res';
        btn.textContent = '★' + resObj.seal;
        btn.addEventListener('click', function () {
          audio.playUiClick(true);
          openTrayPopover('★共振·' + resObj.name + '：' + resObj.desc);
        });
        traySlipChips.appendChild(btn);
      })(sim.getResonanceDef(sim.activeResonances[r]));
    }

    for (var i = 0; i < sim.ownedSlips.length; i++) {
      (function (sl) {
        if (!sl) return;
        count++;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tray-chip';
        btn.textContent = sl.code + '·' + (sl.short || sl.name);
        btn.addEventListener('click', function () {
          audio.playUiClick(false);
          openTrayPopover(sl.code + '·' + sl.name + '：' + sl.desc);
        });
        traySlipChips.appendChild(btn);
      })(sim.SLIPS[sim.ownedSlips[i]]);
    }

    if (sim.ownedEssences) {
      for (var e = 0; e < sim.ownedEssences.length; e++) {
        (function (eid) {
          var ess = sim.ESSENCES && sim.ESSENCES[eid];
          var lv = sim.getEssenceLevel ? sim.getEssenceLevel(eid) : 0;
          if (!ess || lv <= 0) return;
          count++;
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'tray-chip is-ess';
          btn.textContent = ess.short + 'L' + lv;
          btn.addEventListener('click', function () {
            audio.playUiClick(true);
            openTrayPopover(ess.name + ' Lv.' + lv + '：' + ess.desc);
          });
          traySlipChips.appendChild(btn);
        })(sim.ownedEssences[e]);
      }
    }

    if (count === 0) {
      var ph = document.createElement('span');
      ph.className = 'tray-chip-empty';
      var curDef = sim.getWaveDef ? sim.getWaveDef(sim.wave) : null;
      ph.textContent = (sim.tur && curDef && curDef.tip) ? curDef.tip : '过波赠签 · 双签可激共振';
      traySlipChips.appendChild(ph);
    }
  }

  function renderPickOverlay(payload) {
    var showKeyHints = isDesktopKeyboardHintAllowed();
    var pickMode = (payload && payload.pickMode) || 'slip';
    var isEss2 = pickMode === 'essence2';
    var isFinalRes = pickMode === 'finalResonance';
    var keySuffix = showKeyHints ? (isEss2 ? '（键盘 1/2 速选）' : '（键盘 1/2/3 速选）') : '';
    var allOwned = !!(payload && payload.allSlipsOwned);

    if (isEss2) {
      pickEyebrow.textContent = '第 ' + payload.waveCompleted + ' 波通关 · 中场精粹';
      if (pickTitle) pickTitle.textContent = '塘令精粹 · 二选一';
      if (pickSeal) pickSeal.textContent = '精粹';
      pickTip.textContent = '任选一枚精粹即时强化，为后程沸塘积蓄势能！' + keySuffix;
    } else if (isFinalRes) {
      pickEyebrow.textContent = '第 ' + payload.waveCompleted + ' 塘通关 · 决战第五塘满月终试';
      if (pickTitle) pickTitle.textContent = '决战竹签 · 三选一';
      if (pickSeal) pickSeal.textContent = '决战';
      pickTip.textContent = '终试将至！择「★ 可成共振」强化清蓝鱼火力迎战满月！' + keySuffix;
    } else {
      pickEyebrow.textContent = allOwned
        ? ('第 ' + payload.waveCompleted + ' 波通关 · 精粹升阶')
        : ('第 ' + payload.waveCompleted + ' 波通关 · 赠竹签一枚');
      if (pickTitle) pickTitle.textContent = allOwned ? '塘令精粹 · 三选一' : '竹签择技 · 三选一';
      if (pickSeal) pickSeal.textContent = allOwned ? '精粹' : '择签';
      pickTip.textContent = allOwned
        ? ('六签已齐！任选一枚精粹升阶，无尽沸塘火力倍增！' + keySuffix)
        : (sim.ownedSlips.length > 0
          ? ('标红印「★ 可成共振」的竹签可与囊中竹签联动升级！' + keySuffix)
          : ('择一竹签入囊，后续波次可配成双签共振奇效。' + keySuffix));
    }

    slipList.classList.toggle('is-two-choice', isEss2);
    slipList.innerHTML = '';
    var opts = payload.options || [];
    for (var i = 0; i < opts.length; i++) {
      (function (opt, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'slip-card' + (opt.isEssence ? ' is-essence' : (opt.resonance ? ' has-resonance' : ''));

        var head = document.createElement('div');
        head.className = 'slip-head';

        var leftWrap = document.createElement('span');
        leftWrap.className = 'slip-name-wrap';

        if (showKeyHints) {
          var keyBadge = document.createElement('span');
          keyBadge.className = 'slip-key';
          keyBadge.textContent = String(idx + 1);
          leftWrap.appendChild(keyBadge);
        }

        var titleWrap = document.createElement('span');
        titleWrap.className = 'slip-name';
        titleWrap.textContent = opt.slip.name;
        leftWrap.appendChild(titleWrap);

        head.appendChild(leftWrap);

        var tag = document.createElement('span');
        if (opt.isEssence) {
          tag.className = 'slip-badge is-essence';
          tag.textContent = '精粹 Lv.' + (opt.nextLevel || 1);
        } else if (opt.resonance) {
          tag.className = 'slip-badge';
          tag.textContent = '★ 可成共振 · ' + opt.resonance.seal;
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
          syn.textContent = '★「' + opt.resonance.name + '」：' + opt.resonance.desc;
          btn.appendChild(syn);
        }

        btn.addEventListener('click', function () {
          selectSlipOnce(opt.slip.id);
        });
        slipList.appendChild(btn);
      })(opts[i], i);
    }

    // 「摇筒换签」 (1 Free Reroll per Run — bamboo-slip drafts only!)
    if (pickFooter && btnPickReroll && btnPickRerollTxt) {
      var showReroll = !isEss2 && !allOwned;
      pickFooter.classList.toggle('is-hidden', !showReroll);
      if (showReroll) {
        var canReroll = sim.canRerollPick ? sim.canRerollPick() : false;
        btnPickReroll.disabled = !canReroll;
        btnPickRerollTxt.textContent = canReroll
          ? ('摇筒换签 (剩' + sim.pickRerollsLeft + '次)')
          : '本局已换签';
        var rKeyEl = btnPickReroll.querySelector('.reroll-key');
        if (rKeyEl) rKeyEl.classList.toggle('is-hidden', !showKeyHints);
      }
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
    var honor = payload.honorTitle || sim.evaluateRunTitle(payload.outcome, bounty.stars);
    var mut = payload.mutator || sim.getMutator();
    var acc = (typeof payload.turAccuracy === 'number') ? payload.turAccuracy : (sim.turAccuracy ? sim.turAccuracy() : 0);
    var lostEyes = !!(sim.tur && sim.tur.lives <= 0);
    resultEyebrow.textContent = (win ? '五塘鉴真圆满' : (lostEyes ? ('第 ' + payload.wave + ' 塘看走眼出局') : ('第 ' + payload.wave + ' 塘蓝鱼沸溢')))
      + (mut && mut.id !== 'standard' ? (' · ' + mut.name) : '') + ' · 活人鉴定战报';
    resultTitle.textContent = sim.tur
      ? ('活人辨别率 ' + acc + '%')
      : (win ? '满月封王 · 清塘大吉' : '鱼灾溢塘 · 惜败收竿');
    if (resultHonor) resultHonor.textContent = '「' + honor.title + '」';
    resultSeal.textContent = win ? (bounty.stars >= 3 ? '三星封王' : '封王') : (lostEyes ? '看花眼' : '溢塘');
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
        resultResHook.textContent = '共振图鉴 ' + codexList.length + '/' + totalRes + ' · 下局可凑「' + sA.code + '+' + sB.code + ' → ' + nextHint.name + '」 ›';
      } else {
        resultResHook.textContent = '共振图鉴 ' + totalRes + '/' + totalRes + ' 全收录 · 点开赏鉴宗师印录 ›';
      }
    }

    statScore.textContent = payload.score.toLocaleString('zh-CN');
    statKoi.textContent = payload.stats.koiRescued + ' 位';
    statSwallow.textContent = (sim.tur ? (sim.tur.oneLook || 0) + ' 次' : (payload.stats.maxSwallow + ' 条'));
    statFake.textContent = (sim.tur ? (sim.tur.wrong || 0) + ' 次' : (payload.stats.fakesExposed + ' 次'));

    renderOwnedChips(resultSlips);
    if (resultPersonas) {
      var pList = (payload && payload.rescuedPersonas) ? payload.rescuedPersonas : (sim.rescuedPersonas || []);
      resultPersonas.innerHTML = '';
      if (pList.length > 0) {
        resultPersonas.classList.remove('is-hidden');
        for (var pi = pList.length - 1; pi >= 0; pi--) {
          var row = document.createElement('div');
          row.className = 'result-persona-row';
          var rTag = document.createElement('span');
          rTag.className = 'result-persona-role';
          rTag.textContent = pList[pi][0];
          var rLine = document.createElement('span');
          rLine.className = 'result-persona-line';
          rLine.textContent = '「' + pList[pi][1] + '」';
          row.appendChild(rTag);
          row.appendChild(rLine);
          resultPersonas.appendChild(row);
        }
        resultPersonas.scrollTop = 0;
      } else {
        resultPersonas.classList.add('is-hidden');
      }
    }
    renderer.paintPolaroidTo(polaroidCanvas);

    if (resultActions) {
      resultActions.classList.toggle('is-victory', win && !sim.tur);
    }
    if (win && !sim.tur) {
      btnEndless.classList.remove('is-hidden');
    } else {
      btnEndless.classList.add('is-hidden');
    }
  }

  function syncHudDynamic() {
    if (sim.mode !== 'playing') return;
    var def = sim.getWaveDef(sim.wave);
    var mut = sim.getMutator();
    var wText = sim.tur
      ? (def.shortName + (mut && mut.id !== 'standard' ? ('·' + mut.short) : ''))
      : ('W' + sim.wave + ' · ' + def.shortName + (mut && mut.id !== 'standard' ? ('·' + mut.short) : ''));
    var sText = sim.score + '分 · ×' + sim.multiplier;
    var eyeDots = sim.tur
      ? (' · 眼力 ' + '●●●'.slice(0, sim.tur.lives) + '○○○'.slice(0, Math.max(0, sim.tur.maxLives - sim.tur.lives)))
      : '';
    var kText = def.hasBoss && !sim.endlessMode
      ? '塘王战'
      : ('活人 ' + sim.waveKoiRescued + '/' + def.koiQuota + eyeDots);
    var rbText = sim.flood >= 72 ? ('险沸×' + sim.getRiskBoilMult().toFixed(1)) : '';

    if (hudCache.wave !== wText) {
      hudCache.wave = wText;
      hudWave.textContent = wText;
    }
    if (hudCache.score !== sText) {
      hudCache.score = sText;
      if (hudScoreVal) hudScoreVal.textContent = sText;
      else hudScore.textContent = sText;
    }
    if (hudCache.riskBoil !== rbText) {
      hudCache.riskBoil = rbText;
      var activeRb = rbText.length > 0;
      hudScore.classList.toggle('is-risk-boil', activeRb);
      if (hudRiskBoil) {
        hudRiskBoil.classList.toggle('is-hidden', !activeRb);
        if (activeRb) hudRiskBoil.textContent = rbText;
      }
    }
    if (hudCache.koi !== kText) {
      hudCache.koi = kText;
      hudKoi.textContent = kText;
    }
  }

  function syncMobileTrayVisibility() {
    var L = renderer.layout || {};
    var mt = L.mobileTray;
    var showTray = sim.mode === 'playing' && !!(mt && mt.visible);
    if (mobileSlipTray) {
      mobileSlipTray.classList.toggle('is-hidden', !showTray);
      if (showTray) {
        mobileSlipTray.style.left = mt.x + 'px';
        mobileSlipTray.style.top = mt.y + 'px';
        mobileSlipTray.style.width = mt.w + 'px';
        mobileSlipTray.style.height = mt.h + 'px';
      } else {
        closeTrayPopover();
      }
    }
    // Ultra-short landscape (vh <= 440) sleek active-resonance badge when neither mobile tray nor desktop pavilion is visible!
    if (hudResBadge) {
      var showShortRes = sim.mode === 'playing' && !showTray && !L.isDesktopPavilion && sim.activeResonances.length > 0;
      hudResBadge.classList.toggle('is-hidden', !showShortRes);
      if (showShortRes) {
        var rDef = sim.getResonanceDef(sim.activeResonances[0]);
        var extra = sim.activeResonances.length > 1 ? ('+' + (sim.activeResonances.length - 1)) : '';
        hudResBadge.textContent = '★' + (rDef ? rDef.seal : '共振') + extra;
      }
    }
  }

  function syncAllUI() {
    updateMuteButtons();
    if (titleCodexCount) {
      titleCodexCount.textContent = codexList.length + '/' + sim.RESONANCES.length;
    }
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
    if (sim.mode !== 'victory' && sim.mode !== 'gameover') {
      closeKeepsakeModal();
    }

    if (sim.mode === 'paused') {
      renderOwnedChips(pauseSlips);
    }
    syncHudDynamic();

    // Measure actual .hud-top bottom once when entering playing mode (zero per-frame reflow!)
    if (wasHudHidden && !shouldHideHud) {
      updateStageLayout();
    } else {
      syncMobileTrayVisibility();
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

    if (renderer.layout.isDesktopPavilion && renderer.layout.leftPanel) {
      var lp = renderer.layout.leftPanel;
      hudTop.classList.add('is-desktop-pavilion');
      hudTop.style.left = (lp.x + lp.pad) + 'px';
      hudTop.style.top = (lp.y + lp.pad) + 'px';
      hudTop.style.width = (lp.w - lp.pad * 2) + 'px';
      hudTop.style.right = 'auto';
    } else {
      hudTop.classList.remove('is-desktop-pavilion');
      hudTop.style.left = '';
      hudTop.style.top = '';
      hudTop.style.right = '';
      hudTop.style.width = '';
    }
    syncMobileTrayVisibility();
  }

  function pauseGame(fromBackground) {
    // Unconditionally clear active pointer capture, toast timers & held keyboard keys!
    clearActiveInputs();
    clearTrayTimers();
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
    clearTrayTimers();
    closeKeepsakeModal();
    closeCodexModal();
    audio.playUiClick(true);
    renderer.hasSnapshot = false;
    sim.startGame();
    syncAllUI();
    ensureLoopRunning();
  }

  function returnToTitle() {
    clearActiveInputs();
    clearTrayTimers();
    closeKeepsakeModal();
    closeCodexModal();
    audio.stopBgm();
    audio.playUiClick(false);
    renderer.hasSnapshot = false;
    sim.returnToTitle();
    syncMutatorButtons();
    syncAllUI();
    ensureLoopRunning();
  }

  // ==================== MAIN ANIMATION LOOP ====================

  function frame(ts) {
    rafId = 0;
    if (isBackgrounded || document.hidden) return;

    var rawGap = lastTs ? (ts - lastTs) : 16;
    if (!lastTs) lastTs = ts;
    var dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    // 连续掉帧自适应降 DPR（2 -> 1.5 -> 1.25），保障中低端移动 WebView 稳帧不发烫
    if (sim.mode === 'playing' && rawGap < 120) {
      slowFrames = rawGap > 28 ? (slowFrames + 1) : Math.max(0, slowFrames - 0.5);
      if (slowFrames > 45 && renderer.dprCap > 1.25) {
        renderer.dprCap = renderer.dprCap > 1.5 ? 1.5 : 1.25;
        slowFrames = 0;
        updateStageLayout();
      }
    }

    // Strictly freeze simulation, water-level rise & timers while paused, choosing slips, inspecting drawer or codex!
    var isFrozen = sim.mode === 'paused' || sim.mode === 'pick' || trayPaused || codexOpen;
    if (!isFrozen) {
      sim.step(dt);
    }
    if (sim.mode === 'playing' && !isFrozen) {
      audio.setIntensity(sim.wave, sim.flood, sim.feverTimer > 0);
      audio.tickCoalescer(ts);
      sim.beatPulse = audio.getBeatPulse(sim.time);
      syncHudDynamic();
    } else {
      sim.beatPulse = 0;
    }
    renderer.render(sim, isFrozen ? 0 : dt);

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
    if (trayPopoverOpen) {
      closeTrayPopover(false);
      return;
    }
    if (codexOpen || trayPaused) return;
    if (sim.mode === 'title') {
      audio.unlock();
      var tpt = eventToPondCoords(e);
      sim.titleTap(tpt.x, tpt.y);
      return;
    }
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
       code === 'KeyR' || code === 'KeyM' || code === 'Escape' || code === 'KeyP')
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
      if (codexOpen) {
        closeCodexModal();
        return;
      }
      if (keepsakeOpen) {
        closeKeepsakeModal();
        return;
      }
      if (trayPopoverOpen) {
        closeTrayPopover(false);
        return;
      }
      if (sim.mode === 'playing') pauseGame(false);
      else if (sim.mode === 'paused') resumeGame();
      return;
    }

    if (codexOpen) return;

    if (sim.mode === 'title' && (code === 'Space' || code === 'Enter')) {
      restartGame();
      return;
    }

    // Result screen quick-restart with anti-misclick protection window (ignored while keepsake viewer is open)!
    if ((sim.mode === 'victory' || sim.mode === 'gameover') && (code === 'Space' || code === 'Enter')) {
      if (!keepsakeOpen && (performance.now() - resultShownAtMs) >= MODAL_LOCK_MS) {
        restartGame();
      }
      return;
    }

    // Bamboo slip quick-pick hotkeys 1 / 2 / 3 & R reroll during pick modal (guarded by modal lock)!
    if (sim.mode === 'pick') {
      if (isModalLocked()) return;
      if (code === 'KeyR') {
        if (sim.canRerollPick && sim.canRerollPick()) {
          sim.rerollPick();
        }
        return;
      }
      var pickIdx = -1;
      if (code === 'Digit1' || code === 'Numpad1') pickIdx = 0;
      else if (code === 'Digit2' || code === 'Numpad2') pickIdx = 1;
      else if (code === 'Digit3' || code === 'Numpad3') pickIdx = 2;
      if (pickIdx >= 0 && sim.pendingPickOptions && sim.pendingPickOptions[pickIdx]) {
        selectSlipOnce(sim.pendingPickOptions[pickIdx].slip.id);
      }
      return;
    }

    if (sim.mode !== 'playing' || trayPaused) return;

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

  if (mutatorStrip) {
    mutatorStrip.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.mutator-pill') : null;
      if (!btn) return;
      var mutId = btn.getAttribute('data-mutator') || 'standard';
      sim.setMutator(mutId);
      store.set(STORAGE_KEY_MUT, sim.mutatorId);
      syncMutatorButtons();
      audio.playUiClick(true);
    });
  }

  if (btnTrayToggle) {
    btnTrayToggle.addEventListener('click', function () {
      audio.playUiClick(!trayPopoverOpen);
      if (trayPopoverOpen) {
        closeTrayPopover(false);
      } else {
        openTrayPopover();
      }
    });
  }

  document.addEventListener('pointerdown', function (e) {
    if (!trayPopoverOpen || !mobileSlipTray) return;
    if (e.target === canvas) return;
    if (!mobileSlipTray.contains(e.target)) {
      closeTrayPopover(false);
    }
  });

  btnStart.addEventListener('click', function () {
    restartGame();
  });

  if (btnTitleCodex) {
    btnTitleCodex.addEventListener('click', function () {
      openCodexModal();
    });
  }

  if (btnCodexClose) {
    btnCodexClose.addEventListener('click', function () {
      audio.playUiClick(false);
      closeCodexModal();
    });
  }

  if (overlayCodex) {
    overlayCodex.addEventListener('click', function (e) {
      if (e.target === overlayCodex) {
        audio.playUiClick(false);
        closeCodexModal();
      }
    });
  }

  if (resultResHook) {
    resultResHook.addEventListener('click', function () {
      if ((performance.now() - resultShownAtMs) < MODAL_LOCK_MS) return;
      openCodexModal();
    });
  }

  if (btnPickReroll) {
    btnPickReroll.addEventListener('click', function () {
      if (isModalLocked() || sim.mode !== 'pick') return;
      if (sim.canRerollPick && sim.canRerollPick()) {
        sim.rerollPick();
      }
    });
  }

  btnPause.addEventListener('click', function () {
    if (sim.mode === 'playing') pauseGame(false);
  });

  btnResume.addEventListener('click', function () {
    if (isModalLocked()) return;
    resumeGame();
  });

  if (btnTitlePause) {
    btnTitlePause.addEventListener('click', function () {
      if (isModalLocked()) return;
      returnToTitle();
    });
  }

  btnRestartPause.addEventListener('click', function () {
    if (isModalLocked()) return;
    restartGame();
  });

  if (btnTitleResult) {
    btnTitleResult.addEventListener('click', function () {
      if ((performance.now() - resultShownAtMs) < MODAL_LOCK_MS) return;
      returnToTitle();
    });
  }

  btnRestart.addEventListener('click', function () {
    if ((performance.now() - resultShownAtMs) < MODAL_LOCK_MS) return;
    restartGame();
  });

  btnEndless.addEventListener('click', function () {
    if ((performance.now() - resultShownAtMs) < MODAL_LOCK_MS) return;
    clearActiveInputs();
    closeKeepsakeModal();
    markPlayEntered();
    sim.enterEndless();
    audio.startBgm();
    audio.playUiClick(true);
    renderMobileTray();
    syncAllUI();
    ensureLoopRunning();
  });

  if (btnKeepsake) {
    btnKeepsake.addEventListener('click', function () {
      if ((performance.now() - resultShownAtMs) < MODAL_LOCK_MS) return;
      openKeepsakeModal();
    });
  }

  if (btnKeepsakeClose) {
    btnKeepsakeClose.addEventListener('click', function () {
      audio.playUiClick(false);
      closeKeepsakeModal();
    });
  }

  if (overlayKeepsake) {
    overlayKeepsake.addEventListener('click', function (e) {
      if (e.target === overlayKeepsake) {
        audio.playUiClick(false);
        closeKeepsakeModal();
      }
    });
  }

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

  function wakeFromWebview() {
    if (!isBackgrounded || document.hidden) return;
    isBackgrounded = false;
    audio.resumeFromForeground(sim.mode === 'playing');
    ensureLoopRunning();
  }

  window.addEventListener('focus', function () {
    if (!document.hidden) {
      isBackgrounded = false;
      audio.resumeFromForeground(sim.mode === 'playing');
      ensureLoopRunning();
    }
  });

  // 兜底：部分移动端内嵌 WebView 弹窗返回后只补发触摸而不补 focus，任意触碰/按键即刻唤醒
  window.addEventListener('pointerdown', wakeFromWebview, true);
  window.addEventListener('touchstart', wakeFromWebview, { capture: true, passive: true });
  window.addEventListener('keydown', wakeFromWebview, true);

  window.addEventListener('resize', updateStageLayout);
  window.addEventListener('orientationchange', updateStageLayout);
  if (typeof window.ResizeObserver === 'function') {
    var ro = new window.ResizeObserver(updateStageLayout);
    ro.observe(stage);
  }

  // Boot!
  syncMutatorButtons();
  updateStageLayout();
  syncAllUI();
  renderer.render(sim, 0.016);
  if (document.fonts && document.fonts.load) {
    document.fonts.load('900 40px PondSong', '全塘捞活人').then(function () {
      renderer.render(sim, 0);
    }).catch(function () {});
  }
  ensureLoopRunning();
})();

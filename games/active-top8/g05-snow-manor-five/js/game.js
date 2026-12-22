(function (global) {
  'use strict';

  var Cases = global.SnowCases;
  var Audio = global.SnowAudio;
  var STORAGE_KEY = 'snow_manor_five_save_v1';

  var dom = {};
  var state = null;
  var activeSlotId = null;
  var activeClueHotspotId = null;
  var focusedPinId = null;
  var quickGuidedPinId = null;
  var guidePulseTimer = null;
  var toastTimer = null;
  var recentWordIds = [];
  var contradictedSlotIds = [];
  var windowBlurred = false;

  /* 手感微动效与盖印仪式状态 */
  var lastPlacedSlotId = null;
  var lastReturnedWordId = null;
  var animatePinsOnRender = false;
  var trayHoldFrameId = null;
  var lockWaveFrameId = null;
  var sealCeremonyTimers = [];
  var curtainSeq = 0;
  var curtainInTimer = null;
  var curtainDecodeTimer = null;
  var curtainOutTimer = null;
  var ledgerShakeTimer = null;
  var ledgerRecoilTimer = null;
  var endingBurstTimer = null;
  var recentWordClearTimer = null;
  var preloadedImages = {};

  /* 动效与粒子引擎状态 */
  var snowParticles = [];
  var titleSnowParticles = [];
  var fxParticles = [];
  var rafId = null;
  var lastFrameTime = 0;
  var hitStopTimer = 0;
  var shakeTrauma = 0;
  var shakeClock = 0;

  /* ==================== 工具函数（严格 ES5） ==================== */
  function byId(id) {
    return document.getElementById(id);
  }

  function isMotionReduced() {
    if (state && state.settings && state.settings.reduceMotion) {
      return true;
    }
    try {
      if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatSummaryHtml(str) {
    var escaped = escapeHtml(str);
    return escaped.replace(/「[^」]{1,6}」[。，、；：！？]?/g, function (match) {
      return '<span class="quote-nowrap">' + match + '</span>';
    });
  }

  function getCenterInAppShell(el) {
    var refEl = dom.fxCanvas || dom.appShell;
    if (!el || !refEl || typeof el.getBoundingClientRect !== 'function') {
      return null;
    }
    var refRect = refEl.getBoundingClientRect();
    var elRect = el.getBoundingClientRect();
    if (!elRect || (elRect.width === 0 && elRect.height === 0)) {
      return null;
    }
    return {
      x: (elRect.left - refRect.left) + elRect.width * 0.5,
      y: (elRect.top - refRect.top) + elRect.height * 0.5
    };
  }

  function setClass(el, cls, flag) {
    if (!el) {
      return;
    }
    if (flag) {
      el.classList.add(cls);
    } else {
      el.classList.remove(cls);
    }
  }

  function hasItem(arr, val) {
    if (!arr) {
      return false;
    }
    return arr.indexOf(val) !== -1;
  }

  function addUnique(arr, val) {
    if (arr.indexOf(val) === -1) {
      arr.push(val);
      return true;
    }
    return false;
  }

  function getKeys(obj) {
    var out = [];
    var k;
    if (!obj) {
      return out;
    }
    for (k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        out.push(k);
      }
    }
    return out;
  }

  /* ==================== 权限预检与本地存储降级（Baidu S5 appInfo.rights 门禁） ==================== */
  function hasStorageRight() {
    try {
      var info = global.appInfo;
      if (!info || typeof info !== 'object') {
        return false;
      }
      var rights = info.rights;
      if (!Array.isArray(rights)) {
        return false;
      }
      var i;
      for (i = 0; i < rights.length; i++) {
        if (typeof rights[i] === 'number' && rights[i] === 4) {
          return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function getAllowedStorage() {
    if (!hasStorageRight()) {
      return null;
    }
    try {
      var store = global.localStorage;
      if (!store || typeof store !== 'object') {
        return null;
      }
      if (typeof store.getItem !== 'function' || typeof store.setItem !== 'function') {
        return null;
      }
      return store;
    } catch (e) {
      return null;
    }
  }

  function createDefaultState() {
    var inspected = {};
    var collected = {};
    var slots = {};
    var i, fid;
    for (i = 0; i < Cases.FRAMES.length; i++) {
      fid = Cases.FRAMES[i].id;
      inspected[fid] = [];
      collected[fid] = [];
      slots[fid] = {};
    }
    return {
      started: false,
      currentFrameIndex: 0,
      unlockedFrameIndex: 0,
      activeTab: 'words',
      inspectedHotspots: inspected,
      collectedWords: collected,
      slotAssignments: slots,
      solvedFrames: {},
      goldSealFrames: {},
      frameWrongTries: {},
      frameUsedHint: {},
      detectiveStreak: 0,
      bestStreak: 0,
      unlockedEndings: [],
      lastEndingId: null,
      settings: {
        sound: true,
        ambience: true,
        reduceMotion: false
      }
    };
  }

  function loadState() {
    var base = createDefaultState();
    var raw = null;
    var store = getAllowedStorage();
    if (store && typeof store.getItem === 'function') {
      try {
        raw = store.getItem(STORAGE_KEY);
      } catch (e) {
        raw = null;
      }
    }
    if (!raw) {
      return base;
    }
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return base;
      }
      base.started = !!parsed.started;
      if (typeof parsed.currentFrameIndex === 'number' && parsed.currentFrameIndex >= 0 && parsed.currentFrameIndex < Cases.FRAMES.length) {
        base.currentFrameIndex = parsed.currentFrameIndex;
      }
      if (typeof parsed.unlockedFrameIndex === 'number' && parsed.unlockedFrameIndex >= 0 && parsed.unlockedFrameIndex < Cases.FRAMES.length) {
        base.unlockedFrameIndex = parsed.unlockedFrameIndex;
      }
      if (parsed.activeTab === 'words' || parsed.activeTab === 'dossier') {
        base.activeTab = parsed.activeTab;
      }
      var i, j, fid, fObj, validWords, rawWords, rawAssign, slotK;
      for (i = 0; i < Cases.FRAMES.length; i++) {
        fObj = Cases.FRAMES[i];
        fid = fObj.id;
        if (parsed.inspectedHotspots && parsed.inspectedHotspots[fid] && parsed.inspectedHotspots[fid].length) {
          base.inspectedHotspots[fid] = parsed.inspectedHotspots[fid].slice(0);
        }
        if (parsed.collectedWords && parsed.collectedWords[fid] && parsed.collectedWords[fid].length) {
          rawWords = parsed.collectedWords[fid];
          validWords = [];
          for (j = 0; j < rawWords.length; j++) {
            if (findTokenById(fObj, rawWords[j])) {
              addUnique(validWords, rawWords[j]);
            }
          }
          base.collectedWords[fid] = validWords;
        }
        if (parsed.slotAssignments && parsed.slotAssignments[fid] && typeof parsed.slotAssignments[fid] === 'object') {
          rawAssign = parsed.slotAssignments[fid];
          for (slotK in rawAssign) {
            if (Object.prototype.hasOwnProperty.call(rawAssign, slotK) && rawAssign[slotK] && findTokenById(fObj, rawAssign[slotK])) {
              base.slotAssignments[fid][slotK] = rawAssign[slotK];
            }
          }
        }
        if (parsed.solvedFrames && parsed.solvedFrames[fid]) {
          base.solvedFrames[fid] = true;
        }
        if (parsed.goldSealFrames && parsed.goldSealFrames[fid]) {
          base.goldSealFrames[fid] = true;
        }
        if (parsed.frameWrongTries && typeof parsed.frameWrongTries[fid] === 'number') {
          base.frameWrongTries[fid] = parsed.frameWrongTries[fid];
        }
        if (parsed.frameUsedHint && parsed.frameUsedHint[fid]) {
          base.frameUsedHint[fid] = true;
        }
      }
      if (typeof parsed.detectiveStreak === 'number' && parsed.detectiveStreak >= 0) {
        base.detectiveStreak = parsed.detectiveStreak;
      }
      if (typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0) {
        base.bestStreak = parsed.bestStreak;
      }
      if (parsed.unlockedEndings && parsed.unlockedEndings.length) {
        base.unlockedEndings = parsed.unlockedEndings.slice(0);
      }
      if (typeof parsed.lastEndingId === 'string') {
        base.lastEndingId = parsed.lastEndingId;
      }
      if (parsed.settings && typeof parsed.settings === 'object') {
        base.settings.sound = parsed.settings.sound !== false;
        base.settings.ambience = parsed.settings.ambience !== false;
        base.settings.reduceMotion = !!parsed.settings.reduceMotion;
      }
    } catch (e2) {
      return createDefaultState();
    }
    return base;
  }

  function saveState() {
    var store = getAllowedStorage();
    if (!store || typeof store.setItem !== 'function') {
      return;
    }
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function clearStoredState() {
    var store = getAllowedStorage();
    if (!store || typeof store.removeItem !== 'function') {
      return;
    }
    try {
      store.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function hasAnyProgress() {
    if (state.unlockedFrameIndex > 0) {
      return true;
    }
    var f0 = Cases.FRAMES[0].id;
    if (state.inspectedHotspots[f0].length > 0 || state.collectedWords[f0].length > 0) {
      return true;
    }
    if (getKeys(state.solvedFrames).length > 0) {
      return true;
    }
    return false;
  }

  function getCurrentFrame() {
    return Cases.FRAMES[state.currentFrameIndex];
  }

  function findTokenById(frame, wordId) {
    var tokens = Cases.getFrameTokens(frame);
    var i;
    for (i = 0; i < tokens.length; i++) {
      if (tokens[i].id === wordId) {
        return tokens[i];
      }
    }
    return null;
  }

  function findHotspotById(frame, hsId) {
    var i;
    for (i = 0; i < frame.hotspots.length; i++) {
      if (frame.hotspots[i].id === hsId) {
        return frame.hotspots[i];
      }
    }
    return null;
  }

  function isHotspotDone(frame, hs) {
    var collected = state.collectedWords[frame.id];
    var i;
    for (i = 0; i < hs.tokens.length; i++) {
      if (!hasItem(collected, hs.tokens[i].id)) {
        return false;
      }
    }
    return hasItem(state.inspectedHotspots[frame.id], hs.id);
  }

  function getUsedWordsMap(frameId) {
    var map = {};
    var assign = state.slotAssignments[frameId] || {};
    var k;
    for (k in assign) {
      if (Object.prototype.hasOwnProperty.call(assign, k) && assign[k]) {
        map[assign[k]] = k;
      }
    }
    return map;
  }

  function countFilledSlots(frame) {
    var slots = Cases.getFrameSlots(frame);
    var assign = state.slotAssignments[frame.id] || {};
    var filled = 0;
    var i;
    for (i = 0; i < slots.length; i++) {
      if (assign[slots[i].id]) {
        filled++;
      }
    }
    return filled;
  }

  function pickFirstEmptySlot(frame) {
    var slots = Cases.getFrameSlots(frame);
    var assign = state.slotAssignments[frame.id] || {};
    var i;
    for (i = 0; i < slots.length; i++) {
      if (!assign[slots[i].id]) {
        return slots[i].id;
      }
    }
    return null;
  }

  function hideToast() {
    if (toastTimer) {
      global.clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (dom.toastBar) {
      dom.toastBar.classList.add('is-hidden');
    }
  }

  function showToast(msg) {
    if (!dom.toastBar) {
      return;
    }
    dom.toastBar.textContent = msg;
    dom.toastBar.classList.remove('is-hidden');
    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }
    toastTimer = global.setTimeout(function () {
      toastTimer = null;
      dom.toastBar.classList.add('is-hidden');
    }, 2200);
  }

  function pulseSealVerifyButton() {
    if (!dom.btnSealVerify || isMotionReduced()) {
      return;
    }
    dom.btnSealVerify.classList.remove('is-cta-pulse');
    void dom.btnSealVerify.offsetWidth;
    dom.btnSealVerify.classList.add('is-cta-pulse');
  }

  function bounceWordsCountBadge() {
    if (!dom.tabWordsCount || isMotionReduced()) {
      return;
    }
    dom.tabWordsCount.classList.remove('is-badge-bounce');
    void dom.tabWordsCount.offsetWidth;
    dom.tabWordsCount.classList.add('is-badge-bounce');
  }

  function shakeLedgerCard(isHeavy) {
    if (!dom.ledgerCard || isMotionReduced()) {
      return;
    }
    if (ledgerShakeTimer) {
      global.clearTimeout(ledgerShakeTimer);
      ledgerShakeTimer = null;
    }
    dom.ledgerCard.classList.remove('is-shake-light');
    dom.ledgerCard.classList.remove('is-shake-heavy');
    void dom.ledgerCard.offsetWidth;
    var cls = isHeavy ? 'is-shake-heavy' : 'is-shake-light';
    dom.ledgerCard.classList.add(cls);
    ledgerShakeTimer = global.setTimeout(function () {
      ledgerShakeTimer = null;
      if (dom.ledgerCard) {
        dom.ledgerCard.classList.remove('is-shake-light');
        dom.ledgerCard.classList.remove('is-shake-heavy');
      }
    }, 300);
  }

  function recoilLedgerCard() {
    if (!dom.ledgerCard || isMotionReduced()) {
      return;
    }
    if (ledgerRecoilTimer) {
      global.clearTimeout(ledgerRecoilTimer);
      ledgerRecoilTimer = null;
    }
    dom.ledgerCard.classList.remove('is-stamp-recoil');
    void dom.ledgerCard.offsetWidth;
    dom.ledgerCard.classList.add('is-stamp-recoil');
    ledgerRecoilTimer = global.setTimeout(function () {
      ledgerRecoilTimer = null;
      if (dom.ledgerCard) {
        dom.ledgerCard.classList.remove('is-stamp-recoil');
      }
    }, 180);
  }

  function setFeedback(text, toneClass) {
    if (!text) {
      dom.feedbackBanner.className = 'feedback-banner is-hidden';
      dom.feedbackBanner.textContent = '';
      return;
    }
    dom.feedbackBanner.className = 'feedback-banner ' + (toneClass || 'tone-hint');
    dom.feedbackBanner.textContent = text;
    if (!isMotionReduced()) {
      dom.feedbackBanner.classList.remove('is-pulse-in');
      void dom.feedbackBanner.offsetWidth;
      dom.feedbackBanner.classList.add('is-pulse-in');
    }
  }

  function preloadNextFrameImage(idx) {
    var nextIdx = idx + 1;
    if (nextIdx >= Cases.FRAMES.length) {
      return;
    }
    var src = Cases.FRAMES[nextIdx].image;
    if (!src || preloadedImages[src] || typeof global.Image !== 'function') {
      return;
    }
    try {
      var img = new global.Image();
      img.src = src;
      preloadedImages[src] = img;
    } catch (e) {}
  }

  function clearCurtainTimers() {
    if (curtainInTimer) {
      global.clearTimeout(curtainInTimer);
      curtainInTimer = null;
    }
    if (curtainDecodeTimer) {
      global.clearTimeout(curtainDecodeTimer);
      curtainDecodeTimer = null;
    }
    if (curtainOutTimer) {
      global.clearTimeout(curtainOutTimer);
      curtainOutTimer = null;
    }
    if (dom.sceneImage) {
      dom.sceneImage.onload = null;
      dom.sceneImage.onerror = null;
    }
  }

  /* 真丝绒过场幕：100ms 闭幕 → 峰值换画与热点 → 等待图像解码(上限140ms) → 220ms 启幕并顺序弹出铜镜 */
  function transitionPaintingWithCurtain(onSwapCallback) {
    curtainSeq++;
    var mySeq = curtainSeq;
    clearCurtainTimers();

    if (!dom.stageCurtain || isMotionReduced()) {
      if (dom.stageCurtain) {
        dom.stageCurtain.classList.remove('is-active');
        dom.stageCurtain.classList.remove('is-entering');
      }
      animatePinsOnRender = false;
      if (onSwapCallback) {
        onSwapCallback();
      }
      return;
    }

    dom.stageCurtain.classList.add('is-entering');
    void dom.stageCurtain.offsetWidth;
    dom.stageCurtain.classList.add('is-active');

    curtainInTimer = global.setTimeout(function () {
      curtainInTimer = null;
      if (mySeq !== curtainSeq) {
        return;
      }
      animatePinsOnRender = false;
      if (onSwapCallback) {
        onSwapCallback();
      }

      var revealed = false;
      function revealCurtain() {
        if (revealed || mySeq !== curtainSeq) {
          return;
        }
        revealed = true;
        if (curtainDecodeTimer) {
          global.clearTimeout(curtainDecodeTimer);
          curtainDecodeTimer = null;
        }
        if (dom.sceneImage) {
          dom.sceneImage.onload = null;
          dom.sceneImage.onerror = null;
        }
        if (!isMotionReduced() && dom.hotspotLayer) {
          var pins = dom.hotspotLayer.querySelectorAll('.hotspot-pin');
          var pIdx;
          for (pIdx = 0; pIdx < pins.length; pIdx++) {
            pins[pIdx].classList.remove('is-pin-enter');
            pins[pIdx].style.animationDelay = (pIdx * 45) + 'ms';
          }
          void dom.hotspotLayer.offsetWidth;
          for (pIdx = 0; pIdx < pins.length; pIdx++) {
            pins[pIdx].classList.add('is-pin-enter');
          }
        }
        if (dom.stageCurtain) {
          dom.stageCurtain.classList.remove('is-entering');
          dom.stageCurtain.classList.remove('is-active');
        }
        curtainOutTimer = global.setTimeout(function () {
          curtainOutTimer = null;
          if (mySeq !== curtainSeq) {
            return;
          }
          if (dom.stageCurtain) {
            dom.stageCurtain.classList.remove('is-active');
          }
        }, 240);
      }

      if (dom.sceneImage && dom.sceneImage.complete && dom.sceneImage.naturalWidth > 0) {
        revealCurtain();
      } else if (dom.sceneImage) {
        dom.sceneImage.onload = revealCurtain;
        dom.sceneImage.onerror = revealCurtain;
        curtainDecodeTimer = global.setTimeout(revealCurtain, 140);
      } else {
        revealCurtain();
      }
    }, 100);
  }

  function cancelSealCeremony() {
    var i;
    for (i = 0; i < sealCeremonyTimers.length; i++) {
      global.clearTimeout(sealCeremonyTimers[i]);
    }
    sealCeremonyTimers = [];
    if (ledgerRecoilTimer) {
      global.clearTimeout(ledgerRecoilTimer);
      ledgerRecoilTimer = null;
    }
    if (endingBurstTimer) {
      global.clearTimeout(endingBurstTimer);
      endingBurstTimer = null;
    }
    trayHoldFrameId = null;
    lockWaveFrameId = null;
    if (dom.ledgerCard) {
      dom.ledgerCard.classList.remove('is-stamp-recoil');
    }
    if (dom.waxStampOverlay) {
      dom.waxStampOverlay.classList.add('is-hidden');
      dom.waxStampOverlay.classList.remove('is-dropping');
      dom.waxStampOverlay.classList.remove('is-fading');
      dom.waxStampOverlay.classList.remove('is-gold-seal');
    }
    if (dom.trayDivider) {
      dom.trayDivider.classList.remove('is-collapsing');
    }
    if (dom.dossierTray) {
      dom.dossierTray.classList.remove('is-collapsing');
    }
  }

  /* ==================== 飞行词卡与震屏特效 ==================== */
  function startTokenFlight(chip, srcRect, dstRect, scale, opacity) {
    /* 飞行词卡与来源按钮尺寸不同，起点和终点均按中心对齐。 */
    var x = srcRect.left + srcRect.width * 0.5;
    var y = srcRect.top + srcRect.height * 0.5;
    var dx = dstRect.left + dstRect.width * 0.5 - x;
    var dy = dstRect.top + dstRect.height * 0.5 - y;
    chip.style.left = x + 'px';
    chip.style.top = y + 'px';
    chip.style.opacity = '1';
    chip.style.transform = 'translate(-50%, -50%) translate(0px, 0px) scale(1)';
    dom.flyLayer.appendChild(chip);

    /* 强制同步回流确保初始位置绘制，彻底解决单帧 rAF 丢动效 */
    void chip.offsetWidth;
    global.requestAnimationFrame(function () {
      chip.style.transform = 'translate(-50%, -50%) translate(' + dx + 'px, ' + dy + 'px) scale(' + scale + ')';
      chip.style.opacity = opacity;
    });
  }

  function spawnFlyingToken(srcRectOrEl, tokenOrText) {
    if (isMotionReduced() || !srcRectOrEl || !dom.flyLayer || !dom.tabWords) {
      return;
    }
    var text = (typeof tokenOrText === 'string')
      ? tokenOrText
      : (tokenOrText && tokenOrText.text ? tokenOrText.text : '');
    if (!text) {
      return;
    }
    var srcRect = (typeof srcRectOrEl.getBoundingClientRect === 'function')
      ? srcRectOrEl.getBoundingClientRect()
      : srcRectOrEl;
    if (!srcRect || (srcRect.width === 0 && srcRect.height === 0 && srcRect.left === 0 && srcRect.top === 0)) {
      return;
    }
    var dstRect = dom.tabWords.getBoundingClientRect();
    if (!dstRect || (dstRect.width === 0 && dstRect.height === 0)) {
      return;
    }
    var chip = document.createElement('div');
    chip.className = 'fly-token';
    chip.textContent = text;
    startTokenFlight(chip, srcRect, dstRect, 0.72, 0.18);

    global.setTimeout(function () {
      bounceWordsCountBadge();
    }, 430);

    global.setTimeout(function () {
      if (chip.parentNode) {
        chip.parentNode.removeChild(chip);
      }
    }, 520);
  }

  /* 140ms 木活字微飞行：自托盘词卡飞入目标槽位并在落槽瞬间触发嵌槽弹跳 */
  function spawnSlotFlight(srcRect, targetSlotId, token) {
    if (isMotionReduced() || !srcRect || !dom.flyLayer || !dom.dossierSentence || !token) {
      return;
    }
    var dstEl = dom.dossierSentence.querySelector('[data-slot-id="' + targetSlotId + '"]');
    if (!dstEl || typeof dstEl.getBoundingClientRect !== 'function') {
      return;
    }
    var dstRect = dstEl.getBoundingClientRect();
    if (!dstRect || (dstRect.width === 0 && dstRect.height === 0)) {
      return;
    }
    var chip = document.createElement('div');
    chip.className = 'fly-token is-slot-flight cat-' + token.category;
    chip.textContent = token.text;
    startTokenFlight(chip, srcRect, dstRect, 0.95, 0.88);

    global.setTimeout(function () {
      if (chip.parentNode) {
        chip.parentNode.removeChild(chip);
      }
      if (!dom.dossierSentence || isMotionReduced()) {
        return;
      }
      var liveSlot = dom.dossierSentence.querySelector('[data-slot-id="' + targetSlotId + '"]');
      if (liveSlot && !liveSlot.classList.contains('is-locked')) {
        liveSlot.classList.remove('is-woodblock-snap');
        void liveSlot.offsetWidth;
        liveSlot.classList.add('is-woodblock-snap');
      }
    }, 140);
  }

  function addTrauma(amount) {
    if (isMotionReduced()) {
      return;
    }
    shakeTrauma = Math.min(1.0, shakeTrauma + amount);
  }

  function triggerHitStop(ms) {
    if (isMotionReduced()) {
      return;
    }
    var sec = Math.max(0, ms / 1000);
    if (sec > hitStopTimer) {
      hitStopTimer = sec;
    }
  }

  /* 盖印爆发：覆盖 .app-shell 逻辑坐标，12 羊皮纸尘烟 + 26 熔金红火漆火星 + 冲击波环 */
  function spawnSealBurst(originX, originY) {
    if (!dom.fxCanvas) {
      return;
    }
    resizeCanvasToDisplay(dom.fxCanvas);
    var w = dom.fxCanvas._cssW || 320;
    var h = dom.fxCanvas._cssH || 240;
    var cx = (typeof originX === 'number' && isFinite(originX)) ? originX : (w * 0.5);
    var cy = (typeof originY === 'number' && isFinite(originY)) ? originY : (h * 0.52);
    var reduce = isMotionReduced();

    if (!reduce) {
      fxParticles.push({
        kind: 'ring',
        x: cx,
        y: cy,
        radius: 16,
        maxRadius: Math.min(125, Math.min(w, h) * 0.28),
        life: 0.42,
        maxLife: 0.42,
        color: '#f3ca74'
      });
    }

    var dustCount = reduce ? 5 : 12;
    var sparkCount = reduce ? 10 : 26;
    var i, angle, speed, isGold;

    for (i = 0; i < dustCount; i++) {
      angle = (Math.PI * 2 * i) / dustCount + (Math.random() - 0.5) * 0.42;
      speed = 32 + Math.random() * 58;
      fxParticles.push({
        kind: 'dust',
        x: cx + (Math.random() - 0.5) * 16,
        y: cy + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 12,
        size: 5 + Math.random() * 5,
        grow: 18 + Math.random() * 14,
        life: 0.52 + Math.random() * 0.28,
        maxLife: 0.8,
        color: i % 2 === 0 ? '#f4e6c8' : '#e6cf9f'
      });
    }

    for (i = 0; i < sparkCount; i++) {
      angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.34;
      speed = 72 + Math.random() * 155;
      isGold = i % 3 !== 0;
      fxParticles.push({
        kind: 'spark',
        x: cx + (Math.random() - 0.5) * 18,
        y: cy + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 44,
        size: isGold ? (2.1 + Math.random() * 2.1) : (2.4 + Math.random() * 2.3),
        life: 0.68 + Math.random() * 0.48,
        maxLife: 1.16,
        color: isGold ? '#f5cf7a' : (i % 6 === 0 ? '#ff6f4c' : '#d83f3a')
      });
    }
  }

  /* ==================== 粒子与飘雪画布引擎（逻辑 CSS 坐标 + Retina DPR 适配） ==================== */
  function resizeCanvasToDisplay(canvas) {
    if (!canvas) {
      return;
    }
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var targetW = Math.max(1, Math.round(cssW * dpr));
    var targetH = Math.max(1, Math.round(cssH * dpr));
    canvas._cssW = cssW;
    canvas._cssH = cssH;
    canvas._dpr = dpr;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  function seedSnowList(targetList, count, cssWidth, cssHeight) {
    targetList.length = 0;
    var w = Math.max(1, cssWidth || 400);
    var h = Math.max(1, cssHeight || 300);
    var i;
    for (i = 0; i < count; i++) {
      targetList.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.0 + Math.random() * 2.1,
        vy: 14 + Math.random() * 24,
        vx: -8 + Math.random() * 16,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.35 + Math.random() * 0.52
      });
    }
  }

  function syncCanvasSizes() {
    resizeCanvasToDisplay(dom.titleSnowCanvas);
    resizeCanvasToDisplay(dom.snowCanvas);
    resizeCanvasToDisplay(dom.fxCanvas);
    if (dom.titleSnowCanvas && dom.titleSnowCanvas._cssW > 10 && titleSnowParticles.length === 0) {
      seedSnowList(titleSnowParticles, 42, dom.titleSnowCanvas._cssW, dom.titleSnowCanvas._cssH);
    }
    if (dom.snowCanvas && dom.snowCanvas._cssW > 10 && snowParticles.length === 0) {
      seedSnowList(snowParticles, 34, dom.snowCanvas._cssW, dom.snowCanvas._cssH);
    }
  }

  function updateWeatherCanvas(canvas, list, dt, mode, seedCount) {
    if (!canvas) {
      return;
    }
    var c = canvas.getContext('2d');
    if (!c) {
      return;
    }
    var w = canvas._cssW || 0;
    var h = canvas._cssH || 0;
    var dpr = canvas._dpr || 1;
    if (w <= 2 || h <= 2) {
      return;
    }
    if (list.length === 0) {
      seedSnowList(list, seedCount || 34, w, h);
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    var speedScale = isMotionReduced() ? 0.32 : 1.0;
    var i, p, isEmber;
    for (i = 0; i < list.length; i++) {
      p = list[i];
      isEmber = (mode === 'embers' && i % 3 !== 0);
      p.drift += dt * (isEmber ? 2.4 : 1.2);
      if (isEmber) {
        p.y -= p.vy * 1.15 * dt * speedScale;
        p.x += (Math.sin(p.drift) * 18 + 6) * dt * speedScale;
        if (p.y < -8 || p.y > h + 16) {
          p.y = h + 6;
          p.x = Math.random() * w;
        }
        if (p.x > w + 8) { p.x = -6; }
        if (p.x < -8) { p.x = w + 6; }
        c.fillStyle = 'rgba(255, 166, 72, ' + (p.alpha * 0.82).toFixed(2) + ')';
      } else {
        p.y += p.vy * dt * speedScale;
        p.x += (p.vx + Math.sin(p.drift) * 10) * dt * speedScale;
        if (p.y > h + 8) {
          p.y = -6;
          p.x = Math.random() * w;
        }
        if (p.x > w + 8) { p.x = -6; }
        if (p.x < -8) { p.x = w + 6; }
        c.fillStyle = 'rgba(244, 248, 255, ' + (p.alpha * 0.72).toFixed(2) + ')';
      }
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      c.fill();
    }
  }

  function updateFxCanvas(dt) {
    if (!dom.fxCanvas) {
      return;
    }
    var c = dom.fxCanvas.getContext('2d');
    if (!c) {
      return;
    }
    var w = dom.fxCanvas._cssW || 1;
    var h = dom.fxCanvas._cssH || 1;
    var dpr = dom.fxCanvas._dpr || 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (fxParticles.length === 0) {
      return;
    }
    var i, p, alpha, progress, curR;
    for (i = fxParticles.length - 1; i >= 0; i--) {
      p = fxParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        fxParticles.splice(i, 1);
        continue;
      }
      alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      if (p.kind === 'ring') {
        progress = 1 - alpha;
        curR = p.radius + (p.maxRadius - p.radius) * (1 - Math.pow(1 - progress, 2.2));
        c.globalAlpha = alpha * 0.85;
        c.strokeStyle = p.color;
        c.lineWidth = Math.max(1, 3.2 * alpha);
        c.beginPath();
        c.arc(p.x, p.y, curR, 0, Math.PI * 2);
        c.stroke();
      } else if (p.kind === 'dust') {
        var dustDrag = Math.exp(-2.6 * dt);
        p.vx *= dustDrag;
        p.vy *= dustDrag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += p.grow * dt;
        c.globalAlpha = alpha * 0.48;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
      } else {
        p.vx *= Math.exp(-0.85 * dt);
        p.vy += 185 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        c.globalAlpha = alpha;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  function updateShake(dt) {
    if (!dom.paintingFrameOuter) {
      return;
    }
    if (isMotionReduced() || shakeTrauma <= 0) {
      shakeTrauma = 0;
      if (dom.paintingFrameOuter.style.transform) {
        dom.paintingFrameOuter.style.transform = '';
      }
      return;
    }
    shakeTrauma = Math.max(0, shakeTrauma - 2.1 * dt);
    if (shakeTrauma <= 0.001) {
      shakeTrauma = 0;
      dom.paintingFrameOuter.style.transform = '';
      return;
    }
    shakeClock += dt * 36;
    var amt = shakeTrauma * shakeTrauma;
    var ox = Math.sin(shakeClock * 1.7) * 7 * amt;
    var oy = Math.sin(shakeClock * 2.3) * 5 * amt;
    var rot = Math.sin(shakeClock * 1.1) * 1.1 * amt;
    dom.paintingFrameOuter.style.transform = 'translate(' + ox.toFixed(2) + 'px, ' + oy.toFixed(2) + 'px) rotate(' + rot.toFixed(2) + 'deg)';
  }

  function startAnimationLoop() {
    if (!rafId && !document.hidden && !windowBlurred && global.requestAnimationFrame) {
      lastFrameTime = 0;
      rafId = global.requestAnimationFrame(tickAnimation);
    }
  }

  function stopAnimationLoop() {
    if (rafId && global.cancelAnimationFrame) {
      global.cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastFrameTime = 0;
  }

  function tickAnimation(ts) {
    if (document.hidden || windowBlurred) {
      rafId = null;
      lastFrameTime = 0;
      return;
    }
    rafId = global.requestAnimationFrame(tickAnimation);
    if (!lastFrameTime) {
      lastFrameTime = ts;
    }
    var realDt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTime) / 1000));
    lastFrameTime = ts;

    var simDt = realDt;
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - realDt);
      simDt = 0;
    }

    updateShake(realDt);
    if (dom.fxCanvas && !dom.fxCanvas._cssW) {
      resizeCanvasToDisplay(dom.fxCanvas);
    }
    updateFxCanvas(simDt);

    if (!dom.titleScreen.classList.contains('is-hidden')) {
      if (dom.titleSnowCanvas && (!dom.titleSnowCanvas._cssW || dom.titleSnowCanvas._cssW <= 2)) {
        resizeCanvasToDisplay(dom.titleSnowCanvas);
      }
      updateWeatherCanvas(dom.titleSnowCanvas, titleSnowParticles, simDt, 'snow', 42);
    } else if (!dom.gameScreen.classList.contains('is-hidden')) {
      if (dom.snowCanvas && (!dom.snowCanvas._cssW || dom.snowCanvas._cssW <= 2)) {
        resizeCanvasToDisplay(dom.snowCanvas);
      }
      var frame = getCurrentFrame();
      updateWeatherCanvas(dom.snowCanvas, snowParticles, simDt, frame.weather || 'snow', 34);
    }
  }

  /* ==================== 渲染封面与设置状态 ==================== */
  function renderTitleScreen() {
    var prog = hasAnyProgress();
    setClass(dom.btnContinueGame, 'is-hidden', !prog);
    dom.btnStartGame.textContent = prog ? '重新启封新档' : '启封白桦案卷';
    setClass(dom.btnStartGame, 'btn-wax-primary', !prog);
    setClass(dom.btnStartGame, 'btn-brass-ghost', prog);
    if (dom.titleNewGameConfirm) {
      dom.titleNewGameConfirm.classList.add('is-hidden');
    }
    dom.titleEndingCount.textContent = state.unlockedEndings.length + '/' + Cases.ENDING_ORDER.length;
    dom.btnTitleSound.textContent = '音效：' + (state.settings.sound ? '开' : '关');
  }

  function syncAudioAndSettingsUI() {
    Audio.setSoundEnabled(state.settings.sound);
    Audio.setAmbienceEnabled(state.settings.ambience);

    setClass(document.body, 'reduce-motion', state.settings.reduceMotion);
    if (isMotionReduced()) {
      shakeTrauma = 0;
      hitStopTimer = 0;
      if (dom.paintingFrameOuter) {
        dom.paintingFrameOuter.style.transform = '';
      }
      if (dom.ledgerCard) {
        dom.ledgerCard.classList.remove('is-shake-light');
        dom.ledgerCard.classList.remove('is-shake-heavy');
        dom.ledgerCard.classList.remove('is-stamp-recoil');
      }
    }

    setClass(dom.btnToggleSound, 'is-muted', !state.settings.sound);
    setClass(dom.btnSettingSound, 'is-on', state.settings.sound);
    dom.btnSettingSound.textContent = state.settings.sound ? '开启' : '关闭';

    setClass(dom.btnSettingAmbience, 'is-on', state.settings.ambience);
    dom.btnSettingAmbience.textContent = state.settings.ambience ? '开启' : '关闭';

    setClass(dom.btnSettingMotion, 'is-on', state.settings.reduceMotion);
    dom.btnSettingMotion.textContent = state.settings.reduceMotion ? '开启' : '关闭';

    renderTitleScreen();
  }

  /* ==================== 渲染主推理界面 ==================== */
  function renderHudAndPlaque() {
    var frame = getCurrentFrame();
    var inspected = state.inspectedHotspots[frame.id] || [];
    var solved = !!state.solvedFrames[frame.id];

    dom.hudRoman.textContent = frame.roman;
    dom.hudYear.textContent = frame.year;
    dom.hudClueProgress.textContent = inspected.length + '/' + frame.hotspots.length;

    dom.plaqueTitle.textContent = '第' + ['一', '二', '三', '四', '五'][frame.index] + '帧 · ' + frame.title;
    dom.plaqueStatus.textContent = solved ? '已盖印结案' : '勘察中';
    setClass(dom.plaqueStatus, 'is-solved', solved);

    if (dom.plaqueStreak) {
      var wrongTries = (state.frameWrongTries && state.frameWrongTries[frame.id]) || 0;
      var usedHint = !!(state.frameUsedHint && state.frameUsedHint[frame.id]);
      var hasGold = !!(state.goldSealFrames && state.goldSealFrames[frame.id]);
      if (solved) {
        dom.plaqueStreak.textContent = hasGold ? '一勘金印 ★' : '已复核结案';
        setClass(dom.plaqueStreak, 'is-hot', hasGold);
        setClass(dom.plaqueStreak, 'is-broken', !hasGold);
      } else if (wrongTries === 0 && !usedHint) {
        dom.plaqueStreak.textContent = state.detectiveStreak > 0
          ? ('神探直觉 ×' + state.detectiveStreak)
          : '初勘无误';
        setClass(dom.plaqueStreak, 'is-hot', state.detectiveStreak > 0);
        setClass(dom.plaqueStreak, 'is-broken', false);
      } else {
        dom.plaqueStreak.textContent = wrongTries > 0 ? ('已驳斥 ' + wrongTries + ' 次') : '已用提示';
        setClass(dom.plaqueStreak, 'is-hot', false);
        setClass(dom.plaqueStreak, 'is-broken', true);
      }
    }

    setClass(dom.solvedStampRibbon, 'is-hidden', !solved);
    dom.solvedStampText.textContent = frame.verdictStamp;

    /* 渲染五帧进度点（28px 触控热区 + 内部精致圆印） */
    dom.frameDots.innerHTML = '';
    var i, f, dot, face, isUnlocked, isSolved, isCur;
    for (i = 0; i < Cases.FRAMES.length; i++) {
      f = Cases.FRAMES[i];
      isUnlocked = i <= state.unlockedFrameIndex;
      isSolved = !!state.solvedFrames[f.id];
      isCur = i === state.currentFrameIndex;

      dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'frame-dot' +
        (isUnlocked ? ' is-unlocked' : '') +
        (isSolved ? ' is-solved' : '') +
        (isCur ? ' is-current' : '');
      dot.title = isUnlocked ? f.title : '待解锁';
      dot.setAttribute('aria-label', isUnlocked ? ('切换至' + f.title) : ('第' + (i + 1) + '帧待解锁'));
      dot.setAttribute('data-frame-idx', String(i));

      face = document.createElement('span');
      face.className = 'frame-dot-face';
      face.textContent = f.roman;
      dot.appendChild(face);

      if (isUnlocked) {
        dot.addEventListener('click', onFrameDotClick, false);
      }
      dom.frameDots.appendChild(dot);
    }
  }

  function onFrameDotClick(e) {
    var idx = parseInt(e.currentTarget.getAttribute('data-frame-idx'), 10);
    if (!isNaN(idx) && idx <= state.unlockedFrameIndex && idx !== state.currentFrameIndex) {
      Audio.unlock();
      Audio.playPageFlip();
      switchToFrame(idx);
    }
  }

  function renderPaintingAndHotspots() {
    var frame = getCurrentFrame();
    if (dom.sceneImage.getAttribute('src') !== frame.image) {
      dom.sceneImage.setAttribute('src', frame.image);
    }
    dom.sceneImage.setAttribute('alt', frame.title + ' — ' + frame.location);

    dom.hotspotLayer.innerHTML = '';
    var i, hs, pin, pulse, core, numBadge, done, inspected, partial;
    var inspectedList = state.inspectedHotspots[frame.id];
    var shouldAnimate = animatePinsOnRender && !isMotionReduced();

    for (i = 0; i < frame.hotspots.length; i++) {
      hs = frame.hotspots[i];
      inspected = hasItem(inspectedList, hs.id);
      done = isHotspotDone(frame, hs);
      partial = inspected && !done;

      pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'hotspot-pin' +
        (done ? ' is-done' : '') +
        (partial ? ' is-partial' : '') +
        (focusedPinId === hs.id ? ' is-focused' : '') +
        (shouldAnimate ? ' is-pin-enter' : '');
      pin.style.left = hs.x + '%';
      pin.style.top = hs.y + '%';
      if (shouldAnimate) {
        pin.style.animationDelay = (i * 45) + 'ms';
      }
      pin.setAttribute('data-hs-id', hs.id);
      pin.setAttribute('aria-label', '勘察第' + hs.num + '处物证：' + hs.title);
      pin.title = '№' + hs.num + ' ' + hs.title;

      pulse = document.createElement('span');
      pulse.className = 'hotspot-pulse';
      pin.appendChild(pulse);

      core = document.createElement('span');
      core.className = 'hotspot-core';
      core.textContent = '';
      pin.appendChild(core);

      numBadge = document.createElement('span');
      numBadge.className = 'hotspot-num';
      numBadge.textContent = done ? '✓' : String(hs.num);
      pin.appendChild(numBadge);

      pin.addEventListener('click', onHotspotPinClick, false);
      dom.hotspotLayer.appendChild(pin);
    }

    animatePinsOnRender = false;
  }

  /* 原地刷新画幅铜镜状态，避免点开特写或拾词时清空 DOM 造成脉冲闪烁 */
  function syncHotspotPinStatesInPlace() {
    if (!dom.hotspotLayer) {
      return;
    }
    var frame = getCurrentFrame();
    var inspectedList = state.inspectedHotspots[frame.id] || [];
    var pins = dom.hotspotLayer.querySelectorAll('.hotspot-pin');
    if (pins.length !== frame.hotspots.length) {
      renderPaintingAndHotspots();
      return;
    }
    var i, pin, hsId, hs, inspected, done, partial, numEl;
    for (i = 0; i < pins.length; i++) {
      pin = pins[i];
      hsId = pin.getAttribute('data-hs-id');
      hs = findHotspotById(frame, hsId);
      if (!hs) {
        renderPaintingAndHotspots();
        return;
      }
      inspected = hasItem(inspectedList, hs.id);
      done = isHotspotDone(frame, hs);
      partial = inspected && !done;
      setClass(pin, 'is-done', done);
      setClass(pin, 'is-partial', partial);
      setClass(pin, 'is-focused', focusedPinId === hs.id);
      numEl = pin.querySelector('.hotspot-num');
      if (numEl) {
        numEl.textContent = done ? '✓' : String(hs.num);
      }
    }
  }

  function onHotspotPinClick(e) {
    Audio.unlock();
    var hsId = e.currentTarget.getAttribute('data-hs-id');
    openClueModal(hsId);
  }

  function updateWordsFooterCta(frame) {
    var inspectedCount = (state.inspectedHotspots[frame.id] || []).length;
    var allTokens = Cases.getFrameTokens(frame);
    var collectedCount = (state.collectedWords[frame.id] || []).length;
    var solved = !!state.solvedFrames[frame.id];
    var threshold = Math.ceil(frame.hotspots.length * 0.5);
    var needMoreClues = !solved && collectedCount < allTokens.length && inspectedCount < threshold;

    setClass(dom.btnQuickInspectNext, 'btn-gold-cta', needMoreClues);
    setClass(dom.btnQuickInspectNext, 'btn-parchment-sec', !needMoreClues);

    setClass(dom.btnGoDossier, 'btn-parchment-sec', needMoreClues);
    setClass(dom.btnGoDossier, 'btn-wax-cta', !needMoreClues);
    setClass(dom.btnGoDossier, 'is-cta-pulse', !solved && !needMoreClues && !isMotionReduced());
  }

  function renderTabsAndCounts() {
    var frame = getCurrentFrame();
    var allTokens = Cases.getFrameTokens(frame);
    var collected = state.collectedWords[frame.id] || [];
    var slots = Cases.getFrameSlots(frame);
    var filledCount = countFilledSlots(frame);

    dom.tabWordsCount.textContent = collected.length + '/' + allTokens.length;
    dom.tabDossierCount.textContent = filledCount + '/' + slots.length;

    var onWords = state.activeTab === 'words';
    setClass(dom.tabWords, 'is-active', onWords);
    dom.tabWords.setAttribute('aria-selected', onWords ? 'true' : 'false');
    setClass(dom.tabDossier, 'is-active', !onWords);
    dom.tabDossier.setAttribute('aria-selected', !onWords ? 'true' : 'false');

    setClass(dom.panelWords, 'is-hidden', !onWords);
    setClass(dom.panelDossier, 'is-hidden', onWords);

    setClass(dom.footerWords, 'is-hidden', !onWords);
    setClass(dom.footerDossier, 'is-hidden', onWords);

    updateWordsFooterCta(frame);

    var solved = !!state.solvedFrames[frame.id];
    setClass(dom.btnHint, 'is-hidden', solved);
    setClass(dom.btnSealVerify, 'is-hidden', solved);
    setClass(dom.btnNextFrame, 'is-hidden', !solved);

    if (solved) {
      dom.btnNextFrame.textContent = (frame.index === Cases.FRAMES.length - 1)
        ? '开启零点终审裁决 ›'
        : '进入下一帧 ›';
    } else {
      setClass(dom.btnSealVerify, 'is-dim', filledCount < slots.length);
    }

    /* 第四、五帧未结案前提供「草率结案」失察分支入口 */
    var showRash = !solved && frame.index >= 3 && (state.inspectedHotspots[frame.id].length >= 2);
    setClass(dom.btnRashInline, 'is-hidden', !showRash);

    /* 第二至五帧卷宗抬头提供一键查阅前情档 */
    setClass(dom.btnReviewArchiveInline, 'is-hidden', frame.index === 0);
    dom.btnReviewArchiveInline.textContent = (frame.index === 4) ? '查阅前四帧档' : '查阅前情卷宗';
  }

  function renderWordsPanel() {
    var frame = getCurrentFrame();
    dom.frameBrief.textContent = frame.brief;

    var allTokens = Cases.getFrameTokens(frame);
    var collected = state.collectedWords[frame.id] || [];
    var catOrder = ['person', 'evidence', 'action'];
    var cIdx, catId, catObj, groupTokens, j, tok, row, titleEl, listEl, chip;

    dom.wordBankGroups.innerHTML = '';
    for (cIdx = 0; cIdx < catOrder.length; cIdx++) {
      catId = catOrder[cIdx];
      catObj = Cases.CATEGORIES[catId];
      groupTokens = [];
      for (j = 0; j < allTokens.length; j++) {
        if (allTokens[j].category === catId) {
          groupTokens.push(allTokens[j]);
        }
      }
      if (groupTokens.length === 0) {
        continue;
      }

      row = document.createElement('div');
      row.className = 'word-group-row';

      titleEl = document.createElement('div');
      titleEl.className = 'word-group-title';
      titleEl.innerHTML = '<span class="cat-dot cat-' + catId + '"></span>' + catObj.label;
      row.appendChild(titleEl);

      listEl = document.createElement('div');
      listEl.className = 'word-chip-list';

      var clueModalOpen = dom.clueModal && !dom.clueModal.classList.contains('is-hidden');
      for (j = 0; j < groupTokens.length; j++) {
        tok = groupTokens[j];
        var isGot = hasItem(collected, tok.id);
        if (isGot) {
          chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'word-chip cat-' + tok.category + (!clueModalOpen && hasItem(recentWordIds, tok.id) ? ' is-newly-added' : '');
          chip.textContent = tok.text;
          chip.setAttribute('data-hs-id', tok.hotspotId);
          chip.title = '来自物证：' + tok.hotspotTitle;
          chip.addEventListener('click', onBankWordClick, false);
        } else {
          chip = document.createElement('span');
          chip.className = 'word-chip is-missing';
          chip.textContent = '？ 未拾词卡';
          chip.setAttribute('aria-hidden', 'true');
        }
        listEl.appendChild(chip);
      }

      row.appendChild(listEl);
      dom.wordBankGroups.appendChild(row);
    }

    var remainingHs = findNextUnfinishedHotspot(frame);
    if (!remainingHs) {
      dom.btnQuickInspectNext.textContent = '全部物证已拾齐 ✓';
    } else if (quickGuidedPinId === remainingHs.id) {
      dom.btnQuickInspectNext.textContent = '打开第 ' + remainingHs.num + ' 处物证 ›';
    } else {
      dom.btnQuickInspectNext.textContent = '寻第 ' + remainingHs.num + ' 处物证';
    }

    updateWordsFooterCta(frame);
  }

  function onBankWordClick(e) {
    var hsId = e.currentTarget.getAttribute('data-hs-id');
    if (hsId) {
      Audio.unlock();
      openClueModal(hsId);
    }
  }

  function renderDossierPanel() {
    var frame = getCurrentFrame();
    var solved = !!state.solvedFrames[frame.id];
    var assign = state.slotAssignments[frame.id] || {};
    var collected = state.collectedWords[frame.id] || [];
    var usedMap = getUsedWordsMap(frame.id);

    dom.dossierTitle.textContent = frame.dossier.title;

    if (!activeSlotId || !isSlotInFrame(frame, activeSlotId)) {
      activeSlotId = pickFirstEmptySlot(frame);
    }

    dom.dossierSentence.innerHTML = '';
    var segs = frame.dossier.segments;
    var i, seg, span, btn, assignedWordId, tok, nextSeg, skipLeadingChars, trailPunct, wrapSpan;
    var LEADING_PUNCT_RE = /^[，。、；：！？）》”’]/;
    var slotCounter = 0;
    var applyLockWave = solved && lockWaveFrameId === frame.id && !isMotionReduced();

    skipLeadingChars = 0;
    for (i = 0; i < segs.length; i++) {
      seg = segs[i];
      if (seg.type === 'text') {
        var txt = skipLeadingChars > 0 ? seg.text.slice(skipLeadingChars) : seg.text;
        skipLeadingChars = 0;
        if (txt.length > 0) {
          span = document.createElement('span');
          span.textContent = txt;
          dom.dossierSentence.appendChild(span);
        }
      } else {
        assignedWordId = assign[seg.id] || null;
        tok = assignedWordId ? findTokenById(frame, assignedWordId) : null;

        btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-slot-id', seg.id);
        btn.className = 'blank-slot' +
          (solved ? ' is-locked' : '') +
          (applyLockWave ? ' is-lock-wave' : '') +
          (!solved && activeSlotId === seg.id ? ' is-active' : '') +
          (!solved && hasItem(contradictedSlotIds, seg.id) ? ' is-contradicted' : '') +
          (tok ? (' is-filled cat-' + tok.category) : '') +
          (!solved && lastPlacedSlotId === seg.id && !isMotionReduced() ? ' is-woodblock-snap' : '');
        if (applyLockWave) {
          btn.style.animationDelay = (210 + slotCounter * 55) + 'ms';
        }
        slotCounter++;
        btn.textContent = tok ? tok.text : ('[ ' + seg.hintType + ' ]');
        if (!solved) {
          btn.addEventListener('click', onDossierSlotClick, false);
        }

        nextSeg = (i + 1 < segs.length) ? segs[i + 1] : null;
        trailPunct = '';
        if (nextSeg && nextSeg.type === 'text' && LEADING_PUNCT_RE.test(nextSeg.text)) {
          trailPunct = nextSeg.text.charAt(0);
          skipLeadingChars = 1;
        }
        if (trailPunct) {
          wrapSpan = document.createElement('span');
          wrapSpan.style.whiteSpace = 'nowrap';
          wrapSpan.appendChild(btn);
          span = document.createElement('span');
          span.textContent = trailPunct;
          wrapSpan.appendChild(span);
          dom.dossierSentence.appendChild(wrapSpan);
        } else {
          dom.dossierSentence.appendChild(btn);
        }
      }
    }

    /* 渲染词卡托盘（盖印仪式 380ms 内短暂保留托盘以平滑收起，其余结案态直接隐藏） */
    var hideTrayNow = solved && trayHoldFrameId !== frame.id;
    var trayDivider = dom.trayDivider || dom.dossierTray.previousElementSibling;
    if (trayDivider && trayDivider.classList.contains('tray-divider')) {
      setClass(trayDivider, 'is-hidden', hideTrayNow);
      if (!hideTrayNow && !solved) {
        trayDivider.classList.remove('is-collapsing');
      }
    }
    setClass(dom.dossierTray, 'is-hidden', hideTrayNow);
    if (!hideTrayNow && !solved) {
      dom.dossierTray.classList.remove('is-collapsing');
    }
    if (dom.trayDividerLabel && !hideTrayNow) {
      if (activeSlotId && assign[activeSlotId]) {
        dom.trayDividerLabel.textContent = '已选已填槽：点词卡直替 · 点另一已填槽互换 · 再点本槽卸回';
      } else {
        dom.trayDividerLabel.textContent = '点选词卡填入空槽 · 点已填槽可直替/互换/再点卸回';
      }
    }
    dom.dossierTray.innerHTML = '';

    var allTokens = Cases.getFrameTokens(frame);
    var catOrder = ['person', 'evidence', 'action'];
    var cIdx, j, chip, hasAnyCollected = false;

    if (!hideTrayNow) {
      var dossierClueOpen = dom.clueModal && !dom.clueModal.classList.contains('is-hidden');
      for (cIdx = 0; cIdx < catOrder.length; cIdx++) {
        for (j = 0; j < allTokens.length; j++) {
          tok = allTokens[j];
          if (tok.category !== catOrder[cIdx]) {
            continue;
          }
          if (!hasItem(collected, tok.id)) {
            continue;
          }
          hasAnyCollected = true;
          var isUsed = !!usedMap[tok.id];
          chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'word-chip cat-' + tok.category +
            (isUsed ? ' is-used' : '') +
            (!dossierClueOpen && hasItem(recentWordIds, tok.id) ? ' is-newly-added' : '') +
            (!isUsed && lastReturnedWordId === tok.id && !isMotionReduced() ? ' is-returned' : '');
          chip.textContent = tok.text;
          chip.setAttribute('data-word-id', tok.id);
          if (!solved) {
            chip.addEventListener('click', onTrayWordClick, false);
          } else {
            chip.disabled = true;
          }
          dom.dossierTray.appendChild(chip);
        }
      }

      if (!hasAnyCollected) {
        var note = document.createElement('div');
        note.className = 'tray-empty-note';
        note.textContent = '尚未拾取词卡——请先点击上方画中黄铜放大镜勘察物证。';
        dom.dossierTray.appendChild(note);
      }
    }

    lastPlacedSlotId = null;
    lastReturnedWordId = null;

    /* 结案态展示绿色封卷横幅（一勘无误则标金印） + 下帧悬念引子 / 终审案语 */
    if (solved) {
      var goldSolved = !!(state.goldSealFrames && state.goldSealFrames[frame.id]);
      setFeedback(
        (goldSolved ? '★ 神探金印一勘即破！' : '火漆已封卷！') + frame.verdictStamp + '。',
        'tone-ok'
      );
      if (dom.solvedTeaserCard && frame.solvedTeaser) {
        dom.solvedTeaserCard.innerHTML = '';
        var kicker = document.createElement('span');
        kicker.className = 'solved-teaser-kicker';
        kicker.textContent = (frame.index === Cases.FRAMES.length - 1) ? '全案收束' : '下帧悬念引子';
        var teaserText = document.createElement('span');
        teaserText.textContent = frame.solvedTeaser;
        dom.solvedTeaserCard.appendChild(kicker);
        dom.solvedTeaserCard.appendChild(teaserText);
        dom.solvedTeaserCard.classList.remove('is-hidden');
      }
    } else if (dom.solvedTeaserCard) {
      dom.solvedTeaserCard.classList.add('is-hidden');
      dom.solvedTeaserCard.innerHTML = '';
    }
  }

  function isSlotInFrame(frame, slotId) {
    var slots = Cases.getFrameSlots(frame);
    var i;
    for (i = 0; i < slots.length; i++) {
      if (slots[i].id === slotId) {
        return true;
      }
    }
    return false;
  }

  function onDossierSlotClick(e) {
    Audio.unlock();
    var frame = getCurrentFrame();
    if (state.solvedFrames[frame.id]) {
      return;
    }
    var slotId = e.currentTarget.getAttribute('data-slot-id');
    var assign = state.slotAssignments[frame.id];
    contradictedSlotIds = [];

    if (assign[slotId]) {
      if (activeSlotId === slotId) {
        /* 再次点按当前已选槽位 -> 卸回托盘 */
        lastReturnedWordId = assign[slotId];
        delete assign[slotId];
        activeSlotId = slotId;
        Audio.playRemoveWord();
        setFeedback('', '');
        saveState();
        renderDossierPanel();
        renderTabsAndCounts();
      } else if (activeSlotId && assign[activeSlotId]) {
        /* 点按另一个已填槽 -> 直接手感互换两张词卡！ */
        var swappedA = assign[activeSlotId];
        assign[activeSlotId] = assign[slotId];
        assign[slotId] = swappedA;
        lastPlacedSlotId = slotId;
        activeSlotId = pickFirstEmptySlot(frame);
        if (typeof Audio.playSwapWords === 'function') {
          Audio.playSwapWords();
        } else {
          Audio.playPlaceWord(countFilledSlots(frame), Cases.getFrameSlots(frame).length);
        }
        setFeedback('', '');
        showToast('已对调两处词卡');
        saveState();
        renderDossierPanel();
        renderTabsAndCounts();
      } else {
        /* 首次点按已填槽 -> 选中它，支持点托盘直替 / 点另一已填槽互换 / 再点卸回 */
        activeSlotId = slotId;
        Audio.playUiClick();
        renderDossierPanel();
      }
    } else if (activeSlotId && activeSlotId !== slotId && assign[activeSlotId]) {
      /* 已选定一个已填槽，再点空槽 -> 直接移入空槽 */
      assign[slotId] = assign[activeSlotId];
      delete assign[activeSlotId];
      lastPlacedSlotId = slotId;
      activeSlotId = pickFirstEmptySlot(frame);
      Audio.playPlaceWord(countFilledSlots(frame), Cases.getFrameSlots(frame).length);
      setFeedback('', '');
      saveState();
      renderDossierPanel();
      renderTabsAndCounts();
    } else {
      activeSlotId = slotId;
      Audio.playUiClick();
      renderDossierPanel();
    }
  }

  function onTrayWordClick(e) {
    Audio.unlock();
    var frame = getCurrentFrame();
    if (state.solvedFrames[frame.id]) {
      return;
    }
    var wordId = e.currentTarget.getAttribute('data-word-id');
    var assign = state.slotAssignments[frame.id];
    var usedMap = getUsedWordsMap(frame.id);
    contradictedSlotIds = [];

    /* 若词卡已在别的槽中，且当前未选定新槽或就是该槽，则先卸下 */
    if (usedMap[wordId]) {
      var oldSlot = usedMap[wordId];
      if (!activeSlotId || oldSlot === activeSlotId) {
        lastReturnedWordId = wordId;
        delete assign[oldSlot];
        activeSlotId = oldSlot;
        Audio.playRemoveWord();
        setFeedback('', '');
        saveState();
        renderDossierPanel();
        renderTabsAndCounts();
        return;
      }
      /* 若目标槽位原本已有另一张词卡，则自动与原槽对调，否则移入目标槽 */
      if (assign[activeSlotId]) {
        assign[oldSlot] = assign[activeSlotId];
      } else {
        delete assign[oldSlot];
      }
    }

    if (!activeSlotId || !isSlotInFrame(frame, activeSlotId)) {
      activeSlotId = pickFirstEmptySlot(frame);
    }
    if (!activeSlotId) {
      Audio.playSlotFullBounce();
      pulseSealVerifyButton();
      showToast('全部空槽已填满，可盖印验证，或点任意已填槽直替/互换');
      return;
    }

    var srcRect = null;
    if (!isMotionReduced() && e.currentTarget && typeof e.currentTarget.getBoundingClientRect === 'function') {
      var r = e.currentTarget.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0)) {
        srcRect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
    }

    var placedSlotId = activeSlotId;
    var displacedWordId = assign[placedSlotId] || null;
    var placedTok = findTokenById(frame, wordId);
    assign[placedSlotId] = wordId;
    if (displacedWordId && displacedWordId !== wordId && !usedMap[wordId]) {
      lastReturnedWordId = displacedWordId;
    }
    lastPlacedSlotId = srcRect ? null : placedSlotId;

    var slots = Cases.getFrameSlots(frame);
    var filledCount = countFilledSlots(frame);
    Audio.playPlaceWord(filledCount, slots.length);
    setFeedback('', '');

    /* 自动跳向下一个空槽（全部填满时置空，防止误覆盖第1槽） */
    activeSlotId = pickFirstEmptySlot(frame);

    saveState();
    renderDossierPanel();
    renderTabsAndCounts();

    if (srcRect && placedTok) {
      spawnSlotFlight(srcRect, placedSlotId, placedTok);
    }
  }

  function renderAllGame() {
    renderHudAndPlaque();
    renderPaintingAndHotspots();
    renderTabsAndCounts();
    renderWordsPanel();
    renderDossierPanel();
  }

  /* ==================== 切换案帧与标签 ==================== */
  function switchToFrame(idx) {
    if (idx < 0 || idx >= Cases.FRAMES.length) {
      return;
    }
    cancelSealCeremony();
    closeAllModals();
    hideToast();
    if (recentWordClearTimer) {
      global.clearTimeout(recentWordClearTimer);
      recentWordClearTimer = null;
    }
    state.currentFrameIndex = idx;
    focusedPinId = null;
    quickGuidedPinId = null;
    recentWordIds = [];
    contradictedSlotIds = [];
    var frame = getCurrentFrame();
    activeSlotId = pickFirstEmptySlot(frame);
    setFeedback('', '');
    if (state.solvedFrames[frame.id]) {
      state.activeTab = 'dossier';
    } else {
      state.activeTab = 'words';
    }
    saveState();

    Audio.setSceneMood(frame.index, frame.weather);
    preloadNextFrameImage(idx);

    renderHudAndPlaque();
    renderTabsAndCounts();
    renderWordsPanel();
    renderDossierPanel();
    transitionPaintingWithCurtain(renderPaintingAndHotspots);

    if (dom.ledgerBody) {
      dom.ledgerBody.scrollTop = 0;
    }
  }

  function setActiveTab(tabName) {
    if (tabName !== 'words' && tabName !== 'dossier') {
      return;
    }
    if (state.activeTab !== tabName) {
      state.activeTab = tabName;
      Audio.playPageFlip();
      saveState();
    }
    renderTabsAndCounts();
    if (tabName === 'dossier') {
      renderDossierPanel();
    } else {
      renderWordsPanel();
    }
    if (dom.ledgerBody) {
      dom.ledgerBody.scrollTop = 0;
    }
  }

  /* ==================== 物证特写弹窗 ==================== */
  function openClueModal(hsId) {
    var frame = getCurrentFrame();
    var hs = findHotspotById(frame, hsId);
    if (!hs) {
      return;
    }
    activeClueHotspotId = hs.id;
    focusedPinId = hs.id;
    quickGuidedPinId = null;
    if (recentWordClearTimer) {
      global.clearTimeout(recentWordClearTimer);
      recentWordClearTimer = null;
      recentWordIds = [];
    }
    if (guidePulseTimer) {
      global.clearTimeout(guidePulseTimer);
      guidePulseTimer = null;
    }
    if (dom.paintingTransform) {
      dom.paintingTransform.classList.remove('is-guide-pulse');
    }

    addUnique(state.inspectedHotspots[frame.id], hs.id);
    saveState();
    Audio.playInspect();

    /* 局部电影感推镜 1.16x 聚焦画幅 */
    if (!isMotionReduced()) {
      dom.paintingTransform.style.transformOrigin = hs.x + '% ' + hs.y + '%';
      dom.paintingTransform.classList.add('is-zoomed');
    }

    dom.clueIndexBadge.textContent = '物证 № 0' + hs.num + ' · ' + frame.title;
    dom.clueTitle.textContent = hs.title;
    dom.clueSummary.innerHTML = formatSummaryHtml(hs.summary);
    if (dom.clueLoupeImg) {
      dom.clueLoupeImg.setAttribute('src', frame.image);
      var loupeSize = 72;
      var imgW = 320;
      var imgH = 240;
      var targetX = (hs.x / 100) * imgW;
      var targetY = (hs.y / 100) * imgH;
      var rawLeft = Math.round(loupeSize * 0.5 - targetX);
      var rawTop = Math.round(loupeSize * 0.5 - targetY);
      var leftPos = Math.min(0, Math.max(loupeSize - imgW, rawLeft));
      var topPos = Math.min(0, Math.max(loupeSize - imgH, rawTop));
      dom.clueLoupeImg.style.left = leftPos + 'px';
      dom.clueLoupeImg.style.top = topPos + 'px';
      dom.clueLoupeImg.style.transformOrigin = Math.round(targetX) + 'px ' + Math.round(targetY) + 'px';
      if (dom.clueLoupeCrosshair) {
        var deltaX = Math.round(leftPos + targetX - loupeSize * 0.5);
        var deltaY = Math.round(topPos + targetY - loupeSize * 0.5);
        dom.clueLoupeCrosshair.style.transform =
          'translate(calc(-50% + ' + deltaX + 'px), calc(-50% + ' + deltaY + 'px))';
      }
      if (dom.clueLoupe && !isMotionReduced()) {
        dom.clueLoupe.classList.remove('is-focusing');
        void dom.clueLoupe.offsetWidth;
        dom.clueLoupe.classList.add('is-focusing');
      }
    }

    renderClueTokens(frame, hs);
    dom.clueModal.classList.remove('is-hidden');

    renderHudAndPlaque();
    syncHotspotPinStatesInPlace();
    renderWordsPanel();
    renderTabsAndCounts();
  }

  function renderClueTokens(frame, hs) {
    var collected = state.collectedWords[frame.id];
    var i, tok, isGot, btn, anyUncollected = false;
    dom.clueTokensList.innerHTML = '';

    for (i = 0; i < hs.tokens.length; i++) {
      tok = hs.tokens[i];
      isGot = hasItem(collected, tok.id);
      if (!isGot) {
        anyUncollected = true;
      }
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'clue-token-btn cat-' + tok.category + (isGot ? ' is-collected' : '');
      btn.setAttribute('data-token-id', tok.id);
      btn.innerHTML =
        '<span class="token-tag">' + Cases.CATEGORIES[tok.category].shortLabel + '</span>' +
        '<span>' + tok.text + '</span>' +
        '<span>' + (isGot ? '✓' : '＋') + '</span>';
      if (!isGot) {
        btn.addEventListener('click', onClueTokenClick, false);
      }
      dom.clueTokensList.appendChild(btn);
    }

    var allFrameCollected = collected.length === Cases.getFrameTokens(frame).length;
    dom.btnCollectAllTokens.disabled = !anyUncollected;
    setClass(dom.btnCollectAllTokens, 'is-dim', !anyUncollected);
    setClass(dom.btnCollectAllTokens, 'is-hidden', allFrameCollected);
    dom.btnCollectAllTokens.textContent = anyUncollected ? '全部收入词库' : '已全部收入词库 ✓';

    dom.btnClueDone.textContent = allFrameCollected ? '全部拾齐 · 前往卷宗填空 ›' : '返回画幅';
    setClass(dom.btnClueDone, 'btn-gold-cta', allFrameCollected);
    setClass(dom.btnClueDone, 'btn-parchment-sec', !allFrameCollected);
  }

  function collectSingleToken(frame, hs, tokenId, sourceEl) {
    var srcRect = null;
    if (sourceEl && typeof sourceEl.getBoundingClientRect === 'function') {
      var r = sourceEl.getBoundingClientRect();
      srcRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    var added = addUnique(state.collectedWords[frame.id], tokenId);
    if (!added) {
      return false;
    }
    var tok = findTokenById(frame, tokenId);
    addUnique(recentWordIds, tokenId);
    saveState();
    renderClueTokens(frame, hs);
    syncHotspotPinStatesInPlace();
    renderTabsAndCounts();
    renderWordsPanel();
    renderDossierPanel();
    Audio.playCollect();
    if (tok && srcRect) {
      spawnFlyingToken(srcRect, tok);
    }
    if (state.collectedWords[frame.id].length === Cases.getFrameTokens(frame).length) {
      showToast('本帧全部物证词卡已拾齐，可切至「卷宗填空」还原真相！');
    }
    return true;
  }

  function onClueTokenClick(e) {
    Audio.unlock();
    var frame = getCurrentFrame();
    var hs = findHotspotById(frame, activeClueHotspotId);
    if (!hs) {
      return;
    }
    var tokenId = e.currentTarget.getAttribute('data-token-id');
    collectSingleToken(frame, hs, tokenId, e.currentTarget);
  }

  function collectAllTokensOnClue() {
    Audio.unlock();
    var frame = getCurrentFrame();
    var hs = findHotspotById(frame, activeClueHotspotId);
    if (!hs) {
      return;
    }
    var i, tok, btn, r, pending = [];
    for (i = 0; i < hs.tokens.length; i++) {
      tok = hs.tokens[i];
      if (!hasItem(state.collectedWords[frame.id], tok.id)) {
        btn = dom.clueTokensList.querySelector('[data-token-id="' + tok.id + '"]') || dom.btnCollectAllTokens;
        r = btn && typeof btn.getBoundingClientRect === 'function' ? btn.getBoundingClientRect() : null;
        pending.push({
          token: tok,
          rect: r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null
        });
      }
    }
    if (pending.length === 0) {
      return;
    }

    for (i = 0; i < pending.length; i++) {
      addUnique(state.collectedWords[frame.id], pending[i].token.id);
      addUnique(recentWordIds, pending[i].token.id);
    }
    saveState();
    renderClueTokens(frame, hs);
    syncHotspotPinStatesInPlace();
    renderTabsAndCounts();
    renderWordsPanel();
    renderDossierPanel();

    for (i = 0; i < pending.length; i++) {
      (function (entry, delayMs) {
        if (delayMs === 0) {
          Audio.playCollect();
          if (entry.rect) {
            spawnFlyingToken(entry.rect, entry.token);
          }
        } else {
          global.setTimeout(function () {
            if (dom.gameScreen.classList.contains('is-hidden')) {
              return;
            }
            Audio.playCollect();
            if (entry.rect) {
              spawnFlyingToken(entry.rect, entry.token);
            }
          }, delayMs);
        }
      }(pending[i], i * 95));
    }

    if (state.collectedWords[frame.id].length === Cases.getFrameTokens(frame).length) {
      showToast('本帧全部物证词卡已拾齐，可切至「卷宗填空」还原真相！');
    }
  }

  function closeClueModal() {
    var wasOpen = dom.clueModal && !dom.clueModal.classList.contains('is-hidden');
    dom.clueModal.classList.add('is-hidden');
    dom.paintingTransform.classList.remove('is-zoomed');
    if (dom.clueLoupe) {
      dom.clueLoupe.classList.remove('is-focusing');
    }
    activeClueHotspotId = null;

    /* 延迟至收镜返回手账后再点亮新词卡流光，680ms 后清场 */
    if (wasOpen && recentWordIds.length > 0) {
      renderWordsPanel();
      if (state.activeTab === 'dossier') {
        renderDossierPanel();
      }
      if (recentWordClearTimer) {
        global.clearTimeout(recentWordClearTimer);
      }
      recentWordClearTimer = global.setTimeout(function () {
        recentWordClearTimer = null;
        recentWordIds = [];
        var chips = document.querySelectorAll('.word-chip.is-newly-added');
        var i;
        for (i = 0; i < chips.length; i++) {
          chips[i].classList.remove('is-newly-added');
        }
      }, 680);
    }
  }

  function handleClueDoneAction() {
    var frame = getCurrentFrame();
    var allFrameCollected = state.collectedWords[frame.id].length === Cases.getFrameTokens(frame).length;
    var willSwitchTab = allFrameCollected && state.activeTab !== 'dossier';
    closeClueModal();
    if (willSwitchTab) {
      setActiveTab('dossier');
    } else {
      Audio.playInspectClose();
      if (allFrameCollected) {
        setActiveTab('dossier');
      }
    }
  }

  function findNextUnfinishedHotspot(frame) {
    var i, hs;
    for (i = 0; i < frame.hotspots.length; i++) {
      hs = frame.hotspots[i];
      if (!isHotspotDone(frame, hs)) {
        return hs;
      }
    }
    return null;
  }

  /* ==================== 火漆盖印验证（三段重印仪式）与朱批逻辑驳斥 ==================== */
  function startWaxSealCeremony(frame, isGoldSeal) {
    cancelSealCeremony();
    var innerEl = dom.waxStampOverlay ? dom.waxStampOverlay.querySelector('.wax-stamp-inner') : null;
    if (innerEl) {
      innerEl.textContent = isGoldSeal ? '金印' : '封卷';
    }
    if (isMotionReduced()) {
      if (isGoldSeal && typeof Audio.playGoldSealSuccess === 'function') {
        Audio.playGoldSealSuccess();
      } else {
        Audio.playWaxSealSuccess();
      }
      renderAllGame();
      var reducedPos = getCenterInAppShell(dom.ledgerCard);
      if (reducedPos) {
        spawnSealBurst(reducedPos.x, reducedPos.y);
      } else {
        spawnSealBurst();
      }
      return;
    }

    trayHoldFrameId = frame.id;
    lockWaveFrameId = frame.id;
    renderAllGame();

    /* Stage ① (0-140ms): 110ms 急坠风声 + 74px 立体火漆/金漆印自空中重砸右下落款角 */
    Audio.playWaxDropWhoosh();
    if (dom.waxStampOverlay) {
      dom.waxStampOverlay.classList.remove('is-hidden');
      dom.waxStampOverlay.classList.remove('is-fading');
      dom.waxStampOverlay.classList.remove('is-dropping');
      setClass(dom.waxStampOverlay, 'is-gold-seal', !!isGoldSeal);
      void dom.waxStampOverlay.offsetWidth;
      dom.waxStampOverlay.classList.add('is-dropping');
    }

    /* Stage ② (140ms): 帧精确对齐火漆重击音效 + 70ms 顿帧 + 手账回弹 + 0.32 共振微颤 + 火漆印正下方粒子齐爆 */
    sealCeremonyTimers.push(global.setTimeout(function () {
      if (isGoldSeal && typeof Audio.playGoldSealSuccess === 'function') {
        Audio.playGoldSealSuccess();
      } else {
        Audio.playWaxSealSuccess();
      }
      triggerHitStop(70);
      addTrauma(0.32);
      recoilLedgerCard();
      var discEl = dom.waxStampOverlay ? dom.waxStampOverlay.querySelector('.wax-stamp-disc') : null;
      var pos = getCenterInAppShell(discEl || dom.ledgerCard);
      if (pos) {
        spawnSealBurst(pos.x, pos.y);
      } else {
        spawnSealBurst();
      }
    }, 140));

    /* Stage ③ (380ms): 托盘顺滑收拢，槽位逐格翡翠封锁完成 */
    sealCeremonyTimers.push(global.setTimeout(function () {
      if (dom.trayDivider) {
        dom.trayDivider.classList.add('is-collapsing');
      }
      if (dom.dossierTray) {
        dom.dossierTray.classList.add('is-collapsing');
      }
    }, 380));

    /* Stage ④ (600-860ms): 火漆印落款停留后柔和淡出，永不遮挡结案正文与悬念引子 */
    sealCeremonyTimers.push(global.setTimeout(function () {
      if (dom.waxStampOverlay) {
        dom.waxStampOverlay.classList.add('is-fading');
      }
    }, 600));

    sealCeremonyTimers.push(global.setTimeout(function () {
      trayHoldFrameId = null;
      lockWaveFrameId = null;
      if (dom.trayDivider) {
        dom.trayDivider.classList.add('is-hidden');
        dom.trayDivider.classList.remove('is-collapsing');
      }
      if (dom.dossierTray) {
        dom.dossierTray.classList.add('is-hidden');
        dom.dossierTray.classList.remove('is-collapsing');
      }
    }, 650));

    sealCeremonyTimers.push(global.setTimeout(function () {
      if (dom.waxStampOverlay) {
        dom.waxStampOverlay.classList.add('is-hidden');
        dom.waxStampOverlay.classList.remove('is-dropping');
        dom.waxStampOverlay.classList.remove('is-fading');
      }
    }, 880));
  }

  function findLogicalContradiction(frame, assign, wrongSlots) {
    var list = (frame.dossier && frame.dossier.contradictions) ? frame.dossier.contradictions : [];
    var i, c;
    for (i = 0; i < list.length; i++) {
      c = list[i];
      if (assign[c.slotId] === c.wrongId) {
        return { slotId: c.slotId, note: c.note };
      }
    }
    if (wrongSlots && wrongSlots.length > 0) {
      var s0 = wrongSlots[0];
      var chosenTok = findTokenById(frame, assign[s0.id]);
      var ansTok = findTokenById(frame, s0.answerId);
      if (chosenTok && ansTok) {
        if (chosenTok.category !== ansTok.category) {
          var catLabel = Cases.CATEGORIES[chosenTok.category] ? Cases.CATEGORIES[chosenTok.category].label : '其他词类';
          return {
            slotId: s0.id,
            note: '「' + chosenTok.text + '」属于' + catLabel + '，与此处「' + s0.hintType + '」卷宗语境不符。'
          };
        }
        return {
          slotId: s0.id,
          note: '「' + chosenTok.text + '」与 №' + ansTok.hotspotNum + ' 物证「' + ansTok.hotspotTitle + '」所见事实存在矛盾，请复核该处细节！'
        };
      }
    }
    return null;
  }

  function verifyCurrentDossier() {
    Audio.unlock();
    var frame = getCurrentFrame();
    if (state.solvedFrames[frame.id]) {
      return { status: 'already_solved', wrongCount: 0 };
    }
    var slots = Cases.getFrameSlots(frame);
    var assign = state.slotAssignments[frame.id] || {};
    var i, emptySlot = null, wrongSlots = [];

    for (i = 0; i < slots.length; i++) {
      if (!assign[slots[i].id]) {
        if (!emptySlot) {
          emptySlot = slots[i];
        }
      } else if (assign[slots[i].id] !== slots[i].answerId) {
        wrongSlots.push(slots[i]);
      }
    }
    var wrongCount = wrongSlots.length;

    if (emptySlot) {
      activeSlotId = emptySlot.id;
      Audio.playWrong(false);
      shakeLedgerCard(true);
      renderDossierPanel();
      var slotBtn = dom.dossierSentence.querySelector('[data-slot-id="' + emptySlot.id + '"]');
      if (slotBtn) {
        slotBtn.classList.add('is-wiggle');
      }
      setFeedback('尚有空白槽位未填，请先补齐全部卷宗再盖印验证。', 'tone-far');
      return { status: 'incomplete', wrongCount: slots.length };
    }

    if (wrongCount === 0) {
      contradictedSlotIds = [];
      state.solvedFrames[frame.id] = true;
      var isGoldSeal = !((state.frameWrongTries && state.frameWrongTries[frame.id]) > 0) &&
        !(state.frameUsedHint && state.frameUsedHint[frame.id]);
      if (isGoldSeal) {
        state.goldSealFrames[frame.id] = true;
        state.detectiveStreak = (state.detectiveStreak || 0) + 1;
        if (state.detectiveStreak > (state.bestStreak || 0)) {
          state.bestStreak = state.detectiveStreak;
        }
      }
      if (frame.index + 1 < Cases.FRAMES.length && state.unlockedFrameIndex < frame.index + 1) {
        state.unlockedFrameIndex = frame.index + 1;
      }
      saveState();
      startWaxSealCeremony(frame, isGoldSeal);
      return { status: 'solved', wrongCount: 0, goldSeal: isGoldSeal };
    }

    state.frameWrongTries[frame.id] = ((state.frameWrongTries && state.frameWrongTries[frame.id]) || 0) + 1;
    state.detectiveStreak = 0;
    saveState();

    var contra = findLogicalContradiction(frame, assign, wrongSlots);
    contradictedSlotIds = contra ? [contra.slotId] : [];
    activeSlotId = contra ? contra.slotId : wrongSlots[0].id;
    renderHudAndPlaque();
    renderDossierPanel();
    var badBtn = dom.dossierSentence.querySelector('[data-slot-id="' + activeSlotId + '"]');
    if (badBtn) {
      badBtn.classList.add('is-wiggle');
    }

    var prefix = wrongCount <= 2
      ? ('朱批驳斥（仅 ' + wrongCount + ' 处矛盾）：')
      : ('朱批驳斥（' + wrongCount + ' 处供词存疑）：');
    var msg = contra
      ? (prefix + contra.note)
      : (wrongCount <= 2
        ? '案情极度接近！仅差 1–2 处词卡有误，请细查人物与物证逻辑。'
        : '尚有 3 处及以上出入，可点击画中铜镜复核物证，或使用左下「灵光提示」。');

    if (wrongCount <= 2) {
      Audio.playWrong(true);
      shakeLedgerCard(false);
      setFeedback(msg, 'tone-close');
      return { status: 'close', wrongCount: wrongCount };
    }

    Audio.playWrong(false);
    shakeLedgerCard(true);
    setFeedback(msg, 'tone-far');
    return { status: 'far', wrongCount: wrongCount };
  }

  function triggerDetectiveHint() {
    Audio.unlock();
    var frame = getCurrentFrame();
    if (state.solvedFrames[frame.id]) {
      return;
    }
    state.frameUsedHint[frame.id] = true;
    state.detectiveStreak = 0;
    saveState();
    renderHudAndPlaque();
    var slots = Cases.getFrameSlots(frame);
    var assign = state.slotAssignments[frame.id] || {};
    var collected = state.collectedWords[frame.id] || [];
    var targetSlot = null;
    var i;

    for (i = 0; i < slots.length; i++) {
      if (!assign[slots[i].id] || assign[slots[i].id] !== slots[i].answerId) {
        targetSlot = slots[i];
        break;
      }
    }
    if (!targetSlot) {
      return;
    }

    Audio.playHint();
    activeSlotId = targetSlot.id;
    renderDossierPanel();

    var slotBtn = dom.dossierSentence.querySelector('[data-slot-id="' + targetSlot.id + '"]');
    if (slotBtn) {
      slotBtn.classList.add('is-hint-glow');
    }

    var neededTok = findTokenById(frame, targetSlot.answerId);
    if (neededTok && !hasItem(collected, neededTok.id)) {
      focusedPinId = neededTok.hotspotId;
      syncHotspotPinStatesInPlace();
      setFeedback('灵光提示：此处所需关键词卡尚未收入——请点按画中第 ' + neededTok.hotspotNum + ' 号铜镜「' + neededTok.hotspotTitle + '」勘察！', 'tone-hint');
      return;
    }

    setFeedback('灵光提示：' + targetSlot.hint, 'tone-hint');
  }

  /* ==================== 零点终审裁决与四重结局 ==================== */
  function openVerdictModal() {
    closeAllModals();
    dom.verdictChoices.innerHTML = '';
    var i, eid, ending, seen, btn;

    for (i = 0; i < Cases.ENDING_ORDER.length; i++) {
      eid = Cases.ENDING_ORDER[i];
      ending = Cases.ENDINGS[eid];
      seen = hasItem(state.unlockedEndings, eid);

      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'verdict-choice-btn';
      btn.setAttribute('data-ending-id', eid);
      btn.innerHTML =
        '<div class="verdict-choice-head">' +
          '<span class="verdict-choice-title">' + ['裁决一 · ', '裁决二 · ', '裁决三 · ', '裁决四 · '][i] + ending.choiceTitle + '</span>' +
          (seen ? '<span class="verdict-choice-seen">已收录</span>' : '') +
        '</div>' +
        '<div class="verdict-choice-desc">' + ending.choiceDesc + '</div>';
      btn.addEventListener('click', onVerdictChoiceClick, false);
      dom.verdictChoices.appendChild(btn);
    }

    dom.verdictModal.classList.remove('is-hidden');
  }

  function onVerdictChoiceClick(e) {
    Audio.unlock();
    var eid = e.currentTarget.getAttribute('data-ending-id');
    showEnding(eid);
  }

  function showEnding(endingId) {
    var ending = Cases.ENDINGS[endingId];
    if (!ending) {
      return;
    }
    closeAllModals();
    addUnique(state.unlockedEndings, endingId);
    state.lastEndingId = endingId;
    saveState();

    dom.endingSeal.className = 'ending-wax-seal tone-' + ending.tone;
    if (ending.sealText.length === 4) {
      dom.endingSeal.innerHTML = ending.sealText.slice(0, 2) + '<br>' + ending.sealText.slice(2);
    } else {
      dom.endingSeal.textContent = ending.sealText;
    }
    dom.endingBadge.textContent = ending.badge;
    dom.endingTitle.textContent = ending.title;

    dom.endingText.innerHTML = '';
    var i, p;
    for (i = 0; i < ending.epilogue.length; i++) {
      p = document.createElement('p');
      p.textContent = ending.epilogue[i];
      dom.endingText.appendChild(p);
    }

    dom.endingProgressText.textContent = state.unlockedEndings.length + ' / ' + Cases.ENDING_ORDER.length;
    if (dom.endingMeritText) {
      var goldCount = getKeys(state.goldSealFrames || {}).length;
      if (goldCount === Cases.FRAMES.length) {
        dom.endingMeritText.textContent = '★ 白桦神探 · 五帧全金印';
      } else if (goldCount > 0) {
        dom.endingMeritText.textContent = '一勘金印 ' + goldCount + '/5 · 最高连断 ×' + (state.bestStreak || goldCount);
      } else {
        dom.endingMeritText.textContent = '';
      }
    }

    /* 若第五帧尚未结案（中途草率结案），重审按钮文字改为「返回继续详查」 */
    var frame5Solved = !!state.solvedFrames[Cases.FRAMES[4].id];
    dom.btnRetryVerdict.textContent = frame5Solved ? '重审零点裁决' : '返回继续详查';

    dom.endingModal.classList.remove('is-hidden');
    if (dom.fxCanvas) {
      dom.fxCanvas.classList.add('is-over-modal');
    }

    if (isMotionReduced()) {
      Audio.playEndingChord(ending.tone);
      var sealPos = getCenterInAppShell(dom.endingSeal);
      if (sealPos) {
        spawnSealBurst(sealPos.x, sealPos.y);
      } else {
        spawnSealBurst();
      }
    } else {
      Audio.playWaxDropWhoosh();
      void dom.endingSeal.offsetWidth;
      dom.endingSeal.classList.add('is-dropping');
      endingBurstTimer = global.setTimeout(function () {
        endingBurstTimer = null;
        if (!dom.endingModal || dom.endingModal.classList.contains('is-hidden')) {
          return;
        }
        Audio.playEndingChord(ending.tone);
        var pos = getCenterInAppShell(dom.endingSeal);
        if (pos) {
          spawnSealBurst(pos.x, pos.y);
        } else {
          spawnSealBurst();
        }
      }, 140);
    }

    renderTitleScreen();
  }

  /* ==================== 前情卷宗与结局图鉴弹窗 ==================== */
  function buildSolvedSentenceText(frame) {
    var segs = frame.dossier.segments;
    var out = '';
    var i, tok;
    for (i = 0; i < segs.length; i++) {
      if (segs[i].type === 'text') {
        out += segs[i].text;
      } else {
        tok = findTokenById(frame, segs[i].answerId);
        out += '【' + (tok ? tok.text : '') + '】';
      }
    }
    return out;
  }

  function openArchiveModal(initialSubtab) {
    closeAllModals();
    var showEndings = initialSubtab === 'endings';
    setClass(dom.subtabFrames, 'is-active', !showEndings);
    setClass(dom.subtabEndings, 'is-active', showEndings);
    setClass(dom.archiveFramesList, 'is-hidden', showEndings);
    setClass(dom.archiveEndingsList, 'is-hidden', !showEndings);

    renderArchiveFrames();
    renderArchiveEndings();
    dom.archiveModal.classList.remove('is-hidden');
  }

  function renderArchiveFrames() {
    dom.archiveFramesList.innerHTML = '';
    var i, frame, unlocked, solved, card, top, statusText, bodyText, jumpBtn;

    for (i = 0; i < Cases.FRAMES.length; i++) {
      frame = Cases.FRAMES[i];
      unlocked = i <= state.unlockedFrameIndex;
      solved = !!state.solvedFrames[frame.id];

      card = document.createElement('div');
      card.className = 'archive-card' + (unlocked ? '' : ' is-locked');

      statusText = solved
        ? ((state.goldSealFrames && state.goldSealFrames[frame.id]) ? '一勘金印 ★' : '已火漆结案')
        : (unlocked ? '勘察中' : '尚未解锁');
      top = document.createElement('div');
      top.className = 'archive-card-top';
      top.innerHTML =
        '<span class="archive-card-title">' + frame.roman + ' · ' + frame.title + '</span>' +
        '<span class="archive-card-status' + (solved ? ' is-solved' : '') + '">' + statusText + '</span>';
      card.appendChild(top);

      bodyText = document.createElement('p');
      bodyText.className = 'archive-card-text';
      if (solved) {
        bodyText.textContent = buildSolvedSentenceText(frame);
      } else if (unlocked) {
        bodyText.textContent = frame.brief;
      } else {
        bodyText.textContent = '完成前一帧卷宗的火漆盖印后，将自动启封本帧定格案画。';
      }
      card.appendChild(bodyText);

      if (unlocked && !dom.gameScreen.classList.contains('is-hidden')) {
        jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'archive-jump-btn';
        jumpBtn.textContent = (i === state.currentFrameIndex) ? '当前所在帧' : '切回此帧勘察';
        jumpBtn.setAttribute('data-jump-idx', String(i));
        if (i !== state.currentFrameIndex) {
          jumpBtn.addEventListener('click', onArchiveJumpClick, false);
        }
        card.appendChild(jumpBtn);
      }

      dom.archiveFramesList.appendChild(card);
    }
  }

  function onArchiveJumpClick(e) {
    var idx = parseInt(e.currentTarget.getAttribute('data-jump-idx'), 10);
    if (!isNaN(idx)) {
      Audio.playPageFlip();
      switchToFrame(idx);
    }
  }

  function renderArchiveEndings() {
    dom.archiveEndingsList.innerHTML = '';
    var i, eid, ending, got, card, top, textEl, readBtn;

    for (i = 0; i < Cases.ENDING_ORDER.length; i++) {
      eid = Cases.ENDING_ORDER[i];
      ending = Cases.ENDINGS[eid];
      got = hasItem(state.unlockedEndings, eid);

      card = document.createElement('div');
      card.className = 'archive-card' + (got ? '' : ' is-locked');

      top = document.createElement('div');
      top.className = 'archive-card-top';
      top.innerHTML =
        '<span class="archive-card-title">' + ending.badge + ' ' + (got ? ending.title : '《？？？》') + '</span>' +
        '<span class="archive-card-status' + (got ? ' is-solved' : '') + '">' + (got ? '已收录' : '未达成') + '</span>';
      card.appendChild(top);

      textEl = document.createElement('p');
      textEl.className = 'archive-card-text';
      textEl.textContent = got
        ? ending.epilogue[0]
        : ('达成线索：' + (eid === 'oversight_ending' ? '草率结案或在终审做出仓促指认。' : '解开第五帧总卷宗后于零点终审作出对应裁决。'));
      card.appendChild(textEl);

      if (got) {
        readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.className = 'archive-jump-btn';
        readBtn.textContent = '重温完整终章';
        readBtn.setAttribute('data-read-ending', eid);
        readBtn.addEventListener('click', onReadEndingClick, false);
        card.appendChild(readBtn);
      }

      dom.archiveEndingsList.appendChild(card);
    }
  }

  function onReadEndingClick(e) {
    var eid = e.currentTarget.getAttribute('data-read-ending');
    if (eid) {
      showEnding(eid);
    }
  }

  /* ==================== 通用弹窗管理 ==================== */
  function getOpenModalName() {
    if (!dom.rashConfirmModal.classList.contains('is-hidden')) { return 'rash'; }
    if (!dom.clueModal.classList.contains('is-hidden')) { return 'clue'; }
    if (!dom.verdictModal.classList.contains('is-hidden')) { return 'verdict'; }
    if (!dom.endingModal.classList.contains('is-hidden')) { return 'ending'; }
    if (!dom.archiveModal.classList.contains('is-hidden')) { return 'archive'; }
    if (!dom.settingsModal.classList.contains('is-hidden')) { return 'settings'; }
    return null;
  }

  function closeAllModals() {
    if (endingBurstTimer) {
      global.clearTimeout(endingBurstTimer);
      endingBurstTimer = null;
    }
    closeClueModal();
    dom.verdictModal.classList.add('is-hidden');
    dom.endingModal.classList.add('is-hidden');
    if (dom.endingSeal) {
      dom.endingSeal.classList.remove('is-dropping');
    }
    if (dom.fxCanvas) {
      dom.fxCanvas.classList.remove('is-over-modal');
    }
    dom.archiveModal.classList.add('is-hidden');
    dom.settingsModal.classList.add('is-hidden');
    dom.rashConfirmModal.classList.add('is-hidden');
    dom.resetConfirmBar.classList.add('is-hidden');
    if (dom.titleNewGameConfirm) {
      dom.titleNewGameConfirm.classList.add('is-hidden');
    }
  }

  /* ==================== 屏幕切换（封面 ↔ 游戏） ==================== */
  function enterGame(resetRun) {
    Audio.unlock();
    Audio.playPageFlip();
    cancelSealCeremony();
    clearCurtainTimers();
    if (dom.stageCurtain) {
      dom.stageCurtain.classList.remove('is-active');
      dom.stageCurtain.classList.remove('is-entering');
    }
    if (recentWordClearTimer) {
      global.clearTimeout(recentWordClearTimer);
      recentWordClearTimer = null;
    }
    hideToast();
    quickGuidedPinId = null;
    recentWordIds = [];
    if (resetRun) {
      var savedEndings = state.unlockedEndings.slice(0);
      var savedSettings = {
        sound: state.settings.sound,
        ambience: state.settings.ambience,
        reduceMotion: state.settings.reduceMotion
      };
      state = createDefaultState();
      state.unlockedEndings = savedEndings;
      state.settings = savedSettings;
    }
    state.started = true;
    saveState();

    dom.titleScreen.classList.add('is-hidden');
    dom.gameScreen.classList.remove('is-hidden');
    closeAllModals();
    var frame = getCurrentFrame();
    activeSlotId = pickFirstEmptySlot(frame);
    setFeedback('', '');
    Audio.setSceneMood(frame.index, frame.weather);
    preloadNextFrameImage(frame.index);
    animatePinsOnRender = !isMotionReduced();
    renderAllGame();
    syncCanvasSizes();
  }

  function returnToTitle() {
    cancelSealCeremony();
    clearCurtainTimers();
    if (dom.stageCurtain) {
      dom.stageCurtain.classList.remove('is-active');
      dom.stageCurtain.classList.remove('is-entering');
    }
    if (recentWordClearTimer) {
      global.clearTimeout(recentWordClearTimer);
      recentWordClearTimer = null;
    }
    closeAllModals();
    hideToast();
    quickGuidedPinId = null;
    recentWordIds = [];
    dom.gameScreen.classList.add('is-hidden');
    dom.titleScreen.classList.remove('is-hidden');
    Audio.setSceneMood(0, 'snow');
    renderTitleScreen();
    syncCanvasSizes();
  }

  /* ==================== 键盘交互（桌面无障碍与快捷操作） ==================== */
  function onKeyDown(e) {
    if (e.repeat) {
      return;
    }
    var key = e.key || '';
    var openModal = getOpenModalName();
    var onTitle = !dom.titleScreen.classList.contains('is-hidden');

    if (key === 'Escape') {
      e.preventDefault();
      if (openModal === 'clue') {
        Audio.playInspectClose();
        closeClueModal();
      } else if (openModal) {
        Audio.playUiClick();
        closeAllModals();
      } else if (onTitle && dom.titleNewGameConfirm && !dom.titleNewGameConfirm.classList.contains('is-hidden')) {
        dom.titleNewGameConfirm.classList.add('is-hidden');
      } else if (!onTitle) {
        dom.settingsModal.classList.remove('is-hidden');
      }
      return;
    }

    if (onTitle) {
      if (key === 'Enter' && !openModal && (!dom.titleNewGameConfirm || dom.titleNewGameConfirm.classList.contains('is-hidden'))) {
        e.preventDefault();
        enterGame(false);
      }
      return;
    }

    if (key === 'Tab' && !openModal) {
      e.preventDefault();
      Audio.unlock();
      setActiveTab(state.activeTab === 'words' ? 'dossier' : 'words');
      return;
    }

    if (key >= '1' && key <= '7') {
      if (!openModal || openModal === 'clue') {
        var idx = parseInt(key, 10) - 1;
        var frame = getCurrentFrame();
        if (idx >= 0 && idx < frame.hotspots.length) {
          e.preventDefault();
          Audio.unlock();
          openClueModal(frame.hotspots[idx].id);
        }
      }
      return;
    }

    if (key === 'Enter') {
      if (openModal === 'clue') {
        e.preventDefault();
        if (!dom.btnCollectAllTokens.disabled) {
          collectAllTokensOnClue();
        } else {
          handleClueDoneAction();
        }
      } else if (!openModal) {
        e.preventDefault();
        var cur = getCurrentFrame();
        if (state.activeTab === 'words') {
          setActiveTab('dossier');
        } else if (state.solvedFrames[cur.id]) {
          handleNextFrameAction();
        } else {
          verifyCurrentDossier();
        }
      }
    }
  }

  function handleNextFrameAction() {
    Audio.unlock();
    var frame = getCurrentFrame();
    if (frame.index < Cases.FRAMES.length - 1) {
      Audio.playPageFlip();
      switchToFrame(frame.index + 1);
    } else {
      Audio.playPageFlip();
      openVerdictModal();
    }
  }

  /* ==================== 事件绑定 ==================== */
  function bindEvents() {
    dom.btnContinueGame.addEventListener('click', function () {
      enterGame(false);
    }, false);

    dom.btnStartGame.addEventListener('click', function () {
      Audio.unlock();
      if (hasAnyProgress()) {
        Audio.playUiClick();
        setClass(dom.titleNewGameConfirm, 'is-hidden', !dom.titleNewGameConfirm.classList.contains('is-hidden'));
        return;
      }
      enterGame(false);
    }, false);

    dom.btnConfirmNewGameYes.addEventListener('click', function () {
      dom.titleNewGameConfirm.classList.add('is-hidden');
      enterGame(true);
    }, false);

    dom.btnConfirmNewGameNo.addEventListener('click', function () {
      Audio.playUiClick();
      dom.titleNewGameConfirm.classList.add('is-hidden');
    }, false);

    dom.btnTitleGallery.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      openArchiveModal('endings');
    }, false);

    dom.btnTitleSound.addEventListener('click', function () {
      Audio.unlock();
      state.settings.sound = !state.settings.sound;
      saveState();
      syncAudioAndSettingsUI();
      if (state.settings.sound) {
        Audio.playUiClick();
      }
    }, false);

    dom.btnFrameSelector.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      openArchiveModal('frames');
    }, false);

    dom.btnOpenArchive.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      openArchiveModal('frames');
    }, false);

    dom.btnReviewArchiveInline.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      openArchiveModal('frames');
    }, false);

    dom.btnToggleSound.addEventListener('click', function () {
      Audio.unlock();
      state.settings.sound = !state.settings.sound;
      saveState();
      syncAudioAndSettingsUI();
      if (state.settings.sound) {
        Audio.playUiClick();
      }
      showToast(state.settings.sound ? '已开启剧场音效' : '已静音');
    }, false);

    dom.btnOpenSettings.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      dom.resetConfirmBar.classList.add('is-hidden');
      dom.settingsModal.classList.remove('is-hidden');
    }, false);

    dom.tabWords.addEventListener('click', function () {
      Audio.unlock();
      setActiveTab('words');
    }, false);

    dom.tabDossier.addEventListener('click', function () {
      Audio.unlock();
      setActiveTab('dossier');
    }, false);

    dom.btnQuickInspectNext.addEventListener('click', function () {
      Audio.unlock();
      var frame = getCurrentFrame();
      var nextHs = findNextUnfinishedHotspot(frame);
      if (!nextHs) {
        quickGuidedPinId = null;
        setActiveTab('dossier');
        return;
      }
      if (quickGuidedPinId === nextHs.id) {
        quickGuidedPinId = null;
        openClueModal(nextHs.id);
        return;
      }
      quickGuidedPinId = nextHs.id;
      focusedPinId = nextHs.id;
      Audio.playHint();
      syncHotspotPinStatesInPlace();
      renderWordsPanel();
      if (!isMotionReduced() && dom.paintingTransform) {
        dom.paintingTransform.style.transformOrigin = nextHs.x + '% ' + nextHs.y + '%';
        dom.paintingTransform.classList.add('is-guide-pulse');
        if (guidePulseTimer) {
          global.clearTimeout(guidePulseTimer);
        }
        guidePulseTimer = global.setTimeout(function () {
          guidePulseTimer = null;
          if (dom.paintingTransform) {
            dom.paintingTransform.classList.remove('is-guide-pulse');
          }
        }, 620);
      }
      showToast('已标亮 №' + nextHs.num + '「' + nextHs.title + '」，点光环或再按查看');
    }, false);

    dom.btnGoDossier.addEventListener('click', function () {
      Audio.unlock();
      setActiveTab('dossier');
    }, false);

    dom.btnHint.addEventListener('click', triggerDetectiveHint, false);
    dom.btnSealVerify.addEventListener('click', verifyCurrentDossier, false);
    dom.btnNextFrame.addEventListener('click', handleNextFrameAction, false);

    dom.btnRashInline.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      dom.rashConfirmModal.classList.remove('is-hidden');
    }, false);

    dom.btnCloseRash.addEventListener('click', function () {
      Audio.playUiClick();
      closeAllModals();
    }, false);
    dom.btnConfirmRashNo.addEventListener('click', function () {
      Audio.playUiClick();
      closeAllModals();
    }, false);
    dom.btnConfirmRashYes.addEventListener('click', function () {
      Audio.unlock();
      showEnding('oversight_ending');
    }, false);

    /* 物证弹窗按钮 */
    dom.btnCloseClue.addEventListener('click', function () {
      Audio.playInspectClose();
      closeClueModal();
    }, false);
    dom.btnClueDone.addEventListener('click', function () {
      handleClueDoneAction();
    }, false);
    dom.btnCollectAllTokens.addEventListener('click', collectAllTokensOnClue, false);
    dom.clueModal.addEventListener('click', function (e) {
      if (e.target === dom.clueModal) {
        Audio.playInspectClose();
        closeClueModal();
      }
    }, false);

    /* 终审与结局弹窗按钮 */
    dom.btnCloseVerdict.addEventListener('click', function () {
      Audio.playUiClick();
      closeAllModals();
    }, false);
    dom.btnRetryVerdict.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      var frame5Solved = !!state.solvedFrames[Cases.FRAMES[4].id];
      var onTitle = !dom.titleScreen.classList.contains('is-hidden');
      if (frame5Solved) {
        openVerdictModal();
      } else if (onTitle) {
        enterGame(false);
      } else {
        closeAllModals();
      }
    }, false);

    dom.btnEndingGallery.addEventListener('click', function () {
      Audio.unlock();
      Audio.playUiClick();
      openArchiveModal('endings');
    }, false);

    dom.btnEndingBackTitle.addEventListener('click', function () {
      Audio.playUiClick();
      returnToTitle();
    }, false);

    /* 档案柜子标签 */
    dom.btnCloseArchive.addEventListener('click', function () {
      Audio.playUiClick();
      closeAllModals();
    }, false);
    dom.subtabFrames.addEventListener('click', function () {
      Audio.playPageFlip();
      dom.subtabFrames.classList.add('is-active');
      dom.subtabEndings.classList.remove('is-active');
      dom.archiveFramesList.classList.remove('is-hidden');
      dom.archiveEndingsList.classList.add('is-hidden');
    }, false);

    dom.subtabEndings.addEventListener('click', function () {
      Audio.playPageFlip();
      dom.subtabEndings.classList.add('is-active');
      dom.subtabFrames.classList.remove('is-active');
      dom.archiveEndingsList.classList.remove('is-hidden');
      dom.archiveFramesList.classList.add('is-hidden');
    }, false);

    dom.archiveModal.addEventListener('click', function (e) {
      if (e.target === dom.archiveModal) {
        closeAllModals();
      }
    }, false);

    /* 设置弹窗 */
    dom.btnCloseSettings.addEventListener('click', function () {
      Audio.playUiClick();
      closeAllModals();
    }, false);
    dom.settingsModal.addEventListener('click', function (e) {
      if (e.target === dom.settingsModal) {
        closeAllModals();
      }
    }, false);

    dom.btnSettingSound.addEventListener('click', function () {
      Audio.unlock();
      state.settings.sound = !state.settings.sound;
      saveState();
      syncAudioAndSettingsUI();
      if (state.settings.sound) {
        Audio.playUiClick();
      }
    }, false);

    dom.btnSettingAmbience.addEventListener('click', function () {
      Audio.unlock();
      state.settings.ambience = !state.settings.ambience;
      saveState();
      syncAudioAndSettingsUI();
      Audio.playUiClick();
    }, false);

    dom.btnSettingMotion.addEventListener('click', function () {
      state.settings.reduceMotion = !state.settings.reduceMotion;
      saveState();
      syncAudioAndSettingsUI();
      Audio.playUiClick();
    }, false);

    dom.btnBackToTitle.addEventListener('click', function () {
      Audio.playUiClick();
      returnToTitle();
    }, false);

    dom.btnResetProgress.addEventListener('click', function () {
      Audio.playUiClick();
      dom.resetConfirmBar.classList.remove('is-hidden');
    }, false);

    dom.btnConfirmResetNo.addEventListener('click', function () {
      Audio.playUiClick();
      dom.resetConfirmBar.classList.add('is-hidden');
    }, false);

    dom.btnConfirmResetYes.addEventListener('click', function () {
      var prevSettings = {
        sound: state.settings.sound,
        ambience: state.settings.ambience,
        reduceMotion: state.settings.reduceMotion
      };
      state = createDefaultState();
      state.settings = prevSettings;
      clearStoredState();
      saveState();
      returnToTitle();
      showToast('已重置全部白桦庄园案卷存档');
    }, false);

    global.addEventListener('keydown', onKeyDown, false);
    global.addEventListener('resize', syncCanvasSizes, false);
    global.addEventListener('orientationchange', function () {
      global.setTimeout(syncCanvasSizes, 80);
    }, false);
    if (document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          stopAnimationLoop();
        } else {
          startAnimationLoop();
        }
      }, false);
    }
    global.addEventListener('pagehide', stopAnimationLoop, false);
    global.addEventListener('pageshow', startAnimationLoop, false);
    global.addEventListener('blur', function () {
      windowBlurred = true;
      stopAnimationLoop();
    }, false);
    global.addEventListener('focus', function () {
      windowBlurred = false;
      startAnimationLoop();
    }, false);
  }

  /* ==================== 启动初始化 ==================== */
  function cacheDom() {
    var ids = [
      'appShell',
      'titleScreen', 'titleSnowCanvas', 'btnContinueGame', 'btnStartGame',
      'titleNewGameConfirm', 'btnConfirmNewGameYes', 'btnConfirmNewGameNo',
      'btnTitleGallery', 'titleEndingCount', 'btnTitleSound',
      'gameScreen', 'btnFrameSelector', 'hudRoman', 'hudYear', 'hudClueProgress',
      'btnOpenArchive', 'btnToggleSound', 'btnOpenSettings',
      'plaqueTitle', 'plaqueStreak', 'plaqueStatus', 'frameDots',
      'paintingFrameOuter', 'paintingStage', 'paintingTransform',
      'sceneImage', 'snowCanvas', 'hotspotLayer', 'stageCurtain', 'fxCanvas',
      'solvedStampRibbon', 'solvedStampText',
      'ledgerCard', 'waxStampOverlay',
      'tabWords', 'tabWordsCount', 'tabDossier', 'tabDossierCount',
      'ledgerBody', 'panelWords', 'frameBrief', 'wordBankGroups',
      'panelDossier', 'dossierTitle', 'btnReviewArchiveInline',
      'dossierSentence', 'feedbackBanner', 'solvedTeaserCard', 'trayDivider', 'trayDividerLabel', 'dossierTray',
      'footerWords', 'btnQuickInspectNext', 'btnGoDossier',
      'footerDossier', 'btnHint', 'btnRashInline', 'btnSealVerify', 'btnNextFrame',
      'clueModal', 'clueIndexBadge', 'clueTitle', 'btnCloseClue',
      'clueLoupe', 'clueLoupeImg', 'clueLoupeCrosshair', 'clueSummary', 'clueTokensList', 'btnCollectAllTokens', 'btnClueDone',
      'verdictModal', 'btnCloseVerdict', 'verdictChoices',
      'endingModal', 'endingSeal', 'endingBadge', 'endingTitle', 'endingText',
      'endingProgressText', 'endingMeritText', 'btnRetryVerdict', 'btnEndingGallery', 'btnEndingBackTitle',
      'archiveModal', 'btnCloseArchive', 'subtabFrames', 'subtabEndings',
      'archiveFramesList', 'archiveEndingsList',
      'settingsModal', 'btnCloseSettings', 'btnSettingSound', 'btnSettingAmbience',
      'btnSettingMotion', 'btnBackToTitle', 'btnResetProgress',
      'resetConfirmBar', 'btnConfirmResetYes', 'btnConfirmResetNo',
      'rashConfirmModal', 'btnCloseRash', 'btnConfirmRashYes', 'btnConfirmRashNo',
      'flyLayer', 'toastBar'
    ];
    var i;
    for (i = 0; i < ids.length; i++) {
      dom[ids[i]] = byId(ids[i]);
    }
  }

  function init() {
    cacheDom();
    state = loadState();
    syncAudioAndSettingsUI();
    bindEvents();
    renderTitleScreen();
    syncCanvasSizes();
    startAnimationLoop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, false);
  } else {
    init();
  }
}(window));

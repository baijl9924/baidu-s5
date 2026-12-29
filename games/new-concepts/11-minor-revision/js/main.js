/* Main controller for 《稍微改一下》 (v2 Pure WebGL 3D CSG Slicer & Snappy Feel):
 * - Snappy lateral physics with counter-steer, 3D inertial roll tilt, and slide friction sound
 * - True 3D arbitrary-plane convex polyhedron slicing (with 90° Side-Stand rotation awareness!)
 * - 65ms impact hitstop, dynamic FOV punch, directional camera recoil, and bouncing 3D sliced chunks
 * - Zero-GC pools + safe storage degradation + strict S5 background pause lifecycle
 */
(function (global) {
  'use strict';

  var MR = (global.MinorRev = global.MinorRev || {});
  var STORE_KEY = 'mr_thesis_records_v1';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function createSafeStorage() {
    var mem = new Map();
    var nativeStore = null;
    try {
      var probe = '__mr_s5_probe__';
      global.localStorage.setItem(probe, '1');
      global.localStorage.removeItem(probe);
      nativeStore = global.localStorage;
    } catch (_) {
      nativeStore = null;
    }

    function readRaw(key) {
      if (nativeStore) {
        try {
          var v = nativeStore.getItem(key);
          if (v !== null && v !== undefined) return v;
        } catch (_) {}
      }
      return mem.has(key) ? mem.get(key) : null;
    }

    function writeRaw(key, val) {
      var s = String(val);
      mem.set(key, s);
      if (!nativeStore) return false;
      try {
        nativeStore.setItem(key, s);
        return true;
      } catch (_) {
        return false;
      }
    }

    function defaultModeRec() {
      return { bestCm: 0, bestPct: 0, clears: 0, runs: 0, segAttacks: [0,0,0,0,0,0], segHits: [0,0,0,0,0,0] };
    }

    return {
      load: function () {
        var base = { muted: false, modes: { normal: defaultModeRec(), iaido: defaultModeRec(), triple: defaultModeRec() } };
        var raw = readRaw(STORE_KEY);
        if (!raw) return base;
        try {
          var parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object') return base;
          base.muted = !!parsed.muted;
          if (parsed.modes) {
            var keys = ['normal', 'iaido', 'triple'];
            for (var i = 0; i < keys.length; i++) {
              var k = keys[i], src = parsed.modes[k];
              if (src && typeof src === 'object') {
                base.modes[k].bestCm = Math.max(0, Number(src.bestCm) || 0);
                base.modes[k].bestPct = Math.max(0, Math.min(100, Number(src.bestPct) || 0));
                base.modes[k].clears = Math.max(0, Math.floor(Number(src.clears) || 0));
                base.modes[k].runs = Math.max(0, Math.floor(Number(src.runs) || 0));
                if (Array.isArray(src.segAttacks) && src.segAttacks.length === 6) {
                  base.modes[k].segAttacks = src.segAttacks.map(function (n) { return Math.max(0, Math.floor(Number(n) || 0)); });
                }
                if (Array.isArray(src.segHits) && src.segHits.length === 6) {
                  base.modes[k].segHits = src.segHits.map(function (n) { return Math.max(0, Math.floor(Number(n) || 0)); });
                }
              }
            }
          }
        } catch (_) {}
        return base;
      },
      save: function (data) {
        try { return writeRaw(STORE_KEY, JSON.stringify(data)); } catch (_) { return false; }
      }
    };
  }

  function boot() {
    var M = MR.mesh3d;
    var storage = createSafeStorage();
    var records = storage.load();
    MR.audio.applyMute(records.muted);

    // DOM elements
    var stageEl = document.getElementById('stage');
    var canvas = document.getElementById('game-canvas');
    var impactFlashEl = document.getElementById('impact-flash');
    var floatLayerEl = document.getElementById('float-layer');

    var hudTop = document.getElementById('hud-top');
    var hudBottom = document.getElementById('hud-bottom');
    var hudPct = document.getElementById('hud-pct');
    var hudPctFill = document.getElementById('hud-pct-fill');
    var hudModeTag = document.getElementById('hud-mode-tag');
    var hudCm = document.getElementById('hud-cm');
    var hudTrackFill = document.getElementById('hud-track-fill');
    var stageBanner = document.getElementById('stage-banner');
    var controlTip = document.getElementById('control-tip');

    var btnFold = document.getElementById('btn-fold');
    var foldCdText = document.getElementById('fold-cd-text');
    var btnMute = document.getElementById('btn-mute');
    var btnTitleMute = document.getElementById('btn-title-mute');
    var btnPause = document.getElementById('btn-pause');

    var overlayTitle = document.getElementById('overlay-title');
    var overlayPause = document.getElementById('overlay-pause');
    var overlayRecords = document.getElementById('overlay-records');
    var overlayResult = document.getElementById('overlay-result');
    var winStampBadge = document.getElementById('win-stamp-badge');

    var modeTabs = document.querySelectorAll('.mode-tab');
    var modeTagline = document.getElementById('mode-tagline');
    var titleBest = document.getElementById('title-best');
    var btnStart = document.getElementById('btn-start');
    var btnRecords = document.getElementById('btn-records');

    var pauseDesc = document.getElementById('pause-desc');
    var btnResume = document.getElementById('btn-resume');
    var btnPauseRestart = document.getElementById('btn-pause-restart');
    var btnPauseHome = document.getElementById('btn-pause-home');

    var recordsModeKicker = document.getElementById('records-mode-kicker');
    var recordsList = document.getElementById('records-list');
    var btnRecordsClose = document.getElementById('btn-records-close');

    var resKicker = document.getElementById('res-kicker');
    var resHeadline = document.getElementById('res-headline');
    var resBigNum = document.getElementById('res-big-num');
    var resBigUnit = document.getElementById('res-big-unit');
    var resSubline = document.getElementById('res-subline');
    var resDetail = document.getElementById('res-detail');
    var resBest = document.getElementById('res-best');
    var btnRetry = document.getElementById('btn-retry');
    var btnResPractice = document.getElementById('btn-res-practice');
    var btnResHome = document.getElementById('btn-res-home');

    var initRect = stageEl.getBoundingClientRect();
    var stageW = initRect.width || global.innerWidth || 390;
    var stageH = initRect.height || global.innerHeight || 844;
    var renderer = MR.createGLRenderer(canvas, stageW, stageH);

    // Pre-allocated zero-GC 3D chunk, particle & floating DOM stamp pools
    var scrapPool = [];
    for (var s = 0; s < 12; s++) {
      scrapPool.push({ active: false, packed: null, x:0, y:0, z:0, vx:0, vy:0, vz:0, rx:0, ry:0, rz:0, vrx:0, vry:0, vrz:0, halfH:0.04, life:0 });
    }
    var particlePool = [];
    for (var p = 0; p < 72; p++) {
      particlePool.push({ active: false, x:0, y:0, z:0, vx:0, vy:0, vz:0, rot:0, vRot:0, size:0.018, col:[0.96,0.92,0.85], isStrip:false, isEmissive:false, life:0, maxLife:0.5 });
    }
    var floatPool = [];
    for (var f = 0; f < 6; f++) {
      var el = document.createElement('div');
      el.className = 'float-tag';
      floatLayerEl.appendChild(el);
      floatPool.push({ active: false, el: el, x:0, y:0, z:0, vy:0.35, life:0, maxLife:1.0 });
    }
    var projScratch = { x: 0, y: 0 };

    var initMesh = M.createThesisBlockMesh();
    var state = {
      screen: 'TITLE',
      selectedMode: 'normal',
      isPractice: false,
      practiceStartCm: 0,
      director: MR.director.createDirector('normal', 0),
      paperMesh: initMesh,
      paperBounds: M.meshBoundsAndCentroid(initMesh),
      paperX: 0,
      paperTargetX: null,
      paperVx: 0,
      paperRoll: 0,
      remainingPct: 100.0,
      lostSections: [],
      grazeCount: 0,
      sliceCount: 0,
      foldTimer: 0,
      foldCooldown: 0,
      foldAmount: 0,
      cutFlash: 0,
      hitstopT: 0,
      slowmoT: 0,
      shakeT: 0,
      shakeMag: 0,
      fovKick: 0,
      camRoll: 0,
      flashAlpha: 0,
      bannerTimer: 0,
      tipTimer: 0,
      didWin: false,
      winStampText: '准予答辩',
      resultAnimT: 0,
      time: 0,
      scraps: scrapPool,
      particles: particlePool,
      lastVP: null
    };
    renderer.uploadThesisMesh(state.paperMesh);

    var lastPctStr = '', lastCmStr = '', lastTrackStr = '', lastFoldState = '', lastFoldSub = '';

    var keys = { left: false, right: false };
    var activePointerId = null;
    var pointerDownY = 0, pointerLastX = 0, pointerDownT = 0, pointerMovedPx = 0;

    var rafId = 0, lastFrameTs = 0, isBackgrounded = false, recordsReturnTo = 'TITLE';

    function handleResize() {
      var rect = stageEl.getBoundingClientRect();
      stageW = rect.width || global.innerWidth || 390;
      stageH = rect.height || global.innerHeight || 844;
      renderer.resize(stageW, stageH);
    }
    handleResize();
    global.addEventListener('resize', handleResize);
    global.addEventListener('orientationchange', handleResize);
    if (typeof global.ResizeObserver === 'function') {
      new global.ResizeObserver(handleResize).observe(stageEl);
    }

    function syncMuteUI() {
      var m = MR.audio.isMuted();
      var txt = m ? '静' : '声';
      btnMute.textContent = txt;
      btnTitleMute.textContent = txt;
      btnMute.classList.toggle('is-muted', m);
      btnTitleMute.classList.toggle('is-muted', m);
    }
    syncMuteUI();

    function toggleMute() {
      MR.audio.unlock();
      var next = !MR.audio.isMuted();
      MR.audio.applyMute(next);
      records.muted = next;
      storage.save(records);
      syncMuteUI();
    }

    function formatBestForMode(modeId) {
      var rec = records.modes[modeId];
      if (!rec || rec.runs === 0) return '最佳：尚未提交';
      if (rec.bestPct > 0) return '最佳：通关 ' + rec.bestPct.toFixed(1) + '%';
      return '最佳：推进 ' + Math.round(rec.bestCm) + ' cm';
    }

    function selectMode(modeId) {
      var m = MR.director.MODES[modeId] || MR.director.MODES.normal;
      state.selectedMode = m.id;
      modeTagline.textContent = m.tagline;
      titleBest.textContent = formatBestForMode(m.id);
      for (var i = 0; i < modeTabs.length; i++) {
        var active = modeTabs[i].getAttribute('data-mode') === m.id;
        modeTabs[i].classList.toggle('is-active', active);
        modeTabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      }
      if (state.screen === 'TITLE') {
        state.director = MR.director.createDirector(m.id, 0);
        resetPaperBlock();
      }
    }
    selectMode('normal');

    function resetPaperBlock() {
      state.paperMesh = M.createThesisBlockMesh();
      state.paperBounds = M.meshBoundsAndCentroid(state.paperMesh);
      state.paperX = 0;
      state.paperTargetX = null;
      state.paperVx = 0;
      state.paperRoll = 0;
      renderer.uploadThesisMesh(state.paperMesh);
    }

    function clearPools() {
      for (var i = 0; i < scrapPool.length; i++) scrapPool[i].active = false;
      for (var j = 0; j < particlePool.length; j++) particlePool[j].active = false;
      for (var k = 0; k < floatPool.length; k++) {
        floatPool[k].active = false;
        floatPool[k].el.style.display = 'none';
      }
    }

    function clearInputs() {
      keys.left = false;
      keys.right = false;
      activePointerId = null;
      state.paperTargetX = null;
    }

    function setScreen(next) {
      state.screen = next;
      overlayTitle.classList.toggle('is-hidden', next !== 'TITLE');
      overlayPause.classList.toggle('is-hidden', next !== 'PAUSED');
      overlayResult.classList.toggle('is-hidden', next !== 'RESULT');
      hudTop.classList.toggle('is-hidden', next === 'TITLE' || next === 'RESULT');
      hudBottom.classList.toggle('is-hidden', next !== 'PLAYING');
      if (next !== 'PLAYING') {
        stageBanner.classList.add('is-hidden');
        clearInputs();
        MR.audio.updateSlideFriction(0, false);
      }
      if (next !== 'RESULT') {
        winStampBadge.classList.add('is-hidden');
      }
      if (next === 'TITLE') {
        titleBest.textContent = formatBestForMode(state.selectedMode);
      }
    }

    function showBanner(text, isDanger, dur) {
      stageBanner.textContent = text;
      stageBanner.classList.toggle('is-danger', !!isDanger);
      stageBanner.classList.remove('is-hidden');
      state.bannerTimer = dur || 2.0;
    }

    function startRun(startCm, isPractice) {
      MR.audio.unlock();
      MR.audio.resetPulse();
      overlayRecords.classList.add('is-hidden');
      clearPools();
      clearInputs();
      resetPaperBlock();

      state.isPractice = !!isPractice;
      state.practiceStartCm = startCm || 0;
      state.director = MR.director.createDirector(state.selectedMode, state.practiceStartCm);
      state.remainingPct = 100.0;
      state.lostSections = [];
      state.grazeCount = 0;
      state.sliceCount = 0;
      state.foldTimer = 0;
      state.foldCooldown = 0;
      state.foldAmount = 0;
      state.cutFlash = 0;
      state.hitstopT = 0;
      state.slowmoT = 0;
      state.shakeT = 0;
      state.fovKick = 0;
      state.camRoll = 0;
      state.flashAlpha = 0;
      impactFlashEl.style.opacity = '0';
      state.didWin = false;
      state.resultAnimT = 0;
      state.tipTimer = 4.2;

      hudModeTag.textContent = state.isPractice ? '特训距台' : '距答辩台';
      controlTip.classList.remove('is-hidden');
      lastPctStr = ''; lastCmStr = ''; lastTrackStr = ''; lastFoldState = ''; lastFoldSub = '';
      setScreen('PLAYING');
      syncHud(true);
    }

    function triggerSideStand() {
      if (state.screen !== 'PLAYING') return;
      if (state.foldCooldown > 0 || state.foldTimer > 0) return;
      state.foldTimer = 0.30;
      state.foldCooldown = 1.25;
      state.fovKick = Math.max(state.fovKick, 1.4);
      MR.audio.playFoldSnap();
      spawnFloatTag('侧立闪避!', state.paperX, 0.22, 0, true);
    }

    function spawnShearedChunk3D(chunkFaces, pushX, pushY, pushZ) {
      var b = M.meshBoundsAndCentroid(chunkFaces);
      // Center chunk vertices around its own centroid for clean 3D tumbling physics!
      var centered = [];
      for (var i = 0; i < chunkFaces.length; i++) {
        var f = chunkFaces[i];
        var nv = [];
        for (var j = 0; j < f.verts.length; j++) {
          var v = f.verts[j];
          nv.push([v[0] - b.cx, v[1] - b.cy, v[2] - b.cz, v[3], v[4]]);
        }
        centered.push({ n: f.n, mat: f.mat, verts: nv });
      }
      var packed = M.packConvexMesh(centered);

      var slot = null;
      for (var s = 0; s < scrapPool.length; s++) {
        if (!scrapPool[s].active) { slot = scrapPool[s]; break; }
      }
      if (!slot) slot = scrapPool[0];

      slot.active = true;
      slot.packed = packed;
      slot.x = state.paperX + b.cx;
      slot.y = Math.max(0.04, b.cy + state.foldAmount * 0.05);
      slot.z = b.cz;
      slot.vx = pushX * (0.95 + Math.random() * 0.55) + state.paperVx * 0.35;
      slot.vy = 1.05 + Math.max(0, pushY) * 0.45 + Math.random() * 0.45;
      slot.vz = pushZ * 0.4 + 0.35 + Math.random() * 0.3;
      slot.rx = 0; slot.ry = 0; slot.rz = state.paperRoll - state.foldAmount * 1.18;
      slot.vrx = (Math.random() - 0.5) * 7.5;
      slot.vry = (Math.random() - 0.5) * 6.5;
      slot.vrz = -(pushX >= 0 ? 1 : -1) * (5.5 + Math.random() * 5.0);
      slot.halfH = Math.max(0.025, Math.min(b.spanX, b.spanY) * 0.42);
      slot.life = 1.65;
    }

    function spawnBurst3D(wx, wy, wz, count, col, isStrip, isEmissive) {
      var n = 0;
      for (var i = 0; i < particlePool.length && n < count; i++) {
        var pt = particlePool[i];
        if (pt.active) continue;
        pt.active = true;
        pt.x = wx + (Math.random() - 0.5) * 0.09;
        pt.y = wy + Math.random() * 0.06;
        pt.z = wz + (Math.random() - 0.5) * 0.09;
        pt.vx = (Math.random() - 0.5) * 2.1;
        pt.vy = 0.85 + Math.random() * 1.35;
        pt.vz = (Math.random() - 0.3) * 1.2;
        pt.rot = Math.random() * 6.28;
        pt.vRot = (Math.random() - 0.5) * 12;
        pt.size = isStrip ? (0.016 + Math.random() * 0.018) : (0.011 + Math.random() * 0.012);
        pt.col = col;
        pt.isStrip = !!isStrip;
        pt.isEmissive = !!isEmissive;
        pt.maxLife = 0.45 + Math.random() * 0.40;
        pt.life = pt.maxLife;
        n++;
      }
    }

    function spawnFloatTag(text, wx, wy, wz, isGraze) {
      var slot = null;
      for (var i = 0; i < floatPool.length; i++) {
        if (!floatPool[i].active) { slot = floatPool[i]; break; }
      }
      if (!slot) slot = floatPool[0];
      slot.active = true;
      slot.x = wx;
      slot.y = wy;
      slot.z = wz;
      slot.vy = 0.32;
      slot.life = 1.05;
      slot.maxLife = 1.05;
      slot.el.textContent = text;
      slot.el.classList.toggle('is-graze', !!isGraze);
      slot.el.style.display = 'block';
    }

    function recordLostSection(name) {
      if (state.lostSections.indexOf(name) === -1) state.lostSections.push(name);
    }

    /**
     * Evaluates a 3D world slash plane against the rotated 3D bound thesis mesh!
     */
    function applyWorldPlaneCut3D(sl, lx, nx, ny, nz, forceKeepSide) {
      var totalRoll = state.paperRoll - state.foldAmount * 1.18;
      var liftY = state.foldAmount * 0.068 + Math.abs(state.paperRoll) * 0.035;
      var cosR = Math.cos(-totalRoll);
      var sinR = Math.sin(-totalRoll);

      // Transform world point P0=(lx, 0.06, 0) & normal N=(nx, ny, nz) into block-local space!
      var dx = lx - state.paperX;
      var dy = 0.06 - liftY;
      var localPx = dx * cosR - dy * sinR;
      var localPy = dx * sinR + dy * cosR;
      var localPz = 0;

      var localNx = nx * cosR - ny * sinR;
      var localNy = nx * sinR + ny * cosR;
      var localNz = nz;

      var res = M.splitConvexMesh3D(state.paperMesh, localPx, localPy, localPz, localNx, localNy, localNz);

      if (!res.hit) {
        if (!forceKeepSide && res.minDist < 0.048 && res.minDist > 0.001) {
          state.grazeCount++;
          state.slowmoT = 0.085;
          state.fovKick = Math.max(state.fovKick, 1.5);
          MR.audio.playGraze();
          spawnBurst3D(state.paperX, 0.08, 0, 10, [1.0, 0.96, 0.88], true, true);
          spawnFloatTag('险避!', state.paperX, 0.24, 0, true);
        }
        return false;
      }

      var keepPos = true;
      if (forceKeepSide === 1) keepPos = true;
      else if (forceKeepSide === -1) keepPos = false;
      else {
        if (Math.abs(res.posVol - res.negVol) < 0.00004) {
          keepPos = (state.paperVx * nx) >= 0;
        } else {
          keepPos = res.posVol >= res.negVol;
        }
      }

      var keptMesh = keepPos ? res.posMesh : res.negMesh;
      var chunkMesh = keepPos ? res.negMesh : res.posMesh;
      var keptVol = keepPos ? res.posVol : res.negVol;
      var chunkVol = keepPos ? res.negVol : res.posVol;
      var lostPct = Math.round((chunkVol / M.INITIAL_VOL) * 100);

      state.paperMesh = keptMesh;
      state.paperBounds = M.meshBoundsAndCentroid(keptMesh);
      renderer.uploadThesisMesh(keptMesh);

      state.remainingPct = clamp((keptVol / M.INITIAL_VOL) * 100, 0, 100);
      state.sliceCount++;
      state.cutFlash = 1.0;
      state.hitstopT = 0.065; // Crisp 65ms impact freeze!
      state.shakeT = 0.24;
      state.shakeMag = 0.036;
      state.fovKick = 3.2;
      state.camRoll = (keepPos ? -1 : 1) * 0.035;
      state.flashAlpha = 0.42;

      if (!sl.countedHit) {
        sl.countedHit = true;
        state.director.segHitCounts[sl.segIndex]++;
      }

      var pushSign = keepPos ? -1 : 1;
      spawnShearedChunk3D(chunkMesh, nx * pushSign, Math.abs(ny) + 0.35, nz * pushSign);

      // Spray 3D fluttering paper strips + glowing crimson ink sparks right from cut seam!
      var cxW = state.paperX + res.cutCenter[0];
      var cyW = Math.max(0.05, res.cutCenter[1] + liftY);
      var czW = res.cutCenter[2];
      spawnBurst3D(cxW, cyW, czW, 18, [0.97, 0.94, 0.87], true, false);
      spawnBurst3D(cxW, cyW, czW, 12, [1.0, 0.22, 0.16], false, true);

      var secName = M.detectSection3D(chunkMesh);
      recordLostSection(secName);
      if (lostPct >= 2) {
        spawnFloatTag('删：' + secName + ' -' + lostPct + '%', cxW + nx * pushSign * 0.14, 0.26, czW, false);
      }

      MR.audio.playPaperSlice(0.75 + (lostPct / 100) * 0.85);

      var b = state.paperBounds;
      if (state.remainingPct < 2.2 || (b.spanX < 0.022 && b.spanZ < 0.028)) {
        state.remainingPct = 0;
        state.paperMesh = [];
        renderer.uploadThesisMesh([]);
        finishRun(false);
      }
      return true;
    }

    function handleSlashStrike(sl) {
      if (state.screen !== 'PLAYING') return;

      if (sl.kind === 'grid') {
        var safeL = sl.safeCenterX - sl.safeHalfW;
        var safeR = sl.safeCenterX + sl.safeHalfW;
        var foldScaleX = 1 - state.foldAmount * 0.45;
        var b = state.paperBounds;
        var worldMinX = state.paperX + b.minX * foldScaleX;
        var worldMaxX = state.paperX + b.maxX * foldScaleX;

        if (worldMaxX <= safeL + 0.015 || worldMinX >= safeR - 0.015) {
          spawnShearedChunk3D(state.paperMesh, worldMinX < safeL ? -1.2 : 1.2, 0.6, 0.2);
          spawnBurst3D(state.paperX, 0.08, 0, 26, [1.0, 0.22, 0.16], true, true);
          MR.audio.playPaperSlice(1.3);
          state.director.segHitCounts[sl.segIndex]++;
          recordLostSection('全文查重标红');
          state.remainingPct = 0;
          state.paperMesh = [];
          renderer.uploadThesisMesh([]);
          finishRun(false);
          return;
        }
        if (worldMinX < safeL) applyWorldPlaneCut3D(sl, safeL, 1, 0, 0, 1);
        if (state.screen === 'PLAYING' && worldMaxX > safeR) applyWorldPlaneCut3D(sl, safeR, 1, 0, 0, -1);
        return;
      }

      applyWorldPlaneCut3D(sl, sl.lx, sl.nx, sl.ny, sl.nz, 0);
    }

    function finishRun(didWin) {
      state.didWin = didWin;
      state.resultAnimT = 0;
      clearPools();
      MR.audio.updateSlideFriction(0, false);

      if (didWin) {
        state.director.bossPose = 'stunned';
        MR.audio.playStampWin();
      } else {
        MR.audio.playShredderLose();
      }

      var rec = records.modes[state.selectedMode];
      var isNewBest = false;
      if (!state.isPractice && rec) {
        rec.runs++;
        for (var i = 0; i < 6; i++) {
          rec.segAttacks[i] += state.director.segAttackCounts[i];
          rec.segHits[i] += state.director.segHitCounts[i];
        }
        if (didWin) {
          rec.clears++;
          rec.bestCm = M.TOTAL_CM;
          if (state.remainingPct > rec.bestPct) {
            rec.bestPct = Math.round(state.remainingPct * 10) / 10;
            isNewBest = true;
          }
        } else if (state.director.progressCm > rec.bestCm && rec.bestPct === 0) {
          rec.bestCm = Math.round(state.director.progressCm);
          isNewBest = true;
        }
        storage.save(records);
      }

      var modeName = MR.director.MODES[state.selectedMode].name;
      resKicker.textContent = modeName + (state.isPractice ? ' · 分段特训' : ' · 答辩评审意见');

      if (didWin) {
        var pct = state.remainingPct;
        var stamp = '小修通过';
        var headline = '小修通过，准予答辩。';
        if (pct >= 99.9) {
          stamp = '一字未改';
          headline = '一字未改！导师缓缓摘下了眼镜。';
        } else if (pct < 20) {
          stamp = '只剩标题';
          headline = '只剩一条纸屑，但你拍在了答辩台上！';
        } else if (pct < 60) {
          stamp = '勉强过关';
          headline = '面目全非，但好歹过了盲审。';
        }
        state.winStampText = stamp;
        winStampBadge.textContent = stamp;
        winStampBadge.classList.toggle('is-gold', pct >= 99.9);
        winStampBadge.classList.remove('is-hidden');

        resHeadline.textContent = headline;
        resBigNum.textContent = pct.toFixed(1);
        resBigUnit.textContent = '%';
        resSubline.textContent = '成功冲抵 300 cm 答辩台 · 险避 ' + state.grazeCount + ' 次';
        resSubline.classList.add('is-win');
        resDetail.textContent = state.lostSections.length > 0
          ? '惨遭删减：' + state.lostSections.slice(0, 4).join('、')
          : '全部章节完好无损（含致谢与创新点）！';
      } else {
        winStampBadge.classList.add('is-hidden');
        var reached = Math.round(state.director.progressCm);
        var shortCm = Math.max(1, M.TOTAL_CM - reached);
        resHeadline.textContent = '您的论文已成功优化为 0 字。';
        resBigNum.textContent = String(reached);
        resBigUnit.textContent = 'cm';
        resSubline.textContent = '距离答辩定稿还差 ' + shortCm + ' cm';
        resSubline.classList.remove('is-win');
        resDetail.textContent = state.lostSections.length > 0
          ? '生前被删：' + state.lostSections.slice(0, 4).join('、')
          : '版本记录：终稿 → 终稿_v2 → 终稿_绝对不改了';
      }

      if (state.isPractice) resBest.textContent = '特训局不计入正式纪录';
      else if (isNewBest) resBest.textContent = '新纪录！' + formatBestForMode(state.selectedMode);
      else resBest.textContent = formatBestForMode(state.selectedMode);

      setScreen('RESULT');
    }

    function openRecordsModal(returnScreen) {
      recordsReturnTo = returnScreen || state.screen;
      var mode = MR.director.MODES[state.selectedMode];
      var rec = records.modes[state.selectedMode];
      recordsModeKicker.textContent = mode.name + '（' + mode.diff + '）· 分段受刀统计';

      recordsList.innerHTML = '';
      var secs = MR.director.SECTIONS;
      for (var i = 0; i < secs.length; i++) {
        var sec = secs[i];
        var atk = rec ? rec.segAttacks[i] : 0;
        var hit = rec ? rec.segHits[i] : 0;
        var statText = atk > 0
          ? ('累计遭遇 ' + atk + ' 刀 · 被削 ' + hit + ' 次（躲避率 ' + Math.round((1 - Math.min(1, hit / atk)) * 100) + '%）')
          : '暂无实战数据';

        var row = document.createElement('div');
        row.className = 'seg-row';
        var info = document.createElement('div');
        info.className = 'seg-info';
        var tDiv = document.createElement('div');
        tDiv.className = 'seg-range';
        tDiv.textContent = sec.startCm + '–' + sec.endCm + ' cm · ' + sec.name;
        var sDiv = document.createElement('div');
        sDiv.className = 'seg-stat';
        sDiv.textContent = statText;
        info.appendChild(tDiv);
        info.appendChild(sDiv);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'seg-practice-btn';
        btn.textContent = '空降练招';
        btn.setAttribute('data-start-cm', String(sec.startCm));
        btn.addEventListener('click', (function (cm) {
          return function () { startRun(cm, true); };
        })(sec.startCm));

        row.appendChild(info);
        row.appendChild(btn);
        recordsList.appendChild(row);
      }
      overlayRecords.classList.remove('is-hidden');
    }

    function closeRecordsModal() {
      overlayRecords.classList.add('is-hidden');
      if (recordsReturnTo === 'TITLE') setScreen('TITLE');
    }

    function syncHud(force) {
      if (!force && state.screen !== 'PLAYING') return;
      var pctStr = state.remainingPct.toFixed(1);
      if (pctStr !== lastPctStr) {
        lastPctStr = pctStr;
        hudPct.textContent = pctStr;
        hudPctFill.style.width = clamp(state.remainingPct, 0, 100).toFixed(1) + '%';
        hudPctFill.style.backgroundColor = state.remainingPct < 25 ? '#ff453a' : '#f4efe2';
      }

      var remCm = Math.max(0, Math.ceil(M.TOTAL_CM - state.director.progressCm));
      var cmStr = String(remCm);
      if (cmStr !== lastCmStr) {
        lastCmStr = cmStr;
        hudCm.textContent = cmStr;
      }

      var trackPct = clamp((state.director.progressCm / M.TOTAL_CM) * 100, 0, 100).toFixed(1) + '%';
      if (trackPct !== lastTrackStr) {
        lastTrackStr = trackPct;
        hudTrackFill.style.width = trackPct;
      }

      var fState = state.foldTimer > 0 ? 'active' : (state.foldCooldown > 0 ? 'cooling' : 'ready');
      var fSub = state.foldTimer > 0 ? '侧立中' : (state.foldCooldown > 0 ? state.foldCooldown.toFixed(1) + 's' : '就绪');
      if (fState !== lastFoldState) {
        lastFoldState = fState;
        btnFold.classList.toggle('is-active', fState === 'active');
        btnFold.classList.toggle('is-cooling', fState === 'cooling');
      }
      if (fSub !== lastFoldSub) {
        lastFoldSub = fSub;
        foldCdText.textContent = fSub;
      }
    }

    function updateSimulation(rawDt) {
      state.time += rawDt;

      // Decay screen flash smoothly even during hitstop
      if (state.flashAlpha > 0.005) {
        state.flashAlpha = Math.max(0, state.flashAlpha - rawDt * 2.8);
        impactFlashEl.style.opacity = state.flashAlpha.toFixed(3);
      }

      if (state.screen === 'RESULT') {
        state.resultAnimT += rawDt;
        return;
      }

      if (state.screen !== 'PLAYING') {
        if (state.screen === 'TITLE') {
          state.paperX = Math.sin(state.time * 0.75) * 0.05;
          state.paperRoll = -Math.cos(state.time * 0.75) * 0.03;
        }
        return;
      }

      // Crisp 65ms impact hitstop!
      if (state.hitstopT > 0) {
        state.hitstopT -= rawDt;
        return;
      }

      // Brief micro-slowmo shimmer on razor-thin Graze dodge!
      var dt = rawDt;
      if (state.slowmoT > 0) {
        state.slowmoT = Math.max(0, state.slowmoT - rawDt);
        dt = rawDt * 0.78;
      }

      // Snappy lateral controls: pointer target tracking OR snappy counter-steer keyboard!
      var prevX = state.paperX;
      var moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (state.paperTargetX !== null && activePointerId !== null) {
        var diff = state.paperTargetX - state.paperX;
        var alpha = 1 - Math.exp(-32 * dt); // ultra-tight zero-mush follow!
        state.paperX += diff * alpha;
        state.paperVx = (state.paperX - prevX) / Math.max(0.004, dt);
      } else {
        if (moveDir !== 0) {
          // Instant crisp counter-steer boost when reversing direction!
          var reversing = (moveDir * state.paperVx) < -0.05;
          state.paperVx += moveDir * (reversing ? 56.0 : 28.0) * dt;
        } else {
          state.paperVx *= Math.pow(0.00012, dt);
        }
        state.paperVx = clamp(state.paperVx, -2.25, 2.25);
        state.paperX += state.paperVx * dt;
      }

      // Dynamic bounds clamp using real surviving 3D polyhedron footprint!
      var foldScaleX = 1 - state.foldAmount * 0.45;
      var b = state.paperBounds;
      var maxTable = M.TABLE_HALF_W - 0.015;
      var minX = -maxTable - b.minX * foldScaleX;
      var maxX =  maxTable - b.maxX * foldScaleX;
      if (minX > maxX) state.paperX = 0;
      else state.paperX = clamp(state.paperX, minX, maxX);
      if (state.paperTargetX !== null) state.paperTargetX = clamp(state.paperTargetX, minX, maxX);

      // Smooth tactile 3D inertial roll tilt + continuous wood-paper friction audio!
      var targetRoll = clamp(-state.paperVx * 0.13, -0.26, 0.26);
      state.paperRoll += (targetRoll - state.paperRoll) * Math.min(1, dt * 18);
      MR.audio.updateSlideFriction(Math.abs(state.paperVx) / 2.0, true);

      // 90° Side-Edge Stand spring
      if (state.foldTimer > 0) {
        state.foldTimer = Math.max(0, state.foldTimer - dt);
        state.foldAmount = Math.min(1, state.foldAmount + dt * 18);
      } else {
        state.foldAmount = Math.max(0, state.foldAmount - dt * 11);
      }
      if (state.foldCooldown > 0) state.foldCooldown = Math.max(0, state.foldCooldown - dt);

      // Camera recoil & FOV spring decay
      if (state.cutFlash > 0) state.cutFlash = Math.max(0, state.cutFlash - dt * 3.8);
      if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);
      state.fovKick *= Math.pow(0.004, dt);
      state.camRoll *= Math.pow(0.005, dt);

      if (state.bannerTimer > 0) {
        state.bannerTimer -= dt;
        if (state.bannerTimer <= 0) stageBanner.classList.add('is-hidden');
      }
      if (state.tipTimer > 0) {
        state.tipTimer -= dt;
        if (state.tipTimer <= 0) controlTip.classList.add('is-hidden');
      }

      // Advance 6-stage Director choreography aimed at true surviving 3D scrap centroid!
      var trueWorldX = state.paperX + b.cx * foldScaleX;
      MR.director.updateDirector(state.director, dt, trueWorldX, {
        onWhoosh: function (lvl) { MR.audio.playWhoosh(lvl); },
        onGlassesGlint: function () { MR.audio.playGlassesGlint(); },
        onPenCapClick: function () {
          MR.audio.playPenCapClick();
          state.flashAlpha = 0.34;
          state.fovKick = 2.2;
        },
        onPropSlice: function () { MR.audio.playPropSlice(); },
        onRoomShatter: function () {
          MR.audio.playRoomShatter();
          state.shakeT = 0.28;
          state.shakeMag = 0.042;
          state.fovKick = 2.8;
        },
        onSlashStrike: handleSlashStrike
      });

      if (state.director.pendingBanner) {
        var bn = state.director.pendingBanner;
        state.director.pendingBanner = null;
        showBanner(bn.text, bn.danger, bn.danger ? 2.6 : 2.0);
      }

      MR.audio.tickTension(dt, state.director.progressCm / M.TOTAL_CM, true);

      // Update bouncing 3D sheared chunks!
      for (var i = 0; i < scrapPool.length; i++) {
        var sc = scrapPool[i];
        if (!sc.active) continue;
        sc.life -= dt;
        if (sc.life <= 0) { sc.active = false; continue; }
        sc.vy -= 5.6 * dt;
        sc.x += sc.vx * dt;
        sc.y += sc.vy * dt;
        sc.z += sc.vz * dt;
        // Bounce off lacquered wooden conference table if still over table width!
        if (Math.abs(sc.x) < M.TABLE_HALF_W + 0.04 && sc.y < sc.halfH) {
          sc.y = sc.halfH;
          if (Math.abs(sc.vy) > 0.35) {
            MR.audio.playChunkBounce(Math.abs(sc.vy) * 0.45);
          }
          sc.vy *= -0.36;
          sc.vx *= 0.84;
          sc.vz *= 0.88;
          sc.vrx *= 0.78;
          sc.vrz *= 0.78;
        }
        sc.rx += sc.vrx * dt;
        sc.ry += sc.vry * dt;
        sc.rz += sc.vrz * dt;
      }

      // Update 3D particles
      for (var j = 0; j < particlePool.length; j++) {
        var pt = particlePool[j];
        if (!pt.active) continue;
        pt.life -= dt;
        if (pt.life <= 0) { pt.active = false; continue; }
        pt.vy -= 3.8 * dt;
        pt.x += pt.vx * dt;
        pt.y = Math.max(0.008, pt.y + pt.vy * dt);
        pt.z += pt.vz * dt;
        pt.rot += pt.vRot * dt;
      }

      // Update projected DOM floating stamps
      for (var k = 0; k < floatPool.length; k++) {
        var fl = floatPool[k];
        if (!fl.active) continue;
        fl.life -= dt;
        if (fl.life <= 0) {
          fl.active = false;
          fl.el.style.display = 'none';
          continue;
        }
        fl.y += fl.vy * dt;
        if (state.lastVP) {
          M.projectWorldToScreen(state.lastVP, fl.x, fl.y, fl.z, stageW, stageH, projScratch);
          fl.el.style.transform = 'translate3d(' + Math.round(projScratch.x - 42) + 'px,' + Math.round(projScratch.y - 12) + 'px,0)';
          fl.el.style.opacity = clamp(fl.life / 0.32, 0, 1).toFixed(2);
        }
      }

      syncHud(false);

      if (state.screen === 'PLAYING' && state.director.progressCm >= M.TOTAL_CM && state.remainingPct > 0) {
        finishRun(true);
      }
    }

    function frame(ts) {
      rafId = 0;
      if (isBackgrounded) return;
      if (!lastFrameTs) lastFrameTs = ts;
      var dt = Math.min((ts - lastFrameTs) / 1000, 0.05);
      lastFrameTs = ts;
      updateSimulation(dt);
      renderer.render(state);
      scheduleFrame();
    }

    function scheduleFrame() {
      if (rafId || isBackgrounded) return;
      rafId = global.requestAnimationFrame(frame);
    }

    function stopFrame() {
      if (rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastFrameTs = 0;
    }

    // ==================== Strict S5 Background Lifecycle ====================
    function onEnterBackground() {
      if (isBackgrounded) return;
      isBackgrounded = true;
      clearInputs();
      stopFrame();
      MR.audio.suspend();
      if (state.screen === 'PLAYING') {
        pauseDesc.textContent = '当前正文剩余 ' + state.remainingPct.toFixed(1) + '%，距答辩台 ' + Math.max(0, Math.ceil(M.TOTAL_CM - state.director.progressCm)) + ' cm。';
        setScreen('PAUSED');
      }
    }

    function onEnterForeground() {
      if (!isBackgrounded || document.hidden) return;
      isBackgrounded = false;
      lastFrameTs = 0;
      MR.audio.resume();
      scheduleFrame();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) onEnterBackground();
      else onEnterForeground();
    });
    global.addEventListener('pagehide', onEnterBackground);
    global.addEventListener('blur', function (e) {
      if (e && e.target && e.target !== global) return;
      onEnterBackground();
    });
    global.addEventListener('pageshow', onEnterForeground);
    global.addEventListener('focus', onEnterForeground);

    // ==================== Snappy Pointer & Keyboard Controls ====================
    canvas.addEventListener('pointerdown', function (e) {
      MR.audio.unlock();
      if (state.screen !== 'PLAYING') return;
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      pointerDownY = e.clientY;
      pointerLastX = e.clientX;
      pointerDownT = performance.now();
      pointerMovedPx = 0;
      state.paperTargetX = state.paperX;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (state.screen !== 'PLAYING' || e.pointerId !== activePointerId) return;
      var dx = e.clientX - pointerLastX;
      pointerLastX = e.clientX;
      pointerMovedPx += Math.abs(dx) + Math.abs(e.clientY - pointerDownY) * 0.15;
      var denom = stageW < stageH ? (stageW * 0.62) : (stageH * 0.66);
      state.paperTargetX = (state.paperTargetX !== null ? state.paperTargetX : state.paperX) + (dx / Math.max(220, denom)) * 1.15;
    });

    function releasePointer(e) {
      if (e.pointerId !== activePointerId) return;
      var elapsed = performance.now() - pointerDownT;
      var moved = pointerMovedPx;
      activePointerId = null;
      state.paperTargetX = null;
      if (state.screen === 'PLAYING' && elapsed < 165 && moved < 9) {
        triggerSideStand();
      }
    }
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', function (e) {
      if (e.pointerId === activePointerId) { activePointerId = null; state.paperTargetX = null; }
    });

    global.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === ' ') e.preventDefault();
      MR.audio.unlock();
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; state.paperTargetX = null; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; state.paperTargetX = null; }
      if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        if (state.screen === 'PLAYING') triggerSideStand();
      }
      if (k === 'Escape' || k === 'p' || k === 'P') {
        if (state.screen === 'PLAYING') {
          pauseDesc.textContent = '当前正文剩余 ' + state.remainingPct.toFixed(1) + '%，距答辩台 ' + Math.max(0, Math.ceil(M.TOTAL_CM - state.director.progressCm)) + ' cm。';
          setScreen('PAUSED');
        } else if (state.screen === 'PAUSED') {
          setScreen('PLAYING');
        }
      }
      if (k === 'Enter') {
        if (state.screen === 'TITLE' && overlayRecords.classList.contains('is-hidden')) startRun(0, false);
        else if (state.screen === 'RESULT' && overlayRecords.classList.contains('is-hidden')) startRun(state.isPractice ? state.practiceStartCm : 0, state.isPractice);
      }
    });

    global.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
    });

    // UI wiring
    for (var t = 0; t < modeTabs.length; t++) {
      modeTabs[t].addEventListener('click', function () {
        MR.audio.unlock();
        selectMode(this.getAttribute('data-mode'));
      });
    }
    btnStart.addEventListener('click', function () { startRun(0, false); });
    btnMute.addEventListener('click', toggleMute);
    btnTitleMute.addEventListener('click', toggleMute);
    btnPause.addEventListener('click', function () {
      if (state.screen !== 'PLAYING') return;
      pauseDesc.textContent = '当前正文剩余 ' + state.remainingPct.toFixed(1) + '%，距答辩台 ' + Math.max(0, Math.ceil(M.TOTAL_CM - state.director.progressCm)) + ' cm。';
      setScreen('PAUSED');
    });
    btnFold.addEventListener('click', function (e) { e.stopPropagation(); MR.audio.unlock(); triggerSideStand(); });
    btnResume.addEventListener('click', function () { setScreen('PLAYING'); });
    btnPauseRestart.addEventListener('click', function () { startRun(state.isPractice ? state.practiceStartCm : 0, state.isPractice); });
    btnPauseHome.addEventListener('click', function () {
      state.director = MR.director.createDirector(state.selectedMode, 0);
      resetPaperBlock();
      setScreen('TITLE');
    });
    btnRecords.addEventListener('click', function () { openRecordsModal('TITLE'); });
    btnRecordsClose.addEventListener('click', closeRecordsModal);
    btnRetry.addEventListener('click', function () { startRun(state.isPractice ? state.practiceStartCm : 0, state.isPractice); });
    btnResPractice.addEventListener('click', function () { openRecordsModal('RESULT'); });
    btnResHome.addEventListener('click', function () {
      state.director = MR.director.createDirector(state.selectedMode, 0);
      resetPaperBlock();
      setScreen('TITLE');
    });

    setScreen('TITLE');
    scheduleFrame();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);

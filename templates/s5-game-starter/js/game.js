(function () {
  'use strict';

  var DESIGN_W = 390;
  var DESIGN_H = 844;
  var MAX_DPR = 2;

  function getSafeStorage() {
    var mem = Object.create(null);
    var nativeStore = null;
    try {
      var probeKey = '__s5_starter_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      nativeStore = window.localStorage;
    } catch (_) {
      nativeStore = null;
    }
    return {
      get: function (k, fallback) {
        try {
          var v = nativeStore ? nativeStore.getItem(k) : mem[k];
          return v === undefined || v === null ? fallback : v;
        } catch (_) {
          return k in mem ? mem[k] : fallback;
        }
      },
      set: function (k, v) {
        mem[k] = String(v);
        if (!nativeStore) return false;
        try {
          nativeStore.setItem(k, String(v));
          return true;
        } catch (_) {
          return false;
        }
      },
    };
  }

  var storage = getSafeStorage();
  var audio = window.S5StarterAudio;

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var elScore = document.getElementById('hud-score');
  var elBest = document.getElementById('hud-best');
  var btnMute = document.getElementById('btn-mute');
  var btnPause = document.getElementById('btn-pause');
  var btnStart = document.getElementById('btn-start');
  var btnResume = document.getElementById('btn-resume');
  var btnRestart = document.getElementById('btn-restart');
  var btnStrike = document.getElementById('btn-strike');
  var overlayTitle = document.getElementById('overlay-title');
  var overlayPause = document.getElementById('overlay-pause');

  var view = { left: 0, top: 0, cssW: DESIGN_W, cssH: DESIGN_H, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
  var paperTile = null;

  var state = {
    mode: 'title', // title | playing | paused
    bgPaused: false,
    score: 0,
    best: Number(storage.get('s5_starter_best', '0')) || 0,
    combo: 0,
    elapsed: 0,
    sealX: DESIGN_W * 0.5,
    sealY: DESIGN_H * 0.45,
    sealR: 46,
    pulse: 0,
    ripples: [],
    rafId: 0,
    lastTs: 0,
  };

  for (var i = 0; i < 12; i++) {
    state.ripples.push({ active: false, x: 0, y: 0, r: 0, alpha: 0 });
  }

  function bakePaperTile() {
    var tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    var tctx = tile.getContext('2d');
    tctx.fillStyle = '#f4ecdc';
    tctx.fillRect(0, 0, 160, 160);
    tctx.strokeStyle = 'rgba(120, 96, 68, 0.08)';
    tctx.lineWidth = 1;
    var seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var n = 0; n < 90; n++) {
      var x = rand() * 160;
      var y = rand() * 160;
      var len = 3 + rand() * 8;
      var ang = rand() * Math.PI;
      tctx.beginPath();
      tctx.moveTo(x, y);
      tctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      tctx.stroke();
    }
    paperTile = ctx.createPattern(tile, 'repeat');
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    var bufW = Math.round(cssW * dpr);
    var bufH = Math.round(cssH * dpr);
    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    var scale = Math.min(cssW / DESIGN_W, cssH / DESIGN_H);
    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.scale = scale;
    view.offsetX = (cssW - DESIGN_W * scale) * 0.5;
    view.offsetY = (cssH - DESIGN_H * scale) * 0.5;
    render();
  }

  function updateHud() {
    elScore.textContent = '分数 ' + state.score;
    elBest.textContent = '最高 ' + state.best;
  }

  function spawnRipple(x, y) {
    for (var i = 0; i < state.ripples.length; i++) {
      if (!state.ripples[i].active) {
        state.ripples[i].active = true;
        state.ripples[i].x = x;
        state.ripples[i].y = y;
        state.ripples[i].r = 22;
        state.ripples[i].alpha = 0.85;
        return;
      }
    }
  }

  function triggerStrike(x, y) {
    if (state.mode !== 'playing') return;
    audio.unlock();
    state.combo += 1;
    state.score += 10 + Math.min(state.combo, 10) * 2;
    if (state.score > state.best) {
      state.best = state.score;
      storage.set('s5_starter_best', state.best);
    }
    state.pulse = 1;
    spawnRipple(x, y);
    audio.playStamp(state.combo);
    updateHud();
  }

  function step(dt) {
    if (state.mode === 'playing') {
      state.elapsed += dt;
      state.sealX = DESIGN_W * 0.5 + Math.sin(state.elapsed * 1.9) * 105;
      state.sealY = DESIGN_H * 0.44 + Math.cos(state.elapsed * 1.35) * 110;
    }
    if (state.pulse > 0) {
      state.pulse = Math.max(0, state.pulse - dt * 4.5);
    }
    for (var i = 0; i < state.ripples.length; i++) {
      var rp = state.ripples[i];
      if (!rp.active) continue;
      rp.r += dt * 165;
      rp.alpha -= dt * 1.8;
      if (rp.alpha <= 0.02) rp.active = false;
    }
  }

  function render() {
    // 1. Full-bleed background extension (no black bars on any aspect ratio)
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = paperTile || '#f4ecdc';
    ctx.fillRect(0, 0, view.cssW, view.cssH);

    // 2. Strictly uniform logical frame (distortion ratio == 1.000)
    var s = view.scale * view.dpr;
    ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);

    // Subtle ink scroll frame inside safe play area
    ctx.strokeStyle = 'rgba(30, 27, 24, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 84, DESIGN_W - 40, DESIGN_H - 230);

    // Active ripples
    for (var i = 0; i < state.ripples.length; i++) {
      var rp = state.ripples[i];
      if (!rp.active) continue;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(184, 52, 42, ' + rp.alpha.toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Moving vermilion seal target
    var r = state.sealR * (1 + state.pulse * 0.16);
    ctx.fillStyle = '#b8342a';
    ctx.beginPath();
    ctx.arc(state.sealX, state.sealY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fffaf2';
    ctx.font = '700 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('印', state.sealX, state.sealY + 1);
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastTs = 0;
  }

  function startLoop() {
    if (state.rafId || state.bgPaused) return;
    state.lastTs = 0;
    state.rafId = requestAnimationFrame(tick);
  }

  function tick(ts) {
    state.rafId = 0;
    if (state.bgPaused) return;
    var dt = state.lastTs ? Math.min((ts - state.lastTs) / 1000, 0.05) : 0.016;
    state.lastTs = ts;
    step(dt);
    render();
    state.rafId = requestAnimationFrame(tick);
  }

  function startGame() {
    audio.unlock();
    state.mode = 'playing';
    state.score = 0;
    state.combo = 0;
    state.elapsed = 0;
    overlayTitle.classList.add('is-hidden');
    overlayPause.classList.add('is-hidden');
    updateHud();
    startLoop();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    overlayPause.classList.remove('is-hidden');
    render();
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    audio.unlock();
    state.mode = 'playing';
    overlayPause.classList.add('is-hidden');
    startLoop();
  }

  function onBackgroundPause() {
    if (state.bgPaused) return;
    state.bgPaused = true;
    stopLoop();
    audio.suspend();
    if (state.mode === 'playing') {
      pauseGame();
    }
  }

  function onForegroundResume() {
    if (!state.bgPaused || document.hidden) return;
    state.bgPaused = false;
    audio.resume();
    startLoop();
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (state.mode !== 'playing') return;
    var lx = (e.clientX - view.left - view.offsetX) / view.scale;
    var ly = (e.clientY - view.top - view.offsetY) / view.scale;
    var dx = lx - state.sealX;
    var dy = ly - state.sealY;
    if (dx * dx + dy * dy <= (state.sealR + 28) * (state.sealR + 28)) {
      triggerStrike(state.sealX, state.sealY);
    }
  });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code === 'Enter') {
      if (state.mode === 'playing') {
        e.preventDefault();
        triggerStrike(state.sealX, state.sealY);
      } else if (state.mode === 'title') {
        e.preventDefault();
        startGame();
      }
    } else if (e.code === 'Escape') {
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    }
  });

  btnStart.addEventListener('click', startGame);
  btnRestart.addEventListener('click', startGame);
  btnPause.addEventListener('click', function () {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  });
  btnResume.addEventListener('click', resumeGame);
  btnStrike.addEventListener('click', function () {
    triggerStrike(state.sealX, state.sealY);
  });
  btnMute.addEventListener('click', function () {
    var m = audio.setMuted(!audio.isMuted());
    btnMute.textContent = m ? '声:关' : '声:开';
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onBackgroundPause();
    else onForegroundResume();
  });
  window.addEventListener('pagehide', onBackgroundPause);
  window.addEventListener('blur', onBackgroundPause);
  window.addEventListener('pageshow', onForegroundResume);
  window.addEventListener('focus', onForegroundResume);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
  }

  bakePaperTile();
  updateHud();
  resize();
  startLoop();
})();

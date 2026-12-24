/* Museum-grade Celadon Risograph Canvas2D Renderer + HighlightDirector (zero hot-loop shadowBlur / zero per-frame gradients) */
(function (root) {
  'use strict';

  var POND_W = 360;
  var POND_H = 480;

  var WAVE_MOODS = [
    { top: [58, 134, 134], bot: [37, 94, 102], caustics: 0.14, mist: 0.18, rain: 0, sunset: 0, lanterns: 0, moon: 0, darkNight: false },
    { top: [62, 148, 146], bot: [38, 106, 114], caustics: 0.28, mist: 0.04, rain: 0, sunset: 0, lanterns: 0, moon: 0, darkNight: false },
    { top: [49, 114, 122], bot: [30, 79, 91], caustics: 0.08, mist: 0.16, rain: 1, sunset: 0, lanterns: 0, moon: 0, darkNight: false },
    { top: [68, 114, 108], bot: [36, 71, 86], caustics: 0.20, mist: 0.06, rain: 0, sunset: 0.85, lanterns: 0, moon: 0, darkNight: false },
    { top: [28, 69, 83], bot: [16, 43, 55], caustics: 0.10, mist: 0.05, rain: 0, sunset: 0, lanterns: 1.0, moon: 0, darkNight: true },
    { top: [24, 57, 76], bot: [13, 35, 50], caustics: 0.14, mist: 0.08, rain: 0, sunset: 0, lanterns: 0.18, moon: 1.0, darkNight: true }
  ];

  var SPAM_TAGS = ['666', '互赞', '在吗', '+1', '已阅'];

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function makeOffscreen(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function CyberPondRender(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.vw = 390;
    this.vh = 844;
    this.dpr = 1;

    // Layout metrics (computed strictly on resize, zero per-frame DOM reflow!)
    this.layout = {
      pondX: 15,
      pondY: 108,
      pondScale: 1,
      pondPxW: 360,
      pondPxH: 480,
      curb: 9,
      barH: 14,
      barGap: 5,
      gaugeY: 80,
      isDesktopWide: false,
      sideSpace: 15,
      trayY: 604
    };

    // Smooth crossfade wave mood state (zero per-frame gradient creation!)
    this.prevMoodIdx = 0;
    this.targetMoodIdx = 0;
    this.moodBlend = 1;
    this.curMood = {
      caustics: 0.14,
      mist: 0.18,
      rain: 0,
      sunset: 0,
      lanterns: 0,
      moon: 0
    };

    // Offscreen HighlightDirector Polaroid buffer (strictly 280x210 = 4:3)
    this.highlightCanvas = makeOffscreen(280, 210);
    this.highlightCtx = this.highlightCanvas.getContext('2d');
    this.hasSnapshot = false;

    this.courtyardCanvas = makeOffscreen(390, 844);
    this.waterBaseCanvases = [];
    this.sunsetOverlayCanvas = null;
    this.feverOverlayCanvas = null;

    this._bakeAllTextures();
  }

  CyberPondRender.prototype._bakeAllTextures = function () {
    // 1. Jiangnan mossy bluestone courtyard tile (256x256)
    var st = makeOffscreen(256, 256);
    var sc = st.getContext('2d');
    sc.fillStyle = '#d3cab6';
    sc.fillRect(0, 0, 256, 256);

    var stones = [
      [0, 0, 128, 64, '#d9d0bd'],
      [128, 0, 128, 64, '#ccc2ad'],
      [0, 64, 86, 64, '#cbc1ab'],
      [86, 64, 170, 64, '#d7cebb'],
      [0, 128, 150, 64, '#d5ccb9'],
      [150, 128, 106, 64, '#c8bea7'],
      [0, 192, 112, 64, '#cfc5b0'],
      [112, 192, 144, 64, '#dad2bf']
    ];
    for (var i = 0; i < stones.length; i++) {
      var s = stones[i];
      sc.fillStyle = s[4];
      sc.fillRect(s[0] + 1.5, s[1] + 1.5, s[2] - 3, s[3] - 3);
      // Warm top-left stone bevel highlight & bottom-right seam shadow
      sc.fillStyle = 'rgba(255, 252, 242, 0.25)';
      sc.fillRect(s[0] + 2, s[1] + 2, s[2] - 4, 1.5);
      sc.strokeStyle = 'rgba(66, 60, 48, 0.25)';
      sc.lineWidth = 1.5;
      sc.strokeRect(s[0] + 1, s[1] + 1, s[2] - 2, s[3] - 2);
    }

    var seed = 4219;
    function nextRand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var n = 0; n < 1050; n++) {
      var rx = nextRand() * 256;
      var ry = nextRand() * 256;
      var a = nextRand() * 0.08 + 0.02;
      sc.fillStyle = n % 8 === 0
        ? 'rgba(58, 104, 82, ' + (a * 1.5).toFixed(3) + ')'
        : (n % 5 === 0 ? 'rgba(255, 251, 240, ' + (a * 0.9).toFixed(3) + ')' : 'rgba(38, 34, 28, ' + a.toFixed(3) + ')');
      sc.fillRect(rx, ry, nextRand() < 0.7 ? 1.5 : 2.5, 1.5);
    }
    this.stoneTile = st;
    this.stonePattern = this.ctx.createPattern(st, 'repeat');

    // 2. Glazed Celadon Pond Tile & Kiln Grout Overlay (720x960 at 2x logical, composited into each wave water base!)
    var pt = makeOffscreen(720, 960);
    var pc = pt.getContext('2d');
    pc.clearRect(0, 0, 720, 960);

    pc.strokeStyle = 'rgba(220, 248, 244, 0.13)';
    pc.lineWidth = 2;
    for (var gx = 0; gx <= 720; gx += 120) {
      pc.beginPath();
      pc.moveTo(gx, 0);
      pc.lineTo(gx, 960);
      pc.stroke();
    }
    for (var gy = 0; gy <= 960; gy += 120) {
      pc.beginPath();
      pc.moveTo(0, gy);
      pc.lineTo(720, gy);
      pc.stroke();
    }

    pc.strokeStyle = 'rgba(11, 34, 42, 0.16)';
    pc.lineWidth = 1.5;
    for (var tx = 0; tx < 6; tx++) {
      for (var ty = 0; ty < 8; ty++) {
        pc.strokeRect(tx * 120 + 8, ty * 120 + 8, 104, 104);
      }
    }
    // Delicate Song-dynasty celadon kiln crackle hairlines
    pc.strokeStyle = 'rgba(235, 252, 248, 0.085)';
    pc.lineWidth = 1;
    for (var cr = 0; cr < 28; cr++) {
      var cx0 = nextRand() * 720;
      var cy0 = nextRand() * 960;
      pc.beginPath();
      pc.moveTo(cx0, cy0);
      pc.lineTo(cx0 + (nextRand() - 0.5) * 56, cy0 + (nextRand() - 0.5) * 56);
      pc.lineTo(cx0 + (nextRand() - 0.5) * 90, cy0 + (nextRand() - 0.5) * 90);
      pc.stroke();
    }

    pc.save();
    pc.translate(360, 480);
    pc.strokeStyle = 'rgba(232, 250, 246, 0.11)';
    pc.lineWidth = 3;
    pc.beginPath();
    pc.arc(0, 0, 128, 0, Math.PI * 2);
    pc.stroke();
    pc.beginPath();
    pc.arc(0, 0, 98, 0, Math.PI * 2);
    pc.stroke();
    for (var m = 0; m < 8; m++) {
      var ma = (m / 8) * Math.PI * 2;
      pc.beginPath();
      pc.arc(Math.cos(ma) * 112, Math.sin(ma) * 112, 16, 0, Math.PI * 2);
      pc.stroke();
    }
    pc.restore();

    var topSh = pc.createLinearGradient(0, 0, 0, 46);
    topSh.addColorStop(0, 'rgba(9, 28, 34, 0.42)');
    topSh.addColorStop(1, 'rgba(9, 28, 34, 0)');
    pc.fillStyle = topSh;
    pc.fillRect(0, 0, 720, 46);

    var botSh = pc.createLinearGradient(0, 914, 0, 960);
    botSh.addColorStop(0, 'rgba(9, 28, 34, 0)');
    botSh.addColorStop(1, 'rgba(9, 28, 34, 0.34)');
    pc.fillStyle = botSh;
    pc.fillRect(0, 914, 720, 46);

    var leftSh = pc.createLinearGradient(0, 0, 38, 0);
    leftSh.addColorStop(0, 'rgba(9, 28, 34, 0.34)');
    leftSh.addColorStop(1, 'rgba(9, 28, 34, 0)');
    pc.fillStyle = leftSh;
    pc.fillRect(0, 0, 38, 960);

    var rightSh = pc.createLinearGradient(682, 0, 720, 0);
    rightSh.addColorStop(0, 'rgba(9, 28, 34, 0)');
    rightSh.addColorStop(1, 'rgba(9, 28, 34, 0.34)');
    pc.fillStyle = rightSh;
    pc.fillRect(682, 0, 38, 960);

    for (var g = 0; g < 1600; g++) {
      var rx2 = nextRand() * 720;
      var ry2 = nextRand() * 960;
      pc.fillStyle = g % 2 === 0 ? 'rgba(255, 253, 244, 0.045)' : 'rgba(11, 34, 42, 0.05)';
      pc.fillRect(rx2, ry2, 2, 2);
    }
    this.pondTileCanvas = pt;

    // 3. Pre-bake all 6 Wave Water + Tile Composite Bases ONCE at startup (1 opaque blit per frame, 720x960 for crisp desktop scaling!)
    this.waterBaseCanvases = [];
    for (var w = 0; w < WAVE_MOODS.length; w++) {
      var wm = WAVE_MOODS[w];
      var wc = makeOffscreen(720, 960);
      var wctx = wc.getContext('2d', { alpha: false });
      var wgrad = wctx.createLinearGradient(0, 0, 0, 960);
      wgrad.addColorStop(0, 'rgb(' + wm.top[0] + ',' + wm.top[1] + ',' + wm.top[2] + ')');
      wgrad.addColorStop(1, 'rgb(' + wm.bot[0] + ',' + wm.bot[1] + ',' + wm.bot[2] + ')');
      wctx.fillStyle = wgrad;
      wctx.fillRect(0, 0, 720, 960);
      // Subtle ceramic glaze center luminance baked once per wave
      var cg = wctx.createRadialGradient(360, 402, 48, 360, 480, 594);
      cg.addColorStop(0, 'rgba(232, 255, 250, 0.09)');
      cg.addColorStop(1, 'rgba(8, 26, 34, 0.14)');
      wctx.fillStyle = cg;
      wctx.fillRect(0, 0, 720, 960);
      wctx.drawImage(pt, 0, 0, 720, 960);
      this.waterBaseCanvases.push(wc);
    }

    // Pre-baked W4 Sunset Gold diagonal reflection overlay (zero per-frame gradient!)
    var sunC = makeOffscreen(180, 240);
    var sunCtx = sunC.getContext('2d');
    var sg = sunCtx.createLinearGradient(0, 0, 180, 240);
    sg.addColorStop(0, 'rgba(255, 166, 78, 0.28)');
    sg.addColorStop(0.5, 'rgba(255, 206, 118, 0.10)');
    sg.addColorStop(1, 'rgba(130, 56, 48, 0.18)');
    sunCtx.fillStyle = sg;
    sunCtx.fillRect(0, 0, 180, 240);
    this.sunsetOverlayCanvas = sunC;

    // Pre-baked Golden Boiling Fever luminous warm overlay (zero per-frame gradient!)
    var fevC = makeOffscreen(180, 240);
    var fevCtx = fevC.getContext('2d');
    var fg = fevCtx.createLinearGradient(0, 0, 0, 240);
    fg.addColorStop(0, 'rgba(232, 188, 66, 0.92)');
    fg.addColorStop(0.5, 'rgba(196, 150, 48, 0.55)');
    fg.addColorStop(1, 'rgba(154, 108, 34, 0.72)');
    fevCtx.fillStyle = fg;
    fevCtx.fillRect(0, 0, 180, 240);
    this.feverOverlayCanvas = fevC;

    // 4. Pre-baked radial glow sprites (zero hot-loop shadowBlur!)
    this.sprites = {
      darkHalo: this._bakeRadialSprite(64, 'rgba(11, 34, 42, 0.78)', 'rgba(11, 34, 42, 0.25)', 'rgba(11, 34, 42, 0)'),
      goldGlow: this._bakeRadialSprite(64, 'rgba(255, 214, 82, 0.62)', 'rgba(255, 178, 48, 0.20)', 'rgba(255, 178, 48, 0)'),
      cyanGlow: this._bakeRadialSprite(64, 'rgba(120, 245, 242, 0.62)', 'rgba(58, 180, 210, 0.20)', 'rgba(58, 180, 210, 0)'),
      lanternGlow: this._bakeRadialSprite(96, 'rgba(255, 192, 88, 0.52)', 'rgba(255, 134, 44, 0.16)', 'rgba(255, 110, 30, 0)'),
      redGlow: this._bakeRadialSprite(64, 'rgba(232, 68, 40, 0.58)', 'rgba(210, 50, 30, 0.18)', 'rgba(210, 50, 30, 0)'),
      limeGlow: this._bakeRadialSprite(64, 'rgba(217, 245, 72, 0.56)', 'rgba(164, 218, 44, 0.16)', 'rgba(164, 218, 44, 0)'),
      jadeGlow: this._bakeRadialSprite(64, 'rgba(96, 240, 212, 0.56)', 'rgba(42, 178, 162, 0.18)', 'rgba(42, 178, 162, 0)'),
      moonGlow: this._bakeRadialSprite(96, 'rgba(235, 246, 255, 0.44)', 'rgba(186, 218, 250, 0.14)', 'rgba(186, 218, 250, 0)')
    };
  };

  CyberPondRender.prototype._bakeRadialSprite = function (size, c0, c1, c2) {
    var c = makeOffscreen(size, size);
    var gctx = c.getContext('2d');
    var half = size * 0.5;
    var grad = gctx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.55, c1);
    grad.addColorStop(1, c2);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return c;
  };

  // Exact 2-pass curb-aware layout solver: guarantees top gauge >= hudBottom + 10px & bottom tray >= 90px clear!
  CyberPondRender.prototype.resize = function (vw, vh, dpr, hudBottomPx) {
    this.vw = Math.max(240, Math.round(vw));
    this.vh = Math.max(240, Math.round(vh));
    this.dpr = Math.min(dpr || 1, 2);

    var newW = Math.round(this.vw * this.dpr);
    var newH = Math.round(this.vh * this.dpr);
    var sizeChanged = (this.canvas.width !== newW || this.canvas.height !== newH || !this._courtyardBaked);
    if (sizeChanged) {
      this.canvas.width = newW;
      this.canvas.height = newH;
    }

    var isWide = this.vw >= 740 && this.vw > this.vh;
    var isDesktopPavilion = this.vw >= 960 && (this.vw / this.vh) >= 1.15;
    var isCompactDesktop = isDesktopPavilion && this.vh <= 560;
    var isShortLandscape = isWide && !isDesktopPavilion && this.vh <= 440;

    var barH;
    var barGap;
    var curb;
    var scale = 1;
    var minPondY = 100;
    var botPad = 140;
    var availH = 300;
    var trayH = this.vh <= 680 ? 38 : 40;

    if (isDesktopPavilion) {
      // Desktop Tea-Pavilion Triptych: generous 85-88% viewport-height pond flanked by framed side ledgers!
      barH = isCompactDesktop ? 19 : (this.vh >= 860 ? 26 : 24);
      barGap = isCompactDesktop ? 4 : (this.vh >= 860 ? 7 : 6);
      var topMargin = isCompactDesktop ? 10 : (this.vh >= 860 ? 22 : 16);
      var botMargin = isCompactDesktop ? 12 : (this.vh >= 860 ? 28 : 20);
      var minSideReserve = this.vw >= 1200 ? 288 : 236;
      var availW = Math.max(220, this.vw - minSideReserve * 2);

      curb = isCompactDesktop ? 8 : 11;
      for (var dp = 0; dp < 2; dp++) {
        minPondY = Math.ceil(topMargin + barH + barGap + curb);
        botPad = botMargin + curb;
        availH = Math.max(200, this.vh - minPondY - botPad);
        scale = Math.min(availW / POND_W, availH / POND_H);
        curb = Math.max(isCompactDesktop ? 7 : 9, Math.min(15, Math.round(9 * scale)));
      }
    } else {
      // Mobile Portrait / Tablet Portrait / Short Mobile Landscape: 100% preserved layout & safe-area discipline!
      barH = isShortLandscape ? 14 : (this.vh <= 540 ? 16 : 18);
      barGap = isShortLandscape ? 3 : 4;
      var hudGap = isShortLandscape ? 6 : (this.vh <= 540 ? 10 : 12);
      var fallbackHudBot = this.vw < 720 ? 70 : (isShortLandscape ? 42 : 46);
      var measuredHud = (typeof hudBottomPx === 'number' && hudBottomPx > 12) ? hudBottomPx : fallbackHudBot;

      // On portrait/tablet where pond width reaches near right edge, also stay cleanly below 56px top-right capsule!
      var capsuleClear = isWide ? 42 : 58;
      var topClearY = Math.max(measuredHud, capsuleClear);

      var bottomSafe = 90;
      var sideReserve = isWide ? Math.min(260, Math.round(this.vw * 0.22)) : 16;
      var availWMob = Math.max(180, this.vw - sideReserve * 2);

      // 2-pass curb convergence so thick tablet curbs (e.g. 15px on 768x1024) NEVER push gauge into .hud-top!
      curb = isShortLandscape ? 6 : 10;
      for (var pass = 0; pass < 2; pass++) {
        minPondY = Math.ceil(topClearY + hudGap + barH + barGap + curb);
        if (isShortLandscape) {
          botPad = 36 + curb;
        } else {
          botPad = isWide
            ? (bottomSafe + curb + 24)
            : (bottomSafe + trayH + curb + 8);
        }
        availH = Math.max(isShortLandscape ? 140 : 190, this.vh - minPondY - botPad);
        scale = Math.min(availWMob / POND_W, availH / POND_H);
        curb = Math.max(isShortLandscape ? 5 : 7, Math.round(9 * scale));
      }
    }

    var pondPxW = POND_W * scale;
    var pondPxH = POND_H * scale;
    var pondX = Math.round((this.vw - pondPxW) * 0.5);
    var pondY = Math.max(minPondY, Math.round(minPondY + (availH - pondPxH) * 0.5));
    var gaugeY = pondY - curb - barH - barGap;
    var trayY = pondY + pondPxH + curb + 6;

    var leftPanel = null;
    var rightPanel = null;
    if (isDesktopPavilion) {
      var sideAvail = pondX - curb;
      var panelGap = this.vw >= 1400 ? 24 : 20;
      var outerPad = this.vw >= 1400 ? 24 : 20;
      var maxPanelW = this.vw >= 1600 ? 378 : (this.vw >= 1400 ? 364 : 346);
      var panelW = Math.round(clamp(sideAvail - panelGap - outerPad, 200, maxPanelW));
      var panelY = gaugeY;
      var panelH = Math.round((pondY + pondPxH + curb) - gaugeY);
      var pad = isCompactDesktop ? 10 : 14;
      var hudSlotH = isCompactDesktop ? 86 : 114;
      leftPanel = {
        x: Math.round(pondX - curb - panelGap - panelW),
        y: panelY,
        w: panelW,
        h: panelH,
        pad: pad
      };
      rightPanel = {
        x: Math.round(pondX + pondPxW + curb + panelGap),
        y: panelY,
        w: panelW,
        h: panelH,
        pad: pad,
        hudSlotH: hudSlotH
      };
    }

    this.layout = {
      pondX: pondX,
      pondY: pondY,
      pondScale: scale,
      pondPxW: pondPxW,
      pondPxH: pondPxH,
      curb: curb,
      barH: barH,
      barGap: barGap,
      gaugeY: gaugeY,
      trayH: trayH,
      isDesktopWide: isWide && pondX >= 116,
      isDesktopPavilion: isDesktopPavilion,
      isCompactDesktop: isCompactDesktop,
      leftPanel: leftPanel,
      rightPanel: rightPanel,
      sideSpace: pondX,
      trayY: trayY
    };

    // Bake static bluestone courtyard background ONLY when viewport pixel dimensions actually change!
    if (sizeChanged) {
      this.courtyardCanvas.width = newW;
      this.courtyardCanvas.height = newH;
      var cctx = this.courtyardCanvas.getContext('2d');
      cctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.stonePattern) {
        cctx.fillStyle = this.stonePattern;
        cctx.fillRect(0, 0, this.vw, this.vh);
      } else {
        cctx.fillStyle = '#d3cab6';
        cctx.fillRect(0, 0, this.vw, this.vh);
      }
      // Subtle museum courtyard radial vignette baked once per resize
      var vig = cctx.createRadialGradient(
        this.vw * 0.5, this.vh * 0.48, Math.min(this.vw, this.vh) * 0.25,
        this.vw * 0.5, this.vh * 0.5, Math.max(this.vw, this.vh) * 0.78
      );
      vig.addColorStop(0, 'rgba(255, 250, 236, 0.08)');
      vig.addColorStop(1, 'rgba(34, 30, 24, 0.16)');
      cctx.fillStyle = vig;
      cctx.fillRect(0, 0, this.vw, this.vh);
      this._courtyardBaked = true;
    }
  };

  // Returns pond coordinates + strict inPond flag (<=12px stone curb tolerance) so clicks outside pond never waste rice!
  CyberPondRender.prototype.clientToPond = function (clientX, clientY) {
    var L = this.layout;
    var tolPx = Math.min(12, Math.max(6, L.curb || 8));
    var inPond =
      clientX >= L.pondX - tolPx &&
      clientX <= L.pondX + L.pondPxW + tolPx &&
      clientY >= L.pondY - tolPx &&
      clientY <= L.pondY + L.pondPxH + tolPx;
    return {
      x: (clientX - L.pondX) / L.pondScale,
      y: (clientY - L.pondY) / L.pondScale,
      inPond: inPond
    };
  };

  CyberPondRender.prototype._updateMood = function (wave, dt) {
    var idx = ((Math.max(1, wave) - 1) % WAVE_MOODS.length);
    if (idx !== this.targetMoodIdx) {
      this.prevMoodIdx = this.targetMoodIdx;
      this.targetMoodIdx = idx;
      this.moodBlend = 0;
    }
    if (this.moodBlend < 1) {
      this.moodBlend = Math.min(1, this.moodBlend + dt * 1.4);
    }
    var target = WAVE_MOODS[idx];
    var k = Math.min(1, dt * 1.8);
    var m = this.curMood;
    m.caustics = lerp(m.caustics, target.caustics, k);
    m.mist = lerp(m.mist, target.mist, k);
    m.rain = lerp(m.rain, target.rain, k);
    m.sunset = lerp(m.sunset, target.sunset, k);
    m.lanterns = lerp(m.lanterns, target.lanterns, k);
    m.moon = lerp(m.moon, target.moon, k);
  };

  CyberPondRender.prototype.render = function (sim, dt) {
    this._updateMood(sim.wave, dt || 0.016);
    var ctx = this.ctx;
    var L = this.layout;
    var dpr = this.dpr;

    // 1. Full-bleed pre-baked bluestone courtyard background
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.courtyardCanvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var nightAmt = Math.max(this.curMood.lanterns * 0.34, this.curMood.moon * 0.42);
    if (nightAmt > 0.01) {
      ctx.fillStyle = 'rgba(15, 29, 42, ' + nightAmt.toFixed(3) + ')';
      ctx.fillRect(0, 0, this.vw, this.vh);
    }

    var shX = (sim.recoilX || 0) * L.pondScale * 0.55;
    var shY = (sim.recoilY || 0) * L.pondScale * 0.55;
    if (sim.shakeTimer > 0) {
      var mag = sim.shakeMag * (sim.shakeTimer / 0.28);
      shX += (Math.random() * 2 - 1) * mag;
      shY += (Math.random() * 2 - 1) * mag;
    }

    // 2. Carved Bluestone Pond Curb & Sunlit Top-Left Bevel
    var curb = L.curb;
    ctx.fillStyle = 'rgba(20, 28, 30, 0.28)';
    ctx.fillRect(L.pondX - curb + 4 + shX, L.pondY - curb + 5 + shY, L.pondPxW + curb * 2, L.pondPxH + curb * 2);

    ctx.fillStyle = '#e7dfcb';
    ctx.fillRect(L.pondX - curb + shX, L.pondY - curb + shY, L.pondPxW + curb * 2, L.pondPxH + curb * 2);
    ctx.fillStyle = 'rgba(255, 253, 245, 0.56)';
    ctx.fillRect(L.pondX - curb + 1 + shX, L.pondY - curb + 1 + shY, L.pondPxW + curb * 2 - 2, 2.5);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(L.pondX - curb + shX, L.pondY - curb + shY, L.pondPxW + curb * 2, L.pondPxH + curb * 2);

    // 3. Draw Pond Interior in strictly uniform 360x480 logical space!
    ctx.save();
    ctx.setTransform(
      dpr * L.pondScale,
      0,
      0,
      dpr * L.pondScale,
      dpr * (L.pondX + shX),
      dpr * (L.pondY + shY)
    );
    ctx.beginPath();
    ctx.rect(0, 0, POND_W, POND_H);
    ctx.clip();

    this._drawPondWaterAndMoods(ctx, sim);
    this._drawRipples(ctx, sim);
    this._drawBossSonicRings(ctx, sim);
    this._drawShockwavesAndBlades(ctx, sim);
    this._drawVortices(ctx, sim);
    this._drawBaits(ctx, sim);
    this._drawEntities(ctx, sim);
    this._drawCornerLotusPads(ctx, sim);
    this._drawOnboardingGuide(ctx, sim);
    this._drawSwipeStrokeAndCursor(ctx, sim);
    this._drawParticlesAndFlyingProps(ctx, sim);
    this._drawStampsAndTexts(ctx, sim);
    this._drawFloodSeepAndBanner(ctx, sim);

    ctx.restore();

    // 4. Outer Courtyard UI Props (strictly uniform DPR transform!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 2;
    ctx.strokeRect(L.pondX + shX, L.pondY + shY, L.pondPxW, L.pondPxH);

    this._drawTopCurbGauges(ctx, sim, L, shX, shY);
    this._drawActiveResonanceSeals(ctx, sim, L, shX, shY);

    if (L.isDesktopPavilion && L.leftPanel && L.rightPanel) {
      this._drawDesktopLeftPavilion(ctx, sim, L);
      this._drawDesktopRightPavilion(ctx, sim, L);
    } else if (L.isDesktopWide) {
      this._drawDesktopRiceVat(ctx, sim, L);
      this._drawDesktopRescueBasket(ctx, sim, L);
      this._drawDesktopHint(ctx, L);
    } else {
      this._drawBottomLadleTray(ctx, sim, L);
    }

    // 5. HighlightDirector Offscreen Polaroid Capture
    if (sim.pendingSnapshot) {
      if (sim.pendingSnapshot.delay > 0) {
        sim.pendingSnapshot.delay -= (dt || 0.016);
      } else {
        this._capturePolaroid(sim.pendingSnapshot);
        sim.pendingSnapshot = null;
      }
    }
  };

  CyberPondRender.prototype._drawPondWaterAndMoods = function (ctx, sim) {
    var m = this.curMood;
    var t = sim.time;

    // Pre-baked composite Celadon Water + Tile base (1 ultra-fast opaque blit, ZERO per-frame gradients!)
    if (this.moodBlend >= 0.99 || this.targetMoodIdx === this.prevMoodIdx) {
      ctx.drawImage(this.waterBaseCanvases[this.targetMoodIdx], 0, 0, POND_W, POND_H);
    } else {
      ctx.drawImage(this.waterBaseCanvases[this.prevMoodIdx], 0, 0, POND_W, POND_H);
      ctx.globalAlpha = this.moodBlend;
      ctx.drawImage(this.waterBaseCanvases[this.targetMoodIdx], 0, 0, POND_W, POND_H);
      ctx.globalAlpha = 1;
    }

    // Pre-baked Golden Boiling Fever luminous glow overlay (alpha modulation only!)
    if (sim.feverTimer > 0) {
      ctx.globalAlpha = 0.28 + 0.11 * Math.sin(t * 9);
      ctx.drawImage(this.feverOverlayCanvas, 0, 0, POND_W, POND_H);
      ctx.globalAlpha = 1;
    }

    // Shimmering dancing caustic rings
    if (m.caustics > 0.02 || sim.feverTimer > 0) {
      var ca = sim.feverTimer > 0 ? 0.28 : m.caustics;
      ctx.strokeStyle = sim.feverTimer > 0 ? 'rgba(255, 224, 118, ' + ca.toFixed(3) + ')' : 'rgba(220, 252, 248, ' + ca.toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      for (var c = 0; c < 6; c++) {
        var cx = ((c * 73 + t * (9 + c * 2)) % (POND_W + 60)) - 30;
        var cy = ((c * 97 + Math.sin(t * 0.7 + c) * 28) % POND_H);
        var cr = 20 + Math.sin(t * 1.4 + c * 1.7) * 8;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cr, cr * 0.68, t * 0.2 + c, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // W1 Morning Mist soft veil
    if (m.mist > 0.03) {
      ctx.fillStyle = 'rgba(232, 248, 244, ' + (m.mist * 0.55).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(54 + Math.sin(t * 0.3) * 14, 72, 95, 42, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(305 - Math.cos(t * 0.25) * 12, 410, 92, 38, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // W4 Pre-baked Sunset Gold diagonal reflection overlay (zero per-frame gradient!)
    if (m.sunset > 0.03) {
      ctx.save();
      ctx.globalAlpha = m.sunset;
      ctx.drawImage(this.sunsetOverlayCanvas, 0, 0, POND_W, POND_H);
      ctx.restore();
    }

    // W5 Warm Night-Market Corner Lantern Reflections (subtle beat-locked lantern shimmer!)
    var beat = sim.beatPulse || 0;
    if (m.lanterns > 0.04) {
      var corners = [[38, 42], [322, 42], [38, 438], [322, 438]];
      ctx.save();
      ctx.globalAlpha = m.lanterns;
      var lSize = 114 + beat * 12;
      for (var li = 0; li < corners.length; li++) {
        var lx = corners[li][0] + Math.sin(t * 1.9 + li * 1.5) * 5;
        var ly = corners[li][1] + Math.cos(t * 1.4 + li) * 4;
        ctx.drawImage(this.sprites.lanternGlow, lx - lSize * 0.5, ly - lSize * 0.5, lSize, lSize);
        ctx.fillStyle = 'rgba(255, 224, 138, ' + (0.52 + beat * 0.14).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 12, 8 + Math.sin(t * 4 + li) * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // W6 Serene Silver Full-Moon Reflection
    if (m.moon > 0.04) {
      ctx.save();
      ctx.globalAlpha = m.moon;
      var mx = POND_W * 0.5;
      var my = 128;
      var mHalo = 148 + beat * 12;
      ctx.drawImage(this.sprites.moonGlow, mx - mHalo * 0.5, my - mHalo * 0.5, mHalo, mHalo);
      ctx.fillStyle = 'rgba(244, 250, 255, 0.36)';
      ctx.beginPath();
      ctx.arc(mx, my, 33, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.38)';
      ctx.lineWidth = 1.6;
      for (var s = 0; s < 5; s++) {
        var sy = my - 18 + s * 11;
        var sw = 24 - Math.abs(s - 2) * 5 + Math.sin(t * 3 + s) * 4;
        ctx.beginPath();
        ctx.moveTo(mx - sw, sy);
        ctx.lineTo(mx + sw, sy);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawRipples = function (ctx, sim) {
    for (var i = 0; i < sim.ripples.length; i++) {
      var rp = sim.ripples[i];
      if (!rp.active) continue;
      var a = clamp(rp.life / rp.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.width;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  // Shatterable Expanding Boss Sonic Spam Rings!
  CyberPondRender.prototype._drawBossSonicRings = function (ctx, sim) {
    if (!sim.bossSonicRings || sim.bossSonicRings.length === 0) return;
    for (var i = 0; i < sim.bossSonicRings.length; i++) {
      var ring = sim.bossSonicRings[i];
      if (!ring.alive) continue;
      var frac = clamp(ring.r / ring.maxR, 0, 1);
      var alpha = clamp(1.15 - frac * 0.45, 0.35, 1);

      ctx.save();
      ctx.globalAlpha = alpha;

      // Outer brass-cobalt megaphone wave crest
      ctx.strokeStyle = '#3d86ff';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();

      // Shatterable golden-white dashed fracture ring
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -ring.phase * 14;
      ctx.strokeStyle = '#ffe585';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Orbiting spam-glyph beads ("666" / "互赞" / "在吗")
      ctx.font = '900 9px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var t = 0; t < ring.botCount; t++) {
        var ang = (t / ring.botCount) * Math.PI * 2 + ring.phase * 0.55;
        var tx = ring.x + Math.cos(ang) * ring.r;
        var ty = ring.y + Math.sin(ang) * ring.r;
        ctx.fillStyle = '#fffdf4';
        ctx.strokeStyle = '#2056c2';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(tx, ty, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2056c2';
        ctx.fillText(SPAM_TAGS[t % SPAM_TAGS.length], tx, ty + 0.5);
      }

      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawShockwavesAndBlades = function (ctx, sim) {
    for (var i = 0; i < sim.shockwaves.length; i++) {
      var sw = sim.shockwaves[i];
      var a = clamp(1 - sw.r / sw.maxR, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.strokeStyle = sw.isLimeWave
        ? '#d9f04d'
        : (sw.isGold ? '#ffd147' : (sw.chainTier >= 2 ? '#8bf3ff' : '#e4fcff'));
      ctx.lineWidth = (sw.isLimeWave ? 4.4 : 3.6) + sw.chainTier * 1.2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary inner celadon foam ring for extra punch!
      ctx.globalAlpha = a * 0.55;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(4, sw.r - 6), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // S2 Domino Water Blades (bold razor crescent + wake trail!)
    for (var b = 0; b < sim.waterBlades.length; b++) {
      var wb = sim.waterBlades[b];
      var ang = Math.atan2(wb.vy, wb.vx);
      ctx.save();
      ctx.translate(wb.x, wb.y);
      ctx.rotate(ang);

      // Trailing cyan wake
      ctx.strokeStyle = wb.isGold ? 'rgba(255, 209, 71, 0.45)' : 'rgba(130, 245, 255, 0.45)';
      ctx.lineWidth = wb.isTsunami ? 6.5 : 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-4, 0);
      ctx.stroke();

      // Outer celadon blade arc
      ctx.strokeStyle = wb.isGold ? '#ffd147' : (wb.isTsunami ? '#4df5ff' : '#a8fbff');
      ctx.lineWidth = wb.isTsunami ? 4.8 : 3.8;
      ctx.beginPath();
      ctx.arc(-4, 0, wb.isTsunami ? 16 : 14, -1.05, 1.05);
      ctx.stroke();

      // Bright snowy cutting edge
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-2, 0, wb.isTsunami ? 15 : 13, -0.82, 0.82);
      ctx.stroke();
      ctx.restore();
    }
  };

  // High-impact Arcade Vortex: 100ms elastic white-light ignition pop + multi-layered spiral arms + Resonance FX!
  CyberPondRender.prototype._drawVortices = function (ctx, sim) {
    for (var i = 0; i < sim.vortices.length; i++) {
      var v = sim.vortices[i];
      var p = clamp(v.life / v.maxLife, 0, 1);
      var age = v.maxLife - v.life;
      var pop = 1 + Math.max(0, 1 - age / 0.105) * 0.24;
      var glow = v.isGold ? this.sprites.goldGlow : this.sprites.cyanGlow;
      var gs = v.radius * 2.35 * pop;
      var surge = 1 + Math.min(0.24, v.swallowCount * 0.014);
      var tier = v.chainTier || 1;

      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 1.65);
      ctx.drawImage(glow, v.x - gs * 0.5, v.y - gs * 0.5, gs, gs);

      ctx.translate(v.x, v.y);
      ctx.scale(pop, pop);

      // Instant 100ms elastic luminous white-light flash burst on detonation!
      if (age < 0.105) {
        var fa = 1 - age / 0.105;
        ctx.save();
        ctx.globalAlpha = fa * 0.90;
        ctx.fillStyle = v.isGold ? 'rgba(255, 248, 198, 0.42)' : 'rgba(240, 255, 255, 0.40)';
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * (0.34 + (1 - fa) * 0.44), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = v.isGold ? '#fff6bd' : '#f4ffff';
        ctx.lineWidth = 4.6 + tier * 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * (0.42 + (1 - fa) * 0.68), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Outer counter-rotating double celadon wave-crest rings!
      ctx.save();
      ctx.rotate(-v.rot * 0.55);
      ctx.strokeStyle = v.isGold ? 'rgba(255, 224, 118, 0.72)' : 'rgba(130, 245, 248, 0.68)';
      ctx.lineWidth = 3.6;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, v.radius * (0.76 + p * 0.22), 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(247, 251, 255, 0.78)';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([10, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, v.radius * (0.62 + p * 0.20), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Resonance R_S2_S3 Tsunami twin orbital wave arcs!
      if (v.hasTsunami) {
        ctx.save();
        ctx.rotate(v.rot * 0.8);
        ctx.strokeStyle = '#5cf6ff';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * 0.96, 0.1, 1.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * 0.96, Math.PI + 0.1, Math.PI + 1.35);
        ctx.stroke();
        ctx.restore();
      }

      // Resonance R_S3_S6 Cyclone vermilion-gold wind-shear arcs!
      if (v.hasCyclone) {
        ctx.save();
        ctx.rotate(v.rot * 1.25);
        ctx.strokeStyle = '#ff8547';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * 0.90, -0.4, 0.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, v.radius * 0.90, Math.PI - 0.4, Math.PI + 0.75);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(v.rot);

      // 4 bold multi-layered calligraphic spiral water arms (trough -> cyan/gold crest -> bright white foam!)
      ctx.lineCap = 'round';
      for (var arm = 0; arm < 4; arm++) {
        var baseA = (arm / 4) * Math.PI * 2;
        ctx.beginPath();
        for (var step = 0; step <= 14; step++) {
          var t = step / 14;
          var r = (10 + t * v.radius * 0.92) * (0.48 + p * 0.52);
          var a = baseA + t * 2.85;
          var px = Math.cos(a) * r;
          var py = Math.sin(a) * r;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        // Pass 1: Deep celadon water trough
        ctx.strokeStyle = v.isGold ? 'rgba(180, 114, 18, 0.58)' : 'rgba(18, 86, 104, 0.62)';
        ctx.lineWidth = 7.4;
        ctx.stroke();
        // Pass 2: Luminous turquoise / golden crest
        ctx.strokeStyle = v.isGold ? '#ffe066' : '#8ef7ff';
        ctx.lineWidth = 4.0;
        ctx.stroke();
        // Pass 3: Crisp snowy seafoam ridge + foaming crest pearl at tip
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        var tipR = (10 + v.radius * 0.92) * (0.48 + p * 0.52);
        var tipA = baseA + 2.85;
        ctx.fillStyle = v.isGold ? '#fffbe0' : '#f4ffff';
        ctx.beginPath();
        ctx.arc(Math.cos(tipA) * tipR, Math.sin(tipA) * tipR, 3.0 + tier * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous bright white-foam eye collar wrapping deep abyssal vortex heart!
      var eyeR = v.radius * 0.27 * (0.62 + p * 0.38) * surge;
      ctx.fillStyle = '#071d26';
      ctx.beginPath();
      ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(247, 251, 255, 0.94)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, eyeR + 2.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = v.isGold ? '#ffd147' : '#7ef3ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, eyeR + 6.5, 0.3, Math.PI * 1.45);
      ctx.stroke();

      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawBaits = function (ctx, sim) {
    var t = sim.time;
    var beat = sim.beatPulse || 0;
    var hasEchoRes = sim.hasResonance('R_S2_S5');
    for (var i = 0; i < sim.baits.length; i++) {
      var b = sim.baits[i];
      var lifeFrac = clamp(b.life / b.maxLife, 0, 1);
      var isEcho = b.echoGen > 0;
      var beatLift = b.boiling ? beat : beat * 0.25;

      var pulse = (t * 0.9 + b.id * 0.3) % 1;
      ctx.save();
      ctx.strokeStyle = b.boiling
        ? 'rgba(255, 220, 96, ' + ((1 - pulse) * (0.64 + beatLift * 0.26)).toFixed(3) + ')'
        : (isEcho ? 'rgba(96, 240, 212, ' + ((1 - pulse) * 0.52).toFixed(3) + ')' : 'rgba(247, 251, 255, ' + ((1 - pulse) * 0.34).toFixed(3) + ')');
      ctx.lineWidth = b.boiling ? (2.3 + beatLift * 1.1) : 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 18 + pulse * (b.radius * 0.55), 0, Math.PI * 2);
      ctx.stroke();

      var haloSize = b.level >= 2 ? 70 : 54;
      ctx.drawImage(this.sprites.darkHalo, b.x - haloSize * 0.5, b.y - haloSize * 0.5, haloSize, haloSize);

      if (isEcho) {
        var es = (hasEchoRes ? 86 : 68) + beatLift * 8;
        ctx.drawImage(this.sprites.jadeGlow, b.x - es * 0.5, b.y - es * 0.5, es, es);
      } else if (b.boiling || b.isGold) {
        var gs = (b.level >= 2 ? 82 : 66) + beatLift * 14;
        ctx.drawImage(this.sprites.goldGlow, b.x - gs * 0.5, b.y - gs * 0.5, gs, gs);
      }

      if (b.level >= 2) {
        ctx.fillStyle = isEcho && hasEchoRes ? '#c8fff3' : (b.isGold ? '#f6d57a' : '#eaf2f7');
        ctx.strokeStyle = isEcho && hasEchoRes ? '#1b7a6e' : '#2056c2';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Sculpted snowy white rice grains cluster
      ctx.fillStyle = b.isGold ? '#fff4be' : (isEcho ? '#e8fffb' : '#fffdf4');
      ctx.strokeStyle = '#0b222a';
      ctx.lineWidth = 1.2;
      var grainCount = b.level >= 2 ? 7 : 5;
      for (var g = 0; g < grainCount; g++) {
        var ga = (g / grainCount) * Math.PI * 2 + 0.3;
        var gr = g === 0 ? 0 : (b.level >= 2 ? 7.5 : 5.5);
        var gx = b.x + Math.cos(ga) * gr;
        var gy = b.y + Math.sin(ga) * gr;
        ctx.beginPath();
        ctx.ellipse(gx, gy, 4.6, 2.7, ga + 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.strokeStyle = b.boiling ? (beatLift > 0.45 ? '#fff3a8' : '#ffd147') : (isEcho ? '#7ef7e4' : 'rgba(255, 253, 244, 0.72)');
      ctx.lineWidth = b.boiling ? (2.0 + beatLift * 0.9) : 2.0;
      ctx.beginPath();
      ctx.arc(b.x, b.y, (b.level >= 2 ? 21 : 16) + (b.boiling ? beatLift * 1.4 : 0), -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lifeFrac);
      ctx.stroke();

      for (var bi = 0; bi < b.bubbles.length; bi++) {
        var bub = b.bubbles[bi];
        var ba = clamp(bub.life / bub.maxLife, 0, 1);
        ctx.globalAlpha = ba;
        var bx = b.x + bub.ox;
        var by = b.y + bub.oy;
        ctx.fillStyle = '#fffdf4';
        ctx.strokeStyle = '#1b2224';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = bub.text === '赞' ? '#c43726' : '#2056c2';
        ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bub.text, bx, by + 0.5);
      }

      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawEntities = function (ctx, sim) {
    var darkNight = sim.wave >= 5;
    var blueBody = darkNight ? '#3d86ff' : '#2e72f5';
    var hasCannon = sim.hasResonance('R_S1_S4');
    var hasPerpPinball = sim.hasResonance('R_S4_S5');

    for (var i = 0; i < sim.entities.length; i++) {
      var e = sim.entities[i];
      if (!e.alive) continue;
      if (e.type === 'blue' || e.type === 'fat') {
        this._drawBlueBot(ctx, e, blueBody);
      } else if (e.type === 'puffer') {
        this._drawPuffer(ctx, e, hasCannon, hasPerpPinball);
      } else if (e.type === 'fake') {
        this._drawFakeKoi(ctx, e, sim.time);
      }
    }

    for (var b = 0; b < sim.entities.length; b++) {
      if (sim.entities[b].alive && sim.entities[b].type === 'boss') {
        this._drawBoss(ctx, sim.entities[b], sim.time);
      }
    }

    for (var k = 0; k < sim.entities.length; k++) {
      if (sim.entities[k].alive && sim.entities[k].type === 'koi') {
        this._drawRealKoi(ctx, sim.entities[k], sim.time, sim.LOTUS_CORNERS, sim);
      }
    }
  };

  CyberPondRender.prototype._drawBlueBot = function (ctx, e, bodyCol) {
    var isFat = e.type === 'fat';
    var len = isFat ? 20 : 12.5;
    var wid = isFat ? 13 : 6.8;
    var wag = Math.sin(e.phase * 1.4) * 0.24;
    var pull = e.swallowBy ? (e.vortexPull || 0.35) : 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(11, 34, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 4, len * (0.9 + pull * 0.45), wid * (0.85 - pull * 0.22), e.angle, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(e.angle);

    // Dynamic vortex elastic suction stretch + foamy trailing streak into vortex eye!
    if (pull > 0) {
      ctx.strokeStyle = 'rgba(218, 255, 255, ' + (0.38 + pull * 0.52).toFixed(3) + ')';
      ctx.lineWidth = isFat ? 3.8 : 2.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len * 0.78, 0);
      ctx.lineTo(-len * (1.75 + pull * 1.85), 0);
      ctx.stroke();
      ctx.scale(1 + pull * 0.70, Math.max(0.58, 1 - pull * 0.32));
    }

    ctx.save();
    ctx.translate(-len * 0.78, 0);
    ctx.rotate(wag);
    ctx.fillStyle = '#1b49a8';
    ctx.strokeStyle = '#0b222a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-len * 0.52, -wid * 0.72);
    ctx.lineTo(-len * 0.52, wid * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = '#0b222a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    var bw = isFat ? 15 : 10;
    var bh = isFat ? 5.6 : 3.2;
    ctx.fillStyle = '#f7fbff';
    ctx.fillRect(-bw * 0.55, -bh * 0.5, bw, bh);

    ctx.fillStyle = '#0b222a';
    ctx.fillRect(-bw * 0.35, -bh * 0.42, 1.3, bh * 0.84);
    ctx.fillRect(-bw * 0.05, -bh * 0.42, 2.0, bh * 0.84);
    ctx.fillRect(bw * 0.25, -bh * 0.42, 1.1, bh * 0.84);

    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.arc(len * 0.56, -wid * 0.36, isFat ? 2.4 : 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b222a';
    ctx.beginPath();
    ctx.arc(len * 0.60, -wid * 0.36, isFat ? 1.1 : 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  CyberPondRender.prototype._drawRealKoi = function (ctx, e, t, lotusCorners, sim) {
    var alpha = e.diveTimer > 0 ? 0.34 : 1.0;

    // Check if desktop mouse cursor is inside this Koi's generous magnetic scoop hitbox
    var isMagnetHovered = false;
    if (sim && sim.mode === 'playing' && sim.hoverPond && sim.hoverPond.active && e.diveTimer <= 0 && (e.cleanSolo || e.shieldTimer > 0)) {
      var magR = (e.isDragonKoi || sim.hasResonance('R_S1_S6')) ? 66 : 56;
      var hdx = sim.hoverPond.x - e.x;
      var hdy = sim.hoverPond.y - e.y;
      if (hdx * hdx + hdy * hdy <= magR * magR) {
        isMagnetHovered = true;
      }
    }

    // Check if peacefully peeking near a corner lotus pad!
    var nearLotus = false;
    if (e.cleanSolo && e.diveTimer <= 0 && lotusCorners) {
      for (var lc = 0; lc < lotusCorners.length; lc++) {
        var dxL = e.x - lotusCorners[lc].x;
        var dyL = e.y - lotusCorners[lc].y;
        if (dxL * dxL + dyL * dyL < 78 * 78) {
          nearLotus = true;
          break;
        }
      }
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    if (e.diveTimer <= 0) {
      if (e.shieldTimer > 0) {
        ctx.drawImage(this.sprites.goldGlow, e.x - 36, e.y - 36, 72, 72);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(t * 2.2);
        ctx.strokeStyle = '#ffe585';
        ctx.lineWidth = 2.0;
        for (var p = 0; p < 6; p++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.ellipse(18, 0, 7, 3.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (e.cleanSolo) {
        ctx.drawImage(this.sprites.goldGlow, e.x - 32, e.y - 32, 64, 64);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(t * 1.6);
        ctx.strokeStyle = e.isDragonKoi ? '#fff2a6' : '#ffd147';
        ctx.lineWidth = e.isDragonKoi ? 2.8 : 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, e.isDragonKoi ? 25 : 21, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fff9d6';
        for (var st = 0; st < 4; st++) {
          var sa = (st / 4) * Math.PI * 2;
          var sx = Math.cos(sa) * (e.isDragonKoi ? 25 : 21);
          var sy = Math.sin(sa) * (e.isDragonKoi ? 25 : 21);
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        var jx = Math.sin(t * 36) * 1.4;
        var jy = Math.cos(t * 32) * 1.4;
        ctx.save();
        ctx.translate(e.x + jx, e.y + jy);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#ff6b4a';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (isMagnetHovered) {
        ctx.save();
        ctx.strokeStyle = '#fff5b8';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, (e.isDragonKoi ? 32 : 28) + Math.sin(t * 10) * 1.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    ctx.fillStyle = 'rgba(11, 34, 42, 0.32)';
    ctx.beginPath();
    ctx.ellipse(e.x + 2, e.y + 5, 16, 8, e.angle, 0, Math.PI * 2);
    ctx.fill();

    var tailPt = e.spine.length >= 5 ? e.spine[4] : { x: e.x - Math.cos(e.angle) * 20, y: e.y - Math.sin(e.angle) * 20 };
    var tailPrev = e.spine.length >= 4 ? e.spine[3] : { x: e.x, y: e.y };
    var tailAng = Math.atan2(tailPt.y - tailPrev.y, tailPt.x - tailPrev.x);
    var flutter = Math.sin(t * 10 + e.phase) * 0.22;

    ctx.save();
    ctx.translate(tailPt.x, tailPt.y);
    ctx.rotate(tailAng + flutter);
    ctx.fillStyle = e.isDragonKoi ? 'rgba(255, 240, 152, 0.78)' : 'rgba(255, 224, 132, 0.72)';
    ctx.strokeStyle = '#ff6b1a';
    ctx.lineWidth = 1.1;
    var forks = [-0.52, 0, 0.52];
    for (var fk = 0; fk < 3; fk++) {
      ctx.save();
      ctx.rotate(forks[fk]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(9, -3.6, 17, 0);
      ctx.quadraticCurveTo(9, 3.6, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    var radii = [7.8, 7.2, 5.8, 4.2, 2.6];
    for (var s = e.spine.length - 1; s >= 0; s--) {
      var pt = e.spine[s];
      var r = radii[s] * (e.isDragonKoi ? 1.22 : 1.0);
      ctx.fillStyle = e.isDragonKoi
        ? (s % 2 === 0 ? '#ffd84d' : '#ff8c1a')
        : (s === 0 || s === 2 ? '#ff6b1a' : '#ffd147');
      ctx.strokeStyle = '#6b2009';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (s === 0) ctx.stroke();
      if (s <= 2) {
        ctx.fillStyle = 'rgba(255, 253, 238, 0.45)';
        ctx.beginPath();
        ctx.arc(pt.x - 1.5, pt.y - 1.5, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);

    var finWag = Math.sin(t * (e.cleanSolo ? 7 : 18) + e.phase) * 0.28;
    ctx.fillStyle = 'rgba(255, 234, 162, 0.80)';
    ctx.beginPath();
    ctx.ellipse(-2, -9, 6.8, 3.2, -0.7 + finWag, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-2, 9, 6.8, 3.2, 0.7 - finWag, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = e.isDragonKoi ? '#fff4b0' : '#ffd147';
    ctx.lineWidth = e.isDragonKoi ? 1.8 : 1.2;
    var wLen = e.isDragonKoi ? 14 : 7;
    ctx.beginPath();
    ctx.moveTo(6, -3);
    ctx.quadraticCurveTo(6 + wLen * 0.6, -7, 6 + wLen, -4 - Math.sin(t * 8) * 2);
    ctx.moveTo(6, 3);
    ctx.quadraticCurveTo(6 + wLen * 0.6, 7, 6 + wLen, 4 + Math.sin(t * 8) * 2);
    ctx.stroke();

    var eyeR = (!e.cleanSolo && e.diveTimer <= 0) ? 2.8 : 2.2;
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.arc(4.5, -3.5, eyeR, 0, Math.PI * 2);
    ctx.arc(4.5, 3.5, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b2224';
    ctx.beginPath();
    ctx.arc(5.1, -3.5, (!e.cleanSolo && e.diveTimer <= 0) ? 0.95 : 1.15, 0, Math.PI * 2);
    ctx.arc(5.1, 3.5, (!e.cleanSolo && e.diveTimer <= 0) ? 0.95 : 1.15, 0, Math.PI * 2);
    ctx.fill();

    if (nearLotus) {
      ctx.fillStyle = 'rgba(255, 130, 148, 0.56)';
      ctx.beginPath();
      ctx.arc(2.5, -5.2, 1.8, 0, Math.PI * 2);
      ctx.arc(2.5, 5.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shy peaceful twinkle sparkle when peeking near corner lotus!
    if (nearLotus) {
      var spk = 0.5 + 0.5 * Math.sin(t * 5 + e.phase);
      var sx2 = e.x - 12;
      var sy2 = e.y - 16 - spk * 3;
      ctx.save();
      ctx.globalAlpha = 0.45 + spk * 0.5;
      ctx.fillStyle = '#fff7bf';
      ctx.beginPath();
      ctx.moveTo(sx2, sy2 - 4.5);
      ctx.lineTo(sx2 + 1.4, sy2 - 1.4);
      ctx.lineTo(sx2 + 4.5, sy2);
      ctx.lineTo(sx2 + 1.4, sy2 + 1.4);
      ctx.lineTo(sx2, sy2 + 4.5);
      ctx.lineTo(sx2 - 1.4, sy2 + 1.4);
      ctx.lineTo(sx2 - 4.5, sy2);
      ctx.lineTo(sx2 - 1.4, sy2 - 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Rhythmic bouncing cartoon sweat-drop with specular gleam when crowded!
    if (!e.cleanSolo && e.diveTimer <= 0) {
      var dripCycle = (e.sweatPhase * 0.35) % 1;
      var swY = e.y - 21 + dripCycle * 9;
      var swAlpha = dripCycle > 0.75 ? (1 - dripCycle) * 4 : 1;
      ctx.save();
      ctx.globalAlpha = swAlpha;
      ctx.fillStyle = '#7cdfff';
      ctx.strokeStyle = '#0b222a';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(e.x + 13, swY - 6);
      ctx.quadraticCurveTo(e.x + 17.5, swY + 1, e.x + 13, swY + 4.8);
      ctx.quadraticCurveTo(e.x + 8.5, swY + 1, e.x + 13, swY - 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x + 11.8, swY + 0.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawPuffer = function (ctx, e, hasCannon, hasPerpPinball) {
    var arming = e.armTimer > 0;
    var prog = arming ? 1 - e.armTimer / 0.65 : 0;
    var r = e.radius * (arming ? 1 + prog * 0.45 : 1);

    // Pinball speed-comet wake for R_S4_S5 & R_S1_S4!
    if (e.pinballTimer > 0 && e.sourMode) {
      var spd = Math.hypot(e.vx, e.vy) || 1;
      ctx.save();
      ctx.strokeStyle = hasCannon ? 'rgba(255, 92, 46, 0.58)' : 'rgba(217, 240, 77, 0.62)';
      ctx.lineWidth = hasCannon ? 13 : 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.x - (e.vx / spd) * 30, e.y - (e.vy / spd) * 30);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    var pPull = e.vortexPull || 0;
    if (pPull > 0.02) {
      ctx.rotate(e.angle || 0);
      ctx.scale(1 + pPull * 0.55, 1 / (1 + pPull * 0.35));
      ctx.rotate(-(e.angle || 0));
    }

    if (arming) {
      ctx.drawImage(this.sprites.redGlow, -42, -42, 84, 84);
    } else if (e.sourMode && e.pinballTimer > 0) {
      ctx.drawImage(hasCannon ? this.sprites.redGlow : this.sprites.limeGlow, -40, -40, 80, 80);
      if (hasPerpPinball) {
        ctx.strokeStyle = '#d9f04d';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    ctx.fillStyle = 'rgba(11, 34, 42, 0.42)';
    ctx.beginPath();
    ctx.arc(2, 4, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1b2224';
    var spikes = 10;
    for (var s = 0; s < spikes; s++) {
      var a = (s / spikes) * Math.PI * 2 + e.phase * (e.pinballTimer > 0 ? 1.8 : 0.15);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.18) * (r * 0.85), Math.sin(a - 0.18) * (r * 0.85));
      ctx.lineTo(Math.cos(a) * (r + 5.5), Math.sin(a) * (r + 5.5));
      ctx.lineTo(Math.cos(a + 0.18) * (r * 0.85), Math.sin(a + 0.18) * (r * 0.85));
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = e.sourMode
      ? (hasCannon ? '#ffcf33' : '#e5f252')
      : (arming && Math.floor(e.armTimer * 24) % 2 === 0 ? '#ff643b' : '#e04a24');
    ctx.strokeStyle = hasCannon && e.sourMode ? '#c43726' : '#1b2224';
    ctx.lineWidth = hasCannon && e.sourMode ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    if (e.sourMode) {
      ctx.beginPath();
      ctx.moveTo(-6, -4); ctx.lineTo(-2, -1); ctx.lineTo(-6, 2);
      ctx.moveTo(6, -4); ctx.lineTo(2, -1); ctx.lineTo(6, 2);
      ctx.moveTo(-3, 5); ctx.lineTo(3, 5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath();
      ctx.arc(-4.2, -1.5, 2.5, 0, Math.PI * 2);
      ctx.arc(4.2, -1.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b2224';
      ctx.beginPath();
      ctx.arc(-4.0, -1.5, 1.2, 0, Math.PI * 2);
      ctx.arc(4.0, -1.5, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7.5, -5.5); ctx.lineTo(-1.5, -3.5);
      ctx.moveTo(7.5, -5.5); ctx.lineTo(1.5, -3.5);
      ctx.stroke();
    }

    if (arming) {
      ctx.fillStyle = 'rgba(255, 253, 244, 0.36)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r + 9, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
      ctx.stroke();
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawFakeKoi = function (ctx, e, t) {
    var stiffWag = Math.sin(e.phase * 1.1) * 0.14;
    var glitchPulse = Math.sin(t * 8.5 + e.phase * 2.1);
    var isGlitchTick = (e.fakeState === 'disguised' || e.fakeState === 'staring') && glitchPulse > 0.72;
    var jitterX = e.fakeState === 'staring' ? Math.sin(t * 70) * 1.8 : (isGlitchTick ? Math.sin(t * 95) * 1.6 : 0);
    var jitterY = e.fakeState === 'staring' ? Math.cos(t * 62) * 1.5 : 0;

    // Clear Wave 2+ impostor tell: faint cyber-ripple + broken vermilion-cyan glitch dashed halo (contrasts Real Koi's smooth solid gold ring!)
    if (e.fakeState === 'disguised' || e.fakeState === 'staring') {
      var rpProg = (t * 0.85 + e.phase * 0.2) % 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(116, 236, 255, ' + ((1 - rpProg) * 0.44).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16 + rpProg * 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isGlitchTick ? '#76f2ff' : 'rgba(214, 68, 46, 0.86)';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -t * 16;
      ctx.beginPath();
      ctx.arc(e.x + (isGlitchTick ? 1.5 : 0), e.y, 19.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Frantic anime rush lines when bolting toward rice!
    if (e.fakeState === 'rushing') {
      var bx = Math.cos(e.angle);
      var by = Math.sin(e.angle);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 253, 244, 0.72)';
      ctx.lineWidth = 1.6;
      for (var rl = -1; rl <= 1; rl++) {
        var ox = -by * rl * 7;
        var oy = bx * rl * 7;
        ctx.beginPath();
        ctx.moveTo(e.x - bx * 14 + ox, e.y - by * 14 + oy);
        ctx.lineTo(e.x - bx * 30 + ox, e.y - by * 30 + oy);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x + jitterX, e.y + jitterY);

    ctx.fillStyle = 'rgba(11, 34, 42, 0.38)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 15, 7.5, e.angle, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(e.angle);

    ctx.save();
    ctx.translate(-12, 0);
    ctx.rotate(stiffWag);
    ctx.fillStyle = '#9e9577';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -7);
    ctx.lineTo(-7, -2);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-7, 2);
    ctx.lineTo(-10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#c4b582';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2e72f5';
    ctx.fillRect(-10.5, -2.6, 5.0, 5.2);

    // Crooked pale masking tape strip holding faux-gold mask!
    ctx.fillStyle = 'rgba(246, 239, 224, 0.88)';
    ctx.strokeStyle = '#756a52';
    ctx.lineWidth = 0.8;
    ctx.fillRect(1, -6.6, 5.5, 3.2);
    ctx.strokeRect(1, -6.6, 5.5, 3.2);

    // Wobbling crooked faux-gold foil mask
    var maskWobble = 0.16 + Math.sin(t * 11 + e.phase) * 0.08;
    ctx.save();
    ctx.translate(6.5, 0);
    ctx.rotate(maskWobble);
    ctx.fillStyle = '#dccb8c';
    ctx.strokeStyle = '#5c5133';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.4, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (e.fakeState === 'staring' || e.fakeState === 'rushing') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(2, -4.3, 4.1, 0, Math.PI * 2);
      ctx.arc(2, 4.3, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1b2224';
      ctx.beginPath();
      ctx.arc(3.4, -4.3, 1.3, 0, Math.PI * 2);
      ctx.arc(3.4, 4.3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.fakeState === 'mocking') {
      // Smug >ω< mocking face when player mis-scoops!
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0.5, -5.5); ctx.lineTo(3.5, -3.5); ctx.lineTo(0.5, -1.5);
      ctx.moveTo(0.5, 1.5); ctx.lineTo(3.5, 3.5); ctx.lineTo(0.5, 5.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1b2224';
      ctx.beginPath();
      ctx.arc(1.5, -3.5, 1.55, 0, Math.PI * 2);
      ctx.arc(1.5, 3.5, 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Gleaming oversized silver paperclip + periodic specular reflection glint!
    ctx.save();
    ctx.translate(12.2, -3.2);
    ctx.rotate(-0.42);
    ctx.strokeStyle = '#f2f7fc';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-5, -2.5);
    ctx.lineTo(5, -2.5);
    ctx.arc(5, 0, 2.5, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(-4, 2.5);
    ctx.arc(-4, 0.5, 2.0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(3, -1.0);
    ctx.stroke();
    ctx.strokeStyle = '#475563';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    var glint = Math.max(0, Math.sin(t * 4.5 + e.phase) - 0.65) * 2.8;
    if (glint > 0.05) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(5, -2.2, 2.2 * glint, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();

    // Periodic crisp cyan/vermilion glitch shimmer bars across disguised impostor body
    if (isGlitchTick) {
      ctx.save();
      ctx.fillStyle = 'rgba(116, 242, 255, 0.72)';
      ctx.fillRect(e.x - 11, e.y - 4, 15, 2);
      ctx.fillStyle = 'rgba(214, 68, 46, 0.72)';
      ctx.fillRect(e.x - 4, e.y + 2, 14, 1.8);
      ctx.restore();
    }

    if (e.fakeState === 'disguised') {
      ctx.save();
      var tagY = e.y - 23;
      ctx.fillStyle = 'rgba(246, 239, 224, 0.92)';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 1.3;
      ctx.fillRect(e.x - 11, tagY - 7, 22, 13);
      ctx.strokeRect(e.x - 11, tagY - 7, 22, 13);
      ctx.fillStyle = '#c43726';
      ctx.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('伪?', e.x, tagY);
      ctx.restore();
    } else if (e.fakeState === 'staring') {
      ctx.save();
      ctx.fillStyle = '#fffdf4';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2.6;
      ctx.font = '900 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('O_O 米?!', e.x, e.y - 23);
      ctx.fillText('O_O 米?!', e.x, e.y - 23);
      ctx.restore();
    } else if (e.fakeState === 'mocking') {
      ctx.save();
      ctx.fillStyle = '#ffe585';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 2.4;
      ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText('略略略~', e.x, e.y - 21);
      ctx.fillText('略略略~', e.x, e.y - 21);
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawBoss = function (ctx, e, t) {
    ctx.save();
    ctx.translate(e.x, e.y);

    ctx.fillStyle = 'rgba(8, 22, 30, 0.45)';
    ctx.beginPath();
    ctx.ellipse(4, 8, 46, 30, e.angle, 0, Math.PI * 2);
    ctx.fill();

    if (e.telegraphTimer > 0) {
      var tp = 1 - e.telegraphTimer / 0.78;
      ctx.strokeStyle = 'rgba(61, 134, 255, ' + (0.85 - tp * 0.4).toFixed(3) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + tp * 36, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(e.angle);

    var flukeWag = Math.sin(t * 5) * 0.2;
    ctx.save();
    ctx.translate(-38, 0);
    ctx.rotate(flukeWag);
    ctx.fillStyle = '#2056c2';
    ctx.strokeStyle = '#0b222a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.quadraticCurveTo(-14, -22, -22, -16);
    ctx.quadraticCurveTo(-14, -4, -10, 0);
    ctx.quadraticCurveTo(-14, 4, -22, 16);
    ctx.quadraticCurveTo(-14, 22, 4, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = e.hurtFlash > 0 ? '#ffe5cc' : '#f4f8fc';
    ctx.strokeStyle = '#1b3668';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#245fd1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-10, -8, 10, 0.2, Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-10, 8, 10, -Math.PI * 1.4, -0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, 0, 12, -1.0, 1.0);
    ctx.stroke();

    if (e.armor <= 0 || e.stunTimer > 0.4) {
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(20, -14); ctx.lineTo(26, -8); ctx.moveTo(26, -14); ctx.lineTo(20, -8);
      ctx.moveTo(20, 8); ctx.lineTo(26, 14); ctx.moveTo(26, 8); ctx.lineTo(20, 14);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#1b2224';
      ctx.beginPath();
      ctx.arc(23, -11, 3.2, 0, Math.PI * 2);
      ctx.arc(23, 11, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(4, 0);
    var megaScale = e.telegraphTimer > 0 ? 1 + Math.sin(t * 28) * 0.12 : 1;
    ctx.scale(megaScale, megaScale);
    ctx.fillStyle = '#e0a938';
    ctx.strokeStyle = '#4a2e05';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.lineTo(14, -14);
    ctx.lineTo(14, 14);
    ctx.lineTo(-8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c43726';
    ctx.fillRect(-13, -4.5, 6, 9);
    ctx.strokeRect(-13, -4.5, 6, 9);
    ctx.restore();

    ctx.restore();

    if (e.armor > 0) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(t * 0.8);
      for (var layer = 0; layer < e.armor; layer++) {
        var ar = 43 + layer * 6;
        ctx.strokeStyle = e.hitCooldown > 0 ? '#ffe585' : (layer % 2 === 0 ? '#3d86ff' : '#f7fbff');
        ctx.lineWidth = 3.2;
        for (var seg = 0; seg < 3; seg++) {
          var sa = (seg / 3) * Math.PI * 2 + layer * 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, ar, sa, sa + 1.55);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else {
      // Pulsing gold "吸爆它!" vulnerable cue
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 71, ' + (0.55 + 0.35 * Math.sin(t * 10)).toFixed(3) + ')';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawCornerLotusPads = function (ctx, sim) {
    var t = sim.time;
    var pads = sim.LOTUS_CORNERS;
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i];
      var sway = Math.sin(t * 1.1 + p.phase) * 0.08;
      var bx = p.x + Math.cos(t * 0.9 + p.phase) * 1.8;
      var by = p.y + Math.sin(t * 1.2 + p.phase) * 1.8;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(p.phase + sway);

      ctx.fillStyle = 'rgba(11, 34, 42, 0.34)';
      ctx.beginPath();
      ctx.arc(3, 4, p.r, 0.25, Math.PI * 2 - 0.25);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = sim.wave >= 5 ? '#2b6b5d' : '#4a8e6c';
      ctx.strokeStyle = '#1b3e33';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0.22, Math.PI * 2 - 0.22);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(176, 224, 186, 0.48)';
      ctx.lineWidth = 1.1;
      for (var v = 0; v < 6; v++) {
        var va = 0.65 + (v / 5) * (Math.PI * 2 - 1.3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(va) * (p.r * 0.8), Math.sin(va) * (p.r * 0.8));
        ctx.stroke();
      }

      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.arc(-p.r * 0.3, -p.r * 0.25, 2.6, 0, Math.PI * 2);
      ctx.fill();

      if (p.hasBud) {
        ctx.fillStyle = '#f6b9bc';
        ctx.strokeStyle = '#8b3a44';
        ctx.lineWidth = 1.1;
        for (var pt = 0; pt < 5; pt++) {
          ctx.save();
          ctx.rotate((pt / 5) * Math.PI * 2 + 0.3);
          ctx.beginPath();
          ctx.ellipse(6, 0, 6, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#ffd866';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawGuidePill = function (ctx, x, y, text, accentColor, pointerDir) {
    ctx.save();
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    var tw = ctx.measureText(text).width;
    var pw = Math.ceil(tw) + 18;
    var ph = 24;
    var cx = clamp(x, pw * 0.5 + 8, POND_W - pw * 0.5 - 8);
    var cy = clamp(y, ph * 0.5 + 8, POND_H - ph * 0.5 - 8);

    ctx.fillStyle = 'rgba(11, 26, 30, 0.42)';
    ctx.fillRect(cx - pw * 0.5 + 2, cy - ph * 0.5 + 2.5, pw, ph);

    ctx.fillStyle = '#f6efe0';
    ctx.strokeStyle = accentColor || '#1b2224';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - pw * 0.5, cy - ph * 0.5, pw, ph);
    ctx.strokeRect(cx - pw * 0.5, cy - ph * 0.5, pw, ph);

    // Small directional notch (seamless join with pill box)
    if (pointerDir === 'down') {
      ctx.fillStyle = '#f6efe0';
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + ph * 0.5 - 1.5);
      ctx.lineTo(cx, cy + ph * 0.5 + 5.5);
      ctx.lineTo(cx + 5, cy + ph * 0.5 - 1.5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + ph * 0.5);
      ctx.lineTo(cx, cy + ph * 0.5 + 5.5);
      ctx.lineTo(cx + 5, cy + ph * 0.5);
      ctx.stroke();
    } else if (pointerDir === 'up') {
      ctx.fillStyle = '#f6efe0';
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - ph * 0.5 + 1.5);
      ctx.lineTo(cx, cy - ph * 0.5 - 5.5);
      ctx.lineTo(cx + 5, cy - ph * 0.5 + 1.5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - ph * 0.5);
      ctx.lineTo(cx, cy - ph * 0.5 - 5.5);
      ctx.lineTo(cx + 5, cy - ph * 0.5);
      ctx.stroke();
    }

    ctx.fillStyle = '#1b2224';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  };

  // Stylized Song-dynasty ink-wash pointing hand / brush cursor for on-canvas onboarding ghost guides
  CyberPondRender.prototype._drawInkCursor = function (ctx, x, y, pressFrac, tiltRad) {
    var press = clamp(pressFrac || 0, 0, 1);
    var sc = 1 - press * 0.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tiltRad || -0.35);
    ctx.scale(sc, sc);

    // Soft ink drop shadow
    ctx.fillStyle = 'rgba(11, 26, 30, 0.34)';
    ctx.beginPath();
    ctx.ellipse(6, 13, 8.5, 11, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Pointing hand silhouette in rice-paper white with crisp sumi-ink outline
    ctx.fillStyle = '#fffdf4';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    // Index finger tip anchored near (0, 0)
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(3.6, 0.5, 4.2, 6.5);
    ctx.lineTo(7.2, 5.2);
    ctx.quadraticCurveTo(10.5, 5.8, 10.6, 10.2);
    ctx.quadraticCurveTo(13.2, 11.2, 12.6, 15.8);
    ctx.quadraticCurveTo(11.4, 21.8, 4.8, 22.8);
    ctx.quadraticCurveTo(-1.2, 23.0, -3.6, 17.5);
    ctx.lineTo(-5.8, 13.0);
    ctx.quadraticCurveTo(-6.4, 9.8, -3.2, 9.6);
    ctx.lineTo(-2.6, 12.0);
    ctx.lineTo(-2.8, 3.6);
    ctx.quadraticCurveTo(-2.6, 0.2, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vermilion seal cuff band matching the game's chop-stamp motif
    ctx.fillStyle = '#c43726';
    ctx.fillRect(-1.8, 19.6, 10.2, 3.6);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-1.8, 19.6, 10.2, 3.6);
    ctx.restore();
  };

  CyberPondRender.prototype._drawOnboardingGuide = function (ctx, sim) {
    if (sim.mode !== 'playing') return;
    var t = sim.time;
    var g = sim.guide;

    // Wave 2+ one-time transient hint & spotlight ring on disguised Fake Koi
    var fakeToastActive = sim.fakeToast && sim.fakeToast.timer > 0;
    if ((g && g.fakeHintTimer > 0 && sim.wave >= 2) || fakeToastActive) {
      var targetFake = null;
      for (var fi = 0; fi < sim.entities.length; fi++) {
        var fe = sim.entities[fi];
        if (!fe.alive || fe.type !== 'fake' || fe.fakeState !== 'disguised') continue;
        if (fakeToastActive && sim.fakeToast.targetId === fe.id) {
          targetFake = fe;
          break;
        }
        if (!targetFake) targetFake = fe;
      }
      if (targetFake) {
        if (fakeToastActive) {
          var fp = (t * 1.5) % 1;
          ctx.save();
          ctx.strokeStyle = 'rgba(196, 55, 38, ' + (0.85 * (1 - fp)).toFixed(3) + ')';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(targetFake.x, targetFake.y, 19 + fp * 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        var topAvoidY = fakeToastActive ? ((sim.bannerTimer > 0 ? 80 : 30) + 34 + 14) : 114;
        var placeBelow = targetFake.y < (topAvoidY + 46);
        var fy = placeBelow ? (targetFake.y + 38) : (targetFake.y - 48);
        this._drawGuidePill(
          ctx,
          targetFake.x,
          fy,
          '伪人！旁丢白米验真',
          '#c43726',
          placeBelow ? 'up' : 'down'
        );
      }
    }

    if (!g || !g.enabled) return;

    // Step 1 (or fallback when bait expired before first vortex): guide player to tap open water near blue fish (strictly away from Koi!)
    if (!g.baited || (!g.vortexed && sim.baits.length === 0)) {
      var sumX = 0;
      var sumY = 0;
      var cnt = 0;
      for (var i = 0; i < sim.entities.length; i++) {
        var e = sim.entities[i];
        if (e.alive && e.type === 'blue') {
          sumX += e.x;
          sumY += e.y;
          cnt++;
        }
      }
      var tx = cnt > 0 ? clamp(sumX / cnt, 96, POND_W - 96) : 210;
      var ty = cnt > 0 ? clamp(sumY / cnt, 206, POND_H - 96) : 316;

      // Ensure Step 1 target stays cleanly > 108px away from any alive Real Koi so tapping never hits Koi guard!
      for (var kChk = 0; kChk < sim.entities.length; kChk++) {
        var ke = sim.entities[kChk];
        if (!ke.alive || ke.type !== 'koi') continue;
        var kdx = tx - ke.x;
        var kdy = ty - ke.y;
        var kd = Math.hypot(kdx, kdy) || 1;
        if (kd < 112) {
          tx = clamp(ke.x + (kdx / kd) * 116, 92, POND_W - 92);
          ty = clamp(ke.y + (kdy / kd) * 116, 204, POND_H - 94);
        }
      }

      var pulse = (t * 1.45) % 1;
      var tapPress = Math.max(0, Math.sin(t * 5.2));

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 253, 244, ' + (0.85 * (1 - pulse)).toFixed(3) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(tx, ty, 12 + pulse * 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffd147';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(tx, ty, 20 + Math.sin(t * 5) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fffdf4';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Animated ink-wash tapping hand cursor
      this._drawInkCursor(ctx, tx + 6, ty + 4 + (1 - tapPress) * 7, tapPress, -0.28);

      // Subtle straight-line preview bar beneath pill or clear Step 1 instruction
      this._drawGuidePill(ctx, tx, ty - 40, '① 点空水丢白米聚蓝鱼', '#2056c2', 'down');
      return;
    }

    // Step 2: bait is in water — animated STRAIGHT-LINE slash ghost guide (dashed line + moving ink cursor across target group!)
    if (!g.vortexed && sim.baits.length > 0) {
      var bestBait = sim.baits[0];
      for (var bi = 1; bi < sim.baits.length; bi++) {
        if (sim.baits[bi].orbitCount > bestBait.orbitCount) bestBait = sim.baits[bi];
      }
      var bx = bestBait.x;
      var by = bestBait.y;
      var ready = bestBait.boiling || bestBait.orbitCount >= 2 || bestBait.age >= 0.22;

      if (ready) {
        // Strictly straight-line slash path through the bait & fish cluster (NEVER curved / circle!)
        var sx = clamp(bx - 64, 24, POND_W - 24);
        var sy = clamp(by + 34, 96, POND_H - 36);
        var ex = clamp(bx + 64, 24, POND_W - 24);
        var ey = clamp(by - 34, 96, POND_H - 36);
        var cycle = (t * 0.92) % 1;
        // Smooth ease-out glide across 0..0.78 then brief pause at end before looping
        var moveT = cycle < 0.78 ? (cycle / 0.78) : 1;
        var eased = 1 - Math.pow(1 - moveT, 2.2);
        var dotX = sx + (ex - sx) * eased;
        var dotY = sy + (ey - sy) * eased;
        var tailT = Math.max(0, eased - 0.34);
        var tailX = sx + (ex - sx) * tailT;
        var tailY = sy + (ey - sy) * tailT;
        var ang = Math.atan2(ey - sy, ex - sx);

        ctx.save();
        // Translucent ink-wash straight corridor glow
        ctx.strokeStyle = 'rgba(246, 239, 224, 0.22)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Crisp animated straight dashed slash guide line
        ctx.strokeStyle = 'rgba(255, 248, 212, 0.92)';
        ctx.lineWidth = 3.0;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 28;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        // Trailing calligraphic ink-wash slash wake behind the gliding hand
        if (moveT > 0.04 && cycle < 0.88) {
          var wakeAlpha = cycle < 0.78 ? 0.82 : (1 - (cycle - 0.78) / 0.10) * 0.82;
          ctx.globalAlpha = wakeAlpha;
          ctx.strokeStyle = '#7bf5ff';
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(dotX, dotY);
          ctx.stroke();
          ctx.strokeStyle = '#fffdf4';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(dotX, dotY);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Start anchor ink dot
        ctx.fillStyle = '#fffdf4';
        ctx.strokeStyle = '#1b2224';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp arrowhead at end of straight slash guide
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillStyle = '#ffd147';
        ctx.strokeStyle = '#1b2224';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-5, -6.2);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 6.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.restore();

        // Moving ink-wash hand cursor gliding straight across the target group
        var handAlpha = cycle < 0.84 ? 1 : clamp(1 - (cycle - 0.84) / 0.16, 0, 1);
        ctx.save();
        ctx.globalAlpha = handAlpha;
        this._drawInkCursor(ctx, dotX + 2, dotY + 3, 0.35, -0.22);
        ctx.restore();

        var lbl2 = '② 直线划过鱼团爆涡（不用画圈）';
        var pillY2 = by < 146 ? by + 56 : by - 54;
        this._drawGuidePill(ctx, bx, pillY2, lbl2, '#c43726', by < 146 ? 'up' : 'down');
      } else {
        var pillYw = by < 130 ? by + 38 : by - 38;
        this._drawGuidePill(ctx, bx, pillYw, '蓝鱼聚拢中…准备直线划过！', '#2056c2', by < 130 ? 'up' : 'down');
      }
      return;
    }

    // Step 3: first vortex triggered! Guide player to tap/scoop the isolated golden-ring Real Koi!
    if (!g.rescued) {
      var koi = null;
      for (var ki = 0; ki < sim.entities.length; ki++) {
        if (sim.entities[ki].alive && sim.entities[ki].type === 'koi') {
          koi = sim.entities[ki];
          break;
        }
      }
      if (koi && koi.diveTimer <= 0) {
        var kyAbove = koi.y >= 136;
        var pillY3 = kyAbove ? koi.y - 42 : koi.y + 42;
        if (koi.cleanSolo || koi.shieldTimer > 0) {
          var kp = (t * 1.6) % 1;
          var kTap = Math.max(0, Math.sin(t * 5.6));
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 209, 71, ' + (0.9 * (1 - kp)).toFixed(3) + ')';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(koi.x, koi.y, 24 + kp * 22, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          this._drawInkCursor(ctx, koi.x + 8, koi.y + 6 + (1 - kTap) * 7, kTap, -0.28);
          this._drawGuidePill(ctx, koi.x, pillY3, '③ 点金环活人直接入篓！', '#c45616', kyAbove ? 'down' : 'up');
        } else {
          this._drawGuidePill(ctx, koi.x, pillY3, '蓝鱼太挤！点远处空水丢米引开', '#c43726', kyAbove ? 'down' : 'up');
        }
      }
    }
  };

  CyberPondRender.prototype._drawSwipeStrokeAndCursor = function (ctx, sim) {
    // Tapered calligraphic water-blade swipe ribbon (0.22 -> 1.0) + sharp leading wave-crest chevron!
    var pts = sim.strokeTrail;
    var n = pts.length;
    if (n >= 2) {
      var a = clamp(sim.strokeFadeTimer / 0.34, 0, 1);
      var hasFairyNet = sim.hasResonance('R_S1_S6');
      var isGold = sim.feverTimer > 0 || hasFairyNet;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (var i = 1; i < n; i++) {
        var frac = i / (n - 1);
        var taper = 0.22 + frac * 0.78;
        var p0 = pts[i - 1];
        var p1 = pts[i];

        ctx.globalAlpha = a * (0.28 + frac * 0.44);
        ctx.strokeStyle = isGold ? '#ffd147' : '#6cf5ff';
        ctx.lineWidth = (hasFairyNet ? 16.5 : 14.5) * taper;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        if (hasFairyNet) {
          ctx.globalAlpha = a * (0.42 + frac * 0.42);
          ctx.strokeStyle = '#7bf5e2';
          ctx.lineWidth = 9.0 * taper;
          ctx.stroke();
        }

        ctx.globalAlpha = a * (0.45 + frac * 0.52);
        ctx.strokeStyle = isGold ? '#fff8d4' : '#f7ffff';
        ctx.lineWidth = 5.0 * taper;
        ctx.stroke();
      }

      // Crisp leading wave-crest chevron arrow at tip!
      var tip = pts[n - 1];
      var prev = pts[n - 2];
      var tipAng = Math.atan2(tip.y - prev.y, tip.x - prev.x);
      ctx.translate(tip.x, tip.y);
      ctx.rotate(tipAng);
      ctx.globalAlpha = a * 0.94;
      ctx.fillStyle = isGold ? '#fff4b0' : '#f5ffff';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-4.5, -6);
      ctx.lineTo(-1, 0);
      ctx.lineTo(-4.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    var st = sim.inputState;
    if (st.active && st.isTouch && st.mode === 'swiping') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 253, 244, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(st.aimX, st.aimY, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (sim.mode === 'playing' && sim.hoverPond && sim.hoverPond.active && !st.active && typeof sim.classifyTapPreview === 'function') {
      var hx = sim.hoverPond.x;
      var hy = sim.hoverPond.y;
      var hKind = sim.classifyTapPreview(hx, hy);
      ctx.save();
      if (hKind === 'koi') {
        ctx.strokeStyle = 'rgba(255, 214, 82, 0.88)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(hx, hy, 12, 0, Math.PI * 2);
        ctx.stroke();
      } else if (hKind === 'vortex') {
        ctx.strokeStyle = 'rgba(122, 245, 255, 0.88)';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(hx, hy, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (hKind === 'koi-guard') {
        ctx.strokeStyle = 'rgba(210, 248, 255, 0.50)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(hx, hy, 9, 0, Math.PI * 2);
        ctx.stroke();
      } else if (hKind === 'water') {
        ctx.strokeStyle = 'rgba(255, 253, 244, 0.42)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(hx, hy, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (sim.cursor.visible && sim.mode === 'playing') {
      var cx = sim.cursor.x;
      var cy = sim.cursor.y;
      ctx.save();
      ctx.strokeStyle = sim.swipeCooldown > 0 ? 'rgba(255, 190, 120, 0.7)' : '#fffdf4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();

      var ang = Math.atan2(sim.cursor.dirY, sim.cursor.dirX);
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffd147';
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(14, -4.5);
      ctx.lineTo(14, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawParticlesAndFlyingProps = function (ctx, sim) {
    for (var i = 0; i < sim.particles.length; i++) {
      var p = sim.particles[i];
      if (!p.active) continue;
      var a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'chip') {
        ctx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
      } else if (p.kind === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (var j = 0; j < sim.flyingProps.length; j++) {
      var fp = sim.flyingProps[j];
      if (!fp.active) continue;
      var fa = clamp(fp.life / fp.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, fa * 1.4);

      ctx.fillStyle = 'rgba(11, 34, 42, 0.34)';
      ctx.beginPath();
      ctx.ellipse(fp.x, fp.y + 4, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(fp.x, fp.y - fp.z * 0.42);
      ctx.rotate(fp.rot);
      var sc = 1 + fp.z * 0.004;
      ctx.scale(sc, sc);

      if (fp.kind === 'mask') {
        ctx.fillStyle = '#e0cf90';
        ctx.strokeStyle = '#5c5133';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1b2224';
        ctx.beginPath();
        ctx.arc(2.2, -3.8, 2.1, 0, Math.PI * 2);
        ctx.arc(2.2, 3.8, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6efe0';
        ctx.fillRect(-9, -2, 4, 4);
      } else if (fp.kind === 'paperclip') {
        ctx.strokeStyle = '#f2f7fc';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(-8, -3.5);
        ctx.lineTo(8, -3.5);
        ctx.arc(8, 0, 3.5, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.lineTo(-6, 3.5);
        ctx.arc(-6, 0.7, 2.8, Math.PI * 0.5, Math.PI * 1.5);
        ctx.lineTo(5, -1.5);
        ctx.stroke();
      } else {
        ctx.fillStyle = fp.color;
        ctx.strokeStyle = '#1b3668';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-6, -4);
        ctx.lineTo(7, -2);
        ctx.lineTo(2, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawStampsAndTexts = function (ctx, sim) {
    for (var s = 0; s < sim.stamps.length; s++) {
      var st = sim.stamps[s];
      var p = 1 - st.life / st.maxLife;
      var pop = p < 0.14 ? 1.55 - (p / 0.14) * 0.55 : 1.0;
      var alpha = st.life < 0.25 ? st.life / 0.25 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(st.x, st.y);
      ctx.rotate(st.rot);
      ctx.scale(pop, pop);

      ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(st.text).width;
      var bw = tw + 20;
      var bh = 30;

      ctx.fillStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 3;
      ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
      ctx.lineWidth = 1;
      ctx.strokeRect(-bw * 0.5 + 3, -bh * 0.5 + 3, bw - 6, bh - 6);

      ctx.fillStyle = st.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.text, 0, 1);
      ctx.restore();
    }

    for (var f = 0; f < sim.floatingTexts.length; f++) {
      var ft = sim.floatingTexts[f];
      if (!ft.active) continue;
      var fa = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.font = '900 ' + Math.round(13 * ft.scale) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#0b222a';
      ctx.lineWidth = 3.2;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawFloodSeepAndBanner = function (ctx, sim) {
    if (sim.flood >= 80 && sim.mode === 'playing') {
      var pulse = 0.5 + 0.5 * Math.sin(sim.time * (sim.flood >= 88 ? 12 : 6));
      var intensity = clamp((sim.flood - 80) / 20, 0, 1) * (0.28 + pulse * 0.34);
      ctx.strokeStyle = 'rgba(224, 54, 34, ' + intensity.toFixed(3) + ')';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, POND_W - 14, POND_H - 14);
    }

    if (sim.feverTimer > 0 && sim.mode === 'playing') {
      ctx.strokeStyle = 'rgba(255, 214, 82, ' + (0.55 + 0.3 * Math.sin(sim.time * 10)).toFixed(3) + ')';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, POND_W - 6, POND_H - 6);
    }

    // Upper 1/4 calligraphy silk-scroll wave banner with symmetric vermilion end-caps (y = 34..76, clears W1 Koi at y=128!)
    if (sim.bannerTimer > 0 && sim.mode === 'playing') {
      var ba = sim.bannerTimer < 0.35 ? sim.bannerTimer / 0.35 : 1;
      var slideY = (1 - ba) * -8;
      var bx = 30;
      var by = 34 + slideY;
      var bw = POND_W - 60;
      var bh = 42;

      ctx.save();
      ctx.globalAlpha = ba;

      // Subtle rice-paper scroll shadow
      ctx.fillStyle = 'rgba(11, 34, 42, 0.28)';
      ctx.fillRect(bx + 3, by + 3, bw, bh);

      // Rice-paper scroll plaque
      ctx.fillStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 2.0;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);

      // Symmetric vermilion scroll end-caps
      ctx.fillStyle = '#c43726';
      ctx.fillRect(bx + 3, by + 3, 4, bh - 6);
      ctx.fillRect(bx + bw - 7, by + 3, 4, bh - 6);

      ctx.fillStyle = '#1b2224';
      ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sim.bannerText, POND_W * 0.5, by + 15);

      ctx.fillStyle = '#c43726';
      ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(sim.bannerSub, POND_W * 0.5, by + 31);
      ctx.restore();
    }

    // One-time concise 1-line Wave 2+ Fake Koi (伪人) intro banner (non-blocking, clears wave banner cleanly!)
    if (sim.fakeToast && sim.fakeToast.timer > 0 && sim.mode === 'playing') {
      var ft = sim.fakeToast;
      var elapsed = ft.maxTimer - ft.timer;
      var fadeIn = Math.min(1, elapsed / 0.22);
      var fadeOut = ft.timer < 0.45 ? (ft.timer / 0.45) : 1;
      var ta = Math.min(fadeIn, fadeOut);
      var tx = 10;
      var tw = POND_W - 20;
      var th = 32;
      var ty = (sim.bannerTimer > 0 ? 80 : 30) + (1 - fadeIn) * -6;

      ctx.save();
      ctx.globalAlpha = ta;

      ctx.fillStyle = 'rgba(11, 26, 30, 0.34)';
      ctx.fillRect(tx + 2.5, ty + 2.5, tw, th);

      ctx.fillStyle = 'rgba(246, 239, 224, 0.96)';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2.0;
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeRect(tx, ty, tw, th);

      // Left compact vermilion badge with mini silver paperclip emblem
      ctx.fillStyle = '#c43726';
      ctx.fillRect(tx + 2.5, ty + 2.5, 22, th - 5);
      ctx.save();
      ctx.translate(tx + 13.5, ty + th * 0.5);
      ctx.rotate(-0.45);
      ctx.strokeStyle = '#f2f7fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4.5, -2.2);
      ctx.lineTo(4.5, -2.2);
      ctx.arc(4.5, 0, 2.2, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(-3.8, 2.2);
      ctx.arc(-3.8, 0.5, 1.8, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(3, -0.9);
      ctx.stroke();
      ctx.restore();

      var textCx = tx + 26 + (tw - 29) * 0.5;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b42b1c';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('伪人混入！看红虚环+「伪?」，旁丢白米拆穿', textCx, ty + th * 0.5 + 0.5);
      ctx.restore();
    }
  };

  // Carved Bamboo Water Level Ruler & Golden Fever Bar strictly below .hud-top!
  CyberPondRender.prototype._drawTopCurbGauges = function (ctx, sim, L, shX, shY) {
    if (sim.mode === 'title') return;
    var barW = L.pondPxW;
    var barH = L.barH;
    var x = L.pondX + shX;
    var y = L.gaugeY + shY;
    if (y < 4) return;

    ctx.fillStyle = '#e7dcc4';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.6;
    ctx.fillRect(x, y, barW * 0.64, barH);
    ctx.strokeRect(x, y, barW * 0.64, barH);

    var isTutFrozen = typeof sim._isTutorialWaterFrozen === 'function' && sim._isTutorialWaterFrozen();
    var isPickFrozen = sim.mode === 'pick';
    var floodFrac = clamp(sim.flood / 100, 0, 1);
    var fw = (barW * 0.64 - 2) * floodFrac;
    ctx.fillStyle = (isTutFrozen || isPickFrozen)
      ? '#2e8f8a'
      : (sim.flood >= 88
        ? (Math.floor(sim.time * 10) % 2 === 0 ? '#d92f1e' : '#ff6b4a')
        : (sim.flood >= 72 ? '#e06624' : '#2e72f5'));
    ctx.fillRect(x + 1, y + 1, fw, barH - 2);

    var mark72 = x + (barW * 0.64) * 0.72;
    ctx.fillStyle = '#ffd147';
    ctx.fillRect(mark72 - 1, y - 1, 2, barH + 2);

    // High-contrast adaptive ink + crisp halo stroke so dark-red flood bar NEVER swallows text!
    ctx.save();
    ctx.lineJoin = 'round';
    var fLabel = isPickFrozen
      ? ('水位 ' + Math.round(sim.flood) + '% · 择签冻结')
      : (isTutFrozen
        ? '水位 0% · 教学护堤'
        : ('水位 ' + Math.round(sim.flood) + '%' + (sim.flood >= 72 ? ' 险沸×1.5' : '')));
    var gaugeFontPx = L.isDesktopPavilion
      ? (L.isCompactDesktop ? 12 : (barH >= 25 ? 14 : 13))
      : (barW < 260 ? 9.5 : 10.5);
    ctx.font = '800 ' + gaugeFontPx + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (sim.flood >= 72) {
      ctx.strokeStyle = 'rgba(22, 16, 14, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.strokeText(fLabel, x + 5, y + barH * 0.5 + 0.5);
      ctx.fillStyle = '#fffdf4';
      ctx.fillText(fLabel, x + 5, y + barH * 0.5 + 0.5);
    } else {
      ctx.strokeStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.lineWidth = 2.8;
      ctx.strokeText(fLabel, x + 5, y + barH * 0.5 + 0.5);
      ctx.fillStyle = '#141b1d';
      ctx.fillText(fLabel, x + 5, y + barH * 0.5 + 0.5);
    }

    var fx = x + barW * 0.66;
    var fBarW = barW * 0.34;
    ctx.fillStyle = '#21353a';
    ctx.fillRect(fx, y, fBarW, barH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(fx, y, fBarW, barH);

    var fvFrac = clamp(sim.fever / 100, 0, 1);
    ctx.fillStyle = sim.feverTimer > 0 ? '#ffe066' : (sim.flood >= 72 ? '#ff9f2e' : '#f2bd3b');
    ctx.fillRect(fx + 1, y + 1, (fBarW - 2) * fvFrac, barH - 2);

    // High-contrast adaptive text so bright-yellow fever bar NEVER swallows white text!
    var fvLabel = sim.feverTimer > 0 ? '黄金沸塘!' : '沸腾 ' + Math.round(sim.fever) + '%';
    ctx.textAlign = 'center';
    if (sim.feverTimer > 0) {
      ctx.strokeStyle = 'rgba(255, 250, 224, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(fvLabel, fx + fBarW * 0.5, y + barH * 0.5 + 0.5);
      ctx.fillStyle = '#2b1600';
      ctx.fillText(fvLabel, fx + fBarW * 0.5, y + barH * 0.5 + 0.5);
    } else {
      ctx.strokeStyle = 'rgba(16, 28, 32, 0.90)';
      ctx.lineWidth = 2.8;
      ctx.strokeText(fvLabel, fx + fBarW * 0.5, y + barH * 0.5 + 0.5);
      ctx.fillStyle = '#fffdf4';
      ctx.fillText(fvLabel, fx + fBarW * 0.5, y + barH * 0.5 + 0.5);
    }
    ctx.restore();
  };

  // Distinct Vermilion Resonance Seals stamped cleanly along pond bottom-left edge when synergies active!
  CyberPondRender.prototype._drawActiveResonanceSeals = function (ctx, sim, L, shX, shY) {
    if (sim.mode !== 'playing' || !sim.activeResonances || sim.activeResonances.length === 0) return;
    ctx.save();
    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < sim.activeResonances.length; i++) {
      var res = sim.getResonanceDef(sim.activeResonances[i]);
      if (!res) continue;
      var sx = L.pondX + 20 + i * 34 + shX;
      var sy = L.pondY + L.pondPxH - 14 + shY;

      ctx.fillStyle = 'rgba(246, 239, 224, 0.92)';
      ctx.fillRect(sx - 14, sy - 9, 28, 18);
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(sx - 14, sy - 9, 28, 18);
      ctx.fillStyle = '#c43726';
      ctx.fillText(res.seal, sx, sy + 0.5);
    }
    ctx.restore();
  };

  CyberPondRender.prototype._drawBottomLadleTray = function (ctx, sim, L) {
    if (sim.mode === 'title') return;
    var trayW = Math.min(L.pondPxW, 290);
    var trayH = L.trayH || 40;
    var tx = Math.round((this.vw - trayW) * 0.5);
    var maxY = this.vh - 90 - trayH;
    var ty = Math.min(L.trayY, maxY);
    var shakeX = sim.ladleShake > 0 ? Math.sin(sim.time * 55) * 4 : 0;

    ctx.save();
    ctx.translate(tx + shakeX, ty);

    ctx.fillStyle = sim.feverTimer > 0 ? '#fff6dc' : '#f6efe0';
    ctx.strokeStyle = sim.feverTimer > 0 ? '#c98617' : '#1b2224';
    ctx.lineWidth = 2;
    ctx.fillRect(0, 0, trayW, trayH);
    ctx.strokeRect(0, 0, trayW, trayH);

    ctx.fillStyle = '#1b2224';
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(sim.feverTimer > 0 ? '沸塘快勺' : '青花饭勺', 10, trayH * 0.5);

    var startX = 76;
    var gap = (trayW - 92) / 3;
    for (var i = 0; i < 3; i++) {
      var lx = startX + i * gap + 20;
      var ly = trayH * 0.5;
      var filled = i < sim.scoops;
      var filling = i === sim.scoops;
      this._drawPorcelainLadleIcon(ctx, lx, ly, 12.5, filled, filling ? sim.scoopTimer / 1.75 : 0, sim.feverTimer > 0);
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawPorcelainLadleIcon = function (ctx, x, y, r, filled, fillFrac, isFever) {
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = '#754e24';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 0.4);
    ctx.lineTo(r * 1.65, -r * 1.05);
    ctx.stroke();

    ctx.fillStyle = filled ? '#f7fbff' : '#d5ccb8';
    ctx.strokeStyle = isFever ? '#c98617' : '#2056c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (filled) {
      ctx.fillStyle = isFever ? '#fff6c7' : '#fffdf4';
      ctx.strokeStyle = '#c4b89d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isFever ? '#c98617' : '#2056c2';
      ctx.beginPath();
      ctx.arc(-r * 0.72, 0, 1.4, 0, Math.PI * 2);
      ctx.arc(0, r * 0.72, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (fillFrac > 0) {
      ctx.strokeStyle = isFever ? '#e89d14' : '#2e72f5';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamp(fillFrac, 0, 1));
      ctx.stroke();
    }

    ctx.restore();
  };

  // ==================== DESKTOP CELADON TEA-PAVILION SIDE LEDGERS ====================

  CyberPondRender.prototype._drawPavilionFrame = function (ctx, x, y, w, h, isFever) {
    // Lithograph drop shadow
    ctx.fillStyle = 'rgba(20, 28, 30, 0.24)';
    ctx.fillRect(x + 5, y + 6, w, h);

    // Warm Xuan-paper ledger surface
    ctx.fillStyle = isFever ? '#fbf3df' : '#f4ecd8';
    ctx.fillRect(x, y, w, h);

    // Subtle paper grain rules (cached-cheap spaced hairlines)
    ctx.fillStyle = 'rgba(27, 34, 36, 0.025)';
    for (var ly = y + 12; ly < y + h - 8; ly += 14) {
      ctx.fillRect(x + 6, ly, w - 12, 1);
    }

    // Outer crisp ink frame + inner celadon porcelain double hairline
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);

    ctx.strokeStyle = isFever ? 'rgba(201, 134, 23, 0.65)' : 'rgba(46, 109, 113, 0.48)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    // Corner celadon bracket ticks
    ctx.strokeStyle = isFever ? '#c98617' : '#1b4349';
    ctx.lineWidth = 2;
    var cs = 10;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5 + cs); ctx.lineTo(x + 5, y + 5); ctx.lineTo(x + 5 + cs, y + 5);
    ctx.moveTo(x + w - 5 - cs, y + 5); ctx.lineTo(x + w - 5, y + 5); ctx.lineTo(x + w - 5, y + 5 + cs);
    ctx.moveTo(x + 5, y + h - 5 - cs); ctx.lineTo(x + 5, y + h - 5); ctx.lineTo(x + 5 + cs, y + h - 5);
    ctx.moveTo(x + w - 5 - cs, y + h - 5); ctx.lineTo(x + w - 5, y + h - 5); ctx.lineTo(x + w - 5, y + h - 5 - cs);
    ctx.stroke();
  };

  CyberPondRender.prototype._drawKeycap = function (ctx, x, y, text, accentBg, accentFg) {
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    var tw = Math.ceil(ctx.measureText(text).width);
    var bw = Math.max(24, tw + 12);
    var bh = 21;
    ctx.fillStyle = accentBg || '#e7dcc4';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = 'rgba(27, 34, 36, 0.2)';
    ctx.fillRect(x + 1, y + bh - 2, bw - 2, 2);
    ctx.fillStyle = accentFg || '#1b2224';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + bw * 0.5, y + bh * 0.5 + 0.5);
    return bw;
  };

  CyberPondRender.prototype._drawDesktopLeftPavilion = function (ctx, sim, L) {
    var P = L.leftPanel;
    var pad = P.pad;
    var compact = L.isCompactDesktop;
    var isFever = sim.feverTimer > 0;
    var ix = P.x + pad;
    var iw = P.w - pad * 2;

    ctx.save();
    this._drawPavilionFrame(ctx, P.x, P.y, P.w, P.h, isFever);

    // 1. Header Plaque: 「青花米缸」 + Scoops status pill
    var headH = compact ? 30 : 38;
    var headY = P.y + pad;
    ctx.fillStyle = '#1b4349';
    ctx.fillRect(ix, headY, iw, headH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(ix, headY, iw, headH);

    ctx.fillStyle = '#f6efe0';
    ctx.font = '900 ' + (compact ? 14 : 16) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('青花米缸', ix + 12, headY + headH * 0.5 + 0.5);

    var pillW = compact ? 82 : 96;
    var pillH = compact ? 22 : 26;
    var pillX = ix + iw - pillW - 6;
    var pillY = headY + (headH - pillH) * 0.5;
    ctx.fillStyle = isFever ? '#ffe066' : (sim.scoops === 0 ? '#f6d2c9' : '#f6efe0');
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = isFever ? '#975a00' : '#1b2224';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = isFever ? '#5c3300' : (sim.scoops === 0 ? '#b42b1c' : '#2056c2');
    ctx.font = '900 ' + (compact ? 12 : 13.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isFever ? '沸塘快勺!' : ('余勺 ' + sim.scoops + '/3'), pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);

    // 2. Bottom Controls & Rules Ledger («清塘手札») — reserve height first so Vat Well gets maximum vertical room!
    var guideH = compact ? 132 : (P.h >= 760 ? 252 : 226);
    var guideY = P.y + P.h - pad - guideH;

    // 3. Recessed Blue-and-White Rice Vat & Ladle Well
    var wellY = headY + headH + (compact ? 8 : 12);
    var wellH = Math.max(150, guideY - wellY - (compact ? 8 : 12));
    ctx.fillStyle = '#e8dfc9';
    ctx.fillRect(ix, wellY, iw, wellH);
    ctx.strokeStyle = 'rgba(27, 67, 73, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix, wellY, iw, wellH);

    // Center [rice vat + bamboo ladle rack] cleanly inside recessed well (matches right basket symmetry!)
    var vatCx = ix + iw * 0.5;
    var shakeX = sim.ladleShake > 0 ? Math.sin(sim.time * 55) * 4 : 0;
    var ladleR = compact ? 12 : 15;
    var ladleGapFromVat = compact ? 22 : 30;
    var captionReserve = compact ? 8 : 26;
    var usableWellH = wellH - captionReserve - 16;
    var maxVatByH = Math.floor((usableWellH - ladleGapFromVat - ladleR - 8) * 0.5);
    var maxVatByW = Math.floor(iw * 0.35);
    var vatR = Math.round(clamp(Math.min(maxVatByH, maxVatByW), 44, 94));
    var assemblyH = vatR * 2 + ladleGapFromVat + ladleR + 4;
    var assemblyTop = wellY + 8 + Math.max(0, Math.round((usableWellH - assemblyH) * 0.5));
    var vatCy = assemblyTop + vatR;

    ctx.save();
    ctx.translate(vatCx + shakeX, vatCy);

    // Shadow
    ctx.fillStyle = 'rgba(20, 28, 30, 0.22)';
    ctx.beginPath();
    ctx.arc(4, 6, vatR + 4, 0, Math.PI * 2);
    ctx.fill();

    // Outer porcelain rim
    ctx.fillStyle = '#f5f9fc';
    ctx.strokeStyle = '#1b3668';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, vatR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cobalt decorative band
    ctx.strokeStyle = '#245fd1';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, vatR - 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#245fd1';
    for (var pd = 0; pd < 16; pd++) {
      var pda = (pd / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(pda) * (vatR - 3.5), Math.sin(pda) * (vatR - 3.5), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rice mound interior
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.arc(0, 0, vatR - 13, 0, Math.PI * 2);
    ctx.fill();

    var innerR = Math.max(14, vatR - 19);
    for (var g = 0; g < 44; g++) {
      var frac = Math.sqrt((g + 0.5) / 44);
      var ga = g * 2.39996;
      var gx = Math.cos(ga) * frac * innerR;
      var gy = Math.sin(ga) * frac * innerR;
      ctx.fillStyle = g % 3 === 0 ? '#ede3cc' : '#f7f1e0';
      ctx.strokeStyle = 'rgba(138, 124, 98, 0.35)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 4.0, 2.1, ga + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Rising steamed-rice aroma wisps
    ctx.strokeStyle = isFever ? 'rgba(255, 224, 118, 0.7)' : 'rgba(255, 253, 246, 0.62)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (var st = 0; st < 3; st++) {
      var stPhase = (sim.time * 0.85 + st * 0.33) % 1;
      var sx = (st - 1) * (vatR * 0.28) + Math.sin(sim.time * 2.2 + st * 2) * 4;
      var sy = -stPhase * (vatR * 0.55);
      ctx.save();
      ctx.globalAlpha = Math.sin(stPhase * Math.PI) * 0.72;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 10);
      ctx.quadraticCurveTo(sx + 5, sy + 3, sx - 2, sy - 6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Bamboo ladle rack & 3 porcelain ladles inside well
    var ladleY = vatCy + vatR + ladleGapFromVat;
    var rackW = Math.min(iw - 28, Math.max(172, vatR * 2.15));
    ctx.fillStyle = '#d8b778';
    ctx.strokeStyle = '#5c3e16';
    ctx.lineWidth = 1.6;
    ctx.fillRect(vatCx - rackW * 0.5, ladleY + ladleR - 2, rackW, 5);
    ctx.strokeRect(vatCx - rackW * 0.5, ladleY + ladleR - 2, rackW, 5);

    var ladleGap = Math.min(62, rackW * 0.31);
    for (var i = 0; i < 3; i++) {
      var lx = vatCx + (i - 1) * ladleGap;
      this._drawPorcelainLadleIcon(ctx, lx, ladleY, ladleR, i < sim.scoops, i === sim.scoops ? sim.scoopTimer / 1.75 : 0, isFever);
    }

    // Refill status micro-caption under rack (readable 12.5-13px!)
    if (!compact) {
      var refillTxt = isFever
        ? '沸塘暴走：无限快勺连投！'
        : (sim.scoops >= 3
          ? '满勺待发 · 点空水丢白米聚蓝鱼'
          : ('添米中 ' + Math.round((sim.scoopTimer / 1.75) * 100) + '% · 直线划过鱼团爆涡'));
      ctx.fillStyle = isFever ? '#975a00' : '#3d4a4c';
      ctx.font = '800 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(refillTxt, vatCx, wellY + wellH - 13);
    }

    // 4. Framed 「清塘手札」 Desktop Controls & Quick-Rule Card
    ctx.fillStyle = '#fbf6e8';
    ctx.fillRect(ix, guideY, iw, guideH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(ix, guideY, iw, guideH);

    // Card header bar
    var ghH = compact ? 24 : 30;
    ctx.fillStyle = '#e7dcc4';
    ctx.fillRect(ix + 1, guideY + 1, iw - 2, ghH);
    ctx.strokeStyle = '#d4c5a5';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ix + 1, guideY + ghH);
    ctx.lineTo(ix + iw - 1, guideY + ghH);
    ctx.stroke();

    ctx.fillStyle = '#1b4349';
    ctx.font = '900 ' + (compact ? 12.5 : 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('清塘手札 · 键鼠操作', ix + 10, guideY + ghH * 0.5 + 0.5);

    if (compact) {
      var cy0 = guideY + ghH + 17;
      ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#1b2224';
      ctx.fillText('• 左键点空水丢米  • 拖拽/右键划过爆涡', ix + 10, cy0);
      ctx.fillText('• 点/划金环捞活人  • 伪人旁丢米拆穿', ix + 10, cy0 + 24);
      ctx.fillStyle = '#2e6d71';
      ctx.fillText('键位: WASD移位  空格丢米  K划水  1-3选签', ix + 10, cy0 + 50);
      ctx.fillText('快捷: P暂停  M静音', ix + 10, cy0 + 74);
    } else {
      var rows = [
        { tag: '点空水', bg: '#2056c2', fg: '#fffdf4', desc: '丢白米聚蓝鱼，同点续米升级' },
        { tag: '直线划', bg: '#1b4349', fg: '#fffdf4', desc: '划过鱼团爆涡（右键直划）' },
        { tag: '点金环', bg: '#c45616', fg: '#fffdf4', desc: '落单活人即入篓，防误捞伪人' }
      ];
      var ry = guideY + ghH + 12;
      var rowStep = guideH >= 245 ? 39 : 34;
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var kw = this._drawKeycap(ctx, ix + 10, ry, row.tag, row.bg, row.fg);
        ctx.fillStyle = '#1b2224';
        ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(row.desc, ix + 10 + kw + 8, ry + 11);
        ry += rowStep;
      }

      // Dashed ink divider before keyboard shortcuts
      var divY = guideY + guideH - (guideH >= 245 ? 82 : 76);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(27, 34, 36, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ix + 10, divY);
      ctx.lineTo(ix + iw - 10, divY);
      ctx.stroke();
      ctx.restore();

      // Evenly distributed 3-column keyboard shortcut keycaps (reset textAlign='left' after each keycap!)
      var keyRows = [
        [{ k: 'WASD', lbl: '移位' }, { k: '空格', lbl: '丢米' }, { k: 'K', lbl: '划水' }],
        [{ k: '1-3', lbl: '选签' }, { k: 'P', lbl: '暂停' }, { k: 'M', lbl: '静音' }]
      ];
      var colW = Math.floor((iw - 20) / 3);
      for (var kr = 0; kr < keyRows.length; kr++) {
        var rowY = divY + 10 + kr * 31;
        for (var kc = 0; kc < keyRows[kr].length; kc++) {
          var item = keyRows[kr][kc];
          var cellX = ix + 10 + kc * colW;
          var kwItem = this._drawKeycap(ctx, cellX, rowY, item.k);
          ctx.fillStyle = '#3d4a4c';
          ctx.font = '800 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.lbl, cellX + kwItem + 6, rowY + 11);
        }
      }
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawDesktopRightPavilion = function (ctx, sim, L) {
    var P = L.rightPanel;
    var pad = P.pad;
    var compact = L.isCompactDesktop;
    var isFever = sim.feverTimer > 0;
    var ix = P.x + pad;
    var iw = P.w - pad * 2;

    ctx.save();
    this._drawPavilionFrame(ctx, P.x, P.y, P.w, P.h, isFever);

    // 1. Top Telemetry & Control Slot (hosts DOM .hud-top during playing, or calm crest plaque on title/menus!)
    var hudSlotH = P.hudSlotH || (compact ? 86 : 114);
    var slotDivY = P.y + hudSlotH;

    if (sim.mode !== 'playing') {
      // Calm ceramic title ledger header while .hud-top is hidden
      var plY = P.y + pad;
      var plH = hudSlotH - pad - 10;
      ctx.fillStyle = '#1b4349';
      ctx.fillRect(ix, plY, iw, plH);
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(ix, plY, iw, plH);

      ctx.fillStyle = '#f6efe0';
      ctx.font = '900 ' + (compact ? 15 : 17) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('清塘水产簿', ix + 14, plY + plH * 0.36);

      ctx.fillStyle = '#b9dcd8';
      ctx.font = '700 ' + (compact ? 12 : 13) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      var subNote = sim.bestScore > 0
        ? ('历史最高：' + sim.bestScore.toLocaleString('zh-CN') + ' 分')
        : '青瓷水产 · 活人存证局';
      ctx.fillText(subNote, ix + 14, plY + plH * 0.70);

      // Mini vermilion seal on right
      ctx.save();
      ctx.translate(ix + iw - 34, plY + plH * 0.5);
      ctx.rotate(-0.12);
      ctx.fillStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.fillRect(-20, -13, 40, 26);
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -13, 40, 26);
      ctx.fillStyle = '#c43726';
      ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('存证', 0, 1);
      ctx.restore();
    }

    // Divider line below top HUD slot
    ctx.strokeStyle = 'rgba(27, 67, 73, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ix, slotDivY);
    ctx.lineTo(ix + iw, slotDivY);
    ctx.stroke();

    // 2. Bottom Active Slips & Wave Telemetry Box (reserve height first)
    var ledgerH = compact ? 122 : (P.h >= 760 ? 226 : 198);
    var ledgerY = P.y + P.h - pad - ledgerH;

    // 3. Recessed Living Fish Basket Well
    var wellY = slotDivY + (compact ? 8 : 12);
    var wellH = Math.max(150, ledgerY - wellY - (compact ? 8 : 12));
    ctx.fillStyle = '#e8dfc9';
    ctx.fillRect(ix, wellY, iw, wellH);
    ctx.strokeStyle = 'rgba(27, 67, 73, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix, wellY, iw, wellH);

    // Basket Title Tag at top of well
    var tagH = compact ? 24 : 28;
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(ix + 10, wellY + 8, iw - 20, tagH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix + 10, wellY + 8, iw - 20, tagH);

    ctx.fillStyle = '#a6410c';
    ctx.font = '900 ' + (compact ? 12.5 : 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('活水鱼篓', ix + 20, wellY + 8 + tagH * 0.5 + 0.5);

    ctx.fillStyle = '#1b2224';
    ctx.textAlign = 'right';
    ctx.fillText('已入篓 ' + sim.rescuedKoi.length + ' 条', ix + iw - 20, wellY + 8 + tagH * 0.5 + 0.5);

    var bCx = ix + iw * 0.5;
    var availBasketH = wellH - tagH - 22;
    var basketR = Math.round(clamp(Math.min(availBasketH * 0.45, iw * 0.36), 44, 92));
    var bCy = Math.round(wellY + 12 + tagH + availBasketH * 0.5);

    ctx.save();
    ctx.translate(bCx, bCy);

    // Shadow
    ctx.fillStyle = 'rgba(20, 28, 30, 0.24)';
    ctx.beginPath();
    ctx.arc(4, 6, basketR + 4, 0, Math.PI * 2);
    ctx.fill();

    // Woven bamboo rim
    ctx.fillStyle = '#d8b778';
    ctx.strokeStyle = '#4f3615';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, basketR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 62, 22, 0.45)';
    ctx.lineWidth = 1.6;
    for (var bw = 0; bw < 20; bw++) {
      var ba = (bw / 20) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ba) * (basketR - 9), Math.sin(ba) * (basketR - 9));
      ctx.lineTo(Math.cos(ba + 0.14) * basketR, Math.sin(ba + 0.14) * basketR);
      ctx.stroke();
    }

    // Clear celadon living water inside basket
    ctx.fillStyle = '#2d7076';
    ctx.strokeStyle = '#d8ece8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, basketR - 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Expanding living water ripples + fresh rescue golden splash
    ctx.strokeStyle = 'rgba(224, 252, 248, 0.34)';
    ctx.lineWidth = 1.5;
    var r1 = ((sim.time * 0.45) % 1) * (basketR - 14);
    var r2 = (((sim.time * 0.45) + 0.5) % 1) * (basketR - 14);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r1), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r2), 0, Math.PI * 2);
    ctx.stroke();

    if (sim.basketSplashTimer > 0) {
      var spP = 1 - sim.basketSplashTimer / 0.75;
      ctx.save();
      ctx.globalAlpha = 1 - spP;
      ctx.strokeStyle = '#ffd147';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + spP * (basketR - 16), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, basketR - 12, 0, Math.PI * 2);
    ctx.clip();

    // Drifting lotus petal
    ctx.fillStyle = 'rgba(246, 185, 188, 0.88)';
    ctx.beginPath();
    ctx.ellipse(
      -basketR * 0.36 + Math.sin(sim.time * 0.9) * 3,
      -basketR * 0.30 + Math.cos(sim.time * 0.7) * 2,
      5.5, 3.0, 0.6 + Math.sin(sim.time) * 0.15, 0, Math.PI * 2
    );
    ctx.fill();

    for (var k = 0; k < sim.rescuedKoi.length; k++) {
      var rk = sim.rescuedKoi[k];
      var rr = Math.min(rk.orbitR * 1.15, basketR - 22);
      var kx = Math.cos(rk.angle) * rr;
      var ky = Math.sin(rk.angle) * rr;
      var heading = rk.angle + (rk.speed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(heading);
      ctx.fillStyle = rk.isDragon ? '#ffe46b' : '#ff7b24';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.5, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd866';
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-16, -5 + Math.sin(rk.phase) * 2);
      ctx.lineTo(-12.5, Math.sin(rk.phase) * 1.2);
      ctx.lineTo(-16, 5 + Math.sin(rk.phase) * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (sim.rescuedKoi.length === 0) {
      ctx.fillStyle = 'rgba(246, 239, 224, 0.72)';
      ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('静候活人入篓', 0, 0);
    }
    ctx.restore();
    ctx.restore();

    // 4. Bottom Framed 「囊中竹签 · 塘情简报」 Ledger
    ctx.fillStyle = '#fbf6e8';
    ctx.fillRect(ix, ledgerY, iw, ledgerH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(ix, ledgerY, iw, ledgerH);

    var lhH = compact ? 24 : 30;
    ctx.fillStyle = '#e7dcc4';
    ctx.fillRect(ix + 1, ledgerY + 1, iw - 2, lhH);
    ctx.strokeStyle = '#d4c5a5';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ix + 1, ledgerY + lhH);
    ctx.lineTo(ix + iw - 1, ledgerY + lhH);
    ctx.stroke();

    ctx.fillStyle = '#1b4349';
    ctx.font = '900 ' + (compact ? 12.5 : 14) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('囊中竹签 · 塘情', ix + 10, ledgerY + lhH * 0.5 + 0.5);

    var def = sim.getWaveDef(sim.wave);
    ctx.fillStyle = '#a6410c';
    ctx.font = '800 ' + (compact ? 11.5 : 12.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(def.name, ix + iw - 10, ledgerY + lhH * 0.5 + 0.5);

    var bodyY = ledgerY + lhH + (compact ? 8 : 12);
    if (sim.ownedSlips && sim.ownedSlips.length > 0) {
      // Draw owned bamboo slips & active resonances in crisp 2-column chips!
      var cols = 2;
      var cGap = 8;
      var chipW = Math.floor((iw - 20 - cGap) / cols);
      var chipH = compact ? 24 : 28;
      var curY = bodyY;

      for (var sIdx = 0; sIdx < sim.ownedSlips.length; sIdx++) {
        var sl = sim.SLIPS[sim.ownedSlips[sIdx]];
        if (!sl) continue;
        var col = sIdx % cols;
        var rowIdx = Math.floor(sIdx / cols);
        var cxp = ix + 10 + col * (chipW + cGap);
        var cyp = curY + rowIdx * (chipH + 6);
        if (cyp + chipH > ledgerY + ledgerH - 28) break;
        ctx.fillStyle = '#1b4349';
        ctx.fillRect(cxp, cyp, chipW, chipH);
        ctx.strokeStyle = '#1b2224';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cxp, cyp, chipW, chipH);
        ctx.fillStyle = '#f6efe0';
        ctx.font = '800 ' + (compact ? 11.5 : 12.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sl.code + '·' + sl.name, cxp + chipW * 0.5, cyp + chipH * 0.5 + 0.5);
      }

      if (sim.activeResonances && sim.activeResonances.length > 0) {
        var resRows = Math.ceil(sim.ownedSlips.length / cols);
        var resY = curY + resRows * (chipH + 6) + 2;
        for (var rIdx = 0; rIdx < sim.activeResonances.length; rIdx++) {
          var resObj = sim.getResonanceDef(sim.activeResonances[rIdx]);
          if (!resObj || resY + chipH > ledgerY + ledgerH - 6) break;
          ctx.fillStyle = '#c43726';
          ctx.fillRect(ix + 10, resY, iw - 20, chipH);
          ctx.strokeStyle = '#1b2224';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(ix + 10, resY, iw - 20, chipH);
          ctx.fillStyle = '#fffaf0';
          ctx.font = '900 ' + (compact ? 12 : 13) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★共振·' + resObj.name, ix + iw * 0.5, resY + chipH * 0.5 + 0.5);
          resY += chipH + 6;
        }
      }
    } else {
      // Clear wave target & tactical tips before first bamboo slip is drafted
      var lineStep = compact ? 22 : 28;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1b2224';
      ctx.font = '800 ' + (compact ? 12.5 : 13.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      var goalTxt = def.hasBoss
        ? '本波目标：震碎扩音环 · 破塘王瓷甲'
        : ('本波目标：捞起 ' + def.koiQuota + ' 条金环真活人');
      ctx.fillText(goalTxt, ix + 12, bodyY + 10);

      ctx.fillStyle = '#3d4a4c';
      ctx.font = '700 ' + (compact ? 12 : 13) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('• 过波赠竹签，双签可激起共振奇效', ix + 12, bodyY + 10 + lineStep);
      ctx.fillText('• 水位 ≥72% 触发「险沸 ×1.5 分」', ix + 12, bodyY + 10 + lineStep * 2);
      if (!compact) {
        ctx.fillStyle = '#c43726';
        ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText('• 一划同时爆涡+捞活人＝清浊双绝!', ix + 12, bodyY + 10 + lineStep * 3);
      }
    }

    // Bottom live stats strip inside ledger
    if (!compact) {
      var stY = ledgerY + ledgerH - 28;
      ctx.strokeStyle = 'rgba(27, 34, 36, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ix + 10, stY - 4);
      ctx.lineTo(ix + iw - 10, stY - 4);
      ctx.stroke();

      ctx.fillStyle = '#505859';
      ctx.font = '800 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('清蓝鱼 ' + sim.stats.blueCleared + ' · 连吞极值 ' + sim.stats.maxSwallow, ix + 12, stY + 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#2e6d71';
      ctx.fillText('倍率 ×' + sim.multiplier, ix + iw - 12, stY + 10);
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawDesktopRiceVat = function (ctx, sim, L) {
    var cx = Math.round(L.pondX * 0.5);
    var cy = Math.round(L.pondY + L.pondPxH * 0.5);
    var maxVertR = Math.max(36, Math.round(this.vh * 0.145));
    var vatR = Math.min(72, maxVertR, Math.max(38, Math.round(L.pondX * 0.30)));
    var shakeX = sim.ladleShake > 0 ? Math.sin(sim.time * 55) * 4 : 0;

    ctx.save();
    ctx.translate(cx + shakeX, cy);

    ctx.fillStyle = 'rgba(20, 28, 30, 0.25)';
    ctx.beginPath();
    ctx.arc(5, 7, vatR + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f5f9fc';
    ctx.strokeStyle = '#1b3668';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, vatR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#245fd1';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, vatR - 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#245fd1';
    for (var pd = 0; pd < 12; pd++) {
      var pda = (pd / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(pda) * (vatR - 3.5), Math.sin(pda) * (vatR - 3.5), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.arc(0, 0, vatR - 13, 0, Math.PI * 2);
    ctx.fill();

    var innerR = Math.max(12, vatR - 19);
    for (var g = 0; g < 38; g++) {
      var frac = Math.sqrt((g + 0.5) / 38);
      var ga = g * 2.39996;
      var gx = Math.cos(ga) * frac * innerR;
      var gy = Math.sin(ga) * frac * innerR;
      ctx.fillStyle = g % 3 === 0 ? '#ede3cc' : '#f7f1e0';
      ctx.strokeStyle = 'rgba(138, 124, 98, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 3.8, 2.0, ga + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Delicate rising steamed-rice aroma wisps!
    var isFever = sim.feverTimer > 0;
    ctx.strokeStyle = isFever ? 'rgba(255, 224, 118, 0.65)' : 'rgba(255, 253, 246, 0.54)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (var st = 0; st < 3; st++) {
      var stPhase = (sim.time * 0.85 + st * 0.33) % 1;
      var sx = (st - 1) * (vatR * 0.28) + Math.sin(sim.time * 2.2 + st * 2) * 4;
      var sy = -stPhase * (vatR * 0.55);
      ctx.save();
      ctx.globalAlpha = Math.sin(stPhase * Math.PI) * 0.72;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 10);
      ctx.quadraticCurveTo(sx + 5, sy + 3, sx - 2, sy - 6);
      ctx.stroke();
      ctx.restore();
    }

    // Bamboo ladle spoon-rest rack beneath vat!
    var ladleR = vatR < 50 ? 10 : (vatR < 58 ? 11 : 13);
    var ladleY = vatR + (vatR < 50 ? 22 : (vatR < 58 ? 24 : 30));
    ctx.fillStyle = '#d8b778';
    ctx.strokeStyle = '#5c3e16';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-vatR * 0.92, ladleY + ladleR - 3, vatR * 1.84, 5);
    ctx.strokeRect(-vatR * 0.92, ladleY + ladleR - 3, vatR * 1.84, 5);

    for (var i = 0; i < 3; i++) {
      var lx = (i - 1) * Math.min(44, vatR * 0.68);
      this._drawPorcelainLadleIcon(ctx, lx, ladleY, ladleR, i < sim.scoops, i === sim.scoops ? sim.scoopTimer / 1.75 : 0, isFever);
    }

    var lblOff = vatR < 58 ? 30 : 36;
    ctx.fillStyle = '#f6efe0';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-52, -vatR - lblOff, 104, 24);
    ctx.strokeRect(-52, -vatR - lblOff, 104, 24);
    ctx.fillStyle = '#1b2224';
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('青花米缸 · ' + sim.scoops + '/3', 0, -vatR - lblOff + 12);

    ctx.restore();
  };

  CyberPondRender.prototype._drawDesktopRescueBasket = function (ctx, sim, L) {
    var rightSpace = this.vw - (L.pondX + L.pondPxW);
    var cx = Math.round(L.pondX + L.pondPxW + rightSpace * 0.5);
    var cy = Math.round(L.pondY + L.pondPxH * 0.5);
    var maxVertR = Math.max(36, Math.round(this.vh * 0.145));
    var basketR = Math.min(76, maxVertR, Math.max(40, Math.round(rightSpace * 0.30)));

    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = 'rgba(20, 28, 30, 0.25)';
    ctx.beginPath();
    ctx.arc(5, 7, basketR + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d8b778';
    ctx.strokeStyle = '#4f3615';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, basketR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(92, 62, 22, 0.45)';
    ctx.lineWidth = 1.6;
    for (var bw = 0; bw < 16; bw++) {
      var ba = (bw / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ba) * (basketR - 9), Math.sin(ba) * (basketR - 9));
      ctx.lineTo(Math.cos(ba + 0.14) * basketR, Math.sin(ba + 0.14) * basketR);
      ctx.stroke();
    }

    ctx.fillStyle = '#2d7076';
    ctx.strokeStyle = '#d8ece8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, basketR - 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Expanding living water ripples + fresh rescue golden celebration splash!
    ctx.strokeStyle = 'rgba(224, 252, 248, 0.32)';
    ctx.lineWidth = 1.4;
    var r1 = ((sim.time * 0.45) % 1) * (basketR - 14);
    var r2 = (((sim.time * 0.45) + 0.5) % 1) * (basketR - 14);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r1), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r2), 0, Math.PI * 2);
    ctx.stroke();

    if (sim.basketSplashTimer > 0) {
      var spP = 1 - sim.basketSplashTimer / 0.75;
      ctx.save();
      ctx.globalAlpha = 1 - spP;
      ctx.strokeStyle = '#ffd147';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + spP * (basketR - 16), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, basketR - 12, 0, Math.PI * 2);
    ctx.clip();

    // Drifting pink lotus petal floating on clear basket water!
    ctx.fillStyle = 'rgba(246, 185, 188, 0.86)';
    ctx.beginPath();
    ctx.ellipse(-basketR * 0.36 + Math.sin(sim.time * 0.9) * 3, -basketR * 0.30 + Math.cos(sim.time * 0.7) * 2, 5.2, 2.8, 0.6 + Math.sin(sim.time) * 0.15, 0, Math.PI * 2);
    ctx.fill();

    for (var i = 0; i < sim.rescuedKoi.length; i++) {
      var rk = sim.rescuedKoi[i];
      var rr = Math.min(rk.orbitR, basketR - 22);
      var kx = Math.cos(rk.angle) * rr;
      var ky = Math.sin(rk.angle) * rr;
      var heading = rk.angle + (rk.speed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(heading);
      ctx.fillStyle = rk.isDragon ? '#ffe46b' : '#ff7b24';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 4.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd866';
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(-14.5, -4.5 + Math.sin(rk.phase) * 2);
      ctx.lineTo(-11.5, Math.sin(rk.phase) * 1.2);
      ctx.lineTo(-14.5, 4.5 + Math.sin(rk.phase) * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (sim.rescuedKoi.length === 0) {
      ctx.fillStyle = 'rgba(246, 239, 224, 0.58)';
      ctx.font = '700 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('静候活人入篓', 0, 0);
    }
    ctx.restore();

    var bLblOff = basketR < 58 ? 30 : 36;
    ctx.fillStyle = '#f6efe0';
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-56, -basketR - bLblOff, 112, 24);
    ctx.strokeRect(-56, -basketR - bLblOff, 112, 24);
    ctx.fillStyle = '#a6410c';
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('活水鱼篓 · ' + sim.rescuedKoi.length + '条', 0, -basketR - bLblOff + 12);

    ctx.restore();
  };

  CyberPondRender.prototype._drawDesktopHint = function (ctx, L) {
    if (this.vh <= 440) return;
    var curb = L.curb;
    var y = Math.min(L.pondY + L.pondPxH + curb + 16, this.vh - 94);
    if (y < L.pondY + L.pondPxH + curb + 8) return;
    ctx.save();
    ctx.fillStyle = 'rgba(27, 34, 36, 0.78)';
    ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('点金环捞活人 · 点空水丢米 · 直线划过鱼团爆涡 · 右键直划 · WASD+空格/K · 1/2/3选签 · P暂停 · M静音', this.vw * 0.5, y);
    ctx.restore();
  };

  // ==================== OFF-SCREEN 280x210 POLAROID HIGHLIGHT DIRECTOR ====================

  CyberPondRender.prototype._capturePolaroid = function (snap) {
    var L = this.layout;
    var dpr = this.dpr;
    var hctx = this.highlightCtx;

    var cropLogW = 240;
    var cropLogH = 180;
    var cx = clamp(snap.x, cropLogW * 0.5, POND_W - cropLogW * 0.5);
    var cy = clamp(snap.y, cropLogH * 0.5, POND_H - cropLogH * 0.5);

    var sx = Math.round((L.pondX + (cx - cropLogW * 0.5) * L.pondScale) * dpr);
    var sy = Math.round((L.pondY + (cy - cropLogH * 0.5) * L.pondScale) * dpr);
    var sw = Math.max(16, Math.round(cropLogW * L.pondScale * dpr));
    var sh = Math.max(12, Math.round(cropLogH * L.pondScale * dpr));

    sx = clamp(sx, 0, Math.max(0, this.canvas.width - sw));
    sy = clamp(sy, 0, Math.max(0, this.canvas.height - sh));

    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.fillStyle = '#245c63';
    hctx.fillRect(0, 0, 280, 210);
    try {
      hctx.drawImage(this.canvas, sx, sy, sw, sh, 0, 0, 280, 210);
    } catch (_) {
      return;
    }

    hctx.strokeStyle = 'rgba(27, 34, 36, 0.30)';
    hctx.lineWidth = 6;
    hctx.strokeRect(3, 3, 274, 204);

    // Polaroid viewfinder corner brackets (┌ └ ┘)
    hctx.strokeStyle = 'rgba(255, 253, 244, 0.78)';
    hctx.lineWidth = 1.6;
    hctx.beginPath();
    hctx.moveTo(12, 22); hctx.lineTo(12, 12); hctx.lineTo(22, 12);
    hctx.moveTo(12, 188); hctx.lineTo(12, 198); hctx.lineTo(22, 198);
    hctx.moveTo(258, 198); hctx.lineTo(268, 198); hctx.lineTo(268, 188);
    hctx.stroke();

    hctx.save();
    hctx.translate(242, 26);
    hctx.rotate(-0.12);
    hctx.fillStyle = 'rgba(246, 239, 224, 0.9)';
    hctx.fillRect(-24, -12, 48, 24);
    hctx.strokeStyle = '#c43726';
    hctx.lineWidth = 2;
    hctx.strokeRect(-24, -12, 48, 24);
    hctx.fillStyle = '#c43726';
    hctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    hctx.textAlign = 'center';
    hctx.textBaseline = 'middle';
    hctx.fillText('实拍', 0, 1);
    hctx.restore();

    this.hasSnapshot = true;
  };

  CyberPondRender.prototype.paintPolaroidTo = function (destCanvas) {
    if (!destCanvas) return;
    var dctx = destCanvas.getContext('2d');
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, destCanvas.width, destCanvas.height);
    if (this.hasSnapshot) {
      dctx.drawImage(this.highlightCanvas, 0, 0, destCanvas.width, destCanvas.height);
    } else {
      this._capturePolaroid({ x: POND_W * 0.5, y: POND_H * 0.5 });
      dctx.drawImage(this.highlightCanvas, 0, 0, destCanvas.width, destCanvas.height);
    }
  };

  root.CyberPondRender = CyberPondRender;
})(typeof window !== 'undefined' ? window : globalThis);

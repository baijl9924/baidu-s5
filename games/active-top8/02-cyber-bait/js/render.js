/* Museum-grade Celadon Risograph Canvas2D Renderer + HighlightDirector (zero hot-loop shadowBlur / zero per-frame gradients) */
(function (root) {
  'use strict';

  var POND_W = 360;
  var POND_H = 480;
  var FONT_SERIF = '"PondSong", "Songti SC", "Noto Serif SC", "STSong", serif';
  var FONT_SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  var KOI_WIDTH = [2.9, 5.8, 7.3, 7.6, 7.0, 5.9, 4.6, 3.3, 2.2];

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

  function isImgReady(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  function drawImg(ctx, img, x, y, w, h) {
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, x, y, w, h);
    }
  }

  function CyberPondRender(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.vw = 390;
    this.vh = 844;
    this.dpr = 1;
    this.dprCap = 2;
    this._lastMode = 'title';
    this._lastSim = null;
    this.titleMap = { x: 0, y: 0, scale: 1 };
    this._koiCoatCache = {};
    this._bubMem = {};
    this.stoneTile = null;
    this.stonePattern = null;
    this.causticTile = null;
    this.causticPattern = null;
    this._courtyardVig = null;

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

    // Pure-JS HighlightDirector Polaroid state snapshot (zero offscreen canvas!)
    this.highlightSnap = null;
    this.hasSnapshot = false;

    this.waterBaseImages = [];
    this.sunsetOverlayImg = null;
    this.feverOverlayImg = null;

    this._loadBakedAssets();
  }

  CyberPondRender.prototype._loadImg = function (src, onLoad) {
    var img = new Image();
    img.decoding = 'async';
    if (onLoad) {
      img.onload = function () {
        if (img.naturalWidth > 0) onLoad(img);
      };
    }
    img.src = src;
    if (onLoad && img.complete && img.naturalWidth > 0) {
      onLoad(img);
    }
    return img;
  };

  CyberPondRender.prototype._loadBakedAssets = function () {
    var self = this;

    // 1. Jiangnan mossy bluestone courtyard tile (256x256)
    this.stoneTile = this._loadImg('./assets/baked/stone_tile.png', function (img) {
      self.stonePattern = self.ctx.createPattern(img, 'repeat');
    });

    // 2. Pre-baked 6 Wave Water + Celadon Tile Composite Backdrops (720x960)
    this.waterBaseImages = [
      this._loadImg('./assets/baked/water_base_0.jpg'),
      this._loadImg('./assets/baked/water_base_1.jpg'),
      this._loadImg('./assets/baked/water_base_2.jpg'),
      this._loadImg('./assets/baked/water_base_3.jpg'),
      this._loadImg('./assets/baked/water_base_4.jpg'),
      this._loadImg('./assets/baked/water_base_5.jpg')
    ];

    // 3. Pre-baked W4 Sunset Gold & Golden Fever Overlays (180x240)
    this.sunsetOverlayImg = this._loadImg('./assets/baked/sunset_overlay.png');
    this.feverOverlayImg = this._loadImg('./assets/baked/fever_overlay.png');

    // 4. Pre-baked radial glow sprites (zero hot-loop shadowBlur!)
    this.sprites = {
      darkHalo: this._loadImg('./assets/baked/glow_dark_halo.png'),
      goldGlow: this._loadImg('./assets/baked/glow_gold.png'),
      cyanGlow: this._loadImg('./assets/baked/glow_cyan.png'),
      lanternGlow: this._loadImg('./assets/baked/glow_lantern.png'),
      redGlow: this._loadImg('./assets/baked/glow_red.png'),
      limeGlow: this._loadImg('./assets/baked/glow_lime.png'),
      jadeGlow: this._loadImg('./assets/baked/glow_jade.png'),
      moonGlow: this._loadImg('./assets/baked/glow_moon.png')
    };

    // 5. High-DPR Pre-Baked Ink-Woodblock Lotus Sprites
    this.lotusSprites = {
      dayPlain: this._loadImg('./assets/baked/lotus_day_plain.png'),
      dayBud: this._loadImg('./assets/baked/lotus_day_bud.png'),
      nightPlain: this._loadImg('./assets/baked/lotus_night_plain.png'),
      nightBud: this._loadImg('./assets/baked/lotus_night_bud.png')
    };

    // 6. High-DPR Pre-Baked 2-Segment Articulated Blue/Fat Porcelain Bot Fish Sprites
    this.botSprites = {
      blueDayBody: this._loadImg('./assets/baked/bot_blue_day_body.png'),
      blueNightBody: this._loadImg('./assets/baked/bot_blue_night_body.png'),
      fatDayBody: this._loadImg('./assets/baked/bot_fat_day_body.png'),
      fatNightBody: this._loadImg('./assets/baked/bot_fat_night_body.png'),
      blueTail: this._loadImg('./assets/baked/bot_blue_tail.png'),
      fatTail: this._loadImg('./assets/baked/bot_fat_tail.png')
    };

    // 6b. High-DPR Pre-Baked Pufferfish, Paperclip Impostor, W6 Boss & W5 Influencer Sprites
    this.pufferSprites = {
      normal: this._loadImg('./assets/baked/puffer_normal.png'),
      arming: this._loadImg('./assets/baked/puffer_arming.png'),
      sour: this._loadImg('./assets/baked/puffer_sour.png'),
      cannon: this._loadImg('./assets/baked/puffer_cannon.png')
    };
    this.impostorSprites = {
      maskNormal: this._loadImg('./assets/baked/impostor_mask_normal.png'),
      maskStare: this._loadImg('./assets/baked/impostor_mask_stare.png'),
      maskMock: this._loadImg('./assets/baked/impostor_mask_mock.png'),
      paperclip: this._loadImg('./assets/baked/impostor_paperclip.png')
    };
    this.bossSprites = {
      body: this._loadImg('./assets/baked/boss_body.png'),
      bodyHurt: this._loadImg('./assets/baked/boss_body_hurt.png'),
      fluke: this._loadImg('./assets/baked/boss_fluke.png'),
      megaphone: this._loadImg('./assets/baked/boss_megaphone.png')
    };
    this.influencerSprites = {
      body: this._loadImg('./assets/baked/influencer_body.png'),
      tail: this._loadImg('./assets/baked/influencer_tail.png')
    };

    // 7. Pre-Baked Desktop Rice Vat & Woven Bamboo Basket Shell Sprites
    this.riceVatSprite = this._loadImg('./assets/baked/rice_vat.png');
    this.basketShellSprite = this._loadImg('./assets/baked/basket_shell.png');

    // 8. Pre-Baked Tileable Voronoi Water Caustics Texture (220x220)
    this.causticTile = this._loadImg('./assets/baked/caustic_tile.png', function (img) {
      self.causticPattern = self.ctx.createPattern(img, 'repeat');
    });
  };

  // Exact 2-pass curb-aware layout solver: guarantees top gauge >= hudBottom + 10px & bottom tray >= 90px clear!
  CyberPondRender.prototype.resize = function (vw, vh, dpr, hudBottomPx) {
    this.vw = Math.max(240, Math.round(vw));
    this.vh = Math.max(240, Math.round(vh));
    this.dpr = Math.min(dpr || 1, this.dprCap || 2);

    var newW = Math.round(this.vw * this.dpr);
    var newH = Math.round(this.vh * this.dpr);
    var sizeChanged = (this.canvas.width !== newW || this.canvas.height !== newH || !this._courtyardVig);
    if (sizeChanged) {
      this.canvas.width = newW;
      this.canvas.height = newH;
    }

    var isWide = this.vw >= 740 && this.vw > this.vh;
    var isDesktopPavilion = this.vw >= 960 && (this.vw / this.vh) >= 1.15;
    var isCompactDesktop = isDesktopPavilion && this.vh <= 560;
    var isShortLandscape = isWide && !isDesktopPavilion && this.vh <= 440;
    var hasMobileTray = !isDesktopPavilion && !isWide && this.vh >= 520;
    var mobileTrayH = this.vh <= 700 ? 36 : 38;
    var mobileTrayReserve = hasMobileTray ? (mobileTrayH + (this.vh <= 700 ? 3 : 7)) : 0;
    var topClearY = 58;

    var barH;
    var barGap;
    var curb;
    var scale = 1;
    var minPondY = 100;
    var botPad = 140;
    var availH = 300;
    var trayH = this.vh <= 680 ? 36 : 40;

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
      barH = isShortLandscape ? 14 : (this.vh <= 700 ? 16 : 18);
      barGap = isShortLandscape ? 3 : 4;
      var hudGap = isShortLandscape ? 6 : (this.vh <= 700 ? 4 : 10);
      var fallbackHudBot = this.vw < 720 ? 70 : (isShortLandscape ? 42 : 46);
      var measuredHud = (typeof hudBottomPx === 'number' && hudBottomPx > 12) ? hudBottomPx : fallbackHudBot;

      // On portrait/tablet where pond width reaches near right edge, also stay cleanly below 56px top-right capsule!
      var capsuleClear = isWide ? 42 : 58;
      topClearY = Math.max(measuredHud, capsuleClear);

      var bottomSafe = 90;
      var sideReserve = isWide ? Math.min(260, Math.round(this.vw * 0.22)) : 10;
      var availWMob = Math.max(180, this.vw - sideReserve * 2);

      // 2-pass curb convergence so thick tablet curbs (e.g. 15px on 768x1024) NEVER push gauge into .hud-top!
      curb = isShortLandscape ? 6 : 10;
      for (var pass = 0; pass < 2; pass++) {
        minPondY = Math.ceil(topClearY + mobileTrayReserve + hudGap + barH + barGap + curb);
        if (isShortLandscape) {
          botPad = 36 + curb;
        } else {
          botPad = isWide
            ? (bottomSafe + curb + 24)
            : (bottomSafe + trayH + curb + 6);
        }
        availH = Math.max(isShortLandscape ? 140 : 190, this.vh - minPondY - botPad);
        scale = Math.min(availWMob / POND_W, availH / POND_H);
        curb = Math.max(isShortLandscape ? 5 : 7, Math.round(9 * scale));
      }
    }

    var pondPxW = POND_W * scale;
    var pondPxH = POND_H * scale;
    var pondX = Math.round((this.vw - pondPxW) * 0.5);
    var vAlign = hasMobileTray ? 0.28 : 0.5;
    var pondY = Math.max(minPondY, Math.round(minPondY + (availH - pondPxH) * vAlign));
    var gaugeY = pondY - curb - barH - barGap;
    var trayY = pondY + pondPxH + curb + 6;

    var mobileTray = null;
    if (hasMobileTray) {
      var mtGap = Math.max(0, gaugeY - topClearY);
      var mtY = Math.max(topClearY + 4, Math.round(topClearY + (mtGap - mobileTrayH) * 0.5));
      if (mtY + mobileTrayH > gaugeY - 4) {
        mtY = Math.max(topClearY + 2, gaugeY - mobileTrayH - 4);
      }
      mobileTray = {
        visible: true,
        x: Math.round(pondX - curb),
        y: mtY,
        w: Math.round(pondPxW + curb * 2),
        h: mobileTrayH
      };
    }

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
        pad: pad,
        hudSlotH: hudSlotH
      };
      rightPanel = {
        x: Math.round(pondX + pondPxW + curb + panelGap),
        y: panelY,
        w: panelW,
        h: panelH,
        pad: pad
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
      mobileTray: mobileTray,
      sideSpace: pondX,
      trayY: trayY
    };

    // Cache museum courtyard radial vignette gradient ONCE per resize (zero offscreen canvas, zero per-frame allocation!)
    if (sizeChanged) {
      var vig = this.ctx.createRadialGradient(
        this.vw * 0.5, this.vh * 0.48, Math.min(this.vw, this.vh) * 0.25,
        this.vw * 0.5, this.vh * 0.5, Math.max(this.vw, this.vh) * 0.78
      );
      vig.addColorStop(0, 'rgba(255, 250, 236, 0.08)');
      vig.addColorStop(1, 'rgba(34, 30, 24, 0.16)');
      this._courtyardVig = vig;
    }
  };

  // Returns pond coordinates + strict inPond flag (<=12px stone curb tolerance) so clicks outside pond never waste rice!
  CyberPondRender.prototype.clientToPond = function (clientX, clientY) {
    if (this._lastMode === 'title' && this.titleMap) {
      var tm = this.titleMap;
      return {
        x: (clientX - tm.x) / tm.scale,
        y: (clientY - tm.y) / tm.scale,
        inPond: true
      };
    }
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

  CyberPondRender.prototype._drawCausticLayers = function (ctx, W, H, t, alpha, scaleBoost) {
    if (alpha <= 0.005) return;
    var pat = (ctx === this.ctx)
      ? this.causticPattern
      : (isImgReady(this.causticTile) ? ctx.createPattern(this.causticTile, 'repeat') : null);
    if (!pat) return;
    var sb = scaleBoost || 1;
    var layers = [
      [1.15 * sb, 4.8, 3.2, alpha],
      [1.72 * sb, -3.6, 2.1, alpha * 0.68]
    ];
    ctx.fillStyle = pat;
    for (var i = 0; i < 2; i++) {
      var m = layers[i];
      var period = 220 * m[0];
      var ox = (t * m[1] + Math.sin(t * 0.4 + i) * 8) % period;
      var oy = (t * m[2] + Math.cos(t * 0.33 + i) * 8) % period;
      ctx.save();
      ctx.globalAlpha = m[3];
      ctx.translate(ox, oy);
      ctx.scale(m[0], m[0]);
      ctx.fillRect(-ox / m[0] - 4, -oy / m[0] - 4, W / m[0] + 8, H / m[0] + 8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  CyberPondRender.prototype._renderTitleScene = function (sim, dt) {
    var ctx = this.ctx;
    var vw = this.vw;
    var vh = this.vh;
    var dpr = this.dpr;
    var t = sim.time || 0;

    // 1. Full-bleed luminous celadon pond water + subtle bathymetric contours
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0f7986';
    ctx.fillRect(0, 0, vw + 2, vh + 2);

    var blobs = [
      [0.78, 0.28, 0.58, '#0a636f', 0.58],
      [0.16, 0.72, 0.50, '#0a636f', 0.56],
      [0.28, 0.24, 0.24, '#3fa6ab', 0.16],
      [0.74, 0.78, 0.22, '#3fa6ab', 0.14]
    ];
    for (var b = 0; b < blobs.length; b++) {
      var bl = blobs[b];
      var R = bl[2] * Math.min(vw, vh * 0.66);
      ctx.globalAlpha = bl[4];
      ctx.fillStyle = bl[3];
      ctx.beginPath();
      for (var i = 0; i <= 54; i++) {
        var a = (i / 54) * Math.PI * 2;
        var rad = R * (1 + 0.15 * Math.sin(a * 3 + t * 0.24 + b) + 0.08 * Math.sin(a * 5 - t * 0.32 + b * 2));
        var px = bl[0] * vw + Math.cos(a) * rad;
        var py = bl[1] * vh + Math.sin(a) * rad * 0.86;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. Tileable Voronoi water caustics shimmering across the entire viewport
    this._drawCausticLayers(ctx, vw, vh, t, 0.15, Math.max(0.85, Math.min(1.5, Math.min(vw, vh) / 420)));

    // 3. Calligraphic sunken water typography ("全塘捞活人" + "赛博打窝" + vermilion chop) — fish swim OVER the lettering!
    var wide = vw >= vh && vw >= 600;
    var titleChars = '全塘捞活人';
    var subChars = '赛博打窝';
    ctx.save();
    ctx.fillStyle = '#fdf6ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (wide) {
      var isShortW = vh <= 520;
      var fsW = Math.round(Math.min(isShortW ? 88 : 132, vw * 0.112, vh * (isShortW ? 0.21 : 0.20)));
      var baseY = isShortW ? vh * 0.27 : vh * 0.34;
      ctx.font = '900 ' + fsW + 'px ' + FONT_SERIF;
      ctx.globalAlpha = 0.94;
      for (var wi = 0; wi < 5; wi++) {
        ctx.fillText(titleChars[wi], vw * 0.5 + (wi - 2) * fsW * 1.07, baseY);
      }
      var subFs = Math.max(18, Math.round(fsW * 0.21));
      ctx.font = '900 ' + subFs + 'px ' + FONT_SERIF;
      ctx.textAlign = 'left';
      ctx.globalAlpha = 0.90;
      ctx.fillText(subChars, vw * 0.5 - fsW * 2.52, baseY - fsW * 0.72);

      // Small vermilion chop seal on top-right of title
      var sealX = vw * 0.5 + fsW * 2.46;
      var sealY = baseY - fsW * 0.72;
      var sealSz = Math.max(24, Math.round(subFs * 1.3));
      ctx.save();
      ctx.translate(sealX, sealY);
      ctx.rotate(-0.08);
      ctx.fillStyle = 'rgba(220, 61, 27, 0.88)';
      ctx.fillRect(-sealSz * 0.5, -sealSz * 0.5, sealSz, sealSz);
      ctx.strokeStyle = 'rgba(253, 246, 234, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-sealSz * 0.5 + 2.5, -sealSz * 0.5 + 2.5, sealSz - 5, sealSz - 5);
      ctx.fillStyle = '#fdf6ea';
      ctx.font = '900 ' + Math.round(sealSz * 0.44) + 'px ' + FONT_SERIF;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('清塘', 0, 1);
      ctx.restore();
    } else {
      // Portrait / Tablet poster vertical calligraphy
      var dockReserve = vh <= 700 ? 286 : 318;
      var topPad = vh <= 700 ? 52 : 66;
      var availTitleH = Math.max(200, vh - dockReserve - topPad);
      var fsP = Math.round(Math.min(104, availTitleH / 5.15, vw * 0.24));
      var colX = vw * 0.43;
      var startY = topPad + fsP * 0.52;
      ctx.font = '900 ' + fsP + 'px ' + FONT_SERIF;
      ctx.globalAlpha = 0.95;
      for (var pi = 0; pi < 5; pi++) {
        ctx.fillText(titleChars[pi], colX, startY + pi * fsP * 1.02);
      }
      var subFsP = Math.max(17, Math.round(fsP * 0.24));
      var subX = colX + fsP * 0.5 + subFsP * 1.05;
      ctx.font = '900 ' + subFsP + 'px ' + FONT_SERIF;
      ctx.globalAlpha = 0.92;
      for (var si = 0; si < 4; si++) {
        ctx.fillText(subChars[si], subX, startY - fsP * 0.26 + si * (subFsP * 1.18));
      }
      // Small vermilion chop seal below "赛博打窝"
      var sSzP = Math.max(24, Math.round(subFsP * 1.24));
      var sYP = startY - fsP * 0.26 + 4 * (subFsP * 1.18) + sSzP * 0.35;
      ctx.save();
      ctx.translate(subX, sYP);
      ctx.rotate(-0.07);
      ctx.fillStyle = 'rgba(220, 61, 27, 0.90)';
      ctx.fillRect(-sSzP * 0.5, -sSzP * 0.5, sSzP, sSzP);
      ctx.strokeStyle = 'rgba(253, 246, 234, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-sSzP * 0.5 + 2.2, -sSzP * 0.5 + 2.2, sSzP - 4.4, sSzP - 4.4);
      ctx.fillStyle = '#fdf6ea';
      ctx.font = '900 ' + Math.round(sSzP * 0.42) + 'px ' + FONT_SERIF;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('清塘', 0, 1);
      ctx.restore();
    }
    ctx.restore();

    // 4. Map 360x480 live attract pond uniformly across the open water canvas so koi glide right over the title!
    var mapScale = wide
      ? Math.min((vw * 0.88) / POND_W, (vh * 0.82) / POND_H)
      : Math.min((vw * 0.96) / POND_W, (vh * 0.72) / POND_H);
    var mapX = (vw - POND_W * mapScale) * 0.5;
    var mapY = wide
      ? Math.max(8, (vh - POND_H * mapScale) * 0.22)
      : Math.max(18, (vh - POND_H * mapScale) * 0.16);
    this.titleMap = { x: mapX, y: mapY, scale: mapScale };

    ctx.save();
    ctx.setTransform(dpr * mapScale, 0, 0, dpr * mapScale, dpr * mapX, dpr * mapY);
    this._drawRipples(ctx, sim);
    this._drawVortices(ctx, sim);
    this._drawBaits(ctx, sim);
    this._drawEntities(ctx, sim);
    this._drawSwipeStroke(ctx, sim);
    this._drawParticlesAndFlyingProps(ctx, sim);
    ctx.restore();

    // 5. Framing floating lotus pads & blossoms gently swaying along viewport edges (never blocking top-right capsule!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pads = wide
      ? [
        [-14, vh * 0.36, 62, 0.4, false],
        [vw + 12, vh * 0.36, 74, 2.3, true],
        [vw * 0.08, vh - 16, 76, 1.1, true],
        [vw * 0.92, vh - 18, 68, 3.8, true],
        [vw * 0.64, -18, 42, 4.9, false]
      ]
      : [
        [-16, vh * 0.28, 48, 0.6, false],
        [vw + 8, vh * 0.24, 56, 2.5, true],
        [vw + 18, vh * 0.58, 44, 4.1, false],
        [-12, vh - 26, 68, 1.3, true],
        [vw - 22, vh - 14, 58, 3.6, false]
      ];
    for (var lp = 0; lp < pads.length; lp++) {
      var pd = pads[lp];
      var lx = pd[0] + Math.sin(t * 0.35 + lp) * 3.5;
      var ly = pd[1] + Math.cos(t * 0.28 + lp * 1.7) * 3.5;
      var lr = pd[2];
      var la = pd[3] + Math.sin(t * 0.22 + lp) * 0.05;
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#052b32';
      ctx.beginPath();
      ctx.arc(lx + 6, ly + 11, lr, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = lp % 2 === 0 ? '#1f6b46' : '#2c7e52';
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, lr, la + 0.2, la + 6.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = lp % 2 === 0 ? '#2f8656' : '#1f6b46';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var vk = 1; vk < 9; vk++) {
        var va = la + 0.2 + vk * 0.653;
        ctx.moveTo(lx + Math.cos(va) * 6, ly + Math.sin(va) * 6);
        ctx.lineTo(lx + Math.cos(va) * lr * 0.85, ly + Math.sin(va) * lr * 0.85);
      }
      ctx.stroke();
      if (pd[4]) {
        var fx = lx - lr * 0.32;
        var fy = ly - lr * 0.08;
        for (var pk = 0; pk < 8; pk++) {
          var pa = pk * 0.785 + 0.2;
          ctx.fillStyle = pk % 2 === 0 ? '#fbd9d2' : '#f5b2af';
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(pa);
          ctx.beginPath();
          ctx.ellipse(lr * 0.19, 0, lr * 0.19, lr * 0.085, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#f2b63c';
        ctx.beginPath();
        ctx.arc(fx, fy, lr * 0.085, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  CyberPondRender.prototype.render = function (sim, dt) {
    this._lastMode = sim.mode;
    this._lastSim = sim;
    if (sim.mode === 'title') {
      this._renderTitleScene(sim, dt || 0.016);
      return;
    }
    this._updateMood(sim.wave, dt || 0.016);
    var ctx = this.ctx;
    var L = this.layout;
    var dpr = this.dpr;

    // 1. Full-bleed bluestone courtyard drawn directly onto visible main canvas (zero offscreen canvas!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.stonePattern) {
      ctx.fillStyle = this.stonePattern;
      ctx.fillRect(0, 0, this.vw, this.vh);
    } else {
      ctx.fillStyle = '#d3cab6';
      ctx.fillRect(0, 0, this.vw, this.vh);
    }
    if (this._courtyardVig) {
      ctx.fillStyle = this._courtyardVig;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }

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
    this._drawPreAimChain(ctx, sim);
    this._drawSwipeStroke(ctx, sim);
    this._drawParticlesAndFlyingProps(ctx, sim);
    this._drawStampsOnly(ctx, sim);

    // Layer-Separated Clean Polaroid Capture: captures pure-JS scene snapshot (zero offscreen canvas!)
    if (sim.pendingSnapshot) {
      if (sim.pendingSnapshot.delay > 0) {
        sim.pendingSnapshot.delay -= (dt || 0.016);
      } else {
        this._capturePolaroid(sim, sim.pendingSnapshot);
        sim.pendingSnapshot = null;
      }
    }

    // UI/Overlay Pond Layer (strictly AFTER Polaroid capture!)
    this._drawSpeechBubbles(ctx, sim, dt || 0.016);
    this._drawFloatingTexts(ctx, sim);
    this._drawLivePersonaBanner(ctx, sim);
    this._drawOnboardingGuide(ctx, sim);
    this._drawHoverAndCursor(ctx, sim);
    this._drawWaveClimaxOverlay(ctx, sim);
    this._drawFloodSeepAndBanner(ctx, sim);

    ctx.restore();

    // 4. Outer Courtyard UI Props (strictly uniform DPR transform!)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 2;
    ctx.strokeRect(L.pondX + shX, L.pondY + shY, L.pondPxW, L.pondPxH);

    this._drawTopCurbGauges(ctx, sim, L, shX, shY);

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
  };

  CyberPondRender.prototype._drawPondWaterAndMoods = function (ctx, sim) {
    var m = this.curMood;
    var t = sim.time;

    // Pre-baked composite Celadon Water + Tile base (1 ultra-fast opaque blit, ZERO per-frame gradients!)
    var tgtImg = this.waterBaseImages[this.targetMoodIdx];
    var prevImg = this.waterBaseImages[this.prevMoodIdx];
    if (this.moodBlend >= 0.99 || this.targetMoodIdx === this.prevMoodIdx) {
      if (isImgReady(tgtImg)) {
        ctx.drawImage(tgtImg, 0, 0, POND_W, POND_H);
      } else {
        var wmFallback = WAVE_MOODS[this.targetMoodIdx] || WAVE_MOODS[0];
        ctx.fillStyle = 'rgb(' + wmFallback.top[0] + ',' + wmFallback.top[1] + ',' + wmFallback.top[2] + ')';
        ctx.fillRect(0, 0, POND_W, POND_H);
      }
    } else {
      if (isImgReady(prevImg)) {
        ctx.drawImage(prevImg, 0, 0, POND_W, POND_H);
      } else {
        var wmPrev = WAVE_MOODS[this.prevMoodIdx] || WAVE_MOODS[0];
        ctx.fillStyle = 'rgb(' + wmPrev.top[0] + ',' + wmPrev.top[1] + ',' + wmPrev.top[2] + ')';
        ctx.fillRect(0, 0, POND_W, POND_H);
      }
      ctx.globalAlpha = this.moodBlend;
      drawImg(ctx, tgtImg, 0, 0, POND_W, POND_H);
      ctx.globalAlpha = 1;
    }

    // Pre-baked Golden Boiling Fever or Wave-Finish Climax luminous water shimmer!
    if (sim.feverTimer > 0) {
      ctx.globalAlpha = 0.28 + 0.11 * Math.sin(t * 9);
      drawImg(ctx, this.feverOverlayImg, 0, 0, POND_W, POND_H);
      ctx.globalAlpha = 1;
    } else if (sim.waveFinishTimer > 0 && sim.mode === 'playing') {
      ctx.globalAlpha = 0.13 + 0.06 * Math.sin(t * 12);
      drawImg(ctx, this.feverOverlayImg, 0, 0, POND_W, POND_H);
      ctx.globalAlpha = 1;
    }

    // Tileable Voronoi water caustics (replaces old ellipse rings with realistic dual-layer refraction mesh!)
    if (m.caustics > 0.02 || sim.feverTimer > 0) {
      var ca = sim.feverTimer > 0 ? 0.22 : Math.min(0.18, m.caustics * 0.68);
      this._drawCausticLayers(ctx, POND_W, POND_H, t, ca, 0.72);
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
      drawImg(ctx, this.sunsetOverlayImg, 0, 0, POND_W, POND_H);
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
        drawImg(ctx, this.sprites.lanternGlow, lx - lSize * 0.5, ly - lSize * 0.5, lSize, lSize);
        ctx.fillStyle = 'rgba(255, 224, 138, ' + (0.52 + beat * 0.14).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 12, 8 + Math.sin(t * 4 + li) * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // W3 荷风顺流漂带 (Translucent Celadon Ribbon Current sweeping gently left-to-right across mid-pond!)
    if (typeof sim.hasCurrent === 'function' && sim.hasCurrent()) {
      ctx.save();
      var halfW = 62;
      // Layered translucent celadon silk ribbon body
      ctx.beginPath();
      for (var rx = 0; rx <= POND_W; rx += 18) {
        var rcy = POND_H * 0.48 + Math.sin((rx / POND_W) * Math.PI * 2 + t * 0.45) * 26;
        if (rx === 0) ctx.moveTo(rx, rcy - halfW);
        else ctx.lineTo(rx, rcy - halfW);
      }
      for (var rx2 = POND_W; rx2 >= 0; rx2 -= 18) {
        var rcy2 = POND_H * 0.48 + Math.sin((rx2 / POND_W) * Math.PI * 2 + t * 0.45) * 26;
        ctx.lineTo(rx2, rcy2 + halfW);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(138, 236, 224, 0.14)';
      ctx.fill();

      // Inner luminous silk current core
      ctx.beginPath();
      for (var ix = 0; ix <= POND_W; ix += 18) {
        var icy = POND_H * 0.48 + Math.sin((ix / POND_W) * Math.PI * 2 + t * 0.45) * 26;
        if (ix === 0) ctx.moveTo(ix, icy - halfW * 0.46);
        else ctx.lineTo(ix, icy - halfW * 0.46);
      }
      for (var ix2 = POND_W; ix2 >= 0; ix2 -= 18) {
        var icy2 = POND_H * 0.48 + Math.sin((ix2 / POND_W) * Math.PI * 2 + t * 0.45) * 26;
        ctx.lineTo(ix2, icy2 + halfW * 0.46);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(186, 250, 244, 0.12)';
      ctx.fill();

      // Animated streaming silk-water dashed streamlines
      var lanes = [-34, 0, 34];
      ctx.setLineDash([22, 18]);
      ctx.lineDashOffset = -t * 48;
      ctx.lineCap = 'round';
      for (var ln = 0; ln < lanes.length; ln++) {
        ctx.strokeStyle = ln === 1 ? 'rgba(220, 255, 250, 0.42)' : 'rgba(176, 244, 236, 0.28)';
        ctx.lineWidth = ln === 1 ? 2.2 : 1.5;
        ctx.beginPath();
        for (var sx = 0; sx <= POND_W; sx += 16) {
          var scy = POND_H * 0.48 + Math.sin((sx / POND_W) * Math.PI * 2 + t * 0.45) * 26 + lanes[ln];
          if (sx === 0) ctx.moveTo(sx, scy);
          else ctx.lineTo(sx, scy);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Directional flow chevrons & drifting tiny lotus petals gliding left-to-right
      ctx.strokeStyle = 'rgba(232, 255, 252, 0.56)';
      ctx.lineWidth = 1.8;
      for (var ch = 0; ch < 5; ch++) {
        var cxp = ((ch * 84 + t * 34) % (POND_W + 40)) - 20;
        var cyp = POND_H * 0.48 + Math.sin((cxp / POND_W) * Math.PI * 2 + t * 0.45) * 26 + (ch % 2 === 0 ? -12 : 12);
        var slopeA = Math.atan2(Math.cos((cxp / POND_W) * Math.PI * 2 + t * 0.45) * 0.36, 1);
        ctx.save();
        ctx.translate(cxp, cyp);
        ctx.rotate(slopeA);
        ctx.beginPath();
        ctx.moveTo(-4, -4.5);
        ctx.lineTo(3, 0);
        ctx.lineTo(-4, 4.5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Dramatic Moonlight Ripple Shockwave during W6 Boss Armor Shatter Hitstop!
    if (sim.moonRippleTimer > 0) {
      var mFrac = 1 - clamp(sim.moonRippleTimer / (sim.moonRippleMax || 0.56), 0, 1);
      var mAlpha = clamp(1 - mFrac * 0.85, 0, 1);
      var mRad = 32 + mFrac * 245;
      ctx.save();
      ctx.fillStyle = 'rgba(218, 240, 255, ' + (mAlpha * 0.14).toFixed(3) + ')';
      ctx.fillRect(0, 0, POND_W, POND_H);

      ctx.strokeStyle = 'rgba(244, 251, 255, ' + (mAlpha * 0.92).toFixed(3) + ')';
      ctx.lineWidth = 6.0 * (1 - mFrac * 0.45);
      ctx.beginPath();
      ctx.arc(sim.moonRippleX, sim.moonRippleY, mRad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 208, 255, ' + (mAlpha * 0.72).toFixed(3) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(sim.moonRippleX, sim.moonRippleY, Math.max(8, mRad - 16), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // W6 Serene Silver-Gold Shattered Full-Moon Reflection (upper intact orb, lower ripples sliced into shimmering strips!)
    if (m.moon > 0.04) {
      ctx.save();
      ctx.globalAlpha = m.moon;
      var mx = POND_W * 0.5;
      var my = 148;
      var mR = 54;
      var mHalo = 166 + beat * 14;
      drawImg(ctx, this.sprites.moonGlow, mx - mHalo * 0.5, my - mHalo * 0.5, mHalo, mHalo);

      ctx.fillStyle = '#f3e2ae';
      ctx.globalAlpha = m.moon * 0.52;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, my - mR - 6, POND_W, mR * 1.15 + 6);
      ctx.clip();
      ctx.beginPath();
      for (var mi = 0; mi <= 64; mi++) {
        var mq = (mi / 64) * Math.PI * 2;
        var mpx = mx + Math.cos(mq) * mR + Math.sin(mq * 9 + t * 1.6) * 1.2;
        var mpy = my + Math.sin(mq) * mR;
        if (mi === 0) ctx.moveTo(mpx, mpy);
        else ctx.lineTo(mpx, mpy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      var strips = 16;
      for (var ms = 0; ms < strips; ms++) {
        var u = 0.16 + ((ms + 0.5) / strips) * 0.92;
        var half = Math.sqrt(Math.max(0.02, 1 - u * u)) * mR;
        var off = Math.sin(t * 1.4 + ms * 1.65) * (u - 0.1) * 14;
        var sh = (mR * 0.92) / strips;
        var th = sh * (1.02 - u * 0.62);
        half *= 1 - (u - 0.13) * 0.28 * (1 + Math.sin(t * 0.95 + ms * 2.2));
        ctx.beginPath();
        ctx.ellipse(mx + off, my + u * mR, Math.max(2, half), Math.max(0.8, th * 0.5 + 0.5), 0, 0, Math.PI * 2);
        ctx.fill();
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
      drawImg(ctx, glow, v.x - gs * 0.5, v.y - gs * 0.5, gs, gs);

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
      drawImg(ctx, this.sprites.darkHalo, b.x - haloSize * 0.5, b.y - haloSize * 0.5, haloSize, haloSize);

      if (isEcho) {
        var es = (hasEchoRes ? 86 : 68) + beatLift * 8;
        drawImg(ctx, this.sprites.jadeGlow, b.x - es * 0.5, b.y - es * 0.5, es, es);
      } else if (b.boiling || b.isGold) {
        var gs = (b.level >= 2 ? 82 : 66) + beatLift * 14;
        drawImg(ctx, this.sprites.goldGlow, b.x - gs * 0.5, b.y - gs * 0.5, gs, gs);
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
    var hasCannon = sim.hasResonance('R_S1_S4');
    var hasPerpPinball = sim.hasResonance('R_S4_S5');

    for (var i = 0; i < sim.entities.length; i++) {
      var e = sim.entities[i];
      if (!e.alive) continue;
      if (e.type === 'blue' || e.type === 'fat') {
        this._drawBlueBot(ctx, e, darkNight, sim.time);
      } else if (e.type === 'puffer') {
        this._drawPuffer(ctx, e, hasCannon, hasPerpPinball, sim.time);
      } else if (e.type === 'fake') {
        this._drawFakeKoi(ctx, e, darkNight, sim.time);
      }
    }

    // Draw Lantern-Crest Influencer fish ABOVE regular bot swarms so dense crowds never hide the jackpot target!
    for (var infIdx = 0; infIdx < sim.entities.length; infIdx++) {
      if (sim.entities[infIdx].alive && sim.entities[infIdx].type === 'influencer') {
        this._drawInfluencer(ctx, sim.entities[infIdx], sim);
      }
    }

    for (var b = 0; b < sim.entities.length; b++) {
      if (sim.entities[b].alive && sim.entities[b].type === 'boss') {
        this._drawBoss(ctx, sim.entities[b], sim.time, sim);
      }
    }

    for (var k = 0; k < sim.entities.length; k++) {
      if (sim.entities[k].alive && sim.entities[k].type === 'koi') {
        this._drawRealKoi(ctx, sim.entities[k], sim.time, sim.LOTUS_CORNERS, sim);
      }
    }
  };

  CyberPondRender.prototype._drawInfluencer = function (ctx, e, sim) {
    var t = sim.time;
    var swish = Math.sin(e.phase * 1.45) * 0.30;
    var pull = e.swallowBy ? (e.vortexPull || 0.35) : 0;
    var ralliedCount = 0;

    // Subtle dashed golden magnetic rally filaments to nearby rallied blue fish (capped at 6 lines) + dense swarm count!
    if (!e.swallowBy) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 96, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -t * 22;
      var lineCnt = 0;
      for (var ri = 0; ri < sim.entities.length; ri++) {
        var fan = sim.entities[ri];
        if (!fan.alive || fan === e || fan.swallowBy) continue;
        var isRallied = fan.ralliedBy === e.id;
        var isNearCrowd = !isRallied && (fan.type === 'blue' || fan.type === 'fat')
          && ((fan.x - e.x) * (fan.x - e.x) + (fan.y - e.y) * (fan.y - e.y) <= 105 * 105);
        if (isRallied || isNearCrowd) {
          ralliedCount++;
          if (isRallied && lineCnt < 6) {
            lineCnt++;
            ctx.beginPath();
            ctx.moveTo(e.x, e.y);
            ctx.lineTo(fan.x, fan.y);
            ctx.stroke();
          }
        }
      }
      ctx.setLineDash([]);

      // Soft warm night-market lantern aura beneath influencer (brightened when >=8 bots rallied!)
      var denseSwarm = ralliedCount >= 8;
      var aura = (denseSwarm ? 96 : 74) + Math.sin(t * (denseSwarm ? 8.5 : 5) + e.phase) * (denseSwarm ? 9 : 6);
      drawImg(ctx, this.sprites.lanternGlow, e.x - aura * 0.5, e.y - aura * 0.5, aura, aura);
      if (denseSwarm) {
        var gAura = 88 + Math.sin(t * 9.5 + e.phase) * 8;
        drawImg(ctx, this.sprites.goldGlow, e.x - gAura * 0.5, e.y - gAura * 0.5, gAura, gAura);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);

    // Contact shadow
    ctx.fillStyle = 'rgba(11, 28, 36, 0.40)';
    ctx.beginPath();
    ctx.ellipse(2.5, 5, 22, 14, e.angle, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(e.angle);
    if (pull > 0) {
      ctx.scale(1 + pull * 0.65, Math.max(0.58, 1 - pull * 0.30));
    }

    // Articulated gilded tail
    ctx.save();
    ctx.translate(-10, 0);
    ctx.rotate(swish);
    drawImg(ctx, this.influencerSprites.tail, -31 * 0.84, -30 * 0.5, 31, 30);
    ctx.restore();

    // High-DPR porcelain-gold influencer torso
    ctx.save();
    ctx.rotate(-swish * 0.22);
    drawImg(ctx, this.influencerSprites.body, -46 * 0.44, -34 * 0.5, 46, 34);
    ctx.restore();

    // Glowing warm-gold mini paper lantern crest dangling off forehead!
    var lSway = Math.sin(t * 6.5 + e.phase) * 2.2;
    ctx.save();
    ctx.translate(19, lSway * 0.5);
    ctx.strokeStyle = '#ffd866';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();

    ctx.fillStyle = '#ff9824';
    ctx.strokeStyle = '#5c2408';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(8.5, 0, 5.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5b8';
    ctx.beginPath();
    ctx.arc(8.5, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Mini crimson lantern tassel
    ctx.strokeStyle = '#c43726';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(13.5, 0);
    ctx.lineTo(17.5, lSway);
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // High-contrast pulsing golden lantern halo outline when >=8 rallied bots surround the jackpot target!
    if (!e.swallowBy && ralliedCount >= 8) {
      var hPulse = 0.5 + 0.5 * Math.sin(t * 9.0 + e.phase);
      var haloR = 29 + hPulse * 3.8;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.strokeStyle = 'rgba(255, 248, 198, ' + (0.68 + hPulse * 0.28).toFixed(3) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(t * 1.8);
      ctx.strokeStyle = '#ffd147';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, haloR + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 crisp golden crown glint diamonds
      ctx.fillStyle = '#fff9d6';
      for (var d = 0; d < 4; d++) {
        var da = (d / 4) * Math.PI * 2;
        var dx = Math.cos(da) * (haloR + 4.5);
        var dy = Math.sin(da) * (haloR + 4.5);
        ctx.beginPath();
        ctx.moveTo(dx, dy - 3.6);
        ctx.lineTo(dx + 2.6, dy);
        ctx.lineTo(dx, dy + 3.6);
        ctx.lineTo(dx - 2.6, dy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawBlueBot = function (ctx, e, darkNight, t) {
    var isFat = e.type === 'fat';
    var len = isFat ? 20.5 : 13.0;
    var wid = isFat ? 13.5 : 7.2;
    var swarm = !!e.isSwarming && !e.swallowBy;
    var swishRate = swarm ? 2.15 : 1.50;
    var swishAmp = swarm ? 0.44 : 0.28;
    var swish = Math.sin(e.phase * swishRate) * swishAmp;
    var pull = e.swallowBy ? (e.vortexPull || 0.35) : 0;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Lightweight submerged contact shadow
    ctx.fillStyle = 'rgba(11, 34, 42, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, 4.2, len * (0.94 + pull * 0.45), wid * (0.82 - pull * 0.22), e.angle, 0, Math.PI * 2);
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

    // Translucent fluttering pectoral fins (silky translucent wash, articulated opposite body wave!)
    var finWag = Math.sin(e.phase * swishRate + 0.85) * (swarm ? 0.38 : 0.24);
    var finL = isFat ? 7.8 : 5.2;
    var finW = isFat ? 3.5 : 2.3;
    ctx.fillStyle = darkNight ? 'rgba(168, 232, 255, 0.56)' : 'rgba(148, 218, 255, 0.58)';
    ctx.beginPath();
    ctx.ellipse(len * 0.14, -wid * 0.92, finL, finW, -0.68 + finWag, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(len * 0.14, wid * 0.92, finL, finW, 0.68 - finWag, 0, Math.PI * 2);
    ctx.fill();

    // Segment 2: Pre-baked Articulated Rear Peduncle & Forked Swallowtail pivoted at waist joint!
    var tailSpr = isFat ? this.botSprites.fatTail : this.botSprites.blueTail;
    var tDrawW = isFat ? 29 : 21;
    var tDrawH = isFat ? 28 : 19.5;
    ctx.save();
    ctx.translate(-len * 0.42, 0);
    ctx.rotate(swish);
    drawImg(ctx, tailSpr, -tDrawW * 0.84, -tDrawH * 0.5, tDrawW, tDrawH);
    ctx.restore();

    // Segment 1: Pre-baked Sculpted Porcelain Head & Torso with subtle counter-yaw!
    var bodySpr = isFat
      ? (darkNight ? this.botSprites.fatNightBody : this.botSprites.fatDayBody)
      : (darkNight ? this.botSprites.blueNightBody : this.botSprites.blueDayBody);
    var bDrawW = isFat ? 43 : 29.5;
    var bDrawH = isFat ? 31 : 20.5;
    ctx.save();
    ctx.rotate(-swish * 0.24);
    drawImg(ctx, bodySpr, -bDrawW * 0.44, -bDrawH * 0.5, bDrawW, bDrawH);
    ctx.restore();

    // Tiny greedy frenzy bubbles shimmering off snout when swarming bait (zero-GC deterministic phase!)
    if (swarm) {
      var bPhase = ((t || 0) * 2.2 + e.phase * 0.45) % 1;
      var bx = len * 0.86 + bPhase * 8;
      var by = Math.sin(e.phase * 2.5) * 4.5;
      ctx.fillStyle = 'rgba(230, 252, 255, ' + ((1 - bPhase) * 0.82).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(bx, by, 1.3 + bPhase * 1.1, 0, Math.PI * 2);
      ctx.fill();
      if (isFat) {
        var bPhase2 = (bPhase + 0.5) % 1;
        ctx.fillStyle = 'rgba(182, 240, 255, ' + ((1 - bPhase2) * 0.72).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(len * 0.75 + bPhase2 * 9, -by * 0.9, 1.5 + bPhase2 * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  };

  CyberPondRender.prototype._getKoiCoat = function (seed, coatType, isDragon) {
    var key = (isDragon ? 'D_' : ('C' + (coatType % 5) + '_')) + (seed || 17);
    if (this._koiCoatCache[key]) return this._koiCoatCache[key];
    var s = ((seed || 17) * 9301 + 49297) % 2147483647;
    function r() {
      s = (s * 16807 + 11) % 2147483647;
      return (s & 0xfffffff) / 0x10000000;
    }
    var WHITE = '#fdf6ea';
    var RED = '#e0401d';
    var INK = '#1d2029';
    var GOLD = '#f2a62c';
    var c = { base: WHITE, fin: WHITE, blobs: [] };
    function addBlob(col, idx, side, w, h) {
      var pts = [];
      for (var j = 0; j < 10; j++) {
        var a = (j / 10) * Math.PI * 2;
        var m = 0.78 + r() * 0.42;
        pts.push([idx + Math.cos(a) * w * m, side + Math.sin(a) * h * m]);
      }
      c.blobs.push({ col: col, pts: pts });
    }
    if (isDragon) {
      c.base = '#ffd447';
      c.fin = '#fff3b5';
      addBlob('#ff7b1a', 1.1, 0, 1.0, 0.72);
      addBlob('#ff6b1a', 3.7, 0, 1.45, 0.78);
      addBlob('#ff8f1a', 6.3, 0, 1.1, 0.65);
      addBlob('#fff4bd', 2.4, 0, 0.7, 0.45);
    } else {
      var kind = coatType % 5;
      if (kind === 0) { // 红白 Kohaku
        addBlob(RED, 0.9 + r() * 0.5, r() * 0.4 - 0.2, 1.15, 0.92);
        addBlob(RED, 3.4 + r() * 0.6, r() * 0.7 - 0.35, 1.35 + r() * 0.4, 1.05);
        addBlob(RED, 6.3 + r() * 0.5, r() * 0.6 - 0.3, 0.85 + r() * 0.35, 0.88);
      } else if (kind === 1) { // 大正三色 Sanke
        addBlob(RED, 1.0 + r() * 0.4, 0, 1.0, 0.9);
        addBlob(RED, 4.1 + r() * 0.8, r() * 0.7 - 0.35, 1.35, 1.0);
        for (var i = 0; i < 4; i++) {
          addBlob(INK, 2.0 + i * 1.45 + r() * 0.5, r() * 1.2 - 0.6, 0.3 + r() * 0.22, 0.34);
        }
      } else if (kind === 2) { // 丹顶 Tancho
        addBlob(RED, 1.15, 0, 0.76, 0.66);
      } else if (kind === 3) { // 昭和 Showa
        c.base = INK;
        c.fin = '#5a6072';
        addBlob(RED, 1.1 + r() * 0.4, r() * 0.5 - 0.25, 1.05, 0.84);
        addBlob(WHITE, 2.9 + r() * 0.4, r() * 0.9 - 0.45, 0.82, 0.82);
        addBlob(RED, 4.6 + r() * 0.4, r() * 0.9 - 0.45, 1.02, 0.84);
        addBlob(WHITE, 6.4, r() * 0.8 - 0.4, 0.72, 0.8);
      } else { // 山吹黄金 Yamabuki
        c.base = GOLD;
        c.fin = '#ffe299';
        addBlob('#ffc857', 2.6, 0, 1.9, 0.52);
        addBlob('#ffc857', 5.3, 0, 1.3, 0.42);
      }
    }
    this._koiCoatCache[key] = c;
    return c;
  };

  CyberPondRender.prototype._drawSmoothPoly = function (ctx, pts) {
    var n = pts.length;
    if (n < 3) return;
    var m0 = (pts[n - 1][0] + pts[0][0]) * 0.5;
    var m1 = (pts[n - 1][1] + pts[0][1]) * 0.5;
    ctx.beginPath();
    ctx.moveTo(m0, m1);
    for (var i = 0; i < n; i++) {
      var q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + q[0]) * 0.5, (pts[i][1] + q[1]) * 0.5);
    }
    ctx.closePath();
  };

  CyberPondRender.prototype._drawKoiBodyPath = function (ctx, sp, scale) {
    var L = [];
    var R = [];
    var h = sp[0];
    L.push([h.x + h.tx * 4.5 * scale, h.y + h.ty * 4.5 * scale]);
    for (var i = 0; i < 9; i++) {
      var w = KOI_WIDTH[i] * scale;
      L.push([sp[i].x + sp[i].nx * w, sp[i].y + sp[i].ny * w]);
      R.push([sp[i].x - sp[i].nx * w, sp[i].y - sp[i].ny * w]);
    }
    for (var j = R.length - 1; j >= 0; j--) L.push(R[j]);
    this._drawSmoothPoly(ctx, L);
  };

  CyberPondRender.prototype._drawKoiTail = function (ctx, sp, phase, len, scale) {
    var a = sp[8];
    var e = sp[10];
    var sway = Math.sin(phase - 6.4) * 4.4 * scale;
    var bx = -e.tx;
    var by = -e.ty;
    var L = len * scale;
    for (var s = -1; s <= 1; s += 2) {
      var ex = e.x + bx * L + e.nx * (s * 7.6 * scale + sway);
      var ey = e.y + by * L + e.ny * (s * 7.6 * scale + sway);
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * s * 1.9 * scale, a.y + a.ny * s * 1.9 * scale);
      ctx.quadraticCurveTo(e.x + e.nx * s * 9.5 * scale, e.y + e.ny * s * 9.5 * scale, ex, ey);
      ctx.quadraticCurveTo(
        e.x + bx * L * 0.55 + e.nx * (s * 1.3 * scale + sway * 0.6),
        e.y + by * L * 0.55 + e.ny * (s * 1.3 * scale + sway * 0.6),
        e.x + bx * 3.2 * scale,
        e.y + by * 3.2 * scale
      );
      ctx.closePath();
      ctx.fill();
    }
  };

  CyberPondRender.prototype._drawKoiFinFan = function (ctx, q, side, off, len, spread, w, scale) {
    var x = q.x + q.nx * side * off * scale;
    var y = q.y + q.ny * side * off * scale;
    var ax = -q.tx * Math.cos(spread) + q.nx * side * Math.sin(spread);
    var ay = -q.ty * Math.cos(spread) + q.ny * side * Math.sin(spread);
    var L = len * scale;
    var W = w * scale;
    ctx.beginPath();
    ctx.moveTo(x + q.tx * 2 * scale, y + q.ty * 2 * scale);
    ctx.quadraticCurveTo(x + ax * L * 0.6 + ay * W * side, y + ay * L * 0.6 - ax * W * side, x + ax * L, y + ay * L);
    ctx.quadraticCurveTo(x + ax * L * 0.55 - ay * W * side, y + ay * L * 0.55 + ax * W * side, x - q.tx * 2.5 * scale, y - q.ty * 2.5 * scale);
    ctx.closePath();
    ctx.fill();
  };

  CyberPondRender.prototype._drawRealKoi = function (ctx, e, t, lotusCorners, sim) {
    var isTitle = !!(sim && sim.mode === 'title');
    var alpha = e.diveTimer > 0 ? 0.34 : 1.0;

    // Check if desktop mouse cursor is inside this Koi's generous magnetic scoop hitbox
    var isMagnetHovered = false;
    if (!isTitle && sim && sim.mode === 'playing' && sim.hoverPond && sim.hoverPond.active && e.diveTimer <= 0 && (e.cleanSolo || e.shieldTimer > 0)) {
      var magR = (e.isDragonKoi || sim.hasResonance('R_S1_S6')) ? 66 : 56;
      var hdx = sim.hoverPond.x - e.x;
      var hdy = sim.hoverPond.y - e.y;
      if (hdx * hdx + hdy * hdy <= magR * magR) {
        isMagnetHovered = true;
      }
    }

    // Check if peacefully peeking near a corner lotus pad!
    var nearLotus = false;
    if (!isTitle && e.cleanSolo && e.diveTimer <= 0 && lotusCorners) {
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

    if (!isTitle && e.diveTimer <= 0) {
      if (e.shieldTimer > 0) {
        drawImg(ctx, this.sprites.goldGlow, e.x - 40, e.y - 40, 80, 80);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(t * 2.2);
        ctx.strokeStyle = '#ffe585';
        ctx.lineWidth = 2.2;
        for (var p = 0; p < 8; p++) {
          ctx.rotate(Math.PI / 4);
          ctx.beginPath();
          ctx.ellipse(20, 0, 7.5, 3.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (e.cleanSolo) {
        // State 1 (Safe Scoopable Lone Koi): Radiant Blooming Golden Lotus Ring + Subtle Upward Shimmering Arrow/Glint!
        var bloom = 1 + Math.sin(t * 4.8 + e.phase) * 0.065;
        var glowSz = (e.isDragonKoi ? 84 : 74) * bloom;
        drawImg(ctx, this.sprites.goldGlow, e.x - glowSz * 0.5, e.y - glowSz * 0.5, glowSz, glowSz);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(t * 1.35);
        var ringR = (e.isDragonKoi ? 26 : 22) * bloom;

        // 8 blooming lotus-petal scalloped golden ring arcs
        ctx.strokeStyle = e.isDragonKoi ? '#fff6bd' : '#ffd54f';
        ctx.lineWidth = e.isDragonKoi ? 2.8 : 2.3;
        ctx.beginPath();
        for (var lp = 0; lp < 8; lp++) {
          var la0 = (lp / 8) * Math.PI * 2;
          var laMid = la0 + Math.PI / 8;
          var la1 = la0 + Math.PI / 4;
          var px0 = Math.cos(la0) * (ringR - 2.2);
          var py0 = Math.sin(la0) * (ringR - 2.2);
          var pmx = Math.cos(laMid) * (ringR + 4.4);
          var pmy = Math.sin(laMid) * (ringR + 4.4);
          var px1 = Math.cos(la1) * (ringR - 2.2);
          var py1 = Math.sin(la1) * (ringR - 2.2);
          if (lp === 0) ctx.moveTo(px0, py0);
          ctx.quadraticCurveTo(pmx, pmy, px1, py1);
        }
        ctx.closePath();
        ctx.stroke();

        // Crisp inner golden circle + 4 ivory-gold lotus pearls
        ctx.strokeStyle = 'rgba(255, 248, 206, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, ringR - 4.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fffbe0';
        for (var st = 0; st < 4; st++) {
          var sa = (st / 4) * Math.PI * 2 + Math.PI * 0.25;
          ctx.beginPath();
          ctx.arc(Math.cos(sa) * ringR, Math.sin(sa) * ringR, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Subtle upward shimmering golden scoop chevron/glint hovering above lone Koi!
        var bob = Math.sin(t * 6.0 + e.phase) * 2.8;
        var ay = e.y - (e.isDragonKoi ? 36 : 31) + bob;
        ctx.save();
        ctx.strokeStyle = '#fff8cf';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(e.x - 5.5, ay + 3.5);
        ctx.lineTo(e.x, ay - 2.2);
        ctx.lineTo(e.x + 5.5, ay + 3.5);
        ctx.stroke();
        ctx.strokeStyle = '#ffd147';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(e.x - 4.2, ay + 7.2);
        ctx.lineTo(e.x, ay + 2.6);
        ctx.lineTo(e.x + 4.2, ay + 7.2);
        ctx.stroke();
        ctx.restore();
      } else {
        // State 2 (Crowded / Spook-Risk Koi): Muted Dashed Amber Warning Ring + Tremor (zero golden glow!)
        var jx = Math.sin(t * 42) * 1.8;
        var jy = Math.cos(t * 38) * 1.6;
        ctx.save();
        ctx.translate(e.x + jx, e.y + jy);
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = t * 18;
        ctx.strokeStyle = 'rgba(232, 134, 44, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Muted secondary amber caution ticks
        ctx.strokeStyle = 'rgba(196, 86, 22, 0.62)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 26, -0.35, 0.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 26, Math.PI - 0.35, Math.PI + 0.35);
        ctx.stroke();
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

    // 11-segment flexible organic spine Koi renderer (Kohaku / Sanke / Tancho / Showa / Yamabuki / Imperial Dragon)
    var kScale = e.isDragonKoi ? 1.24 : (isTitle ? 1.22 : 1.0);
    var srcPts = e.spine;
    var sp = [];
    var spd = Math.hypot(e.vx || 0, e.vy || 0);
    var swPhase = (e.phase || 0) * 0.72;
    var amp = (1.45 + Math.min(3.8, spd * 0.032)) * kScale;
    var pi;
    for (pi = 0; pi < 11; pi++) {
      var curP = (srcPts && srcPts.length > pi)
        ? srcPts[pi]
        : { x: e.x - Math.cos(e.angle) * pi * 4.2, y: e.y - Math.sin(e.angle) * pi * 4.2 };
      var prevP = (srcPts && srcPts.length > Math.max(0, pi - 1))
        ? srcPts[Math.max(0, pi - 1)]
        : { x: e.x - Math.cos(e.angle) * Math.max(0, pi - 1) * 4.2, y: e.y - Math.sin(e.angle) * Math.max(0, pi - 1) * 4.2 };
      var nextP = (srcPts && srcPts.length > Math.min(10, pi + 1))
        ? srcPts[Math.min(10, pi + 1)]
        : { x: e.x - Math.cos(e.angle) * Math.min(10, pi + 1) * 4.2, y: e.y - Math.sin(e.angle) * Math.min(10, pi + 1) * 4.2 };
      var tdx = prevP.x - nextP.x;
      var tdy = prevP.y - nextP.y;
      var td = Math.hypot(tdx, tdy) || 1;
      tdx /= td;
      tdy /= td;
      var u = pi / 10;
      var off = Math.sin(swPhase - pi * 0.62) * amp * (0.10 + u * u * 1.48);
      sp.push({ x: curP.x - tdy * off, y: curP.y + tdx * off, tx: tdx, ty: tdy, nx: -tdy, ny: tdx });
    }

    function bodyAt(idx, side) {
      var k = clamp(idx, 0, 9.99);
      var n = Math.floor(k);
      var fr = k - n;
      var a0 = sp[n];
      var b0 = sp[n + 1] || a0;
      var w0 = KOI_WIDTH[Math.min(8, n)];
      var w1 = KOI_WIDTH[Math.min(8, n + 1)];
      var w = (w0 + (w1 - w0) * fr) * side * kScale;
      return [
        a0.x + (b0.x - a0.x) * fr + (a0.nx + (b0.nx - a0.nx) * fr) * w,
        a0.y + (b0.y - a0.y) * fr + (a0.ny + (b0.ny - a0.ny) * fr) * w
      ];
    }

    // Offset deep water shadow
    ctx.save();
    ctx.translate(4.8 * kScale, 9.2 * kScale);
    ctx.globalAlpha = alpha * 0.25;
    ctx.fillStyle = '#052a32';
    this._drawKoiBodyPath(ctx, sp, kScale);
    ctx.fill();
    this._drawKoiTail(ctx, sp, swPhase, 17, kScale);
    ctx.restore();

    var coat = this._getKoiCoat(e.koiSeed || e.id || 17, e.koiCoat || 0, !!e.isDragonKoi);

    // Translucent pectoral/pelvic fins & dual-layered forked tail
    var flap = Math.sin(swPhase * 0.55) * 0.16;
    ctx.fillStyle = coat.fin;
    ctx.globalAlpha = alpha * 0.64;
    for (var side = -1; side <= 1; side += 2) {
      this._drawKoiFinFan(ctx, sp[2], side, 5.8, 14.5, 0.94 + flap * side, 5.6, kScale);
      this._drawKoiFinFan(ctx, sp[5], side, 5.0, 7.8, 0.72 - flap * side, 3.2, kScale);
    }
    ctx.globalAlpha = alpha * 0.74;
    this._drawKoiTail(ctx, sp, swPhase, 19.5, kScale);
    ctx.globalAlpha = alpha * 0.50;
    this._drawKoiTail(ctx, sp, swPhase, 11.2, kScale);
    ctx.globalAlpha = alpha;

    // Clipped organic body silhouette + traditional patterned blobs + dorsal water sheen
    ctx.save();
    this._drawKoiBodyPath(ctx, sp, kScale);
    ctx.fillStyle = coat.base;
    ctx.fill();
    ctx.clip();
    for (var bi = 0; bi < coat.blobs.length; bi++) {
      var bl = coat.blobs[bi];
      var mapped = [];
      for (var bj = 0; bj < bl.pts.length; bj++) {
        mapped.push(bodyAt(bl.pts[bj][0], bl.pts[bj][1]));
      }
      this._drawSmoothPoly(ctx, mapped);
      ctx.fillStyle = bl.col;
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 1.6 * kScale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var hi = 2; hi < 8; hi++) {
      var hp = bodyAt(hi, 0.34);
      if (hi === 2) ctx.moveTo(hp[0], hp[1]);
      else ctx.lineTo(hp[0], hp[1]);
    }
    ctx.stroke();
    ctx.restore();

    // Subtle crisp outline on body for high legibility over celadon water
    ctx.save();
    ctx.globalAlpha = alpha * 0.34;
    ctx.strokeStyle = coat.base === '#1d2029' ? '#fdf6ea' : '#3a1b0e';
    ctx.lineWidth = 0.85;
    this._drawKoiBodyPath(ctx, sp, kScale);
    ctx.stroke();
    ctx.restore();

    // Eyes & whiskers anchored to spine head
    var darkCoat = coat.base === '#1d2029';
    var eRad = (!isTitle && !e.cleanSolo && e.diveTimer <= 0) ? 1.85 * kScale : 1.4 * kScale;
    ctx.fillStyle = darkCoat ? '#fdf6ea' : '#1b2224';
    for (var es = -1; es <= 1; es += 2) {
      var ep = bodyAt(0.55, es * 0.86);
      ctx.beginPath();
      ctx.arc(ep[0], ep[1], eRad, 0, Math.PI * 2);
      ctx.fill();
    }
    var headSp = sp[0];
    ctx.strokeStyle = e.isDragonKoi ? '#fff6bd' : coat.fin;
    ctx.lineWidth = (e.isDragonKoi ? 1.45 : 1.0) * kScale;
    ctx.lineCap = 'round';
    var wMul = e.isDragonKoi ? 1.45 : 1.0;
    for (var ws = -1; ws <= 1; ws += 2) {
      var ww = Math.sin(swPhase * 0.65 + ws) * 1.4 * kScale;
      var mxw = headSp.x + headSp.tx * 3.1 * kScale + headSp.nx * ws * 2.0 * kScale;
      var myw = headSp.y + headSp.ty * 3.1 * kScale + headSp.ny * ws * 2.0 * kScale;
      ctx.beginPath();
      ctx.moveTo(mxw, myw);
      ctx.quadraticCurveTo(
        mxw + headSp.tx * 3.8 * wMul * kScale + headSp.nx * ws * 3.4 * wMul * kScale,
        myw + headSp.ty * 3.8 * wMul * kScale + headSp.ny * ws * 3.4 * wMul * kScale,
        mxw + headSp.tx * 4.2 * wMul * kScale + headSp.nx * (ws * 6.0 * wMul * kScale + ww),
        myw + headSp.ty * 4.2 * wMul * kScale + headSp.ny * (ws * 6.0 * wMul * kScale + ww)
      );
      ctx.stroke();
    }

    if (nearLotus) {
      ctx.fillStyle = 'rgba(255, 130, 148, 0.56)';
      for (var bs = -1; bs <= 1; bs += 2) {
        var bp = bodyAt(1.1, bs * 0.72);
        ctx.beginPath();
        ctx.arc(bp[0], bp[1], 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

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
    if (!isTitle && !e.cleanSolo && e.diveTimer <= 0) {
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

  CyberPondRender.prototype._drawPuffer = function (ctx, e, hasCannon, hasPerpPinball, t) {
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

    if (arming) {
      drawImg(ctx, this.sprites.redGlow, -46, -46, 92, 92);
    } else if (e.sourMode && e.pinballTimer > 0) {
      drawImg(ctx, hasCannon ? this.sprites.redGlow : this.sprites.limeGlow, -44, -44, 88, 88);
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

    // Contact shadow
    ctx.fillStyle = 'rgba(11, 34, 42, 0.40)';
    ctx.beginPath();
    ctx.ellipse(2, 4.5, r * 1.05, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elastic squash-and-stretch puff physics on hit/arm/launch/bounce + vortex pull!
    var sq = e.puffSquash || 0;
    var sx = 1;
    var sy = 1;
    if (sq > 0.01) {
      var osc = Math.sin(sq * Math.PI * 2.5) * sq * 0.24;
      sx += osc;
      sy -= osc * 0.82;
    }
    if (arming) {
      var armPulse = Math.sin((t || 0) * 34) * (0.08 + prog * 0.08);
      sx += armPulse;
      sy -= armPulse * 0.7;
    }
    var pPull = e.vortexPull || 0;
    if (pPull > 0.02) {
      sx *= (1 + pPull * 0.50);
      sy *= (1 / (1 + pPull * 0.30));
    }

    var tiltAng = e.pinballTimer > 0 ? (e.angle || 0) : 0;
    ctx.save();
    if (tiltAng !== 0) ctx.rotate(tiltAng);
    ctx.scale(sx, sy);
    if (tiltAng !== 0) ctx.rotate(-tiltAng);

    // Subtle spin wobble in pinball mode (keeps puckered >_< face readable while spinning!)
    var bodySpin = e.pinballTimer > 0 ? Math.sin(e.phase * 2.4) * 0.36 : Math.sin(e.phase * 0.5) * 0.08;
    ctx.rotate(bodySpin);

    var spr = e.sourMode
      ? (hasCannon ? this.pufferSprites.cannon : this.pufferSprites.sour)
      : (arming && Math.floor(e.armTimer * 18) % 2 === 0 ? this.pufferSprites.arming : this.pufferSprites.normal);
    var drawSz = (r / 34) * 120;
    drawImg(ctx, spr, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
    ctx.restore();

    if (arming) {
      ctx.fillStyle = 'rgba(255, 253, 244, 0.28)';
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

  CyberPondRender.prototype._drawFakeKoi = function (ctx, e, darkNight, t) {
    var stiffWag = Math.sin(e.phase * 1.15) * 0.16;
    var glitchPulse = Math.sin(t * 8.5 + e.phase * 2.1);
    var isGlitchTick = (e.fakeState === 'disguised' || e.fakeState === 'staring') && glitchPulse > 0.72;
    var jitterX = e.fakeState === 'staring' ? Math.sin(t * 70) * 1.8 : (isGlitchTick ? Math.sin(t * 95) * 1.6 : 0);
    var jitterY = e.fakeState === 'staring' ? Math.cos(t * 62) * 1.5 : 0;

    // Clear Wave 2+ impostor tell: faint cyber-ripple + broken vermilion-cyan glitch dashed halo!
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
    ctx.ellipse(2, 4.5, 16, 8.2, e.angle, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(e.angle);

    // 1. Articulated High-DPR Celadon Blue-Fish Body & Tail underneath the sloppy gold-foil disguise!
    ctx.save();
    ctx.translate(-5.8, 0);
    ctx.rotate(stiffWag);
    drawImg(ctx, this.botSprites.blueTail, -22 * 0.84, -20.5 * 0.5, 22, 20.5);
    ctx.restore();

    var baseBodySpr = darkNight ? this.botSprites.blueNightBody : this.botSprites.blueDayBody;
    drawImg(ctx, baseBodySpr, -31.5 * 0.44, -22 * 0.5, 31.5, 22);

    // Sloppy gold-foil paper cape wrapped halfway over the blue porcelain back (leaving blue tail & barcode peeking!)
    ctx.fillStyle = 'rgba(220, 196, 114, 0.88)';
    ctx.strokeStyle = '#5c4b22';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-4, -7.8);
    ctx.quadraticCurveTo(6, -9.2, 11, -4.5);
    ctx.lineTo(11, 4.5);
    ctx.quadraticCurveTo(6, 9.2, -4, 7.8);
    ctx.lineTo(-2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Pre-Baked High-DPR Crooked Gold-Foil Mask wobbling atop snout!
    var maskWobble = 0.16 + Math.sin(t * 11 + e.phase) * 0.08;
    var maskSpr = (e.fakeState === 'staring' || e.fakeState === 'rushing')
      ? this.impostorSprites.maskStare
      : (e.fakeState === 'mocking' ? this.impostorSprites.maskMock : this.impostorSprites.maskNormal);
    ctx.save();
    ctx.translate(6.8, 0);
    ctx.rotate(maskWobble);
    drawImg(ctx, maskSpr, -13, -13, 26, 26);
    ctx.restore();

    // 3. Pre-Baked High-DPR Gleaming Metallic Silver Paperclip + Periodic Star Specular Glint!
    ctx.save();
    ctx.translate(12.2, -3.5);
    ctx.rotate(-0.42);
    drawImg(ctx, this.impostorSprites.paperclip, -11.5, -7.2, 23, 14.4);
    var glint = Math.max(0, Math.sin(t * 4.8 + e.phase) - 0.62) * 2.6;
    if (glint > 0.05) {
      ctx.fillStyle = '#ffffff';
      var gs = 3.6 * glint;
      ctx.beginPath();
      ctx.moveTo(4.5, -2.5 - gs);
      ctx.lineTo(4.5 + gs * 0.28, -2.5 - gs * 0.28);
      ctx.lineTo(4.5 + gs, -2.5);
      ctx.lineTo(4.5 + gs * 0.28, -2.5 + gs * 0.28);
      ctx.lineTo(4.5, -2.5 + gs);
      ctx.lineTo(4.5 - gs * 0.28, -2.5 + gs * 0.28);
      ctx.lineTo(4.5 - gs, -2.5);
      ctx.lineTo(4.5 - gs * 0.28, -2.5 - gs * 0.28);
      ctx.closePath();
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

    if (e.fakeState === 'disguised' && !(e.sayTimer > 0 && e.say)) {
      ctx.save();
      var tagY = e.y - 23;
      ctx.fillStyle = 'rgba(246, 239, 224, 0.92)';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 1.3;
      ctx.fillRect(e.x - 11, tagY - 7, 22, 13);
      ctx.strokeRect(e.x - 11, tagY - 7, 22, 13);
      ctx.fillStyle = '#c43726';
      ctx.font = '900 9.5px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('伪?', e.x, tagY);
      ctx.restore();
    } else if (e.fakeState === 'staring') {
      ctx.save();
      ctx.fillStyle = '#fffdf4';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2.6;
      ctx.font = '900 14px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.strokeText('O_O 米?!', e.x, e.y - 23);
      ctx.fillText('O_O 米?!', e.x, e.y - 23);
      ctx.restore();
    } else if (e.fakeState === 'mocking' && !(e.sayTimer > 0 && e.say)) {
      ctx.save();
      ctx.fillStyle = '#ffe585';
      ctx.strokeStyle = '#1b2224';
      ctx.lineWidth = 2.4;
      ctx.font = '900 12px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.strokeText('略略略~', e.x, e.y - 21);
      ctx.fillText('略略略~', e.x, e.y - 21);
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawBoss = function (ctx, e, t, sim) {
    ctx.save();
    ctx.translate(e.x, e.y);

    // Monumental submerged shadow
    ctx.fillStyle = 'rgba(6, 18, 28, 0.46)';
    ctx.beginPath();
    ctx.ellipse(5, 9, 48, 32, e.angle, 0, Math.PI * 2);
    ctx.fill();

    if (e.telegraphTimer > 0) {
      var tp = 1 - e.telegraphTimer / 0.78;
      ctx.strokeStyle = 'rgba(61, 134, 255, ' + (0.85 - tp * 0.4).toFixed(3) + ')';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, 46 + tp * 38, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(e.angle);

    // 1. Pre-Baked Articulated Cobalt-Porcelain Whale-Koi Tail Fluke
    var flukeWag = Math.sin(t * 4.8) * 0.22;
    ctx.save();
    ctx.translate(-34, 0);
    ctx.rotate(flukeWag);
    drawImg(ctx, this.bossSprites.fluke, -54 * 0.82, -54 * 0.5, 54, 54);
    ctx.restore();

    // 2. Pre-Baked Monumental Jingdezhen Porcelain Whale-Koi Body!
    var bossBody = e.hurtFlash > 0 ? this.bossSprites.bodyHurt : this.bossSprites.body;
    drawImg(ctx, bossBody, -104 * 0.48, -76 * 0.5, 104, 76);

    // 3. Expressive Eyes (X_X when cracked/stunned vs fierce cobalt-gold gaze when armored)
    if (e.armor <= 0 || e.stunTimer > 0.4) {
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(22, -16); ctx.lineTo(29, -9); ctx.moveTo(29, -16); ctx.lineTo(22, -9);
      ctx.moveTo(22, 9); ctx.lineTo(29, 16); ctx.moveTo(29, 9); ctx.lineTo(22, 16);
      ctx.stroke();
    } else {
      for (var side = -1; side <= 1; side += 2) {
        ctx.fillStyle = '#fffdf6';
        ctx.strokeStyle = '#122c56';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(25, side * 12.5, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#141a1d';
        ctx.beginPath();
        ctx.arc(26.2, side * 12.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd866';
        ctx.beginPath();
        ctx.arc(27.0, side * 12.5 - 1.0, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Pre-Baked Detailed Hammered Brass Megaphone Snout!
    ctx.save();
    ctx.translate(10, 0);
    var megaScale = e.telegraphTimer > 0 ? 1 + Math.sin(t * 28) * 0.14 : 1;
    ctx.scale(megaScale, megaScale);
    drawImg(ctx, this.bossSprites.megaphone, -44 * 0.42, -37 * 0.5, 44, 37);
    ctx.restore();

    // 4b. Endless W12+ «伪装大塘王» oversized crooked gold-foil mask + gleaming giant silver paperclip!
    if (e.disguised) {
      // Sloppy oversized gold-foil disguise cape over porcelain back
      ctx.fillStyle = 'rgba(226, 200, 112, 0.84)';
      ctx.strokeStyle = '#5c4616';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-24, -24);
      ctx.quadraticCurveTo(10, -29, 28, -14);
      ctx.lineTo(28, 14);
      ctx.quadraticCurveTo(10, 29, -24, 24);
      ctx.lineTo(-16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Oversized crooked wobbling gold-foil koi mask over snout
      ctx.save();
      ctx.translate(22, 2);
      ctx.rotate(0.22 + Math.sin(t * 9.5 + e.phase) * 0.09);
      drawImg(ctx, this.impostorSprites.maskNormal, -31, -31, 62, 62);
      ctx.restore();

      // Gleaming giant silver paperclip clipped crookedly atop forehead + rotating specular glint!
      ctx.save();
      ctx.translate(32, -12);
      ctx.rotate(-0.46);
      drawImg(ctx, this.impostorSprites.paperclip, -28, -17.5, 56, 35);
      var bGlint = Math.max(0, Math.sin(t * 5.2 + e.phase) - 0.52) * 2.1;
      if (bGlint > 0.05) {
        ctx.fillStyle = '#ffffff';
        var gs = 7.5 * bGlint;
        ctx.beginPath();
        ctx.moveTo(11, -6 - gs);
        ctx.lineTo(11 + gs * 0.28, -6 - gs * 0.28);
        ctx.lineTo(11 + gs, -6);
        ctx.lineTo(11 + gs * 0.28, -6 + gs * 0.28);
        ctx.lineTo(11, -6 + gs);
        ctx.lineTo(11 - gs * 0.28, -6 + gs * 0.28);
        ctx.lineTo(11 - gs, -6);
        ctx.lineTo(11 - gs * 0.28, -6 - gs * 0.28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    // Disguised Pond-King broken golden-vermilion glitch halo + crisp label badge
    if (e.disguised) {
      ctx.save();
      ctx.strokeStyle = Math.sin(t * 10) > 0.65 ? '#76f2ff' : 'rgba(255, 209, 71, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 24;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      var bTagY = (e.y < 146) ? (e.y + 62) : (e.y - 60);
      ctx.fillStyle = 'rgba(246, 239, 224, 0.95)';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 1.6;
      ctx.fillRect(e.x - 30, bTagY - 9, 60, 18);
      ctx.strokeRect(e.x - 30, bTagY - 9, 60, 18);
      ctx.fillStyle = '#c43726';
      ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('伪塘王?', e.x, bTagY + 0.5);
      ctx.restore();
    }

    // 5. Layered Crackable Blue-and-White Porcelain Armor Plates!
    if (e.armor > 0) {
      var crackedRatio = 1 - (e.armor / Math.max(1, e.maxArmor || 3));
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(t * 0.72);
      for (var layer = 0; layer < e.armor; layer++) {
        var ar = 44 + layer * 6.5;
        for (var seg = 0; seg < 3; seg++) {
          var sa = (seg / 3) * Math.PI * 2 + layer * 0.52;
          var ea = sa + 1.52;
          // Porcelain plate base arc
          ctx.strokeStyle = e.hitCooldown > 0 ? '#ffe585' : (layer % 2 === 0 ? '#f4f9ff' : '#3574ec');
          ctx.lineWidth = 5.4;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.arc(0, 0, ar, sa, ea);
          ctx.stroke();

          // Cobalt kiln trim hairline along plate edge
          ctx.strokeStyle = layer % 2 === 0 ? '#2056c2' : '#e6f4ff';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(0, 0, ar, sa + 0.06, ea - 0.06);
          ctx.stroke();

          // Visible porcelain fracture crack lines once damaged!
          if (crackedRatio > 0.05) {
            var midA = (sa + ea) * 0.5;
            ctx.strokeStyle = '#122c56';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(Math.cos(midA) * (ar - 4), Math.sin(midA) * (ar - 4));
            ctx.lineTo(Math.cos(midA + 0.06) * ar, Math.sin(midA + 0.06) * ar);
            ctx.lineTo(Math.cos(midA - 0.04) * (ar + 4), Math.sin(midA - 0.04) * (ar + 4));
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    } else {
      // Pulsing gold "吸爆它!" vulnerable cue
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 71, ' + (0.55 + 0.35 * Math.sin(t * 10)).toFixed(3) + ')';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 6. Subtle 0.45s Dashed Golden Arc Cue pointing from Boss -> nearest bait/vortex (zero-word "以涡破甲"!)
    if (sim && sim.bossArcCue && sim.bossArcCue.timer > 0) {
      var cue = sim.bossArcCue;
      var cf = clamp(cue.timer / (cue.maxTimer || 0.45), 0, 1);
      var ax0 = cue.fromX;
      var ay0 = cue.fromY;
      var ax1 = cue.toX;
      var ay1 = cue.toY;
      var mx = (ax0 + ax1) * 0.5;
      var my = (ay0 + ay1) * 0.5;
      var dx = ax1 - ax0;
      var dy = ay1 - ay0;
      var dLen = Math.hypot(dx, dy) || 1;
      // Graceful curved arc control point bowed perpendicular to vector
      var cpx = mx - (dy / dLen) * 28;
      var cpy = my + (dx / dLen) * 28;

      ctx.save();
      ctx.globalAlpha = Math.min(1, cf * 1.65);
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 3.0;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -(1 - cf) * 44;
      ctx.beginPath();
      ctx.moveTo(ax0, ay0);
      ctx.quadraticCurveTo(cpx, cpy, ax1, ay1);
      ctx.stroke();
      ctx.setLineDash([]);

      // Golden arrowhead at destination pointing to bait/vortex
      var endAng = Math.atan2(ay1 - cpy, ax1 - cpx);
      ctx.save();
      ctx.translate(ax1, ay1);
      ctx.rotate(endAng);
      ctx.fillStyle = '#ffe585';
      ctx.strokeStyle = '#8c5308';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Pulsing golden destination cue ring
      ctx.strokeStyle = 'rgba(255, 224, 118, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ax1, ay1, 14 + (1 - cf) * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };

  CyberPondRender.prototype._drawCornerLotusPads = function (ctx, sim) {
    var t = sim.time;
    var pads = sim.LOTUS_CORNERS;
    var isNight = sim.wave >= 5;
    var shFrac = sim.lotusShudderTimer > 0 ? clamp(sim.lotusShudderTimer / (sim.lotusShudderMax || 0.65), 0, 1) : 0;
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i];
      var sway = Math.sin(t * 1.1 + p.phase) * 0.08;
      var shudderRot = shFrac > 0 ? Math.sin(t * 58 + i * 1.7) * 0.22 * shFrac : 0;
      var shudderOff = shFrac > 0 ? Math.cos(t * 64 + i * 2.1) * 3.8 * shFrac : 0;
      var shudderScale = shFrac > 0 ? (1 + Math.sin(t * 48 + i) * 0.08 * shFrac) : 1;
      var bx = p.x + Math.cos(t * 0.9 + p.phase) * 1.8 + shudderOff;
      var by = p.y + Math.sin(t * 1.2 + p.phase) * 1.8 - shudderOff * 0.6;
      var spr = p.hasBud
        ? (isNight ? this.lotusSprites.nightBud : this.lotusSprites.dayBud)
        : (isNight ? this.lotusSprites.nightPlain : this.lotusSprites.dayPlain);
      var drawSize = (p.r / 46) * 128;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(p.phase + sway + shudderRot);
      ctx.scale(shudderScale, shudderScale);
      drawImg(ctx, spr, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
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

    // Wave 2+ staggered impostor debut: 0.65s golden spotlight halo + ONE crisp opaque xuan-paper callout!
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
        if (fakeToastActive && sim.fakeToast.spotlightTimer > 0) {
          // Dramatic 0.65s golden spotlight halo introducing the impostor after W2 banner clears!
          var spotFrac = clamp(sim.fakeToast.spotlightTimer / (sim.fakeToast.spotlightMax || 0.65), 0, 1);
          var spotSize = 86 + (1 - spotFrac) * 44;
          ctx.save();
          ctx.globalAlpha = 0.55 + spotFrac * 0.45;
          drawImg(ctx, this.sprites.goldGlow, targetFake.x - spotSize * 0.5, targetFake.y - spotSize * 0.5, spotSize, spotSize);
          ctx.strokeStyle = '#ffd147';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(targetFake.x, targetFake.y, 20 + (1 - spotFrac) * 28, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#fff9d6';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(targetFake.x, targetFake.y, 22 + spotFrac * 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (fakeToastActive) {
          var fp = (t * 1.5) % 1;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 209, 71, ' + (0.78 * (1 - fp)).toFixed(3) + ')';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(targetFake.x, targetFake.y, 20 + fp * 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Dynamically offset impostor callout away from BOTH top wave banner AND active Boss bounding box!
        var topAvoidY = (sim.bannerTimer > 0 || sim.waveFinishTimer > 0) ? 98 : 44;
        var activeBoss = null;
        for (var bi = 0; bi < sim.entities.length; bi++) {
          if (sim.entities[bi].alive && sim.entities[bi].type === 'boss') {
            activeBoss = sim.entities[bi];
            break;
          }
        }
        var cands = [
          { x: targetFake.x, y: targetFake.y - 44, dir: 'down' },
          { x: targetFake.x, y: targetFake.y + 42, dir: 'up' },
          { x: clamp(targetFake.x - 96, 76, POND_W - 76), y: targetFake.y, dir: 'none' },
          { x: clamp(targetFake.x + 96, 76, POND_W - 76), y: targetFake.y, dir: 'none' },
          { x: targetFake.x, y: POND_H - 36, dir: 'up' }
        ];
        var bestCand = cands[0];
        var bestPen = 1e9;
        for (var ci = 0; ci < cands.length; ci++) {
          var cand = cands[ci];
          var cxC = clamp(cand.x, 76, POND_W - 76);
          var cyC = clamp(cand.y, 24, POND_H - 24);
          var pen = ci * 8;
          if (cyC - 14 < topAvoidY) pen += 400;
          if (cyC + 14 > POND_H - 12) pen += 300;
          if (activeBoss) {
            var bdx = Math.abs(cxC - activeBoss.x);
            var bdy = Math.abs(cyC - activeBoss.y);
            if (bdx < 114 && bdy < 72) pen += 600;
          }
          if (pen < bestPen) {
            bestPen = pen;
            bestCand = { x: cxC, y: cyC, dir: cand.dir };
          }
        }
        this._drawGuidePill(
          ctx,
          bestCand.x,
          bestCand.y,
          '伪人！旁丢白米验真',
          '#c43726',
          bestCand.dir
        );
      }
    }

    // W1 Organic «清浊双绝» Micro-Cue (1.35s translucent cyan-gold arc hint after first W1 vortex!)
    if (sim.dualHintCue && sim.dualHintCue.timer > 0) {
      var dh = sim.dualHintCue;
      var dhMax = dh.maxTimer || 1.35;
      var dhElapsed = dhMax - dh.timer;
      var fadeIn = clamp(dhElapsed / 0.18, 0, 1);
      var fadeOut = clamp(dh.timer / 0.28, 0, 1);
      var dhAlpha = fadeIn * fadeOut * 0.90;
      if (dhAlpha > 0.02) {
        var mx = (dh.bx + dh.kx) * 0.5;
        var my = (dh.by + dh.ky) * 0.5;
        var ddx = dh.kx - dh.bx;
        var ddy = dh.ky - dh.by;
        var ddLen = Math.hypot(ddx, ddy) || 1;
        var cpx = clamp(mx - (ddy / ddLen) * 26, 28, POND_W - 28);
        var cpy = clamp(my + (ddx / ddLen) * 26, 98, POND_H - 36);

        ctx.save();
        ctx.globalAlpha = dhAlpha;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(108, 245, 255, 0.52)';
        ctx.lineWidth = 6.5;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -t * 36;
        ctx.beginPath();
        ctx.moveTo(dh.bx, dh.by);
        ctx.quadraticCurveTo(cpx, cpy, dh.kx, dh.ky);
        ctx.stroke();

        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(dh.bx, dh.by);
        ctx.quadraticCurveTo(cpx, cpy, dh.kx, dh.ky);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#7bf5ff';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(dh.bx, dh.by, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(dh.kx, dh.ky, 24, 0, Math.PI * 2);
        ctx.stroke();

        var arcMidX = 0.25 * dh.bx + 0.5 * cpx + 0.25 * dh.kx;
        var arcMidY = 0.25 * dh.by + 0.5 * cpy + 0.25 * dh.ky;
        var pillY = clamp(arcMidY - 18, (sim.bannerTimer > 0 ? 104 : 52), POND_H - 34);
        ctx.globalAlpha = dhAlpha * 0.94;
        this._drawGuidePill(ctx, arcMidX, pillY, '一划串涡+金环 = 清浊双绝', '#1b6d75', 'none');
        ctx.restore();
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

  // Pre-Aim Cyan-Gold Chain Line («划水青金预瞄连线») during active drag across chained targets!
  CyberPondRender.prototype._drawPreAimChain = function (ctx, sim) {
    var chain = sim.aimChain;
    if (!chain || !chain.active || !chain.targets || chain.targets.length < 2) return;
    var list = chain.targets;
    var t = sim.time;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Glowing cyan outer aura dashed connector
    ctx.strokeStyle = 'rgba(108, 245, 255, 0.52)';
    ctx.lineWidth = 7.5;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -t * 46;
    ctx.beginPath();
    ctx.moveTo(list[0].x, list[0].y);
    for (var i = 1; i < list.length; i++) {
      ctx.lineTo(list[i].x, list[i].y);
    }
    ctx.stroke();

    // 2. Crisp gold-white core dashed connector
    ctx.strokeStyle = chain.isDual ? '#ffe066' : '#a8fbff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(list[0].x, list[0].y);
    for (var j = 1; j < list.length; j++) {
      ctx.lineTo(list[j].x, list[j].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Rotating cyan-gold lock reticles on each chained target
    for (var k = 0; k < list.length; k++) {
      var tg = list[k];
      var r = (tg.kind === 'koi' ? 27 : 25) + Math.sin(t * 11 + k) * 2.2;
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.rotate(t * 2.2 * (k % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = tg.kind === 'koi' ? '#ffe066' : '#76f2ff';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fffdf4';
      for (var d = 0; d < 4; d++) {
        var da = (d / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(da) * r, Math.sin(da) * r, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Compact midpoint cue badge when chaining Vortex + Golden Koi («清浊双绝!»)
    if (chain.isDual) {
      var midX = clamp((list[0].x + list[1].x) * 0.5, 58, POND_W - 58);
      var midY = clamp((list[0].y + list[1].y) * 0.5 - 16, 62, POND_H - 36);
      ctx.fillStyle = 'rgba(246, 239, 224, 0.94)';
      ctx.strokeStyle = '#c43726';
      ctx.lineWidth = 1.6;
      ctx.fillRect(midX - 36, midY - 10, 72, 20);
      ctx.strokeRect(midX - 36, midY - 10, 72, 20);
      ctx.fillStyle = '#c43726';
      ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('清浊双绝!', midX, midY + 0.5);
    }

    ctx.restore();
  };

  CyberPondRender.prototype._drawSwipeStroke = function (ctx, sim) {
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
  };

  CyberPondRender.prototype._drawHoverAndCursor = function (ctx, sim) {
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
      if (p.kind === 'foil') {
        // Tumbling metallic gold-foil shred with crisp crease highlight!
        var fl = 0.45 + 0.55 * Math.abs(Math.cos(p.rot * 1.6));
        ctx.scale(1, fl);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#6b4f14';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-p.size * 1.2, -p.size * 0.5);
        ctx.lineTo(p.size * 1.1, -p.size * 0.75);
        ctx.lineTo(p.size * 0.85, p.size * 0.75);
        ctx.lineTo(-p.size * 0.9, p.size * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'chip') {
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
        drawImg(ctx, this.impostorSprites.maskNormal, -15, -15, 30, 30);
      } else if (fp.kind === 'paperclip') {
        drawImg(ctx, this.impostorSprites.paperclip, -15, -9.5, 30, 19);
      } else if (fp.kind === 'giantMask') {
        drawImg(ctx, this.impostorSprites.maskNormal, -29, -29, 58, 58);
      } else if (fp.kind === 'giantPaperclip') {
        drawImg(ctx, this.impostorSprites.paperclip, -27, -17, 54, 34);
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

  CyberPondRender.prototype._drawStampsOnly = function (ctx, sim) {
    for (var s = 0; s < sim.stamps.length; s++) {
      var st = sim.stamps[s];
      var p = 1 - st.life / st.maxLife;
      var pop = p < 0.14 ? 1.38 - (p / 0.14) * 0.38 : 1.0;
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
  };

  // 防重叠防抖 AI 味伪人聊天气泡（逗号优先折行 + 5 轮 AABB 排重 + 平滑跟随 + 鱼嘴尖尾）
  CyberPondRender.prototype._drawSpeechBubbles = function (ctx, sim, dt) {
    if (!sim || sim.mode !== 'playing') {
      this._bubMem = {};
      return;
    }
    var list = [];
    var i, j, n;
    ctx.save();
    ctx.font = '700 11px ' + FONT_SANS;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    function foldLine(text) {
      if (ctx.measureText(text).width <= 106) return [text];
      var ci = text.indexOf('，');
      var cut = (ci > 1 && ci < text.length - 2) ? (ci + 1) : Math.ceil(text.length * 0.5);
      return [text.slice(0, cut).replace(/，$/, ''), text.slice(cut)];
    }

    for (i = 0; i < sim.entities.length; i++) {
      var f = sim.entities[i];
      if (!f.alive || !(f.sayTimer > 0) || !f.say) continue;
      var ln = foldLine(f.say);
      var tw = 0;
      for (j = 0; j < ln.length; j++) tw = Math.max(tw, ctx.measureText(ln[j]).width);
      var bw = Math.ceil(tw) + 16;
      var bh = ln.length * 14 + 10;
      var tx = clamp(f.x - bw * 0.5, 8, POND_W - bw - 8);
      var ty = f.y - bh - 20;
      if (ty < 52) ty = f.y + 22;
      var mem = this._bubMem[f.id];
      var bx = tx;
      var by = ty;
      var age = 0;
      if (mem && mem.say === f.say) {
        var k = Math.min(1, dt * 6);
        bx = mem.x + (tx - mem.x) * k;
        by = mem.y + (ty - mem.y) * k;
        age = mem.age + dt;
      }
      list.push({
        f: f,
        ln: ln,
        w: bw,
        h: bh,
        x: bx,
        y: by,
        age: age,
        a: clamp(f.sayTimer * 2.8, 0, 1),
        mock: f.fakeState === 'mocking'
      });
    }

    for (n = 0; n < 5; n++) {
      for (i = 0; i < list.length; i++) {
        var p = list[i];
        for (j = i + 1; j < list.length; j++) {
          var q = list[j];
          var ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) + 5;
          var oy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) + 5;
          if (ox > 0 && oy > 0 && ox < 32) {
            var z = p.x < q.x ? 1 : -1;
            p.x = clamp(p.x - z * ox * 0.5, 6, POND_W - 6 - p.w);
            q.x = clamp(q.x + z * ox * 0.5, 6, POND_W - 6 - q.w);
          } else if (ox > 0 && oy > 0) {
            var sy = (p.y + p.h * 0.5) < (q.y + q.h * 0.5) ? 1 : -1;
            p.y -= sy * oy * 0.5;
            q.y += sy * oy * 0.5;
          }
        }
        p.y = clamp(p.y, 46, POND_H - 42 - p.h);
      }
    }

    var nextMem = {};
    for (i = 0; i < list.length; i++) {
      var o = list[i];
      nextMem[o.f.id] = { x: o.x, y: o.y, age: o.age, say: o.f.say };
      var pop = 0.72 + 0.28 * (1 - Math.pow(1 - clamp(o.age * 7, 0, 1), 3));
      var cx = o.x + o.w * 0.5;
      var cy = o.y + o.h * 0.5;
      var hx = o.f.x;
      var hy = o.f.y;
      var below = cy > hy;

      ctx.save();
      ctx.globalAlpha = o.a * clamp(0.28 + o.age * 7, 0, 1);
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);
      ctx.translate(-cx, -cy);

      var fillCol = o.mock ? '#fff2cc' : '#fdf9ee';
      var strokeCol = o.mock ? '#c43726' : '#1b4349';
      ctx.fillStyle = fillCol;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.4;

      var tbx = clamp(hx, o.x + 12, o.x + o.w - 12);
      var tby = below ? (o.y + 1.5) : (o.y + o.h - 1.5);
      var tm = Math.hypot(hx - tbx, hy - tby) || 1;
      var tl = Math.min(tm - 8, 22);
      if (tl > 3) {
        ctx.beginPath();
        ctx.moveTo(tbx - 4.5, tby);
        ctx.lineTo(tbx + 4.5, tby);
        ctx.lineTo(tbx + ((hx - tbx) / tm) * tl, tby + ((hy - tby) / tm) * tl);
        ctx.closePath();
        ctx.fill();
      }

      var r = 8;
      ctx.beginPath();
      ctx.moveTo(o.x + r, o.y);
      ctx.arcTo(o.x + o.w, o.y, o.x + o.w, o.y + o.h, r);
      ctx.arcTo(o.x + o.w, o.y + o.h, o.x, o.y + o.h, r);
      ctx.arcTo(o.x, o.y + o.h, o.x, o.y, r);
      ctx.arcTo(o.x, o.y, o.x + o.w, o.y, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = o.mock ? '#8f1f12' : '#17222b';
      for (j = 0; j < o.ln.length; j++) {
        ctx.fillText(o.ln[j], o.x + 8, o.y + 12 + j * 14);
      }
      ctx.restore();
    }
    this._bubMem = nextMem;
    ctx.restore();
  };

  // 捞起活人后的轻盈宣纸水墨诗签条（自动避让波次横幅，不遮挡操作区）
  CyberPondRender.prototype._drawLivePersonaBanner = function (ctx, sim) {
    var pb = sim && sim.livePersonaBanner;
    if (!pb || pb.timer <= 0 || !pb.line) return;
    if (sim.bannerTimer > 0.35 || sim.mode !== 'playing') return;
    var elapsed = pb.maxTimer - pb.timer;
    var fadeIn = clamp(elapsed * 5.2, 0, 1);
    var fadeOut = clamp(pb.timer * 2.4, 0, 1);
    var alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.02) return;

    var slideY = (1 - (1 - Math.pow(1 - fadeIn, 3))) * 10;
    var boxW = POND_W - 28;
    var boxH = 44;
    var bx = 14;
    var by = 18 + slideY;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pb.isDragon ? 'rgba(66, 36, 8, 0.90)' : 'rgba(12, 46, 52, 0.88)';
    ctx.strokeStyle = pb.isDragon ? '#ffd447' : 'rgba(253, 246, 234, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx + 10, by);
    ctx.arcTo(bx + boxW, by, bx + boxW, by + boxH, 10);
    ctx.arcTo(bx + boxW, by + boxH, bx, by + boxH, 10);
    ctx.arcTo(bx, by + boxH, bx, by, 10);
    ctx.arcTo(bx, by, bx + boxW, by, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pb.isDragon ? '#ffe484' : '#a8e6dc';
    ctx.font = '800 10.5px ' + FONT_SANS;
    ctx.fillText('捞到活人 · ' + pb.role, POND_W * 0.5, by + 13);

    ctx.fillStyle = '#fdf6ea';
    ctx.font = '900 15px ' + FONT_SERIF;
    ctx.fillText('「' + pb.line + '」', POND_W * 0.5, by + 31);
    ctx.restore();
  };

  CyberPondRender.prototype._drawFloatingTexts = function (ctx, sim) {
    for (var f = 0; f < sim.floatingTexts.length; f++) {
      var ft = sim.floatingTexts[f];
      if (!ft.active) continue;
      var fa = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = fa;
      if (ft.kind === 'note') {
        ctx.font = '800 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        var nw = Math.ceil(ctx.measureText(ft.text).width) + 12;
        var nh = 18;
        ctx.fillStyle = 'rgba(13, 38, 46, 0.84)';
        ctx.strokeStyle = 'rgba(182, 244, 255, 0.82)';
        ctx.lineWidth = 1.2;
        ctx.fillRect(ft.x - nw * 0.5, ft.y - nh * 0.5, nw, nh);
        ctx.strokeRect(ft.x - nw * 0.5, ft.y - nh * 0.5, nw, nh);
        ctx.fillStyle = ft.color || '#e4fbff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ft.text, ft.x, ft.y + 0.5);
      } else {
        ctx.font = '900 ' + Math.round(13 * ft.scale) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = '#0b222a';
        ctx.lineWidth = 3.2;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }
  };

  // Joyful 1.35s Wave-Finish Climax: golden countdown arc + "目标达成 · 清塘收网！" + ×2 bonus cue!
  CyberPondRender.prototype._drawWaveClimaxOverlay = function (ctx, sim) {
    if (sim.mode !== 'playing' || sim.waveFinishTimer <= 0) return;
    var maxT = sim.waveFinishMax || 1.35;
    var frac = clamp(sim.waveFinishTimer / maxT, 0, 1);
    var bx = 26;
    var by = 24;
    var bw = POND_W - 52;
    var bh = 44;

    ctx.save();
    // Soft golden rim pulse
    ctx.strokeStyle = 'rgba(255, 214, 82, ' + (0.55 + 0.35 * Math.sin(sim.time * 16)).toFixed(3) + ')';
    ctx.lineWidth = 5.5;
    ctx.strokeRect(3, 3, POND_W - 6, POND_H - 6);

    // Crisp Xuan-paper climax banner
    ctx.fillStyle = 'rgba(11, 34, 42, 0.30)';
    ctx.fillRect(bx + 3, by + 3, bw, bh);
    ctx.fillStyle = '#fff9e6';
    ctx.strokeStyle = '#c98617';
    ctx.lineWidth = 2.4;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);

    // Left animated golden countdown ring/arc!
    var ringCx = bx + 24;
    var ringCy = by + bh * 0.5;
    var ringR = 14;
    ctx.fillStyle = '#1b4349';
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 224, 118, 0.28)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffd147';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR - 1, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
    ctx.stroke();

    ctx.fillStyle = '#fffdf4';
    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sim.waveFinishTimer.toFixed(1), ringCx, ringCy + 0.5);

    // Main celebratory headline + ×2 sweep sub-cue
    var txtCx = bx + 46 + (bw - 54) * 0.5;
    ctx.fillStyle = '#b42b1c';
    ctx.font = '900 14.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('目标达成 · 清塘收网！', txtCx, by + 16);

    ctx.fillStyle = '#8c5806';
    ctx.font = '800 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('收网尾声 · 扫除蓝鱼得分 ×2！', txtCx, by + 32);
    ctx.restore();
  };

  CyberPondRender.prototype._drawFloodSeepAndBanner = function (ctx, sim) {
    if (sim.mode === 'playing' && sim.flood >= 72) {
      var rbPulse = 0.5 + 0.5 * Math.sin(sim.time * 8.5);
      // Pulsing golden risk-boil rim along pond perimeter!
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 206, 68, ' + (0.42 + rbPulse * 0.36).toFixed(3) + ')';
      ctx.lineWidth = 6.5;
      ctx.strokeRect(3.5, 3.5, POND_W - 7, POND_H - 7);

      // Sizzling steam wisps curling upward along left/right/top pond edges (zero allocation!)
      ctx.strokeStyle = 'rgba(255, 244, 198, 0.58)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (var sw = 0; sw < 8; sw++) {
        var ph = (sim.time * 0.95 + sw * 0.137) % 1;
        var alphaS = Math.sin(ph * Math.PI) * 0.68;
        ctx.globalAlpha = alphaS;
        var sx;
        var sy;
        if (sw < 4) {
          sx = (sw % 2 === 0 ? 11 : POND_W - 11) + Math.sin(sim.time * 3.4 + sw * 2.1) * 3;
          sy = 84 + Math.floor(sw / 2) * 210 + (sw % 2) * 70 - ph * 26;
        } else {
          sx = 56 + (sw - 4) * 82 + Math.sin(sim.time * 3.1 + sw) * 4;
          sy = (sw % 2 === 0 ? 22 : POND_H - 12) - ph * 22;
        }
        ctx.beginPath();
        ctx.moveTo(sx, sy + 12);
        ctx.quadraticCurveTo(sx + 5, sy + 4, sx - 2, sy - 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (sim.flood >= 80 && sim.mode === 'playing') {
      var pulse = 0.5 + 0.5 * Math.sin(sim.time * (sim.flood >= 88 ? 12 : 6));
      var intensity = clamp((sim.flood - 80) / 20, 0, 1) * (0.28 + pulse * 0.34);
      ctx.strokeStyle = 'rgba(224, 54, 34, ' + intensity.toFixed(3) + ')';
      ctx.lineWidth = 12;
      ctx.strokeRect(8, 8, POND_W - 16, POND_H - 16);
    }

    if (sim.feverTimer > 0 && sim.mode === 'playing') {
      ctx.strokeStyle = 'rgba(255, 214, 82, ' + (0.55 + 0.3 * Math.sin(sim.time * 10)).toFixed(3) + ')';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, POND_W - 6, POND_H - 6);
    }

    // Upper 1/4 calligraphy silk-scroll wave banner (suppressed while climax banner is active so ZERO collision!)
    if (sim.bannerTimer > 0 && sim.waveFinishTimer <= 0 && sim.mode === 'playing') {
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
    var rbMultStr = (typeof sim.getRiskBoilBaseMult === 'function') ? sim.getRiskBoilBaseMult().toFixed(1) : '1.5';
    var fLabel = isPickFrozen
      ? ('水位 ' + Math.round(sim.flood) + '% · 择签冻结')
      : (isTutFrozen
        ? '水位 0% · 教学护堤'
        : ('水位 ' + Math.round(sim.flood) + '%' + (sim.flood >= 72 ? (' 险沸×' + rbMultStr) : '')));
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

    // 1. Top Telemetry & Control Slot (hosts DOM .hud-top during playing — keeps ALL HUD controls >900px clear of top-right 116x56 capsule!)
    var hudSlotH = P.hudSlotH || (compact ? 86 : 114);
    var slotDivY = P.y + hudSlotH;

    if (sim.mode !== 'playing') {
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

    // 2. Bottom Controls & Rules Ledger («清塘手札») — reserve height first so Vat Well gets generous room!
    var guideH = compact ? 122 : (P.h >= 760 ? 226 : 198);
    var guideY = P.y + P.h - pad - guideH;

    // 3. Recessed Blue-and-White Rice Vat & Ladle Well
    var wellY = slotDivY + (compact ? 8 : 12);
    var wellH = Math.max(150, guideY - wellY - (compact ? 8 : 12));
    ctx.fillStyle = '#e8dfc9';
    ctx.fillRect(ix, wellY, iw, wellH);
    ctx.strokeStyle = 'rgba(27, 67, 73, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix, wellY, iw, wellH);

    // Compact Rice Vat Tag Bar at top of well
    var tagH = compact ? 22 : 26;
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(ix + 10, wellY + 7, iw - 20, tagH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix + 10, wellY + 7, iw - 20, tagH);

    ctx.fillStyle = '#1b4349';
    ctx.font = '900 ' + (compact ? 12 : 13.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('青花米缸', ix + 18, wellY + 7 + tagH * 0.5 + 0.5);

    ctx.fillStyle = isFever ? '#975a00' : (sim.scoops === 0 ? '#b42b1c' : '#2056c2');
    ctx.textAlign = 'right';
    ctx.fillText(isFever ? '沸塘快勺!' : ('余勺 ' + sim.scoops + '/3'), ix + iw - 18, wellY + 7 + tagH * 0.5 + 0.5);

    // Center [rice vat + bamboo ladle rack] cleanly inside recessed well
    var vatCx = ix + iw * 0.5;
    var shakeX = sim.ladleShake > 0 ? Math.sin(sim.time * 55) * 4 : 0;
    var ladleR = compact ? 11 : 14;
    var ladleGapFromVat = compact ? 19 : 25;
    var captionReserve = compact ? 6 : 22;
    var usableWellH = wellH - tagH - captionReserve - 16;
    var maxVatByH = Math.floor((usableWellH - ladleGapFromVat - ladleR - 6) * 0.5);
    var maxVatByW = Math.floor(iw * 0.34);
    var vatR = Math.round(clamp(Math.min(maxVatByH, maxVatByW), 38, 86));
    var assemblyH = vatR * 2 + ladleGapFromVat + ladleR + 2;
    var assemblyTop = wellY + tagH + 10 + Math.max(0, Math.round((usableWellH - assemblyH) * 0.5));
    var vatCy = assemblyTop + vatR;

    ctx.save();
    ctx.translate(vatCx + shakeX, vatCy);

    // Pre-baked high-DPR Blue-and-White Porcelain Rice Vat (1 blit instead of ~65 path calls!)
    var vatDrawSize = (vatR / 96) * 220;
    drawImg(ctx, this.riceVatSprite, -vatDrawSize * 0.5, -vatDrawSize * 0.5, vatDrawSize, vatDrawSize);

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
      ctx.fillText('• 左键点水丢米试探 & 聚蓝鱼', ix + 10, cy0);
      ctx.fillText('• 认出躲米/人话活人点击捞起，划水清蓝鱼', ix + 10, cy0 + 24);
      ctx.fillStyle = '#2e6d71';
      ctx.fillText('键位: WASD移位  空格丢米/捞鱼  K划水  1-3选签', ix + 10, cy0 + 50);
      ctx.fillText('快捷: P暂停  M静音', ix + 10, cy0 + 74);
    } else {
      var rows = [
        { tag: '点空水', bg: '#2056c2', fg: '#fffdf4', desc: '丢白米聚蓝鱼，同时试探锦鲤反应' },
        { tag: '直线划', bg: '#1b4349', fg: '#fffdf4', desc: '划过蓝鱼团爆涡清屏（右键直划）' },
        { tag: '点锦鲤', bg: '#c45616', fg: '#fffdf4', desc: '认出真活人点击入篓，捞错扣眼力' }
      ];
      var ry = guideY + ghH + 10;
      var rowStep = guideH >= 220 ? 35 : 29;
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var kw = this._drawKeycap(ctx, ix + 10, ry, row.tag, row.bg, row.fg);
        ctx.fillStyle = '#1b2224';
        ctx.font = '700 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(row.desc, ix + 10 + kw + 8, ry + 11);
        ry += rowStep;
      }

      // Dashed ink divider before keyboard shortcuts
      var divY = guideY + guideH - (guideH >= 220 ? 74 : 66);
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
        var rowY = divY + 8 + kr * 28;
        for (var kc = 0; kc < keyRows[kr].length; kc++) {
          var item = keyRows[kr][kc];
          var cellX = ix + 10 + kc * colW;
          var kwItem = this._drawKeycap(ctx, cellX, rowY, item.k);
          ctx.fillStyle = '#3d4a4c';
          ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.lbl, cellX + kwItem + 5, rowY + 11);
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

    // 1. Top Celadon Header Plaque (inset cleanly below 56px top-right capsule zone if near right edge!)
    var headH = compact ? 30 : 38;
    var topClearForCapsule = (P.x + P.w > this.vw - 126 && P.y + pad < 58) ? (58 - P.y) : pad;
    var headY = P.y + Math.max(pad, topClearForCapsule);
    ctx.fillStyle = '#1b4349';
    ctx.fillRect(ix, headY, iw, headH);
    ctx.strokeStyle = '#1b2224';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(ix, headY, iw, headH);

    ctx.fillStyle = '#f6efe0';
    ctx.font = '900 ' + (compact ? 14 : 16) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('活水鱼篓', ix + 12, headY + headH * 0.5 + 0.5);

    var pillW = compact ? 86 : 102;
    var pillH = compact ? 22 : 26;
    var pillX = ix + iw - pillW - 6;
    var pillY = headY + (headH - pillH) * 0.5;
    ctx.fillStyle = '#fff4df';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = '#a6410c';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = '#a6410c';
    ctx.font = '900 ' + (compact ? 12 : 13.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('已入篓 ' + sim.rescuedKoi.length + ' 条', pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);

    // 2. Bottom Active Slips & Wave Telemetry Box (reserve height first)
    var ledgerH = compact ? 122 : (P.h >= 760 ? 226 : 198);
    var ledgerY = P.y + P.h - pad - ledgerH;

    // 3. Recessed Living Fish Basket Well
    var wellY = headY + headH + (compact ? 8 : 12);
    var wellH = Math.max(150, ledgerY - wellY - (compact ? 8 : 12));
    ctx.fillStyle = '#e8dfc9';
    ctx.fillRect(ix, wellY, iw, wellH);
    ctx.strokeStyle = 'rgba(27, 67, 73, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix, wellY, iw, wellH);

    var bCx = ix + iw * 0.5;
    var availBasketH = wellH - 20;
    var basketR = Math.round(clamp(Math.min(availBasketH * 0.45, iw * 0.36), 44, 92));
    var bCy = Math.round(wellY + 10 + availBasketH * 0.5);

    ctx.save();
    ctx.translate(bCx, bCy);

    // Pre-baked Woven Bamboo Basket Shell (1 blit instead of ~25 path calls!)
    var bDrawSize = (basketR / 96) * 220;
    drawImg(ctx, this.basketShellSprite, -bDrawSize * 0.5, -bDrawSize * 0.5, bDrawSize, bDrawSize);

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
    var hasAnyBuild = (sim.ownedSlips && sim.ownedSlips.length > 0) || (sim.ownedEssences && sim.ownedEssences.length > 0);
    if (hasAnyBuild) {
      // Draw owned bamboo slips, essences & active resonances in crisp 2-column chips!
      var cols = 2;
      var cGap = 8;
      var chipW = Math.floor((iw - 20 - cGap) / cols);
      var chipH = compact ? 22 : 25;
      var curY = bodyY;
      var itemsToDraw = [];
      for (var sIdx = 0; sIdx < sim.ownedSlips.length; sIdx++) {
        var sl = sim.SLIPS[sim.ownedSlips[sIdx]];
        if (sl) itemsToDraw.push({ bg: '#1b4349', fg: '#f6efe0', text: sl.code + '·' + sl.name });
      }
      if (sim.ownedEssences) {
        for (var eIdx = 0; eIdx < sim.ownedEssences.length; eIdx++) {
          var eid = sim.ownedEssences[eIdx];
          var es = sim.ESSENCES && sim.ESSENCES[eid];
          var elv = sim.getEssenceLevel ? sim.getEssenceLevel(eid) : 1;
          if (es && elv > 0) itemsToDraw.push({ bg: '#975a00', fg: '#fff9e6', text: es.code + '·' + es.short + 'Lv' + elv });
        }
      }

      var maxChipBottom = ledgerY + ledgerH - (compact ? 6 : 32);
      var drawnRows = 0;
      for (var dIdx = 0; dIdx < itemsToDraw.length; dIdx++) {
        var col = dIdx % cols;
        var rowIdx = Math.floor(dIdx / cols);
        var cxp = ix + 10 + col * (chipW + cGap);
        var cyp = curY + rowIdx * (chipH + 5);
        if (cyp + chipH > maxChipBottom) break;
        drawnRows = Math.max(drawnRows, rowIdx + 1);
        ctx.fillStyle = itemsToDraw[dIdx].bg;
        ctx.fillRect(cxp, cyp, chipW, chipH);
        ctx.strokeStyle = '#1b2224';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cxp, cyp, chipW, chipH);
        ctx.fillStyle = itemsToDraw[dIdx].fg;
        ctx.font = '800 ' + (compact ? 11 : 12) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(itemsToDraw[dIdx].text, cxp + chipW * 0.5, cyp + chipH * 0.5 + 0.5);
      }

      if (sim.activeResonances && sim.activeResonances.length > 0) {
        var resY = curY + drawnRows * (chipH + 5) + 2;
        for (var rIdx = 0; rIdx < sim.activeResonances.length; rIdx++) {
          var resObj = sim.getResonanceDef(sim.activeResonances[rIdx]);
          if (!resObj || resY + chipH > maxChipBottom) break;
          ctx.fillStyle = '#c43726';
          ctx.fillRect(ix + 10, resY, iw - 20, chipH);
          ctx.strokeStyle = '#1b2224';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(ix + 10, resY, iw - 20, chipH);
          ctx.fillStyle = '#fffaf0';
          ctx.font = '900 ' + (compact ? 11.5 : 12.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★共振·' + resObj.name, ix + iw * 0.5, resY + chipH * 0.5 + 0.5);
          resY += chipH + 5;
        }
      }
    } else {
      // Clear wave target & tactical tips before first bamboo slip is drafted
      var lineStep = compact ? 22 : 28;
      var rbShow = (typeof sim.getRiskBoilBaseMult === 'function') ? sim.getRiskBoilBaseMult().toFixed(1) : '1.5';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1b2224';
      ctx.font = '800 ' + (compact ? 12.5 : 13.5) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      var goalTxt = sim.tur
        ? ('第' + sim.wave + '塘线索：' + (def.tip || '丢米看反应'))
        : ('本波目标：捞起 ' + def.koiQuota + ' 条真活人');
      ctx.fillText(goalTxt, ix + 12, bodyY + 10);

      ctx.fillStyle = '#3d4a4c';
      ctx.font = '700 ' + (compact ? 12 : 13) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('• 丢米看水痕与动作：抢米/同步/绕圈皆是假', ix + 12, bodyY + 10 + lineStep);
      ctx.fillText('• 过塘赠竹签强化爆涡清蓝鱼，防溢塘失守', ix + 12, bodyY + 10 + lineStep * 2);
      if (!compact) {
        ctx.fillStyle = '#c43726';
        ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        var livesNow = sim.tur ? sim.tur.lives : 3;
        var livesMax = sim.tur ? sim.tur.maxLives : 3;
        var dots = '●●●'.slice(0, livesNow) + '○○○'.slice(0, Math.max(0, livesMax - livesNow));
        ctx.fillText('• 剩余眼力 ' + dots + '｜看走眼全体下潜洗牌', ix + 12, bodyY + 10 + lineStep * 3);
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

    var vatDrawW = (vatR / 96) * 220;
    drawImg(ctx, this.riceVatSprite, -vatDrawW * 0.5, -vatDrawW * 0.5, vatDrawW, vatDrawW);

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

    var bDrawW = (basketR / 96) * 220;
    drawImg(ctx, this.basketShellSprite, -bDrawW * 0.5, -bDrawW * 0.5, bDrawW, bDrawW);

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

  // ==================== PURE-JS POLAROID HIGHLIGHT DIRECTOR (ZERO OFFSCREEN CANVAS) ====================

  CyberPondRender.prototype._capturePolaroid = function (sim, snap) {
    if (!sim) return;
    var cropLogW = 240;
    var cropLogH = 180;
    var cx = clamp(snap && typeof snap.x === 'number' ? snap.x : POND_W * 0.5, cropLogW * 0.5, POND_W - cropLogW * 0.5);
    var cy = clamp(snap && typeof snap.y === 'number' ? snap.y : POND_H * 0.5, cropLogH * 0.5, POND_H - cropLogH * 0.5);

    var resCopy = (sim.activeResonances || []).slice();
    var hasCur = typeof sim.hasCurrent === 'function' && !!sim.hasCurrent();

    var ripples = [];
    if (sim.ripples) {
      for (var r = 0; r < sim.ripples.length; r++) {
        var rp = sim.ripples[r];
        if (!rp.active) continue;
        ripples.push({ active: true, x: rp.x, y: rp.y, r: rp.r, life: rp.life, maxLife: rp.maxLife, color: rp.color, width: rp.width });
      }
    }

    var bossSonicRings = [];
    if (sim.bossSonicRings) {
      for (var sr = 0; sr < sim.bossSonicRings.length; sr++) {
        var ring = sim.bossSonicRings[sr];
        if (!ring.alive) continue;
        bossSonicRings.push({ alive: true, x: ring.x, y: ring.y, r: ring.r, maxR: ring.maxR, phase: ring.phase });
      }
    }

    var shockwaves = [];
    if (sim.shockwaves) {
      for (var swi = 0; swi < sim.shockwaves.length; swi++) {
        var sw = sim.shockwaves[swi];
        shockwaves.push({ x: sw.x, y: sw.y, r: sw.r, maxR: sw.maxR, isLimeWave: sw.isLimeWave, isGold: sw.isGold, chainTier: sw.chainTier });
      }
    }

    var waterBlades = [];
    if (sim.waterBlades) {
      for (var wbi = 0; wbi < sim.waterBlades.length; wbi++) {
        var wb = sim.waterBlades[wbi];
        waterBlades.push({ x: wb.x, y: wb.y, vx: wb.vx, vy: wb.vy, isGold: wb.isGold, isTsunami: wb.isTsunami });
      }
    }

    var vortices = [];
    if (sim.vortices) {
      for (var vi = 0; vi < sim.vortices.length; vi++) {
        var v = sim.vortices[vi];
        vortices.push({
          x: v.x, y: v.y, radius: v.radius, life: v.life, maxLife: v.maxLife, rot: v.rot,
          isGold: v.isGold, swallowCount: v.swallowCount, chainTier: v.chainTier,
          hasTsunami: v.hasTsunami, hasCyclone: v.hasCyclone
        });
      }
    }

    var baits = [];
    if (sim.baits) {
      for (var bi = 0; bi < sim.baits.length; bi++) {
        var b = sim.baits[bi];
        var bubs = [];
        if (b.bubbles) {
          for (var bj = 0; bj < b.bubbles.length; bj++) {
            var bub = b.bubbles[bj];
            bubs.push({ ox: bub.ox, oy: bub.oy, life: bub.life, maxLife: bub.maxLife, text: bub.text });
          }
        }
        baits.push({
          id: b.id, x: b.x, y: b.y, radius: b.radius, life: b.life, maxLife: b.maxLife,
          level: b.level, isGold: b.isGold, echoGen: b.echoGen, boiling: b.boiling, bubbles: bubs
        });
      }
    }

    var entities = [];
    if (sim.entities) {
      for (var ei = 0; ei < sim.entities.length; ei++) {
        var e = sim.entities[ei];
        if (!e.alive) continue;
        var spClone = null;
        if (e.spine && e.spine.length) {
          spClone = [];
          for (var si = 0; si < e.spine.length; si++) {
            spClone.push({ x: e.spine[si].x, y: e.spine[si].y });
          }
        }
        var trClone = null;
        if (e.trail && e.trail.length) {
          trClone = [];
          for (var ti = 0; ti < e.trail.length; ti++) {
            trClone.push({ x: e.trail[ti].x, y: e.trail[ti].y, t: e.trail[ti].t });
          }
        }
        entities.push({
          id: e.id, type: e.type, alive: true, x: e.x, y: e.y, vx: e.vx || 0, vy: e.vy || 0,
          angle: e.angle, phase: e.phase, radius: e.radius,
          isSwarming: !!e.isSwarming, swallowBy: e.swallowBy, vortexPull: e.vortexPull || 0,
          ralliedBy: e.ralliedBy,
          armTimer: e.armTimer || 0, armMax: e.armMax || 1, sourMode: !!e.sourMode,
          pinballTimer: e.pinballTimer || 0, puffSquash: e.puffSquash || 0,
          fakeState: e.fakeState, hurtFlash: e.hurtFlash || 0,
          isDragonKoi: !!e.isDragonKoi, koiCoat: e.koiCoat || 0, koiSeed: e.koiSeed || 17,
          diveTimer: e.diveTimer || 0, shieldTimer: e.shieldTimer || 0, cleanSolo: !!e.cleanSolo,
          suspect: !!e.suspect, sub: e.sub || 0,
          armor: e.armor || 0, maxArmor: e.maxArmor || 0, stunTimer: e.stunTimer || 0,
          telegraphTimer: e.telegraphTimer || 0, disguised: !!e.disguised,
          spine: spClone, trail: trClone
        });
      }
    }

    var particles = [];
    if (sim.particles) {
      for (var pi = 0; pi < sim.particles.length; pi++) {
        var p = sim.particles[pi];
        if (!p.active) continue;
        particles.push({ active: true, x: p.x, y: p.y, rot: p.rot, color: p.color, kind: p.kind, size: p.size, life: p.life, maxLife: p.maxLife });
      }
    }

    var flyingProps = [];
    if (sim.flyingProps) {
      for (var fi = 0; fi < sim.flyingProps.length; fi++) {
        var fp = sim.flyingProps[fi];
        if (!fp.active) continue;
        flyingProps.push({ active: true, x: fp.x, y: fp.y, z: fp.z, rot: fp.rot, kind: fp.kind, color: fp.color, life: fp.life, maxLife: fp.maxLife });
      }
    }

    var stamps = [];
    if (sim.stamps) {
      for (var sti = 0; sti < sim.stamps.length; sti++) {
        var st = sim.stamps[sti];
        stamps.push({ x: st.x, y: st.y, rot: st.rot, text: st.text, color: st.color, life: st.life, maxLife: st.maxLife });
      }
    }

    this.highlightSnap = {
      cx: cx,
      cy: cy,
      prevMoodIdx: this.prevMoodIdx,
      targetMoodIdx: this.targetMoodIdx,
      moodBlend: this.moodBlend,
      curMood: {
        caustics: this.curMood.caustics,
        mist: this.curMood.mist,
        rain: this.curMood.rain,
        sunset: this.curMood.sunset,
        lanterns: this.curMood.lanterns,
        moon: this.curMood.moon
      },
      simSnap: {
        mode: 'playing',
        wave: sim.wave,
        time: sim.time,
        feverTimer: sim.feverTimer,
        waveFinishTimer: sim.waveFinishTimer,
        beatPulse: sim.beatPulse || 0,
        moonRippleTimer: sim.moonRippleTimer || 0,
        moonRippleMax: sim.moonRippleMax || 0.56,
        moonRippleX: sim.moonRippleX || 0,
        moonRippleY: sim.moonRippleY || 0,
        lotusShudderTimer: sim.lotusShudderTimer || 0,
        lotusShudderMax: sim.lotusShudderMax || 0.65,
        LOTUS_CORNERS: sim.LOTUS_CORNERS || [],
        tur: sim.tur ? { trailLife: sim.tur.trailLife } : null,
        hasCurrent: function () { return hasCur; },
        hasResonance: function (id) { return resCopy.indexOf(id) !== -1; },
        hoverPond: { active: false },
        bossArcCue: null,
        ripples: ripples,
        bossSonicRings: bossSonicRings,
        shockwaves: shockwaves,
        waterBlades: waterBlades,
        vortices: vortices,
        baits: baits,
        entities: entities,
        particles: particles,
        flyingProps: flyingProps,
        stamps: stamps
      }
    };
    this.hasSnapshot = true;
  };

  CyberPondRender.prototype._drawPolaroidScene = function (ctx, x, y, w, h) {
    if (!this.hasSnapshot || !this.highlightSnap) {
      if (this._lastSim) {
        this._capturePolaroid(this._lastSim, { x: POND_W * 0.5, y: POND_H * 0.5 });
      }
    }
    var snap = this.highlightSnap;
    ctx.save();
    ctx.fillStyle = '#245c63';
    ctx.fillRect(x, y, w, h);

    if (snap && snap.simSnap) {
      var savedPrev = this.prevMoodIdx;
      var savedTarget = this.targetMoodIdx;
      var savedBlend = this.moodBlend;
      var savedMood = this.curMood;
      this.prevMoodIdx = snap.prevMoodIdx;
      this.targetMoodIdx = snap.targetMoodIdx;
      this.moodBlend = snap.moodBlend;
      this.curMood = snap.curMood;
      try {
        var cropLogW = 240;
        var cropLogH = 180;
        var s = Math.min(w / cropLogW, h / cropLogH);
        var ox = x + (w - cropLogW * s) * 0.5;
        var oy = y + (h - cropLogH * s) * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.translate(ox, oy);
        ctx.scale(s, s);
        ctx.translate(-(snap.cx - cropLogW * 0.5), -(snap.cy - cropLogH * 0.5));
        this._drawPondWaterAndMoods(ctx, snap.simSnap);
        this._drawRipples(ctx, snap.simSnap);
        this._drawBossSonicRings(ctx, snap.simSnap);
        this._drawShockwavesAndBlades(ctx, snap.simSnap);
        this._drawVortices(ctx, snap.simSnap);
        this._drawBaits(ctx, snap.simSnap);
        this._drawEntities(ctx, snap.simSnap);
        this._drawCornerLotusPads(ctx, snap.simSnap);
        this._drawParticlesAndFlyingProps(ctx, snap.simSnap);
        this._drawStampsOnly(ctx, snap.simSnap);
        ctx.restore();
      } finally {
        this.prevMoodIdx = savedPrev;
        this.targetMoodIdx = savedTarget;
        this.moodBlend = savedBlend;
        this.curMood = savedMood;
      }
    }

    // Polaroid frame vignette border, viewfinder corner brackets (┌ └ ┘) & rotated vermilion 「实拍」 chop
    var uiScale = w / 280;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(uiScale, uiScale);
    ctx.strokeStyle = 'rgba(27, 34, 36, 0.30)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 274, 204);

    ctx.strokeStyle = 'rgba(255, 253, 244, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12, 22); ctx.lineTo(12, 12); ctx.lineTo(22, 12);
    ctx.moveTo(12, 188); ctx.lineTo(12, 198); ctx.lineTo(22, 198);
    ctx.moveTo(258, 198); ctx.lineTo(268, 198); ctx.lineTo(268, 188);
    ctx.stroke();

    ctx.save();
    ctx.translate(242, 26);
    ctx.rotate(-0.12);
    ctx.fillStyle = 'rgba(246, 239, 224, 0.9)';
    ctx.fillRect(-24, -12, 48, 24);
    ctx.strokeStyle = '#c43726';
    ctx.lineWidth = 2;
    ctx.strokeRect(-24, -12, 48, 24);
    ctx.fillStyle = '#c43726';
    ctx.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('实拍', 0, 1);
    ctx.restore();
    ctx.restore();

    ctx.restore();
  };

  CyberPondRender.prototype.paintPolaroidTo = function (destCanvas) {
    if (!destCanvas) return;
    var dctx = destCanvas.getContext('2d');
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, destCanvas.width, destCanvas.height);
    this._drawPolaroidScene(dctx, 0, 0, destCanvas.width, destCanvas.height);
  };

  // ==================== OFFLINE CELADON KEEPSAKE RECEIPT RENDERER (MOUNTED VISIBLE CANVAS) ====================

  CyberPondRender.prototype.renderKeepsakeTo = function (destCanvas, sim, payload) {
    if (!destCanvas) return '';
    var personas = (payload && payload.rescuedPersonas) ? payload.rescuedPersonas : (sim.rescuedPersonas || []);
    var shownPersonas = personas.slice(-5);
    var extraH = shownPersonas.length > 0 ? (36 + shownPersonas.length * 26) : 0;
    var W = 520;
    var H = 688 + extraH;
    destCanvas.width = W;
    destCanvas.height = H;
    destCanvas.style.aspectRatio = W + ' / ' + H;
    var g = destCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    var win = payload && payload.outcome === 'victory';
    var bounty = (payload && payload.bounty) ? payload.bounty : sim.evaluateBounties(win ? 'victory' : 'gameover');
    var honor = (payload && payload.honorTitle) ? payload.honorTitle : (sim.evaluateRunTitle ? sim.evaluateRunTitle(win ? 'victory' : 'gameover', bounty.stars) : { title: '清塘能手', sub: '青瓷水产存证' });
    var mut = (payload && payload.mutator) ? payload.mutator : (sim.getMutator ? sim.getMutator() : { id: 'standard', name: '常规清塘', badge: '' });
    var stats = (payload && payload.stats) ? payload.stats : sim.stats;
    var score = payload ? payload.score : sim.score;
    var wave = payload ? payload.wave : sim.wave;
    var quip = (payload && payload.quip) ? payload.quip : sim.buildComedicCaption(win ? 'victory' : 'gameover', bounty.stars);

    // 1. Textured Celadon-Framed Xuan-Paper Background
    g.fillStyle = '#f6efe0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(27, 34, 36, 0.025)';
    for (var ly = 14; ly < H - 14; ly += 10) {
      g.fillRect(14, ly, W - 28, 1);
    }

    // Outer celadon border & inner ink double hairline
    g.strokeStyle = '#1b4349';
    g.lineWidth = 8;
    g.strokeRect(4, 4, W - 8, H - 8);
    g.strokeStyle = '#1b2224';
    g.lineWidth = 2.2;
    g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeStyle = 'rgba(46, 109, 113, 0.55)';
    g.lineWidth = 1.4;
    g.strokeRect(20, 20, W - 40, H - 40);

    // Corner celadon bracket accents
    g.strokeStyle = '#c43726';
    g.lineWidth = 2.5;
    var cs = 14;
    g.beginPath();
    g.moveTo(20, 20 + cs); g.lineTo(20, 20); g.lineTo(20 + cs, 20);
    g.moveTo(W - 20 - cs, 20); g.lineTo(W - 20, 20); g.lineTo(W - 20, 20 + cs);
    g.moveTo(20, H - 20 - cs); g.lineTo(20, H - 20); g.lineTo(20 + cs, H - 20);
    g.moveTo(W - 20 - cs, H - 20); g.lineTo(W - 20, H - 20); g.lineTo(W - 20, H - 20 - cs);
    g.stroke();

    // 2. Header Banner + Vermilion Chop Seal
    g.fillStyle = '#2e6d71';
    g.font = '800 13px ' + FONT_SANS;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('青瓷水产 · 图灵清塘局 · 现场存证小票', 34, 44);

    var acc = (payload && typeof payload.turAccuracy === 'number') ? payload.turAccuracy : (sim.turAccuracy ? sim.turAccuracy() : 0);
    var headMain = sim.tur
      ? ('活人辨别率 ' + acc + '% · ' + (win ? '五塘清平' : ('止步第 ' + wave + ' 塘')))
      : (win ? '满月封王 · 清塘大吉' : ('第 ' + wave + ' 波沸溢 · 惜败收竿'));
    g.fillStyle = '#1b2224';
    g.font = '900 26px ' + FONT_SERIF;
    g.fillText(headMain, 34, 76);

    var sealTxt = win ? (bounty.stars >= 3 ? '三星封王' : '封王') : (sim.tur && sim.tur.lives <= 0 ? '看花眼' : '溢塘');
    g.save();
    g.translate(W - 72, 62);
    g.rotate(-0.14);
    g.fillStyle = 'rgba(196, 55, 38, 0.08)';
    g.strokeStyle = '#c43726';
    g.lineWidth = 2.8;
    g.fillRect(-38, -18, 76, 36);
    g.strokeRect(-38, -18, 76, 36);
    g.fillStyle = '#c43726';
    g.font = '900 16px ' + FONT_SERIF;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(sealTxt, 0, 1);
    g.restore();

    // Dashed rule
    g.save();
    g.setLineDash([6, 4]);
    g.strokeStyle = 'rgba(27, 34, 36, 0.25)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(32, 102);
    g.lineTo(W - 32, 102);
    g.stroke();
    g.restore();

    // 3. Clean 4:3 Polaroid Photo Card (320x240 exact 4:3!)
    var pW = 320;
    var pH = 240;
    var pX = Math.round((W - pW) * 0.5);
    var pY = 116;

    g.fillStyle = 'rgba(27, 34, 36, 0.22)';
    g.fillRect(pX - 8 + 5, pY - 8 + 6, pW + 16, pH + 38);
    g.fillStyle = '#fffdf7';
    g.strokeStyle = '#1b2224';
    g.lineWidth = 2;
    g.fillRect(pX - 8, pY - 8, pW + 16, pH + 38);
    g.strokeRect(pX - 8, pY - 8, pW + 16, pH + 38);

    this._drawPolaroidScene(g, pX, pY, pW, pH);
    g.strokeStyle = '#d4c8b0';
    g.lineWidth = 1.5;
    g.strokeRect(pX, pY, pW, pH);

    g.fillStyle = '#1b2224';
    g.font = '800 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(sim.snapshotCaption || '沸塘实拍 · 现场存证', W * 0.5, pY + pH + 15);

    // Auto-Stamped 朱红花押称号 (Carved Vermilion Signature Chop tucked cleanly on left of Polaroid — zero overlap with top-right 实拍 stamp!)
    g.save();
    g.translate(pX + 6, pY + pH - 22);
    g.rotate(-0.12);
    g.fillStyle = 'rgba(246, 239, 224, 0.95)';
    g.strokeStyle = '#c43726';
    g.lineWidth = 2.8;
    g.fillRect(-54, -22, 108, 44);
    g.strokeRect(-54, -22, 108, 44);
    g.lineWidth = 1.1;
    g.strokeRect(-50, -18, 100, 36);
    g.fillStyle = '#c43726';
    g.font = '800 10px ' + FONT_SANS;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('朱红花押 · 特授', 0, -9);
    g.font = '900 16px ' + FONT_SERIF;
    g.fillText('「' + honor.title + '」', 0, 8);
    g.restore();

    // 4. Three-Star Bounty Seals
    var bY = pY + pH + 46;
    var bGap = 10;
    var bW = Math.floor((W - 68 - bGap * 2) / 3);
    var bH = 30;
    for (var bi = 0; bi < bounty.items.length; bi++) {
      var item = bounty.items[bi];
      var bx = 34 + bi * (bW + bGap);
      g.fillStyle = item.earned ? '#fff6e6' : '#e7dcc4';
      g.strokeStyle = item.earned ? '#c43726' : '#9d9480';
      g.lineWidth = item.earned ? 2 : 1.5;
      g.fillRect(bx, bY, bW, bH);
      g.strokeRect(bx, bY, bW, bH);
      g.fillStyle = item.earned ? '#c43726' : '#6b6557';
      g.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText((item.earned ? '★' : '☆') + item.label, bx + bW * 0.5, bY + bH * 0.5 + 0.5);
    }

    // 5. Comedic Roast Quote
    var qY = bY + bH + 22;
    g.fillStyle = '#6b3c10';
    g.font = '900 14.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(quip, W * 0.5, qY);

    // 6. 2x2 Water-Market Stats Grid
    var sY = qY + 20;
    var sGap = 10;
    var sW = Math.floor((W - 68 - sGap) / 2);
    var sH = 36;
    var statRows = sim.tur
      ? [
        { k: '本塘总分', v: score.toLocaleString('zh-CN') + ' 分' },
        { k: '捞起活人', v: stats.koiRescued + ' 位' },
        { k: '一眼识人', v: (sim.tur.oneLook || 0) + ' 次' },
        { k: '看走眼', v: (sim.tur.wrong || 0) + ' 次' }
      ]
      : [
        { k: '本塘总分', v: score.toLocaleString('zh-CN') + ' 分' },
        { k: '捞起活人', v: stats.koiRescued + ' 条' },
        { k: '最高连吞', v: stats.maxSwallow + ' 条' },
        { k: '拆穿伪人', v: stats.fakesExposed + ' 次' }
      ];
    for (var si = 0; si < statRows.length; si++) {
      var col = si % 2;
      var row = Math.floor(si / 2);
      var sx = 34 + col * (sW + sGap);
      var sy = sY + row * (sH + 8);
      g.fillStyle = '#e7dcc4';
      g.strokeStyle = '#1b2224';
      g.lineWidth = 1.6;
      g.fillRect(sx, sy, sW, sH);
      g.strokeRect(sx, sy, sW, sH);

      g.fillStyle = '#505859';
      g.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'left';
      g.fillText(statRows[si].k, sx + 12, sy + sH * 0.5 + 0.5);

      g.fillStyle = '#1b2224';
      g.font = '900 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'right';
      g.fillText(statRows[si].v, sx + sW - 12, sy + sH * 0.5 + 0.5);
    }

    // 7. Bamboo Slips, Resonances & Essences Badges
    var cY = sY + (sH + 8) * 2 + 8;
    var tags = [];
    for (var r = 0; r < sim.activeResonances.length; r++) {
      var rDef = sim.getResonanceDef(sim.activeResonances[r]);
      if (rDef) tags.push({ bg: '#c43726', fg: '#fffaf0', text: '★' + rDef.seal + '·' + rDef.name });
    }
    for (var sl = 0; sl < sim.ownedSlips.length; sl++) {
      var sDef = sim.SLIPS[sim.ownedSlips[sl]];
      if (sDef) tags.push({ bg: '#1b4349', fg: '#f6efe0', text: sDef.code + '·' + sDef.short });
    }
    if (sim.ownedEssences) {
      for (var es = 0; es < sim.ownedEssences.length; es++) {
        var eid = sim.ownedEssences[es];
        var eDef = sim.ESSENCES && sim.ESSENCES[eid];
        var elv = sim.getEssenceLevel ? sim.getEssenceLevel(eid) : 0;
        if (eDef && elv > 0) tags.push({ bg: '#975a00', fg: '#fff9e6', text: eDef.code + 'Lv' + elv });
      }
    }

    if (tags.length > 0) {
      g.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      var curX = 34;
      var curY = cY;
      for (var ti = 0; ti < tags.length; ti++) {
        var tw = Math.ceil(g.measureText(tags[ti].text).width) + 16;
        if (curX + tw > W - 34) {
          curX = 34;
          curY += 28;
        }
        if (curY > H - 82 - extraH) break;
        g.fillStyle = tags[ti].bg;
        g.fillRect(curX, curY, tw, 22);
        g.strokeStyle = '#1b2224';
        g.lineWidth = 1.2;
        g.strokeRect(curX, curY, tw, 22);
        g.fillStyle = tags[ti].fg;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(tags[ti].text, curX + tw * 0.5, curY + 11.5);
        curX += tw + 6;
      }
    } else {
      g.fillStyle = '#505859';
      g.font = '700 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.fillText('本塘素手清塘 · 未携竹签', W * 0.5, cY + 14);
    }

    // 7b. Rescued Human Personas Ledger (校园活人名录)
    if (shownPersonas.length > 0) {
      var pHeadY = H - 64 - shownPersonas.length * 26 - 14;
      g.fillStyle = '#1b4349';
      g.font = '900 13.5px ' + FONT_SERIF;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText('本塘捞起的活人（共 ' + personas.length + ' 位）', 34, pHeadY);

      g.strokeStyle = 'rgba(27, 67, 73, 0.25)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(34, pHeadY + 11);
      g.lineTo(W - 34, pHeadY + 11);
      g.stroke();

      for (var pi2 = 0; pi2 < shownPersonas.length; pi2++) {
        var per = shownPersonas[pi2];
        var ry = pHeadY + 26 + pi2 * 26;
        g.font = '800 11px ' + FONT_SANS;
        var rw = Math.min(138, Math.ceil(g.measureText(per[0]).width) + 12);
        g.fillStyle = '#1b4349';
        g.fillRect(34, ry - 9, rw, 18);
        g.fillStyle = '#fdf6ea';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(per[0], 34 + rw * 0.5, ry + 0.5);

        g.fillStyle = '#1b2224';
        g.font = '900 14px ' + FONT_SERIF;
        g.textAlign = 'left';
        g.fillText(per[1], 34 + rw + 10, ry + 0.5);
      }
    }

    // 8. Bottom QR-Free Celadon Archival Stamp Footer
    var fY = H - 46;
    g.save();
    g.setLineDash([4, 4]);
    g.strokeStyle = 'rgba(46, 109, 113, 0.45)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(34, fY - 16);
    g.lineTo(W - 34, fY - 16);
    g.stroke();
    g.restore();

    g.fillStyle = '#1b4349';
    g.font = '800 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('《赛博打窝：全塘捞活人》· 青瓷水产存证', 34, fY);

    g.fillStyle = '#c43726';
    g.font = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    g.textAlign = 'right';
    var footRight = '纯离线留影 · W' + wave + (mut && mut.id !== 'standard' ? (' · ' + mut.name) : '');
    g.fillText(footRight, W - 34, fY);

    try {
      return destCanvas.toDataURL('image/png');
    } catch (_) {
      return '';
    }
  };

  root.CyberPondRender = CyberPondRender;
})(typeof window !== 'undefined' ? window : globalThis);

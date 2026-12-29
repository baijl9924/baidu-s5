(function (global) {
  'use strict';

  var SHELF_W = 296;
  var SHELF_H = 556;

  // Exact right-shelf 6-swatch layout constants (shared by shelf renderer & desktop pointer hit-test)
  var RIGHT_SWATCH_GRID = { x0: 24, y0: 40, dx: 84, dy: 64, w: 74, h: 54 };

  // Exact left-shelf bottom craft tray interactive hit-zones ("笑!" stamp, lacquer inkpad & "划粉" tailor chalk)
  var LEFT_TRAY_ZONES = {
    inkpad: { x: 42, y: 458, w: 68, h: 68, cx: 76, cy: 492 },
    stamp:  { x: 130, y: 464, w: 62, h: 52, cx: 161, cy: 490 },
    chalk:  { x: 206, y: 458, w: 58, h: 56, cx: 236, cy: 492 }
  };

  var PATCH_META = [
    { id: 'gold_edge',     icon: '金', name: '金丝弹边', sub: '撞壁不泄速' },
    { id: 'anti_slip',     icon: '锚', name: '防滑回针', sub: '抗滑抗跷板' },
    { id: 'wide_bull',     icon: '心', name: '加宽红心', sub: '吸纳绣线团' },
    { id: 'thick_cushion', icon: '枕', name: '加厚棉垫', sub: '上限3枕+30%' },
    { id: 'magic_needle',  icon: '针', name: '回弹神针', sub: '慢镜420ms' },
    { id: 'golden_needle', icon: '穿', name: '金针引线', sub: '穿心爆分×2' },
    { id: 'fluff_bounce',  icon: '云', name: '云棉保底', sub: '擦边高弹+60' },
    { id: 'double_stitch', icon: '绣', name: '双线绣花', sub: '狂潮抛金线' }
  ];

  function isReady(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawRightSwatchCard(ctx, sk, sx, sy, isUnlocked, isActive) {
    ctx.save();
    ctx.fillStyle = sk.swatch || sk.body || '#D83A2E';
    if (!isUnlocked) ctx.globalAlpha = 0.42;
    drawRoundedRect(ctx, sx, sy, 74, 54, 5);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.lineWidth = isActive ? 2.6 : 1.6;
    ctx.strokeStyle = isActive ? '#FFD166' : '#241612';
    ctx.stroke();

    // Inner stitch dashed lines
    ctx.strokeStyle = isActive ? '#FFF9EE' : 'rgba(250, 240, 220, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 4, sy + 4, 66, 46);

    // Brass tack at top center
    ctx.fillStyle = '#E2B44E';
    ctx.beginPath();
    ctx.arc(sx + 37, sy + 9, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Label plate
    ctx.fillStyle = 'rgba(36, 22, 18, 0.78)';
    ctx.fillRect(sx + 5, sy + 32, 64, 16);
    ctx.fillStyle = isActive ? '#FFD166' : (isUnlocked ? '#FFF6E0' : '#BFA898');
    ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isUnlocked ? sk.name : ('锁·' + sk.name.slice(0, 2)), sx + 37, sy + 40.5);
    ctx.restore();
  }

  function drawLeftOwnedPatchCard(ctx, pm, col, row) {
    var bx = 22 + col * 128;
    var by = 40 + row * 52;
    var bw = 122;
    var bh = 45;

    ctx.fillStyle = '#FAF0DC';
    drawRoundedRect(ctx, bx, by, bw, bh, 5);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFD166';
    ctx.stroke();

    // Badge circle
    ctx.fillStyle = '#D83A2E';
    ctx.beginPath();
    ctx.arc(bx + 19, by + 22.5, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#FFF9EE';
    ctx.font = '900 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pm.icon, bx + 19, by + 23);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#241612';
    ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(pm.name, bx + 36, by + 16.5);

    ctx.fillStyle = '#7A4A2E';
    ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('已缝装', bx + 36, by + 31.5);
  }

  function drawCroppedGlow(ctx, img, dx, dy, dw, dh, clipX0, clipX1) {
    var x0 = Math.max(dx, clipX0);
    var x1 = Math.min(dx + dw, clipX1);
    if (x1 <= x0 || dw <= 0 || dh <= 0) return;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    var sx = ((x0 - dx) / dw) * iw;
    var sw = ((x1 - x0) / dw) * iw;
    ctx.drawImage(img, sx, 0, sw, ih, x0, dy, x1 - x0, dh);
  }

  function KukuTextures() {
    this.shaftStrip = null;
    this.shaftStripGold = null;
    this.workshopWing = null;
    this.linen = null;
    this.topVignette = null;
    this.deskLampGlow = null;
    this.goldGlow = null;
    this.crimsonGlow = null;
    this.leftShelfBase = null;
    this.rightShelfBase = null;

    this._rawImages = {};
    this._onAssetReady = null;

    this._patternCtx = null;
    this._wingPattern = null;

    this._ownedPatches = {};
    this._hasOwnedPatch = false;
    this._skins = global.KukuStorage ? global.KukuStorage.FELT_SKINS : [];
    this._unlockedSkins = ['vermilion'];
    this._activeSkinId = 'vermilion';

    // Reused wing layout object (zero per-frame GC allocations)
    this._wingLayout = {
      showDesktopShelves: false,
      leftShelf: { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 },
      rightShelf: { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 }
    };

    // Load all 10 pre-baked static PNG assets (pure offline relative paths)
    this._loadImage('shaftStrip', './assets/baked/shaft_strip.png');
    this._loadImage('shaftStripGold', './assets/baked/shaft_strip_gold.png');
    this._loadImage('workshopWing', './assets/baked/workshop_wing.png');
    this._loadImage('linen', './assets/baked/linen.png');
    this._loadImage('topVignette', './assets/baked/top_vignette.png');
    this._loadImage('deskLampGlow', './assets/baked/desk_lamp_glow.png');
    this._loadImage('goldGlow', './assets/baked/gold_glow.png');
    this._loadImage('crimsonGlow', './assets/baked/crimson_glow.png');
    this._loadImage('leftShelfBase', './assets/baked/left_shelf_base.png');
    this._loadImage('rightShelfBase', './assets/baked/right_shelf_base.png');
  }

  KukuTextures.prototype._loadImage = function (key, src) {
    var self = this;
    var img = new Image();
    this._rawImages[key] = img;
    img.onload = function () {
      if (img.naturalWidth > 0) {
        self[key] = img;
        if (key === 'workshopWing') self._wingPattern = null;
        if (self._onAssetReady) self._onAssetReady();
      }
    };
    img.onerror = function () {
      self[key] = null;
    };
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      this[key] = img;
    }
  };

  KukuTextures.prototype.setOnReady = function (fn) {
    this._onAssetReady = typeof fn === 'function' ? fn : null;
  };

  KukuTextures.prototype.ensurePatterns = function (ctx) {
    if (this._patternCtx !== ctx) {
      this._patternCtx = ctx;
      this._wingPattern = null;
    }
    if (!this._wingPattern && isReady(this.workshopWing)) {
      this._wingPattern = ctx.createPattern(this.workshopWing, 'repeat');
    }
  };

  KukuTextures.prototype.refreshLeftShelf = function (ownedPatches) {
    var src = ownedPatches || {};
    var copy = {};
    var any = false;
    for (var i = 0; i < PATCH_META.length; i++) {
      var id = PATCH_META[i].id;
      if (src[id]) {
        copy[id] = true;
        any = true;
      }
    }
    this._ownedPatches = copy;
    this._hasOwnedPatch = any;
  };

  KukuTextures.prototype.refreshRightShelf = function (skins, unlockedSkins, activeSkinId) {
    this._skins = skins || [];
    this._unlockedSkins = unlockedSkins || ['vermilion'];
    this._activeSkinId = activeSkinId || 'vermilion';
  };

  // Directly draw the pre-baked shaft strip (cutting mat + walnut rails + rivets + ticks) in physical pixels
  KukuTextures.prototype.drawShaftStrip = function (ctx, offsetX, scale, dpr, camY, shakeX, shakeY, isGold, physCanvasW, physCanvasH) {
    var physW = Math.max(1, Math.round(420 * scale * dpr));
    var sH = Math.max(1, Math.round(160 * scale * dpr));
    var physOffsetX = Math.round((offsetX + shakeX * scale) * dpr);
    var physShiftY = Math.round((-camY + shakeY) * scale * dpr);
    var modY = ((physShiftY % sH) + sH) % sH;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (offsetX <= 1 && Math.abs(shakeX) > 0.05) {
      ctx.fillStyle = '#331D12';
      ctx.fillRect(0, 0, physCanvasW, physCanvasH);
    }

    var img = isGold ? this.shaftStripGold : this.shaftStrip;
    if (isReady(img)) {
      for (var py = modY - sH; py < physCanvasH; py += sH) {
        ctx.drawImage(img, physOffsetX, py, physW, sH);
      }
      return;
    }

    // Instant solid-color fallback while local PNG decodes on initial frame
    var railW = Math.max(1, Math.round(14 * scale * dpr));
    var trimW = Math.max(1, Math.round(3 * scale * dpr));
    ctx.fillStyle = '#263E34';
    ctx.fillRect(physOffsetX, 0, physW, physCanvasH);
    ctx.fillStyle = '#4B2D1C';
    ctx.fillRect(physOffsetX, 0, railW, physCanvasH);
    ctx.fillRect(physOffsetX + physW - railW, 0, railW, physCanvasH);
    ctx.fillStyle = isGold ? '#FFD166' : '#C99A42';
    ctx.fillRect(physOffsetX + railW - trimW, 0, trimW, physCanvasH);
    ctx.fillRect(physOffsetX + physW - railW, 0, trimW, physCanvasH);
  };

  // Directly draw full-bleed desktop/tablet workshop side wings + shelves onto the main visible context
  // Assumes ctx is in CSS-pixel transform (dpr, 0, 0, dpr, 0, 0)
  KukuTextures.prototype.drawDesktopWings = function (ctx, cssW, cssH, offsetX, dpr) {
    var leftEnd = Math.ceil(offsetX) + 2;
    var rightStart = Math.max(0, Math.floor(cssW - offsetX) - 2);
    var rightW = Math.max(1, Math.ceil(cssW - rightStart));

    // 1. Pegboard workshop wing wallpaper (1:1 pattern fill on DPR=1 desktop; fast drawImage tiles on DPR>1)
    if (dpr <= 1.01 && this._wingPattern) {
      ctx.fillStyle = this._wingPattern;
      ctx.fillRect(0, 0, leftEnd, cssH);
      ctx.save();
      ctx.translate(rightStart, 0);
      ctx.fillRect(0, 0, rightW, cssH);
      ctx.restore();
    } else if (isReady(this.workshopWing)) {
      var wingImg = this.workshopWing;
      var ww = wingImg.naturalWidth;
      var wh = wingImg.naturalHeight;
      for (var wy = 0; wy < cssH; wy += wh) {
        var dh = Math.min(wh, cssH - wy);
        for (var lx = 0; lx < leftEnd; lx += ww) {
          var lw = Math.min(ww, leftEnd - lx);
          ctx.drawImage(wingImg, 0, 0, lw, dh, lx, wy, lw, dh);
        }
        for (var rx = 0; rx < rightW; rx += ww) {
          var rw = Math.min(ww, rightW - rx);
          ctx.drawImage(wingImg, 0, 0, rw, dh, rightStart + rx, wy, rw, dh);
        }
      }
    } else {
      ctx.fillStyle = '#1E2E27';
      ctx.fillRect(0, 0, leftEnd, cssH);
      ctx.fillRect(rightStart, 0, rightW, cssH);
    }

    // 2. Warm atelier desk-lamp radial cone (cropped cleanly to wing bounds without clip)
    if (isReady(this.deskLampGlow)) {
      var lampW = Math.max(leftEnd * 1.15, 280);
      var lampH = Math.max(cssH * 0.72, 360);
      drawCroppedGlow(ctx, this.deskLampGlow, leftEnd * 0.5 - lampW * 0.5, -20, lampW, lampH, 0, leftEnd);
      drawCroppedGlow(ctx, this.deskLampGlow, rightStart + rightW * 0.5 - lampW * 0.5, -20, lampW, lampH, rightStart, rightStart + rightW);
    }

    // 3. Recessed outer walnut shaft framing shadows
    ctx.fillStyle = 'rgba(8, 15, 12, 0.44)';
    ctx.fillRect(Math.max(0, leftEnd - 5), 0, 5, cssH);
    ctx.fillRect(rightStart, 0, 5, cssH);

    // 4. Desktop side shelves (strictly y >= 82px to clear top-right 116x56 capsule & bottom safe area)
    var showDesktopShelves = offsetX >= 180 && cssH >= 460;
    var layout = this._wingLayout;
    layout.showDesktopShelves = showDesktopShelves;
    var ls = layout.leftShelf;
    var rs = layout.rightShelf;

    if (showDesktopShelves) {
      var availW = offsetX - 24;
      var availH = cssH - 102;
      var fitScale = Math.min(1, availW / SHELF_W, availH / SHELF_H);
      var drawW = Math.round(SHELF_W * fitScale);
      var drawH = Math.round(SHELF_H * fitScale);

      var leftBoardX = Math.round((offsetX - drawW) * 0.5);
      var leftBoardY = Math.round(Math.max(82, 82 + (availH - drawH) * 0.5));
      var rightBoardGlobalX = Math.round((cssW - offsetX) + (offsetX - drawW) * 0.5);
      var rightBoardY = leftBoardY;

      ls.visible = true;
      ls.x = leftBoardX;
      ls.y = leftBoardY;
      ls.w = drawW;
      ls.h = drawH;
      ls.scale = fitScale;

      rs.visible = true;
      rs.x = rightBoardGlobalX;
      rs.y = rightBoardY;
      rs.w = drawW;
      rs.h = drawH;
      rs.scale = fitScale;

      // Left shelf: 1 static pre-baked board + only unlocked patch cards (0..8)
      if (isReady(this.leftShelfBase)) {
        ctx.drawImage(this.leftShelfBase, leftBoardX, leftBoardY, drawW, drawH);
        if (this._hasOwnedPatch) {
          ctx.save();
          ctx.translate(leftBoardX, leftBoardY);
          ctx.scale(fitScale, fitScale);
          for (var pi = 0; pi < PATCH_META.length; pi++) {
            var pm = PATCH_META[pi];
            if (this._ownedPatches[pm.id]) {
              drawLeftOwnedPatchCard(ctx, pm, pi % 2, Math.floor(pi / 2));
            }
          }
          ctx.restore();
        }
      }

      // Right shelf: 1 static pre-baked board + 6 live felt swatches
      if (isReady(this.rightShelfBase)) {
        ctx.drawImage(this.rightShelfBase, rightBoardGlobalX, rightBoardY, drawW, drawH);
        var list = this._skins;
        var unlocked = this._unlockedSkins;
        var activeId = this._activeSkinId;
        if (list && list.length > 0) {
          ctx.save();
          ctx.translate(rightBoardGlobalX, rightBoardY);
          ctx.scale(fitScale, fitScale);
          var count = Math.min(6, list.length);
          for (var si = 0; si < count; si++) {
            var sk = list[si];
            var sx = RIGHT_SWATCH_GRID.x0 + (si % 3) * RIGHT_SWATCH_GRID.dx;
            var sy = RIGHT_SWATCH_GRID.y0 + Math.floor(si / 3) * RIGHT_SWATCH_GRID.dy;
            var isUnlocked = unlocked.indexOf(sk.id) !== -1;
            var isActive = sk.id === activeId;
            drawRightSwatchCard(ctx, sk, sx, sy, isUnlocked, isActive);
          }
          ctx.restore();
        }
      }
    } else {
      ls.visible = false;
      rs.visible = false;
    }

    return layout;
  };

  KukuTextures.RIGHT_SWATCH_GRID = RIGHT_SWATCH_GRID;
  KukuTextures.LEFT_TRAY_ZONES = LEFT_TRAY_ZONES;
  KukuTextures.drawRightSwatchCard = drawRightSwatchCard;

  global.KukuTextures = KukuTextures;
})(window);
